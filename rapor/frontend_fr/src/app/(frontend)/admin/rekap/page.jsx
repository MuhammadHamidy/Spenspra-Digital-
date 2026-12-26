'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowsClockwise } from '@phosphor-icons/react';
import { Badge, Panel } from '@/components/ui';

export default function AdminRekapRedirectPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/wali-kelas');
  }, [router]);

  return (
    <div className="callback-page">
      <Panel className="callback-card">
        <span className="panel-head__icon" aria-hidden="true">
          <ArrowsClockwise size={20} weight="duotone" />
        </span>
        <Badge tone="info">Rekapitulasi Nilai</Badge>
        <div className="flex items-center justify-center gap-2">
          <span className="spinner" aria-hidden="true" />
          <span className="list-meta">Mengalihkan ke Rekapitulasi Nilai &amp; Rapor...</span>
        </div>
      </Panel>
    </div>
  );
}
