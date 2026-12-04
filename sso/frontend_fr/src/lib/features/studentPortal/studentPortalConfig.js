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
    key: 'jadwal',
    label: 'Jadwal Pelajaran',
    shortLabel: 'Jadwal',
    description: 'Jadwal pelajaran Senin–Sabtu sesuai rombel kelas aktif beserta nama guru mapel pengampu.',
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
    key: 'pelanggaran',
    label: 'Poin Pelanggaran',
    shortLabel: 'Tatib',
    description: 'Catatan pelanggaran tata tertib dan akumulasi poin kedisiplinan dari Guru BK/Tatib.',
  },
  {
    key: 'prestasi',
    label: 'Catatan Prestasi',
    shortLabel: 'Prestasi',
    description: 'Daftar kejuaraan, penghargaan akademik/non-akademik, dan sertifikat terverifikasi.',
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
