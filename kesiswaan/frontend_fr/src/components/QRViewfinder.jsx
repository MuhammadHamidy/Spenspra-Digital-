'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowsClockwise, UploadSimple } from '@phosphor-icons/react';

const ZXING_CDN_URLS = [
  'https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/zxing-library/0.21.3/index.min.js',
  'https://unpkg.com/@zxing/library@0.21.3/umd/index.min.js',
];

const SUPPORTED_FORMATS = ['qr_code', 'code_128', 'ean_13', 'ean_8', 'code_39'];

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
  const [facingMode, setFacingMode] = useState(() => {
    if (typeof navigator === 'undefined') return 'environment';
    const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
      navigator.userAgent || ''
    );
    return isMobile ? 'environment' : 'user';
  });
  const [cameras, setCameras] = useState([]);
  const [activeCameraIndex, setActiveCameraIndex] = useState(0);
  const [activeCameraLabel, setActiveCameraLabel] = useState('');
  const [isSwitchingCamera, setIsSwitchingCamera] = useState(false);
  const [zxingStatus, setZxingStatus] = useState('idle'); // 'idle' | 'loading' | 'loaded' | 'failed'
  const [uploadError, setUploadError] = useState('');

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const fileInputRef = useRef(null);
  const manualInputRef = useRef(null);
  const zxingReaderRef = useRef(null);
  const onScanRef = useRef(onScan);
  const lastScanRef = useRef({ code: '', time: 0 });
  const mountedRef = useRef(true);

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      try {
        streamRef.current.getTracks().forEach((t) => t.stop());
      } catch {}
      streamRef.current = null;
    }
    if (videoRef.current) {
      try {
        videoRef.current.srcObject = null;
      } catch {}
    }
    if (mountedRef.current) {
      setCameraActive(false);
    }
  }, []);

  const emitDetectedCode = useCallback((rawValue) => {
    const cleanCode = String(rawValue || '').trim();
    if (!cleanCode) return;

    const now = Date.now();
    const prev = lastScanRef.current;
    if (cleanCode === prev.code && now - prev.time < 2000) return;
    if (now - prev.time < 900) return;

    lastScanRef.current = { code: cleanCode, time: now };
    onScanRef.current?.(cleanCode);
  }, []);

  // Load ZXing fallback from CDN lazily when BarcodeDetector is unavailable (or for image upload)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.ZXing) {
      setZxingStatus('loaded');
      return;
    }

    let cancelled = false;
    let cdnIndex = 0;
    setZxingStatus('loading');

    const loadNextCdn = () => {
      if (cancelled) return;
      if (window.ZXing) {
        setZxingStatus('loaded');
        return;
      }
      if (cdnIndex >= ZXING_CDN_URLS.length) {
        setZxingStatus('failed');
        return;
      }
      const url = ZXING_CDN_URLS[cdnIndex++];
      const existing = document.getElementById('zxing-script');
      if (existing) {
        if (existing.getAttribute('data-loaded') === 'true' && window.ZXing) {
          setZxingStatus('loaded');
          return;
        }
        existing.remove();
      }
      const script = document.createElement('script');
      script.id = 'zxing-script';
      script.src = url;
      script.async = true;
      script.onload = () => {
        if (cancelled) return;
        if (window.ZXing) {
          script.setAttribute('data-loaded', 'true');
          setZxingStatus('loaded');
        } else {
          loadNextCdn();
        }
      };
      script.onerror = () => {
        if (!cancelled) loadNextCdn();
      };
      document.head.appendChild(script);
    };

    loadNextCdn();

    return () => {
      cancelled = true;
    };
  }, []);

  const refreshCameraDevices = useCallback(async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.mediaDevices?.enumerateDevices) {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const videoInputs = devices.filter((d) => d.kind === 'videoinput');
        if (mountedRef.current) setCameras(videoInputs);
        return videoInputs;
      }
    } catch {}
    return [];
  }, []);

  const startCamera = useCallback(
    async (targetCameraIndexOrMode) => {
      if (!mountedRef.current) return;
      setCameraError(null);
      setUploadError('');
      setCameraLoading(true);
      setIsSwitchingCamera(true);
      stopCamera();

      try {
        if (!navigator?.mediaDevices?.getUserMedia) {
          throw new Error('Browser tidak mendukung akses kamera.');
        }

        const constraints = { audio: false };
        let chosenMode = facingMode;

        if (typeof targetCameraIndexOrMode === 'number' && cameras[targetCameraIndexOrMode]?.deviceId) {
          const targetDev = cameras[targetCameraIndexOrMode];
          constraints.video = {
            deviceId: { exact: targetDev.deviceId },
            width: { ideal: 1280, min: 640 },
            height: { ideal: 720, min: 480 },
          };
          setActiveCameraIndex(targetCameraIndexOrMode);
          setActiveCameraLabel(targetDev.label || `Kamera ${targetCameraIndexOrMode + 1}`);
        } else {
          if (typeof targetCameraIndexOrMode === 'string') {
            chosenMode = targetCameraIndexOrMode;
            setFacingMode(chosenMode);
          }
          constraints.video = {
            facingMode: { ideal: chosenMode },
            width: { ideal: 1280, min: 640 },
            height: { ideal: 720, min: 480 },
          };
        }

        let mediaStream = null;
        try {
          mediaStream = await navigator.mediaDevices.getUserMedia(constraints);
        } catch {
          try {
            mediaStream = await navigator.mediaDevices.getUserMedia({
              video: constraints.video?.deviceId ? { deviceId: constraints.video.deviceId } : true,
              audio: false,
            });
          } catch {
            mediaStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
          }
        }

        if (!mountedRef.current || !isScanning || scannerMode !== 'webcam') {
          mediaStream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = mediaStream;
        if (videoRef.current) {
          const video = videoRef.current;
          video.srcObject = mediaStream;
          video.setAttribute('playsinline', 'true');
          video.setAttribute('webkit-playsinline', 'true');
          video.setAttribute('autoplay', 'true');
          video.muted = true;
          try {
            await video.play();
          } catch {}
        }

        setCameraActive(true);
        const videoTrack = mediaStream.getVideoTracks()?.[0];
        if (videoTrack?.label) setActiveCameraLabel(videoTrack.label);

        const updatedDevices = await refreshCameraDevices();
        if (videoTrack && updatedDevices.length > 0) {
          const foundIdx = updatedDevices.findIndex(
            (d) => d.deviceId === videoTrack.getSettings()?.deviceId || d.label === videoTrack.label
          );
          if (foundIdx >= 0) {
            setActiveCameraIndex(foundIdx);
            setActiveCameraLabel(updatedDevices[foundIdx].label || `Kamera ${foundIdx + 1}`);
          }
        }
      } catch (err) {
        if (!mountedRef.current) return;
        setCameraActive(false);
        const msg =
          err?.name === 'NotAllowedError'
            ? 'Izin akses kamera ditolak. Izinkan akses kamera di browser atau gunakan Upload Foto / Scanner USB.'
            : err?.name === 'NotFoundError'
            ? 'Kamera tidak ditemukan. Gunakan tombol Upload Foto Kartu QR atau tab Scanner USB / Input Manual.'
            : 'Akses kamera tidak tersedia. Gunakan Upload Foto Kartu QR atau tab Scanner USB / Input Manual.';
        setCameraError(msg);
      } finally {
        if (mountedRef.current) {
          setCameraLoading(false);
          setIsSwitchingCamera(false);
        }
      }
    },
    [cameras, facingMode, isScanning, refreshCameraDevices, scannerMode, stopCamera]
  );

  // Start/stop camera cleanly when scannerMode or isScanning changes
  useEffect(() => {
    if (scannerMode !== 'webcam' || !isScanning) {
      stopCamera();
      setCameraLoading(false);
      return undefined;
    }
    startCamera();
    return () => {
      stopCamera();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scannerMode, isScanning]);

  // Autofocus manual input when switching to USB tab
  useEffect(() => {
    if (scannerMode === 'usb' && isScanning) {
      const t = setTimeout(() => manualInputRef.current?.focus(), 60);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [scannerMode, isScanning]);

  const switchCamera = useCallback(async () => {
    if (isSwitchingCamera) return;
    if (cameras.length > 1) {
      const nextIdx = (activeCameraIndex + 1) % cameras.length;
      await startCamera(nextIdx);
    } else {
      const nextMode = facingMode === 'environment' ? 'user' : 'environment';
      await startCamera(nextMode);
    }
  }, [activeCameraIndex, cameras, facingMode, isSwitchingCamera, startCamera]);

  const decodeCanvasWithZxing = useCallback((canvas) => {
    if (typeof window === 'undefined' || !window.ZXing || !canvas) return null;
    try {
      if (window.ZXing.BrowserMultiFormatReader) {
        if (!zxingReaderRef.current) {
          zxingReaderRef.current = new window.ZXing.BrowserMultiFormatReader();
        }
        const res = zxingReaderRef.current.decodeFromCanvas(canvas);
        if (res?.getText) return res.getText();
      }
    } catch {}
    if (!window.ZXing.HTMLCanvasElementLuminanceSource) return null;
    try {
      const lum = new window.ZXing.HTMLCanvasElementLuminanceSource(canvas);
      const bitmap = new window.ZXing.BinaryBitmap(new window.ZXing.HybridBinarizer(lum));
      const reader = new window.ZXing.MultiFormatReader();
      const res = reader.decode(bitmap);
      return res?.getText?.() || null;
    } catch {
      return null;
    }
  }, []);

  // Scanning loop: BarcodeDetector primary, ZXing canvas fallback (+2x center crop retry)
  useEffect(() => {
    if (!cameraActive || !isScanning || scannerMode !== 'webcam') return undefined;

    let detector = null;
    const hasNativeDetector = typeof window !== 'undefined' && 'BarcodeDetector' in window;
    if (hasNativeDetector) {
      try {
        detector = new window.BarcodeDetector({ formats: SUPPORTED_FORMATS });
      } catch {
        detector = null;
      }
    }

    if (!detector && zxingStatus === 'failed') {
      setCameraError(
        'Deteksi QR otomatis via kamera belum didukung browser ini. Gunakan Upload Foto Kartu QR atau tab Scanner USB / Input Manual.'
      );
      return undefined;
    }

    let isProcessing = false;
    const interval = setInterval(async () => {
      if (isProcessing || !videoRef.current) return;
      const video = videoRef.current;
      if (video.readyState < 2 || video.paused) return;

      isProcessing = true;
      let detected = null;

      if (detector) {
        try {
          const codes = await detector.detect(video);
          if (Array.isArray(codes) && codes.length > 0 && codes[0].rawValue) {
            detected = codes[0].rawValue;
          }
        } catch {}
      }

      if (!detected && window.ZXing && canvasRef.current) {
        try {
          const canvas = canvasRef.current;
          const w = video.videoWidth || 640;
          const h = video.videoHeight || 480;
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(video, 0, 0, w, h);
            detected = decodeCanvasWithZxing(canvas);

            if (!detected) {
              const cropSize = Math.floor(Math.min(w, h) * 0.72);
              const cropX = Math.floor((w - cropSize) / 2);
              const cropY = Math.floor((h - cropSize) / 2);
              const cropCanvas = document.createElement('canvas');
              cropCanvas.width = cropSize * 2;
              cropCanvas.height = cropSize * 2;
              const cropCtx = cropCanvas.getContext('2d', { willReadFrequently: true });
              cropCtx?.drawImage(
                video,
                cropX,
                cropY,
                cropSize,
                cropSize,
                0,
                0,
                cropCanvas.width,
                cropCanvas.height
              );
              detected = decodeCanvasWithZxing(cropCanvas);
            }
          }
        } catch {}
      }

      if (detected) {
        emitDetectedCode(detected);
      }

      isProcessing = false;
    }, 220);

    return () => clearInterval(interval);
  }, [cameraActive, decodeCanvasWithZxing, emitDetectedCode, isScanning, scannerMode, zxingStatus]);

  const handleUploadImage = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError('');

    // 1. Native BarcodeDetector
    if (typeof window !== 'undefined' && 'BarcodeDetector' in window) {
      try {
        const detector = new window.BarcodeDetector({ formats: SUPPORTED_FORMATS });
        const imgBitmap = await createImageBitmap(file);
        const codes = await detector.detect(imgBitmap);
        if (Array.isArray(codes) && codes.length > 0 && codes[0].rawValue) {
          emitDetectedCode(codes[0].rawValue);
          return;
        }
      } catch {}
    }

    // 2. ZXing decodeFromImageElement
    if (typeof window !== 'undefined' && window.ZXing) {
      const imgUrl = URL.createObjectURL(file);
      try {
        if (!zxingReaderRef.current) {
          zxingReaderRef.current = new window.ZXing.BrowserMultiFormatReader();
        }
        const img = new Image();
        await new Promise((resolve, reject) => {
          img.onload = resolve;
          img.onerror = reject;
          img.src = imgUrl;
        });
        const res = await zxingReaderRef.current.decodeFromImageElement(img);
        if (res?.getText?.()) {
          emitDetectedCode(res.getText());
          return;
        }
      } catch {
        // fallback error handled below
      } finally {
        URL.revokeObjectURL(imgUrl);
      }
    }

    setUploadError(
      'Barcode / QR tidak terbaca dari foto tersebut. Pastikan gambar jelas, terang, dan fokus pada kartu barcode siswa.'
    );
  };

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
          Scanner USB / Input Manual
        </button>
      </div>

      {scannerMode === 'webcam' ? (
        <div className="space-y-2.5">
          <div className={`viewfinder ${viewfinderStateClass}`.trim()}>
            <video ref={videoRef} muted playsInline autoPlay className="w-full h-full object-cover" />
            <canvas ref={canvasRef} className="hidden" aria-hidden="true" />
            {cameraActive && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="viewfinder-reticle" />
              </div>
            )}
            {cameraLoading && (
              <div className="viewfinder-overlay">Menghubungkan kamera...</div>
            )}
            {!cameraLoading && !cameraActive && cameraError && (
              <div className="viewfinder-overlay">{cameraError}</div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={isSwitchingCamera}
                onClick={switchCamera}
              >
                <ArrowsClockwise size={14} weight="bold" aria-hidden="true" />
                Balik Kamera
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => fileInputRef.current?.click()}
              >
                <UploadSimple size={14} weight="bold" aria-hidden="true" />
                Upload Foto Kartu QR
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleUploadImage}
              />
            </div>
            <span className="text-xs text-[#5F5B78] truncate max-w-[220px]" title={activeCameraLabel}>
              {zxingStatus === 'loading' && !('BarcodeDetector' in (typeof window !== 'undefined' ? window : {}))
                ? 'Menyiapkan pembaca QR...'
                : activeCameraLabel || 'Arahkan QR kartu siswa ke bingkai'}
            </span>
          </div>

          {uploadError && (
            <p className="alert alert-danger">{uploadError}</p>
          )}
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (manualToken.trim()) {
              emitDetectedCode(manualToken.trim());
              setManualToken('');
            }
          }}
          className="card space-y-3"
        >
          <div className="field">
            <label htmlFor="qr-manual-token" className="label">
              Scan pakai USB Barcode Scanner atau ketik token / NISN siswa
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                ref={manualInputRef}
                id="qr-manual-token"
                type="text"
                value={manualToken}
                onChange={(e) => setManualToken(e.target.value)}
                placeholder="Scan dengan USB Scanner atau ketik Barcode Token / NISN siswa..."
                className="input flex-1"
              />
              <button type="submit" className="btn btn-primary shrink-0">
                Catat
              </button>
            </div>
          </div>
        </form>
      )}

      {statusMessage && (
        <p className={`alert ${alertStateClass}`}>{statusMessage}</p>
      )}
    </div>
  );
}
