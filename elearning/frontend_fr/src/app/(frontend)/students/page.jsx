'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  ChalkboardTeacher,
  CheckCircle,
  Funnel,
  IdentificationCard,
  UsersThree,
} from '@phosphor-icons/react';
import Modal from '@/components/Modal';
import Pagination from '@/components/Pagination';
import { Badge, Button, PageHeader, Panel, StatCard, Tile } from '@/components/ui';
import { accountApiAdapter } from '@/lib/features/auth/infrastructure/accountApiAdapter';

export default function StudentsDirectoryPage() {
  const [students, setStudents] = useState([]);
  const [selectedClass, setSelectedClass] = useState('ALL');
  const [search, setSearch] = useState('');
  const [selectedStudentForModal, setSelectedStudentForModal] = useState(null);

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  useEffect(() => {
    let cancelled = false;

    accountApiAdapter.getStudents().then((accounts) => {
      if (cancelled || !Array.isArray(accounts) || accounts.length === 0) return;

      const importedStudents = accounts
        .filter((account) => account.role_name === 'SISWA' || account.roleName === 'SISWA' || account.role_id === 'role-siswa')
        .map((account) => ({
          id: account.id,
          name: account.full_name || account.fullName || account.name || '-',
          nisn: account.nisn || account.nim_nip || '',
          className: account.class_name || account.className || '-',
          gender: account.gender === 'P' ? 'Perempuan' : 'Laki-laki',
          email: account.email || '-',
          phone: account.phone || '-',
          status: 'ACTIVE',
        }));

      if (importedStudents.length > 0) setStudents(importedStudents);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  const classOptions = useMemo(
    () => ['ALL', ...new Set(students.map((student) => student.className).filter(Boolean))],
    [students]
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [selectedClass, search]);

  const filtered = useMemo(() => {
    return students.filter((s) => {
      const matchClass = selectedClass === 'ALL' || s.className === selectedClass;
      const matchSearch =
        !search ||
        s.name.toLowerCase().includes(search.toLowerCase()) ||
        s.nisn.includes(search);
      return matchClass && matchSearch;
    });
  }, [students, selectedClass, search]);

  const paginated = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, currentPage, pageSize]);

  return (
    <div className="page">
      {/* Header */}
      <PageHeader
        badge="Data Pokok Siswa"
        category="siswa"
        metaBadges={[{ label: 'Master SSO', tone: 'primary' }]}
        title="Direktori Data Pokok Siswa"
        keyword="Siswa"
        subtitle="Daftar peserta didik resmi SMP Negeri 1 Prambon terhubung dengan master identitas SSO."
        actions={
          <Badge tone="info">
            Total: {students.length} Siswa Terdaftar
          </Badge>
        }
      />

      {/* Ringkasan Statistik Siswa */}
      <section className="stats-grid" aria-label="Ringkasan Data Siswa">
        <StatCard
          label="Total Siswa Terdaftar"
          value={students.length}
          hint="Terhubung SSO sekolah"
          tone="info"
          icon={<UsersThree size={24} weight="duotone" aria-hidden="true" />}
        />
        <StatCard
          label="Rombel Tersedia"
          value={Math.max(classOptions.length - 1, 0)}
          hint="Kelompok belajar aktif"
          tone="primary"
          icon={<ChalkboardTeacher size={24} weight="duotone" aria-hidden="true" />}
        />
        <StatCard
          label="Sesuai Filter"
          value={filtered.length}
          hint="Hasil pencarian saat ini"
          tone="success"
          icon={<Funnel size={24} weight="duotone" aria-hidden="true" />}
        />
      </section>

      {/* Filter Controls Toolbar */}
      <Panel
        title="Filter Rombel & Pencarian"
        icon={<Funnel size={20} weight="duotone" aria-hidden="true" />}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="actions">
            <span className="label">Rombel:</span>
            {classOptions.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setSelectedClass(c)}
                className={`tab ${selectedClass === c ? 'is-active' : ''}`.trim()}
              >
                {c === 'ALL' ? 'Semua Rombel' : `Kelas ${c}`}
              </button>
            ))}
          </div>

          <div className="w-full sm:w-72">
            <input
              type="text"
              placeholder="Cari nama siswa atau NISN..."
              aria-label="Cari nama siswa atau NISN"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="input"
            />
          </div>
        </div>
      </Panel>

      {/* Tabel Data Siswa */}
      <Panel
        title="Daftar Peserta Didik"
        subtitle="Menampilkan data siswa aktif yang tersinkronisasi dengan identitas SSO."
        icon={<IdentificationCard size={20} weight="duotone" aria-hidden="true" />}
        badges={<Badge tone="info">{filtered.length} Siswa</Badge>}
      >
        <div className="w-full overflow-x-auto rounded-[var(--radius-card)] border border-[var(--border)]">
          <table className="table">
            <thead>
              <tr>
                <th>No</th>
                <th>Nama Siswa</th>
                <th>NISN</th>
                <th>Rombel Kelas</th>
                <th>Jenis Kelamin</th>
                <th>Status Akun</th>
                <th className="text-center">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {paginated.map((student, idx) => {
                const itemNo = (currentPage - 1) * pageSize + idx + 1;
                return (
                  <tr key={student.id} className="is-hover">
                    <td>
                      <span className="list-meta">{itemNo}</span>
                    </td>
                    <td>
                      <div className="list-title">{student.name}</div>
                      <div className="list-meta">{student.email}</div>
                    </td>
                    <td>
                      <span className="list-title">{student.nisn || '-'}</span>
                    </td>
                    <td>
                      <Badge tone="info">{student.className}</Badge>
                    </td>
                    <td>{student.gender}</td>
                    <td>
                      <Badge tone="success">
                        <CheckCircle size={12} weight="duotone" aria-hidden="true" />
                        <span>Aktif (SSO)</span>
                      </Badge>
                    </td>
                    <td className="text-center">
                      <Button
                        variant="tone"
                        tone="info"
                        size="sm"
                        onClick={() => setSelectedStudentForModal(student)}
                      >
                        Detail
                      </Button>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7}>
                    <div className="kv-panel text-center py-6">
                      Tidak ada data siswa yang sesuai dengan kriteria filter.
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Paginasi Siswa */}
        <Pagination
          currentPage={currentPage}
          totalItems={filtered.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={(newSize) => {
            setPageSize(newSize);
            setCurrentPage(1);
          }}
          pageSizeOptions={[10, 20, 50]}
          itemLabel="siswa"
        />
      </Panel>

      {/* Modal Detail Profil Siswa */}
      <Modal
        isOpen={Boolean(selectedStudentForModal)}
        onClose={() => setSelectedStudentForModal(null)}
        title="Detail Data Peserta Didik"
        footerActions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setSelectedStudentForModal(null)}
          >
            Tutup
          </Button>
        }
      >
        {selectedStudentForModal && (
          <div className="space-y-4">
            <Tile tone="info" className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-3 min-w-0">
                <span className="tile__icon font-semibold" aria-hidden="true">
                  {selectedStudentForModal.name.charAt(0)}
                </span>
                <div className="min-w-0">
                  <div className="list-title truncate">{selectedStudentForModal.name}</div>
                  <div className="list-meta">
                    Kelas {selectedStudentForModal.className} • SMP Negeri 1 Prambon
                  </div>
                </div>
              </div>
              <Badge tone="success">Aktif Terdaftar</Badge>
            </Tile>

            <div className="kv-panel grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <span className="hint block">NISN</span>
                <span className="list-title">{selectedStudentForModal.nisn || '-'}</span>
              </div>
              <div>
                <span className="hint block">Rombel</span>
                <Badge tone="info">{selectedStudentForModal.className}</Badge>
              </div>
              <div>
                <span className="hint block">Jenis Kelamin</span>
                <span className="list-title">{selectedStudentForModal.gender}</span>
              </div>
              <div>
                <span className="hint block">Status</span>
                <Badge tone="success">Aktif Terdaftar</Badge>
              </div>
              <div className="min-w-0">
                <span className="hint block">Email Sekolah</span>
                <span className="list-title truncate block">{selectedStudentForModal.email}</span>
              </div>
              <div>
                <span className="hint block">No. Telepon</span>
                <span className="list-title">{selectedStudentForModal.phone}</span>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
