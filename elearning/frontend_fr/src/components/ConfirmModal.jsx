'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export default function ConfirmModal({
  open,
  isOpen,
  title = 'Konfirmasi Tindakan',
  message = 'Apakah Anda yakin ingin melanjutkan tindakan ini?',
  confirmText = 'Ya, Lanjutkan',
  cancelText = 'Batal',
  type,
  isDanger = true,
  isLoading = false,
  onConfirm,
  onCancel,
}) {
  const [mounted, setMounted] = useState(false);
  const titleId = useId();
  const messageId = useId();
  const cancelRef = useRef(null);
  const onCancelRef = useRef(onCancel);
  const isLoadingRef = useRef(isLoading);
  onCancelRef.current = onCancel;
  isLoadingRef.current = isLoading;

  const visible = Boolean(open ?? isOpen);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!visible || !mounted) return undefined;
    const prevFocus = document.activeElement;
    const frame = requestAnimationFrame(() => cancelRef.current?.focus());
    const handleKey = (e) => {
      if (e.key === 'Escape' && !isLoadingRef.current) {
        e.preventDefault();
        onCancelRef.current?.();
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('keydown', handleKey);
      if (prevFocus instanceof HTMLElement) prevFocus.focus();
    };
  }, [visible, mounted]);

  if (!visible || !mounted) return null;

  const lowerTitle = String(title || '').toLowerCase();
  const lowerConfirm = String(confirmText || '').toLowerCase();
  const isLogout =
    type === 'logout' ||
    lowerTitle.includes('keluar') ||
    lowerTitle.includes('logout') ||
    lowerConfirm.includes('keluar');
  const dangerAction = isLogout || isDanger;

  return createPortal(
    <div
      className="modal-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isLoading) onCancel?.();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={messageId}
        aria-busy={isLoading}
        className="modal modal-sm"
      >
        <div className="modal-head" id={titleId}>
          <span>{title}</span>
          <span className={`badge ${dangerAction ? 'badge-danger' : 'badge-warning'}`}>
            {dangerAction ? 'Konfirmasi' : 'Perhatian'}
          </span>
        </div>
        <div className="modal-body">
          <div id={messageId} className="whitespace-pre-line">
            {message}
          </div>
        </div>
        <div className="modal-foot">
          <button
            ref={cancelRef}
            type="button"
            disabled={isLoading}
            onClick={onCancel}
            className="btn btn-secondary"
          >
            {cancelText}
          </button>
          <button
            type="button"
            disabled={isLoading}
            onClick={onConfirm}
            className={`btn ${dangerAction ? 'btn-danger' : 'btn-primary'}`}
          >
            {isLoading && <span className="spinner" aria-hidden="true" />}
            <span>{confirmText}</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
