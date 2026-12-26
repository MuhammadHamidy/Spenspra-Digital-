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

  const viewfinderStateClass =
    feedbackState === 'success'
      ? 'is-success'
      : feedbackState === 'error'
      ? 'is-danger'
      : '';

  const alertStateClass =
    feedbackState === 'success'
      ? 'alert-success'
      : feedbackState === 'error'
      ? 'alert-danger'
      : 'alert-info';

  return (
    <div className="space-y-3">
      <div className="tabs">
        <button
          type="button"
          onClick={() => setScannerMode('webcam')}
          className={`tab ${scannerMode === 'webcam' ? 'is-active' : ''}`}
        >
          Kamera Webcam
        </button>
        <button
          type="button"
          onClick={() => setScannerMode('usb')}
          className={`tab ${scannerMode === 'usb' ? 'is-active' : ''}`}
        >
          Scanner USB / Input Token
        </button>
      </div>

      {scannerMode === 'webcam' ? (
        <div className={`viewfinder ${viewfinderStateClass}`.trim()}>
          <video ref={videoRef} muted playsInline className="w-full h-full object-cover" />
          {cameraLoading && (
            <div className="viewfinder-overlay">
              Menghubungkan kamera...
            </div>
          )}
          {!cameraLoading && !cameraActive && cameraError && (
            <div className="viewfinder-overlay">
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
          className="card space-y-3"
        >
          <div className="field">
            <label htmlFor="qr-manual-token" className="label">
              Scan pakai USB Barcode Scanner atau ketik token / NISN siswa
            </label>
            <div className="flex gap-2">
              <input
                id="qr-manual-token"
                type="text"
                value={manualToken}
                onChange={(e) => setManualToken(e.target.value)}
                placeholder="Contoh: PRAMBON-... atau NISN"
                className="input flex-1"
              />
              <button
                type="submit"
                className="btn btn-primary"
              >
                Catat
              </button>
            </div>
          </div>
        </form>
      )}

      {statusMessage && (
        <p className={`alert ${alertStateClass}`}>
          {statusMessage}
        </p>
      )}
    </div>
  );
}
