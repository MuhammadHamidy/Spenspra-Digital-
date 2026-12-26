import { getRaporApiBase } from '@/lib/rapor/raporHttpClient';
import { tokenStorage } from '@/lib/common/tokenStorage';

const STORAGE_KEY = 'spenspra_rapor_deadlines';

function buildDeadlineHeaders() {
  const token = tokenStorage.getToken();
  const institutionId =
    typeof tokenStorage.getInstitutionId === 'function'
      ? tokenStorage.getInstitutionId()
      : 'smpn1prambon';
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(institutionId ? { 'X-Institution-Id': institutionId } : {}),
  };
}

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
    try {
      const res = await fetch(`${getRaporApiBase()}/grades/deadlines`, {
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
    const res = await fetch(`${getRaporApiBase()}/grades/deadlines`, {
      method: 'POST',
      headers: buildDeadlineHeaders(),
      credentials: 'include',
      body: JSON.stringify(deadlineData),
    });
    const text = await res.text();
    let json = {};
    try {
      json = text ? JSON.parse(text) : {};
    } catch {}
    if (!res.ok) {
      throw new Error(json?.error?.message || json?.message || `Gagal menyimpan tenggat (HTTP ${res.status})`);
    }
    const saved = json.data || deadlineData;
    const current = getLocalDeadlines();
    const idx = current.findIndex((d) => d.id === saved.id || d.type === saved.type);
    const updatedList =
      idx >= 0
        ? current.map((d, i) => (i === idx ? { ...d, ...saved } : d))
        : [...current, { ...saved, id: saved.id || `dl-${Date.now()}` }];
    saveLocalDeadlines(updatedList);
    return saved;
  },

  deleteDeadline: async (id) => {
    const res = await fetch(`${getRaporApiBase()}/grades/deadlines/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: buildDeadlineHeaders(),
      credentials: 'include',
    });
    const text = await res.text();
    let json = {};
    try {
      json = text ? JSON.parse(text) : {};
    } catch {}
    if (!res.ok) {
      throw new Error(json?.error?.message || json?.message || `Gagal menghapus tenggat (HTTP ${res.status})`);
    }
    const current = getLocalDeadlines();
    const updatedList = current.filter((d) => d.id !== id && d.type !== id);
    saveLocalDeadlines(updatedList);
    return updatedList;
  },
};
