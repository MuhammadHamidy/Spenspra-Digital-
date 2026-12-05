export function getApiBaseUrl() {
  if (typeof window !== 'undefined') {
    const host = window.location.hostname.toLowerCase();
    if (
      host === 'spenspra.com' ||
      host === 'www.spenspra.com' ||
      host === 'sso.spenspra.com' ||
      host === 'spenspra.sch.id' ||
      host === 'www.spenspra.sch.id' ||
      host === 'sso.spenspra.sch.id'
    ) {
      return `${window.location.origin}/api`;
    }
  }
  return process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080/api';
}

export const API_BASE_URL = getApiBaseUrl();

export const USER_ROLES = {
  ADMIN: 'ADMIN',
  DOSEN: 'DOSEN',
  MAHASISWA: 'MAHASISWA',
};

export const ATTENDANCE_STATUS = {
  HADIR: 'HADIR',
  IZIN: 'IZIN',
  SAKIT: 'SAKIT',
  ALPA: 'ALPA',
};

export const ATTENDANCE_METHOD = {
  FACE_RECOGNITION: 'FACE_RECOGNITION',
  MANUAL: 'MANUAL',
  QR_CODE: 'QR_CODE',
};

export const SESSION_STATUS = {
  UPCOMING: 'UPCOMING',
  OPEN: 'OPEN',
  CLOSED: 'CLOSED',
};
