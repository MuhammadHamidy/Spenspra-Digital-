import { tokenStorage } from '@/lib/common/tokenStorage';

function getKesiswaanApiBases() {
  const bases = [];
  if (process.env.NEXT_PUBLIC_KESISWAAN_API_URL) {
    bases.push(process.env.NEXT_PUBLIC_KESISWAAN_API_URL);
  }
  if (typeof window !== 'undefined') {
    const { origin, hostname } = window.location;
    bases.push(`${origin}/api/kesiswaan`);
    if (hostname.includes('localhost') || hostname === '127.0.0.1') {
      bases.push('http://localhost:8085/api/kesiswaan');
    }
  } else {
    bases.push('http://localhost:8085/api/kesiswaan');
  }
  return [...new Set(bases.map((b) => String(b || '').replace(/\/+$/, '')).filter(Boolean))];
}

async function fetchKesiswaanJson(endpoint, options = {}) {
  const token = tokenStorage.getToken();
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  for (const base of getKesiswaanApiBases()) {
    try {
      const res = await fetch(`${base}${cleanEndpoint}`, { ...options, headers });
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
                message: rawText || `Server Kesiswaan merespons status ${res.status}.`,
              },
        };
      }
    } catch {
      // Coba kandidat URL berikutnya
    }
  }

  return {
    success: false,
    error: { code: 'NETWORK_ERROR', message: 'Layanan Kesiswaan API belum dapat dijangkau.' },
  };
}

export const VIOLATION_LEVELS = [
  { code: 'RINGAN', label: 'Ringan', badgeClass: 'bg-accent-100 text-accent-1000 border-accent-300' },
  { code: 'SEDANG', label: 'Sedang', badgeClass: 'bg-secondary-100 text-secondary-1000 border-secondary-300' },
  { code: 'BERAT', label: 'Berat', badgeClass: 'bg-danger-50 text-danger-500 border-[#E6B8B3]' },
];

export const ACHIEVEMENT_LEVELS = ['SEKOLAH', 'KECAMATAN', 'KABUPATEN', 'PROVINSI', 'NASIONAL'];

export const kesiswaanApi = {
  listCategories: async (activeOnly = false) =>
    fetchKesiswaanJson(`/discipline/categories${activeOnly ? '?active_only=true' : ''}`),

  createCategory: async (payload) =>
    fetchKesiswaanJson('/discipline/categories', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateCategory: async (id, payload) =>
    fetchKesiswaanJson(`/discipline/categories/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteCategory: async (id) =>
    fetchKesiswaanJson(`/discipline/categories/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  listViolations: async (params = {}) => {
    const q = new URLSearchParams();
    if (params.className) q.set('class_name', params.className);
    if (params.level) q.set('level', params.level);
    if (params.studentId) q.set('student_id', params.studentId);
    if (params.nisn) q.set('nisn', params.nisn);
    const qs = q.toString();
    return fetchKesiswaanJson(`/discipline/violations${qs ? `?${qs}` : ''}`);
  },

  recordViolation: async (payload) =>
    fetchKesiswaanJson('/discipline/violations', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteViolation: async (id) =>
    fetchKesiswaanJson(`/discipline/violations/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getMyViolations: async ({ nisn = '', academicYear = '', semester = '' } = {}) => {
    const q = new URLSearchParams();
    if (nisn && nisn !== '-') q.set('nisn', nisn);
    if (academicYear) q.set('academic_year', academicYear);
    if (semester) q.set('semester', semester);
    const qs = q.toString();
    return fetchKesiswaanJson(`/discipline/me${qs ? `?${qs}` : ''}`);
  },

  getDisciplineSummary: async () => fetchKesiswaanJson('/discipline/summary'),

  listAchievements: async (params = {}) => {
    const q = new URLSearchParams();
    if (params.className) q.set('class_name', params.className);
    if (params.level) q.set('level', params.level);
    const qs = q.toString();
    return fetchKesiswaanJson(`/achievements${qs ? `?${qs}` : ''}`);
  },

  recordAchievement: async (payload) =>
    fetchKesiswaanJson('/achievements', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteAchievement: async (id) =>
    fetchKesiswaanJson(`/achievements/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getMyAchievements: async ({ nisn = '' } = {}) => {
    const q = new URLSearchParams();
    if (nisn && nisn !== '-') q.set('nisn', nisn);
    const qs = q.toString();
    return fetchKesiswaanJson(`/achievements/me${qs ? `?${qs}` : ''}`);
  },

  findMyClassPlot: async ({ className = '', academicYear = '', semester = '' } = {}) => {
    const q = new URLSearchParams();
    if (className) q.set('class_name', className);
    if (academicYear) q.set('academic_year', academicYear);
    if (semester) q.set('semester', semester);
    return fetchKesiswaanJson(`/bk/plots/my-class?${q.toString()}`);
  },

  listMyAppointments: async () => fetchKesiswaanJson('/bk/appointments'),

  listMyPublicRecords: async ({ nisn = '' } = {}) => {
    const q = new URLSearchParams();
    if (nisn && nisn !== '-') q.set('nisn', nisn);
    const qs = q.toString();
    return fetchKesiswaanJson(`/bk/records/me${qs ? `?${qs}` : ''}`);
  },
};
