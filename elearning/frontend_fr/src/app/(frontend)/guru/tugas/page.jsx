'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  CheckCircle,
  ClipboardText,
  Clock,
  CloudArrowUp,
  DownloadSimple,
  FileText,
  Paperclip,
  Plus,
  Trash,
  UsersThree,
  X,
} from '@phosphor-icons/react';
import Input from '@/components/Input';
import Modal from '@/components/Modal';
import ConfirmModal from '@/components/ConfirmModal';
import { Badge, Button, PageHeader, Panel, StatCard, Tile } from '@/components/ui';
import { useRevealOnScroll } from '@/components/MotionPrimitives';
import { elearningApi } from '@/lib/elearningApi';
import { tokenStorage } from '@/lib/common/tokenStorage';

export default function TeacherAssignmentsManagementPage() {
  const { ref: revealRef, visible } = useRevealOnScroll(0);
  const [user, setUser] = useState(null);
  const [assignments, setAssignments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [activeGradingAssignment, setActiveGradingAssignment] = useState(null);
  const [subjects, setSubjects] = useState([]);
  const [classes, setClasses] = useState([]);

  const [editingAssignmentId, setEditingAssignmentId] = useState(null);
  const [confirmModal, setConfirmModal] = useState({
    isOpen: false,
    title: '',
    message: '',
    confirmText: 'Konfirmasi',
    isDanger: true,
    onConfirm: () => {},
  });

  // Form State Create Assignment
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [subjectCode, setSubjectCode] = useState('');
  const [className, setClassName] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [maxScore, setMaxScore] = useState(100);
  const [description, setDescription] = useState('');
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [attachmentSize, setAttachmentSize] = useState('');
  const [externalLink, setExternalLink] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Grading State
  const [submissionsList, setSubmissionsList] = useState([]);
  const [selectedSub, setSelectedSub] = useState(null);
  const [gradeScore, setGradeScore] = useState('');
  const [gradeFeedback, setGradeFeedback] = useState('');

  useEffect(() => {
    setUser(tokenStorage.getUser());
    loadInitialData();
  }, []);

  const loadInitialData = async () => {
    setLoading(true);
    try {
      const currentUser = tokenStorage.getUser();
      const [assData, teacherScope] = await Promise.all([
        elearningApi.getAssignments(),
        elearningApi.getTeacherScope(currentUser),
      ]);
      setAssignments(assData || []);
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

  const loadAssignments = async () => {
    try {
      const data = await elearningApi.getAssignments();
      setAssignments(data || []);
    } catch (e) {
      console.error(e);
    }
  };

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 15 * 1024 * 1024) {
      alert('Ukuran berkas melebihi batas maksimal 15MB!');
      return;
    }

    setAttachmentName(file.name);
    setAttachmentSize((file.size / 1024).toFixed(1) + ' KB');

    const reader = new FileReader();
    reader.onload = (event) => {
      setAttachmentUrl(event.target.result);
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveFile = () => {
    setAttachmentUrl('');
    setAttachmentName('');
    setAttachmentSize('');
  };

  const handleOpenCreateModal = () => {
    const defaultSubj = subjects[0] || { name: '', code: '' };
    setEditingAssignmentId(null);
    setTitle('');
    setSubject(defaultSubj.name || '');
    setSubjectCode(defaultSubj.code || '');
    setClassName(classes[0]?.name || '');
    setDueDate(new Date(Date.now() + 1000 * 60 * 60 * 24 * 5).toISOString().slice(0, 16));
    setMaxScore(100);
    setDescription('');
    setAttachmentUrl('');
    setAttachmentName('');
    setAttachmentSize('');
    setExternalLink('');
    setIsCreateModalOpen(true);
  };

  const handleOpenEditModal = (item) => {
    setEditingAssignmentId(item.id);
    setTitle(item.title || '');
    setSubject(item.subject || subjects[0]?.name || '');
    setSubjectCode(item.subjectCode || subjects[0]?.code || 'MAPEL');
    setClassName(item.className || classes[0]?.name || '');
    let formattedDue = '';
    if (item.dueDate) {
      try {
        formattedDue = new Date(item.dueDate).toISOString().slice(0, 16);
      } catch {
        formattedDue = '';
      }
    }
    setDueDate(formattedDue || new Date(Date.now() + 1000 * 60 * 60 * 24 * 5).toISOString().slice(0, 16));
    setMaxScore(item.maxScore || 100);
    setDescription(item.description || '');
    setAttachmentUrl(item.attachmentUrl || '');
    setAttachmentName(item.attachmentName || '');
    setAttachmentSize(item.attachmentSize || '');
    setExternalLink(item.attachmentUrl && item.attachmentUrl.startsWith('http') ? item.attachmentUrl : '');
    setIsCreateModalOpen(true);
  };

  const handleSaveAssignment = async (e) => {
    e.preventDefault();
    if (!title.trim()) {
      alert('Judul tugas wajib diisi!');
      return;
    }
    if (!subject) {
      alert('Mata pelajaran wajib dipilih!');
      return;
    }

    setIsSubmitting(true);
    try {
      const finalAttachmentUrl = attachmentUrl || externalLink.trim() || null;
      const payload = {
        title: title.trim(),
        subject,
        subjectCode,
        className,
        teacherId: user?.id || null,
        teacherName: user?.fullName || user?.full_name || 'Bapak/Ibu Guru',
        dueDate: dueDate ? new Date(dueDate).toISOString() : new Date().toISOString(),
        maxScore: Number(maxScore) || 100,
        description: description.trim(),
        attachmentUrl: finalAttachmentUrl,
        attachmentName: attachmentName || (externalLink ? 'Tautan Tambahan' : null),
        attachmentSize: attachmentSize || null,
        totalStudents: 32,
      };

      if (editingAssignmentId) {
        await elearningApi.updateAssignment(editingAssignmentId, payload);
      } else {
        await elearningApi.createAssignment(payload);
      }

      setIsCreateModalOpen(false);
      setEditingAssignmentId(null);
      loadAssignments();
    } catch (err) {
      alert('Gagal menyimpan tugas: ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleStatus = async (item) => {
    try {
      const nextStatus = item.status === 'COMPLETED' ? 'ACTIVE' : 'COMPLETED';
      await elearningApi.updateAssignment(item.id, { status: nextStatus });
      loadAssignments();
    } catch (e) {
      alert('Gagal mengubah status tugas: ' + e.message);
    }
  };

  const handleDeleteAssignment = (item) => {
    setConfirmModal({
      isOpen: true,
      title: 'Hapus Tugas',
      message: `Apakah Anda yakin ingin menghapus tugas "${item.title}"? Seluruh pengumpulan jawaban siswa untuk tugas ini juga akan terhapus.`,
      confirmText: 'Ya, Hapus Tugas',
      isDanger: true,
      onConfirm: async () => {
        try {
          await elearningApi.deleteAssignment(item.id);
          setConfirmModal((prev) => ({ ...prev, isOpen: false }));
          setAssignments((prev) => prev.filter((a) => a.id !== item.id));
          await loadAssignments();
        } catch (e) {
          alert('Gagal menghapus tugas: ' + e.message);
        }
      },
    });
  };

  const formatDueDateSafe = (dStr) => {
    if (!dStr) return '-';
    const d = new Date(dStr);
    return isNaN(d.getTime())
      ? '-'
      : d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + ' WIB';
  };

  const handleOpenGrading = async (assignment) => {
    setActiveGradingAssignment(assignment);
    try {
      const list = await elearningApi.getSubmissions(assignment.id);
      setSubmissionsList(Array.isArray(list) ? list : []);
    } catch {
      setSubmissionsList([]);
    }
  };

  const handleSaveGrade = async (e) => {
    e.preventDefault();
    if (!selectedSub) return;

    const scoreNum = Number(gradeScore) || 0;
    await elearningApi.gradeSubmission(selectedSub.id, scoreNum, gradeFeedback);

    const updated = submissionsList.map((s) => {
      if (s.id === selectedSub.id) {
        return {
          ...s,
          score: scoreNum,
          feedback: gradeFeedback,
          status: 'GRADED',
        };
      }
      return s;
    });

    setSubmissionsList(updated);
    setSelectedSub(null);
    alert('Nilai dan umpan balik berhasil disimpan!');
  };

  const assignmentStats = useMemo(() => {
    const list = Array.isArray(assignments) ? assignments : [];
    return {
      total: list.length,
      active: list.filter((a) => a.status !== 'COMPLETED').length,
      completed: list.filter((a) => a.status === 'COMPLETED').length,
      submissions: list.reduce((sum, a) => sum + (Number(a.submittedCount) || 0), 0),
    };
  }, [assignments]);

  return (
    <div ref={revealRef} className="page">
      {/* Header */}
      <PageHeader
        category="guru"
        badge="Penugasan Guru"
        metaBadges={[{ label: `${assignmentStats.total} Penugasan`, tone: 'info' }]}
        title="Bank Tugas & Penilaian Siswa"
        keyword="Penilaian Siswa"
        subtitle="Buat tugas terstruktur, tentukan tenggat waktu, dan berikan nilai serta umpan balik bagi siswa."
        actions={
          <Button
            variant="primary"
            size="md"
            onClick={handleOpenCreateModal}
            className="w-full sm:w-auto"
            startIcon={<Plus size={16} weight="duotone" aria-hidden="true" />}
          >
            Buat Tugas Baru
          </Button>
        }
      />

      {/* Ringkasan Statistik Penugasan */}
      <section className="stats-grid" aria-label="Ringkasan Penugasan">
        <StatCard
          label="Total Penugasan"
          value={assignmentStats.total}
          hint="Seluruh tugas dibuat"
          tone="primary"
          loading={loading}
          icon={<ClipboardText size={24} weight="duotone" aria-hidden="true" />}
        />
        <StatCard
          label="Tugas Aktif"
          value={assignmentStats.active}
          hint="Masih menerima jawaban"
          tone="info"
          loading={loading}
          icon={<Clock size={24} weight="duotone" aria-hidden="true" />}
        />
        <StatCard
          label="Tugas Selesai"
          value={assignmentStats.completed}
          hint="Penugasan ditutup"
          tone="success"
          loading={loading}
          icon={<CheckCircle size={24} weight="duotone" aria-hidden="true" />}
        />
        <StatCard
          label="Total Pengumpulan"
          value={assignmentStats.submissions}
          hint="Lembar kerja masuk"
          tone="warning"
          loading={loading}
          icon={<UsersThree size={24} weight="duotone" aria-hidden="true" />}
        />
      </section>

      {/* MOBILE & TABLET VIEW (< lg): Responsive Cards */}
      <Panel
        title="Daftar Penugasan Kelas"
        subtitle="Pantau progres pengumpulan dan kelola penilaian tugas siswa."
        icon={<ClipboardText size={20} weight="duotone" aria-hidden="true" />}
        badges={<Badge tone="info">{assignmentStats.total} Tugas</Badge>}
        className="lg:hidden"
      >
        {loading ? (
          <div className="list">
            {[1, 2, 3].map((i) => (
              <div key={i} className="skeleton h-32" />
            ))}
          </div>
        ) : assignments.length === 0 ? (
          <div className="kv-panel items-center text-center py-8 space-y-2">
            <ClipboardText size={32} weight="duotone" aria-hidden="true" />
            <p className="list-title m-0">Belum ada penugasan yang dibuat.</p>
            <Button
              variant="primary"
              size="sm"
              onClick={handleOpenCreateModal}
              startIcon={<Plus size={16} weight="duotone" aria-hidden="true" />}
            >
              Buat Tugas Baru
            </Button>
          </div>
        ) : (
          <div className="list gap-3">
            {assignments.map((item, idx) => (
              <Tile
                key={item.id}
                tone={item.status === 'COMPLETED' ? 'success' : 'primary'}
                className={`flex flex-col gap-3 reveal ${visible ? 'is-visible' : ''} reveal-d${idx % 12}`}
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="actions">
                    <Badge tone="info">{item.subject || 'Mata Pelajaran'}</Badge>
                    <span className="list-meta">
                      {item.className ? `Kelas ${item.className}` : 'Semua Kelas'}
                    </span>
                  </div>
                  <Badge tone={item.status === 'COMPLETED' ? 'primary' : 'success'}>
                    {item.status === 'COMPLETED' ? 'Selesai' : 'Aktif'}
                  </Badge>
                </div>

                <div className="flex flex-col gap-1 min-w-0">
                  <div className="list-title">{item.title}</div>
                  {item.description && (
                    <p className="list-meta line-clamp-2 m-0">{item.description}</p>
                  )}
                  {item.attachmentName && (
                    <Badge tone="primary" className="self-start mt-1">
                      <Paperclip size={12} weight="duotone" aria-hidden="true" />
                      <span>{item.attachmentName}</span>
                    </Badge>
                  )}
                </div>

                <div className="kv-panel">
                  <div className="kv-row flex-wrap">
                    <div className="flex items-center gap-2 list-meta">
                      <Clock size={14} weight="duotone" aria-hidden="true" />
                      <span>{formatDueDateSafe(item.dueDate)}</span>
                    </div>
                    <Badge tone="primary">
                      {item.submittedCount || 0} / {item.totalStudents || 32} Siswa
                    </Badge>
                  </div>
                </div>

                <div className="actions pt-1">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleOpenGrading(item)}
                    className="flex-1"
                  >
                    Periksa &amp; Nilai
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleOpenEditModal(item)}
                  >
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleToggleStatus(item)}
                  >
                    {item.status === 'COMPLETED' ? 'Buka' : 'Tutup'}
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => handleDeleteAssignment(item)}
                  >
                    Hapus
                  </Button>
                </div>
              </Tile>
            ))}
          </div>
        )}
      </Panel>

      {/* DESKTOP VIEW (>= lg): Assignment Table */}
      <div className="hidden lg:block table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Judul Penugasan</th>
              <th>Mapel</th>
              <th>Kelas</th>
              <th>Tenggat Waktu</th>
              <th className="text-center">Progres Pengumpulan</th>
              <th>Status</th>
              <th className="text-right">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={7} className="text-center py-8">
                  <div className="actions justify-center">
                    <span className="spinner" aria-hidden="true" />
                    <span className="list-meta">Memuat daftar tugas...</span>
                  </div>
                </td>
              </tr>
            ) : assignments.length === 0 ? (
              <tr>
                <td colSpan={7}>
                  <div className="kv-panel items-center text-center py-8 space-y-2">
                    <ClipboardText size={32} weight="duotone" aria-hidden="true" />
                    <p className="list-title m-0">Belum ada penugasan yang dibuat.</p>
                  </div>
                </td>
              </tr>
            ) : (
              assignments.map((item) => (
                <tr key={item.id} className="is-hover">
                  <td>
                    <div className="flex flex-col gap-1 max-w-xs">
                      <span className="list-title truncate">{item.title}</span>
                      {item.description && (
                        <span className="list-meta truncate">{item.description}</span>
                      )}
                      {item.attachmentName && (
                        <Badge tone="primary" className="self-start">
                          <Paperclip size={12} weight="duotone" aria-hidden="true" />
                          <span>{item.attachmentName}</span>
                        </Badge>
                      )}
                    </div>
                  </td>
                  <td className="whitespace-nowrap">
                    <Badge tone="info">{item.subject || 'Mata Pelajaran'}</Badge>
                  </td>
                  <td className="whitespace-nowrap">
                    {item.className ? `Kelas ${item.className}` : 'Semua Kelas'}
                  </td>
                  <td className="whitespace-nowrap">
                    <span className="list-meta">{formatDueDateSafe(item.dueDate)}</span>
                  </td>
                  <td className="text-center whitespace-nowrap">
                    <Badge tone="primary">
                      {item.submittedCount || 0} / {item.totalStudents || 32} Siswa
                    </Badge>
                  </td>
                  <td className="whitespace-nowrap">
                    <Badge tone={item.status === 'COMPLETED' ? 'primary' : 'success'}>
                      {item.status === 'COMPLETED' ? 'Selesai' : 'Aktif'}
                    </Badge>
                  </td>
                  <td className="text-right whitespace-nowrap">
                    <div className="actions justify-end">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleOpenGrading(item)}
                        title="Periksa dan beri nilai lembar kerja siswa"
                      >
                        Periksa &amp; Nilai
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleOpenEditModal(item)}
                        title="Edit rincian tugas"
                      >
                        Edit
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleToggleStatus(item)}
                        title={item.status === 'COMPLETED' ? 'Buka kembali pengumpulan tugas' : 'Tutup pengumpulan tugas'}
                      >
                        {item.status === 'COMPLETED' ? 'Buka' : 'Tutup'}
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => handleDeleteAssignment(item)}
                        title="Hapus tugas ini"
                      >
                        Hapus
                      </Button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Modal Create/Edit Assignment */}
      <Modal
        isOpen={isCreateModalOpen}
        onClose={() => !isSubmitting && setIsCreateModalOpen(false)}
        title={editingAssignmentId ? 'Edit Penugasan' : 'Buat Penugasan Baru'}
        size="lg"
        footerActions={
          <>
            <Button
              type="button"
              variant="secondary"
              size="md"
              className="w-full sm:w-auto"
              disabled={isSubmitting}
              onClick={() => setIsCreateModalOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="assignment-form"
              variant="primary"
              size="md"
              className="w-full sm:w-auto"
              loading={isSubmitting}
              disabled={isSubmitting || subjects.length === 0}
            >
              {editingAssignmentId ? 'Simpan Perubahan' : 'Simpan & Terbitkan Tugas'}
            </Button>
          </>
        }
      >
        <form id="assignment-form" onSubmit={handleSaveAssignment} className="form">
          <div className="field-full">
            <Input
              label="Judul Penugasan"
              id="assignment-title"
              type="text"
              placeholder="Contoh: Latihan Soal Persamaan Linear Satu Variabel"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="assignment-subject" className="label required">
              Mata Pelajaran
            </label>
            {subjects.length === 0 ? (
              <div className="alert alert-warning">
                Akun Anda belum memiliki mata pelajaran pengampu yang diatur oleh Administrator di SSO / e-Rapor.
              </div>
            ) : (
              <select
                id="assignment-subject"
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
            )}
          </div>

          <div className="field">
            <label htmlFor="assignment-class" className="label">
              Kelas / Rombel
            </label>
            <select
              id="assignment-class"
              value={className}
              onChange={(e) => setClassName(e.target.value)}
              disabled={subjects.length === 0}
              className="select"
            >
              {classes.map((cls) => (
                <option key={cls.id || cls.name} value={cls.name}>
                  Kelas {cls.name}
                </option>
              ))}
            </select>
          </div>

          <Input
            label="Tenggat Waktu"
            id="assignment-due-date"
            type="datetime-local"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            required
          />

          <Input
            label="Nilai Maksimal"
            id="assignment-max-score"
            type="number"
            value={maxScore}
            onChange={(e) => setMaxScore(e.target.value)}
            required
          />

          <div className="field field-full">
            <label htmlFor="assignment-description" className="label">
              Instruksi Pengerjaan
            </label>
            <textarea
              id="assignment-description"
              rows={3}
              placeholder="Jelaskan petunjuk pengerjaan dan format berkas yang diminta..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="textarea"
            />
          </div>

          {/* Upload Berkas / Lembar Kerja Guru */}
          <div className="field field-full">
            <Tile tone="primary" className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="label flex items-center gap-2">
                  <FileText size={16} weight="duotone" aria-hidden="true" />
                  <span>Upload Berkas / Lembar Kerja (LKPD / PDF / Dokumen)</span>
                </span>
                <span className="hint">Maks. 15MB</span>
              </div>

              {attachmentUrl ? (
                <div className="kv-panel flex-row items-center justify-between flex-wrap">
                  <div className="flex items-center gap-3 min-w-0">
                    <FileText size={20} weight="duotone" aria-hidden="true" />
                    <div className="min-w-0">
                      <div className="list-title truncate">
                        {attachmentName || 'Berkas Terlampir'}
                      </div>
                      <div className="list-meta">
                        {attachmentSize || 'Siap diunduh siswa'}
                      </div>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    onClick={handleRemoveFile}
                    startIcon={<Trash size={14} weight="duotone" aria-hidden="true" />}
                  >
                    Hapus Berkas
                  </Button>
                </div>
              ) : (
                <label className="dropzone">
                  <CloudArrowUp size={24} weight="duotone" aria-hidden="true" />
                  <span className="list-title">
                    Klik untuk pilih berkas dari komputer / HP
                  </span>
                  <span className="hint">
                    Mendukung PDF, Word (DOC/DOCX), Excel, PPT, Gambar, atau ZIP
                  </span>
                  <input
                    type="file"
                    onChange={handleFileUpload}
                    accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.png,.jpg,.jpeg,.zip"
                    className="hidden"
                  />
                </label>
              )}

              <Input
                label="Atau cantumkan tautan eksternal (Google Drive / Canva / YouTube)"
                id="assignment-external-link"
                type="url"
                placeholder="https://drive.google.com/file/d/... atau https://canva.com/..."
                value={externalLink}
                onChange={(e) => setExternalLink(e.target.value)}
              />
            </Tile>
          </div>
        </form>
      </Modal>

      {/* Modal Grading & Submissions */}
      <Modal
        isOpen={Boolean(activeGradingAssignment)}
        onClose={() => {
          setActiveGradingAssignment(null);
          setSelectedSub(null);
        }}
        title="Pemeriksaan & Penilaian Tugas Siswa"
        subtitle={
          activeGradingAssignment
            ? `${activeGradingAssignment.title} (${activeGradingAssignment.subject || activeGradingAssignment.subjectName || 'Mata Pelajaran'}) - Kelas ${activeGradingAssignment.className || '-'}`
            : ''
        }
        size="lg"
        footerActions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setActiveGradingAssignment(null);
              setSelectedSub(null);
            }}
          >
            Tutup
          </Button>
        }
      >
        <div className="flex flex-col gap-4">
          <div className="overflow-x-auto border border-[var(--border)] rounded-[var(--radius-card)]">
            <table className="table">
              <thead>
                <tr>
                  <th>Nama Siswa</th>
                  <th>Waktu Kumpul</th>
                  <th>Jawaban / Berkas</th>
                  <th className="text-center">Nilai</th>
                  <th className="text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {submissionsList.length === 0 ? (
                  <tr>
                    <td colSpan={5}>
                      <div className="kv-panel items-center text-center py-8 space-y-1">
                        <div className="list-title">Belum Ada Pengumpulan Tugas</div>
                        <p className="list-meta mt-1 m-0">
                          Siswa di Kelas {activeGradingAssignment?.className || ''} belum ada yang mengumpulkan lembar jawaban untuk tugas ini.
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  submissionsList.map((sub) => (
                    <tr key={sub.id} className="is-hover">
                      <td>
                        <div className="list-title">{sub.studentName}</div>
                        {sub.nisn && <div className="list-meta">NISN: {sub.nisn}</div>}
                      </td>
                      <td className="whitespace-nowrap">
                        <span className="list-meta">
                          {sub.submittedAt
                            ? `${new Date(sub.submittedAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB`
                            : '-'}
                        </span>
                      </td>
                      <td>
                        <p className="list-meta line-clamp-2 m-0">{sub.notes || '-'}</p>
                        {sub.fileUrl && (
                          <Button
                            variant="ghost"
                            size="sm"
                            href={sub.fileUrl}
                            external
                            download={sub.fileName || 'berkas-tugas-siswa'}
                            className="mt-1"
                            startIcon={<DownloadSimple size={14} weight="duotone" aria-hidden="true" />}
                          >
                            {sub.fileName || 'Unduh / Lihat Berkas Siswa'}
                          </Button>
                        )}
                      </td>
                      <td className="text-center whitespace-nowrap">
                        {sub.score !== null && sub.score !== undefined ? (
                          <Badge tone="success">{sub.score} Poin</Badge>
                        ) : (
                          <Badge tone="warning">Belum Dinilai</Badge>
                        )}
                      </td>
                      <td className="text-right whitespace-nowrap">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            setSelectedSub(sub);
                            setGradeScore(sub.score ?? '');
                            setGradeFeedback(sub.feedback || '');
                          }}
                        >
                          Beri Nilai
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Sub-form input nilai */}
          {selectedSub && (
            <form onSubmit={handleSaveGrade}>
              <Tile tone="info" className="flex flex-col gap-4">
                <div className="card-head">
                  <h4 className="card-title">
                    Formulir Penilaian: {selectedSub.studentName}
                  </h4>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedSub(null)}
                    aria-label="Tutup formulir penilaian"
                    className="btn-icon"
                  >
                    <X size={16} weight="bold" aria-hidden="true" />
                  </Button>
                </div>

                <div className="form">
                  <Input
                    label="Skor / Nilai (0-100)"
                    id="grade-score"
                    type="number"
                    min="0"
                    max="100"
                    placeholder="Contoh: 85"
                    value={gradeScore}
                    onChange={(e) => setGradeScore(e.target.value)}
                    required
                  />
                  <Input
                    label="Umpan Balik Guru (Feedback)"
                    id="grade-feedback"
                    type="text"
                    placeholder="Bagus sekali, perbaiki penjelasan langkah 2..."
                    value={gradeFeedback}
                    onChange={(e) => setGradeFeedback(e.target.value)}
                  />
                </div>

                <div className="actions justify-end">
                  <Button type="submit" variant="primary" size="md" className="w-full sm:w-auto">
                    Simpan Nilai Siswa
                  </Button>
                </div>
              </Tile>
            </form>
          )}
        </div>
      </Modal>

      {/* Confirmation Modal */}
      <ConfirmModal
        {...confirmModal}
        onCancel={() => setConfirmModal((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
}
