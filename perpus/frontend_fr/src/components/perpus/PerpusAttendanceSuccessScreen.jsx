'use client';

import React from 'react';
import {
  ArrowRight,
  CheckCircle,
  Clock,
  Star,
} from '@phosphor-icons/react';
import { Barcode } from '@/lib/common/barcodeGenerator';
import { Badge, Button, Panel, Tile } from '@/components/ui';

export default function PerpusAttendanceSuccessScreen({
  attendanceRecord,
  attendanceCountdown,
  handleFullResetToHome,
}) {
  if (!attendanceRecord) return null;

  return (
    <div className="w-full max-w-xl mx-auto py-4 sm:py-8">
      <Panel className="space-y-6 text-center">
        {/* Success Badge & Header Tile */}
        <Tile category="perpus" className="flex flex-col items-center text-center space-y-3">
          <span className="tile__icon" aria-hidden="true">
            <CheckCircle size={28} weight="duotone" />
          </span>
          <Badge category="perpus">KEHADIRAN BERHASIL DICATAT</Badge>
          <h2 className="page-title m-0">Selamat Datang!</h2>
          <p className="card-subtitle max-w-sm m-0">
            {attendanceRecord.purpose === 'PEMBELAJARAN'
              ? 'Presensi kegiatan pembelajaran & literasi kelas telah berhasil terekam ke sistem perpustakaan.'
              : 'Presensi buku tamu perpustakaan sekolah telah berhasil dicatat.'}
          </p>
        </Tile>

        {/* Profile Card Box */}
        <div className="kv-panel text-left space-y-4">
          <div className="flex items-center gap-3.5 pb-3 border-b border-[var(--border)]">
            <div className="w-12 h-12 rounded-full bg-[var(--primary)] text-[var(--surface)] font-bold text-base flex items-center justify-center overflow-hidden shrink-0">
              {attendanceRecord.photo ? (
                <img
                  src={attendanceRecord.photo}
                  alt="Visitor"
                  className="w-full h-full object-cover"
                />
              ) : (
                <span>{(attendanceRecord.name || 'P')[0]}</span>
              )}
            </div>
            <div className="flex-1 min-w-0">
              <h4 className="list-title text-base truncate m-0">{attendanceRecord.name}</h4>
              <p className="list-meta tabular-nums mt-0.5 m-0">
                {attendanceRecord.purpose === 'TAMU'
                  ? `Jabatan: ${attendanceRecord.jabatan || attendanceRecord.className || 'Tamu Umum'}`
                  : `NISN: ${attendanceRecord.studentId} • Kelas: ${attendanceRecord.className}`}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <span className="hint uppercase tracking-wider font-semibold block m-0">
                Tujuan Kunjungan
              </span>
              <Badge category="akademik">{attendanceRecord.purposeLabel}</Badge>
            </div>
            <div className="space-y-1">
              <span className="hint uppercase tracking-wider font-semibold block m-0">
                Waktu Presensi
              </span>
              <span className="text-sm font-semibold text-[var(--text)] tabular-nums inline-block">
                {attendanceRecord.time} WIB
              </span>
            </div>
          </div>

          {/* Barcode of student (only for non-guest) */}
          {attendanceRecord.studentId && attendanceRecord.purpose !== 'TAMU' && (
            <div className="bg-[var(--surface)] p-3 rounded-[var(--radius-sm)] border border-[var(--border)] flex flex-col items-center justify-center">
              <Barcode
                value={attendanceRecord.studentId}
                width={180}
                height={45}
                showText={true}
              />
            </div>
          )}

          <div className="pt-3 border-t border-[var(--border)] text-center">
            <span className="hint tabular-nums m-0">
              KODE PRESENSI: <strong>{attendanceRecord.id}</strong> • {attendanceRecord.date}
            </span>
          </div>
        </div>

        {/* Status Sesi Harian: Batas 1 Hari, Restart Saat Berganti Hari */}
        <div className="alert alert-success text-left">
          <Clock size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
          <span className="text-xs font-medium leading-relaxed">
            {attendanceRecord.isReusedDailySession
              ? 'Sesi Hari Ini Masih Aktif • Anda sudah tercatat hadir. Sesi berlaku 1 hari dan otomatis me-restart pada pergantian hari.'
              : 'Sesi Presensi Perpustakaan Aktif (Batas 1 Hari) • Otomatis me-restart pada pergantian hari agar dapat digunakan kembali.'}
          </span>
        </div>

        {/* Status Note: No book scan required */}
        <div className="alert alert-info text-left">
          <Star size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
          <span className="text-xs font-medium leading-relaxed">
            Anda tidak perlu memindai buku. Silakan langsung menikmati fasilitas perpustakaan.
          </span>
        </div>

        {/* Action: Selesai & Kembali ke Beranda */}
        <div className="space-y-2 pt-1">
          <Button
            variant="primary"
            size="lg"
            onClick={handleFullResetToHome}
            endIcon={<ArrowRight size={16} weight="duotone" aria-hidden="true" />}
            className="w-full"
          >
            SELESAI &amp; KEMBALI KE AWAL
          </Button>
          <p className="hint m-0">
            Tekan tombol di atas untuk kembali ke menu awal
          </p>
        </div>
      </Panel>
    </div>
  );
}
