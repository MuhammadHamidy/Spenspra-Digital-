package usecase

import (
	"context"
	"testing"

	"github.com/rapor/rapor-be/rapor/module/elearning/domain"
)

type mockStartExamRepo struct {
	domain.Repository
	exam     *domain.CBTExam
	sessions map[string]*domain.CBTStudentSession
}

func (m *mockStartExamRepo) GetExamByID(_ context.Context, _ string) (*domain.CBTExam, error) {
	return m.exam, nil
}

func (m *mockStartExamRepo) GetSessionByExamAndStudent(_ context.Context, examID, studentID string) (*domain.CBTStudentSession, error) {
	if s, ok := m.sessions[examID+":"+studentID]; ok {
		return s, nil
	}
	return nil, nil
}

func (m *mockStartExamRepo) GetOrCreateSession(_ context.Context, examID, studentID, studentName, classCode string) (*domain.CBTStudentSession, error) {
	key := examID + ":" + studentID
	if s, ok := m.sessions[key]; ok {
		return s, nil
	}
	s := &domain.CBTStudentSession{
		ID:          "ses-01",
		ExamID:      examID,
		StudentID:   studentID,
		StudentName: studentName,
		ClassCode:   classCode,
		Status:      "IN_PROGRESS",
	}
	m.sessions[key] = s
	return s, nil
}

func TestStartStudentExam_TokenValidationAndResume(t *testing.T) {
	repo := &mockStartExamRepo{
		exam: &domain.CBTExam{
			ID:        "cbt-0cb2f6e2",
			ClassCode: "7A",
			Token:     "ABC123",
		},
		sessions: make(map[string]*domain.CBTStudentSession),
	}
	uc := NewUseCase(repo)

	// 1. No existing session + empty/wrong token MUST fail
	if _, err := uc.StartStudentExam(context.Background(), "cbt-0cb2f6e2", "", "stu-01", "Rafi", "7A"); err == nil {
		t.Fatal("expected error for empty token on initial exam start")
	}
	if _, err := uc.StartStudentExam(context.Background(), "cbt-0cb2f6e2", "WRONG", "stu-01", "Rafi", "7A"); err == nil {
		t.Fatal("expected error for wrong token on initial exam start")
	}

	// 2. Valid token (case-insensitive / whitespace trimmed) creates active session
	created, err := uc.StartStudentExam(context.Background(), "cbt-0cb2f6e2", " abc123 ", "stu-01", "Rafi", "7A")
	if err != nil || created == nil || created.ID != "ses-01" {
		t.Fatalf("expected session created on valid token, got sess=%v err=%v", created, err)
	}

	// 3. Resuming on /ujian/[id]/run when GetExamDetail stripped token ("") MUST succeed
	resumed, err := uc.StartStudentExam(context.Background(), "cbt-0cb2f6e2", "", "stu-01", "Rafi", "7A")
	if err != nil || resumed == nil || resumed.ID != "ses-01" {
		t.Fatalf("expected active session resumed with empty token, got sess=%v err=%v", resumed, err)
	}
}
