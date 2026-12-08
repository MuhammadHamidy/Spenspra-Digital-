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
			Description: "Kelola rombel, data siswa/guru, kartu QR/barcode, impor Excel, akses aplikasi, dan audit log.",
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
				{Code: "barcodes", Label: "Kartu QR / Barcode", Href: "/students", TargetApp: "sso"},
				{Code: "import_excel", Label: "Import Excel", Href: "/admin/import", TargetApp: "sso"},
				{Code: "audit_log", Label: "Audit Log", Href: "/admin/audit-log", TargetApp: "sso"},
			},
		},
		{
			Code:        "akademik_rapor",
			Label:       "Pengelolaan e-Rapor",
			Description: "Kelola data guru & walas, pengampu mata pelajaran, mapel rapor, monitoring progres & kunci rapor, nilai akhir komponen, rekapitulasi walas, dan backup data.",
			Category:    "Akademik",
			Tone:        "primary",
			SubMenus: []domain.AdminSubMenuItem{
				{Code: "rapor_teachers", Label: "Data Guru & Walas", Href: "/admin/erapor/teachers", TargetApp: "sso"},
				{Code: "rapor_classes", Label: "Pengampu Mata Pelajaran", Href: "/admin/erapor/schedule", TargetApp: "sso"},
				{Code: "rapor_courses", Label: "Mata Pelajaran Rapor", Href: "/admin/erapor/subjects", TargetApp: "sso"},
				{Code: "rapor_monitoring_teachers", Label: "Progres Nilai & Tenggat Guru", Href: "/admin/erapor/monitoring?tab=TEACHERS", TargetApp: "sso"},
				{Code: "rapor_monitoring_matrix", Label: "Matriks Kelengkapan Rombel", Href: "/admin/erapor/monitoring?tab=MATRIX", TargetApp: "sso"},
				{Code: "rapor_monitoring_endorsements", Label: "Pengesahan Rapor Kepala Sekolah", Href: "/admin/erapor/monitoring?tab=ENDORSEMENTS", TargetApp: "sso"},
				{Code: "rapor_komponen", Label: "Nilai Akhir Komponen", Href: "/admin/erapor/komponen", TargetApp: "sso"},
				{Code: "rapor_walas", Label: "Rekapitulasi Nilai Walas", Href: "/admin/erapor/wali-kelas", TargetApp: "sso"},
				{Code: "rapor_backup", Label: "Backup & Restore Data", Href: "/admin/erapor/backup", TargetApp: "sso"},
			},
		},
		{
			Code:        "kurikulum_presensi",
			Label:       "Kurikulum, Piket & Presensi",
			Description: "Kelola jadwal pelajaran, jadwal guru piket harian, progres perangkat ajar, presensi per mapel/JP, dan rekap kehadiran harian untuk orang tua.",
			Category:    "Kurikulum",
			Tone:        "secondary",
			SubMenus: []domain.AdminSubMenuItem{
				{Code: "kurikulum_perangkat", Label: "Perangkat Pembelajaran", Href: "/kurikulum/perangkat", TargetApp: "kesiswaan"},
				{Code: "kurikulum_monitoring", Label: "Monitoring Penugasan & Checklist", Href: "/kurikulum/monitoring", TargetApp: "kesiswaan"},
				{Code: "rapor_presensi_jurnal", Label: "Presensi JP & Jurnal Piket", Href: "/presensi/jurnal", TargetApp: "kesiswaan"},
				{Code: "rapor_jadwal_piket", Label: "Jadwal Mapel & Guru Piket", Href: "/presensi/jadwal-piket", TargetApp: "kesiswaan"},
				{Code: "rapor_wa_ortu", Label: "Rekap Kehadiran Harian", Href: "/presensi/wa-ortu", TargetApp: "kesiswaan"},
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
				{Code: "kesiswaan_tatib", Label: "Katalog Poin & Pelanggaran", Href: "/ketertiban", TargetApp: "kesiswaan"},
				{Code: "kesiswaan_prestasi", Label: "Catatan Prestasi Siswa", Href: "/ketertiban?tab=prestasi", TargetApp: "kesiswaan"},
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
	case "ADMIN":
		for _, code := range []string{"sso_identity", "akademik_rapor", "kurikulum_presensi", "cbt_proktor", "kesiswaan_bk", "perpus_literasi"} {
			addFull(code)
		}
	}
	return out
}

func (u *useCase) GetMyAccess(ctx context.Context, userID, roleName string) (*domain.UserAccessResponse, error) {
	roleUpper := strings.ToUpper(strings.TrimSpace(roleName))
	isCentralAdmin := roleUpper == "ADMIN"
	catalog := u.GetModuleCatalog()

	effectiveMap := roleDefaultPermissions(roleUpper)

	permissions := make([]domain.EffectiveModulePermission, 0, len(catalog))
	menus := make([]domain.AdminModuleDefinition, 0, len(catalog))

	for _, mod := range catalog {
		if eff, ok := effectiveMap[mod.Code]; ok && eff.CanView {
			permissions = append(permissions, eff)
			menus = append(menus, mod)
		}
	}

	var unread int64
	if strings.TrimSpace(userID) != "" {
		unread, _ = u.repo.CountUnreadNotifications(ctx, userID)
	}

	isUnifiedAdmin := isCentralAdmin

	return &domain.UserAccessResponse{
		UserID:              userID,
		RoleName:            roleUpper,
		IsSuperAdmin:        false,
		IsUnifiedAdmin:      isUnifiedAdmin,
		Permissions:         permissions,
		Menus:               menus,
		UnreadNotifications: unread,
	}, nil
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
