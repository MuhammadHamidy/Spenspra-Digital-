package ssoclient

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"strings"
	"sync"
	"time"
)

type Person struct {
	ID           string `json:"id"`
	PersonType   string `json:"person_type"`
	FullName     string `json:"full_name"`
	NIP          string `json:"nip"`
	NISN         string `json:"nisn"`
	ClassName    string `json:"class_name"`
	Email        string `json:"email"`
	Phone        string `json:"phone"`
	ParentPhone  string `json:"parent_phone"`
	ParentName   string `json:"parent_name"`
	BarcodeToken string `json:"barcode_token"`
	IsActive     bool   `json:"is_active"`
}

type Course struct {
	ID          string         `json:"id"`
	Code        string         `json:"code"`
	Name        string         `json:"name"`
	SKS         int            `json:"sks"`
	JPPerGrade  map[string]int `json:"jp_per_grade,omitempty"`
	Description string         `json:"description"`
}

// ResolveJP mengembalikan JP per minggu untuk tingkat tertentu ("7"/"8"/"9"),
// atau fallback ke nilai default SKS bila belum diatur per tingkat.
func (c Course) ResolveJP(grade string) int {
	up := strings.ToUpper(strings.TrimSpace(grade))
	up = strings.TrimSpace(strings.TrimPrefix(up, "KELAS"))
	var key string
	switch {
	case strings.HasPrefix(up, "IX") || strings.HasPrefix(up, "9"):
		key = "9"
	case strings.HasPrefix(up, "VIII") || strings.HasPrefix(up, "8"):
		key = "8"
	case strings.HasPrefix(up, "VII") || strings.HasPrefix(up, "7"):
		key = "7"
	}
	if key != "" && len(c.JPPerGrade) > 0 {
		if v := c.JPPerGrade[key]; v > 0 {
			return v
		}
	}
	return c.SKS
}

type SchoolPosition struct {
	ID           string `json:"id"`
	UserID       string `json:"user_id"`
	PersonID     string `json:"person_id"`
	UserName     string `json:"username"`
	UserFullName string `json:"user_full_name"`
	PositionCode string `json:"position_code"`
	PositionName string `json:"position_name"`
	ScopeLabel   string `json:"scope_label"`
	Scope        string `json:"scope"`
	AcademicYear string `json:"academic_year"`
	IsActive     bool   `json:"is_active"`
}

func (p SchoolPosition) EffectiveScope() string {
	if s := strings.TrimSpace(p.ScopeLabel); s != "" {
		return s
	}
	return strings.TrimSpace(p.Scope)
}

type SchoolClass struct {
	ID           string `json:"id"`
	Code         string `json:"code"`
	ClassCode    string `json:"class_code"`
	Name         string `json:"name"`
	GradeLevel   string `json:"grade_level"`
	CourseID     string `json:"course_id,omitempty"`
	CourseCode   string `json:"course_code,omitempty"`
	CourseName   string `json:"course_name,omitempty"`
	TeacherID    string `json:"teacher_id,omitempty"`
	DosenID      string `json:"dosen_id,omitempty"`
	TeacherName  string `json:"teacher_name,omitempty"`
	AcademicYear string `json:"academic_year,omitempty"`
	Room         string `json:"room,omitempty"`
	Homeroom     string `json:"homeroom,omitempty"`
}

type AcademicPeriod struct {
	Year           string   `json:"year"`
	Semester       string   `json:"semester"`
	StartDate      string   `json:"start_date"`
	EndDate        string   `json:"end_date"`
	StartDateCamel string   `json:"startDate,omitempty"`
	EndDateCamel   string   `json:"endDate,omitempty"`
	KKM            int      `json:"kkm"`
	AcademicYears  []string `json:"academic_years,omitempty"`
}

type CalendarEvent struct {
	ID             string `json:"id"`
	Title          string `json:"title"`
	Category       string `json:"category"`
	StartDate      string `json:"start_date"`
	EndDate        string `json:"end_date"`
	Description    string `json:"description"`
	IsNonEffective *bool  `json:"is_non_effective,omitempty"`
}

type GradeComponentInput struct {
	ComponentCode  string  `json:"component_code"`
	ComponentLabel string  `json:"component_label"`
	WeightPct      float64 `json:"weight_pct"`
	SourceType     string  `json:"source_type"`
	DisplayOrder   int     `json:"display_order"`
}

type SaveGradeConfigRequest struct {
	AcademicYear string                `json:"academic_year"`
	Semester     string                `json:"semester"`
	SubjectCode  string                `json:"subject_code"`
	SubjectName  string                `json:"subject_name"`
	ClassName    string                `json:"class_name"`
	TeacherSsoID string                `json:"teacher_sso_id"`
	SourceDocID  *string               `json:"source_doc_id,omitempty"`
	Components   []GradeComponentInput `json:"components"`
}

type RaporAttendanceItem struct {
	StudentID  string `json:"student_id"`
	AcademicYr string `json:"academic_year"`
	Semester   string `json:"semester"`
	Sakit      int    `json:"sakit"`
	Izin       int    `json:"izin"`
	Alpha      int    `json:"alpha"`
}

type authCtxKey struct{}

// WithAuthHeader menyimpan Authorization header pemanggil ke context untuk panggilan lintas layanan.
func WithAuthHeader(ctx context.Context, authHeader string) context.Context {
	return context.WithValue(ctx, authCtxKey{}, strings.TrimSpace(authHeader))
}

// AuthHeaderFromContext mengambil Authorization header dari context jika tersedia.
func AuthHeaderFromContext(ctx context.Context) string {
	if ctx == nil {
		return ""
	}
	if v, ok := ctx.Value(authCtxKey{}).(string); ok {
		return v
	}
	return ""
}

type cachedEntry struct {
	data      interface{}
	expiresAt time.Time
}

type Client struct {
	ssoBaseURL   string
	raporBaseURL string
	httpClient   *http.Client

	mu    sync.RWMutex
	cache map[string]cachedEntry
}

func NewClient() *Client {
	ssoURL := strings.TrimSpace(os.Getenv("SSO_API_URL"))
	if ssoURL == "" {
		ssoURL = "http://sso-api:8080"
	}
	raporURL := strings.TrimSpace(os.Getenv("RAPOR_API_URL"))
	if raporURL == "" {
		raporURL = "http://rapor-api:8080"
	}
	return &Client{
		ssoBaseURL:   strings.TrimRight(ssoURL, "/"),
		raporBaseURL: strings.TrimRight(raporURL, "/"),
		httpClient:   &http.Client{Timeout: 12 * time.Second},
		cache:        make(map[string]cachedEntry),
	}
}

func NewClientWithURLs(ssoURL, raporURL string) *Client {
	return &Client{
		ssoBaseURL:   strings.TrimRight(strings.TrimSpace(ssoURL), "/"),
		raporBaseURL: strings.TrimRight(strings.TrimSpace(raporURL), "/"),
		httpClient:   &http.Client{Timeout: 12 * time.Second},
		cache:        make(map[string]cachedEntry),
	}
}

func (c *Client) getCache(key string) (interface{}, bool) {
	c.mu.RLock()
	defer c.mu.RUnlock()
	ent, ok := c.cache[key]
	if !ok || time.Now().After(ent.expiresAt) {
		return nil, false
	}
	return ent.data, true
}

func (c *Client) setCache(key string, val interface{}, ttl time.Duration) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.cache[key] = cachedEntry{data: val, expiresAt: time.Now().Add(ttl)}
}

func (c *Client) doJSON(ctx context.Context, method, fullURL, authHeader string, body interface{}, out interface{}) error {
	var reader io.Reader
	if body != nil {
		raw, err := json.Marshal(body)
		if err != nil {
			return err
		}
		reader = bytes.NewReader(raw)
	}
	req, err := http.NewRequestWithContext(ctx, method, fullURL, reader)
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	if strings.TrimSpace(authHeader) != "" {
		req.Header.Set("Authorization", strings.TrimSpace(authHeader))
	}

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	rawResp, _ := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return fmt.Errorf("upstream %s HTTP %d: %s", fullURL, resp.StatusCode, strings.TrimSpace(string(rawResp)))
	}
	if out != nil && len(rawResp) > 0 {
		return json.Unmarshal(rawResp, out)
	}
	return nil
}

func (c *Client) ListPeople(ctx context.Context, authHeader, personType string) ([]Person, error) {
	pt := strings.ToUpper(strings.TrimSpace(personType))
	cacheKey := "people:" + pt
	if authHeader == "" {
		if v, ok := c.getCache(cacheKey); ok {
			return v.([]Person), nil
		}
	}

	u := c.ssoBaseURL + "/api/master/people"
	if pt != "" {
		u += "?person_type=" + url.QueryEscape(pt)
	}
	var env struct {
		Success bool     `json:"success"`
		Data    []Person `json:"data"`
	}
	if err := c.doJSON(ctx, http.MethodGet, u, authHeader, nil, &env); err != nil {
		return nil, err
	}
	c.setCache(cacheKey, env.Data, 45*time.Second)
	return env.Data, nil
}

func (c *Client) ListPublicTeachers(ctx context.Context) ([]Person, error) {
	cacheKey := "public_teachers"
	if v, ok := c.getCache(cacheKey); ok {
		return v.([]Person), nil
	}
	var env struct {
		Success bool     `json:"success"`
		Data    []Person `json:"data"`
	}
	if err := c.doJSON(ctx, http.MethodGet, c.ssoBaseURL+"/api/public/teachers", "", nil, &env); err != nil {
		return nil, err
	}
	c.setCache(cacheKey, env.Data, 60*time.Second)
	return env.Data, nil
}

func (c *Client) ListTeachers(ctx context.Context, authHeader string) ([]Person, error) {
	all, err := c.ListPeople(ctx, authHeader, "")
	if err != nil {
		return nil, err
	}
	out := make([]Person, 0)
	for _, p := range all {
		pt := strings.ToUpper(strings.TrimSpace(p.PersonType))
		if pt == "GURU" || pt == "KEPALA_SEKOLAH" || pt == "WALI_KELAS" || pt == "PENDIDIK" {
			out = append(out, p)
		}
	}
	return out, nil
}

func BuildClassVariants(className string) []string {
	cleaned := strings.TrimSpace(strings.TrimPrefix(strings.TrimPrefix(className, "Kelas"), "kelas"))
	cleaned = strings.TrimSpace(cleaned)
	if cleaned == "" {
		return nil
	}

	set := make(map[string]bool)
	add := func(v string) {
		v = strings.TrimSpace(v)
		if v != "" {
			set[strings.ToUpper(v)] = true
		}
	}
	add(className)
	add(cleaned)
	add("Kelas " + cleaned)

	roman := cleaned
	if strings.HasPrefix(roman, "7") {
		roman = strings.Replace(roman, "7", "VII-", 1)
	} else if strings.HasPrefix(roman, "8") {
		roman = strings.Replace(roman, "8", "VIII-", 1)
	} else if strings.HasPrefix(roman, "9") {
		roman = strings.Replace(roman, "9", "IX-", 1)
	}
	add(roman)
	add("Kelas " + roman)
	add(strings.ReplaceAll(roman, "-", " "))
	add(strings.ReplaceAll(roman, "-", ""))

	arabic := strings.ToUpper(cleaned)
	for _, pair := range [][2]string{
		{"VII-", "7"}, {"VIII-", "8"}, {"IX-", "9"},
		{"VII ", "7"}, {"VIII ", "8"}, {"IX ", "9"},
	} {
		if strings.HasPrefix(arabic, pair[0]) {
			arabic = strings.Replace(arabic, pair[0], pair[1], 1)
			break
		}
	}
	add(arabic)
	add("Kelas " + arabic)

	out := make([]string, 0, len(set))
	for k := range set {
		out = append(out, k)
	}
	return out
}

func (c *Client) ListStudentsByClass(ctx context.Context, authHeader, className string) ([]Person, error) {
	students, err := c.ListPeople(ctx, authHeader, "SISWA")
	if err != nil {
		return nil, err
	}
	variants := BuildClassVariants(className)
	vSet := make(map[string]bool, len(variants))
	for _, v := range variants {
		vSet[strings.ToUpper(strings.TrimSpace(v))] = true
	}

	out := make([]Person, 0)
	for _, st := range students {
		if !st.IsActive {
			continue
		}
		if len(vSet) == 0 || vSet[strings.ToUpper(strings.TrimSpace(st.ClassName))] {
			out = append(out, st)
		}
	}
	return out, nil
}

func (c *Client) FindStudent(ctx context.Context, authHeader, idOrNISNOrBarcode string) (*Person, error) {
	needle := strings.TrimSpace(idOrNISNOrBarcode)
	if needle == "" {
		return nil, nil
	}
	students, err := c.ListPeople(ctx, authHeader, "SISWA")
	if err != nil {
		return nil, err
	}
	for i := range students {
		st := &students[i]
		if strings.EqualFold(st.ID, needle) ||
			strings.EqualFold(st.NISN, needle) ||
			(st.BarcodeToken != "" && strings.EqualFold(st.BarcodeToken, needle)) {
			return st, nil
		}
	}
	return nil, nil
}

func (c *Client) ResolveBarcode(ctx context.Context, token string) (*Person, error) {
	var env struct {
		Success bool    `json:"success"`
		Data    *Person `json:"data"`
	}
	err := c.doJSON(ctx, http.MethodPost, c.ssoBaseURL+"/api/barcode/resolve", "", map[string]string{
		"token": strings.TrimSpace(token),
	}, &env)
	if err != nil {
		return nil, err
	}
	return env.Data, nil
}

func (c *Client) ListCourses(ctx context.Context, authHeader string) ([]Course, error) {
	if v, ok := c.getCache("courses"); ok {
		return v.([]Course), nil
	}
	var env struct {
		Success bool     `json:"success"`
		Data    []Course `json:"data"`
	}
	var err error
	if strings.TrimSpace(c.raporBaseURL) != "" {
		err = c.doJSON(ctx, http.MethodGet, c.raporBaseURL+"/api/school/courses", authHeader, nil, &env)
	} else {
		err = fmt.Errorf("raporBaseURL kosong")
	}
	if err != nil && strings.TrimSpace(c.ssoBaseURL) != "" && c.ssoBaseURL != c.raporBaseURL {
		err = c.doJSON(ctx, http.MethodGet, c.ssoBaseURL+"/api/school/courses", authHeader, nil, &env)
	}
	if err != nil {
		return nil, err
	}
	if len(env.Data) > 0 {
		c.setCache("courses", env.Data, 60*time.Second)
	}
	return env.Data, nil
}

func (c *Client) ListMyPositions(ctx context.Context, authHeader string) ([]SchoolPosition, error) {
	var env struct {
		Success bool             `json:"success"`
		Data    []SchoolPosition `json:"data"`
	}
	if err := c.doJSON(ctx, http.MethodGet, c.ssoBaseURL+"/api/me/positions", authHeader, nil, &env); err != nil {
		return nil, err
	}
	return env.Data, nil
}

func (c *Client) ListSchoolPositions(ctx context.Context, authHeader, positionCode string) ([]SchoolPosition, error) {
	pc := strings.ToUpper(strings.TrimSpace(positionCode))
	cacheKey := "positions:" + pc
	if v, ok := c.getCache(cacheKey); ok {
		return v.([]SchoolPosition), nil
	}
	u := c.ssoBaseURL + "/api/admin/positions"
	if pc != "" {
		u += "?position_code=" + url.QueryEscape(pc)
	}
	var env struct {
		Success bool             `json:"success"`
		Data    []SchoolPosition `json:"data"`
	}
	if err := c.doJSON(ctx, http.MethodGet, u, authHeader, nil, &env); err != nil {
		return nil, err
	}
	if len(env.Data) > 0 {
		c.setCache(cacheKey, env.Data, 45*time.Second)
	}
	return env.Data, nil
}

type RaporTeacher struct {
	ID        string `json:"id"`
	FullName  string `json:"full_name"`
	Name      string `json:"name"`
	NIP       string `json:"nip"`
	NimNip    string `json:"nim_nip"`
	ClassName string `json:"class_name"`
}

func (c *Client) ListRaporTeachers(ctx context.Context, authHeader string) ([]RaporTeacher, error) {
	if v, ok := c.getCache("rapor_teachers"); ok {
		return v.([]RaporTeacher), nil
	}
	u := c.raporBaseURL + "/api/school/teachers"
	var rawEnv struct {
		Success bool            `json:"success"`
		Data    json.RawMessage `json:"data"`
	}
	if err := c.doJSON(ctx, http.MethodGet, u, authHeader, nil, &rawEnv); err != nil {
		return nil, err
	}
	if len(rawEnv.Data) == 0 {
		return nil, nil
	}
	var list []RaporTeacher
	if err := json.Unmarshal(rawEnv.Data, &list); err != nil {
		var wrapped struct {
			Teachers []RaporTeacher `json:"teachers"`
		}
		if wErr := json.Unmarshal(rawEnv.Data, &wrapped); wErr != nil {
			return nil, err
		}
		list = wrapped.Teachers
	}
	if len(list) > 0 {
		c.setCache("rapor_teachers", list, 45*time.Second)
	}
	return list, nil
}

func (c *Client) FindHomeroomTeacherForClass(ctx context.Context, authHeader, className string) (string, string) {
	variants := BuildClassVariants(className)
	if len(variants) == 0 {
		return "", ""
	}
	vSet := make(map[string]bool, len(variants))
	for _, v := range variants {
		vSet[strings.ToUpper(strings.TrimSpace(v))] = true
	}

	// Source 1: Authoritative SSO Struktur Jabatan (WALI_KELAS)
	if positions, err := c.ListSchoolPositions(ctx, authHeader, "WALI_KELAS"); err == nil {
		for _, pos := range positions {
			if !pos.IsActive {
				continue
			}
			for _, sv := range BuildClassVariants(pos.EffectiveScope()) {
				if vSet[strings.ToUpper(strings.TrimSpace(sv))] {
					if name := strings.TrimSpace(pos.UserFullName); name != "" {
						return strings.TrimSpace(pos.UserID), name
					}
				}
			}
		}
	}

	// Source 2: Authoritative e-Rapor Penetapan Wali Kelas (/api/school/teachers)
	if teachers, err := c.ListRaporTeachers(ctx, authHeader); err == nil {
		for _, t := range teachers {
			if strings.TrimSpace(t.ClassName) == "" {
				continue
			}
			for _, tv := range BuildClassVariants(t.ClassName) {
				if vSet[strings.ToUpper(strings.TrimSpace(tv))] {
					name := strings.TrimSpace(t.FullName)
					if name == "" {
						name = strings.TrimSpace(t.Name)
					}
					if name != "" {
						return strings.TrimSpace(t.ID), name
					}
				}
			}
		}
	}

	// Source 3: Explicit Homeroom field only (NEVER cls.TeacherName, which is a subject teacher!)
	if classes, err := c.ListClasses(ctx, authHeader); err == nil {
		for _, cls := range classes {
			matched := false
			for _, candidate := range []string{cls.Name, cls.Code, cls.ClassCode} {
				for _, cv := range BuildClassVariants(candidate) {
					if vSet[strings.ToUpper(strings.TrimSpace(cv))] {
						matched = true
						break
					}
				}
				if matched {
					break
				}
			}
			if matched {
				if hr := strings.TrimSpace(cls.Homeroom); hr != "" {
					return strings.TrimSpace(cls.TeacherID), hr
				}
			}
		}
	}

	return "", ""
}

func (c *Client) ListClasses(ctx context.Context, authHeader string) ([]SchoolClass, error) {
	if v, ok := c.getCache("classes"); ok {
		return v.([]SchoolClass), nil
	}
	var env struct {
		Success bool          `json:"success"`
		Data    []SchoolClass `json:"data"`
	}
	var err error
	if strings.TrimSpace(c.raporBaseURL) != "" {
		err = c.doJSON(ctx, http.MethodGet, c.raporBaseURL+"/api/school/classes", authHeader, nil, &env)
	} else {
		err = fmt.Errorf("raporBaseURL kosong")
	}
	if err != nil && strings.TrimSpace(c.ssoBaseURL) != "" && c.ssoBaseURL != c.raporBaseURL {
		err = c.doJSON(ctx, http.MethodGet, c.ssoBaseURL+"/api/school/classes", authHeader, nil, &env)
	}
	if err != nil {
		return nil, err
	}
	if len(env.Data) > 0 {
		c.setCache("classes", env.Data, 60*time.Second)
	}
	return env.Data, nil
}

func (c *Client) GetAcademicPeriod(ctx context.Context) (*AcademicPeriod, error) {
	if v, ok := c.getCache("period"); ok {
		return v.(*AcademicPeriod), nil
	}
	var env struct {
		Success bool            `json:"success"`
		Data    *AcademicPeriod `json:"data"`
	}
	if err := c.doJSON(ctx, http.MethodGet, c.ssoBaseURL+"/api/academic-period", "", nil, &env); err != nil {
		return nil, err
	}
	if env.Data != nil {
		if strings.TrimSpace(env.Data.StartDate) == "" && strings.TrimSpace(env.Data.StartDateCamel) != "" {
			env.Data.StartDate = strings.TrimSpace(env.Data.StartDateCamel)
		}
		if strings.TrimSpace(env.Data.EndDate) == "" && strings.TrimSpace(env.Data.EndDateCamel) != "" {
			env.Data.EndDate = strings.TrimSpace(env.Data.EndDateCamel)
		}
	}
	if env.Data != nil {
		c.setCache("period", env.Data, 15*time.Second)
	}
	return env.Data, nil
}

func (c *Client) ListCalendarEvents(ctx context.Context, authHeader, fromDate, toDate string) ([]CalendarEvent, error) {
	from := strings.TrimSpace(fromDate)
	to := strings.TrimSpace(toDate)
	cacheKey := "calendar:" + from + ":" + to
	if authHeader == "" {
		if v, ok := c.getCache(cacheKey); ok {
			return v.([]CalendarEvent), nil
		}
	}

	u := c.ssoBaseURL + "/api/calendar/events"
	params := url.Values{}
	if from != "" {
		params.Set("from", from)
	}
	if to != "" {
		params.Set("to", to)
	}
	if enc := params.Encode(); enc != "" {
		u += "?" + enc
	}

	var env struct {
		Success bool            `json:"success"`
		Data    []CalendarEvent `json:"data"`
	}
	if err := c.doJSON(ctx, http.MethodGet, u, authHeader, nil, &env); err != nil {
		return nil, err
	}
	c.setCache(cacheKey, env.Data, 60*time.Second)
	return env.Data, nil
}

func (c *Client) SaveGradeComponentConfig(ctx context.Context, authHeader string, req SaveGradeConfigRequest) error {
	return c.doJSON(ctx, http.MethodPut, c.raporBaseURL+"/api/grades/components/config", authHeader, req, nil)
}

func (c *Client) SaveRaporAttendances(ctx context.Context, authHeader string, items []RaporAttendanceItem) error {
	return c.doJSON(ctx, http.MethodPost, c.raporBaseURL+"/api/grades/attendance", authHeader, map[string]interface{}{
		"records": items,
	}, nil)
}

type RaporGradeConfig struct {
	ComponentCode  string  `json:"component_code"`
	ComponentLabel string  `json:"component_label"`
	WeightPct      float64 `json:"weight_pct"`
	DisplayOrder   int     `json:"display_order"`
}

type RaporGradeGridRow struct {
	StudentID       string              `json:"student_id"`
	NISN            string              `json:"nisn"`
	StudentName     string              `json:"student_name"`
	ClassName       string              `json:"class_name"`
	ComponentScores map[string]*float64 `json:"component_scores"`
	FinalScore      *float64            `json:"final_score"`
	Predicate       string              `json:"predicate"`
	IsPassed        bool                `json:"is_passed"`
}

type RaporGradeGridData struct {
	KKM     float64             `json:"kkm"`
	Configs []RaporGradeConfig  `json:"configs"`
	Rows    []RaporGradeGridRow `json:"rows"`
}

func (c *Client) FetchGradeComponentGrid(ctx context.Context, authHeader, academicYear, semester, className, subjectCode, subjectName string, kkm float64) (*RaporGradeGridData, error) {
	params := url.Values{}
	if v := strings.TrimSpace(academicYear); v != "" {
		params.Set("academic_year", v)
	}
	if v := strings.TrimSpace(semester); v != "" {
		params.Set("semester", v)
	}
	if v := strings.TrimSpace(className); v != "" {
		params.Set("class_name", v)
	}
	if v := strings.TrimSpace(subjectCode); v != "" {
		params.Set("subject_code", v)
	}
	if v := strings.TrimSpace(subjectName); v != "" {
		params.Set("subject_name", v)
	}
	if kkm > 0 {
		params.Set("kkm", fmt.Sprintf("%.0f", kkm))
	}
	qs := params.Encode()

	candidates := []string{c.raporBaseURL}
	if !strings.Contains(strings.ToLower(c.raporBaseURL), "localhost:8082") {
		candidates = append(candidates, "http://localhost:8082")
	}

	var lastErr error
	for _, base := range candidates {
		if strings.TrimSpace(base) == "" {
			continue
		}
		var env struct {
			Success bool                `json:"success"`
			Data    *RaporGradeGridData `json:"data"`
			Error   *struct {
				Message string `json:"message"`
			} `json:"error"`
		}
		fullURL := strings.TrimRight(base, "/") + "/api/grades/components/grid"
		if qs != "" {
			fullURL += "?" + qs
		}
		err := c.doJSON(ctx, http.MethodGet, fullURL, authHeader, nil, &env)
		if err != nil {
			lastErr = err
			continue
		}
		if env.Success && env.Data != nil {
			return env.Data, nil
		}
		if env.Error != nil && env.Error.Message != "" {
			lastErr = fmt.Errorf("%s", env.Error.Message)
		}
	}
	if lastErr == nil {
		lastErr = fmt.Errorf("layanan e-Rapor tidak mengembalikan data nilai komponen")
	}
	return nil, lastErr
}

type RaporGradeDetailSyncItem struct {
	StudentID     string   `json:"student_id"`
	StudentNISN   string   `json:"student_nisn"`
	StudentName   string   `json:"student_name"`
	ClassName     string   `json:"class_name,omitempty"`
	ComponentCode string   `json:"component_code"`
	ItemLabel     string   `json:"item_label"`
	Score         *float64 `json:"score"`
	SourceRefID   string   `json:"source_ref_id"`
}

type RaporGradeSyncRequest struct {
	AcademicYear string                     `json:"academic_year"`
	Semester     string                     `json:"semester"`
	SubjectCode  string                     `json:"subject_code"`
	SubjectName  string                     `json:"subject_name"`
	ClassName    string                     `json:"class_name"`
	TeacherID    string                     `json:"teacher_id"`
	TeacherName  string                     `json:"teacher_name"`
	Items        []RaporGradeDetailSyncItem `json:"items"`
}

func internalSyncKey() string {
	if v := strings.TrimSpace(os.Getenv("INTERNAL_SYNC_KEY")); v != "" {
		return v
	}
	if v := strings.TrimSpace(os.Getenv("JWT_SECRET")); v != "" {
		return v
	}
	return "spenspra-internal-sync-dev"
}

func (c *Client) raporCandidateBases() []string {
	var raw []string
	appEnv := strings.ToLower(strings.TrimSpace(os.Getenv("APP_ENV")))
	envRapor := strings.TrimSpace(os.Getenv("RAPOR_API_URL"))
	if appEnv == "local" && envRapor == "" {
		raw = append(raw, "http://localhost:8082", "http://127.0.0.1:8082", c.raporBaseURL)
	} else {
		raw = append(raw, c.raporBaseURL, "http://localhost:8082", "http://127.0.0.1:8082")
	}
	seen := make(map[string]bool, len(raw))
	out := make([]string, 0, len(raw))
	for _, b := range raw {
		clean := strings.TrimRight(strings.TrimSpace(b), "/")
		if clean == "" || seen[clean] {
			continue
		}
		seen[clean] = true
		out = append(out, clean)
	}
	return out
}

func (c *Client) doInternalJSON(ctx context.Context, method, fullURL string, body interface{}) error {
	var reader io.Reader
	if body != nil {
		raw, err := json.Marshal(body)
		if err != nil {
			return err
		}
		reader = bytes.NewReader(raw)
	}
	req, err := http.NewRequestWithContext(ctx, method, fullURL, reader)
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-Service-Key", internalSyncKey())

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	rawResp, _ := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return fmt.Errorf("upstream %s HTTP %d: %s", fullURL, resp.StatusCode, strings.TrimSpace(string(rawResp)))
	}
	return nil
}

func (c *Client) SyncGradeDetailsToRapor(ctx context.Context, req RaporGradeSyncRequest) error {
	var lastErr error
	for _, base := range c.raporCandidateBases() {
		fullURL := base + "/api/internal/grades/components/sync"
		if err := c.doInternalJSON(ctx, http.MethodPost, fullURL, req); err == nil {
			return nil
		} else {
			lastErr = err
		}
	}
	if lastErr == nil {
		lastErr = fmt.Errorf("layanan e-Rapor tidak tersedia untuk sinkronisasi nilai")
	}
	return lastErr
}

func (c *Client) DeleteSyncedGradeSourceInRapor(ctx context.Context, sourceRefID, studentID string) error {
	ref := strings.TrimSpace(sourceRefID)
	if ref == "" {
		return nil
	}
	path := "/api/internal/grades/components/source/" + url.PathEscape(ref)
	if sid := strings.TrimSpace(studentID); sid != "" {
		path += "?student_id=" + url.QueryEscape(sid)
	}
	var lastErr error
	for _, base := range c.raporCandidateBases() {
		if err := c.doInternalJSON(ctx, http.MethodDelete, base+path, nil); err == nil {
			return nil
		} else {
			lastErr = err
		}
	}
	if lastErr == nil {
		lastErr = fmt.Errorf("layanan e-Rapor tidak tersedia untuk menghapus sumber nilai")
	}
	return lastErr
}
