'use client';

import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowsClockwise,
  BookBookmark,
  BookOpen,
  Books,
  Camera,
  CheckCircle,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import CameraBarcodeScanner from '@/components/perpus/CameraBarcodeScanner';
import { Badge, Button, PageHeader, Panel, Tile } from '@/components/ui';

export default function PerpusBookScanScreen({
  currentScreen,
  detectedStudent,
  activeBarcodeMode,
  setActiveBarcodeMode,
  handleFullResetToAttendance,
  handleBarcodeDetected,
  isProcessingBarcode,
  barcodeScanSuccess,
  barcodeScanError,
  manualBarcodeInput,
  setManualBarcodeInput,
  handleAddManualBarcode,
  presetBarcodes = [],
  handleConfirmTransaction,
  scannedBooks = [],
  handleRemoveBook,
  handleReturnBookDirectly,
}) {
  void currentScreen;
  void presetBarcodes;

  const isReturnMode = activeBarcodeMode === 'KEMBALI';

  return (
    <div className="w-full max-w-6xl mx-auto space-y-5">
      {/* Title Header + Mode Tabs */}
      <PageHeader
        category={isReturnMode ? 'presensi' : 'siswa'}
        badge={isReturnMode ? 'Pengembalian Buku' : 'Peminjaman Buku'}
        title="Pindai Buku"
        keyword="Buku"
        subtitle={
          detectedStudent
            ? `Anggota aktif: ${detectedStudent.name} (${detectedStudent.id})`
            : 'Silakan scan barcode buku satu per satu untuk memulai transaksi.'
        }
        actions={
          <div className="tabs border-b-0" role="tablist" aria-label="Mode sirkulasi buku">
            <button
              type="button"
              role="tab"
              aria-selected={activeBarcodeMode === 'PINJAM'}
              onClick={() => setActiveBarcodeMode('PINJAM')}
              className={`tab rounded-none! ${activeBarcodeMode === 'PINJAM' ? 'is-active' : ''}`}
            >
              <BookBookmark size={16} weight="duotone" aria-hidden="true" />
              <span>Mode Pinjam</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeBarcodeMode === 'KEMBALI'}
              onClick={() => setActiveBarcodeMode('KEMBALI')}
              className={`tab rounded-none! ${activeBarcodeMode === 'KEMBALI' ? 'is-active' : ''}`}
            >
              <ArrowsClockwise size={16} weight="duotone" aria-hidden="true" />
              <span>Mode Kembali</span>
            </button>
          </div>
        }
      />

      {/* Borrower Identification Banner */}
      {detectedStudent && (
        <Panel>
          <Tile
            category="perpus"
            className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-full border-2 border-[var(--success)] overflow-hidden bg-[var(--surface)] shrink-0 flex items-center justify-center">
                {detectedStudent.photo ? (
                  <img
                    src={detectedStudent.photo}
                    alt={detectedStudent.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-[var(--primary)] text-[var(--surface)] flex items-center justify-center font-bold text-sm">
                    {detectedStudent.name?.slice(0, 2).toUpperCase() || 'SIS'}
                  </div>
                )}
              </div>
              <div className="min-w-0 space-y-1">
                <Badge category="perpus">
                  <CheckCircle size={14} weight="duotone" aria-hidden="true" />
                  <span>Identitas Siswa Terverifikasi (Barcode)</span>
                </Badge>
                <h3 className="list-title text-base truncate m-0">{detectedStudent.name}</h3>
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge category="siswa" className="tabular-nums">
                    NISN: {detectedStudent.identityNumber || detectedStudent.id}
                  </Badge>
                  <Badge category="perpus">Kelas: {detectedStudent.className || 'Siswa'}</Badge>
                </div>
              </div>
            </div>

            <Button
              variant="secondary"
              size="sm"
              onClick={handleFullResetToAttendance}
              startIcon={<ArrowLeft size={16} weight="duotone" aria-hidden="true" />}
              className="shrink-0"
            >
              Ganti Siswa
            </Button>
          </Tile>
        </Panel>
      )}

      {/* Main Grid: Barcode Camera Scanner (Left) & Scanned Cart (Right) */}
      <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left Column: Barcode Scanner Viewfinder */}
        <Panel
          className="lg:col-span-7 flex flex-col justify-between"
          title="Pemindai Barcode Buku"
          icon={<Camera size={20} weight="duotone" aria-hidden="true" />}
        >
          <div className="space-y-4">
            <div className="viewfinder w-full">
              <CameraBarcodeScanner
                onScan={handleBarcodeDetected}
                disabled={isProcessingBarcode}
              />
            </div>

            {barcodeScanSuccess && (
              <div className="alert alert-success" role="status">
                <CheckCircle size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
                <span>{barcodeScanSuccess}</span>
              </div>
            )}
            {barcodeScanError && (
              <div className="alert alert-danger" role="alert">
                <WarningCircle size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
                <span>{barcodeScanError}</span>
              </div>
            )}

            <form onSubmit={handleAddManualBarcode} className="flex gap-2">
              <input
                type="text"
                value={manualBarcodeInput}
                onChange={(e) => setManualBarcodeInput(e.target.value)}
                placeholder="Atau ketik barcode buku manual (LIB-BK-...)..."
                aria-label="Input barcode buku manual"
                className="input flex-1 tabular-nums"
              />
              <Button
                type="submit"
                variant="secondary"
                loading={isProcessingBarcode}
                disabled={!manualBarcodeInput.trim() || isProcessingBarcode}
              >
                Cek Buku
              </Button>
            </form>
          </div>
        </Panel>

        {/* Right Column: Scanned Book List & Active Loans */}
        <Panel
          className="lg:col-span-5 flex flex-col justify-between"
          title={isReturnMode ? 'Buku Pinjaman Aktif' : 'Daftar Buku Terpindai'}
          icon={<Books size={20} weight="duotone" aria-hidden="true" />}
          badges={
            <Badge category={isReturnMode ? 'presensi' : 'siswa'} className="tabular-nums">
              {isReturnMode
                ? `${detectedStudent?.activeLoans?.length || 0} Buku Dipinjam`
                : `${scannedBooks.length} Buku`}
            </Badge>
          }
        >
          <div className="flex-1">
            {/* In KEMBALI mode: Show books currently borrowed by this student */}
            {isReturnMode && (
              <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
                {(detectedStudent?.activeLoans || []).length === 0 ? (
                  <Tile category="perpus" className="py-10 text-center space-y-3">
                    <div className="flex justify-center">
                      <span className="tile__icon" aria-hidden="true">
                        <CheckCircle size={24} weight="duotone" />
                      </span>
                    </div>
                    <div className="space-y-1 max-w-[240px] mx-auto">
                      <p className="list-title m-0">Tidak Ada Tanggungan Buku</p>
                      <p className="hint m-0 leading-relaxed">
                        Siswa ini tidak memiliki buku pinjaman aktif di perpustakaan.
                      </p>
                    </div>
                  </Tile>
                ) : (
                  (detectedStudent?.activeLoans || []).map((loan, idx) => (
                    <Tile
                      key={loan.id || idx}
                      category={loan.status === 'OVERDUE' ? 'danger' : 'presensi'}
                      className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Badge category="akademik" className="tabular-nums">
                            {loan.barcode}
                          </Badge>
                          <Badge category={loan.status === 'OVERDUE' ? 'danger' : 'perpus'}>
                            {loan.status === 'OVERDUE' ? 'TERLAMBAT' : 'DIPINJAM'}
                          </Badge>
                        </div>
                        <h4 className="list-title line-clamp-1 m-0">
                          {loan.book_title || 'Buku Koleksi Perpustakaan'}
                        </h4>
                        <div className="flex items-center gap-2 text-xs text-[var(--text-muted)] tabular-nums">
                          <span>
                            Pinjam:{' '}
                            {loan.borrow_date
                              ? new Date(loan.borrow_date).toLocaleDateString('id-ID')
                              : '-'}
                          </span>
                          <span>•</span>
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
                      </div>

                      <Button
                        variant="tone"
                        category="presensi"
                        size="sm"
                        onClick={() => {
                          if (handleReturnBookDirectly) {
                            handleReturnBookDirectly({
                              barcode: loan.barcode,
                              title: loan.book_title || 'Buku Perpustakaan',
                              author: loan.book_author || '-',
                              borrowDate: loan.borrow_date
                                ? new Date(loan.borrow_date).toLocaleDateString('id-ID')
                                : '-',
                              dueDate: loan.due_date
                                ? new Date(loan.due_date).toLocaleDateString('id-ID')
                                : '-',
                            });
                          } else {
                            handleBarcodeDetected(loan.barcode);
                          }
                        }}
                        className="shrink-0"
                      >
                        Kembalikan Buku
                      </Button>
                    </Tile>
                  ))
                )}
              </div>
            )}

            {/* In PINJAM mode: Show scanned books waiting to be borrowed */}
            {!isReturnMode && (
              <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
                {scannedBooks.length === 0 ? (
                  <Tile category="akademik" className="py-10 text-center space-y-3">
                    <div className="flex justify-center">
                      <span className="tile__icon" aria-hidden="true">
                        <BookOpen size={24} weight="duotone" />
                      </span>
                    </div>
                    <div className="space-y-1 max-w-[240px] mx-auto">
                      <p className="list-title m-0">Belum Ada Buku Dipindai</p>
                      <p className="hint m-0 leading-relaxed">
                        Arahkan barcode pada buku yang ingin dipinjam ke kamera pemindai di sebelah
                        kiri.
                      </p>
                    </div>
                  </Tile>
                ) : (
                  scannedBooks.map((b, idx) => (
                    <Tile
                      key={`${b.barcode}-${idx}`}
                      category="siswa"
                      className="p-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Badge category="siswa" className="tabular-nums">
                            {b.barcode}
                          </Badge>
                          <Badge category="akademik">PINJAM</Badge>
                        </div>
                        <h4 className="list-title line-clamp-1 m-0">{b.title}</h4>
                        <p className="list-meta truncate m-0">{b.author}</p>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleRemoveBook(idx)}
                        aria-label="Hapus buku ini"
                        title="Hapus buku ini"
                        className="btn-icon shrink-0"
                      >
                        <X size={16} weight="duotone" aria-hidden="true" />
                      </Button>
                    </Tile>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Bottom Confirmation Action (For PINJAM mode) */}
          {!isReturnMode && (
            <div className="pt-3 border-t border-[var(--border)]">
              <Button
                variant="primary"
                size="lg"
                disabled={scannedBooks.length === 0}
                onClick={() => handleConfirmTransaction('PINJAM')}
                endIcon={<ArrowRight size={16} weight="duotone" aria-hidden="true" />}
                className="w-full tabular-nums"
              >
                SELESAIKAN PEMINJAMAN ({scannedBooks.length} BUKU)
              </Button>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
