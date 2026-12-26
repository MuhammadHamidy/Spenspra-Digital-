'use client';

import React from 'react';

export default function UploadDropzoneCard({
  activeTab,
  file,
  onFileChange,
  isUploading,
  onUpload,
}) {
  return (
    <div className="card md:col-span-2 space-y-4">
      <div className="flex items-center gap-2.5">
        <span className="badge badge-primary">2</span>
        <h3 className="card-title m-0">
          Unggah Berkas {activeTab === 'students' ? 'Siswa' : 'Guru'} (.xlsx)
        </h3>
      </div>

      <form onSubmit={onUpload} className="space-y-4">
        <label className="dropzone">
          <span className="label">Berkas Excel {activeTab === 'students' ? 'Siswa' : 'Guru'}</span>
          <div className="service-icon">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
            </svg>
          </div>
          {file ? (
            <div className="text-center">
              <p className="list-title">{file.name}</p>
              <p className="list-meta mt-1">
                {(file.size / 1024).toFixed(1)} KB • Klik untuk mengganti berkas
              </p>
            </div>
          ) : (
            <div className="text-center space-y-1">
              <p className="list-title">
                Pilih atau seret berkas <strong>.xlsx</strong> ke sini
              </p>
              <p className="hint">Ukuran maksimal file: 10MB</p>
            </div>
          )}
          <input
            type="file"
            accept=".xlsx"
            onChange={onFileChange}
            className="hidden"
          />
        </label>

        <button
          type="submit"
          disabled={!file || isUploading}
          className="btn btn-primary w-full"
        >
          {isUploading ? (
            <>
              <span className="spinner" />
              <span>Memvalidasi &amp; Mengimpor Data...</span>
            </>
          ) : (
            <>
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
              </svg>
              <span>Proses &amp; Simpan ke Basis Data</span>
            </>
          )}
        </button>
      </form>
    </div>
  );
}
