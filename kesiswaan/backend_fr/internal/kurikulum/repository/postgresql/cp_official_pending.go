package postgresql

import (
	"time"

	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
)

// ExtractedOfficialCPPending berisi kutipan persis CP resmi seluruh mapel SMP Fase D
// yang diekstrak dari PDF resmi di folder docs/cp/.
// Seluruh baris WAJIB berstatus 'menunggu_verifikasi' dan IsActive=false
// sampai dicocokkan dan diverifikasi oleh admin.
func ExtractedOfficialCPPending(now time.Time) []domain.CPReference {
	const (
		refPAI      = "Kepka BKPDM Nomor 020 Tahun 2026 (1.1. Pendidikan Agama Islam dan Budi Pekerti Fase D)"
		refPP       = "Kepka BSKAP Nomor 046/H/KR/2025 (Lampiran II — Pendidikan Pancasila Fase D)"
		refBI       = "Kepka BSKAP Nomor 046/H/KR/2025 (Lampiran II — III.1. Bahasa Indonesia Fase D)"
		refMAT      = "Kepka BSKAP Nomor 046/H/KR/2025 (Lampiran II — Matematika Fase D)"
		refBIG      = "Kepka BSKAP Nomor 046/H/KR/2025 (Lampiran II — Bahasa Inggris Fase D)"
		refIPA      = "Kepka BSKAP Nomor 046/H/KR/2025 (Lampiran II — Ilmu Pengetahuan Alam Fase D)"
		refIPS      = "Kepka BSKAP Nomor 046/H/KR/2025 (Lampiran II — Ilmu Pengetahuan Sosial Fase D)"
		refINF      = "Kepka BSKAP Nomor 046/H/KR/2025 (Lampiran II — Informatika Fase D)"
		refPJOK     = "Kepka BSKAP Nomor 046/H/KR/2025 (Lampiran II — PJOK Fase D)"
		refMusik    = "Kepka BSKAP Nomor 046/H/KR/2025 (Lampiran II — Seni Musik Fase D)"
		refRupa     = "Kepka BSKAP Nomor 046/H/KR/2025 (Lampiran II — Seni Rupa Fase D)"
		refTari     = "Kepka BSKAP Nomor 046/H/KR/2025 (Lampiran II — Seni Tari Fase D)"
		refTeater   = "Kepka BSKAP Nomor 046/H/KR/2025 (Lampiran II — Seni Teater Fase D)"
		refBudiDaya = "Kepka BSKAP Nomor 046/H/KR/2025 (Lampiran II — XIX.1. Prakarya Budi Daya Fase D)"
		refKerajin  = "Kepka BSKAP Nomor 046/H/KR/2025 (Lampiran II — XIX.2. Prakarya Kerajinan Fase D)"
		refOlah     = "Kepka BSKAP Nomor 046/H/KR/2025 (Lampiran II — XIX.3. Prakarya Pengolahan Fase D)"
		refRekayasa = "Kepka BSKAP Nomor 046/H/KR/2025 (Lampiran II — XIX.4. Prakarya Rekayasa Fase D)"
	)
	mk := func(id, code, name, elemen, cpText, ref, page string) domain.CPReference {
		return domain.CPReference{
			ID:                 id,
			SubjectCode:        code,
			SubjectName:        name,
			Fase:               "D",
			Elemen:             elemen,
			CPText:             cpText,
			SourceRef:          ref,
			SourcePage:         page,
			VerificationStatus: domain.CPStatusMenungguVerifikasi,
			IsActive:           false,
			CreatedAt:          now,
			UpdatedAt:          now,
		}
	}
	return []domain.CPReference{
		// PAI & Budi Pekerti (Kepka BKPDM Nomor 020 Tahun 2026, hal. 8)
		mk("cp-official-pai-d-1", "PAI", "Pendidikan Agama Islam dan Budi Pekerti", "Al-Qur'an Hadis",
			"Membaca, menghafal, menulis, dan menjelaskan ayat Al-Qur'an tentang pentingnya iman, takwa, toleransi, cinta tanah air, semangat keilmuan, dan sabar dalam menghadapi musibah dan ujian beserta hadis terkait.", refPAI, "8"),
		mk("cp-official-pai-d-2", "PAI", "Pendidikan Agama Islam dan Budi Pekerti", "Akidah",
			"Meyakini dan merefleksikan rukun iman dan hal-hal yang dapat meneguhkan iman.", refPAI, "8"),
		mk("cp-official-pai-d-3", "PAI", "Pendidikan Agama Islam dan Budi Pekerti", "Akhlak",
			"Menerapkan makna ikhlas, bersyukur kepada Allah Swt., cinta rasul, cinta ilmu, cinta lingkungan, cinta diri sendiri dan sesama.", refPAI, "8"),
		mk("cp-official-pai-d-4", "PAI", "Pendidikan Agama Islam dan Budi Pekerti", "Fikih",
			"Menerapkan ketentuan sujud di luar rukun salat, rukhsah dalam ibadah, kewajiban terhadap jenazah, haji dan umrah, penyembelihan hewan, kurban, akikah, dan wakaf.", refPAI, "8"),
		mk("cp-official-pai-d-5", "PAI", "Pendidikan Agama Islam dan Budi Pekerti", "Sejarah Peradaban Islam",
			"Merefleksikan sejarah dan peran Kekhalifahan Islam pasca Khulafaur Rasyidin dan sejarah masuknya Islam di Indonesia.", refPAI, "8"),

		// Pendidikan Pancasila (Kepka BSKAP 046/H/KR/2025, hal. 85-86)
		mk("cp-official-pp-d-1", "PP", "Pendidikan Pancasila", "Pancasila",
			"Memahami sejarah kelahiran Pancasila; memahami kedudukan Pancasila sebagai dasar negara, pandangan hidup bangsa, dan ideologi negara serta penerapannya dalam kehidupan sehari-hari; memahami makna keterkaitan Pancasila dengan Undang-Undang Dasar Negara Republik Indonesia Tahun 1945, Bhinneka Tunggal Ika, dan Negara Kesatuan Republik Indonesia.", refPP, "85"),
		mk("cp-official-pp-d-2", "PP", "Pendidikan Pancasila", "Undang-Undang Dasar Negara Republik Indonesia Tahun 1945",
			"Menerapkan norma dan aturan; memahami tata urutan peraturan perundang-undangan yang berlaku di Indonesia; menggunakan hak dan menerapkan kewajiban sebagai warga negara; memahami sejarah, fungsi, dan kedudukan Undang-Undang Dasar Negara Republik Indonesia Tahun 1945; mempraktikkan kemerdekaan berpendapat sebagai warga negara dalam era keterbukaan informasi.", refPP, "85"),
		mk("cp-official-pp-d-3", "PP", "Pendidikan Pancasila", "Bhinneka Tunggal Ika",
			"Mengidentifikasi keberagaman suku bangsa, agama dan kepercayaan, ras, dan antargolongan dalam bingkai Bhinneka Tunggal Ika dan menerima keberagaman dalam kehidupan bermasyarakat; memahami pentingnya pelestarian tradisi, kearifan lokal, dan budaya daerah sebagai identitas nasional; menumbuhkan sikap tanggung jawab dan berperan aktif melestarikan praktik tradisi, kearifan lokal, dan budaya daerah dalam masyarakat global.", refPP, "85-86"),
		mk("cp-official-pp-d-4", "PP", "Pendidikan Pancasila", "Negara Kesatuan Republik Indonesia",
			"Memahami Proklamasi Kemerdekaan Republik Indonesia; memahami wilayah Negara Kesatuan Republik Indonesia dalam konteks wawasan nusantara; berpartisipasi aktif untuk menjaga keutuhan wilayah Negara Kesatuan Republik Indonesia.", refPP, "86"),

		// Bahasa Indonesia (Kepka BSKAP 046/H/KR/2025, hal. 96-97)
		mk("cp-official-bi-d-1", "BI", "Bahasa Indonesia", "Menyimak",
			"Menganalisis gagasan, pandangan, arahan, dan/atau pesan dari teks nonsastra berbentuk teks aural (teks yang dibacakan dan/atau didengarkan); dan menganalisis unsur intrinsik teks sastra berbentuk teks aural.", refBI, "96-97"),
		mk("cp-official-bi-d-2", "BI", "Bahasa Indonesia", "Membaca dan Memirsa",
			"Menganalisis informasi berupa gagasan, pandangan, arahan, dan/atau pesan dari berbagai tipe teks berwujud teks visual dan/atau audiovisual untuk menemukan makna yang tersurat dan tersirat; menginterpretasi informasi untuk mengungkapkan kepedulian dan/atau pendapat pro/kontra dari berbagai tipe teks berwujud teks visual dan/atau audiovisual; dan mengevaluasi kualitas dan/atau kredibilitas dari berbagai tipe teks berwujud teks visual dan/atau audiovisual menggunakan sumber informasi lain.", refBI, "97"),
		mk("cp-official-bi-d-3", "BI", "Bahasa Indonesia", "Berbicara dan Mempresentasikan",
			"Mempresentasikan gagasan, pandangan, arahan, dan/atau pesan untuk tujuan pengajuan usul dan pemberian solusi dalam bentuk monolog, dialog logis, dan/atau berbagai tipe teks secara kritis dan kreatif; dan menyajikan ungkapan kepedulian dari berbagai tipe teks dan/atau teks multimodal.", refBI, "97"),
		mk("cp-official-bi-d-4", "BI", "Bahasa Indonesia", "Menulis",
			"Menulis gagasan, pandangan, arahan, pesan, pengalaman, dan/atau imajinasi dalam berbagai tipe teks secara logis, kritis, kreatif, menarik, dan/atau indah; menulis ungkapan kepedulian dan/atau pendapat pro/kontra dalam berbagai tipe teks berbentuk teks multimodal; dan menggunakan kosakata baru yang memiliki makna denotatif, konotatif, dan kiasan untuk menulis.", refBI, "97"),

		// Matematika (Kepka BSKAP 046/H/KR/2025, hal. 116-118)
		mk("cp-official-mat-d-1", "MAT", "Matematika", "Bilangan",
			"Membaca, menulis, dan membandingkan bilangan bulat, bilangan rasional, bilangan desimal, bilangan berpangkat bulat dan akar, bilangan dalam notasi ilmiah; menerapkan operasi aritmatika pada bilangan real, dan memberikan estimasi/perkiraan dalam menyelesaikan masalah (termasuk berkaitan dengan literasi finansial).\nMurid dapat menggunakan rasio (skala, proporsi, dan laju perubahan) dalam penyelesaian masalah.", refMAT, "116"),
		mk("cp-official-mat-d-2", "MAT", "Matematika", "Aljabar",
			"Mengenali, memprediksi dan menggeneralisasi pola dalam bentuk susunan benda dan bilangan; Menyatakan suatu situasi ke dalam bentuk aljabar; menggunakan sifat-sifat operasi (komutatif, asosiatif, dan distributif) untuk menghasilkan bentuk aljabar yang ekuivalen.\nMurid dapat memahami relasi dan fungsi (domain, kodomain, range) serta menyajikannya dalam bentuk diagram panah, tabel, himpunan pasangan berurutan, dan grafik; membedakan beberapa fungsi non linear dari fungsi linear secara grafik; menyelesaikan persamaan dan pertidaksamaan linear satu variabel; menyajikan, menganalisis, dan menyelesaikan masalah dengan menggunakan relasi, fungsi dan persamaan linear; serta menyelesaikan sistem persaman linear dua variabel melalui beberapa cara untuk penyelesaian masalah.", refMAT, "116-117"),
		mk("cp-official-mat-d-3", "MAT", "Matematika", "Pengukuran",
			"Menentukan keliling, luas, panjang busur, sudut dan luas juring lingkaran, serta menyelesaikan masalah yang terkait; menjelaskan cara untuk menentukan luas permukaan dan volume bangun ruang (prisma, tabung, bola, limas dan kerucut) dan menyelesaikan masalah yang terkait; dan menjelaskan pengaruh perubahan secara proporsional dari bangun datar dan bangun ruang terhadap ukuran panjang, besar sudut, luas, dan/atau volume.", refMAT, "117"),
		mk("cp-official-mat-d-4", "MAT", "Matematika", "Geometri",
			"Membuat jaring-jaring bangun ruang (prisma, tabung, limas dan kerucut) dan membuat bangun ruang dari jaring-jaringnya.\nMurid dapat menggunakan hubungan antar-sudut yang terbentuk oleh dua garis yang berpotongan, dan oleh dua garis sejajar yang dipotong sebuah garis transversal untuk menyelesaikan masalah (termasuk menentukan jumlah besar sudut dalam sebuah segitiga, menentukan besar sudut yang belum diketahui pada sebuah segitiga); menjelaskan sifat-sifat kekongruenan dan kesebangunan pada segitiga dan segiempat, dan menggunakannya untuk menyelesaikan masalah; menunjukkan kebenaran teorema Pythagoras dan menggunakannya dalam menyelesaikan masalah (termasuk pengenalan bilangan irasional dan jarak antara dua titik pada bidang koordinat Kartesius).\nMurid dapat melakukan transformasi tunggal (refleksi, translasi, rotasi, dan dilatasi) titik, garis, dan bangun datar pada bidang koordinat Kartesius dan menggunakannya untuk menyelesaikan masalah.", refMAT, "117-118"),
		mk("cp-official-mat-d-5", "MAT", "Matematika", "Analisis Data dan Peluang",
			"Merumuskan pertanyaan, mengumpulkan, menyajikan, dan menganalisis data untuk menjawab pertanyaan dari situasi atau masalah; menggunakan diagram batang dan diagram lingkaran untuk menyajikan dan menginterpretasi data; mengambil sampel yang mewakili suatu populasi untuk mendapatkan data yang terkait dengan diri dan lingkungan mereka; menentukan dan menafsirkan rerata (mean), median, modus, dan jangkauan (range) dari data tersebut untuk menyelesaikan masalah (termasuk membandingkan suatu data terhadap kelompoknya, membandingkan dua kelompok data, memprediksi, membuat keputusan); menyelidiki kemungkinan adanya perubahan pengukuran pusat tersebut akibat perubahan data.\nMurid dapat menjelaskan dan menggunakan pengertian peluang dan frekuensi relatif untuk menentukan frekuensi harapan satu kejadian pada suatu percobaan sederhana (semua hasil percobaan dapat muncul secara merata).", refMAT, "118"),

		// Bahasa Inggris (Kepka BSKAP 046/H/KR/2025, hal. 135-136)
		mk("cp-official-big-d-1", "BIG", "Bahasa Inggris", "Menyimak - Berbicara (Listening - Speaking)",
			"Memahami alur informasi secara keseluruhan, gagasan utama dan informasi rinci dari teks lisan tentang topik sehari-hari atau yang sesuai dengan minat; menggunakan bahasa Inggris untuk mengungkapkan gagasan dan pengalaman dalam berbagai jenis teks secara lisan tentang topik yang dibahas dengan menggunakan kalimat sederhana dan majemuk baik formal maupun informal sesuai konteks. (Understand the entire flow of information, main ideas and details of oral texts about everyday topics or topics of interest; using English to express ideas and experiences in various types of texts orally about the topics discussed using simple and compound sentences, both formally and informally in line with its context)", refBIG, "135"),
		mk("cp-official-big-d-2", "BIG", "Bahasa Inggris", "Membaca - Memirsa (Reading - Viewing)",
			"Memahami alur informasi, informasi tersurat dan tersirat dari berbagai jenis teks tertulis atau teks multimodal tentang topik sehari-hari atau yang sesuai dengan minat dan meresponnya sesuai konteks. (Understand the entire flow of information, explicit and implicit information from various types of written or multimodal texts about everyday topics or topics of interest and respond in line with its context)", refBIG, "135-136"),
		mk("cp-official-big-d-3", "BIG", "Bahasa Inggris", "Menulis-Mempresentasikan (Writing - Presenting)",
			"Mengomunikasikan gagasan dan pengalaman mereka dalam berbagai jenis teks secara tertulis atau teks multimodal tentang topik sehari-hari atau yang sesuai dengan minat dengan mulai menggunakan kalimat sederhana dan majemuk dengan struktur teks dan unsur kebahasaan yang tepat; mengungkapkan pendapat dan mempertahankan argumen tentang suatu isu terkait topik sehari-hari atau yang sesuai dengan minat. (Communicate their ideas and experiences in various types of texts, in written or multimodal texts, about everyday topics or topics of interest, by starting to use simple and compound sentences with appropriate text structures and language features; express their opinions and defend their arguments on issues related to daily topics or topics of interests)", refBIG, "136"),

		// Ilmu Pengetahuan Alam (Kepka BSKAP 046/H/KR/2025, hal. 157-159)
		mk("cp-official-ipa-d-1", "IPA", "Ilmu Pengetahuan Alam", "Pemahaman IPA",
			"Menelaah hasil identifikasi makhluk hidup sesuai dengan karakteristiknya; menganalisis klasifikasi, sifat, dan perubahan materi; menganalisis sistem organisasi kehidupan, fungsi, serta kelainan atau gangguan yang muncul pada sistem organ; menganalisis interaksi antar makhluk hidup dan lingkungannya dalam merancang upaya-upaya untuk mencegah dan mengatasi perubahan iklim; menganalisis pewarisan sifat; membuat bioteknologi konvensional di lingkungan sekitarnya; menerapkan pengukuran terhadap aspek fisis dalam kehidupan sehari-hari; menganalisis ragam gerak, gaya, dan tekanan; menganalisis hubungan usaha dan energi; menganalisis pengaruh kalor dan perpindahannya terhadap perubahan suhu; menganalisis gelombang dan pemanfaatannya dalam kehidupan sehari-hari; menganalisis gejala kemagnetan dan kelistrikan untuk menyelesaikan tantangan yang dihadapi dalam kehidupan sehari-hari termasuk pemanfaatan sumber energi listrik ramah lingkungan; menganalisis posisi relatif bumi-bulan-matahari dalam sistem tata surya untuk menjelaskan fenomena alam dan perubahan iklim; serta mengevaluasi keputusan yang tepat untuk menghindari zat aditif dan adiktif yang membahayakan dirinya dan lingkungan.", refIPA, "157-158"),
		mk("cp-official-ipa-d-2", "IPA", "Ilmu Pengetahuan Alam", "Keterampilan Proses",
			"Mampu menerapkan keterampilan proses yang meliputi:\n• Mengamati: Melakukan pengamatan terhadap fenomena dan peristiwa di sekitarnya dan mencatat hasil pengamatannya dengan memperhatikan karakteristik objek yang diamati.\n• Mempertanyakan dan Memprediksi: Mengidentifikasi pertanyaan yang dapat diselidiki secara ilmiah dan membuat prediksinya.\n• Merencanakan dan Melakukan Penyelidikan: Merencanakan dan melakukan langkah-langkah operasional untuk menjawab pertanyaan; murid menggunakan alat bantu pengukuran untuk mendapatkan data yang akurat dan memahami adanya potensi kekeliruan dalam penyelidikan.\n• Memproses, Menganalisis Data dan Informasi: Mengolah data dalam bentuk tabel, grafik, dan model serta menjelaskan hasil pengamatan dan pola atau hubungan pada data; murid mengumpulkan data dari penyelidikan yang dilakukannya, serta menggunakan pemahaman sains untuk mengidentifikasi hubungan dan menarik kesimpulan berdasarkan bukti.\n• Mengevaluasi dan Refleksi: Mengidentifikasi sumber ketidakpastian dan kemungkinan penjelasan alternatif dalam rangka mengevaluasi kesimpulan, serta menjelaskan cara spesifik untuk meningkatkan kualitas data.\n• Mengomunikasikan Hasil: Mengomunikasikan hasil penyelidikan secara sistematis dan utuh yang ditunjang dengan argumen dan bahasa yang sesuai konteks penyelidikan.", refIPA, "158-159"),

		// Informatika (Kepka BSKAP 046/H/KR/2025, hal. 182-183)
		mk("cp-official-inf-d-1", "INF", "Informatika", "Berpikir Komputasional",
			"Menerapkan berpikir komputasional untuk problem dalam kehidupan sehari-hari maupun dalam menghadapi masalah komputasi; memahami konsep himpunan data terstruktur dalam kehidupan sehari-hari; memahami konsep lembar kerja pengolah data; menerapkan berpikir komputasional dalam menyelesaikan persoalan yang mengandung himpunan data berstruktur sederhana dengan volume kecil; serta menuliskan sekumpulan instruksi dengan menggunakan sekumpulan kosakata terbatas atau simbol dalam format pseudocode.", refINF, "182-183"),
		mk("cp-official-inf-d-2", "INF", "Informatika", "Literasi Digital",
			"Memahami cara kerja dan penggunaan mesin pencari di internet; mengetahui kualitas informasi dan kredibilitas sumber informasi digital; mengenal ekosistem media pers digital; membedakan fakta, opini, dan hoaks; memahami pemanfaatan perangkat teknologi pengolah dokumen, lembar kerja, dan presentasi; mampu mendeskripsikan komponen, fungsi, dan cara kerja komputer; memahami konsep dan penerapan konektivitas jaringan lokal dan internet baik kabel maupun nirkabel; mengetahui jenis ruang publik virtual; memahami pemanfaatan perangkat teknologi digital untuk produksi dan diseminasi konten; memahami pentingnya menjaga rekam jejak digital, mengamalkan toleransi dan empati di dunia digital, memahami dampak perundungan digital, membuat kata sandi yang aman; memahami pengamanan perangkat dari berbagai jenis malware, memilah informasi yang bersifat privat dan publik, melindungi data pribadi dan identitas digital serta memiliki kesadaran penuh (mindfulness) dalam dunia digital.", refINF, "183"),

		// Ilmu Pengetahuan Sosial (Kepka BSKAP 046/H/KR/2025, hal. 192-194)
		mk("cp-official-ips-d-1", "IPS", "Ilmu Pengetahuan Sosial", "Pemahaman Konsep",
			"Menjelaskan keberagaman kondisi geografis Indonesia, konektivitas antarruang terhadap upaya pemanfaatan dan pelestarian potensi sumber daya alam, faktor aktivitas manusia terhadap perubahan iklim dan potensi bencana alam; memprediksi dampak perubahan iklim terhadap kehidupan ekonomi, sosial, budaya masyarakat serta merefleksikan pola adaptasi terhadap perubahan iklim dan upaya mitigasi bencana untuk menunjang sustainable development goals (SDGs) dalam konteks lokal, regional, dan global; mengidentifikasi upaya masyarakat dalam memenuhi kebutuhannya melalui kegiatan ekonomi, harga, pasar, lembaga keuangan, perdagangan internasional; menelaah peran masyarakat dan negara dalam mendorong pertumbuhan ekonomi di era digital, serta potensi Indonesia menjadi negara maju; mengelaborasi proses interaksi sosial, lembaga sosial, dinamika sosial dan perubahan sistem sosial budaya dalam masyarakat yang majemuk untuk mewujudkan integrasi bangsa dengan prinsip kebhinekaan; menjelaskan konsep dasar ilmu sejarah yaitu manusia, ruang, waktu, kronologi, perubahan; menganalisis keterhubungan antara masa lampau, masa kini, dan masa yang akan datang ketika mempelajari sejarah lokal dan toponimi wilayah serta berbagai peristiwa atau kejadian penting dalam lingkup lokal, nasional dan global terkait asal-usul nenek moyang bangsa Indonesia dan jalur rempah nusantara.", refIPS, "192-193"),
		mk("cp-official-ips-d-2", "IPS", "Ilmu Pengetahuan Sosial", "Keterampilan Proses",
			"Menerapkan pemahaman konsep melalui pendekatan keterampilan proses dengan cara mengamati fenomena dan peristiwa secara sistematis dengan menggunakan pancaindra serta menemukan persamaan dan perbedaannya; menanya dengan panduan pendidik, mengajukan pertanyaan untuk menggali dan klarifikasi informasi, serta mencari tahu penyebab dan memprediksinya; mengumpulkan informasi secara berkolaborasi, merencanakan dan melakukan penyelidikan, mengumpulkan informasi dengan sumber primer, dan mendokumentasikannya; berkolaborasi, mengolah informasi yang relevan serta memprioritaskan beberapa gagasan tertentu; menguji dan menerapkan konsep melalui eksperimen, simulasi, studi kasus, atau situasi nyata untuk memperkuat pemahaman dan keterampilan; mengevaluasi dan merefleksi serta melakukan perbaikan untuk menarik simpulan hasil penyelidikan dengan tepat; mengomunikasikan dan menyajikan hasil penyelidikan dengan menggunakan media informasi yang tepat; dan menyusun rencana tidak lanjut dari hasil penyelidikan yang telah dihasilkan secara kolaboratif.", refIPS, "193-194"),

		// PJOK (Kepka BSKAP 046/H/KR/2025, hal. 313-314)
		mk("cp-official-pjok-d-1", "PJOK", "Pendidikan Jasmani, Olahraga, dan Kesehatan", "Terampil Bergerak",
			"Menerapkan keterampilan gerak serta mentransfernya ke dalam berbagai situasi gerak; memperagakan strategi gerak yang dapat dimanfaatkan untuk meningkatkan capaian keterampilan gerak.", refPJOK, "313"),
		mk("cp-official-pjok-d-2", "PJOK", "Pendidikan Jasmani, Olahraga, dan Kesehatan", "Belajar Melalui Gerak",
			"Membuktikan strategi gerak yang paling efektif dalam situasi gerak yang berbeda; menginvestigasi modifikasi peraturan yang mendukung fair play dan partisipasi inklusif; menerapkan kepemimpinan, kolaborasi, dan pengambilan keputusan kelompok ketika berpartisipasi di dalam berbagai aktivitas jasmani.", refPJOK, "313"),
		mk("cp-official-pjok-d-3", "PJOK", "Pendidikan Jasmani, Olahraga, dan Kesehatan", "Bergaya Hidup Aktif",
			"Berpartisipasi dalam aktivitas jasmani dan menjelaskan reaksi tubuh terhadap berbagai tingkat intensitas yang berbeda; menjelaskan strategi peningkatan aktivitas jasmani dan pencegahan perilaku sedenter.", refPJOK, "313"),
		mk("cp-official-pjok-d-4", "PJOK", "Pendidikan Jasmani, Olahraga, dan Kesehatan", "Memilih Hidup yang Menyehatkan",
			"Menganalisis risiko kesehatan akibat gaya hidup dan merancang tindakan pencegahan melalui aktivitas jasmani berdasarkan rekomendasi otoritas kesehatan; merancang pola makan sehat berdasarkan analisis kandungan gizi sesuai kebutuhan aktivitas jasmani; serta mempraktikkan prosedur untuk menangani cedera yang berisiko terhadap kesehatan dan keselamatan berdasarkan prinsip pertolongan pertama.", refPJOK, "313-314"),

		// Seni Budaya & Prakarya — Seni Musik (hal. 241)
		mk("cp-official-sbp-musik-d-1", "SBP", "Seni, Budaya, dan Prakarya", "Mengalami (Seni Musik)",
			"Mengenali dan menerapkan unsur-unsur musik berupa nada, irama, dan melodi, dengan alat musik berbasis teknologi yang sesuai dengan kondisi setempat serta mengidentifikasi karakteristik musik dari berbagai genre dan era.", refMusik, "241"),
		mk("cp-official-sbp-musik-d-2", "SBP", "Seni, Budaya, dan Prakarya", "Merefleksikan (Seni Musik)",
			"Melakukan umpan balik kemampuan bermain musik, karya musik diri sendiri atau orang lain sesuai dengan genre menggunakan istilah musik yang tepat.", refMusik, "241"),
		mk("cp-official-sbp-musik-d-3", "SBP", "Seni, Budaya, dan Prakarya", "Berpikir dan Bekerja Artistik (Seni Musik)",
			"Menerapkan seluruh proses berpraktik musik untuk perbaikan dan perkembangan keterampilan bermusik; menyajikan musik sederhana dari daerah setempat dan Nusantara; dan menyajikan karya-karya musik modern Indonesia dengan interpretasi dan ekspresi yang tepat, baik secara individu maupun berkelompok.", refMusik, "241"),
		mk("cp-official-sbp-musik-d-4", "SBP", "Seni, Budaya, dan Prakarya", "Menciptakan (Seni Musik)",
			"Mengenali dan menghasilkan lagu sederhana dengan mengembangkan irama dan melodi menggunakan berbagai alat musik.", refMusik, "241"),
		mk("cp-official-sbp-musik-d-5", "SBP", "Seni, Budaya, dan Prakarya", "Berdampak (Seni Musik)",
			"Menunjukkan minat, empati, dan kepedulian terhadap isu-isu di lingkungan sekitar melalui kegiatan bermusik.", refMusik, "241"),

		// Seni Budaya & Prakarya — Seni Rupa (hal. 248-249)
		mk("cp-official-sbp-rupa-d-1", "SBP", "Seni, Budaya, dan Prakarya", "Mengalami (Seni Rupa)",
			"Menganalisis unsur rupa dan prinsip desain dalam benda-benda di sekitar/karya seni rupa.", refRupa, "248"),
		mk("cp-official-sbp-rupa-d-2", "SBP", "Seni, Budaya, dan Prakarya", "Merefleksikan (Seni Rupa)",
			"Merefleksikan dan mengapresiasi karya diri sendiri dan teman sekelas; membandingkan unsur rupa, prinsip desain, dan fungsi karya seni rupa menggunakan kosa kata seni rupa yang sesuai.", refRupa, "248"),
		mk("cp-official-sbp-rupa-d-3", "SBP", "Seni, Budaya, dan Prakarya", "Berpikir dan Bekerja Artistik (Seni Rupa)",
			"Mengaplikasikan variasi teknik penggunaan alat dan bahan yang dimiliki untuk berkarya; mengeksplorasi alternatif/potensi alat dan bahan yang ada di lingkungan sekitar.", refRupa, "248-249"),
		mk("cp-official-sbp-rupa-d-4", "SBP", "Seni, Budaya, dan Prakarya", "Menciptakan (Seni Rupa)",
			"Membuat karya seni rupa berdasarkan pengalaman dan/atau hasil pengamatan terhadap lingkungan sekitar, dengan mempertimbangkan fungsi, menggunakan gaya atau teknik yang telah dipelajari.", refRupa, "249"),
		mk("cp-official-sbp-rupa-d-5", "SBP", "Seni, Budaya, dan Prakarya", "Berdampak (Seni Rupa)",
			"Menghasilkan karya seni rupa untuk merespon pengalaman sehari-hari dan mengekspresikan perasaan atau minat.", refRupa, "249"),

		// Seni Budaya & Prakarya — Seni Tari (hal. 258-259)
		mk("cp-official-sbp-tari-d-1", "SBP", "Seni, Budaya, dan Prakarya", "Mengalami (Seni Tari)",
			"Mengamati latar belakang, jenis, fungsi, dan nilai tari dalam konteks budaya.", refTari, "258"),
		mk("cp-official-sbp-tari-d-2", "SBP", "Seni, Budaya, dan Prakarya", "Merefleksikan (Seni Tari)",
			"Mengelompokkan jenis, fungsi, dan nilai tari berdasarkan latar belakang budaya serta mengukur hasil pencapaian karya tari.", refTari, "258"),
		mk("cp-official-sbp-tari-d-3", "SBP", "Seni, Budaya, dan Prakarya", "Berpikir dan Bekerja Artistik (Seni Tari)",
			"Merancang konsep tari kreasi yang merefleksikan jenis, fungsi, dan nilai dari tari tradisi dengan mempertimbangkan unsur utama dan pendukung tari.", refTari, "259"),
		mk("cp-official-sbp-tari-d-4", "SBP", "Seni, Budaya, dan Prakarya", "Menciptakan (Seni Tari)",
			"Membuat gerak tari kreasi berdasarkan jenis dan fungsi dari tari tradisi dengan menerapkan desain lantai dan level.", refTari, "259"),
		mk("cp-official-sbp-tari-d-5", "SBP", "Seni, Budaya, dan Prakarya", "Berdampak (Seni Tari)",
			"Menghargai dan mengajak orang lain untuk mencintai dan bangga terhadap tari tradisi melalui proses kreatif yang dilakukan.", refTari, "259"),

		// Seni Budaya & Prakarya — Seni Teater (hal. 266)
		mk("cp-official-sbp-teater-d-1", "SBP", "Seni, Budaya, dan Prakarya", "Mengalami (Seni Teater)",
			"Mengeksplorasi olah tubuh, mimik wajah, dan vokal sebagai dasar keaktoran murid; mengidentifikasi karakter melalui analisis karakteristik, dan sosiologis; membuat dan memainkan beragam karakter dengan imajinasi dan kreativitasnya dan mengenal bentuk-bentuk teater.", refTeater, "266"),
		mk("cp-official-sbp-teater-d-2", "SBP", "Seni, Budaya, dan Prakarya", "Merefleksikan (Seni Teater)",
			"Menjelaskan pengalaman bermain peran dan dampaknya terhadap diri sendiri serta memberikan apresiasi dan umpan balik sesuai dengan pengalaman pribadi.", refTeater, "266"),
		mk("cp-official-sbp-teater-d-3", "SBP", "Seni, Budaya, dan Prakarya", "Berpikir dan Bekerja Artistik (Seni Teater)",
			"Mengeksplorasi dan merancang tata artistik panggung dengan mempertimbangkan elemen-elemen rupa yang sederhana dari bahan yang ada di lingkungan sekitar serta memanfaatkan teknologi digital.", refTeater, "266"),
		mk("cp-official-sbp-teater-d-4", "SBP", "Seni, Budaya, dan Prakarya", "Menciptakan (Seni Teater)",
			"Mengidentifikasi karakter dalam sebuah cerita dan menyusun alur cerita sederhana yang jelas dan mudah dipahami; memainkan lakon dengan satu gaya yang sederhana dan mudah dipelajari dan memainkan peran dalam sebuah pertunjukan sederhana di kelas atau satuan pendidikan.", refTeater, "266"),
		mk("cp-official-sbp-teater-d-5", "SBP", "Seni, Budaya, dan Prakarya", "Berdampak (Seni Teater)",
			"Membuat pertunjukan teater yang relevan dengan kehidupan murid.", refTeater, "266"),

		// Seni Budaya & Prakarya — Prakarya Budi Daya (hal. 272)
		mk("cp-official-sbp-budidaya-d-1", "SBP", "Seni, Budaya, dan Prakarya", "Eksplorasi dan Observasi (Prakarya Budi Daya)",
			"Menjelaskan aspek-aspek penting budi daya berdasarkan hasil observasi; menjelaskan produk budi daya serta modifikasi bahan, alat, dan teknik bila diperlukan sesuai potensi lingkungan/kearifan lokal berdasarkan hasil eksplorasi.", refBudiDaya, "272"),
		mk("cp-official-sbp-budidaya-d-2", "SBP", "Seni, Budaya, dan Prakarya", "Desain/Perencanaan (Prakarya Budi Daya)",
			"Menyusun rencana kegiatan budi daya serta modifikasi bahan, alat, dan teknik bila diperlukan, sesuai potensi lingkungan/kearifan lokal.", refBudiDaya, "272"),
		mk("cp-official-sbp-budidaya-d-3", "SBP", "Seni, Budaya, dan Prakarya", "Produksi (Prakarya Budi Daya)",
			"Menghasilkan produk budi daya yang aman berdasarkan potensi lingkungan/kearifan lokal dengan modifikasi bahan, alat, dan teknik bila diperlukan, serta ditampilkan dalam kemasan sederhana.", refBudiDaya, "272"),
		mk("cp-official-sbp-budidaya-d-4", "SBP", "Seni, Budaya, dan Prakarya", "Evaluasi dan Refleksi (Prakarya Budi Daya)",
			"Mengevaluasi dan merefleksikan proses serta produk budi daya yang dihasilkan.", refBudiDaya, "272"),

		// Seni Budaya & Prakarya — Prakarya Kerajinan (hal. 277)
		mk("cp-official-sbp-kerajinan-d-1", "SBP", "Seni, Budaya, dan Prakarya", "Eksplorasi dan Observasi (Prakarya Kerajinan)",
			"Memahami proses observasi dan eksplorasi produk kerajinan berdasarkan karakteristik bentuk, bahan, alat, teknik, prosedur pembuatan sesuai potensi lingkungan/kearifan lokal", refKerajin, "277"),
		mk("cp-official-sbp-kerajinan-d-2", "SBP", "Seni, Budaya, dan Prakarya", "Desain/Perencanaan (Prakarya Kerajinan)",
			"Merancang desain produk kerajinan menggunakan bahan, alat, teknik, dan prosedur pembuatan, dengan mempertimbangkan potensi lingkungan/kearifan lokal.", refKerajin, "277"),
		mk("cp-official-sbp-kerajinan-d-3", "SBP", "Seni, Budaya, dan Prakarya", "Produksi (Prakarya Kerajinan)",
			"Membuat produk kerajinan sesuai dengan rancangan serta menampilkan melalui displai produk yang sesuai.", refKerajin, "277"),
		mk("cp-official-sbp-kerajinan-d-4", "SBP", "Seni, Budaya, dan Prakarya", "Evaluasi dan Refleksi (Prakarya Kerajinan)",
			"Pada akhir fase D, murid mampu merefleksikan proses observasi, eksplorasi, desain, dan mengevaluasi produk kerajinan.", refKerajin, "277"),

		// Seni Budaya & Prakarya — Prakarya Pengolahan (hal. 281)
		mk("cp-official-sbp-pengolahan-d-1", "SBP", "Seni, Budaya, dan Prakarya", "Observasi dan Eksplorasi (Prakarya Pengolahan)",
			"Mengidentifikasi dan mengomunikasikan karakteristik bahan, alat, teknik pengolahan, pengemasan, dan penyajian produk olahan pangan dan atau nonpangan sesuai potensi lingkungan.", refOlah, "281"),
		mk("cp-official-sbp-pengolahan-d-2", "SBP", "Seni, Budaya, dan Prakarya", "Perencanaan (Prakarya Pengolahan)",
			"Merancang modifikasi bahan, alat, atau teknik pengolahan, pengemasan atau penyajian produk olahan pangan dan atau nonpangan.", refOlah, "281"),
		mk("cp-official-sbp-pengolahan-d-3", "SBP", "Seni, Budaya, dan Prakarya", "Produksi (Prakarya Pengolahan)",
			"Membuat, mengemas, dan menyajikan produk olahan pangan dan atau nonpangan hasil rancangan modifikasi dengan menerapkan K3 (kesehatan dan keselamatan kerja).", refOlah, "281"),
		mk("cp-official-sbp-pengolahan-d-4", "SBP", "Seni, Budaya, dan Prakarya", "Refleksi dan Evaluasi (Prakarya Pengolahan)",
			"Mengevaluasi dan merefleksi setiap tahapan produksi olahan pangan dan atau nonpangan hasil modifikasi.", refOlah, "281"),

		// Seni Budaya & Prakarya — Prakarya Rekayasa (hal. 285-286)
		mk("cp-official-sbp-rekayasa-d-1", "SBP", "Seni, Budaya, dan Prakarya", "Observasi dan eksplorasi (Prakarya Rekayasa)",
			"Menganalisis aspek-aspek yang penting diobservasi dalam pengembangan produk rekayasa dan mengeksplorasi produk rekayasa teknologi tepat guna yang kreatif, inovatif, dan bernilai ergonomis berdasarkan karakteristik bahan, alat, teknik, atau prosedur pembuatan.", refRekayasa, "285"),
		mk("cp-official-sbp-rekayasa-d-2", "SBP", "Seni, Budaya, dan Prakarya", "Desain/perencanaan (Prakarya Rekayasa)",
			"Merancang desain produk rekayasa teknologi tepat guna yang bernilai ergonomis melalui modifikasi bahan, alat, teknik, atau prosedur pembuatan dengan memperhatikan potensi dan dampak lingkungan yang siap dikembangkan menjadi model.", refRekayasa, "285-286"),
		mk("cp-official-sbp-rekayasa-d-3", "SBP", "Seni, Budaya, dan Prakarya", "Produksi (Prakarya Rekayasa)",
			"Membuat model/prototipe produk rekayasa teknologi tepat guna yang bernilai ergonomis sesuai dengan kebutuhan lingkungan dan/atau kearifan lokal melalui modifikasi bentuk, alat, teknik, atau prosedur pembuatan serta berdampak pada lingkungan maupun kehidupan sehari-hari.", refRekayasa, "286"),
		mk("cp-official-sbp-rekayasa-d-4", "SBP", "Seni, Budaya, dan Prakarya", "Refleksi dan Evaluasi (Prakarya Rekayasa)",
			"Merefleksikan proses dan hasil observasi, eksplorasi, desain, dan evaluasi produk berdasarkan fungsi dan nilai guna.", refRekayasa, "286"),
	}
}
