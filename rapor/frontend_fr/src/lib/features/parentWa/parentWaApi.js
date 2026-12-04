import { tokenStorage } from '@/lib/common/tokenStorage';

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080/api';

async function fetchWaJson(endpoint, options = {}) {
  const url = `${BASE_URL}${endpoint}`;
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
    const res = await fetch(url, { ...options, headers });
    return await res.json();
  } catch (err) {
    return {
      success: false,
      error: { code: 'NETWORK_ERROR', message: err.message },
    };
  }
}

export const parentWaApi = {
  getSchedules: async () => fetchWaJson('/presensi/wa/schedules'),

  saveSchedules: async (items) =>
    fetchWaJson('/presensi/wa/schedules', {
      method: 'PUT',
      body: JSON.stringify({ items }),
    }),

  getPreview: async ({ reportDate, className } = {}) => {
    const q = new URLSearchParams();
    if (reportDate) q.set('report_date', reportDate);
    if (className) q.set('class_name', className);
    const qs = q.toString();
    return fetchWaJson(`/presensi/wa/preview${qs ? `?${qs}` : ''}`);
  },

  dispatch: async ({ reportDate, className, onlyAlert } = {}) =>
    fetchWaJson('/presensi/wa/dispatch', {
      method: 'POST',
      body: JSON.stringify({
        report_date: reportDate || '',
        class_name: className || '',
        only_alert: Boolean(onlyAlert),
      }),
    }),

  getLogs: async ({ reportDate, className, status } = {}) => {
    const q = new URLSearchParams();
    if (reportDate) q.set('report_date', reportDate);
    if (className) q.set('class_name', className);
    if (status) q.set('status', status);
    const qs = q.toString();
    return fetchWaJson(`/presensi/wa/logs${qs ? `?${qs}` : ''}`);
  },

  retryLog: async (id) =>
    fetchWaJson(`/presensi/wa/logs/${encodeURIComponent(id)}/retry`, {
      method: 'POST',
    }),
};
