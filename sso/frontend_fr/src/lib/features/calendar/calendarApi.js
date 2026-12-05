import { httpClient } from '@/lib/common/httpClient';

export const CALENDAR_CATEGORIES = [
  { key: 'KEGIATAN', label: 'Kegiatan Sekolah', tone: 'primary' },
  { key: 'UJIAN', label: 'Jadwal Ujian / Asesmen', tone: 'secondary' },
  { key: 'LIBUR', label: 'Hari Libur & Cuti', tone: 'danger' },
  { key: 'RAPAT', label: 'Rapat & Pembinaan', tone: 'accent' },
  { key: 'EKSKUL', label: 'Ekstrakurikuler / Lomba', tone: 'success' },
];

export const CALENDAR_AUDIENCES = [
  { key: 'ALL', label: 'Semua Civitas (Guru & Siswa)' },
  { key: 'GURU', label: 'Khusus Guru & Staf' },
  { key: 'SISWA', label: 'Khusus Siswa' },
];

export const AUDIENCE_LABEL_MAP = Object.fromEntries(
  CALENDAR_AUDIENCES.map((a) => [a.key, a.label])
);

export const CATEGORY_LABEL_MAP = Object.fromEntries(
  CALENDAR_CATEGORIES.map((c) => [c.key, c.label])
);

export function toCalendarCardEvent(ev) {
  return {
    id: ev.id,
    title: ev.title,
    description: ev.description || '',
    category: String(ev.category || 'KEGIATAN').toUpperCase(),
    startDate: String(ev.start_date || '').slice(0, 10),
    endDate: String(ev.end_date || ev.start_date || '').slice(0, 10),
    startTime: ev.start_time || '',
    endTime: ev.end_time || '',
    isAllDay: Boolean(ev.is_all_day),
    location: ev.location || '',
    badge: AUDIENCE_LABEL_MAP[ev.audience] || ev.audience || 'Semua Civitas',
    raw: ev,
  };
}

export const calendarApi = {
  listEvents: async ({ from, to, category } = {}) => {
    const q = new URLSearchParams();
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    if (category) q.set('category', category);
    const qs = q.toString();
    const res = await httpClient.get(`/calendar/events${qs ? `?${qs}` : ''}`);
    return Array.isArray(res?.data) ? res.data : [];
  },

  createEvent: async (payload) => {
    const res = await httpClient.post('/calendar/events', payload);
    return res?.data || null;
  },

  updateEvent: async (id, payload) => {
    const res = await httpClient.put(`/calendar/events/${encodeURIComponent(id)}`, payload);
    return res?.data || null;
  },

  deleteEvent: async (id) => {
    await httpClient.delete(`/calendar/events/${encodeURIComponent(id)}`);
    return true;
  },
};
