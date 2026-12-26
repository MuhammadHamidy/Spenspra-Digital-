import {
  fetchJsonWithFallback,
  getKesiswaanApiBases,
} from '@/lib/kesiswaanApi';
import { tokenStorage } from '@/lib/tokenStorage';

function fetchKurikulumJson(endpoint, options = {}) {
  const currentUser = tokenStorage.getUser();
  const userId = currentUser?.id || '';
  return fetchJsonWithFallback(getKesiswaanApiBases(), endpoint, {
    ...options,
    headers: {
      ...(userId ? { 'X-User-Id': userId } : {}),
      ...(options.headers || {}),
    },
  });
}

export function formatDocStatusLabel(status, docStatuses = []) {
  const up = String(status || '').toUpperCase();
  const matched = Array.isArray(docStatuses) ? docStatuses.find((s) => s.code === up) : null;
  if (matched?.label) return matched.label;
  switch (up) {
    case 'PUBLISHED':
      return 'Diterbitkan';
    case 'ARCHIVED':
      return 'Diarsipkan';
    default:
      return 'Draf';
  }
}

export function formatDocTypeLabel(code, docTypes = []) {
  const up = String(code || '').toUpperCase();
  const matched = Array.isArray(docTypes) ? docTypes.find((d) => d.code === up) : null;
  return matched?.label || up || 'Perangkat Ajar';
}

export function formatRomanGrade(grade, gradeLevels = []) {
  const g = String(grade || '').trim().toUpperCase();
  const matched = Array.isArray(gradeLevels)
    ? gradeLevels.find((item) => String(item.code).toUpperCase() === g || String(item.roman).toUpperCase() === g)
    : null;
  if (matched?.roman) return matched.roman;
  return g;
}

export function isDeepLearningDocType(docType, docTypes = []) {
  const up = String(docType || '').trim().toUpperCase();
  const matched = Array.isArray(docTypes) ? docTypes.find((d) => d.code === up) : null;
  if (matched && typeof matched.is_deep_learning === 'boolean') {
    return matched.is_deep_learning;
  }
  return up === 'MODUL_AJAR' || up === 'RPP';
}

export function buildSmartDocTitle({ docType, subjectName, gradeLevel, topic, docTypes = [] } = {}) {
  const typeLabel = formatDocTypeLabel(docType, docTypes);
  const subj = String(subjectName || '').trim();
  const grade = String(gradeLevel || '').trim();
  const topicTrim = String(topic || '').trim();
  const base = [typeLabel, subj].filter(Boolean).join(' ');
  const suffixParts = [topicTrim, grade ? `Kelas ${grade}` : ''].filter(Boolean);
  if (suffixParts.length === 0) return base || 'Perangkat Ajar';
  return `${base} — ${suffixParts.join(' · ')}`;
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

export const kurikulumApi = {
  getMeta: async () => fetchKurikulumJson('/kurikulum/meta'),

  getFolders: async ({ academicYear, semester } = {}) => {
    const q = new URLSearchParams();
    if (academicYear) q.set('academic_year', academicYear);
    if (semester) q.set('semester', semester);
    const qs = q.toString();
    return fetchKurikulumJson(`/kurikulum/folders${qs ? `?${qs}` : ''}`);
  },

  getTeacherFolders: async ({ academicYear = '', semester = '', search = '', status = '', docType = '' } = {}) => {
    const q = new URLSearchParams();
    if (academicYear) q.set('academic_year', academicYear);
    if (semester) q.set('semester', semester);
    if (search) q.set('search', search);
    if (status && status !== 'all') q.set('status', status);
    if (docType) q.set('doc_type', docType);
    const qs = q.toString();
    return fetchKurikulumJson(`/kurikulum/teacher-folders${qs ? `?${qs}` : ''}`);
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
    if (params.teacherId) q.set('teacher_id', params.teacherId);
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
    const bases = getKesiswaanApiBases();
    let res = null;
    for (const base of bases) {
      try {
        const candidate = await fetch(
          `${base}/kurikulum/documents/${encodeURIComponent(id)}/export?format=${encodeURIComponent(format)}`,
          {
            method: 'GET',
            credentials: 'include',
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          }
        );
        if (candidate.ok) {
          res = candidate;
          break;
        }
      } catch {
        // try next
      }
    }
    if (!res || !res.ok) {
      throw new Error(`Gagal mengekspor dokumen (${res?.status || 'NETWORK'})`);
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
    const lowerFmt = String(format || 'docx').toLowerCase();
    const ext = lowerFmt === 'xls' || lowerFmt === 'xlsx' || lowerFmt === 'excel' ? 'xls' : 'docx';
    a.download = `${titleFallback.replace(/[^a-zA-Z0-9_-]+/g, '_')}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  uploadDocument: async (formData) => {
    const currentUser = tokenStorage.getUser();
    const userId = currentUser?.id || '';
    const token = tokenStorage.getToken();
    const bases = getKesiswaanApiBases();
    for (const base of bases) {
      try {
        const res = await fetch(`${base}/kurikulum/documents/upload`, {
          method: 'POST',
          credentials: 'include',
          headers: {
            ...(userId ? { 'X-User-Id': userId } : {}),
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: formData,
        });
        const json = await res.json().catch(() => ({}));
        if (res.status === 404 && !json?.error) continue;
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
      } catch {
        // try next
      }
    }
    return { success: false, error: { message: 'Koneksi ke server Kesiswaan gagal' } };
  },

  downloadUploadedFile: async (id, titleFallback = 'Dokumen_Perangkat_Ajar') => {
    const currentUser = tokenStorage.getUser();
    const userId = currentUser?.id || '';
    const token = tokenStorage.getToken();
    const bases = getKesiswaanApiBases();
    let res = null;
    for (const base of bases) {
      try {
        const candidate = await fetch(`${base}/kurikulum/documents/${encodeURIComponent(id)}/download`, {
          method: 'GET',
          credentials: 'include',
          headers: {
            ...(userId ? { 'X-User-Id': userId } : {}),
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
        });
        if (candidate.ok) {
          res = candidate;
          break;
        }
      } catch {
        // try next
      }
    }
    if (!res || !res.ok) {
      throw new Error(`Gagal mengunduh file dokumen (${res?.status || 'NETWORK'})`);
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

  getMonitoringChecklist: async ({
    assignmentId = '',
    academicYear = '',
    semester = '',
    subjectCode = '',
    search = '',
    onlyIncomplete = false,
  } = {}) => {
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
    const bases = getKesiswaanApiBases();
    for (const base of bases) {
      try {
        const res = await fetch(`${base}/kurikulum/templates/upload`, {
          method: 'POST',
          credentials: 'include',
          headers: {
            ...(userId ? { 'X-User-Id': userId } : {}),
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: formData,
        });
        const json = await res.json().catch(() => ({}));
        if (res.status === 404 && !json?.error) continue;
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
      } catch {
        // try next
      }
    }
    return { success: false, error: { message: 'Koneksi ke server Kesiswaan gagal' } };
  },

  updateTemplate: async (id, payload) =>
    fetchKurikulumJson(`/kurikulum/templates/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  downloadTemplateSource: async (id, fallbackName = 'Template_Sekolah') => {
    const currentUser = tokenStorage.getUser();
    const userId = currentUser?.id || '';
    const token = tokenStorage.getToken();
    const bases = getKesiswaanApiBases();
    let res = null;
    for (const base of bases) {
      try {
        const candidate = await fetch(
          `${base}/kurikulum/templates/${encodeURIComponent(id)}/source`,
          {
            method: 'GET',
            credentials: 'include',
            headers: {
              ...(userId ? { 'X-User-Id': userId } : {}),
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
          }
        );
        if (candidate.ok) {
          res = candidate;
          break;
        }
      } catch {
        // try next
      }
    }
    if (!res || !res.ok) {
      throw new Error(`Gagal mengunduh berkas asli template (${res?.status || 'NETWORK'})`);
    }
    const blob = await res.blob();
    const disp = res.headers.get('Content-Disposition') || '';
    const match = disp.match(/filename="?([^"]+)"?/i);
    const ct = res.headers.get('Content-Type') || '';
    const defaultExt = ct.includes('spreadsheetml') ? '.xlsx' : '.docx';
    const fileName =
      match?.[1] ||
      (fallbackName.includes('.')
        ? fallbackName
        : `${String(fallbackName || 'Template_Sekolah').replace(/[^a-zA-Z0-9._-]+/g, '_')}${defaultExt}`);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  replaceTemplateFile: async (id, file) => {
    const currentUser = tokenStorage.getUser();
    const userId = currentUser?.id || '';
    const token = tokenStorage.getToken();
    const fd = new FormData();
    fd.append('file', file);
    const bases = getKesiswaanApiBases();
    for (const base of bases) {
      try {
        const res = await fetch(
          `${base}/kurikulum/templates/${encodeURIComponent(id)}/file`,
          {
            method: 'PUT',
            credentials: 'include',
            headers: {
              ...(userId ? { 'X-User-Id': userId } : {}),
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: fd,
          }
        );
        const json = await res.json().catch(() => ({}));
        if (res.status === 404 && !json?.error) continue;
        if (!res.ok || json?.success === false) {
          return {
            success: false,
            error: {
              message:
                json?.error?.message ||
                (typeof json?.error === 'string' ? json.error : '') ||
                json?.message ||
                `Gagal mengganti berkas template (${res.status})`,
            },
          };
        }
        return { success: true, data: json?.data || json };
      } catch {
        // try next
      }
    }
    return { success: false, error: { message: 'Koneksi ke server Kesiswaan gagal' } };
  },

  previewTemplate: async (id, format = 'html', values = null, titleFallback = 'Pratinjau_Template') => {
    const currentUser = tokenStorage.getUser();
    const userId = currentUser?.id || '';
    const token = tokenStorage.getToken();
    const bases = getKesiswaanApiBases();
    let res = null;
    for (const base of bases) {
      try {
        const candidate = await fetch(
          `${base}/kurikulum/templates/${encodeURIComponent(id)}/preview?format=${encodeURIComponent(format)}`,
          {
            method: 'POST',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json',
              ...(userId ? { 'X-User-Id': userId } : {}),
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify({ format, ...(values ? { values } : {}) }),
          }
        );
        if (candidate.ok) {
          res = candidate;
          break;
        }
      } catch {
        // try next
      }
    }
    if (!res || !res.ok) {
      throw new Error(`Gagal memuat pratinjau template (${res?.status || 'NETWORK'})`);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    if (format === 'html') {
      window.open(url, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(url), 15000);
      return;
    }
    const disp = res.headers.get('Content-Disposition') || '';
    const match = disp.match(/filename="?([^"]+)"?/i);
    const ct = res.headers.get('Content-Type') || '';
    const defaultExt = ct.includes('spreadsheetml') ? '.xlsx' : '.docx';
    const a = document.createElement('a');
    a.href = url;
    a.download =
      match?.[1] ||
      `${String(titleFallback || 'Pratinjau_Template').replace(/[^a-zA-Z0-9_-]+/g, '_')}${defaultExt}`;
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

  listCPReferences: async ({ subjectCode = '', subjectName = '', fase = 'D' } = {}) => {
    const q = new URLSearchParams();
    if (subjectCode) q.set('subject_code', subjectCode);
    if (subjectName) q.set('subject_name', subjectName);
    if (fase) q.set('fase', fase);
    const qs = q.toString();
    return fetchKurikulumJson(`/kurikulum/cp-references${qs ? `?${qs}` : ''}`);
  },

  listAssistantSessions: async ({ documentId = '' } = {}) => {
    const q = new URLSearchParams();
    if (documentId) q.set('document_id', documentId);
    const qs = q.toString();
    return fetchKurikulumJson(`/kurikulum/assistant/sessions${qs ? `?${qs}` : ''}`);
  },

  createAssistantSession: async (payload) =>
    fetchKurikulumJson('/kurikulum/assistant/sessions', {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    }),

  createModulFromATP: async (payload) =>
    fetchKurikulumJson('/kurikulum/assistant/sessions/from-atp', {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    }),

  generateModulSection: async (sessionId, payload) =>
    fetchKurikulumJson(`/kurikulum/assistant/sessions/${encodeURIComponent(sessionId)}/modul-section`, {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    }),

  getAssistantSession: async (id) =>
    fetchKurikulumJson(`/kurikulum/assistant/sessions/${encodeURIComponent(id)}`),

  sendAssistantChat: async (id, payload) =>
    fetchKurikulumJson(`/kurikulum/assistant/sessions/${encodeURIComponent(id)}/chat`, {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    }),

  applyAssistantProposal: async (id, messageId) =>
    fetchKurikulumJson(
      `/kurikulum/assistant/sessions/${encodeURIComponent(id)}/proposals/${encodeURIComponent(messageId)}/apply`,
      { method: 'POST' }
    ),

  dismissAssistantProposal: async (id, messageId) =>
    fetchKurikulumJson(
      `/kurikulum/assistant/sessions/${encodeURIComponent(id)}/proposals/${encodeURIComponent(messageId)}/dismiss`,
      { method: 'POST' }
    ),

  saveAssistantDraft: async (id, payload) =>
    fetchKurikulumJson(`/kurikulum/assistant/sessions/${encodeURIComponent(id)}/draft`, {
      method: 'PUT',
      body: JSON.stringify(payload || {}),
    }),

  approveAssistantSession: async (id) =>
    fetchKurikulumJson(`/kurikulum/assistant/sessions/${encodeURIComponent(id)}/approve`, {
      method: 'POST',
    }),

  finalizeAssistantSession: async (id) =>
    fetchKurikulumJson(`/kurikulum/assistant/sessions/${encodeURIComponent(id)}/finalize`, {
      method: 'POST',
    }),

  saveAssistantSession: async (id) =>
    fetchKurikulumJson(`/kurikulum/assistant/sessions/${encodeURIComponent(id)}/save`, {
      method: 'POST',
    }),

  createNewAssistantVersion: async (id) =>
    fetchKurikulumJson(`/kurikulum/assistant/sessions/${encodeURIComponent(id)}/new-version`, {
      method: 'POST',
    }),

  listPrincipalApprovals: async (status = '') => {
    const qs = status ? `?status=${encodeURIComponent(status)}` : '';
    return fetchKurikulumJson(`/kurikulum/principal/approvals${qs}`);
  },

  reviewPrincipalApproval: async (docId, payload) =>
    fetchKurikulumJson(`/kurikulum/documents/${encodeURIComponent(docId)}/principal-approve`, {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    }),

  listDocumentVersions: async (docId) =>
    fetchKurikulumJson(`/kurikulum/documents/${encodeURIComponent(docId)}/versions`),

  downloadDocumentVersion: async (docId, version = 1, format = 'docx', fallbackName = 'Perangkat_Ajar') => {
    const currentUser = tokenStorage.getUser();
    const userId = currentUser?.id || '';
    const token = tokenStorage.getToken();
    const bases = getKesiswaanApiBases();
    const lowerFmt = String(format || 'docx').toLowerCase() === 'pdf' ? 'pdf' : 'docx';
    let res = null;
    for (const base of bases) {
      try {
        const candidate = await fetch(
          `${base}/kurikulum/documents/${encodeURIComponent(docId)}/versions/${encodeURIComponent(version)}/download?format=${encodeURIComponent(lowerFmt)}`,
          {
            method: 'GET',
            credentials: 'include',
            headers: {
              ...(userId ? { 'X-User-Id': userId } : {}),
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
          }
        );
        if (candidate.ok) {
          res = candidate;
          break;
        }
      } catch {
        // try next
      }
    }
    if (!res || !res.ok) {
      throw new Error(`Gagal mengunduh berkas ${lowerFmt.toUpperCase()} (${res?.status || 'NETWORK'})`);
    }
    const disposition = res.headers.get('Content-Disposition') || '';
    const match = disposition.match(/filename="([^"]+)"/i);
    const filename =
      match?.[1] || `${String(fallbackName || 'Perangkat_Ajar').replace(/[^a-zA-Z0-9._-]+/g, '_')}-v${version}.${lowerFmt}`;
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

  generateAssistantPackage: async (sessionId) =>
    fetchKurikulumJson(`/kurikulum/assistant/sessions/${encodeURIComponent(sessionId)}/generate-package`, {
      method: 'POST',
    }),

  listAssistantPackages: async (sessionId) =>
    fetchKurikulumJson(`/kurikulum/assistant/sessions/${encodeURIComponent(sessionId)}/packages`),

  listAdminCPReferences: async (params = {}) => {
    const qs = new URLSearchParams();
    if (params.subject_code) qs.set('subject_code', params.subject_code);
    if (params.subject_name) qs.set('subject_name', params.subject_name);
    if (params.fase) qs.set('fase', params.fase);
    if (params.verification_status) qs.set('verification_status', params.verification_status);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return fetchKurikulumJson(`/kurikulum/cp-references/admin${suffix}`);
  },

  importCPReferences: async (items = []) =>
    fetchKurikulumJson('/kurikulum/cp-references/import', {
      method: 'POST',
      body: JSON.stringify({ items }),
    }),

  verifyCPReferences: async (ids = []) =>
    fetchKurikulumJson('/kurikulum/cp-references/verify', {
      method: 'POST',
      body: JSON.stringify({ ids }),
    }),

  downloadPackageFile: async (packageId, docType = 'ZIP', fallbackName = 'Paket_Perangkat_Ajar.zip') => {
    const currentUser = tokenStorage.getUser();
    const userId = currentUser?.id || '';
    const token = tokenStorage.getToken();
    const bases = getKesiswaanApiBases();
    let res = null;
    for (const base of bases) {
      try {
        const candidate = await fetch(
          `${base}/kurikulum/packages/${encodeURIComponent(packageId)}/download?doc_type=${encodeURIComponent(docType)}`,
          {
            method: 'GET',
            credentials: 'include',
            headers: {
              ...(userId ? { 'X-User-Id': userId } : {}),
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
          }
        );
        if (candidate.ok) {
          res = candidate;
          break;
        }
      } catch {
        // try next
      }
    }
    if (!res || !res.ok) {
      throw new Error(`Gagal mengunduh berkas paket (${res?.status || 'NETWORK'})`);
    }
    const disposition = res.headers.get('Content-Disposition') || '';
    const match = disposition.match(/filename="([^"]+)"/i);
    const filename = match?.[1] || fallbackName;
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
};
