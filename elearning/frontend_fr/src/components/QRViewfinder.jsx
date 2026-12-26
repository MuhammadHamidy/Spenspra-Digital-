'use client';

import React, { useEffect, useRef, useState } from 'react';

export default function QRViewfinder({
  onScan,
  isScanning = true,
  feedbackState = 'idle', // 'idle' | 'success' | 'error'
  statusMessage = '',
}) {
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(true);
  const [cameraError, setCameraError] = useState(null);
  const [scannerMode, setScannerMode] = useState('webcam'); // 'webcam' | 'usb'
  const html5QrCodeRef = useRef(null);
  const scannerContainerId = 'reader-qr-viewfinder';

  // Inisialisasi Kamera HTML5-QRCode
  useEffect(() => {
    if (scannerMode !== 'webcam' || !isScanning) {
      cleanupCamera();
      setCameraLoading(false);
      return;
    }

    let isMounted = true;
    setCameraLoading(true);

    async function startCamera() {
      try {
        const { Html5Qrcode } = await import('html5-qrcode');
        if (!isMounted) return;

        if (!html5QrCodeRef.current) {
          html5QrCodeRef.current = new Html5Qrcode(scannerContainerId);
        }

        const qrCodeSuccessCallback = (decodedText) => {
          if (decodedText && isMounted) {
            onScan(decodedText);
          }
        };

        const config = {
          fps: 15,
          qrbox: { width: 220, height: 220 },
          aspectRatio: 1.3333,
        };

        await html5QrCodeRef.current.start(
          { facingMode: 'user' },
          config,
          qrCodeSuccessCallback,
          () => {} // silent scan failure saat scanning per frame
        );

        if (isMounted) {
          setCameraActive(true);
          setCameraLoading(false);
          setCameraError(null);
        }
      } catch (err) {
        console.warn('Gagal menghubungkan kamera:', err);
        if (isMounted) {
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
      isMounted = false;
      cleanupCamera();
    };
  }, [scannerMode, isScanning, onScan]);

  const cleanupCamera = () => {
    if (html5QrCodeRef.current && html5QrCodeRef.current.isScanning) {
      html5QrCodeRef.current
        .stop()
        .then(() => {
          try {
            html5QrCodeRef.current.clear();
          } catch (e) {}
          setCameraActive(false);
        })
        .catch((err) => console.warn('Error menghentikan kamera:', err));
    }
  };

  const viewfinderStateClass =
    feedbackState === 'success'
      ? 'is-success'
      : feedbackState === 'error'
      ? 'is-danger'
      : '';

  return (
    <div className="flex flex-col gap-3">
      {/* Mode Selector & Status Header */}
      <div className="topbar">
        <div className="actions">
          <button
            type="button"
            onClick={() => setScannerMode('webcam')}
            className={`tab ${scannerMode === 'webcam' ? 'is-active' : ''}`}
          >
            Webcam
          </button>
          <button
            type="button"
            onClick={() => setScannerMode('usb')}
            className={`tab ${scannerMode === 'usb' ? 'is-active' : ''}`}
          >
            Scanner USB
          </button>
        </div>

        <span
          className={`badge ${
            cameraActive || scannerMode === 'usb' ? 'badge-success' : 'badge-warning'
          }`}
        >
          {scannerMode === 'usb'
            ? 'Standby Scanner USB'
            : cameraActive
            ? 'Kamera Aktif'
            : cameraLoading
            ? 'Menghubungkan...'
            : 'Kamera Nonaktif'}
        </span>
      </div>

      {/* Frame Container */}
      <div className={`viewfinder w-full ${viewfinderStateClass}`.trim()}>
        {scannerMode === 'webcam' ? (
          <>
            {cameraLoading && (
              <div className="viewfinder-overlay flex-col gap-2 z-10">
                <span className="spinner" aria-hidden="true" />
                <span>Menghubungkan kamera...</span>
              </div>
            )}

            {/* Container untuk html5-qrcode */}
            <div id={scannerContainerId} className="w-full h-full object-cover" />

            {/* Bingkai Statis Reticle */}
            {!cameraError && cameraActive && (
              <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                <div className="viewfinder-reticle">
                  <span className="badge">
                    Posisikan QR di dalam kotak
                  </span>
                </div>
              </div>
            )}

            {/* Error Message jika kamera ditolak */}
            {cameraError && (
              <div className="viewfinder-overlay flex-col gap-3 z-10">
                <span className="badge badge-danger">Kamera Terkendala</span>
                <p className="max-w-xs m-0">{cameraError}</p>
                <div className="actions">
                  <button
                    type="button"
                    onClick={() => {
                      setCameraError(null);
                      setScannerMode('webcam');
                    }}
                    className="btn btn-primary btn-sm"
                  >
                    Coba Lagi
                  </button>
                  <button
                    type="button"
                    onClick={() => setScannerMode('usb')}
                    className="btn btn-secondary btn-sm"
                  >
                    Ganti ke Mode USB
                  </button>
                </div>
              </div>
            )}
          </>
        ) : (
          /* Mode USB Standby Screen */
          <div className="viewfinder-usb">
            <div className="service-icon text-sm font-semibold">
              USB
            </div>
            <div>
              <div className="card-title mb-1">Mode Scanner USB Siap</div>
              <p className="card-subtitle max-w-xs">
                Arahkan barcode scanner fisik ke kartu QR siswa. Pemindaian otomatis masuk ke sistem melalui keyboard input.
              </p>
            </div>
            <span className="badge badge-success">
              Siap Menerima Scan
            </span>
          </div>
        )}
      </div>

      {/* Aksesibilitas Live Announcer */}
      <div className="sr-only" aria-live="polite">
        {statusMessage}
      </div>
    </div>
  );
}
