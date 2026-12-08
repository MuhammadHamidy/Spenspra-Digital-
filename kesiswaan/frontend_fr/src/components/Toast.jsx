'use client';

import { useEffect } from 'react';

const TONE_CLASSES = {
  error: 'kesiswaan-toast--error',
  warning: 'kesiswaan-toast--warning',
  success: 'kesiswaan-toast--success',
};

export default function Toast({ banner, onClose }) {
  useEffect(() => {
    if (!banner) return undefined;
    const timeoutId = window.setTimeout(() => onClose(null), 4000);
    return () => window.clearTimeout(timeoutId);
  }, [banner, onClose]);

  if (!banner) return null;

  return (
    <aside
      className={`kesiswaan-toast ${TONE_CLASSES[banner.type] || TONE_CLASSES.success}`}
      role={banner.type === 'error' ? 'alert' : 'status'}
      aria-live={banner.type === 'error' ? 'assertive' : 'polite'}
    >
      <p className="min-w-0 flex-1 text-sm font-medium">{banner.message}</p>
      <button
        type="button"
        className="kesiswaan-toast-close"
        aria-label="Tutup notifikasi"
        onClick={() => onClose(null)}
      >
        <span aria-hidden="true">&times;</span>
      </button>
    </aside>
  );
}
