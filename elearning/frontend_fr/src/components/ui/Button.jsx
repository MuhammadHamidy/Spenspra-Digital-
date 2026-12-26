'use client';

import React from 'react';
import Link from 'next/link';
import { getToneClass } from '@/lib/design/categories';

const VARIANT_MAP = {
  primary: 'btn-primary',
  secondary: 'btn-secondary',
  outline: 'btn-secondary',
  accent: 'btn-secondary',
  gold: 'btn-secondary',
  success: 'btn-secondary',
  danger: 'btn-danger',
  ghost: 'btn-ghost',
  tone: 'btn--tone',
};

const SIZE_MAP = {
  xs: 'btn-sm',
  sm: 'btn-sm',
  md: '',
  lg: 'btn-lg',
};

export default function Button({
  children,
  variant = 'primary',
  tone,
  category,
  size = 'md',
  href,
  external = false,
  className = '',
  loading = false,
  disabled = false,
  startIcon,
  endIcon,
  type = 'button',
  onClick,
  ...props
}) {
  const variantCls = VARIANT_MAP[variant] || 'btn-primary';
  const sizeCls = SIZE_MAP[size] || '';
  const toneCls = variant === 'tone' && (tone || category) ? getToneClass(tone || category) : '';
  const classes = `btn ${variantCls} ${sizeCls} ${toneCls} ${className}`.replace(/\s+/g, ' ').trim();

  const inner = (
    <>
      {loading && <span className="spinner" aria-hidden="true" />}
      {!loading && startIcon && <span className="shrink-0">{startIcon}</span>}
      <span>{children}</span>
      {!loading && endIcon && <span className="shrink-0">{endIcon}</span>}
    </>
  );

  if (href) {
    if (external || /^https?:\/\//i.test(href)) {
      return (
        <a
          href={href}
          target={external ? '_blank' : undefined}
          rel={external ? 'noopener noreferrer' : undefined}
          className={classes}
          aria-disabled={disabled || loading || undefined}
          {...props}
        >
          {inner}
        </a>
      );
    }

    return (
      <Link
        href={href}
        className={classes}
        aria-disabled={disabled || loading || undefined}
        {...props}
      >
        {inner}
      </Link>
    );
  }

  return (
    <button
      type={type}
      disabled={disabled || loading}
      onClick={onClick}
      className={classes}
      {...props}
    >
      {inner}
    </button>
  );
}
