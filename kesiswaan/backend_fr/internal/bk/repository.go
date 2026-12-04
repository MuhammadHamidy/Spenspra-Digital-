package bk

import (
	"context"
	"errors"
	"strings"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type pgRepository struct {
	db *gorm.DB
}

func NewRepository(db *gorm.DB) Repository {
	return &pgRepository{db: db}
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
	return r.db.WithContext(ctx).Create(msg).Error
}

func (r *pgRepository) ListAIMessages(ctx context.Context, sessionID string) ([]AIMessage, error) {
	var out []AIMessage
	err := r.db.WithContext(ctx).
		Where("session_id = ?", sessionID).
		Order("created_at ASC").
		Find(&out).Error
	return out, err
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
	return r.db.WithContext(ctx).Create(rec).Error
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
	return &rec, nil
}

func (r *pgRepository) UpdateSessionRecord(ctx context.Context, rec *BKSessionRecord) error {
	return r.db.WithContext(ctx).Save(rec).Error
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
	return out, err
}
