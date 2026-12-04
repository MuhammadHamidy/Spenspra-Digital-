import { API_BASE_URL } from '@/lib/common/config';
import { httpClient } from '@/lib/common/httpClient';
import { tokenStorage } from '@/lib/common/tokenStorage';

export const promotionApi = {
  listBatches: async () => {
    const res = await httpClient.get('/admin/promotions/batches');
    return Array.isArray(res?.data) ? res.data : [];
  },

  getBatchDetail: async (batchId) => {
    const res = await httpClient.get(`/admin/promotions/batches/${encodeURIComponent(batchId)}`);
    return res?.data || null;
  },

  autoMap: async (payload = {}) => {
    const res = await httpClient.post('/admin/promotions/auto-map', payload);
    return Array.isArray(res?.data) ? res.data : [];
  },

  dryRun: async (payload) => {
    const res = await httpClient.post('/admin/promotions/dry-run', payload);
    return res?.data || null;
  },

  execute: async (payload) => {
    const res = await httpClient.post('/admin/promotions/execute', payload);
    return res?.data || null;
  },

  rollback: async (batchId) => {
    const res = await httpClient.post(`/admin/promotions/batches/${encodeURIComponent(batchId)}/rollback`, {});
    return res?.data || null;
  },

  getStudentHistory: async (studentId) => {
    const res = await httpClient.get(`/admin/promotions/students/${encodeURIComponent(studentId)}/history`);
    return Array.isArray(res?.data) ? res.data : [];
  },

  uploadMappingExcel: async (file) => {
    const formData = new FormData();
    formData.append('file', file);
    const token = tokenStorage.getToken();
    const res = await fetch(`${API_BASE_URL}/admin/promotions/parse-excel`, {
      method: 'POST',
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: formData,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(json?.error?.message || json?.message || `Gagal membaca Excel (${res.status})`);
    }
    return json?.data || { items: [], warnings: [] };
  },

  downloadTemplateExcel: async (fromYear = '', toYear = '') => {
    const token = tokenStorage.getToken();
    const params = new URLSearchParams();
    if (fromYear) params.set('from_year', fromYear);
    if (toYear) params.set('to_year', toYear);
    const qs = params.toString() ? `?${params.toString()}` : '';
    const res = await fetch(`${API_BASE_URL}/admin/promotions/template-excel${qs}`, {
      method: 'GET',
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
    if (!res.ok) {
      throw new Error(`Gagal mengunduh template Excel (${res.status})`);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Template_Kenaikan_Kelas_${new Date().toISOString().slice(0, 10)}.xlsx`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
};
