import { tokenStorage } from '@/lib/common/tokenStorage';

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080/api';

async function fetchComponentJson(endpoint, options = {}) {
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

export const COMPONENT_SOURCE_OPTIONS = [
  { value: 'MANUAL', label: 'Input Manual' },
  { value: 'CBT_UH', label: 'CBT — Spenspra Belajar (UH)' },
  { value: 'CBT_UTS', label: 'CBT — Ujian UTS / ASTS' },
  { value: 'CBT_UAS', label: 'CBT — Ujian UAS / ASAS' },
  { value: 'CBT_TKA', label: 'CBT — Ujian TKA' },
];

export const DEFAULT_GRADE_COMPONENTS = [
  { component_code: 'TUGAS', component_label: 'Tugas Harian & Proyek', weight_pct: 20, source_type: 'MANUAL', display_order: 1 },
  { component_code: 'KEAKTIFAN', component_label: 'Keaktifan & Sikap Belajar', weight_pct: 10, source_type: 'MANUAL', display_order: 2 },
  { component_code: 'UH', component_label: 'Ulangan Harian (UH)', weight_pct: 20, source_type: 'CBT_UH', display_order: 3 },
  { component_code: 'UTS', component_label: 'UTS / ASTS', weight_pct: 20, source_type: 'CBT_UTS', display_order: 4 },
  { component_code: 'UAS', component_label: 'UAS / ASAS', weight_pct: 30, source_type: 'CBT_UAS', display_order: 5 },
];

export function computeClientWeightedScore(configs = [], scoresByCode = {}, kkm = 75) {
  let weightedSum = 0;
  let hasAny = false;

  for (const cfg of configs) {
    const code = String(cfg.component_code || '').toUpperCase().trim();
    const raw = scoresByCode[code];
    if (raw === '' || raw === null || raw === undefined) continue;
    const num = Number(raw);
    if (Number.isNaN(num) || num < 0) continue;
    hasAny = true;
    weightedSum += num * (Number(cfg.weight_pct || 0) / 100);
  }

  if (!hasAny) {
    return { finalScore: null, predicate: '-', isPassed: false };
  }

  const finalScore = Math.round(weightedSum * 100) / 100;
  let predicate = 'D';
  if (finalScore >= 86) predicate = 'A';
  else if (finalScore >= 76) predicate = 'B';
  else if (finalScore >= 66) predicate = 'C';

  return {
    finalScore,
    predicate,
    isPassed: finalScore >= (Number(kkm) || 75),
  };
}

export const gradeComponentsApi = {
  getConfig: async ({ academicYear, semester, subjectCode, subjectName, className }) => {
    const q = new URLSearchParams({
      academic_year: academicYear || '',
      semester: semester || '',
      subject_code: subjectCode || '',
      subject_name: subjectName || '',
      class_name: className || '',
    });
    return fetchComponentJson(`/grades/components/config?${q.toString()}`);
  },

  saveConfig: async (payload) => {
    return fetchComponentJson('/grades/components/config', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  getGrid: async ({ academicYear, semester, subjectCode, subjectName, className, kkm = 75 }) => {
    const q = new URLSearchParams({
      academic_year: academicYear || '',
      semester: semester || '',
      subject_code: subjectCode || '',
      subject_name: subjectName || '',
      class_name: className || '',
      kkm: String(kkm || 75),
    });
    return fetchComponentJson(`/grades/components/grid?${q.toString()}`);
  },

  saveBulk: async (payload) => {
    return fetchComponentJson('/grades/components/bulk', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
