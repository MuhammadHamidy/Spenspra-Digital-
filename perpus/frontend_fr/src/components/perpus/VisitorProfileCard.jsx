'use client';

import React from 'react';
import {
  ArrowRight,
  ArrowsClockwise,
  Books,
  CheckCircle,
  IdentificationCard,
  QrCode,
  User,
  WarningCircle,
} from '@phosphor-icons/react';
import { Badge, Button, Panel, Tile } from '@/components/ui';

export default function VisitorProfileCard({
  selectedPurpose,
  activeBarcodeMode = 'PINJAM',
  detectedStudent,
  setDetectedStudent,
  barcodeScanError,
  setBarcodeScanError,
  handleCompleteAttendanceOnly,
  setCurrentScreen,
  handleResetBarcodeScan,
}) {
  const isGuestOrClass = selectedPurpose === 'PEMBELAJARAN' || selectedPurpose === 'TAMU';
  const activeLoans = detectedStudent?.activeLoans || [];

  return (
    <Panel
      className="lg:col-span-5 flex flex-col justify-between"
      title="Profil Siswa / Anggota"
      icon={<IdentificationCard size={20} weight="duotone" aria-hidden="true" />}
      badges={
        <Badge tone={detectedStudent ? 'success' : 'primary'}>
          {detectedStudent ? 'Terverifikasi' : 'Menunggu Scan'}
        </Badge>
      }
    >
      <div className="space-y-4">
        {detectedStudent ? (
          <div className="space-y-4">
            <Tile category="siswa" className="flex flex-col items-center text-center space-y-3">
              {/* Photo or Initials */}
              <div className="w-20 h-20 rounded-full border-2 border-[var(--success)] bg-[var(--surface)] flex items-center justify-center overflow-hidden">
                {detectedStudent.photo ? (
                  <img
                    src={detectedStudent.photo}
                    alt={detectedStudent.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-[var(--primary)] text-[var(--surface)] flex items-center justify-center text-xl font-bold">
                    {detectedStudent.name ? detectedStudent.name.slice(0, 2).toUpperCase() : 'SP'}
                  </div>
                )}
              </div>

              {/* Name & Class Badges */}
              <div className="space-y-1.5 w-full">
                <h4 className="text-lg font-bold text-[var(--text)] m-0">
                  {detectedStudent.name}
                </h4>
                <div className="flex items-center justify-center gap-2 flex-wrap">
                  <Badge category="siswa" className="tabular-nums">
                    NISN / NIP: {detectedStudent.identityNumber || detectedStudent.id}
                  </Badge>
                  <Badge category="perpus">
                    {detectedStudent.className || 'Civitas Sekolah'}
                  </Badge>
                </div>
              </div>

              {detectedStudent.hasActiveSessionToday && (
                <Badge category="perpus">
                  <CheckCircle size={14} weight="duotone" aria-hidden="true" />
                  <span>
                    Sesi Hari Ini Aktif • Hadir{' '}
                    {detectedStudent.activeSessionTime
                      ? `pukul ${detectedStudent.activeSessionTime}`
                      : 'hari ini'}
                  </span>
                </Badge>
              )}
            </Tile>

            {/* Active Loans Section */}
            <div className="kv-panel text-left">
              <div className="kv-row">
                <span className="list-title flex items-center gap-1.5 m-0">
                  <Books
                    size={16}
                    weight="duotone"
                    className="text-[var(--primary)] shrink-0"
                    aria-hidden="true"
                  />
                  <span>Buku yang Sedang Dipinjam ({activeLoans.length})</span>
                </span>
                <span className="hint font-semibold tabular-nums m-0">
                  Maks: {detectedStudent.maxBorrowLimit || 3} Buku
                </span>
              </div>

              {activeLoans.length > 0 ? (
                <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
                  {activeLoans.map((loan, idx) => (
                    <Tile
                      key={loan.id || idx}
                      category={loan.status === 'OVERDUE' ? 'danger' : 'akademik'}
                      className="p-3 space-y-1"
                    >
                      <p className="list-title line-clamp-1 m-0">
                        {loan.book_title || 'Buku Perpustakaan'}
                      </p>
                      <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-muted)] tabular-nums">
                        <span>{loan.barcode}</span>
                        <span
                          className={
                            loan.status === 'OVERDUE'
                              ? 'text-[var(--danger)] font-semibold'
                              : 'text-[var(--text-muted)]'
                          }
                        >
                          Jatuh tempo:{' '}
                          {loan.due_date
                            ? new Date(loan.due_date).toLocaleDateString('id-ID')
                            : '-'}
                        </span>
                      </div>
                    </Tile>
                  ))}
                </div>
              ) : (
                <div className="py-2 text-center space-y-0.5">
                  <p className="list-title m-0">Tidak ada pinjaman buku aktif</p>
                  <p className="hint m-0">
                    {activeBarcodeMode === 'KEMBALI'
                      ? 'Siswa ini tidak memiliki tanggungan buku yang perlu dikembalikan.'
                      : `Siswa dapat meminjam hingga ${detectedStudent.maxBorrowLimit || 3} buku.`}
                  </p>
                </div>
              )}
            </div>
          </div>
        ) : (
          <Tile category="akademik" className="flex flex-col items-center text-center py-6 space-y-3">
            <span className="tile__icon" aria-hidden="true">
              <QrCode size={28} weight="duotone" />
            </span>
            <div className="space-y-1">
              <p className="list-title m-0">Belum Ada Akun yang Dipindai</p>
              <p className="card-subtitle max-w-[260px] mx-auto m-0">
                Arahkan QR Code kartu pelajar/guru ke kamera pemindai, atau ketikkan NISN / NIP di
                sebelah kiri.
              </p>
            </div>
          </Tile>
        )}

        {barcodeScanError && (
          <div className="alert alert-danger text-left" role="alert">
            <WarningCircle size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0 space-y-0.5">
              <p className="font-semibold m-0">QR Code Tidak Ditemukan</p>
              <p className="text-xs m-0 leading-relaxed">{barcodeScanError}</p>
            </div>
          </div>
        )}
      </div>

      {/* Buttons: Dynamic based on selectedPurpose & activeBarcodeMode */}
      <div className="space-y-2.5 pt-2">
        <Button
          variant="primary"
          size="lg"
          disabled={!detectedStudent}
          onClick={() => {
            if (!detectedStudent) return;
            if (isGuestOrClass) {
              handleCompleteAttendanceOnly();
            } else {
              setCurrentScreen('scan');
            }
          }}
          endIcon={<ArrowRight size={16} weight="duotone" aria-hidden="true" />}
          className="w-full"
        >
          {isGuestOrClass
            ? detectedStudent?.hasActiveSessionToday
              ? 'Konfirmasi Bukti Presensi (Sesi Aktif)'
              : 'Selesaikan Presensi Kehadiran'
            : activeBarcodeMode === 'KEMBALI'
            ? 'Lanjut Ke Pengembalian Buku'
            : 'Lanjutkan Ke Pindai Buku'}
        </Button>

        {detectedStudent && (
          <Button
            variant="secondary"
            onClick={handleResetBarcodeScan}
            startIcon={<ArrowsClockwise size={16} weight="duotone" aria-hidden="true" />}
            className="w-full"
          >
            Pindai Kartu Siswa Lain
          </Button>
        )}

        {selectedPurpose === 'TAMU' && !detectedStudent && (
          <Button
            variant="secondary"
            onClick={() => {
              setDetectedStudent({
                name: 'Tamu Perpustakaan',
                id: `GUEST-${Date.now().toString().slice(-4)}`,
                memberCode: `GUEST-${Date.now().toString().slice(-4)}`,
                identityNumber: 'Pengunjung Umum',
                className: 'Kunjungan Tamu / Kedinasan',
                photo: null,
                status: 'ready',
              });
              if (setBarcodeScanError) setBarcodeScanError(null);
            }}
            startIcon={<User size={16} weight="duotone" aria-hidden="true" />}
            className="w-full"
          >
            Masuk Sebagai Tamu Umum (Tanpa Kartu)
          </Button>
        )}
      </div>
    </Panel>
  );
}
