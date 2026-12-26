'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const SIZE_MAP = {
  sm: 'modal-sm',
  lg: 'modal-lg',
  xl: 'modal-xl',
  '2xl': 'modal-xl',
  full: 'modal-xl',
};

export default function Modal({
  isOpen,
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth,
  size = 'md',
  footerActions,
  noPadding = false,
}) {
  const modalRef = useRef(null);
  const [mounted, setMounted] = useState(false);
  const visible = Boolean(isOpen ?? open);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!visible || !mounted) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose?.();
        return;
      }
      if (e.key === 'Tab' && modalRef.current) {
        const focusable = modalRef.current.querySelectorAll(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          last.focus();
          e.preventDefault();
        } else if (!e.shiftKey && document.activeElement === last) {
          first.focus();
          e.preventDefault();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [visible, mounted, onClose]);

  if (!visible || !mounted) return null;

  const sizeClass = SIZE_MAP[size] || '';
  const panelClass = `modal ${sizeClass} ${maxWidth || ''}`.trim();

  return createPortal(
    <div className="modal-overlay" onClick={onClose}>
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        onClick={(e) => e.stopPropagation()}
        className={panelClass}
      >
        {(title || onClose) && (
          <div className="modal-head">
            <div className="min-w-0">
              {title && (
                <div id="modal-title" className="truncate">
                  {title}
                </div>
              )}
              {subtitle && <p className="modal-subtitle truncate">{subtitle}</p>}
            </div>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup"
                className="btn btn-ghost btn-sm btn-icon"
              >
                ✕
              </button>
            )}
          </div>
        )}
        <div className={noPadding ? 'flex-1 overflow-y-auto min-h-0' : 'modal-body'}>
          {children}
        </div>
        {footerActions && <div className="modal-foot">{footerActions}</div>}
      </div>
    </div>,
    document.body
  );
}
