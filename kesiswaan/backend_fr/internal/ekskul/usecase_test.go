package ekskul_test

import (
	"context"
	"strings"
	"testing"

	"github.com/spenspra/kesiswaan-be/internal/ekskul"
)

type mockEkskulRepo struct {
	ekskuls     map[string]*ekskul.Extracurricular
	enrollments map[string]*ekskul.ExtracurricularEnrollment
	sessions    map[string]*ekskul.ExtracurricularSession
}

func newMockEkskulRepo() *mockEkskulRepo {
	return &mockEkskulRepo{
		ekskuls:     make(map[string]*ekskul.Extracurricular),
		enrollments: make(map[string]*ekskul.ExtracurricularEnrollment),
		sessions:    make(map[string]*ekskul.ExtracurricularSession),
	}
}

func (m *mockEkskulRepo) ListExtracurriculars(ctx context.Context, activeOnly bool) ([]ekskul.Extracurricular, error) {
	out := make([]ekskul.Extracurricular, 0, len(m.ekskuls))
	for _, e := range m.ekskuls {
		if activeOnly && !e.IsActive {
			continue
		}
		out = append(out, *e)
	}
	return out, nil
}
func (m *mockEkskulRepo) GetExtracurricularByID(ctx context.Context, id string) (*ekskul.Extracurricular, error) {
	return m.ekskuls[id], nil
}
func (m *mockEkskulRepo) CreateExtracurricular(ctx context.Context, e *ekskul.Extracurricular) error {
	m.ekskuls[e.ID] = e
	return nil
}
func (m *mockEkskulRepo) UpdateExtracurricular(ctx context.Context, e *ekskul.Extracurricular) error {
	m.ekskuls[e.ID] = e
	return nil
}
func (m *mockEkskulRepo) DeleteExtracurricular(ctx context.Context, id string) error {
	delete(m.ekskuls, id)
	return nil
}
func (m *mockEkskulRepo) CountEnrollmentsByStatus(ctx context.Context, ekskulID, status string) (int64, error) {
	var cnt int64
	for _, en := range m.enrollments {
		if en.ExtracurricularID == ekskulID && strings.EqualFold(en.Status, status) {
			cnt++
		}
	}
	return cnt, nil
}
func (m *mockEkskulRepo) GetEnrollmentByID(ctx context.Context, id string) (*ekskul.ExtracurricularEnrollment, error) {
	return m.enrollments[id], nil
}
func (m *mockEkskulRepo) FindStudentEnrollment(ctx context.Context, ekskulID, studentID, nisn string) (*ekskul.ExtracurricularEnrollment, error) {
	for _, en := range m.enrollments {
		if en.ExtracurricularID == ekskulID && en.StudentSsoID == studentID {
			return en, nil
		}
	}
	return nil, nil
}
func (m *mockEkskulRepo) ListStudentEnrollments(ctx context.Context, studentID, nisn string) ([]ekskul.ExtracurricularEnrollment, error) {
	var out []ekskul.ExtracurricularEnrollment
	for _, en := range m.enrollments {
		if en.StudentSsoID == studentID {
			out = append(out, *en)
		}
	}
	return out, nil
}
func (m *mockEkskulRepo) ListEnrollments(ctx context.Context, f ekskul.EnrollmentFilter) ([]ekskul.ExtracurricularEnrollment, error) {
	var out []ekskul.ExtracurricularEnrollment
	for _, en := range m.enrollments {
		out = append(out, *en)
	}
	return out, nil
}
func (m *mockEkskulRepo) UpsertEnrollment(ctx context.Context, en *ekskul.ExtracurricularEnrollment) error {
	m.enrollments[en.ID] = en
	return nil
}
func (m *mockEkskulRepo) DeleteEnrollment(ctx context.Context, id string) error {
	delete(m.enrollments, id)
	return nil
}

func (m *mockEkskulRepo) ListSessions(ctx context.Context, f ekskul.SessionFilter) ([]ekskul.ExtracurricularSession, error) {
	var out []ekskul.ExtracurricularSession
	for _, s := range m.sessions {
		if f.ExtracurricularID != "" && s.ExtracurricularID != f.ExtracurricularID {
			continue
		}
		if f.FromDate != "" && s.SessionDate < f.FromDate {
			continue
		}
		if f.ToDate != "" && s.SessionDate > f.ToDate {
			continue
		}
		out = append(out, *s)
	}
	return out, nil
}
func (m *mockEkskulRepo) GetSessionByID(ctx context.Context, id string) (*ekskul.ExtracurricularSession, error) {
	return m.sessions[id], nil
}
func (m *mockEkskulRepo) CreateSession(ctx context.Context, s *ekskul.ExtracurricularSession) error {
	m.sessions[s.ID] = s
	return nil
}
func (m *mockEkskulRepo) UpdateSession(ctx context.Context, s *ekskul.ExtracurricularSession) error {
	m.sessions[s.ID] = s
	return nil
}
func (m *mockEkskulRepo) DeleteSession(ctx context.Context, id string) error {
	delete(m.sessions, id)
	return nil
}

func TestEkskul_SelfEnrollStaffEnrollAndQuota(t *testing.T) {
	ctx := context.Background()
	repo := newMockEkskulRepo()
	uc := ekskul.NewUseCase(repo)

	item, err := uc.CreateExtracurricular(ctx, "admin-1", ekskul.SaveExtracurricularRequest{
		Name:         "Pramuka Inti",
		Category:     "Kepemimpinan",
		AdvisorName:  "Pak Budi",
		CoachName:    "Kak Rina",
		ScheduleInfo: "Jumat 14.00",
		Location:     "Lapangan Utama",
		Quota:        1,
	})
	if err != nil {
		t.Fatalf("CreateExtracurricular failed: %v", err)
	}

	// 1. Siswa mendaftar sendiri -> PENDING
	selfEn, err := uc.EnrollStudentSelf(ctx, "stu-1", "Andi", "1001", "VII-A", ekskul.EnrollSelfRequest{
		ExtracurricularID: item.ID,
	})
	if err != nil {
		t.Fatalf("EnrollStudentSelf failed: %v", err)
	}
	if selfEn.Status != ekskul.StatusPending || selfEn.EnrolledByRole != "SISWA" {
		t.Fatalf("expected PENDING student self-enrollment, got %+v", selfEn)
	}

	// 2. Guru mendaftarkan siswa langsung -> langsung APPROVED (mengisi kuota 1)
	staffEn, err := uc.EnrollStudentByStaff(ctx, "guru-1", "Pak Budi", ekskul.EnrollByStaffRequest{
		ExtracurricularID: item.ID,
		StudentSsoID:      "stu-2",
		StudentName:       "Citra",
		ClassName:         "VII-B",
	})
	if err != nil {
		t.Fatalf("EnrollStudentByStaff failed: %v", err)
	}
	if staffEn.Status != ekskul.StatusApproved || staffEn.EnrolledByRole != "GURU" {
		t.Fatalf("expected immediate APPROVED staff enrollment, got %+v", staffEn)
	}

	// 3. Menyetujui ajuan stu-1 saat kuota (1) sudah penuh -> harus ditolak dengan pesan kuota penuh
	if _, err := uc.ReviewEnrollment(ctx, "guru-1", "Pak Budi", selfEn.ID, ekskul.ReviewEnrollmentRequest{
		Status: ekskul.StatusApproved,
	}); err == nil {
		t.Fatalf("expected quota full error when approving stu-1")
	}
}

func TestEkskul_ExternalCoachAndCalendarExpansion(t *testing.T) {
	ctx := context.Background()
	repo := newMockEkskulRepo()
	uc := ekskul.NewUseCase(repo)

	item, err := uc.CreateExtracurricular(ctx, "admin-1", ekskul.SaveExtracurricularRequest{
		Name:              "Futsal",
		Category:          "Olahraga",
		AdvisorSsoID:      "guru-1",
		AdvisorName:       "Pak Hamid",
		CoachType:         "MANUAL",
		CoachSsoID:        "should-be-cleared",
		CoachName:         "Coach Denny",
		ScheduleDays:      "5",
		ScheduleStartTime: "14:00",
		ScheduleEndTime:   "16:00",
		Location:          "Lapangan Sekolah",
		Quota:             30,
	})
	if err != nil {
		t.Fatalf("CreateExtracurricular failed: %v", err)
	}
	if item.CoachType != ekskul.CoachTypeManual || item.CoachSsoID != "" || item.CoachName != "Coach Denny" {
		t.Fatalf("expected MANUAL coach with cleared sso id, got %+v", item)
	}
	if item.ScheduleInfo != "Jumat, 14:00 - 16:00 WIB" {
		t.Fatalf("expected auto-formatted ScheduleInfo, got %q", item.ScheduleInfo)
	}

	// Daftarkan siswa stu-1
	if _, err := uc.EnrollStudentByStaff(ctx, "guru-1", "Pak Hamid", ekskul.EnrollByStaffRequest{
		ExtracurricularID: item.ID,
		StudentSsoID:      "stu-1",
		StudentName:       "Andi",
		ClassName:         "VII-A",
	}); err != nil {
		t.Fatalf("EnrollStudentByStaff failed: %v", err)
	}

	// 2026-12-04 & 2026-12-11 adalah hari Jumat
	// Tambahkan pembatalan pada 2026-12-11
	if _, err := uc.CreateSession(ctx, "guru-1", "Pak Hamid", ekskul.SaveSessionRequest{
		ExtracurricularID: item.ID,
		SessionDate:       "2026-12-11",
		StartTime:         "14:00",
		EndTime:           "16:00",
		Notes:             "Libur karena persiapan ujian",
		IsCancelled:       true,
	}); err != nil {
		t.Fatalf("CreateSession (cancelled) failed: %v", err)
	}

	// Tambahkan sesi khusus uji coba pada hari Sabtu 2026-12-05
	if _, err := uc.CreateSession(ctx, "guru-1", "Pak Hamid", ekskul.SaveSessionRequest{
		ExtracurricularID: item.ID,
		Title:             "Sparring Futsal",
		SessionDate:       "2026-12-05",
		StartTime:         "08:00",
		EndTime:           "10:00",
		Location:          "GOR Prambon",
	}); err != nil {
		t.Fatalf("CreateSession (sparring) failed: %v", err)
	}

	events, err := uc.ListCalendarEvents(ctx, "stu-1", "", ekskul.CalendarFilter{
		FromDate:     "2026-12-01",
		ToDate:       "2026-12-14",
		EnrolledOnly: true,
	})
	if err != nil {
		t.Fatalf("ListCalendarEvents failed: %v", err)
	}
	if len(events) != 3 {
		t.Fatalf("expected 3 calendar events (1 rutin + 1 sparring + 1 cancelled override), got %d: %+v", len(events), events)
	}
	if events[0].StartDate != "2026-12-04" || events[0].SourceType != ekskul.CalendarSourceRutin || !events[0].IsEnrolled {
		t.Fatalf("unexpected first event: %+v", events[0])
	}
	if events[1].StartDate != "2026-12-05" || events[1].Title != "Sparring Futsal" || events[1].SourceType != ekskul.CalendarSourceKhusus {
		t.Fatalf("unexpected second event: %+v", events[1])
	}
	if events[2].StartDate != "2026-12-11" || !events[2].IsCancelled || events[2].SourceType != ekskul.CalendarSourceKhusus {
		t.Fatalf("unexpected third event (should override rutin): %+v", events[2])
	}
	if events[0].CoachType != ekskul.CoachTypeManual || events[0].CoachName != "Coach Denny" {
		t.Fatalf("expected manual coach info in calendar event, got %+v", events[0])
	}

	// Pastikan filter enrolled_only menyembunyikan untuk siswa lain
	otherEvents, err := uc.ListCalendarEvents(ctx, "stu-other", "", ekskul.CalendarFilter{
		FromDate:     "2026-12-01",
		ToDate:       "2026-12-14",
		EnrolledOnly: true,
	})
	if err != nil {
		t.Fatalf("ListCalendarEvents (other) failed: %v", err)
	}
	if len(otherEvents) != 0 {
		t.Fatalf("expected 0 events for unenrolled student with EnrolledOnly=true, got %d", len(otherEvents))
	}
}
