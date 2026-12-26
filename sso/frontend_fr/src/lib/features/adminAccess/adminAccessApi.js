import { httpClient } from '@/lib/common/httpClient';

export const adminAccessApi = {
  getMyAccess: async () => {
    const res = await httpClient.get('/me/access');
    return res?.data || null;
  },

  getModules: async () => {
    const res = await httpClient.get('/admin/modules');
    return Array.isArray(res?.data) ? res.data : [];
  },

  getNotifications: async (limit = 30) => {
    const res = await httpClient.get(`/notifications?limit=${encodeURIComponent(limit)}`);
    return Array.isArray(res?.data) ? res.data : [];
  },

  markNotificationRead: async (id) => {
    await httpClient.put(`/notifications/${encodeURIComponent(id)}/read`, {});
    return true;
  },

  markAllNotificationsRead: async () => {
    await httpClient.put('/notifications/read-all', {});
    return true;
  },

  getPositionCatalog: async () => {
    const res = await httpClient.get('/admin/positions/catalog');
    return Array.isArray(res?.data) ? res.data : [];
  },

  listPositions: async (academicYear = '', positionCode = '') => {
    const q = new URLSearchParams();
    if (academicYear) q.set('academic_year', academicYear);
    if (positionCode) q.set('position_code', positionCode);
    const qs = q.toString();
    const res = await httpClient.get(`/admin/positions${qs ? `?${qs}` : ''}`);
    return Array.isArray(res?.data) ? res.data : [];
  },

  assignPosition: async (payload) => {
    const res = await httpClient.post('/admin/positions', payload);
    return res?.data || null;
  },

  deletePosition: async (id) => {
    await httpClient.delete(`/admin/positions/${encodeURIComponent(id)}`);
    return true;
  },

  getMyPositions: async () => {
    const res = await httpClient.get('/me/positions');
    return Array.isArray(res?.data) ? res.data : [];
  },
};
