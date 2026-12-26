'use client';

import { BookOpen, CalendarBlank, House } from '@phosphor-icons/react';
import { PageBackgroundDecor, useRevealOnScroll } from '@/components/MotionPrimitives';
import { Badge, Button, PageHeader, Panel, Tile } from '@/components/ui';

export default function DocsPage() {
  const { ref, visible } = useRevealOnScroll(0.05);

  return (
    <div className="relative">
      <PageBackgroundDecor />
      <div className="page">
        <PageHeader
          badge="Dokumentasi"
          category="akademik"
          title="Ini Page Dokumentasi"
          keyword="Dokumentasi"
          subtitle="Panduan ringkas dan tautan navigasi sistem e-Rapor SMP Negeri 1 Prambon."
          actions={
            <div className="actions">
              <Button
                href="/"
                variant="primary"
                startIcon={<House size={16} weight="duotone" aria-hidden="true" />}
              >
                Kembali Ke Home
              </Button>
              <Button
                href="/docs"
                variant="secondary"
                startIcon={<BookOpen size={16} weight="duotone" aria-hidden="true" />}
              >
                Kembali Ke Docs
              </Button>
            </div>
          }
        />

        <div ref={ref} className={`reveal reveal-d0 ${visible ? 'is-visible' : ''}`}>
          <Panel
            title="Navigasi & Informasi"
            subtitle="Akses cepat halaman dokumentasi dan beranda e-Rapor"
            icon={<BookOpen size={20} weight="duotone" aria-hidden="true" />}
          >
            <Tile tone="primary" className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <span className="tile__icon" aria-hidden="true">
                  <CalendarBlank size={20} weight="duotone" />
                </span>
                <div className="min-w-0">
                  <p className="list-title m-0">Kalender &amp; Dokumentasi e-Rapor</p>
                  <p className="list-meta m-0">SMP Negeri 1 Prambon</p>
                </div>
              </div>
              <Badge tone="primary">Aktif</Badge>
            </Tile>
          </Panel>
        </div>
      </div>
    </div>
  );
}
