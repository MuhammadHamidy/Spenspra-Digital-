package postgresql

import (
	"context"
	"strings"
	"sync"
	"time"

	"github.com/spenspra/kesiswaan-be/internal/parentwa/domain"
	"github.com/spenspra/kesiswaan-be/internal/ssoclient"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

const scheduleCacheTTL = 5 * time.Minute

type repository struct {
	db           *gorm.DB
	ssoClient    *ssoclient.Client
	schedMu      sync.RWMutex
	schedCache   map[int]domain.ParentWASchedule
	schedCacheAt time.Time
}

func NewRepository(db *gorm.DB, ssoClient *ssoclient.Client) domain.Repository {
	_ = db.Exec(`CREATE SCHEMA IF NOT EXISTS presensi`).Error
	_ = db.AutoMigrate(&domain.ParentWASchedule{}, &domain.ParentWALog{})
	_ = db.Exec(`CREATE UNIQUE INDEX IF NOT EXISTS uq_parent_wa_log_student_date ON presensi.parent_wa_logs (student_sso_id, report_date)`).Error
	_ = db.Exec(`INSERT INTO presensi.parent_wa_schedules (day_of_week, dismissal_time, is_enabled, updated_by)
		VALUES (1,'14:30',TRUE,'SYSTEM_SEED'),(2,'14:30',TRUE,'SYSTEM_SEED'),(3,'14:30',TRUE,'SYSTEM_SEED'),
		       (4,'14:30',TRUE,'SYSTEM_SEED'),(5,'11:30',TRUE,'SYSTEM_SEED'),(6,'13:00',TRUE,'SYSTEM_SEED')
		ON CONFLICT (day_of_week) DO NOTHING`).Error
	return &repository{db: db, ssoClient: ssoClient}
}

func (r *repository) ListSchedules(ctx context.Context) ([]domain.ParentWASchedule, error) {
	var list []domain.ParentWASchedule
	if err := r.db.WithContext(ctx).Model(&domain.ParentWASchedule{}).
		Order("day_of_week ASC").Find(&list).Error; err != nil {
		return nil, err
	}
	for i := range list {
		list[i].DayName = domain.DayNameFromNumber(list[i].DayOfWeek)
	}
	return list, nil
}

func (r *repository) GetScheduleByDay(ctx context.Context, dayOfWeek int) (*domain.ParentWASchedule, error) {
	r.schedMu.RLock()
	if r.schedCache != nil && time.Since(r.schedCacheAt) < scheduleCacheTTL {
		sched, ok := r.schedCache[dayOfWeek]
		r.schedMu.RUnlock()
		if !ok {
			return nil, nil
		}
		cp := sched
		return &cp, nil
	}
	r.schedMu.RUnlock()

	list, err := r.ListSchedules(ctx)
	if err != nil {
		return nil, err
	}

	nextCache := make(map[int]domain.ParentWASchedule, len(list))
	for _, item := range list {
		nextCache[item.DayOfWeek] = item
	}

	r.schedMu.Lock()
	r.schedCache = nextCache
	r.schedCacheAt = time.Now()
	sched, ok := r.schedCache[dayOfWeek]
	r.schedMu.Unlock()

	if !ok {
		return nil, nil
	}
	cp := sched
	return &cp, nil
}

func (r *repository) SaveSchedules(ctx context.Context, items []domain.ParentWASchedule) error {
	if len(items) == 0 {
		return nil
	}
	if err := r.db.WithContext(ctx).Clauses(clause.OnConflict{
		Columns:   []clause.Column{{Name: "day_of_week"}},
		DoUpdates: clause.AssignmentColumns([]string{"dismissal_time", "is_enabled", "updated_by", "updated_at"}),
	}).Create(&items).Error; err != nil {
		return err
	}
	r.schedMu.Lock()
	r.schedCache = nil
	r.schedCacheAt = time.Time{}
	r.schedMu.Unlock()
	return nil
}

func (r *repository) GetDailyStudentAttendances(ctx context.Context, reportDate, className string) ([]domain.DailyAttendanceRow, error) {
	var rows []domain.DailyAttendanceRow
	q := r.db.WithContext(ctx).Table("presensi.lesson_attendances AS la").
		Select(`
			la.student_sso_id,
			la.student_nisn,
			la.student_name,
			lj.class_name,
			lj.session_date AS report_date,
			'' AS parent_name,
			'' AS parent_phone,
			lj.period_number,
			lj.start_time,
			lj.end_time,
			lj.subject_code,
			lj.subject_name,
			la.status,
			la.reason_note,
			COALESCE(NULLIF(lj.recorded_by_teacher_name, ''), lj.scheduled_teacher_name) AS teacher_name
		`).
		Joins("JOIN presensi.lesson_journals AS lj ON lj.id = la.journal_id").
		Where("lj.session_date = ?", strings.TrimSpace(reportDate))

	if strings.TrimSpace(className) != "" {
		q = q.Where("UPPER(lj.class_name) = UPPER(?)", strings.TrimSpace(className))
	}

	if err := q.Order("lj.class_name ASC, la.student_name ASC, lj.period_number ASC").Scan(&rows).Error; err != nil {
		return nil, err
	}

	if r.ssoClient != nil && len(rows) > 0 {
		if students, err := r.ssoClient.ListPeople(ctx, ssoclient.AuthHeaderFromContext(ctx), "SISWA"); err == nil {
			byID := make(map[string]ssoclient.Person, len(students))
			byNISN := make(map[string]ssoclient.Person, len(students))
			for _, st := range students {
				byID[strings.TrimSpace(st.ID)] = st
				if n := strings.TrimSpace(st.NISN); n != "" {
					byNISN[n] = st
				}
			}
			for i := range rows {
				p, ok := byID[strings.TrimSpace(rows[i].StudentSsoID)]
				if !ok && strings.TrimSpace(rows[i].StudentNISN) != "" {
					p, ok = byNISN[strings.TrimSpace(rows[i].StudentNISN)]
				}
				if ok {
					if rows[i].StudentNISN == "" {
						rows[i].StudentNISN = p.NISN
					}
					if rows[i].StudentName == "" {
						rows[i].StudentName = p.FullName
					}
					rows[i].ParentName = p.ParentName
					rows[i].ParentPhone = p.ParentPhone
				}
			}
		}
	}

	return rows, nil
}

func (r *repository) UpsertWALog(ctx context.Context, log *domain.ParentWALog) error {
	err := r.db.WithContext(ctx).Clauses(clause.OnConflict{
		Columns: []clause.Column{{Name: "student_sso_id"}, {Name: "report_date"}},
		DoUpdates: clause.AssignmentColumns([]string{
			"student_nisn", "student_name", "class_name", "parent_name", "parent_phone",
			"summary_payload", "message_text", "has_absence_alert", "status", "error_message",
			"provider", "updated_at",
		}),
	}).Create(log).Error
	if err != nil {
		return err
	}
	var actual struct {
		ID string `gorm:"column:id"`
	}
	if qErr := r.db.WithContext(ctx).Model(&domain.ParentWALog{}).
		Select("id").
		Where("student_sso_id = ? AND report_date = ?", log.StudentSsoID, log.ReportDate).
		First(&actual).Error; qErr == nil && actual.ID != "" {
		log.ID = actual.ID
	}
	return nil
}

func (r *repository) UpdateWALogStatus(
	ctx context.Context,
	id, status, errorMsg, provider string,
	sentAt *time.Time,
	incRetry bool,
) error {
	updates := map[string]interface{}{
		"status":        status,
		"error_message": errorMsg,
		"updated_at":    time.Now(),
	}
	if strings.TrimSpace(provider) != "" {
		updates["provider"] = provider
	}
	if sentAt != nil {
		updates["sent_at"] = sentAt
	}
	if incRetry {
		updates["retry_count"] = gorm.Expr("retry_count + 1")
	}
	return r.db.WithContext(ctx).Model(&domain.ParentWALog{}).Where("id = ?", id).Updates(updates).Error
}

func (r *repository) GetWALogByID(ctx context.Context, id string) (*domain.ParentWALog, error) {
	var log domain.ParentWALog
	if err := r.db.WithContext(ctx).Where("id = ?", strings.TrimSpace(id)).First(&log).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			return nil, nil
		}
		return nil, err
	}
	return &log, nil
}

func (r *repository) ListWALogs(ctx context.Context, f domain.LogFilter) ([]domain.ParentWALog, error) {
	var list []domain.ParentWALog
	q := r.db.WithContext(ctx).Model(&domain.ParentWALog{})

	if strings.TrimSpace(f.ReportDate) != "" {
		q = q.Where("report_date = ?", strings.TrimSpace(f.ReportDate))
	}
	if strings.TrimSpace(f.ClassName) != "" {
		q = q.Where("UPPER(class_name) = UPPER(?)", strings.TrimSpace(f.ClassName))
	}
	if strings.TrimSpace(f.Status) != "" {
		q = q.Where("UPPER(status) = UPPER(?)", strings.TrimSpace(f.Status))
	}

	if err := q.Order("report_date DESC, class_name ASC, student_name ASC").Find(&list).Error; err != nil {
		return nil, err
	}
	return list, nil
}
