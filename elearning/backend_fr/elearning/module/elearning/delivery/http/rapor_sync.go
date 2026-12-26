package http

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"log"
	"math"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"

	"github.com/rapor/rapor-be/rapor/module/elearning/domain"
)

type raporGradeDetailSyncItem struct {
	StudentID     string   `json:"student_id"`
	StudentNISN   string   `json:"student_nisn"`
	StudentName   string   `json:"student_name"`
	ClassName     string   `json:"class_name,omitempty"`
	ComponentCode string   `json:"component_code"`
	ItemLabel     string   `json:"item_label"`
	Score         *float64 `json:"score"`
	SourceRefID   string   `json:"source_ref_id"`
}

type raporGradeSyncPayload struct {
	AcademicYear string                     `json:"academic_year"`
	Semester     string                     `json:"semester"`
	SubjectCode  string                     `json:"subject_code"`
	SubjectName  string                     `json:"subject_name"`
	ClassName    string                     `json:"class_name"`
	TeacherID    string                     `json:"teacher_id"`
	TeacherName  string                     `json:"teacher_name"`
	Items        []raporGradeDetailSyncItem `json:"items"`
}

var raporSyncHTTPClient = &http.Client{Timeout: 5 * time.Second}

func elearningInternalSyncKey() string {
	if v := strings.TrimSpace(os.Getenv("INTERNAL_SYNC_KEY")); v != "" {
		return v
	}
	if v := strings.TrimSpace(os.Getenv("JWT_SECRET")); v != "" {
		return v
	}
	return "spenspra-internal-sync-dev"
}

func raporAPIBaseCandidates() []string {
	var raw []string
	envRapor := strings.TrimSpace(os.Getenv("RAPOR_API_URL"))
	appEnv := strings.ToLower(strings.TrimSpace(os.Getenv("APP_ENV")))
	if envRapor != "" {
		raw = append(raw, envRapor, "http://localhost:8082", "http://127.0.0.1:8082")
	} else if appEnv == "local" {
		raw = append(raw, "http://localhost:8082", "http://127.0.0.1:8082", "http://rapor-api:8080")
	} else {
		raw = append(raw, "http://rapor-api:8080", "http://localhost:8082", "http://127.0.0.1:8082")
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

func currentAcademicPeriodForSync() (string, string) {
	now := time.Now()
	y := now.Year()
	if now.Month() >= time.July {
		return stringFromInt(y) + "/" + stringFromInt(y+1), "GANJIL"
	}
	return stringFromInt(y-1) + "/" + stringFromInt(y), "GENAP"
}

func stringFromInt(v int) string {
	if v == 0 {
		return "0"
	}
	var buf [20]byte
	i := len(buf)
	neg := v < 0
	if neg {
		v = -v
	}
	for v > 0 {
		i--
		buf[i] = byte('0' + v%10)
		v /= 10
	}
	if neg {
		i--
		buf[i] = '-'
	}
	return string(buf[i:])
}

func clampScore100(val float64) float64 {
	if math.IsNaN(val) || val < 0 {
		return 0
	}
	if val > 100 {
		return 100
	}
	return math.Round(val*100) / 100
}

func mapExamToRaporComponent(exam domain.CBTExam) (string, string) {
	ch, _, _ := domain.ResolveExamChannelFromExam(exam)
	switch ch {
	case "UTS":
		return "UTS", "Nilai Utama"
	case "UAS":
		return "UAS", "Nilai Utama"
	case "TKA":
		return "TKA", "Nilai Utama"
	default:
		label := strings.TrimSpace(exam.Title)
		if label == "" {
			label = "Ulangan Harian"
		}
		return "UH", label
	}
}

func sendRaporInternalJSON(ctx context.Context, method, path string, body interface{}) error {
	var bodyBytes []byte
	if body != nil {
		raw, err := json.Marshal(body)
		if err != nil {
			return err
		}
		bodyBytes = raw
	}
	var lastErr error
	for _, base := range raporAPIBaseCandidates() {
		var reader io.Reader
		if bodyBytes != nil {
			reader = bytes.NewReader(bodyBytes)
		}
		req, err := http.NewRequestWithContext(ctx, method, base+path, reader)
		if err != nil {
			lastErr = err
			continue
		}
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("X-Service-Key", elearningInternalSyncKey())

		resp, err := raporSyncHTTPClient.Do(req)
		if err != nil {
			lastErr = err
			continue
		}
		rawResp, _ := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
		_ = resp.Body.Close()
		if resp.StatusCode >= 200 && resp.StatusCode < 300 {
			return nil
		}
		lastErr = &raporSyncHTTPError{status: resp.StatusCode, body: strings.TrimSpace(string(rawResp)), url: base + path}
	}
	return lastErr
}

type raporSyncHTTPError struct {
	status int
	body   string
	url    string
}

func (e *raporSyncHTTPError) Error() string {
	return "rapor sync HTTP " + stringFromInt(e.status) + " (" + e.url + "): " + e.body
}

func syncExamSessionsToRapor(ctx context.Context, exam *domain.CBTExam, sessions []domain.CBTStudentSession) {
	if exam == nil || len(sessions) == 0 {
		return
	}
	compCode, itemLabel := mapExamToRaporComponent(*exam)
	year, sem := currentAcademicPeriodForSync()
	srcRef := "cbt_exam:" + strings.TrimSpace(exam.ID)

	items := make([]raporGradeDetailSyncItem, 0, len(sessions))
	for _, s := range sessions {
		if strings.TrimSpace(s.StudentID) == "" && strings.TrimSpace(s.StudentNISN) == "" {
			continue
		}
		sc := clampScore100(s.Score)
		cls := strings.TrimSpace(s.ClassCode)
		if cls == "" {
			cls = strings.TrimSpace(exam.ClassCode)
		}
		items = append(items, raporGradeDetailSyncItem{
			StudentID:     strings.TrimSpace(s.StudentID),
			StudentNISN:   strings.TrimSpace(s.StudentNISN),
			StudentName:   strings.TrimSpace(s.StudentName),
			ClassName:     cls,
			ComponentCode: compCode,
			ItemLabel:     itemLabel,
			Score:         &sc,
			SourceRefID:   srcRef,
		})
	}
	if len(items) == 0 {
		return
	}

	payload := raporGradeSyncPayload{
		AcademicYear: year,
		Semester:     sem,
		SubjectCode:  strings.TrimSpace(exam.CourseID),
		SubjectName:  strings.TrimSpace(exam.CourseName),
		ClassName:    strings.TrimSpace(exam.ClassCode),
		TeacherID:    strings.TrimSpace(exam.TeacherID),
		TeacherName:  strings.TrimSpace(exam.TeacherName),
		Items:        items,
	}
	if err := sendRaporInternalJSON(ctx, http.MethodPost, "/api/internal/grades/components/sync", payload); err != nil {
		log.Printf("[elearning->rapor] gagal sinkron ujian %s (%s): %v", exam.ID, compCode, err)
	}
}

func syncAssignmentSubmissionToRapor(ctx context.Context, asg *domain.LearningAssignment, sub *domain.AssignmentSubmission, graderID string) {
	if asg == nil || sub == nil || sub.Score == nil {
		return
	}
	if strings.TrimSpace(sub.StudentID) == "" && strings.TrimSpace(sub.StudentNISN) == "" {
		return
	}
	rawScore := *sub.Score
	if asg.MaxScore > 0 && asg.MaxScore != 100 {
		rawScore = (rawScore / float64(asg.MaxScore)) * 100.0
	}
	sc := clampScore100(rawScore)
	year, sem := currentAcademicPeriodForSync()
	label := strings.TrimSpace(asg.Title)
	if label == "" {
		label = "Tugas e-Learning"
	}
	cls := strings.TrimSpace(sub.ClassCode)
	if cls == "" {
		cls = strings.TrimSpace(asg.ClassCode)
	}
	teacherID := strings.TrimSpace(graderID)
	if teacherID == "" {
		teacherID = strings.TrimSpace(asg.TeacherID)
	}

	payload := raporGradeSyncPayload{
		AcademicYear: year,
		Semester:     sem,
		SubjectCode:  strings.TrimSpace(asg.CourseID),
		SubjectName:  strings.TrimSpace(asg.CourseName),
		ClassName:    cls,
		TeacherID:    teacherID,
		TeacherName:  strings.TrimSpace(asg.TeacherName),
		Items: []raporGradeDetailSyncItem{
			{
				StudentID:     strings.TrimSpace(sub.StudentID),
				StudentNISN:   strings.TrimSpace(sub.StudentNISN),
				StudentName:   strings.TrimSpace(sub.StudentName),
				ClassName:     cls,
				ComponentCode: "TUGAS",
				ItemLabel:     label,
				Score:         &sc,
				SourceRefID:   "cbt_asg:" + strings.TrimSpace(asg.ID),
			},
		},
	}
	if err := sendRaporInternalJSON(ctx, http.MethodPost, "/api/internal/grades/components/sync", payload); err != nil {
		log.Printf("[elearning->rapor] gagal sinkron tugas %s (sub %s): %v", asg.ID, sub.ID, err)
	}
}

func deleteExamSyncFromRapor(ctx context.Context, examID, studentID string) {
	id := strings.TrimSpace(examID)
	if id == "" {
		return
	}
	path := "/api/internal/grades/components/source/" + url.PathEscape("cbt_exam:"+id)
	if sid := strings.TrimSpace(studentID); sid != "" {
		path += "?student_id=" + url.QueryEscape(sid)
	}
	if err := sendRaporInternalJSON(ctx, http.MethodDelete, path, nil); err != nil {
		log.Printf("[elearning->rapor] gagal hapus sinkron ujian %s: %v", id, err)
	}
}
