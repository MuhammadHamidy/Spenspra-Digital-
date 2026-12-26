'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  ArrowRight,
  BookOpenText,
  CalendarBlank,
  CheckCircle,
  ClipboardText,
  Clock,
  LockKey,
  PencilSimple,
  SignIn,
  Target,
  UserCheck,
} from '@phosphor-icons/react';
import Navbar from '@/components/perpus/home/Navbar';
import PerpusFooterMain from '@/components/perpus/home/PerpusFooterMain';
import Modal from '@/components/Modal';
import { Badge, Button, PageHeader, Panel, StatCard, Tile } from '@/components/ui';
import { useRevealOnScroll } from '@/components/MotionPrimitives';
import { tokenStorage } from '@/lib/common/tokenStorage';
import { redirectToSsoLogin } from '@/lib/features/beranda/ssoHelper';
import { literacyAssignmentApi } from '@/lib/features/library/api/literacyAssignmentApi';

export default function TugasLiterasiPage() {
  const [user, setUser] = useState(null);
  const [assignments, setAssignments] = useState([]);
  const [submissions, setSubmissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState('');

  const [openModal, setOpenModal] = useState(false);
  const [activeTask, setActiveTask] = useState(null);
  const [submissionForm, setSubmissionForm] = useState({
    book_title: '',
    book_author: '',
    pages_read: '',
    summary: '',
    moral_value: '',
  });

  const [openDetailModal, setOpenDetailModal] = useState(false);
  const [activeDetailSubmission, setActiveDetailSubmission] = useState(null);

  const statsReveal = useRevealOnScroll(0.05);
  const listReveal = useRevealOnScroll(0.05);

  useEffect(() => {
    const localUser = tokenStorage.getUser();
    if (localUser) {
      const resolved = {
        id: localUser.id || localUser.userId || 'std-sso',
        nama: localUser.nama || localUser.fullName || localUser.full_name || 'Siswa Spenspra',
        peran: localUser.peran || localUser.roleName || 'SISWA',
        kelas_atau_jabatan: localUser.kelas_atau_jabatan || localUser.className || localUser.kelas || 'Kelas 7B',
        nisn_atau_nip: localUser.nisn_atau_nip || localUser.identityNumber || localUser.nimNip || '202607001',
        foto: localUser.photoUrl || localUser.foto || null,
      };
      setUser(resolved);
      loadTasks(resolved);
    } else {
      setLoading(false);
    }
  }, []);

  const loadTasks = (currentUser) => {
    setLoading(true);
    try {
      const allTasks = literacyAssignmentApi.getAssignments();
      const allSubs = literacyAssignmentApi.getSubmissions();

      const relevantTasks = allTasks.filter((t) =>
        literacyAssignmentApi.isTaskTargetingStudent(t, currentUser?.kelas_atau_jabatan)
      );

      setAssignments(relevantTasks);
      setSubmissions(allSubs);
    } catch (e) {
      console.error('Gagal memuat tugas literasi:', e);
    } finally {
      setLoading(false);
    }
  };

  const taskStats = useMemo(() => {
    if (!user) return { total: 0, graded: 0, pending: 0 };
    let graded = 0;
    let pending = 0;
    assignments.forEach((task) => {
      const sub = submissions.find(
        (s) =>
          s.assignment_id === task.id &&
          (s.student_id === user.id || s.student_nisn === user.nisn_atau_nip)
      );
      if (sub?.status === 'DINILAI') graded += 1;
      else pending += 1;
    });
    return { total: assignments.length, graded, pending };
  }, [assignments, submissions, user]);

  const handleOpenSubmitModal = (task) => {
    setActiveTask(task);
    const existing = submissions.find(
      (s) =>
        s.assignment_id === task.id &&
        (s.student_id === user?.id || s.student_nisn === user?.nisn_atau_nip)
    );

    if (existing) {
      setSubmissionForm({
        book_title: existing.book_title || '',
        book_author: existing.book_author || '',
        pages_read: existing.pages_read || '',
        summary: existing.summary || '',
        moral_value: existing.moral_value || '',
      });
    } else {
      setSubmissionForm({
        book_title: task.book_title || '',
        book_author: '',
        pages_read: '',
        summary: '',
        moral_value: '',
      });
    }
    setOpenModal(true);
  };

  const handleSubmitTask = (e) => {
    e.preventDefault();
    if (!activeTask || !user) return;

    literacyAssignmentApi.submitAssignment({
      assignment_id: activeTask.id,
      student_id: user.id,
      student_name: user.nama,
      student_nisn: user.nisn_atau_nip,
      student_class: user.kelas_atau_jabatan,
      book_title: submissionForm.book_title,
      book_author: submissionForm.book_author,
      pages_read: submissionForm.pages_read,
      summary: submissionForm.summary,
      moral_value: submissionForm.moral_value,
    });

    setOpenModal(false);
    loadTasks(user);
    setBanner('Tugas literasi berhasil dikirim ke guru atau wali kelas Anda.');
  };

  const handleOpenDetailModal = (sub, task) => {
    setActiveDetailSubmission({ ...sub, taskTitle: task.title });
    setOpenDetailModal(true);
  };

  const isTeacherUser = user?.peran === 'GURU' || user?.kelas_atau_jabatan === 'Pendidik';

  return (
    <div className="min-h-screen flex flex-col justify-between bg-[var(--bg)] text-[var(--text)]">
      <div>
        <Navbar user={user} />

        <main className="page">
          <PageHeader
            badge="Gerakan Literasi Sekolah"
            category="akademik"
            metaBadges={
              user
                ? [
                    {
                      label: `${isTeacherUser ? 'Pendidik' : 'Siswa'}: ${user.nama}`,
                      tone: 'info',
                    },
                    {
                      label: user.kelas_atau_jabatan,
                      tone: 'primary',
                    },
                    {
                      label: `${isTeacherUser ? 'NIP/NUPTK' : 'NISN'}: ${user.nisn_atau_nip}`,
                      tone: 'success',
                    },
                  ]
                : []
            }
            title="Tugas Kegiatan Literasi"
            keyword="Literasi"
            subtitle="Kerjakan tugas literasi membaca buku yang ditugaskan oleh Perpustakaan dan Bapak/Ibu Wali Kelas untuk menumbuhkan wawasan serta budi pekerti."
          />

          {banner && (
            <div className="alert alert-success">
              <CheckCircle size={20} weight="duotone" className="shrink-0 mt-0.5" />
              <span>{banner}</span>
            </div>
          )}

          {user && (
            <section
              ref={statsReveal.ref}
              className={`stats-grid reveal ${statsReveal.visible ? 'is-visible' : ''}`}
            >
              <StatCard
                label="Total Penugasan"
                value={taskStats.total}
                hint={`Target ${user.kelas_atau_jabatan}`}
                category="akademik"
                loading={loading}
                icon={<ClipboardText size={24} weight="duotone" />}
              />
              <StatCard
                label="Sudah Dinilai"
                value={taskStats.graded}
                hint="Penilaian selesai"
                category="perpus"
                loading={loading}
                icon={<CheckCircle size={24} weight="duotone" />}
              />
              <StatCard
                label="Perlu Diselesaikan"
                value={taskStats.pending}
                hint="Belum dikerjakan atau dikoreksi"
                category="presensi"
                loading={loading}
                icon={<Clock size={24} weight="duotone" />}
              />
            </section>
          )}

          <div
            ref={listReveal.ref}
            className={`reveal reveal-d1 ${listReveal.visible ? 'is-visible' : ''}`}
          >
            <Panel
              title="Daftar Tugas Literasi"
              subtitle="Pilih tugas aktif untuk mengisi rangkuman bacaan dan refleksi nilai moral."
              icon={<BookOpenText size={20} weight="duotone" />}
              badges={user && !loading ? <Badge category="akademik">{assignments.length} tugas</Badge> : null}
            >
              {!user ? (
                <Tile category="akademik" className="text-center py-10 space-y-4">
                  <div className="flex justify-center">
                    <span className="tile__icon">
                      <LockKey size={24} weight="duotone" />
                    </span>
                  </div>
                  <div className="space-y-1 max-w-md mx-auto">
                    <h3 className="list-title m-0">Login SSO Diperlukan</h3>
                    <p className="list-meta m-0">
                      Silakan masuk dengan akun Single Sign-On (SSO) sekolah Anda untuk melihat tugas literasi yang ditujukan ke kelas Anda.
                    </p>
                  </div>
                  <div className="flex justify-center">
                    <Button
                      variant="primary"
                      onClick={() => redirectToSsoLogin()}
                      startIcon={<SignIn size={16} weight="duotone" />}
                    >
                      Masuk dengan SSO Sekolah
                    </Button>
                  </div>
                </Tile>
              ) : loading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {[...Array(2)].map((_, i) => (
                    <div key={i} className="kv-panel">
                      <div className="skeleton h-5 w-32" />
                      <div className="skeleton h-6 w-3/4" />
                      <div className="skeleton h-20 w-full" />
                    </div>
                  ))}
                </div>
              ) : assignments.length === 0 ? (
                <Tile category="akademik" className="text-center py-10 space-y-3">
                  <div className="flex justify-center">
                    <span className="tile__icon">
                      <ClipboardText size={24} weight="duotone" />
                    </span>
                  </div>
                  <div className="space-y-1 max-w-md mx-auto">
                    <h3 className="list-title m-0">Tidak Ada Tugas Literasi Aktif</h3>
                    <p className="list-meta m-0">
                      Saat ini belum ada penugasan kegiatan literasi baru untuk {user.kelas_atau_jabatan}. Tetap semangat membaca buku di perpustakaan!
                    </p>
                  </div>
                </Tile>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {assignments.map((task) => {
                    const mySub = submissions.find(
                      (s) =>
                        s.assignment_id === task.id &&
                        (s.student_id === user.id || s.student_nisn === user.nisn_atau_nip)
                    );

                    const isSubmitted = Boolean(mySub);
                    const isGraded = Boolean(mySub && mySub.status === 'DINILAI');
                    const cardTone = isGraded ? 'success' : isSubmitted ? 'warning' : 'primary';

                    return (
                      <Tile
                        key={task.id}
                        tone={cardTone}
                        className="flex flex-col justify-between gap-4"
                      >
                        <div className="space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <Badge category="siswa">
                              <Target size={14} weight="duotone" />
                              <span>Sasaran: {task.target_classes?.join(', ')}</span>
                            </Badge>

                            {isGraded ? (
                              <Badge tone="success">
                                <CheckCircle size={14} weight="duotone" />
                                <span>Dinilai: {mySub.score} / 100</span>
                              </Badge>
                            ) : isSubmitted ? (
                              <Badge tone="warning">
                                <Clock size={14} weight="duotone" />
                                <span>Menunggu Koreksi</span>
                              </Badge>
                            ) : (
                              <Badge tone="danger">Belum Dikerjakan</Badge>
                            )}
                          </div>

                          <h3 className="list-title m-0 text-base">{task.title}</h3>

                          <div className="kv-panel">
                            <p className="list-meta m-0 leading-relaxed">{task.description}</p>
                          </div>

                          <div className="space-y-1.5">
                            <div className="hint m-0 flex items-center gap-2">
                              <CalendarBlank size={14} weight="duotone" />
                              <span>Batas Pengumpulan:</span>
                              <strong className="text-[var(--text)]">
                                {new Date(task.due_date).toLocaleDateString('id-ID', {
                                  day: 'numeric',
                                  month: 'long',
                                  year: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </strong>
                            </div>
                            <div className="hint m-0 flex items-center gap-2">
                              <UserCheck size={14} weight="duotone" />
                              <span>Penugasan Oleh:</span>
                              <strong className="text-[var(--text)]">{task.created_by}</strong>
                            </div>
                          </div>
                        </div>

                        <div className="pt-3 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-2">
                          {isGraded ? (
                            <>
                              <Button
                                variant="primary"
                                size="sm"
                                onClick={() => handleOpenDetailModal(mySub, task)}
                              >
                                Lihat Nilai &amp; Feedback Guru
                              </Button>
                              <Button
                                variant="tone"
                                tone={cardTone}
                                size="sm"
                                onClick={() => handleOpenSubmitModal(task)}
                                startIcon={<PencilSimple size={14} weight="duotone" />}
                              >
                                Ubah
                              </Button>
                            </>
                          ) : isSubmitted ? (
                            <>
                              <span className="hint m-0 font-medium text-[var(--warning)]">
                                Terkirim pada{' '}
                                {new Date(mySub.submitted_at).toLocaleDateString('id-ID', {
                                  day: 'numeric',
                                  month: 'short',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                              <Button
                                variant="tone"
                                tone="warning"
                                size="sm"
                                onClick={() => handleOpenSubmitModal(task)}
                              >
                                Perbarui Tugas
                              </Button>
                            </>
                          ) : (
                            <Button
                              variant="primary"
                              className="w-full"
                              onClick={() => handleOpenSubmitModal(task)}
                              endIcon={<ArrowRight size={16} weight="duotone" />}
                            >
                              Kerjakan Tugas Literasi Sekarang
                            </Button>
                          )}
                        </div>
                      </Tile>
                    );
                  })}
                </div>
              )}
            </Panel>
          </div>
        </main>
      </div>

      <PerpusFooterMain />

      <Modal
        isOpen={openModal}
        onClose={() => setOpenModal(false)}
        title={activeTask?.title || 'Pengerjaan Tugas Literasi'}
        size="lg"
      >
        <form onSubmit={handleSubmitTask} className="space-y-4">
          <Tile category="akademik" className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5">
              <span className="list-title block">Siswa: {user?.nama}</span>
              <span className="hint m-0 block">NISN: {user?.nisn_atau_nip}</span>
            </div>
            <Badge category="akademik">{user?.kelas_atau_jabatan}</Badge>
          </Tile>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="field">
              <label className="label required" htmlFor="sub-book-title">
                Judul Buku yang Dibaca
              </label>
              <input
                id="sub-book-title"
                type="text"
                required
                placeholder="Misal: Laskar Pelangi / Bumi Manusia"
                value={submissionForm.book_title}
                onChange={(e) => setSubmissionForm({ ...submissionForm, book_title: e.target.value })}
                className="input"
              />
            </div>

            <div className="field">
              <label className="label required" htmlFor="sub-book-author">
                Pengarang / Penulis Buku
              </label>
              <input
                id="sub-book-author"
                type="text"
                required
                placeholder="Misal: Andrea Hirata"
                value={submissionForm.book_author}
                onChange={(e) => setSubmissionForm({ ...submissionForm, book_author: e.target.value })}
                className="input"
              />
            </div>
          </div>

          <div className="field">
            <label className="label required" htmlFor="sub-pages-read">
              Jumlah Halaman yang Telah Dibaca (Halaman)
            </label>
            <input
              id="sub-pages-read"
              type="number"
              required
              min="1"
              placeholder="Contoh: 35"
              value={submissionForm.pages_read}
              onChange={(e) => setSubmissionForm({ ...submissionForm, pages_read: e.target.value })}
              className="input"
            />
          </div>

          <div className="field">
            <label className="label required" htmlFor="sub-summary">
              Ringkasan / Intisari Bacaan
            </label>
            <textarea
              id="sub-summary"
              required
              rows={4}
              placeholder="Uraikan gagasan utama, alur cerita, atau intisari pengetahuan yang Anda peroleh dari buku tersebut..."
              value={submissionForm.summary}
              onChange={(e) => setSubmissionForm({ ...submissionForm, summary: e.target.value })}
              className="textarea"
            />
          </div>

          <div className="field">
            <label className="label required" htmlFor="sub-moral">
              Refleksi Diri &amp; Nilai Moral Keteladanan
            </label>
            <textarea
              id="sub-moral"
              required
              rows={3}
              placeholder="Pesan moral atau nilai positif apa yang dapat Anda terapkan dalam kehidupan sehari-hari di sekolah maupun di rumah..."
              value={submissionForm.moral_value}
              onChange={(e) => setSubmissionForm({ ...submissionForm, moral_value: e.target.value })}
              className="textarea"
            />
          </div>

          <div className="actions justify-end pt-2">
            <Button variant="secondary" onClick={() => setOpenModal(false)}>
              Batal
            </Button>
            <Button type="submit" variant="primary">
              Kirim Tugas Literasi
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={openDetailModal}
        onClose={() => setOpenDetailModal(false)}
        title="Hasil Penilaian Tugas Literasi"
        subtitle={activeDetailSubmission?.taskTitle || ''}
        size="sm"
        footerActions={
          <Button variant="primary" onClick={() => setOpenDetailModal(false)}>
            Tutup
          </Button>
        }
      >
        <div className="space-y-4">
          <Tile category="perpus" className="text-center space-y-1">
            <span className="hint m-0 uppercase tracking-wider font-semibold">
              Nilai Skor Akhir
            </span>
            <div className="stat-value text-[var(--success)]">
              {activeDetailSubmission?.score} / 100
            </div>
            <p className="list-meta m-0">
              Dinilai oleh: <strong>{activeDetailSubmission?.grader_name || 'Wali Kelas'}</strong>
            </p>
          </Tile>

          <div className="kv-panel">
            <span className="list-title">Catatan &amp; Feedback Guru</span>
            <p className="list-meta m-0 italic">
              &quot;{activeDetailSubmission?.teacher_notes || 'Bagus, terus tingkatkan gemar membaca Anda!'}&quot;
            </p>
          </div>

          <div className="kv-panel">
            <div className="kv-row">
              <span className="text-[var(--text-muted)]">Buku yang Dibaca</span>
              <strong className="text-right">
                {activeDetailSubmission?.book_title} ({activeDetailSubmission?.book_author})
              </strong>
            </div>
            <div className="kv-row">
              <span className="text-[var(--text-muted)]">Waktu Penilaian</span>
              <strong className="text-right">
                {activeDetailSubmission
                  ? new Date(
                      activeDetailSubmission.graded_at || activeDetailSubmission.submitted_at
                    ).toLocaleDateString('id-ID', {
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    })
                  : '-'}
              </strong>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
