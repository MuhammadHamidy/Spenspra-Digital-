import { tokenStorage } from '@/lib/common/tokenStorage';
import { getDynamicAppUrl } from '@/lib/common/urlHelper';

function apiBasesFor(app) {
  const bases = [];
  if (app === 'rapor') {
    if (process.env.NEXT_PUBLIC_RAPOR_API_URL) bases.push(process.env.NEXT_PUBLIC_RAPOR_API_URL);
    bases.push(`${getDynamicAppUrl(process.env.NEXT_PUBLIC_RAPOR_URL, 'rapor')}/api`);
    if (typeof window !== 'undefined' && (window.location.hostname.includes('localhost') || window.location.hostname === '127.0.0.1')) {
      bases.push('http://localhost:8082/api');
    }
  } else if (app === 'perpus') {
    if (process.env.NEXT_PUBLIC_PERPUS_API_URL) bases.push(process.env.NEXT_PUBLIC_PERPUS_API_URL);
    bases.push(`${getDynamicAppUrl(process.env.NEXT_PUBLIC_PERPUS_URL, 'perpus')}/api`);
    if (typeof window !== 'undefined' && (window.location.hostname.includes('localhost') || window.location.hostname === '127.0.0.1')) {
      bases.push('http://localhost:8083/api');
    }
  } else if (app === 'elearning') {
    if (process.env.NEXT_PUBLIC_ELEARNING_API_URL) bases.push(process.env.NEXT_PUBLIC_ELEARNING_API_URL);
    bases.push(`${getDynamicAppUrl(process.env.NEXT_PUBLIC_ELEARNING_URL || process.env.NEXT_PUBLIC_BELAJAR_URL, 'belajar')}/api`);
    if (typeof window !== 'undefined' && (window.location.hostname.includes('localhost') || window.location.hostname === '127.0.0.1')) {
      bases.push('http://localhost:8084/api');
    }
  } else if (app === 'kesiswaan') {
    if (process.env.NEXT_PUBLIC_KESISWAAN_API_URL) bases.push(process.env.NEXT_PUBLIC_KESISWAAN_API_URL);
    const isLocal =
      typeof window !== 'undefined' &&
      (window.location.hostname.includes('localhost') || window.location.hostname === '127.0.0.1');
    if (isLocal) {
      bases.push('http://localhost:8085/api/kesiswaan');
    } else if (typeof window !== 'undefined') {
      bases.push(`${window.location.origin}/api/kesiswaan`);
    }
    const kesiswaanUrl = getDynamicAppUrl(process.env.NEXT_PUBLIC_KESISWAAN_URL, 'kesiswaan');
    if (kesiswaanUrl && !(isLocal && kesiswaanUrl.includes(':3005'))) {
      bases.push(`${kesiswaanUrl}/api/kesiswaan`);
    }
    if (isLocal) {
      bases.push('http://localhost:8085/api/kesiswaan');
    }
  }
  return [...new Set(bases.map((b) => String(b || '').replace(/\/+$/, '')).filter(Boolean))];
}

async function fetchFromApp(app, endpoint) {
  const token = tokenStorage.getToken();
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  for (const base of apiBasesFor(app)) {
    try {
      const res = await fetch(`${base}${cleanEndpoint}`, { headers });
      if (!res.ok && res.status === 404) continue;
      const json = await res.json();
      if (json && typeof json === 'object') {
        return json;
      }
    } catch {
      // Coba endpoint kandidat berikutnya
    }
  }
  return { success: false, data: null };
}

export const executiveApi = {
  fetchAllFivePillars: async () => {
    const [
      checklistRes,
      docsRes,
      foldersRes,
      journalsRes,
      dutyRes,
      waLogsRes,
      perpusMonRes,
      cbtSummaryRes,
      cbtExamsRes,
      tatibSumRes,
      achievementsRes,
      literarySumRes,
      literaryPubRes,
    ] = await Promise.allSettled([
      fetchFromApp('kesiswaan', '/kurikulum/monitoring/checklist'),
      fetchFromApp('kesiswaan', '/kurikulum/documents'),
      fetchFromApp('kesiswaan', '/kurikulum/folders'),
      fetchFromApp('kesiswaan', '/presensi/journals'),
      fetchFromApp('kesiswaan', '/presensi/duty-schedules'),
      fetchFromApp('kesiswaan', '/presensi/wa/logs'),
      fetchFromApp('perpus', '/monitoring/summary'),
      fetchFromApp('elearning', '/elearning/exams/channels/summary'),
      fetchFromApp('elearning', '/elearning/exams'),
      fetchFromApp('kesiswaan', '/ketertiban/summary'),
      fetchFromApp('kesiswaan', '/ketertiban/achievements'),
      fetchFromApp('perpus', '/literary-works/summary'),
      fetchFromApp('perpus', '/literary-works/published'),
    ]);

    const val = (r) => (r.status === 'fulfilled' ? r.value : null);

    return {
      pilar1Kurikulum: {
        checklist: val(checklistRes)?.data || null,
        documents: Array.isArray(val(docsRes)?.data) ? val(docsRes).data : [],
        folders: Array.isArray(val(foldersRes)?.data) ? val(foldersRes).data : [],
      },
      pilar2Presensi: {
        journals: Array.isArray(val(journalsRes)?.data) ? val(journalsRes).data : [],
        dutySchedules: Array.isArray(val(dutyRes)?.data) ? val(dutyRes).data : [],
        waLogs: Array.isArray(val(waLogsRes)?.data) ? val(waLogsRes).data : [],
      },
      pilar3Perpus: val(perpusMonRes)?.data || {
        total_active_loans: 0,
        total_overdue_loans: 0,
        today_visitors: 0,
        total_all_visits: 0,
        total_books: 0,
        total_members: 0,
        top_borrowed_books: [],
        monthly_visit_trend: [],
      },
      pilar4CbtKesiswaan: {
        channelsSummary: val(cbtSummaryRes)?.data || {},
        exams: Array.isArray(val(cbtExamsRes)?.data) ? val(cbtExamsRes).data : [],
        tatibSummary: val(tatibSumRes)?.data || {
          total_violations: 0,
          warning_students_count: 0,
          total_achievements: 0,
        },
        achievements: Array.isArray(val(achievementsRes)?.data) ? val(achievementsRes).data : [],
      },
      pilar5KaryaTulis: {
        summary: val(literarySumRes)?.data || {
          total_published: 0,
          total_pending: 0,
          total_reads: 0,
        },
        published: Array.isArray(val(literaryPubRes)?.data) ? val(literaryPubRes).data : [],
      },
    };
  },
};
