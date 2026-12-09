import { getSsoPortalBaseUrl, tokenStorage } from './tokenStorage';

export function getKesiswaanApiBases() {
  const bases = [];
  if (process.env.NEXT_PUBLIC_KESISWAAN_API_URL) {
    bases.push(process.env.NEXT_PUBLIC_KESISWAAN_API_URL);
  }
  if (typeof window !== 'undefined') {
    const { origin, hostname, port } = window.location;
    const isLocal = hostname.includes('localhost') || hostname === '127.0.0.1';
    if (isLocal) {
      bases.push('http://localhost:8085/api/kesiswaan');
      if (!['3000', '3001', '3005'].includes(String(port || ''))) {
        bases.push(`${origin}/api/kesiswaan`);
      }
    } else {
      bases.push(`${origin}/api/kesiswaan`);
    }
  } else {
    bases.push('http://localhost:8085/api/kesiswaan');
  }
  return [...new Set(bases.map((b) => String(b || '').replace(/\/+$/, '')).filter(Boolean))];
}

export function getSsoApiBases() {
  const bases = [];
  if (process.env.NEXT_PUBLIC_API_URL) {
    bases.push(process.env.NEXT_PUBLIC_API_URL);
  }
  const isLocalClient =
    typeof window !== 'undefined' &&
    (window.location.hostname.includes('localhost') || window.location.hostname === '127.0.0.1');
  if (isLocalClient) {
    bases.push('http://localhost:8080/api');
  }
  const ssoUrl = getSsoPortalBaseUrl();
  if (ssoUrl && !(isLocalClient && ssoUrl.includes(':3000'))) {
    bases.push(`${ssoUrl}/api`);
  }
  if (isLocalClient) {
    bases.push('http://localhost:8080/api');
  }
  return [...new Set(bases.map((b) => String(b || '').replace(/\/+$/, '')).filter(Boolean))];
}

export async function fetchJsonWithFallback(bases, endpoint, options = {}) {
  const token = tokenStorage.getToken();
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  for (const base of bases) {
    try {
      const res = await fetch(`${base}${cleanEndpoint}`, {
        credentials: options.credentials || 'include',
        ...options,
        headers,
      });
      const rawText = await res.text();
      let json = null;
      try {
        json = rawText ? JSON.parse(rawText) : null;
      } catch {
        json = null;
      }
      if (res.status !== 404 || json?.error) {
        if (json) return json;
        return {
          success: res.ok,
          error: res.ok
            ? undefined
            : {
                code: `HTTP_${res.status}`,
                message: rawText || `Server merespons dengan status ${res.status}.`,
              },
        };
      }
    } catch {
      // Coba kandidat URL berikutnya
    }
  }

  return {
    success: false,
    error: { code: 'NETWORK_ERROR', message: 'Layanan API belum dapat dijangkau.' },
  };
}

function fetchKesiswaanJson(endpoint, options = {}) {
  return fetchJsonWithFallback(getKesiswaanApiBases(), endpoint, options);
}

export const VIOLATION_LEVELS = [
  { code: 'RINGAN', label: 'Ringan', badgeClass: 'bg-[#FFF6D6] text-[#5C4305] border-[#F9DD82]' },
  { code: 'SEDANG', label: 'Sedang', badgeClass: 'bg-[#E4F1F8] text-[#183A4B] border-[#A8CBDD]' },
  { code: 'BERAT', label: 'Berat', badgeClass: 'bg-[#FFF9F8] text-[#C0392B] border-[#E6B8B3]' },
];

export const ACHIEVEMENT_LEVELS = ['SEKOLAH', 'KECAMATAN', 'KABUPATEN', 'PROVINSI', 'NASIONAL'];
export const BK_CATEGORIES = ['PRIBADI', 'SOSIAL', 'BELAJAR', 'KARIR'];
export const APPOINTMENT_STATUSES = ['PENDING', 'CONFIRMED', 'RESCHEDULED', 'COMPLETED', 'CANCELLED'];

export const kesiswaanApi = {
  // ---- Sesi HttpOnly Cookie Kesiswaan ----
  establishSession: async (token) =>
    fetchKesiswaanJson('/auth/session', {
      method: 'POST',
      body: JSON.stringify({ token }),
    }),

  getCurrentSession: async () => fetchKesiswaanJson('/auth/session'),

  logoutSession: async () => fetchKesiswaanJson('/auth/logout', { method: 'POST' }),

  // ---- Master Orang & Periode dari Proxy SSO API (terautentikasi HttpOnly cookie) ----
  listSchoolPeople: async (personType = '') => {
    const q = personType ? `?person_type=${encodeURIComponent(personType)}` : '';
    const res = await fetchKesiswaanJson(`/auth/master/people${q}`);
    return Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
  },

  getAcademicPeriod: async () => {
    const res = await fetchJsonWithFallback(getSsoApiBases(), '/public/academic-period');
    if (res?.success && res.data?.year) {
      return { year: res.data.year, semester: res.data.semester || 'GANJIL' };
    }
    const local = tokenStorage.getActivePeriod();
    return { year: local.academicYear, semester: local.semester };
  },

  listCourses: async () => fetchKesiswaanJson('/auth/master/courses'),

  listClasses: async () => fetchKesiswaanJson('/auth/master/classes'),

  // ---- Ketertiban & Prestasi ----
  listCategories: async (activeOnly = false) =>
    fetchKesiswaanJson(`/ketertiban/categories${activeOnly ? '?active_only=true' : ''}`),

  createCategory: async (payload) =>
    fetchKesiswaanJson('/ketertiban/categories', { method: 'POST', body: JSON.stringify(payload) }),

  updateCategory: async (id, payload) =>
    fetchKesiswaanJson(`/ketertiban/categories/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteCategory: async (id) =>
    fetchKesiswaanJson(`/ketertiban/categories/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  listViolations: async (params = {}) => {
    const q = new URLSearchParams();
    if (params.className) q.set('class_name', params.className);
    if (params.level) q.set('level', params.level);
    if (params.studentId) q.set('student_id', params.studentId);
    if (params.nisn) q.set('nisn', params.nisn);
    const qs = q.toString();
    return fetchKesiswaanJson(`/ketertiban/violations${qs ? `?${qs}` : ''}`);
  },

  recordViolation: async (payload) =>
    fetchKesiswaanJson('/ketertiban/violations', { method: 'POST', body: JSON.stringify(payload) }),

  deleteViolation: async (id) =>
    fetchKesiswaanJson(`/ketertiban/violations/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  getMyViolations: async ({ nisn = '', academicYear = '', semester = '' } = {}) => {
    const q = new URLSearchParams();
    if (nisn && nisn !== '-') q.set('nisn', nisn);
    if (academicYear) q.set('academic_year', academicYear);
    if (semester) q.set('semester', semester);
    const qs = q.toString();
    return fetchKesiswaanJson(`/ketertiban/me${qs ? `?${qs}` : ''}`);
  },

  getDisciplineSummary: async () => fetchKesiswaanJson('/ketertiban/summary'),

  listAchievements: async (params = {}) => {
    const q = new URLSearchParams();
    if (params.className) q.set('class_name', params.className);
    if (params.level) q.set('level', params.level);
    const qs = q.toString();
    return fetchKesiswaanJson(`/ketertiban/achievements${qs ? `?${qs}` : ''}`);
  },

  recordAchievement: async (payload) =>
    fetchKesiswaanJson('/ketertiban/achievements', { method: 'POST', body: JSON.stringify(payload) }),

  deleteAchievement: async (id) =>
    fetchKesiswaanJson(`/ketertiban/achievements/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  getMyAchievements: async ({ nisn = '' } = {}) => {
    const q = new URLSearchParams();
    if (nisn && nisn !== '-') q.set('nisn', nisn);
    const qs = q.toString();
    return fetchKesiswaanJson(`/ketertiban/achievements/me${qs ? `?${qs}` : ''}`);
  },

  // ---- BK: Konfigurasi Dinamis ----
  getBKConfig: async () => fetchKesiswaanJson('/bk/config'),

  // ---- BK: Plotting Rombel ----
  listPlots: async ({ academicYear = '', semester = '' } = {}) => {
    const q = new URLSearchParams();
    if (academicYear) q.set('academic_year', academicYear);
    if (semester) q.set('semester', semester);
    const qs = q.toString();
    return fetchKesiswaanJson(`/bk/plots${qs ? `?${qs}` : ''}`);
  },

  findMyClassPlot: async ({ className = '', academicYear = '', semester = '' } = {}) => {
    const q = new URLSearchParams();
    if (className) q.set('class_name', className);
    if (academicYear) q.set('academic_year', academicYear);
    if (semester) q.set('semester', semester);
    return fetchKesiswaanJson(`/bk/plots/my-class?${q.toString()}`);
  },

  upsertPlot: async (payload) =>
    fetchKesiswaanJson('/bk/plots', { method: 'POST', body: JSON.stringify(payload) }),

  deletePlot: async (id) =>
    fetchKesiswaanJson(`/bk/plots/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  // ---- BK: Chatbot AI + 0-Token Crisis Filter ----
  getMyBKAIQuota: async () => fetchKesiswaanJson('/bk/ai/quota'),

  listMyAISessions: async () => fetchKesiswaanJson('/bk/ai/sessions'),

  listCrisisAISessions: async () => fetchKesiswaanJson('/bk/ai/sessions/crisis'),

  createAISession: async (payload) =>
    fetchKesiswaanJson('/bk/ai/sessions', { method: 'POST', body: JSON.stringify(payload) }),

  getAISessionDetail: async (id) =>
    fetchKesiswaanJson(`/bk/ai/sessions/${encodeURIComponent(id)}`),

  updateAISessionStatus: async (id, status) =>
    fetchKesiswaanJson(`/bk/ai/sessions/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  sendAIMessage: async (sessionId, content) =>
    fetchKesiswaanJson(`/bk/ai/sessions/${encodeURIComponent(sessionId)}/messages`, {
      method: 'POST',
      body: JSON.stringify({ content }),
    }),

  // ---- BK: Appointment Booking ----
  listAppointments: async (params = {}) => {
    const q = new URLSearchParams();
    if (params.status) q.set('status', params.status);
    if (params.counselorSsoId) q.set('counselor_sso_id', params.counselorSsoId);
    if (params.studentSsoId) q.set('student_sso_id', params.studentSsoId);
    const qs = q.toString();
    return fetchKesiswaanJson(`/bk/appointments${qs ? `?${qs}` : ''}`);
  },

  createAppointment: async (payload) =>
    fetchKesiswaanJson('/bk/appointments', { method: 'POST', body: JSON.stringify(payload) }),

  updateAppointment: async (id, payload) =>
    fetchKesiswaanJson(`/bk/appointments/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  // ---- BK: Session Records (Dual Privacy) ----
  listMyPublicRecords: async () => fetchKesiswaanJson('/bk/records/me'),

  listCounselorRecords: async (params = {}) => {
    const q = new URLSearchParams();
    if (params.studentSsoId) q.set('student_sso_id', params.studentSsoId);
    if (params.nisn) q.set('nisn', params.nisn);
    if (params.counselorSsoId) q.set('counselor_sso_id', params.counselorSsoId);
    const qs = q.toString();
    return fetchKesiswaanJson(`/bk/records${qs ? `?${qs}` : ''}`);
  },

  createSessionRecord: async (payload) =>
    fetchKesiswaanJson('/bk/records', { method: 'POST', body: JSON.stringify(payload) }),

  listBKAuditLogs: async (limit = 30) =>
    fetchKesiswaanJson(`/bk/audit-logs?limit=${encodeURIComponent(limit)}`),

  updateSessionRecord: async (id, payload) =>
    fetchKesiswaanJson(`/bk/records/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
};
