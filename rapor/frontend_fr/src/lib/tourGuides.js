function normRole(role) {
  const r = String(role || '').toUpperCase();
  if (r.includes('ADMIN')) return 'ADMIN';
  if (r.includes('KEPALA')) return 'KEPALA_SEKOLAH';
  if (r.includes('WALI')) return 'WALI_KELAS';
  if (r.includes('SISWA') || r.includes('STUDENT')) return 'SISWA';
  return 'GURU';
}

const ROLE_GUIDES = {
  ADMIN: {
    roleLabel: 'Admin e-Rapor',
    title: 'Panduan Peran Admin e-Rapor',
    summary:
      'Atur data guru pengampu, mata pelajaran, jadwal, monitoring kelengkapan nilai, rekap rapor, dan pencadangan data.',
    workflows: [
      {
        title: 'Data Master & Pemetaan Jadwal',
        text: 'Pastikan data mata pelajaran, penetapan wali kelas, dan pengampu mapel sudah lengkap di menu Data Master.',
      },
      {
        title: 'Monitoring & Rekap Nilai',
        text: 'Pantau progres pengisian nilai komponen, UTS, UAS, dan TKA dari setiap guru sebelum cetak rapor.',
      },
      {
        title: 'Backup & Restore Data',
        text: 'Lakukan pencadangan rutin sebelum dan sesudah periode pembagian rapor.',
      },
    ],
    tips: [
      'Status tur halaman tidak akan terhapus saat logout sehingga pengguna lama tidak terganggu oleh tur otomatis lagi.',
    ],
  },
  KEPALA_SEKOLAH: {
    roleLabel: 'Kepala Sekolah',
    title: 'Panduan Supervisi e-Rapor',
    summary:
      'Tinjau progres pengisian nilai seluruh mata pelajaran, kelengkapan rekap wali kelas, dan kesiapan pengesahan rapor.',
    workflows: [
      {
        title: 'Monitoring & Pengesahan',
        text: 'Gunakan menu Monitoring untuk memeriksa ketercapaian penilaian tiap kelas sebelum memberikan pengesahan.',
      },
      {
        title: 'Rekapitulasi Nilai',
        text: 'Lihat rata-rata dan distribusi capaian siswa secara menyeluruh per semester.',
      },
    ],
    tips: [
      'Akses Kepala Sekolah difokuskan pada pemantauan dan pengesahan rapor.',
    ],
  },
  WALI_KELAS: {
    roleLabel: 'Wali Kelas',
    title: 'Panduan Peran Wali Kelas',
    summary:
      'Rekap nilai seluruh mata pelajaran kelas binaan, periksa kehadiran, lengkapi catatan wali kelas, dan siapkan cetak rapor.',
    workflows: [
      {
        title: 'Cek Kelengkapan Nilai Mapel',
        text: 'Buka menu Wali Kelas untuk melihat mapel mana yang sudah lengkap atau masih menunggu input guru.',
      },
      {
        title: 'Sinkronkan Kehadiran & Catatan',
        text: 'Pastikan rekap sakit, izin, dan alpha siswa sudah sesuai sebelum menerbitkan rapor.',
      },
    ],
    tips: [
      'Koordinasikan segera dengan guru mapel terkait bila ada komponen nilai yang masih kosong.',
    ],
  },
  GURU: {
    roleLabel: 'Guru Pengampu',
    title: 'Panduan Peran Guru di e-Rapor',
    summary:
      'Input nilai komponen, UTS, UAS, dan TKA untuk kelas yang Anda ampu, lalu pastikan seluruh deskripsi capaian terisi rapi.',
    workflows: [
      {
        title: 'Pilih Kelas & Mata Pelajaran',
        text: 'Buka menu Penilaian (Komponen, USTS, UAS, atau TKA) lalu pilih rombel yang sesuai penugasan Anda.',
      },
      {
        title: 'Simpan Draf & Finalisasi',
        text: 'Simpan nilai secara berkala agar tidak hilang, lalu periksa kembali rata-rata dan ketuntasan KKM sebelum finalisasi.',
      },
    ],
    tips: [
      'Draf nilai di peramban tetap dipertahankan saat Anda keluar sesi.',
    ],
  },
  SISWA: {
    roleLabel: 'Peserta Didik',
    title: 'Panduan Siswa di e-Rapor',
    summary:
      'Lihat ringkasan nilai dan perkembangan belajar semester aktif yang sudah diterbitkan oleh sekolah.',
    workflows: [
      {
        title: 'Pantau Rekap Nilai',
        text: 'Gunakan Portal Siswa di SSO untuk melihat rekap nilai lengkap beserta grafik performa terhadap KKM.',
      },
    ],
    tips: [
      'Hubungi wali kelas jika terdapat data identitas atau nilai yang perlu dikonfirmasi.',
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

  if (path.startsWith('/penilaian/')) {
    return {
      pageKey: `rapor-${path}`,
      roleLabel: resolveRoleGuide({ role: r }).roleLabel,
      steps: [
        {
          title: 'Input Penilaian e-Rapor',
          selectors: ['.page-header', 'h1'],
          description: 'Pilih mata pelajaran, kelas, dan periode semester untuk mulai memasukkan atau meninjau nilai siswa.',
        },
        {
          title: 'Navigasi Sidebar Penilaian',
          selectors: ['.app-sidebar'],
          description: 'Berpindah cepat antara Nilai Komponen, USTS/PTS, UAS/ASAS, TKA, dan rekap Wali Kelas dari sidebar kiri.',
        },
        {
          title: 'Tabel Nilai & Simpan',
          selectors: ['.toolbar', 'table', '.card'],
          description: 'Isi nilai sesuai kolom yang tersedia dan pastikan Anda menekan tombol Simpan setelah selesai mengedit.',
        },
      ],
    };
  }

  if (path.startsWith('/wali-kelas')) {
    return {
      pageKey: 'rapor-walas',
      roleLabel: resolveRoleGuide({ role: r }).roleLabel,
      steps: [
        {
          title: 'Dashboard Wali Kelas',
          selectors: ['.page-header', 'h1'],
          description: 'Pantau kelengkapan nilai seluruh mata pelajaran di kelas binaan Anda serta kehadiran siswa.',
        },
        {
          title: 'Rekap & Cetak Rapor',
          selectors: ['.stats-grid', '.tabs', 'table', '.card'],
          description: 'Periksa catatan wali kelas dan sinkronisasi data sebelum menerbitkan atau mencetak rapor.',
        },
      ],
    };
  }

  return {
    pageKey: `rapor-${path}-${r}`,
    roleLabel: resolveRoleGuide({ role: r }).roleLabel,
    steps: [
      {
        title: 'Navigasi e-Rapor Spenspra',
        selectors: ['.app-sidebar'],
        description: 'Gunakan sidebar kiri untuk berpindah antar menu penilaian, presensi, kurikulum, dan laporan sesuai peran Anda.',
      },
      {
        title: 'Ringkasan & Area Kerja',
        selectors: ['.page-header', '.stats-grid', '.card'],
        description: 'Pantau progres pengisian nilai, statistik kelas, atau kelola data rapor dari area utama ini.',
      },
      {
        title: 'Menu Profil & Ulangi Tur',
        selectors: ['.navbar-trigger'],
        description: 'Klik profil di kanan atas untuk memperbarui profil, membuka Panduan Peran, atau mengulang tur halaman.',
      },
    ],
  };
}
