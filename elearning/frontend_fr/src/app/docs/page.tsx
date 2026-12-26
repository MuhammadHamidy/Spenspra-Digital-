'use client';

import { BookOpenText, CalendarBlank, House } from '@phosphor-icons/react';
import { Badge, Button, PageHeader, Panel, Tile } from '@/components/ui';
import { PageBackgroundDecor, useRevealOnScroll } from '@/components/MotionPrimitives';
import NavLink from '@/components/navbar/NavLink';
import Logo from '@/components/Logo';

export default function DocsPage() {
  const { ref, visible } = useRevealOnScroll(0);

  return (
    <div className="page-hero-shell">
      <PageBackgroundDecor />
      <div className="page">
        <PageHeader
          badge="Dokumentasi"
          category="akademik"
          title="Ini Page Dokumentasi"
          keyword="Dokumentasi"
          actions={
            <>
              <Button
                variant="secondary"
                href="/"
                startIcon={<House size={16} weight="duotone" aria-hidden="true" />}
              >
                Kembali Ke Home
              </Button>
              <Button
                variant="primary"
                href="/docs"
                startIcon={<BookOpenText size={16} weight="duotone" aria-hidden="true" />}
              >
                Kembali Ke Docs
              </Button>
            </>
          }
        />

        <div ref={ref} className={`reveal ${visible ? 'is-visible' : ''} reveal-d0`}>
          <Panel
            title="Dokumentasi Sistem"
            icon={<BookOpenText size={20} weight="duotone" aria-hidden="true" />}
            badges={<Badge tone="primary">Spenspra Belajar</Badge>}
          >
            <div className="tabs">
              <NavLink href="/">Kembali Ke Home</NavLink>
              <NavLink href="/docs">Kembali Ke Docs</NavLink>
            </div>

            <Tile tone="primary" className="flex flex-col items-center gap-4 text-center">
              <span className="tile__icon" aria-hidden="true">
                <CalendarBlank size={24} weight="duotone" />
              </span>
              <Logo />
            </Tile>
          </Panel>
        </div>
      </div>
    </div>
  );
}
