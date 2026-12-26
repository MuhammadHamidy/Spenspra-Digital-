'use client';

import React from 'react';

export default function ValidationErrorsTable({ errorMsg, validationErrors = [] }) {
  if (!errorMsg && validationErrors.length === 0) return null;

  return (
    <div className="alert alert-danger flex-col items-stretch gap-3">
      <div className="flex items-center gap-2">
        <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
        </svg>
        <h4 className="list-title">
          {errorMsg || 'Terjadi kesalahan saat memvalidasi berkas Excel'}
        </h4>
      </div>

      {validationErrors.length > 0 && (
        <div className="table-wrap max-h-60">
          <table className="table">
            <thead>
              <tr>
                <th className="w-16 text-center">Baris</th>
                <th className="w-28">Kolom</th>
                <th>Keterangan Error</th>
              </tr>
            </thead>
            <tbody>
              {validationErrors.map((err, idx) => (
                <tr key={idx} className="is-hover">
                  <td className="text-center font-bold">{err.row || '-'}</td>
                  <td className="font-semibold">{err.column || '-'}</td>
                  <td>{err.error || err.message || JSON.stringify(err)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
