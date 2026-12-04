package postgresql

import (
	"context"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/sso/sso-be/sso/module/class_promotion/domain"
	"gorm.io/gorm"
)

type repository struct {
	db *gorm.DB
}

func NewRepository(db *gorm.DB) domain.Repository {
	_ = db.Exec(`
		ALTER TABLE school_people
			ADD COLUMN IF NOT EXISTS parent_phone VARCHAR(30) DEFAULT '',
			ADD COLUMN IF NOT EXISTS parent_name VARCHAR(150) DEFAULT '',
			ADD COLUMN IF NOT EXISTS student_status VARCHAR(20) DEFAULT 'ACTIVE',
			ADD COLUMN IF NOT EXISTS graduation_year INT NULL;
	`).Error
	_ = db.Exec(`
		ALTER TABLE accounts
			ADD COLUMN IF NOT EXISTS parent_phone VARCHAR(30) DEFAULT '',
			ADD COLUMN IF NOT EXISTS student_status VARCHAR(20) DEFAULT 'ACTIVE';
	`).Error
	_ = db.AutoMigrate(&domain.PromotionBatch{}, &domain.StudentClassHistory{})
	return &repository{db: db}
}

func normalizeClassKey(v string) string {
	s := strings.ToUpper(strings.TrimSpace(v))
	s = strings.NewReplacer("KELAS", "", "ROMBEL", "", " ", "", "-", "", "_", "").Replace(s)
	return s
}

func triggerAsyncRaporSync() {
	go func() {
		client := &http.Client{Timeout: 5 * time.Second}
		req, err := http.NewRequest(http.MethodPost, "http://rapor-api:8080/api/school/sync-sso", nil)
		if err == nil {
			_, _ = client.Do(req)
		}
	}()
}

func (r *repository) ListActiveStudents(ctx context.Context, sourceClass string) ([]domain.StudentCandidate, error) {
	var rows []domain.StudentCandidate
	q := r.db.WithContext(ctx).Table("school_people").
		Select("id, COALESCE(nisn, '') AS nisn, full_name, COALESCE(class_name, '') AS class_name, COALESCE(NULLIF(student_status, ''), 'ACTIVE') AS student_status, barcode_token").
		Where("person_type = ? AND is_active = ? AND COALESCE(NULLIF(student_status, ''), 'ACTIVE') = ?", "SISWA", true, "ACTIVE").
		Order("class_name ASC, full_name ASC")

	if sc := strings.TrimSpace(sourceClass); sc != "" && strings.ToUpper(sc) != "ALL" {
		q = q.Where("UPPER(TRIM(COALESCE(class_name, ''))) = ?", strings.ToUpper(sc))
	}
	if err := q.Find(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

func (r *repository) FindStudentsByIDsOrNISNs(ctx context.Context, ids []string, nisns []string) ([]domain.StudentCandidate, error) {
	if len(ids) == 0 && len(nisns) == 0 {
		return []domain.StudentCandidate{}, nil
	}
	var rows []domain.StudentCandidate
	q := r.db.WithContext(ctx).Table("school_people").
		Select("id, COALESCE(nisn, '') AS nisn, full_name, COALESCE(class_name, '') AS class_name, COALESCE(NULLIF(student_status, ''), 'ACTIVE') AS student_status, barcode_token").
		Where("person_type = ?", "SISWA")

	switch {
	case len(ids) > 0 && len(nisns) > 0:
		q = q.Where("(id IN ? OR nisn IN ?)", ids, nisns)
	case len(ids) > 0:
		q = q.Where("id IN ?", ids)
	default:
		q = q.Where("nisn IN ?", nisns)
	}
	if err := q.Find(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

func (r *repository) ExecutePromotionBatch(ctx context.Context, batch *domain.PromotionBatch, histories []domain.StudentClassHistory, items []domain.PromotionMappingItem) error {
	now := time.Now()
	if batch.ID == "" {
		batch.ID = uuid.New().String()
	}
	if batch.Status == "" {
		batch.Status = "APPLIED"
	}
	batch.CreatedAt = now

	err := r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(batch).Error; err != nil {
			return err
		}

		// Muat daftar kelas yang terdaftar agar class_enrollments ikut terbarui
		var classRows []struct {
			ID        string `gorm:"column:id"`
			ClassCode string `gorm:"column:class_code"`
		}
		_ = tx.Table("classes").Select("id, class_code").Find(&classRows).Error
		classByKey := make(map[string][]string, len(classRows))
		for _, cr := range classRows {
			k := normalizeClassKey(cr.ClassCode)
			if k != "" {
				classByKey[k] = append(classByKey[k], cr.ID)
			}
		}

		for i := range items {
			it := items[i]
			targetStatus := it.TargetStatus
			if targetStatus == "" {
				targetStatus = "ACTIVE"
			}
			isActive := targetStatus == "ACTIVE"

			// Update school_people (TANPA menyentuh barcode_token atau nisn)
			spUpdates := map[string]interface{}{
				"class_name":     it.ToClassName,
				"student_status": targetStatus,
				"is_active":      isActive,
				"updated_at":     now,
			}
			if it.GraduationYear != nil {
				spUpdates["graduation_year"] = *it.GraduationYear
			}
			if err := tx.Table("school_people").Where("id = ?", it.StudentSSOID).Updates(spUpdates).Error; err != nil {
				return err
			}

			// Sinkronkan class_name & status ke tabel accounts (tanpa menyentuh username/password/nisn)
			accUpdates := map[string]interface{}{
				"class_name":     it.ToClassName,
				"student_status": targetStatus,
				"is_active":      isActive,
				"updated_at":     now,
			}
			accWhere := tx.Table("accounts").Where("person_id = ? OR id = ?", it.StudentSSOID, it.StudentSSOID)
			if strings.TrimSpace(it.StudentNISN) != "" {
				accWhere = tx.Table("accounts").Where("person_id = ? OR id = ? OR (nisn <> '' AND nisn = ?)", it.StudentSSOID, it.StudentSSOID, strings.TrimSpace(it.StudentNISN))
			}
			_ = accWhere.Updates(accUpdates).Error

			// Perbarui enrollment kelas jika kelas baru berbeda dan terdaftar di tabel classes
			if isActive && strings.TrimSpace(it.ToClassName) != "" && normalizeClassKey(it.FromClassName) != normalizeClassKey(it.ToClassName) {
				if targetClassIDs, ok := classByKey[normalizeClassKey(it.ToClassName)]; ok && len(targetClassIDs) > 0 {
					for _, cid := range targetClassIDs {
						var cnt int64
						_ = tx.Table("class_enrollments").Where("class_id = ? AND student_id = ?", cid, it.StudentSSOID).Count(&cnt).Error
						if cnt == 0 {
							_ = tx.Table("class_enrollments").Create(map[string]interface{}{
								"id":          uuid.New().String(),
								"class_id":    cid,
								"student_id":  it.StudentSSOID,
								"enrolled_at": now,
							}).Error
						}
					}
				}
			}
		}

		if len(histories) > 0 {
			for i := range histories {
				if histories[i].ID == "" {
					histories[i].ID = uuid.New().String()
				}
				bid := batch.ID
				histories[i].BatchID = &bid
				histories[i].CreatedAt = now
			}
			if err := tx.CreateInBatches(&histories, 100).Error; err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		return err
	}

	triggerAsyncRaporSync()
	return nil
}

func (r *repository) RollbackPromotionBatch(ctx context.Context, batchID, actorID string) (*domain.PromotionBatch, error) {
	var batch domain.PromotionBatch
	now := time.Now()

	err := r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("id = ?", batchID).First(&batch).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return errors.New("batch kenaikan kelas tidak ditemukan")
			}
			return err
		}
		if batch.Status == "ROLLED_BACK" {
			return errors.New("batch ini sudah pernah di-rollback sebelumnya")
		}

		var histories []domain.StudentClassHistory
		if err := tx.Where("batch_id = ?", batchID).Find(&histories).Error; err != nil {
			return err
		}

		for _, h := range histories {
			prevStatus := h.FromStudentStatus
			if prevStatus == "" {
				prevStatus = "ACTIVE"
			}
			prevActive := prevStatus == "ACTIVE"

			spUpdates := map[string]interface{}{
				"class_name":      h.FromClassName,
				"student_status":  prevStatus,
				"is_active":       prevActive,
				"graduation_year": nil,
				"updated_at":      now,
			}
			if err := tx.Table("school_people").Where("id = ?", h.StudentSSOID).Updates(spUpdates).Error; err != nil {
				return err
			}

			accUpdates := map[string]interface{}{
				"class_name":     h.FromClassName,
				"student_status": prevStatus,
				"is_active":      prevActive,
				"updated_at":     now,
			}
			accWhere := tx.Table("accounts").Where("person_id = ? OR id = ?", h.StudentSSOID, h.StudentSSOID)
			if strings.TrimSpace(h.StudentNISN) != "" {
				accWhere = tx.Table("accounts").Where("person_id = ? OR id = ? OR (nisn <> '' AND nisn = ?)", h.StudentSSOID, h.StudentSSOID, strings.TrimSpace(h.StudentNISN))
			}
			_ = accWhere.Updates(accUpdates).Error
		}

		if err := tx.Model(&domain.PromotionBatch{}).Where("id = ?", batchID).Updates(map[string]interface{}{
			"status":         "ROLLED_BACK",
			"rolled_back_at": now,
			"rolled_back_by": actorID,
		}).Error; err != nil {
			return err
		}

		batch.Status = "ROLLED_BACK"
		batch.RolledBackAt = &now
		batch.RolledBackBy = actorID
		return nil
	})
	if err != nil {
		return nil, err
	}

	triggerAsyncRaporSync()
	return &batch, nil
}

func (r *repository) ListBatches(ctx context.Context) ([]domain.PromotionBatch, error) {
	var list []domain.PromotionBatch
	err := r.db.WithContext(ctx).Order("created_at DESC").Find(&list).Error
	return list, err
}

func (r *repository) GetBatchDetail(ctx context.Context, batchID string) (*domain.PromotionBatchDetail, error) {
	var batch domain.PromotionBatch
	if err := r.db.WithContext(ctx).Where("id = ?", batchID).First(&batch).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("batch kenaikan kelas tidak ditemukan")
		}
		return nil, err
	}
	var history []domain.StudentClassHistory
	if err := r.db.WithContext(ctx).Where("batch_id = ?", batchID).Order("from_class_name ASC, student_name ASC").Find(&history).Error; err != nil {
		return nil, err
	}
	return &domain.PromotionBatchDetail{
		Batch:   &batch,
		History: history,
	}, nil
}

func (r *repository) GetStudentHistory(ctx context.Context, studentID string) ([]domain.StudentClassHistory, error) {
	var history []domain.StudentClassHistory
	err := r.db.WithContext(ctx).
		Where("student_sso_id = ? OR student_nisn = ?", studentID, studentID).
		Order("created_at DESC").
		Find(&history).Error
	return history, err
}

func (r *repository) HasIdentityWritePermission(ctx context.Context, userID string) (bool, error) {
	if strings.TrimSpace(userID) == "" {
		return false, nil
	}
	var count int64
	err := r.db.WithContext(ctx).
		Table("admin_permissions").
		Where("user_id = ? AND module_code = ? AND (can_create = TRUE OR can_edit = TRUE)", userID, "sso_identity").
		Count(&count).Error
	if err != nil {
		return false, err
	}
	return count > 0, nil
}
