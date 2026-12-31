package postgresql

import (
	"context"
	"errors"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/sso/sso-be/sso/module/auth/domain"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type cachedSetting struct {
	val       string
	expiresAt time.Time
}

type Repository struct {
	db             *gorm.DB
	settingCacheMu sync.RWMutex
	settingCache   map[string]cachedSetting
	roleCacheMu    sync.RWMutex
	roleCache      map[string]cachedSetting
}

func NewRepository(db *gorm.DB) domain.AuthRepository {
	_ = db.Exec("ALTER TABLE accounts ADD COLUMN IF NOT EXISTS initial_password VARCHAR(100);").Error
	_ = db.Exec("CREATE TABLE IF NOT EXISTS school_settings (key VARCHAR(64) PRIMARY KEY, value TEXT NOT NULL, updated_at TIMESTAMP NOT NULL DEFAULT NOW());").Error
	_ = db.Exec(`CREATE TABLE IF NOT EXISTS audit_logs (
		id VARCHAR(64) PRIMARY KEY,
		created_at TIMESTAMP NOT NULL DEFAULT NOW(),
		actor VARCHAR(150) NOT NULL DEFAULT '',
		actor_role VARCHAR(64) NOT NULL DEFAULT '',
		action VARCHAR(80) NOT NULL DEFAULT '',
		entity VARCHAR(80) NOT NULL DEFAULT '',
		detail TEXT NOT NULL DEFAULT '',
		category VARCHAR(40) NOT NULL DEFAULT 'AUTH'
	);`).Error
	_ = db.Exec("CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs (created_at DESC);").Error
	// Functional indexes untuk mempercepat login serentak ratusan siswa (<2ms, bebas full table scan)
	_ = db.Exec("CREATE INDEX IF NOT EXISTS idx_accounts_username_lower ON accounts (LOWER(TRIM(username)));").Error
	_ = db.Exec("CREATE INDEX IF NOT EXISTS idx_accounts_nisn_lower ON accounts (LOWER(TRIM(nisn)));").Error
	_ = db.Exec("CREATE INDEX IF NOT EXISTS idx_accounts_nim_nip_lower ON accounts (LOWER(TRIM(nim_nip)));").Error
	_ = db.Exec("CREATE INDEX IF NOT EXISTS idx_accounts_email_lower ON accounts (LOWER(TRIM(email)));").Error
	_ = db.Exec("CREATE INDEX IF NOT EXISTS idx_accounts_person_id ON accounts (person_id);").Error
	_ = db.Exec("CREATE INDEX IF NOT EXISTS idx_student_faces_user_id ON student_faces (user_id);").Error
	_ = db.Exec("CREATE INDEX IF NOT EXISTS idx_school_people_type_name ON school_people (person_type, full_name);").Error
	_ = db.Exec("CREATE INDEX IF NOT EXISTS idx_school_people_nisn ON school_people (nisn);").Error
	_ = db.Exec("CREATE INDEX IF NOT EXISTS idx_school_people_nip ON school_people (nip);").Error
	return &Repository{db: db}
}

func (r *Repository) getRoleNameCached(ctx context.Context, roleID string) string {
	key := strings.TrimSpace(roleID)
	if key == "" {
		return ""
	}
	now := time.Now()
	r.roleCacheMu.RLock()
	if r.roleCache != nil {
		if c, ok := r.roleCache[key]; ok && now.Before(c.expiresAt) {
			r.roleCacheMu.RUnlock()
			return c.val
		}
	}
	r.roleCacheMu.RUnlock()

	var role domain.Role
	if err := r.db.WithContext(ctx).Where("id = ?", key).First(&role).Error; err != nil {
		return ""
	}
	r.roleCacheMu.Lock()
	if r.roleCache == nil {
		r.roleCache = make(map[string]cachedSetting)
	}
	r.roleCache[key] = cachedSetting{val: role.Name, expiresAt: now.Add(5 * time.Minute)}
	r.roleCacheMu.Unlock()
	return role.Name
}

func (r *Repository) FindByUsername(ctx context.Context, username string) (*domain.Account, error) {
	var account domain.Account
	u := strings.TrimSpace(username)
	uLower := strings.ToLower(u)

	query := r.db.WithContext(ctx).Where(
		"LOWER(TRIM(username)) = ? OR LOWER(TRIM(email)) = ? OR LOWER(TRIM(nim_nip)) = ? OR LOWER(TRIM(nisn)) = ?",
		uLower, uLower, uLower, uLower,
	)

	err := query.First(&account).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}

	account.RoleName = r.getRoleNameCached(ctx, account.RoleId)
	if strings.EqualFold(strings.TrimSpace(account.Username), domain.CentralAdminUsername) {
		account.RoleName = "ADMIN"
	} else if isLegacyAdminRole(account.RoleName) {
		personType, err := r.getAccountPersonType(ctx, &account)
		if err != nil {
			return nil, err
		}
		account.PersonType = personType
	}

	var count int64
	_ = r.db.WithContext(ctx).Table("student_faces").Where("user_id = ?", account.Id).Count(&count).Error
	account.HasFace = count > 0

	if !strings.EqualFold(strings.TrimSpace(account.RoleName), "SISWA") {
		courseIDs, courseNames, _ := r.getTeacherCourses(ctx, account.Id)
		account.CourseIds = courseIDs
		account.CourseNames = courseNames

		classIDs, classCodes, _ := r.getTeacherClasses(ctx, account.Id)
		account.ClassIds = classIDs
		account.ClassCodes = classCodes

		account.Positions = r.getActivePositionCodes(ctx, account.Id)
	}

	if account.InitialPassword != "" {
		account.Password = account.InitialPassword
	}

	// Sinkronkan class_name terbaru dari tabel master school_people (mencegah jadwal ujian siswa kosong)
	r.syncClassNameFromSchoolPeople(ctx, &account)

	return &account, nil
}

func (r *Repository) getActivePositionCodes(ctx context.Context, userID string) []string {
	uid := strings.TrimSpace(userID)
	if uid == "" {
		return nil
	}
	var rows []string
	err := r.db.WithContext(ctx).
		Table("school_positions").
		Select("DISTINCT UPPER(TRIM(position_code))").
		Where("user_id = ? AND is_active = TRUE", uid).
		Scan(&rows).Error
	if err != nil || len(rows) == 0 {
		return nil
	}
	seen := make(map[string]struct{}, len(rows))
	out := make([]string, 0, len(rows))
	for _, code := range rows {
		c := strings.ToUpper(strings.TrimSpace(code))
		if c == "" {
			continue
		}
		if _, ok := seen[c]; ok {
			continue
		}
		seen[c] = struct{}{}
		out = append(out, c)
	}
	sort.Strings(out)
	return out
}

func isLegacyAdminRole(role string) bool {
	switch strings.ToUpper(strings.TrimSpace(role)) {
	case "SUPER_ADMIN", "ADMIN", "ADMIN_RAPOR", "ADMIN_PERPUS", "ADMIN_ABSENSI", "ADMIN_PROKTOR":
		return true
	default:
		return false
	}
}

func (r *Repository) getAccountPersonType(ctx context.Context, account *domain.Account) (string, error) {
	if account == nil {
		return "", nil
	}

	type schoolPerson struct {
		PersonType string `gorm:"column:person_type"`
	}
	find := func(query string, args ...interface{}) (string, bool, error) {
		var person schoolPerson
		err := r.db.WithContext(ctx).
			Table("school_people").
			Select("person_type").
			Where(query, args...).
			First(&person).Error
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return "", false, nil
		}
		if err != nil {
			return "", false, err
		}
		return strings.ToUpper(strings.TrimSpace(person.PersonType)), true, nil
	}

	identifier := strings.TrimSpace(account.NimNip)
	if identifier == "" {
		identifier = strings.TrimSpace(account.Nisn)
	}
	if identifier != "" {
		if personType, found, err := find("nip = ? OR nisn = ?", identifier, identifier); err != nil || found {
			return personType, err
		}
	}
	if personID := strings.TrimSpace(account.PersonID); personID != "" && personID != strings.TrimSpace(account.Id) {
		if personType, found, err := find("id = ?", personID); err != nil || found {
			return personType, err
		}
	}
	return "", nil
}

func (r *Repository) syncClassNameFromSchoolPeople(ctx context.Context, account *domain.Account) {
	if account == nil {
		return
	}
	var sp struct {
		ClassName string `gorm:"column:class_name"`
		NISN      string `gorm:"column:nisn"`
	}
	q := r.db.WithContext(ctx).Table("school_people").Select("class_name, nisn")
	matched := false
	if strings.TrimSpace(account.PersonID) != "" {
		if err := q.Where("id = ?", account.PersonID).First(&sp).Error; err == nil {
			matched = true
		}
	}
	if !matched && strings.TrimSpace(account.Nisn) != "" {
		if err := r.db.WithContext(ctx).Table("school_people").Select("class_name, nisn").Where("nisn = ?", strings.TrimSpace(account.Nisn)).First(&sp).Error; err == nil {
			matched = true
		}
	}
	if !matched && strings.TrimSpace(account.NimNip) != "" {
		if err := r.db.WithContext(ctx).Table("school_people").Select("class_name, nisn").Where("nisn = ? OR nip = ?", strings.TrimSpace(account.NimNip), strings.TrimSpace(account.NimNip)).First(&sp).Error; err == nil {
			matched = true
		}
	}
	// Fallback berdasarkan nama lengkap HANYA jika class_name akun benar-benar masih kosong
	// (mencegah dua siswa bernama sama di kelas 7 & kelas 8 saling menimpa kelasnya!)
	if !matched && strings.TrimSpace(account.ClassName) == "" && strings.TrimSpace(account.FullName) != "" && strings.EqualFold(strings.TrimSpace(account.RoleName), "SISWA") {
		if err := r.db.WithContext(ctx).Table("school_people").Select("class_name, nisn").Where("person_type = 'SISWA' AND LOWER(TRIM(full_name)) = LOWER(TRIM(?))", account.FullName).First(&sp).Error; err == nil {
			matched = true
		}
	}
	if matched && strings.TrimSpace(sp.ClassName) != "" && strings.TrimSpace(sp.ClassName) != strings.TrimSpace(account.ClassName) {
		account.ClassName = strings.TrimSpace(sp.ClassName)
		_ = r.db.WithContext(ctx).Model(&domain.Account{}).Where("id = ?", account.Id).Update("class_name", account.ClassName).Error
	}
	if matched && strings.TrimSpace(sp.NISN) != "" && strings.TrimSpace(account.Nisn) == "" {
		account.Nisn = strings.TrimSpace(sp.NISN)
	}
}

func (r *Repository) FindAccountByID(ctx context.Context, id string) (*domain.Account, error) {
	var account domain.Account
	err := r.db.WithContext(ctx).Where("id = ? OR person_id = ? OR username = ? OR nim_nip = ?", id, id, id, id).First(&account).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}

	account.RoleName = r.getRoleNameCached(ctx, account.RoleId)

	var count int64
	_ = r.db.WithContext(ctx).Table("student_faces").Where("user_id = ?", account.Id).Count(&count).Error
	account.HasFace = count > 0

	if !strings.EqualFold(strings.TrimSpace(account.RoleName), "SISWA") {
		courseIDs, courseNames, _ := r.getTeacherCourses(ctx, account.Id)
		account.CourseIds = courseIDs
		account.CourseNames = courseNames

		classIDs, classCodes, _ := r.getTeacherClasses(ctx, account.Id)
		account.ClassIds = classIDs
		account.ClassCodes = classCodes

		account.Positions = r.getActivePositionCodes(ctx, account.Id)
	}

	if account.InitialPassword != "" {
		account.Password = account.InitialPassword
	}

	// Sinkronkan class_name terbaru dari tabel master school_people (mencegah jadwal ujian siswa kosong)
	r.syncClassNameFromSchoolPeople(ctx, &account)

	return &account, nil
}

func (r *Repository) FindAllAccounts(ctx context.Context, roleName string) ([]*domain.Account, error) {
	var accounts []*domain.Account
	query := r.db.WithContext(ctx).Table("accounts")

	if roleName != "" {
		var role domain.Role
		if err := r.db.WithContext(ctx).Where("UPPER(name) = UPPER(?)", roleName).First(&role).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return []*domain.Account{}, nil
			}
			return nil, err
		}
		query = query.Where("accounts.role_id = ?", role.Id)
	}

	err := query.Order("created_at DESC").Find(&accounts).Error
	if err != nil {
		return nil, err
	}

	for _, a := range accounts {
		var role domain.Role
		_ = r.db.WithContext(ctx).Where("id = ?", a.RoleId).First(&role).Error
		a.RoleName = role.Name

		var count int64
		_ = r.db.WithContext(ctx).Table("student_faces").Where("user_id = ?", a.Id).Count(&count).Error
		a.HasFace = count > 0

		courseIDs, courseNames, _ := r.getTeacherCourses(ctx, a.Id)
		a.CourseIds = courseIDs
		a.CourseNames = courseNames

		classIDs, classCodes, _ := r.getTeacherClasses(ctx, a.Id)
		a.ClassIds = classIDs
		a.ClassCodes = classCodes

		if a.InitialPassword != "" {
			a.Password = a.InitialPassword
		}
	}

	return accounts, nil
}

func (r *Repository) StoreAccount(ctx context.Context, account *domain.Account) error {
	if account.Id == "" {
		account.Id = uuid.New().String()
	}
	if account.InitialPassword == "" && account.Password != "" {
		account.InitialPassword = account.Password
	}
	err := r.db.WithContext(ctx).Create(account).Error
	if err != nil {
		return err
	}
	if len(account.CourseIds) > 0 {
		_ = r.AssignTeacherCourses(ctx, account.Id, account.CourseIds)
	}
	if len(account.ClassIds) > 0 {
		_ = r.AssignTeacherClasses(ctx, account.Id, account.ClassIds)
	}
	return nil
}

func (r *Repository) UpdateAccount(ctx context.Context, account *domain.Account) error {
	if account.Password != "" && account.InitialPassword == "" {
		account.InitialPassword = account.Password
	}
	err := r.db.WithContext(ctx).Model(&domain.Account{}).Where("id = ?", account.Id).Updates(account).Error
	if err != nil {
		return err
	}
	if account.CourseIds != nil {
		_ = r.AssignTeacherCourses(ctx, account.Id, account.CourseIds)
	}
	if account.ClassIds != nil {
		_ = r.AssignTeacherClasses(ctx, account.Id, account.ClassIds)
	}
	return nil
}

func (r *Repository) DeleteAccount(ctx context.Context, id string) error {
	return r.db.WithContext(ctx).Where("id = ?", id).Delete(&domain.Account{}).Error
}

func (r *Repository) AssignTeacherCourses(ctx context.Context, teacherId string, courseIds []string) error {
	_ = r.db.WithContext(ctx).Where("teacher_id = ?", teacherId).Delete(&domain.TeacherCourse{}).Error

	for _, cID := range courseIds {
		if cID == "" {
			continue
		}
		tc := domain.TeacherCourse{
			Id:        uuid.New().String(),
			TeacherId: teacherId,
			CourseId:  cID,
		}
		_ = r.db.WithContext(ctx).Create(&tc).Error
	}
	return nil
}

func (r *Repository) GetTeacherCourseIDs(ctx context.Context, teacherId string) ([]string, error) {
	cIDs, _, err := r.getTeacherCourses(ctx, teacherId)
	return cIDs, err
}

func (r *Repository) getTeacherCourses(ctx context.Context, teacherId string) ([]string, []string, error) {
	type Result struct {
		CourseId   string
		CourseName string
	}
	var results []Result
	err := r.db.WithContext(ctx).Table("teacher_courses tc").
		Select("tc.course_id, c.name as course_name").
		Joins("JOIN courses c ON c.id = tc.course_id").
		Where("tc.teacher_id = ?", teacherId).
		Scan(&results).Error

	if err != nil {
		return nil, nil, err
	}

	var ids []string
	var names []string
	for _, res := range results {
		ids = append(ids, res.CourseId)
		names = append(names, res.CourseName)
	}
	return ids, names, nil
}

func (r *Repository) AssignTeacherClasses(ctx context.Context, teacherId string, classIds []string) error {
	_ = r.db.WithContext(ctx).Where("teacher_id = ?", teacherId).Delete(&domain.TeacherClass{}).Error

	for _, cID := range classIds {
		if cID == "" {
			continue
		}
		tc := domain.TeacherClass{
			Id:        uuid.New().String(),
			TeacherId: teacherId,
			ClassId:   cID,
		}
		_ = r.db.WithContext(ctx).Create(&tc).Error
	}
	return nil
}

func (r *Repository) GetTeacherClassIDs(ctx context.Context, teacherId string) ([]string, error) {
	cIDs, _, err := r.getTeacherClasses(ctx, teacherId)
	return cIDs, err
}

func (r *Repository) getTeacherClasses(ctx context.Context, teacherId string) ([]string, []string, error) {
	type Result struct {
		ClassId   string
		ClassCode string
	}
	var results []Result
	err := r.db.WithContext(ctx).Table("teacher_classes tc").
		Select("tc.class_id, c.class_code").
		Joins("JOIN classes c ON c.id = tc.class_id").
		Where("tc.teacher_id = ?", teacherId).
		Scan(&results).Error

	if err != nil {
		return nil, nil, err
	}

	var ids []string
	var codes []string
	for _, res := range results {
		ids = append(ids, res.ClassId)
		codes = append(codes, res.ClassCode)
	}
	return ids, codes, nil
}

func (r *Repository) FindAllRoles(ctx context.Context) ([]*domain.Role, error) {
	var roles []*domain.Role
	err := r.db.WithContext(ctx).Find(&roles).Error
	return roles, err
}

func (r *Repository) FindRoleByID(ctx context.Context, id string) (*domain.Role, error) {
	var role domain.Role
	err := r.db.WithContext(ctx).Where("id = ? OR UPPER(name) = UPPER(?)", id, id).First(&role).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	return &role, err
}

func (r *Repository) ResetPassword(ctx context.Context, id string, newPasswordHash string, rawPassword ...string) error {
	updates := map[string]interface{}{
		"password_hash": newPasswordHash,
		"updated_at":    time.Now(),
	}
	if len(rawPassword) > 0 && rawPassword[0] != "" {
		updates["initial_password"] = rawPassword[0]
	}
	result := r.db.WithContext(ctx).Model(&domain.Account{}).Where("id = ? OR person_id = ? OR username = ? OR nim_nip = ?", id, id, id, id).Updates(updates)
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected == 0 {
		return errors.New("akun tidak ditemukan")
	}
	return nil
}

func (r *Repository) UpdateProfile(ctx context.Context, id string, req domain.UpdateProfileRequest, newPasswordHash string) (*domain.Account, error) {
	updates := map[string]interface{}{
		"updated_at": time.Now(),
	}
	if req.Username != "" {
		updates["username"] = req.Username
	}
	if req.FullName != "" {
		updates["full_name"] = req.FullName
	}
	if req.Email != "" {
		updates["email"] = req.Email
	}
	if req.Phone != "" {
		updates["phone"] = req.Phone
	}
	if req.PhotoUrl != "" {
		updates["photo_url"] = req.PhotoUrl
	}
	if newPasswordHash != "" {
		updates["password_hash"] = newPasswordHash
		if req.NewPassword != "" {
			updates["initial_password"] = req.NewPassword
		}
	}

	err := r.db.WithContext(ctx).Model(&domain.Account{}).Where("id = ?", id).Updates(updates).Error
	if err != nil {
		return nil, err
	}

	// Sinkronisasi perubahan profil (nama, email, no HP) langsung ke tabel master civitas school_people
	// agar Superadmin di SSO langsung melihat pembaruan data kontak guru/staf
	peopleUpdates := map[string]interface{}{
		"updated_at": time.Now(),
	}
	if req.FullName != "" {
		peopleUpdates["full_name"] = req.FullName
	}
	if req.Email != "" {
		peopleUpdates["email"] = req.Email
	}
	if req.Phone != "" {
		peopleUpdates["phone"] = req.Phone
	}
	if len(peopleUpdates) > 1 {
		_ = r.db.WithContext(ctx).Table("school_people").
			Where("id = ? OR id = (SELECT person_id FROM accounts WHERE id = ?)", id, id).
			Updates(peopleUpdates).Error
	}

	return r.FindAccountByID(ctx, id)
}

func (r *Repository) GetSetting(ctx context.Context, key string) (string, error) {
	k := strings.Clone(key)
	now := time.Now()
	r.settingCacheMu.RLock()
	if r.settingCache != nil {
		if entry, ok := r.settingCache[k]; ok && now.Before(entry.expiresAt) {
			r.settingCacheMu.RUnlock()
			return entry.val, nil
		}
	}
	r.settingCacheMu.RUnlock()

	var val struct {
		Value string `gorm:"column:value"`
	}
	err := r.db.WithContext(ctx).Table("school_settings").Select("value").Where("key = ?", k).First(&val).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return "", nil
	}
	if err == nil {
		r.settingCacheMu.Lock()
		if r.settingCache == nil {
			r.settingCache = make(map[string]cachedSetting)
		}
		r.settingCache[k] = cachedSetting{val: val.Value, expiresAt: now.Add(60 * time.Second)}
		r.settingCacheMu.Unlock()
	}
	return val.Value, err
}

func (r *Repository) SetSetting(ctx context.Context, key string, value string) error {
	err := r.db.WithContext(ctx).Exec(
		"INSERT INTO school_settings (key, value, updated_at) VALUES (?, ?, NOW()) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()",
		key, value,
	).Error
	if err == nil {
		r.settingCacheMu.Lock()
		if r.settingCache != nil {
			delete(r.settingCache, key)
		}
		r.settingCacheMu.Unlock()
	}
	return err
}

func (r *Repository) InsertAuditLog(ctx context.Context, entry *domain.AuditLog) error {
	if entry == nil {
		return nil
	}
	if strings.TrimSpace(entry.ID) == "" {
		entry.ID = "log-" + uuid.New().String()
	}
	if entry.CreatedAt.IsZero() {
		entry.CreatedAt = time.Now()
	}
	return r.db.WithContext(ctx).Create(entry).Error
}

func (r *Repository) ListAuditLogs(ctx context.Context, category, search string, limit int) ([]*domain.AuditLog, error) {
	if limit <= 0 || limit > 200 {
		limit = 100
	}
	var list []*domain.AuditLog
	q := r.db.WithContext(ctx).Model(&domain.AuditLog{})
	cat := strings.ToUpper(strings.TrimSpace(category))
	if cat != "" && cat != "ALL" {
		q = q.Where("UPPER(category) = ?", cat)
	}
	if kw := strings.TrimSpace(search); kw != "" {
		like := "%" + kw + "%"
		q = q.Where("(actor ILIKE ? OR action ILIKE ? OR entity ILIKE ? OR detail ILIKE ?)", like, like, like, like)
	}
	if err := q.Order("created_at DESC").Limit(limit).Find(&list).Error; err != nil {
		return nil, err
	}
	for _, item := range list {
		if !item.CreatedAt.IsZero() {
			item.Timestamp = item.CreatedAt.In(time.Local).Format("02/01/2006 15.04.05")
		}
	}
	return list, nil
}
