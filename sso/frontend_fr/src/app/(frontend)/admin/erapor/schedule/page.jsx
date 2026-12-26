'use client';

import React, { useEffect, useState, useMemo } from 'react';
import {
  ArrowsClockwise,
  Books,
  Buildings,
  ChalkboardTeacher,
  PencilSimple,
  Plus,
  Trash,
} from '@phosphor-icons/react';
import { Badge, Button, PageHeader, Panel, StatCard } from '@/components/ui';
import Modal from '@/components/Modal';
import { classApiAdapter } from '@/lib/rapor/classApiAdapter';
import { courseApiAdapter } from '@/lib/rapor/courseApiAdapter';
import { accountApiAdapter } from '@/lib/rapor/raporAccountApiAdapter';
import { getSchoolAcademicPeriod } from '@/lib/rapor/academicPeriod';
import Pagination from '@/components/Pagination';
import ConfirmModal from '@/components/ConfirmModal';

export default function SubjectAssignmentPage() {
  const [classes, setClasses] = useState([]);
  const [courses, setCourses] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [masterRombel, setMasterRombel] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  // Filters
  const [selectedClassFilter, setSelectedClassFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [isSyncingSSO, setIsSyncingSSO] = useState(false);

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [formClassCode, setFormClassCode] = useState('7A');
  const [isCustomClass, setIsCustomClass] = useState(false);
  const [customClassInput, setCustomClassInput] = useState('');
  const [deleteConfirmItem, setDeleteConfirmItem] = useState(null);
  const [formCourseId, setFormCourseId] = useState('');
  const [formTeacherId, setFormTeacherId] = useState('');
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [classList, courseList, teacherList, rombelList] = await Promise.all([
        classApiAdapter.getAll(),
        courseApiAdapter.getAll(),
        accountApiAdapter.getTeachers(),
        classApiAdapter.getMasterRombel(),
      ]);
      setClasses(Array.isArray(classList) ? classList : []);
      setCourses(Array.isArray(courseList) ? courseList : []);
      setTeachers(Array.isArray(teacherList) ? teacherList : []);
      setMasterRombel(Array.isArray(rombelList) ? rombelList : []);
    } catch (err) {
      console.warn('Gagal memuat data pengampu:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSyncFromSSO = async () => {
    setIsSyncingSSO(true);
    try {
      const res = await accountApiAdapter.syncFromSSO();
      alert(res?.message || 'Data master guru, siswa & rombel berhasil disinkronkan ke modul e-Rapor!');
      await loadData();
    } catch (err) {
      alert(err.message || 'Gagal menyinkronkan data ke e-Rapor.');
    } finally {
      setIsSyncingSSO(false);
    }
  };

  // Distinct classes available from SSO master rombel, students, and existing assignments
  const availableClasses = useMemo(() => {
    const set = new Set();
    masterRombel.forEach((r) => set.add(r));
    classes.forEach((c) => {
      if (c.class_code) set.add(c.class_code.replace(/^Kelas\s*/i, '').trim());
    });
    const list = Array.from(set).filter(Boolean);
    if (list.length === 0) {
      return ['7A', '7B', '7C', '7D', '8A', '8B', '8C', '8D', '9A', '9B', '9C', '9D'];
    }
    return list.sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
  }, [masterRombel, classes]);

  const openCreateModal = () => {
    setEditingItem(null);
    const initialClass = selectedClassFilter !== 'ALL' ? selectedClassFilter : (availableClasses[0] || '7A');
    setFormClassCode(initialClass);
    setIsCustomClass(false);
    setCustomClassInput('');
    setFormCourseId(courses[0]?.id || '');
    setFormTeacherId(teachers[0]?.id || '');
    setFormError('');
    setIsModalOpen(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    const itemCode = (item.class_code || '').replace(/^Kelas\s*/i, '').trim() || '7A';
    setFormClassCode(itemCode);
    if (!availableClasses.includes(itemCode)) {
      setIsCustomClass(true);
      setCustomClassInput(itemCode);
    } else {
      setIsCustomClass(false);
      setCustomClassInput('');
    }
    setFormCourseId(item.course_id || '');
    setFormTeacherId(item.teacher_id || item.dosen_id || '');
    setFormError('');
    setIsModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const finalClassCode = isCustomClass ? customClassInput.trim() : formClassCode.trim();
    if (!finalClassCode || !formCourseId || !formTeacherId) {
      setFormError('Rombel kelas, mata pelajaran, dan guru pengampu wajib dipilih.');
      return;
    }

    setIsSubmitting(true);
    setFormError('');

    try {
      const activePeriod = getSchoolAcademicPeriod();
      const payload = {
        class_code: finalClassCode,
        course_id: formCourseId,
        teacher_id: formTeacherId,
        academic_year: activePeriod.year,
      };

      if (editingItem) {
        await classApiAdapter.update(editingItem.id, payload);
      } else {
        await classApiAdapter.create(payload);
      }

      await loadData();
      setIsModalOpen(false);
    } catch (err) {
      setFormError(err.message || 'Gagal menyimpan penugasan guru pengampu.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = (item) => {
    setDeleteConfirmItem(item);
  };

  const executeDelete = async () => {
    if (!deleteConfirmItem) return;
    try {
      await classApiAdapter.delete(deleteConfirmItem.id);
      await loadData();
    } catch (err) {
      alert(`Gagal menghapus penugasan: ${err.message}`);
    } finally {
      setDeleteConfirmItem(null);
    }
  };

  // Filtered List
  const filteredClasses = useMemo(() => {
    return classes.filter((item) => {
      const matchesClass = selectedClassFilter === 'ALL' || item.class_code === selectedClassFilter;
      const term = search.toLowerCase();
      const matchesSearch =
        !search ||
        (item.class_code || '').toLowerCase().includes(term) ||
        (item.course_name || '').toLowerCase().includes(term) ||
        (item.course_code || '').toLowerCase().includes(term) ||
        (item.teacher_name || '').toLowerCase().includes(term);

      return matchesClass && matchesSearch;
    });
  }, [classes, selectedClassFilter, search]);

  useEffect(() => {
    setCurrentPage(1);
  }, [selectedClassFilter, search]);

  const paginatedClasses = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredClasses.slice(start, start + pageSize);
  }, [filteredClasses, currentPage, pageSize]);

  // Unique teachers currently assigned
  const assignedTeachersCount = useMemo(() => {
    return new Set(classes.map((c) => c.teacher_id || c.dosen_id).filter(Boolean)).size;
  }, [classes]);

  return (
    <div className="page space-y-6">
      {/* Header */}
      <PageHeader
        badge="Pengampu Mata Pelajaran"
        category="erapor"
        title="Kelola Pengampu Mata Pelajaran per Kelas"
        keyword="Pengampu Mata Pelajaran"
        subtitle="Penetapan guru pengampu untuk setiap rombel kelas. Satu guru dapat mengampu lebih dari satu mata pelajaran di rombel yang sama maupun rombel berbeda."
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={handleSyncFromSSO}
              loading={isSyncingSSO}
              disabled={isSyncingSSO}
              startIcon={<ArrowsClockwise size={16} weight="duotone" />}
              title="Sinkronkan seluruh data guru pengampu ke modul e-Rapor"
            >
              {isSyncingSSO ? 'Menyinkronkan...' : 'Sinkronkan Data ke e-Rapor'}
            </Button>

            <Button
              variant="primary"
              size="sm"
              onClick={openCreateModal}
              startIcon={<Plus size={16} weight="duotone" />}
            >
              Tetapkan Pengampu Mapel
            </Button>
          </>
        }
      />

      {/* Metric Cards Ringkasan */}
      <div className="stats-grid">
        <StatCard
          label="Total Penugasan Mapel"
          value={classes.length}
          hint="Seluruh rombel yang telah memiliki pengampu"
          category="rapor"
          icon={<Books size={24} weight="duotone" />}
          loading={isLoading}
        />

        <StatCard
          label="Rombel Aktif"
          value={availableClasses.length || 0}
          hint="Rombongan belajar terdaftar di sistem"
          category="akademik"
          icon={<Buildings size={24} weight="duotone" />}
          loading={isLoading}
        />

        <StatCard
          label="Guru Pengampu Bertugas"
          value={assignedTeachersCount}
          hint="Guru yang mendapat plotting mapel"
          category="aktif"
          icon={<ChalkboardTeacher size={24} weight="duotone" />}
          loading={isLoading}
        />
      </div>

      {/* Filter Rombel & Search Bar */}
      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Pills Filter Rombel */}
          <div className="tabs">
            <button
              type="button"
              onClick={() => setSelectedClassFilter('ALL')}
              className={`tab ${selectedClassFilter === 'ALL' ? 'is-active' : ''}`}
            >
              Semua Rombel ({classes.length})
            </button>
            {availableClasses.map((cls) => {
              const count = classes.filter((c) => c.class_code === cls).length;
              return (
                <button
                  key={cls}
                  type="button"
                  onClick={() => setSelectedClassFilter(cls)}
                  className={`tab ${selectedClassFilter === cls ? 'is-active' : ''}`}
                >
                  <span>Kelas {cls}</span>
                  {count > 0 && <Badge category="rapor">{count}</Badge>}
                </button>
              );
            })}
          </div>

          {/* Input Pencarian */}
          <input
            type="text"
            placeholder="Cari mapel atau guru..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input w-full sm:w-72"
          />
        </div>
      </Panel>

      {/* Tabel Pengampu Mata Pelajaran */}
      <Panel
        title="Daftar Penugasan Guru Pengampu"
        icon={<ChalkboardTeacher size={20} weight="duotone" />}
        badges={<Badge category="rapor">{filteredClasses.length} Penugasan</Badge>}
      >
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th className="w-12 text-center">No</th>
                <th>Rombel / Kelas</th>
                <th>Kode Mapel</th>
                <th>Mata Pelajaran</th>
                <th>Guru Pengampu</th>
                <th>Status e-Rapor</th>
                <th className="text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan="7" className="text-center py-8">
                    <span className="list-meta">Memuat data pengampu mata pelajaran...</span>
                  </td>
                </tr>
              ) : filteredClasses.length === 0 ? (
                <tr>
                  <td colSpan="7" className="text-center py-8">
                    <span className="list-meta">Belum ada pengampu mata pelajaran yang sesuai filter.</span>
                  </td>
                </tr>
              ) : (
                paginatedClasses.map((item, idx) => {
                  const itemNo = (currentPage - 1) * pageSize + idx + 1;
                  return (
                    <tr key={item.id || idx}>
                      <td className="text-center">{itemNo}</td>
                      <td>
                        <Badge category="akademik">
                          Kelas {item.class_code}
                        </Badge>
                      </td>
                      <td>
                        <Badge category="rapor">{item.course_code || '-'}</Badge>
                      </td>
                      <td className="font-semibold">{item.course_name || '-'}</td>
                      <td>
                        <div className="list-title">{item.teacher_name || 'Belum ditentukan'}</div>
                      </td>
                      <td>
                        <Badge category="berhasil">Aktif di Rapor</Badge>
                      </td>
                      <td className="text-right">
                        <div className="actions justify-end">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => openEditModal(item)}
                            startIcon={<PencilSimple size={16} weight="duotone" />}
                          >
                            Ubah Pengampu
                          </Button>
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() => handleDelete(item)}
                            startIcon={<Trash size={16} weight="duotone" />}
                          >
                            Hapus
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Paginasi Jadwal Pengampu */}
        <Pagination
          currentPage={currentPage}
          totalItems={filteredClasses.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={(newSize) => {
            setPageSize(newSize);
            setCurrentPage(1);
          }}
          pageSizeOptions={[10, 20, 50]}
          itemLabel="penugasan"
        />
      </Panel>

      {/* Modal Tetapkan / Ubah Pengampu Mapel */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingItem ? 'Ubah Guru Pengampu Mata Pelajaran' : 'Tetapkan Guru Pengampu Mata Pelajaran'}
      >
        <form onSubmit={handleSubmit} className="form space-y-4">
          {formError && (
            <div className="alert alert-danger">
              <span>{formError}</span>
            </div>
          )}

          {/* Rombel / Kelas */}
          <div className="field">
            <label className="label">Rombongan Belajar (Kelas) *</label>
            {!isCustomClass ? (
              <div className="space-y-2">
                <select
                  required
                  value={formClassCode}
                  onChange={(e) => {
                    if (e.target.value === '__CUSTOM__') {
                      setIsCustomClass(true);
                      setCustomClassInput('');
                    } else {
                      setFormClassCode(e.target.value);
                    }
                  }}
                  className="input"
                >
                  {availableClasses.map((cls) => (
                    <option key={cls} value={cls}>
                      Kelas {cls}
                    </option>
                  ))}
                  <option value="__CUSTOM__">+ Tulis Rombel Baru / Manual...</option>
                </select>
                <div className="flex items-center justify-between gap-2">
                  <span className="hint m-0">
                    Daftar kelas otomatis tersinkron dari Master Data SSO &amp; Siswa.
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setIsCustomClass(true);
                      setCustomClassInput('');
                    }}
                    startIcon={<Plus size={16} weight="duotone" />}
                  >
                    Ketik Manual
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    required
                    placeholder="Ketik rombel (cth: 7C atau VII-A)"
                    value={customClassInput}
                    onChange={(e) => setCustomClassInput(e.target.value)}
                    className="input flex-1"
                    autoFocus
                  />
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setIsCustomClass(false);
                      setCustomClassInput('');
                    }}
                    className="shrink-0"
                  >
                    Pilih dari Daftar
                  </Button>
                </div>
                <p className="hint m-0">
                  Ketik kode rombel sesuai kelas yang ada di SSO atau sekolah.
                </p>
              </div>
            )}
          </div>

          {/* Mata Pelajaran */}
          <div className="field">
            <label className="label">Mata Pelajaran *</label>
            <select
              required
              value={formCourseId}
              onChange={(e) => setFormCourseId(e.target.value)}
              className="input"
            >
              <option value="">-- Pilih Mata Pelajaran --</option>
              {courses.map((course) => (
                <option key={course.id} value={course.id}>
                  [{course.code}] {course.name}
                </option>
              ))}
            </select>
          </div>

          {/* Guru Pengampu */}
          <div className="field">
            <label className="label">Guru Pengampu *</label>
            <select
              required
              value={formTeacherId}
              onChange={(e) => setFormTeacherId(e.target.value)}
              className="input"
            >
              <option value="">-- Pilih Guru Pengampu --</option>
              {teachers.map((teacher) => (
                <option key={teacher.id} value={teacher.id}>
                  {teacher.full_name || teacher.name} {teacher.nim_nip ? `(NIP: ${teacher.nim_nip})` : ''}
                </option>
              ))}
            </select>
            <div className="kv-panel mt-2">
              <p className="list-meta m-0">
                <strong>Aturan Penugasan:</strong> Seorang guru dapat mengampu lebih dari satu mata pelajaran di rombel ini atau rombel lain. Siswa di rombel ini akan otomatis terhubung ke akun guru saat penginputan nilai USTS &amp; PAS.
              </p>
            </div>
          </div>

          {/* Aksi Modal */}
          <div className="modal-foot">
            <Button
              variant="ghost"
              onClick={() => setIsModalOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={isSubmitting}
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Menyimpan...' : editingItem ? 'Simpan Perubahan' : 'Tetapkan Pengampu'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Konfirmasi Hapus */}
      <ConfirmModal
        isOpen={Boolean(deleteConfirmItem)}
        title="Hapus Penugasan Guru Pengampu?"
        message={`Apakah Anda yakin ingin menghapus penugasan ${deleteConfirmItem?.course_name || deleteConfirmItem?.course_code || 'Mapel'} di Kelas ${deleteConfirmItem?.class_code} (${deleteConfirmItem?.teacher_name || 'Guru'})?`}
        confirmText="Ya, Hapus"
        cancelText="Batal"
        type="danger"
        onConfirm={executeDelete}
        onCancel={() => setDeleteConfirmItem(null)}
      />
    </div>
  );
}
