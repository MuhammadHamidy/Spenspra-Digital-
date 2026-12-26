'use client';

import React from 'react';
import { ArrowUpRight } from '@phosphor-icons/react';
import { getCategoryTone } from '@/lib/design/categories';
import Tile from './Tile';
import Badge from './Badge';
import Button from './Button';

/**
 * Lapisan 2 ServiceCard: .tile bernada kategori di dalam Panel putih,
 * ikon 32px duotone di .tile__icon, judul, deskripsi, badge, dan tombol .btn--tone.
 */
export default function ServiceCard({
  title,
  description,
  icon,
  badge,
  category,
  tone,
  ctaLabel = 'Buka Layanan',
  href,
  external = false,
  onClick,
  className = '',
}) {
  const resolvedTone = getCategoryTone(tone || category, 'primary');

  return (
    <Tile
      tone={resolvedTone}
      className={`flex flex-col justify-between gap-3 ${className}`.trim()}
    >
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          {icon && (
            <span className="tile__icon" aria-hidden="true">
              {icon}
            </span>
          )}
          {badge && (
            <Badge tone={resolvedTone} useToneVar className="shrink-0">
              {badge}
            </Badge>
          )}
        </div>
        <div className="space-y-1">
          <h3 className="list-title m-0">{title}</h3>
          {description && <p className="card-subtitle m-0">{description}</p>}
        </div>
      </div>

      {(href || onClick) && (
        <div className="pt-1">
          <Button
            variant="tone"
            tone={resolvedTone}
            size="sm"
            href={href}
            external={external}
            onClick={onClick}
            endIcon={<ArrowUpRight size={14} weight="bold" aria-hidden="true" />}
          >
            {ctaLabel}
          </Button>
        </div>
      )}
    </Tile>
  );
}
