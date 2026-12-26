package ssoclient

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestBuildClassVariants(t *testing.T) {
	variants := BuildClassVariants("7A")
	set := map[string]bool{}
	for _, v := range variants {
		set[v] = true
	}
	for _, expected := range []string{"7A", "VII-A", "KELAS VII-A", "KELAS 7A"} {
		if !set[expected] {
			t.Fatalf("expected variant %q in %v", expected, variants)
		}
	}
}

func TestListStudentsByClassAndSyncGradeConfig(t *testing.T) {
	var gotPutPath string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/api/master/people":
			_ = json.NewEncoder(w).Encode(map[string]interface{}{
				"success": true,
				"data": []Person{
					{ID: "p1", PersonType: "SISWA", FullName: "Budi", NISN: "1001", ClassName: "VII-A", IsActive: true},
					{ID: "p2", PersonType: "SISWA", FullName: "Ani", NISN: "1002", ClassName: "VIII-B", IsActive: true},
					{ID: "p3", PersonType: "GURU", FullName: "Pak Hamid", NIP: "1980", IsActive: true},
				},
			})
		case "/api/grades/components/config":
			gotPutPath = r.URL.Path
			_ = json.NewEncoder(w).Encode(map[string]interface{}{"success": true})
		case "/api/calendar/events":
			_ = json.NewEncoder(w).Encode(map[string]interface{}{
				"success": true,
				"data": []CalendarEvent{
					{ID: "cal-1", Title: "Sumatif Tengah Semester", Category: "UJIAN", StartDate: "2026-09-21", EndDate: "2026-09-26"},
				},
			})
		default:
			http.NotFound(w, r)
		}
	}))
	defer srv.Close()

	client := NewClientWithURLs(srv.URL, srv.URL)
	events, err := client.ListCalendarEvents(context.Background(), "Bearer tok", "2026-07-01", "2026-12-31")
	if err != nil || len(events) != 1 || events[0].ID != "cal-1" {
		t.Fatalf("expected 1 calendar event, got %+v (err=%v)", events, err)
	}
	students, err := client.ListStudentsByClass(context.Background(), "Bearer tok", "7A")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(students) != 1 || students[0].ID != "p1" {
		t.Fatalf("expected 1 student Budi, got %+v", students)
	}

	teachers, err := client.ListTeachers(context.Background(), "Bearer tok")
	if err != nil || len(teachers) != 1 || teachers[0].ID != "p3" {
		t.Fatalf("expected 1 teacher Pak Hamid, got %+v (err=%v)", teachers, err)
	}

	if err := client.SaveGradeComponentConfig(context.Background(), "Bearer tok", SaveGradeConfigRequest{
		AcademicYear: "2026/2027",
		Semester:     "GANJIL",
		SubjectCode:  "MAT",
		ClassName:    "7A",
		Components:   []GradeComponentInput{{ComponentCode: "UH", WeightPct: 100}},
	}); err != nil {
		t.Fatalf("SaveGradeComponentConfig failed: %v", err)
	}
	if gotPutPath != "/api/grades/components/config" {
		t.Fatalf("unexpected put path: %q", gotPutPath)
	}
}

func TestListCoursesAndClassesFromRapor(t *testing.T) {
	ssoSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		http.NotFound(w, r)
	}))
	defer ssoSrv.Close()

	raporSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/api/school/courses":
			_ = json.NewEncoder(w).Encode(map[string]interface{}{
				"success": true,
				"data": []Course{
					{ID: "crs-bi", Code: "BI", Name: "Bahasa Indonesia", SKS: 4, JPPerGrade: map[string]int{"9": 5}},
				},
			})
		case "/api/school/classes":
			_ = json.NewEncoder(w).Encode(map[string]interface{}{
				"success": true,
				"data": []SchoolClass{
					{ID: "cls-9a", CourseCode: "BI", CourseName: "Bahasa Indonesia", ClassCode: "9A", TeacherID: "guru-a", TeacherName: "Guru A"},
				},
			})
		default:
			http.NotFound(w, r)
		}
	}))
	defer raporSrv.Close()

	client := NewClientWithURLs(ssoSrv.URL, raporSrv.URL)
	courses, err := client.ListCourses(context.Background(), "Bearer tok")
	if err != nil || len(courses) != 1 {
		t.Fatalf("expected 1 course from rapor, got %+v err=%v", courses, err)
	}
	if courses[0].ResolveJP("7") != 4 || courses[0].ResolveJP("IX-A") != 5 {
		t.Fatalf("unexpected ResolveJP results for %+v", courses[0])
	}
	classes, err := client.ListClasses(context.Background(), "Bearer tok")
	if err != nil || len(classes) != 1 || classes[0].CourseCode != "BI" || classes[0].TeacherID != "guru-a" {
		t.Fatalf("expected 1 class assignment from rapor, got %+v err=%v", classes, err)
	}
}

func TestGetAcademicPeriod_DecodesCamelCaseAndCalendarNonEffective(t *testing.T) {
	isNonEffTrue := true
	ssoSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/api/academic-period":
			_ = json.NewEncoder(w).Encode(map[string]interface{}{
				"success": true,
				"data": map[string]interface{}{
					"year":      "2026/2027",
					"semester":  "GENAP",
					"startDate": "2026-01-05",
					"endDate":   "2026-06-20",
					"kkm":       75,
				},
			})
		case "/api/calendar/events":
			_ = json.NewEncoder(w).Encode(map[string]interface{}{
				"success": true,
				"data": []CalendarEvent{
					{ID: "ev-1", Title: "Libur Nasional", Category: "LIBUR", StartDate: "2026-01-12", EndDate: "2026-01-12", IsNonEffective: &isNonEffTrue},
				},
			})
		default:
			http.NotFound(w, r)
		}
	}))
	defer ssoSrv.Close()

	client := NewClientWithURLs(ssoSrv.URL, ssoSrv.URL)
	period, err := client.GetAcademicPeriod(context.Background())
	if err != nil || period == nil {
		t.Fatalf("GetAcademicPeriod failed: %v", err)
	}
	if period.StartDate != "2026-01-05" || period.EndDate != "2026-06-20" {
		t.Fatalf("expected camelCase startDate/endDate decoded into StartDate/EndDate, got %+v", period)
	}

	events, err := client.ListCalendarEvents(context.Background(), "Bearer tok", "2026-01-05", "2026-06-20")
	if err != nil || len(events) != 1 || events[0].IsNonEffective == nil || !*events[0].IsNonEffective {
		t.Fatalf("expected is_non_effective=true decoded, got %+v err=%v", events, err)
	}
}
