package usecase_test

import (
	"context"
	"encoding/json"
	"testing"

	"github.com/spenspra/kesiswaan-be/internal/presensi/domain"
	"github.com/spenspra/kesiswaan-be/internal/presensi/usecase"
)

func TestValidateJournalAccess_ScheduledTeacherAllowed(t *testing.T) {
	isSub, err := domain.ValidateJournalAccess("guru-1", "GURU", "guru-1", false, false, "")
	if err != nil {
		t.Fatalf("expected scheduled teacher to be allowed, got error: %v", err)
	}
	if isSub {
		t.Fatalf("expected isSubstitute=false when scheduled teacher opens own class")
	}
}

func TestValidateJournalAccess_DutyTeacherSubstituteAllowed(t *testing.T) {
	isSub, err := domain.ValidateJournalAccess("guru-piket", "GURU", "guru-lain", true, false, "")
	if err != nil {
		t.Fatalf("expected active duty teacher to be allowed as substitute, got error: %v", err)
	}
	if !isSub {
		t.Fatalf("expected isSubstitute=true when duty teacher opens another teacher's class")
	}

	isSubReason, err := domain.ValidateJournalAccess("guru-2", "GURU", "guru-lain", false, true, "Guru mapel izin sakit")
	if err != nil {
		t.Fatalf("expected explicit substitute with reason to be allowed, got error: %v", err)
	}
	if !isSubReason {
		t.Fatalf("expected isSubstitute=true")
	}
}

func TestValidateJournalAccess_UnauthorizedRejected(t *testing.T) {
	if _, err := domain.ValidateJournalAccess("guru-x", "GURU", "guru-y", false, false, ""); err == nil {
		t.Fatalf("expected unauthorized non-duty teacher to be rejected")
	}
	if _, err := domain.ValidateJournalAccess("guru-x", "GURU", "guru-y", false, true, "   "); err == nil {
		t.Fatalf("expected substitute without reason to be rejected when not on duty")
	}
}

func TestNormalizeAttendanceStatus_AllValidAndInvalid(t *testing.T) {
	valid := []string{"hadir", "SAKIT", "izin", "ALPHA", "alfa", "terlambat", "Bolos", "dispensasi"}
	for _, raw := range valid {
		if _, err := domain.NormalizeAttendanceStatus(raw); err != nil {
			t.Fatalf("expected status '%s' to be valid, got %v", raw, err)
		}
	}
	if _, err := domain.NormalizeAttendanceStatus("CABUT_LIAR"); err == nil {
		t.Fatalf("expected unknown status to fail validation")
	}
}

func TestAggregateWalasDailySIA_DeduplicatesPerDay(t *testing.T) {
	// Siswa A: tanggal 2026-12-01 Alpha di 3 JP berbeda -> di buku Walas tetap dihitung 1 hari Alfa!
	// Siswa A: tanggal 2026-12-02 Hadir JP1, Terlambat JP2 -> 1 hari Hadir + terlambat_jp=1.
	// Siswa B: tanggal 2026-12-01 Sakit JP1 & JP2 -> 1 hari Sakit.
	sources := []domain.AttendanceRecapSource{
		{StudentSsoID: "s1", StudentNISN: "1001", StudentName: "Andi", SessionDate: "2026-12-01", Status: domain.StatusAlpha},
		{StudentSsoID: "s1", StudentNISN: "1001", StudentName: "Andi", SessionDate: "2026-12-01", Status: domain.StatusAlpha},
		{StudentSsoID: "s1", StudentNISN: "1001", StudentName: "Andi", SessionDate: "2026-12-01", Status: domain.StatusHadir},
		{StudentSsoID: "s1", StudentNISN: "1001", StudentName: "Andi", SessionDate: "2026-12-02", Status: domain.StatusHadir},
		{StudentSsoID: "s1", StudentNISN: "1001", StudentName: "Andi", SessionDate: "2026-12-02", Status: domain.StatusTerlambat},
		{StudentSsoID: "s2", StudentNISN: "1002", StudentName: "Budi", SessionDate: "2026-12-01", Status: domain.StatusSakit},
		{StudentSsoID: "s2", StudentNISN: "1002", StudentName: "Budi", SessionDate: "2026-12-01", Status: domain.StatusSakit},
	}

	suggestions := domain.AggregateWalasDailySIA(sources)
	if len(suggestions) != 2 {
		t.Fatalf("expected 2 student suggestions, got %d", len(suggestions))
	}

	s1 := suggestions[0]
	if s1.StudentName != "Andi" || s1.DaysAlpha != 1 || s1.DaysPresent != 1 || s1.LateJPCount != 1 || s1.TotalDays != 2 || s1.TotalJP != 5 {
		t.Fatalf("unexpected aggregation for Andi: %+v", s1)
	}

	s2 := suggestions[1]
	if s2.StudentName != "Budi" || s2.DaysSakit != 1 || s2.DaysAlpha != 0 || s2.TotalDays != 1 || s2.TotalJP != 2 {
		t.Fatalf("unexpected aggregation for Budi: %+v", s2)
	}
}

type mockPresensiRepo struct {
	teachers        []domain.TeacherRef
	upsertedSchedules []*domain.LessonSchedule
}

func (m *mockPresensiRepo) ListSchedules(ctx context.Context, f domain.ScheduleFilter) ([]domain.LessonSchedule, error) {
	return nil, nil
}
func (m *mockPresensiRepo) GetScheduleByID(ctx context.Context, id string) (*domain.LessonSchedule, error) {
	return nil, nil
}
func (m *mockPresensiRepo) UpsertSchedule(ctx context.Context, s *domain.LessonSchedule) error {
	m.upsertedSchedules = append(m.upsertedSchedules, s)
	return nil
}
func (m *mockPresensiRepo) DeleteSchedule(ctx context.Context, id string) error { return nil }
func (m *mockPresensiRepo) ListTeachers(ctx context.Context) ([]domain.TeacherRef, error) {
	return m.teachers, nil
}
func (m *mockPresensiRepo) ListDutySchedules(ctx context.Context, academicYear, semester string, dayOfWeek int) ([]domain.DutyTeacherSchedule, error) {
	return nil, nil
}
func (m *mockPresensiRepo) IsTeacherOnDuty(ctx context.Context, academicYear, semester string, dayOfWeek int, teacherID string) (bool, error) {
	return false, nil
}
func (m *mockPresensiRepo) UpsertDutySchedule(ctx context.Context, d *domain.DutyTeacherSchedule) error {
	return nil
}
func (m *mockPresensiRepo) DeleteDutySchedule(ctx context.Context, id string) error { return nil }
func (m *mockPresensiRepo) FindExistingJournal(ctx context.Context, scheduleID, sessionDate, className, subjectCode string, periodNumber int) (*domain.LessonJournal, error) {
	return nil, nil
}
func (m *mockPresensiRepo) CreateJournalWithAttendances(ctx context.Context, journal *domain.LessonJournal, attendances []domain.LessonAttendance) error {
	return nil
}
func (m *mockPresensiRepo) ListClassStudents(ctx context.Context, className string) ([]domain.StudentAccountRef, error) {
	return nil, nil
}
func (m *mockPresensiRepo) GetJournalByID(ctx context.Context, id string) (*domain.LessonJournal, error) {
	return nil, nil
}
func (m *mockPresensiRepo) GetJournalAttendances(ctx context.Context, journalID string) ([]domain.LessonAttendance, error) {
	return nil, nil
}
func (m *mockPresensiRepo) ListJournals(ctx context.Context, f domain.JournalFilter) ([]domain.LessonJournal, error) {
	return nil, nil
}
func (m *mockPresensiRepo) UpdateJournalAndAttendances(ctx context.Context, journalID, topicSummary, cpTpRef string, teachingDocID, meetingID *string, meetingNumber int, deliveryStatus string, items []domain.LessonAttendance) error {
	return nil
}
func (m *mockPresensiRepo) UpdateJournalExtra(ctx context.Context, journalID string, extra domain.JournalExtraUpdate) error {
	return nil
}
func (m *mockPresensiRepo) CloseJournal(ctx context.Context, journalID, actorID string) error {
	return nil
}
func (m *mockPresensiRepo) ListClassMeetingProgress(ctx context.Context, className, subjectCode string) ([]domain.MeetingProgressRow, error) {
	return nil, nil
}
func (m *mockPresensiRepo) ListCpTpOptions(ctx context.Context, subjectCode, className, academicYear, semester, teacherID string) ([]domain.TeachingDocCpTpOption, error) {
	return nil, nil
}
func (m *mockPresensiRepo) GetStudentLearningLog(ctx context.Context, studentID, nisn, className, academicYear, semester, sessionDate, dateFrom, dateTo string, limit int) (*domain.StudentLearningLogResponse, error) {
	return nil, nil
}
func (m *mockPresensiRepo) ResolveStudentByScanToken(ctx context.Context, token string) (*domain.StudentAccountRef, error) {
	return nil, nil
}
func (m *mockPresensiRepo) UpsertSingleAttendance(ctx context.Context, att *domain.LessonAttendance) error {
	return nil
}
func (m *mockPresensiRepo) GetAttendanceRecapSources(ctx context.Context, className, academicYear, semester string) ([]domain.AttendanceRecapSource, error) {
	return nil, nil
}
func (m *mockPresensiRepo) SyncWalasAttendancesToRapor(ctx context.Context, rows []*domain.StudentRaporAttendance) error {
	return nil
}

func TestParseDayOfWeekAndExtractGradeLevel(t *testing.T) {
	if domain.ParseDayOfWeek("Senin") != 1 || domain.ParseDayOfWeek("jumat") != 5 || domain.ParseDayOfWeek("99") != 0 {
		t.Fatalf("unexpected ParseDayOfWeek behavior")
	}
	if domain.ExtractGradeLevel("Kelas VII-A") != "7" || domain.ExtractGradeLevel("VIII-B") != "8" || domain.ExtractGradeLevel("9A") != "9" {
		t.Fatalf("unexpected ExtractGradeLevel result")
	}
}

func TestParseScheduleFile_CSVWithBOMAndSemicolon(t *testing.T) {
	csvData := append([]byte{0xEF, 0xBB, 0xBF}, []byte("Hari;JP;Jam Mulai;Jam Selesai;Kelas;Kode Mapel;Nama Mapel;Nama Guru;Ruang\nSenin;1;07:00;07:40;VII-A;MTK;Matematika;Budi Santoso;R.7A\n")...)
	rows, err := usecase.ParseScheduleFile("jadwal.csv", csvData)
	if err != nil {
		t.Fatalf("unexpected error parsing CSV: %v", err)
	}
	if len(rows) != 1 || rows[0].DayOfWeek != 1 || rows[0].PeriodNumber != 1 || rows[0].ClassName != "VII-A" || rows[0].TeacherQuery != "Budi Santoso" {
		t.Fatalf("unexpected parsed row: %+v", rows)
	}
}

func TestImportSchedules_MatchesTeacherDryRunAndImport(t *testing.T) {
	repo := &mockPresensiRepo{
		teachers: []domain.TeacherRef{
			{ID: "guru-1", NIP: "198801", FullName: "Budi Santoso, S.Pd."},
		},
	}
	uc := usecase.NewUseCase(repo)

	req := domain.BulkScheduleImportRequest{
		AcademicYear: "2026/2027",
		Semester:     "GANJIL",
		DryRun:       true,
		Rows: []domain.BulkScheduleRow{
			{RowNumber: 2, Day: "Senin", PeriodNumber: 1, ClassName: "VII-A", SubjectCode: "MTK", SubjectName: "Matematika", TeacherQuery: "Budi Santoso"},
			{RowNumber: 3, Day: "Senin", PeriodNumber: 1, ClassName: "VII-A", SubjectCode: "BIND", SubjectName: "B. Indo", TeacherQuery: "Budi Santoso"},
			{RowNumber: 4, Day: "Selasa", PeriodNumber: 2, ClassName: "VII-A", SubjectCode: "IPA", SubjectName: "IPA", TeacherQuery: "Guru Fiktif"},
		},
	}
	dryRes, err := uc.ImportSchedules(context.Background(), req)
	if err != nil {
		t.Fatalf("unexpected error in dry-run: %v", err)
	}
	if dryRes.ValidCount != 1 || dryRes.ErrorCount != 2 || dryRes.ImportedCount != 0 || len(repo.upsertedSchedules) != 0 {
		t.Fatalf("unexpected dry-run result: %+v", dryRes)
	}

	req.DryRun = false
	req.Rows = req.Rows[:1]
	impRes, err := uc.ImportSchedules(context.Background(), req)
	if err != nil {
		t.Fatalf("unexpected error in import: %v", err)
	}
	if impRes.ImportedCount != 1 || len(repo.upsertedSchedules) != 1 || repo.upsertedSchedules[0].TeacherSsoID != "guru-1" {
		t.Fatalf("unexpected import result: %+v", impRes)
	}
}

func TestNormalizePeriodRangeAndFormatLabel(t *testing.T) {
	s1, e1 := domain.NormalizePeriodRange(1, 0)
	if s1 != 1 || e1 != 1 || domain.FormatPeriodLabel(s1, e1) != "JP 1" {
		t.Fatalf("expected JP 1 (1,1), got (%d,%d) %s", s1, e1, domain.FormatPeriodLabel(s1, e1))
	}
	s2, e2 := domain.NormalizePeriodRange(1, 2)
	if s2 != 1 || e2 != 2 || domain.FormatPeriodLabel(s2, e2) != "JP 1–2" {
		t.Fatalf("expected JP 1–2 (1,2), got (%d,%d) %s", s2, e2, domain.FormatPeriodLabel(s2, e2))
	}
	s3, e3 := domain.NormalizePeriodRange(3, 1)
	if s3 != 3 || e3 != 3 || domain.FormatPeriodLabel(s3, e3) != "JP 3" {
		t.Fatalf("expected JP 3 (3,3), got (%d,%d) %s", s3, e3, domain.FormatPeriodLabel(s3, e3))
	}
}

func TestValidateTeachingPhotoDataURL(t *testing.T) {
	if out, err := domain.ValidateTeachingPhotoDataURL(""); err != nil || out != "" {
		t.Fatalf("expected empty allowed, got %q %v", out, err)
	}
	if cnt := domain.CountTeachingPhotos(""); cnt != 0 {
		t.Fatalf("expected count 0, got %d", cnt)
	}

	valid := "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/"
	if out, err := domain.ValidateTeachingPhotoDataURL(valid); err != nil || out != valid {
		t.Fatalf("expected valid legacy jpeg accepted, got %v", err)
	}
	if cnt := domain.CountTeachingPhotos(valid); cnt != 1 {
		t.Fatalf("expected legacy count 1, got %d", cnt)
	}
	if _, err := domain.ValidateTeachingPhotoDataURL("https://example.com/photo.jpg"); err == nil {
		t.Fatalf("expected non-data URL rejected")
	}

	// JSON array of 1 photo
	oneArr, _ := json.Marshal([]domain.TeachingPhotoItem{{Data: valid, TakenAt: "2026-12-30T10:00:00Z"}})
	outOne, err := domain.ValidateTeachingPhotoDataURL(string(oneArr))
	if err != nil {
		t.Fatalf("expected 1-photo array accepted, got %v", err)
	}
	if cnt := domain.CountTeachingPhotos(outOne); cnt != 1 {
		t.Fatalf("expected count 1 for 1-photo array, got %d", cnt)
	}

	// JSON array of 3 photos
	threeArr, _ := json.Marshal([]domain.TeachingPhotoItem{
		{Data: valid, TakenAt: "2026-12-30T10:00:00Z"},
		{Data: valid, TakenAt: "2026-12-30T10:05:00Z"},
		{Data: valid, TakenAt: "2026-12-30T10:10:00Z"},
	})
	outThree, err := domain.ValidateTeachingPhotoDataURL(string(threeArr))
	if err != nil {
		t.Fatalf("expected 3-photo array accepted, got %v", err)
	}
	if cnt := domain.CountTeachingPhotos(outThree); cnt != 3 {
		t.Fatalf("expected count 3 for 3-photo array, got %d", cnt)
	}

	// JSON array of 4 photos rejected
	fourArr, _ := json.Marshal([]domain.TeachingPhotoItem{
		{Data: valid}, {Data: valid}, {Data: valid}, {Data: valid},
	})
	if _, err := domain.ValidateTeachingPhotoDataURL(string(fourArr)); err == nil {
		t.Fatalf("expected 4-photo array rejected")
	}

	// JSON array containing invalid URL rejected
	badArr, _ := json.Marshal([]domain.TeachingPhotoItem{
		{Data: valid},
		{Data: "https://example.com/photo.jpg"},
	})
	if _, err := domain.ValidateTeachingPhotoDataURL(string(badArr)); err == nil {
		t.Fatalf("expected invalid URL inside array rejected")
	}
}
