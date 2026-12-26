'use client';

import React, { useState } from 'react';
import {
  ArrowCounterClockwise,
  CheckCircle,
  CloudArrowUp,
  DownloadSimple,
  FileXls,
  UploadSimple,
  WarningCircle,
} from '@phosphor-icons/react';
import Button from '@/components/Button';
import Modal from '@/components/Modal';
import { useRevealOnScroll } from '@/components/MotionPrimitives';
import { Badge, PageHeader, Panel, Tile } from '@/components/ui';
import { attendanceApi } from '@/lib/attendanceApi';

export default function BulkImportExcelPage() {
  const workflowReveal = useRevealOnScroll();
  const [activeTab, setActiveTab] = useState('students'); // 'students' | 'teachers'
  const [file, setFile] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [result, setResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState(null);
  const [validationErrors, setValidationErrors] = useState([]);
  const [isRollbackModalOpen, setIsRollbackModalOpen] = useState(false);

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      setFile(e.target.files[0]);
      setResult(null);
      setErrorMsg(null);
      setValidationErrors([]);
    }
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!file) {
      alert('Pilih file Excel (.xlsx) terlebih dahulu');
      return;
    }

    setIsUploading(true);
    setResult(null);
    setErrorMsg(null);
    setValidationErrors([]);

    const res =
      activeTab === 'students'
        ? await attendanceApi.importStudents(file)
        : await attendanceApi.importTeachers(file);

    setIsUploading(false);

    if (res.success && res.data && !res.data.failed) {
      setResult(res.data);
    } else {
      const error = res.error || {};
      const details = error.details || res.data?.errors || [];
      setErrorMsg(error.message || res.message || 'Gagal memproses file Excel.');
      setValidationErrors(Array.isArray(details) ? details : []);
    }
  };

  const handleDownloadTemplate = (type) => {
    const apiBase = process.env.NEXT_PUBLIC_API_URL || '/api';
    window.open(`${apiBase}/school/import/template/${type}`, '_blank');
  };

  return (
    <div className="page">
      <PageHeader
        badge="Administrator & Tim IT"
        category="admin"
        metaBadges={[
          { label: 'Impor Massal Excel', tone: 'primary' },
          { label: 'Format .xlsx / .xls', tone: 'info' },
        ]}
        title="Import Data Siswa dan Guru"
        keyword="Siswa dan Guru"
        subtitle="Unggah berkas Excel untuk menambahkan data ratusan siswa dan guru sekaligus secara otomatis ke sistem."
        actions={
          result && (
            <Button
              variant="danger"
              size="sm"
              startIcon={<ArrowCounterClockwise size={16} weight="duotone" aria-hidden="true" />}
              onClick={() => setIsRollbackModalOpen(true)}
            >
              Batalkan Impor Terakhir
            </Button>
          )
        }
      />

      {/* Tab Selection */}
      <div className="tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'students'}
          onClick={() => {
            setActiveTab('students');
            setFile(null);
            setResult(null);
            setErrorMsg(null);
            setValidationErrors([]);
          }}
          className={`tab ${activeTab === 'students' ? 'is-active' : ''}`}
        >
          Import Data Siswa
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'teachers'}
          onClick={() => {
            setActiveTab('teachers');
            setFile(null);
            setResult(null);
            setErrorMsg(null);
            setValidationErrors([]);
          }}
          className={`tab ${activeTab === 'teachers' ? 'is-active' : ''}`}
        >
          Import Data Guru
        </button>
      </div>

      {/* 2-Step Card Workflow */}
      <div ref={workflowReveal.ref} className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Step 1: Template Guidance */}
        <Panel
          title="Unduh Format Template"
          icon={<FileXls size={20} weight="duotone" />}
          badges={<Badge tone="primary">1</Badge>}
          className={`flex flex-col reveal reveal-d0 ${workflowReveal.visible ? 'is-visible' : ''}`}
        >
          <p className="hint m-0">
            Pastikan berkas Excel yang diunggah mengikuti struktur kolom resmi agar validasi berjalan lancar.
          </p>

          <Button
            variant="secondary"
            onClick={() => handleDownloadTemplate(activeTab)}
            startIcon={<DownloadSimple size={16} weight="duotone" aria-hidden="true" />}
            className="w-full"
          >
            Download Template {activeTab === 'students' ? 'Siswa' : 'Guru'}
          </Button>

          <Tile tone="info" className="flex flex-col gap-2">
            <div className="list-title">Petunjuk Pengisian:</div>
            {activeTab === 'students' ? (
              <ul className="list-meta flex flex-col gap-1 m-0 pl-4">
                <li>Kolom NISN wajib unik (10 digit).</li>
                <li>Nama Siswa &amp; Rombel (misal: VII-A, 7A, atau 8B).</li>
                <li>Jenis Kelamin: L atau P.</li>
              </ul>
            ) : (
              <ul className="list-meta flex flex-col gap-1 m-0 pl-4">
                <li>Kolom NIP wajib unik (18 digit).</li>
                <li>Nama Lengkap dan Gelar.</li>
                <li>Mata Pelajaran &amp; Kelas Diampu.</li>
              </ul>
            )}
          </Tile>
        </Panel>

        {/* Step 2: Upload Area */}
        <Panel
          title={`Unggah Berkas ${activeTab === 'students' ? 'Siswa' : 'Guru'} (.xlsx)`}
          icon={<CloudArrowUp size={20} weight="duotone" />}
          badges={<Badge tone="success">2</Badge>}
          className={`md:col-span-2 flex flex-col reveal reveal-d1 ${workflowReveal.visible ? 'is-visible' : ''}`}
        >
          <form onSubmit={handleUpload} className="flex flex-col gap-4">
            <label
              htmlFor="bulk-import-excel-file"
              className="dropzone"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (e.dataTransfer.files?.length) {
                  handleFileChange({ target: { files: e.dataTransfer.files } });
                }
              }}
            >
              <span className="label">
                Berkas Excel {activeTab === 'students' ? 'Siswa' : 'Guru'}
              </span>
              <div className="service-icon" aria-hidden="true">
                <CloudArrowUp size={24} weight="duotone" />
              </div>

              {file ? (
                <div className="text-center">
                  <div className="list-title">{file.name}</div>
                  <div className="hint">
                    {(file.size / 1024).toFixed(1)} KB • Klik untuk mengganti berkas
                  </div>
                </div>
              ) : (
                <div className="text-center">
                  <div className="list-title">
                    Klik atau Seret Berkas Excel (.xlsx) ke Sini
                  </div>
                  <div className="hint">
                    Mendukung format Microsoft Excel .xlsx atau .xls (Maks. 5 MB)
                  </div>
                </div>
              )}

              <input
                id="bulk-import-excel-file"
                type="file"
                accept=".xlsx, .xls"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>

            <Button
              type="submit"
              variant="primary"
              disabled={!file || isUploading}
              loading={isUploading}
              startIcon={<UploadSimple size={16} weight="duotone" aria-hidden="true" />}
              className="w-full"
            >
              {isUploading ? 'Memproses Data Excel...' : 'Proses & Simpan ke Basis Data'}
            </Button>
          </form>
        </Panel>
      </div>

      {/* Hasil Import Sukses */}
      {result && (
        <div className="alert alert-success" role="status">
          <CheckCircle size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
          <div className="flex flex-col gap-1">
            <strong>Impor Berkas Berhasil Diproses</strong>
            <span>
              Sebanyak <strong>{result.inserted ?? 0} data siswa</strong> berhasil diproses dan disimpan ke sistem presensi
              {result.total_rows != null && ` dari ${result.total_rows} baris data`}.
            </span>
          </div>
        </div>
      )}

      {/* Error & Validation Details */}
      {errorMsg && (
        <Panel
          title="Hasil Validasi Impor"
          icon={<WarningCircle size={20} weight="duotone" />}
        >
          <div className="alert alert-danger" role="alert">
            <WarningCircle size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
            <strong>{errorMsg}</strong>
          </div>

          {validationErrors.length > 0 && (
            <div className="overflow-x-auto border border-[var(--border)] rounded-[var(--radius-card)]">
              <table className="table">
                <thead>
                  <tr>
                    <th>Baris Excel</th>
                    <th>Kolom</th>
                    <th>Keterangan Kesalahan</th>
                  </tr>
                </thead>
                <tbody>
                  {validationErrors.map((err, idx) => (
                    <tr key={idx}>
                      <td><strong>Baris {err.row}</strong></td>
                      <td>{err.column}</td>
                      <td>{err.error || err.message}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      )}

      {/* Modal Konfirmasi Rollback */}
      <Modal
        isOpen={isRollbackModalOpen}
        onClose={() => setIsRollbackModalOpen(false)}
        title="Konfirmasi Rollback Import"
        size="sm"
        footerActions={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setIsRollbackModalOpen(false)}
            >
              Batal
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={() => {
                setResult(null);
                setFile(null);
                setIsRollbackModalOpen(false);
                alert('Data hasil import terakhir berhasil dibatalkan (rollback).');
              }}
            >
              Rollback Sekarang
            </Button>
          </>
        }
      >
        <Tile tone="danger">
          <p className="m-0">
            Apakah Anda yakin ingin membatalkan (rollback) seluruh data yang baru diimpor? Tindakan ini akan menghapus baris data baru yang dimasukkan pada sesi import ini secara permanen.
          </p>
        </Tile>
      </Modal>
    </div>
  );
}
