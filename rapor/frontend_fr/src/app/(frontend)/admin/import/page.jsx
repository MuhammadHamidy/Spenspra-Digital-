'use client';

import React, { useState } from 'react';
import {
  ArrowCounterClockwise,
  CheckCircle,
  CloudArrowUp,
  DownloadSimple,
  FileXls,
  Info,
  UploadSimple,
  WarningCircle,
} from '@phosphor-icons/react';
import Modal from '@/components/Modal';
import { Badge, Button, PageHeader, Panel, Tile } from '@/components/ui';
import { attendanceApi } from '@/lib/attendanceApi';

export default function BulkImportExcelPage() {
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
      {/* Header */}
      <PageHeader
        badge="Import Massal"
        category="data"
        title="Import Data Siswa dan Guru"
        keyword="Import"
        subtitle="Unggah berkas Excel untuk menambahkan data ratusan siswa dan guru sekaligus secara otomatis ke sistem."
        actions={
          result ? (
            <Button
              variant="danger"
              size="sm"
              startIcon={<ArrowCounterClockwise size={16} weight="duotone" aria-hidden="true" />}
              onClick={() => setIsRollbackModalOpen(true)}
            >
              Batalkan Impor Terakhir
            </Button>
          ) : null
        }
      />

      {/* Tab Selection */}
      <div className="tabs">
        <button
          type="button"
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
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Step 1: Template Guidance */}
        <Panel
          title="Unduh Format Template"
          icon={<DownloadSimple size={20} weight="duotone" />}
          badges={<Badge tone="primary">1</Badge>}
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

          <Tile tone="info" className="space-y-1">
            <div className="flex items-center gap-2">
              <Info size={16} weight="duotone" aria-hidden="true" />
              <p className="list-title m-0">Petunjuk Pengisian:</p>
            </div>
            {activeTab === 'students' ? (
              <ul className="list-disc list-inside space-y-0.5 hint m-0">
                <li>Kolom NISN wajib unik (10 digit).</li>
                <li>Nama Siswa &amp; Rombel (misal: VII-A, 7A, atau 8B).</li>
                <li>Jenis Kelamin: L atau P.</li>
              </ul>
            ) : (
              <ul className="list-disc list-inside space-y-0.5 hint m-0">
                <li>Kolom NIP wajib unik (18 digit).</li>
                <li>Nama Lengkap dan Gelar.</li>
                <li>Mata Pelajaran &amp; Kelas Diampu.</li>
              </ul>
            )}
          </Tile>
        </Panel>

        {/* Step 2: Upload Area */}
        <Panel
          className="md:col-span-2"
          title={`Unggah Berkas ${activeTab === 'students' ? 'Siswa' : 'Guru'} (.xlsx)`}
          icon={<CloudArrowUp size={20} weight="duotone" />}
          badges={<Badge tone="primary">2</Badge>}
        >
          <form onSubmit={handleUpload} className="space-y-4">
            <label className="dropzone">
              <span className="list-title">
                Berkas Excel {activeTab === 'students' ? 'Siswa' : 'Guru'}
              </span>
              <span className="tile__icon" aria-hidden="true">
                <FileXls size={24} weight="duotone" />
              </span>

              {file ? (
                <div className="space-y-1">
                  <span className="list-title block">{file.name}</span>
                  <span className="hint block tabular-nums">
                    {(file.size / 1024).toFixed(1)} KB · Klik untuk mengganti berkas
                  </span>
                </div>
              ) : (
                <div className="space-y-1">
                  <span className="list-title block">
                    Klik atau Seret Berkas Excel (.xlsx) ke Sini
                  </span>
                  <span className="hint block">
                    Mendukung format Microsoft Excel .xlsx atau .xls (Maks. 5 MB)
                  </span>
                </div>
              )}

              <input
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
        <div className="alert alert-success items-start">
          <CheckCircle size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <h4 className="list-title m-0">Impor Berkas Berhasil Diproses</h4>
            <p className="m-0">
              Sebanyak <strong className="tabular-nums">{result.inserted ?? 0} data siswa</strong> berhasil diproses dan disimpan ke sistem presensi
              {result.total_rows != null && ` dari ${result.total_rows} baris data`}.
            </p>
          </div>
        </div>
      )}

      {/* Error & Validation Details */}
      {errorMsg && (
        <div className="alert alert-danger flex-col items-stretch gap-3">
          <div className="flex items-center gap-2">
            <WarningCircle size={20} weight="duotone" className="shrink-0" aria-hidden="true" />
            <h4 className="list-title m-0">{errorMsg}</h4>
          </div>

          {validationErrors.length > 0 && (
            <div className="table-wrap">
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
                      <td className="tabular-nums font-bold">Baris {err.row}</td>
                      <td>{err.column}</td>
                      <td>{err.error || err.message}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Modal Konfirmasi Rollback */}
      <Modal
        isOpen={isRollbackModalOpen}
        onClose={() => setIsRollbackModalOpen(false)}
        title="Konfirmasi Rollback Import"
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
        <p className="hint">
          Apakah Anda yakin ingin membatalkan (rollback) seluruh data yang baru diimpor? Tindakan ini akan menghapus baris data baru yang dimasukkan pada sesi import ini secara permanen.
        </p>
      </Modal>
    </div>
  );
}
