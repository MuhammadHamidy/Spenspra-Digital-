'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowClockwise, ArrowRight, Books, WarningCircle } from '@phosphor-icons/react';
import { Button, Panel } from '@/components/ui';
import { berandaApi } from '@/lib/features/beranda/berandaApi';
import { tokenStorage } from '@/lib/common/tokenStorage';
import BookCard from '@/components/perpus/BookCard';

export default function DaftarBukuGrid() {
  const router = useRouter();
  const [bukuList, setBukuList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [bookmarks, setBookmarks] = useState({});
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  const fetchBooks = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const list = await berandaApi.getBuku('', 10, 0);
      setBukuList(Array.isArray(list) ? list : []);
    } catch (err) {
      console.warn('Gagal mengambil daftar buku:', err.message);
      setError('Gagal memuat katalog buku bacaan. Silakan coba lagi.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBooks();

    const loggedIn = Boolean(tokenStorage.getToken() && tokenStorage.getUser());
    setIsLoggedIn(loggedIn);

    if (loggedIn) {
      try {
        const stored = localStorage.getItem('spenspra_lib_bookmarks');
        if (stored) setBookmarks(JSON.parse(stored));
      } catch (e) {
        // ignore
      }
    }
  }, [fetchBooks]);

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
    } catch (e) {
      // ignore
    }
  };

  const handleCardClick = (book) => {
    if (book && book.id) {
      router.push(`/bibliografi/${book.id}`);
    }
  };

  return (
    <section className="max-w-[1200px] mx-auto px-4 sm:px-6 mt-12 mb-16">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h2 className="section-title">Daftar Buku Bacaan</h2>
          <span className="section-accent" />
        </div>
        <Button
          variant="ghost"
          size="sm"
          href="/bibliografi"
          endIcon={<ArrowRight size={16} weight="duotone" aria-hidden="true" />}
        >
          Lihat Selengkapnya
        </Button>
      </div>

      {/* 3 State Wajib: Error, Loading, Empty, atau Data */}
      {error ? (
        <Panel className="text-center py-8">
          <div className="alert alert-danger justify-center mb-4" role="alert">
            <WarningCircle size={20} weight="duotone" className="shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <Button
            variant="primary"
            onClick={fetchBooks}
            startIcon={<ArrowClockwise size={16} weight="duotone" aria-hidden="true" />}
          >
            Coba Lagi
          </Button>
        </Panel>
      ) : loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4 sm:gap-5">
          {[...Array(10)].map((_, i) => (
            <div key={i} className="card p-3.5 space-y-3">
              <div className="skeleton w-full aspect-[3/4]" />
              <div className="skeleton h-4 w-3/4" />
              <div className="skeleton h-3 w-1/2" />
            </div>
          ))}
        </div>
      ) : bukuList.length === 0 ? (
        <div className="empty space-y-2">
          <Books
            size={36}
            weight="duotone"
            className="mx-auto text-[var(--primary)]"
            aria-hidden="true"
          />
          <p className="list-title m-0">Koleksi buku belum tersedia saat ini.</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4 sm:gap-5">
          {bukuList.map((buku) => (
            <BookCard
              key={buku.id}
              book={buku}
              isBookmarked={Boolean(bookmarks[buku.id])}
              onToggleBookmark={isLoggedIn ? (e, b) => toggleBookmark(e, b) : undefined}
              onClick={handleCardClick}
            />
          ))}
        </div>
      )}
    </section>
  );
}
