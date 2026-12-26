'use client';

import React from 'react';
import { getToneClass } from '@/lib/design/categories';
import { CountUpNumber } from '@/components/MotionPrimitives';

/**
 * Lapisan 1 StatCard: latar --surface di atas --bg, garis aksen 3px di atas (.accent-top),
 * ikon 24px duotone dalam .stat-card__icon, angka berwarna --tone dengan count-up.
 */
export default function StatCard({
  label,
  value = 0,
  hint,
  icon,
  category,
  tone,
  loading = false,
  format = true,
  className = '',
}) {
  const toneCls = getToneClass(tone || category, 'primary');

  return (
    <div className={`stat-card accent-top ${toneCls} ${className}`.trim()}>
      <div className="stat-card__head">
        <span className="stat-label">{label}</span>
        {icon && (
          <span className="stat-card__icon" aria-hidden="true">
            {icon}
          </span>
        )}
      </div>
      <strong className="stat-value">
        {loading ? (
          <span className="skeleton inline-block h-8 w-16" aria-label="Memuat..." />
        ) : (
          <CountUpNumber value={value} format={format} />
        )}
      </strong>
      {hint && <span className="hint m-0">{hint}</span>}
    </div>
  );
}
