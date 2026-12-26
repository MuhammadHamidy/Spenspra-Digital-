'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  CheckCircle,
  ClipboardText,
  ClockCountdown,
  CloudArrowUp,
  DownloadSimple,
  FileText,
  ListBullets,
  Paperclip,
  Trash,
  UploadSimple,
  Warning,
} from '@phosphor-icons/react';
import Modal from '@/components/Modal';
import Input from '@/components/Input';
import { Badge, Button, PageHeader, Panel, StatCard, Tile } from '@/components/ui';
import { useRevealOnScroll } from '@/components/MotionPrimitives';
import { elearningApi } from '@/lib/elearningApi';
import { tokenStorage } from '@/lib/common/tokenStorage';

export default function StudentAssignmentsPage() {
  const { ref: listRevealRef, visible: listVisible } = useRevealOnScroll(0);
  const [user, setUser] = useState(null);
  const [assignments, setAssignments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('ALL'); // 'ALL' | 'ACTIVE' | 'SUBMITTED'
  const [selectedAssignment, setSelectedAssignment] = useState(null);

  // Submission Form State
  const [submissionNotes, setSubmissionNotes] = useState('');
  const [submissionFile, setSubmissionFile] = useState('');
  const [submissionFileName, setSubmissionFileName] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');

  useEffect(() => {
    const currentUser = tokenStorage.getUser();
    setUser(currentUser);
    loadAssignments();
  }, []);

  const loadAssignments = async () => {
    setLoading(true);
    try {
      const data = await elearningApi.getAssignments();
      setAssignments(data || []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const filteredAssignments = useMemo(() => {
    return assignments.filter((item) => {
      if (activeTab === 'ACTIVE') return item.status === 'ACTIVE';
      if (activeTab === 'SUBMITTED') return item.status === 'COMPLETED' || item.submittedCount > 0;
      return true;
    });
  }, [assignments, activeTab]);

  const assignmentStats = useMemo(() => {
    const activeCount = assignments.filter((item) => item.status === 'ACTIVE').length;
    const submittedCount = assignments.filter(
      (item) => item.status === 'COMPLETED' || item.submittedCount > 0
    ).length;
    const dueSoonCount = assignments.filter(
      (item) =>
        item.status !== 'COMPLETED' &&
        item.dueDate &&
        new Date(item.dueDate) - new Date() < 1000 * 60 * 60 * 48
    ).length;
    return {
      total: assignments.length,
      activeCount,
      submittedCount,
      dueSoonCount,
    };
  }, [assignments]);

  const handleOpenSubmitModal = (item) => {
    setSelectedAssignment(item);
    setSubmissionNotes('');
    setSubmissionFile('');
    setSubmissionFileName('');
    setSuccessMessage('');
  };

  const handleStudentFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      alert('Ukuran berkas melebihi batas maksimal 15MB!');
      return;
    }
    setSubmissionFileName(file.name);
    const reader = new FileReader();
    reader.onload = (event) => {
      setSubmissionFile(event.target.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!submissionNotes.trim() && !submissionFile.trim()) {
      alert('Harap isi catatan pengerjaan atau unggah berkas tugas Anda!');
      return;
    }

    setIsSubmitting(true);
    try {
      await elearningApi.submitAssignment(selectedAssignment.id, {
        studentId: user?.id || user?.person_id || 'std-spenspra',
        studentName: user?.fullName || user?.full_name || 'Siswa Spenspra',
        nisn: user?.nisn || user?.username || '',
        notes: submissionNotes,
        fileUrl: submissionFile,
        fileName: submissionFileName || 'Berkas Jawaban',
      });
      setSuccessMessage('Tugas berhasil dikumpulkan ke guru pengampu!');
      setTimeout(() => {
        setSelectedAssignment(null);
        loadAssignments();
      }, 1500);
    } catch (err) {
      alert('Gagal mengumpulkan tugas: ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div ref={listRevealRef} className="page">
      {/* Header */}
      <PageHeader
        badge="Penugasan Kelas"
        category="elearning"
        metaBadges={[{ label: 'Tugas Mandiri', tone: 'info' }]}
        title="Tugas Mandiri & Penugasan"
        keyword="Penugasan"
        subtitle="Periksa tenggat waktu tugas kelas, unduh lembar kerja, dan kumpulkan hasil pengerjaan tepat waktu."
      />

      {/* Ringkasan Statistik Tugas */}
      <section className="stats-grid" aria-label="Ringkasan Tugas">
        <StatCard
          label="Total Tugas"
          value={assignmentStats.total}
          hint="Seluruh penugasan kelas"
          tone="primary"
          loading={loading}
          icon={<ClipboardText size={24} weight="duotone" aria-hidden="true" />}
        />
        <StatCard
          label="Perlu Dikerjakan"
          value={assignmentStats.activeCount}
          hint="Tugas berstatus aktif"
          tone="info"
          loading={loading}
          icon={<ClockCountdown size={24} weight="duotone" aria-hidden="true" />}
        />
        <StatCard
          label="Sudah Dikumpulkan"
          value={assignmentStats.submittedCount}
          hint="Terkirim ke guru"
          tone="success"
          loading={loading}
          icon={<CheckCircle size={24} weight="duotone" aria-hidden="true" />}
        />
        <StatCard
          label="Segera Tenggat"
          value={assignmentStats.dueSoonCount}
          hint="Batas waktu kurang dari 48 jam"
          tone="warning"
          loading={loading}
          icon={<Warning size={24} weight="duotone" aria-hidden="true" />}
        />
      </section>

      {/* Daftar Tugas dalam Panel Lapisan 1 */}
      <Panel
        title="Daftar Tugas Kelas"
        subtitle="Pilih kategori status untuk menyaring daftar penugasan yang perlu diselesaikan."
        icon={<ClipboardText size={20} weight="duotone" aria-hidden="true" />}
        badges={<Badge tone="info">{filteredAssignments.length} Tugas</Badge>}
      >
        {/* Filter Tabs */}
        <div className="tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'ALL'}
            onClick={() => setActiveTab('ALL')}
            className={`tab ${activeTab === 'ALL' ? 'is-active' : ''}`}
          >
            <ListBullets size={16} weight="duotone" aria-hidden="true" />
            <span>Semua Tugas ({assignments.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'ACTIVE'}
            onClick={() => setActiveTab('ACTIVE')}
            className={`tab ${activeTab === 'ACTIVE' ? 'is-active' : ''}`}
          >
            <ClockCountdown size={16} weight="duotone" aria-hidden="true" />
            <span>Perlu Dikerjakan</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'SUBMITTED'}
            onClick={() => setActiveTab('SUBMITTED')}
            className={`tab ${activeTab === 'SUBMITTED' ? 'is-active' : ''}`}
          >
            <CheckCircle size={16} weight="duotone" aria-hidden="true" />
            <span>Sudah Dikumpulkan</span>
          </button>
        </div>

        {/* Assignment List */}
        {loading ? (
          <div className="list">
            {[1, 2, 3].map((i) => (
              <div key={i} className="skeleton h-28" />
            ))}
          </div>
        ) : filteredAssignments.length === 0 ? (
          <div className="kv-panel items-center text-center py-8 space-y-1">
            <p className="list-title m-0">Tidak ada tugas pada kategori ini</p>
            <p className="list-meta m-0">
              Semua tugas telah diselesaikan atau belum ada tugas baru dari guru.
            </p>
          </div>
        ) : (
          <div className="list gap-3">
            {filteredAssignments.map((item, idx) => {
              const isDueSoon = new Date(item.dueDate) - new Date() < 1000 * 60 * 60 * 48; // Kurang dari 2 hari
              const isCompleted = item.status === 'COMPLETED';
              const tileTone = isCompleted ? 'success' : isDueSoon ? 'warning' : 'info';

              return (
                <Tile
                  key={item.id}
                  tone={tileTone}
                  className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 reveal ${listVisible ? 'is-visible' : ''} reveal-d${idx % 12}`}
                >
                  <div className="space-y-2 flex-1 min-w-0">
                    <div className="actions">
                      <Badge tone="info">
                        {item.subject} ({item.subjectCode})
                      </Badge>
                      <Badge tone="primary">
                        Kelas {item.className}
                      </Badge>
                      <Badge tone={isCompleted ? 'success' : 'primary'}>
                        {isCompleted ? 'Selesai' : 'Aktif'}
                      </Badge>
                      {isDueSoon && !isCompleted && (
                        <Badge tone="warning">Segera Tenggat</Badge>
                      )}
                    </div>

                    <h3 className="card-title m-0 truncate">{item.title}</h3>

                    <p className="list-meta line-clamp-2">{item.description}</p>

                    <div className="actions">
                      <span className="list-meta">Oleh: {item.teacherName}</span>
                      <span className="list-meta">
                        Tenggat:{' '}
                        {new Date(item.dueDate).toLocaleString('id-ID', {
                          day: 'numeric',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        WIB
                      </span>
                      <span className="list-meta">Nilai Maks: {item.maxScore} Poin</span>
                    </div>
                  </div>

                  <div className="actions shrink-0">
                    {item.attachmentUrl && (
                      <Button
                        variant="tone"
                        tone="info"
                        size="sm"
                        href={item.attachmentUrl}
                        external
                        download={item.attachmentName || 'lembar-kerja'}
                        startIcon={<DownloadSimple size={16} weight="duotone" aria-hidden="true" />}
                      >
                        {item.attachmentName ? `Unduh: ${item.attachmentName}` : 'Lembar Kerja'}
                      </Button>
                    )}

                    <Button
                      variant="tone"
                      tone={isCompleted ? 'success' : 'primary'}
                      size="sm"
                      onClick={() => handleOpenSubmitModal(item)}
                      startIcon={<UploadSimple size={16} weight="duotone" aria-hidden="true" />}
                    >
                      Kumpulkan Tugas
                    </Button>
                  </div>
                </Tile>
              );
            })}
          </div>
        )}
      </Panel>

      {/* Submission Modal */}
      <Modal
        isOpen={Boolean(selectedAssignment)}
        onClose={() => !isSubmitting && setSelectedAssignment(null)}
        title="Pengumpulan Lembar Tugas"
        subtitle={
          selectedAssignment
            ? `${selectedAssignment.title} (${selectedAssignment.subject || selectedAssignment.subjectName || 'Mata Pelajaran'})`
            : ''
        }
        size="md"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {successMessage && (
            <div className="alert alert-success items-center">
              <CheckCircle size={18} weight="duotone" aria-hidden="true" />
              <span>{successMessage}</span>
            </div>
          )}

          <div className="field">
            <label htmlFor="submission-notes" className="label">
              Catatan / Jawaban Teks Singkat
            </label>
            <textarea
              id="submission-notes"
              rows={3}
              placeholder="Tuliskan jawaban atau catatan untuk guru mengenai pengerjaan tugas Anda di sini..."
              value={submissionNotes}
              onChange={(e) => setSubmissionNotes(e.target.value)}
              className="textarea"
            />
          </div>

          <Tile tone="info" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="label flex items-center gap-1.5">
                <Paperclip size={16} weight="duotone" aria-hidden="true" />
                <span>Upload Berkas Jawaban / Foto Catatan</span>
              </span>
              <span className="hint">Maks. 15MB</span>
            </div>

            {submissionFileName ? (
              <div className="kv-panel flex-row items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="tile__icon" aria-hidden="true">
                    <FileText size={20} weight="duotone" />
                  </span>
                  <div className="min-w-0">
                    <p className="list-title truncate">{submissionFileName}</p>
                    <p className="list-meta">Siap dikirim</p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    if (window.confirm('Hapus lampiran berkas ini?')) {
                      setSubmissionFile('');
                      setSubmissionFileName('');
                    }
                  }}
                  startIcon={<Trash size={14} weight="duotone" aria-hidden="true" />}
                >
                  Hapus
                </Button>
              </div>
            ) : (
              <label className="dropzone">
                <CloudArrowUp size={24} weight="duotone" aria-hidden="true" />
                <span className="list-title">Pilih file PDF / Dokumen / Foto Jawaban</span>
                <input
                  type="file"
                  onChange={handleStudentFileUpload}
                  accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.zip"
                  className="hidden"
                />
              </label>
            )}

            <Input
              label="Atau cantumkan tautan Google Drive / Canva:"
              type="text"
              placeholder="Contoh: https://drive.google.com/..."
              value={submissionFile.startsWith('data:') ? '' : submissionFile}
              onChange={(e) => {
                setSubmissionFile(e.target.value);
                setSubmissionFileName(e.target.value ? 'Tautan Eksternal' : '');
              }}
            />
          </Tile>

          <div className="actions justify-end pt-2">
            <Button
              type="button"
              variant="secondary"
              size="md"
              disabled={isSubmitting}
              onClick={() => setSelectedAssignment(null)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="md"
              loading={isSubmitting}
            >
              Kirim Jawaban
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
