import { tokenStorage } from '@/lib/common/tokenStorage';
import { getDynamicAppUrl } from '@/lib/common/urlHelper';

const FETCH_TIMEOUT_MS = 8000;

function apiBasesFor(app) {
  const isLocal =
    typeof window !== 'undefined' &&
    (window.location.hostname.includes('localhost') || window.location.hostname === '127.0.0.1');
  const bases = [];

  if (app === 'kesiswaan') {
    if (process.env.NEXT_PUBLIC_KESISWAAN_API_URL) bases.push(process.env.NEXT_PUBLIC_KESISWAAN_API_URL);
    if (isLocal) bases.push('http://localhost:8085/api/kesiswaan');
    else if (typeof window !== 'undefined') bases.push(`${window.location.origin}/api/kesiswaan`);
    const dynamic = getDynamicAppUrl(process.env.NEXT_PUBLIC_KESISWAAN_URL, 'kesiswaan');
    if (dynamic && !(isLocal && dynamic.includes(':3005'))) bases.push(`${dynamic}/api/kesiswaan`);
  } else if (app === 'perpus') {
    if (process.env.NEXT_PUBLIC_PERPUS_API_URL) bases.push(process.env.NEXT_PUBLIC_PERPUS_API_URL);
    if (isLocal) bases.push('http://localhost:8083/api');
    const dynamic = getDynamicAppUrl(process.env.NEXT_PUBLIC_PERPUS_URL, 'perpus');
    if (dynamic && !(isLocal && dynamic.includes('.localhost'))) bases.push(`${dynamic}/api`);
  } else if (app === 'elearning') {
    if (process.env.NEXT_PUBLIC_ELEARNING_API_URL) bases.push(process.env.NEXT_PUBLIC_ELEARNING_API_URL);
    if (isLocal) bases.push('http://localhost:8084/api');
    const dynamic = getDynamicAppUrl(
      process.env.NEXT_PUBLIC_ELEARNING_URL || process.env.NEXT_PUBLIC_BELAJAR_URL,
      'belajar'
    );
    if (dynamic && !(isLocal && dynamic.includes('.localhost'))) bases.push(`${dynamic}/api`);
  } else if (app === 'rapor') {
    if (process.env.NEXT_PUBLIC_RAPOR_API_URL) bases.push(process.env.NEXT_PUBLIC_RAPOR_API_URL);
    if (isLocal) bases.push('http://localhost:8082/api');
    const dynamic = getDynamicAppUrl(process.env.NEXT_PUBLIC_RAPOR_URL, 'rapor');
    if (dynamic && !(isLocal && dynamic.includes('.localhost'))) bases.push(`${dynamic}/api`);
  }

  return [...new Set(bases.map((b) => String(b || '').replace(/\/+$/, '')).filter(Boolean))];
}

async function fetchWithTimeout(url, options = {}, timeoutMs = FETCH_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchFromApp(app, endpoint) {
  const token = tokenStorage.getToken();
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  let lastError = 'Layanan tidak merespons';
  for (const base of apiBasesFor(app)) {
    try {
      const res = await fetchWithTimeout(`${base}${cleanEndpoint}`, {
        method: 'GET',
        headers,
      });
      if (res.status === 404) {
        lastError = `Endpoint tidak ditemukan (${cleanEndpoint})`;
        continue;
      }
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        lastError =
          json?.error?.message ||
          (typeof json?.error === 'string' ? json.error : '') ||
          json?.message ||
          `HTTP ${res.status}`;
        continue;
      }
      if (json && typeof json === 'object') {
        return { ok: json.success !== false, data: json.data ?? json, error: json.success === false ? json?.error?.message || 'Gagal memuat data' : null };
      }
    } catch (err) {
      lastError = err?.name === 'AbortError' ? 'Waktu tunggu habis (server lambat/offline)' : err?.message || 'Koneksi gagal';
    }
  }
  return { ok: false, data: null, error: lastError };
}

export const executiveApi = {
  fetchDashboard: async (period = 'semester') => {
    const p = encodeURIComponent(period || 'semester');
    const [
      execRes,
      docsRes,
      journalsRes,
      checklistRes,
      perpusRes,
      cbtScoresRes,
      examsRes,
      literarySumRes,
      literaryPubRes,
    ] = await Promise.all([
      fetchFromApp('kesiswaan', `/executive/summary?period=${p}`),
      fetchFromApp('kesiswaan', '/kurikulum/documents'),
      fetchFromApp('kesiswaan', '/presensi/journals'),
      fetchFromApp('kesiswaan', '/kurikulum/monitoring/checklist'),
      fetchFromApp('perpus', `/monitoring/summary?period=${p}`),
      fetchFromApp('elearning', `/exams/executive-scores?period=${p}`),
      fetchFromApp('elearning', '/exams'),
      fetchFromApp('perpus', '/literary-works/summary'),
      fetchFromApp('perpus', '/literary-works/published'),
    ]);

    return {
      executive: execRes.ok ? execRes.data : null,
      documents: docsRes.ok && Array.isArray(docsRes.data) ? docsRes.data : [],
      journals: journalsRes.ok && Array.isArray(journalsRes.data) ? journalsRes.data : [],
      checklist: checklistRes.ok ? checklistRes.data : null,
      perpus: perpusRes.ok ? perpusRes.data : null,
      cbtScores: cbtScoresRes.ok ? cbtScoresRes.data : null,
      exams: examsRes.ok && Array.isArray(examsRes.data) ? examsRes.data : [],
      literary: {
        summary: literarySumRes.ok ? literarySumRes.data : null,
        published: literaryPubRes.ok && Array.isArray(literaryPubRes.data) ? literaryPubRes.data : [],
      },
      sources: {
        kesiswaan: { ok: execRes.ok, error: execRes.error },
        perpus: { ok: perpusRes.ok, error: perpusRes.error },
        cbt: { ok: cbtScoresRes.ok || examsRes.ok, error: cbtScoresRes.error || examsRes.error },
        karyaTulis: { ok: literaryPubRes.ok || literarySumRes.ok, error: literaryPubRes.error || literarySumRes.error },
      },
    };
  },

  downloadReportPdf: async (period = 'semester', payload = {}) => {
    const token = tokenStorage.getToken();
    const headers = {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
    let lastError = 'Gagal membuat laporan PDF';
    for (const base of apiBasesFor('kesiswaan')) {
      try {
        const res = await fetchWithTimeout(
          `${base}/executive/report.pdf`,
          {
            method: 'POST',
            headers,
            body: JSON.stringify({ period, ...payload }),
          },
          15000
        );
        if (!res.ok) {
          lastError = `Gagal mengunduh PDF (HTTP ${res.status})`;
          continue;
        }
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Laporan_Sekolah_${period}.pdf`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        return { ok: true };
      } catch (err) {
        lastError = err?.name === 'AbortError' ? 'Waktu pembuatan PDF habis' : err?.message || 'Koneksi gagal';
      }
    }
    throw new Error(lastError);
  },
};
