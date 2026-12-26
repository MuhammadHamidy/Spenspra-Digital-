'use client';

import React, { useState } from 'react';
import {
  ArrowsClockwise,
  CheckCircle,
  CloudArrowDown,
  CloudArrowUp,
  DownloadSimple,
  FileArrowUp,
  Warning,
  WarningCircle,
} from '@phosphor-icons/react';
import Button from '@/components/Button';
import Modal from '@/components/Modal';
import { useRevealOnScroll } from '@/components/MotionPrimitives';
import { Badge, PageHeader, Panel, Tile } from '@/components/ui';
import { gradeApi } from '@/lib/gradeApi';

export default function BackupRestorePage() {
  const cardsReveal = useRevealOnScroll();
  // Backup state
  const [isExporting, setIsExporting] = useState(false);
  const [backupSuccess, setBackupSuccess] = useState(null);
  const [backupError, setBackupError] = useState(null);

  // Restore state
  const [selectedFile, setSelectedFile] = useState(null);
  const [filePayload, setFilePayload] = useState(null);
  const [parseError, setParseError] = useState(null);
  const [isRestoring, setIsRestoring] = useState(false);
  const [restoreSuccess, setRestoreSuccess] = useState(null);
  const [restoreError, setRestoreError] = useState(null);
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);

  // Handle Export Backup
  const handleExportBackup = async () => {
    setIsExporting(true);
    setBackupSuccess(null);
    setBackupError(null);

    try {
      const res = await gradeApi.exportBackup();
      if (!res.success || !res.data) {
        throw new Error(res.message || 'Gagal mengekspor data backup dari server.');
      }

      const backupData = res.data;
      const jsonStr = JSON.stringify(backupData, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8;' });
      const url = URL.createObjectURL(blob);

      const now = new Date();
      const timestamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
        now.getDate()
      ).padStart(2, '0')}_${String(now.getHours()).padStart(2, '0')}${String(
        now.getMinutes()
      ).padStart(2, '0')}`;
      const fileName = `backup_rapor_spenspra_${timestamp}.json`;

      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', fileName);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      setBackupSuccess({
        fileName,
        timestamp: new Date().toLocaleString('id-ID'),
        gradesCount: backupData.grades?.length || 0,
        locksCount: backupData.grade_locks?.length || 0,
        logsCount: backupData.grade_change_logs?.length || 0,
        endorsementsCount: backupData.report_endorsements?.length || 0,
      });
    } catch (err) {
      console.error('Backup error:', err);
      setBackupError(err.message || 'Terjadi kesalahan saat mengekspor backup.');
    } finally {
      setIsExporting(false);
    }
  };

  // Handle File Selection for Restore
  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    setParseError(null);
    setRestoreSuccess(null);
    setRestoreError(null);
    setSelectedFile(file || null);
    setFilePayload(null);

    if (!file) return;

    if (!file.name.endsWith('.json')) {
      setParseError('Format file harus berupa file JSON (.json) yang sah.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target.result;
        const parsed = JSON.parse(text);

        // Validasi struktur dasar
        if (
          !parsed ||
          (!Array.isArray(parsed.grades) &&
            !Array.isArray(parsed.grade_locks) &&
            !Array.isArray(parsed.grade_change_logs) &&
            !Array.isArray(parsed.report_endorsements))
        ) {
          throw new Error('Format file tidak sesuai dengan skema cadangan e-Rapor Spenspra.');
        }

        setFilePayload(parsed);
      } catch (err) {
        setParseError(`File tidak dapat dibaca atau korup: ${err.message}`);
        setFilePayload(null);
      }
    };
    reader.readAsText(file);
  };

  // Handle Execute Restore
  const handleExecuteRestore = async () => {
    if (!filePayload) return;

    setIsRestoring(true);
    setRestoreError(null);
    setRestoreSuccess(null);

    try {
      const res = await gradeApi.restoreBackup(filePayload);
      if (!res.success) {
        throw new Error(res.message || 'Server menolak pemulihan data.');
      }

      setRestoreSuccess(res.data || { message: 'Data berhasil dipulihkan.' });
      setIsConfirmModalOpen(false);
      setSelectedFile(null);
      setFilePayload(null);
    } catch (err) {
      console.error('Restore error:', err);
      setRestoreError(err.message || 'Gagal memulihkan basis data.');
      setIsConfirmModalOpen(false);
    } finally {
      setIsRestoring(false);
    }
  };

  return (
    <div className="page pb-12">
      <PageHeader
        badge="Administrator & Tim IT"
        category="admin"
        metaBadges={[
          { label: 'SMP Negeri 1 Prambon', tone: 'primary' },
          { label: 'Integritas Data: Sistem Aktif', tone: 'success' },
        ]}
        title="Backup & Restore Basis Data e-Rapor"
        keyword="Basis Data"
        subtitle="Pencadangan snapshot lengkap nilai siswa, status penguncian, audit trail perubahan, dan pengesahan tanda tangan kepala sekolah untuk keamanan serta pemulihan sistem."
      />

      {/* Main Grid: Backup Card vs Restore Card */}
      <div
        ref={cardsReveal.ref}
        className="grid grid-cols-1 lg:grid-cols-2 gap-4"
      >
        {/* CARD 1: EXPORT / BACKUP */}
        <Panel
          title="Unduh Snapshot Backup"
          subtitle="Buat cadangan data e-Rapor instan dalam file JSON"
          icon={<CloudArrowDown size={20} weight="duotone" />}
          className={`flex flex-col justify-between reveal reveal-d0 ${cardsReveal.visible ? 'is-visible' : ''}`}
        >
          <div className="flex flex-col gap-4">
            <p className="hint m-0">
              Snapshot ini merangkum seluruh entitas esensial e-Rapor yang dapat disimpan secara offline
              atau dipindahkan ke server cadangan:
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Tile tone="success" className="flex items-start gap-3">
                <span className="tile__icon" aria-hidden="true">
                  <CheckCircle size={20} weight="duotone" />
                </span>
                <div>
                  <div className="list-title">Nilai Siswa (Grades)</div>
                  <div className="list-meta">Nilai PTS, PAS, Harian &amp; Kategori</div>
                </div>
              </Tile>

              <Tile tone="success" className="flex items-start gap-3">
                <span className="tile__icon" aria-hidden="true">
                  <CheckCircle size={20} weight="duotone" />
                </span>
                <div>
                  <div className="list-title">Kunci Nilai (Locks)</div>
                  <div className="list-meta">Status finalisasi per mapel &amp; kelas</div>
                </div>
              </Tile>

              <Tile tone="success" className="flex items-start gap-3">
                <span className="tile__icon" aria-hidden="true">
                  <CheckCircle size={20} weight="duotone" />
                </span>
                <div>
                  <div className="list-title">Log Audit Perubahan</div>
                  <div className="list-meta">Rekam jejak nilai lama, baru &amp; alasan</div>
                </div>
              </Tile>

              <Tile tone="success" className="flex items-start gap-3">
                <span className="tile__icon" aria-hidden="true">
                  <CheckCircle size={20} weight="duotone" />
                </span>
                <div>
                  <div className="list-title">Pengesahan Kepala Sekolah</div>
                  <div className="list-meta">Tanda tangan digital &amp; persetujuan</div>
                </div>
              </Tile>
            </div>

            {backupSuccess && (
              <div className="alert alert-success" role="status">
                <CheckCircle size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
                <div className="flex flex-col gap-2 w-full">
                  <strong>Snapshot Berhasil Dibuat &amp; Diunduh!</strong>
                  <span>
                    File: <strong>{backupSuccess.fileName}</strong>
                  </span>
                  <div className="grid grid-cols-2 gap-1">
                    <span>• {backupSuccess.gradesCount} Catatan Nilai</span>
                    <span>• {backupSuccess.locksCount} Kunci Nilai</span>
                    <span>• {backupSuccess.logsCount} Log Perubahan</span>
                    <span>• {backupSuccess.endorsementsCount} Pengesahan Kepsek</span>
                  </div>
                </div>
              </div>
            )}

            {backupError && (
              <div className="alert alert-danger" role="alert">
                <WarningCircle size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
                <span>{backupError}</span>
              </div>
            )}
          </div>

          <Button
            variant="primary"
            onClick={handleExportBackup}
            loading={isExporting}
            startIcon={<DownloadSimple size={16} weight="duotone" aria-hidden="true" />}
            className="w-full"
          >
            {isExporting ? 'Mengekstrak Snapshot Data...' : 'Buat & Unduh Snapshot Sekarang (.json)'}
          </Button>
        </Panel>

        {/* CARD 2: IMPORT / RESTORE */}
        <Panel
          title="Pulihkan Data (Restore)"
          subtitle="Impor dan sinkronisasi kembali file snapshot JSON"
          icon={<CloudArrowUp size={20} weight="duotone" />}
          className={`flex flex-col justify-between reveal reveal-d1 ${cardsReveal.visible ? 'is-visible' : ''}`}
        >
          <div className="flex flex-col gap-4">
            <div className="alert alert-warning">
              <Warning size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
              <div className="flex flex-col gap-1">
                <strong>Perhatian Sebelum Memulihkan:</strong>
                <span>
                  Proses restore akan memperbarui atau memasukkan kembali record dari snapshot. Gunakan
                  hanya file resmi yang dihasilkan oleh modul backup e-Rapor Spenspra.
                </span>
              </div>
            </div>

            {/* Upload Dropzone */}
            <div className="field">
              <label className="label" htmlFor="restore-snapshot-file">
                Pilih File Snapshot Cadangan (.json)
              </label>
              <label
                htmlFor="restore-snapshot-file"
                className="dropzone"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (e.dataTransfer.files?.length) {
                    handleFileChange({ target: { files: e.dataTransfer.files } });
                  }
                }}
              >
                <FileArrowUp size={32} weight="duotone" aria-hidden="true" />
                <span className="list-title">
                  {selectedFile ? selectedFile.name : 'Klik atau seret file JSON ke sini'}
                </span>
                <span className="hint">
                  {selectedFile ? `${(selectedFile.size / 1024).toFixed(1)} KB` : 'Maksimal ukuran file 15 MB'}
                </span>
                <input
                  id="restore-snapshot-file"
                  type="file"
                  accept=".json"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </div>

            {/* Parsed Payload Preview */}
            {filePayload && (
              <Tile tone="info" className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="list-title">Validasi Snapshot Berhasil</span>
                  <Badge tone="info">Versi {filePayload.version || '1.0'}</Badge>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="list-meta">
                    Nilai Siswa: <strong>{filePayload.grades?.length || 0} entri</strong>
                  </div>
                  <div className="list-meta">
                    Kunci Nilai: <strong>{filePayload.grade_locks?.length || 0} entri</strong>
                  </div>
                  <div className="list-meta">
                    Log Perubahan: <strong>{filePayload.grade_change_logs?.length || 0} entri</strong>
                  </div>
                  <div className="list-meta">
                    Pengesahan: <strong>{filePayload.report_endorsements?.length || 0} entri</strong>
                  </div>
                </div>
                {filePayload.exported_at && (
                  <div className="hint">
                    Waktu Pembuatan Snapshot: {new Date(filePayload.exported_at).toLocaleString('id-ID')}
                  </div>
                )}
              </Tile>
            )}

            {parseError && (
              <div className="alert alert-danger" role="alert">
                <WarningCircle size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
                <span>{parseError}</span>
              </div>
            )}

            {restoreSuccess && (
              <div className="alert alert-success" role="status">
                <CheckCircle size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
                <div className="flex flex-col gap-1">
                  <strong>Pemulihan Data Selesai Berhasil!</strong>
                  <span>
                    {restoreSuccess.message || 'Basis data telah disinkronkan kembali dengan snapshot cadangan.'}
                  </span>
                </div>
              </div>
            )}

            {restoreError && (
              <div className="alert alert-danger" role="alert">
                <WarningCircle size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
                <span>{restoreError}</span>
              </div>
            )}
          </div>

          <Button
            variant="danger"
            onClick={() => setIsConfirmModalOpen(true)}
            disabled={!filePayload || isRestoring}
            startIcon={<ArrowsClockwise size={16} weight="duotone" aria-hidden="true" />}
            className="w-full"
          >
            Mulai Proses Pemulihan (Restore)
          </Button>
        </Panel>
      </div>

      {/* Modal Konfirmasi Keamanan Restore */}
      <Modal
        isOpen={isConfirmModalOpen}
        onClose={() => !isRestoring && setIsConfirmModalOpen(false)}
        title="Konfirmasi Pemulihan Data e-Rapor"
        size="sm"
        footerActions={
          <>
            <Button
              variant="secondary"
              disabled={isRestoring}
              onClick={() => setIsConfirmModalOpen(false)}
            >
              Batal
            </Button>
            <Button
              variant="danger"
              loading={isRestoring}
              onClick={handleExecuteRestore}
            >
              {isRestoring ? 'Memulihkan Data...' : 'Lanjutkan Pemulihan'}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <div className="alert alert-danger">
            <Warning size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
            <p className="m-0">
              Tindakan ini akan menimpa dan memutakhirkan entitas rapor yang ada dengan data dari file snapshot. Pastikan Anda telah melakukan backup data terbaru sebelumnya.
            </p>
          </div>

          <Tile tone="danger" className="flex flex-col gap-1">
            <div className="list-title">Rincian Data yang Akan Dipulihkan:</div>
            <div className="list-meta">• Nilai Siswa: <strong>{filePayload?.grades?.length || 0} data</strong></div>
            <div className="list-meta">• Kunci Nilai: <strong>{filePayload?.grade_locks?.length || 0} data</strong></div>
            <div className="list-meta">• Log Perubahan: <strong>{filePayload?.grade_change_logs?.length || 0} data</strong></div>
            <div className="list-meta">• Pengesahan Rapor: <strong>{filePayload?.report_endorsements?.length || 0} data</strong></div>
          </Tile>

          <p className="hint m-0">
            Klik tombol <strong>&quot;Lanjutkan Pemulihan&quot;</strong> di bawah untuk mengonfirmasi operasi ini.
          </p>
        </div>
      </Modal>
    </div>
  );
}
