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
	ID          string `json:"id"`
	Code        string `json:"code"`
	Name        string `json:"name"`
	Description string `json:"description"`
}

type SchoolClass struct {
	ID          string `json:"id"`
	Code        string `json:"code"`
	ClassCode   string `json:"class_code"`
	Name        string `json:"name"`
	GradeLevel  string `json:"grade_level"`
	Room        string `json:"room"`
	Homeroom    string `json:"homeroom"`
}

type AcademicPeriod struct {
	Year      string `json:"year"`
	Semester  string `json:"semester"`
	StartDate string `json:"start_date"`
	EndDate   string `json:"end_date"`
	KKM       int    `json:"kkm"`
}

type CalendarEvent struct {
	ID          string `json:"id"`
	Title       string `json:"title"`
	Category    string `json:"category"`
	StartDate   string `json:"start_date"`
	EndDate     string `json:"end_date"`
	Description string `json:"description"`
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
	if err := c.doJSON(ctx, http.MethodGet, c.ssoBaseURL+"/api/school/courses", authHeader, nil, &env); err != nil {
		return nil, err
	}
	c.setCache("courses", env.Data, 60*time.Second)
	return env.Data, nil
}

func (c *Client) ListClasses(ctx context.Context, authHeader string) ([]SchoolClass, error) {
	if v, ok := c.getCache("classes"); ok {
		return v.([]SchoolClass), nil
	}
	var env struct {
		Success bool          `json:"success"`
		Data    []SchoolClass `json:"data"`
	}
	if err := c.doJSON(ctx, http.MethodGet, c.ssoBaseURL+"/api/school/classes", authHeader, nil, &env); err != nil {
		return nil, err
	}
	c.setCache("classes", env.Data, 60*time.Second)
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
		c.setCache("period", env.Data, 60*time.Second)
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
