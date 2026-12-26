'use client';

import React from 'react';
import {
  CheckCircle,
  DownloadSimple,
  QrCode,
  UploadSimple,
  X,
} from '@phosphor-icons/react';
import { Badge, Button, Tile } from '@/components/ui';

export default function PerpusBookModal({
  pendingBookModal,
  setPendingBookModal,
  detectedStudent,
  isSubmittingAction,
  handleExecuteSingleAction,
}) {
  if (!pendingBookModal) return null;

  const hasRealCover = Boolean(
    pendingBookModal.coverUrl &&
      !pendingBookModal.coverUrl.includes('unsplash.com/photo-1544716278-ca5e3f4abd8c')
  );

  return (
    <div className="modal-overlay">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="book-modal-title"
        className="modal modal-lg"
      >
        {/* Modal Header */}
        <div className="modal-head">
          <div className="flex items-center gap-3 min-w-0">
            <span className="panel-head__icon" aria-hidden="true">
              <QrCode size={20} weight="duotone" />
            </span>
            <div className="min-w-0">
              <h3 id="book-modal-title" className="card-title m-0 truncate">
                Konfirmasi Sirkulasi Buku
              </h3>
              <p className="modal-subtitle truncate m-0">
                Buku terverifikasi di database perpustakaan
              </p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setPendingBookModal(null)}
            disabled={isSubmittingAction}
            aria-label="Tutup"
            className="btn-icon shrink-0"
          >
            <X size={18} weight="duotone" aria-hidden="true" />
          </Button>
        </div>

        {/* Modal Body */}
        <div className="modal-body">
          {/* Borrower Profile Pill (Matches verified student card) */}
          {detectedStudent && (
            <Tile category="perpus" className="p-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-full bg-[var(--primary)] text-[var(--surface)] flex items-center justify-center text-xs font-bold shrink-0">
                  {detectedStudent.name?.slice(0, 2).toUpperCase() || 'S'}
                </div>
                <div className="min-w-0">
                  <p className="hint uppercase tracking-wider font-semibold m-0">
                    Identitas Peminjam (Terverifikasi)
                  </p>
                  <p className="list-title truncate m-0">{detectedStudent.name}</p>
                  <p className="hint tabular-nums truncate m-0">
                    NISN: {detectedStudent.identityNumber || detectedStudent.id} • Kelas:{' '}
                    {detectedStudent.className || 'Siswa'}
                  </p>
                </div>
              </div>
              <Badge category="perpus" className="shrink-0">
                <CheckCircle size={14} weight="duotone" aria-hidden="true" />
                <span>Terverifikasi</span>
              </Badge>
            </Tile>
          )}

          {/* Book Info Card with Responsive Horizontal Layout */}
          <div className="kv-panel">
            <div className="flex flex-row items-start gap-4">
              {/* Cover: Image if exists, else solid primary spine mockup */}
              <div className="w-20 h-28 rounded-[var(--radius-sm)] overflow-hidden shrink-0 border border-[var(--border)] bg-[var(--primary)]">
                {hasRealCover ? (
                  <img
                    src={pendingBookModal.coverUrl}
                    alt={pendingBookModal.title}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-[var(--primary)] text-[var(--surface)] p-2 flex flex-col justify-between border-l-4 border-[var(--primary-soft)]">
                    <span className="text-[9px] text-[var(--primary-soft)] line-clamp-1">
                      {pendingBookModal.category || 'Umum'}
                    </span>
                    <span className="text-[10px] font-bold leading-tight line-clamp-3 uppercase">
                      {pendingBookModal.title}
                    </span>
                    <span className="text-[8px] text-[var(--primary-soft)] tabular-nums line-clamp-1">
                      {pendingBookModal.barcode}
                    </span>
                  </div>
                )}
              </div>

              {/* Descriptions & Specs */}
              <div className="flex-1 space-y-2 min-w-0 text-left">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <Badge category="siswa" className="tabular-nums">
                    {pendingBookModal.barcode}
                  </Badge>
                  <Badge category="akademik" className="tabular-nums">
                    ISBN: {pendingBookModal.isbn && pendingBookModal.isbn !== '-' ? pendingBookModal.isbn : '-'}
                  </Badge>
                  <Badge category={pendingBookModal.status === 'AVAILABLE' ? 'perpus' : 'presensi'}>
                    {pendingBookModal.status === 'AVAILABLE' ? 'Tersedia' : pendingBookModal.status}
                  </Badge>
                </div>

                <h4 className="list-title text-base leading-snug line-clamp-2 m-0">
                  {pendingBookModal.title}
                </h4>

                <div className="text-xs text-[var(--text-muted)] space-y-0.5">
                  <p className="line-clamp-1 m-0">
                    <span>Penulis:</span>{' '}
                    <strong className="text-[var(--text)]">{pendingBookModal.author}</strong>
                  </p>
                  {pendingBookModal.publisher && pendingBookModal.publisher !== '-' && (
                    <p className="line-clamp-1 m-0">
                      <span>Penerbit:</span>{' '}
                      <span className="text-[var(--text)]">{pendingBookModal.publisher}</span>
                      {pendingBookModal.publishYear && pendingBookModal.publishYear !== '-' && (
                        <span className="tabular-nums"> ({pendingBookModal.publishYear})</span>
                      )}
                    </p>
                  )}
                  {pendingBookModal.callNumber && pendingBookModal.callNumber !== '-' && (
                    <p className="m-0 tabular-nums">
                      <span>No. Panggil:</span>{' '}
                      <Badge category="akademik" className="tabular-nums">
                        {pendingBookModal.callNumber}
                      </Badge>
                    </p>
                  )}
                  {pendingBookModal.category && pendingBookModal.category !== 'Umum' && (
                    <p className="line-clamp-1 m-0">
                      <span>Kategori:</span>{' '}
                      <span className="text-[var(--text)]">{pendingBookModal.category}</span>
                    </p>
                  )}
                </div>

                <div className="pt-2 border-t border-[var(--border)] grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="hint uppercase block m-0">Tanggal Transaksi</span>
                    <span className="font-semibold text-[var(--text)] tabular-nums">
                      {pendingBookModal.borrowDate}
                    </span>
                  </div>
                  <div>
                    <span className="hint uppercase block m-0">Tenggat Kembali</span>
                    <span className="font-semibold text-[var(--primary)] tabular-nums">
                      {pendingBookModal.dueDate}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="modal-foot flex-col items-stretch gap-2">
          <div className="grid grid-cols-2 gap-3 w-full">
            <Button
              variant="primary"
              loading={isSubmittingAction}
              disabled={isSubmittingAction}
              onClick={() => handleExecuteSingleAction(pendingBookModal, 'PINJAM')}
              startIcon={<DownloadSimple size={16} weight="duotone" aria-hidden="true" />}
              className="w-full"
            >
              PINJAM BUKU
            </Button>

            <Button
              variant="tone"
              category="presensi"
              loading={isSubmittingAction}
              disabled={isSubmittingAction}
              onClick={() => handleExecuteSingleAction(pendingBookModal, 'KEMBALI')}
              startIcon={<UploadSimple size={16} weight="duotone" aria-hidden="true" />}
              className="w-full"
            >
              KEMBALIKAN
            </Button>
          </div>

          <Button
            variant="ghost"
            size="sm"
            disabled={isSubmittingAction}
            onClick={() => setPendingBookModal(null)}
            className="w-full"
          >
            Batalkan &amp; Scan Barcode Lain
          </Button>
        </div>
      </div>
    </div>
  );
}
