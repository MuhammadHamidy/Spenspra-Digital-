'use client';

import React from 'react';
import Link from 'next/link';
import { getToneClass } from '@/lib/design/categories';

/**
 * Lapisan 2: Kartu isi di dalam Panel putih — wajib memakai warna soft kategori (bukan putih).
 */
export default function Tile({
  category,
  tone,
  href,
  external = false,
  onClick,
  interactive = false,
  className = '',
  children,
  ...props
}) {
  const toneCls = getToneClass(tone || category, 'primary');
  const isClickable = Boolean(interactive || href || onClick);
  const classes = `tile ${toneCls} ${isClickable ? 'tile-interactive' : ''} ${className}`
    .replace(/\s+/g, ' ')
    .trim();

  if (href) {
    if (external || /^https?:\/\//i.test(href)) {
      return (
        <a
          href={href}
          target={external ? '_blank' : undefined}
          rel={external ? 'noopener noreferrer' : undefined}
          className={classes}
          {...props}
        >
          {children}
        </a>
      );
    }
    return (
      <Link href={href} className={classes} {...props}>
        {children}
      </Link>
    );
  }

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={classes} {...props}>
        {children}
      </button>
    );
  }

  return (
    <div className={classes} {...props}>
      {children}
    </div>
  );
}
