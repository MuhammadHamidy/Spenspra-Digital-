'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  Books,
  FilePdf,
  FolderOpen,
  Plus,
  PresentationChart,
  Trash,
  VideoCamera,
} from '@phosphor-icons/react';
import Modal from '@/components/Modal';
import ConfirmModal from '@/components/ConfirmModal';
import { Badge, Button, PageHeader, Panel, StatCard, Tile } from '@/components/ui';
import { useRevealOnScroll } from '@/components/MotionPrimitives';
import { elearningApi } from '@/lib/elearningApi';
import { tokenStorage } from '@/lib/common/tokenStorage';

function getMaterialTone(type) {
  const normalized = String(type || '').toUpperCase();
  if (normalized === 'VIDEO') return 'info';
  if (normalized === 'SLIDE') return 'warning';
  return 'primary';
}

export default function TeacherMaterialsManagementPage() {
  const { ref: revealRef, visible } = useRevealOnScroll(0);
  const [user, setUser] = useState(null);
  const [materials, setMaterials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [subjects, setSubjects] = useState([]);
  const [classes, setClasses] = useState([]);

  // Form State
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('Matematika');
  const [subjectCode, setSubjectCode] = useState('MAT');
  const [className, setClassName] = useState('7A');
  const [type, setType] = useState('PDF');
  const [description, setDescription] = useState('');
  const [fileUrl, setFileUrl] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmModal, setConfirmModal] = useState({
    isOpen: false,
    title: '',
    message: '',
    confirmText: 'Ya, Hapus',
    cancelText: 'Batal',
    isDanger: true,
    onConfirm: null,
  });

  useEffect(() => {
    setUser(tokenStorage.getUser());
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const currentUser = tokenStorage.getUser();
      const [matData, teacherScope] = await Promise.all([
        elearningApi.getMaterials(),
        elearningApi.getTeacherScope(currentUser),
      ]);
      setMaterials(matData || []);
      const validSubjects = teacherScope?.subjects || [];
      const validClasses = teacherScope?.classes || [];
      setSubjects(validSubjects);
      setClasses(validClasses);
      if (validSubjects.length > 0) {
        setSubject(validSubjects[0].name);
        setSubjectCode(validSubjects[0].code);
      }
      if (validClasses.length > 0) {
        setClassName(validClasses[0].name);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const loadMaterials = async () => {
    try {
      const data = await elearningApi.getMaterials();
      setMaterials(data || []);
    } catch (e) {
      console.error(e);
    }
  };

  const handleOpenCreateModal = () => {
    const defaultSubj = subjects[0] || { name: 'Informatika', code: 'INF' };
    setTitle('');
    setSubject(defaultSubj.name);
    setSubjectCode(defaultSubj.code);
    setClassName(classes[0]?.name || '9A');
    setType('PDF');
    setDescription('');
    setFileUrl('');
    setIsModalOpen(true);
  };

  const handleSaveMaterial = async (e) => {
    e.preventDefault();
    if (!title.trim()) {
      alert('Judul materi wajib diisi!');
      return;
    }

    setIsSubmitting(true);
    try {
      await elearningApi.createMaterial({
        title,
        subject,
        subjectCode,
        className,
        teacherName: user?.fullName || user?.full_name || 'Bapak/Ibu Guru',
        type,
        description,
        fileUrl: fileUrl || (type === 'VIDEO' ? 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' : '/docs/modul-pembelajaran.pdf'),
        fileName: type === 'VIDEO' ? null : `${title.replace(/\s+/g, '_')}.pdf`,
      });
      setIsModalOpen(false);
      loadMaterials();
    } catch (err) {
      alert('Gagal menyimpan materi: ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = (id, materialTitle) => {
    setConfirmModal({
      isOpen: true,
      title: 'Hapus Materi Pembelajaran',
      message: `Apakah Anda yakin ingin menghapus materi: "${materialTitle}"?\nSiswa tidak akan dapat mengakses materi ini lagi.`,
      confirmText: 'Ya, Hapus Materi',
      cancelText: 'Batal',
      isDanger: true,
      onConfirm: async () => {
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
        try {
          await elearningApi.deleteMaterial(id);
          loadMaterials();
        } catch (err) {
          console.error('Gagal menghapus materi:', err);
        }
      },
    });
  };

  const materialStats = useMemo(() => {
    const list = Array.isArray(materials) ? materials : [];
    return {
      total: list.length,
      pdf: list.filter((m) => String(m.type || '').toUpperCase() === 'PDF').length,
      video: list.filter((m) => String(m.type || '').toUpperCase() === 'VIDEO').length,
      slide: list.filter((m) => String(m.type || '').toUpperCase() === 'SLIDE').length,
    };
  }, [materials]);

  return (
    <div ref={revealRef} className="page">
      {/* Header */}
      <PageHeader
        category="guru"
        badge="Modul Guru"
        metaBadges={[{ label: `${materialStats.total} Materi`, tone: 'info' }]}
        title="Kelola Materi Pembelajaran Kelas"
        keyword="Materi Pembelajaran"
        subtitle="Publikasikan bahan ajar modul PDF, tautan video, atau materi presentasi untuk dipelajari siswa."
        actions={
          <Button
            variant="primary"
            size="md"
            onClick={handleOpenCreateModal}
            className="w-full sm:w-auto"
            startIcon={<Plus size={16} weight="duotone" aria-hidden="true" />}
          >
            Tambah Materi Baru
          </Button>
        }
      />

      {/* Ringkasan Statistik Materi */}
      <section className="stats-grid" aria-label="Ringkasan Materi Pembelajaran">
        <StatCard
          label="Total Materi"
          value={materialStats.total}
          hint="Seluruh bahan ajar kelas"
          tone="primary"
          loading={loading}
          icon={<Books size={24} weight="duotone" aria-hidden="true" />}
        />
        <StatCard
          label="Dokumen PDF"
          value={materialStats.pdf}
          hint="Modul bacaan & LKPD"
          tone="info"
          loading={loading}
          icon={<FilePdf size={24} weight="duotone" aria-hidden="true" />}
        />
        <StatCard
          label="Video Belajar"
          value={materialStats.video}
          hint="Tautan video pembelajaran"
          tone="success"
          loading={loading}
          icon={<VideoCamera size={24} weight="duotone" aria-hidden="true" />}
        />
        <StatCard
          label="Slide Presentasi"
          value={materialStats.slide}
          hint="Materi paparan kelas"
          tone="warning"
          loading={loading}
          icon={<PresentationChart size={24} weight="duotone" aria-hidden="true" />}
        />
      </section>

      {/* MOBILE VIEW (< md): Responsive List */}
      <Panel
        title="Daftar Materi Pembelajaran"
        subtitle="Bahan ajar yang telah dipublikasikan untuk siswa."
        icon={<Books size={20} weight="duotone" aria-hidden="true" />}
        badges={<Badge tone="primary">{materialStats.total} Materi</Badge>}
        className="md:hidden"
      >
        {loading ? (
          <div className="list">
            {[1, 2, 3].map((i) => (
              <div key={i} className="skeleton h-28" />
            ))}
          </div>
        ) : materials.length === 0 ? (
          <div className="kv-panel items-center text-center py-8 space-y-2">
            <FolderOpen size={32} weight="duotone" aria-hidden="true" />
            <p className="list-title m-0">Belum ada materi pembelajaran yang diunggah.</p>
            <Button
              variant="primary"
              size="sm"
              onClick={handleOpenCreateModal}
              startIcon={<Plus size={16} weight="duotone" aria-hidden="true" />}
            >
              Tambah Materi Baru
            </Button>
          </div>
        ) : (
          <div className="list gap-3">
            {materials.map((m, idx) => {
              const tone = getMaterialTone(m.type);
              return (
                <Tile
                  key={m.id}
                  tone={tone}
                  className={`space-y-3 reveal ${visible ? 'is-visible' : ''} reveal-d${idx % 12}`}
                >
                  <div className="min-w-0 space-y-2">
                    <div className="actions">
                      <Badge tone={tone} useToneVar>
                        {m.type}
                      </Badge>
                      <Badge tone="primary">{m.subject}</Badge>
                      <span className="list-meta">Kelas {m.className}</span>
                    </div>
                    <div className="list-title">{m.title}</div>
                    {m.description && (
                      <p className="list-meta line-clamp-2 m-0">{m.description}</p>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2">
                    <span className="hint">
                      {new Date(m.createdAt).toLocaleDateString('id-ID', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </span>
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => handleDelete(m.id, m.title)}
                      startIcon={<Trash size={14} weight="duotone" aria-hidden="true" />}
                    >
                      Hapus
                    </Button>
                  </div>
                </Tile>
              );
            })}
          </div>
        )}
      </Panel>

      {/* DESKTOP VIEW (>= md): Materials Table */}
      <div className="hidden md:block table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Judul Materi</th>
              <th>Mata Pelajaran</th>
              <th>Rombel</th>
              <th>Tipe Berkas</th>
              <th>Tanggal Unggah</th>
              <th className="text-right">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} className="py-8 text-center">
                  <div className="actions justify-center">
                    <span className="spinner" aria-hidden="true" />
                    <span className="hint">Memuat daftar materi...</span>
                  </div>
                </td>
              </tr>
            ) : materials.length === 0 ? (
              <tr>
                <td colSpan={6}>
                  <div className="kv-panel items-center text-center py-8 space-y-2">
                    <FolderOpen size={32} weight="duotone" aria-hidden="true" />
                    <p className="list-title m-0">Belum ada materi pembelajaran yang diunggah.</p>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={handleOpenCreateModal}
                      startIcon={<Plus size={16} weight="duotone" aria-hidden="true" />}
                    >
                      Tambah Materi Baru
                    </Button>
                  </div>
                </td>
              </tr>
            ) : (
              materials.map((m) => (
                <tr key={m.id} className="is-hover">
                  <td>
                    <div className="list-title truncate max-w-xs">{m.title}</div>
                    {m.description && (
                      <div className="list-meta truncate max-w-xs">{m.description}</div>
                    )}
                  </td>
                  <td className="whitespace-nowrap">
                    <Badge tone="primary">{m.subject}</Badge>
                  </td>
                  <td className="whitespace-nowrap">Kelas {m.className}</td>
                  <td className="whitespace-nowrap">
                    <Badge tone={getMaterialTone(m.type)}>{m.type}</Badge>
                  </td>
                  <td className="whitespace-nowrap">
                    <span className="list-meta">
                      {new Date(m.createdAt).toLocaleDateString('id-ID', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </span>
                  </td>
                  <td className="text-right whitespace-nowrap">
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => handleDelete(m.id, m.title)}
                      startIcon={<Trash size={14} weight="duotone" aria-hidden="true" />}
                    >
                      Hapus
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Create Material Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => !isSubmitting && setIsModalOpen(false)}
        title="Tambah Materi Pembelajaran"
        size="lg"
        footerActions={
          <>
            <Button
              type="button"
              variant="secondary"
              size="md"
              disabled={isSubmitting}
              onClick={() => setIsModalOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="teacher-material-form"
              variant="primary"
              size="md"
              loading={isSubmitting}
              disabled={isSubmitting}
            >
              Simpan &amp; Terbitkan
            </Button>
          </>
        }
      >
        <form id="teacher-material-form" onSubmit={handleSaveMaterial} className="form">
          <div className="field field-full">
            <label className="label required" htmlFor="teacher-mat-title">
              Judul Materi
            </label>
            <input
              id="teacher-mat-title"
              type="text"
              placeholder="Contoh: Bab 2 - Sistem Peredaran Darah Manusia"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="input"
              required
            />
          </div>

          <div className="field">
            <label className="label" htmlFor="teacher-mat-subject">
              Mata Pelajaran
            </label>
            <select
              id="teacher-mat-subject"
              value={subject}
              onChange={(e) => {
                setSubject(e.target.value);
                const matched = subjects.find((s) => s.name === e.target.value);
                setSubjectCode(matched?.code || 'MAPEL');
              }}
              className="select"
            >
              {subjects.map((s) => (
                <option key={s.id || s.code} value={s.name}>
                  {s.name} ({s.code})
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label className="label" htmlFor="teacher-mat-class">
              Rombongan Belajar (Kelas)
            </label>
            <select
              id="teacher-mat-class"
              value={className}
              onChange={(e) => setClassName(e.target.value)}
              className="select"
            >
              <option value="Semua">Semua Kelas</option>
              {classes.map((cls) => (
                <option key={cls.id || cls.name} value={cls.name}>
                  Kelas {cls.name}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label className="label" htmlFor="teacher-mat-type">
              Tipe Berkas / Format
            </label>
            <select
              id="teacher-mat-type"
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="select"
            >
              <option value="PDF">Dokumen Modul (PDF)</option>
              <option value="VIDEO">Video Pembelajaran (YouTube/Link)</option>
              <option value="SLIDE">Slide Presentasi (PPTX)</option>
            </select>
          </div>

          <div className="field">
            <label className="label" htmlFor="teacher-mat-url">
              Tautan Berkas / Video
            </label>
            <input
              id="teacher-mat-url"
              type="text"
              placeholder="https://... atau /docs/modul.pdf"
              value={fileUrl}
              onChange={(e) => setFileUrl(e.target.value)}
              className="input"
            />
          </div>

          <div className="field field-full">
            <label className="label" htmlFor="teacher-mat-desc">
              Deskripsi &amp; Instruksi Siswa
            </label>
            <textarea
              id="teacher-mat-desc"
              rows={3}
              placeholder="Jelaskan ringkasan materi atau arahan belajar siswa..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="textarea"
            />
          </div>

        </form>
      </Modal>

      {/* Confirmation Modal */}
      <ConfirmModal
        {...confirmModal}
        onCancel={() => setConfirmModal((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
}
