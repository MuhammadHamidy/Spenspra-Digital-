import { API_BASE_URL } from '@/lib/common/config';
import { httpClient } from '@/lib/common/httpClient';
import { tokenStorage } from '@/lib/common/tokenStorage';

export const BANNER_CATEGORIES = [
  { code: 'INFORMASI', label: 'Informasi', tone: 'primary' },
  { code: 'BERITA', label: 'Berita', tone: 'info' },
  { code: 'KEGIATAN', label: 'Kegiatan', tone: 'success' },
  { code: 'PENGUMUMAN', label: 'Pengumuman', tone: 'warning' },
];

export function getBannerCategoryMeta(code) {
  const key = String(code || '').toUpperCase();
  return BANNER_CATEGORIES.find((c) => c.code === key) || BANNER_CATEGORIES[0];
}

export function resolveBannerImageUrl(url) {
  const raw = String(url || '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw) || raw.startsWith('data:')) return raw;
  const origin = API_BASE_URL.replace(/\/api\/?$/, '');
  return `${origin}${raw.startsWith('/') ? raw : `/${raw}`}`;
}

export function formatBannerDate(dateStr) {
  const raw = String(dateStr || '').trim();
  if (!raw) return '';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export const bannersApi = {
  listPublic: async ({ highlighted = false, category = '' } = {}) => {
    const q = new URLSearchParams();
    if (highlighted) q.set('highlighted', 'true');
    if (category) q.set('category', category);
    const qs = q.toString() ? `?${q.toString()}` : '';
    const res = await httpClient.get(`/banners${qs}`, { noRedirect: true });
    return Array.isArray(res?.data) ? res.data : [];
  },

  listManage: async () => {
    const res = await httpClient.get('/banners/manage');
    return Array.isArray(res?.data) ? res.data : [];
  },

  create: async (payload) => {
    const res = await httpClient.post('/banners', payload);
    return res;
  },

  update: async (id, payload) => {
    const res = await httpClient.put(`/banners/${encodeURIComponent(id)}`, payload);
    return res;
  },

  remove: async (id) => {
    const res = await httpClient.delete(`/banners/${encodeURIComponent(id)}`);
    return res;
  },

  uploadImage: async (file) => {
    const formData = new FormData();
    formData.append('file', file);
    const token = tokenStorage.getToken();
    const res = await fetch(`${API_BASE_URL}/banners/upload`, {
      method: 'POST',
      credentials: 'include',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error?.message || data?.message || 'Gagal mengunggah gambar');
    }
    return data?.data?.image_url || '';
  },
};
