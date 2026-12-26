'use client';

import React from 'react';
import { getAcademicYearOptions, getSchoolAcademicPeriod } from '@/lib/rapor/academicPeriod';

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
  const isAdminEndorsed = isEndorsed && (endorsement?.approver_role === 'ADMIN' || (endorsement?.notes && endorsement.notes.toLowerCase().includes('admin')));
  const yearOptions = getAcademicYearOptions(academicYear);

  return (
    <section className="card">
      <div className="page-header">
        <div className="space-y-2 max-w-2xl">
          <div className="actions">
            <h1 className="page-title">Rekapitulasi Nilai &amp; Rapor Kelas {selectedClass}</h1>
            {isEndorsed ? (
              isAdminEndorsed ? (
                <span className="badge badge-primary">Disahkan Administrator</span>
              ) : (
                <span className="badge badge-success">Disahkan Kepala Sekolah</span>
              )
            ) : (
              <span className="badge">Format Standar (Siap Cetak)</span>
            )}

            {isAdminOrKepalaSekolah && onOpenSignature && (
              <button
                type="button"
                onClick={onOpenSignature}
                className="btn btn-secondary btn-sm print:hidden"
                title="Buka form pembubuhan pengesahan resmi oleh Kepala Sekolah atau Administrator"
              >
                {isEndorsed ? 'Ubah Pengesahan' : 'Pengesahan Kepsek / Admin'}
              </button>
            )}
          </div>

          <p className="page-subtitle">
            Arsip dan rekapitulasi capaian rapor siswa. Rapor siap langsung dicetak kapan saja dengan opsi format standar 2 kolom atau pengesahan 3 kolom (Kepsek / Admin).
          </p>

          <div className="actions">
            <span className="badge">
              Wali Kelas: <strong>{teacherName || 'Belum Ditentukan'}</strong>
              {teacherNip ? ` (NIP. ${teacherNip})` : ''}
            </span>
          </div>
        </div>

        <div className="actions shrink-0 print:hidden">
          <span className="badge badge-primary">Tahun Ajaran: {academicYear}</span>
          <span className="badge badge-info">Semester: {semester}</span>
        </div>
      </div>
    </section>
  );
}
