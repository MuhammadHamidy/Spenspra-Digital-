'use client';

import { useEffect } from 'react';

const TONE_CLASSES = {
  error: 'toast-danger',
  danger: 'toast-danger',
  warning: 'toast-warning',
  success: 'toast-success',
  info: 'toast-info',
};

export default function Toast({ banner, onClose }) {
  useEffect(() => {
    if (!banner) return undefined;
    const timeoutId = window.setTimeout(() => onClose(null), 4000);
    return () => window.clearTimeout(timeoutId);
  }, [banner, onClose]);

  if (!banner) return null;

  const tone = TONE_CLASSES[banner.type] || 'toast-success';

  return (
    <div className="toast-wrap">
      <aside
        className={`toast ${tone}`}
        role={banner.type === 'error' ? 'alert' : 'status'}
        aria-live={banner.type === 'error' ? 'assertive' : 'polite'}
      >
        <p className="min-w-0 flex-1">{banner.message}</p>
        <button
          type="button"
          className="btn btn-ghost btn-sm btn-icon shrink-0"
          aria-label="Tutup notifikasi"
          onClick={() => onClose(null)}
        >
          ✕
        </button>
      </aside>
    </div>
  );
}
