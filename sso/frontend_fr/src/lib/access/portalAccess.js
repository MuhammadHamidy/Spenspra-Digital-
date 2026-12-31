export function getRole(user) {
  return String(user?.roleName || user?.role || user?.role_id || '').toUpperCase();
}

export function isAdminRole(role) {
  return String(role || '').toUpperCase() === 'ADMIN';
}

export function isStudentRole(role) {
  const r = String(role || '').toUpperCase();
  return r === 'SISWA' || r === 'STUDENT' || r === 'ROLE-SISWA' || r.includes('SISWA');
}

export function isPrincipalRole(role, access = null) {
  const r = String(role || '').toUpperCase();
  const hasKepsekPos = Array.isArray(access?.positions)
    ? access.positions.some((p) => String(p?.position_code || '').toUpperCase() === 'KEPALA_SEKOLAH')
    : false;
  return hasKepsekPos || r === 'KEPALA_SEKOLAH' || r.includes('KEPALA');
}

export function isTeacherPortalRole(role) {
  const r = String(role || '').toUpperCase();
  if (!r || isStudentRole(r) || r === 'ADMIN') return false;
  return (
    [
      'GURU',
      'WALI_KELAS',
      'PENDIDIK',
      'PROKTOR',
      'GURU_PROKTOR',
      'KOORDINATOR_UAS',
      'GURU_BK',
      'GURU_TATIB',
      'KEPALA_SEKOLAH',
      'TENDIK',
      'TENAGA_KEPENDIDIKAN',
    ].includes(r) ||
    r.includes('GURU') ||
    r.includes('WALI') ||
    r.includes('PROKTOR') ||
    r.includes('KEPALA')
  );
}

export function getTeacherCapabilities(user, access = null) {
  const role = getRole(user);
  const courseList = Array.isArray(user?.courseNames || user?.course_names || user?.courses)
    ? user?.courseNames || user?.course_names || user?.courses
    : [];
  const classList = Array.isArray(user?.classCodes || user?.class_codes || user?.classes)
    ? user?.classCodes || user?.class_codes || user?.classes
    : [];

  const accessPositions = Array.isArray(access?.positions) ? access.positions : [];
  const jwtPositionCodes = Array.isArray(user?.positions)
    ? user.positions.map((p) => String(p || '').toUpperCase().trim()).filter(Boolean)
    : [];
  const positionCodes = new Set([
    ...accessPositions
      .map((p) => String(p?.position_code || '').toUpperCase().trim())
      .filter(Boolean),
    ...jwtPositionCodes,
  ]);
  const hasPos = (code) => positionCodes.has(code);
  const getPositionScope = (code) => {
    const found = accessPositions.find(
      (p) => String(p?.position_code || '').toUpperCase().trim() === code
    );
    return String(found?.scope_label || '').trim();
  };

  return {
    role,
    positions: accessPositions,
    positionCodes: [...positionCodes],
    getPositionScope,
    isProctor:
      ['PROKTOR', 'KOORDINATOR_UAS', 'GURU_PROKTOR'].includes(role) || hasPos('PROKTOR_UJIAN'),
    isWaliKelas:
      role === 'WALI_KELAS' ||
      Boolean(user?.waliKelas || user?.homeroom_class) ||
      hasPos('WALI_KELAS'),
    isGuruBK: role === 'GURU_BK' || role.includes('BK') || hasPos('GURU_BK'),
    isGuruTatib:
      role === 'GURU_TATIB' ||
      role.includes('TATIB') ||
      hasPos('TIM_KETERTIBAN') ||
      hasPos('WAKA_KESISWAAN'),
    isWakaKurikulum: hasPos('WAKA_KURIKULUM'),
    isWakaKesiswaan: hasPos('WAKA_KESISWAAN'),
    isKepalaSekolah: role === 'KEPALA_SEKOLAH' || role.includes('KEPALA') || hasPos('KEPALA_SEKOLAH'),
    isPembinaEkskul: hasPos('PEMBINA_EKSKUL'),
    isGuruPiket: hasPos('GURU_PIKET'),
    isPustakawan:
      role === 'PUSTAKAWAN' ||
      role === 'ADMIN_PERPUS' ||
      hasPos('PUSTAKAWAN') ||
      hasPos('KEPALA_PERPUSTAKAAN'),
    isUnifiedAdmin: isUnifiedAdminUser(user, access),
    subjectCount: courseList.length,
    classCount: classList.length,
  };
}

export function getDefaultLandingPath(user, access = null) {
  const role = getRole(user);
  if (role === 'ADMIN') return '/superadmin';
  if (isPrincipalRole(role)) return '/kepsek';
  if (isStudentRole(role)) return '/siswa';
  if (isTeacherPortalRole(role)) return '/guru';
  if (access?.is_unified_admin) return '/admin/hub';
  return '/';
}

export function isUnifiedAdminUser(user, access = null) {
  const role = getRole(user);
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

  if (role === 'ADMIN') {
    return [
      {
        id: 'admin_hub',
        title: 'Admin Sekolah',
        description: 'Pusat kendali terpusat untuk mengelola layanan digital sekolah.',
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
  if (isAdminRole(role)) return '/superadmin';
  return null;
}
