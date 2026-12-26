'use client';

import React from 'react';

/**
 * Lapisan 1: Panel putih di atas latar --bg dengan ikon 20px dalam kotak 32px --primary-soft.
 */
export default function Panel({
  title,
  subtitle,
  icon,
  action,
  badges,
  children,
  className = '',
  as: Tag = 'section',
  ...props
}) {
  return (
    <Tag className={`card space-y-4 min-w-0 ${className}`.trim()} {...props}>
      {(title || subtitle || icon || action || badges) && (
        <div className="card-head">
          <div className="flex items-start gap-3 min-w-0">
            {icon && (
              <span className="panel-head__icon" aria-hidden="true">
                {icon}
              </span>
            )}
            <div className="min-w-0">
              {title && <h2 className="card-title">{title}</h2>}
              {subtitle && <p className="card-subtitle">{subtitle}</p>}
            </div>
          </div>
          {(badges || action) && (
            <div className="actions min-w-0 max-w-full">
              {badges}
              {action}
            </div>
          )}
        </div>
      )}
      {children}
    </Tag>
  );
}
