'use client';

import React from 'react';
import { ArrowRight } from '@phosphor-icons/react';
import { STEP_TONE_SEQUENCE, getCategoryTone } from '@/lib/design/categories';
import Tile from './Tile';
import Badge from './Badge';

/**
 * Lapisan 2 StepCard (Stepper): badge nomor berurutan warna kategori,
 * latar .tile senada, judul, deskripsi singkat, dan aksi.
 */
export default function StepCard({
  step,
  title,
  description,
  ctaLabel = 'Akses Modul',
  href,
  external = false,
  onClick,
  tone,
  className = '',
}) {
  const stepNum = Math.max(Number(step) || 1, 1);
  const resolvedTone = tone
    ? getCategoryTone(tone, 'primary')
    : STEP_TONE_SEQUENCE[(stepNum - 1) % STEP_TONE_SEQUENCE.length];

  return (
    <Tile
      tone={resolvedTone}
      href={href}
      external={external}
      onClick={onClick}
      interactive
      className={`step-card ${className}`.trim()}
    >
      <div className="space-y-2">
        <Badge tone={resolvedTone}>Langkah {step}</Badge>
        <h3 className="list-title m-0">{title}</h3>
        {description && <p className="card-subtitle m-0">{description}</p>}
      </div>
      <span className="hint m-0 inline-flex items-center gap-1">
        <span>{ctaLabel}</span>
        <ArrowRight size={12} weight="bold" aria-hidden="true" />
      </span>
    </Tile>
  );
}
