import {
  fetchJsonWithFallback,
  getKesiswaanApiBases,
} from '@/lib/kesiswaanApi';
import { tokenStorage } from '@/lib/tokenStorage';

function fetchPresensiJson(endpoint, options = {}) {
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

async function downloadPresensiPdf(endpoint, params = {}, defaultFilename = 'Jurnal_Guru.pdf') {
  const q = new URLSearchParams();
  if (params.academicYear) q.set('academic_year', params.academicYear);
  if (params.semester) q.set('semester', params.semester);
  if (params.className) q.set('class_name', params.className);
  if (params.subjectCode) q.set('subject_code', params.subjectCode);
  if (params.subjectName) q.set('subject_name', params.subjectName);
  if (params.dateFrom) q.set('date_from', params.dateFrom);
  if (params.dateTo) q.set('date_to', params.dateTo);
  if (params.teacherId) q.set('teacher_id', params.teacherId);
  if (params.kkm) q.set('kkm', String(params.kkm));
  const qs = q.toString();
  const token = tokenStorage.getToken();
  const currentUser = tokenStorage.getUser();
  const headers = {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(currentUser?.id ? { 'X-User-Id': currentUser.id } : {}),
  };

  for (const base of getKesiswaanApiBases()) {
    try {
      const res = await fetch(`${base}${endpoint}${qs ? `?${qs}` : ''}`, {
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
      const filename = match?.[1] || defaultFilename;
      if (typeof window !== 'undefined') {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => window.URL.revokeObjectURL(url), 1000);
      }
      return { success: true, filename };
    } catch {
      // Coba URL berikutnya
    }
  }
  return { success: false, error: { message: 'Layanan unduh PDF belum dapat dijangkau.' } };
}

export const SCHOOL_DAYS = [
  { value: 1, label: 'Senin' },
  { value: 2, label: 'Selasa' },
  { value: 3, label: 'Rabu' },
  { value: 4, label: 'Kamis' },
  { value: 5, label: 'Jumat' },
  { value: 6, label: 'Sabtu' },
];

export const ATTENDANCE_STATUSES = [
  { code: 'HADIR', label: 'Hadir', badgeClass: 'badge-success' },
  { code: 'SAKIT', label: 'Sakit', badgeClass: 'badge-info' },
  { code: 'IZIN', label: 'Izin', badgeClass: 'badge-primary' },
  { code: 'ALPHA', label: 'Alpha', badgeClass: 'badge-danger' },
  { code: 'TERLAMBAT', label: 'Terlambat', badgeClass: 'badge-warning' },
  { code: 'BOLOS', label: 'Bolos', badgeClass: 'badge-danger' },
  { code: 'DISPENSASI', label: 'Dispensasi', badgeClass: '' },
];

export const DELIVERY_STATUSES = [
  { code: 'SELESAI', label: 'Selesai', tone: 'success' },
  { code: 'SEBAGIAN', label: 'Sebagian', tone: 'warning' },
  { code: 'BELUM', label: 'Belum', tone: 'danger' },
];

export function dayNameFromNumber(dayNum) {
  return SCHOOL_DAYS.find((d) => d.value === Number(dayNum))?.label || 'Hari Sekolah';
}

export const lessonPresensiApi = {
  getSchedules: async (params = {}) => {
    const q = new URLSearchParams();
    if (params.academicYear) q.set('academic_year', params.academicYear);
    if (params.semester) q.set('semester', params.semester);
    if (params.className) q.set('class_name', params.className);
    if (params.teacherId) q.set('teacher_id', params.teacherId);
    if (params.dayOfWeek) q.set('day_of_week', String(params.dayOfWeek));
    const qs = q.toString();
    return fetchPresensiJson(`/presensi/schedules${qs ? `?${qs}` : ''}`);
  },

  saveSchedule: async (payload) =>
    fetchPresensiJson('/presensi/schedules', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteSchedule: async (id) =>
    fetchPresensiJson(`/presensi/schedules/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  downloadLessonJournalPDF: async (params = {}) => downloadPresensiPdf('/presensi/journals/export-pdf', params, 'Jurnal_Pembelajaran.pdf'),

  downloadCombinedJournalPDF: async (params = {}) => downloadPresensiPdf('/presensi/journals/export-combined-pdf', params, 'Buku_Jurnal_Guru_Terpadu.pdf'),

  downloadScheduleTemplate: async () => {
    const bases = getKesiswaanApiBases();
    const token = tokenStorage.getToken();
    for (const base of bases) {
      try {
        const res = await fetch(`${base}/presensi/schedules/template`, {
          credentials: 'include',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (!res.ok) continue;
        const blob = await res.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'template_jadwal_spenspra.csv';
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(url);
        return { success: true };
      } catch {
        // Coba URL berikutnya
      }
    }
    return { success: false, error: { message: 'Gagal mengunduh template jadwal.' } };
  },

  importSchedulesFile: async (file, { academicYear = '', semester = '', dryRun = true } = {}) => {
    const form = new FormData();
    form.append('file', file);
    if (academicYear) form.append('academic_year', academicYear);
    if (semester) form.append('semester', semester);
    form.append('dry_run', dryRun ? 'true' : 'false');

    const bases = getKesiswaanApiBases();
    const token = tokenStorage.getToken();
    const currentUser = tokenStorage.getUser();
    const headers = {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(currentUser?.id ? { 'X-User-Id': currentUser.id } : {}),
    };
    for (const base of bases) {
      try {
        const res = await fetch(`${base}/presensi/schedules/import`, {
          method: 'POST',
          credentials: 'include',
          headers,
          body: form,
        });
        const json = await res.json().catch(() => null);
        if (res.status !== 404 && json) return json;
      } catch {
        // Coba URL berikutnya
      }
    }
    return { success: false, error: { message: 'Gagal mengunggah file jadwal.' } };
  },

  getCpTpOptions: async ({ subjectCode = '', className = '', academicYear = '', semester = '' } = {}) => {
    const q = new URLSearchParams();
    if (subjectCode) q.set('subject_code', subjectCode);
    if (className) q.set('class_name', className);
    if (academicYear) q.set('academic_year', academicYear);
    if (semester) q.set('semester', semester);
    const qs = q.toString();
    return fetchPresensiJson(`/presensi/cp-tp-options${qs ? `?${qs}` : ''}`);
  },

  getSuggestedMeetings: async ({ className = '', subjectCode = '', subjectName = '', academicYear = '', semester = '' } = {}) => {
    const q = new URLSearchParams();
    if (className) q.set('class_name', className);
    if (subjectCode) q.set('subject_code', subjectCode);
    if (subjectName) q.set('subject_name', subjectName);
    if (academicYear) q.set('academic_year', academicYear);
    if (semester) q.set('semester', semester);
    const qs = q.toString();
    return fetchPresensiJson(`/presensi/journals/suggested-meetings${qs ? `?${qs}` : ''}`);
  },

  getDutySchedules: async (params = {}) => {
    const q = new URLSearchParams();
    if (params.academicYear) q.set('academic_year', params.academicYear);
    if (params.semester) q.set('semester', params.semester);
    if (params.dayOfWeek) q.set('day_of_week', String(params.dayOfWeek));
    const qs = q.toString();
    return fetchPresensiJson(`/presensi/duty-schedules${qs ? `?${qs}` : ''}`);
  },

  getTodayDutyStatus: async ({ sessionDate, academicYear, semester } = {}) => {
    const q = new URLSearchParams();
    if (sessionDate) q.set('session_date', sessionDate);
    if (academicYear) q.set('academic_year', academicYear);
    if (semester) q.set('semester', semester);
    const qs = q.toString();
    return fetchPresensiJson(`/presensi/duty-schedules/today${qs ? `?${qs}` : ''}`);
  },

  saveDutySchedule: async (payload) =>
    fetchPresensiJson('/presensi/duty-schedules', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteDutySchedule: async (id) =>
    fetchPresensiJson(`/presensi/duty-schedules/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getJournals: async (params = {}) => {
    const q = new URLSearchParams();
    if (params.sessionDate) q.set('session_date', params.sessionDate);
    if (params.className) q.set('class_name', params.className);
    if (params.subjectCode) q.set('subject_code', params.subjectCode);
    if (params.teacherId) q.set('teacher_id', params.teacherId);
    if (params.academicYear) q.set('academic_year', params.academicYear);
    if (params.semester) q.set('semester', params.semester);
    const qs = q.toString();
    return fetchPresensiJson(`/presensi/journals${qs ? `?${qs}` : ''}`);
  },

  openJournal: async (payload) =>
    fetchPresensiJson('/presensi/journals/open', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getJournalDetail: async (id) =>
    fetchPresensiJson(`/presensi/journals/${encodeURIComponent(id)}`),

  saveJournalAttendances: async (id, payload) =>
    fetchPresensiJson(`/presensi/journals/${encodeURIComponent(id)}/attendances`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  scanStudentQR: async (id, token) =>
    fetchPresensiJson(`/presensi/journals/${encodeURIComponent(id)}/scan`, {
      method: 'POST',
      body: JSON.stringify({ token }),
    }),

  closeJournal: async (id) =>
    fetchPresensiJson(`/presensi/journals/${encodeURIComponent(id)}/close`, {
      method: 'POST',
    }),

  getWalasRecap: async ({ className, academicYear, semester }) => {
    const q = new URLSearchParams({
      class_name: className || '',
      academic_year: academicYear || '',
      semester: semester || '',
    });
    return fetchPresensiJson(`/presensi/walas-recap?${q.toString()}`);
  },

  syncWalasRecap: async ({ className, academicYear, semester }) =>
    fetchPresensiJson('/presensi/walas-sync', {
      method: 'POST',
      body: JSON.stringify({
        class_name: className || '',
        academic_year: academicYear || '',
        semester: semester || '',
      }),
    }),
};
