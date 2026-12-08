import { tokenStorage } from '@/lib/common/tokenStorage';

function getKesiswaanApiBases() {
  const bases = [];
  if (process.env.NEXT_PUBLIC_KESISWAAN_API_URL) {
    bases.push(process.env.NEXT_PUBLIC_KESISWAAN_API_URL);
  }
  if (typeof window !== 'undefined') {
    const { hostname, protocol, origin } = window.location;
    if (hostname.includes('spenspra.com')) {
      bases.push(`${protocol}//kesiswaan.spenspra.com/api/kesiswaan`);
    } else if (hostname.includes('spenspra.sch.id')) {
      bases.push(`${protocol}//kesiswaan.spenspra.sch.id/api/kesiswaan`);
    }
    if (hostname.includes('localhost') || hostname === '127.0.0.1') {
      bases.push('http://localhost:8085/api/kesiswaan');
      bases.push('http://kesiswaan.localhost/api/kesiswaan');
      bases.push(`${origin}/api/kesiswaan`);
    }
  }
  bases.push('http://localhost:8085/api/kesiswaan');
  return [...new Set(bases.map((b) => String(b || '').replace(/\/+$/, '')).filter(Boolean))];
}

async function fetchWithFallback(endpoint, options = {}) {
  let lastError = null;
  for (const base of getKesiswaanApiBases()) {
    try {
      const res = await fetch(`${base}${endpoint}`, options);
      if (res.status === 404) continue;
      return res;
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError || new Error('Koneksi ke server Kesiswaan gagal');
}

async function fetchKurikulumJson(endpoint, options = {}) {
  const currentUser = tokenStorage.getUser();
  const userId = currentUser?.id || '';
  const token = tokenStorage.getToken();

  const headers = {
    'Content-Type': 'application/json',
    ...(userId ? { 'X-User-Id': userId } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  try {
    const res = await fetchWithFallback(endpoint, { ...options, headers });
    return await res.json();
  } catch (err) {
    return {
      success: false,
      error: { code: 'NETWORK_ERROR', message: err.message },
    };
  }
}

export const DOC_TYPES = [
  { code: 'RPP', label: 'RPP' },
  { code: 'MODUL_AJAR', label: 'Modul Ajar' },
  { code: 'BEDAH_CP', label: 'Bedah CP' },
  { code: 'LKPD', label: 'LKPD' },
  { code: 'RPE', label: 'RPE (Pekan Efektif)' },
  { code: 'CP', label: 'Capaian Pembelajaran (CP)' },
  { code: 'TP', label: 'Tujuan Pembelajaran (TP)' },
  { code: 'ATP', label: 'Alur Tujuan (ATP)' },
  { code: 'PROTA', label: 'Program Tahunan (Prota)' },
  { code: 'PROMES', label: 'Program Semester (Promes)' },
];

export function formatDocStatusLabel(status) {
  switch (String(status || '').toUpperCase()) {
    case 'PUBLISHED':
      return 'Diterbitkan';
    case 'ARCHIVED':
      return 'Diarsipkan';
    default:
      return 'Draf';
  }
}

export function formatDocTypeLabel(code) {
  const up = String(code || '').toUpperCase();
  return DOC_TYPES.find((d) => d.code === up)?.label || up || 'Perangkat Ajar';
}

export function buildSmartDocTitle({ docType, subjectName, gradeLevel, topic } = {}) {
  const typeLabel = formatDocTypeLabel(docType || 'MODUL_AJAR');
  const subj = String(subjectName || '').trim() || 'Mata Pelajaran';
  const grade = String(gradeLevel || '').trim() || '7';
  const topicTrim = String(topic || '').trim();
  if (topicTrim) {
    return `${typeLabel} ${subj} — ${topicTrim} (Kelas ${grade})`;
  }
  return `${typeLabel} ${subj} — Kelas ${grade}`;
}

export function parseTemplateSchema(raw) {
  if (!raw) return null;
  try {
    const obj = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (obj && Array.isArray(obj.sections)) return obj;
    return null;
  } catch {
    return null;
  }
}

export function parseTemplateValues(raw) {
  if (!raw) return {};
  try {
    const obj = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : {};
  } catch {
    return {};
  }
}

export const AI_SECTIONS = [
  { key: 'CP_TP', label: 'Generate CP & TP', desc: 'Capaian & Tujuan Pembelajaran inti' },
  { key: 'ATP', label: 'Generate ATP', desc: 'Alur Tujuan bertahap per pertemuan' },
  { key: 'KEGIATAN_INTI', label: 'Generate Langkah Ajar', desc: 'Pendahuluan, Inti, & Penutup' },
  { key: 'ASESMEN_RUBRIK', label: 'Generate Asesmen & Rubrik', desc: 'Formatif, Sumatif, & tabel rubrik' },
  { key: 'BOBOT_NILAI', label: 'Rekomendasi Bobot 100%', desc: 'Komponen nilai e-Rapor sinkron RPP' },
  { key: 'RPE_PROTA_PROMES', label: 'Generate RPE / Prota / Promes', desc: 'Ringkasan pekan efektif & kalender' },
];

export const EMPTY_TEACHING_CONTENT = {
  identitas: {
    fase: 'D',
    alokasi_waktu: '2 x 40 Menit',
    pertemuan_ke: '1-2',
    materi_pokok: '',
    profil_p5: 'Bernalar Kritis, Mandiri, Gotong Royong',
  },
  capaian_pembelajaran: '',
  tujuan_pembelajaran: [],
  alur_tujuan: [],
  kegiatan_awal: [],
  kegiatan_inti: [],
  kegiatan_penutup: [],
  asesmen_formatif: '',
  asesmen_sumatif: '',
  rubrik: [],
  rpe_ringkasan: '',
  prota_ringkasan: '',
  promes_ringkasan: '',
  bobot_penilaian: [
    { component_code: 'TUGAS', component_label: 'Tugas Harian & Proyek', weight_pct: 20, source_type: 'MANUAL' },
    { component_code: 'KEAKTIFAN', component_label: 'Keaktifan & Sikap Belajar', weight_pct: 10, source_type: 'MANUAL' },
    { component_code: 'UH', component_label: 'Ulangan Harian (UH)', weight_pct: 20, source_type: 'CBT_UH' },
    { component_code: 'UTS', component_label: 'UTS / ASTS', weight_pct: 20, source_type: 'CBT_UTS' },
    { component_code: 'UAS', component_label: 'UAS / ASAS', weight_pct: 30, source_type: 'CBT_UAS' },
  ],
  catatan_guru: '',
};

export function parseDocumentContent(rawContent) {
  if (!rawContent) return { ...EMPTY_TEACHING_CONTENT };
  try {
    const obj = typeof rawContent === 'string' ? JSON.parse(rawContent) : rawContent;
    return {
      ...EMPTY_TEACHING_CONTENT,
      ...obj,
      identitas: {
        ...EMPTY_TEACHING_CONTENT.identitas,
        ...(obj.identitas || {}),
      },
      tujuan_pembelajaran: Array.isArray(obj.tujuan_pembelajaran) ? obj.tujuan_pembelajaran : [],
      alur_tujuan: Array.isArray(obj.alur_tujuan) ? obj.alur_tujuan : [],
      kegiatan_awal: Array.isArray(obj.kegiatan_awal) ? obj.kegiatan_awal : [],
      kegiatan_inti: Array.isArray(obj.kegiatan_inti) ? obj.kegiatan_inti : [],
      kegiatan_penutup: Array.isArray(obj.kegiatan_penutup) ? obj.kegiatan_penutup : [],
      rubrik: Array.isArray(obj.rubrik) ? obj.rubrik : [],
      bobot_penilaian: Array.isArray(obj.bobot_penilaian) ? obj.bobot_penilaian : [],
    };
  } catch {
    return { ...EMPTY_TEACHING_CONTENT };
  }
}

export const kurikulumApi = {
  getFolders: async ({ academicYear, semester } = {}) => {
    const q = new URLSearchParams();
    if (academicYear) q.set('academic_year', academicYear);
    if (semester) q.set('semester', semester);
    const qs = q.toString();
    return fetchKurikulumJson(`/kurikulum/folders${qs ? `?${qs}` : ''}`);
  },

  listDocuments: async (params = {}) => {
    const q = new URLSearchParams();
    if (params.academicYear) q.set('academic_year', params.academicYear);
    if (params.semester) q.set('semester', params.semester);
    if (params.subjectCode) q.set('subject_code', params.subjectCode);
    if (params.gradeLevel) q.set('grade_level', params.gradeLevel);
    if (params.docType) q.set('doc_type', params.docType);
    if (params.status) q.set('status', params.status);
    if (params.scope) q.set('scope', params.scope);
    if (params.search) q.set('search', params.search);
    const qs = q.toString();
    return fetchKurikulumJson(`/kurikulum/documents${qs ? `?${qs}` : ''}`);
  },

  getDocument: async (id) => fetchKurikulumJson(`/kurikulum/documents/${encodeURIComponent(id)}`),

  createDocument: async (payload) =>
    fetchKurikulumJson('/kurikulum/documents', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateDocument: async (id, payload) =>
    fetchKurikulumJson(`/kurikulum/documents/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteDocument: async (id) =>
    fetchKurikulumJson(`/kurikulum/documents/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  cloneDocument: async (id, payload) =>
    fetchKurikulumJson(`/kurikulum/documents/${encodeURIComponent(id)}/clone`, {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    }),

  syncWeightsToRapor: async (id, classNames = []) =>
    fetchKurikulumJson(`/kurikulum/documents/${encodeURIComponent(id)}/sync-weights`, {
      method: 'POST',
      body: JSON.stringify({ class_names: classNames }),
    }),

  getAIQuota: async () => fetchKurikulumJson('/kurikulum/ai/quota'),

  generateSection: async (payload) =>
    fetchKurikulumJson('/kurikulum/ai/generate-section', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  chatAssist: async (payload) =>
    fetchKurikulumJson('/kurikulum/ai/chat', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  downloadExport: async (id, format = 'docx', titleFallback = 'Perangkat_Ajar') => {
    const token = tokenStorage.getToken();
    const res = await fetchWithFallback(`/kurikulum/documents/${encodeURIComponent(id)}/export?format=${encodeURIComponent(format)}`, {
      method: 'GET',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      throw new Error(`Gagal mengekspor dokumen (${res.status})`);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    if (format === 'html' || format === 'pdf') {
      window.open(url, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(url), 15000);
      return;
    }
    const a = document.createElement('a');
    a.href = url;
    a.download = `${titleFallback.replace(/[^a-zA-Z0-9_-]+/g, '_')}.docx`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  uploadDocument: async (formData) => {
    const currentUser = tokenStorage.getUser();
    const userId = currentUser?.id || '';
    const token = tokenStorage.getToken();
    try {
      const res = await fetchWithFallback('/kurikulum/documents/upload', {
        method: 'POST',
        headers: {
          ...(userId ? { 'X-User-Id': userId } : {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: formData,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.success === false) {
        return {
          success: false,
          error: {
            message:
              json?.error?.message ||
              (typeof json?.error === 'string' ? json.error : '') ||
              json?.message ||
              `Gagal mengunggah dokumen (${res.status})`,
          },
        };
      }
      return { success: true, data: json?.data || json };
    } catch (err) {
      return { success: false, error: { message: err?.message || 'Koneksi ke server gagal' } };
    }
  },

  downloadUploadedFile: async (id, titleFallback = 'Dokumen_Perangkat_Ajar') => {
    const currentUser = tokenStorage.getUser();
    const userId = currentUser?.id || '';
    const token = tokenStorage.getToken();
    const res = await fetchWithFallback(`/kurikulum/documents/${encodeURIComponent(id)}/download`, {
      method: 'GET',
      headers: {
        ...(userId ? { 'X-User-Id': userId } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
    if (!res.ok) {
      throw new Error(`Gagal mengunduh file dokumen (${res.status})`);
    }
    const disposition = res.headers.get('Content-Disposition') || '';
    const match = disposition.match(/filename="([^"]+)"/i);
    const filename = match?.[1] || `${titleFallback.replace(/[^a-zA-Z0-9._-]+/g, '_')}.pdf`;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  listAssignments: async ({ academicYear, semester, activeOnly = false } = {}) => {
    const q = new URLSearchParams();
    if (academicYear) q.set('academic_year', academicYear);
    if (semester) q.set('semester', semester);
    if (activeOnly) q.set('active_only', 'true');
    const qs = q.toString();
    return fetchKurikulumJson(`/kurikulum/assignments${qs ? `?${qs}` : ''}`);
  },

  createAssignment: async (payload) =>
    fetchKurikulumJson('/kurikulum/assignments', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateAssignment: async (id, payload) =>
    fetchKurikulumJson(`/kurikulum/assignments/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteAssignment: async (id) =>
    fetchKurikulumJson(`/kurikulum/assignments/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getMonitoringChecklist: async ({ assignmentId, academicYear, semester, subjectCode, search, onlyIncomplete = false } = {}) => {
    const q = new URLSearchParams();
    if (assignmentId) q.set('assignment_id', assignmentId);
    if (academicYear) q.set('academic_year', academicYear);
    if (semester) q.set('semester', semester);
    if (subjectCode) q.set('subject_code', subjectCode);
    if (search) q.set('search', search);
    if (onlyIncomplete) q.set('only_incomplete', 'true');
    const qs = q.toString();
    return fetchKurikulumJson(`/kurikulum/monitoring/checklist${qs ? `?${qs}` : ''}`);
  },

  sendReminders: async (assignmentId, payload) =>
    fetchKurikulumJson(`/kurikulum/assignments/${encodeURIComponent(assignmentId)}/remind`, {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    }),

  listReminders: async (assignmentId) =>
    fetchKurikulumJson(`/kurikulum/assignments/${encodeURIComponent(assignmentId)}/reminders`),

  getMyTasks: async () => fetchKurikulumJson('/kurikulum/my-tasks'),

  markReminderRead: async (reminderId) =>
    fetchKurikulumJson(`/kurikulum/reminders/${encodeURIComponent(reminderId)}/read`, {
      method: 'POST',
    }),

  listQuotaOverrides: async () => fetchKurikulumJson('/kurikulum/ai/quota/overrides'),

  upsertQuotaOverride: async (payload) =>
    fetchKurikulumJson('/kurikulum/ai/quota/override', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteQuotaOverride: async (id) =>
    fetchKurikulumJson(`/kurikulum/ai/quota/override/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  listTemplates: async ({ docType = '', status = '' } = {}) => {
    const q = new URLSearchParams();
    if (docType) q.set('doc_type', docType);
    if (status) q.set('status', status);
    const qs = q.toString();
    return fetchKurikulumJson(`/kurikulum/templates${qs ? `?${qs}` : ''}`);
  },

  getTemplate: async (id) => fetchKurikulumJson(`/kurikulum/templates/${encodeURIComponent(id)}`),

  uploadTemplate: async (formData) => {
    const currentUser = tokenStorage.getUser();
    const userId = currentUser?.id || '';
    const token = tokenStorage.getToken();
    try {
      const res = await fetchWithFallback('/kurikulum/templates/upload', {
        method: 'POST',
        headers: {
          ...(userId ? { 'X-User-Id': userId } : {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: formData,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.success === false) {
        return {
          success: false,
          error: {
            message:
              json?.error?.message ||
              (typeof json?.error === 'string' ? json.error : '') ||
              json?.message ||
              `Gagal mengunggah template DOCX (${res.status})`,
          },
        };
      }
      return { success: true, data: json?.data || json };
    } catch (err) {
      return { success: false, error: { message: err?.message || 'Koneksi ke server gagal' } };
    }
  },

  updateTemplate: async (id, payload) =>
    fetchKurikulumJson(`/kurikulum/templates/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  previewTemplate: async (id, format = 'html', values = null, titleFallback = 'Pratinjau_Template') => {
    const currentUser = tokenStorage.getUser();
    const userId = currentUser?.id || '';
    const token = tokenStorage.getToken();
    const res = await fetchWithFallback(
      `/kurikulum/templates/${encodeURIComponent(id)}/preview?format=${encodeURIComponent(format)}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(userId ? { 'X-User-Id': userId } : {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ format, ...(values ? { values } : {}) }),
      }
    );
    if (!res.ok) {
      throw new Error(`Gagal memuat pratinjau template (${res.status})`);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    if (format === 'html') {
      window.open(url, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(url), 15000);
      return;
    }
    const a = document.createElement('a');
    a.href = url;
    a.download = `${String(titleFallback || 'Pratinjau_Template').replace(/[^a-zA-Z0-9_-]+/g, '_')}.docx`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  deleteTemplate: async (id) =>
    fetchKurikulumJson(`/kurikulum/templates/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getTeachingContext: async ({ academicYear = '', semester = '' } = {}) => {
    const q = new URLSearchParams();
    if (academicYear) q.set('academic_year', academicYear);
    if (semester) q.set('semester', semester);
    const qs = q.toString();
    return fetchKurikulumJson(`/kurikulum/context/my-teaching${qs ? `?${qs}` : ''}`);
  },

  listAISessions: async ({ documentId = '', templateId = '' } = {}) => {
    const q = new URLSearchParams();
    if (documentId) q.set('document_id', documentId);
    if (templateId) q.set('template_id', templateId);
    const qs = q.toString();
    return fetchKurikulumJson(`/kurikulum/ai/sessions${qs ? `?${qs}` : ''}`);
  },

  createAISession: async (payload) =>
    fetchKurikulumJson('/kurikulum/ai/sessions', {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    }),

  getAISession: async (id) => fetchKurikulumJson(`/kurikulum/ai/sessions/${encodeURIComponent(id)}`),

  sendSessionMessage: async (id, payload) =>
    fetchKurikulumJson(`/kurikulum/ai/sessions/${encodeURIComponent(id)}/message`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  fillTemplateFromSession: async (id, payload) =>
    fetchKurikulumJson(`/kurikulum/ai/sessions/${encodeURIComponent(id)}/fill-template`, {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    }),

  reviseSessionField: async (id, payload) =>
    fetchKurikulumJson(`/kurikulum/ai/sessions/${encodeURIComponent(id)}/revise-field`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  checkSessionConsistency: async (id, payload) =>
    fetchKurikulumJson(`/kurikulum/ai/sessions/${encodeURIComponent(id)}/check-consistency`, {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    }),
};
