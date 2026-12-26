package postgresql

import (
	"context"
	"encoding/json"
	"fmt"
	"strconv"
	"strings"
	"time"

	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

func DefaultOfficialCPSeeds(now time.Time) []domain.CPReference {
	const (
		refPAI  = "Kepka BKPDM Nomor 020 Tahun 2026 (Pendidikan Agama Islam dan Budi Pekerti Fase D)"
		refPP   = "Kepka BSKAP Nomor 046/H/KR/2025 (Pendidikan Pancasila Fase D)"
		refBI   = "Kepka BSKAP Nomor 046/H/KR/2025 (Bahasa Indonesia Fase D)"
		refMAT  = "Kepka BSKAP Nomor 046/H/KR/2025 (Matematika Fase D)"
		refIPA  = "Kepka BSKAP Nomor 046/H/KR/2025 (Ilmu Pengetahuan Alam Fase D)"
		refIPS  = "Kepka BSKAP Nomor 046/H/KR/2025 (Ilmu Pengetahuan Sosial Fase D)"
		refBIG  = "Kepka BSKAP Nomor 046/H/KR/2025 (Bahasa Inggris Fase D)"
		refPJOK = "Kepka BSKAP Nomor 046/H/KR/2025 (PJOK Fase D)"
		refINF  = "Kepka BSKAP Nomor 046/H/KR/2025 (Informatika Fase D)"
		refSBP  = "Kepka BSKAP Nomor 046/H/KR/2025 (Seni, Budaya, dan Prakarya Fase D)"
	)
	mk := func(id, code, name, elemen, cpText, ref string) domain.CPReference {
		return domain.CPReference{
			ID:                 id,
			SubjectCode:        code,
			SubjectName:        name,
			Fase:               "D",
			Elemen:             elemen,
			CPText:             cpText,
			SourceRef:          ref,
			VerificationStatus: domain.CPStatusBelumDiverifikasi,
			IsActive:           false,
			CreatedAt:          now,
			UpdatedAt:          now,
		}
	}
	return []domain.CPReference{
		// PAI & Budi Pekerti (Kepka BKPDM Nomor 020 Tahun 2026)
		mk("cp-pai-d-1", "PAI", "Pendidikan Agama Islam dan Budi Pekerti", "Al-Qur'an dan Hadis",
			"Memahami ayat-ayat Al-Qur'an dan hadis pilihan terkait keimanan, akhlak mulia, ibadah, dan kehidupan remaja, serta membiasakan membaca, menulis, dan menghafalkannya sesuai kaidah tajwid.", refPAI),
		mk("cp-pai-d-2", "PAI", "Pendidikan Agama Islam dan Budi Pekerti", "Akidah",
			"Memahami enam rukun iman (iman kepada Allah SWT, malaikat, kitab-kitab Allah, rasul, hari akhir, serta qada dan qadar) dan merefleksikannya dalam perilaku sehari-hari.", refPAI),
		mk("cp-pai-d-3", "PAI", "Pendidikan Agama Islam dan Budi Pekerti", "Akhlak",
			"Memahami dan membiasakan akhlak terpuji terhadap Allah SWT, diri sendiri, sesama manusia, dan lingkungan, serta menjauhi akhlak tercela dalam pergaulan remaja.", refPAI),
		mk("cp-pai-d-4", "PAI", "Pendidikan Agama Islam dan Budi Pekerti", "Fikih",
			"Memahami dan mempraktikkan ketentuan ibadah mahdah (bersuci, salat, puasa, zakat, ibadah haji/umrah) serta dasar-dasar muamalah dalam kehidupan sehari-hari.", refPAI),
		mk("cp-pai-d-5", "PAI", "Pendidikan Agama Islam dan Budi Pekerti", "Sejarah Peradaban Islam",
			"Memahami dan mengambil keteladanan (ibrah) dari sejarah perjuangan Nabi Muhammad SAW dan perkembangan peradaban Islam klasik hingga modern sebagai inspirasi berkontribusi positif.", refPAI),

		// Pendidikan Pancasila (Kepka BSKAP 046/H/KR/2025)
		mk("cp-pp-d-1", "PP", "Pendidikan Pancasila", "Pancasila",
			"Memahami sejarah kelahiran Pancasila, kedudukan Pancasila sebagai dasar negara, pandangan hidup bangsa, dan ideologi negara, serta menerapkan nilai-nilai Pancasila dalam kehidupan sehari-hari.", refPP),
		mk("cp-pp-d-2", "PP", "Pendidikan Pancasila", "Undang-Undang Dasar Negara Republik Indonesia Tahun 1945",
			"Memahami norma, aturan, hak dan kewajiban warga negara, serta tata urutan peraturan perundang-undangan dalam kerangka UUD NRI Tahun 1945.", refPP),
		mk("cp-pp-d-3", "PP", "Pendidikan Pancasila", "Bhinneka Tunggal Ika",
			"Mengidentifikasi keberagaman suku, agama, ras, budaya, dan antargolongan dalam bingkai Bhinneka Tunggal Ika serta mengembangkan sikap toleran dan saling menghargai.", refPP),
		mk("cp-pp-d-4", "PP", "Pendidikan Pancasila", "Negara Kesatuan Republik Indonesia",
			"Memahami bentuk negara, wilayah, otonomi daerah, serta peran aktif warga negara dalam menjaga keutuhan dan kedaulatan NKRI.", refPP),

		// Bahasa Indonesia (Kepka BSKAP 046/H/KR/2025)
		mk("cp-bind-d-1", "BI", "Bahasa Indonesia", "Menyimak",
			"Menganalisis gagasan, pandangan, arahan, dan/atau pesan dari teks nonsastra berbentuk teks aural (teks yang dibacakan dan/atau didengarkan); dan menganalisis unsur intrinsik teks sastra berbentuk teks aural.", refBI),
		mk("cp-bind-d-2", "BI", "Bahasa Indonesia", "Membaca dan Memirsa",
			"Menganalisis informasi berupa gagasan, pandangan, arahan, dan/atau pesan dari berbagai tipe teks berwujud teks visual dan/atau audiovisual untuk menemukan makna tersurat dan tersirat; menginterpretasi serta mengevaluasi kualitas/kredibilitas teks menggunakan sumber informasi lain.", refBI),
		mk("cp-bind-d-3", "BI", "Bahasa Indonesia", "Berbicara dan Mempresentasikan",
			"Mempresentasikan gagasan, pandangan, arahan, dan/atau pesan untuk tujuan pengajuan usul dan pemberian solusi dalam bentuk monolog, dialog logis, dan/atau berbagai tipe teks secara kritis dan kreatif.", refBI),
		mk("cp-bind-d-4", "BI", "Bahasa Indonesia", "Menulis",
			"Menulis gagasan, pandangan, arahan, pesan, pengalaman, dan/atau imajinasi dalam berbagai tipe teks secara logis, kritis, kreatif, dan menarik; menggunakan kosakata baru bermakna denotatif, konotatif, dan kiasan.", refBI),

		// Matematika (Kepka BSKAP 046/H/KR/2025)
		mk("cp-mat-d-1", "MAT", "Matematika", "Bilangan",
			"Membaca, menulis, membandingkan, dan menyelesaikan operasi bilangan bulat, bilangan rasional dan irasional, bilangan berpangkat, serta aritmetika sosial dan rasio.", refMAT),
		mk("cp-mat-d-2", "MAT", "Matematika", "Aljabar",
			"Mengenali, menggunakan, dan memanipulasi bentuk aljabar, relasi dan fungsi (termasuk fungsi linear), persamaan dan pertidaksamaan linear, serta sistem persamaan linear dua variabel.", refMAT),
		mk("cp-mat-d-3", "MAT", "Matematika", "Pengukuran",
			"Menentukan keliling, luas daerah bangun datar, serta luas permukaan dan volume bangun ruang (prisma, tabung, limas, kerucut, bola) dalam pemecahan masalah.", refMAT),
		mk("cp-mat-d-4", "MAT", "Matematika", "Geometri",
			"Menerapkan hubungan antarsudut, kesebangunan dan kekongruenan, teorema Pythagoras, serta transformasi geometri (translasi, refleksi, rotasi, dilatasi).", refMAT),
		mk("cp-mat-d-5", "MAT", "Matematika", "Analisis Data dan Peluang",
			"Merumuskan pertanyaan, mengumpulkan, menyajikan, dan menganalisis pemusatan serta penyebaran data, serta menentukan peluang kejadian sederhana.", refMAT),

		// IPA (Kepka BSKAP 046/H/KR/2025)
		mk("cp-ipa-d-1", "IPA", "Ilmu Pengetahuan Alam", "Pemahaman IPA",
			"Memahami konsep makhluk hidup dan lingkungannya (sistem organ, ekologi, pewarisan sifat), zat dan perubahannya, gaya, energi, kalor, gelombang, listrik dan magnet, serta bumi dan tata surya.", refIPA),
		mk("cp-ipa-d-2", "IPA", "Ilmu Pengetahuan Alam", "Keterampilan Proses",
			"Mengamati, mempertanyakan dan memprediksi, merencanakan dan melakukan penyelidikan ilmiah, memproses dan menganalisis data, mengevaluasi dan merefleksi, serta mengomunikasikan hasil penyelidikan.", refIPA),

		// IPS (Kepka BSKAP 046/H/KR/2025)
		mk("cp-ips-d-1", "IPS", "Ilmu Pengetahuan Sosial", "Pemahaman Konsep",
			"Memahami konektivitas ruang dan waktu, kondisi geografis dan kependudukan Indonesia, interaksi dan lembaga sosial, kegiatan dan literasi ekonomi, serta kronologi sejarah masyarakat Indonesia.", refIPS),
		mk("cp-ips-d-2", "IPS", "Ilmu Pengetahuan Sosial", "Keterampilan Proses",
			"Mengamati fenomena sosial, merumuskan pertanyaan investigasi, mengumpulkan dan mengolah informasi dari berbagai sumber, menganalisis keterkaitan sebab-akibat, serta mengomunikasikan kesimpulan secara kritis.", refIPS),

		// Bahasa Inggris (Kepka BSKAP 046/H/KR/2025)
		mk("cp-big-d-1", "BIG", "Bahasa Inggris", "Menyimak - Berbicara",
			"Menggunakan bahasa Inggris untuk berinteraksi dan bertukar ide, pengalaman, serta pendapat dalam konteks kehidupan sehari-hari dan sekolah dengan teks lisan yang beragam.", refBIG),
		mk("cp-big-d-2", "BIG", "Bahasa Inggris", "Membaca - Memirsa",
			"Membaca dan merespons berbagai teks tulis, visual, dan multimodal (deskriptif, naratif, recount, procedure, report) untuk menemukan informasi tersurat maupun tersirat.", refBIG),
		mk("cp-big-d-3", "BIG", "Bahasa Inggris", "Menulis - Mempresentasikan",
			"Mengomunikasikan ide dan pengalaman melalui paragraf sederhana hingga terstruktur dengan kosakata, tata bahasa, dan tanda baca yang sesuai tujuan komunikatif.", refBIG),

		// PJOK (Kepka BSKAP 046/H/KR/2025)
		mk("cp-pjok-d-1", "PJOK", "Pendidikan Jasmani, Olahraga, dan Kesehatan", "Terampil Bergerak",
			"Mempraktikkan dan menghaluskan keterampilan gerak spesifik dalam berbagai permainan, olahraga, senam, dan aktivitas jasmani dengan kontrol gerak yang baik.", refPJOK),
		mk("cp-pjok-d-2", "PJOK", "Pendidikan Jasmani, Olahraga, dan Kesehatan", "Belajar Melalui Gerak",
			"Menerapkan strategi gerak, fair play, sportivitas, kolaborasi, dan kepemimpinan dalam berbagai situasi permainan dan aktivitas kelompok.", refPJOK),
		mk("cp-pjok-d-3", "PJOK", "Pendidikan Jasmani, Olahraga, dan Kesehatan", "Bergaya Hidup Aktif",
			"Berpartisipasi secara rutin dalam aktivitas jasmani untuk memelihara dan meningkatkan kebugaran jasmani terkait kesehatan.", refPJOK),
		mk("cp-pjok-d-4", "PJOK", "Pendidikan Jasmani, Olahraga, dan Kesehatan", "Memilih Hidup yang Menyehatkan",
			"Memahami dan menerapkan pola makan gizi seimbang, pencegahan penyakit, serta keselamatan diri dan orang lain.", refPJOK),

		// Informatika (Kepka BSKAP 046/H/KR/2025)
		mk("cp-inf-d-1", "INF", "Informatika", "Berpikir Komputasional",
			"Menerapkan berpikir komputasional untuk memecahkan persoalan komputasi yang mengandung struktur data lebih kompleks dan menganalisis pola untuk menyusun solusi yang efisien.", refINF),
		mk("cp-inf-d-2", "INF", "Informatika", "Literasi Digital",
			"Memahami cara kerja dan pemanfaatan teknologi digital secara aman, menganalisis risiko keamanan informasi dan perlindungan data pribadi, serta menerapkan etika digital dalam kehidupan sehari-hari.", refINF),
		mk("cp-inf-d-3", "INF", "Informatika", "Analisis Data",
			"Mengakses, mengolah, mengelola, dan menganalisis data secara efisien, terstruktur, dan sistematis untuk menginterpretasi informasi dan mengambil keputusan.", refINF),
		mk("cp-inf-d-4", "INF", "Informatika", "Algoritma dan Pemrograman",
			"Merancang dan mengembangkan program sederhana menggunakan logika pemrograman terstruktur serta menguji kebenarannya.", refINF),

		// Seni, Budaya, dan Prakarya (Kepka BSKAP 046/H/KR/2025)
		mk("cp-sbp-d-1", "SBP", "Seni, Budaya, dan Prakarya", "Mengalami",
			"Mengamati, mengeksplorasi, dan mengidentifikasi unsur serta prinsip seni dan keragaman karya dari lingkungan sekitar.", refSBP),
		mk("cp-sbp-d-2", "SBP", "Seni, Budaya, dan Prakarya", "Merefleksikan",
			"Mengapresiasi, mengevaluasi, dan merefleksikan karya sendiri maupun orang lain dengan menggunakan kosakata seni yang tepat.", refSBP),
		mk("cp-sbp-d-3", "SBP", "Seni, Budaya, dan Prakarya", "Berpikir dan Bekerja Artistik",
			"Merancang proses kreatif secara sistematis dengan memilih teknik, alat, bahan, dan media yang sesuai.", refSBP),
		mk("cp-sbp-d-4", "SBP", "Seni, Budaya, dan Prakarya", "Menciptakan",
			"Menciptakan karya seni atau produk kreatif yang ekspresif dan fungsional secara mandiri maupun kolaboratif.", refSBP),
		mk("cp-sbp-d-5", "SBP", "Seni, Budaya, dan Prakarya", "Berdampak",
			"Menghasilkan karya yang memberi dampak positif bagi diri sendiri, masyarakat, dan pelestarian lingkungan atau budaya lokal.", refSBP),
		mk("cp-sbp-d-6", "SBP", "Seni, Budaya, dan Prakarya", "Observasi dan Eksplorasi (Prakarya)",
			"Mengamati potensi sumber daya alam, bahan, alat, dan teknik lokal untuk pengembangan produk prakarya.", refSBP),
		mk("cp-sbp-d-7", "SBP", "Seni, Budaya, dan Prakarya", "Desain/Perencanaan (Prakarya)",
			"Merancang produk kerajinan, rekayasa, budidaya, atau pengolahan berdasarkan kebutuhan dan potensi lingkungan sekitar.", refSBP),
		mk("cp-sbp-d-8", "SBP", "Seni, Budaya, dan Prakarya", "Produksi (Prakarya)",
			"Membuat produk prakarya secara mandiri atau berkelompok dengan menerapkan prosedur keselamatan kerja dan teknik yang tepat.", refSBP),
		mk("cp-sbp-d-9", "SBP", "Seni, Budaya, dan Prakarya", "Refleksi dan Evaluasi (Prakarya)",
			"Menilai kualitas produk prakarya yang dihasilkan serta merumuskan saran perbaikan dan nilai manfaatnya.", refSBP),
	}
}

func SeedDefaultCPReferences(db *gorm.DB) {
	// Jangan pernah menimpa CP terverifikasi atau mengaktifkan ulang seed AI saat server restart.
	_ = db.Exec(`UPDATE kurikulum.cp_references SET verification_status = 'belum_diverifikasi', is_active = FALSE WHERE COALESCE(verification_status, '') = ''`).Error
	now := time.Now()
	seeds := DefaultOfficialCPSeeds(now)
	for i := range seeds {
		_ = db.Clauses(clause.OnConflict{
			Columns:   []clause.Column{{Name: "id"}},
			DoNothing: true,
		}).Create(&seeds[i]).Error
	}
	pending := ExtractedOfficialCPPending(now)
	for i := range pending {
		_ = db.Clauses(clause.OnConflict{
			Columns:   []clause.Column{{Name: "id"}},
			DoNothing: true,
		}).Create(&pending[i]).Error
	}
}

func (r *repository) ListCPReferences(ctx context.Context, subjectCode, subjectName, fase string) ([]domain.CPReference, error) {
	q := r.db.WithContext(ctx).Model(&domain.CPReference{}).
		Where("is_active = ? AND verification_status = ?", true, domain.CPStatusTerverifikasi)
	if f := strings.ToUpper(strings.TrimSpace(strings.TrimPrefix(strings.ToUpper(fase), "FASE "))); f != "" {
		q = q.Where("UPPER(fase) = ?", f)
	}
	sc := strings.TrimSpace(subjectCode)
	sn := strings.ToLower(strings.TrimSpace(subjectName))
	candidates := domain.CPSubjectCodeCandidates(sc)
	if len(candidates) > 0 && sn != "" {
		q = q.Where("(UPPER(subject_code) IN ? OR LOWER(subject_name) LIKE ?)", candidates, "%"+sn+"%")
	} else if len(candidates) > 0 {
		q = q.Where("UPPER(subject_code) IN ?", candidates)
	} else if sn != "" {
		q = q.Where("LOWER(subject_name) LIKE ?", "%"+sn+"%")
	}
	var items []domain.CPReference
	if err := q.Order("subject_code ASC, id ASC").Find(&items).Error; err != nil {
		return nil, err
	}
	return items, nil
}

func (r *repository) ListAllCPReferences(ctx context.Context, subjectCode, subjectName, fase, verificationStatus string) ([]domain.CPReference, error) {
	q := r.db.WithContext(ctx).Model(&domain.CPReference{})
	if st := strings.ToLower(strings.TrimSpace(verificationStatus)); st != "" {
		q = q.Where("LOWER(verification_status) = ?", st)
	}
	if f := strings.ToUpper(strings.TrimSpace(strings.TrimPrefix(strings.ToUpper(fase), "FASE "))); f != "" {
		q = q.Where("UPPER(fase) = ?", f)
	}
	sc := strings.TrimSpace(subjectCode)
	sn := strings.ToLower(strings.TrimSpace(subjectName))
	candidates := domain.CPSubjectCodeCandidates(sc)
	if len(candidates) > 0 && sn != "" {
		q = q.Where("(UPPER(subject_code) IN ? OR LOWER(subject_name) LIKE ?)", candidates, "%"+sn+"%")
	} else if len(candidates) > 0 {
		q = q.Where("UPPER(subject_code) IN ?", candidates)
	} else if sn != "" {
		q = q.Where("LOWER(subject_name) LIKE ?", "%"+sn+"%")
	}
	var items []domain.CPReference
	if err := q.Order("verification_status ASC, subject_code ASC, id ASC").Find(&items).Error; err != nil {
		return nil, err
	}
	return items, nil
}

func (r *repository) UpsertCPReferences(ctx context.Context, items []domain.CPReference) error {
	if len(items) == 0 {
		return nil
	}
	now := time.Now()
	for i := range items {
		if items[i].CreatedAt.IsZero() {
			items[i].CreatedAt = now
		}
		if strings.TrimSpace(items[i].VerificationStatus) == "" {
			items[i].VerificationStatus = domain.CPStatusMenungguVerifikasi
		}
		items[i].UpdatedAt = now
	}
	return r.db.WithContext(ctx).Clauses(clause.OnConflict{
		Columns: []clause.Column{{Name: "id"}},
		DoUpdates: clause.AssignmentColumns([]string{
			"subject_code",
			"subject_name",
			"fase",
			"elemen",
			"cp_text",
			"source_ref",
			"source_page",
			"verification_status",
			"verified_by_id",
			"verified_by_name",
			"verified_at",
			"is_active",
			"updated_at",
		}),
	}).Create(&items).Error
}

func (r *repository) VerifyCPReferences(ctx context.Context, ids []string, verifierID, verifierName string) ([]domain.CPReference, error) {
	cleaned := make([]string, 0, len(ids))
	for _, id := range ids {
		if t := strings.TrimSpace(id); t != "" {
			cleaned = append(cleaned, t)
		}
	}
	if len(cleaned) == 0 {
		return []domain.CPReference{}, nil
	}
	now := time.Now()
	if err := r.db.WithContext(ctx).Model(&domain.CPReference{}).
		Where("id IN ?", cleaned).
		Updates(map[string]interface{}{
			"verification_status": domain.CPStatusTerverifikasi,
			"is_active":           true,
			"verified_by_id":      strings.TrimSpace(verifierID),
			"verified_by_name":    strings.TrimSpace(verifierName),
			"verified_at":         now,
			"updated_at":          now,
		}).Error; err != nil {
		return nil, err
	}
	var verified []domain.CPReference
	if err := r.db.WithContext(ctx).Model(&domain.CPReference{}).Where("id IN ?", cleaned).Order("subject_code ASC, id ASC").Find(&verified).Error; err != nil {
		return nil, err
	}
	return verified, nil
}

func (r *repository) GetAcademicCalendar(ctx context.Context, academicYear, semester string) (*domain.AcademicCalendarConfig, error) {
	ay := strings.TrimSpace(academicYear)
	sem := strings.ToUpper(strings.TrimSpace(semester))
	if ay == "" || sem == "" {
		return nil, nil
	}
	var cal domain.AcademicCalendarConfig
	err := r.db.WithContext(ctx).
		Model(&domain.AcademicCalendarConfig{}).
		Where("academic_year = ? AND UPPER(semester) = ?", ay, sem).
		First(&cal).Error
	if err != nil {
		if err == gorm.ErrRecordNotFound {
			return nil, nil
		}
		return nil, err
	}
	return &cal, nil
}

func (r *repository) UpsertAcademicCalendar(ctx context.Context, cal *domain.AcademicCalendarConfig) error {
	if cal == nil {
		return nil
	}
	now := time.Now()
	if cal.CreatedAt.IsZero() {
		cal.CreatedAt = now
	}
	cal.UpdatedAt = now
	if existing, err := r.GetAcademicCalendar(ctx, cal.AcademicYear, cal.Semester); err == nil && existing != nil {
		cal.ID = existing.ID
		cal.CreatedAt = existing.CreatedAt
		return r.db.WithContext(ctx).Model(&domain.AcademicCalendarConfig{}).Where("id = ?", existing.ID).Updates(map[string]interface{}{
			"start_date":           cal.StartDate,
			"end_date":             cal.EndDate,
			"school_days_per_week": cal.SchoolDaysPerWeek,
			"source_filename":      cal.SourceFilename,
			"events_json":                cal.EventsJSON,
			"summary_json":               cal.SummaryJSON,
			"week_overrides_json":        cal.WeekOverridesJSON,
			"week_override_reasons_json": cal.WeekOverrideReasonsJSON,
			"status":                     cal.Status,
			"verified_by_id":       cal.VerifiedByID,
			"verified_by_name":     cal.VerifiedByName,
			"verified_at":          cal.VerifiedAt,
			"updated_at":           cal.UpdatedAt,
		}).Error
	}
	return r.db.WithContext(ctx).Create(cal).Error
}

func (r *repository) ReplaceSessionMeetings(ctx context.Context, sessionID, documentID string, meetings []domain.DocumentMeeting) error {
	sid := strings.TrimSpace(sessionID)
	did := strings.TrimSpace(documentID)
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if sid != "" {
			if err := tx.Where("session_id = ?", sid).Delete(&domain.DocumentMeeting{}).Error; err != nil {
				return err
			}
		} else if did != "" {
			if err := tx.Where("document_id = ?", did).Delete(&domain.DocumentMeeting{}).Error; err != nil {
				return err
			}
		}
		if len(meetings) == 0 {
			return nil
		}
		return tx.Create(&meetings).Error
	})
}

func (r *repository) ListSessionMeetings(ctx context.Context, sessionID, documentID string) ([]domain.DocumentMeeting, error) {
	q := r.db.WithContext(ctx).Model(&domain.DocumentMeeting{})
	sid := strings.TrimSpace(sessionID)
	did := strings.TrimSpace(documentID)
	switch {
	case sid != "" && did != "":
		q = q.Where("session_id = ? OR document_id = ?", sid, did)
	case sid != "":
		q = q.Where("session_id = ?", sid)
	case did != "":
		q = q.Where("document_id = ?", did)
	default:
		return []domain.DocumentMeeting{}, nil
	}
	var items []domain.DocumentMeeting
	if err := q.Order("meeting_number ASC, id ASC").Find(&items).Error; err != nil {
		return nil, err
	}
	return items, nil
}

func (r *repository) UpsertDocumentVersion(ctx context.Context, v *domain.DocumentVersion) error {
	if v == nil || strings.TrimSpace(v.DocumentID) == "" || v.Version <= 0 {
		return nil
	}
	if v.CreatedAt.IsZero() {
		v.CreatedAt = time.Now()
	}
	return r.db.WithContext(ctx).Clauses(clause.OnConflict{
		Columns: []clause.Column{{Name: "document_id"}, {Name: "version"}},
		DoUpdates: clause.AssignmentColumns([]string{
			"session_id",
			"folder_path",
			"docx_path",
			"pdf_path",
			"docx_size_bytes",
			"pdf_size_bytes",
			"created_at",
		}),
	}).Create(v).Error
}

func (r *repository) ListDocumentVersions(ctx context.Context, documentID string) ([]domain.DocumentVersion, error) {
	did := strings.TrimSpace(documentID)
	if did == "" {
		return []domain.DocumentVersion{}, nil
	}
	var items []domain.DocumentVersion
	if err := r.db.WithContext(ctx).
		Model(&domain.DocumentVersion{}).
		Where("document_id = ?", did).
		Order("version DESC, created_at DESC").
		Find(&items).Error; err != nil {
		return nil, err
	}
	return items, nil
}

func (r *repository) GetDocumentVersion(ctx context.Context, documentID string, version int) (*domain.DocumentVersion, error) {
	did := strings.TrimSpace(documentID)
	if did == "" || version <= 0 {
		return nil, nil
	}
	var item domain.DocumentVersion
	err := r.db.WithContext(ctx).
		Model(&domain.DocumentVersion{}).
		Where("document_id = ? AND version = ?", did, version).
		First(&item).Error
	if err != nil {
		if err == gorm.ErrRecordNotFound {
			return nil, nil
		}
		return nil, err
	}
	return &item, nil
}

func (r *repository) CreateDocumentPackage(ctx context.Context, pkg *domain.DocumentPackage) error {
	if pkg == nil {
		return nil
	}
	now := time.Now()
	if pkg.CreatedAt.IsZero() {
		pkg.CreatedAt = now
	}
	pkg.UpdatedAt = now
	return r.db.WithContext(ctx).Create(pkg).Error
}

func (r *repository) ListSessionPackages(ctx context.Context, sessionID string) ([]domain.DocumentPackage, error) {
	sid := strings.TrimSpace(sessionID)
	if sid == "" {
		return []domain.DocumentPackage{}, nil
	}
	var items []domain.DocumentPackage
	if err := r.db.WithContext(ctx).
		Model(&domain.DocumentPackage{}).
		Where("session_id = ?", sid).
		Order("version DESC, created_at DESC").
		Find(&items).Error; err != nil {
		return nil, err
	}
	for i := range items {
		if len(items[i].FilesJSON) > 0 {
			_ = json.Unmarshal(items[i].FilesJSON, &items[i].Files)
		}
	}
	return items, nil
}

func (r *repository) GetDocumentPackageByID(ctx context.Context, id string) (*domain.DocumentPackage, error) {
	var item domain.DocumentPackage
	err := r.db.WithContext(ctx).
		Model(&domain.DocumentPackage{}).
		Where("id = ?", strings.TrimSpace(id)).
		First(&item).Error
	if err != nil {
		if err == gorm.ErrRecordNotFound {
			return nil, nil
		}
		return nil, err
	}
	if len(item.FilesJSON) > 0 {
		_ = json.Unmarshal(item.FilesJSON, &item.Files)
	}
	return &item, nil
}

func (r *repository) MarkSessionPackagesNeedRebuild(ctx context.Context, sessionID string) error {
	sid := strings.TrimSpace(sessionID)
	if sid == "" {
		return nil
	}
	return r.db.WithContext(ctx).
		Model(&domain.DocumentPackage{}).
		Where("session_id = ? AND status = ?", sid, domain.AssistantStageDibuat).
		Updates(map[string]interface{}{
			"status":     domain.AssistantStagePerluDibuatUlang,
			"updated_at": time.Now(),
		}).Error
}

func parseDraftJP(raw string) int {
	var digits strings.Builder
	for _, r := range raw {
		if r >= '0' && r <= '9' {
			digits.WriteRune(r)
		} else if digits.Len() > 0 {
			break
		}
	}
	if n, err := strconv.Atoi(digits.String()); err == nil && n > 0 {
		return n
	}
	return 2
}

func (r *repository) queryApprovedModules(ctx context.Context, filter domain.ApprovedMeetingFilter, includePeriod bool) ([]domain.TeachingDocument, error) {
	q := r.db.WithContext(ctx).
		Model(&domain.TeachingDocument{}).
		Where("UPPER(doc_type) IN ('MODUL_AJAR', 'RPP')").
		Where("(LOWER(workflow_stage) = ? OR UPPER(status) = ?)", domain.AssistantStageTersimpan, domain.StatusPublished).
		Where("UPPER(principal_approval_status) = ?", domain.PrincipalApprovalApproved)

	if gl := strings.TrimSpace(filter.GradeLevel); gl != "" {
		q = q.Where("(grade_level = ? OR grade_level = '' OR UPPER(grade_level) = 'UMUM')", gl)
	}
	sc := strings.ToUpper(strings.TrimSpace(filter.SubjectCode))
	sn := strings.ToLower(strings.TrimSpace(filter.SubjectName))
	candidates := domain.CPSubjectCodeCandidates(sc)
	switch {
	case len(candidates) > 0 && sn != "":
		q = q.Where("(UPPER(subject_code) IN ? OR LOWER(subject_name) LIKE ?)", candidates, "%"+sn+"%")
	case len(candidates) > 0:
		q = q.Where("(UPPER(subject_code) IN ? OR UPPER(subject_name) LIKE ?)", candidates, "%"+sc+"%")
	case sn != "":
		q = q.Where("LOWER(subject_name) LIKE ?", "%"+sn+"%")
	}
	if includePeriod {
		if ay := strings.TrimSpace(filter.AcademicYear); ay != "" {
			q = q.Where("academic_year = ?", ay)
		}
		if sem := strings.TrimSpace(filter.Semester); sem != "" {
			q = q.Where("UPPER(semester) = UPPER(?)", sem)
		}
	}

	if tid := strings.TrimSpace(filter.TeacherID); tid != "" {
		safeTID := strings.ReplaceAll(tid, "'", "''")
		q = q.Order("CASE WHEN teacher_sso_id = '" + safeTID + "' THEN 0 ELSE 1 END, version DESC, updated_at DESC")
	} else {
		q = q.Order("version DESC, updated_at DESC")
	}

	var docs []domain.TeachingDocument
	if err := q.Limit(20).Find(&docs).Error; err != nil {
		return nil, err
	}
	return docs, nil
}

func (r *repository) ListApprovedModuleMeetings(ctx context.Context, filter domain.ApprovedMeetingFilter) ([]domain.ApprovedModuleMeeting, error) {
	docs, err := r.queryApprovedModules(ctx, filter, true)
	if err != nil {
		return nil, err
	}
	if len(docs) == 0 && (strings.TrimSpace(filter.AcademicYear) != "" || strings.TrimSpace(filter.Semester) != "") {
		if fallback, fErr := r.queryApprovedModules(ctx, filter, false); fErr == nil {
			docs = fallback
		}
	}
	if len(docs) == 0 {
		return []domain.ApprovedModuleMeeting{}, nil
	}

	out := make([]domain.ApprovedModuleMeeting, 0)
	for _, doc := range docs {
		var draft domain.DraftRancangan
		hasDraft := len(doc.TemplateValuesJSON) > 0 && json.Unmarshal(doc.TemplateValuesJSON, &draft) == nil
		var atpRowID, atpMateri, atpTP string
		draftMeetingsByNo := make(map[int]domain.DraftPertemuan)
		if hasDraft {
			if draft.ATPLink != nil {
				atpRowID = strings.TrimSpace(draft.ATPLink.ATPRowID)
				atpMateri = strings.TrimSpace(draft.ATPLink.ATPMateri)
				atpTP = strings.TrimSpace(draft.ATPLink.ATPTP)
			}
			for i, dm := range draft.Pertemuan {
				no := dm.Nomor
				if no <= 0 {
					no = i + 1
				}
				draftMeetingsByNo[no] = dm
			}
		}

		var rows []domain.DocumentMeeting
		_ = r.db.WithContext(ctx).
			Model(&domain.DocumentMeeting{}).
			Where("document_id = ?", doc.ID).
			Order("meeting_number ASC, id ASC").
			Find(&rows).Error

		if len(rows) > 0 {
			for _, m := range rows {
				no := m.MeetingNumber
				if no <= 0 {
					continue
				}
				jp := m.JP
				durMinutes := 0
				if jp > 0 {
					durMinutes = jp * 40
				}
				material := strings.TrimSpace(m.Material)
				activities := strings.TrimSpace(m.Activities)
				var pendahuluan, memahami, mengaplikasi, merefleksi, penutup string
				if dm, ok := draftMeetingsByNo[no]; ok {
					if jp <= 0 {
						jp = domain.ParseMeetingJP(dm)
					}
					if dmDur := domain.MeetingDurationMinutes(dm); dmDur > 0 {
						durMinutes = dmDur
					}
					if material == "" {
						material = strings.TrimSpace(dm.Materi)
					}
					if activities == "" {
						activities = domain.ComposeMeetingActivities(dm)
					}
					pendahuluan = strings.TrimSpace(dm.Pendahuluan)
					memahami = strings.TrimSpace(dm.IntiMemahami)
					mengaplikasi = strings.TrimSpace(dm.IntiMengaplikasi)
					merefleksi = strings.TrimSpace(dm.IntiMerefleksi)
					penutup = strings.TrimSpace(dm.Penutup)
				}
				if material == "" {
					material = atpMateri
				}
				out = append(out, domain.ApprovedModuleMeeting{
					DocumentID:             doc.ID,
					DocumentTitle:          doc.Title,
					DocType:                doc.DocType,
					Version:                doc.Version,
					SubjectCode:            doc.SubjectCode,
					SubjectName:            doc.SubjectName,
					GradeLevel:             doc.GradeLevel,
					AcademicYear:           doc.AcademicYear,
					Semester:               doc.Semester,
					TeacherID:              doc.TeacherSsoID,
					TeacherName:            doc.TeacherName,
					PrincipalSignatureCode: doc.PrincipalSignatureCode,
					MeetingID:              m.ID,
					MeetingNumber:          no,
					JP:                     jp,
					DurationMinutes:        durMinutes,
					ATPRowID:               atpRowID,
					ATPMateri:              atpMateri,
					ATPTP:                  atpTP,
					Focus:                  m.Focus,
					Objective:              m.Objective,
					Material:               material,
					Activities:             activities,
					Pendahuluan:            pendahuluan,
					IntiMemahami:           memahami,
					IntiMengaplikasi:       mengaplikasi,
					IntiMerefleksi:         merefleksi,
					Penutup:                penutup,
					Assessment:             m.Assessment,
				})
			}
			continue
		}

		// Fallback bila baris document_meetings belum tersedia: baca dari template_values_json.
		if !hasDraft {
			continue
		}
		for i, m := range draft.Pertemuan {
			no := m.Nomor
			if no <= 0 {
				no = i + 1
			}
			jp := domain.ParseMeetingJP(m)
			if jp <= 0 {
				jp = parseDraftJP(m.JP)
			}
			durMinutes := domain.MeetingDurationMinutes(m)
			if durMinutes <= 0 && jp > 0 {
				durMinutes = jp * 40
			}
			material := strings.TrimSpace(m.Materi)
			if material == "" {
				material = atpMateri
			}
			out = append(out, domain.ApprovedModuleMeeting{
				DocumentID:             doc.ID,
				DocumentTitle:          doc.Title,
				DocType:                doc.DocType,
				Version:                doc.Version,
				SubjectCode:            doc.SubjectCode,
				SubjectName:            doc.SubjectName,
				GradeLevel:             doc.GradeLevel,
				AcademicYear:           doc.AcademicYear,
				Semester:               doc.Semester,
				TeacherID:              doc.TeacherSsoID,
				TeacherName:            doc.TeacherName,
				PrincipalSignatureCode: doc.PrincipalSignatureCode,
				MeetingID:              fmt.Sprintf("mtg-%s-%d", doc.ID, no),
				MeetingNumber:          no,
				JP:                     jp,
				DurationMinutes:        durMinutes,
				ATPRowID:               atpRowID,
				ATPMateri:              atpMateri,
				ATPTP:                  atpTP,
				Focus:                  strings.TrimSpace(m.Fokus),
				Objective:              strings.TrimSpace(m.Tujuan),
				Material:               material,
				Activities:             domain.ComposeMeetingActivities(m),
				Pendahuluan:            strings.TrimSpace(m.Pendahuluan),
				IntiMemahami:           strings.TrimSpace(m.IntiMemahami),
				IntiMengaplikasi:       strings.TrimSpace(m.IntiMengaplikasi),
				IntiMerefleksi:         strings.TrimSpace(m.IntiMerefleksi),
				Penutup:                strings.TrimSpace(m.Penutup),
				Assessment:             strings.TrimSpace(m.Asesmen),
			})
		}
	}
	return out, nil
}
