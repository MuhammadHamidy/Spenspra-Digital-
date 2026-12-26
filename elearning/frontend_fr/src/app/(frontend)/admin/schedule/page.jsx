'use client';

import React, { useEffect, useState, useMemo } from 'react';
import {
  ArrowsClockwise,
  BookOpen,
  CalendarCheck,
  ChalkboardTeacher,
  Info,
  Plus,
} from '@phosphor-icons/react';
import Button from '@/components/Button';
import Modal from '@/components/Modal';
import { useRevealOnScroll } from '@/components/MotionPrimitives';
import { Badge, PageHeader, Panel, StatCard, Tile } from '@/components/ui';
import { classApiAdapter } from '@/lib/features/classes/infrastructure/classApiAdapter';
import { courseApiAdapter } from '@/lib/features/courses/infrastructure/courseApiAdapter';
import { accountApiAdapter } from '@/lib/features/auth/infrastructure/accountApiAdapter';
import { getSchoolAcademicPeriod } from '@/lib/academicPeriod';
import Pagination from '@/components/Pagination';
import ConfirmModal from '@/components/ConfirmModal';

export default function SubjectAssignmentPage() {
  const filterReveal = useRevealOnScroll();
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
      alert(res?.message || 'Data master guru, siswa & rombel berhasil disinkronkan langsung dari SSO!');
      await loadData();
    } catch (err) {
      alert(err.message || 'Gagal menyinkronkan data dari SSO.');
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
    <div className="page">
      <PageHeader
        badge="Administrator & Kurikulum"
        category="admin"
        metaBadges={[
          { label: 'Penugasan Guru Pengampu', tone: 'warning' },
          { label: `Tahun Ajaran ${getSchoolAcademicPeriod().year}`, tone: 'info' },
        ]}
        title="Kelola Pengampu Mata Pelajaran per Kelas"
        keyword="Pengampu Mata Pelajaran"
        subtitle="Penetapan guru pengampu untuk setiap rombel kelas. Satu guru dapat mengampu lebih dari satu mata pelajaran di rombel yang sama maupun rombel berbeda."
        actions={
          <>
            <Button
              variant="secondary"
              onClick={handleSyncFromSSO}
              loading={isSyncingSSO}
              startIcon={<ArrowsClockwise size={16} weight="duotone" aria-hidden="true" />}
              title="Tarik seluruh data guru pengampu dari Master Data SSO"
            >
              {isSyncingSSO ? 'Menyinkronkan...' : 'Sinkronkan Data dari SSO'}
            </Button>

            <Button
              variant="primary"
              onClick={openCreateModal}
              startIcon={<Plus size={16} weight="duotone" aria-hidden="true" />}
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
          icon={<CalendarCheck size={24} weight="duotone" />}
          tone="warning"
          loading={isLoading}
        />

        <StatCard
          label="Rombel Aktif"
          value={availableClasses.length || 0}
          hint="Rombongan belajar terdaftar di sistem"
          icon={<BookOpen size={24} weight="duotone" />}
          tone="primary"
          loading={isLoading}
        />

        <StatCard
          label="Guru Pengampu Bertugas"
          value={assignedTeachersCount}
          hint="Guru yang mendapat plotting mapel"
          icon={<ChalkboardTeacher size={24} weight="duotone" />}
          tone="info"
          loading={isLoading}
        />
      </div>

      {/* Filter Rombel & Search Bar */}
      <Panel
        ref={filterReveal.ref}
        className={`reveal reveal-d0 ${filterReveal.visible ? 'is-visible' : ''}`}
      >
        <div className="toolbar justify-between">
          <div className="tabs flex-1">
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
                  {count > 0 && <Badge tone="primary">{count}</Badge>}
                </button>
              );
            })}
          </div>

          <div className="w-full sm:w-72">
            <input
              type="text"
              aria-label="Cari mapel atau guru"
              placeholder="Cari mapel atau guru..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="input"
            />
          </div>
        </div>
      </Panel>

      {/* Tabel Pengampu Mata Pelajaran */}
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
                <td colSpan={7} className="text-center">
                  <div className="flex items-center justify-center gap-2 py-8 hint">
                    <span className="spinner" aria-hidden="true" />
                    <span>Memuat data pengampu mata pelajaran...</span>
                  </div>
                </td>
              </tr>
            ) : filteredClasses.length === 0 ? (
              <tr>
                <td colSpan={7}>
                  <Tile tone="warning" className="text-center my-2">
                    Belum ada pengampu mata pelajaran yang sesuai filter.
                  </Tile>
                </td>
              </tr>
            ) : (
              paginatedClasses.map((item, idx) => {
                const itemNo = (currentPage - 1) * pageSize + idx + 1;
                return (
                  <tr key={item.id || idx} className="is-hover">
                    <td className="text-center">{itemNo}</td>
                    <td>
                      <Badge tone="primary">Kelas {item.class_code}</Badge>
                    </td>
                    <td>
                      <Badge tone="info">{item.course_code || '-'}</Badge>
                    </td>
                    <td>
                      <strong>{item.course_name || '-'}</strong>
                    </td>
                    <td>{item.teacher_name || 'Belum ditentukan'}</td>
                    <td>
                      <Badge tone="success">Aktif di Rapor</Badge>
                    </td>
                    <td className="text-right">
                      <div className="actions justify-end">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => openEditModal(item)}
                        >
                          Ubah Pengampu
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => handleDelete(item)}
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

      {/* Modal Tetapkan / Ubah Pengampu Mapel */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingItem ? 'Ubah Guru Pengampu Mata Pelajaran' : 'Tetapkan Guru Pengampu Mata Pelajaran'}
      >
        <form onSubmit={handleSubmit} className="form">
          {formError && (
            <div className="alert alert-danger field-full" role="alert">
              <span>{formError}</span>
            </div>
          )}

          {/* Rombel / Kelas */}
          <div className="field field-full">
            <label className="label required" htmlFor="schedule-class-input">
              Rombongan Belajar (Kelas)
            </label>
            {!isCustomClass ? (
              <>
                <select
                  id="schedule-class-input"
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
                  className="select"
                >
                  {availableClasses.map((cls) => (
                    <option key={cls} value={cls}>
                      Kelas {cls}
                    </option>
                  ))}
                  <option value="__CUSTOM__">+ Tulis Rombel Baru / Manual...</option>
                </select>
                <div className="flex items-center justify-between gap-2">
                  <span className="hint">Daftar kelas otomatis tersinkron dari Master Data SSO &amp; Siswa.</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setIsCustomClass(true);
                      setCustomClassInput('');
                    }}
                  >
                    + Ketik Manual
                  </Button>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center gap-2">
                  <input
                    id="schedule-class-input"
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
                  >
                    Pilih dari Daftar
                  </Button>
                </div>
                <span className="hint">
                  Ketik kode rombel sesuai kelas yang ada di SSO atau sekolah.
                </span>
              </>
            )}
          </div>

          {/* Mata Pelajaran */}
          <div className="field field-full">
            <label className="label required" htmlFor="schedule-course-select">
              Mata Pelajaran
            </label>
            <select
              id="schedule-course-select"
              required
              value={formCourseId}
              onChange={(e) => setFormCourseId(e.target.value)}
              className="select"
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
          <div className="field field-full">
            <label className="label required" htmlFor="schedule-teacher-select">
              Guru Pengampu
            </label>
            <select
              id="schedule-teacher-select"
              required
              value={formTeacherId}
              onChange={(e) => setFormTeacherId(e.target.value)}
              className="select"
            >
              <option value="">-- Pilih Guru Pengampu --</option>
              {teachers.map((teacher) => (
                <option key={teacher.id} value={teacher.id}>
                  {teacher.full_name || teacher.name} {teacher.nim_nip ? `(NIP: ${teacher.nim_nip})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="alert alert-info field-full">
            <Info size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
            <p className="m-0">
              <strong>Aturan Penugasan:</strong> Seorang guru dapat mengampu lebih dari satu mata pelajaran di rombel ini atau rombel lain. Siswa di rombel ini akan otomatis terhubung ke akun guru saat penginputan nilai USTS &amp; PAS.
            </p>
          </div>

          {/* Aksi Modal */}
          <div className="actions justify-end field-full pt-2">
            <Button
              variant="secondary"
              onClick={() => setIsModalOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={isSubmitting}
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
