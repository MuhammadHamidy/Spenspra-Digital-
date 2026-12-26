import { API_BASE_URL } from '@/lib/common/config';
import { tokenStorage } from '@/lib/common/tokenStorage';

function buildDeadlineHeaders() {
  const token = tokenStorage.getToken();
  const institutionId = tokenStorage.getInstitutionId();
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(institutionId ? { 'X-Institution-Id': institutionId } : {}),
  };
}

const STORAGE_KEY = 'spenspra_rapor_deadlines';

function getLocalDeadlines() {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw !== null) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return [];
}

function saveLocalDeadlines(list) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {}
}

export const deadlineApiAdapter = {
  getDeadlines: async () => {
    if (!tokenStorage.getToken()) {
      return getLocalDeadlines();
    }
    try {
      const res = await fetch(`${API_BASE_URL}/grades/deadlines`, {
        headers: buildDeadlineHeaders(),
        credentials: 'include',
        cache: 'no-store',
      });
      if (res.ok) {
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) {
          saveLocalDeadlines(json.data);
          return json.data;
        }
      }
    } catch (e) {
      console.warn('Backend deadlines offline, menggunakan local cache:', e.message);
    }
    return getLocalDeadlines();
  },

  saveDeadline: async (deadlineData) => {
    // 1. Simpan ke local cache terlebih dahulu
    const current = getLocalDeadlines();
    const idx = current.findIndex((d) => d.id === deadlineData.id || d.type === deadlineData.type);
    let updatedList;
    if (idx >= 0) {
      updatedList = current.map((d, i) => (i === idx ? { ...d, ...deadlineData } : d));
    } else {
      updatedList = [...current, { ...deadlineData, id: deadlineData.id || `dl-${Date.now()}` }];
    }
    saveLocalDeadlines(updatedList);

    // 2. Simpan ke backend
    try {
      const res = await fetch(`${API_BASE_URL}/grades/deadlines`, {
        method: 'POST',
        headers: buildDeadlineHeaders(),
        credentials: 'include',
        body: JSON.stringify(deadlineData),
      });
      if (res.ok) {
        const json = await res.json();
        return json.data || deadlineData;
      }
    } catch (e) {
      console.warn('Gagal sync deadline ke backend:', e.message);
    }

    return deadlineData;
  },

  deleteDeadline: async (id) => {
    // 1. Simpan ke local cache
    const current = getLocalDeadlines();
    const updatedList = current.filter((d) => d.id !== id && d.type !== id);
    saveLocalDeadlines(updatedList);

    // 2. Sync ke backend
    try {
      await fetch(`${API_BASE_URL}/grades/deadlines/${id}`, {
        method: 'DELETE',
        headers: buildDeadlineHeaders(),
        credentials: 'include',
      });
    } catch (e) {
      console.warn('Gagal sync hapus deadline ke backend:', e.message);
    }

    return updatedList;
  },
};
