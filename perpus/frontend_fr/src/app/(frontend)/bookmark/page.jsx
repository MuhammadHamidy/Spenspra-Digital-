'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  BookmarkSimple,
  Books,
  CheckCircle,
  WarningCircle,
} from '@phosphor-icons/react';
import Navbar from '@/components/perpus/home/Navbar';
import PerpusFooterMain from '@/components/perpus/home/PerpusFooterMain';
import BookCard from '@/components/perpus/BookCard';
import { Badge, Button, PageHeader, Panel, StatCard, Tile } from '@/components/ui';
import { PageBackgroundDecor, useRevealOnScroll } from '@/components/MotionPrimitives';
import { berandaApi } from '@/lib/features/beranda/berandaApi';
import { tokenStorage } from '@/lib/common/tokenStorage';

export default function BookmarkPage() {
  const router = useRouter();
  const [bookmarks, setBookmarks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [user, setUser] = useState(null);

  const { ref: gridRef, visible: gridVisible } = useRevealOnScroll(0);

  useEffect(() => {
    const local = tokenStorage.getUser();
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

  const loadBookmarks = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const stored = localStorage.getItem('spenspra_lib_bookmarks');
      let items = [];
      if (stored) {
        const parsed = JSON.parse(stored);
        items = Object.values(parsed);
      }

      if (items.length > 0) {
        try {
          const freshBooks = await berandaApi.getBuku('', 100, 0);
          if (Array.isArray(freshBooks) && freshBooks.length > 0) {
            const freshMap = new Map(freshBooks.map((b) => [String(b.id), b]));
            items = items.map((item) => {
              const fresh = freshMap.get(String(item.id));
              if (fresh) {
                return {
                  ...item,
                  tersedia: fresh.tersedia !== undefined ? fresh.tersedia : fresh.stok > 0,
                  cover_url: fresh.cover_url || item.cover_url,
                  penulis: fresh.penulis || item.penulis,
                  judul: fresh.judul || item.judul,
                };
              }
              return item;
            });
          }
        } catch {}
      }

      setBookmarks(items);
    } catch (err) {
      console.warn('Gagal memuat bookmark:', err);
      setError('Gagal membaca data bookmark tersimpan. Silakan coba lagi.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBookmarks();
  }, [loadBookmarks]);

  const handleRemoveBookmark = (e, book) => {
    if (e && e.stopPropagation) e.stopPropagation();
    try {
      const stored = localStorage.getItem('spenspra_lib_bookmarks');
      const list = stored ? JSON.parse(stored) : {};
      delete list[book.id];
      localStorage.setItem('spenspra_lib_bookmarks', JSON.stringify(list));
      setBookmarks(Object.values(list));
    } catch {}
  };

  const handleCardClick = (book) => {
    if (book && book.id) {
      router.push(`/bibliografi/${book.id}`);
    }
  };

  const availableCount = bookmarks.filter((b) => b.tersedia !== false).length;

  return (
    <div className="page-hero-shell flex flex-col justify-between">
      <PageBackgroundDecor />
      <Navbar user={user} />

      <main className="page flex-1">
        <PageHeader
          category="perpus"
          badge="Koleksi Favorit"
          title="Bookmark"
          keyword="Bookmark"
          subtitle="Temukan buku favoritmu yang tersimpan disini"
          actions={
            <Button
              variant="primary"
              href="/bibliografi"
              startIcon={<Books size={16} weight="duotone" aria-hidden="true" />}
            >
              Jelajahi Bibliografi
            </Button>
          }
        />

        <section className="stats-grid" aria-label="Ringkasan bookmark">
          <StatCard
            label="Total Tersimpan"
            value={bookmarks.length}
            loading={loading}
            category="perpus"
            hint="Buku yang ditandai"
            icon={<BookmarkSimple size={24} weight="duotone" aria-hidden="true" />}
          />
          <StatCard
            label="Buku Tersedia"
            value={availableCount}
            loading={loading}
            category="perpus"
            hint="Siap dipinjam saat ini"
            icon={<CheckCircle size={24} weight="duotone" aria-hidden="true" />}
          />
        </section>

        {error ? (
          <Panel
            title="Gagal Memuat Bookmark"
            icon={<WarningCircle size={20} weight="duotone" aria-hidden="true" />}
          >
            <div className="alert alert-danger" role="alert">
              <WarningCircle size={20} weight="duotone" className="shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
            <div className="actions">
              <Button variant="primary" onClick={loadBookmarks}>
                Coba Lagi
              </Button>
            </div>
          </Panel>
        ) : loading ? (
          <section
            aria-label="Memuat daftar bookmark"
            className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4"
          >
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="card space-y-3 p-4">
                <div className="skeleton aspect-[3/4] w-full" />
                <div className="skeleton h-4 w-3/4" />
                <div className="skeleton h-3 w-1/2" />
              </div>
            ))}
          </section>
        ) : bookmarks.length === 0 ? (
          <Panel>
            <Tile category="perpus" className="flex flex-col items-center text-center py-10 space-y-3">
              <span className="tile__icon" aria-hidden="true">
                <BookmarkSimple size={24} weight="duotone" />
              </span>
              <div className="space-y-1 max-w-md">
                <h2 className="card-title m-0">Belum Ada Buku Tersimpan</h2>
                <p className="card-subtitle m-0">
                  Tandai buku yang Anda sukai di beranda atau bibliografi dengan menekan ikon
                  bookmark untuk membacanya nanti.
                </p>
              </div>
              <Button
                variant="primary"
                href="/bibliografi"
                startIcon={<Books size={16} weight="duotone" aria-hidden="true" />}
              >
                Jelajahi Bibliografi
              </Button>
            </Tile>
          </Panel>
        ) : (
          <section ref={gridRef} className="space-y-4" aria-label="Daftar buku tersimpan">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-1">
                <h2 className="section-title">Buku Tersimpan</h2>
                <span className="section-accent" aria-hidden="true" />
              </div>
              <Badge tone="success">{bookmarks.length} Buku</Badge>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4">
              {bookmarks.map((book, idx) => (
                <div
                  key={book.id}
                  className={`reveal reveal-d${Math.min(idx, 11)} ${gridVisible ? 'is-visible' : ''}`}
                >
                  <BookCard
                    book={book}
                    isBookmarked={true}
                    onToggleBookmark={(e, b) => handleRemoveBookmark(e, b)}
                    onClick={handleCardClick}
                  />
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      <PerpusFooterMain />
    </div>
  );
}
