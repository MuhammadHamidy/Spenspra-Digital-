package postgresql

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/sso/sso-be/sso/module/school_people/domain"
	"gorm.io/gorm"
)

type Repository struct{ db *gorm.DB }

func NewRepository(db *gorm.DB) domain.Repository { return &Repository{db: db} }

func (r *Repository) FindAll(ctx context.Context, personType string) ([]*domain.Person, error) {
	var people []*domain.Person
	query := r.db.WithContext(ctx).Order("full_name ASC")
	if personType != "" {
		query = query.Where("person_type = ?", personType)
	}
	return people, query.Find(&people).Error
}

func (r *Repository) FindByID(ctx context.Context, id string) (*domain.Person, error) {
	var person domain.Person
	err := r.db.WithContext(ctx).Where("id = ?", id).First(&person).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	return &person, err
}

func (r *Repository) FindByBarcode(ctx context.Context, token string) (*domain.Person, error) {
	var person domain.Person
	cleanToken := strings.TrimSpace(token)
	err := r.db.WithContext(ctx).
		Where("(barcode_token = ? OR nisn = ? OR nip = ? OR id = ?) AND barcode_status = ? AND is_active = ?",
			cleanToken, cleanToken, cleanToken, cleanToken, "ACTIVE", true).
		First(&person).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	return &person, err
}

func (r *Repository) Create(ctx context.Context, person *domain.Person) error {
	if person.ID == "" {
		person.ID = uuid.New().String()
	}
	return r.db.WithContext(ctx).Create(person).Error
}

func (r *Repository) Update(ctx context.Context, id string, req domain.UpdatePersonRequest) (*domain.Person, error) {
	parentPhone := strings.TrimSpace(req.ParentPhone)
	if parentPhone == "" && req.PersonType == "SISWA" {
		parentPhone = strings.TrimSpace(req.Phone)
	}
	updates := map[string]interface{}{
		"person_type": req.PersonType, "full_name": req.FullName, "nisn": req.NISN,
		"nip": req.NIP, "email": req.Email, "phone": req.Phone,
		"parent_phone": parentPhone, "parent_name": strings.TrimSpace(req.ParentName),
		"class_name": req.ClassName, "position": req.Position, "updated_at": time.Now(),
	}
	if s := strings.ToUpper(strings.TrimSpace(req.StudentStatus)); s != "" {
		updates["student_status"] = s
	}
	if req.GraduationYear != nil {
		updates["graduation_year"] = *req.GraduationYear
	}
	if req.IsActive != nil {
		updates["is_active"] = *req.IsActive
	}
	if err := r.db.WithContext(ctx).Model(&domain.Person{}).Where("id = ?", id).Updates(updates).Error; err != nil {
		return nil, err
	}

	// Sinkronkan perubahan profil & kelas (class_name) ke tabel accounts agar langsung terbaca saat login e-Learning/Rapor
	accUpdates := map[string]interface{}{
		"full_name":    req.FullName,
		"class_name":   req.ClassName,
		"email":        req.Email,
		"phone":        req.Phone,
		"parent_phone": parentPhone,
		"updated_at":   time.Now(),
	}
	if s := strings.ToUpper(strings.TrimSpace(req.StudentStatus)); s != "" {
		accUpdates["student_status"] = s
	}
	if strings.TrimSpace(req.NISN) != "" {
		accUpdates["nisn"] = strings.TrimSpace(req.NISN)
	}
	_ = r.db.WithContext(ctx).Table("accounts").
		Where("person_id = ? OR id = ? OR (nisn <> '' AND nisn = ?)", id, id, strings.TrimSpace(req.NISN)).
		Updates(accUpdates).Error

	return r.FindByID(ctx, id)
}

func (r *Repository) RevokeBarcode(ctx context.Context, id string) error {
	result := r.db.WithContext(ctx).Model(&domain.Person{}).Where("id = ?", id).
		Updates(map[string]interface{}{"barcode_status": "REVOKED", "is_active": false, "updated_at": time.Now()})
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected == 0 {
		return errors.New("data master tidak ditemukan")
	}
	return nil
}

func (r *Repository) Delete(ctx context.Context, id string) error {
	result := r.db.WithContext(ctx).Where("id = ?", id).Delete(&domain.Person{})
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected == 0 {
		return errors.New("data master tidak ditemukan")
	}
	// Ikut hapus akun login SSO yang tertaut agar siswa/guru yang dihapus tidak menjadi akun hantu
	_ = r.db.WithContext(ctx).Table("accounts").Where("person_id = ? OR id = ?", id, id).Delete(nil).Error
	return nil
}
