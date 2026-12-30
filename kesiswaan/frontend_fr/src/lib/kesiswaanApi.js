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
  { code: 'RINGAN', label: 'Ringan', badgeClass: 'badge-warning' },
  { code: 'SEDANG', label: 'Sedang', badgeClass: 'badge-info' },
  { code: 'BERAT', label: 'Berat', badgeClass: 'badge-danger' },
];

export const ATTITUDE_ASPECTS = [
  { code: 'SOSIAL', label: 'Sikap Sosial' },
  { code: 'SPIRITUAL', label: 'Sikap Spiritual' },
];

export const ATTITUDE_PREDICATES = [
  { code: 'SANGAT_BAIK', label: 'Perilaku Sangat Baik', tone: 'success' },
  { code: 'PERLU_BIMBINGAN', label: 'Perilaku Tidak Baik', tone: 'danger' },
];

export const ATTITUDE_TIME_PRESETS = [
  'JP 1',
  'JP 2',
  'JP 3',
  'JP 4',
  'JP 5',
  'JP 6',
  'JP 7',
  'JP 8',
  'Di Luar Jam Pelajaran',
];

export const DAILY_GRADE_CATEGORIES = [
  { code: 'TUGAS', label: 'Tugas' },
  { code: 'PRAKTIK', label: 'Praktik' },
  { code: 'KUIS', label: 'Kuis' },
  { code: 'PROYEK', label: 'Proyek' },
  { code: 'DISKUSI', label: 'Diskusi' },
  { code: 'KEAKTIFAN', label: 'Keaktifan' },
  { code: 'LAINNYA', label: 'Lainnya' },
];

export const DAILY_GRADE_TITLE_PRESETS = [
  'Tugas 1',
  'Tugas 2',
  'Praktik 1',
  'Kuis 1',
  'Diskusi',
  'Proyek',
];

export const ATTITUDE_TRAITS_BY_ASPECT = {
  SPIRITUAL: [
    'Taat Beribadah',
    'Bersyukur',
    'Berdoa Sebelum/Sesudah Kegiatan',
    'Toleransi Beragama',
    'Sabar & Ikhlas',
  ],
  SOSIAL: [
    'Jujur',
    'Disiplin',
    'Tanggung Jawab',
    'Santun',
    'Peduli',
    'Gotong Royong',
    'Percaya Diri',
    'Kerja Sama',
  ],
};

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
    const res = await fetchJsonWithFallback(getSsoApiBases(), '/academic-period');
    if (res?.success && res.data?.year) {
      return { year: res.data.year, semester: String(res.data.semester || 'GANJIL').toUpperCase() };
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

  getDisciplineSettings: async () => fetchKesiswaanJson('/ketertiban/settings'),

  updateDisciplineSettings: async (payload) =>
    fetchKesiswaanJson('/ketertiban/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  listAchievements: async (params = {}) => {
    const q = new URLSearchParams();
    if (params.className) q.set('class_name', params.className);
    if (params.level) q.set('level', params.level);
    if (params.approvalStatus) q.set('approval_status', params.approvalStatus);
    if (params.categoryType) q.set('category_type', params.categoryType);
    if (params.scope) q.set('scope', params.scope);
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
    fetchKesiswaanJson('/ketertiban/achievements', { method: 'POST', body: JSON.stringify(payload) }),

  submitStudentAchievement: async (payload) =>
    fetchKesiswaanJson('/ketertiban/achievements/submit', { method: 'POST', body: JSON.stringify(payload) }),

  reviewAchievement: async (id, payload) =>
    fetchKesiswaanJson(`/ketertiban/achievements/${encodeURIComponent(id)}/review`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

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

  // ---- Ekstrakurikuler ----
  listExtracurriculars: async (activeOnly = false) =>
    fetchKesiswaanJson(`/ekskul/${activeOnly ? '?active_only=true' : ''}`),

  createExtracurricular: async (payload) =>
    fetchKesiswaanJson('/ekskul/', { method: 'POST', body: JSON.stringify(payload) }),

  updateExtracurricular: async (id, payload) =>
    fetchKesiswaanJson(`/ekskul/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) }),

  deleteExtracurricular: async (id) =>
    fetchKesiswaanJson(`/ekskul/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  listMyEkskulEnrollments: async ({ nisn = '' } = {}) => {
    const q = new URLSearchParams();
    if (nisn && nisn !== '-') q.set('nisn', nisn);
    const qs = q.toString();
    return fetchKesiswaanJson(`/ekskul/enrollments/me${qs ? `?${qs}` : ''}`);
  },

  enrollEkskulSelf: async (payload) =>
    fetchKesiswaanJson('/ekskul/enrollments/self', { method: 'POST', body: JSON.stringify(payload) }),

  listEkskulEnrollments: async ({ extracurricularId = '', status = '', className = '' } = {}) => {
    const q = new URLSearchParams();
    if (extracurricularId) q.set('extracurricular_id', extracurricularId);
    if (status) q.set('status', status);
    if (className) q.set('class_name', className);
    const qs = q.toString();
    return fetchKesiswaanJson(`/ekskul/enrollments${qs ? `?${qs}` : ''}`);
  },

  enrollEkskulByStaff: async (payload) =>
    fetchKesiswaanJson('/ekskul/enrollments', { method: 'POST', body: JSON.stringify(payload) }),

  reviewEkskulEnrollment: async (id, payload) =>
    fetchKesiswaanJson(`/ekskul/enrollments/${encodeURIComponent(id)}/review`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  removeEkskulEnrollment: async (id) =>
    fetchKesiswaanJson(`/ekskul/enrollments/${encodeURIComponent(id)}`, { method: 'DELETE' }),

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

  listEkskulSessions: async ({ extracurricularId = '', from = '', to = '' } = {}) => {
    const q = new URLSearchParams();
    if (extracurricularId) q.set('extracurricular_id', extracurricularId);
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    const qs = q.toString();
    return fetchKesiswaanJson(`/ekskul/sessions${qs ? `?${qs}` : ''}`);
  },

  createEkskulSession: async (payload) =>
    fetchKesiswaanJson('/ekskul/sessions', { method: 'POST', body: JSON.stringify(payload) }),

  updateEkskulSession: async (id, payload) =>
    fetchKesiswaanJson(`/ekskul/sessions/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteEkskulSession: async (id) =>
    fetchKesiswaanJson(`/ekskul/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  // ---- Jurnal Penilaian Sikap ----
  listAttitudeJournals: async (params = {}) => {
    const q = new URLSearchParams();
    if (params.academicYear) q.set('academic_year', params.academicYear);
    if (params.semester) q.set('semester', params.semester);
    if (params.className) q.set('class_name', params.className);
    if (params.studentId) q.set('student_id', params.studentId);
    if (params.nisn) q.set('nisn', params.nisn);
    if (params.aspect) q.set('aspect', params.aspect);
    if (params.predicate) q.set('predicate', params.predicate);
    if (params.subjectName) q.set('subject_name', params.subjectName);
    if (params.dateFrom) q.set('date_from', params.dateFrom);
    if (params.dateTo) q.set('date_to', params.dateTo);
    if (params.q) q.set('q', params.q);
    const qs = q.toString();
    return fetchKesiswaanJson(`/sikap${qs ? `?${qs}` : ''}`);
  },

  downloadAttitudeJournalPDF: async (params = {}) => {
    const q = new URLSearchParams();
    if (params.academicYear) q.set('academic_year', params.academicYear);
    if (params.semester) q.set('semester', params.semester);
    if (params.className) q.set('class_name', params.className);
    if (params.studentId) q.set('student_id', params.studentId);
    if (params.nisn) q.set('nisn', params.nisn);
    if (params.aspect) q.set('aspect', params.aspect);
    if (params.predicate) q.set('predicate', params.predicate);
    if (params.subjectName) q.set('subject_name', params.subjectName);
    if (params.dateFrom) q.set('date_from', params.dateFrom);
    if (params.dateTo) q.set('date_to', params.dateTo);
    if (params.q) q.set('q', params.q);
    const qs = q.toString();
    const token = tokenStorage.getToken();
    const headers = token ? { Authorization: `Bearer ${token}` } : {};

    for (const base of getKesiswaanApiBases()) {
      try {
        const res = await fetch(`${base}/sikap/export-pdf${qs ? `?${qs}` : ''}`, {
          method: 'GET',
          credentials: 'include',
          headers,
        });
        if (!res.ok) {
          const text = await res.text();
          let msg = text || `Gagal mengunduh PDF (${res.status}).`;
          try {
            const j = JSON.parse(text);
            if (j?.error?.message) msg = j.error.message;
          } catch {}
          if (res.status === 404) continue;
          return { success: false, error: { message: msg } };
        }
        const blob = await res.blob();
        const disp = res.headers.get('Content-Disposition') || '';
        const match = disp.match(/filename="?([^";]+)"?/i);
        const filename = match?.[1] || 'Jurnal_Penilaian_Sikap.pdf';
        if (typeof window !== 'undefined') {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = filename;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        }
        return { success: true, filename };
      } catch {
        // Coba kandidat URL berikutnya
      }
    }
    return {
      success: false,
      error: { message: 'Layanan unduh PDF Jurnal Sikap belum dapat dijangkau.' },
    };
  },

  createAttitudeJournal: async (payload) =>
    fetchKesiswaanJson('/sikap', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateAttitudeJournal: async (id, payload) =>
    fetchKesiswaanJson(`/sikap/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteAttitudeJournal: async (id) =>
    fetchKesiswaanJson(`/sikap/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  getMyAttitudeJournals: async (params = {}) => {
    const q = new URLSearchParams();
    if (params.academicYear) q.set('academic_year', params.academicYear);
    if (params.semester) q.set('semester', params.semester);
    if (params.nisn && params.nisn !== '-') q.set('nisn', params.nisn);
    if (params.aspect) q.set('aspect', params.aspect);
    if (params.predicate) q.set('predicate', params.predicate);
    const qs = q.toString();
    return fetchKesiswaanJson(`/sikap/me${qs ? `?${qs}` : ''}`);
  },

  // ---- Jurnal Nilai Harian & Praktik (Komponen Custom Guru) ----
  getDailyGradeGrid: async ({ academicYear = '', semester = '', className = '', subjectCode = '', subjectName = '' } = {}) => {
    const q = new URLSearchParams();
    if (academicYear) q.set('academic_year', academicYear);
    if (semester) q.set('semester', semester);
    if (className) q.set('class_name', className);
    if (subjectCode) q.set('subject_code', subjectCode);
    if (subjectName) q.set('subject_name', subjectName);
    const qs = q.toString();
    return fetchKesiswaanJson(`/jurnal-nilai/grid${qs ? `?${qs}` : ''}`);
  },

  createDailyGradeColumn: async (payload) =>
    fetchKesiswaanJson('/jurnal-nilai/columns', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateDailyGradeColumn: async (id, payload) =>
    fetchKesiswaanJson(`/jurnal-nilai/columns/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteDailyGradeColumn: async (id) =>
    fetchKesiswaanJson(`/jurnal-nilai/columns/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  saveDailyGradeScoresBulk: async (payload) =>
    fetchKesiswaanJson('/jurnal-nilai/scores/bulk', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  syncDailyGradesToRapor: async (payload) =>
    fetchKesiswaanJson('/jurnal-nilai/sync-rapor', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getMyDailyGrades: async ({ nisn = '', academicYear = '', semester = '' } = {}) => {
    const q = new URLSearchParams();
    if (nisn && nisn !== '-') q.set('nisn', nisn);
    if (academicYear) q.set('academic_year', academicYear);
    if (semester) q.set('semester', semester);
    const qs = q.toString();
    return fetchKesiswaanJson(`/jurnal-nilai/me${qs ? `?${qs}` : ''}`);
  },

  downloadDailyGradeJournalPDF: async ({ academicYear = '', semester = '', className = '', subjectCode = '', subjectName = '' } = {}) => {
    const q = new URLSearchParams();
    if (academicYear) q.set('academic_year', academicYear);
    if (semester) q.set('semester', semester);
    if (className) q.set('class_name', className);
    if (subjectCode) q.set('subject_code', subjectCode);
    if (subjectName) q.set('subject_name', subjectName);
    const qs = q.toString();
    const token = tokenStorage.getToken();
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    for (const base of getKesiswaanApiBases()) {
      try {
        const res = await fetch(`${base}/jurnal-nilai/export-pdf${qs ? `?${qs}` : ''}`, {
          method: 'GET',
          credentials: 'include',
          headers,
        });
        if (!res.ok) {
          if (res.status === 404) continue;
          const text = await res.text();
          let msg = text || `Gagal mengunduh PDF (${res.status}).`;
          try {
            const j = JSON.parse(text);
            if (j?.error?.message) msg = j.error.message;
          } catch {}
          return { success: false, error: { message: msg } };
        }
        const blob = await res.blob();
        const disp = res.headers.get('Content-Disposition') || '';
        const match = disp.match(/filename="?([^";]+)"?/i);
        const filename = match?.[1] || 'Jurnal_Nilai_Harian.pdf';
        if (typeof window !== 'undefined') {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = filename;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        }
        return { success: true, filename };
      } catch {
        // Coba URL berikutnya
      }
    }
    return { success: false, error: { message: 'Layanan unduh PDF Jurnal Nilai Harian belum dapat dijangkau.' } };
  },

  // ---- Posisi Jabatan SSO & Jurnal 7 Kebiasaan Anak Indonesia Hebat ----
  getMyPositions: async () => fetchKesiswaanJson('/auth/me/positions'),

  getMyHabitJournal: async (weekStart = '') => {
    const q = weekStart ? `?week_start=${encodeURIComponent(weekStart)}` : '';
    return fetchKesiswaanJson(`/kebiasaan/me${q}`);
  },

  listMyHabitHistory: async ({ academicYear = '', semester = '' } = {}) => {
    const q = new URLSearchParams();
    if (academicYear) q.set('academic_year', academicYear);
    if (semester) q.set('semester', semester);
    const qs = q.toString();
    return fetchKesiswaanJson(`/kebiasaan/me/history${qs ? `?${qs}` : ''}`);
  },

  saveMyHabitJournal: async (payload) =>
    fetchKesiswaanJson('/kebiasaan/me', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  getHabitMonitoring: async ({ academicYear = '', semester = '', className = '', weekStart = '', dateFrom = '', dateTo = '', status = '', query = '' } = {}) => {
    const q = new URLSearchParams();
    if (academicYear) q.set('academic_year', academicYear);
    if (semester) q.set('semester', semester);
    if (className) q.set('class_name', className);
    if (weekStart) q.set('week_start', weekStart);
    if (dateFrom) q.set('date_from', dateFrom);
    if (dateTo) q.set('date_to', dateTo);
    if (status) q.set('status', status);
    if (query) q.set('q', query);
    const qs = q.toString();
    return fetchKesiswaanJson(`/kebiasaan/monitoring${qs ? `?${qs}` : ''}`);
  },

  getHabitJournalById: async (id) =>
    fetchKesiswaanJson(`/kebiasaan/${encodeURIComponent(id)}`),

  validateHabitJournal: async (id, payload) =>
    fetchKesiswaanJson(`/kebiasaan/${encodeURIComponent(id)}/validate`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
};

export const SEVEN_HABITS = [
  {
    key: 'bangun_pagi',
    number: 1,
    title: 'Bangun Pagi',
    subtitle: 'Bangun tepat waktu sebelum subuh / pagi hari untuk memulai aktivitas dengan segar.',
    placeholderNote: 'Catatan kegiatan bangun pagi...',
  },
  {
    key: 'beribadah',
    number: 2,
    title: 'Beribadah',
    subtitle: 'Melaksanakan ibadah wajib & berdoa sesuai keyakinan dengan tertib.',
    placeholderNote: 'Catatan kegiatan beribadah...',
  },
  {
    key: 'berolahraga',
    number: 3,
    title: 'Berolahraga',
    subtitle: 'Melakukan aktivitas fisik, peregangan, jalan sehat, atau olahraga rutin.',
    placeholderNote: 'Catatan kegiatan olahraga...',
  },
  {
    key: 'makan_sehat',
    number: 4,
    title: 'Makan Sehat & Bergizi',
    subtitle: 'Sarapan dan makan makanan bergizi seimbang serta cukup minum air putih.',
    placeholderNote: 'Catatan makanan sehat & bergizi...',
  },
  {
    key: 'gemar_belajar',
    number: 5,
    title: 'Gemar Belajar',
    subtitle: 'Mengulang pelajaran, membaca buku, atau mengerjakan tugas dengan tekun.',
    placeholderNote: 'Catatan kegiatan belajar / membaca...',
  },
  {
    key: 'bermasyarakat',
    number: 6,
    title: 'Bermasyarakat',
    subtitle: 'Membantu orang tua, peduli sesama, ramah, dan menjaga lingkungan sekitar.',
    placeholderNote: 'Catatan kegiatan membantu / bermasyarakat...',
  },
  {
    key: 'tidur_cepat',
    number: 7,
    title: 'Tidur Cepat',
    subtitle: 'Istirahat malam tepat waktu agar tubuh bugar dan siap belajar esok hari.',
    placeholderNote: 'Catatan kegiatan sebelum tidur...',
  },
];

export const HABIT_DAYS = [
  { key: 'senin', short: 'Sen', label: 'Senin' },
  { key: 'selasa', short: 'Sel', label: 'Selasa' },
  { key: 'rabu', short: 'Rab', label: 'Rabu' },
  { key: 'kamis', short: 'Kam', label: 'Kamis' },
  { key: 'jumat', short: 'Jum', label: 'Jumat' },
  { key: 'sabtu', short: 'Sab', label: 'Sabtu' },
  { key: 'minggu', short: 'Min', label: 'Minggu' },
];
