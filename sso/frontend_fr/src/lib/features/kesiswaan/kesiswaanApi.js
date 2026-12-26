import { tokenStorage } from '@/lib/common/tokenStorage';

function getKesiswaanApiBases() {
  const bases = [];
  if (process.env.NEXT_PUBLIC_KESISWAAN_API_URL) {
    bases.push(process.env.NEXT_PUBLIC_KESISWAAN_API_URL);
  }
  if (typeof window !== 'undefined') {
    const { origin, hostname, protocol } = window.location;
    if (hostname.includes('localhost') || hostname === '127.0.0.1') {
      bases.push('http://localhost:8085/api/kesiswaan');
    } else if (hostname.includes('spenspra.com')) {
      bases.push(`${protocol}//kesiswaan.spenspra.com/api/kesiswaan`);
    } else if (hostname.includes('spenspra.sch.id')) {
      bases.push(`${protocol}//kesiswaan.spenspra.sch.id/api/kesiswaan`);
    }
    bases.push(`${origin}/api/kesiswaan`);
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
      const res = await fetch(`${base}${cleanEndpoint}`, {
        credentials: 'include',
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
    fetchKesiswaanJson(`/ketertiban/categories${activeOnly ? '?active_only=true' : ''}`),

  createCategory: async (payload) =>
    fetchKesiswaanJson('/ketertiban/categories', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateCategory: async (id, payload) =>
    fetchKesiswaanJson(`/ketertiban/categories/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteCategory: async (id) =>
    fetchKesiswaanJson(`/ketertiban/categories/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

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
    fetchKesiswaanJson('/ketertiban/violations', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteViolation: async (id) =>
    fetchKesiswaanJson(`/ketertiban/violations/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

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
    if (params.categoryType) q.set('category_type', params.categoryType);
    const qs = q.toString();
    return fetchKesiswaanJson(`/ketertiban/achievements${qs ? `?${qs}` : ''}`);
  },

  uploadAchievementCertificate: async (file) => {
    const token = tokenStorage.getToken();
    const formData = new FormData();
    formData.append('file', file);
    for (const base of getKesiswaanApiBases()) {
      try {
        const res = await fetch(`${base}/ketertiban/achievements/upload-certificate`, {
          method: 'POST',
          credentials: 'include',
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
          body: formData,
        });
        const raw = await res.text();
        let json = null;
        try {
          json = raw ? JSON.parse(raw) : null;
        } catch {
          json = null;
        }
        if (json) return json;
        if (res.ok) return { success: true };
      } catch {
        // try next base
      }
    }
    return { success: false, error: { message: 'Gagal mengunggah berkas sertifikat.' } };
  },

  resolveCertificateUrl: (url) => {
    const clean = String(url || '').trim();
    if (!clean) return '';
    if (clean.startsWith('http://') || clean.startsWith('https://') || clean.startsWith('data:')) {
      return clean;
    }
    const base = getKesiswaanApiBases()[0] || 'http://localhost:8085/api/kesiswaan';
    const origin = base.replace(/\/api\/kesiswaan\/?$/, '');
    const full = clean.startsWith('/') ? `${origin}${clean}` : `${base}/${clean}`;
    const token = tokenStorage.getToken();
    if (!token) return full;
    return `${full}${full.includes('?') ? '&' : '?'}token=${encodeURIComponent(token)}`;
  },

  recordAchievement: async (payload) =>
    fetchKesiswaanJson('/ketertiban/achievements', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteAchievement: async (id) =>
    fetchKesiswaanJson(`/ketertiban/achievements/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getMyAchievements: async ({ nisn = '' } = {}) => {
    const q = new URLSearchParams();
    if (nisn && nisn !== '-') q.set('nisn', nisn);
    const qs = q.toString();
    return fetchKesiswaanJson(`/ketertiban/achievements/me${qs ? `?${qs}` : ''}`);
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

  getDisciplineSettings: async () => fetchKesiswaanJson('/ketertiban/settings'),

  updateDisciplineSettings: async (payload) =>
    fetchKesiswaanJson('/ketertiban/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  getStudentLearningLog: async ({
    className = '',
    nisn = '',
    academicYear = '',
    semester = '',
    sessionDate = '',
    dateFrom = '',
    dateTo = '',
    limit = 60,
  } = {}) => {
    const q = new URLSearchParams();
    if (className) q.set('class_name', className);
    if (nisn && nisn !== '-') q.set('nisn', nisn);
    if (academicYear) q.set('academic_year', academicYear);
    if (semester) q.set('semester', semester);
    if (sessionDate) q.set('session_date', sessionDate);
    if (dateFrom) q.set('date_from', dateFrom);
    if (dateTo) q.set('date_to', dateTo);
    if (limit) q.set('limit', String(limit));
    const qs = q.toString();
    return fetchKesiswaanJson(`/presensi/student/learning-log${qs ? `?${qs}` : ''}`);
  },

  submitStudentAchievement: async (payload) =>
    fetchKesiswaanJson('/ketertiban/achievements/submit', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listExtracurriculars: async (activeOnly = true) =>
    fetchKesiswaanJson(`/ekskul/${activeOnly ? '?active_only=true' : ''}`),

  listMyEkskulEnrollments: async ({ nisn = '' } = {}) => {
    const q = new URLSearchParams();
    if (nisn && nisn !== '-') q.set('nisn', nisn);
    const qs = q.toString();
    return fetchKesiswaanJson(`/ekskul/enrollments/me${qs ? `?${qs}` : ''}`);
  },

  enrollEkskulSelf: async (payload) =>
    fetchKesiswaanJson('/ekskul/enrollments/self', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  removeEkskulEnrollment: async (id) =>
    fetchKesiswaanJson(`/ekskul/enrollments/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  listEkskulCalendar: async ({ from = '', to = '', extracurricularId = '', enrolledOnly = false, nisn = '' } = {}) => {
    const q = new URLSearchParams();
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    if (extracurricularId) q.set('extracurricular_id', extracurricularId);
    if (enrolledOnly) q.set('enrolled_only', 'true');
    if (nisn && nisn !== '-') q.set('nisn', nisn);
    const qs = q.toString();
    return fetchKesiswaanJson(`/ekskul/calendar${qs ? `?${qs}` : ''}`);
  },

  getMyAttitudeJournals: async ({ nisn = '', academicYear = '', semester = '', aspect = '', predicate = '' } = {}) => {
    const q = new URLSearchParams();
    if (nisn && nisn !== '-') q.set('nisn', nisn);
    if (academicYear) q.set('academic_year', academicYear);
    if (semester) q.set('semester', semester);
    if (aspect) q.set('aspect', aspect);
    if (predicate) q.set('predicate', predicate);
    const qs = q.toString();
    return fetchKesiswaanJson(`/sikap/me${qs ? `?${qs}` : ''}`);
  },

  getMyDailyGrades: async ({ nisn = '', academicYear = '', semester = '' } = {}) => {
    const q = new URLSearchParams();
    if (nisn && nisn !== '-') q.set('nisn', nisn);
    if (academicYear) q.set('academic_year', academicYear);
    if (semester) q.set('semester', semester);
    const qs = q.toString();
    return fetchKesiswaanJson(`/jurnal-nilai/me${qs ? `?${qs}` : ''}`);
  },
};
