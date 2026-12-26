'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  BookOpen,
  BookmarkSimple,
  Books,
  Info,
  WarningCircle,
} from '@phosphor-icons/react';
import Navbar from '@/components/perpus/home/Navbar';
import PerpusFooterMain from '@/components/perpus/home/PerpusFooterMain';
import { Badge, Button, PageHeader, Panel, Tile } from '@/components/ui';
import { PageBackgroundDecor } from '@/components/MotionPrimitives';
import { booksApi } from '@/lib/features/library/api/booksApi';
import { berandaApi } from '@/lib/features/beranda/berandaApi';
import { tokenStorage } from '@/lib/common/tokenStorage';

export default function DetailBukuPage() {
  const params = useParams();
  const bookId = params?.id;

  const [book, setBook] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isBookmarked, setIsBookmarked] = useState(false);
  const [user, setUser] = useState(null);

  useEffect(() => {
    const local = tokenStorage.getToken() ? tokenStorage.getUser() : null;
    if (local) {
      setUser({
        id: local.id || 'siswa-1',
        nama: local.nama || local.fullName || local.full_name || local.username || 'Siswa Spenspra',
        peran: local.peran || local.roleName || 'SISWA',
        kelas_atau_jabatan:
          local.kelas_atau_jabatan || local.className || local.kelas || 'Peserta Didik',
        foto: local.photoUrl || local.foto || null,
      });
    }
  }, []);

  const loadBookDetail = useCallback(async () => {
    if (!bookId) return;
    setLoading(true);
    setError(null);
    try {
      let data = await booksApi.getBook(bookId);

      if (!data) {
        const catalog = await berandaApi.getBuku('', 100, 0);
        data = catalog.find((b) => String(b.id) === String(bookId));
      }

      if (data) {
        setBook(data);
      } else {
        setError('Buku tidak ditemukan di katalog perpustakaan.');
      }
    } catch (err) {
      console.warn('Gagal memuat detail buku:', err);
      try {
        const catalog = await berandaApi.getBuku('', 100, 0);
        const matched = catalog.find((b) => String(b.id) === String(bookId));
        if (matched) {
          setBook(matched);
        } else {
          setError('Gagal memuat detail buku dari server. Silakan coba lagi.');
        }
      } catch {
        setError('Gagal memuat detail buku dari server. Silakan coba lagi.');
      }
    } finally {
      setLoading(false);
    }
  }, [bookId]);

  useEffect(() => {
    loadBookDetail();

    if (tokenStorage.getToken() && tokenStorage.getUser()) {
      try {
        const stored = localStorage.getItem('spenspra_lib_bookmarks');
        if (stored) {
          const parsed = JSON.parse(stored);
          if (parsed[bookId]) {
            setIsBookmarked(true);
          }
        }
      } catch {}
    } else {
      setIsBookmarked(false);
    }
  }, [bookId, loadBookDetail]);

  const handleToggleBookmark = () => {
    if (!book) return;
    const nextState = !isBookmarked;
    setIsBookmarked(nextState);

    try {
      const stored = localStorage.getItem('spenspra_lib_bookmarks');
      const list = stored ? JSON.parse(stored) : {};
      if (nextState) {
        list[book.id] = {
          id: book.id,
          judul: book.title || book.judul,
          penulis: book.author || book.penulis,
          cover_url: book.cover_url || book.cover_image,
          tersedia: book.available_copies !== undefined ? book.available_copies > 0 : true,
        };
      } else {
        delete list[book.id];
      }
      localStorage.setItem('spenspra_lib_bookmarks', JSON.stringify(list));
    } catch {}
  };

  const title = (book?.title || book?.judul || '').toUpperCase();
  const author = (book?.author || book?.penulis || '').toUpperCase();
  const coverUrl = book?.cover_url || book?.cover_image || '';
  const description =
    book?.description ||
    book?.deskripsi ||
    'Buku ini merupakan bagian dari koleksi perpustakaan resmi SMP Negeri 1 Prambon yang dapat dibaca dan dipinjam oleh civitas akademika sekolah.';

  const isAvailable =
    book?.available_copies !== undefined
      ? Number(book.available_copies) > 0
      : book?.tersedia !== undefined
        ? Boolean(book.tersedia)
        : book?.stok !== undefined
          ? Number(book.stok) > 0
          : true;

  const detailRows = [
    { label: 'Judul Seri', value: book?.series_title || '-' },
    { label: 'No. Panggil', value: book?.call_number || '-' },
    {
      label: 'Penerbit',
      value: book?.publisher
        ? `${book.publisher}${book.publish_year ? `., ${book.publish_year}` : ''}`
        : '-',
    },
    {
      label: 'Deskripsi Fisik',
      value:
        book?.physical_description || (book?.total_pages ? `${book.total_pages} hal. ; 21 cm.` : '-'),
    },
    { label: 'Bahasa', value: book?.language || 'Indonesia' },
    { label: 'ISBN/ISSN', value: book?.isbn || '-' },
    { label: 'Klasifikasi', value: book?.classification || book?.call_number || '-' },
    { label: 'Tipe Isi', value: book?.content_type || '-' },
    { label: 'Tipe Pembawa', value: book?.carrier_type || '-' },
    { label: 'Edisi', value: book?.edition || '-' },
    { label: 'Subjek', value: book?.category || book?.kategori || 'Pustaka Siswa' },
    { label: 'Info Detail Spesifik', value: book?.specific_detail || '-' },
    { label: 'Pernyataan', value: book?.statement_of_responsibility || book?.author || '-' },
  ];

  return (
    <div className="page-hero-shell flex flex-col justify-between">
      <PageBackgroundDecor />
      <Navbar user={user} />

      <main className="page flex-1">
        <PageHeader
          backAction={
            <Button
              variant="ghost"
              size="sm"
              href="/bibliografi"
              startIcon={<ArrowLeft size={16} weight="duotone" aria-hidden="true" />}
            >
              Kembali ke Bibliografi
            </Button>
          }
          category="perpus"
          badge={book?.category || book?.kategori || 'Koleksi Perpustakaan'}
          metaBadges={
            book && !loading
              ? [
                  {
                    label: isAvailable ? 'Tersedia' : 'Tidak Tersedia',
                    tone: isAvailable ? 'success' : 'danger',
                  },
                ]
              : []
          }
          title="Detail Buku"
          keyword="Buku"
          subtitle="Berikut informasi lengkap dari buku yang Anda pilih"
          actions={
            user && !loading && !error && book ? (
              <Button
                variant={isBookmarked ? 'tone' : 'secondary'}
                tone={isBookmarked ? 'warning' : 'perpus'}
                onClick={handleToggleBookmark}
                startIcon={<BookmarkSimple size={16} weight="duotone" aria-hidden="true" />}
              >
                {isBookmarked ? 'Tersimpan' : 'Simpan'}
              </Button>
            ) : null
          }
        />

        {error ? (
          <Panel
            title="Gagal Memuat Buku"
            icon={<WarningCircle size={20} weight="duotone" aria-hidden="true" />}
          >
            <Tile tone="danger" className="space-y-4">
              <div className="flex items-start gap-3">
                <span className="tile__icon" aria-hidden="true">
                  <WarningCircle size={24} weight="duotone" />
                </span>
                <div className="space-y-1">
                  <h2 className="card-title m-0">Buku Tidak Dapat Ditampilkan</h2>
                  <p className="card-subtitle m-0">{error}</p>
                </div>
              </div>
              <div className="actions">
                <Button variant="primary" onClick={loadBookDetail}>
                  Coba Lagi
                </Button>
                <Button variant="secondary" href="/bibliografi">
                  Kembali ke Bibliografi
                </Button>
              </div>
            </Tile>
          </Panel>
        ) : loading ? (
          <Panel>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
              <div className="md:col-span-4">
                <div className="skeleton aspect-[3/4] w-full" />
              </div>
              <div className="md:col-span-8 space-y-4">
                <div className="skeleton h-6 w-1/3" />
                <div className="skeleton h-8 w-3/4" />
                <div className="skeleton h-4 w-1/2" />
                <div className="skeleton h-24 w-full" />
                <div className="skeleton h-56 w-full" />
              </div>
            </div>
          </Panel>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
            <Panel
              className="md:col-span-4"
              title="Sampul & Status"
              icon={<BookOpen size={20} weight="duotone" aria-hidden="true" />}
            >
              <Tile category="perpus" className="space-y-4">
                <div className="relative w-full aspect-[3/4] rounded-[var(--radius-sm)] overflow-hidden bg-[var(--surface)] border border-[var(--border)]">
                  {coverUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={coverUrl} alt={title} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center text-[var(--text-muted)] gap-2">
                      <BookOpen size={40} weight="duotone" aria-hidden="true" />
                      <span className="list-title">{title}</span>
                    </div>
                  )}
                </div>

                <div className="kv-panel">
                  <div className="kv-row">
                    <span className="text-[var(--text-muted)]">Ketersediaan</span>
                    <Badge tone={isAvailable ? 'success' : 'danger'}>
                      {isAvailable ? 'Tersedia' : 'Tidak Tersedia'}
                    </Badge>
                  </div>
                  <div className="kv-row">
                    <span className="text-[var(--text-muted)]">No. Panggil</span>
                    <strong className="text-[var(--text)]">{book?.call_number || '-'}</strong>
                  </div>
                </div>
              </Tile>
            </Panel>

            <Panel
              className="md:col-span-8"
              title={title || 'Informasi Buku'}
              subtitle={author || 'Penulis Perpustakaan'}
              icon={<Info size={20} weight="duotone" aria-hidden="true" />}
              badges={
                <Badge tone={user && isBookmarked ? 'warning' : 'perpus'}>
                  {user && isBookmarked ? 'Di Bookmark' : 'Katalog'}
                </Badge>
              }
            >
              <Tile category="perpus" className="space-y-2">
                <h3 className="list-title m-0">Ringkasan Buku</h3>
                <p className="m-0 text-sm text-[var(--text)] leading-relaxed whitespace-pre-line">
                  {description}
                </p>
              </Tile>

              <div className="space-y-3">
                <h3 className="list-title m-0">Informasi Detail</h3>
                <div className="overflow-x-auto rounded-[var(--radius-card)] border border-[var(--border)]">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Atribut Bibliografi</th>
                        <th>Keterangan</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detailRows.map((row) => (
                        <tr key={row.label}>
                          <td className="font-medium text-[var(--text-muted)] w-48 sm:w-56">
                            {row.label}
                          </td>
                          <td className="text-[var(--text)]">{row.value}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="actions justify-between pt-2">
                <Button
                  variant="secondary"
                  href="/bibliografi"
                  startIcon={<ArrowLeft size={16} weight="duotone" aria-hidden="true" />}
                >
                  Kembali ke Bibliografi
                </Button>
                <Button
                  variant="primary"
                  href="/peminjaman"
                  startIcon={<Books size={16} weight="duotone" aria-hidden="true" />}
                >
                  Riwayat Peminjaman
                </Button>
              </div>
            </Panel>
          </div>
        )}
      </main>

      <PerpusFooterMain />
    </div>
  );
}
