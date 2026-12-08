'use client';

import React, { useEffect, useRef, useState } from 'react';

export default function QRViewfinder({
  onScan,
  isScanning = true,
  feedbackState = 'idle',
  statusMessage = '',
}) {
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(true);
  const [cameraError, setCameraError] = useState(null);
  const [scannerMode, setScannerMode] = useState('webcam');
  const [manualToken, setManualToken] = useState('');
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  useEffect(() => {
    if (scannerMode !== 'webcam' || !isScanning) {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      setCameraActive(false);
      setCameraLoading(false);
      return undefined;
    }

    let cancelled = false;
    let rafId = null;

    async function startCamera() {
      setCameraLoading(true);
      setCameraError(null);
      try {
        if (!navigator?.mediaDevices?.getUserMedia) {
          throw new Error('Browser tidak mendukung akses kamera.');
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setCameraActive(true);
        setCameraLoading(false);

        if (typeof window !== 'undefined' && 'BarcodeDetector' in window) {
          const detector = new window.BarcodeDetector({
            formats: ['qr_code', 'code_128', 'ean_13'],
          });
          let lastDetectedAt = 0;
          const tick = async () => {
            if (cancelled) return;
            const now = Date.now();
            if (videoRef.current && videoRef.current.readyState >= 2 && now - lastDetectedAt > 1200) {
              try {
                const codes = await detector.detect(videoRef.current);
                if (codes && codes.length > 0 && codes[0].rawValue) {
                  lastDetectedAt = now;
                  onScan?.(codes[0].rawValue);
                }
              } catch {
                // ignore single-frame decode error
              }
            }
            rafId = window.requestAnimationFrame(tick);
          };
          rafId = window.requestAnimationFrame(tick);
        } else {
          setCameraError('Deteksi QR otomatis via kamera belum didukung browser ini. Gunakan mode Scanner USB / input token.');
        }
      } catch {
        if (!cancelled) {
          setCameraActive(false);
          setCameraLoading(false);
          setCameraError(
            'Akses kamera ditolak atau tidak ditemukan. Gunakan Scanner USB atau izinkan browser mengakses webcam.'
          );
        }
      }
    }

    startCamera();

    return () => {
      cancelled = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      setCameraActive(false);
    };
  }, [scannerMode, isScanning, onScan]);

  const borderColor =
    feedbackState === 'success'
      ? 'border-success-500'
      : feedbackState === 'error'
      ? 'border-danger-500'
      : 'border-primary-300';

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setScannerMode('webcam')}
          className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer border ${
            scannerMode === 'webcam'
              ? 'bg-primary-500 text-neutral-50 border-primary-500'
              : 'bg-neutral-50 text-neutral-700 border-neutral-300'
          }`}
        >
          Kamera Webcam
        </button>
        <button
          type="button"
          onClick={() => setScannerMode('usb')}
          className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer border ${
            scannerMode === 'usb'
              ? 'bg-primary-500 text-neutral-50 border-primary-500'
              : 'bg-neutral-50 text-neutral-700 border-neutral-300'
          }`}
        >
          Scanner USB / Input Token
        </button>
      </div>

      {scannerMode === 'webcam' ? (
        <div className={`relative rounded-xl border-2 ${borderColor} bg-neutral-1000 overflow-hidden aspect-[4/3] flex items-center justify-center`}>
          <video ref={videoRef} muted playsInline className="w-full h-full object-cover" />
          {cameraLoading && (
            <div className="absolute inset-0 bg-neutral-1000/80 flex items-center justify-center text-xs text-neutral-50 font-semibold">
              Menghubungkan kamera...
            </div>
          )}
          {!cameraLoading && !cameraActive && cameraError && (
            <div className="absolute inset-0 bg-neutral-1000/90 p-5 flex items-center justify-center text-center text-xs text-neutral-50">
              {cameraError}
            </div>
          )}
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (manualToken.trim()) {
              onScan?.(manualToken.trim());
              setManualToken('');
            }
          }}
          className="rounded-xl border border-neutral-300 bg-neutral-100 p-4 space-y-2.5"
        >
          <p className="text-xs font-semibold text-neutral-800">
            Scan pakai USB Barcode Scanner atau ketik token / NISN siswa:
          </p>
          <div className="flex gap-2">
            <input
              type="text"
              value={manualToken}
              onChange={(e) => setManualToken(e.target.value)}
              placeholder="Contoh: PRAMBON-... atau NISN"
              className="flex-1 rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-1000"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-full bg-primary-500 text-xs font-bold text-neutral-50 cursor-pointer"
            >
              Catat
            </button>
          </div>
        </form>
      )}

      {statusMessage && (
        <p
          className={`text-xs font-semibold ${
            feedbackState === 'success'
              ? 'text-success-800'
              : feedbackState === 'error'
              ? 'text-danger-500'
              : 'text-neutral-700'
          }`}
        >
          {statusMessage}
        </p>
      )}
    </div>
  );
}
