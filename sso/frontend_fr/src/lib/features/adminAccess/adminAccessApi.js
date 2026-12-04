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

  listPermissions: async () => {
    const res = await httpClient.get('/admin/permissions');
    return Array.isArray(res?.data) ? res.data : [];
  },

  getUserPermissions: async (userId) => {
    const res = await httpClient.get(`/admin/permissions/${encodeURIComponent(userId)}`);
    return Array.isArray(res?.data) ? res.data : [];
  },

  updateUserPermissions: async (userId, permissions) => {
    const res = await httpClient.put(`/admin/permissions/${encodeURIComponent(userId)}`, {
      permissions,
    });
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
};
