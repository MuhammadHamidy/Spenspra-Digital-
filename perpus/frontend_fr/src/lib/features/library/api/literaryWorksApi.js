import { httpClient } from '@/lib/common/httpClient';

export const LITERARY_CATEGORIES = [
  { code: 'PUISI', label: 'Puisi' },
  { code: 'PANTUN', label: 'Pantun' },
  { code: 'CERPEN', label: 'Cerpen' },
  { code: 'POSTER', label: 'Poster' },
  { code: 'ARTIKEL', label: 'Artikel' },
  { code: 'ESAI', label: 'Esai' },
  { code: 'RESENSI', label: 'Resensi Buku' },
  { code: 'KARYA_ILMIAH', label: 'Karya Ilmiah' },
  { code: 'BUKU', label: 'Buku' },
  { code: 'KARYA_LAIN', label: 'Karya Lainnya' },
];

export function getCategoryLabel(code) {
  const key = String(code || '').toUpperCase().trim();
  const found = LITERARY_CATEGORIES.find((c) => c.code === key);
  return found ? found.label : key || 'Karya Lainnya';
}

export const CURATION_STATUS_META = {
  DRAFT: { label: 'Draft', badgeClass: 'bg-neutral-100 text-neutral-700 border-neutral-300' },
  PENDING_CURATION: { label: 'Menunggu Kurasi', badgeClass: 'bg-accent-100 text-accent-1000 border-accent-300' },
  NEED_REVISION: { label: 'Perlu Revisi', badgeClass: 'bg-secondary-100 text-secondary-1000 border-secondary-300' },
  PUBLISHED: { label: 'Terpublikasi', badgeClass: 'bg-success-50 text-success-500 border-[#B8DEC9]' },
  REJECTED: { label: 'Ditolak', badgeClass: 'bg-danger-50 text-danger-500 border-[#E6B8B3]' },
};

export const literaryWorksApi = {
  listPublished: async ({ category = '', search = '' } = {}) => {
    const q = new URLSearchParams();
    if (category) q.set('category', category);
    if (search) q.set('search', search);
    const qs = q.toString() ? `?${q.toString()}` : '';
    const res = await httpClient.get(`/literary-works/published${qs}`);
    return Array.isArray(res?.data) ? res.data : [];
  },

  getSummary: async () => {
    const res = await httpClient.get('/literary-works/summary');
    return res?.data || {
      total_published: 0,
      total_pending: 0,
      total_need_revision: 0,
      total_rejected: 0,
      total_reads: 0,
      latest_published: [],
    };
  },

  recordRead: async (id) => {
    const res = await httpClient.post(`/literary-works/${encodeURIComponent(id)}/read`, {});
    return res?.data;
  },

  listMine: async () => {
    const res = await httpClient.get('/literary-works/mine');
    return Array.isArray(res?.data) ? res.data : [];
  },

  create: async (payload) => {
    const res = await httpClient.post('/literary-works', payload);
    return res;
  },

  update: async (id, payload) => {
    const res = await httpClient.put(`/literary-works/${encodeURIComponent(id)}`, payload);
    return res;
  },

  remove: async (id) => {
    const res = await httpClient.delete(`/literary-works/${encodeURIComponent(id)}`);
    return res;
  },

  listForCuration: async ({ status = '', category = '', search = '' } = {}) => {
    const q = new URLSearchParams();
    if (status) q.set('status', status);
    if (category) q.set('category', category);
    if (search) q.set('search', search);
    const qs = q.toString() ? `?${q.toString()}` : '';
    const res = await httpClient.get(`/literary-works/curation${qs}`);
    return Array.isArray(res?.data) ? res.data : [];
  },

  curate: async (id, payload) => {
    const res = await httpClient.patch(`/literary-works/${encodeURIComponent(id)}/curate`, payload);
    return res;
  },
};
