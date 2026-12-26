'use client';

import React, { useState, useEffect } from 'react';
import {
  BookOpenText,
  ChalkboardTeacher,
  ChartLineUp,
  ChatCircleText,
  CheckCircle,
  ClipboardText,
  Clock,
  FileText,
  MagnifyingGlass,
  PencilSimple,
  Plus,
  PushPin,
  Quotes,
  Star,
  Trash,
  Trophy,
  WarningCircle,
} from '@phosphor-icons/react';
import Navbar from '@/components/perpus/home/Navbar';
import Modal from '@/components/Modal';
import ConfirmModal from '@/components/ConfirmModal';
import { Badge, Button, PageHeader, Panel, StatCard, Tile } from '@/components/ui';
import { useRevealOnScroll } from '@/components/MotionPrimitives';
import { readingApi } from '@/lib/features/library/api/readingApi';
import { membersApi } from '@/lib/features/library/api/membersApi';
import { booksApi } from '@/lib/features/library/api/booksApi';
import { literacyAssignmentApi } from '@/lib/features/library/api/literacyAssignmentApi';
import { tokenStorage } from '@/lib/common/tokenStorage';

const CLASSES_LIST = [
  'ALL',
  'Kelas 7A', 'Kelas 7B', 'Kelas 7C', 'Kelas 7D', 'Kelas 7E', 'Kelas 7F',
  'Kelas 8A', 'Kelas 8B', 'Kelas 8C', 'Kelas 8D', 'Kelas 8E', 'Kelas 8F',
  'Kelas 9A', 'Kelas 9B', 'Kelas 9C', 'Kelas 9D', 'Kelas 9E', 'Kelas 9F',
];

const AVAILABLE_CLASSES = CLASSES_LIST.slice(1);

function StarRatingDisplay({ value = 5 }) {
  const count = Math.max(0, Math.min(5, Number(value) || 0));
  return (
    <span className="inline-flex items-center gap-0.5 text-[var(--warning)]" aria-label={`Rating ${count} dari 5`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          size={14}
          weight={star <= count ? 'fill' : 'duotone'}
        />
      ))}
    </span>
  );
}

export default function ReadingInsightsPage() {
  const [activeTab, setActiveTab] = useState('resumes');
  const [resumes, setResumes] = useState([]);
  const [quizzes, setQuizzes] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [assignmentSubmissions, setAssignmentSubmissions] = useState([]);
  const [selectedAssignmentId, setSelectedAssignmentId] = useState('');
  const [insights, setInsights] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [banner, setBanner] = useState(null);

  const [selectedClass, setSelectedClass] = useState('ALL');
  const [currentUser, setCurrentUser] = useState(null);
  const [userWalasClass, setUserWalasClass] = useState(null);
  const [isWalas, setIsWalas] = useState(false);

  const [members, setMembers] = useState([]);
  const [books, setBooks] = useState([]);

  const [openCreateAssignmentModal, setOpenCreateAssignmentModal] = useState(false);
  const [deletingAssignmentId, setDeletingAssignmentId] = useState('');
  const [createAssignmentForm, setCreateAssignmentForm] = useState({
    title: '',
    description: '',
    target_type: 'ALL',
    selected_grade: '7',
    target_classes: ['Semua Kelas'],
    due_date: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 16),
  });

  const [openGradeAssignmentModal, setOpenGradeAssignmentModal] = useState(false);
  const [selectedAssignmentSub, setSelectedAssignmentSub] = useState(null);
  const [gradeAssignmentForm, setGradeAssignmentForm] = useState({
    score: 85,
    grader_name: '',
    teacher_notes: 'Rangkuman pemahaman buku baik dan refleksi budi pekerti sangat aplikatif.',
  });

  const [openAddModal, setOpenAddModal] = useState(false);
  const [formData, setFormData] = useState({
    member_id: '',
    book_id: '',
    title: '',
    summary: '',
    key_insights: '',
    favorite_quotes: '',
    rating: 5,
  });

  const [openGradeResumeModal, setOpenGradeResumeModal] = useState(false);
  const [selectedResume, setSelectedResume] = useState(null);
  const [gradeResumeForm, setGradeResumeForm] = useState({
    score: 85,
    grader_name: '',
    notes: 'Pemahaman materi bacaan baik dan runut. Refleksi relevan.',
    status: 'TERVERIFIKASI',
  });

  const [openGradeQuizModal, setOpenGradeQuizModal] = useState(false);
  const [selectedQuiz, setSelectedQuiz] = useState(null);
  const [gradeQuizForm, setGradeQuizForm] = useState({
    score: 90,
    grader_name: '',
    notes: 'Analisis esai sangat tajam dan memahami pesan moral pengarang.',
    status: 'DINILAI',
  });

  const statsReveal = useRevealOnScroll(0.05);
  const insightsReveal = useRevealOnScroll(0.05);
  const contentReveal = useRevealOnScroll(0.05);

  useEffect(() => {
    loadData();
    loadDropdowns();
    loadQuizzes();

    try {
      const u = tokenStorage.getUser();
      if (u) {
        setCurrentUser(u);
        const role = (u.peran || u.roleName || u.role || '').toUpperCase();

        const candidates = [
          u.class_name,
          u.className,
          u.kelas,
          u.kelas_atau_jabatan,
          u.jabatan,
          ...(Array.isArray(u.class_codes) ? u.class_codes : []),
        ];

        let matchedClass = null;
        for (const c of candidates) {
          if (!c || typeof c !== 'string') continue;
          const trimmed = c.trim();
          if (['Pendidik', 'Civitas Spenspra', 'Peserta Didik', 'GURU'].includes(trimmed)) continue;
          const match = trimmed.match(/(?:Kelas\s*)?([789]\s*[A-Fa-f])/i);
          if (match) {
            matchedClass = `Kelas ${match[1].toUpperCase().replace(/\s+/, '')}`;
            break;
          }
        }

        const walasFlag = role === 'WALI_KELAS' || Boolean(matchedClass);
        setIsWalas(walasFlag);

        if (matchedClass) {
          setUserWalasClass(matchedClass);
          setSelectedClass(matchedClass);
        }
      }
    } catch (e) {
      console.warn('Error reading user:', e);
    }
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const [resList, ins] = await Promise.all([
        readingApi.getReadingResumes('', '', search),
        readingApi.getReadingInsights(),
      ]);

      const gradedOverrides = JSON.parse(localStorage.getItem('spenspra_graded_resumes') || '{}');
      const enrichedResumes = (resList || []).map((r) => {
        if (gradedOverrides[r.id]) {
          return { ...r, ...gradedOverrides[r.id] };
        }
        return r;
      });

      setResumes(enrichedResumes);
      setInsights(ins);
    } catch (err) {
      console.error('Failed to load reading insights:', err);
    } finally {
      setLoading(false);
    }
  };

  const loadDropdowns = async () => {
    try {
      const [mems, bks] = await Promise.all([
        membersApi.getMembers(),
        booksApi.getBooks(),
      ]);
      setMembers(mems || []);
      setBooks(bks || []);
      if (mems?.length > 0) setFormData((prev) => ({ ...prev, member_id: mems[0].id }));
      if (bks?.length > 0) setFormData((prev) => ({ ...prev, book_id: bks[0].id }));
    } catch (err) {
      console.error('Failed to load dropdown options:', err);
    }
  };

  const getDefaultGraderName = () => {
    if (userWalasClass) {
      return `${currentUser?.nama || 'Wali Kelas'} (Wali Kelas ${userWalasClass})`;
    }
    if (currentUser?.nama) {
      return `${currentUser.nama} (Pendidik / Guru)`;
    }
    return 'Wali Kelas';
  };

  const loadQuizzes = () => {
    try {
      const rawStored = localStorage.getItem('spenspra_quizzes');
      const storedList = rawStored ? JSON.parse(rawStored) : [];

      const gradedOverrides = JSON.parse(localStorage.getItem('spenspra_graded_quizzes') || '{}');
      const enrichedQuizzes = (storedList || []).map((q) => {
        const qId = q.id || q.loan_id || q.loanId;
        if (gradedOverrides[qId]) {
          return { ...q, ...gradedOverrides[qId] };
        }
        return q;
      });

      setQuizzes(enrichedQuizzes);
    } catch (e) {
      console.warn('Gagal memuat daftar kuis:', e);
      setQuizzes([]);
    }
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    loadData();
  };

  const handleOpenGradeResume = (r) => {
    setSelectedResume(r);
    setGradeResumeForm({
      score: r.score || 88,
      grader_name: r.grader_name || getDefaultGraderName(),
      notes: r.notes || 'Rangkuman pemahaman buku baik dan bermanfaat bagi pembaca.',
      status: 'TERVERIFIKASI',
    });
    setOpenGradeResumeModal(true);
  };

  const handleSaveResumeGrade = (e) => {
    e.preventDefault();
    if (!selectedResume) return;

    const overrides = JSON.parse(localStorage.getItem('spenspra_graded_resumes') || '{}');
    overrides[selectedResume.id] = {
      score: parseInt(gradeResumeForm.score, 10),
      grader_name: gradeResumeForm.grader_name,
      notes: gradeResumeForm.notes,
      status: gradeResumeForm.status,
      graded_at: new Date().toISOString(),
    };
    localStorage.setItem('spenspra_graded_resumes', JSON.stringify(overrides));

    setResumes((prev) =>
      prev.map((r) =>
        r.id === selectedResume.id ? { ...r, ...overrides[selectedResume.id] } : r
      )
    );

    setOpenGradeResumeModal(false);
    setBanner({ type: 'success', message: 'Penilaian resume bacaan berhasil disimpan.' });
  };

  const handleOpenGradeQuiz = (q) => {
    setSelectedQuiz(q);
    setGradeQuizForm({
      score: q.score || 90,
      grader_name: q.grader_name || getDefaultGraderName(),
      notes: q.notes || 'Jawaban kuis esai relevan dan mencerminkan pemahaman mendalam isi buku.',
      status: 'DINILAI',
    });
    setOpenGradeQuizModal(true);
  };

  const handleSaveQuizGrade = (e) => {
    e.preventDefault();
    if (!selectedQuiz) return;

    const qId = selectedQuiz.id || selectedQuiz.loan_id || selectedQuiz.loanId;
    const overrides = JSON.parse(localStorage.getItem('spenspra_graded_quizzes') || '{}');
    overrides[qId] = {
      score: parseInt(gradeQuizForm.score, 10),
      grader_name: gradeQuizForm.grader_name,
      notes: gradeQuizForm.notes,
      status: 'DINILAI',
      graded_at: new Date().toISOString(),
    };
    localStorage.setItem('spenspra_graded_quizzes', JSON.stringify(overrides));

    setQuizzes((prev) =>
      prev.map((q) => {
        const id = q.id || q.loan_id || q.loanId;
        return id === qId ? { ...q, ...overrides[qId] } : q;
      })
    );

    setOpenGradeQuizModal(false);
    setBanner({ type: 'success', message: 'Nilai kuis pemahaman buku berhasil disimpan.' });
  };

  const handleCreateResume = async (e) => {
    e.preventDefault();
    try {
      await readingApi.createReadingResume(formData);
      setOpenAddModal(false);
      setFormData({
        member_id: members[0]?.id || '',
        book_id: books[0]?.id || '',
        title: '',
        summary: '',
        key_insights: '',
        favorite_quotes: '',
        rating: 5,
      });
      loadData();
      setBanner({ type: 'success', message: 'Resume bacaan dan refleksi literasi berhasil disimpan.' });
    } catch (err) {
      setBanner({ type: 'error', message: err.message || 'Gagal menyimpan resume bacaan.' });
    }
  };

  const loadAssignmentsData = () => {
    try {
      const taskList = literacyAssignmentApi.getAssignments();
      const subList = literacyAssignmentApi.getSubmissions();
      setAssignments(taskList);
      setAssignmentSubmissions(subList);
    } catch (e) {
      console.warn('Gagal memuat tugas literasi:', e);
    }
  };

  useEffect(() => {
    loadAssignmentsData();
  }, []);

  const handleCreateAssignmentSubmit = (e) => {
    e.preventDefault();
    let finalTargetClasses = [];
    if (createAssignmentForm.target_type === 'ALL') {
      finalTargetClasses = ['Semua Kelas'];
    } else if (createAssignmentForm.target_type === 'GRADE') {
      finalTargetClasses = AVAILABLE_CLASSES.filter((cls) =>
        cls.includes(`Kelas ${createAssignmentForm.selected_grade}`)
      );
    } else {
      finalTargetClasses = createAssignmentForm.target_classes.length > 0
        ? createAssignmentForm.target_classes
        : ['Semua Kelas'];
    }

    const created = literacyAssignmentApi.createAssignment({
      title: createAssignmentForm.title,
      description: createAssignmentForm.description,
      target_type: createAssignmentForm.target_type,
      target_classes: finalTargetClasses,
      due_date: new Date(createAssignmentForm.due_date).toISOString(),
      created_by: currentUser?.nama
        ? `${currentUser.nama} (${currentUser.peran || 'Wali Kelas / Petugas'})`
        : 'Admin Perpustakaan SMPN 1 Prambon',
    });

    if (created) {
      loadAssignmentsData();
      setOpenCreateAssignmentModal(false);
      setCreateAssignmentForm({
        title: '',
        description: '',
        target_type: 'ALL',
        selected_grade: '7',
        target_classes: ['Semua Kelas'],
        due_date: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 16),
      });
      setBanner({
        type: 'success',
        message: 'Tugas kegiatan literasi berhasil dibuat dan disiarkan ke kelas sasaran.',
      });
    }
  };

  const confirmDeleteAssignment = () => {
    if (!deletingAssignmentId) return;
    literacyAssignmentApi.deleteAssignment(deletingAssignmentId);
    setDeletingAssignmentId('');
    loadAssignmentsData();
    setBanner({ type: 'success', message: 'Kegiatan literasi berhasil dihapus.' });
  };

  const handleOpenGradeAssignment = (sub) => {
    setSelectedAssignmentSub(sub);
    setGradeAssignmentForm({
      score: sub.score !== null && sub.score !== undefined ? sub.score : 88,
      grader_name: sub.grader_name || getDefaultGraderName(),
      teacher_notes: sub.teacher_notes || 'Intisari bacaan sangat baik dan pesan moral dipahami secara mendalam.',
    });
    setOpenGradeAssignmentModal(true);
  };

  const handleSaveGradeAssignment = (e) => {
    e.preventDefault();
    if (!selectedAssignmentSub) return;

    literacyAssignmentApi.gradeSubmission(selectedAssignmentSub.id, {
      score: gradeAssignmentForm.score,
      grader_name: gradeAssignmentForm.grader_name,
      teacher_notes: gradeAssignmentForm.teacher_notes,
    });

    loadAssignmentsData();
    setOpenGradeAssignmentModal(false);
    setBanner({ type: 'success', message: 'Nilai dan masukan tugas literasi siswa berhasil disimpan.' });
  };

  const filteredResumes = (resumes || []).filter((r) => {
    if (selectedClass === 'ALL') return true;
    const targetNorm = selectedClass.toLowerCase().replace(/[^a-z0-9]/g, '');
    const memberClass = (r.member_class || r.student_class || r.class_name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!memberClass) return true;
    return memberClass.includes(targetNorm) || targetNorm.includes(memberClass);
  });

  const filteredQuizzes = (quizzes || []).filter((q) => {
    if (selectedClass === 'ALL') return true;
    const targetNorm = selectedClass.toLowerCase().replace(/[^a-z0-9]/g, '');
    const studentClass = (q.class_name || q.student_class || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!studentClass) return true;
    return studentClass.includes(targetNorm) || targetNorm.includes(studentClass);
  });

  const filteredAssignmentSubmissions = (assignmentSubmissions || []).filter((s) => {
    if (selectedAssignmentId && s.assignment_id !== selectedAssignmentId) return false;
    if (selectedClass === 'ALL') return true;
    const targetNorm = selectedClass.toLowerCase().replace(/[^a-z0-9]/g, '');
    const studentClass = (s.student_class || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    return studentClass.includes(targetNorm) || targetNorm.includes(studentClass);
  });

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--text)]">
      <Navbar user={currentUser} />

      <main className="page flex-1">
        <PageHeader
          badge="Portal Evaluasi Guru & Wali Kelas"
          category="perpus"
          metaBadges={[{ label: 'Perpustakaan SMPN 1 Prambon', tone: 'primary' }]}
          title="Penilaian Literasi & Kuis Pemahaman Buku"
          keyword="Literasi"
          subtitle="Wali Kelas dan Guru Pengajar berwenang memeriksa jawaban siswa per kelas binaan, memberikan skor nilai (0-100), dan menuliskan catatan masukan evaluasi."
          actions={
            <Button
              variant="primary"
              onClick={() => setOpenAddModal(true)}
              startIcon={<Plus size={16} weight="duotone" />}
            >
              Tulis Resume Bacaan
            </Button>
          }
        />

        {banner && (
          <div className={`alert ${banner.type === 'error' ? 'alert-danger' : 'alert-success'}`}>
            {banner.type === 'error' ? (
              <WarningCircle size={20} weight="duotone" className="shrink-0 mt-0.5" />
            ) : (
              <CheckCircle size={20} weight="duotone" className="shrink-0 mt-0.5" />
            )}
            <span>{banner.message}</span>
          </div>
        )}

        {isWalas && userWalasClass && (
          <Panel
            title="Hak Koreksi Wali Kelas Terverifikasi"
            subtitle={`Selamat bertugas, ${currentUser?.nama || 'Bapak/Ibu Guru'}. Anda berwenang memeriksa karya literasi dan memberi nilai siswa binaan ${userWalasClass}.`}
            icon={<ChalkboardTeacher size={20} weight="duotone" />}
            badges={
              <>
                <Badge category="akademik">{userWalasClass}</Badge>
                <Badge category="perpus">Walas Aktif: {userWalasClass}</Badge>
              </>
            }
          />
        )}

        <section
          ref={statsReveal.ref}
          className={`stats-grid reveal ${statsReveal.visible ? 'is-visible' : ''}`}
        >
          <StatCard
            label="Total Resume"
            value={insights?.total_resumes_submitted || resumes.length || 0}
            hint="Karya refleksi literasi"
            category="akademik"
            loading={loading}
            icon={<FileText size={24} weight="duotone" />}
          />
          <StatCard
            label="Kuis Masuk"
            value={quizzes.length}
            hint="Jawaban esai siswa"
            category="perpus"
            loading={loading}
            icon={<ChatCircleText size={24} weight="duotone" />}
          />
          <StatCard
            label="Tugas Masuk"
            value={assignmentSubmissions.length}
            hint="Pengumpulan tugas SSO"
            category="siswa"
            loading={loading}
            icon={<ClipboardText size={24} weight="duotone" />}
          />
          <StatCard
            label="Tugas Aktif"
            value={assignments.length}
            hint="Penugasan literasi"
            category="presensi"
            loading={loading}
            icon={<BookOpenText size={24} weight="duotone" />}
          />
        </section>

        <div
          ref={insightsReveal.ref}
          className={`grid grid-cols-1 lg:grid-cols-2 gap-6 reveal reveal-d1 ${
            insightsReveal.visible ? 'is-visible' : ''
          }`}
        >
          <Panel
            title="Genre & Kategori Terfavorit"
            subtitle="Membaca tanpa merangkum bagai menyantap hidangan tanpa mencernanya."
            icon={<ChartLineUp size={20} weight="duotone" />}
            badges={<Badge category="akademik">Distribusi</Badge>}
          >
            {insights?.top_categories && insights.top_categories.length > 0 ? (
              <div className="kv-panel">
                {insights.top_categories.map((cat, idx) => (
                  <div key={idx} className="space-y-1.5">
                    <div className="kv-row">
                      <strong className="text-[var(--text)]">{cat.category || 'Umum'}</strong>
                      <span className="hint m-0 tabular-nums">
                        {cat.count} buku ({cat.percentage ? cat.percentage.toFixed(0) : 0}%)
                      </span>
                    </div>
                    <progress
                      className="progress progress-success"
                      value={Math.min(cat.percentage || 0, 100)}
                      max={100}
                    />
                  </div>
                ))}
              </div>
            ) : (
              <Tile category="akademik" className="text-center py-8 space-y-2">
                <div className="flex justify-center">
                  <span className="tile__icon">
                    <BookOpenText size={24} weight="duotone" />
                  </span>
                </div>
                <p className="list-title m-0">Belum Ada Distribusi Genre</p>
                <p className="list-meta m-0 max-w-xs mx-auto">
                  Statistik kategori terfavorit akan terisi otomatis saat siswa mengunggah resume bacaan.
                </p>
              </Tile>
            )}
          </Panel>

          <Panel
            title="Peringkat Pembaca Teraktif"
            subtitle="Rekap kontribusi karya refleksi literasi siswa."
            icon={<Trophy size={20} weight="duotone" />}
            badges={<Badge category="presensi">Leaderboard</Badge>}
          >
            {insights?.leaderboard && insights.leaderboard.length > 0 ? (
              <div className="space-y-2.5">
                {insights.leaderboard.map((lead, idx) => {
                  const rankTone =
                    lead.rank === 1 ? 'warning' : lead.rank === 2 ? 'info' : 'primary';
                  return (
                    <Tile
                      key={idx}
                      tone={rankTone}
                      className="flex items-center justify-between gap-3 py-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Badge tone={rankTone}>#{lead.rank}</Badge>
                        <div className="min-w-0">
                          <div className="list-title truncate">{lead.member_name}</div>
                          <div className="hint m-0 tabular-nums">{lead.member_code}</div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <strong className="list-title block tabular-nums">
                          {lead.total_resumes}
                        </strong>
                        <span className="hint m-0">Karya Literasi</span>
                      </div>
                    </Tile>
                  );
                })}
              </div>
            ) : (
              <Tile category="presensi" className="text-center py-8 space-y-2">
                <div className="flex justify-center">
                  <span className="tile__icon">
                    <Star size={24} weight="duotone" />
                  </span>
                </div>
                <p className="list-title m-0">Belum Ada Pembaca Teraktif</p>
                <p className="list-meta m-0 max-w-xs mx-auto">
                  Peringkat leaderboard akan muncul otomatis seiring penyerahan karya literasi oleh siswa.
                </p>
              </Tile>
            )}
          </Panel>
        </div>

        <div
          ref={contentReveal.ref}
          className={`reveal reveal-d2 ${contentReveal.visible ? 'is-visible' : ''}`}
        >
          <Panel
            title="Evaluasi Karya & Tugas Literasi"
            subtitle="Periksa resume membaca, jawaban kuis esai, dan pengumpulan tugas siswa."
            icon={<ClipboardText size={20} weight="duotone" />}
            action={
              <div className="toolbar">
                <select
                  aria-label="Filter kelas"
                  value={selectedClass}
                  onChange={(e) => setSelectedClass(e.target.value)}
                  className="select"
                >
                  {CLASSES_LIST.map((cls) => (
                    <option key={cls} value={cls}>
                      {cls === 'ALL'
                        ? 'Semua Kelas'
                        : cls === userWalasClass
                        ? `${cls} (Kelas Anda)`
                        : cls}
                    </option>
                  ))}
                </select>

                <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
                  <div className="relative">
                    <MagnifyingGlass
                      size={16}
                      weight="duotone"
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none"
                    />
                    <input
                      type="text"
                      aria-label="Cari siswa, judul, atau catatan"
                      placeholder="Cari siswa, judul, atau catatan..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      className="input pl-9"
                    />
                  </div>
                  <Button type="submit" variant="primary" size="sm">
                    Cari
                  </Button>
                </form>
              </div>
            }
          >
            <div className="tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'resumes'}
                onClick={() => setActiveTab('resumes')}
                className={`tab ${activeTab === 'resumes' ? 'is-active' : ''}`}
              >
                <FileText size={16} weight="duotone" />
                <span>Resume Membaca Siswa ({filteredResumes.length})</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'quizzes'}
                onClick={() => setActiveTab('quizzes')}
                className={`tab ${activeTab === 'quizzes' ? 'is-active' : ''}`}
              >
                <ChatCircleText size={16} weight="duotone" />
                <span>Jawaban Kuis Pemahaman Buku ({filteredQuizzes.length})</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'assignments'}
                onClick={() => setActiveTab('assignments')}
                className={`tab ${activeTab === 'assignments' ? 'is-active' : ''}`}
              >
                <BookOpenText size={16} weight="duotone" />
                <span>Tugas Kegiatan Literasi (SSO) ({assignments.length})</span>
              </button>
            </div>

            {selectedClass !== 'ALL' && (
              <div className="alert alert-info items-center justify-between flex-wrap">
                <div className="flex items-center gap-2 flex-wrap">
                  <PushPin size={18} weight="duotone" />
                  <span>
                    Menampilkan karya literasi, tugas, dan kuis siswa <strong>{selectedClass}</strong>
                  </span>
                  {selectedClass === userWalasClass && (
                    <Badge category="akademik">Kelas Binaan Anda</Badge>
                  )}
                </div>
                <Button variant="ghost" size="sm" onClick={() => setSelectedClass('ALL')}>
                  Lihat Semua Kelas
                </Button>
              </div>
            )}

            {activeTab === 'resumes' && (
              <div>
                {loading ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {[...Array(2)].map((_, i) => (
                      <div key={i} className="kv-panel">
                        <div className="skeleton h-5 w-32" />
                        <div className="skeleton h-6 w-3/4" />
                        <div className="skeleton h-20 w-full" />
                      </div>
                    ))}
                  </div>
                ) : filteredResumes.length === 0 ? (
                  <Tile category="perpus" className="text-center py-8 space-y-2">
                    <p className="list-title m-0">Belum Ada Resume Bacaan</p>
                    <p className="list-meta m-0">
                      Belum ada resume bacaan untuk {selectedClass === 'ALL' ? 'kategori ini' : selectedClass}. Klik &quot;Tulis Resume Bacaan&quot; untuk membuat resume pertama.
                    </p>
                  </Tile>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {filteredResumes.map((r) => {
                      const hasScore = r.score !== undefined && r.score !== null;
                      return (
                        <Tile
                          key={r.id}
                          tone={hasScore ? 'success' : 'primary'}
                          className="flex flex-col justify-between gap-4"
                        >
                          <div className="space-y-3">
                            <div className="flex items-center justify-between flex-wrap gap-2">
                              <Badge category="siswa">{r.book_category || 'Kategori Buku'}</Badge>
                              <div className="flex items-center gap-2">
                                {hasScore ? (
                                  <Badge category="perpus">
                                    <CheckCircle size={14} weight="duotone" />
                                    <span>Nilai: {r.score}/100</span>
                                  </Badge>
                                ) : (
                                  <Badge category="presensi">
                                    <Clock size={14} weight="duotone" />
                                    <span>Menunggu Nilai</span>
                                  </Badge>
                                )}
                                <StarRatingDisplay value={r.rating || 5} />
                              </div>
                            </div>

                            <div>
                              <h3 className="list-title m-0 text-base">{r.title}</h3>
                              <p className="list-meta m-0 mt-0.5">
                                Buku: <strong className="text-[var(--text)]">{r.book_title}</strong>{' '}
                                {r.book_author ? `oleh ${r.book_author}` : ''}
                              </p>
                            </div>

                            <div className="kv-panel">
                              <div>
                                <span className="hint m-0 uppercase font-semibold block">
                                  Ringkasan Siswa
                                </span>
                                <p className="list-meta m-0 mt-0.5 line-clamp-3">{r.summary}</p>
                              </div>
                              <div>
                                <span className="hint m-0 uppercase font-semibold block">
                                  Poin Pembelajaran (Key Insights)
                                </span>
                                <p className="list-meta m-0 mt-0.5 line-clamp-3 whitespace-pre-line">
                                  {r.key_insights}
                                </p>
                              </div>
                              {r.favorite_quotes && (
                                <p className="list-meta m-0 italic flex items-start gap-1.5 pt-1 border-t border-[var(--border)]">
                                  <Quotes size={14} weight="duotone" className="shrink-0 mt-0.5" />
                                  <span>&quot;{r.favorite_quotes}&quot;</span>
                                </p>
                              )}
                            </div>

                            {r.notes && (
                              <div className="alert alert-success">
                                <CheckCircle size={18} weight="duotone" className="shrink-0 mt-0.5" />
                                <div className="space-y-0.5">
                                  <div className="font-semibold text-xs">
                                    Catatan Koreksi ({r.grader_name || 'Wali Kelas'})
                                  </div>
                                  <p className="m-0 text-xs italic">{r.notes}</p>
                                </div>
                              </div>
                            )}
                          </div>

                          <div className="pt-3 border-t border-[var(--border)] flex items-center justify-between gap-2">
                            <div>
                              <div className="list-title">{r.member_name || 'Siswa Spenspra'}</div>
                              <div className="hint m-0">
                                {new Date(r.submitted_at || r.created_at || Date.now()).toLocaleDateString('id-ID', {
                                  day: 'numeric',
                                  month: 'short',
                                  year: 'numeric',
                                })}
                              </div>
                            </div>

                            <Button
                              variant="tone"
                              tone="warning"
                              size="sm"
                              onClick={() => handleOpenGradeResume(r)}
                              startIcon={<PencilSimple size={14} weight="duotone" />}
                            >
                              {hasScore ? 'Ubah Nilai' : 'Beri Nilai & Koreksi'}
                            </Button>
                          </div>
                        </Tile>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'quizzes' && (
              <div className="space-y-4">
                <div className="kv-panel flex-row items-center justify-between flex-wrap">
                  <div>
                    <strong className="list-title block">
                      Daftar Kuis Pemahaman Buku (5 Soal Esai Refleksi)
                    </strong>
                    <p className="list-meta m-0">
                      Jawaban siswa yang telah menyelesaikan peminjaman buku. Pustakawan atau Wali Kelas dapat membaca argumen siswa dan memberikan skor nilai.
                    </p>
                  </div>
                  <Badge category="perpus">{quizzes.length} Kuis Masuk</Badge>
                </div>

                {filteredQuizzes.length === 0 ? (
                  <Tile category="perpus" className="text-center py-8">
                    <p className="list-meta m-0">
                      Belum ada jawaban kuis pemahaman buku untuk kelas terpilih.
                    </p>
                  </Tile>
                ) : (
                  <div className="space-y-4">
                    {filteredQuizzes.map((q, idx) => {
                      const hasScore = q.score !== null && q.score !== undefined;
                      const quizQuestions = [
                        `1. Apa arti ${q.book_title} yang kamu ketahui?`,
                        `2. Jelaskan definisi ${q.book_title} menurut ${q.book_author || 'Pengarang'}!`,
                        `3. Sebutkan apa saja yang memengaruhi ${q.book_title}?`,
                        `4. Bagaimana penerapan materi ${q.book_title} dalam kehidupan sehari-hari?`,
                        '5. Pesan moral atau pembelajaran utama apa yang Anda dapatkan dari buku ini?',
                      ];

                      return (
                        <Tile
                          key={idx}
                          tone={hasScore ? 'success' : 'warning'}
                          className="space-y-4"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-[var(--border)]">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="list-title m-0">{q.student_name || 'Siswa Spenspra'}</h3>
                                <Badge category="siswa">{q.class_name || 'Kelas 7'}</Badge>
                              </div>
                              <p className="list-meta m-0 mt-0.5">
                                Buku: <strong className="text-[var(--text)]">{q.book_title}</strong>{' '}
                                {q.book_author ? `oleh ${q.book_author}` : ''}
                              </p>
                            </div>

                            <div className="actions">
                              {hasScore ? (
                                <div className="text-right">
                                  <Badge category="perpus">Nilai: {q.score} / 100</Badge>
                                  <span className="hint block m-0 mt-0.5">
                                    Korektor: {q.grader_name || 'Wali Kelas'}
                                  </span>
                                </div>
                              ) : (
                                <Badge category="presensi">Menunggu Penilaian Guru</Badge>
                              )}

                              <Button
                                variant="primary"
                                size="sm"
                                onClick={() => handleOpenGradeQuiz(q)}
                                startIcon={<PencilSimple size={14} weight="duotone" />}
                              >
                                {hasScore ? 'Ubah Nilai' : 'Koreksi & Beri Nilai'}
                              </Button>
                            </div>
                          </div>

                          <div className="kv-panel">
                            {quizQuestions.map((question, qIndex) => (
                              <div key={qIndex} className="space-y-1">
                                <span className="list-title text-xs block">{question}</span>
                                <p className="list-meta m-0 leading-relaxed">
                                  {q.answers?.[qIndex + 1] || '-'}
                                </p>
                              </div>
                            ))}
                          </div>

                          {q.notes && (
                            <div className="alert alert-success">
                              <CheckCircle size={18} weight="duotone" className="shrink-0 mt-0.5" />
                              <div>
                                <div className="font-semibold text-xs">
                                  Catatan Masukan Penilai ({q.grader_name || 'Wali Kelas'})
                                </div>
                                <p className="m-0 text-xs italic">{q.notes}</p>
                              </div>
                            </div>
                          )}
                        </Tile>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'assignments' && (
              <div className="space-y-6">
                <Tile category="akademik" className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div>
                    <h3 className="list-title m-0">Daftar Tugas Kegiatan Literasi Sekolah</h3>
                    <p className="list-meta m-0 mt-0.5">
                      Admin Perpus dan Guru dapat membuat penugasan membaca buku untuk seluruh siswa atau per kelas tertentu.
                    </p>
                  </div>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => setOpenCreateAssignmentModal(true)}
                    startIcon={<Plus size={16} weight="duotone" />}
                  >
                    Buat Tugas Literasi Baru
                  </Button>
                </Tile>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {assignments.length === 0 ? (
                    <Tile category="akademik" className="md:col-span-2 text-center py-8">
                      <p className="list-meta m-0">
                        Belum ada kegiatan penugasan literasi yang dibuat. Klik tombol di atas untuk membuat tugas baru.
                      </p>
                    </Tile>
                  ) : (
                    assignments.map((task) => {
                      const taskSubs = assignmentSubmissions.filter((s) => s.assignment_id === task.id);
                      const isFiltered = selectedAssignmentId === task.id;

                      return (
                        <Tile
                          key={task.id}
                          tone={isFiltered ? 'primary' : 'success'}
                          className="flex flex-col justify-between gap-4"
                        >
                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <Badge category="akademik">
                                {task.target_type === 'ALL'
                                  ? 'Semua Siswa'
                                  : task.target_classes?.join(', ')}
                              </Badge>
                              <div className="flex items-center gap-2">
                                <span className="hint m-0 font-semibold">
                                  {taskSubs.length} Siswa Mengumpulkan
                                </span>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setDeletingAssignmentId(task.id)}
                                  aria-label="Hapus Tugas"
                                  className="btn-icon"
                                >
                                  <Trash size={16} weight="duotone" />
                                </Button>
                              </div>
                            </div>

                            <h4 className="list-title m-0">{task.title}</h4>
                            <p className="list-meta m-0 line-clamp-2">{task.description}</p>
                          </div>

                          <div className="pt-3 border-t border-[var(--border)] flex items-center justify-between gap-2">
                            <span className="hint m-0">
                              Deadline:{' '}
                              <strong className="text-[var(--text)]">
                                {new Date(task.due_date).toLocaleDateString('id-ID', {
                                  day: 'numeric',
                                  month: 'short',
                                  year: 'numeric',
                                })}
                              </strong>
                            </span>
                            <Button
                              variant={isFiltered ? 'primary' : 'tone'}
                              category="akademik"
                              size="sm"
                              onClick={() => setSelectedAssignmentId(isFiltered ? '' : task.id)}
                            >
                              {isFiltered ? 'Memfilter Tugas Ini' : 'Lihat Pengumpulan'}
                            </Button>
                          </div>
                        </Tile>
                      );
                    })
                  )}
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <h4 className="list-title m-0">
                      Hasil Pengumpulan Tugas Siswa (Tersambung SSO)
                    </h4>
                    {selectedAssignmentId && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setSelectedAssignmentId('')}
                      >
                        Reset Filter Tugas
                      </Button>
                    )}
                  </div>

                  {filteredAssignmentSubmissions.length === 0 ? (
                    <Tile category="siswa" className="text-center py-8">
                      <p className="list-meta m-0">
                        Belum ada siswa dari {selectedClass === 'ALL' ? 'kelas manapun' : selectedClass} yang mengumpulkan tugas untuk kriteria ini.
                      </p>
                    </Tile>
                  ) : (
                    <div className="overflow-x-auto rounded-[var(--radius-card)] border border-[var(--border)]">
                      <table className="table">
                        <thead>
                          <tr>
                            <th scope="col">Siswa (SSO)</th>
                            <th scope="col" className="text-center">Kelas</th>
                            <th scope="col">Buku yang Dibaca</th>
                            <th scope="col">Rangkuman &amp; Nilai Moral</th>
                            <th scope="col" className="text-center">Status / Nilai</th>
                            <th scope="col" className="text-center">Aksi</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredAssignmentSubmissions.map((sub) => {
                            const isGraded = sub.status === 'DINILAI' && sub.score !== null;
                            const relatedTask = assignments.find((a) => a.id === sub.assignment_id);

                            return (
                              <tr key={sub.id}>
                                <td>
                                  <div className="font-semibold text-[var(--text)]">{sub.student_name}</div>
                                  <div className="hint m-0 tabular-nums">NISN: {sub.student_nisn}</div>
                                  {relatedTask && (
                                    <div className="hint m-0 text-[var(--primary)] font-medium mt-0.5">
                                      {relatedTask.title}
                                    </div>
                                  )}
                                </td>
                                <td className="text-center">
                                  <Badge category="siswa">{sub.student_class}</Badge>
                                </td>
                                <td>
                                  <div className="font-semibold text-[var(--text)]">{sub.book_title}</div>
                                  <div className="list-meta italic">{sub.book_author}</div>
                                  <div className="hint m-0">Dibaca: {sub.pages_read} halaman</div>
                                </td>
                                <td className="max-w-xs">
                                  <p className="list-meta m-0 line-clamp-2">
                                    <strong className="text-[var(--text)]">Intisari:</strong> {sub.summary}
                                  </p>
                                  {sub.moral_value && (
                                    <p className="hint m-0 text-[var(--success)] line-clamp-1 italic mt-0.5">
                                      <strong>Refleksi:</strong> &quot;{sub.moral_value}&quot;
                                    </p>
                                  )}
                                </td>
                                <td className="text-center whitespace-nowrap">
                                  {isGraded ? (
                                    <div className="inline-flex flex-col items-center gap-0.5">
                                      <Badge category="perpus">{sub.score} / 100</Badge>
                                      <span className="hint m-0">
                                        Oleh: {sub.grader_name?.split(' ')?.[0] || 'Guru'}
                                      </span>
                                    </div>
                                  ) : (
                                    <Badge category="presensi">Menunggu Koreksi</Badge>
                                  )}
                                </td>
                                <td className="text-center whitespace-nowrap">
                                  <Button
                                    variant={isGraded ? 'secondary' : 'primary'}
                                    size="sm"
                                    onClick={() => handleOpenGradeAssignment(sub)}
                                  >
                                    {isGraded ? 'Edit Nilai' : 'Beri Nilai'}
                                  </Button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}
          </Panel>
        </div>
      </main>

      <Modal
        isOpen={openGradeResumeModal}
        onClose={() => setOpenGradeResumeModal(false)}
        title="Penilaian Resume Bacaan Siswa"
        subtitle="Beri nilai hasil rangkuman buku siswa untuk tugas literasi sekolah."
        size="sm"
      >
        <form onSubmit={handleSaveResumeGrade} className="space-y-4">
          <div className="kv-panel">
            <div className="kv-row">
              <span className="text-[var(--text-muted)]">Siswa</span>
              <strong>{selectedResume?.member_name || 'Siswa Spenspra'}</strong>
            </div>
            <div className="kv-row">
              <span className="text-[var(--text-muted)]">Buku</span>
              <strong className="text-right">{selectedResume?.book_title}</strong>
            </div>
          </div>

          <div className="field">
            <label className="label required" htmlFor="grade-resume-score">
              Skor Nilai Literasi (0 - 100)
            </label>
            <input
              id="grade-resume-score"
              type="number"
              min="0"
              max="100"
              required
              value={gradeResumeForm.score}
              onChange={(e) => setGradeResumeForm({ ...gradeResumeForm, score: e.target.value })}
              className="input font-semibold"
            />
          </div>

          <div className="field">
            <label className="label required" htmlFor="grade-resume-grader">
              Nama Guru / Korektor Penilai
            </label>
            <input
              id="grade-resume-grader"
              type="text"
              required
              value={gradeResumeForm.grader_name}
              onChange={(e) => setGradeResumeForm({ ...gradeResumeForm, grader_name: e.target.value })}
              placeholder="Contoh: Ibu Conie, S.Pd. (Wali Kelas 7B)"
              className="input"
            />
          </div>

          <div className="field">
            <label className="label" htmlFor="grade-resume-status">Status Verifikasi</label>
            <select
              id="grade-resume-status"
              value={gradeResumeForm.status}
              onChange={(e) => setGradeResumeForm({ ...gradeResumeForm, status: e.target.value })}
              className="select"
            >
              <option value="TERVERIFIKASI">Terverifikasi / Dinilai Tuntas</option>
              <option value="PERLU_REVISI">Perlu Perbaikan / Tambahan Rangkuman</option>
            </select>
          </div>

          <div className="field">
            <label className="label" htmlFor="grade-resume-notes">
              Catatan Ulasan &amp; Masukan Guru (Feedback)
            </label>
            <textarea
              id="grade-resume-notes"
              rows={3}
              value={gradeResumeForm.notes}
              onChange={(e) => setGradeResumeForm({ ...gradeResumeForm, notes: e.target.value })}
              placeholder="Tuliskan masukan apresiasi atau evaluasi untuk siswa..."
              className="textarea"
            />
          </div>

          <div className="actions justify-end pt-2">
            <Button variant="secondary" onClick={() => setOpenGradeResumeModal(false)}>
              Batal
            </Button>
            <Button type="submit" variant="primary">
              Simpan Nilai Resume
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={openGradeQuizModal}
        onClose={() => setOpenGradeQuizModal(false)}
        title="Koreksi & Penilaian Kuis Siswa"
        subtitle="Masukkan skor nilai pemahaman esai buku untuk evaluasi peminjaman."
        size="sm"
      >
        <form onSubmit={handleSaveQuizGrade} className="space-y-4">
          <div className="kv-panel">
            <div className="kv-row">
              <span className="text-[var(--text-muted)]">Siswa</span>
              <strong>{selectedQuiz?.student_name} ({selectedQuiz?.class_name})</strong>
            </div>
            <div className="kv-row">
              <span className="text-[var(--text-muted)]">Buku</span>
              <strong className="text-right">{selectedQuiz?.book_title}</strong>
            </div>
          </div>

          <div className="field">
            <label className="label required" htmlFor="grade-quiz-score">
              Skor Nilai Kuis Pemahaman (0 - 100)
            </label>
            <input
              id="grade-quiz-score"
              type="number"
              min="0"
              max="100"
              required
              value={gradeQuizForm.score}
              onChange={(e) => setGradeQuizForm({ ...gradeQuizForm, score: e.target.value })}
              className="input font-semibold"
            />
          </div>

          <div className="field">
            <label className="label required" htmlFor="grade-quiz-grader">
              Nama Guru / Wali Kelas / Korektor
            </label>
            <input
              id="grade-quiz-grader"
              type="text"
              required
              value={gradeQuizForm.grader_name}
              onChange={(e) => setGradeQuizForm({ ...gradeQuizForm, grader_name: e.target.value })}
              placeholder="Contoh: Ibu Conie, S.Pd. (Wali Kelas 7B)"
              className="input"
            />
          </div>

          <div className="field">
            <label className="label" htmlFor="grade-quiz-notes">
              Catatan Evaluasi / Masukan Kuis (Feedback)
            </label>
            <textarea
              id="grade-quiz-notes"
              rows={3}
              value={gradeQuizForm.notes}
              onChange={(e) => setGradeQuizForm({ ...gradeQuizForm, notes: e.target.value })}
              placeholder="Tuliskan catatan apresiasi atau evaluasi jawaban esai siswa..."
              className="textarea"
            />
          </div>

          <div className="actions justify-end pt-2">
            <Button variant="secondary" onClick={() => setOpenGradeQuizModal(false)}>
              Batal
            </Button>
            <Button type="submit" variant="primary">
              Simpan Nilai Kuis
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={openAddModal}
        onClose={() => setOpenAddModal(false)}
        title="Tulis Resume & Refleksi Bacaan Buku"
        size="lg"
      >
        <form onSubmit={handleCreateResume} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="field">
              <label className="label required" htmlFor="add-resume-member">
                Pilih Siswa / Anggota
              </label>
              <select
                id="add-resume-member"
                value={formData.member_id}
                onChange={(e) => setFormData({ ...formData, member_id: e.target.value })}
                className="select"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.full_name} ({m.member_code})
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label className="label required" htmlFor="add-resume-book">
                Buku yang Dibaca
              </label>
              <select
                id="add-resume-book"
                value={formData.book_id}
                onChange={(e) => setFormData({ ...formData, book_id: e.target.value })}
                className="select"
              >
                {books.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="field">
            <label className="label required" htmlFor="add-resume-title">
              Judul Ulasan / Refleksi
            </label>
            <input
              id="add-resume-title"
              type="text"
              required
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              placeholder="Contoh: Pembelajaran Kepemimpinan dan Keadilan"
              className="input"
            />
          </div>

          <div className="field">
            <label className="label required" htmlFor="add-resume-summary">
              Ringkasan Isi Buku
            </label>
            <textarea
              id="add-resume-summary"
              rows={3}
              required
              value={formData.summary}
              onChange={(e) => setFormData({ ...formData, summary: e.target.value })}
              placeholder="Tuliskan rangkuman pokok-pokok cerita atau materi yang dibahas dalam buku..."
              className="textarea"
            />
          </div>

          <div className="field">
            <label className="label required" htmlFor="add-resume-insights">
              Poin Pembelajaran / Key Insights
            </label>
            <textarea
              id="add-resume-insights"
              rows={3}
              required
              value={formData.key_insights}
              onChange={(e) => setFormData({ ...formData, key_insights: e.target.value })}
              placeholder={'1. Poin penting pertama\n2. Nilai moral atau wawasan yang didapatkan\n3. Hubungan materi dengan kehidupan sehari-hari'}
              className="textarea"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
            <div className="field">
              <label className="label" htmlFor="add-resume-quotes">
                Kutipan Favorit (Opsional)
              </label>
              <input
                id="add-resume-quotes"
                type="text"
                value={formData.favorite_quotes}
                onChange={(e) => setFormData({ ...formData, favorite_quotes: e.target.value })}
                placeholder="Kutipan kalimat yang paling berkesan dari buku..."
                className="input"
              />
            </div>

            <div className="field">
              <span className="label">Rating Kepuasan Buku</span>
              <div className="flex items-center gap-1 pt-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    aria-label={`Beri rating ${star} bintang`}
                    onClick={() => setFormData({ ...formData, rating: star })}
                    className="btn btn-ghost btn-sm btn-icon text-[var(--warning)]"
                  >
                    <Star
                      size={20}
                      weight={star <= formData.rating ? 'fill' : 'duotone'}
                    />
                  </button>
                ))}
                <span className="hint m-0 ml-1 font-semibold">({formData.rating} / 5 Bintang)</span>
              </div>
            </div>
          </div>

          <div className="actions justify-end pt-2">
            <Button variant="secondary" onClick={() => setOpenAddModal(false)}>
              Batal
            </Button>
            <Button type="submit" variant="primary">
              Simpan Resume
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={openCreateAssignmentModal}
        onClose={() => setOpenCreateAssignmentModal(false)}
        title="Buat Tugas Kegiatan Literasi Siswa"
        subtitle="Tentukan judul kegiatan membaca, sasaran kelas yang ditugaskan, dan batas waktu pengumpulan."
        size="lg"
      >
        <form onSubmit={handleCreateAssignmentSubmit} className="space-y-4">
          <div className="field">
            <label className="label required" htmlFor="create-task-title">
              Judul Kegiatan Literasi
            </label>
            <input
              id="create-task-title"
              type="text"
              required
              placeholder="Misal: Literasi Bersama: Mengulas Tokoh Inspiratif & Sejarah Bangsa"
              value={createAssignmentForm.title}
              onChange={(e) =>
                setCreateAssignmentForm({ ...createAssignmentForm, title: e.target.value })
              }
              className="input"
            />
          </div>

          <div className="field">
            <span className="label required">Target Sasaran Siswa (Kelas)</span>
            <div className="kv-panel grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="check">
                <input
                  type="radio"
                  name="target_type"
                  value="ALL"
                  checked={createAssignmentForm.target_type === 'ALL'}
                  onChange={() =>
                    setCreateAssignmentForm({
                      ...createAssignmentForm,
                      target_type: 'ALL',
                      target_classes: ['Semua Kelas'],
                    })
                  }
                />
                <span>Semua Siswa (Seluruh Kelas)</span>
              </label>

              <label className="check">
                <input
                  type="radio"
                  name="target_type"
                  value="GRADE"
                  checked={createAssignmentForm.target_type === 'GRADE'}
                  onChange={() =>
                    setCreateAssignmentForm({
                      ...createAssignmentForm,
                      target_type: 'GRADE',
                    })
                  }
                />
                <span>Per Tingkat (7 / 8 / 9)</span>
              </label>

              <label className="check">
                <input
                  type="radio"
                  name="target_type"
                  value="SPECIFIC"
                  checked={createAssignmentForm.target_type === 'SPECIFIC'}
                  onChange={() =>
                    setCreateAssignmentForm({
                      ...createAssignmentForm,
                      target_type: 'SPECIFIC',
                      target_classes: ['Kelas 7A'],
                    })
                  }
                />
                <span>Pilih Kelas Tertentu</span>
              </label>
            </div>

            {createAssignmentForm.target_type === 'GRADE' && (
              <Tile category="akademik" className="flex flex-wrap items-center gap-4 mt-2">
                <span className="list-title">Pilih Tingkat Angkatan:</span>
                {['7', '8', '9'].map((grade) => (
                  <label key={grade} className="check">
                    <input
                      type="radio"
                      name="selected_grade"
                      value={grade}
                      checked={createAssignmentForm.selected_grade === grade}
                      onChange={(e) =>
                        setCreateAssignmentForm({
                          ...createAssignmentForm,
                          selected_grade: e.target.value,
                        })
                      }
                    />
                    <span>Kelas {grade} ({grade}A - {grade}F)</span>
                  </label>
                ))}
              </Tile>
            )}

            {createAssignmentForm.target_type === 'SPECIFIC' && (
              <div className="kv-panel mt-2">
                <span className="hint m-0 font-semibold">Centang kelas yang ditugaskan:</span>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {AVAILABLE_CLASSES.map((cls) => {
                    const isChecked = createAssignmentForm.target_classes.includes(cls);
                    return (
                      <label key={cls} className="check">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setCreateAssignmentForm({
                                ...createAssignmentForm,
                                target_classes: [...createAssignmentForm.target_classes, cls],
                              });
                            } else {
                              setCreateAssignmentForm({
                                ...createAssignmentForm,
                                target_classes: createAssignmentForm.target_classes.filter(
                                  (c) => c !== cls
                                ),
                              });
                            }
                          }}
                        />
                        <span>{cls.replace('Kelas ', '')}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="field">
            <label className="label required" htmlFor="create-task-due">
              Batas Waktu Pengumpulan (Deadline)
            </label>
            <input
              id="create-task-due"
              type="datetime-local"
              required
              value={createAssignmentForm.due_date}
              onChange={(e) =>
                setCreateAssignmentForm({ ...createAssignmentForm, due_date: e.target.value })
              }
              className="input"
            />
          </div>

          <div className="field">
            <label className="label required" htmlFor="create-task-desc">
              Instruksi &amp; Petunjuk Bacaan Siswa
            </label>
            <textarea
              id="create-task-desc"
              rows={3}
              required
              placeholder="Tuliskan panduan kegiatan, misalnya jenis buku yang perlu dibaca, jumlah halaman minimal, dan poin refleksi yang diharapkan..."
              value={createAssignmentForm.description}
              onChange={(e) =>
                setCreateAssignmentForm({ ...createAssignmentForm, description: e.target.value })
              }
              className="textarea"
            />
          </div>

          <div className="actions justify-end pt-2">
            <Button variant="secondary" onClick={() => setOpenCreateAssignmentModal(false)}>
              Batal
            </Button>
            <Button type="submit" variant="primary">
              Simpan &amp; Siarkan Tugas Literasi
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={openGradeAssignmentModal}
        onClose={() => setOpenGradeAssignmentModal(false)}
        title="Penilaian Tugas Literasi Siswa"
        subtitle="Beri nilai hasil bacaan siswa dan tuliskan catatan evaluasi untuk siswa."
        size="sm"
      >
        <form onSubmit={handleSaveGradeAssignment} className="space-y-4">
          <div className="kv-panel">
            <div className="kv-row">
              <strong>{selectedAssignmentSub?.student_name}</strong>
              <Badge category="siswa">{selectedAssignmentSub?.student_class}</Badge>
            </div>
            <div className="kv-row">
              <span className="text-[var(--text-muted)]">NISN</span>
              <span className="tabular-nums">{selectedAssignmentSub?.student_nisn}</span>
            </div>
            <div className="kv-row">
              <span className="text-[var(--text-muted)]">Buku</span>
              <span className="text-right">
                {selectedAssignmentSub?.book_title} ({selectedAssignmentSub?.book_author}) ·{' '}
                <strong>{selectedAssignmentSub?.pages_read} Halaman</strong>
              </span>
            </div>
          </div>

          <Tile category="akademik" className="space-y-3">
            <div>
              <span className="list-title block">Intisari Bacaan Siswa</span>
              <p className="list-meta m-0 mt-1">{selectedAssignmentSub?.summary}</p>
            </div>
            {selectedAssignmentSub?.moral_value && (
              <div className="pt-2 border-t border-[var(--border)]">
                <span className="list-title block">Refleksi Nilai Keteladanan</span>
                <p className="list-meta m-0 mt-1 italic">
                  &quot;{selectedAssignmentSub?.moral_value}&quot;
                </p>
              </div>
            )}
          </Tile>

          <div className="field">
            <label className="label required" htmlFor="grade-task-score">
              Skor Nilai Literasi (0 - 100)
            </label>
            <input
              id="grade-task-score"
              type="number"
              min="0"
              max="100"
              required
              value={gradeAssignmentForm.score}
              onChange={(e) =>
                setGradeAssignmentForm({ ...gradeAssignmentForm, score: e.target.value })
              }
              className="input font-semibold"
            />
          </div>

          <div className="field">
            <label className="label required" htmlFor="grade-task-notes">
              Catatan Masukan / Apresiasi Guru
            </label>
            <textarea
              id="grade-task-notes"
              rows={3}
              required
              value={gradeAssignmentForm.teacher_notes}
              onChange={(e) =>
                setGradeAssignmentForm({ ...gradeAssignmentForm, teacher_notes: e.target.value })
              }
              placeholder="Berikan masukan konstruktif untuk memotivasi minat baca siswa..."
              className="textarea"
            />
          </div>

          <div className="field">
            <label className="label required" htmlFor="grade-task-grader">
              Nama Guru / Petugas Penilai
            </label>
            <input
              id="grade-task-grader"
              type="text"
              required
              value={gradeAssignmentForm.grader_name}
              onChange={(e) =>
                setGradeAssignmentForm({ ...gradeAssignmentForm, grader_name: e.target.value })
              }
              className="input"
            />
          </div>

          <div className="actions justify-end pt-2">
            <Button variant="secondary" onClick={() => setOpenGradeAssignmentModal(false)}>
              Batal
            </Button>
            <Button type="submit" variant="primary">
              Simpan Nilai Tugas
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deletingAssignmentId)}
        title="Hapus kegiatan literasi?"
        message="Kegiatan literasi yang dihapus tidak dapat dikembalikan."
        confirmText="Hapus Kegiatan"
        cancelText="Batal"
        isDanger
        onCancel={() => setDeletingAssignmentId('')}
        onConfirm={confirmDeleteAssignment}
      />
    </div>
  );
}
