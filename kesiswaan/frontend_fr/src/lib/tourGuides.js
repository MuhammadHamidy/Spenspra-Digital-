function normRole(role) {
  const r = String(role || '').toUpperCase();
  if (r.includes('ADMIN')) return 'ADMIN';
  if (r.includes('KEPALA')) return 'KEPALA_SEKOLAH';
  if (r.includes('SISWA') || r.includes('STUDENT')) return 'SISWA';
  if (r.includes('BK')) return 'GURU_BK';
  return 'GURU';
}

const ROLE_GUIDES = {
  ADMIN: {
    roleLabel: 'Admin Sekolah',
    title: 'Panduan Peran Admin di Kesiswaan & Kurikulum',
    summary:
      'Kelola penugasan perangkat ajar, template resmi sekolah, jadwal piket, ekstrakurikuler, ketertiban, prestasi, dan plotting BK.',
    workflows: [
      {
        title: 'Template & Monitoring Perangkat Ajar',
        text: 'Unggah template resmi di halaman Perangkat Pembelajaran, lalu atur penugasan serta pantau kelengkapan guru di Monitoring Penugasan.',
      },
      {
        title: 'Jadwal Mapel & Piket',
        text: 'Susun jadwal mata pelajaran serta guru piket agar halaman Presensi & Jurnal JP langsung terisi otomatis.',
      },
      {
        title: 'Ekstrakurikuler & Kalender Latihan',
        text: 'Tambahkan ekskul dengan pelatih SSO atau pelatih luar (input manual), atur hari latihan rutin, dan kelola jadwal khusus di tab Kalender Latihan.',
      },
      {
        title: 'Ketertiban, Prestasi & Plotting BK',
        text: 'Atur katalog poin pelanggaran, verifikasi prestasi siswa, dan tetapkan guru BK pembina untuk setiap rombel.',
      },
    ],
    tips: [
      'Saat membuka modul dari Admin Hub, klik tombol Panduan di header modul untuk mengulang tur halaman yang sedang tampil.',
    ],
  },
  KEPALA_SEKOLAH: {
    roleLabel: 'Kepala Sekolah',
    title: 'Panduan Supervisi Kesiswaan & Kurikulum',
    summary:
      'Pantau ketercapaian perangkat ajar, kehadiran kelas, prestasi, dan ketertiban sekolah secara baca-saja (read-only) serta sahkan dokumen guru.',
    workflows: [
      {
        title: 'Monitoring Perangkat Ajar',
        text: 'Lihat progres tiap guru dan mapel pada halaman Monitoring Penugasan tanpa mengubah tenggat atau penugasan.',
      },
      {
        title: 'Pantau Presensi & Ketertiban',
        text: 'Tinjau rekap kehadiran harian, jurnal mengajar, dan laporan prestasi atau pelanggaran siswa.',
      },
    ],
    tips: [
      'Detail catatan internal konseling BK tetap terjaga kerahasiaannya dan tidak ditampilkan ke luar tim BK.',
    ],
  },
  GURU_BK: {
    roleLabel: 'Guru BK',
    title: 'Panduan Peran Guru BK',
    summary:
      'Kelola plotting rombel binaan, jadwalkan sesi konseling tatap muka, tinjau eskalasi darurat AI BK, dan tulis resume ganda (privat & publik).',
    workflows: [
      {
        title: 'Tinjau Booking & Prioritas Krisis',
        text: 'Cek permintaan jadwal konseling dan daftar percakapan yang ditandai perlu pendampingan segera.',
      },
      {
        title: 'Catat Resume Dual Privacy',
        text: 'Pisahkan catatan internal BK dari ringkasan/feedback resmi yang dapat dilihat siswa di Portal Siswa.',
      },
    ],
    tips: [
      'Gunakan tombol Ulangi Tur Halaman di menu profil bila ingin meninjau ulang letak kontrol pada Panel BK.',
    ],
  },
  GURU: {
    roleLabel: 'Guru & Pembina',
    title: 'Panduan Peran Guru di Kesiswaan & Kurikulum',
    summary:
      'Lengkapi perangkat pembelajaran, isi presensi dan jurnal mengajar per JP, catat ketertiban/prestasi, dan kelola ekstrakurikuler binaan.',
    workflows: [
      {
        title: 'Perangkat Pembelajaran',
        text: 'Unduh template resmi sekolah dari tab Template Resmi, isi di Word/Excel, lalu unggah kembali hasilnya.',
      },
      {
        title: 'Presensi JP & Jurnal Mengajar',
        text: 'Pilih sesi dari sidebar kiri, isi materi & referensi CP/TP, tandai kehadiran siswa, lalu tekan Simpan Presensi & Jurnal.',
      },
      {
        title: 'Ketertiban, Prestasi & Ekskul',
        text: 'Laporkan pelanggaran/prestasi siswa atau setujui pendaftar ekskul dan atur jadwal latihan khusus bila Anda pembina.',
      },
    ],
    tips: [
      'Aktifkan Mode Guru Piket saat menggantikan guru yang berhalangan mengajar.',
    ],
  },
  SISWA: {
    roleLabel: 'Peserta Didik',
    title: 'Panduan Peran Siswa',
    summary:
      'Gunakan modul ini untuk mengajukan konseling BK (Tanya AI BK / Booking Guru BK) dan memantau catatan pembinaan atau prestasi.',
    workflows: [
      {
        title: 'Konseling Aman & Rahasia',
        text: 'Pilih topik konsultasi lalu mulai obrolan dengan AI BK untuk arahan awal atau buat janji bertemu Guru BK rombelmu.',
      },
      {
        title: 'Pantau Resume & Ekskul',
        text: 'Lihat feedback resmi Guru BK dan kelola keanggotaan ekstrakurikuler langsung dari Portal Siswa.',
      },
    ],
    tips: [
      'Jika mengalami situasi darurat atau perundungan, segera hubungi Guru BK atau Wali Kelas.',
    ],
  },
};

export function resolveRoleGuide({ role }) {
  const key = normRole(role);
  return ROLE_GUIDES[key] || ROLE_GUIDES.GURU;
}

export function resolveTour({ pathname = '/', role = 'USER' }) {
  const r = normRole(role);
  const path = String(pathname || '/').split('?')[0];

  if (path.startsWith('/sso/callback')) return null;

  if (path.startsWith('/ekskul')) {
    return {
      pageKey: 'ekskul',
      roleLabel: resolveRoleGuide({ role: r }).roleLabel,
      steps: [
        {
          title: 'Manajemen Ekstrakurikuler',
          selectors: ['.page-header', '.card'],
          description: 'Kelola daftar ekstrakurikuler, jadwal latihan, persetujuan pendaftar, dan kalender kegiatan ekskul.',
        },
        {
          title: 'Pindah Tab Ekskul, Kalender & Anggota',
          selectors: ['.tabs'],
          items: [
            { label: 'Daftar Ekskul', text: 'Tambah atau sunting ekskul, pembina, pelatih luar/SSO, dan jadwal rutin.' },
            { label: 'Kalender Latihan', text: 'Tambah sesi khusus atau liburkan tanggal tertentu agar siswa langsung tahu.' },
            { label: 'Anggota & Pendaftar', text: 'Setujui pendaftaran siswa atau daftarkan siswa secara langsung.' },
          ],
        },
        {
          title: 'Pelatih Luar & Jadwal Rutin',
          selectors: ['#ek-pelatih-nama', '.form'],
          description: 'Pilih "Input Manual / Pelatih Luar" jika pelatih bukan akun SSO. Atur hari & jam latihan agar otomatis masuk ke Kalender Siswa.',
        },
        {
          title: 'Statistik Ekskul',
          selectors: ['.stats-grid'],
          description: 'Pantau total ekstrakurikuler, anggota terdaftar, dan jumlah pendaftar yang menunggu persetujuan.',
        },
      ],
    };
  }

  if (path.startsWith('/kurikulum/perangkat')) {
    return {
      pageKey: `kurikulum-perangkat-${r}`,
      roleLabel: resolveRoleGuide({ role: r }).roleLabel,
      steps: [
        {
          title: 'Perangkat Pembelajaran',
          selectors: ['.page-header', '.card'],
          description: r === 'ADMIN'
            ? 'Kelola template resmi sekolah dan pantau folder perangkat pembelajaran seluruh guru.'
            : 'Unduh template resmi sekolah, lengkapi dokumen ajar Anda, dan unggah hasilnya ke folder pribadi.',
        },
        {
          title: 'Navigasi Tab Dokumen',
          selectors: ['.tabs'],
          description: 'Gunakan tab untuk berpindah antara daftar folder, template resmi sekolah, dan pengelolaan berkas.',
        },
        {
          title: 'Aksi Utama & Unggah',
          selectors: ['.stats-grid', '.card'],
          description: 'Klik Unduh Template untuk mengambil format Word/Excel sekolah, lalu gunakan Unggah Hasil untuk menyetorkan dokumen.',
        },
      ],
    };
  }

  if (path.startsWith('/kurikulum/monitoring')) {
    return {
      pageKey: `kurikulum-monitoring-${r}`,
      roleLabel: resolveRoleGuide({ role: r }).roleLabel,
      steps: [
        {
          title: 'Monitoring Penugasan Perangkat',
          selectors: ['.page-header', '.card'],
          description: r === 'ADMIN'
            ? 'Buat penugasan perangkat ajar, tentukan dokumen wajib serta tenggat waktu, dan pantau progres tiap guru.'
            : 'Pantau kelengkapan pengumpulan perangkat ajar per guru, mapel, dan status tenggat.',
        },
        {
          title: 'Ringkasan Progres',
          selectors: ['.stats-grid', '.toolbar'],
          description: 'Filter berdasarkan tahun ajaran, semester, atau penugasan aktif untuk melihat dokumen yang sudah selesai, masih draf, atau terlambat.',
        },
        {
          title: 'Checklist & Tindakan',
          selectors: ['table', '.card'],
          description: 'Status warna memudahkan Anda membedakan dokumen selesai, masih draf, belum dibuat, dan terlambat.',
        },
      ],
    };
  }

  if (path.startsWith('/presensi/jurnal')) {
    return {
      pageKey: 'presensi-jurnal',
      roleLabel: resolveRoleGuide({ role: r }).roleLabel,
      steps: [
        {
          title: 'Presensi JP & Jurnal Mengajar',
          selectors: ['.page-header', 'h1'],
          description: 'Catat kehadiran siswa per jam pelajaran sekaligus jurnal materi mengajar dan referensi CP/TP.',
        },
        {
          title: 'Tanggal & Mode Guru Piket',
          selectors: ['.toolbar', '.card'],
          description: 'Pilih tanggal pertemuan dan aktifkan Mode Guru Piket bila Anda menggantikan kelas guru lain.',
        },
        {
          title: 'Daftar Sesi & Panel Pertemuan',
          selectors: ['.grid', 'table', '.card'],
          description: 'Pilih sesi mengajar di sidebar kiri, isi materi pokok, tandai status hadir siswa, lalu simpan di tombol bawah.',
        },
      ],
    };
  }

  if (path.startsWith('/ketertiban') || path.startsWith('/pelanggaran') || path.startsWith('/tatib')) {
    return {
      pageKey: 'ketertiban',
      roleLabel: resolveRoleGuide({ role: r }).roleLabel,
      steps: [
        {
          title: 'Ketertiban & Poin Pelanggaran',
          selectors: ['.page-header', '.card'],
          description: 'Catat pelanggaran tata tertib, pantau akumulasi poin pembinaan siswa, dan kelola katalog kategori pelanggaran.',
        },
        {
          title: 'Tab Pelanggaran & Katalog',
          selectors: ['.tabs', '.stats-grid'],
          description: 'Gunakan tab untuk beralih antara catatan pelanggaran harian dan daftar kategori beserta bobot poinnya.',
        },
        {
          title: 'Filter & Riwayat',
          selectors: ['.toolbar', 'table', '.card'],
          description: 'Cari berdasarkan kelas, nama siswa, atau tingkat pelanggaran (Ringan, Sedang, Berat).',
        },
      ],
    };
  }

  if (path.startsWith('/prestasi')) {
    return {
      pageKey: 'prestasi',
      roleLabel: resolveRoleGuide({ role: r }).roleLabel,
      steps: [
        {
          title: 'Prestasi Siswa',
          selectors: ['.page-header', '.card'],
          description: 'Kelola pencatatan prestasi akademik maupun non-akademik, verifikasi ajuan siswa, dan arsipkan bukti sertifikat.',
        },
        {
          title: 'Statistik & Verifikasi',
          selectors: ['.stats-grid', '.tabs', 'table'],
          description: 'Tinjau ajuan yang menunggu persetujuan dan klik Setujui atau Tolak setelah memeriksa sertifikat.',
        },
      ],
    };
  }

  if (path.startsWith('/bk/konseling')) {
    return {
      pageKey: 'bk-konseling',
      roleLabel: resolveRoleGuide({ role: r }).roleLabel,
      steps: [
        {
          title: 'Ruang Konseling BK',
          selectors: ['.page-header', '.card'],
          description: 'Pilih mode Tanya AI BK untuk diskusi awal yang aman, atau Booking Guru BK untuk menjadwalkan sesi tatap muka.',
        },
        {
          title: 'Privasi Terjaga',
          selectors: ['.tabs', '.card'],
          description: 'Percakapan dan catatan konseling hanya dapat diakses sesuai hak privasi tim BK sekolah.',
        },
      ],
    };
  }

  if (path.startsWith('/bk/panel')) {
    return {
      pageKey: 'bk-panel',
      roleLabel: resolveRoleGuide({ role: r }).roleLabel,
      steps: [
        {
          title: 'Panel Guru BK',
          selectors: ['.page-header', '.card'],
          description: 'Kelola plotting rombel binaan, jadwal booking konseling siswa, eskalasi prioritas, dan catatan resume sesi.',
        },
        {
          title: 'Dual Privacy Catatan',
          selectors: ['.tabs', '.stats-grid'],
          description: 'Pisahkan catatan internal rahasia dari ringkasan resmi yang tampil pada Portal Siswa.',
        },
      ],
    };
  }

  return {
    pageKey: `kesiswaan-${path}`,
    roleLabel: resolveRoleGuide({ role: r }).roleLabel,
    steps: [
      {
        title: 'Layanan Kesiswaan & Kurikulum',
        selectors: ['.page-header', 'h1'],
        description: 'Gunakan halaman ini untuk menyelesaikan pengelolaan kesiswaan, presensi, atau kurikulum sesuai peran Anda.',
      },
      {
        title: 'Filter & Daftar Data',
        selectors: ['.tabs', '.stats-grid', '.toolbar', '.card'],
        description: 'Manfaatkan tab, kotak pencarian, dan tombol aksi untuk melihat atau memperbarui data.',
      },
    ],
  };
}
