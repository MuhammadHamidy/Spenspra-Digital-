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
  // JWT sekarang disimpan secara eksklusif di HttpOnly cookie oleh server (tidak pernah disimpan di localStorage).
  getToken: () => '',

  setSession: ({ user, academicYear, semester }) => {
    if (typeof window === 'undefined') return;
    // Pastikan sisa token lama di localStorage / non-HttpOnly cookie dibersihkan agar tidak rawan pencurian XSS atau HTTP 431.
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem('token');
    writeCookie('token', '', -1);
    writeCookie('spenspra_token', '', -1);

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
        return null;
      }
    }
    return null;
  },

  getActivePeriod: () => {
    const def = computeDefaultAcademicPeriod();
    if (typeof window === 'undefined') {
      return def;
    }
    const academicYear = localStorage.getItem(YEAR_KEY) || readCookie('academic_year') || def.academicYear;
    const semester = (localStorage.getItem(SEM_KEY) || readCookie('semester') || def.semester).toUpperCase();
    return { academicYear, semester };
  },

  clear: () => {
    if (typeof window === 'undefined') return;
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    writeCookie('token', '', -1);
    writeCookie('spenspra_token', '', -1);
  },
};

export function computeDefaultAcademicPeriod(date = new Date()) {
  const y = date.getFullYear();
  const m = date.getMonth() + 1;
  if (m >= 7) {
    return { academicYear: `${y}/${y + 1}`, semester: 'GANJIL' };
  }
  return { academicYear: `${y - 1}/${y}`, semester: 'GENAP' };
}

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
  return ['GURU_BK', 'BK', 'KONSELOR'].includes(r);
}

export function canManagePlotting(role) {
  const r = String(role || '').toUpperCase();
  return isBKRole(r) || ['KESISWAAN', 'WAKA_KESISWAAN', 'SUPER_ADMIN', 'ADMIN', 'ADMIN_SEKOLAH'].includes(r);
}

export function canManageDiscipline(role) {
  const r = String(role || '').toUpperCase();
  return [
    'GURU_BK',
    'BK',
    'KONSELOR',
    'KESISWAAN',
    'WAKA_KESISWAAN',
    'TATIB',
    'GURU_TATIB',
    'TIM_TATIB',
    'TIM_KETERTIBAN',
    'KETERTIBAN',
    'GURU_KETERTIBAN',
    'SUPER_ADMIN',
    'ADMIN',
    'ADMIN_SEKOLAH',
  ].includes(r);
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
