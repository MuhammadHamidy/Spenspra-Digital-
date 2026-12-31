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
				{Code: "jabatan_sekolah", Label: "Struktur Jabatan Sekolah", Href: "/admin/jabatan", TargetApp: "sso"},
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
			Description: "Kelola penetapan wali kelas, pengampu mata pelajaran, mapel rapor, monitoring progres & pengesahan rapor, nilai akhir komponen, rekapitulasi walas, dan backup data.",
			Category:    "Akademik",
			Tone:        "primary",
			SubMenus: []domain.AdminSubMenuItem{
				{Code: "rapor_teachers", Label: "Penetapan Wali Kelas", Href: "/admin/erapor/teachers", TargetApp: "sso"},
				{Code: "rapor_classes", Label: "Pengampu Mata Pelajaran", Href: "/admin/erapor/schedule", TargetApp: "sso"},
				{Code: "rapor_courses", Label: "Mata Pelajaran Rapor", Href: "/admin/erapor/subjects", TargetApp: "sso"},
				{Code: "rapor_monitoring", Label: "Monitoring & Pengesahan", Href: "/admin/erapor/monitoring", TargetApp: "sso"},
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
			Code:        "kesiswaan_bk",
			Label:       "Kesiswaan, BK & Tatib",
			Description: "Plotting guru BK per rombel, katalog jenis & poin pelanggaran tatib, prestasi siswa, ekstrakurikuler, serta layanan konseling.",
			Category:    "Kesiswaan",
			Tone:        "accent",
			SubMenus: []domain.AdminSubMenuItem{
				{Code: "kesiswaan_tatib", Label: "Ketertiban & Poin Pelanggaran", Href: "/ketertiban", TargetApp: "kesiswaan"},
				{Code: "kesiswaan_prestasi", Label: "Prestasi Siswa", Href: "/prestasi", TargetApp: "kesiswaan"},
				{Code: "kesiswaan_ekskul", Label: "Ekstrakurikuler", Href: "/ekskul", TargetApp: "kesiswaan"},
				{Code: "kesiswaan_bk_panel", Label: "Plotting & Konseling BK", Href: "/bk/panel", TargetApp: "kesiswaan"},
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
		for _, code := range []string{"sso_identity", "akademik_rapor", "kurikulum_presensi", "kesiswaan_bk"} {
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
	positions := []*domain.SchoolPosition{}
	if strings.TrimSpace(userID) != "" {
		unread, _ = u.repo.CountUnreadNotifications(ctx, userID)
		if rows, pErr := u.repo.ListUserPositions(ctx, userID); pErr == nil && rows != nil {
			positions = rows
		}
	}

	isUnifiedAdmin := isCentralAdmin

	return &domain.UserAccessResponse{
		UserID:              userID,
		RoleName:            roleUpper,
		IsSuperAdmin:        false,
		IsUnifiedAdmin:      isUnifiedAdmin,
		Permissions:         permissions,
		Menus:               menus,
		Positions:           positions,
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

func (u *useCase) GetPositionCatalog() []domain.PositionCatalogItem {
	return []domain.PositionCatalogItem{
		{
			Code:        "KEPALA_SEKOLAH",
			Label:       "Kepala Sekolah",
			Description: "Akses Dashboard Eksekutif 5 Pilar, supervisi perangkat ajar, e-Rapor, dan ketertiban sambil mempertahankan akses mengajar jika berstatus guru.",
			Category:    "Pimpinan Sekolah",
		},
		{
			Code:        "WAKA_KURIKULUM",
			Label:       "Waka Kurikulum",
			Description: "Monitoring kelengkapan perangkat pembelajaran guru, kelola template resmi, dan pengawasan jadwal pelajaran.",
			Category:    "Wakil Kepala",
		},
		{
			Code:        "WAKA_KESISWAAN",
			Label:       "Waka Kesiswaan",
			Description: "Pengelolaan poin pelanggaran ketertiban, pembinaan prestasi siswa, dan koordinasi ekstrakurikuler.",
			Category:    "Wakil Kepala",
		},
		{
			Code:        "TIM_KETERTIBAN",
			Label:       "Tim Ketertiban",
			Description: "Mengolah laporan pelanggaran siswa dari seluruh guru, mencatat tindak lanjut/hukuman, dan memantau ambang batas merah.",
			Category:    "Layanan Kesiswaan",
		},
		{
			Code:        "GURU_BK",
			Label:       "Guru Bimbingan Konseling (BK)",
			Description: "Mengelola jadwal booking konseling siswa, konsultasi lanjutan, dan catatan resmi perkembangan siswa.",
			Category:    "Layanan Kesiswaan",
		},
		{
			Code:             "WALI_KELAS",
			Label:            "Wali Kelas",
			Description:      "Rekap nilai e-Rapor per rombel binaan, pengesahan rapor, serta pemantauan kehadiran & ketertiban kelas.",
			Category:         "Pembinaan Rombel",
			NeedsScope:       true,
			ScopePlaceholder: "Contoh: VII-A",
		},
		{
			Code:        "PROKTOR_UJIAN",
			Label:       "Proktor / Koordinator Ujian CBT",
			Description: "Pengawasan sesi UAS (ASAS) dan TKA secara live, manajemen token/PIN pengawas, dan rekap hasil ujian.",
			Category:    "Asesmen & Akademik",
		},
		{
			Code:             "PEMBINA_EKSKUL",
			Label:            "Pembina Ekstrakurikuler",
			Description:      "Mengelola anggota ekstrakurikuler binaan, persetujuan pendaftaran siswa, dan penilaian kegiatan ekskul.",
			Category:         "Pembinaan Minat Bakat",
			NeedsScope:       true,
			ScopePlaceholder: "Contoh: Pramuka / Paskibra / PMR",
		},
		{
			Code:        "GURU_PIKET",
			Label:       "Guru Piket",
			Description: "Membantu pencatatan presensi kelas pengganti dan rekap kehadiran harian saat bertugas piket.",
			Category:    "Layanan Harian",
		},
		{
			Code:        "PUSTAKAWAN",
			Label:       "Pustakawan",
			Description: "Mengelola katalog koleksi buku, sirkulasi peminjaman dan pengembalian, anggota, kunjungan, serta konten e-Perpustakaan sambil mempertahankan akses mengajar jika berstatus guru.",
			Category:    "Layanan Perpustakaan",
		},
	}
}

func (u *useCase) ListSchoolPositions(ctx context.Context, academicYear, positionCode string) ([]*domain.SchoolPosition, error) {
	return u.repo.ListSchoolPositions(ctx, academicYear, positionCode)
}

func (u *useCase) ListUserPositions(ctx context.Context, userID string) ([]*domain.SchoolPosition, error) {
	return u.repo.ListUserPositions(ctx, userID)
}

func (u *useCase) AssignSchoolPosition(ctx context.Context, actorID string, req domain.AssignPositionRequest) (*domain.SchoolPosition, error) {
	userID := strings.TrimSpace(req.UserID)
	posCode := strings.ToUpper(strings.TrimSpace(req.PositionCode))
	if userID == "" {
		return nil, errors.New("akun guru / GTK wajib dipilih")
	}
	if posCode == "" {
		return nil, errors.New("jabatan sekolah wajib dipilih")
	}

	var matchedCatalog *domain.PositionCatalogItem
	for _, item := range u.GetPositionCatalog() {
		if item.Code == posCode {
			c := item
			matchedCatalog = &c
			break
		}
	}
	if matchedCatalog == nil {
		return nil, errors.New("kode jabatan sekolah tidak dikenali")
	}

	pos := &domain.SchoolPosition{
		UserID:       userID,
		PersonID:     strings.TrimSpace(req.PersonID),
		UserName:     strings.TrimSpace(req.UserName),
		UserFullName: strings.TrimSpace(req.UserFullName),
		PositionCode: posCode,
		PositionName: matchedCatalog.Label,
		ScopeLabel:   strings.TrimSpace(req.ScopeLabel),
		AcademicYear: strings.TrimSpace(req.AcademicYear),
		IsActive:     true,
		AssignedBy:   strings.TrimSpace(actorID),
	}
	if err := u.repo.CreateSchoolPosition(ctx, pos); err != nil {
		return nil, err
	}
	return pos, nil
}

func (u *useCase) DeleteSchoolPosition(ctx context.Context, id string) error {
	if strings.TrimSpace(id) == "" {
		return errors.New("id penugasan jabatan wajib diisi")
	}
	return u.repo.DeleteSchoolPosition(ctx, id)
}
