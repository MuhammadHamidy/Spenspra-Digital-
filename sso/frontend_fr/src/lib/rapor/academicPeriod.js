import { getApiBaseUrl } from '@/lib/common/config';

/**
 * Menghitung periode akademik default secara dinamis berdasarkan tanggal kalender
 * (Juli–Desember = Ganjil, Januari–Juni = Genap).
 */
export function computeCurrentAcademicPeriod(date = new Date()) {
  const y = date.getFullYear();
  const m = date.getMonth() + 1;
  if (m >= 7) {
    return {
      year: `${y}/${y + 1}`,
      semester: 'GANJIL',
      kkm: 75,
      status: 'AKTIF',
      startDate: `${y}-07-01`,
      endDate: `${y}-12-31`,
    };
  }
  return {
    year: `${y - 1}/${y}`,
    semester: 'GENAP',
    kkm: 75,
    status: 'AKTIF',
    startDate: `${y}-01-01`,
    endDate: `${y}-06-30`,
  };
}

export function getDefaultDateRangeForPeriod(year, semester) {
  const parts = String(year || '').split('/');
  let startYr = parseInt(parts[0], 10);
  if (Number.isNaN(startYr) || startYr <= 0) {
    startYr = parseInt(computeCurrentAcademicPeriod().year.split('/')[0], 10);
  }
  if (String(semester || '').toUpperCase() === 'GENAP') {
    const endYr = startYr + 1;
    return { startDate: `${endYr}-01-01`, endDate: `${endYr}-06-30` };
  }
  return { startDate: `${startYr}-07-01`, endDate: `${startYr}-12-31` };
}

export function getAcademicYearOptions(activeYear = '') {
  const baseStart = parseInt(computeCurrentAcademicPeriod().year.split('/')[0], 10);
  const set = new Set();
  for (let offset = -2; offset <= 2; offset++) {
    const y = baseStart + offset;
    set.add(`${y}/${y + 1}`);
  }
  if (activeYear && String(activeYear).trim()) {
    set.add(String(activeYear).trim());
  }
  return Array.from(set).sort();
}

export function getNextAcademicYear(year) {
  const parts = String(year || '').split('/');
  if (parts.length === 2) {
    const a = parseInt(parts[0], 10);
    const b = parseInt(parts[1], 10);
    if (!Number.isNaN(a) && !Number.isNaN(b)) {
      return `${a + 1}/${b + 1}`;
    }
  }
  const baseStart = parseInt(computeCurrentAcademicPeriod().year.split('/')[0], 10);
  return `${baseStart + 1}/${baseStart + 2}`;
}

/**
 * Utility untuk membaca Tahun Ajaran, Semester aktif, dan Standar KKM Sekolah dari pengaturan Admin.
 * Tersinkronisasi lintas domain (SSO <-> e-Rapor) melalui cookie dan localStorage.
 */
export function getSchoolAcademicPeriod() {
  const fallbackPeriod = computeCurrentAcademicPeriod();
  let year = null;
  let semester = null;
  let kkm = null;

  if (typeof document !== 'undefined') {
    const matchYear = document.cookie.match(/spenspra_academic_year=([^;]+)/);
    const matchSem = document.cookie.match(/spenspra_academic_semester=([^;]+)/);
    const matchKkm = document.cookie.match(/spenspra_school_kkm=([^;]+)/);

    if (matchYear) year = decodeURIComponent(matchYear[1]);
    if (matchSem) semester = decodeURIComponent(matchSem[1]);
    if (matchKkm) {
      const parsedKkm = Number(decodeURIComponent(matchKkm[1]));
      if (!isNaN(parsedKkm) && parsedKkm > 0) kkm = parsedKkm;
    }
  }

  if (typeof localStorage !== 'undefined') {
    try {
      if (!kkm) {
        const storedKkm = localStorage.getItem('spenspra_school_kkm');
        if (storedKkm) {
          const parsedKkm = Number(storedKkm);
          if (!isNaN(parsedKkm) && parsedKkm > 0) kkm = parsedKkm;
        }
      }

      const stored = localStorage.getItem('spenspra_academic_period');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed?.year && !year) year = parsed.year;
        if (parsed?.semester && !semester) semester = parsed.semester;
        if (parsed?.kkm && !kkm) {
          const parsedKkm = Number(parsed.kkm);
          if (!isNaN(parsedKkm) && parsedKkm > 0) kkm = parsedKkm;
        }
      }
    } catch (e) {}
  }

  return {
    year: year || fallbackPeriod.year,
    semester: (semester || fallbackPeriod.semester).toUpperCase(),
    kkm: kkm || fallbackPeriod.kkm,
  };
}

export function getSchoolKKM() {
  return getSchoolAcademicPeriod().kkm;
}

export async function syncSchoolAcademicPeriod() {
  const fallback = getSchoolAcademicPeriod();
  const ssoApiBase = process.env.NEXT_PUBLIC_SSO_API_URL || getApiBaseUrl();

  if (!ssoApiBase) return fallback;

  try {
    const response = await fetch(`${ssoApiBase.replace(/\/$/, '')}/academic-period`, {
      headers: { Accept: 'application/json' },
      credentials: 'include',
    });
    if (!response.ok) return fallback;

    const payload = await response.json();
    const serverPeriod = payload?.data || payload;
    if (!serverPeriod?.year || !serverPeriod?.semester) return fallback;

    const period = {
      ...fallback,
      ...serverPeriod,
      semester: String(serverPeriod.semester).toUpperCase(),
      kkm: Number(serverPeriod.kkm) > 0 ? Number(serverPeriod.kkm) : fallback.kkm,
    };

    if (typeof window !== 'undefined') {
      localStorage.setItem('spenspra_academic_period', JSON.stringify(period));
      localStorage.setItem('spenspra_school_kkm', String(period.kkm));

      document.cookie = `spenspra_academic_year=${encodeURIComponent(period.year)}; path=/; max-age=31536000; SameSite=Lax`;
      document.cookie = `spenspra_academic_semester=${encodeURIComponent(period.semester)}; path=/; max-age=31536000; SameSite=Lax`;
      document.cookie = `spenspra_school_kkm=${encodeURIComponent(period.kkm)}; path=/; max-age=31536000; SameSite=Lax`;
    }

    return period;
  } catch (error) {
    console.warn('Gagal menyinkronkan periode akademik:', error);
    return fallback;
  }
}
