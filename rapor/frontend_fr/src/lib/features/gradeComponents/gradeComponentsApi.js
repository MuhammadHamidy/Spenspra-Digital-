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

export function computeClientUASConversion(rows = [], nhMinRaw = 65, nhMaxRaw = 90) {
  const nhMin = Number(nhMinRaw);
  const nhMax = Number(nhMaxRaw);
  const validRange = !Number.isNaN(nhMin) && !Number.isNaN(nhMax) && nhMin >= 0 && nhMax <= 100 && nhMin < nhMax;

  let ncMin = null;
  let ncMax = null;
  let participantCount = 0;
  let zeroCount = 0;

  for (const row of rows) {
    const raw = row?.raw_score;
    if (raw === '' || raw === null || raw === undefined) continue;
    const num = Number(raw);
    if (Number.isNaN(num) || num < 0 || num > 100) continue;
    if (num === 0) {
      zeroCount++;
      continue;
    }
    const rounded = Math.round(num * 100) / 100;
    participantCount++;
    if (ncMin === null || rounded < ncMin) ncMin = rounded;
    if (ncMax === null || rounded > ncMax) ncMax = rounded;
  }

  const computedRows = rows.map((row) => {
    const raw = row?.raw_score;
    if (raw === '' || raw === null || raw === undefined) {
      return {
        ...row,
        raw_score: null,
        converted_score: null,
        is_converted: false,
        excluded_reason: 'BELUM_ADA_NILAI',
      };
    }
    const num = Number(raw);
    if (Number.isNaN(num) || num < 0 || num > 100) {
      return {
        ...row,
        converted_score: null,
        is_converted: false,
        excluded_reason: 'TIDAK_VALID',
      };
    }
    const rounded = Math.round(num * 100) / 100;
    if (rounded === 0) {
      return {
        ...row,
        raw_score: 0,
        converted_score: 0,
        is_converted: false,
        excluded_reason: 'TIDAK_UJIAN',
      };
    }
    if (!validRange || ncMin === null || ncMax === null || ncMax === ncMin) {
      return {
        ...row,
        raw_score: rounded,
        converted_score: rounded,
        is_converted: false,
        excluded_reason: '',
      };
    }
    let nk = nhMin + ((rounded - ncMin) / (ncMax - ncMin)) * (nhMax - nhMin);
    nk = Math.round(nk * 100) / 100;
    if (nk < 0) nk = 0;
    if (nk > 100) nk = 100;
    return {
      ...row,
      raw_score: rounded,
      converted_score: nk,
      is_converted: true,
      excluded_reason: '',
    };
  });

  return {
    validRange,
    ncMin,
    ncMax,
    participantCount,
    zeroCount,
    rows: computedRows,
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

  getUasConversion: async ({ academicYear, semester, subjectCode, subjectName, className }) => {
    const q = new URLSearchParams({
      academic_year: academicYear || '',
      semester: semester || '',
      subject_code: subjectCode || '',
      subject_name: subjectName || '',
      class_name: className || '',
    });
    return fetchComponentJson(`/grades/components/uas-conversion?${q.toString()}`);
  },

  applyUasConversion: async (payload) => {
    return fetchComponentJson('/grades/components/uas-conversion/apply', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  resetUasConversion: async (payload) => {
    return fetchComponentJson('/grades/components/uas-conversion/reset', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  downloadGradeJournalPDF: async ({ academicYear, semester, subjectCode, subjectName, className, kkm = 75 }) => {
    const q = new URLSearchParams({
      academic_year: academicYear || '',
      semester: semester || '',
      subject_code: subjectCode || '',
      subject_name: subjectName || '',
      class_name: className || '',
      kkm: String(kkm || 75),
    });
    const currentUser = tokenStorage.getUser();
    const userId = currentUser?.id || '';
    const token = tokenStorage.getToken();
    const headers = {
      ...(userId ? { 'X-User-Id': userId } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
    const candidates = [BASE_URL];
    if (typeof window !== 'undefined' && (window.location.hostname.includes('localhost') || window.location.hostname === '127.0.0.1')) {
      if (!candidates.includes('http://localhost:8082/api')) candidates.push('http://localhost:8082/api');
    }
    for (const base of candidates) {
      try {
        const res = await fetch(`${base}/grades/components/export-pdf?${q.toString()}`, {
          method: 'GET',
          headers,
        });
        if (!res.ok) {
          const text = await res.text();
          let msg = text || `Gagal mengunduh PDF (${res.status}).`;
          try {
            const j = JSON.parse(text);
            if (j?.error?.message || j?.message) msg = j.error?.message || j.message;
          } catch {}
          if (res.status === 404) continue;
          return { success: false, error: { message: msg } };
        }
        const blob = await res.blob();
        const disp = res.headers.get('Content-Disposition') || '';
        const match = disp.match(/filename="?([^";]+)"?/i);
        const filename = match?.[1] || 'Jurnal_Nilai.pdf';
        if (typeof window !== 'undefined') {
          const url = window.URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = filename;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => window.URL.revokeObjectURL(url), 1000);
        }
        return { success: true, filename };
      } catch {
        // Coba kandidat berikutnya
      }
    }
    return { success: false, error: { message: 'Layanan unduh PDF Jurnal Nilai belum dapat dijangkau.' } };
  },
};
