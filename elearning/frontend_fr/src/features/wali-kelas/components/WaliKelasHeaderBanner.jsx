'use client';

import React from 'react';
import { getAcademicYearOptions, getSchoolAcademicPeriod } from '@/lib/academicPeriod';

export default function WaliKelasHeaderBanner({
  selectedClass,
  teacherName,
  teacherNip,
  academicYear = getSchoolAcademicPeriod().year,
  semester = getSchoolAcademicPeriod().semester,
  setAcademicYear,
  setSemester,
  endorsement = null,
  isAdminOrKepalaSekolah = false,
  onOpenSignature = null,
}) {
  const isEndorsed = Boolean(endorsement && (endorsement.status === 'APPROVED' || endorsement.signature_data));

  return (
    <section className="card">
      <div className="page-header">
        {/* Kolom Kiri: Informasi Rombel & Status Pengesahan */}
        <div className="space-y-2 max-w-2xl">
          <div className="actions">
            <h1 className="page-title">
              Rekapitulasi Nilai &amp; Rapor Kelas {selectedClass}
            </h1>
            {isEndorsed ? (
              <span className="badge badge-success">
                <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
                </svg>
                <span>Disahkan Kepala Sekolah</span>
              </span>
            ) : (
              <span className="badge badge-warning">
                <span>Menunggu Pengesahan</span>
              </span>
            )}

            {isAdminOrKepalaSekolah && onOpenSignature && (
              <button
                type="button"
                onClick={onOpenSignature}
                className="btn btn-secondary btn-sm print:hidden"
                title="Buka form pembubuhan tanda tangan & stempel resmi Kepala Sekolah"
              >
                <span>{isEndorsed ? 'Ubah TTD & Stempel' : 'Sahkan Rapor Rombel Ini'}</span>
              </button>
            )}
          </div>

          <p className="page-subtitle">
            Arsip dan rekapitulasi capaian rapor siswa. Pilih tahun ajaran &amp; semester untuk mengakses riwayat rapor semester sebelumnya.
          </p>

          <div className="actions">
            <span className="badge">
              <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7z" />
              </svg>
              <span>
                Wali Kelas: <strong>{teacherName || 'Belum Ditentukan'}</strong>
                {teacherNip ? ` (NIP. ${teacherNip})` : ''}
              </span>
            </span>
          </div>
        </div>

        {/* Kolom Kanan: Selector Tahun Ajaran & Semester */}
        {setAcademicYear && setSemester && (
          <div className="toolbar shrink-0 print:hidden">
            <div className="field">
              <label className="label" htmlFor="wk-academic-year">
                Tahun Ajaran
              </label>
              <select
                id="wk-academic-year"
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                className="select"
              >
                {getAcademicYearOptions(academicYear).map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label className="label" htmlFor="wk-semester">
                Semester
              </label>
              <select
                id="wk-semester"
                value={semester}
                onChange={(e) => setSemester(e.target.value)}
                className="select"
              >
                <option value="Ganjil">Ganjil</option>
                <option value="Genap">Genap</option>
              </select>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
