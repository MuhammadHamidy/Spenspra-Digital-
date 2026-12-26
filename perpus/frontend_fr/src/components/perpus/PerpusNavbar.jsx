'use client';

import React from 'react';
import Image from 'next/image';
import { Badge } from '@/components/ui';

export default function PerpusNavbar() {
  return (
    <header className="portal-topbar relative z-30 bg-transparent border-b-0">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 min-h-[64px] flex items-center justify-between gap-4">
        {/* Brand Logo & Title */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="shell-brand-logo">
            <Image
              src="/image/logo_prambon.png"
              alt="Logo SMPN 1 Prambon"
              width={28}
              height={28}
              className="w-full h-full object-contain"
              priority
            />
          </div>
          <div className="min-w-0">
            <p className="font-semibold text-[var(--text)] text-sm leading-tight truncate m-0">
              Perpustakaan SMPN 1 Prambon
            </p>
            <p className="text-xs text-[var(--text-muted)] font-normal leading-tight truncate m-0">
              Layanan Mandiri Perpustakaan
            </p>
          </div>
        </div>

        <Badge category="perpus" className="hidden sm:inline-flex shrink-0">
          Kiosk Mandiri
        </Badge>
      </div>
    </header>
  );
}
