import {
  fetchJsonWithFallback,
  getKesiswaanApiBases,
} from '@/lib/kesiswaanApi';
import { tokenStorage } from '@/lib/tokenStorage';

function fetchWaJson(endpoint, options = {}) {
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
