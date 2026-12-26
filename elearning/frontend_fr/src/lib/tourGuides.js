function normRole(role) {
  const r = String(role || '').toUpperCase();
  if (r.includes('ADMIN')) return 'ADMIN';
  if (r.includes('PROKTOR')) return 'PROKTOR';
  if (r.includes('SISWA') || r.includes('STUDENT')) return 'SISWA';
  return 'GURU';
}

const ROLE_GUIDES = {
  SISWA: {
    roleLabel: 'Peserta Didik',
    title: 'Panduan Peran Siswa di e-Learning & CBT',
    summary:
      'Dapatkan materi pelajaran, kumpulkan tugas, dan ikuti Ulangan Harian (UH), UTS, maupun UAS berbasis komputer sesuai jadwal guru.',
    workflows: [
      {
        title: 'Pelajari Materi & Kerjakan Tugas',
        text: 'Buka menu e-Learning untuk mengunduh materi kelas dan mengunggah jawaban tugas sebelum tenggat waktu.',
      },
      {
        title: 'Ikuti Ujian CBT Sesuai Kanal',
        text: 'Pilih menu UH, UTS, atau UAS yang sedang berlangsung, periksa identitas peserta, lalu mulai ujian.',
      },
      {
        title: 'Periksa Status Pengerjaan',
        text: 'Setelah selesai, pastikan semua jawaban tersimpan dan klik Selesai Ujian untuk mengirim hasil.',
      },
    ],
    tips: [
      'Saat ujian berlangsung, mode layar penuh aktif dan tur panduan otomatis dinonaktifkan agar tidak mengganggu.',
    ],
  },
  GURU: {
    roleLabel: 'Guru Pengampu',
    title: 'Panduan Peran Guru di e-Learning & CBT',
    summary:
      'Susun bank soal, bagikan materi dan tugas kelas, jadwalkan ujian (UH/UTS/UAS), serta pantau progres pengerjaan siswa.',
    workflows: [
      {
        title: 'Materi & Tugas Kelas',
        text: 'Unggah materi ajar dan buat penugasan lengkap dengan tenggat pengumpulan serta penilaian.',
      },
      {
        title: 'Kelola Bank Soal & Ujian',
        text: 'Buat soal pilihan ganda/esai di Bank Soal, lalu terbitkan ujian sesuai kanal UH, UTS, atau UAS.',
      },
      {
        title: 'Monitoring & Koreksi',
        text: 'Pantau peserta ujian secara langsung, reset sesi bila siswa terkendala jaringan, dan koreksi jawaban esai.',
      },
    ],
    tips: [
      'Gunakan sidebar kiri untuk berpindah antara Materi, Tugas, Bank Soal, Ujian, dan Monitoring.',
    ],
  },
  PROKTOR: {
    roleLabel: 'Guru Proktor',
    title: 'Panduan Peran Proktor Ujian',
    summary:
      'Awasi jalannya ujian sekolah (UTS/UAS/TKA), kelola sesi peserta, dan bantu penanganan kendala teknis secara real-time.',
    workflows: [
      {
        title: 'Pantau Ruang & Status Peserta',
        text: 'Cek siapa saja yang sudah login, sedang mengerjakan, atau sudah mengumpulkan ujian.',
      },
      {
        title: 'Tangani Reset & Token Ujian',
        text: 'Lakukan reset login peserta jika perangkat siswa bermasalah sesuai prosedur pengawas.',
      },
    ],
    tips: [
      'Pastikan token ujian hanya dibagikan saat sesi benar-benar dimulai.',
    ],
  },
  ADMIN: {
    roleLabel: 'Admin e-Learning',
    title: 'Panduan Peran Admin e-Learning',
    summary:
      'Kelola backup, sinkronisasi kelas/pengguna, serta pengaturan kanal ujian e-Learning dan CBT.',
    workflows: [
      {
        title: 'Backup & Pengaturan Sistem',
        text: 'Lakukan pencadangan berkala sebelum pelaksanaan ujian tengah/akhir semester.',
      },
    ],
    tips: [
      'Gunakan menu profil kanan atas untuk memutar ulang tur halaman kapan saja.',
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
  const channel = String(sp.get('channel') || '').toUpperCase();

  // Never show tour while running a live CBT exam or on login/callback
  if (
    path === '/login' ||
    path.startsWith('/sso/callback') ||
    (path.includes('/ujian/') && path.includes('/run'))
  ) {
    return null;
  }

  if (path.startsWith('/ujian')) {
    return {
      pageKey: `siswa-ujian-${channel || 'all'}`,
      roleLabel: 'Siswa',
      steps: [
        {
          title: channel ? `Kanal Ujian ${channel}` : 'Daftar Ujian CBT',
          selectors: ['.page-header', 'header', 'h1'],
          description: 'Lihat jadwal ujian yang tersedia untuk kelas Anda, status pengerjaan, serta waktu mulai/selesai.',
        },
        {
          title: 'Mulai atau Lanjutkan Ujian',
          selectors: ['.card', '.feature-grid', '.grid'],
          description: 'Klik tombol Mulai saat jadwal sudah dibuka. Saat mengerjakan, panduan tidak akan muncul agar Anda fokus.',
        },
        {
          title: 'Menu Profil & Bantuan',
          selectors: ['.navbar-trigger'],
          description: 'Gunakan menu profil kanan atas untuk kembali ke Portal Siswa atau memutar ulang panduan ini.',
        },
      ],
    };
  }

  if (path.startsWith('/guru/ujian')) {
    return {
      pageKey: `guru-ujian-${channel || 'all'}`,
      roleLabel: resolveRoleGuide({ role: r }).roleLabel,
      steps: [
        {
          title: 'Manajemen Ujian CBT',
          selectors: ['.page-header', 'h1'],
          description: 'Buat, jadwalkan, aktifkan token, dan pantau pelaksanaan ujian sesuai kanal yang dipilih.',
        },
        {
          title: 'Navigasi Sidebar',
          selectors: ['.app-sidebar'],
          description: 'Gunakan sidebar untuk berpindah cepat antara daftar ujian, bank soal, dan monitoring peserta.',
        },
        {
          title: 'Daftar & Filter Ujian',
          selectors: ['.tabs', '.toolbar', '.stats-grid', '.card'],
          description: 'Saring ujian berdasarkan status, kelas, atau mata pelajaran untuk melakukan pengelolaan.',
        },
      ],
    };
  }

  return {
    pageKey: `elearning-${path}-${r}`,
    roleLabel: resolveRoleGuide({ role: r }).roleLabel,
    steps: [
      {
        title: 'Navigasi e-Learning Spenspra',
        selectors: ['.app-sidebar'],
        description: 'Gunakan sidebar kiri untuk mengakses menu materi, tugas, ujian, maupun monitoring sesuai peran Anda.',
      },
      {
        title: 'Area Kerja Utama',
        selectors: ['.page-header', '.stats-grid', '.card'],
        description: 'Pantau ringkasan kelas, daftar materi/tugas, atau jadwal ujian aktif dari area ini.',
      },
      {
        title: 'Menu Profil & Ulangi Tur',
        selectors: ['.navbar-trigger'],
        description: 'Klik profil di kanan atas untuk membuka Panduan Peran, kembali ke portal utama, atau mengulang tur halaman.',
      },
    ],
  };
}
