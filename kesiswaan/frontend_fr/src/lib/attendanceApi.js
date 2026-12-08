import {
  fetchJsonWithFallback,
  getKesiswaanApiBases,
  kesiswaanApi,
} from '@/lib/kesiswaanApi';
import { tokenStorage } from '@/lib/tokenStorage';

function fetchSchoolJson(endpoint, options = {}) {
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

export const attendanceApi = {
  getClasses: async () => kesiswaanApi.listClasses(),
  getCourses: async () => kesiswaanApi.listCourses(),
  getTeachers: async () => fetchSchoolJson('/school/teachers'),

  openSession: async (classId, topic, sessionNumber, teacherId = '') =>
    fetchSchoolJson('/school/sessions/open', {
      method: 'POST',
      headers: teacherId ? { 'X-User-Id': teacherId } : undefined,
      body: JSON.stringify({
        class_id: classId,
        topic: topic || 'Pembelajaran Tatap Muka',
        session_number: Number(sessionNumber) || 1,
      }),
    }),

  closeSession: async (sessionId, teacherId = '') =>
    fetchSchoolJson(`/school/sessions/${encodeURIComponent(sessionId)}/close`, {
      method: 'POST',
      headers: teacherId ? { 'X-User-Id': teacherId } : undefined,
    }),

  getSessionDetail: async (sessionId) =>
    fetchSchoolJson(`/school/sessions/${encodeURIComponent(sessionId)}`),

  getSessions: async (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return fetchSchoolJson(`/school/sessions${query ? `?${query}` : ''}`);
  },

  scanQRCode: async (sessionId, qrCodeToken) =>
    fetchSchoolJson(`/school/sessions/${encodeURIComponent(sessionId)}/scan`, {
      method: 'POST',
      body: JSON.stringify({ qr_code_token: qrCodeToken }),
    }),

  manualOverride: async (sessionId, studentId, status, notes = '') =>
    fetchSchoolJson(`/school/sessions/${encodeURIComponent(sessionId)}/attendances/${encodeURIComponent(studentId)}`, {
      method: 'PUT',
      body: JSON.stringify({ status, notes }),
    }),

  getLiveMonitoring: async () => fetchSchoolJson('/school/monitoring/live'),
};
