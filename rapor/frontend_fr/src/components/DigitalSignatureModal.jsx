'use client';

import React, { useRef, useState, useEffect } from 'react';
import Modal from '@/components/Modal';

export default function DigitalSignatureModal({
  isOpen,
  onClose,
  onSaveSignature,
  initialSignature = '',
  className = '',
  principalName = '',
  principalNip = '',
}) {
  const [activeTab, setActiveTab] = useState('CANVAS'); // 'CANVAS' | 'UPLOAD'
  const canvasRef = useRef(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasDrawn, setHasDrawn] = useState(false);
  const [uploadedImage, setUploadedImage] = useState(initialSignature || '');
  const [approverRole, setApproverRole] = useState('KEPALA_SEKOLAH'); // 'KEPALA_SEKOLAH' | 'ADMIN'
  const [notes, setNotes] = useState('Rapor telah diverifikasi dan disahkan secara resmi oleh Kepala Sekolah.');
  const [inputPrincipalName, setInputPrincipalName] = useState(principalName || '');
  const [inputPrincipalNip, setInputPrincipalNip] = useState(principalNip || '');

  const isAllClasses = className === 'ALL';

  // Sinkronisasi data saat modal dibuka
  useEffect(() => {
    if (isOpen) {
      setInputPrincipalName(principalName || '');
      setInputPrincipalNip(principalNip || '');
      if (initialSignature) {
        setUploadedImage(initialSignature);
      }
    }
  }, [isOpen, principalName, principalNip, initialSignature]);

  // Canvas drawing setup
  useEffect(() => {
    if (isOpen && activeTab === 'CANVAS' && canvasRef.current) {
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      // Set line style
      ctx.strokeStyle =
        getComputedStyle(document.documentElement).getPropertyValue('--text').trim() ||
        'rgb(30, 27, 58)';
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
    }
  }, [isOpen, activeTab]);

  const startDrawing = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX || e.touches?.[0]?.clientX) - rect.left;
    const y = (e.clientY || e.touches?.[0]?.clientY) - rect.top;

    ctx.beginPath();
    ctx.moveTo(x, y);
    setIsDrawing(true);
    setHasDrawn(true);
  };

  const draw = (e) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX || e.touches?.[0]?.clientX) - rect.left;
    const y = (e.clientY || e.touches?.[0]?.clientY) - rect.top;

    ctx.lineTo(x, y);
    ctx.stroke();
    e.preventDefault();
  };

  const stopDrawing = () => {
    setIsDrawing(false);
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  };

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      alert('Mohon pilih file gambar (PNG / JPG).');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      setUploadedImage(event.target.result);
    };
    reader.readAsDataURL(file);
  };

  const handleConfirmSubmit = () => {
    if (!inputPrincipalName.trim()) {
      alert(`Mohon masukkan Nama ${approverRole === 'ADMIN' ? 'Administrator' : 'Kepala Sekolah'} penandatangan pengesahan.`);
      return;
    }

    let finalSignatureData = '';
    let sigType = activeTab;

    if (activeTab === 'CANVAS') {
      const canvas = canvasRef.current;
      if (!canvas || !hasDrawn) {
        alert('Silakan bubuhkan tanda tangan langsung pada area kanvas terlebih dahulu.');
        return;
      }
      finalSignatureData = canvas.toDataURL('image/png');
    } else {
      if (!uploadedImage) {
        alert('Silakan unggah berkas gambar tanda tangan / stempel terlebih dahulu.');
        return;
      }
      finalSignatureData = uploadedImage;
    }

    onSaveSignature({
      signatureData: finalSignatureData,
      signatureType: sigType,
      notes,
      approverRole,
      principalName: inputPrincipalName.trim(),
      principalNip: inputPrincipalNip.trim(),
      signatoryTitle: approverRole === 'ADMIN' ? 'Administrator / Tim Kurikulum' : 'Kepala SMP Negeri 1 Prambon',
    });
  };

  if (!isOpen) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        isAllClasses
          ? 'Pengesahan Sekaligus untuk Seluruh Rombel (7A - 9B)'
          : `Pengesahan & Tanda Tangan Rapor ${className ? `Kelas ${className}` : ''}`
      }
    >
      <div className="space-y-4">
        {/* Banner Penjelasan Otoritas */}
        {isAllClasses && (
          <div className="alert alert-warning flex-col items-start gap-1">
            <p className="list-title">Pengesahan Massal Rapor Aktif</p>
            <p className="hint">
              Tanda tangan digital, Nama, dan NIP {approverRole === 'ADMIN' ? 'Administrator' : 'Kepala Sekolah'} di bawah ini akan langsung disematkan secara resmi ke <strong>seluruh rombel (Kelas 7A, 7B, 8A, 8B, 9A, 9B)</strong>.
            </p>
          </div>
        )}

        {/* Tab Pemilihan Otoritas Pengesahan: Kepala Sekolah atau Administrator */}
        <div className="tabs">
          <button
            type="button"
            onClick={() => {
              setApproverRole('KEPALA_SEKOLAH');
              setNotes('Rapor telah diverifikasi dan disahkan secara resmi oleh Kepala Sekolah.');
            }}
            className={`tab flex-1 justify-center ${approverRole === 'KEPALA_SEKOLAH' ? 'is-active' : ''}`}
          >
            Pengesahan Kepala Sekolah
          </button>
          <button
            type="button"
            onClick={() => {
              setApproverRole('ADMIN');
              setNotes('Rapor telah diverifikasi dan disahkan secara resmi oleh Administrator Kurikulum.');
            }}
            className={`tab flex-1 justify-center ${approverRole === 'ADMIN' ? 'is-active' : ''}`}
          >
            Pengesahan Administrator / TU
          </button>
        </div>

        {/* Form Identitas Penandatangan (Dapat Diinput & Diedit) */}
        <div className="doc-box space-y-3">
          <span className="section-heading">
            Identitas {approverRole === 'ADMIN' ? 'Administrator / Tim Kurikulum' : 'Kepala Sekolah'} Penandatangan
          </span>

          <div className="form">
            <div className="field">
              <label className="label required">
                Nama Lengkap {approverRole === 'ADMIN' ? 'Administrator' : 'Kepala Sekolah'}
              </label>
              <input
                type="text"
                value={inputPrincipalName}
                onChange={(e) => setInputPrincipalName(e.target.value)}
                placeholder={approverRole === 'ADMIN' ? 'Masukkan nama administrator beserta gelar' : 'Masukkan nama kepala sekolah beserta gelar'}
                className="input"
                required
              />
            </div>

            <div className="field">
              <label className="label">
                NIP / NUPTK {approverRole === 'ADMIN' ? 'Administrator' : 'Kepala Sekolah'}
              </label>
              <input
                type="text"
                value={inputPrincipalNip}
                onChange={(e) => setInputPrincipalNip(e.target.value)}
                placeholder="NIP (18 digit angka)"
                className="input"
              />
            </div>
          </div>
        </div>

        {/* Tab Pemilihan Metode Tanda Tangan */}
        <div className="tabs">
          <button
            type="button"
            onClick={() => setActiveTab('CANVAS')}
            className={`tab ${activeTab === 'CANVAS' ? 'is-active' : ''}`}
          >
            Tanda Tangan Langsung di Layar
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('UPLOAD')}
            className={`tab ${activeTab === 'UPLOAD' ? 'is-active' : ''}`}
          >
            Unggah Gambar Tanda Tangan / Stempel
          </button>
        </div>

        {/* Mode 1: Canvas Drawing */}
        {activeTab === 'CANVAS' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="hint">Gunakan mouse, trackpad, stylus, atau sentuhan jari pada kotak di bawah ini:</span>
              <button type="button" onClick={clearCanvas} className="btn btn-ghost btn-sm">
                Hapus / Ulangi
              </button>
            </div>
            <div className="card p-0 overflow-hidden relative flex items-center justify-center">
              <canvas
                ref={canvasRef}
                width={480}
                height={160}
                onMouseDown={startDrawing}
                onMouseMove={draw}
                onMouseUp={stopDrawing}
                onMouseLeave={stopDrawing}
                onTouchStart={startDrawing}
                onTouchMove={draw}
                onTouchEnd={stopDrawing}
                className="w-full h-40 cursor-crosshair touch-none"
              />
              {!hasDrawn && (
                <div className="absolute pointer-events-none select-none">
                  <span className="hint">Tanda tangan di sini</span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Mode 2: Upload File Image */}
        {activeTab === 'UPLOAD' && (
          <div className="space-y-3">
            <div className="field">
              <label className="label">
                Pilih Berkas Gambar Tanda Tangan (PNG Transparan / JPG):
              </label>
              <input
                type="file"
                accept="image/png, image/jpeg, image/webp"
                onChange={handleFileUpload}
                className="input"
              />
            </div>
            {uploadedImage ? (
              <div className="card flex items-center justify-center h-32">
                <img
                  src={uploadedImage}
                  alt="Pratinjau Tanda Tangan"
                  className="max-h-28 max-w-full object-contain"
                />
              </div>
            ) : (
              <div className="empty">Belum ada gambar yang diunggah</div>
            )}
          </div>
        )}

        {/* Catatan / Keterangan Pengesahan */}
        <div className="field">
          <label className="label">Catatan Pengesahan Rapor:</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="input"
          />
        </div>

        {/* Modal Actions */}
        <div className="modal-foot">
          <button type="button" onClick={onClose} className="btn btn-secondary">
            Batal
          </button>
          <button type="button" onClick={handleConfirmSubmit} className="btn btn-primary">
            <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
            </svg>
            <span>
              {isAllClasses ? 'Sahkan Semua Rapor (7A - 9B) Sekarang' : 'Sahkan Rapor Sekarang'}
            </span>
          </button>
        </div>
      </div>
    </Modal>
  );
}
