import { tokenStorage } from '@/lib/common/tokenStorage';
import { getDynamicAppUrl } from '@/lib/common/urlHelper';

function buildEncodedSsoUser(user, overrideRole = '') {
  const rawRole = String(overrideRole || user?.roleName || user?.role || user?.role_id || '').toUpperCase();
  const userPayload = {
    id: user?.id || user?.person_id || '',
    username: user?.username || '',
    fullName: user?.fullName || user?.full_name || user?.name || '',
    roleName: rawRole,
    peran: rawRole,
    nimNip: user?.nimNip || user?.nip || user?.nisn || '',
    className: user?.className || user?.class_name || user?.kelas || '',
    courseNames: user?.courseNames || user?.course_names || user?.courses || [],
    courseIds: user?.courseIds || user?.course_ids || [],
    classCodes: user?.classCodes || user?.class_codes || user?.classes || [],
    classIds: user?.classIds || user?.class_ids || [],
  };
  return typeof window !== 'undefined'
    ? btoa(unescape(encodeURIComponent(JSON.stringify(userPayload))))
    : '';
}

function mapPortalRoleForApp(targetApp, user) {
  const roleName = String(user?.roleName || user?.role || user?.role_id || '').toUpperCase();
  const isSiswa = roleName.includes('SISWA') || roleName.includes('STUDENT');
  const isProctor = ['PROKTOR', 'ADMIN_PROKTOR', 'KOORDINATOR_UAS', 'GURU_PROKTOR'].includes(roleName);
  const isKepala = roleName === 'KEPALA_SEKOLAH' || roleName.includes('KEPALA');

  if (targetApp === 'elearning') {
    if (isSiswa) return 'SISWA';
    if (isProctor) return roleName;
    return 'GURU';
  }
  if (targetApp === 'rapor') {
    if (isSiswa) return 'SISWA';
    if (isKepala) return 'KEPALA_SEKOLAH';
    if (roleName === 'ADMIN_RAPOR') return 'ADMIN_RAPOR';
    if (roleName === 'WALI_KELAS') return 'WALI_KELAS';
    return 'GURU';
  }
  if (targetApp === 'perpus') {
    if (isSiswa) return 'SISWA';
    if (['ADMIN_PERPUS', 'PUSTAKAWAN'].includes(roleName)) return 'ADMIN_PERPUS';
    if (isKepala) return 'KEPALA_SEKOLAH';
    return 'GURU';
  }
  if (targetApp === 'kesiswaan') {
    return roleName;
  }
  return roleName;
}

/**
 * Membangun URL lintas aplikasi satelit (elearning/belajar, rapor, perpus) dari Portal Siswa & Portal Guru
 * dengan membawa token SSO serta mapping peran yang sesuai untuk aplikasi tujuan.
 */
export function buildPortalAppUrl(targetApp, path = '/', user = null) {
  const app = String(targetApp || '').toLowerCase();
  const token = tokenStorage.getToken() || '';
  const mappedRole = mapPortalRoleForApp(app, user);
  const encodedUser = buildEncodedSsoUser(user, mappedRole);
  const cleanPath = path ? (path.startsWith('/') ? path : `/${path}`) : '/';
  const redirectParam = cleanPath && cleanPath !== '/' ? `&redirect=${encodeURIComponent(cleanPath)}` : '';

  if (app === 'rapor') {
    const raporBase = getDynamicAppUrl(process.env.NEXT_PUBLIC_RAPOR_URL, 'rapor');
    return `${raporBase}/sso/callback?access_token=${encodeURIComponent(token)}&institution_id=smpn1prambon&sub=${encodeURIComponent(user?.id || '')}&user=${encodedUser}${redirectParam}`;
  }
  if (app === 'elearning' || app === 'belajar') {
    const belajarBase = getDynamicAppUrl(process.env.NEXT_PUBLIC_ELEARNING_URL || process.env.NEXT_PUBLIC_BELAJAR_URL, 'belajar');
    return `${belajarBase}/sso/callback?access_token=${encodeURIComponent(token)}&institution_id=smpn1prambon&sub=${encodeURIComponent(user?.id || '')}&user=${encodedUser}${redirectParam}`;
  }
  if (app === 'perpus') {
    const perpusBase = getDynamicAppUrl(process.env.NEXT_PUBLIC_PERPUS_URL, 'perpus');
    return `${perpusBase}/sso/callback?access_token=${encodeURIComponent(token)}&institution_id=smpn1prambon&sub=${encodeURIComponent(user?.id || '')}&user=${encodedUser}${redirectParam}`;
  }
  if (app === 'kesiswaan') {
    const kesiswaanBase = getDynamicAppUrl(process.env.NEXT_PUBLIC_KESISWAAN_URL, 'kesiswaan');
    return `${kesiswaanBase}/sso/callback?access_token=${encodeURIComponent(token)}&institution_id=smpn1prambon&sub=${encodeURIComponent(user?.id || '')}&user=${encodedUser}${redirectParam}`;
  }
  return cleanPath;
}

/**
 * Membangun URL tujuan untuk sub-menu di Unified Admin Hub baik internal (sso)
 * maupun lintas aplikasi (rapor, elearning/belajar, perpus) dengan SSO callback token.
 */
export function resolveAdminMenuHref(subMenu, user) {
  if (!subMenu) return '/admin/hub';
  const targetApp = String(subMenu.target_app || 'sso').toLowerCase();
  const path = subMenu.href || '/';

  if (targetApp === 'sso' || !targetApp) {
    return { href: path, external: false };
  }

  const token = tokenStorage.getToken() || '';
  const encodedUser = buildEncodedSsoUser(user);

  if (targetApp === 'rapor') {
    const raporBase = getDynamicAppUrl(process.env.NEXT_PUBLIC_RAPOR_URL, 'rapor');
    const redirectParam = path ? `&redirect=${encodeURIComponent(path)}` : '';
    return {
      href: `${raporBase}/sso/callback?access_token=${encodeURIComponent(token)}&institution_id=smpn1prambon&sub=${encodeURIComponent(user?.id || '')}&user=${encodedUser}${redirectParam}`,
      external: true,
    };
  }

  if (targetApp === 'elearning') {
    const belajarBase = getDynamicAppUrl(process.env.NEXT_PUBLIC_ELEARNING_URL, 'belajar');
    const redirectParam = path ? `&redirect=${encodeURIComponent(path)}` : '';
    return {
      href: `${belajarBase}/sso/callback?access_token=${encodeURIComponent(token)}&institution_id=smpn1prambon&sub=${encodeURIComponent(user?.id || '')}&user=${encodedUser}${redirectParam}`,
      external: true,
    };
  }

  if (targetApp === 'perpus') {
    const perpusBase = getDynamicAppUrl(process.env.NEXT_PUBLIC_PERPUS_URL, 'perpus');
    const redirectParam = path ? `&redirect=${encodeURIComponent(path)}` : '';
    return {
      href: `${perpusBase}/sso/callback?access_token=${encodeURIComponent(token)}&institution_id=smpn1prambon&sub=${encodeURIComponent(user?.id || '')}&user=${encodedUser}${redirectParam}`,
      external: true,
    };
  }

  if (targetApp === 'kesiswaan') {
    const kesiswaanBase = getDynamicAppUrl(process.env.NEXT_PUBLIC_KESISWAAN_URL, 'kesiswaan');
    const redirectParam = path ? `&redirect=${encodeURIComponent(path)}` : '';
    return {
      href: `${kesiswaanBase}/sso/callback?access_token=${encodeURIComponent(token)}&institution_id=smpn1prambon&sub=${encodeURIComponent(user?.id || '')}&user=${encodedUser}${redirectParam}`,
      external: true,
    };
  }

  return { href: path, external: false };
}
