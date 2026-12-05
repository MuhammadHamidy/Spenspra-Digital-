package usecase

import (
	"context"
	"errors"
	"strings"

	"github.com/sso/sso-be/sso/module/admin_access/domain"
)

type useCase struct {
	repo domain.Repository
}

func NewUseCase(repo domain.Repository) domain.UseCase {
	return &useCase{repo: repo}
}

func (u *useCase) GetModuleCatalog() []domain.AdminModuleDefinition {
	return []domain.AdminModuleDefinition{
		{
			Code:        "sso_identity",
			Label:       "Identitas & Akses SSO",
			Description: "Kelola rombel, data siswa/guru, kartu QR/barcode, impor Excel, akses aplikasi, delegasi sub-admin, dan audit log.",
			Category:    "Pusat Identitas",
			Tone:        "primary",
			SubMenus: []domain.AdminSubMenuItem{
				{Code: "master_rombel", Label: "Rombongan Belajar", Href: "/admin/master-data?tab=rombel", TargetApp: "sso"},
				{Code: "master_siswa", Label: "Data Siswa", Href: "/admin/master-data?tab=siswa", TargetApp: "sso"},
				{Code: "master_guru", Label: "Guru & GTK", Href: "/admin/master-data?tab=guru_staf", TargetApp: "sso"},
				{Code: "master_semester", Label: "T.A & Semester", Href: "/admin/master-data?tab=semester", TargetApp: "sso"},
				{Code: "kalender_pendidikan", Label: "Kalender Pendidikan", Href: "/admin/kalender", TargetApp: "sso"},
				{Code: "class_promotion", Label: "Kenaikan Kelas & Mutasi", Href: "/admin/promotions", TargetApp: "sso"},
				{Code: "app_access", Label: "Akses Aplikasi", Href: "/admin/app-access", TargetApp: "sso"},
				{Code: "sub_admin", Label: "Delegasi Sub-Admin", Href: "/admin/sub-admin", TargetApp: "sso"},
				{Code: "barcodes", Label: "Kartu QR / Barcode", Href: "/students", TargetApp: "sso"},
				{Code: "import_excel", Label: "Import Excel", Href: "/admin/import", TargetApp: "sso"},
				{Code: "audit_log", Label: "Audit Log", Href: "/admin/audit-log", TargetApp: "sso"},
			},
		},
		{
			Code:        "akademik_rapor",
			Label:       "Akademik & e-Rapor",
			Description: "Kelola mata pelajaran, plotting guru pengampu–kelas, penetapan wali kelas, serta pantau progres & kunci nilai rapor.",
			Category:    "Akademik",
			Tone:        "primary",
			SubMenus: []domain.AdminSubMenuItem{
				{Code: "rapor_courses", Label: "Mata Pelajaran", Href: "/admin/subjects", TargetApp: "rapor"},
				{Code: "rapor_classes", Label: "Plotting Guru & Kelas", Href: "/admin/schedule", TargetApp: "rapor"},
				{Code: "rapor_komponen", Label: "Nilai Akhir Komponen", Href: "/penilaian/komponen", TargetApp: "rapor"},
				{Code: "rapor_teachers", Label: "Wali Kelas & Pengampu", Href: "/admin/teachers", TargetApp: "rapor"},
				{Code: "rapor_monitoring", Label: "Progres & Kunci Rapor", Href: "/admin/monitoring", TargetApp: "rapor"},
			},
		},
		{
			Code:        "kurikulum_presensi",
			Label:       "Kurikulum, Piket & Presensi",
			Description: "Kelola jadwal pelajaran, jadwal guru piket harian, progres perangkat ajar, presensi per mapel/JP, dan laporan WA orang tua.",
			Category:    "Kurikulum",
			Tone:        "secondary",
			SubMenus: []domain.AdminSubMenuItem{
				{Code: "kurikulum_perangkat", Label: "Perangkat Pembelajaran", Href: "/kurikulum/perangkat", TargetApp: "rapor"},
				{Code: "kurikulum_monitoring", Label: "Monitoring Penugasan & Checklist", Href: "/kurikulum/monitoring", TargetApp: "rapor"},
				{Code: "rapor_presensi_jurnal", Label: "Presensi JP & Jurnal Piket", Href: "/presensi/jurnal", TargetApp: "rapor"},
				{Code: "rapor_jadwal_piket", Label: "Jadwal Mapel & Guru Piket", Href: "/presensi/jadwal-piket", TargetApp: "rapor"},
				{Code: "rapor_wa_ortu", Label: "WA Orang Tua Pulang", Href: "/presensi/wa-ortu", TargetApp: "rapor"},
			},
		},
		{
			Code:        "cbt_proktor",
			Label:       "Ujian CBT & Proktor",
			Description: "Kelola kanal Spenspra Belajar, jadwal UTS/UAS/TKA, PIN pengawas, live proctoring, serta rekap nilai ujian.",
			Category:    "Asesmen CBT",
			Tone:        "secondary",
			SubMenus: []domain.AdminSubMenuItem{
				{Code: "cbt_belajar", Label: "Spenspra Belajar (UH)", Href: "/guru/ujian?channel=BELAJAR", TargetApp: "elearning"},
				{Code: "cbt_uts", Label: "Ujian UTS (ASTS)", Href: "/guru/ujian?channel=UTS", TargetApp: "elearning"},
				{Code: "cbt_uas", Label: "Ujian UAS (ASAS)", Href: "/guru/ujian?channel=UAS", TargetApp: "elearning", Badge: "Proktor"},
				{Code: "cbt_tka", Label: "Ujian TKA", Href: "/guru/ujian?channel=TKA", TargetApp: "elearning", Badge: "Proktor"},
				{Code: "cbt_monitoring_uas", Label: "Proktor Live & Nilai UAS", Href: "/guru/monitoring?channel=UAS", TargetApp: "elearning", Badge: "Live"},
				{Code: "cbt_monitoring_tka", Label: "Proktor Live & Nilai TKA", Href: "/guru/monitoring?channel=TKA", TargetApp: "elearning", Badge: "Live"},
			},
		},
		{
			Code:        "kesiswaan_bk",
			Label:       "Kesiswaan, BK & Tatib",
			Description: "Plotting guru BK per rombel, katalog jenis & poin pelanggaran tatib, pencatatan prestasi, serta layanan konseling.",
			Category:    "Kesiswaan",
			Tone:        "accent",
			SubMenus: []domain.AdminSubMenuItem{
				{Code: "kesiswaan_tatib", Label: "Katalog Poin & Pelanggaran", Href: "/tatib", TargetApp: "kesiswaan"},
				{Code: "kesiswaan_prestasi", Label: "Catatan Prestasi Siswa", Href: "/tatib?tab=prestasi", TargetApp: "kesiswaan"},
				{Code: "kesiswaan_bk_panel", Label: "Plotting & Konseling BK", Href: "/bk/panel", TargetApp: "kesiswaan"},
			},
		},
		{
			Code:        "perpus_literasi",
			Label:       "Perpustakaan & Literasi",
			Description: "Kelola koleksi buku, absensi kunjungan barcode, sirkulasi peminjaman, dan kurasi karya tulis siswa/guru.",
			Category:    "Literasi",
			Tone:        "success",
			SubMenus: []domain.AdminSubMenuItem{
				{Code: "perpus_pustakawan", Label: "Panel Pustakawan", Href: "/pustakawan", TargetApp: "perpus"},
				{Code: "perpus_karya_tulis", Label: "Kurasi Karya Tulis", Href: "/karya-tulis", TargetApp: "perpus"},
				{Code: "perpus_katalog", Label: "Katalog & Kunjungan", Href: "/", TargetApp: "perpus"},
			},
		},
	}
}

func validModuleSet(catalog []domain.AdminModuleDefinition) map[string]bool {
	set := make(map[string]bool, len(catalog))
	for _, m := range catalog {
		set[m.Code] = true
	}
	return set
}

func roleDefaultPermissions(roleUpper string) map[string]domain.EffectiveModulePermission {
	out := make(map[string]domain.EffectiveModulePermission)
	addFull := func(code string) {
		out[code] = domain.EffectiveModulePermission{
			ModuleCode: code,
			CanView:    true,
			CanCreate:  true,
			CanEdit:    true,
			CanDelete:  true,
			Source:     "ROLE",
		}
	}

	switch roleUpper {
	case "SUPER_ADMIN":
		for _, code := range []string{"sso_identity", "akademik_rapor", "kurikulum_presensi", "cbt_proktor", "kesiswaan_bk", "perpus_literasi"} {
			addFull(code)
		}
	case "ADMIN":
		addFull("sso_identity")
		addFull("akademik_rapor")
	case "ADMIN_RAPOR":
		addFull("akademik_rapor")
	case "ADMIN_ABSENSI":
		addFull("kurikulum_presensi")
	case "ADMIN_PROKTOR", "PROKTOR", "KOORDINATOR_UAS":
		addFull("cbt_proktor")
	case "ADMIN_PERPUS", "PUSTAKAWAN":
		addFull("perpus_literasi")
	}
	return out
}

func isAdminLikeRole(roleUpper string) bool {
	switch roleUpper {
	case "SUPER_ADMIN", "ADMIN", "ADMIN_RAPOR", "ADMIN_ABSENSI", "ADMIN_PROKTOR", "ADMIN_PERPUS", "PUSTAKAWAN":
		return true
	default:
		return false
	}
}

func (u *useCase) GetMyAccess(ctx context.Context, userID, roleName string) (*domain.UserAccessResponse, error) {
	roleUpper := strings.ToUpper(strings.TrimSpace(roleName))
	isSuper := roleUpper == "SUPER_ADMIN"
	catalog := u.GetModuleCatalog()

	effectiveMap := roleDefaultPermissions(roleUpper)
	hasExplicitDB := false

	if !isSuper && strings.TrimSpace(userID) != "" {
		dbRows, err := u.repo.ListPermissionsByUserID(ctx, userID)
		if err == nil && len(dbRows) > 0 {
			hasExplicitDB = true
			for _, row := range dbRows {
				if row == nil || strings.TrimSpace(row.ModuleCode) == "" {
					continue
				}
				canView := row.CanView || row.CanCreate || row.CanEdit || row.CanDelete
				if !canView {
					continue
				}
				effectiveMap[row.ModuleCode] = domain.EffectiveModulePermission{
					ModuleCode: row.ModuleCode,
					CanView:    canView,
					CanCreate:  row.CanCreate,
					CanEdit:    row.CanEdit,
					CanDelete:  row.CanDelete,
					Source:     "DELEGATED",
				}
			}
		}
	}

	permissions := make([]domain.EffectiveModulePermission, 0, len(catalog))
	menus := make([]domain.AdminModuleDefinition, 0, len(catalog))

	for _, mod := range catalog {
		if eff, ok := effectiveMap[mod.Code]; ok && eff.CanView {
			permissions = append(permissions, eff)

			filteredMod := mod
			if !isSuper {
				subFiltered := make([]domain.AdminSubMenuItem, 0, len(mod.SubMenus))
				for _, sub := range mod.SubMenus {
					if sub.Code == "sub_admin" {
						continue
					}
					subFiltered = append(subFiltered, sub)
				}
				filteredMod.SubMenus = subFiltered
			}
			menus = append(menus, filteredMod)
		}
	}

	var unread int64
	if strings.TrimSpace(userID) != "" {
		unread, _ = u.repo.CountUnreadNotifications(ctx, userID)
	}

	isUnifiedAdmin := isSuper || (len(menus) > 0 && (isAdminLikeRole(roleUpper) || hasExplicitDB))

	return &domain.UserAccessResponse{
		UserID:              userID,
		RoleName:            roleUpper,
		IsSuperAdmin:        isSuper,
		IsUnifiedAdmin:      isUnifiedAdmin,
		Permissions:         permissions,
		Menus:               menus,
		UnreadNotifications: unread,
	}, nil
}

func (u *useCase) ListAllPermissions(ctx context.Context) ([]*domain.AdminPermission, error) {
	return u.repo.ListAllPermissions(ctx)
}

func (u *useCase) GetUserPermissions(ctx context.Context, userID string) ([]*domain.AdminPermission, error) {
	if strings.TrimSpace(userID) == "" {
		return nil, errors.New("user_id wajib diisi")
	}
	return u.repo.ListPermissionsByUserID(ctx, userID)
}

func (u *useCase) UpdateUserPermissions(ctx context.Context, userID, grantedBy string, items []domain.PermissionInput) ([]*domain.AdminPermission, error) {
	cleanUID := strings.TrimSpace(userID)
	if cleanUID == "" {
		return nil, errors.New("user_id wajib diisi")
	}

	valid := validModuleSet(u.GetModuleCatalog())
	entities := make([]*domain.AdminPermission, 0, len(items))
	seen := make(map[string]bool)

	for _, item := range items {
		code := strings.TrimSpace(item.ModuleCode)
		if !valid[code] || seen[code] {
			continue
		}
		seen[code] = true
		canView := item.CanView || item.CanCreate || item.CanEdit || item.CanDelete
		if !canView {
			continue
		}
		entities = append(entities, &domain.AdminPermission{
			UserID:     cleanUID,
			ModuleCode: code,
			CanView:    true,
			CanCreate:  item.CanCreate,
			CanEdit:    item.CanEdit,
			CanDelete:  item.CanDelete,
			GrantedBy:  grantedBy,
		})
	}

	if err := u.repo.ReplaceUserPermissions(ctx, cleanUID, grantedBy, entities); err != nil {
		return nil, err
	}
	return u.repo.ListPermissionsByUserID(ctx, cleanUID)
}

func (u *useCase) GetNotifications(ctx context.Context, userID string, limit int) ([]*domain.Notification, error) {
	return u.repo.ListNotificationsByUserID(ctx, userID, limit)
}

func (u *useCase) MarkNotificationRead(ctx context.Context, id, userID string) error {
	return u.repo.MarkNotificationRead(ctx, id, userID)
}

func (u *useCase) MarkAllNotificationsRead(ctx context.Context, userID string) error {
	return u.repo.MarkAllNotificationsRead(ctx, userID)
}

func (u *useCase) CreateNotification(ctx context.Context, n *domain.Notification) error {
	if n == nil || strings.TrimSpace(n.RecipientUserID) == "" || strings.TrimSpace(n.Title) == "" {
		return errors.New("recipient_user_id dan title wajib diisi")
	}
	return u.repo.CreateNotification(ctx, n)
}
