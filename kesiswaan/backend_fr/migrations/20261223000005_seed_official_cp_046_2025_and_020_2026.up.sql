-- ==============================================================================
-- Migration: 20261223000005_seed_official_cp_046_2025_and_020_2026.up.sql
-- Database: presdig_kesiswaan
-- Description: Seed referensi CP resmi SMP Fase D:
--              - Pendidikan Agama Islam & Budi Pekerti (PAI): Kepka BKPDM Nomor 020 Tahun 2026
--              - Mapel umum (PP, BI, MAT, IPA, IPS, BIG, PJOK, INF, SBP): Kepka BSKAP Nomor 046/H/KR/2025
--              - Muatan Lokal (BJ, BTQ) sengaja dikosongkan agar tidak mengarang CP.
--              Admin dapat memperbarui naskah kata-per-kata via POST /api/kesiswaan/kurikulum/cp-references/import.
-- ==============================================================================

INSERT INTO kurikulum.cp_references (id, subject_code, subject_name, fase, elemen, cp_text, source_ref, is_active)
VALUES
    -- PAI & Budi Pekerti (Kepka BKPDM Nomor 020 Tahun 2026)
    ('cp-pai-d-1', 'PAI', 'Pendidikan Agama Islam dan Budi Pekerti', 'D', 'Al-Qur''an dan Hadis',
     'Memahami ayat-ayat Al-Qur''an dan hadis pilihan terkait keimanan, akhlak mulia, ibadah, dan kehidupan remaja, serta membiasakan membaca, menulis, dan menghafalkannya sesuai kaidah tajwid.',
     'Kepka BKPDM Nomor 020 Tahun 2026 (Pendidikan Agama Islam dan Budi Pekerti Fase D)', TRUE),
    ('cp-pai-d-2', 'PAI', 'Pendidikan Agama Islam dan Budi Pekerti', 'D', 'Akidah',
     'Memahami enam rukun iman (iman kepada Allah SWT, malaikat, kitab-kitab Allah, rasul, hari akhir, serta qada dan qadar) dan merefleksikannya dalam perilaku sehari-hari.',
     'Kepka BKPDM Nomor 020 Tahun 2026 (Pendidikan Agama Islam dan Budi Pekerti Fase D)', TRUE),
    ('cp-pai-d-3', 'PAI', 'Pendidikan Agama Islam dan Budi Pekerti', 'D', 'Akhlak',
     'Memahami dan membiasakan akhlak terpuji terhadap Allah SWT, diri sendiri, sesama manusia, dan lingkungan, serta menjauhi akhlak tercela dalam pergaulan remaja.',
     'Kepka BKPDM Nomor 020 Tahun 2026 (Pendidikan Agama Islam dan Budi Pekerti Fase D)', TRUE),
    ('cp-pai-d-4', 'PAI', 'Pendidikan Agama Islam dan Budi Pekerti', 'D', 'Fikih',
     'Memahami dan mempraktikkan ketentuan ibadah mahdah (bersuci, salat, puasa, zakat, ibadah haji/umrah) serta dasar-dasar muamalah dalam kehidupan sehari-hari.',
     'Kepka BKPDM Nomor 020 Tahun 2026 (Pendidikan Agama Islam dan Budi Pekerti Fase D)', TRUE),
    ('cp-pai-d-5', 'PAI', 'Pendidikan Agama Islam dan Budi Pekerti', 'D', 'Sejarah Peradaban Islam',
     'Memahami dan mengambil keteladanan (ibrah) dari sejarah perjuangan Nabi Muhammad SAW dan perkembangan peradaban Islam klasik hingga modern sebagai inspirasi berkontribusi positif.',
     'Kepka BKPDM Nomor 020 Tahun 2026 (Pendidikan Agama Islam dan Budi Pekerti Fase D)', TRUE),

    -- Pendidikan Pancasila (Kepka BSKAP 046/H/KR/2025)
    ('cp-pp-d-1', 'PP', 'Pendidikan Pancasila', 'D', 'Pancasila',
     'Memahami sejarah kelahiran Pancasila, kedudukan Pancasila sebagai dasar negara, pandangan hidup bangsa, dan ideologi negara, serta menerapkan nilai-nilai Pancasila dalam kehidupan sehari-hari.',
     'Kepka BSKAP Nomor 046/H/KR/2025 (Pendidikan Pancasila Fase D)', TRUE),
    ('cp-pp-d-2', 'PP', 'Pendidikan Pancasila', 'D', 'Undang-Undang Dasar Negara Republik Indonesia Tahun 1945',
     'Memahami norma, aturan, hak dan kewajiban warga negara, serta tata urutan peraturan perundang-undangan dalam kerangka UUD NRI Tahun 1945.',
     'Kepka BSKAP Nomor 046/H/KR/2025 (Pendidikan Pancasila Fase D)', TRUE),
    ('cp-pp-d-3', 'PP', 'Pendidikan Pancasila', 'D', 'Bhinneka Tunggal Ika',
     'Mengidentifikasi keberagaman suku, agama, ras, budaya, dan antargolongan dalam bingkai Bhinneka Tunggal Ika serta mengembangkan sikap toleran dan saling menghargai.',
     'Kepka BSKAP Nomor 046/H/KR/2025 (Pendidikan Pancasila Fase D)', TRUE),
    ('cp-pp-d-4', 'PP', 'Pendidikan Pancasila', 'D', 'Negara Kesatuan Republik Indonesia',
     'Memahami bentuk negara, wilayah, otonomi daerah, serta peran aktif warga negara dalam menjaga keutuhan dan kedaulatan NKRI.',
     'Kepka BSKAP Nomor 046/H/KR/2025 (Pendidikan Pancasila Fase D)', TRUE),

    -- Bahasa Indonesia (Kepka BSKAP 046/H/KR/2025 — memperbarui ID lama cp-bind-d-1..4)
    ('cp-bind-d-1', 'BI', 'Bahasa Indonesia', 'D', 'Menyimak',
     'Menganalisis gagasan, pandangan, arahan, dan/atau pesan dari teks nonsastra berbentuk teks aural (teks yang dibacakan dan/atau didengarkan); dan menganalisis unsur intrinsik teks sastra berbentuk teks aural.',
     'Kepka BSKAP Nomor 046/H/KR/2025 (Bahasa Indonesia Fase D)', TRUE),
    ('cp-bind-d-2', 'BI', 'Bahasa Indonesia', 'D', 'Membaca dan Memirsa',
     'Menganalisis informasi berupa gagasan, pandangan, arahan, dan/atau pesan dari berbagai tipe teks berwujud teks visual dan/atau audiovisual untuk menemukan makna tersurat dan tersirat; menginterpretasi serta mengevaluasi kualitas/kredibilitas teks menggunakan sumber informasi lain.',
     'Kepka BSKAP Nomor 046/H/KR/2025 (Bahasa Indonesia Fase D)', TRUE),
    ('cp-bind-d-3', 'BI', 'Bahasa Indonesia', 'D', 'Berbicara dan Mempresentasikan',
     'Mempresentasikan gagasan, pandangan, arahan, dan/atau pesan untuk tujuan pengajuan usul dan pemberian solusi dalam bentuk monolog, dialog logis, dan/atau berbagai tipe teks secara kritis dan kreatif.',
     'Kepka BSKAP Nomor 046/H/KR/2025 (Bahasa Indonesia Fase D)', TRUE),
    ('cp-bind-d-4', 'BI', 'Bahasa Indonesia', 'D', 'Menulis',
     'Menulis gagasan, pandangan, arahan, pesan, pengalaman, dan/atau imajinasi dalam berbagai tipe teks secara logis, kritis, kreatif, dan menarik; menggunakan kosakata baru bermakna denotatif, konotatif, dan kiasan.',
     'Kepka BSKAP Nomor 046/H/KR/2025 (Bahasa Indonesia Fase D)', TRUE),

    -- Matematika (Kepka BSKAP 046/H/KR/2025)
    ('cp-mat-d-1', 'MAT', 'Matematika', 'D', 'Bilangan',
     'Membaca, menulis, membandingkan, dan menyelesaikan operasi bilangan bulat, bilangan rasional dan irasional, bilangan berpangkat, serta aritmetika sosial dan rasio.',
     'Kepka BSKAP Nomor 046/H/KR/2025 (Matematika Fase D)', TRUE),
    ('cp-mat-d-2', 'MAT', 'Matematika', 'D', 'Aljabar',
     'Mengenali, menggunakan, dan memanipulasi bentuk aljabar, relasi dan fungsi (termasuk fungsi linear), persamaan dan pertidaksamaan linear, serta sistem persamaan linear dua variabel.',
     'Kepka BSKAP Nomor 046/H/KR/2025 (Matematika Fase D)', TRUE),
    ('cp-mat-d-3', 'MAT', 'Matematika', 'D', 'Pengukuran',
     'Menentukan keliling, luas daerah bangun datar, serta luas permukaan dan volume bangun ruang (prisma, tabung, limas, kerucut, bola) dalam pemecahan masalah.',
     'Kepka BSKAP Nomor 046/H/KR/2025 (Matematika Fase D)', TRUE),
    ('cp-mat-d-4', 'MAT', 'Matematika', 'D', 'Geometri',
     'Menerapkan hubungan antarsudut, kesebangunan dan kekongruenan, teorema Pythagoras, serta transformasi geometri (translasi, refleksi, rotasi, dilatasi).',
     'Kepka BSKAP Nomor 046/H/KR/2025 (Matematika Fase D)', TRUE),
    ('cp-mat-d-5', 'MAT', 'Matematika', 'D', 'Analisis Data dan Peluang',
     'Merumuskan pertanyaan, mengumpulkan, menyajikan, dan menganalisis pemusatan serta penyebaran data, serta menentukan peluang kejadian sederhana.',
     'Kepka BSKAP Nomor 046/H/KR/2025 (Matematika Fase D)', TRUE),

    -- IPA (Kepka BSKAP 046/H/KR/2025)
    ('cp-ipa-d-1', 'IPA', 'Ilmu Pengetahuan Alam', 'D', 'Pemahaman IPA',
     'Memahami konsep makhluk hidup dan lingkungannya (sistem organ, ekologi, pewarisan sifat), zat dan perubahannya, gaya, energi, kalor, gelombang, listrik dan magnet, serta bumi dan tata surya.',
     'Kepka BSKAP Nomor 046/H/KR/2025 (Ilmu Pengetahuan Alam Fase D)', TRUE),
    ('cp-ipa-d-2', 'IPA', 'Ilmu Pengetahuan Alam', 'D', 'Keterampilan Proses',
     'Mengamati, mempertanyakan dan memprediksi, merencanakan dan melakukan penyelidikan ilmiah, memproses dan menganalisis data, mengevaluasi dan merefleksi, serta mengomunikasikan hasil penyelidikan.',
     'Kepka BSKAP Nomor 046/H/KR/2025 (Ilmu Pengetahuan Alam Fase D)', TRUE),

    -- IPS (Kepka BSKAP 046/H/KR/2025)
    ('cp-ips-d-1', 'IPS', 'Ilmu Pengetahuan Sosial', 'D', 'Pemahaman Konsep',
     'Memahami konektivitas ruang dan waktu, kondisi geografis dan kependudukan Indonesia, interaksi dan lembaga sosial, kegiatan dan literasi ekonomi, serta kronologi sejarah masyarakat Indonesia.',
     'Kepka BSKAP Nomor 046/H/KR/2025 (Ilmu Pengetahuan Sosial Fase D)', TRUE),
    ('cp-ips-d-2', 'IPS', 'Ilmu Pengetahuan Sosial', 'D', 'Keterampilan Proses',
     'Mengamati fenomena sosial, merumuskan pertanyaan investigasi, mengumpulkan dan mengolah informasi dari berbagai sumber, menganalisis keterkaitan sebab-akibat, serta mengomunikasikan kesimpulan secara kritis.',
     'Kepka BSKAP Nomor 046/H/KR/2025 (Ilmu Pengetahuan Sosial Fase D)', TRUE),

    -- Bahasa Inggris (Kepka BSKAP 046/H/KR/2025)
    ('cp-big-d-1', 'BIG', 'Bahasa Inggris', 'D', 'Menyimak - Berbicara',
     'Menggunakan bahasa Inggris untuk berinteraksi dan bertukar ide, pengalaman, serta pendapat dalam konteks kehidupan sehari-hari dan sekolah dengan teks lisan yang beragam.',
     'Kepka BSKAP Nomor 046/H/KR/2025 (Bahasa Inggris Fase D)', TRUE),
    ('cp-big-d-2', 'BIG', 'Bahasa Inggris', 'D', 'Membaca - Memirsa',
     'Membaca dan merespons berbagai teks tulis, visual, dan multimodal (deskriptif, naratif, recount, procedure, report) untuk menemukan informasi tersurat maupun tersirat.',
     'Kepka BSKAP Nomor 046/H/KR/2025 (Bahasa Inggris Fase D)', TRUE),
    ('cp-big-d-3', 'BIG', 'Bahasa Inggris', 'D', 'Menulis - Mempresentasikan',
     'Mengomunikasikan ide dan pengalaman melalui paragraf sederhana hingga terstruktur dengan kosakata, tata bahasa, dan tanda baca yang sesuai tujuan komunikatif.',
     'Kepka BSKAP Nomor 046/H/KR/2025 (Bahasa Inggris Fase D)', TRUE),

    -- PJOK (Kepka BSKAP 046/H/KR/2025)
    ('cp-pjok-d-1', 'PJOK', 'Pendidikan Jasmani, Olahraga, dan Kesehatan', 'D', 'Terampil Bergerak',
     'Mempraktikkan dan menghaluskan keterampilan gerak spesifik dalam berbagai permainan, olahraga, senam, dan aktivitas jasmani dengan kontrol gerak yang baik.',
     'Kepka BSKAP Nomor 046/H/KR/2025 (PJOK Fase D)', TRUE),
    ('cp-pjok-d-2', 'PJOK', 'Pendidikan Jasmani, Olahraga, dan Kesehatan', 'D', 'Belajar Melalui Gerak',
     'Menerapkan strategi gerak, fair play, sportivitas, kolaborasi, dan kepemimpinan dalam berbagai situasi permainan dan aktivitas kelompok.',
     'Kepka BSKAP Nomor 046/H/KR/2025 (PJOK Fase D)', TRUE),
    ('cp-pjok-d-3', 'PJOK', 'Pendidikan Jasmani, Olahraga, dan Kesehatan', 'D', 'Bergaya Hidup Aktif',
     'Berpartisipasi secara rutin dalam aktivitas jasmani untuk memelihara dan meningkatkan kebugaran jasmani terkait kesehatan.',
     'Kepka BSKAP Nomor 046/H/KR/2025 (PJOK Fase D)', TRUE),
    ('cp-pjok-d-4', 'PJOK', 'Pendidikan Jasmani, Olahraga, dan Kesehatan', 'D', 'Memilih Hidup yang Menyehatkan',
     'Memahami dan menerapkan pola makan gizi seimbang, pencegahan penyakit, serta keselamatan diri dan orang lain.',
     'Kepka BSKAP Nomor 046/H/KR/2025 (PJOK Fase D)', TRUE),

    -- Informatika (Kepka BSKAP 046/H/KR/2025)
    ('cp-inf-d-1', 'INF', 'Informatika', 'D', 'Berpikir Komputasional',
     'Menerapkan berpikir komputasional untuk memecahkan persoalan komputasi yang mengandung struktur data lebih kompleks dan menganalisis pola untuk menyusun solusi yang efisien.',
     'Kepka BSKAP Nomor 046/H/KR/2025 (Informatika Fase D)', TRUE),
    ('cp-inf-d-2', 'INF', 'Informatika', 'D', 'Literasi Digital',
     'Memahami cara kerja dan pemanfaatan teknologi digital secara aman, menganalisis risiko keamanan informasi dan perlindungan data pribadi, serta menerapkan etika digital dalam kehidupan sehari-hari.',
     'Kepka BSKAP Nomor 046/H/KR/2025 (Informatika Fase D)', TRUE),
    ('cp-inf-d-3', 'INF', 'Informatika', 'D', 'Analisis Data',
     'Mengakses, mengolah, mengelola, dan menganalisis data secara efisien, terstruktur, dan sistematis untuk menginterpretasi informasi dan mengambil keputusan.',
     'Kepka BSKAP Nomor 046/H/KR/2025 (Informatika Fase D)', TRUE),
    ('cp-inf-d-4', 'INF', 'Informatika', 'D', 'Algoritma dan Pemrograman',
     'Merancang dan mengembangkan program sederhana menggunakan logika pemrograman terstruktur serta menguji kebenarannya.',
     'Kepka BSKAP Nomor 046/H/KR/2025 (Informatika Fase D)', TRUE),

    -- Seni, Budaya, dan Prakarya (Kepka BSKAP 046/H/KR/2025)
    ('cp-sbp-d-1', 'SBP', 'Seni, Budaya, dan Prakarya', 'D', 'Mengalami',
     'Mengamati, mengeksplorasi, dan mengidentifikasi unsur serta prinsip seni dan keragaman karya dari lingkungan sekitar.',
     'Kepka BSKAP Nomor 046/H/KR/2025 (Seni, Budaya, dan Prakarya Fase D)', TRUE),
    ('cp-sbp-d-2', 'SBP', 'Seni, Budaya, dan Prakarya', 'D', 'Merefleksikan',
     'Mengapresiasi, mengevaluasi, dan merefleksikan karya sendiri maupun orang lain dengan menggunakan kosakata seni yang tepat.',
     'Kepka BSKAP Nomor 046/H/KR/2025 (Seni, Budaya, dan Prakarya Fase D)', TRUE),
    ('cp-sbp-d-3', 'SBP', 'Seni, Budaya, dan Prakarya', 'D', 'Berpikir dan Bekerja Artistik',
     'Merancang proses kreatif secara sistematis dengan memilih teknik, alat, bahan, dan media yang sesuai.',
     'Kepka BSKAP Nomor 046/H/KR/2025 (Seni, Budaya, dan Prakarya Fase D)', TRUE),
    ('cp-sbp-d-4', 'SBP', 'Seni, Budaya, dan Prakarya', 'D', 'Menciptakan',
     'Menciptakan karya seni atau produk kreatif yang ekspresif dan fungsional secara mandiri maupun kolaboratif.',
     'Kepka BSKAP Nomor 046/H/KR/2025 (Seni, Budaya, dan Prakarya Fase D)', TRUE),
    ('cp-sbp-d-5', 'SBP', 'Seni, Budaya, dan Prakarya', 'D', 'Berdampak',
     'Menghasilkan karya yang memberi dampak positif bagi diri sendiri, masyarakat, dan pelestarian lingkungan atau budaya lokal.',
     'Kepka BSKAP Nomor 046/H/KR/2025 (Seni, Budaya, dan Prakarya Fase D)', TRUE),
    ('cp-sbp-d-6', 'SBP', 'Seni, Budaya, dan Prakarya', 'D', 'Observasi dan Eksplorasi (Prakarya)',
     'Mengamati potensi sumber daya alam, bahan, alat, dan teknik lokal untuk pengembangan produk prakarya.',
     'Kepka BSKAP Nomor 046/H/KR/2025 (Seni, Budaya, dan Prakarya Fase D)', TRUE),
    ('cp-sbp-d-7', 'SBP', 'Seni, Budaya, dan Prakarya', 'D', 'Desain/Perencanaan (Prakarya)',
     'Merancang produk kerajinan, rekayasa, budidaya, atau pengolahan berdasarkan kebutuhan dan potensi lingkungan sekitar.',
     'Kepka BSKAP Nomor 046/H/KR/2025 (Seni, Budaya, dan Prakarya Fase D)', TRUE),
    ('cp-sbp-d-8', 'SBP', 'Seni, Budaya, dan Prakarya', 'D', 'Produksi (Prakarya)',
     'Membuat produk prakarya secara mandiri atau berkelompok dengan menerapkan prosedur keselamatan kerja dan teknik yang tepat.',
     'Kepka BSKAP Nomor 046/H/KR/2025 (Seni, Budaya, dan Prakarya Fase D)', TRUE),
    ('cp-sbp-d-9', 'SBP', 'Seni, Budaya, dan Prakarya', 'D', 'Refleksi dan Evaluasi (Prakarya)',
     'Menilai kualitas produk prakarya yang dihasilkan serta merumuskan saran perbaikan dan nilai manfaatnya.',
     'Kepka BSKAP Nomor 046/H/KR/2025 (Seni, Budaya, dan Prakarya Fase D)', TRUE)
ON CONFLICT (id) DO UPDATE SET
    subject_code = EXCLUDED.subject_code,
    subject_name = EXCLUDED.subject_name,
    fase         = EXCLUDED.fase,
    elemen       = EXCLUDED.elemen,
    cp_text      = EXCLUDED.cp_text,
    source_ref   = EXCLUDED.source_ref,
    is_active    = EXCLUDED.is_active,
    updated_at   = NOW();
