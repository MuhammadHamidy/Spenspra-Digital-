'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Books } from '@phosphor-icons/react';
import { Badge, Button, Panel, Tile } from '@/components/ui';
import { PageBackgroundDecor } from '@/components/MotionPrimitives';

export default function PinjamRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/peminjaman');
  }, [router]);

  return (
    <div className="callback-page">
      <PageBackgroundDecor />
      <Panel className="callback-card">
        <Tile category="perpus" className="w-full flex flex-col items-center text-center space-y-3">
          <span className="tile__icon" aria-hidden="true">
            <Books size={28} weight="duotone" />
          </span>
          <Badge tone="success">Sirkulasi Perpustakaan</Badge>
          <div className="flex items-center justify-center gap-2 text-sm text-[var(--text)] font-medium">
            <span className="spinner" aria-hidden="true" />
            <p className="m-0">Mengalihkan ke Riwayat Peminjaman Buku...</p>
          </div>
        </Tile>
        <Button variant="primary" href="/peminjaman">
          Buka Riwayat Peminjaman
        </Button>
      </Panel>
    </div>
  );
}
