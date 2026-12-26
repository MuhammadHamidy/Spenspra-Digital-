import { API_BASE_URL } from '@/lib/common/config';
import { httpClient } from '@/lib/common/httpClient';
import { tokenStorage } from '@/lib/common/tokenStorage';
import { schoolPeopleApi } from '@/lib/features/schoolPeopleApi';

export const STUDENT_PORTAL_TABS = [
  {
    key: 'beranda',
    label: 'Beranda & Performa',
    shortLabel: 'Beranda',
    description: 'Ringkasan profil belajar, pintasan Spenspra Belajar & ujian CBT, serta grafik performa belajar.',
  },
  {
    key: 'profil',
    label: 'Informasi Pribadi',
    shortLabel: 'Informasi Pribadi',
    description: 'Data diri lengkap siswa serta dashboard perkembangan nilai akhir setiap semester selama bersekolah.',
  },
  {
    key: 'jadwal',
    label: 'Jadwal Pelajaran',
    shortLabel: 'Jadwal',
    description: 'Jadwal pelajaran Senin–Sabtu sesuai rombel kelas aktif beserta nama guru mapel pengampu.',
  },
  {
    key: 'jurnal',
    label: 'Jurnal Pembelajaran',
    shortLabel: 'Jurnal Pembelajaran',
    description: 'Catatan pembelajaran dari guru dan status kehadiran Anda tiap pertemuan. Pilih tanggal, minggu, atau bulan sebelumnya.',
  },
  {
    key: 'kalender',
    label: 'Kalender Pendidikan',
    shortLabel: 'Kalender',
    description: 'Agenda kegiatan sekolah, jadwal ujian, hari libur, serta kegiatan siswa resmi.',
  },
  {
    key: 'barcode',
    label: 'Kartu Barcode Siswa',
    shortLabel: 'Barcode QR',
    description: 'Kartu QR/Barcode digital resmi untuk absensi harian dan sirkulasi e-Perpustakaan.',
  },
  {
    key: 'nilai',
    label: 'Rekap Nilai Lengkap',
    shortLabel: 'Nilai',
    description: 'Rekap Tugas, Keaktifan, Ulangan Harian, UTS, UAS, hingga TKA per mata pelajaran.',
  },
  {
    key: 'sikap',
    label: 'Jurnal Penilaian Sikap',
    shortLabel: 'Jurnal Sikap',
    description: 'Catatan observasi sikap spiritual & sosial dari guru secara langsung beserta apresiasi atau tindak lanjut.',
  },
  {
    key: 'pelanggaran',
    label: 'Poin Pelanggaran',
    shortLabel: 'Ketertiban',
    description: 'Catatan pelanggaran ketertiban dan akumulasi poin kedisiplinan dari Guru BK/Tim Ketertiban.',
  },
  {
    key: 'prestasi',
    label: 'Catatan & Pendaftaran Prestasi',
    shortLabel: 'Prestasi',
    description: 'Ajukan prestasi baru untuk disetujui guru/kesiswaan atau pantau daftar kejuaraan terverifikasi.',
  },
  {
    key: 'ekskul',
    label: 'Ekstrakurikuler',
    shortLabel: 'Ekstrakurikuler',
    description: 'Lihat pembina & guru ekstrakurikuler, daftar kegiatan baru, dan kelola keanggotaan aktifmu.',
  },
  {
    key: 'bk',
    label: 'Bimbingan Konseling',
    shortLabel: 'Konseling BK',
    description: 'Jadwal booking konseling aktif serta resume dan feedback resmi dari Guru BK pembina rombel.',
  },
];

export const VALID_STUDENT_TABS = new Set(STUDENT_PORTAL_TABS.map((t) => t.key));

/**
 * Mengambil data identitas lengkap siswa aktif dari SSO (`school_people`) untuk QR Barcode dan rombel.
 */
export async function fetchMyStudentRecord(user) {
  if (!user) return null;
  const personId = String(user?.person_id || user?.personId || '').trim();
  if (personId) {
    try {
      const direct = await httpClient.get(`/master/people/${encodeURIComponent(personId)}`);
      if (direct?.data && direct.data.id) {
        return direct.data;
      }
    } catch {
      // Fallback ke daftar siswa di bawah
    }
  }

  const list = await schoolPeopleApi.list('SISWA');
  const myNisn = String(
    user?.nisn ||
      String(user?.username || '').replace(/^siswa_/i, '') ||
      String(user?.nimNip || '').replace(/^NISN\.?\s*/i, '') ||
      ''
  )
    .trim()
    .toLowerCase();
  const myId = String(user?.id || user?.person_id || '').trim();
  const myName = String(user?.fullName || user?.full_name || user?.name || '')
    .trim()
    .toLowerCase();

  return (
    list.find((p) => {
      if (!p) return false;
      if (myId && String(p.id || '').trim() === myId) return true;
      const pNisn = String(p.nisn || '').trim().toLowerCase();
      if (myNisn && pNisn && pNisn === myNisn) return true;
      return false;
    }) ||
    list.find((p) => p && myName && String(p.full_name || '').trim().toLowerCase() === myName) ||
    null
  );
}

/**
 * Mengambil gambar PNG Barcode dari endpoint terproteksi JWT SSO menggunakan Authorization header
 * dan mengembalikannya sebagai Object URL (wajib di-revoke pada cleanup React effect).
 */
export async function fetchProtectedBarcodeBlobUrl(personId, size = 280) {
  if (!personId) return null;
  const token = tokenStorage.getToken();
  const url = `${API_BASE_URL}/master/people/${encodeURIComponent(personId)}/barcode?size=${size}`;
  const res = await fetch(url, {
    method: 'GET',
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  if (!res.ok) {
    throw new Error(`Gagal memuat gambar QR Barcode (${res.status})`);
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

function getRaporApiBases() {
  const bases = [];
  if (process.env.NEXT_PUBLIC_RAPOR_API_URL) {
    bases.push(process.env.NEXT_PUBLIC_RAPOR_API_URL);
  }
  if (typeof window !== 'undefined') {
    const { hostname, protocol, origin } = window.location;
    if (hostname.includes('spenspra.com')) {
      bases.push(`${protocol}//rapor.spenspra.com/api`);
    } else if (hostname.includes('spenspra.sch.id')) {
      bases.push(`${protocol}//rapor.spenspra.sch.id/api`);
    }
    if (hostname.includes('localhost') || hostname === '127.0.0.1') {
      bases.push('http://localhost:8082/api');
      bases.push('http://localhost:8080/api');
      bases.push('http://rapor.localhost/api');
      bases.push(`${origin}/api/rapor`);
    }
  }
  bases.push('http://localhost:8082/api');
  bases.push('http://localhost:8080/api');
  return [...new Set(bases.map((b) => String(b || '').replace(/\/+$/, '')).filter(Boolean))];
}

/**
 * Mengambil rekap nilai komponen siswa (Tugas, Keaktifan, UH, UTS, UAS, TKA & Nilai Akhir)
 * langsung dari backend e-Rapor menggunakan JWT SSO RS256.
 */
export async function fetchMyStudentGradeRecap({
  academicYear = '',
  semester = '',
  nisn = '',
  className = '',
  kkm = 75,
} = {}) {
  const token = tokenStorage.getToken();
  if (!token) {
    return { subjects: [], trend: [], summary: null, kkm: Number(kkm) || 75, unavailable: true };
  }

  const qs = new URLSearchParams();
  if (academicYear) qs.set('academic_year', academicYear);
  if (semester) qs.set('semester', semester);
  if (nisn && nisn !== '-') qs.set('nisn', nisn);
  if (className && className !== '-') qs.set('class_name', className);
  if (kkm) qs.set('kkm', String(kkm));
  const query = qs.toString();

  for (const base of getRaporApiBases()) {
    try {
      const res = await fetch(`${base}/grades/components/student/me${query ? `?${query}` : ''}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });
      if (!res.ok) continue;
      const json = await res.json();
      if (json?.success && json.data) {
        return {
          subjects: Array.isArray(json.data.subjects) ? json.data.subjects : [],
          trend: Array.isArray(json.data.trend) ? json.data.trend : [],
          summary: json.data.summary || null,
          kkm: Number(json.data.kkm || kkm || 75),
          unavailable: false,
        };
      }
    } catch {
      // Coba kandidat API e-Rapor berikutnya
    }
  }

  return { subjects: [], trend: [], summary: null, kkm: Number(kkm) || 75, unavailable: true };
}

/**
 * Mengambil riwayat perkembangan nilai akhir siswa per semester selama bersekolah di SMPN 1 Prambon.
 */
export async function fetchMyStudentSemesterHistory({
  nisn = '',
  className = '',
  kkm = 75,
} = {}) {
  const token = tokenStorage.getToken();
  if (!token) {
    return { semesters: [], cumulative_average: null, total_semesters: 0, kkm: Number(kkm) || 75 };
  }

  const qs = new URLSearchParams();
  if (nisn && nisn !== '-') qs.set('nisn', nisn);
  if (className && className !== '-') qs.set('class_name', className);
  if (kkm) qs.set('kkm', String(kkm));
  const query = qs.toString();

  for (const base of getRaporApiBases()) {
    try {
      const res = await fetch(`${base}/grades/components/student/me/history${query ? `?${query}` : ''}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });
      if (!res.ok) continue;
      const json = await res.json();
      if (json?.success && json.data) {
        return json.data;
      }
    } catch {
      // Coba kandidat API berikutnya
    }
  }
  return { semesters: [], cumulative_average: null, total_semesters: 0, kkm: Number(kkm) || 75 };
}

function getKesiswaanApiBases() {
  const bases = [];
  if (process.env.NEXT_PUBLIC_KESISWAAN_API_URL) {
    bases.push(process.env.NEXT_PUBLIC_KESISWAAN_API_URL);
  }
  if (typeof window !== 'undefined') {
    const { hostname, protocol, origin } = window.location;
    if (hostname.includes('spenspra.com')) {
      bases.push(`${protocol}//kesiswaan.spenspra.com/api/kesiswaan`);
    } else if (hostname.includes('spenspra.sch.id')) {
      bases.push(`${protocol}//kesiswaan.spenspra.sch.id/api/kesiswaan`);
    }
    if (hostname.includes('localhost') || hostname === '127.0.0.1') {
      bases.push('http://localhost:8085/api/kesiswaan');
      bases.push('http://kesiswaan.localhost/api/kesiswaan');
      bases.push(`${origin}/api/kesiswaan`);
    }
  }
  bases.push('http://localhost:8085/api/kesiswaan');
  return [...new Set(bases.map((b) => String(b || '').replace(/\/+$/, '')).filter(Boolean))];
}

/**
 * Mengambil jadwal pelajaran kelas aktif siswa dari backend Kesiswaan schema presensi.
 */
export async function fetchClassLessonSchedules({
  className = '',
  academicYear = '',
  semester = '',
} = {}) {
  const token = tokenStorage.getToken();
  if (!token || !className || className === '-') {
    return { schedules: [], unavailable: false };
  }

  const qs = new URLSearchParams();
  qs.set('class_name', className);
  if (academicYear) qs.set('academic_year', academicYear);
  if (semester) qs.set('semester', semester);
  const query = qs.toString();

  for (const base of getKesiswaanApiBases()) {
    try {
      const res = await fetch(`${base}/presensi/schedules?${query}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });
      if (!res.ok) continue;
      const json = await res.json();
      if (json?.success && Array.isArray(json.data)) {
        return { schedules: json.data, unavailable: false };
      }
    } catch {
      // Coba kandidat API Kesiswaan berikutnya
    }
  }

  return { schedules: [], unavailable: true };
}


