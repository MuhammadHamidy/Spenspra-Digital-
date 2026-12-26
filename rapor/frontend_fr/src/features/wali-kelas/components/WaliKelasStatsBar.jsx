'use client';

import React from 'react';

export default function WaliKelasStatsBar({
  selectedClass,
  setSelectedClass,
  isAdminOrKepalaSekolah,
  availableClasses = [],
  totalStudents = 0,
  classAverage = 0,
  passedStudents = 0,
  remedialStudents = 0,
  kkm = 75,
}) {
  const classList = availableClasses.length > 0 ? availableClasses : (selectedClass ? [selectedClass] : []);
  return (
    <section className="stats-grid print:hidden">
      <div className="stat-card">
        <span className="stat-label">Kelas Binaan</span>
        <div className="flex items-center justify-between gap-2">
          {isAdminOrKepalaSekolah ? (
            <select
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              className="select"
            >
              {classList.map((c) => (
                <option key={c} value={c}>
                  Kelas {c}
                </option>
              ))}
            </select>
          ) : (
            <span className="stat-value">Kelas {selectedClass}</span>
          )}
        </div>
        <span className="hint">Total {totalStudents} Siswa</span>
      </div>

      <div className="stat-card">
        <span className="stat-label">Rata-rata Kelas</span>
        <div className="actions">
          <span className="stat-value">{classAverage}</span>
          <span className="badge badge-success">KKM {kkm}</span>
        </div>
      </div>

      <div className="stat-card">
        <span className="stat-label">Siswa Tuntas</span>
        <div className="actions">
          <span className="stat-value">{passedStudents}</span>
          <span className="hint">/ {totalStudents} Siswa</span>
        </div>
      </div>

      <div className="stat-card">
        <span className="stat-label">Perlu Bimbingan / Remedial</span>
        <div className="actions">
          <span className="stat-value">{remedialStudents}</span>
          <span className={`badge ${remedialStudents > 0 ? 'badge-warning' : 'badge-success'}`}>
            {remedialStudents > 0 ? 'Perlu tindakan' : 'Semua tuntas'}
          </span>
        </div>
      </div>
    </section>
  );
}
