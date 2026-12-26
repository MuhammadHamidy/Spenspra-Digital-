package bk

import (
	"context"
	"errors"
	"strings"
	"time"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type pgRepository struct {
	db     *gorm.DB
	cipher *FieldCipher
}

func NewRepository(db *gorm.DB) Repository {
	return NewRepositoryWithCipher(db, NewFieldCipherFromEnv())
}

func NewRepositoryWithCipher(db *gorm.DB, cipher *FieldCipher) Repository {
	if db != nil {
		_ = db.Exec(`ALTER TABLE bk_ai_messages ADD COLUMN IF NOT EXISTS prompt_tokens integer NOT NULL DEFAULT 0`).Error
		_ = db.Exec(`ALTER TABLE bk_ai_messages ADD COLUMN IF NOT EXISTS completion_tokens integer NOT NULL DEFAULT 0`).Error
		_ = db.Exec(`ALTER TABLE bk_ai_messages ADD COLUMN IF NOT EXISTS total_tokens integer NOT NULL DEFAULT 0`).Error
	}
	return &pgRepository{db: db, cipher: cipher}
}

func (r *pgRepository) UpsertPlot(ctx context.Context, plot *CounselorPlot) error {
	return r.db.WithContext(ctx).
		Clauses(clause.OnConflict{
			Columns: []clause.Column{
				{Name: "academic_year"},
				{Name: "semester"},
				{Name: "class_name"},
			},
			DoUpdates: clause.AssignmentColumns([]string{
				"counselor_sso_id",
				"counselor_name",
				"counselor_nip",
				"notes",
				"is_active",
				"assigned_by_sso_id",
				"assigned_by_name",
				"updated_at",
			}),
		}).
		Create(plot).Error
}

func (r *pgRepository) ListPlots(ctx context.Context, academicYear, semester string) ([]CounselorPlot, error) {
	q := r.db.WithContext(ctx).Model(&CounselorPlot{})
	if academicYear != "" {
		q = q.Where("academic_year = ?", academicYear)
	}
	if semester != "" {
		q = q.Where("semester = ?", semester)
	}
	var out []CounselorPlot
	if err := q.Order("class_name ASC").Find(&out).Error; err != nil {
		return nil, err
	}
	return out, nil
}

func (r *pgRepository) FindPlotByClass(ctx context.Context, academicYear, semester, className string) (*CounselorPlot, error) {
	var plot CounselorPlot
	err := r.db.WithContext(ctx).
		Where("academic_year = ? AND semester = ? AND UPPER(class_name) = ? AND is_active = TRUE",
			academicYear, semester, strings.ToUpper(strings.TrimSpace(className))).
		First(&plot).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &plot, nil
}

func (r *pgRepository) DeletePlot(ctx context.Context, id string) error {
	return r.db.WithContext(ctx).Where("id = ?", id).Delete(&CounselorPlot{}).Error
}

func (r *pgRepository) CreateAISession(ctx context.Context, sess *AISession) error {
	return r.db.WithContext(ctx).Create(sess).Error
}

func (r *pgRepository) UpdateAISession(ctx context.Context, sess *AISession) error {
	return r.db.WithContext(ctx).Save(sess).Error
}

func (r *pgRepository) GetAISessionByID(ctx context.Context, id string) (*AISession, error) {
	var sess AISession
	err := r.db.WithContext(ctx).Where("id = ?", id).First(&sess).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &sess, nil
}

func (r *pgRepository) ListAISessionsByStudent(ctx context.Context, studentSsoID string) ([]AISession, error) {
	var out []AISession
	err := r.db.WithContext(ctx).
		Where("student_sso_id = ?", studentSsoID).
		Order("updated_at DESC").
		Find(&out).Error
	return out, err
}

func (r *pgRepository) ListCrisisAISessions(ctx context.Context) ([]AISession, error) {
	var out []AISession
	err := r.db.WithContext(ctx).
		Where("crisis_flag = TRUE").
		Order("updated_at DESC").
		Find(&out).Error
	return out, err
}

func (r *pgRepository) CreateAIMessage(ctx context.Context, msg *AIMessage) error {
	if msg == nil {
		return nil
	}
	toStore := *msg
	if r.cipher != nil && r.cipher.Enabled() {
		enc, err := r.cipher.Encrypt(toStore.Content)
		if err != nil {
			return err
		}
		toStore.Content = enc
	}
	return r.db.WithContext(ctx).Create(&toStore).Error
}

func (r *pgRepository) ListAIMessages(ctx context.Context, sessionID string) ([]AIMessage, error) {
	var out []AIMessage
	err := r.db.WithContext(ctx).
		Where("session_id = ?", sessionID).
		Order("created_at ASC").
		Find(&out).Error
	if err != nil {
		return nil, err
	}
	if r.cipher != nil {
		for i := range out {
			if plain, decErr := r.cipher.Decrypt(out[i].Content); decErr == nil {
				out[i].Content = plain
			}
		}
	}
	return out, nil
}

func (r *pgRepository) CountStudentAIMessagesSince(ctx context.Context, studentSsoID string, since time.Time) (int64, error) {
	var count int64
	err := r.db.WithContext(ctx).
		Table("bk_ai_messages m").
		Joins("JOIN bk_ai_sessions s ON s.id = m.session_id").
		Where("s.student_sso_id = ? AND m.role = 'USER' AND m.is_crisis_triggered = FALSE AND m.created_at >= ?", studentSsoID, since).
		Count(&count).Error
	return count, err
}

func (r *pgRepository) CreateAppointment(ctx context.Context, appt *BKAppointment) error {
	return r.db.WithContext(ctx).Create(appt).Error
}

func (r *pgRepository) GetAppointmentByID(ctx context.Context, id string) (*BKAppointment, error) {
	var appt BKAppointment
	err := r.db.WithContext(ctx).Where("id = ?", id).First(&appt).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &appt, nil
}

func (r *pgRepository) UpdateAppointment(ctx context.Context, appt *BKAppointment) error {
	return r.db.WithContext(ctx).Save(appt).Error
}

func (r *pgRepository) ListAppointments(ctx context.Context, studentSsoID, counselorSsoID, status string) ([]BKAppointment, error) {
	q := r.db.WithContext(ctx).Model(&BKAppointment{})
	if studentSsoID != "" {
		q = q.Where("student_sso_id = ?", studentSsoID)
	}
	if counselorSsoID != "" {
		q = q.Where("counselor_sso_id = ?", counselorSsoID)
	}
	if status != "" {
		q = q.Where("status = ?", strings.ToUpper(strings.TrimSpace(status)))
	}
	var out []BKAppointment
	err := q.Order("created_at DESC").Find(&out).Error
	return out, err
}

func (r *pgRepository) CreateSessionRecord(ctx context.Context, rec *BKSessionRecord) error {
	if rec == nil {
		return nil
	}
	toStore := *rec
	if r.cipher != nil && r.cipher.Enabled() {
		enc, err := r.cipher.Encrypt(toStore.PrivateCounselorNotes)
		if err != nil {
			return err
		}
		toStore.PrivateCounselorNotes = enc
	}
	return r.db.WithContext(ctx).Create(&toStore).Error
}

func (r *pgRepository) GetSessionRecordByID(ctx context.Context, id string) (*BKSessionRecord, error) {
	var rec BKSessionRecord
	err := r.db.WithContext(ctx).Where("id = ?", id).First(&rec).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	if r.cipher != nil {
		if plain, decErr := r.cipher.Decrypt(rec.PrivateCounselorNotes); decErr == nil {
			rec.PrivateCounselorNotes = plain
		}
	}
	return &rec, nil
}

func (r *pgRepository) UpdateSessionRecord(ctx context.Context, rec *BKSessionRecord) error {
	if rec == nil {
		return nil
	}
	toStore := *rec
	if r.cipher != nil && r.cipher.Enabled() {
		enc, err := r.cipher.Encrypt(toStore.PrivateCounselorNotes)
		if err != nil {
			return err
		}
		toStore.PrivateCounselorNotes = enc
	}
	return r.db.WithContext(ctx).Save(&toStore).Error
}

func (r *pgRepository) ListSessionRecords(ctx context.Context, studentSsoID, studentNISN, counselorSsoID string) ([]BKSessionRecord, error) {
	q := r.db.WithContext(ctx).Model(&BKSessionRecord{})
	if studentSsoID != "" && studentNISN != "" {
		q = q.Where("(student_sso_id = ? OR student_nisn = ?)", studentSsoID, studentNISN)
	} else if studentSsoID != "" {
		q = q.Where("student_sso_id = ?", studentSsoID)
	} else if studentNISN != "" {
		q = q.Where("student_nisn = ?", studentNISN)
	}
	if counselorSsoID != "" {
		q = q.Where("counselor_sso_id = ?", counselorSsoID)
	}
	var out []BKSessionRecord
	err := q.Order("session_date DESC, created_at DESC").Find(&out).Error
	if err != nil {
		return nil, err
	}
	if r.cipher != nil {
		for i := range out {
			if plain, decErr := r.cipher.Decrypt(out[i].PrivateCounselorNotes); decErr == nil {
				out[i].PrivateCounselorNotes = plain
			}
		}
	}
	return out, nil
}

func (r *pgRepository) CreateAccessAuditLog(ctx context.Context, entry *AccessAuditLog) error {
	if entry == nil {
		return nil
	}
	return r.db.WithContext(ctx).Create(entry).Error
}

func (r *pgRepository) ListAccessAuditLogs(ctx context.Context, actorSsoID string, limit int) ([]AccessAuditLog, error) {
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	q := r.db.WithContext(ctx).Model(&AccessAuditLog{})
	if strings.TrimSpace(actorSsoID) != "" {
		q = q.Where("actor_sso_id = ?", strings.TrimSpace(actorSsoID))
	}
	var out []AccessAuditLog
	err := q.Order("created_at DESC").Limit(limit).Find(&out).Error
	return out, err
}

func (r *pgRepository) PurgeExpiredNonCrisisMessages(ctx context.Context, cutoff time.Time) (int64, error) {
	var purgedCount int64
	err := r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var expiredIDs []string
		if err := tx.Model(&AISession{}).
			Where("crisis_flag = FALSE AND anonymized_at IS NULL AND updated_at < ?", cutoff).
			Pluck("id", &expiredIDs).Error; err != nil {
			return err
		}
		if len(expiredIDs) == 0 {
			return nil
		}
		if err := tx.Model(&AIMessage{}).
			Where("session_id IN ?", expiredIDs).
			Update("content", "[DIHAPUS SESUAI KEBIJAKAN RETENSI DATA]").Error; err != nil {
			return err
		}
		now := time.Now()
		res := tx.Model(&AISession{}).
			Where("id IN ?", expiredIDs).
			Updates(map[string]any{
				"student_name":  "Siswa (Dianonimkan)",
				"student_nisn":  "",
				"anonymized_at": now,
			})
		if res.Error != nil {
			return res.Error
		}
		purgedCount = res.RowsAffected
		return nil
	})
	return purgedCount, err
}
