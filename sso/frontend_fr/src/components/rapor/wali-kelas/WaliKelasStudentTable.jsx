import React, { useState, useEffect } from 'react';
import Pagination from '@/components/Pagination';
import StatusBadge from '@/components/StatusBadge';
import { getOrderedRaporSubjects } from '@/lib/rapor/raporSubjectConfig';

export const getDynamicSubjectColumns = () => {
  const subjects = getOrderedRaporSubjects().filter((s) => !s.isMulokHeader);
  return subjects.map((s) => ({
    code: s.code,
    name: s.code,
    fullName: s.name,
  }));
};

export const SUBJECT_COLUMNS = [
  { code: 'PAI', name: 'PAI' },
  { code: 'PP', name: 'Pancasila' },
  { code: 'BI', name: 'B. Indo' },
  { code: 'MAT', name: 'MTK' },
  { code: 'IPA', name: 'IPA' },
  { code: 'IPS', name: 'IPS' },
  { code: 'BIG', name: 'B. Inggris' },
  { code: 'PJOK', name: 'PJOK' },
  { code: 'INF', name: 'Informatika' },
  { code: 'SBP', name: 'Seni Budaya' },
  { code: 'BJ', name: 'B. Jawa' },
  { code: 'BTQ', name: 'BTQ' },
];

export default function WaliKelasStudentTable({
  isLoading,
  selectedClass,
  searchQuery,
  setSearchQuery,
  paginatedStudents = [],
  filteredStudentsCount = 0,
  currentPage = 1,
  pageSize = 10,
  setCurrentPage,
  setPageSize,
  onSelectStudentForReport,
  kkm = 75,
}) {
  const [columns, setColumns] = useState(() => getDynamicSubjectColumns());

  useEffect(() => {
    const handleUpdate = () => {
      setColumns(getDynamicSubjectColumns());
    };
    handleUpdate();
    window.addEventListener('rapor-subject-order-changed', handleUpdate);
    return () => window.removeEventListener('rapor-subject-order-changed', handleUpdate);
  }, []);

  return (
    <section className="card space-y-4">
      <div className="card-head print:hidden">
        <div>
          <h2 className="card-title">Rekap Nilai Siswa Semua Mata Pelajaran</h2>
          <p className="card-subtitle">
            10 Mapel Inti &amp; 2 Muatan Lokal. Geser horizontal untuk melihat seluruh mata pelajaran.
          </p>
        </div>

        <div className="toolbar">
          <input
            type="text"
            placeholder="Cari nama atau NISN..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="input"
          />
        </div>
      </div>

      <div className="table-wrap">
        <table className="table min-w-[1450px]">
          <thead>
            <tr>
              <th className="w-10">No</th>
              <th className="min-w-[95px]">NISN</th>
              <th className="min-w-[190px]">Nama Lengkap</th>
              {columns.map((col) => (
                <th key={col.code} className="min-w-[70px]" title={col.fullName || col.name}>
                  {col.name}
                </th>
              ))}
              <th className="min-w-[65px]">Rata2</th>
              <th className="min-w-[100px]">Status Nilai</th>
              <th className="min-w-[110px]">Kehadiran (S/I/A)</th>
              <th className="min-w-[55px]">Rank</th>
              <th className="min-w-[110px] print:hidden">Aksi Rapor Siswa</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={8 + columns.length}>
                  <div className="empty">
                    <span className="spinner" aria-hidden="true" />{' '}
                    Memuat data nilai seluruh mata pelajaran dari e-Rapor...
                  </div>
                </td>
              </tr>
            ) : filteredStudentsCount === 0 ? (
              <tr>
                <td colSpan={8 + columns.length}>
                  <div className="empty">Tidak ada data siswa untuk kelas {selectedClass}.</div>
                </td>
              </tr>
            ) : (
              paginatedStudents.map((s, idx) => {
                const itemIndex = (currentPage - 1) * pageSize + idx + 1;
                const scoreCount = Object.keys(s.scores || {}).length;
                return (
                  <tr key={s.id} className="is-hover">
                    <td>{itemIndex}</td>
                    <td>
                      <span className="list-meta">{s.nisn}</span>
                    </td>
                    <td>
                      <span className="list-title">{s.name}</span>
                    </td>
                    {columns.map((col) => {
                      const score = s.scores[col.code];
                      const hasScore = typeof score === 'number';
                      const isPassing = hasScore && score >= kkm;
                      return (
                        <td key={col.code}>
                          {!hasScore ? (
                            <span className="hint">-</span>
                          ) : isPassing ? (
                            <span className="list-title">{score}</span>
                          ) : (
                            <span className="badge badge-danger">{score}</span>
                          )}
                        </td>
                      );
                    })}
                    <td>
                      <span
                        className={`badge ${
                          s.avgScore >= 85
                            ? 'badge-success'
                            : s.avgScore >= kkm
                            ? 'badge-primary'
                            : 'badge-danger'
                        }`}
                      >
                        {s.avgScore}
                      </span>
                    </td>
                    <td>
                      <StatusBadge
                        status={scoreCount >= 12 ? 'LENGKAP' : 'BELUM_LENGKAP'}
                        label={scoreCount >= 12 ? 'Lengkap' : `${scoreCount}/12 Mapel`}
                      />
                    </td>
                    <td>
                      <span className="list-meta" title="Sakit">
                        S:{s.attendance?.sakit ?? 0}
                      </span>{' '}
                      |{' '}
                      <span className="list-meta" title="Izin">
                        I:{s.attendance?.izin ?? 0}
                      </span>{' '}
                      |{' '}
                      <span
                        className={s.attendance?.alfa > 0 ? 'error' : 'list-meta'}
                        title="Alfa"
                      >
                        A:{s.attendance?.alfa ?? 0}
                      </span>
                    </td>
                    <td>
                      <span className="list-title">
                        {s.rank === 1 ? '1' : s.rank === 2 ? '2' : s.rank === 3 ? '3' : s.rank}
                      </span>
                    </td>
                    <td className="print:hidden">
                      <button
                        type="button"
                        onClick={() => onSelectStudentForReport(s)}
                        className="btn btn-secondary btn-sm"
                        title="Lihat & cetak Rapor Sisipan PDF resmi untuk siswa ini"
                      >
                        Cetak Rapor (PDF)
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Paginasi Siswa Wali Kelas */}
      <Pagination
        currentPage={currentPage}
        totalItems={filteredStudentsCount}
        pageSize={pageSize}
        onPageChange={setCurrentPage}
        onPageSizeChange={(newSize) => {
          setPageSize(newSize);
          setCurrentPage(1);
        }}
        pageSizeOptions={[10, 20, 32]}
        itemLabel="siswa"
      />
    </section>
  );
}
