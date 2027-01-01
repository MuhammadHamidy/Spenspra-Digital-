'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { BookOpen, BookmarkSimple } from '@phosphor-icons/react';
import { Badge } from '@/components/ui';

/**
 * Kartu buku katalog perpustakaan:
 * - Cover image (aspect 3/4) dengan fallback placeholder saat kosong/gagal dimuat
 * - Judul dengan ellipsis
 * - Penulis
 * - Tombol bookmark (duotone)
 * - Badge status: "Tersedia" (success) / "Tidak Tersedia" (danger)
 */
export default function BookCard({
  book,
  isBookmarked = false,
  onToggleBookmark,
  onClick,
}) {
  const rawCover = String(book?.cover_url || book?.cover_image || book?.cover || '').trim();
  const coverUrl =
    rawCover && rawCover.toLowerCase() !== 'null' && rawCover.toLowerCase() !== 'undefined'
      ? rawCover
      : '';
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [coverUrl]);

  if (!book) return null;

  const id = book.id || book.book_id || '';
  const title = book.judul || book.title || book.book_title || 'Judul Buku';
  const author = book.penulis || book.author || book.book_author || 'Penulis';

  // Tersedia jika stok > 0 atau field tersedia/is_available/available_copies adalah true/>0
  const isAvailable =
    book.tersedia !== undefined
      ? Boolean(book.tersedia)
      : book.is_available !== undefined
        ? Boolean(book.is_available)
        : book.available_copies !== undefined
          ? Number(book.available_copies) > 0
          : book.stok !== undefined
            ? Number(book.stok) > 0
            : true;

  const handleCardClick = () => {
    if (onClick) {
      onClick(book);
    }
  };

  const handleBookmarkClick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (onToggleBookmark) {
      onToggleBookmark(e, book);
    }
  };

  return (
    <article
      onClick={handleCardClick}
      className="card card--interactive p-3.5 flex flex-col justify-between h-full group"
    >
      {/* 1. Cover Buku */}
      <Link
        href={`/bibliografi/${id}`}
        className="block relative w-full aspect-[3/4] rounded-[var(--radius-sm)] overflow-hidden bg-[var(--bg)] border border-[var(--border)] mb-3"
      >
        {coverUrl && !imgError ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={coverUrl}
            alt={title}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            loading="lazy"
            decoding="async"
            onError={() => setImgError(true)}
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 bg-[var(--primary-soft)] text-[var(--primary)] p-3 text-center">
            <BookOpen size={32} weight="duotone" aria-hidden="true" />
            <span className="text-xs font-medium line-clamp-2">{title}</span>
          </div>
        )}
      </Link>

      {/* 2. Informasi Judul, Penulis & Tombol Bookmark */}
      <div className="flex-1 flex flex-col justify-between gap-2">
        <div>
          <div className="flex items-start justify-between gap-1.5 mb-0.5">
            <Link
              href={`/bibliografi/${id}`}
              className="text-sm font-semibold text-[var(--text)] line-clamp-1 leading-snug group-hover:text-[var(--primary)] transition-colors"
              title={title}
            >
              {title}
            </Link>
            {Boolean(onToggleBookmark) && (
              <button
                type="button"
                onClick={handleBookmarkClick}
                className={`inline-flex items-center justify-center w-8 h-8 -mr-1 rounded-[var(--radius-sm)] transition-colors shrink-0 cursor-pointer ${
                  isBookmarked
                    ? 'bg-[var(--warning-soft)] text-[var(--warning)]'
                    : 'text-[var(--text-muted)] hover:bg-[var(--primary-soft)] hover:text-[var(--primary)]'
                }`}
                title={isBookmarked ? 'Hapus bookmark' : 'Simpan bookmark'}
                aria-label={isBookmarked ? 'Hapus bookmark' : 'Simpan bookmark'}
                aria-pressed={isBookmarked}
              >
                <BookmarkSimple size={18} weight="duotone" aria-hidden="true" />
              </button>
            )}
          </div>
          <p className="text-xs text-[var(--text-muted)] truncate m-0">{author}</p>
        </div>

        {/* 3. Badge Status Ketersediaan */}
        <div>
          <Badge tone={isAvailable ? 'success' : 'danger'}>
            {isAvailable ? 'Tersedia' : 'Tidak Tersedia'}
          </Badge>
        </div>
      </div>
    </article>
  );
}
