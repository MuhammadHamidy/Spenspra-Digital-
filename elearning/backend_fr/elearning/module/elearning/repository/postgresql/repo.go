package postgresql

import (
	"context"
	"encoding/json"
	"math"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/rapor/rapor-be/rapor/module/elearning/domain"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type repository struct {
	db *gorm.DB
}

func NewRepository(db *gorm.DB) domain.Repository {
	_ = db.Exec("ALTER TABLE cbt_student_answers DROP CONSTRAINT IF EXISTS cbt_student_answers_question_id_fkey").Error
	_ = db.Exec("ALTER TABLE cbt_student_answers ALTER COLUMN selected_option TYPE TEXT").Error
	_ = db.Exec("ALTER TABLE cbt_questions ALTER COLUMN correct_answer TYPE TEXT").Error
	_ = db.Exec("ALTER TABLE cbt_questions ALTER COLUMN question_type TYPE VARCHAR(50)").Error

	_ = db.AutoMigrate(
		&domain.LearningMaterial{},
		&domain.LearningAssignment{},
		&domain.AssignmentSubmission{},
		&domain.CBTExam{},
		&domain.CBTQuestion{},
		&domain.CBTStudentSession{},
		&domain.CBTViolationLog{},
		&domain.CBTStudentAnswer{},
	)
	// Index performa tinggi untuk ujian serentak ratusan siswa
	_ = db.Exec("CREATE INDEX IF NOT EXISTS idx_cbt_questions_exam_num ON cbt_questions (exam_id, question_number);").Error
	_ = db.Exec("CREATE INDEX IF NOT EXISTS idx_cbt_sessions_exam_student ON cbt_student_sessions (exam_id, student_id);").Error
	_ = db.Exec("CREATE INDEX IF NOT EXISTS idx_cbt_answers_session_question ON cbt_student_answers (session_id, question_id);").Error
	_ = db.Exec("CREATE INDEX IF NOT EXISTS idx_cbt_violations_session ON cbt_violation_logs (session_id);").Error
	_ = db.Exec("CREATE INDEX IF NOT EXISTS idx_cbt_exams_channel_status ON cbt_exams (exam_channel, status);").Error
	_ = db.Exec(`
		UPDATE cbt_exams
		SET
			exam_channel = CASE
				WHEN UPPER(COALESCE(exam_category, '')) = 'TKA' OR title ~* '\mtka\M' OR token ~* '^TKA' THEN 'TKA'
				WHEN UPPER(COALESCE(exam_category, '')) = 'SEMESTER_UAS'
					OR (COALESCE(is_coordinator_exam, FALSE) = TRUE AND UPPER(COALESCE(exam_category, '')) NOT IN ('SEMESTER_UTS', 'TKA'))
					OR (COALESCE(target_grade_level, '') <> '' AND UPPER(COALESCE(exam_category, '')) NOT IN ('SEMESTER_UTS', 'TKA'))
					THEN 'UAS'
				WHEN UPPER(COALESCE(exam_category, '')) = 'SEMESTER_UTS' THEN 'UTS'
				ELSE 'BELAJAR'
			END,
			requires_proctor = CASE
				WHEN UPPER(COALESCE(exam_category, '')) IN ('TKA', 'SEMESTER_UAS')
					OR title ~* '\mtka\M'
					OR token ~* '^TKA'
					OR (COALESCE(is_coordinator_exam, FALSE) = TRUE AND UPPER(COALESCE(exam_category, '')) <> 'SEMESTER_UTS')
					OR (COALESCE(target_grade_level, '') <> '' AND UPPER(COALESCE(exam_category, '')) <> 'SEMESTER_UTS')
					THEN TRUE
				ELSE FALSE
			END
		WHERE exam_channel IS NULL OR exam_channel = '';
	`).Error
	return &repository{db: db}
}

// ================= MATERIALS =================

func (r *repository) ListMaterials(ctx context.Context, classCode string) ([]domain.LearningMaterial, error) {
	var list []domain.LearningMaterial
	q := r.db.WithContext(ctx).Table("learning_materials").Order("created_at desc")
	if classCode != "" {
		q = q.Where("class_code = ? OR class_code = ''", classCode)
	}
	err := q.Find(&list).Error
	return list, err
}

func (r *repository) CreateMaterial(ctx context.Context, m *domain.LearningMaterial) error {
	if m.ID == "" {
		m.ID = "mat-" + uuid.NewString()[:8]
	}
	m.CreatedAt = time.Now()
	m.UpdatedAt = time.Now()
	return r.db.WithContext(ctx).Table("learning_materials").Create(m).Error
}

func (r *repository) DeleteMaterial(ctx context.Context, id string) error {
	return r.db.WithContext(ctx).Table("learning_materials").Where("id = ?", id).Delete(&domain.LearningMaterial{}).Error
}

// ================= ASSIGNMENTS =================

func (r *repository) ListAssignments(ctx context.Context, classCode string) ([]domain.LearningAssignment, error) {
	var list []domain.LearningAssignment
	q := r.db.WithContext(ctx).Table("learning_assignments").Order("due_date asc")
	if classCode != "" {
		q = q.Where("class_code = ? OR class_code = ''", classCode)
	}
	err := q.Find(&list).Error
	return list, err
}

func (r *repository) CreateAssignment(ctx context.Context, a *domain.LearningAssignment) error {
	if a.ID == "" {
		a.ID = "tug-" + uuid.NewString()[:8]
	}
	a.CreatedAt = time.Now()
	a.UpdatedAt = time.Now()
	return r.db.WithContext(ctx).Table("learning_assignments").Create(a).Error
}

func (r *repository) UpdateAssignment(ctx context.Context, id string, a *domain.LearningAssignment) error {
	a.UpdatedAt = time.Now()
	updates := map[string]interface{}{
		"title":           a.Title,
		"instructions":    a.Instructions,
		"course_id":       a.CourseID,
		"course_name":     a.CourseName,
		"class_code":      a.ClassCode,
		"attachment_url":  a.AttachmentURL,
		"attachment_name": a.AttachmentName,
		"max_score":       a.MaxScore,
		"status":          a.Status,
		"updated_at":      a.UpdatedAt,
	}
	if !a.DueDate.IsZero() {
		updates["due_date"] = a.DueDate
	}
	return r.db.WithContext(ctx).Table("learning_assignments").Where("id = ?", id).Updates(updates).Error
}

func (r *repository) DeleteAssignment(ctx context.Context, id string) error {
	_ = r.db.WithContext(ctx).Table("assignment_submissions").Where("assignment_id = ?", id).Delete(nil).Error
	return r.db.WithContext(ctx).Table("learning_assignments").Where("id = ?", id).Delete(nil).Error
}

func (r *repository) ListSubmissions(ctx context.Context, assignmentID string) ([]domain.AssignmentSubmission, error) {
	var list []domain.AssignmentSubmission
	err := r.db.WithContext(ctx).Table("assignment_submissions").
		Where("assignment_id = ?", assignmentID).
		Order("submitted_at desc").
		Find(&list).Error
	return list, err
}

func (r *repository) SaveSubmission(ctx context.Context, s *domain.AssignmentSubmission) error {
	if s.ID == "" {
		s.ID = "sub-" + uuid.NewString()[:8]
	}
	s.SubmittedAt = time.Now()
	s.Status = "SUBMITTED"
	return r.db.WithContext(ctx).Table("assignment_submissions").
		Where("assignment_id = ? AND student_id = ?", s.AssignmentID, s.StudentID).
		Assign(s).
		FirstOrCreate(s).Error
}

func (r *repository) GradeSubmission(ctx context.Context, submissionID string, score float64, feedback string, graderID string) error {
	now := time.Now()
	return r.db.WithContext(ctx).Table("assignment_submissions").
		Where("id = ?", submissionID).
		Updates(map[string]interface{}{
			"score":            score,
			"teacher_feedback": feedback,
			"graded_at":        now,
			"graded_by":        graderID,
			"status":           "GRADED",
		}).Error
}

func (r *repository) GetSubmissionWithAssignment(ctx context.Context, submissionID string) (*domain.AssignmentSubmission, *domain.LearningAssignment, error) {
	var sub domain.AssignmentSubmission
	if err := r.db.WithContext(ctx).Table("assignment_submissions").Where("id = ?", submissionID).First(&sub).Error; err != nil {
		return nil, nil, err
	}
	var asg domain.LearningAssignment
	if err := r.db.WithContext(ctx).Table("learning_assignments").Where("id = ?", sub.AssignmentID).First(&asg).Error; err != nil {
		return &sub, nil, err
	}
	return &sub, &asg, nil
}

// ================= CBT EXAMS =================

func (r *repository) ListExams(ctx context.Context, classCode string) ([]domain.CBTExam, error) {
	var list []domain.CBTExam
	q := r.db.WithContext(ctx).Table("cbt_exams").Order("start_time desc")
	if classCode != "" {
		q = q.Where("class_code = ?", classCode)
	}
	err := q.Find(&list).Error
	return list, err
}

func (r *repository) GetExamByID(ctx context.Context, id string) (*domain.CBTExam, error) {
	var exam domain.CBTExam
	err := r.db.WithContext(ctx).Table("cbt_exams").Where("id = ?", id).First(&exam).Error
	if err != nil {
		return nil, err
	}
	return &exam, nil
}

func (r *repository) CreateExam(ctx context.Context, e *domain.CBTExam) error {
	if e.ID == "" {
		e.ID = "cbt-" + uuid.NewString()[:8]
	}
	ch, cat, reqProctor := domain.ResolveExamChannelFromExam(*e)
	e.ExamChannel = ch
	e.ExamCategory = cat
	e.RequiresProctor = reqProctor
	e.CreatedAt = time.Now()
	e.UpdatedAt = time.Now()
	return r.db.WithContext(ctx).Table("cbt_exams").Create(e).Error
}

func (r *repository) UpdateExam(ctx context.Context, id string, e *domain.CBTExam) error {
	ch, cat, reqProctor := domain.ResolveExamChannelFromExam(*e)
	e.ExamChannel = ch
	e.ExamCategory = cat
	e.RequiresProctor = reqProctor
	e.UpdatedAt = time.Now()
	updates := map[string]interface{}{
		"title":               e.Title,
		"class_code":          e.ClassCode,
		"course_name":         e.CourseName,
		"course_id":           e.CourseID,
		"teacher_name":        e.TeacherName,
		"teacher_id":          e.TeacherID,
		"token":               e.Token,
		"duration_minutes":    e.DurationMinutes,
		"max_violations":      e.MaxViolations,
		"exam_category":       e.ExamCategory,
		"exam_channel":        e.ExamChannel,
		"requires_proctor":    e.RequiresProctor,
		"target_grade_level":  e.TargetGradeLevel,
		"supervisor_pin":      e.SupervisorPin,
		"is_coordinator_exam": e.IsCoordinatorExam,
		"start_time":          e.StartTime,
		"end_time":            e.EndTime,
		"description":         e.Description,
		"status":              e.Status,
		"updated_at":          e.UpdatedAt,
	}
	return r.db.WithContext(ctx).Table("cbt_exams").Where("id = ?", id).Updates(updates).Error
}

func (r *repository) DeleteExam(ctx context.Context, id string) error {
	return r.db.WithContext(ctx).Table("cbt_exams").Where("id = ?", id).Delete(&domain.CBTExam{}).Error
}

func (r *repository) ListQuestions(ctx context.Context, examID string, includeAnswer bool) ([]domain.CBTQuestion, error) {
	var list []domain.CBTQuestion
	err := r.db.WithContext(ctx).Table("cbt_questions").
		Where("exam_id = ?", examID).
		Order("question_number asc").
		Find(&list).Error
	if err != nil {
		return nil, err
	}

	// Sembunyikan kunci jawaban untuk siswa
	if !includeAnswer {
		for i := range list {
			list[i].CorrectAnswer = ""
		}
	}
	return list, err
}

func (r *repository) SaveQuestion(ctx context.Context, q *domain.CBTQuestion) error {
	if q.ID == "" {
		q.ID = "q-" + uuid.NewString()[:8]
	}
	q.CreatedAt = time.Now()
	return r.db.WithContext(ctx).Table("cbt_questions").Create(q).Error
}

func (r *repository) SaveQuestions(ctx context.Context, examID string, questions []domain.CBTQuestion) error {
	err := r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if len(questions) == 0 {
			return tx.Table("cbt_questions").Where("exam_id = ?", examID).Delete(&domain.CBTQuestion{}).Error
		}

		now := time.Now()
		keepIDs := make([]string, 0, len(questions))
		for i := range questions {
			if questions[i].ID == "" {
				questions[i].ID = "q-" + uuid.NewString()[:8]
			}
			questions[i].ExamID = examID
			if questions[i].QuestionNumber <= 0 {
				questions[i].QuestionNumber = i + 1
			}
			if questions[i].CorrectAnswer == "" {
				questions[i].CorrectAnswer = "-"
			}
			if questions[i].ScoreWeight <= 0 {
				questions[i].ScoreWeight = 10.0
			}
			if questions[i].CreatedAt.IsZero() {
				questions[i].CreatedAt = now
			}
			keepIDs = append(keepIDs, questions[i].ID)
		}

		// Hapus hanya butir soal yang sudah tidak ada di daftar soal ujian ini (jangan hapus soal yang masih dipakai agar jawaban siswa tetap utuh)
		if err := tx.Table("cbt_questions").Where("exam_id = ? AND id NOT IN ?", examID, keepIDs).Delete(&domain.CBTQuestion{}).Error; err != nil {
			return err
		}

		// Upsert setiap butir soal
		return tx.Table("cbt_questions").
			Clauses(clause.OnConflict{
				Columns: []clause.Column{{Name: "id"}},
				DoUpdates: clause.AssignmentColumns([]string{
					"exam_id",
					"question_number",
					"question_type",
					"question_text",
					"image_url",
					"option_a",
					"option_b",
					"option_c",
					"option_d",
					"option_e",
					"correct_answer",
					"score_weight",
				}),
			}).Create(&questions).Error
	})
	if err != nil {
		return err
	}
	// Otomatis hitung ulang skor seluruh sesi SUBMITTED jika guru memperbaiki kunci jawaban atau bobot poin
	if len(questions) > 0 {
		_, _ = r.RegradeExamSessions(ctx, examID)
	}
	return nil
}

func (r *repository) RegradeExamSessions(ctx context.Context, examID string) (int, error) {
	var submittedIDs []string
	if err := r.db.WithContext(ctx).Table("cbt_student_sessions").
		Select("id").
		Where("exam_id = ? AND status = ?", examID, "SUBMITTED").
		Pluck("id", &submittedIDs).Error; err != nil {
		return 0, err
	}
	updatedCount := 0
	for _, sID := range submittedIDs {
		if newScore, ok := r.calculateSessionScoreFromDB(ctx, sID); ok {
			if uErr := r.db.WithContext(ctx).Table("cbt_student_sessions").
				Where("id = ?", sID).
				Update("score", newScore).Error; uErr == nil {
				updatedCount++
			}
		}
	}
	return updatedCount, nil
}

func (r *repository) SaveEssayScores(ctx context.Context, sessionID string, essayScores map[string]float64) error {
	for qID, val := range essayScores {
		cleanQID := strings.TrimSpace(qID)
		if cleanQID == "" {
			continue
		}
		if val < 0 {
			val = 0
		}
		res := r.db.WithContext(ctx).Table("cbt_student_answers").
			Where("session_id = ? AND question_id = ?", sessionID, cleanQID).
			Update("score_obtained", val)
		if res.Error != nil {
			return res.Error
		}
		if res.RowsAffected == 0 && val > 0 {
			ans := domain.CBTStudentAnswer{
				ID:            "ans-" + uuid.NewString()[:8],
				SessionID:     sessionID,
				QuestionID:    cleanQID,
				ScoreObtained: val,
				AnsweredAt:    time.Now(),
			}
			if err := r.db.WithContext(ctx).Table("cbt_student_answers").Create(&ans).Error; err != nil {
				return err
			}
		}
	}
	return nil
}

// ================= CBT SESSIONS & PROCTORING =================

func (r *repository) GetOrCreateSession(ctx context.Context, examID, studentID, studentName, classCode string) (*domain.CBTStudentSession, error) {
	var sess domain.CBTStudentSession
	err := r.db.WithContext(ctx).Table("cbt_student_sessions").
		Where("exam_id = ? AND student_id = ?", examID, studentID).
		First(&sess).Error

	if err == nil {
		// JANGAN PERNAH mereset sesi yang sudah SUBMITTED kembali menjadi IN_PROGRESS!
		// Jika siswa sudah mengumpulkan ujian, kembalikan sesi SUBMITTED apa adanya.
		return &sess, nil
	}

	// Create new session
	sess = domain.CBTStudentSession{
		ID:             "ses-" + uuid.NewString()[:8],
		ExamID:         examID,
		StudentID:      studentID,
		StudentName:    studentName,
		ClassCode:      classCode,
		StartedAt:      time.Now(),
		Status:         "IN_PROGRESS",
		ViolationCount: 0,
		Score:          0,
	}

	if err := r.db.WithContext(ctx).Table("cbt_student_sessions").Create(&sess).Error; err != nil {
		return nil, err
	}
	return &sess, nil
}

func (r *repository) GetSessionByExamAndStudent(ctx context.Context, examID, studentID string) (*domain.CBTStudentSession, error) {
	var sess domain.CBTStudentSession
	err := r.db.WithContext(ctx).Table("cbt_student_sessions").
		Where("exam_id = ? AND student_id = ?", examID, studentID).
		Order("started_at desc").
		First(&sess).Error
	if err != nil {
		return nil, err
	}
	return &sess, nil
}

func (r *repository) GetSessionByID(ctx context.Context, sessionID string) (*domain.CBTStudentSession, error) {
	var sess domain.CBTStudentSession
	err := r.db.WithContext(ctx).Table("cbt_student_sessions").
		Where("id = ?", sessionID).
		First(&sess).Error
	if err != nil {
		return nil, err
	}
	return &sess, nil
}

func (r *repository) RecordViolation(ctx context.Context, log *domain.CBTViolationLog) (*domain.CBTStudentSession, error) {
	if log.ID == "" {
		log.ID = "viol-" + uuid.NewString()[:8]
	}
	log.CreatedAt = time.Now()

	// Insert violation log
	if err := r.db.WithContext(ctx).Table("cbt_violation_logs").Create(log).Error; err != nil {
		return nil, err
	}

	// Increment session violation count
	var sess domain.CBTStudentSession
	if err := r.db.WithContext(ctx).Table("cbt_student_sessions").
		Where("id = ?", log.SessionID).
		First(&sess).Error; err != nil {
		return nil, err
	}

	vType := strings.ToUpper(strings.TrimSpace(log.ViolationType))
	if vType == "SUPERVISOR_UNLOCK" {
		if sess.Status != "SUBMITTED" {
			sess.Status = "IN_PROGRESS"
		}
	} else {
		sess.ViolationCount++
		// Zero-Tolerance Kiosk: setiap pelanggaran langsung menandai sesi LOCKED di server
		// agar monitoring langsung menampilkan status Terkunci dan tidak terbuka otomatis sebelum PIN/Buka Kunci
		if sess.Status != "SUBMITTED" {
			sess.Status = "LOCKED"
		}
	}

	r.db.WithContext(ctx).Table("cbt_student_sessions").
		Where("id = ?", sess.ID).
		Updates(map[string]interface{}{
			"violation_count": sess.ViolationCount,
			"status":          sess.Status,
		})

	return &sess, nil
}

func (r *repository) UnlockSession(ctx context.Context, sessionID string, keepCount bool) error {
	updates := map[string]interface{}{
		"status": "IN_PROGRESS",
	}
	if !keepCount {
		updates["violation_count"] = 0
	}
	return r.db.WithContext(ctx).Table("cbt_student_sessions").
		Where("id = ?", sessionID).
		Updates(updates).Error
}

func (r *repository) DeleteSession(ctx context.Context, sessionID string) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Table("cbt_student_answers").Where("session_id = ?", sessionID).Delete(nil).Error; err != nil {
			return err
		}
		if err := tx.Table("cbt_violation_logs").Where("session_id = ?", sessionID).Delete(nil).Error; err != nil {
			return err
		}
		return tx.Table("cbt_student_sessions").Where("id = ?", sessionID).Delete(nil).Error
	})
}

func (r *repository) DeleteExamSessions(ctx context.Context, examID string, className string) (int64, error) {
	var deletedCount int64
	err := r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var sessionIDs []string
		q := tx.Table("cbt_student_sessions").Select("id").Where("exam_id = ?", examID)
		cleanClass := strings.TrimSpace(className)
		if cleanClass != "" && !strings.EqualFold(cleanClass, "ALL") {
			q = q.Where("UPPER(TRIM(class_code)) = UPPER(?)", cleanClass)
		}
		if err := q.Pluck("id", &sessionIDs).Error; err != nil {
			return err
		}
		if len(sessionIDs) == 0 {
			return nil
		}
		if err := tx.Table("cbt_student_answers").Where("session_id IN ?", sessionIDs).Delete(nil).Error; err != nil {
			return err
		}
		if err := tx.Table("cbt_violation_logs").Where("session_id IN ?", sessionIDs).Delete(nil).Error; err != nil {
			return err
		}
		res := tx.Table("cbt_student_sessions").Where("id IN ?", sessionIDs).Delete(nil)
		if res.Error != nil {
			return res.Error
		}
		deletedCount = res.RowsAffected
		return nil
	})
	return deletedCount, err
}

type repoMatchingPair struct {
	ID     interface{} `json:"id"`
	Left   string      `json:"left"`
	Right  string      `json:"right"`
	Rights []string    `json:"rights,omitempty"`
}

type repoQuestionMeta struct {
	Type            string             `json:"type"`
	CorrectOptions  []string           `json:"correctOptions"`
	TrueFalseAnswer *bool              `json:"trueFalseAnswer"`
	MatchingPairs   []repoMatchingPair `json:"matchingPairs"`
	Points          float64            `json:"points"`
}

func (r *repository) calculateSessionScoreFromDB(ctx context.Context, sessionID string) (float64, bool) {
	var sess domain.CBTStudentSession
	if err := r.db.WithContext(ctx).Table("cbt_student_sessions").Where("id = ?", sessionID).First(&sess).Error; err != nil || sess.ExamID == "" {
		return 0, false
	}

	var questions []domain.CBTQuestion
	if err := r.db.WithContext(ctx).Table("cbt_questions").Where("exam_id = ?", sess.ExamID).Order("question_number asc").Find(&questions).Error; err != nil || len(questions) == 0 {
		return 0, false
	}

	var answers []domain.CBTStudentAnswer
	_ = r.db.WithContext(ctx).Table("cbt_student_answers").Where("session_id = ?", sessionID).Find(&answers).Error
	ansMap := make(map[string]domain.CBTStudentAnswer, len(answers))
	for _, a := range answers {
		ansMap[a.QuestionID] = a
	}

	var totalMax float64
	var totalEarned float64

	for _, q := range questions {
		var meta repoQuestionMeta
		if idx := strings.Index(q.QuestionText, "<!--SPENSPRA_META:"); idx != -1 {
			endIdx := strings.Index(q.QuestionText[idx:], "-->")
			if endIdx != -1 {
				metaRaw := q.QuestionText[idx+len("<!--SPENSPRA_META:") : idx+endIdx]
				_ = json.Unmarshal([]byte(metaRaw), &meta)
			}
		}

		qType := strings.ToUpper(strings.TrimSpace(q.QuestionType))
		if meta.Type != "" {
			qType = strings.ToUpper(strings.TrimSpace(meta.Type))
		}
		if qType == "PILIHAN_GANDA" || qType == "" {
			qType = "MCQ"
		}

		pts := q.ScoreWeight
		if meta.Points > 0 {
			pts = meta.Points
		}
		if pts <= 0 {
			pts = 10.0
		}
		totalMax += pts

		ans, hasAns := ansMap[q.ID]
		if !hasAns {
			continue
		}
		sel := strings.TrimSpace(ans.SelectedOption)

		switch qType {
		case "MCQ":
			corr := strings.ToUpper(strings.TrimSpace(q.CorrectAnswer))
			if sel != "" && strings.ToUpper(sel) == corr {
				totalEarned += pts
			}
		case "COMPLEX_MCQ":
			corrOpts := meta.CorrectOptions
			if len(corrOpts) == 0 && q.CorrectAnswer != "" && q.CorrectAnswer != "-" {
				corrOpts = strings.Split(q.CorrectAnswer, ",")
			}
			var cClean []string
			for _, c := range corrOpts {
				t := strings.ToUpper(strings.TrimSpace(c))
				if t != "" {
					cClean = append(cClean, t)
				}
			}
			var sClean []string
			if sel != "" && !strings.HasPrefix(sel, "{") {
				for _, s := range strings.Split(sel, ",") {
					t := strings.ToUpper(strings.TrimSpace(s))
					if t != "" {
						sClean = append(sClean, t)
					}
				}
			}
			sort.Strings(cClean)
			sort.Strings(sClean)
			if len(sClean) > 0 && len(cClean) > 0 && strings.Join(sClean, ",") == strings.Join(cClean, ",") {
				totalEarned += pts
			}
		case "TRUE_FALSE":
			sUpper := strings.ToUpper(sel)
			isStudentTrue := sUpper == "TRUE" || sUpper == "BENAR" || sUpper == "T"
			isStudentFalse := sUpper == "FALSE" || sUpper == "SALAH" || sUpper == "F"
			if !isStudentTrue && !isStudentFalse {
				continue
			}
			isCorrectTrue := true
			if meta.TrueFalseAnswer != nil {
				isCorrectTrue = *meta.TrueFalseAnswer
			} else if q.CorrectAnswer != "" {
				cUpper := strings.ToUpper(strings.TrimSpace(q.CorrectAnswer))
				isCorrectTrue = cUpper == "TRUE" || cUpper == "BENAR" || cUpper == "T"
			}
			if (isStudentTrue && isCorrectTrue) || (isStudentFalse && !isCorrectTrue) {
				totalEarned += pts
			}
		case "MATCHING":
			if sel == "" || !strings.HasPrefix(sel, "{") || len(meta.MatchingPairs) == 0 {
				continue
			}
			var mAns map[string]interface{}
			if err := json.Unmarshal([]byte(sel), &mAns); err != nil {
				continue
			}
			toNormSet := func(raw interface{}) []string {
				seen := map[string]bool{}
				var out []string
				addVal := func(s string) {
					t := strings.ToLower(strings.TrimSpace(s))
					if t != "" && !seen[t] {
						seen[t] = true
						out = append(out, t)
					}
				}
				switch v := raw.(type) {
				case string:
					addVal(v)
				case []interface{}:
					for _, item := range v {
						if s, ok := item.(string); ok {
							addVal(s)
						}
					}
				case []string:
					for _, s := range v {
						addVal(s)
					}
				}
				sort.Strings(out)
				return out
			}
			matched := 0
			for pIdx, pair := range meta.MatchingPairs {
				var idKey string
				switch v := pair.ID.(type) {
				case float64:
					idKey = strings.TrimSuffix(strings.TrimSuffix(strings.TrimSpace(strings.ReplaceAll(json.Number(
						func() string { b, _ := json.Marshal(v); return string(b) }(),
					).String(), "", "")), ".0"), ".")
				case string:
					idKey = v
				}
				var rawStudentVal interface{}
				for _, k := range []string{idKey, strings.TrimSpace(pair.Left), "idx_" + strconv.Itoa(pIdx), strconv.Itoa(pIdx+1)} {
					if k != "" {
						if val, ok := mAns[k]; ok && val != nil {
							rawStudentVal = val
							break
						}
					}
				}
				studentSet := toNormSet(rawStudentVal)
				var expectedSet []string
				if len(pair.Rights) > 0 {
					expectedSet = toNormSet(pair.Rights)
				} else {
					expectedSet = toNormSet(pair.Right)
				}
				if len(studentSet) > 0 && len(expectedSet) > 0 && strings.Join(studentSet, "||") == strings.Join(expectedSet, "||") {
					matched++
				}
			}
			ratio := float64(matched) / float64(len(meta.MatchingPairs))
			totalEarned += math.Round(ratio * pts)
		case "ESSAY":
			if ans.ScoreObtained > 0 {
				totalEarned += math.Min(pts, ans.ScoreObtained)
			}
		}
	}

	if totalMax <= 0 {
		return 0, false
	}
	// Nilai akhir adalah akumulasi langsung poin yang diperoleh siswa (mis. 30 soal × 2 poin = maks 60)
	return math.Round(totalEarned*100) / 100, true
}

func (r *repository) SubmitExamSession(ctx context.Context, sessionID string, score float64) error {
	now := time.Now()
	finalScore := score
	if calcScore, ok := r.calculateSessionScoreFromDB(ctx, sessionID); ok {
		// Jika score dari siswa 0 atau berbeda karena browser siswa tidak memegang kunci jawaban, gunakan kalkulasi otoritatif database
		// Namun jika guru mengirimkan nilai koreksi manual (score > calcScore karena nilai esai), gunakan nilai yang lebih tinggi / nilai guru
		if score <= 0 || calcScore > 0 {
			if score > calcScore {
				finalScore = score
			} else {
				finalScore = calcScore
			}
		}
	}
	return r.db.WithContext(ctx).Table("cbt_student_sessions").
		Where("id = ?", sessionID).
		Updates(map[string]interface{}{
			"status":       "SUBMITTED",
			"submitted_at": now,
			"score":        finalScore,
		}).Error
}

func (r *repository) SaveStudentAnswer(ctx context.Context, ans *domain.CBTStudentAnswer) error {
	if ans.ID == "" {
		ans.ID = "ans-" + uuid.NewString()[:8]
	}
	if ans.AnsweredAt.IsZero() {
		ans.AnsweredAt = time.Now()
	}

	return r.db.WithContext(ctx).Table("cbt_student_answers").
		Clauses(clause.OnConflict{
			Columns:   []clause.Column{{Name: "session_id"}, {Name: "question_id"}},
			DoUpdates: clause.AssignmentColumns([]string{"selected_option", "essay_answer", "is_doubtful", "is_correct", "score_obtained", "answered_at"}),
		}).Create(ans).Error
}

func (r *repository) BatchSaveStudentAnswers(ctx context.Context, sessionID string, answers []domain.CBTStudentAnswer) error {
	for i := range answers {
		// Jangan timpa jawaban yang sudah tersimpan di database dengan string kosong jika payload parsial
		if answers[i].SelectedOption == "" && answers[i].EssayAnswer == "" {
			continue
		}
		answers[i].SessionID = sessionID
		if answers[i].ID == "" {
			answers[i].ID = "ans-" + uuid.NewString()[:8]
		}
		if answers[i].AnsweredAt.IsZero() {
			answers[i].AnsweredAt = time.Now()
		}
		_ = r.db.WithContext(ctx).Table("cbt_student_answers").
			Clauses(clause.OnConflict{
				Columns:   []clause.Column{{Name: "session_id"}, {Name: "question_id"}},
				DoUpdates: clause.AssignmentColumns([]string{"selected_option", "essay_answer", "is_doubtful", "is_correct", "score_obtained", "answered_at"}),
			}).Create(&answers[i]).Error
	}
	return nil
}

func (r *repository) ListLiveProctoringSessions(ctx context.Context, examID string) ([]domain.CBTStudentSession, []domain.CBTViolationLog, []domain.CBTStudentAnswer, error) {
	var sessions []domain.CBTStudentSession
	err := r.db.WithContext(ctx).Table("cbt_student_sessions").
		Where("exam_id = ?", examID).
		Order("started_at desc").
		Find(&sessions).Error
	if err != nil {
		return nil, nil, nil, err
	}

	var sessionIDs []string
	for _, s := range sessions {
		sessionIDs = append(sessionIDs, s.ID)
	}

	var logs []domain.CBTViolationLog
	var answers []domain.CBTStudentAnswer
	if len(sessionIDs) > 0 {
		r.db.WithContext(ctx).Table("cbt_violation_logs").
			Where("session_id IN ?", sessionIDs).
			Order("created_at desc").
			Find(&logs)

		r.db.WithContext(ctx).Table("cbt_student_answers").
			Where("session_id IN ?", sessionIDs).
			Order("answered_at asc").
			Find(&answers)
	}

	return sessions, logs, answers, nil
}

func (r *repository) GetStudentAnswers(ctx context.Context, sessionID string) ([]domain.CBTStudentAnswer, error) {
	var answers []domain.CBTStudentAnswer
	err := r.db.WithContext(ctx).Table("cbt_student_answers").
		Where("session_id = ?", sessionID).
		Order("answered_at asc").
		Find(&answers).Error
	return answers, err
}

func resolveExecGradeLevel(classCode, targetGrade, examClassCode string) (string, string) {
	for _, raw := range []string{classCode, targetGrade, examClassCode} {
		s := strings.ToUpper(strings.TrimSpace(raw))
		s = strings.TrimSpace(strings.TrimPrefix(s, "KELAS"))
		if s == "" {
			continue
		}
		if strings.HasPrefix(s, "VIII") || strings.HasPrefix(s, "8") {
			return "8", "Kelas VIII"
		}
		if strings.HasPrefix(s, "VII") || strings.HasPrefix(s, "7") {
			return "7", "Kelas VII"
		}
		if strings.HasPrefix(s, "IX") || strings.HasPrefix(s, "9") {
			return "9", "Kelas IX"
		}
	}
	return "", ""
}

func (r *repository) GetExecutiveCBTScores(ctx context.Context, period string) (*domain.CBTExecutiveScoresResponse, error) {
	now := time.Now()
	today := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, now.Location())
	code := "semester"
	since := time.Date(now.Year(), time.January, 1, 0, 0, 0, 0, now.Location())
	if now.Month() >= time.July {
		since = time.Date(now.Year(), time.July, 1, 0, 0, 0, 0, now.Location())
	}
	switch strings.ToLower(strings.TrimSpace(period)) {
	case "week", "minggu":
		code = "week"
		since = today.AddDate(0, 0, -6)
	case "month", "bulan":
		code = "month"
		since = time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, now.Location())
	}

	var totalExams int64
	_ = r.db.WithContext(ctx).
		Table("cbt_exams").
		Where("COALESCE(start_time, created_at) >= ?", since).
		Count(&totalExams).Error

	type scoreRow struct {
		ExamID           string  `gorm:"column:exam_id"`
		SessionClassCode string  `gorm:"column:session_class_code"`
		TargetGradeLevel string  `gorm:"column:target_grade_level"`
		ExamClassCode    string  `gorm:"column:exam_class_code"`
		Score            float64 `gorm:"column:score"`
	}
	var rows []scoreRow
	err := r.db.WithContext(ctx).
		Table("cbt_student_sessions AS s").
		Select("s.exam_id, COALESCE(s.class_code,'') AS session_class_code, COALESCE(e.target_grade_level,'') AS target_grade_level, COALESCE(e.class_code,'') AS exam_class_code, s.score").
		Joins("JOIN cbt_exams AS e ON e.id = s.exam_id").
		Where("UPPER(s.status) = 'SUBMITTED' AND COALESCE(s.submitted_at, s.started_at) >= ?", since).
		Scan(&rows).Error
	if err != nil {
		return nil, err
	}

	type bucket struct {
		label string
		sum   float64
		count int
		exams map[string]bool
	}
	order := []string{"7", "8", "9"}
	buckets := map[string]*bucket{
		"7": {label: "Kelas VII", exams: make(map[string]bool)},
		"8": {label: "Kelas VIII", exams: make(map[string]bool)},
		"9": {label: "Kelas IX", exams: make(map[string]bool)},
	}

	totalSubmitted := 0
	for _, row := range rows {
		gl, _ := resolveExecGradeLevel(row.SessionClassCode, row.TargetGradeLevel, row.ExamClassCode)
		if gl == "" {
			continue
		}
		sc := row.Score
		if sc < 0 {
			sc = 0
		}
		if sc > 100 {
			sc = 100
		}
		b := buckets[gl]
		b.sum += sc
		b.count++
		b.exams[row.ExamID] = true
		totalSubmitted++
	}

	grades := make([]domain.CBTGradeAverage, 0, 3)
	for _, gl := range order {
		b := buckets[gl]
		if b.count == 0 {
			continue
		}
		avg := math.Round((b.sum/float64(b.count))*10) / 10
		grades = append(grades, domain.CBTGradeAverage{
			GradeLevel:   gl,
			Label:        b.label,
			AverageScore: avg,
			AttemptCount: b.count,
			ExamCount:    len(b.exams),
		})
	}

	return &domain.CBTExecutiveScoresResponse{
		Period:         code,
		HasData:        totalSubmitted > 0,
		TotalExams:     int(totalExams),
		TotalSubmitted: totalSubmitted,
		Grades:         grades,
	}, nil
}
