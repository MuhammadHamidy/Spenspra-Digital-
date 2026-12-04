import { tokenStorage } from '@/lib/common/tokenStorage';
import { getDynamicAppUrl } from '@/lib/common/urlHelper';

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
  const userPayload = {
    id: user?.id || user?.person_id || '',
    username: user?.username || '',
    fullName: user?.fullName || user?.full_name || '',
    roleName: String(user?.roleName || user?.role || user?.role_id || '').toUpperCase(),
    nimNip: user?.nimNip || user?.nip || user?.nisn || '',
  };
  const encodedUser =
    typeof window !== 'undefined'
      ? btoa(unescape(encodeURIComponent(JSON.stringify(userPayload))))
      : '';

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
    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    return {
      href: `${perpusBase}${cleanPath === '/' ? '' : cleanPath}`,
      external: true,
    };
  }

  return { href: path, external: false };
}
