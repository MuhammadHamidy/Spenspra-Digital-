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
    };
  }
  return {
    year: `${y - 1}/${y}`,
    semester: 'GENAP',
    kkm: 75,
  };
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
