'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  BookOpen,
  BookmarkSimple,
  Books,
  CaretDown,
  CaretLeft,
  CaretRight,
  Check,
  MagnifyingGlass,
  WarningCircle,
} from '@phosphor-icons/react';
import Navbar from '@/components/perpus/home/Navbar';
import PerpusFooterMain from '@/components/perpus/home/PerpusFooterMain';
import BookCard from '@/components/perpus/BookCard';
import { Badge, Button, PageHeader, Panel, StatCard, Tile } from '@/components/ui';
import { PageBackgroundDecor } from '@/components/MotionPrimitives';
import { booksApi } from '@/lib/features/library/api/booksApi';
import { berandaApi } from '@/lib/features/beranda/berandaApi';
import { tokenStorage } from '@/lib/common/tokenStorage';

const PAGE_SIZE = 15;
const GENRE_OPTIONS = [
  { value: '', label: 'Semua Genre' },
  { value: 'Fiksi', label: 'Fiksi' },
  { value: 'Non-Fiksi', label: 'Non-Fiksi' },
];

function getVisiblePages(currentPage, totalPages) {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages = [1];
  let start = Math.max(2, currentPage - 1);
  let end = Math.min(totalPages - 1, currentPage + 1);

  if (currentPage <= 3) {
    end = Math.min(totalPages - 1, 4);
  } else if (currentPage >= totalPages - 2) {
    start = Math.max(2, totalPages - 3);
  }

  if (start > 2) pages.push('...');
  for (let i = start; i <= end; i += 1) pages.push(i);
  if (end < totalPages - 1) pages.push('...');
  pages.push(totalPages);
  return pages;
}

export default function BibliografiPage() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const urlQ = searchParams.get('q') || '';
  const urlGenre = searchParams.get('genre') || '';
  const urlPage = parseInt(searchParams.get('page') || '1', 10);

  const [searchInput, setSearchInput] = useState(urlQ);
  const [selectedGenre, setSelectedGenre] = useState(urlGenre);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);

  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [bookmarks, setBookmarks] = useState({});
  const [currentPage, setCurrentPage] = useState(urlPage > 0 ? urlPage : 1);
  const [user, setUser] = useState(null);

  useEffect(() => {
    setCurrentPage(urlPage > 0 ? urlPage : 1);
  }, [urlPage]);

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

      try {
        const stored = localStorage.getItem('spenspra_lib_bookmarks');
        if (stored) setBookmarks(JSON.parse(stored));
      } catch {}
    }

    function handleClickOutside(e) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const fetchBooks = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      let list = await booksApi.getBooks(urlQ, urlGenre);

      if (!list || list.length === 0) {
        list = await berandaApi.getBuku(urlQ, 50, 0);
        if (urlGenre && Array.isArray(list)) {
          list = list.filter((b) =>
            (b.kategori || b.category || '').toLowerCase().includes(urlGenre.toLowerCase())
          );
        }
      }

      setBooks(Array.isArray(list) ? list : []);
    } catch (err) {
      console.warn('Gagal memuat bibliografi:', err);
      setError('Gagal memuat katalog buku. Silakan periksa koneksi atau coba lagi.');
    } finally {
      setLoading(false);
    }
  }, [urlQ, urlGenre]);

  useEffect(() => {
    fetchBooks();
  }, [fetchBooks]);

  const isCariEnabled = Boolean(searchInput.trim() || selectedGenre);

  const handleSearchSubmit = (e) => {
    if (e) e.preventDefault();
    if (!isCariEnabled) return;

    const params = new URLSearchParams();
    if (searchInput.trim()) params.set('q', searchInput.trim());
    if (selectedGenre) params.set('genre', selectedGenre);
    params.set('page', '1');
    setCurrentPage(1);

    router.push(`/bibliografi?${params.toString()}`);
  };

  const handleSelectGenre = (genre) => {
    setSelectedGenre(genre);
    setIsDropdownOpen(false);
  };

  const handleResetFilter = () => {
    setSearchInput('');
    setSelectedGenre('');
    setCurrentPage(1);
    router.push('/bibliografi');
  };

  const toggleBookmark = (e, book) => {
    if (e && e.stopPropagation) e.stopPropagation();
    const next = { ...bookmarks };
    if (next[book.id]) {
      delete next[book.id];
    } else {
      next[book.id] = {
        id: book.id,
        judul: book.judul || book.title,
        penulis: book.penulis || book.author,
        cover_url: book.cover_url || book.cover_image,
        tersedia: book.tersedia !== undefined ? book.tersedia : true,
      };
    }
    setBookmarks(next);
    try {
      localStorage.setItem('spenspra_lib_bookmarks', JSON.stringify(next));
    } catch {}
  };

  const totalBooks = books.length;
  const availableCount = books.filter((b) =>
    b.tersedia !== undefined
      ? Boolean(b.tersedia)
      : b.is_available !== undefined
        ? Boolean(b.is_available)
        : b.available_copies !== undefined
          ? Number(b.available_copies) > 0
          : b.stok !== undefined
            ? Number(b.stok) > 0
            : true
  ).length;
  const bookmarkCount = Object.keys(bookmarks).length;

  const totalPages = Math.ceil(totalBooks / PAGE_SIZE);
  const startIndex = (currentPage - 1) * PAGE_SIZE;
  const currentBooks = books.slice(startIndex, startIndex + PAGE_SIZE);

  const goToPage = (page) => {
    if (page < 1 || page > totalPages) return;
    setCurrentPage(page);
    const params = new URLSearchParams(searchParams.toString());
    params.set('page', String(page));
    router.push(`/bibliografi?${params.toString()}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const hasActiveFilter = Boolean(urlQ || urlGenre);

  return (
    <div className="page-hero-shell flex flex-col justify-between">
      <PageBackgroundDecor />
      <Navbar user={user} />

      <main className="page flex-1">
        <PageHeader
          category="perpus"
          badge="Katalog Perpustakaan"
          title="Bibliografi"
          keyword="Bibliografi"
          subtitle="Pilih buku yang ingin Anda baca!"
          metaBadges={
            hasActiveFilter
              ? [
                  ...(urlQ ? [{ label: `Kata kunci: ${urlQ}`, tone: 'info' }] : []),
                  ...(urlGenre ? [{ label: `Genre: ${urlGenre}`, tone: 'success' }] : []),
                ]
              : []
          }
          actions={
            user ? (
              <Button
                variant="secondary"
                href="/bookmark"
                startIcon={<BookmarkSimple size={16} weight="duotone" aria-hidden="true" />}
              >
                Bookmark ({bookmarkCount})
              </Button>
            ) : null
          }
        />

        <section className="stats-grid" aria-label="Ringkasan katalog buku">
          <StatCard
            label="Total Koleksi"
            value={totalBooks}
            loading={loading}
            category="perpus"
            hint={urlGenre ? `Filter genre ${urlGenre}` : 'Semua genre tersedia'}
            icon={<Books size={24} weight="duotone" aria-hidden="true" />}
          />
          <StatCard
            label="Buku Tersedia"
            value={availableCount}
            loading={loading}
            category="perpus"
            hint="Siap dipinjam atau dibaca"
            icon={<BookOpen size={24} weight="duotone" aria-hidden="true" />}
          />
          {user && (
            <StatCard
              label="Tersimpan di Bookmark"
              value={bookmarkCount}
              category="akademik"
              hint="Koleksi favoritmu"
              icon={<BookmarkSimple size={24} weight="duotone" aria-hidden="true" />}
            />
          )}
        </section>

        <Panel
          title="Pencarian & Filter Koleksi"
          subtitle="Cari judul buku, nama penulis, atau pilih genre bacaan."
          icon={<MagnifyingGlass size={20} weight="duotone" aria-hidden="true" />}
          action={
            hasActiveFilter ? (
              <Button variant="ghost" size="sm" onClick={handleResetFilter}>
                Reset Filter
              </Button>
            ) : null
          }
        >
          <form onSubmit={handleSearchSubmit} className="kv-panel">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <div className="relative flex-1">
                <label htmlFor="bibliografi-search" className="sr-only">
                  Cari buku
                </label>
                <input
                  id="bibliografi-search"
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Cari buku disini!"
                  className="input pr-10"
                />
                <span
                  className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[var(--text-muted)]"
                  aria-hidden="true"
                >
                  <MagnifyingGlass size={16} weight="duotone" />
                </span>
              </div>

              <div className="relative sm:w-52" ref={dropdownRef}>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setIsDropdownOpen((prev) => !prev)}
                  className="w-full justify-between"
                  aria-expanded={isDropdownOpen}
                  aria-haspopup="listbox"
                  endIcon={
                    <CaretDown
                      size={16}
                      weight="duotone"
                      className={`transition-transform ${isDropdownOpen ? 'rotate-180' : ''}`}
                      aria-hidden="true"
                    />
                  }
                >
                  <span>{selectedGenre || 'Pilih Genre Buku'}</span>
                </Button>

                {isDropdownOpen && (
                  <div className="shell-dropdown w-full" role="listbox" aria-label="Pilih genre buku">
                    {GENRE_OPTIONS.map((option) => {
                      const isSelected = selectedGenre === option.value;
                      return (
                        <button
                          key={option.label}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => handleSelectGenre(option.value)}
                          className={`shell-dropdown-item${isSelected ? ' is-selected' : ''}`}
                        >
                          <span className="truncate">{option.label}</span>
                          {isSelected && (
                            <Check
                              size={15}
                              weight="bold"
                              className="sp-select-check"
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <Button
                type="submit"
                variant="primary"
                disabled={!isCariEnabled}
                startIcon={<MagnifyingGlass size={16} weight="duotone" aria-hidden="true" />}
              >
                Cari
              </Button>
            </div>
          </form>
        </Panel>

        {error ? (
          <Panel
            title="Gagal Memuat Katalog"
            icon={<WarningCircle size={20} weight="duotone" aria-hidden="true" />}
          >
            <div className="alert alert-danger" role="alert">
              <WarningCircle size={20} weight="duotone" className="shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
            <div className="actions">
              <Button variant="primary" onClick={fetchBooks}>
                Coba Lagi
              </Button>
            </div>
          </Panel>
        ) : loading ? (
          <section
            aria-label="Memuat koleksi buku"
            className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4"
          >
            {Array.from({ length: 10 }, (_, i) => (
              <div key={i} className="card space-y-3 p-4">
                <div className="skeleton aspect-[3/4] w-full" />
                <div className="skeleton h-4 w-3/4" />
                <div className="skeleton h-3 w-1/2" />
              </div>
            ))}
          </section>
        ) : currentBooks.length === 0 ? (
          <Panel>
            <Tile category="perpus" className="flex flex-col items-center text-center py-10 space-y-3">
              <span className="tile__icon" aria-hidden="true">
                <BookOpen size={24} weight="duotone" />
              </span>
              <div className="space-y-1 max-w-md">
                <h2 className="card-title m-0">Buku Tidak Ditemukan</h2>
                <p className="card-subtitle m-0">
                  Tidak ada koleksi buku yang sesuai dengan kriteria pencarian Anda. Silakan coba kata
                  kunci atau genre lainnya.
                </p>
              </div>
              {hasActiveFilter && (
                <Button variant="primary" onClick={handleResetFilter}>
                  Tampilkan Semua Buku
                </Button>
              )}
            </Tile>
          </Panel>
        ) : (
          <section className="space-y-6" aria-label="Daftar koleksi bibliografi">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-1">
                <h2 className="section-title">Daftar Koleksi</h2>
                <span className="section-accent" aria-hidden="true" />
              </div>
              <Badge tone="success">
                Menampilkan {startIndex + 1}-{Math.min(startIndex + PAGE_SIZE, totalBooks)} dari{' '}
                {totalBooks} buku
              </Badge>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4">
              {currentBooks.map((buku, idx) => (
                <BookCard
                  key={buku.id || idx}
                  book={buku}
                  isBookmarked={Boolean(user && bookmarks[buku.id])}
                  onToggleBookmark={user ? (e, b) => toggleBookmark(e, b) : undefined}
                  onClick={(b) => router.push(`/bibliografi/${b.id}`)}
                />
              ))}
            </div>
          </section>
        )}

        {!loading && !error && totalPages > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <span className="hint m-0">
              Halaman <strong>{currentPage}</strong> dari <strong>{totalPages}</strong>
            </span>
            <nav className="pagination pt-0" aria-label="Paginasi bibliografi">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => goToPage(currentPage - 1)}
                disabled={currentPage === 1}
                aria-label="Halaman sebelumnya"
                className="btn-icon"
              >
                <CaretLeft size={16} weight="duotone" aria-hidden="true" />
              </Button>

              {getVisiblePages(currentPage, totalPages).map((p, idx) => {
                if (p === '...') {
                  return (
                    <span
                      key={`dots-${idx}`}
                      className="pagination-ellipsis"
                      aria-hidden="true"
                    >
                      …
                    </span>
                  );
                }
                const isActive = p === currentPage;
                return (
                  <Button
                    key={p}
                    variant={isActive ? 'primary' : 'secondary'}
                    size="sm"
                    onClick={() => goToPage(p)}
                    aria-current={isActive ? 'page' : undefined}
                    className="pagination-page"
                  >
                    {p}
                  </Button>
                );
              })}

              <Button
                variant="secondary"
                size="sm"
                onClick={() => goToPage(currentPage + 1)}
                disabled={currentPage === totalPages}
                aria-label="Halaman berikutnya"
                className="btn-icon"
              >
                <CaretRight size={16} weight="duotone" aria-hidden="true" />
              </Button>
            </nav>
          </div>
        )}
      </main>

      <PerpusFooterMain />
    </div>
  );
}
