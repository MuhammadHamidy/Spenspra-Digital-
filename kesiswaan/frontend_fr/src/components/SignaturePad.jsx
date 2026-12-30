'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Check, Eraser, FloppyDisk } from '@phosphor-icons/react';
import Button from '@/components/ui/Button';

export default function SignaturePad({
  value = '',
  onChange,
  disabled = false,
  height = 140,
  label = 'Tanda tangan digital',
  savedPreset = '',
  onSavePreset,
  placeholder = 'Goreskan tanda tangan di kotak ini (mouse / layar sentuh)',
}) {
  const canvasRef = useRef(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef(null);
  const [hasStroke, setHasStroke] = useState(Boolean(value));

  useEffect(() => {
    setHasStroke(Boolean(value));
  }, [value]);

  useEffect(() => {
    if (disabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.max(window.devicePixelRatio || 1, 1);
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(Math.round(rect.width), 260);
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = '#1E1B3A';

    if (value) {
      const img = new Image();
      img.onload = () => {
        ctx.clearRect(0, 0, width, height);
        const ratio = Math.min(width / img.width, height / img.height);
        const dw = img.width * ratio;
        const dh = img.height * ratio;
        ctx.drawImage(img, (width - dw) / 2, (height - dh) / 2, dw, dh);
      };
      img.src = value;
    }
  }, [disabled, height, value]);

  const getPoint = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e) => {
    if (disabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    e.preventDefault();
    canvas.setPointerCapture?.(e.pointerId);
    drawingRef.current = true;
    const pt = getPoint(e);
    lastPointRef.current = pt;
    const ctx = canvas.getContext('2d');
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.lineTo(pt.x + 0.1, pt.y + 0.1);
    ctx.stroke();
    setHasStroke(true);
  };

  const handlePointerMove = (e) => {
    if (disabled || !drawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    e.preventDefault();
    const pt = getPoint(e);
    const prev = lastPointRef.current || pt;
    const ctx = canvas.getContext('2d');
    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    lastPointRef.current = pt;
  };

  const finishStroke = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    lastPointRef.current = null;
    const canvas = canvasRef.current;
    if (canvas && onChange) {
      const dataUrl = canvas.toDataURL('image/png');
      onChange(dataUrl);
    }
  };

  const handleClear = () => {
    if (disabled) return;
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    setHasStroke(false);
    onChange?.('');
  };

  const handleUsePreset = () => {
    if (!savedPreset || disabled) return;
    onChange?.(savedPreset);
    setHasStroke(true);
  };

  if (disabled) {
    return (
      <div
        className="flex flex-col items-center justify-center rounded-[12px] border border-dashed border-[var(--border)] bg-[var(--bg-page)] px-4 py-3 text-center"
        style={{ minHeight: height }}
      >
        {value ? (
          <img
            src={value}
            alt={label}
            className="max-h-[120px] w-auto object-contain"
          />
        ) : (
          <span className="text-xs text-[var(--text-muted)]">
            Belum ada tanda tangan digital.
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="relative overflow-hidden rounded-[12px] border border-[var(--border)] bg-white">
        <canvas
          ref={canvasRef}
          aria-label={label}
          className="block w-full cursor-crosshair"
          style={{ height, touchAction: 'none' }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
          onPointerLeave={finishStroke}
        />
        {!hasStroke && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-4 text-center text-xs text-[var(--text-muted)]">
            {placeholder}
          </div>
        )}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-5 left-6 right-6 border-b border-dashed border-[#C9C2E8]"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={handleClear}
          disabled={!hasStroke}
          startIcon={<Eraser size={14} weight="duotone" />}
        >
          Hapus TTD
        </Button>
        {savedPreset && savedPreset !== value && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleUsePreset}
            startIcon={<Check size={14} weight="bold" />}
          >
            Pakai TTD Tersimpan
          </Button>
        )}
        {onSavePreset && value && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onSavePreset(value)}
            startIcon={<FloppyDisk size={14} weight="duotone" />}
          >
            Simpan TTD Saya
          </Button>
        )}
      </div>
    </div>
  );
}
