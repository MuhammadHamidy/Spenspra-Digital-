'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowUpRight, CaretDown } from '@phosphor-icons/react';

/**
 * Item menu sidebar: teks rata kiri (ikon duotone --primary + label),
 * aktif --primary-soft dengan garis kiri 3px --primary.
 */
export function SidebarItem({
  label,
  icon,
  href,
  external = false,
  onClick,
  active = false,
  hasChildren = false,
  isOpen = false,
  badge,
  className = '',
}) {
  const classes = `sidebar-link ${active ? 'is-active' : ''} ${className}`.trim();
  const content = (
    <>
      {icon && (
        <span className="sidebar-link__icon" aria-hidden="true">
          {icon}
        </span>
      )}
      <span className="truncate">{label}</span>
      {badge && <span className="sidebar-lock ml-auto">{badge}</span>}
      {hasChildren && (
        <CaretDown
          size={14}
          weight="bold"
          aria-hidden="true"
          className={`sidebar-link__chevron transition-transform ${isOpen ? 'rotate-180' : ''}`}
        />
      )}
    </>
  );

  if (href) {
    if (external) {
      return (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          onClick={onClick}
          className={classes}
        >
          {content}
        </a>
      );
    }
    return (
      <Link href={href} prefetch={false} onClick={onClick} className={classes}>
        {content}
      </Link>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={hasChildren ? isOpen : undefined}
      className={classes}
    >
      {content}
    </button>
  );
}

/**
 * Item sub-menu sidebar bertitik (titik aktif --primary, rata kiri, border kiri 3px).
 */
export function SidebarSubItem({
  label,
  href,
  external = false,
  onClick,
  active = false,
  badge,
  className = '',
}) {
  const classes = `sidebar-sublink ${active ? 'is-active' : ''} ${className}`.trim();
  const content = (
    <>
      <span className="sidebar-dot" aria-hidden="true" />
      <span className="truncate">{label}</span>
      {external && (
        <ArrowUpRight
          size={12}
          weight="bold"
          aria-hidden="true"
          className="ml-auto shrink-0"
        />
      )}
      {!external && badge && (
        <span className="sidebar-lock ml-auto">{badge}</span>
      )}
    </>
  );

  if (external) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        onClick={onClick}
        className={classes}
      >
        {content}
      </a>
    );
  }

  return (
    <Link href={href} prefetch={false} onClick={onClick} className={classes}>
      {content}
    </Link>
  );
}

export default SidebarItem;
