'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowsClockwise,
  ArrowUp,
  Books,
  Eye,
  FloppyDisk,
  ListNumbers,
  PencilSimple,
  Plus,
  Trash,
} from '@phosphor-icons/react';
import { Badge, Button, PageHeader, Panel } from '@/components/ui';
import Modal from '@/components/Modal';
import ConfirmModal from '@/components/ConfirmModal';
import { courseApiAdapter } from '@/lib/rapor/courseApiAdapter';
import {
  getRawOrderedSubjects,
  getOrderedRaporSubjects,
  saveOrderedRaporSubjects,
  resetOrderedRaporSubjects,
} from '@/lib/rapor/raporSubjectConfig';

const EMPTY_COURSE = {
  id: '',
  code: '',
  name: '',
  sks: 2,
  description: '',
  isMulok: false,
};

export default function SubjectsManagementPage() {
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
  const [formJp7, setFormJp7] = useState('');
  const [formJp8, setFormJp8] = useState('');
  const [formJp9, setFormJp9] = useState('');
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
    setFormJp7('');
    setFormJp8('');
    setFormJp9('');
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
    const jpg = course.jp_per_grade || {};
    setFormJp7(jpg['7'] ? String(jpg['7']) : '');
    setFormJp8(jpg['8'] ? String(jpg['8']) : '');
    setFormJp9(jpg['9'] ? String(jpg['9']) : '');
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

    const jpPerGrade = {};
    const gradeEntries = [
      ['7', formJp7],
      ['8', formJp8],
      ['9', formJp9],
    ];
    for (const [gradeKey, rawVal] of gradeEntries) {
      const trimmed = String(rawVal ?? '').trim();
      if (!trimmed) continue;
      const num = Number(trimmed);
      if (!Number.isInteger(num) || num < 1 || num > 20) {
        setFormError(`JP khusus Kelas ${gradeKey === '7' ? 'VII' : gradeKey === '8' ? 'VIII' : 'IX'} harus berupa angka 1 sampai 20.`);
        return;
      }
      jpPerGrade[gradeKey] = num;
    }

    setIsSubmitting(true);
    setFormError('');

    try {
      const payload = {
        code: formCode.trim().toUpperCase(),
        name: formName.trim(),
        sks: Number(formSks) || 2,
        jp_per_grade: jpPerGrade,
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
    <div className="page space-y-6">
      {/* Header Halaman */}
      <PageHeader
        badge="Format Cetak Resmi"
        category="erapor"
        title="Kelola & Urutan Mata Pelajaran e-Rapor"
        keyword="Mata Pelajaran"
        subtitle="Atur urutan cetak mata pelajaran kurikulum dan muatan lokal. Urutan di bawah ini akan otomatis muncul saat rapor siswa dicetak."
        actions={
          <Button
            variant="primary"
            size="sm"
            onClick={openCreateModal}
            startIcon={<Plus size={16} weight="duotone" />}
          >
            Tambah Mapel Baru
          </Button>
        }
      />

      {/* Pesan Sukses / Error */}
      {successMsg && (
        <div className="alert alert-success">
          <span>{successMsg}</span>
        </div>
      )}
      {error && (
        <div className="alert alert-danger">
          <span>{error}</span>
        </div>
      )}

      {/* Toolbar Aksi Urutan Rapor */}
      <Panel
        title="Pengaturan Susunan Urutan Cetak Rapor"
        subtitle="Gunakan tombol naik (▲) atau turun (▼) pada tabel untuk memindahkan posisi mapel pada lembar cetak rapor."
        icon={<ListNumbers size={20} weight="duotone" />}
        badges={
          hasUnsavedOrder ? (
            <Badge category="menunggu">Urutan Belum Disimpan</Badge>
          ) : null
        }
        action={
          <>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowPrintPreview(!showPrintPreview)}
              startIcon={<Eye size={16} weight="duotone" />}
            >
              {showPrintPreview ? 'Tutup Pratinjau' : 'Pratinjau Urutan Cetak'}
            </Button>

            <Button
              variant="ghost"
              size="sm"
              onClick={handleResetOrder}
              startIcon={<ArrowsClockwise size={16} weight="duotone" />}
              title="Kembalikan urutan ke format standar bawaan"
            >
              Reset Urutan
            </Button>

            <Button
              variant="secondary"
              size="sm"
              onClick={handleSaveOrder}
              startIcon={<FloppyDisk size={16} weight="duotone" />}
            >
              Simpan Urutan Rapor
            </Button>
          </>
        }
      />

      {/* Pratinjau Lembar Cetak Rapor (Expandable) */}
      {showPrintPreview && (
        <Panel
          title="Pratinjau Urutan Cetak pada Tabel Nilai Rapor Siswa"
          icon={<Eye size={20} weight="duotone" />}
          badges={
            <Badge category="akademik">
              Total {printPreviewRows.length} Baris Cetak
            </Badge>
          }
        >
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th className="w-12 text-center">No</th>
                  <th className="w-24">Kode</th>
                  <th>Mata Pelajaran di Lembar Rapor</th>
                  <th className="w-32 text-center">Kategori</th>
                </tr>
              </thead>
              <tbody>
                {printPreviewRows.map((item, idx) => (
                  <tr key={item.code || idx}>
                    <td className="text-center font-semibold">
                      {item.no || (item.sub ? `(${item.sub})` : '')}
                    </td>
                    <td className="font-semibold">{item.code}</td>
                    <td className={item.isMulokItem ? 'pl-6' : 'font-semibold'}>
                      {item.name}
                    </td>
                    <td className="text-center">
                      {item.isMulokHeader ? (
                        <Badge category="menunggu">Header Mulok</Badge>
                      ) : item.isMulokItem ? (
                        <Badge category="rapor">Muatan Lokal</Badge>
                      ) : (
                        <Badge category="akademik">Mapel Utama</Badge>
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
          <div className="flex flex-wrap items-center gap-2">
            <span className="list-title">Total Mata Pelajaran:</span>
            <Badge category="rapor">{courses.length} Mapel</Badge>
            <span className="list-meta">
              • {courses.filter((c) => !c.isMulok).length} Mapel Utama •{' '}
              {courses.filter((c) => c.isMulok).length} Muatan Lokal
            </span>
          </div>

          <input
            type="text"
            placeholder="Cari kode atau nama mata pelajaran..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input w-full sm:w-80"
          />
        </div>
      </Panel>

      {/* Tabel Mata Pelajaran dengan Pengaturan Urutan */}
      <Panel
        title="Daftar Mata Pelajaran e-Rapor"
        icon={<Books size={20} weight="duotone" />}
        badges={<Badge category="rapor">{filteredCourses.length} Mapel</Badge>}
      >
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th className="w-28 text-center">Urutan Rapor</th>
                <th className="w-20">Kode</th>
                <th>Nama Mata Pelajaran</th>
                <th className="w-36 text-center">Kategori Rapor</th>
                <th className="w-24 text-center">Jam / SKS</th>
                <th>Keterangan</th>
                <th className="w-28 text-center">Status</th>
                <th className="text-right w-32">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan="8" className="text-center py-8">
                    <span className="list-meta">Memuat mata pelajaran...</span>
                  </td>
                </tr>
              ) : filteredCourses.length === 0 ? (
                <tr>
                  <td colSpan="8" className="text-center py-8">
                    <p className="list-title">Tidak ada mata pelajaran ditemukan</p>
                    <p className="list-meta mt-1">
                      Coba kata kunci lain atau tambahkan mata pelajaran baru.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredCourses.map((course, idx) => {
                  const originalIndex = courses.findIndex((c) => c.code === course.code);
                  const isFirst = originalIndex === 0;
                  const isLast = originalIndex === courses.length - 1;

                  return (
                    <tr key={course.id || course.code || idx}>
                      {/* Kolom Pengatur Urutan Rapor */}
                      <td className="text-center whitespace-nowrap">
                        <div className="inline-flex flex-nowrap items-center justify-center gap-1.5">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="btn-icon !w-8 !h-8 !min-h-0 !p-0 shrink-0"
                            disabled={isFirst}
                            onClick={() => moveCourseUp(originalIndex)}
                            title="Geser Naik (Mata pelajaran tampil lebih atas)"
                            aria-label="Geser Naik"
                          >
                            <ArrowUp size={15} weight="bold" />
                          </Button>
                          <span className="list-title inline-flex items-center justify-center w-6 text-center tabular-nums">
                            {originalIndex + 1}
                          </span>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="btn-icon !w-8 !h-8 !min-h-0 !p-0 shrink-0"
                            disabled={isLast}
                            onClick={() => moveCourseDown(originalIndex)}
                            title="Geser Turun (Mata pelajaran tampil lebih bawah)"
                            aria-label="Geser Turun"
                          >
                            <ArrowDown size={15} weight="bold" />
                          </Button>
                        </div>
                      </td>

                      <td>
                        <Badge category="akademik">{course.code}</Badge>
                      </td>

                      <td>
                        <span className="list-title block">{course.name}</span>
                        {course.id && (
                          <span className="list-meta">ID: {course.id}</span>
                        )}
                      </td>

                      {/* Kategori Rapor (Mapel Utama vs Muatan Lokal) */}
                      <td className="text-center">
                        <Button
                          variant={course.isMulok ? 'secondary' : 'ghost'}
                          size="sm"
                          onClick={() => toggleCourseMulok(originalIndex)}
                          title="Klik untuk mengubah kategori antara Mapel Utama dan Muatan Lokal"
                        >
                          {course.isMulok ? 'Muatan Lokal' : 'Mapel Utama'}
                        </Button>
                      </td>

                      <td className="text-center font-semibold">
                        <div>{course.sks || 2} Jam</div>
                        {course.jp_per_grade && Object.keys(course.jp_per_grade).length > 0 && (
                          <div className="list-meta font-normal mt-0.5">
                            {['7', '8', '9']
                              .filter((g) => Number(course.jp_per_grade[g]) > 0)
                              .map((g) => `${g === '7' ? 'VII' : g === '8' ? 'VIII' : 'IX'}: ${course.jp_per_grade[g]}`)
                              .join(' · ')} JP
                          </div>
                        )}
                      </td>

                      <td>
                        {course.description ? (
                          <span className="list-meta">{course.description}</span>
                        ) : (
                          <span className="list-meta">Mata Pelajaran Kurikulum SMPN 1 Prambon</span>
                        )}
                      </td>

                      <td className="text-center">
                        <Badge category="berhasil">Aktif Rapor</Badge>
                      </td>

                      <td className="text-right">
                        <div className="actions justify-end">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => openEditModal(course)}
                            startIcon={<PencilSimple size={16} weight="duotone" />}
                            title="Ubah nama atau kode mata pelajaran"
                          >
                            Edit
                          </Button>
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() => handleDelete(course)}
                            startIcon={<Trash size={16} weight="duotone" />}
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
      </Panel>

      {/* Modal Tambah / Edit Mata Pelajaran */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingCourse ? `Edit Mata Pelajaran: ${editingCourse.name}` : 'Tambah Mata Pelajaran Baru'}
      >
        <form onSubmit={handleSubmit} className="form space-y-4">
          {formError && (
            <div className="alert alert-danger">
              <span>{formError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="field">
              <label className="label">Kode Mapel *</label>
              <input
                type="text"
                required
                value={formCode}
                onChange={(e) => setFormCode(e.target.value)}
                placeholder="Misal: BJ, BTQ, INF"
                className="input uppercase font-semibold"
              />
            </div>

            <div className="field sm:col-span-2">
              <label className="label">Nama Mata Pelajaran *</label>
              <input
                type="text"
                required
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="Misal: Bahasa Jawa, Baca Tulis Al-Qur'an (BTQ)"
                className="input"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="field">
              <label className="label">Alokasi Jam Belajar / Minggu</label>
              <input
                type="number"
                min="1"
                max="10"
                value={formSks}
                onChange={(e) => setFormSks(e.target.value)}
                className="input"
              />
            </div>

            <div className="field">
              <label className="label">Keterangan / Kategori</label>
              <input
                type="text"
                value={formDescription}
                onChange={(e) => setFormDescription(e.target.value)}
                placeholder="Misal: Muatan Lokal Daerah, Wajib Kurikulum Merdeka"
                className="input"
              />
            </div>
          </div>

          <div className="kv-panel space-y-2">
            <div>
              <div className="list-title">JP per Tingkat (Opsional)</div>
              <div className="list-meta mt-0.5">
                Kosongkan jika sama dengan jam default di atas.
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="field">
                <label className="label">Kelas VII</label>
                <input
                  type="number"
                  min="1"
                  max="20"
                  value={formJp7}
                  onChange={(e) => setFormJp7(e.target.value)}
                  placeholder={`Sama (${formSks || 2} JP)`}
                  className="input"
                />
              </div>
              <div className="field">
                <label className="label">Kelas VIII</label>
                <input
                  type="number"
                  min="1"
                  max="20"
                  value={formJp8}
                  onChange={(e) => setFormJp8(e.target.value)}
                  placeholder={`Sama (${formSks || 2} JP)`}
                  className="input"
                />
              </div>
              <div className="field">
                <label className="label">Kelas IX</label>
                <input
                  type="number"
                  min="1"
                  max="20"
                  value={formJp9}
                  onChange={(e) => setFormJp9(e.target.value)}
                  placeholder={`Sama (${formSks || 2} JP)`}
                  className="input"
                />
              </div>
            </div>
          </div>

          {/* Opsi Kategori Muatan Lokal */}
          <label className="kv-panel flex-row items-center justify-between gap-3 cursor-pointer">
            <div>
              <div className="list-title">Kelompokkan sebagai Muatan Lokal (Mulok)</div>
              <div className="list-meta mt-0.5">
                Jika diaktifkan, mata pelajaran ini otomatis tercetak pada sub-bagian Muatan Lokal (a, b, c...) di lembar rapor.
              </div>
            </div>
            <input
              type="checkbox"
              checked={formIsMulok}
              onChange={(e) => setFormIsMulok(e.target.checked)}
              className="w-4 h-4 shrink-0"
            />
          </label>

          <div className="kv-panel">
            <p className="list-meta m-0">
              Mata pelajaran yang disimpan akan langsung tersedia di menu <strong>Pengampu Mata Pelajaran per Kelas</strong> dan format cetak lembar rapor.
            </p>
          </div>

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
