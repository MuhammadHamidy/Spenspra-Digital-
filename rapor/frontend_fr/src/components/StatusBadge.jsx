'use client';

import React from 'react';

const STATUS_MAP = {
  HADIR: { cls: 'badge-success', label: 'Hadir' },
  TERLAMBAT: { cls: 'badge-warning', label: 'Terlambat' },
  IZIN: { cls: 'badge-info', label: 'Izin' },
  SAKIT: { cls: 'badge-info', label: 'Sakit' },
  ALPHA: { cls: 'badge-danger', label: 'Alpha' },
  ALPA: { cls: 'badge-danger', label: 'Alpha' },
  DIPINJAM: { cls: 'badge-info', label: 'Dipinjam' },
  KEMBALI: { cls: 'badge-success', label: 'Dikembalikan' },
  TERLAMBAT_KEMBALI: { cls: 'badge-danger', label: 'Terlambat (Denda)' },
  HILANG: { cls: 'badge-danger', label: 'Buku Hilang' },
  TERSEDIA: { cls: 'badge-success', label: 'Tersedia' },
  LENGKAP: { cls: 'badge-success', label: 'Lengkap' },
  COMPLETE: { cls: 'badge-success', label: 'Lengkap' },
  BELUM_LENGKAP: { cls: 'badge-warning', label: 'Belum Lengkap' },
  INCOMPLETE: { cls: 'badge-warning', label: 'Belum Lengkap' },
  TUNTAS: { cls: 'badge-info', label: 'Tuntas KKM' },
  PASSED: { cls: 'badge-info', label: 'Tuntas KKM' },
  REMEDIAL: { cls: 'badge-danger', label: 'Remedial' },
  APPROVED: { cls: 'badge-success', label: 'Disahkan' },
  DISAHKAN: { cls: 'badge-success', label: 'Disahkan' },
  PENDING: { cls: 'badge-warning', label: 'Menunggu Pengesahan' },
  MENUNGGU: { cls: 'badge-warning', label: 'Menunggu Pengesahan' },
  REJECTED: { cls: 'badge-danger', label: 'Ditolak' },
  DITOLAK: { cls: 'badge-danger', label: 'Ditolak' },
  SUBMITTED: { cls: 'badge-primary', label: 'Diajukan' },
  DRAFT: { cls: 'badge', label: 'Draf' },
  DITUGASKAN: { cls: 'badge-info', label: 'Ditugaskan' },
  DIKUMPULKAN: { cls: 'badge-success', label: 'Sudah Dikumpulkan' },
  DINILAI: { cls: 'badge-primary', label: 'Sudah Dinilai' },
  BELUM_MULAI: { cls: 'badge', label: 'Belum Mulai' },
  SEDANG_MENGERJAKAN: { cls: 'badge-info', label: 'Mengerjakan' },
  RAGU_RAGU: { cls: 'badge-warning', label: 'Ragu-Ragu' },
  SELESAI_UJIAN: { cls: 'badge-success', label: 'Selesai' },
  TERKUNCI: { cls: 'badge-danger', label: 'Terkunci (Melanggar)' },
  OPEN: { cls: 'badge-success', label: 'Sesi Aktif' },
  CLOSED: { cls: 'badge', label: 'Sesi Ditutup' },
  UPCOMING: { cls: 'badge-info', label: 'Akan Datang' },
};

export default function StatusBadge({ status, label, className = '' }) {
  const normStatus = String(status || '').toUpperCase().replace(/[\s-]/g, '_');
  const config = STATUS_MAP[normStatus] || { cls: 'badge', label: status || '-' };
  return (
    <span className={`badge ${config.cls === 'badge' ? '' : config.cls} ${className}`.trim()}>
      {label || config.label}
    </span>
  );
}
