'use client';

import React from 'react';

export default function ImportResultBanner({ activeTab, result }) {
  if (!result) return null;

  return (
    <div className="alert alert-success flex-col items-start gap-1">
      <div className="actions">
        <span className="badge badge-success">Selesai</span>
        <h4 className="list-title">Impor Berkas Berhasil Diproses</h4>
      </div>
      <p>
        {activeTab === 'students' ? (
          <>
            Sebanyak <strong>{result.inserted} data siswa</strong> berhasil diproses dan disimpan ke sistem presensi dari {result.total_rows} baris data.
          </>
        ) : (
          <>
            Sebanyak <strong>{result.inserted} data guru</strong> berhasil diproses dan disimpan ke sistem dengan status Guru Aktif dari {result.total_rows} baris data.
          </>
        )}
      </p>
    </div>
  );
}
