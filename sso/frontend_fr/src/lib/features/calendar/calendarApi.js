import { httpClient } from '@/lib/common/httpClient';
import { tokenStorage } from '@/lib/common/tokenStorage';

export const CALENDAR_CATEGORIES = [
  { key: 'KEGIATAN', label: 'Kegiatan Sekolah', tone: 'primary' },
  { key: 'UJIAN', label: 'Jadwal Ujian / Asesmen', tone: 'secondary' },
  { key: 'LIBUR', label: 'Hari Libur & Cuti', tone: 'warning' },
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

export function defaultIsNonEffective(category) {
  return String(category || '').toUpperCase() === 'LIBUR';
}

export function toCalendarCardEvent(ev) {
  const cat = String(ev.category || 'KEGIATAN').toUpperCase();
  const isNonEff =
    typeof ev.is_non_effective === 'boolean'
      ? ev.is_non_effective
      : defaultIsNonEffective(cat);
  return {
    id: ev.id,
    title: ev.title,
    description: ev.description || '',
    category: cat,
    startDate: String(ev.start_date || '').slice(0, 10),
    endDate: String(ev.end_date || ev.start_date || '').slice(0, 10),
    startTime: ev.start_time || '',
    endTime: ev.end_time || '',
    isAllDay: Boolean(ev.is_all_day),
    isNonEffective: isNonEff,
    location: ev.location || '',
    badge: AUDIENCE_LABEL_MAP[ev.audience] || ev.audience || 'Semua Civitas',
    raw: { ...ev, is_non_effective: isNonEff },
  };
}

function getKesiswaanApiBases() {
  const bases = [];
  const envUrl = String(process.env.NEXT_PUBLIC_KESISWAAN_API_URL || '').trim().replace(/\/+$/, '');
  if (envUrl) bases.push(envUrl);
  if (typeof window !== 'undefined') {
    const { hostname, protocol } = window.location;
    if (hostname === 'localhost' || hostname === '127.0.0.1') {
      bases.push(`http://${hostname}:8085/api/kesiswaan`);
    } else {
      bases.push(`${protocol}//${hostname}/api/kesiswaan`);
    }
  } else {
    bases.push('http://localhost:8085/api/kesiswaan');
  }
  return Array.from(new Set(bases));
}

async function fetchKesiswaanCalendar(path, options = {}) {
  const token = tokenStorage.getToken();
  const user = tokenStorage.getUser();
  const headers = {
    'Content-Type': 'application/json',
    ...(user?.id ? { 'X-User-Id': user.id } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };
  let lastErr = null;
  for (const base of getKesiswaanApiBases()) {
    try {
      const res = await fetch(`${base}${path}`, {
        ...options,
        credentials: 'include',
        headers,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.success === false) {
        lastErr = new Error(json?.error?.message || json?.message || `Permintaan gagal (${res.status})`);
        continue;
      }
      return json?.data ?? json;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('Gagal terhubung ke server kurikulum/kesiswaan.');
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

  getEffectiveWeeks: async ({ academicYear = '', semester = '' } = {}) => {
    const q = new URLSearchParams();
    if (academicYear) q.set('academic_year', academicYear);
    if (semester) q.set('semester', semester);
    const qs = q.toString();
    return fetchKesiswaanCalendar(`/kurikulum/calendar/effective-weeks${qs ? `?${qs}` : ''}`);
  },

  previewEffectiveWeeks: async (calendarOverride) => {
    const data = await fetchKesiswaanCalendar('/kurikulum/allocation/calculate', {
      method: 'POST',
      body: JSON.stringify({
        academic_year: calendarOverride.academic_year || '',
        semester: calendarOverride.semester || '',
        calendar_override: calendarOverride,
        materials: [],
        reserve_jp: 0,
      }),
    });
    return data?.effective_weeks || null;
  },

  saveAndVerifyCalendar: async (payload) =>
    fetchKesiswaanCalendar('/kurikulum/calendar/review', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
