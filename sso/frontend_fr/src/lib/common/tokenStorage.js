const TOKEN_KEY = 'perpusdig_auth_token';
const USER_KEY = 'perpusdig_auth_user';
const SESSION_ACTIVE_KEY = 'spenspra_session_active';
const LAST_ACTIVITY_KEY = 'spenspra_last_activity';

/**
 * Mendapatkan domain induk (.spenspra.com) untuk cross-subdomain cookie.
 */
function getParentDomain() {
  if (typeof window === 'undefined' || !window.location.hostname) return '';
  const hostname = window.location.hostname;
  if (hostname.includes('localhost') || /^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(hostname)) {
    return '';
  }
  const hostParts = hostname.split('.');
  if (hostParts.length >= 3) {
    const secondLast = hostParts[hostParts.length - 2].toLowerCase();
    const multiPartTlds = ['sch', 'co', 'ac', 'go', 'or', 'my', 'biz', 'web', 'mil', 'net', 'edu', 'gov', 'org', 'com'];
    if (multiPartTlds.includes(secondLast)) {
      return '.' + hostParts.slice(-3).join('.');
    }
  }
  if (hostParts.length >= 2) {
    return '.' + hostParts.slice(-2).join('.');
  }
  return '';
}

/**
 * Menyimpan cookie sesi hanya untuk token otentikasi.
 * Catatan penting: data profil (USER_KEY) TIDAK disimpan di cookie untuk mencegah error 431.
 */
function setSessionCookie(name, value) {
  if (typeof window === 'undefined') return;
  const encoded = encodeURIComponent(value);
  const isHttps = window.location.protocol === 'https:';
  const secureFlag = isHttps ? '; Secure' : '';
  const parentDomain = getParentDomain();

  if (parentDomain) {
    document.cookie = `${name}=${encoded}; path=/; domain=${parentDomain}; SameSite=Lax${secureFlag}`;
  } else {
    document.cookie = `${name}=${encoded}; path=/; SameSite=Lax${secureFlag}`;
  }
}

/**
 * Menghapus cookie di semua variasi domain agar benar-benar bersih saat logout.
 */
function removeCookie(name) {
  if (typeof window === 'undefined') return;
  const isHttps = window.location.protocol === 'https:';
  const secureFlag = isHttps ? '; Secure' : '';
  const expired = `expires=Thu, 01 Jan 1970 00:00:00 GMT; Max-Age=0; path=/; SameSite=Lax${secureFlag}`;

  document.cookie = `${name}=; ${expired}`;
  document.cookie = `${name}=; ${expired}; domain=localhost`;
  document.cookie = `${name}=; ${expired}; domain=.localhost`;

  if (window.location && window.location.hostname) {
    document.cookie = `${name}=; ${expired}; domain=${window.location.hostname}`;
    document.cookie = `${name}=; ${expired}; domain=.${window.location.hostname}`;
    const parentDomain = getParentDomain();
    if (parentDomain) {
      document.cookie = `${name}=; ${expired}; domain=${parentDomain}`;
    }
  }
}

function getCookie(name) {
  if (typeof window === 'undefined') return null;
  const nameEQ = name + '=';
  const ca = document.cookie.split(';');
  for (let i = 0; i < ca.length; i++) {
    let c = ca[i].trim();
    if (c.indexOf(nameEQ) === 0) {
      return decodeURIComponent(c.substring(nameEQ.length, c.length));
    }
  }
  return null;
}

/**
 * Bersihkan cookie USER_KEY lama yang menyebabkan error 431 Request Header Fields Too Large.
 */
function purgeBloatedCookies() {
  if (typeof window === 'undefined') return;
  try {
    removeCookie(USER_KEY);
  } catch (e) {}
}

let legacyCleanupDone = false;

/**
 * Bersihkan cookie & localStorage usang hanya sekali per siklus halaman
 * untuk menghindari write churn di setiap pembacaan token/profil.
 */
function runLegacyCleanupOnce() {
  if (typeof window === 'undefined' || legacyCleanupDone) return;
  legacyCleanupDone = true;
  purgeBloatedCookies();
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem('elearning_auth_token');
    localStorage.removeItem('elearning_auth_user');
    localStorage.removeItem('sso_auth_token');
    localStorage.removeItem('sso_auth_user');
  } catch (e) {}
}

// Jalankan pembersihan saat modul pertama kali di-load
runLegacyCleanupOnce();

function parseJwtUser(token) {
  if (!token) return null;
  try {
    const parts = token.split('.');
    if (parts.length < 2) return null;
    const base64Url = parts[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    const parsed = JSON.parse(jsonPayload);
    if (!parsed || (!parsed.sub && !parsed.id && !parsed.username)) return null;

    const rawRole = parsed.role_name || parsed.role || parsed.roleId || '';
    const roleName = String(rawRole).toUpperCase();
    const fullName = parsed.full_name || parsed.fullName || parsed.name || parsed.username || '';
    const className = parsed.class_name || parsed.className || parsed.kelas || (roleName === 'SISWA' ? 'Peserta Didik' : 'Civitas Spenspra');

    return {
      id: parsed.id || parsed.sub,
      username: parsed.username || '',
      fullName: fullName,
      full_name: fullName,
      roleName: roleName,
      peran: roleName,
      className: className,
      nimNip: parsed.nim_nip || parsed.nimNip || '',
      email: parsed.email || '',
      phone: parsed.phone || '',
      courseNames: parsed.course_names || parsed.courseNames || [],
      courseIds: parsed.course_ids || parsed.courseIds || [],
      classCodes: parsed.class_codes || parsed.classCodes || [],
      classIds: parsed.class_ids || parsed.classIds || [],
      positions: Array.isArray(parsed.positions)
        ? parsed.positions.map((p) => String(p).toUpperCase())
        : [],
    };
  } catch {
    return null;
  }
}

export const tokenStorage = {
  getToken: () => {
    if (typeof window === 'undefined') return null;
    runLegacyCleanupOnce();

    // 1. Coba dari sessionStorage (aktif per tab)
    let token = null;
    try {
      token = sessionStorage.getItem(TOKEN_KEY);
    } catch (e) {}

    // 2. Fallback ke session cookie cross-subdomain (hanya aktif selama browser terbuka)
    if (!token) {
      token = getCookie(TOKEN_KEY);
      if (token) {
        try {
          sessionStorage.setItem(TOKEN_KEY, token);
        } catch (e) {}
      }
    }

    return token;
  },

  setToken: (token) => {
    if (typeof window !== 'undefined') {
      purgeBloatedCookies();
      try {
        sessionStorage.setItem(TOKEN_KEY, token);
        sessionStorage.setItem(SESSION_ACTIVE_KEY, '1');
        sessionStorage.setItem(LAST_ACTIVITY_KEY, String(Date.now()));
        // Hapus dari localStorage agar tidak tersimpan saat browser ditutup
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem('elearning_auth_token');
      } catch (e) {}
      setSessionCookie(TOKEN_KEY, token);
    }
  },

  getUser: () => {
    if (typeof window === 'undefined') return null;
    runLegacyCleanupOnce();

    const currentToken = tokenStorage.getToken();
    const jwtUser = parseJwtUser(currentToken);

    let data = null;
    try {
      data = sessionStorage.getItem(USER_KEY);
    } catch (e) {}

    if (data) {
      try {
        const parsed = JSON.parse(data);
        if (jwtUser && parsed) {
          const matchId = !jwtUser.id || !parsed.id || String(jwtUser.id) === String(parsed.id);
          const matchUsername = !jwtUser.username || !parsed.username || String(jwtUser.username).toLowerCase() === String(parsed.username).toLowerCase();
          if (matchId && matchUsername) {
            return parsed;
          }
        } else if (parsed && (parsed.id || parsed.username)) {
          return parsed;
        }
      } catch {}
    }

    if (jwtUser) {
      try {
        const userStr = JSON.stringify(jwtUser);
        sessionStorage.setItem(USER_KEY, userStr);
      } catch (e) {}
      return jwtUser;
    }

    return null;
  },

  setUser: (user) => {
    if (typeof window !== 'undefined') {
      purgeBloatedCookies();
      const userStr = JSON.stringify(user);
      try {
        sessionStorage.setItem(USER_KEY, userStr);
        sessionStorage.setItem(SESSION_ACTIVE_KEY, '1');
        sessionStorage.setItem(LAST_ACTIVITY_KEY, String(Date.now()));
        // Hapus dari localStorage agar sesi berakhir saat browser ditutup
        localStorage.removeItem(USER_KEY);
        localStorage.removeItem('elearning_auth_user');
      } catch (e) {}
      // PENTING: JANGAN simpan profil user ke document.cookie (mencegah error 431)
      removeCookie(USER_KEY);
    }
  },

  clear: () => {
    if (typeof window !== 'undefined') {
      try {
        sessionStorage.removeItem(TOKEN_KEY);
        sessionStorage.removeItem(USER_KEY);
        sessionStorage.removeItem(SESSION_ACTIVE_KEY);
        sessionStorage.removeItem(LAST_ACTIVITY_KEY);
        sessionStorage.removeItem('sso_auth_token');
        sessionStorage.removeItem('sso_auth_user');
        sessionStorage.removeItem('elearning_auth_token');
        sessionStorage.removeItem('elearning_auth_user');
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(USER_KEY);
        localStorage.removeItem(SESSION_ACTIVE_KEY);
        localStorage.removeItem(LAST_ACTIVITY_KEY);
        localStorage.removeItem('sso_auth_token');
        localStorage.removeItem('sso_auth_user');
        localStorage.removeItem('elearning_auth_token');
        localStorage.removeItem('elearning_auth_user');
      } catch (e) {}
      removeCookie(TOKEN_KEY);
      removeCookie(USER_KEY);
      removeCookie('perpusdig_auth_token');
      removeCookie('perpusdig_auth_user');
      removeCookie('rapor_institution_id');
    }
  },

  recordActivity: () => {
    if (typeof window !== 'undefined') {
      try {
        sessionStorage.setItem(LAST_ACTIVITY_KEY, String(Date.now()));
      } catch (e) {}
    }
  },

  getLastActivity: () => {
    if (typeof window === 'undefined') return 0;
    try {
      return parseInt(sessionStorage.getItem(LAST_ACTIVITY_KEY) || '0', 10);
    } catch {
      return 0;
    }
  },

  syncCookies: () => {
    if (typeof window !== 'undefined') {
      purgeBloatedCookies();
      let token = null;
      try {
        token = sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY);
      } catch (e) {}

      if (token && !getCookie(TOKEN_KEY)) {
        setSessionCookie(TOKEN_KEY, token);
      }
    }
  },

  getInstitutionId: () => {
    if (typeof window === 'undefined') return 'smpn1prambon';
    try {
      const fromStorage =
        localStorage.getItem('spenspra_institution_id') ||
        sessionStorage.getItem('spenspra_institution_id') ||
        getCookie('rapor_institution_id');
      if (fromStorage) return fromStorage;
      const u = tokenStorage.getUser();
      if (u?.institution_id) return u.institution_id;
    } catch {}
    return 'smpn1prambon';
  },

  setInstitutionId: (id) => {
    if (typeof window !== 'undefined' && id) {
      try {
        localStorage.setItem('spenspra_institution_id', String(id));
        sessionStorage.setItem('spenspra_institution_id', String(id));
      } catch {}
    }
  },
};
