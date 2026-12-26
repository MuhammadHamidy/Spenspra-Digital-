'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ChartBar } from '@phosphor-icons/react';
import { Panel, Tile } from '@/components/ui';

export default function AdminRekapRedirectPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/wali-kelas');
  }, [router]);

  return (
    <div className="page">
      <Panel className="min-h-96 flex items-center justify-center">
        <Tile category="data" className="flex items-center gap-3">
          <span className="tile__icon" aria-hidden="true">
            <ChartBar size={20} weight="duotone" />
          </span>
          <div className="flex items-center gap-2 hint m-0">
            <span className="spinner" aria-hidden="true" />
            <span>Mengalihkan ke Rekapitulasi Nilai &amp; Rapor...</span>
          </div>
        </Tile>
      </Panel>
    </div>
  );
}
