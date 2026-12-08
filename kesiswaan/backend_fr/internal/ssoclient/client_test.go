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
