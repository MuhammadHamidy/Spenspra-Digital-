const TOKEN_KEY = 'perpusdig_auth_token';
const USER_KEY = 'perpusdig_auth_user';
const INSTITUTION_KEY = 'perpusdig_institution_id';
const SESSION_ACTIVE_KEY = 'spenspra_session_active';
const LAST_ACTIVITY_KEY = 'spenspra_last_activity';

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

function purgeBloatedCookies() {
  if (typeof window === 'undefined') return;
  try {
    removeCookie(USER_KEY);
  } catch (e) {}
}

let legacyCleanupDone = false;

function runLegacyCleanupOnce() {
  if (typeof window === 'undefined' || legacyCleanupDone) return;
  legacyCleanupDone = true;
  purgeBloatedCookies();
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem('access_token');
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem(INSTITUTION_KEY);
    localStorage.removeItem(SESSION_ACTIVE_KEY);
    localStorage.removeItem(LAST_ACTIVITY_KEY);
  } catch (e) {}
}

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
    if (parsed.exp && Date.now() >= Number(parsed.exp) * 1000) return null;

    const rawRole = parsed.role_name || parsed.role || parsed.roleId || '';
    let roleName = String(rawRole).toUpperCase();
    if (!roleName) {
      if ((parsed.username || '').toLowerCase().startsWith('siswa_')) {
        roleName = 'SISWA';
      } else {
        roleName = 'SISWA';
      }
    }
    const baseRole = roleName;
    const positions = Array.isArray(parsed.positions)
      ? parsed.positions.map((p) => String(p).toUpperCase())
      : [];
    const hasPustakawanPos =
      positions.includes('PUSTAKAWAN') || positions.includes('KEPALA_PERPUSTAKAAN');
    if (hasPustakawanPos && !['ADMIN', 'SUPER_ADMIN', 'SISWA'].includes(roleName)) {
      roleName = 'PUSTAKAWAN';
    }
    const fullName = parsed.full_name || parsed.fullName || parsed.name || parsed.username || '';
    const rawClass = parsed.class_name || parsed.className || parsed.kelas || '';
    const className = rawClass || (roleName === 'SISWA' ? 'Peserta Didik' : 'Civitas Spenspra');
    const classCodes = Array.isArray(parsed.class_codes) ? parsed.class_codes : [];
    const courseNames = Array.isArray(parsed.course_names) ? parsed.course_names : [];
    const photo = parsed.photo || parsed.photoUrl || parsed.avatar || null;

    return {
      id: parsed.id || parsed.sub,
      username: parsed.username || '',
      fullName: fullName,
      full_name: fullName,
      nama: fullName,
      role: roleName,
      roleName: roleName,
      role_name: roleName,
      peran: roleName,
      baseRole: baseRole,
      positions: positions,
      kelas_atau_jabatan: className,
      className: className,
      class_name: rawClass,
      kelas: className,
      class_codes: classCodes,
      course_names: courseNames,
      foto: photo,
      photoUrl: photo,
      roleId: parsed.role_id || parsed.roleId || '',
      nimNip: parsed.nim_nip || parsed.nimNip || '',
      nim_nip: parsed.nim_nip || parsed.nimNip || '',
    };
  } catch {
    return null;
  }
}

export const tokenStorage = {
  getToken: () => {
    if (typeof window === 'undefined') return null;
    runLegacyCleanupOnce();

    let token = null;
    try {
      token = sessionStorage.getItem(TOKEN_KEY) || sessionStorage.getItem('access_token');
    } catch (e) {}

    if (!token) {
      token = getCookie(TOKEN_KEY) || getCookie('access_token');
      if (token) {
        try {
          sessionStorage.setItem(TOKEN_KEY, token);
        } catch (e) {}
      }
    }

    if (token && !parseJwtUser(token)) {
      tokenStorage.clear();
      return null;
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
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem('access_token');
      } catch (e) {}
      setSessionCookie(TOKEN_KEY, token);
    }
  },

  getUser: () => {
    if (typeof window === 'undefined') return null;
    runLegacyCleanupOnce();

    const currentToken = tokenStorage.getToken();
    const jwtUser = parseJwtUser(currentToken);
    if (!currentToken || !jwtUser) {
      try {
        sessionStorage.removeItem(USER_KEY);
      } catch (e) {}
      return null;
    }

    let data = null;
    try {
      data = sessionStorage.getItem(USER_KEY);
    } catch (e) {}

    if (data) {
      try {
        const parsed = JSON.parse(data);
        if (parsed) {
          const matchId = !jwtUser.id || !parsed.id || String(jwtUser.id) === String(parsed.id);
          const matchUsername = !jwtUser.username || !parsed.username || String(jwtUser.username).toLowerCase() === String(parsed.username).toLowerCase();
          if (matchId && matchUsername) {
            return {
              ...parsed,
              role: jwtUser.role,
              roleName: jwtUser.roleName,
              role_name: jwtUser.role_name,
              peran: jwtUser.peran,
            };
          }
        }
      } catch {
        // Fallback
      }
    }

    try {
      const userStr = JSON.stringify(jwtUser);
      sessionStorage.setItem(USER_KEY, userStr);
    } catch (e) {}
    return jwtUser;
  },

  setUser: (user) => {
    if (typeof window !== 'undefined') {
      purgeBloatedCookies();
      const userStr = JSON.stringify(user);
      try {
        sessionStorage.setItem(USER_KEY, userStr);
        sessionStorage.setItem(SESSION_ACTIVE_KEY, '1');
        sessionStorage.setItem(LAST_ACTIVITY_KEY, String(Date.now()));
        localStorage.removeItem(USER_KEY);
      } catch (e) {}
      removeCookie(USER_KEY);
    }
  },

  getInstitutionId: () => {
    if (typeof window === 'undefined') return 'smpn1prambon';
    try {
      return sessionStorage.getItem(INSTITUTION_KEY) || getCookie(INSTITUTION_KEY) || 'smpn1prambon';
    } catch {
      return 'smpn1prambon';
    }
  },

  setInstitutionId: (institutionId) => {
    if (typeof window !== 'undefined') {
      try {
        sessionStorage.setItem(INSTITUTION_KEY, institutionId);
        localStorage.removeItem(INSTITUTION_KEY);
      } catch (e) {}
      setSessionCookie(INSTITUTION_KEY, institutionId);
    }
  },

  clear: () => {
    if (typeof window !== 'undefined') {
      try {
        sessionStorage.removeItem(TOKEN_KEY);
        sessionStorage.removeItem('access_token');
        sessionStorage.removeItem(USER_KEY);
        sessionStorage.removeItem(INSTITUTION_KEY);
        sessionStorage.removeItem(SESSION_ACTIVE_KEY);
        sessionStorage.removeItem(LAST_ACTIVITY_KEY);
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem('access_token');
        localStorage.removeItem(USER_KEY);
        localStorage.removeItem(INSTITUTION_KEY);
        localStorage.removeItem(SESSION_ACTIVE_KEY);
        localStorage.removeItem(LAST_ACTIVITY_KEY);
      } catch (e) {}
      removeCookie(TOKEN_KEY);
      removeCookie('access_token');
      removeCookie(USER_KEY);
      removeCookie(INSTITUTION_KEY);
      removeCookie('perpusdig_auth_token');
      removeCookie('perpusdig_auth_user');
      removeCookie('perpusdig_institution_id');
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
};
