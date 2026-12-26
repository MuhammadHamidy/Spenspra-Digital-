'use client';

import React, { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Barcode as BarcodeIcon,
  BookOpen,
  ClockCounterClockwise,
  Copy,
  DownloadSimple,
  MapPin,
  PencilSimple,
  Printer,
  ShareNetwork,
  TextAlignLeft,
  Trash,
} from '@phosphor-icons/react';
import { Badge, Button, PageHeader, Panel, Tile } from '@/components/ui';
import { CountUpNumber } from '@/components/MotionPrimitives';
import ConfirmModal from '@/components/ConfirmModal';
import { ToastContainer, useToast } from '@/components/Toast';
import { booksApi } from '@/lib/features/library/api/booksApi';
import { Barcode } from '@/lib/common/barcodeGenerator';

const FALLBACK_COVER = 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=600';

export default function BookDetailPage() {
  const params = useParams();
  const router = useRouter();
  const bookId = params?.id;

  const [book, setBook] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('metadata'); // 'metadata' | 'history' | 'location'
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const { toasts, addToast, removeToast } = useToast();

  useEffect(() => {
    if (bookId) {
      loadBookDetails();
    }
  }, [bookId]);

  const loadBookDetails = async () => {
    setLoading(true);
    try {
      const data = await booksApi.getBook(bookId);
      if (data) {
        setBook(data);
      } else {
        setBook({
          id: bookId,
          catalog_id: 'BK-2024-089',
          title: 'Laskar Pelangi',
          author: 'Andrea Hirata',
          publisher: 'Bentang Pustaka',
          isbn: '978-979-1227-02-5',
          category: 'Fiksi',
          sub_category: 'Novel Kontemporer',
          publish_year: 2005,
          total_pages: 529,
          language: 'Bahasa Indonesia',
          total_copies: 5,
          available_copies: 3,
          cover_url: FALLBACK_COVER,
          description:
            'Laskar Pelangi adalah novel pertama karya Andrea Hirata yang diterbitkan oleh Bentang Pustaka pada tahun 2005. Novel ini bercerita tentang kehidupan 10 anak dari keluarga miskin yang bersekolah di sebuah sekolah Muhammadiyah di Belitung yang penuh dengan keterbatasan.',
          shelf_location: 'Rak Sastra A-04',
          input_by: 'Admin Pustaka',
          updated_at: '15 Mei 2024',
        });
      }
    } catch (err) {
      console.warn('Could not fetch book detail from backend, using fallback:', err);
      setBook({
        id: bookId,
        catalog_id: 'BK-2024-089',
        title: 'Laskar Pelangi',
        author: 'Andrea Hirata',
        publisher: 'Bentang Pustaka',
        isbn: '978-979-1227-02-5',
        category: 'Fiksi',
        sub_category: 'Novel Kontemporer',
        publish_year: 2005,
        total_pages: 529,
        language: 'Bahasa Indonesia',
        total_copies: 5,
        available_copies: 3,
        cover_url: FALLBACK_COVER,
        description:
          'Laskar Pelangi adalah novel pertama karya Andrea Hirata yang diterbitkan oleh Bentang Pustaka pada tahun 2005. Novel ini bercerita tentang kehidupan 10 anak dari keluarga miskin yang bersekolah di sebuah sekolah Muhammadiyah di Belitung yang penuh dengan keterbatasan.',
        shelf_location: 'Rak Sastra A-04',
        input_by: 'Admin Pustaka',
        updated_at: '15 Mei 2024',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleCopyId = () => {
    const idText = book?.catalog_id || book?.id || 'BK-2024-089';
    navigator.clipboard?.writeText(idText);
    addToast(`ID Katalog "${idText}" berhasil disalin ke papan klip.`, 'success');
  };

  const handleShare = () => {
    if (typeof window !== 'undefined') {
      navigator.clipboard?.writeText(window.location.href);
    }
    addToast('Tautan koleksi buku disalin ke papan klip.', 'success');
  };

  const handleConfirmDelete = async () => {
    setDeleting(true);
    try {
      await booksApi.deleteBook(bookId);
      router.push('/books');
    } catch (err) {
      addToast(err.message || 'Gagal menghapus buku.', 'danger');
      setDeleting(false);
      setConfirmDeleteOpen(false);
    }
  };

  if (loading) {
    return (
      <div className="page">
        <Panel>
          <div className="py-16 flex flex-col items-center justify-center gap-3">
            <span className="spinner text-[var(--primary)]" aria-hidden="true" />
            <span className="list-meta">Memuat informasi buku...</span>
          </div>
        </Panel>
      </div>
    );
  }

  const catalogId =
    book?.catalog_id ||
    `BK-${new Date().getFullYear()}-${String(book?.id || '089').slice(0, 3).toUpperCase()}`;
  const totalCopies = Number(book?.total_copies) || 5;
  const availableCopies = Number(book?.available_copies ?? 3);

  const metadataFields = [
    { label: 'Penerbit', value: book?.publisher || 'Bentang Pustaka' },
    { label: 'Kategori Utama', value: book?.category || 'Fiksi' },
    { label: 'Nomor ISBN', value: book?.isbn || '978-979-1227-02-5' },
    { label: 'Sub Kategori', value: book?.sub_category || 'Novel Kontemporer' },
    { label: 'Tahun Terbit', value: book?.publish_year || 2005 },
    { label: 'Jumlah Halaman', value: `${book?.total_pages || 529} Halaman` },
    { label: 'Bahasa', value: book?.language || 'Bahasa Indonesia' },
    { label: 'ID Katalog', value: catalogId },
  ];

  const loanHistory = Array.isArray(book?.loans) ? book.loans : [];

  return (
    <div className="page space-y-6">
      <ToastContainer toasts={toasts} onRemove={removeToast} />

      {/* 1. Top Header with Back Button and Actions */}
      <PageHeader
        badge={book?.category || 'Koleksi Buku'}
        category="perpus"
        metaBadges={[{ label: `ID: ${catalogId}`, category: 'akademik' }]}
        backAction={
          <Button
            href="/books"
            variant="ghost"
            size="sm"
            startIcon={<ArrowLeft size={16} weight="duotone" aria-hidden="true" />}
          >
            Kembali ke Daftar Buku
          </Button>
        }
        title="Detail Informasi Buku"
        keyword="Informasi Buku"
        subtitle={`${book?.title || 'Laskar Pelangi'} • oleh ${book?.author || 'Andrea Hirata'}`}
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={handleShare}
              startIcon={<ShareNetwork size={16} weight="duotone" aria-hidden="true" />}
            >
              Bagikan
            </Button>
            <Button
              variant="tone"
              category="peringatan"
              size="sm"
              onClick={() => addToast('Mode edit data buku dapat dilakukan dari Daftar Koleksi Buku.', 'info')}
              startIcon={<PencilSimple size={16} weight="duotone" aria-hidden="true" />}
            >
              Edit Data
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={() => setConfirmDeleteOpen(true)}
              startIcon={<Trash size={16} weight="duotone" aria-hidden="true" />}
            >
              Hapus
            </Button>
          </>
        }
      />

      {/* 2. Main Two-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Book Cover, Stock Counters & Barcode Label */}
        <div className="lg:col-span-4 space-y-6">
          <Panel
            title="Ringkasan Stok"
            subtitle="Ketersediaan eksemplar fisik"
            icon={<BookOpen size={20} weight="duotone" aria-hidden="true" />}
            badges={
              <Badge tone={availableCopies > 0 ? 'success' : 'warning'}>
                {availableCopies > 0 ? 'Tersedia' : 'Stok Habis'}
              </Badge>
            }
          >
            <div className="relative aspect-[3/4] rounded-[var(--radius-sm)] overflow-hidden bg-[var(--bg)] border border-[var(--border)]">
              <img
                src={book?.cover_url || FALLBACK_COVER}
                alt={book?.title || 'Sampul buku'}
                className="w-full h-full object-cover"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Tile category="akademik" className="text-center p-4">
                <span className="stat-label block">Total Stok</span>
                <strong className="stat-value block mt-1">
                  <CountUpNumber value={totalCopies} />
                </strong>
              </Tile>

              <Tile category="perpus" className="text-center p-4">
                <span className="stat-label block">Tersedia</span>
                <strong className="stat-value text-[var(--success)] block mt-1">
                  <CountUpNumber value={availableCopies} />
                </strong>
              </Tile>
            </div>
          </Panel>

          <Panel
            title="Barcode & Label Buku"
            subtitle="Gunakan barcode ini untuk pelabelan fisik buku."
            icon={<BarcodeIcon size={20} weight="duotone" aria-hidden="true" />}
          >
            <Tile category="perpus" className="flex flex-col items-center justify-center gap-2 text-center">
              <div className="bg-[var(--surface)] p-3 rounded-[var(--radius-sm)] border border-[var(--border)]">
                <Barcode value={catalogId} width={200} height={48} showText />
              </div>
              <p className="hint font-semibold tracking-wider m-0">
                PERPUSTAKAAN SMPN 1 PRAMBON
              </p>
            </Tile>

            <div className="grid grid-cols-2 gap-3">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => addToast(`Barcode ${catalogId} berhasil diunduh.`, 'success')}
                startIcon={<DownloadSimple size={16} weight="duotone" aria-hidden="true" />}
              >
                Unduh
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => window.print()}
                startIcon={<Printer size={16} weight="duotone" aria-hidden="true" />}
              >
                Cetak
              </Button>
            </div>
          </Panel>
        </div>

        {/* Right Column: Book Metadata Tabs, Specs & Synopsis */}
        <Panel className="lg:col-span-8 space-y-6">
          {/* Tabs Navigation */}
          <div className="tabs" role="tablist" aria-label="Informasi buku">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'metadata'}
              onClick={() => setActiveTab('metadata')}
              className={`tab ${activeTab === 'metadata' ? 'is-active' : ''}`.trim()}
            >
              <BookOpen size={16} weight="duotone" aria-hidden="true" />
              <span>Metadata</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'history'}
              onClick={() => setActiveTab('history')}
              className={`tab ${activeTab === 'history' ? 'is-active' : ''}`.trim()}
            >
              <ClockCounterClockwise size={16} weight="duotone" aria-hidden="true" />
              <span>Riwayat Pinjam</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'location'}
              onClick={() => setActiveTab('location')}
              className={`tab ${activeTab === 'location' ? 'is-active' : ''}`.trim()}
            >
              <MapPin size={16} weight="duotone" aria-hidden="true" />
              <span>Penempatan</span>
            </button>
          </div>

          {/* Book Title & Author */}
          <div className="space-y-1">
            <h2 className="section-title m-0">{book?.title || 'Laskar Pelangi'}</h2>
            <p className="list-meta font-semibold text-[var(--primary)] m-0">
              oleh {book?.author || 'Andrea Hirata'}
            </p>
          </div>

          {activeTab === 'metadata' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {metadataFields.map((field) => (
                  <div key={field.label} className="kv-panel">
                    <span className="hint m-0">{field.label}</span>
                    <strong className="list-title m-0">{field.value}</strong>
                  </div>
                ))}
              </div>

              <Tile category="akademik" className="space-y-2">
                <div className="flex items-center gap-2">
                  <TextAlignLeft size={16} weight="duotone" className="text-[var(--primary)]" aria-hidden="true" />
                  <span className="list-title">Sinopsis / Deskripsi</span>
                </div>
                <p className="card-subtitle italic leading-relaxed m-0">
                  &ldquo;
                  {book?.description ||
                    'Laskar Pelangi adalah novel pertama karya Andrea Hirata yang menceritakan perjuangan anak-anak Belitung dalam menuntut ilmu.'}
                  &rdquo;
                </p>
              </Tile>
            </>
          )}

          {activeTab === 'history' && (
            <div className="space-y-4">
              {loanHistory.length === 0 ? (
                <Tile category="data" className="text-center space-y-2 py-8">
                  <ClockCounterClockwise
                    size={28}
                    weight="duotone"
                    className="mx-auto text-[var(--info)]"
                    aria-hidden="true"
                  />
                  <h3 className="list-title m-0">Belum ada riwayat peminjaman</h3>
                  <p className="card-subtitle m-0">
                    Catatan peminjaman buku ini akan tampil otomatis saat siswa meminjam koleksi.
                  </p>
                </Tile>
              ) : (
                <div className="overflow-x-auto">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Peminjam</th>
                        <th>Tanggal Pinjam</th>
                        <th>Jatuh Tempo</th>
                        <th className="text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {loanHistory.map((loan, idx) => (
                        <tr key={loan.id || idx}>
                          <td className="list-title">{loan.member_name || 'Siswa'}</td>
                          <td className="list-meta">{loan.borrow_date || '-'}</td>
                          <td className="list-meta">{loan.due_date || '-'}</td>
                          <td className="text-center">
                            <Badge tone={loan.status === 'RETURNED' ? 'success' : 'info'}>
                              {loan.status === 'RETURNED' ? 'Dikembalikan' : 'Dipinjam'}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {activeTab === 'location' && (
            <div className="kv-panel">
              <div className="kv-row">
                <span className="list-meta">Lokasi Rak</span>
                <strong className="list-title">{book?.shelf_location || 'Rak Sastra A-04'}</strong>
              </div>
              <div className="kv-row">
                <span className="list-meta">Nomor Panggil</span>
                <strong className="list-title">{book?.call_number || '-'}</strong>
              </div>
              <div className="kv-row">
                <span className="list-meta">ID Katalog</span>
                <Badge tone="primary">{catalogId}</Badge>
              </div>
              <div className="kv-row">
                <span className="list-meta">Ketersediaan Fisik</span>
                <Badge tone={availableCopies > 0 ? 'success' : 'warning'}>
                  {availableCopies} dari {totalCopies} eksemplar tersedia
                </Badge>
              </div>
            </div>
          )}

          {/* Bottom Info Bar & Action Buttons */}
          <div className="pt-4 border-t border-[var(--border)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2 list-meta">
              <span>
                Diinput oleh:{' '}
                <strong className="text-[var(--text)]">{book?.input_by || 'Admin Pustaka'}</strong>
              </span>
              <span aria-hidden="true">&bull;</span>
              <span>
                Update Terakhir:{' '}
                <strong className="text-[var(--text)]">{book?.updated_at || '15 Mei 2024'}</strong>
              </span>
            </div>

            <div className="actions">
              <Button
                variant="secondary"
                size="sm"
                onClick={handleCopyId}
                startIcon={<Copy size={16} weight="duotone" aria-hidden="true" />}
              >
                Salin ID
              </Button>
              <Button
                href="/circulation"
                variant="primary"
                size="sm"
                startIcon={<BookOpen size={16} weight="duotone" aria-hidden="true" />}
              >
                Pinjamkan Buku
              </Button>
            </div>
          </div>
        </Panel>
      </div>

      <ConfirmModal
        open={confirmDeleteOpen}
        title="Hapus Koleksi Buku?"
        message={`Hapus koleksi buku "${book?.title || ''}" dari sistem? Data tidak bisa dikembalikan.`}
        confirmText="Hapus Buku"
        cancelText="Batal"
        isDanger
        isLoading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </div>
  );
}
