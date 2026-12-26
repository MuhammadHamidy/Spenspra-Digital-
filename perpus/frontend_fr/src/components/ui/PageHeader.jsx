'use client';

import React from 'react';
import { getCategoryTone } from '@/lib/design/categories';
import Badge from './Badge';

function renderHighlightedTitle(title, keyword) {
  const text = String(title || '');
  const kw = String(keyword || '').trim();
  if (!kw) return text;
  const idx = text.toLowerCase().indexOf(kw.toLowerCase());
  if (idx === -1) return text;
  const before = text.slice(0, idx);
  const match = text.slice(idx, idx + kw.length);
  const after = text.slice(idx + kw.length);
  return (
    <>
      {before}
      <span className="hero-keyword">{match}</span>
      {after}
    </>
  );
}

/**
 * Hero Banner bergradien lembut --primary-soft -> --surface dengan badge kategori,
 * kata kunci judul berwarna --primary, dan aksi di kanan.
 */
export default function PageHeader({
  badge,
  category,
  tone,
  metaBadges = [],
  title,
  keyword,
  subtitle,
  actions = null,
  backAction = null,
  className = '',
}) {
  const resolvedTone = getCategoryTone(tone || category, 'primary');

  return (
    <header className={`hero-banner ${className}`.trim()}>
      <div className="min-w-0 max-w-full sm:max-w-3xl space-y-2">
        {backAction && <div className="pb-1">{backAction}</div>}
        {(badge || metaBadges.length > 0) && (
          <div className="flex flex-wrap items-center gap-2">
            {badge && <Badge tone={resolvedTone}>{badge}</Badge>}
            {metaBadges.map((item) => (
              <Badge
                key={item.label}
                tone={item.tone || item.category || 'primary'}
              >
                {item.label}
              </Badge>
            ))}
          </div>
        )}
        <h1 className="hero-title">{renderHighlightedTitle(title, keyword)}</h1>
        {subtitle && <p className="hero-subtitle">{subtitle}</p>}
      </div>

      {actions && <div className="actions min-w-0 max-w-full">{actions}</div>}
    </header>
  );
}
