/**
 * Pemetaan kategori tunggal (Bagian 12.2 DESIGN_SYSTEM.md).
 * Satu kategori = satu warna di badge, ikon, aksen, dan latar kartu.
 */
export const CATEGORY_TONE_MAP = {
  // Akademik -> --primary
  akademik: 'primary',
  beranda: 'primary',
  profil: 'primary',
  belajar: 'primary',
  belajar_cbt: 'primary',
  elearning: 'primary',
  identitas: 'primary',
  sso: 'primary',
  sso_identity: 'primary',
  kurikulum: 'primary',
  kurikulum_presensi: 'primary',
  perangkat: 'primary',
  umum: 'primary',
  kesiswaan: 'primary',
  kesiswaan_bk: 'primary',
  ujian: 'primary',
  cbt_proktor: 'primary',
  guru: 'primary',
  admin: 'primary',
  akun: 'primary',
  ekskul: 'primary',
  primary: 'primary',

  // Data -> --info
  data: 'info',
  siswa: 'info',
  rombel: 'info',
  jadwal: 'info',
  rapor: 'info',
  erapor: 'info',
  akademik_rapor: 'info',
  laporan: 'info',
  nilai: 'info',
  rekap_nilai: 'info',
  kartu_qr: 'info',
  info: 'info',

  // Layanan / Aman -> --success
  layanan: 'success',
  perpustakaan: 'success',
  perpus: 'success',
  perpus_literasi: 'success',
  barcode: 'success',
  aktif: 'success',
  berhasil: 'success',
  prestasi: 'success',
  success: 'success',

  // Perhatian -> --warning
  perhatian: 'warning',
  presensi: 'warning',
  kehadiran: 'warning',
  menunggu: 'warning',
  tenggat: 'warning',
  peringatan: 'warning',
  pelanggaran: 'warning',
  ketertiban: 'warning',
  konseling: 'warning',
  bk: 'warning',
  kalender: 'warning',
  libur: 'warning',
  warning: 'warning',

  // Status bahaya/error
  danger: 'danger',
  bahaya: 'danger',
  gagal: 'danger',
  error: 'danger',
};

export const STEP_TONE_SEQUENCE = ['primary', 'info', 'success', 'warning', 'primary'];

export function getCategoryTone(key, fallback = 'primary') {
  if (!key) return fallback;
  const normalized = String(key).trim().toLowerCase().replace(/[\s-]+/g, '_');
  return CATEGORY_TONE_MAP[normalized] || fallback;
}

export function getToneClass(toneOrCategory, fallback = 'primary') {
  const tone = getCategoryTone(toneOrCategory, fallback);
  return `tone-${tone}`;
}

export function getBadgeToneClass(toneOrCategory, fallback = 'primary') {
  const tone = getCategoryTone(toneOrCategory, fallback);
  return `badge-${tone}`;
}
