'use client';

import React from 'react';

export default function AttendanceModal({
  isOpen,
  onClose,
  selectedClass,
  studentsSummary = [],
  tempAttendance = {},
  updateTempAttendanceItem,
  onSaveAttendance,
  isSaving = false,
}) {
  if (!isOpen) return null;

  return (
    <div className="modal-overlay">
      <div className="modal modal-lg">
        <div className="modal-head">
          <div>
            <span>Input Rekap Kehadiran Murid — Kelas {selectedClass}</span>
            <p className="modal-subtitle">
              Isikan jumlah hadir, sakit, izin, dan tanpa keterangan (alfa). Data ini otomatis tercetak pada lembar Rapor Sisipan.
            </p>
          </div>
          <button type="button" onClick={onClose} className="btn btn-ghost btn-sm">
            Tutup
          </button>
        </div>

        <div className="modal-body">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th className="w-10">No</th>
                  <th>Nama Siswa</th>
                  <th className="w-24">Hadir (Hari)</th>
                  <th className="w-24">Sakit (Hari)</th>
                  <th className="w-24">Izin (Hari)</th>
                  <th className="w-24">Alfa (Hari)</th>
                </tr>
              </thead>
              <tbody>
                {studentsSummary.map((s, idx) => {
                  const item = tempAttendance[s.id] || {
                    hadir: s.attendance?.hadir ?? s.hadir ?? 0,
                    sakit: s.attendance?.sakit ?? s.sakit ?? 0,
                    izin: s.attendance?.izin ?? s.izin ?? 0,
                    alfa: s.attendance?.alfa ?? s.alfa ?? 0,
                  };
                  return (
                    <tr key={s.id} className="is-hover">
                      <td>{idx + 1}</td>
                      <td>
                        <span className="list-title">{s.name}</span>
                        <span className="list-meta block">{s.nisn}</span>
                      </td>
                      <td>
                        <input
                          type="number"
                          min="0"
                          value={item.hadir}
                          onChange={(e) => updateTempAttendanceItem(s.id, 'hadir', e.target.value)}
                          className="input w-20 text-center"
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          min="0"
                          value={item.sakit}
                          onChange={(e) => updateTempAttendanceItem(s.id, 'sakit', e.target.value)}
                          className="input w-20 text-center"
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          min="0"
                          value={item.izin}
                          onChange={(e) => updateTempAttendanceItem(s.id, 'izin', e.target.value)}
                          className="input w-20 text-center"
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          min="0"
                          value={item.alfa}
                          onChange={(e) => updateTempAttendanceItem(s.id, 'alfa', e.target.value)}
                          className={`input w-20 text-center ${Number(item.alfa) > 0 ? 'is-invalid' : ''}`}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="modal-foot justify-between items-center">
          <p className="hint">
            Data kehadiran akan disimpan dan langsung masuk ke tabel kehadiran rapor masing-masing siswa.
          </p>
          <div className="actions">
            <button type="button" onClick={onClose} className="btn btn-secondary">
              Batal
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={onSaveAttendance}
              className="btn btn-primary"
            >
              {isSaving ? (
                <>
                  <span className="spinner" aria-hidden="true" />
                  <span>Menyimpan ke Server...</span>
                </>
              ) : (
                'Simpan Kehadiran'
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
