'use client';

import React from 'react';

export default function Pagination({
  currentPage = 1,
  totalItems = 0,
  pageSize = 12,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [12, 24, 48, 96],
  itemLabel = 'kartu',
}) {
  if (totalItems === 0) return null;

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const startItem = (currentPage - 1) * pageSize + 1;
  const endItem = Math.min(currentPage * pageSize, totalItems);

  // Generate array nomor halaman dengan window yang rapi dan konsisten
  const pages = [];
  if (totalPages <= 7) {
    for (let i = 1; i <= totalPages; i++) pages.push(i);
  } else {
    pages.push(1);

    let start = Math.max(2, currentPage - 1);
    let end = Math.min(totalPages - 1, currentPage + 1);

    if (currentPage <= 3) {
      end = Math.min(totalPages - 1, 4);
    } else if (currentPage >= totalPages - 2) {
      start = Math.max(2, totalPages - 3);
    }

    if (start > 2) {
      pages.push('...');
    }

    for (let i = start; i <= end; i++) {
      pages.push(i);
    }

    if (end < totalPages - 1) {
      pages.push('...');
    }

    pages.push(totalPages);
  }

  return (
    <div className="topbar pagination print:hidden select-none">
      <div className="actions">
        <span className="list-meta">
          Menampilkan <strong>{startItem}–{endItem}</strong> dari <strong>{totalItems}</strong> {itemLabel}
        </span>
        {onPageSizeChange && (
          <div className="flex items-center gap-2">
            <span className="hint">Tampilkan:</span>
            <select
              value={pageSize}
              aria-label="Pilih jumlah baris per halaman"
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              className="select w-auto"
            >
              {pageSizeOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt} per halaman
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div className="actions justify-center">
        {/* Tombol Pertama */}
        <button
          type="button"
          onClick={() => onPageChange(1)}
          disabled={currentPage <= 1}
          title="Halaman Pertama"
          className="btn btn-secondary btn-sm btn-icon"
        >
          «
        </button>

        {/* Tombol Sebelumnya */}
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, currentPage - 1))}
          disabled={currentPage <= 1}
          className="btn btn-secondary btn-sm"
        >
          Sebelumnya
        </button>

        {pages.map((p, idx) =>
          p === '...' ? (
            <span key={`dots-${idx}`} className="hint px-2 font-bold">
              …
            </span>
          ) : (
            <button
              key={p}
              type="button"
              onClick={() => onPageChange(p)}
              className={`btn btn-sm btn-icon ${
                currentPage === p ? 'btn-primary' : 'btn-secondary'
              }`}
            >
              {p}
            </button>
          )
        )}

        {/* Tombol Berikutnya */}
        <button
          type="button"
          onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
          disabled={currentPage >= totalPages}
          className="btn btn-secondary btn-sm"
        >
          Berikutnya
        </button>

        {/* Tombol Terakhir */}
        <button
          type="button"
          onClick={() => onPageChange(totalPages)}
          disabled={currentPage >= totalPages}
          title="Halaman Terakhir"
          className="btn btn-secondary btn-sm btn-icon"
        >
          »
        </button>
      </div>
    </div>
  );
}
