'use client';

import React, { useState } from 'react';
import {
  CloudArrowDown,
  CloudArrowUp,
  UploadSimple,
} from '@phosphor-icons/react';
import Modal from '@/components/Modal';
import { Badge, Button, PageHeader, Panel } from '@/components/ui';
import { gradeApi } from '@/lib/rapor/gradeApi';

export default function BackupRestorePage() {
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
    <div className="page space-y-6">
      {/* Header Banner */}
      <PageHeader
        badge="Administrator & Tim IT"
        category="erapor"
        metaBadges={[
          { label: 'SMP Negeri 1 Prambon', category: 'akademik' },
          { label: 'Integritas Data: Sistem Aktif', category: 'aktif' },
        ]}
        title="Backup & Restore Basis Data e-Rapor"
        keyword="e-Rapor"
        subtitle="Pencadangan snapshot lengkap nilai siswa, status penguncian, audit trail perubahan, dan pengesahan tanda tangan kepala sekolah untuk keamanan serta pemulihan sistem."
      />

      {/* Main Grid: Backup Card vs Restore Card */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* CARD 1: EXPORT / BACKUP */}
        <Panel
          title="Unduh Snapshot Backup"
          subtitle="Buat cadangan data e-Rapor instan dalam file JSON"
          icon={<CloudArrowDown size={20} weight="duotone" />}
          className="flex flex-col justify-between gap-5"
        >
          <div className="space-y-4">
            <p className="list-meta">
              Snapshot ini merangkum seluruh entitas esensial e-Rapor yang dapat disimpan secara offline
              atau dipindahkan ke server cadangan:
            </p>

            <div className="grid grid-cols-2 gap-3">
              <div className="kv-panel gap-1">
                <span className="list-title block">✓ Nilai Siswa (Grades)</span>
                <span className="list-meta block">Nilai PTS, PAS, Harian &amp; Kategori</span>
              </div>
              <div className="kv-panel gap-1">
                <span className="list-title block">✓ Kunci Nilai (Locks)</span>
                <span className="list-meta block">Status finalisasi per mapel &amp; kelas</span>
              </div>
              <div className="kv-panel gap-1">
                <span className="list-title block">✓ Log Audit Perubahan</span>
                <span className="list-meta block">Rekam jejak nilai lama, baru &amp; alasan</span>
              </div>
              <div className="kv-panel gap-1">
                <span className="list-title block">✓ Pengesahan Kepala Sekolah</span>
                <span className="list-meta block">Tanda tangan digital &amp; persetujuan</span>
              </div>
            </div>

            {backupSuccess && (
              <div className="alert alert-success flex-col items-start gap-2">
                <div className="list-title">Snapshot Berhasil Dibuat &amp; Diunduh!</div>
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span>File:</span>
                  <Badge category="rapor">{backupSuccess.fileName}</Badge>
                </div>
                <div className="grid grid-cols-2 gap-1 text-xs w-full">
                  <span>• {backupSuccess.gradesCount} Catatan Nilai</span>
                  <span>• {backupSuccess.locksCount} Kunci Nilai</span>
                  <span>• {backupSuccess.logsCount} Log Perubahan</span>
                  <span>• {backupSuccess.endorsementsCount} Pengesahan Kepsek</span>
                </div>
              </div>
            )}

            {backupError && (
              <div className="alert alert-danger">
                <span>{backupError}</span>
              </div>
            )}
          </div>

          <Button
            variant="primary"
            onClick={handleExportBackup}
            loading={isExporting}
            disabled={isExporting}
            startIcon={<CloudArrowDown size={16} weight="duotone" />}
            className="w-full"
          >
            {isExporting
              ? 'Mengekstrak Snapshot Data...'
              : 'Buat & Unduh Snapshot Sekarang (.json)'}
          </Button>
        </Panel>

        {/* CARD 2: IMPORT / RESTORE */}
        <Panel
          title="Pulihkan Data (Restore)"
          subtitle="Impor dan sinkronisasi kembali file snapshot JSON"
          icon={<CloudArrowUp size={20} weight="duotone" />}
          className="flex flex-col justify-between gap-5"
        >
          <div className="space-y-4">
            <div className="alert alert-warning flex-col items-start gap-1">
              <strong>Perhatian Sebelum Memulihkan:</strong>
              <span>
                Proses restore akan memperbarui atau memasukkan kembali record dari snapshot. Gunakan
                hanya file resmi yang dihasilkan oleh modul backup e-Rapor Spenspra.
              </span>
            </div>

            {/* Upload Dropzone */}
            <div className="field">
              <label className="label">Pilih File Snapshot Cadangan (.json)</label>
              <div className="dropzone relative">
                <input
                  type="file"
                  accept=".json"
                  onChange={handleFileChange}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
                <div className="flex flex-col items-center justify-center space-y-1">
                  <UploadSimple size={24} weight="duotone" />
                  <span className="list-title">
                    {selectedFile ? selectedFile.name : 'Klik atau seret file JSON ke sini'}
                  </span>
                  <span className="list-meta">
                    {selectedFile ? `${(selectedFile.size / 1024).toFixed(1)} KB` : 'Maksimal ukuran file 15 MB'}
                  </span>
                </div>
              </div>
            </div>

            {/* Parsed Payload Preview */}
            {filePayload && (
              <div className="kv-panel text-xs">
                <div className="kv-row">
                  <span className="list-title">Validasi Snapshot Berhasil:</span>
                  <Badge category="rapor">
                    Versi {filePayload.version || '1.0'}
                  </Badge>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>Nilai Siswa: <strong>{filePayload.grades?.length || 0} entri</strong></div>
                  <div>Kunci Nilai: <strong>{filePayload.grade_locks?.length || 0} entri</strong></div>
                  <div>Log Perubahan: <strong>{filePayload.grade_change_logs?.length || 0} entri</strong></div>
                  <div>Pengesahan: <strong>{filePayload.report_endorsements?.length || 0} entri</strong></div>
                </div>
                {filePayload.exported_at && (
                  <div className="list-meta">
                    Waktu Pembuatan Snapshot: {new Date(filePayload.exported_at).toLocaleString('id-ID')}
                  </div>
                )}
              </div>
            )}

            {parseError && (
              <div className="alert alert-danger">
                <span>{parseError}</span>
              </div>
            )}

            {restoreSuccess && (
              <div className="alert alert-success flex-col items-start gap-1">
                <strong>Pemulihan Data Selesai Berhasil!</strong>
                <span>
                  {restoreSuccess.message || 'Basis data telah disinkronkan kembali dengan snapshot cadangan.'}
                </span>
              </div>
            )}

            {restoreError && (
              <div className="alert alert-danger">
                <span>{restoreError}</span>
              </div>
            )}
          </div>

          <Button
            variant="danger"
            onClick={() => setIsConfirmModalOpen(true)}
            disabled={!filePayload || isRestoring}
            startIcon={<CloudArrowUp size={16} weight="duotone" />}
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
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <div className="alert alert-danger">
            <span>
              Tindakan ini akan menimpa dan memutakhirkan entitas rapor yang ada dengan data dari file snapshot. Pastikan Anda telah melakukan backup data terbaru sebelumnya.
            </span>
          </div>

          <div className="kv-panel gap-1 text-xs">
            <div className="list-title mb-1">Rincian Data yang Akan Dipulihkan:</div>
            <div>• Nilai Siswa: <strong>{filePayload?.grades?.length || 0} data</strong></div>
            <div>• Kunci Nilai: <strong>{filePayload?.grade_locks?.length || 0} data</strong></div>
            <div>• Log Perubahan: <strong>{filePayload?.grade_change_logs?.length || 0} data</strong></div>
            <div>• Pengesahan Rapor: <strong>{filePayload?.report_endorsements?.length || 0} data</strong></div>
          </div>

          <p className="hint m-0">
            Klik tombol <strong>&ldquo;Lanjutkan Pemulihan&rdquo;</strong> di bawah untuk mengonfirmasi operasi ini.
          </p>

          <div className="modal-foot">
            <Button
              variant="ghost"
              disabled={isRestoring}
              onClick={() => setIsConfirmModalOpen(false)}
            >
              Batal
            </Button>
            <Button
              variant="danger"
              loading={isRestoring}
              disabled={isRestoring}
              onClick={handleExecuteRestore}
            >
              {isRestoring ? 'Memulihkan Data...' : 'Lanjutkan Pemulihan'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
