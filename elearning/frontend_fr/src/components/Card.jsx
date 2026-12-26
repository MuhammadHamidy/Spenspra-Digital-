'use client';

import React from 'react';

export default function Card({
  title,
  subtitle,
  icon,
  action,
  children,
  className = '',
  interactive = false,
}) {
  return (
    <div className={`card ${interactive ? 'card-interactive' : ''} ${className}`.trim()}>
      {(title || icon || action) && (
        <div className="card-head">
          <div className="flex items-center gap-3 min-w-0">
            {icon && <span className="badge badge-primary shrink-0">{icon}</span>}
            <div className="min-w-0">
              {title && <h3 className="card-title">{title}</h3>}
              {subtitle && <p className="card-subtitle">{subtitle}</p>}
            </div>
          </div>
          {action && <div className="actions">{action}</div>}
        </div>
      )}
      {children}
    </div>
  );
}
