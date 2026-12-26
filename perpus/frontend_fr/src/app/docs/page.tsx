'use client';

import React from 'react';
import Image from 'next/image';
import { BookOpenText, Books, CalendarBlank, House } from '@phosphor-icons/react';
import { PageBackgroundDecor } from '@/components/MotionPrimitives';
import { Badge, Button, PageHeader, Panel, Tile } from '@/components/ui';

export default function DocsPage() {
  return (
    <div className="page-hero-shell">
      <PageBackgroundDecor />
      <div className="page space-y-6">
        <PageHeader
          badge="Dokumentasi"
          category="perpus"
          title="Ini Page Dokumentasi"
          keyword="Dokumentasi"
          actions={
            <div className="shell-brand-logo">
              <Image
                src="/image/new_logo_prambon.png"
                alt="Logo SMPN 1 Prambon"
                width={32}
                height={32}
                className="w-full h-full object-contain"
                priority
              />
            </div>
          }
        />

        <Panel
          title="Panduan Perpustakaan"
          subtitle="Navigasi cepat layanan perpustakaan digital SMPN 1 Prambon"
          icon={<Books size={20} weight="duotone" aria-hidden="true" />}
          badges={<Badge category="perpus">Aktif</Badge>}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Tile category="peringatan" className="flex items-center gap-3">
              <span className="tile__icon" aria-hidden="true">
                <CalendarBlank size={20} weight="duotone" />
              </span>
              <div className="min-w-0">
                <p className="list-title m-0">Kalender Layanan</p>
                <p className="list-meta m-0">Jadwal operasional &amp; sirkulasi perpustakaan</p>
              </div>
            </Tile>

            <Tile category="perpus" className="flex items-center gap-3">
              <span className="tile__icon" aria-hidden="true">
                <BookOpenText size={20} weight="duotone" />
              </span>
              <div className="min-w-0">
                <p className="list-title m-0">Katalog &amp; Dokumentasi</p>
                <p className="list-meta m-0">Informasi penggunaan layanan mandiri siswa</p>
              </div>
            </Tile>
          </div>

          <div className="actions pt-2">
            <Button
              href="/"
              variant="primary"
              size="sm"
              startIcon={<House size={16} weight="duotone" aria-hidden="true" />}
            >
              Kembali Ke Home
            </Button>
            <Button
              href="/docs"
              variant="secondary"
              size="sm"
              startIcon={<Books size={16} weight="duotone" aria-hidden="true" />}
            >
              Kembali Ke Docs
            </Button>
          </div>
        </Panel>
      </div>
    </div>
  );
}
