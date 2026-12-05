const TOKEN_KEY = 'spenspra_kesiswaan_token';
const USER_KEY = 'spenspra_kesiswaan_user';
const YEAR_KEY = 'spenspra_kesiswaan_academic_year';
const SEM_KEY = 'spenspra_kesiswaan_semester';

function readCookie(name) {
  if (typeof document === 'undefined') return '';
  const pairs = document.cookie ? document.cookie.split(';') : [];
  for (const part of pairs) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    if (k === name) {
      try {
        return decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        return part.slice(idx + 1).trim();
      }
    }
  }
  return '';
}

function writeCookie(name, val, days = 7) {
  if (typeof document === 'undefined') return;
  const expires = new Date(Date.now() + days * 864e5).toUTCString();
  document.cookie = `${name}=${encodeURIComponent(val)}; expires=${expires}; path=/; SameSite=Lax`;
}

export function decodeJwtPayload(token) {
  try {
    const parts = String(token || '').split('.');
    if (parts.length < 2) return null;
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = decodeURIComponent(
      atob(b64)
        .split('')
        .map((c) => `%${`00${c.charCodeAt(0).toString(16)}`.slice(-2)}`)
        .join('')
    );
    return JSON.parse(json);
  } catch {
    return null;
  }
}

export const tokenStorage = {
  getToken: () => {
    if (typeof window === 'undefined') return '';
    return (
      localStorage.getItem(TOKEN_KEY) ||
      localStorage.getItem('token') ||
      readCookie('token') ||
      readCookie('spenspra_token') ||
      ''
    );
  },

  setSession: ({ token, user, academicYear, semester }) => {
    if (typeof window === 'undefined') return;
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
      localStorage.setItem('token', token);
      // Hapus cookie token usang agar browser tidak mengirim JWT ganda di Cookie + Authorization header (hindari HTTP 431)
      document.cookie = 'token=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; SameSite=Lax';
    }
    if (user) {
      localStorage.setItem(USER_KEY, JSON.stringify(user));
      localStorage.setItem('user', JSON.stringify(user));
    }
    if (academicYear) {
      localStorage.setItem(YEAR_KEY, academicYear);
      writeCookie('academic_year', academicYear);
    }
    if (semester) {
      localStorage.setItem(SEM_KEY, semester);
      writeCookie('semester', semester);
    }
  },

  getUser: () => {
    if (typeof window === 'undefined') return null;
    const raw = localStorage.getItem(USER_KEY) || localStorage.getItem('user');
    if (raw) {
      try {
        return JSON.parse(raw);
      } catch {
        // fallback to JWT decode below
      }
    }
    const token = tokenStorage.getToken();
    if (!token) return null;
    const payload = decodeJwtPayload(token);
    if (!payload) return null;
    return {
      id: payload.user_id || payload.sub || '',
      username: payload.username || '',
      name: payload.name || payload.full_name || payload.username || 'Pengguna Spenspra',
      role: payload.role || '',
      class_name: payload.class_name || '',
      nisn: payload.nisn || '',
      nip: payload.nip || '',
    };
  },

  getActivePeriod: () => {
    if (typeof window === 'undefined') {
      return { academicYear: '2026/2027', semester: 'GANJIL' };
    }
    const academicYear = localStorage.getItem(YEAR_KEY) || readCookie('academic_year') || '2026/2027';
    const semester = (localStorage.getItem(SEM_KEY) || readCookie('semester') || 'GANJIL').toUpperCase();
    return { academicYear, semester };
  },

  clear: () => {
    if (typeof window === 'undefined') return;
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    writeCookie('token', '', -1);
  },
};

export function getUserRole(user) {
  return String(user?.role || user?.role_code || user?.jabatan || '')
    .trim()
    .toUpperCase();
}

export function isPrincipalRole(role) {
  const r = String(role || '').toUpperCase();
  return r === 'KEPALA_SEKOLAH' || r.includes('KEPALA');
}

export function isStudentRole(role) {
  const r = String(role || '').toUpperCase();
  return r === 'SISWA' || r === 'STUDENT' || r === 'MURID';
}

export function isBKRole(role) {
  const r = String(role || '').toUpperCase();
  return ['GURU_BK', 'BK', 'KONSELOR', 'SUPER_ADMIN', 'ADMIN'].includes(r);
}

export function canManagePlotting(role) {
  const r = String(role || '').toUpperCase();
  return isBKRole(r) || r === 'KESISWAAN';
}

export function canManageDiscipline(role) {
  const r = String(role || '').toUpperCase();
  return ['GURU_BK', 'BK', 'KONSELOR', 'KESISWAAN', 'TATIB', 'SUPER_ADMIN', 'ADMIN'].includes(r);
}

export function canRecordAchievement(role) {
  const r = String(role || '').toUpperCase();
  return canManageDiscipline(r) || ['GURU', 'WALI_KELAS', 'KEPALA_SEKOLAH'].includes(r);
}

export function isStaffRole(role) {
  const r = String(role || '').toUpperCase();
  return !!r && !isStudentRole(r);
}

export function getSsoPortalBaseUrl() {
  if (process.env.NEXT_PUBLIC_SSO_URL) {
    return process.env.NEXT_PUBLIC_SSO_URL.replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined') {
    const { protocol, hostname } = window.location;
    if (hostname.includes('localhost') || hostname === '127.0.0.1') {
      return 'http://localhost:3000';
    }
    return `${protocol}//${hostname.replace(/^kesiswaan\./i, 'sso.')}`;
  }
  return 'https://sso.spenspra.com';
}

export function buildSsoLoginUrl(returnPath = '/') {
  const base = getSsoPortalBaseUrl();
  if (typeof window === 'undefined') {
    return `${base}/login?app=kesiswaan`;
  }
  const cleanPath = returnPath.startsWith('/') ? returnPath : `/${returnPath}`;
  const callbackUrl = `${window.location.origin}/sso/callback?redirect=${encodeURIComponent(cleanPath)}`;
  return `${base}/login?redirect_uri=${encodeURIComponent(callbackUrl)}`;
}
