export function getRole(user) {
  return String(user?.roleName || user?.role || user?.role_id || '').toUpperCase();
}

export function isAdminRole(role) {
  const r = String(role || '').toUpperCase();
  return [
    'SUPER_ADMIN',
    'ADMIN',
    'ADMIN_RAPOR',
    'ADMIN_ABSENSI',
    'ADMIN_PROKTOR',
    'ADMIN_PERPUS',
    'PUSTAKAWAN',
  ].includes(r);
}

export function isUnifiedAdminUser(user, access = null) {
  const role = getRole(user);
  if (role === 'SUPER_ADMIN') return true;
  if (access && typeof access.is_unified_admin === 'boolean') {
    return access.is_unified_admin;
  }
  return isAdminRole(role);
}

/**
 * Layanan & Navigasi berdasarkan peran sesuai PRD Ekosistem Spenspra
 */
export function getPortalServices(user) {
  const role = getRole(user);

  if (role === 'SUPER_ADMIN') {
    return [
      {
        id: 'admin_hub',
        title: 'Unified Admin Hub',
        description: 'Pusat kendali terpadu seluruh modul administrasi sekolah & delegasi hak sub-admin.',
        href: '/admin/hub',
        tone: 'purple',
        color: 'purple',
        icon: '🏛️',
      },
      {
        id: 'master_data',
        title: 'Data Master SSO',
        description: 'Tahun Ajaran, Rombel (VII-A dsb.), Siswa, Guru, dan Staf/Tendik.',
        href: '/admin/master-data',
        tone: 'amber',
        color: 'amber',
        icon: '⚙️',
      },
      {
        id: 'app_access',
        title: 'Akses Aplikasi & Matriks Peran',
        description: 'Atur izin login dan peran pengguna ke e-Rapor, e-Perpus, dan Presensi.',
        href: '/admin/app-access',
        tone: 'indigo',
        color: 'blue',
        icon: '🔐',
      },
      {
        id: 'sub_admin',
        title: 'Delegasi Sub-Admin',
        description: 'Atur izin sub-menu spesifik (Rapor, Presensi, CBT, Kesiswaan) per guru/tendik.',
        href: '/admin/sub-admin',
        tone: 'indigo',
        color: 'blue',
        icon: '🛡️',
      },
      {
        id: 'barcodes',
        title: 'Kartu QR / Barcode',
        description: 'Penerbitan, cetak per rombel, dan verifikasi barcode perpustakaan & presensi.',
        href: '/students',
        tone: 'blue',
        color: 'blue',
        icon: '🪪',
      },
      {
        id: 'import_data',
        title: 'Import Data Master Excel',
        description: 'Import multi-sheet Excel untuk rombel, siswa, guru, dan staf.',
        href: '/admin/import',
        tone: 'slate',
        color: 'slate',
        icon: '📥',
      },
      {
        id: 'audit_log',
        title: 'Audit Log Sistem',
        description: 'Riwayat aktivitas login, mutasi identitas, dan perubahan akses aplikasi.',
        href: '/admin/audit-log',
        tone: 'purple',
        color: 'blue',
        icon: '📋',
      },
    ];
  }

  return [
    {
      id: 'my_barcode',
      title: 'Kartu Barcode Saya',
      description: 'Barcode resmi untuk absensi kunjungan perpustakaan dan presensi.',
      href: '/students',
      tone: 'blue',
      color: 'blue',
      icon: '🪪',
    },
    {
      id: 'my_profile',
      title: 'Profil & Keamanan Akun',
      description: 'Kelola kredensial login SSO dan pembaruan kata sandi.',
      href: '/profile',
      tone: 'slate',
      color: 'slate',
      icon: '👤',
    },
  ];
}

export function getAdminLandingPath(user) {
  const role = getRole(user);
  if (role === 'SUPER_ADMIN') return '/';
  if (isAdminRole(role)) return '/admin/hub';
  return null;
}
