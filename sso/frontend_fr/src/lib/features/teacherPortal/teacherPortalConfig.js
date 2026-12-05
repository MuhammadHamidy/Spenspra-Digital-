export const TEACHER_PORTAL_TABS = [
  {
    key: 'beranda',
    label: 'Beranda Hari Ini',
    shortLabel: 'Beranda',
    description: 'Jadwal mengajar hari ini, notifikasi in-app, serta pintasan cepat kerja harian guru.',
  },
  {
    key: 'kalender',
    label: 'Kalender Pendidikan',
    shortLabel: 'Kalender',
    description: 'Agenda kegiatan sekolah, jadwal rapat guru, jadwal ujian, dan hari libur resmi.',
  },
  {
    key: 'perangkat',
    label: 'Perangkat Pembelajaran',
    shortLabel: 'Perangkat Ajar',
    description: 'Folder mapel berisi RPP, RPE, Modul Ajar, CP, TP, ATP, dan sinkronisasi bobot nilai.',
  },
  {
    key: 'presensi',
    label: 'Presensi & Jurnal Piket',
    shortLabel: 'Presensi',
    description: 'Buka sesi presensi per jam pelajaran berbasis modul ajar & mode Guru Piket harian.',
  },
  {
    key: 'rapor',
    label: 'e-Rapor & Penilaian',
    shortLabel: 'e-Rapor',
    description: 'Input nilai komponen semester dengan drawer referensi RPP & buku induk Wali Kelas.',
  },
  {
    key: 'cbt',
    label: 'Spenspra Belajar & CBT',
    shortLabel: 'LMS & CBT',
    description: 'Kelola materi, tugas, Ulangan Harian (UH), UTS, serta panel Proktor UAS & TKA.',
  },
  {
    key: 'jabatan',
    label: 'Ruang Jabatan Khusus',
    shortLabel: 'Jabatan',
    description: 'Panel kontekstual sesuai plotting tugas: Guru BK, Tim Tata Tertib, Proktor, & Admin.',
  },
  {
    key: 'karya',
    label: 'Karya Tulis & Kurasi',
    shortLabel: 'Karya Tulis',
    description: 'Unggah karya tulis guru serta kurasi karya siswa sebelum terbit ke e-Perpus & Kepsek.',
  },
];

export const VALID_TEACHER_TABS = new Set(TEACHER_PORTAL_TABS.map((t) => t.key));

/**
 * Menghasilkan daftar tab Portal Khusus Guru lengkap dengan badge kontekstual sesuai kemampuan/penugasan.
 */
export function buildTeacherNavTabs(capabilities = {}) {
  return TEACHER_PORTAL_TABS.map((tab) => {
    let badge = '';
    if (tab.key === 'rapor' && capabilities.isWaliKelas) {
      badge = 'Walas';
    } else if (tab.key === 'cbt' && capabilities.isProctor) {
      badge = 'Proktor';
    } else if (tab.key === 'jabatan') {
      const roles = [];
      if (capabilities.isGuruBK) roles.push('BK');
      if (capabilities.isGuruTatib) roles.push('Tatib');
      if (capabilities.isProctor) roles.push('Proktor');
      if (capabilities.isUnifiedAdmin) roles.push('Admin');
      if (capabilities.isKepalaSekolah) roles.push('Kepsek');
      badge = roles.join(' · ');
    }
    return { ...tab, badge };
  });
}
