'use client';

import React from 'react';
import { ListChecks } from '@phosphor-icons/react';
import { Badge, Panel, Tile } from '@/components/ui';

export default function AttendanceStepsGuide({ selectedPurpose }) {
  const isGuestOrClass = selectedPurpose === 'PEMBELAJARAN' || selectedPurpose === 'TAMU';

  const steps = [
    {
      step: 1,
      tone: 'primary',
      text: 'Arahkan barcode kartu pelajar ke kamera atau scanner USB',
    },
    {
      step: 2,
      tone: 'info',
      text: 'Pastikan garis barcode terlihat jelas dan tidak buram',
    },
    {
      step: 3,
      tone: 'success',
      text: isGuestOrClass
        ? 'Konfirmasi kehadiran selesai tanpa pindai buku'
        : 'Lanjutkan ke pemindaian barcode buku',
    },
  ];

  return (
    <Panel
      className="w-full max-w-5xl mt-6"
      title="Panduan Presensi Mandiri"
      icon={<ListChecks size={20} weight="duotone" aria-hidden="true" />}
    >
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {steps.map((item) => (
          <Tile key={item.step} tone={item.tone} className="space-y-2">
            <Badge tone={item.tone} className="tabular-nums">
              Langkah {item.step}
            </Badge>
            <p className="text-xs font-medium text-[var(--text)] leading-relaxed m-0">
              {item.text}
            </p>
          </Tile>
        ))}
      </div>
    </Panel>
  );
}
