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

export const SCHOOL_DAYS = [
  { value: 1, label: 'Senin' },
  { value: 2, label: 'Selasa' },
  { value: 3, label: 'Rabu' },
  { value: 4, label: 'Kamis' },
  { value: 5, label: 'Jumat' },
  { value: 6, label: 'Sabtu' },
];

export const ATTENDANCE_STATUSES = [
  { code: 'HADIR', label: 'Hadir', badgeClass: 'bg-success-50 text-success-800 border-success-300' },
  { code: 'SAKIT', label: 'Sakit', badgeClass: 'bg-secondary-100 text-secondary-1000 border-secondary-300' },
  { code: 'IZIN', label: 'Izin', badgeClass: 'bg-primary-100 text-primary-800 border-primary-300' },
  { code: 'ALPHA', label: 'Alpha', badgeClass: 'bg-danger-50 text-danger-500 border-[#E6B8B3]' },
  { code: 'TERLAMBAT', label: 'Terlambat', badgeClass: 'bg-accent-100 text-accent-1000 border-accent-300' },
  { code: 'BOLOS', label: 'Bolos', badgeClass: 'bg-danger-50 text-danger-500 border-[#E6B8B3]' },
  { code: 'DISPENSASI', label: 'Dispensasi', badgeClass: 'bg-neutral-100 text-neutral-700 border-neutral-300' },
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
