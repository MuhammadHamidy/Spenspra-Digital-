'use client';

import React from 'react';

export default function TemplateGuideCard({ activeTab, onDownloadTemplate }) {
  return (
    <div className="card space-y-4">
      <div className="flex items-center gap-2.5">
        <span className="badge badge-primary">1</span>
        <h3 className="card-title m-0">Unduh Format Template</h3>
      </div>
      <p className="list-meta">
        Pastikan berkas Excel yang diunggah mengikuti struktur kolom resmi agar validasi berjalan lancar.
      </p>

      <button
        type="button"
        onClick={() => onDownloadTemplate(activeTab)}
        className="btn btn-secondary w-full"
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>
        <span>Download Template {activeTab === 'students' ? 'Siswa' : 'Guru'}</span>
      </button>

      <div className="doc-box space-y-2">
        <p className="list-title">Petunjuk Pengisian:</p>
        {activeTab === 'students' ? (
          <ul className="list-disc list-inside space-y-1 list-meta">
            <li>Kolom NISN wajib unik (10 digit).</li>
            <li>Nama Siswa &amp; Rombel (misal: VII-A, 7A, atau 8B).</li>
            <li>Jenis Kelamin: L atau P.</li>
          </ul>
        ) : (
          <ul className="list-disc list-inside space-y-1 list-meta">
            <li>Kolom NIP bersifat opsional (jika guru belum memiliki NIP, kosongkan saja).</li>
            <li>Nama Lengkap dan Gelar Pendidik.</li>
            <li>Username (opsional, jika NIP kosong maka username otomatis dibuat dari nama guru).</li>
            <li>Password (opsional, bawaan: password123).</li>
            <li>Status akun otomatis menjadi Guru Aktif di SSO &amp; e-Rapor.</li>
          </ul>
        )}
      </div>
    </div>
  );
}
