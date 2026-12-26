'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowCounterClockwise,
  ArrowsDownUp,
  BookOpen,
  CaretDown,
  CaretUp,
  CheckCircle,
  Eye,
  EyeSlash,
  FileText,
  FloppyDisk,
  Info,
  Palette,
  Plus,
  WarningCircle,
} from '@phosphor-icons/react';
import Button from '@/components/Button';
import Modal from '@/components/Modal';
import ConfirmModal from '@/components/ConfirmModal';
import { useRevealOnScroll } from '@/components/MotionPrimitives';
import { Badge, PageHeader, Panel, Tile } from '@/components/ui';
import { courseApiAdapter } from '@/lib/features/courses/infrastructure/courseApiAdapter';
import {
  getRawOrderedSubjects,
  getOrderedRaporSubjects,
  saveOrderedRaporSubjects,
  resetOrderedRaporSubjects,
} from '@/lib/raporSubjectConfig';

const EMPTY_COURSE = {
  id: '',
  code: '',
  name: '',
  sks: 2,
  description: '',
  isMulok: false,
};

export default function SubjectsManagementPage() {
  const toolbarReveal = useRevealOnScroll();
  const [courses, setCourses] = useState([]);
  const [search, setSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [hasUnsavedOrder, setHasUnsavedOrder] = useState(false);
  const [showPrintPreview, setShowPrintPreview] = useState(false);
  const [confirmConfig, setConfirmConfig] = useState(null); // { title, message, onConfirm, type }

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState(null);
  const [formCode, setFormCode] = useState('');
  const [formName, setFormName] = useState('');
  const [formSks, setFormSks] = useState(2);
  const [formDescription, setFormDescription] = useState('');
  const [formIsMulok, setFormIsMulok] = useState(false);
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadCourses = async () => {
    setIsLoading(true);
    try {
      const list = await courseApiAdapter.getAll();
      const dbList = Array.isArray(list) ? list : [];

      // Dapatkan susunan urutan tersimpan (atau bawaan standar)
      const rawOrdered = getRawOrderedSubjects();
      const sorted = [];
      const usedCodes = new Set();

      rawOrdered.forEach((item) => {
        const itemCode = (item.code || '').toUpperCase();
        const matchingDb = dbList.find(
          (c) => (c.code || '').toUpperCase() === itemCode
        );

        if (matchingDb && !usedCodes.has(itemCode)) {
          sorted.push({
            ...matchingDb,
            isMulok: Boolean(item.isMulok || itemCode === 'BJ' || itemCode === 'BTQ'),
          });
          usedCodes.add(itemCode);
        }
      });

      // Tambahkan mapel DB baru yang belum terdaftar di urutan sebelumnya
      dbList.forEach((c) => {
        const cCode = (c.code || '').toUpperCase();
        if (!usedCodes.has(cCode)) {
          sorted.push({
            ...c,
            isMulok: cCode === 'BJ' || cCode === 'BTQ' || (c.name || '').toLowerCase().includes('muatan lokal'),
          });
          usedCodes.add(cCode);
        }
      });

      setCourses(sorted);
      setHasUnsavedOrder(false);
    } catch (err) {
      setError(err?.message || 'Gagal memuat daftar mata pelajaran.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadCourses();
  }, []);

  const filteredCourses = useMemo(() => {
    const q = search.toLowerCase().trim();
    if (!q) return courses;
    return courses.filter(
      (c) =>
        (c.code || '').toLowerCase().includes(q) ||
        (c.name || '').toLowerCase().includes(q) ||
        (c.description || '').toLowerCase().includes(q)
    );
  }, [courses, search]);

  // Kalkulasi pratinjau lembar cetak rapor berdasarkan urutan aktif
  const printPreviewRows = useMemo(() => {
    return getOrderedRaporSubjects(courses);
  }, [courses]);

  // Operasi Geser Urutan (Naik / Turun)
  const moveCourseUp = (index) => {
    if (index <= 0) return;
    setCourses((prev) => {
      const next = [...prev];
      const temp = next[index];
      next[index] = next[index - 1];
      next[index - 1] = temp;
      setHasUnsavedOrder(true);
      return next;
    });
  };

  const moveCourseDown = (index) => {
    setCourses((prev) => {
      if (index >= prev.length - 1) return prev;
      const next = [...prev];
      const temp = next[index];
      next[index] = next[index + 1];
      next[index + 1] = temp;
      setHasUnsavedOrder(true);
      return next;
    });
  };

  const handleOrderChangeInput = (currentIndex, targetNumber) => {
    const targetIdx = Number(targetNumber) - 1;
    if (isNaN(targetIdx) || targetIdx < 0 || targetIdx >= courses.length) return;
    if (currentIndex === targetIdx) return;

    setCourses((prev) => {
      const next = [...prev];
      const [movedItem] = next.splice(currentIndex, 1);
      next.splice(targetIdx, 0, movedItem);
      setHasUnsavedOrder(true);
      return next;
    });
  };

  const toggleCourseMulok = (index) => {
    setCourses((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], isMulok: !next[index].isMulok };
      setHasUnsavedOrder(true);
      return next;
    });
  };

  const handleSaveOrder = () => {
    const success = saveOrderedRaporSubjects(courses);
    if (success) {
      setHasUnsavedOrder(false);
      setSuccessMsg(
        'Urutan mata pelajaran berhasil disimpan! Urutan ini otomatis diterapkan pada seluruh cetak rapor siswa (PDF).'
      );
      setTimeout(() => setSuccessMsg(''), 5000);
    } else {
      setError('Gagal menyimpan urutan mata pelajaran.');
    }
  };

  const handleResetOrder = () => {
    setConfirmConfig({
      title: 'Reset Susunan Mata Pelajaran?',
      message: 'Kembalikan tata urutan mata pelajaran ke susunan resmi bawaan SMP Negeri 1 Prambon?',
      confirmText: 'Ya, Reset',
      type: 'warning',
      onConfirm: () => {
        resetOrderedRaporSubjects();
        loadCourses();
        setHasUnsavedOrder(false);
        setSuccessMsg('Urutan mata pelajaran telah direset ke format resmi awal.');
        setTimeout(() => setSuccessMsg(''), 4500);
        setConfirmConfig(null);
      },
    });
  };

  const openCreateModal = () => {
    setEditingCourse(null);
    setFormCode('');
    setFormName('');
    setFormSks(2);
    setFormDescription('Mata Pelajaran Kurikulum SMP Negeri 1 Prambon');
    setFormIsMulok(false);
    setFormError('');
    setIsModalOpen(true);
  };

  const openEditModal = (course) => {
    setEditingCourse(course);
    setFormCode(course.code || '');
    setFormName(course.name || '');
    setFormSks(course.sks || 2);
    setFormDescription(course.description || '');
    setFormIsMulok(Boolean(course.isMulok));
    setFormError('');
    setIsModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formCode.trim() || !formName.trim()) {
      setFormError('Kode Mapel dan Nama Mata Pelajaran wajib diisi.');
      return;
    }

    setIsSubmitting(true);
    setFormError('');

    try {
      const payload = {
        code: formCode.trim().toUpperCase(),
        name: formName.trim(),
        sks: Number(formSks) || 2,
        description: formDescription.trim(),
      };

      if (editingCourse) {
        await courseApiAdapter.update(editingCourse.id, payload);
        // Perbarui state lokal dengan status mulok
        setCourses((prev) =>
          prev.map((c) =>
            c.id === editingCourse.id || c.code === editingCourse.code
              ? { ...c, ...payload, isMulok: formIsMulok }
              : c
          )
        );
        setSuccessMsg(`Mata pelajaran "${payload.name}" berhasil diperbarui.`);
      } else {
        const createdId = `crs-${payload.code.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
        await courseApiAdapter.create({
          ...payload,
          id: createdId,
        });
        setCourses((prev) => [
          ...prev,
          { ...payload, id: createdId, isMulok: formIsMulok },
        ]);
        setSuccessMsg(`Mata pelajaran "${payload.name}" berhasil ditambahkan ke rapor.`);
      }

      setHasUnsavedOrder(true);
      setIsModalOpen(false);
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err) {
      setFormError(err?.message || 'Gagal menyimpan mata pelajaran.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = (course) => {
    setConfirmConfig({
      title: 'Hapus Mata Pelajaran?',
      message: `Hapus mata pelajaran "${course.name}" (${course.code}) dari e-Rapor? Penugasan jadwal terkait mungkin akan terpengaruh.`,
      confirmText: 'Ya, Hapus',
      type: 'danger',
      onConfirm: async () => {
        try {
          if (course.id) {
            await courseApiAdapter.delete(course.id);
          }
          setCourses((prev) => prev.filter((c) => c.code !== course.code));
          setHasUnsavedOrder(true);
          setSuccessMsg(`Mata pelajaran "${course.name}" berhasil dihapus.`);
          setTimeout(() => setSuccessMsg(''), 4000);
        } catch (err) {
          setError(`Gagal menghapus mata pelajaran: ${err.message}`);
        } finally {
          setConfirmConfig(null);
        }
      },
    });
  };

  return (
    <div className="page">
      <PageHeader
        badge="Format Cetak Resmi"
        category="admin"
        title="Kelola & Urutan Mata Pelajaran e-Rapor"
        keyword="Mata Pelajaran"
        subtitle="Atur urutan cetak mata pelajaran kurikulum dan muatan lokal. Urutan di bawah ini akan otomatis muncul saat rapor siswa dicetak."
        actions={
          <Button
            variant="primary"
            onClick={openCreateModal}
            startIcon={<Plus size={16} weight="duotone" aria-hidden="true" />}
          >
            Tambah Mapel Baru
          </Button>
        }
      />

      {/* Pesan Sukses / Error */}
      {successMsg && (
        <div className="alert alert-success" role="status">
          <CheckCircle size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
          <span>{successMsg}</span>
        </div>
      )}
      {error && (
        <div className="alert alert-danger" role="alert">
          <WarningCircle size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Toolbar Aksi Urutan Rapor */}
      <Panel
        ref={toolbarReveal.ref}
        title="Pengaturan Susunan Urutan Cetak Rapor"
        subtitle={
          <>
            Gunakan tombol naik (<CaretUp size={14} weight="duotone" className="inline align-text-bottom" aria-hidden="true" />) atau turun (<CaretDown size={14} weight="duotone" className="inline align-text-bottom" aria-hidden="true" />) pada tabel untuk memindahkan posisi mapel pada lembar cetak rapor.
          </>
        }
        icon={<ArrowsDownUp size={20} weight="duotone" />}
        badges={hasUnsavedOrder && <Badge tone="warning">Urutan Belum Disimpan</Badge>}
        action={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setShowPrintPreview(!showPrintPreview)}
              startIcon={
                showPrintPreview ? (
                  <EyeSlash size={16} weight="duotone" aria-hidden="true" />
                ) : (
                  <Eye size={16} weight="duotone" aria-hidden="true" />
                )
              }
            >
              {showPrintPreview ? 'Tutup Pratinjau' : 'Pratinjau Urutan Cetak'}
            </Button>

            <Button
              variant="danger"
              size="sm"
              onClick={handleResetOrder}
              startIcon={<ArrowCounterClockwise size={16} weight="duotone" aria-hidden="true" />}
              title="Kembalikan urutan ke format standar bawaan"
            >
              Reset Urutan
            </Button>

            <Button
              variant="secondary"
              size="sm"
              onClick={handleSaveOrder}
              startIcon={<FloppyDisk size={16} weight="duotone" aria-hidden="true" />}
            >
              Simpan Urutan Rapor
            </Button>
          </>
        }
        className={`reveal reveal-d0 ${toolbarReveal.visible ? 'is-visible' : ''}`}
      />

      {/* Pratinjau Lembar Cetak Rapor (Expandable) */}
      {showPrintPreview && (
        <Panel
          title="Pratinjau Urutan Cetak pada Tabel Nilai Rapor Siswa"
          icon={<FileText size={20} weight="duotone" />}
          badges={<Badge tone="info">Total {printPreviewRows.length} Baris Cetak</Badge>}
        >
          <div className="overflow-x-auto">
            <table className="doc-table">
              <thead>
                <tr>
                  <th className="w-12 text-center">No</th>
                  <th className="w-24">Kode</th>
                  <th>Mata Pelajaran di Lembar Rapor</th>
                  <th className="w-36 text-center">Kategori</th>
                </tr>
              </thead>
              <tbody>
                {printPreviewRows.map((item, idx) => (
                  <tr key={item.code || idx}>
                    <td className="text-center">
                      <strong>{item.no || (item.sub ? `(${item.sub})` : '')}</strong>
                    </td>
                    <td>
                      <Badge tone="primary">{item.code}</Badge>
                    </td>
                    <td className={item.isMulokItem ? 'pl-6' : ''}>
                      {item.isMulokItem ? item.name : <strong>{item.name}</strong>}
                    </td>
                    <td className="text-center">
                      {item.isMulokHeader ? (
                        <Badge tone="warning">Header Mulok</Badge>
                      ) : item.isMulokItem ? (
                        <Badge tone="primary">Muatan Lokal</Badge>
                      ) : (
                        <Badge tone="info">Mapel Utama</Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {/* Bar Pencarian & Filter */}
      <Panel>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="actions">
            <span className="label">Total Mata Pelajaran:</span>
            <Badge tone="primary">{courses.length} Mapel</Badge>
            <span className="hint">
              {courses.filter((c) => !c.isMulok).length} Mapel Utama • {courses.filter((c) => c.isMulok).length} Muatan Lokal
            </span>
          </div>

          <div className="w-full sm:w-80">
            <input
              type="text"
              aria-label="Cari kode atau nama mata pelajaran"
              placeholder="Cari kode atau nama mata pelajaran..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="input"
            />
          </div>
        </div>
      </Panel>

      {/* Tabel Mata Pelajaran dengan Pengaturan Urutan */}
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th className="w-28 text-center">Urutan Rapor</th>
              <th className="w-24">Kode</th>
              <th>Nama Mata Pelajaran</th>
              <th className="w-40 text-center">Kategori Rapor</th>
              <th className="w-24 text-center">Jam / SKS</th>
              <th>Keterangan</th>
              <th className="w-28 text-center">Status</th>
              <th className="text-right w-36">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={8} className="py-8 text-center">
                  <div className="actions justify-center">
                    <span className="spinner" aria-hidden="true" />
                    <span className="hint">Memuat mata pelajaran...</span>
                  </div>
                </td>
              </tr>
            ) : filteredCourses.length === 0 ? (
              <tr>
                <td colSpan={8}>
                  <Tile tone="primary" className="text-center my-2">
                    <div className="list-title">Tidak ada mata pelajaran ditemukan</div>
                    <p className="hint mt-1 m-0">
                      Coba kata kunci lain atau tambahkan mata pelajaran baru.
                    </p>
                  </Tile>
                </td>
              </tr>
            ) : (
              filteredCourses.map((course, idx) => {
                const originalIndex = courses.findIndex((c) => c.code === course.code);
                const isFirst = originalIndex === 0;
                const isLast = originalIndex === courses.length - 1;

                return (
                  <tr
                    key={course.id || course.code || idx}
                    className="is-hover"
                  >
                    {/* Kolom Pengatur Urutan Rapor */}
                    <td className="text-center">
                      <div className="actions justify-center">
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={isFirst}
                          onClick={() => moveCourseUp(originalIndex)}
                          className="btn-icon"
                          title="Geser Naik (Mata pelajaran tampil lebih atas)"
                          aria-label="Geser Naik"
                        >
                          <CaretUp size={16} weight="duotone" aria-hidden="true" />
                        </Button>
                        <span className="list-title w-6 text-center">
                          {originalIndex + 1}
                        </span>
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={isLast}
                          onClick={() => moveCourseDown(originalIndex)}
                          className="btn-icon"
                          title="Geser Turun (Mata pelajaran tampil lebih bawah)"
                          aria-label="Geser Turun"
                        >
                          <CaretDown size={16} weight="duotone" aria-hidden="true" />
                        </Button>
                      </div>
                    </td>

                    <td>
                      <Badge tone="primary">
                        {course.code}
                      </Badge>
                    </td>

                    <td>
                      <div className="list-title">{course.name}</div>
                      {course.id && (
                        <div className="list-meta">ID: {course.id}</div>
                      )}
                    </td>

                    {/* Kategori Rapor (Mapel Utama vs Muatan Lokal) */}
                    <td className="text-center">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => toggleCourseMulok(originalIndex)}
                        title="Klik untuk mengubah kategori antara Mapel Utama dan Muatan Lokal"
                      >
                        <Badge tone={course.isMulok ? 'warning' : 'info'}>
                          {course.isMulok ? (
                            <Palette size={14} weight="duotone" aria-hidden="true" />
                          ) : (
                            <BookOpen size={14} weight="duotone" aria-hidden="true" />
                          )}
                          <span>{course.isMulok ? 'Muatan Lokal' : 'Mapel Utama'}</span>
                        </Badge>
                      </Button>
                    </td>

                    <td className="text-center">
                      {course.sks || 2} Jam
                    </td>

                    <td>
                      {course.description || (
                        <span className="hint">Mata Pelajaran Kurikulum SMPN 1 Prambon</span>
                      )}
                    </td>

                    <td className="text-center">
                      <Badge tone="success">
                        Aktif Rapor
                      </Badge>
                    </td>

                    <td className="text-right">
                      <div className="actions justify-end">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => openEditModal(course)}
                          title="Ubah nama atau kode mata pelajaran"
                        >
                          Edit
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => handleDelete(course)}
                          title="Hapus mata pelajaran dari rapor"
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

      {/* Modal Tambah / Edit Mata Pelajaran */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingCourse ? `Edit Mata Pelajaran: ${editingCourse.name}` : 'Tambah Mata Pelajaran Baru'}
      >
        <form onSubmit={handleSubmit} className="form">
          {formError && (
            <div className="alert alert-danger field-full" role="alert">
              <WarningCircle size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
              <span>{formError}</span>
            </div>
          )}

          <div className="field">
            <label className="label required" htmlFor="subject-code">
              Kode Mapel
            </label>
            <input
              id="subject-code"
              type="text"
              required
              value={formCode}
              onChange={(e) => setFormCode(e.target.value)}
              placeholder="Misal: BJ, BTQ, INF"
              className="input"
            />
          </div>

          <div className="field">
            <label className="label required" htmlFor="subject-name">
              Nama Mata Pelajaran
            </label>
            <input
              id="subject-name"
              type="text"
              required
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              placeholder="Misal: Bahasa Jawa, Baca Tulis Al-Qur'an (BTQ)"
              className="input"
            />
          </div>

          <div className="field">
            <label className="label" htmlFor="subject-sks">
              Alokasi Jam Belajar / Minggu
            </label>
            <input
              id="subject-sks"
              type="number"
              min="1"
              max="10"
              value={formSks}
              onChange={(e) => setFormSks(e.target.value)}
              className="input"
            />
          </div>

          <div className="field">
            <label className="label" htmlFor="subject-desc">
              Keterangan / Kategori
            </label>
            <input
              id="subject-desc"
              type="text"
              value={formDescription}
              onChange={(e) => setFormDescription(e.target.value)}
              placeholder="Misal: Muatan Lokal Daerah, Wajib Kurikulum Merdeka"
              className="input"
            />
          </div>

          {/* Opsi Kategori Muatan Lokal */}
          <Tile tone="warning" className="field-full">
            <label className="check">
              <input
                type="checkbox"
                checked={formIsMulok}
                onChange={(e) => setFormIsMulok(e.target.checked)}
              />
              <span><strong>Kelompokkan sebagai Muatan Lokal (Mulok)</strong></span>
            </label>
            <p className="hint mt-1 m-0">
              Jika diaktifkan, mata pelajaran ini otomatis tercetak pada sub-bagian Muatan Lokal (a, b, c...) di lembar rapor.
            </p>
          </Tile>

          <div className="alert alert-info field-full">
            <Info size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Mata pelajaran yang disimpan akan langsung tersedia di menu <strong>Pengampu Mata Pelajaran per Kelas</strong> dan format cetak lembar rapor.
            </span>
          </div>

          <div className="actions justify-end field-full">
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
              {isSubmitting ? 'Menyimpan...' : editingCourse ? 'Simpan Perubahan' : 'Tambahkan Mapel'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Konfirmasi Kustom */}
      <ConfirmModal
        isOpen={Boolean(confirmConfig)}
        title={confirmConfig?.title || 'Konfirmasi'}
        message={confirmConfig?.message || ''}
        confirmText={confirmConfig?.confirmText || 'Konfirmasi'}
        cancelText="Batal"
        type={confirmConfig?.type || 'danger'}
        onConfirm={confirmConfig?.onConfirm || (() => {})}
        onCancel={() => setConfirmConfig(null)}
      />
    </div>
  );
}
