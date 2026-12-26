'use client';

import { useEffect, useRef, useState } from 'react';

const TONE_CLASS = {
  success: 'toast-success',
  error: 'toast-danger',
  danger: 'toast-danger',
  warning: 'toast-warning',
  info: 'toast-info',
};

export default function Toast({ message, type = 'success', onDismiss, duration = 4000 }) {
  const onDismissRef = useRef(onDismiss);
  const timerRef = useRef(null);

  useEffect(() => {
    onDismissRef.current = onDismiss;
  }, [onDismiss]);

  useEffect(() => {
    if (duration > 0) {
      timerRef.current = setTimeout(() => onDismissRef.current?.(), duration);
    }
    return () => clearTimeout(timerRef.current);
  }, [duration]);

  const tone = TONE_CLASS[type] || 'toast-success';

  return (
    <div role="status" aria-live="polite" aria-atomic="true" className={`toast ${tone}`}>
      <span className="flex-1">{message}</span>
      <button
        type="button"
        onClick={() => {
          clearTimeout(timerRef.current);
          onDismissRef.current?.();
        }}
        className="btn btn-ghost btn-sm btn-icon shrink-0"
        aria-label="Tutup notifikasi"
      >
        ✕
      </button>
    </div>
  );
}

export function ToastContainer({ toasts = [], onRemove }) {
  if (!toasts.length) return null;
  return (
    <div aria-label="Notifikasi" className="toast-wrap">
      {toasts.map((t) => (
        <Toast
          key={t.id}
          message={t.message}
          type={t.type || 'success'}
          duration={t.duration ?? 4000}
          onDismiss={() => onRemove?.(t.id)}
        />
      ))}
    </div>
  );
}

export function useToast() {
  const [toasts, setToasts] = useState([]);
  const addToast = (message, type = 'success', duration = 4000) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, message, type, duration }]);
  };
  const removeToast = (id) => setToasts((prev) => prev.filter((t) => t.id !== id));
  return { toasts, addToast, removeToast };
}
