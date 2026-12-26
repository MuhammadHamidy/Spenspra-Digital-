'use client';

import React from 'react';

const STATUS_CONFIG = {
  HADIR: { label: 'Hadir', cls: 'badge-success' },
  TERLAMBAT: { label: 'Terlambat', cls: 'badge-warning' },
  ALPHA: { label: 'Alpha', cls: 'badge-danger' },
  ALPA: { label: 'Alpha', cls: 'badge-danger' },
  SAKIT: { label: 'Sakit', cls: 'badge-info' },
  IZIN: { label: 'Izin', cls: 'badge-primary' },
  PENDING: { label: 'Belum Scan', cls: '' },
};

export default function AttendanceBadge({ status }) {
  const normStatus = String(status || 'PENDING').toUpperCase();
  const conf = STATUS_CONFIG[normStatus] || STATUS_CONFIG.PENDING;
  return <span className={`badge ${conf.cls}`.trim()}>{conf.label}</span>;
}
