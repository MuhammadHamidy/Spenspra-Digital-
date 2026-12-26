'use client';

import React, { useState, useRef } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowsClockwise,
  BookBookmark,
  Camera,
  ChalkboardTeacher,
  Keyboard,
  QrCode,
  UserCheck,
  WarningCircle,
} from '@phosphor-icons/react';
import CameraBarcodeScanner from './CameraBarcodeScanner';
import VisitorProfileCard from './VisitorProfileCard';
import AttendanceStepsGuide from './AttendanceStepsGuide';
import { Badge, Button, PageHeader, Panel, Tile } from '@/components/ui';

export default function PerpusAttendanceScreen({
  selectedPurpose,
  activeBarcodeMode = 'PINJAM',
  setCurrentScreen,
  detectedStudent,
  setDetectedStudent,
  isProcessingBarcode,
  barcodeScanError,
  setBarcodeScanError,
  handleCompleteAttendanceOnly,
  handleResetBarcodeScan,
  handleBarcodeScanned,
  registeredMembers = [],
}) {
  const [scanMode, setScanMode] = useState('camera'); // 'camera' | 'manual'
  const [manualCode, setManualCode] = useState('');
  const [guestName, setGuestName] = useState('');
  const [guestJabatan, setGuestJabatan] = useState('');
  const [guestFormError, setGuestFormError] = useState('');
  const [isSubmittingGuest, setIsSubmittingGuest] = useState(false);
  const manualInputRef = useRef(null);

  const isGuest = selectedPurpose === 'TAMU';

  const purposeName =
    selectedPurpose === 'PEMBELAJARAN'
      ? 'Belajar di Kelas'
      : selectedPurpose === 'TAMU'
      ? 'Tamu / Pengunjung'
      : activeBarcodeMode === 'KEMBALI'
      ? 'Pengembalian Buku'
      : 'Peminjaman Buku';

  const purposeCategory =
    selectedPurpose === 'PEMBELAJARAN'
      ? 'perpus'
      : selectedPurpose === 'TAMU'
      ? 'siswa'
      : activeBarcodeMode === 'KEMBALI'
      ? 'presensi'
      : 'siswa';

  const PurposeIcon =
    selectedPurpose === 'PEMBELAJARAN'
      ? ChalkboardTeacher
      : selectedPurpose === 'TAMU'
      ? UserCheck
      : activeBarcodeMode === 'KEMBALI'
      ? ArrowsClockwise
      : BookBookmark;

  const isGuestOrClass = selectedPurpose === 'PEMBELAJARAN' || selectedPurpose === 'TAMU';
  const screenTitle = isGuest
    ? 'Buku Tamu Kunjungan Perpustakaan'
    : 'Pindai QR Code Kartu Pelajar / Guru';
  const screenSubtitle = isGuest
    ? 'Silakan isi nama dan jabatan Anda untuk mencatat kehadiran (tanpa scan barcode)'
    : isGuestOrClass
    ? 'Presensi QR code mandiri untuk pencatatan kunjungan perpus'
    : activeBarcodeMode === 'KEMBALI'
    ? 'Identifikasi siswa/guru untuk mengenali akun & mengecek buku yang dipinjam'
    : 'Identifikasi siswa/guru via QR code sebelum meminjam buku';

  // Quick preset samples (kept for parity with registeredMembers)
  const presetsToUse =
    registeredMembers.length > 0
      ? registeredMembers.slice(0, 5).map((m) => ({
          code: m.barcode_token,
          name: m.full_name || m.name,
        }))
      : [];
  void presetsToUse;

  const handleManualSubmit = (e) => {
    e.preventDefault();
    const clean = manualCode.trim();
    if (!clean) return;
    handleBarcodeScanned(clean);
    setManualCode('');
  };

  const handleGuestSubmit = async (e) => {
    e.preventDefault();
    const cleanName = guestName.trim();
    const cleanJabatan = guestJabatan.trim();

    if (!cleanName || !cleanJabatan) {
      setGuestFormError('Nama lengkap dan jabatan wajib diisi.');
      return;
    }

    setGuestFormError('');
    setIsSubmittingGuest(true);
    try {
      await handleCompleteAttendanceOnly({
        name: cleanName,
        jabatan: cleanJabatan,
      });
    } finally {
      setIsSubmittingGuest(false);
    }
  };

  const quickJabatanOptions = ['Tamu Dinas', 'Wali Murid', 'Alumni', 'Pengunjung Umum'];

  return (
    <div className="w-full max-w-5xl mx-auto flex flex-col items-center space-y-5">
      {/* Top PageHeader: Back button + Purpose Badge + Title */}
      <div className="w-full">
        <PageHeader
          backAction={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setCurrentScreen('purpose')}
              startIcon={<ArrowLeft size={16} weight="duotone" aria-hidden="true" />}
            >
              Ganti Keperluan
            </Button>
          }
          category={purposeCategory}
          badge={
            <span className="inline-flex items-center gap-1.5">
              <PurposeIcon size={14} weight="duotone" aria-hidden="true" />
              <span>{purposeName}</span>
            </span>
          }
          title={screenTitle}
          subtitle={screenSubtitle}
        />
      </div>

      {/* Guest Form (No Barcode Scan) OR Barcode Scanner & Profile Grid */}
      {isGuest ? (
        <Panel
          className="w-full max-w-xl"
          title="Form Kehadiran Tamu Perpustakaan"
          subtitle="Cukup masukkan nama dan jabatan Anda (tidak memerlukan scan barcode)"
          icon={<UserCheck size={20} weight="duotone" aria-hidden="true" />}
          badges={<Badge category="siswa">Buku Tamu</Badge>}
        >
          {guestFormError && (
            <div className="alert alert-danger" role="alert">
              <WarningCircle size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
              <span>{guestFormError}</span>
            </div>
          )}

          <form onSubmit={handleGuestSubmit} className="space-y-5">
            <div className="field">
              <label htmlFor="guest-name" className="label required">
                Nama Lengkap
              </label>
              <input
                id="guest-name"
                type="text"
                required
                value={guestName}
                onChange={(e) => {
                  setGuestName(e.target.value);
                  if (guestFormError) setGuestFormError('');
                }}
                placeholder="Masukkan nama lengkap Anda..."
                className="input"
                autoFocus
              />
            </div>

            <div className="field">
              <label htmlFor="guest-jabatan" className="label required">
                Jabatan
              </label>
              <input
                id="guest-jabatan"
                type="text"
                required
                value={guestJabatan}
                onChange={(e) => {
                  setGuestJabatan(e.target.value);
                  if (guestFormError) setGuestFormError('');
                }}
                placeholder="Contoh: Tamu Dinas / Wali Murid / Alumni / Umum..."
                className="input"
              />
              <div className="flex items-center gap-1.5 flex-wrap pt-1.5">
                <span className="hint m-0 mr-1">Pilihan cepat:</span>
                {quickJabatanOptions.map((opt) => (
                  <Button
                    key={opt}
                    type="button"
                    variant={guestJabatan === opt ? 'primary' : 'secondary'}
                    size="sm"
                    onClick={() => {
                      setGuestJabatan(opt);
                      if (guestFormError) setGuestFormError('');
                    }}
                  >
                    {opt}
                  </Button>
                ))}
              </div>
            </div>

            <div className="pt-1">
              <Button
                type="submit"
                variant="primary"
                size="lg"
                loading={isSubmittingGuest}
                disabled={isSubmittingGuest || !guestName.trim() || !guestJabatan.trim()}
                endIcon={<ArrowRight size={16} weight="duotone" aria-hidden="true" />}
                className="w-full"
              >
                {isSubmittingGuest ? 'Menyimpan Presensi...' : 'Selesaikan Presensi Kehadiran'}
              </Button>
            </div>
          </form>
        </Panel>
      ) : (
        <>
          <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Left Card: Barcode Scanner Viewfinder */}
            <Panel className="lg:col-span-7 flex flex-col justify-between">
              <div className="space-y-4">
                {/* Mode Switcher Tabs */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)]">
                  <div className="tabs border-b-0" role="tablist" aria-label="Metode input barcode">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={scanMode === 'camera'}
                      onClick={() => setScanMode('camera')}
                      className={`tab rounded-none! ${scanMode === 'camera' ? 'is-active' : ''}`}
                    >
                      <Camera size={16} weight="duotone" aria-hidden="true" />
                      <span>Kamera Scanner</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={scanMode === 'manual'}
                      onClick={() => {
                        setScanMode('manual');
                        setTimeout(() => manualInputRef.current?.focus(), 100);
                      }}
                      className={`tab rounded-none! ${scanMode === 'manual' ? 'is-active' : ''}`}
                    >
                      <Keyboard size={16} weight="duotone" aria-hidden="true" />
                      <span>Input Manual / USB</span>
                    </button>
                  </div>

                  <Badge category="barcode" className="mb-2 sm:mb-0">
                    Scanner Barcode Siap
                  </Badge>
                </div>

                {/* Scanner Area */}
                {scanMode === 'camera' ? (
                  <div className="viewfinder w-full">
                    <CameraBarcodeScanner
                      onScan={(code) => handleBarcodeScanned(code)}
                      disabled={Boolean(detectedStudent) || isProcessingBarcode}
                    />
                  </div>
                ) : (
                  <Tile
                    category="akademik"
                    className="aspect-[4/3] flex flex-col items-center justify-center p-6 text-center space-y-4"
                  >
                    <span className="tile__icon" aria-hidden="true">
                      <QrCode size={28} weight="duotone" />
                    </span>
                    <div className="space-y-1 max-w-sm">
                      <h4 className="list-title text-base m-0">Input Kode QR / NISN / NIP</h4>
                      <p className="card-subtitle m-0">
                        Gunakan scanner USB atau ketikkan NISN / NIP / Token QR kartu pelajar.
                      </p>
                    </div>
                    <form
                      onSubmit={handleManualSubmit}
                      className="w-full max-w-md flex items-center gap-2"
                    >
                      <input
                        ref={manualInputRef}
                        type="text"
                        value={manualCode}
                        onChange={(e) => setManualCode(e.target.value)}
                        placeholder="Contoh: PRAMBON-E454... atau NISN / NIP"
                        aria-label="Input kode QR, NISN, atau NIP"
                        className="input flex-1 tabular-nums"
                        autoFocus
                      />
                      <Button
                        type="submit"
                        variant="primary"
                        loading={isProcessingBarcode}
                        disabled={!manualCode.trim() || isProcessingBarcode}
                      >
                        Kirim
                      </Button>
                    </form>
                  </Tile>
                )}
              </div>
            </Panel>

            {/* Right Card: Visitor / Student Profile */}
            <VisitorProfileCard
              selectedPurpose={selectedPurpose}
              activeBarcodeMode={activeBarcodeMode}
              detectedStudent={detectedStudent}
              setDetectedStudent={setDetectedStudent}
              barcodeScanError={barcodeScanError}
              setBarcodeScanError={setBarcodeScanError}
              handleCompleteAttendanceOnly={handleCompleteAttendanceOnly}
              setCurrentScreen={setCurrentScreen}
              handleResetBarcodeScan={handleResetBarcodeScan}
            />
          </div>

          {/* Guide Steps */}
          <AttendanceStepsGuide selectedPurpose={selectedPurpose} />
        </>
      )}
    </div>
  );
}
