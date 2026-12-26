'use client';

import React from 'react';
import { BookOpen, BookmarkSimple, X } from '@phosphor-icons/react';
import { Badge, Button, Tile } from '@/components/ui';

export default function BookDetailModal({ book, onClose }) {
  if (!book) return null;

  return (
    <div
      className="modal-overlay"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="book-detail-modal-title"
    >
      <div className="modal modal-lg" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="modal-head">
          <div className="min-w-0">
            <h2 id="book-detail-modal-title" className="card-title m-0">
              Detail Buku
            </h2>
            <p className="modal-subtitle m-0">
              Berikut informasi lengkap dari buku yang Anda pilih
            </p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={onClose}
            aria-label="Tutup"
            className="btn-icon shrink-0"
          >
            <X size={18} weight="duotone" aria-hidden="true" />
          </Button>
        </div>

        {/* Content Body */}
        <div className="modal-body">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
            {/* Left Column: Book Cover */}
            <div className="md:col-span-4 flex justify-center items-start">
              <Tile category="perpustakaan" className="w-full max-w-xs p-2.5">
                <div className="w-full aspect-[3/4] rounded-[var(--radius-sm)] overflow-hidden bg-[var(--bg)] border border-[var(--border)]">
                  {book.cover_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={book.cover_url}
                      alt={book.judul}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-[var(--primary-soft)] text-[var(--primary)] font-semibold p-4 text-center">
                      <BookOpen size={36} weight="duotone" aria-hidden="true" />
                      <span className="text-sm">{book.judul}</span>
                    </div>
                  )}
                </div>
              </Tile>
            </div>

            {/* Right Column: Book Details */}
            <div className="md:col-span-8 flex flex-col justify-between space-y-4">
              <div>
                <div className="mb-2">
                  <Badge category="presensi">
                    <BookmarkSimple size={14} weight="duotone" aria-hidden="true" />
                    <span>Tersimpan di Katalog</span>
                  </Badge>
                </div>

                <h3 className="text-xl sm:text-2xl font-bold text-[var(--text)] uppercase tracking-tight m-0">
                  {book.judul}
                </h3>
                <p className="text-sm font-semibold italic text-[var(--text-muted)] mt-1 mb-4 uppercase">
                  {book.penulis}
                </p>

                <p className="text-sm text-[var(--text-muted)] leading-relaxed mb-5">
                  {book.deskripsi ||
                    'Dalam kehidupan berbangsa dan bernegara selalu saja ditemukan tarik ulur antara kekuasaan, hukum, dan demokrasi yang bersumber pada keserakahan terhadap kekuasaan.'}
                </p>

                <div className="kv-panel">
                  <h4 className="section-heading">Informasi Detail</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5">
                    <div className="kv-row">
                      <span className="text-[var(--text-muted)]">Judul Seri</span>
                      <span className="font-semibold text-[var(--text)]">-</span>
                    </div>
                    <div className="kv-row">
                      <span className="text-[var(--text-muted)]">Kategori</span>
                      <span className="font-semibold text-[var(--text)]">
                        {book.kategori || 'Umum'}
                      </span>
                    </div>
                    <div className="kv-row">
                      <span className="text-[var(--text-muted)]">Jenis</span>
                      <span className="font-semibold text-[var(--text)]">
                        {book.jenis || 'NON-FIKSI'}
                      </span>
                    </div>
                    <div className="kv-row">
                      <span className="text-[var(--text-muted)]">Barcode</span>
                      <span className="font-semibold text-[var(--text)]">
                        {book.barcode || 'LIB-BK-001'}
                      </span>
                    </div>
                    <div className="kv-row">
                      <span className="text-[var(--text-muted)]">Bahasa</span>
                      <span className="font-semibold text-[var(--text)]">Indonesia</span>
                    </div>
                    <div className="kv-row">
                      <span className="text-[var(--text-muted)]">Status Stok</span>
                      <Badge tone={book.tersedia ? 'success' : 'danger'}>
                        {book.tersedia ? `Tersedia (${book.stok} eksemplar)` : 'Tidak Tersedia'}
                      </Badge>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="modal-foot">
          <Button variant="primary" onClick={onClose}>
            Tutup
          </Button>
        </div>
      </div>
    </div>
  );
}
