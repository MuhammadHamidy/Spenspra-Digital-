package usecase

import (
	"context"
	"errors"
	"strings"

	"github.com/rapor/rapor-be/rapor/module/elearning/domain"
)

type useCase struct {
	repo domain.Repository
}

func NewUseCase(repo domain.Repository) domain.UseCase {
	return &useCase{repo: repo}
}

// Materials
func (u *useCase) GetMaterials(ctx context.Context, classCode string) ([]domain.LearningMaterial, error) {
	return u.repo.ListMaterials(ctx, classCode)
}

func (u *useCase) AddMaterial(ctx context.Context, m *domain.LearningMaterial) error {
	if m.Title == "" {
		return errors.New("judul materi wajib diisi")
	}
	return u.repo.CreateMaterial(ctx, m)
}

func (u *useCase) RemoveMaterial(ctx context.Context, id string) error {
	return u.repo.DeleteMaterial(ctx, id)
}

// Assignments
func (u *useCase) GetAssignments(ctx context.Context, classCode string) ([]domain.LearningAssignment, error) {
	return u.repo.ListAssignments(ctx, classCode)
}

func (u *useCase) AddAssignment(ctx context.Context, a *domain.LearningAssignment) error {
	if a.Title == "" {
		return errors.New("judul tugas wajib diisi")
	}
	return u.repo.CreateAssignment(ctx, a)
}

func (u *useCase) UpdateAssignment(ctx context.Context, id string, a *domain.LearningAssignment) error {
	if id == "" {
		return errors.New("id tugas diperlukan")
	}
	return u.repo.UpdateAssignment(ctx, id, a)
}

func (u *useCase) RemoveAssignment(ctx context.Context, id string) error {
	if id == "" {
		return errors.New("id tugas diperlukan")
	}
	return u.repo.DeleteAssignment(ctx, id)
}


func (u *useCase) GetSubmissions(ctx context.Context, assignmentID string) ([]domain.AssignmentSubmission, error) {
	return u.repo.ListSubmissions(ctx, assignmentID)
}

func (u *useCase) SubmitAssignment(ctx context.Context, s *domain.AssignmentSubmission) error {
	if s.AssignmentID == "" || s.StudentID == "" {
		return errors.New("id penugasan dan siswa wajib diisi")
	}
	return u.repo.SaveSubmission(ctx, s)
}

func (u *useCase) GradeAssignmentSubmission(ctx context.Context, submissionID string, score float64, feedback string, graderID string) error {
	return u.repo.GradeSubmission(ctx, submissionID, score, feedback, graderID)
}

func (u *useCase) GetSubmissionWithAssignment(ctx context.Context, submissionID string) (*domain.AssignmentSubmission, *domain.LearningAssignment, error) {
	if lookup, ok := u.repo.(domain.AssignmentSubmissionLookup); ok {
		return lookup.GetSubmissionWithAssignment(ctx, submissionID)
	}
	return nil, nil, errors.New("repository tidak mendukung lookup submission")
}

// CBT Exams
func (u *useCase) GetExams(ctx context.Context, classCode string) ([]domain.CBTExam, error) {
	return u.repo.ListExams(ctx, classCode)
}

func (u *useCase) GetExamDetail(ctx context.Context, id string) (*domain.CBTExam, error) {
	return u.repo.GetExamByID(ctx, id)
}

func (u *useCase) AddExam(ctx context.Context, e *domain.CBTExam) error {
	if e.Title == "" || e.Token == "" {
		return errors.New("judul dan token ujian wajib diisi")
	}
	e.Token = strings.ToUpper(strings.TrimSpace(e.Token))
	return u.repo.CreateExam(ctx, e)
}

func (u *useCase) UpdateExam(ctx context.Context, id string, e *domain.CBTExam) error {
	if id == "" {
		return errors.New("id ujian diperlukan")
	}
	if e.Token != "" {
		e.Token = strings.ToUpper(strings.TrimSpace(e.Token))
	}
	return u.repo.UpdateExam(ctx, id, e)
}

func (u *useCase) DeleteExam(ctx context.Context, id string) error {
	if id == "" {
		return errors.New("id ujian diperlukan")
	}
	return u.repo.DeleteExam(ctx, id)
}

func (u *useCase) GetExamQuestions(ctx context.Context, examID string, isTeacher bool) ([]domain.CBTQuestion, error) {
	return u.repo.ListQuestions(ctx, examID, isTeacher)
}

func (u *useCase) AddExamQuestion(ctx context.Context, q *domain.CBTQuestion) error {
	if q.QuestionText == "" {
		return errors.New("teks pertanyaan tidak boleh kosong")
	}
	return u.repo.SaveQuestion(ctx, q)
}

func (u *useCase) SaveQuestions(ctx context.Context, examID string, questions []domain.CBTQuestion) error {
	if examID == "" {
		return errors.New("id ujian diperlukan")
	}
	return u.repo.SaveQuestions(ctx, examID, questions)
}

// CBT Proctoring & Student Runner
func (u *useCase) StartStudentExam(ctx context.Context, examID, token, studentID, studentName, classCode string) (*domain.CBTStudentSession, error) {
	exam, err := u.repo.GetExamByID(ctx, examID)
	if err != nil {
		return nil, errors.New("ujian tidak ditemukan")
	}

	if studentID == "" {
		studentID = "std-demo"
	}
	if studentName == "" {
		studentName = "Siswa Spenspra"
	}
	if classCode == "" {
		classCode = exam.ClassCode
	}

	// If the student already unlocked and started a session (e.g. entering /ujian/[id]/run
	// after GetExamDetail stripped exam.Token for security, or refreshing mid-exam),
	// resume that existing session without rejecting on an empty token.
	if existing, sErr := u.repo.GetSessionByExamAndStudent(ctx, examID, studentID); sErr == nil && existing != nil {
		return existing, nil
	}

	if exam.Token != "" && !strings.EqualFold(strings.TrimSpace(token), strings.TrimSpace(exam.Token)) {
		return nil, errors.New("token ujian tidak valid! periksa token dari pengawas")
	}

	return u.repo.GetOrCreateSession(ctx, examID, studentID, studentName, classCode)
}

func (u *useCase) LogViolation(ctx context.Context, log *domain.CBTViolationLog) (*domain.CBTStudentSession, error) {
	if log.SessionID == "" {
		return nil, errors.New("session id diperlukan")
	}
	return u.repo.RecordViolation(ctx, log)
}

func (u *useCase) UnlockStudent(ctx context.Context, sessionID string, keepCount bool) error {
	return u.repo.UnlockSession(ctx, sessionID, keepCount)
}

func (u *useCase) SaveStudentAnswer(ctx context.Context, ans *domain.CBTStudentAnswer) error {
	if ans.SessionID == "" || ans.QuestionID == "" {
		return errors.New("session id dan question id diperlukan")
	}
	return u.repo.SaveStudentAnswer(ctx, ans)
}

func (u *useCase) GetStudentSessionByExamAndStudent(ctx context.Context, examID, studentID string) (*domain.CBTStudentSession, error) {
	return u.repo.GetSessionByExamAndStudent(ctx, examID, studentID)
}

func (u *useCase) GetStudentSessionByID(ctx context.Context, sessionID string) (*domain.CBTStudentSession, error) {
	return u.repo.GetSessionByID(ctx, sessionID)
}

func (u *useCase) FinishStudentExam(ctx context.Context, sessionID string, score float64, answers []domain.CBTStudentAnswer) error {
	if len(answers) > 0 {
		_ = u.repo.BatchSaveStudentAnswers(ctx, sessionID, answers)
	}
	return u.repo.SubmitExamSession(ctx, sessionID, score)
}

func (u *useCase) GetLiveProctoring(ctx context.Context, examID string) (map[string]interface{}, error) {
	sessions, logs, answers, err := u.repo.ListLiveProctoringSessions(ctx, examID)
	if err != nil {
		return nil, err
	}

	// Map logs to session ID
	logsBySession := make(map[string][]domain.CBTViolationLog)
	for _, l := range logs {
		logsBySession[l.SessionID] = append(logsBySession[l.SessionID], l)
	}

	// Map answers to session ID and question ID
	answersBySession := make(map[string]map[string]domain.CBTStudentAnswer)
	for _, a := range answers {
		if answersBySession[a.SessionID] == nil {
			answersBySession[a.SessionID] = make(map[string]domain.CBTStudentAnswer)
		}
		answersBySession[a.SessionID][a.QuestionID] = a
	}

	var results []domain.CBTLiveSession
	for _, s := range sessions {
		ansMap := answersBySession[s.ID]
		if ansMap == nil {
			ansMap = make(map[string]domain.CBTStudentAnswer)
		}
		results = append(results, domain.CBTLiveSession{
			CBTStudentSession: s,
			Violations:        logsBySession[s.ID],
			Answers:           ansMap,
		})
	}

	return map[string]interface{}{
		"exam_id":  examID,
		"sessions": results,
		"total":    len(results),
	}, nil
}

func (u *useCase) GetStudentAnswers(ctx context.Context, sessionID string) (map[string]domain.CBTStudentAnswer, error) {
	answers, err := u.repo.GetStudentAnswers(ctx, sessionID)
	if err != nil {
		return nil, err
	}
	res := make(map[string]domain.CBTStudentAnswer)
	for _, a := range answers {
		res[a.QuestionID] = a
	}
	return res, nil
}

func (u *useCase) DeleteStudentSession(ctx context.Context, sessionID string) error {
	return u.repo.DeleteSession(ctx, sessionID)
}

func (u *useCase) DeleteAllExamSessions(ctx context.Context, examID string, className string) (int64, error) {
	return u.repo.DeleteExamSessions(ctx, examID, className)
}

func (u *useCase) RegradeExamSessions(ctx context.Context, examID string) (int, error) {
	return u.repo.RegradeExamSessions(ctx, examID)
}

func (u *useCase) SaveEssayScores(ctx context.Context, sessionID string, essayScores map[string]float64) error {
	return u.repo.SaveEssayScores(ctx, sessionID, essayScores)
}

func (u *useCase) GetExecutiveCBTScores(ctx context.Context, period string) (*domain.CBTExecutiveScoresResponse, error) {
	if p, ok := u.repo.(domain.ExecutiveScoreProvider); ok {
		return p.GetExecutiveCBTScores(ctx, period)
	}
	return &domain.CBTExecutiveScoresResponse{
		Period: period,
		Grades: []domain.CBTGradeAverage{},
	}, nil
}


