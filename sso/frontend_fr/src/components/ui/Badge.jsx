'use client';

import React from 'react';
import { getBadgeToneClass } from '@/lib/design/categories';

export default function Badge({
  children,
  tone,
  category,
  className = '',
  useToneVar = false,
  ...props
}) {
  const cls = useToneVar
    ? 'badge--tone'
    : getBadgeToneClass(tone || category, 'primary');

  return (
    <span className={`badge ${cls} ${className}`.trim()} {...props}>
      {children}
    </span>
  );
}
