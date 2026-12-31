package usecase

import (
	"context"
	"crypto/rand"
	"crypto/rsa"
	"crypto/x509"
	"encoding/hex"
	"encoding/json"
	"encoding/pem"
	"errors"
	"fmt"
	"os"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/sso/sso-be/sso/module/auth/domain"
	"github.com/sso/sso-be/sso/module/auth/mailer"
	"github.com/golang-jwt/jwt/v5"
	"github.com/redis/go-redis/v9"
	"golang.org/x/crypto/bcrypt"
)

type useCase struct {
	repo       domain.AuthRepository
	jwtSecret  string
	rsaPrivate *rsa.PrivateKey
	pubKeyPem  string
	mailer     mailer.Mailer
	cache      redis.UniversalClient
}

func NewUseCase(repo domain.AuthRepository, jwtSecret string, mailer mailer.Mailer, cache redis.UniversalClient) domain.UseCase {
	uc := &useCase{
		repo:      repo,
		jwtSecret: strings.TrimSpace(jwtSecret),
		mailer:    mailer,
		cache:     cache,
	}

	// Coba muat RSA Private Key untuk RS256 asymmetric signing.
	// Urutan prioritas:
	//   1. Variabel lingkungan JWT_PRIVATE_KEY_PATH (eksplisit dari Docker volume)
	//   2. Path standar container produksi /keys/jwt_private.pem
	//   3. Path relatif untuk pengembangan lokal
	//   4. Variabel lingkungan JWT_PRIVATE_KEY_PEM (base64 / raw PEM)
	//   5. Auto-generate kunci baru jika tidak ada sumber kunci yang ditemukan
	keyCandidates := []string{
		os.Getenv("JWT_PRIVATE_KEY_PATH"),
		"/keys/jwt_private.pem",
		"shared/keys/jwt_private.pem",
		"../../shared/keys/jwt_private.pem",
		"../../../shared/keys/jwt_private.pem",
	}

	var keyBytes []byte
	var savedKeyPath string
	for _, p := range keyCandidates {
		if p != "" {
			if b, err := os.ReadFile(p); err == nil && len(b) > 0 {
				keyBytes = b
				savedKeyPath = p
				break
			}
		}
	}

	if len(keyBytes) == 0 && os.Getenv("JWT_PRIVATE_KEY_PEM") != "" {
		keyBytes = []byte(os.Getenv("JWT_PRIVATE_KEY_PEM"))
	}

	// Auto-generate: jika tidak ada kunci yang ditemukan dari disk/env,
	// buat pasangan kunci RSA 2048-bit baru dan simpan ke disk agar
	// token tetap valid lintas restart server.
	if len(keyBytes) == 0 {
		newKey, err := rsa.GenerateKey(rand.Reader, 2048)
		if err == nil {
			// Encode & simpan private key ke disk
			privBytes, marshalErr := x509.MarshalPKCS8PrivateKey(newKey)
			if marshalErr == nil {
				privPEM := pem.EncodeToMemory(&pem.Block{Type: "PRIVATE KEY", Bytes: privBytes})

				// Tentukan path penyimpanan: prioritaskan /keys/ (Docker), fallback shared/keys/
				savePath := "/keys/jwt_private.pem"
				if _, statErr := os.Stat("/keys"); os.IsNotExist(statErr) {
					savePath = "shared/keys/jwt_private.pem"
					_ = os.MkdirAll("shared/keys", 0700)
				}

				if writeErr := os.WriteFile(savePath, privPEM, 0600); writeErr == nil {
					keyBytes = privPEM
					savedKeyPath = savePath

					// Simpan public key ke lokasi berpasangan agar satelit bisa membaca
					pubPath := strings.TrimSuffix(savePath, "jwt_private.pem") + "jwt_public.pem"
					if pubBytes, pubErr := x509.MarshalPKIXPublicKey(&newKey.PublicKey); pubErr == nil {
						pubPEM := pem.EncodeToMemory(&pem.Block{Type: "PUBLIC KEY", Bytes: pubBytes})
						_ = os.WriteFile(pubPath, pubPEM, 0644)
					}
				}
			}
		}
	}

	_ = savedKeyPath // digunakan untuk logging jika diperlukan

	if len(keyBytes) > 0 {
		if priv, err := jwt.ParseRSAPrivateKeyFromPEM(keyBytes); err == nil {
			uc.rsaPrivate = priv
			pubBytes, err := x509.MarshalPKIXPublicKey(&priv.PublicKey)
			if err == nil {
				pubBlock := &pem.Block{
					Type:  "PUBLIC KEY",
					Bytes: pubBytes,
				}
				uc.pubKeyPem = string(pem.EncodeToMemory(pubBlock))
			}
		}
	}

	return uc
}

func (u *useCase) GetPublicKey(ctx context.Context) (string, error) {
	if u.pubKeyPem == "" {
		return "", errors.New("kunci publik RSA belum terkonfigurasi")
	}
	return u.pubKeyPem, nil
}

func (u *useCase) Logout(ctx context.Context, tokenString string) error {
	if tokenString == "" {
		return nil
	}

	parser := jwt.NewParser()
	claims := jwt.MapClaims{}
	_, _, err := parser.ParseUnverified(tokenString, claims)
	if err != nil {
		return nil
	}

	jti, _ := claims["jti"].(string)
	if jti == "" {
		return nil
	}

	ttl := 7 * 24 * time.Hour
	if expRaw, ok := claims["exp"]; ok {
		var expUnix int64
		switch v := expRaw.(type) {
		case float64:
			expUnix = int64(v)
		case int64:
			expUnix = v
		}
		if expUnix > 0 {
			remaining := time.Until(time.Unix(expUnix, 0))
			if remaining > 0 {
				ttl = remaining
			}
		}
	}

	if u.cache != nil {
		_ = u.cache.Set(ctx, "auth:blacklist:"+jti, "revoked", ttl).Err()
	}

	return nil
}

func generateRandomPassword() string {
	chars := "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789"
	b := make([]byte, 6)
	_, _ = rand.Read(b)
	for i := range b {
		b[i] = chars[int(b[i])%len(chars)]
	}
	return "Guru#" + string(b)
}

// Bounded concurrency for CPU-intensive bcrypt checks so KVM 2 (2 vCPU) queues smoothly without thrashing.
var bcryptSem = make(chan struct{}, 4)

func comparePasswordBounded(ctx context.Context, hash, password string) error {
	select {
	case bcryptSem <- struct{}{}:
		defer func() { <-bcryptSem }()
		return bcrypt.CompareHashAndPassword([]byte(hash), []byte(password))
	case <-ctx.Done():
		return ctx.Err()
	}
}

func normalizedLoginRole(username, roleName, personType string) string {
	if strings.EqualFold(strings.TrimSpace(username), domain.CentralAdminUsername) {
		return "ADMIN"
	}

	role := strings.ToUpper(strings.TrimSpace(roleName))
	switch role {
	case "SUPER_ADMIN", "ADMIN", "ADMIN_RAPOR", "ADMIN_PERPUS", "ADMIN_ABSENSI":
		switch strings.ToUpper(strings.TrimSpace(personType)) {
		case "GURU":
			return "GURU"
		case "SISWA":
			return "SISWA"
		case "KEPALA_SEKOLAH":
			return "KEPALA_SEKOLAH"
		case "TENAGA_KEPENDIDIKAN":
			return "TENAGA_KEPENDIDIKAN"
		default:
			return "AKUN_NONAKTIF"
		}
	case "ADMIN_PROKTOR":
		return "PROKTOR"
	default:
		return role
	}
}

func isAdministrativeRole(roleName string) bool {
	switch strings.ToUpper(strings.TrimSpace(roleName)) {
	case "ADMIN", "SUPER_ADMIN", "ADMIN_RAPOR", "ADMIN_PERPUS", "ADMIN_ABSENSI", "ADMIN_PROKTOR":
		return true
	default:
		return false
	}
}

func (u *useCase) Login(ctx context.Context, req domain.LoginRequest) (*domain.LoginResponse, error) {
	if req.Username == "" || req.Password == "" {
		return nil, errors.New("username dan password wajib diisi")
	}

	account, err := u.repo.FindByUsername(ctx, req.Username)
	if err != nil || account == nil {
		return nil, errors.New("username atau password salah")
	}

	err = comparePasswordBounded(ctx, account.PasswordHash, req.Password)
	if err != nil {
		return nil, errors.New("username atau password salah")
	}

	account.RoleName = normalizedLoginRole(account.Username, account.RoleName, account.PersonType)
	if account.RoleName == "AKUN_NONAKTIF" {
		return nil, errors.New("akun admin lama tidak memiliki data personel aktif. Hubungi Admin Sekolah.")
	}

	tokenIDBytes := make([]byte, 16)
	_, _ = rand.Read(tokenIDBytes)
	jti := hex.EncodeToString(tokenIDBytes)

	// Audience claim ketat berdasarkan matriks hak akses peran
	var aud []string
	switch strings.ToUpper(strings.TrimSpace(account.RoleName)) {
	case "ADMIN":
		aud = []string{"sso", "erapor", "perpus", "elearning", "kesiswaan"}
	case "PUSTAKAWAN":
		aud = []string{"sso", "perpus"}
	case "PROKTOR", "GURU_PROKTOR", "KOORDINATOR_UAS":
		// Akses ganda: Guru pengampu + Proktor/Koordinator CBT di Spenspra Belajar, tetap bisa akses e-Rapor & e-Perpus
		aud = []string{"sso", "elearning", "erapor", "perpus"}
	case "KEPALA_SEKOLAH":
		// Kepala Sekolah: mode pantau di e-Rapor & e-Perpus
		aud = []string{"sso", "erapor", "perpus"}
	case "GURU", "WALI_KELAS", "TENAGA_KEPENDIDIKAN", "SISWA":
		aud = []string{"sso", "erapor", "perpus", "elearning"}
	default:
		// Fail-closed: peran tak dikenal hanya mendapat akses SSO dasar
		aud = []string{"sso"}
	}

	hasPerpusPos := false
	for _, pos := range account.Positions {
		p := strings.ToUpper(strings.TrimSpace(pos))
		if p == "PUSTAKAWAN" || p == "KEPALA_PERPUSTAKAAN" {
			hasPerpusPos = true
			break
		}
	}
	if hasPerpusPos && !strings.EqualFold(strings.TrimSpace(account.RoleName), "SISWA") {
		hasPerpusAud := false
		for _, a := range aud {
			if a == "perpus" {
				hasPerpusAud = true
				break
			}
		}
		if !hasPerpusAud {
			aud = append(aud, "perpus")
		}
	}

	expiresAt := time.Now().Add(7 * 24 * time.Hour)
	claims := jwt.MapClaims{
		"jti":       jti,
		"iss":       "sso.spenspra.sch.id",
		"sub":       account.Id,
		"aud":       aud,
		"id":           account.Id,
		"username":     account.Username,
		"role_id":      account.RoleId,
		"role_name":    account.RoleName,
		"full_name":    account.FullName,
		"nim_nip":      account.NimNip,
		"nip":          account.NimNip,
		"course_names": account.CourseNames,
		"course_ids":   account.CourseIds,
		"class_codes":  account.ClassCodes,
		"class_ids":    account.ClassIds,
		"class_name":   account.ClassName,
		"positions":    account.Positions,
		"exp":          expiresAt.Unix(),
		"iat":          time.Now().Unix(),
	}

	var tokenString string
	if u.rsaPrivate != nil {
		token := jwt.NewWithClaims(jwt.SigningMethodRS256, claims)
		tokenString, err = token.SignedString(u.rsaPrivate)
	} else if u.jwtSecret != "" {
		token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
		tokenString, err = token.SignedString([]byte(u.jwtSecret))
	} else {
		return nil, errors.New("kunci signing JWT belum dikonfigurasi di server")
	}
	if err != nil {
		return nil, err
	}

	account.PasswordHash = ""

	_ = u.repo.InsertAuditLog(ctx, &domain.AuditLog{
		Actor:     firstNonEmptyStr(account.FullName, account.Username),
		ActorRole: account.RoleName,
		Action:    "LOGIN_SUCCESS",
		Entity:    "SESSION",
		Detail:    fmt.Sprintf("Login berhasil ke Portal SSO sebagai %s (@%s).", account.RoleName, account.Username),
		Category:  "AUTH",
	})

	period, _ := u.GetAcademicPeriod(ctx)

	return &domain.LoginResponse{
		Token:          tokenString,
		ExpiresAt:      expiresAt.Format(time.RFC3339),
		Account:        account,
		AcademicPeriod: period,
	}, nil
}

func (u *useCase) GetAccountList(ctx context.Context, roleName string) ([]*domain.Account, error) {
	accounts, err := u.repo.FindAllAccounts(ctx, roleName)
	if err != nil {
		return nil, err
	}
	for _, a := range accounts {
		a.PasswordHash = ""
	}
	return accounts, nil
}

func (u *useCase) CreateAccount(ctx context.Context, account *domain.Account) error {
	if account.Username == "" {
		return errors.New("username wajib diisi")
	}

	// Resolve role_id jika dikirim sebagai nama role ('GURU', 'SISWA', dll)
	roleInput := account.RoleId
	if roleInput == "" {
		roleInput = account.RoleName
	}
	if roleInput != "" {
		role, _ := u.repo.FindRoleByID(ctx, roleInput)
		if role != nil {
			account.RoleId = role.Id
			account.RoleName = role.Name
		}
	}
	if strings.EqualFold(strings.TrimSpace(account.Username), domain.CentralAdminUsername) {
		account.RoleId = "role-admin"
		account.RoleName = "ADMIN"
	} else if isAdministrativeRole(account.RoleName) {
		return errors.New("role Admin Sekolah hanya dapat diberikan kepada akun Admin_Spenspra")
	}
	if account.RoleId == "" {
		account.RoleId = "role-guru"
	}

	if account.Password == "" {
		if account.NimNip != "" {
			account.Password = account.NimNip
		} else {
			account.Password = account.Username
		}
	}

	existing, _ := u.repo.FindByUsername(ctx, account.Username)
	if existing != nil {
		return errors.New("username atau NIP/NISN sudah terdaftar")
	}

	rawPassword := account.Password
	hashedPassword, err := bcrypt.GenerateFromPassword([]byte(account.Password), bcrypt.DefaultCost)
	if err != nil {
		return err
	}
	account.PasswordHash = string(hashedPassword)
	account.InitialPassword = rawPassword
	account.Password = ""

	err = u.repo.StoreAccount(ctx, account)
	if err != nil {
		return err
	}

	// Send access email to teacher if role is GURU and email is present
	if (account.RoleId == "role-guru" || account.RoleName == "GURU") && account.Email != "" && rawPassword != "" {
		createdAccount, errFind := u.repo.FindAccountByID(ctx, account.Id)
		if errFind == nil && createdAccount != nil {
			go func() {
				_ = u.mailer.SendTeacherAccessEmail(
					context.Background(),
					createdAccount.Email,
					createdAccount.FullName,
					createdAccount.Username,
					rawPassword,
					createdAccount.CourseNames,
					createdAccount.ClassCodes,
				)
			}()
		}
	}

	return nil
}

func (u *useCase) UpdateAccount(ctx context.Context, id string, account *domain.Account) error {
	account.Id = id
	if account.RoleId != "" {
		role, _ := u.repo.FindRoleByID(ctx, account.RoleId)
		if role != nil {
			account.RoleId = role.Id
			account.RoleName = role.Name
		}
	}
	if strings.EqualFold(strings.TrimSpace(account.Username), domain.CentralAdminUsername) {
		account.RoleId = "role-admin"
		account.RoleName = "ADMIN"
	} else if isAdministrativeRole(account.RoleName) {
		return errors.New("role Admin Sekolah hanya dapat diberikan kepada akun Admin_Spenspra")
	}
	if account.Password != "" {
		hashedPassword, err := bcrypt.GenerateFromPassword([]byte(account.Password), bcrypt.DefaultCost)
		if err != nil {
			return err
		}
		account.PasswordHash = string(hashedPassword)
		account.InitialPassword = account.Password
		account.Password = ""
	}
	return u.repo.UpdateAccount(ctx, account)
}

func (u *useCase) DeleteAccount(ctx context.Context, id string) error {
	return u.repo.DeleteAccount(ctx, id)
}

func (u *useCase) GetRoleList(ctx context.Context) ([]*domain.Role, error) {
	return u.repo.FindAllRoles(ctx)
}

func (u *useCase) ResetPassword(ctx context.Context, id string, req domain.ResetPasswordRequest) (*domain.ResetPasswordResponse, error) {
	account, err := u.repo.FindAccountByID(ctx, id)
	if err != nil || account == nil {
		return nil, errors.New("akun tidak ditemukan")
	}

	newPassword := req.NewPassword
	if newPassword == "" {
		newPassword = generateRandomPassword()
	}

	hashedPassword, err := bcrypt.GenerateFromPassword([]byte(newPassword), bcrypt.DefaultCost)
	if err != nil {
		return nil, err
	}

	err = u.repo.ResetPassword(ctx, id, string(hashedPassword), newPassword)
	if err != nil {
		return nil, err
	}

	emailSent := false
	if req.SendEmail && account.Email != "" {
		errMail := u.mailer.SendPasswordResetEmail(ctx, account.Email, account.FullName, account.Username, newPassword)
		if errMail == nil {
			emailSent = true
		}
	}

	return &domain.ResetPasswordResponse{
		NewPassword: newPassword,
		EmailSent:   emailSent,
		Message:     "Password berhasil direset tanpa menghapus data guru",
	}, nil
}

func (u *useCase) SendAccessEmail(ctx context.Context, id string, customPassword string) error {
	account, err := u.repo.FindAccountByID(ctx, id)
	if err != nil || account == nil {
		return errors.New("akun tidak ditemukan")
	}

	if account.Email == "" {
		return errors.New("guru ini belum memiliki alamat email terdaftar")
	}

	password := customPassword
	if password == "" {
		if account.NimNip != "" {
			password = account.NimNip
		} else {
			password = account.Username
		}
	}

	// Selalu hash dan perbarui kata sandi di database agar yang tertulis di email 100% valid!
	hashedPassword, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return err
	}
	_ = u.repo.ResetPassword(ctx, account.Id, string(hashedPassword), password)

	return u.mailer.SendTeacherAccessEmail(
		ctx,
		account.Email,
		account.FullName,
		account.Username,
		password,
		account.CourseNames,
		account.ClassCodes,
	)
}

func (u *useCase) UpdateProfile(ctx context.Context, id string, req domain.UpdateProfileRequest) (*domain.Account, error) {
	current, err := u.repo.FindAccountByID(ctx, id)
	if err != nil || current == nil {
		return nil, errors.New("akun tidak ditemukan")
	}

	// Check if username changed and verify uniqueness
	if req.Username != "" && req.Username != current.Username {
		existing, _ := u.repo.FindByUsername(ctx, req.Username)
		if existing != nil && existing.Id != current.Id {
			return nil, errors.New("username sudah digunakan oleh pengguna lain")
		}
	}

	var newPasswordHash string
	if req.NewPassword != "" {
		// If old password provided, verify it
		if req.OldPassword != "" {
			err = bcrypt.CompareHashAndPassword([]byte(current.PasswordHash), []byte(req.OldPassword))
			if err != nil {
				return nil, errors.New("password lama salah")
			}
		}
		hashed, err := bcrypt.GenerateFromPassword([]byte(req.NewPassword), bcrypt.DefaultCost)
		if err != nil {
			return nil, err
		}
		newPasswordHash = string(hashed)
	}

	updated, err := u.repo.UpdateProfile(ctx, current.Id, req, newPasswordHash)
	if err != nil {
		return nil, err
	}
	if updated != nil {
		updated.PasswordHash = ""
	}
	return updated, nil
}

func firstNonEmptyStr(values ...string) string {
	for _, v := range values {
		if t := strings.TrimSpace(v); t != "" {
			return t
		}
	}
	return ""
}

func computeDefaultAcademicPeriod(now time.Time) map[string]interface{} {
	y := now.Year()
	m := now.Month()
	if m >= time.July {
		return map[string]interface{}{
			"year":      fmt.Sprintf("%d/%d", y, y+1),
			"semester":  "GANJIL",
			"kkm":       75,
			"status":    "AKTIF",
			"startDate": fmt.Sprintf("%d-07-01", y),
			"endDate":   fmt.Sprintf("%d-12-31", y),
		}
	}
	return map[string]interface{}{
		"year":      fmt.Sprintf("%d/%d", y-1, y),
		"semester":  "GENAP",
		"kkm":       75,
		"status":    "AKTIF",
		"startDate": fmt.Sprintf("%d-01-01", y),
		"endDate":   fmt.Sprintf("%d-06-30", y),
	}
}

func computeDateRangeForPeriod(year, semester string) (string, string) {
	parts := strings.Split(strings.TrimSpace(year), "/")
	startYr := 0
	if len(parts) > 0 {
		startYr, _ = strconv.Atoi(strings.TrimSpace(parts[0]))
	}
	if startYr <= 0 {
		def := computeDefaultAcademicPeriod(time.Now())
		startYr, _ = strconv.Atoi(strings.Split(def["year"].(string), "/")[0])
	}
	if strings.ToUpper(strings.TrimSpace(semester)) == "GENAP" {
		endYr := startYr + 1
		return fmt.Sprintf("%d-01-01", endYr), fmt.Sprintf("%d-06-30", endYr)
	}
	return fmt.Sprintf("%d-07-01", startYr), fmt.Sprintf("%d-12-31", startYr)
}

func isDateExpired(endDate string, now time.Time) bool {
	ed := strings.TrimSpace(endDate)
	if len(ed) < 10 {
		return false
	}
	ed = ed[:10]
	today := now.Format("2006-01-02")
	return today > ed
}

func mergeAcademicYearHistory(years []string, existing []string) []string {
	seen := make(map[string]bool)
	for _, y := range existing {
		if t := strings.TrimSpace(y); t != "" {
			seen[t] = true
		}
	}
	for _, y := range years {
		if t := strings.TrimSpace(y); t != "" {
			seen[t] = true
		}
	}
	out := make([]string, 0, len(seen))
	for y := range seen {
		out = append(out, y)
	}
	sort.Slice(out, func(i, j int) bool {
		return out[i] > out[j]
	})
	return out
}

func (u *useCase) loadAcademicYearHistory(ctx context.Context) []string {
	raw, err := u.repo.GetSetting(ctx, "academic_year_history")
	if err != nil || strings.TrimSpace(raw) == "" {
		return nil
	}
	var list []string
	if err := json.Unmarshal([]byte(raw), &list); err != nil {
		return nil
	}
	return list
}

func (u *useCase) loadAcademicPeriodHistory(ctx context.Context) []map[string]interface{} {
	raw, err := u.repo.GetSetting(ctx, "academic_period_history")
	if err != nil || strings.TrimSpace(raw) == "" {
		return nil
	}
	var list []map[string]interface{}
	if err := json.Unmarshal([]byte(raw), &list); err != nil {
		return nil
	}
	return list
}

func stringFromMap(m map[string]interface{}, key string) string {
	if m == nil {
		return ""
	}
	v, _ := m[key].(string)
	return strings.TrimSpace(v)
}

func numberFromMap(m map[string]interface{}, key string, fallback int) int {
	if m == nil {
		return fallback
	}
	switch v := m[key].(type) {
	case int:
		if v > 0 {
			return v
		}
	case float64:
		if int(v) > 0 {
			return int(v)
		}
	case string:
		if parsed, err := strconv.Atoi(strings.TrimSpace(v)); err == nil && parsed > 0 {
			return parsed
		}
	}
	return fallback
}

func (u *useCase) GetAcademicPeriod(ctx context.Context) (map[string]interface{}, error) {
	now := time.Now()
	val, err := u.repo.GetSetting(ctx, "academic_period")
	var res map[string]interface{}
	if err != nil || strings.TrimSpace(val) == "" {
		res = computeDefaultAcademicPeriod(now)
	} else if uErr := json.Unmarshal([]byte(val), &res); uErr != nil || res == nil {
		res = computeDefaultAcademicPeriod(now)
	}

	def := computeDefaultAcademicPeriod(now)
	activeYear := firstNonEmptyStr(stringFromMap(res, "year"), stringFromMap(def, "year"))
	activeSem := strings.ToUpper(firstNonEmptyStr(stringFromMap(res, "semester"), stringFromMap(def, "semester")))
	defStart, defEnd := computeDateRangeForPeriod(activeYear, activeSem)
	startDate := firstNonEmptyStr(stringFromMap(res, "startDate"), stringFromMap(res, "start_date"), defStart)
	endDate := firstNonEmptyStr(stringFromMap(res, "endDate"), stringFromMap(res, "end_date"), defEnd)
	kkm := numberFromMap(res, "kkm", 75)

	res["year"] = activeYear
	res["semester"] = activeSem
	res["kkm"] = kkm
	storedStatus := strings.ToUpper(firstNonEmptyStr(stringFromMap(res, "status"), "AKTIF"))
	isClosed := storedStatus == "DITUTUP" || storedStatus == "ARSIP"
	if isClosed {
		res["status"] = "DITUTUP"
	} else {
		res["status"] = "AKTIF"
	}
	res["startDate"] = startDate
	res["endDate"] = endDate
	res["is_expired"] = isDateExpired(endDate, now)

	history := u.loadAcademicPeriodHistory(ctx)
	normalizedHistory := make([]map[string]interface{}, 0, len(history)+1)
	foundActive := false
	for idx, item := range history {
		if item == nil {
			continue
		}
		y := stringFromMap(item, "year")
		s := strings.ToUpper(stringFromMap(item, "semester"))
		if y == "" || s == "" {
			continue
		}
		itemDefStart, itemDefEnd := computeDateRangeForPeriod(y, s)
		iStart := firstNonEmptyStr(stringFromMap(item, "startDate"), stringFromMap(item, "start_date"), itemDefStart)
		iEnd := firstNonEmptyStr(stringFromMap(item, "endDate"), stringFromMap(item, "end_date"), itemDefEnd)
		isMatch := y == activeYear && s == activeSem
		if isMatch {
			foundActive = true
			iStart = startDate
			iEnd = endDate
		}
		status := "ARSIP"
		if isMatch && !isClosed {
			status = "AKTIF"
		}
		id := firstNonEmptyStr(stringFromMap(item, "id"), fmt.Sprintf("p-%s-%s-%d", y, s, idx+1))
		normalizedHistory = append(normalizedHistory, map[string]interface{}{
			"id":         id,
			"year":       y,
			"semester":   s,
			"startDate":  iStart,
			"endDate":    iEnd,
			"kkm":        numberFromMap(item, "kkm", kkm),
			"status":     status,
			"is_expired": isDateExpired(iEnd, now),
		})
	}
	if !foundActive {
		entryStatus := "AKTIF"
		if isClosed {
			entryStatus = "ARSIP"
		}
		normalizedHistory = append([]map[string]interface{}{{
			"id":         fmt.Sprintf("p-%s-%s", activeYear, activeSem),
			"year":       activeYear,
			"semester":   activeSem,
			"startDate":  startDate,
			"endDate":    endDate,
			"kkm":        kkm,
			"status":     entryStatus,
			"is_expired": isDateExpired(endDate, now),
		}}, normalizedHistory...)
	}

	histYears := make([]string, 0, len(normalizedHistory)+1)
	histYears = append(histYears, activeYear)
	for _, hItem := range normalizedHistory {
		histYears = append(histYears, stringFromMap(hItem, "year"))
	}
	res["academic_years"] = mergeAcademicYearHistory(histYears, u.loadAcademicYearHistory(ctx))
	res["period_history"] = normalizedHistory
	return res, nil
}

func (u *useCase) SetAcademicPeriod(ctx context.Context, period map[string]interface{}) error {
	if period == nil {
		period = map[string]interface{}{}
	}
	now := time.Now()
	def := computeDefaultAcademicPeriod(now)
	year := firstNonEmptyStr(stringFromMap(period, "year"), stringFromMap(def, "year"))
	sem := strings.ToUpper(firstNonEmptyStr(stringFromMap(period, "semester"), stringFromMap(def, "semester")))
	defStart, defEnd := computeDateRangeForPeriod(year, sem)
	startDate := firstNonEmptyStr(stringFromMap(period, "startDate"), stringFromMap(period, "start_date"), defStart)
	endDate := firstNonEmptyStr(stringFromMap(period, "endDate"), stringFromMap(period, "end_date"), defEnd)
	kkm := numberFromMap(period, "kkm", 75)
	reqStatus := strings.ToUpper(strings.TrimSpace(stringFromMap(period, "status")))
	isClosing := reqStatus == "DITUTUP" || reqStatus == "ARSIP"

	var extraYears []string
	if prevPeriod, err := u.GetAcademicPeriod(ctx); err == nil && prevPeriod != nil {
		if prevY, ok := prevPeriod["year"].(string); ok && strings.TrimSpace(prevY) != "" {
			extraYears = append(extraYears, prevY)
		}
	}
	extraYears = append(extraYears, year)
	if len(extraYears) > 0 {
		history := mergeAcademicYearHistory(extraYears, u.loadAcademicYearHistory(ctx))
		if histBytes, hErr := json.Marshal(history); hErr == nil {
			_ = u.repo.SetSetting(ctx, "academic_year_history", string(histBytes))
		}
	}

	targetStatus := "AKTIF"
	historyEntryStatus := "AKTIF"
	if isClosing {
		targetStatus = "DITUTUP"
		historyEntryStatus = "ARSIP"
	}

	cleanPeriod := map[string]interface{}{
		"year":      year,
		"semester":  sem,
		"kkm":       kkm,
		"status":    targetStatus,
		"startDate": startDate,
		"endDate":   endDate,
	}

	// Upsert ke academic_period_history agar riwayat semester tersimpan persisten di DB
	existingHist := u.loadAcademicPeriodHistory(ctx)
	updatedHist := make([]map[string]interface{}, 0, len(existingHist)+1)
	updatedHist = append(updatedHist, map[string]interface{}{
		"id":        fmt.Sprintf("p-%s-%s", year, sem),
		"year":      year,
		"semester":  sem,
		"startDate": startDate,
		"endDate":   endDate,
		"kkm":       kkm,
		"status":    historyEntryStatus,
	})
	for _, item := range existingHist {
		if item == nil {
			continue
		}
		iy := stringFromMap(item, "year")
		is := strings.ToUpper(stringFromMap(item, "semester"))
		if iy == "" || is == "" || (iy == year && is == sem) {
			continue
		}
		iDefStart, iDefEnd := computeDateRangeForPeriod(iy, is)
		updatedHist = append(updatedHist, map[string]interface{}{
			"id":        firstNonEmptyStr(stringFromMap(item, "id"), fmt.Sprintf("p-%s-%s", iy, is)),
			"year":      iy,
			"semester":  is,
			"startDate": firstNonEmptyStr(stringFromMap(item, "startDate"), stringFromMap(item, "start_date"), iDefStart),
			"endDate":   firstNonEmptyStr(stringFromMap(item, "endDate"), stringFromMap(item, "end_date"), iDefEnd),
			"kkm":       numberFromMap(item, "kkm", kkm),
			"status":    "ARSIP",
		})
	}
	if histBytes, hErr := json.Marshal(updatedHist); hErr == nil {
		_ = u.repo.SetSetting(ctx, "academic_period_history", string(histBytes))
	}

	bytes, err := json.Marshal(cleanPeriod)
	if err != nil {
		return err
	}
	if err := u.repo.SetSetting(ctx, "academic_period", string(bytes)); err != nil {
		return err
	}

	actionCode := "UPDATE_ACADEMIC_PERIOD"
	actionDetail := fmt.Sprintf("Mengaktifkan T.A %s Semester %s (%s s/d %s, KKM %d).", year, sem, startDate, endDate, kkm)
	if isClosing {
		actionCode = "CLOSE_ACADEMIC_PERIOD"
		actionDetail = fmt.Sprintf("Mengakhiri & mengarsipkan T.A %s Semester %s (%s s/d %s).", year, sem, startDate, endDate)
	}

	_ = u.repo.InsertAuditLog(ctx, &domain.AuditLog{
		Actor:     "Admin Sekolah",
		ActorRole: "ADMIN",
		Action:    actionCode,
		Entity:    "ACADEMIC_PERIOD",
		Detail:    actionDetail,
		Category:  "IDENTITY",
	})
	return nil
}

func (u *useCase) ListAuditLogs(ctx context.Context, category, search string, limit int) ([]*domain.AuditLog, error) {
	return u.repo.ListAuditLogs(ctx, category, search, limit)
}
