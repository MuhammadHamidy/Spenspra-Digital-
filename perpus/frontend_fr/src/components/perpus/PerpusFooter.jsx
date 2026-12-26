'use client';

import React from 'react';
import { Books, Clock } from '@phosphor-icons/react';

export default function PerpusFooter({ currentTimeStr }) {
  return (
    <footer className="relative z-10 w-full border-t border-[var(--border)] bg-[var(--surface)] py-3 px-4 sm:px-6">
      <div className="max-w-[1200px] mx-auto flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--text-muted)] font-medium">
        {/* Left: Layanan Mandiri Perpustakaan */}
        <div className="flex items-center gap-2">
          <Books size={18} weight="duotone" className="text-[var(--primary)] shrink-0" aria-hidden="true" />
          <span>Layanan Mandiri Perpustakaan SMPN 1 Prambon</span>
        </div>

        {/* Right: Realtime Indonesian Clock */}
        <div className="flex items-center gap-2 tabular-nums">
          <Clock size={16} weight="duotone" className="text-[var(--text-muted)] shrink-0" aria-hidden="true" />
          <span>{currentTimeStr || 'Memuat waktu...'}</span>
        </div>
      </div>
    </footer>
  );
}
