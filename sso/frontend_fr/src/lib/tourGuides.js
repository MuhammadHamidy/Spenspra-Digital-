function normRole(role) {
  const r = String(role || '').toUpperCase();
  if (r.includes('ADMIN')) return 'ADMIN';
  if (r.includes('KEPALA')) return 'KEPALA_SEKOLAH';
  if (r.includes('PUSTAKAWAN')) return 'PUSTAKAWAN';
  if (r.includes('SISWA') || r.includes('STUDENT')) return 'SISWA';
  if (r.includes('WALI') || r.includes('GURU') || r.includes('BK') || r.includes('TATIB') || r.includes('PROKTOR')) {
    return 'GURU';
  }
  return r || 'USER';
}

const ROLE_GUIDES = {
  ADMIN: {
    roleLabel: 'Admin Sekolah',
    title: 'Panduan Peran Admin Sekolah',
    summary:
      'Anda mengelola data induk sekolah, hak akses, kalender pendidikan, serta memantau seluruh modul dari satu Admin Hub Terpadu.',
    workflows: [
      {
        title: 'Siapkan Data Master & Periode Aktif',
        text: 'Pastikan rombongan belajar, data siswa, guru/GTK, serta tahun ajaran & semester aktif sudah benar sebelum memulai operasional.',
      },
      {
        title: 'Atur Jabatan & Kalender Pendidikan',
        text: 'Tetapkan wali kelas, guru BK, pembina ekskul, guru piket, dan proktor di Struktur Jabatan. Verifikasi kalender pendidikan agar minggu efektif akurat.',
      },
      {
        title: 'Kelola Modul Terpadu',
        text: 'Gunakan sidebar kiri untuk membuka modul Kurikulum, Presensi, Kesiswaan, Ekstrakurikuler, maupun e-Rapor tanpa berpindah akun.',
      },
      {
        title: 'Pantau Audit & Kenaikan Kelas',
        text: 'Periksa Audit Log secara berkala dan jalankan fitur Kenaikan Kelas & Mutasi saat pergantian tahun ajaran.',
      },
    ],
    tips: [
      'Gunakan tombol Panduan di bagian atas modul terembed untuk memutar ulang tur halaman yang sedang dibuka.',
      'Semua perubahan data induk dan kalender langsung tersinkron ke Portal Guru dan Portal Siswa.',
    ],
  },
  KEPALA_SEKOLAH: {
    roleLabel: 'Kepala Sekolah',
    title: 'Panduan Peran Kepala Sekolah',
    summary:
      'Dashboard eksekutif menampilkan ringkasan kehadiran, perangkat ajar, kunjungan perpustakaan, hasil CBT, kesiswaan, dan antrean pengesahan dokumen.',
    workflows: [
      {
        title: 'Pantau Ringkasan & Tindak Lanjut',
        text: 'Pilih periode (Minggu ini, Bulan ini, Semester ini) untuk membaca metrik sekolah dan melihat dokumen yang menunggu tanda tangan pengesahan.',
      },
      {
        title: 'Tinjau Grafik & Kondisi Sekolah',
        text: 'Amati tren kehadiran siswa, kelengkapan perangkat ajar per mapel, kunjungan perpustakaan, dan capaian CBT per tingkat.',
      },
      {
        title: 'Unduh Laporan Berkala',
        text: 'Klik Unduh Laporan untuk membuat ringkasan PDF sesuai periode yang sedang dipilih.',
      },
    ],
    tips: [
      'Akses Kepala Sekolah bersifat supervisi (lihat saja), kecuali proses pengesahan/tanda tangan dokumen yang diajukan guru.',
      'Data konseling BK ditampilkan secara agregat non-individual demi menjaga privasi siswa.',
    ],
  },
  GURU: {
    roleLabel: 'Guru & Pendidik',
    title: 'Panduan Peran Guru & Pendidik',
    summary:
      'Portal Guru menyatukan akses mengajar, perangkat pembelajaran, presensi JP, e-Learning/CBT, e-Rapor, kesiswaan, dan layanan sesuai jabatan tambahan Anda.',
    workflows: [
      {
        title: 'Perangkat Ajar & Presensi JP',
        text: 'Unduh template resmi sekolah atau unggah perangkat ajar di modul Kurikulum, lalu catat kehadiran siswa serta jurnal mengajar tiap jam pelajaran.',
      },
      {
        title: 'e-Learning, UH, UTS & UAS',
        text: 'Kelola materi, tugas, serta ujian melalui menu e-Learning/CBT sesuai kanal yang tersedia (UH, UTS, UAS).',
      },
      {
        title: 'Input Nilai & e-Rapor',
        text: 'Masukkan nilai komponen, UTS, UAS, dan rekap wali kelas secara berkala sebelum masa pengesahan rapor.',
      },
      {
        title: 'Pembinaan Kesiswaan & Ekskul',
        text: 'Catat prestasi, pelanggaran, layanan BK, atau kelola jadwal latihan ekstrakurikuler sesuai tugas tambahan yang ditetapkan Admin.',
      },
    ],
    tips: [
      'Kartu jabatan tambahan (Wali Kelas, Proktor, Piket, BK, Pembina Ekskul) muncul otomatis bila ditetapkan oleh Admin Sekolah.',
      'Jadwal latihan ekstrakurikuler dan agenda sekolah langsung tampil di Kalender Pendidikan di bagian bawah portal.',
    ],
  },
  SISWA: {
    roleLabel: 'Peserta Didik',
    title: 'Panduan Peran Siswa',
    summary:
      'Portal Siswa adalah ruang belajar pribadi untuk mengakses materi, tugas, ujian CBT, jadwal pelajaran, kartu QR, nilai, prestasi, ekskul, dan layanan BK.',
    workflows: [
      {
        title: 'Ikuti Pembelajaran & Ujian',
        text: 'Buka kartu e-Learning untuk materi & tugas, serta kartu UH, UTS, atau UAS saat jadwal ujian berlangsung.',
      },
      {
        title: 'Cek Jadwal, QR & Nilai',
        text: 'Lihat jadwal pelajaran Senin–Sabtu, tampilkan Kartu Barcode QR untuk presensi/perpustakaan, dan pantau grafik perkembangan nilai terhadap KKM.',
      },
      {
        title: 'Pilih Ekstrakurikuler & Pantau Pengingat',
        text: 'Daftar ekskul pilihan di menu Ekstrakurikuler. Jadwal latihan rutin dan pengingat 7 hari ke depan otomatis muncul di Beranda dan Kalender.',
      },
      {
        title: 'Ajukan Prestasi & Konseling BK',
        text: 'Laporkan prestasi dengan bukti sertifikat untuk diverifikasi guru, atau gunakan Tanya AI BK / Booking Guru BK saat membutuhkan pendampingan.',
      },
    ],
    tips: [
      'Gunakan tombol "Hanya Ekskul Saya" di atas kalender agar jadwal latihan yang tampil lebih fokus.',
      'Jaga kerahasiaan akun SSO dan selalu klik Keluar Sesi setelah selesai di perangkat bersama.',
    ],
  },
  PUSTAKAWAN: {
    roleLabel: 'Pustakawan',
    title: 'Panduan Peran Pustakawan',
    summary:
      'Kelola koleksi buku, sirkulasi peminjaman, presensi kunjungan, berita slider, karya tulis siswa/guru, serta koreksi literasi dari modul e-Perpustakaan.',
    workflows: [
      {
        title: 'Buka Modul e-Perpustakaan',
        text: 'Gunakan pintasan e-Perpustakaan dari portal untuk masuk ke Panel Pustakawan.',
      },
      {
        title: 'Kelola Koleksi & Sirkulasi',
        text: 'Tambahkan bibliografi buku, layani peminjaman/pengembalian, dan pantau keterlambatan anggota.',
      },
      {
        title: 'Kurasi Karya & Berita',
        text: 'Unggah karya tulis/poster siswa maupun guru serta perbarui informasi slider beranda perpustakaan.',
      },
    ],
    tips: [
      'Panduan lengkap tiap menu perpustakaan juga akan muncul otomatis saat Anda membuka Panel Pustakawan.',
    ],
  },
};

export function resolveRoleGuide({ role }) {
  const key = normRole(role);
  return ROLE_GUIDES[key] || ROLE_GUIDES.GURU;
}

export function resolveTour({ pathname = '/', searchParamsString = '', role = 'USER' }) {
  const r = normRole(role);
  const path = String(pathname || '/').split('?')[0];
  const sp = new URLSearchParams(searchParamsString || '');
  const tab = String(sp.get('tab') || '').toLowerCase();

  // Do not interrupt login or embedded module host (iframe runs its own tour)
  if (path === '/login' || path.startsWith('/admin/modul') || path.startsWith('/docs')) {
    return null;
  }

  // ---- PORTAL SISWA ----
  if (path.startsWith('/siswa')) {
    if (tab === 'ekskul') {
      return {
        pageKey: 'siswa-ekskul',
        roleLabel: 'Siswa',
        steps: [
          {
            title: 'Ekstrakurikuler Saya',
            selectors: ['.page .card', '.page-header'],
            description: 'Pantau pengingat latihan 7 hari ke depan dan status keanggotaan ekskul yang sedang Anda ikuti.',
          },
          {
            title: 'Daftar Ekskul & Info Pelatih',
            selectors: ['.page .grid'],
            description: 'Pilih ekstrakurikuler yang sesuai minat Anda. Setiap kartu menampilkan pembina, pelatih (termasuk pelatih luar), kuota, dan jadwal rutin.',
          },
          {
            title: 'Terhubung ke Kalender',
            selectors: ['.portal-header-btn', '.navbar-trigger'],
            description: 'Begitu terdaftar, jadwal latihan otomatis masuk ke kalender Portal Siswa lengkap dengan pengingat.',
          },
        ],
      };
    }

    if (tab) {
      return {
        pageKey: `siswa-tab-${tab}`,
        roleLabel: 'Siswa',
        steps: [
          {
            title: `Halaman ${tab.toUpperCase()}`,
            selectors: ['.page-header', '.card'],
            description: 'Gunakan tombol Kembali di bagian atas untuk berpindah ke menu Portal Siswa lainnya.',
          },
          {
            title: 'Area Informasi & Aksi',
            selectors: ['.page .card', '.page .kv-panel'],
            description: 'Seluruh data pada halaman ini tersinkron langsung dari server sekolah sesuai akun SSO Anda.',
          },
          {
            title: 'Bantuan & Ulangi Tur',
            selectors: ['.portal-header-btn', '.navbar-trigger'],
            description: 'Klik profil di kanan atas untuk membuka Profil, Panduan Peran, atau mengulang tur halaman.',
          },
        ],
      };
    }

    return {
      pageKey: 'siswa-home',
      roleLabel: 'Siswa',
      steps: [
        {
          title: 'Selamat Datang di Portal Siswa',
          selectors: ['.hero-display'],
          description: 'Ini adalah ruang utama peserta didik SMPN 1 Prambon. Di sini tampil identitas kelas, NISN, dan semester aktif Anda.',
        },
        {
          title: 'Menu Layanan Belajar',
          selectors: ['.feature-grid'],
          items: [
            { label: 'e-Learning & CBT', text: 'Akses materi, tugas, UH, UTS, dan UAS.' },
            { label: 'Akademik & QR', text: 'Cek jadwal pelajaran, nilai, dan kartu barcode QR.' },
            { label: 'Kesiswaan', text: 'Lihat prestasi, pelanggaran, ekskul, dan layanan BK.' },
          ],
        },
        {
          title: 'Kalender & Pengingat Ekskul',
          selectors: ['#kalender'],
          description: 'Lihat agenda sekolah, jadwal ujian, hari libur, dan jadwal latihan ekskul Anda. Gunakan filter "Hanya Ekskul Saya" agar lebih ringkas.',
        },
        {
          title: 'Menu Profil & Panduan',
          selectors: ['.portal-header-btn', '.navbar-trigger'],
          description: 'Buka menu profil di kanan atas untuk mengatur akun, membaca Panduan Peran, mengulang tur ini, atau keluar sesi.',
        },
      ],
    };
  }

  // ---- PORTAL GURU ----
  if (path.startsWith('/guru')) {
    return {
      pageKey: tab ? `guru-tab-${tab}` : 'guru-home',
      roleLabel: 'Guru & Pendidik',
      steps: [
        {
          title: 'Ruang Kerja Pendidik',
          selectors: ['.hero-display', '.page-header'],
          description: 'Seluruh layanan mengajar, presensi, perangkat ajar, e-Rapor, dan tugas tambahan Anda tersedia dari portal ini.',
        },
        {
          title: 'Menu Utama & Jabatan Tambahan',
          selectors: ['.feature-grid', '.page .card'],
          items: [
            { label: 'Mengajar', text: 'Buka e-Learning, bank soal/ujian, dan jurnal presensi JP.' },
            { label: 'Administrasi', text: 'Kelola perangkat pembelajaran dan input nilai e-Rapor.' },
            { label: 'Tugas Tambahan', text: 'Akses menu Wali Kelas, Piket, BK, Ekskul, atau Proktor sesuai SK Admin.' },
          ],
        },
        {
          title: 'Kalender Pendidikan & Ekskul',
          selectors: ['#kalender'],
          description: 'Agenda sekolah, rapat dinas, ujian, dan jadwal latihan ekstrakurikuler tampil dalam satu kalender.',
        },
        {
          title: 'Profil & Ulangi Tur',
          selectors: ['.portal-header-btn', '.navbar-trigger'],
          description: 'Gunakan menu profil di kanan atas untuk membuka Panduan Peran atau mengulang tur halaman ini kapan saja.',
        },
      ],
    };
  }

  // ---- DASHBOARD KEPALA SEKOLAH ----
  if (path.startsWith('/kepsek')) {
    return {
      pageKey: 'kepsek-dashboard',
      roleLabel: 'Kepala Sekolah',
      steps: [
        {
          title: 'Dashboard Supervisi Kepala Sekolah',
          selectors: ['.page-header', 'header', 'h1'],
          description: 'Halaman ini menyajikan ringkasan kondisi sekolah dari data asli tanpa mengubah hak akses maupun data transaksi.',
        },
        {
          title: 'Filter Periode & Unduh PDF',
          selectors: ['.tabs', '.actions', 'button'],
          description: 'Pilih periode Minggu ini, Bulan ini, atau Semester ini, lalu klik Unduh Laporan untuk menyimpan PDF sesuai periode.',
        },
        {
          title: 'Tindak Lanjut & Kondisi Sekolah',
          selectors: ['.stats-grid', '.card'],
          description: 'Notifikasi kuning menandakan dokumen yang menunggu pengesahan/TTD Anda. Bagian grafik menampilkan kehadiran, perangkat, perpus, dan CBT.',
        },
        {
          title: 'Menu Profil & Panduan',
          selectors: ['.portal-header-btn', '.navbar-trigger'],
          description: 'Buka menu profil di kanan atas untuk kembali ke Panduan Peran atau memutar ulang tur dashboard.',
        },
      ],
    };
  }

  // ---- ADMIN UNIFIED HUB & SIDEBAR ----
  if (path === '/superadmin' || path === '/admin/hub' || path === '/admin' || (path === '/' && r === 'ADMIN')) {
    return {
      pageKey: `admin-${path}`,
      roleLabel: 'Admin Sekolah',
      steps: [
        {
          title: 'Navigasi Terpadu Admin',
          selectors: ['.app-sidebar'],
          items: [
            { label: 'Identitas & Akses SSO', text: 'Kelola data master, rombel, guru, siswa, jabatan, dan kalender.' },
            { label: 'e-Rapor & Kurikulum', text: 'Pantau perangkat ajar, jadwal piket, presensi, dan nilai rapor.' },
            { label: 'Kesiswaan, BK & Tatib', text: 'Kelola ketertiban, prestasi, ekskul, dan konseling.' },
          ],
        },
        {
          title: 'Bar Atas & Pencarian Cepat',
          selectors: ['.navbar-bar'],
          description: 'Gunakan tombol garis tiga untuk menyembunyikan/membuka sidebar agar ruang kerja modul lebih lega.',
        },
        {
          title: 'Ringkasan & Pintasan Modul',
          selectors: ['.stats-grid', '.feature-grid', '.card'],
          description: 'Pantau kondisi utama sekolah dan langsung masuk ke modul administrasi yang dibutuhkan.',
        },
        {
          title: 'Profil, Panduan & Keluar',
          selectors: ['.navbar-trigger'],
          description: 'Klik menu profil di kanan atas untuk mengulang tur halaman, melihat Panduan Peran, atau keluar sesi dengan aman.',
        },
      ],
    };
  }

  // ---- ADMIN KALENDER ----
  if (path.startsWith('/admin/kalender')) {
    return {
      pageKey: 'admin-kalender',
      roleLabel: 'Admin Sekolah',
      steps: [
        {
          title: 'Kalender Pendidikan & Verifikasi',
          selectors: ['.page-header', '.card'],
          description: 'Kelola agenda sekolah, hari libur, ujian, dan rapat. Semua agenda langsung muncul di Portal Guru dan Siswa.',
        },
        {
          title: 'Pengaturan Hari Efektif',
          selectors: ['.form', '.card'],
          description: 'Atur tanggal awal/akhir semester dan tanda "Mengurangi hari efektif" agar perhitungan minggu efektif perangkat ajar akurat.',
        },
        {
          title: 'Tambah & Edit Agenda',
          selectors: ['.tf-panel', '.navbar-trigger'],
          description: 'Klik tombol Tambah Kegiatan atau klik salah satu agenda di kalender untuk menyunting detail dan audiensnya.',
        },
      ],
    };
  }

  // ---- ADMIN JABATAN ----
  if (path.startsWith('/admin/jabatan')) {
    return {
      pageKey: 'admin-jabatan',
      roleLabel: 'Admin Sekolah',
      steps: [
        {
          title: 'Struktur Jabatan Sekolah',
          selectors: ['.page-header', '.card'],
          description: 'Tetapkan peran tambahan guru (Kepala Sekolah, Wali Kelas, Guru BK, Guru Piket, Pembina Ekskul, Proktor, Kurikulum).',
        },
        {
          title: 'Dampak Hak Akses Otomatis',
          selectors: ['.app-sidebar', '.card'],
          description: 'Begitu jabatan disimpan, menu khusus pada Portal Guru dan modul terkait akan langsung muncul sesuai penugasan.',
        },
      ],
    };
  }

  // ---- ADMIN MASTER DATA ----
  if (path.startsWith('/admin/master-data')) {
    return {
      pageKey: `admin-master-${tab || 'rombel'}`,
      roleLabel: 'Admin Sekolah',
      steps: [
        {
          title: 'Data Master Sekolah',
          selectors: ['.page-header', '.tabs'],
          description: 'Berpindah antar tab untuk mengelola Rombongan Belajar, Data Siswa, Guru/GTK, serta Tahun Ajaran & Semester aktif.',
        },
        {
          title: 'Tabel & Tombol Aksi',
          selectors: ['.toolbar', '.card'],
          description: 'Gunakan pencarian/filter untuk menemukan data dengan cepat. Pastikan NIP guru terisi agar tampil otomatis di perangkat ajar.',
        },
        {
          title: 'Sidebar & Profil',
          selectors: ['.app-sidebar', '.navbar-trigger'],
          description: 'Setelah data master rapi, lanjutkan ke Struktur Jabatan, Kalender Pendidikan, atau Kenaikan Kelas.',
        },
      ],
    };
  }

  // ---- FALLBACK UNTUK HALAMAN ADMIN / SSO LAIN ----
  return {
    pageKey: `page-${path}`,
    roleLabel: resolveRoleGuide({ role }).roleLabel,
    steps: [
      {
        title: 'Panduan Halaman',
        selectors: ['.page-header', '.hero-display', 'h1'],
        description: 'Gunakan halaman ini untuk mengelola data atau layanan sesuai peran Anda di SSO SMPN 1 Prambon.',
      },
      {
        title: 'Kontrol & Filter',
        selectors: ['.tabs', '.toolbar', '.stats-grid', '.card'],
        description: 'Manfaatkan tab, kotak pencarian, atau tombol aksi di area utama untuk menyelesaikan pekerjaan Anda.',
      },
      {
        title: 'Navigasi & Bantuan',
        selectors: ['.app-sidebar', '.portal-header-btn', '.navbar-trigger'],
        description: 'Klik menu profil di kanan atas untuk membuka Panduan Peran atau mengulang tur halaman ini.',
      },
    ],
  };
}
