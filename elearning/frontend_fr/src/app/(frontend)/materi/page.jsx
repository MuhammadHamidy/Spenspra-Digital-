'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  BookOpenText,
  Books,
  Calculator,
  CheckCircle,
  ClipboardText,
  DownloadSimple,
  Flask,
  GlobeHemisphereWest,
  HandsPraying,
  Laptop,
  Palette,
  PlayCircle,
  Plus,
  Scales,
  SneakerMove,
  Timer,
  Translate,
} from '@phosphor-icons/react';
import Modal from '@/components/Modal';
import StatusBadge from '@/components/StatusBadge';
import { Badge, Button, PageHeader, Panel, StatCard, Tile } from '@/components/ui';
import { useRevealOnScroll } from '@/components/MotionPrimitives';
import { elearningApi } from '@/lib/elearningApi';
import { tokenStorage } from '@/lib/common/tokenStorage';

function getSubjectIcon(subj) {
  const code = String(subj?.code || '').toUpperCase();
  const name = String(subj?.name || '').toLowerCase();

  if (code.includes('MAT') || name.includes('matematika')) {
    return <Calculator size={22} weight="duotone" aria-hidden="true" />;
  }
  if (code.includes('IPA') || name.includes('alam') || name.includes('biologi') || name.includes('fisika')) {
    return <Flask size={22} weight="duotone" aria-hidden="true" />;
  }
  if (code.includes('IPS') || name.includes('sosial') || name.includes('geografi') || name.includes('sejarah')) {
    return <GlobeHemisphereWest size={22} weight="duotone" aria-hidden="true" />;
  }
  if (code.includes('IND') || code.includes('ING') || code.includes('BAJ') || name.includes('bahasa')) {
    return <Translate size={22} weight="duotone" aria-hidden="true" />;
  }
  if (code.includes('PPK') || code.includes('PKN') || name.includes('pancasila') || name.includes('kewarganegaraan')) {
    return <Scales size={22} weight="duotone" aria-hidden="true" />;
  }
  if (code.includes('INF') || code.includes('TIK') || name.includes('informatika')) {
    return <Laptop size={22} weight="duotone" aria-hidden="true" />;
  }
  if (code.includes('SBD') || code.includes('SEN') || name.includes('seni') || name.includes('prakarya')) {
    return <Palette size={22} weight="duotone" aria-hidden="true" />;
  }
  if (code.includes('PJK') || code.includes('PJOK') || name.includes('olahraga') || name.includes('jasmani')) {
    return <SneakerMove size={22} weight="duotone" aria-hidden="true" />;
  }
  if (code.includes('PAI') || code.includes('AGM') || name.includes('agama')) {
    return <HandsPraying size={22} weight="duotone" aria-hidden="true" />;
  }
  return <BookOpenText size={22} weight="duotone" aria-hidden="true" />;
}

function getSubjectTone(subj) {
  return subj?.category === 'Muatan Lokal' ? 'info' : 'primary';
}

export default function MaterialsAndSubjectHubPage() {
  const router = useRouter();
  const { ref: subjectRevealRef, visible: subjectsVisible } = useRevealOnScroll(0);
  const [user, setUser] = useState(null);
  const [subjects, setSubjects] = useState([]);
  const [classes, setClasses] = useState([]);
  const [materials, setMaterials] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [exams, setExams] = useState([]);
  const [loading, setLoading] = useState(true);

  // Navigation State: null = list of mapel cards, object = active subject detail
  const [selectedSubject, setSelectedSubject] = useState(null);
  const [activeTab, setActiveTab] = useState('MATERI'); // 'MATERI' | 'TUGAS' | 'UJIAN'

  // Filter & Search on Mapel Cards
  const [searchMapel, setSearchMapel] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');

  // Modals for Students & Viewers
  const [activeVideoModal, setActiveVideoModal] = useState(null);
  const [activeSubmitModal, setActiveSubmitModal] = useState(null);
  const [submissionNotes, setSubmissionNotes] = useState('');
  const [submissionFile, setSubmissionFile] = useState('');
  const [isSubmittingTask, setIsSubmittingTask] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState('');

  // Exam Token Modal for Students
  const [activeExamModal, setActiveExamModal] = useState(null);
  const [inputToken, setInputToken] = useState('');
  const [tokenError, setTokenError] = useState('');

  // Modals for Teachers (Guru)
  const [isCreateMaterialOpen, setIsCreateMaterialOpen] = useState(false);
  const [matTitle, setMatTitle] = useState('');
  const [matSubject, setMatSubject] = useState('');
  const [matSubjectCode, setMatSubjectCode] = useState('');
  const [matClass, setMatClass] = useState('7A');
  const [matType, setMatType] = useState('PDF');
  const [matDescription, setMatDescription] = useState('');
  const [matFileUrl, setMatFileUrl] = useState('');
  const [isSavingMaterial, setIsSavingMaterial] = useState(false);

  const [isCreateAssignmentOpen, setIsCreateAssignmentOpen] = useState(false);
  const [tugTitle, setTugTitle] = useState('');
  const [tugSubject, setTugSubject] = useState('');
  const [tugSubjectCode, setTugSubjectCode] = useState('');
  const [tugClass, setTugClass] = useState('7A');
  const [tugDueDate, setTugDueDate] = useState('');
  const [tugMaxScore, setTugMaxScore] = useState(100);
  const [tugDescription, setTugDescription] = useState('');
  const [isSavingAssignment, setIsSavingAssignment] = useState(false);

  const [isCreateExamOpen, setIsCreateExamOpen] = useState(false);
  const [exTitle, setExTitle] = useState('');
  const [exSubject, setExSubject] = useState('');
  const [exSubjectCode, setExSubjectCode] = useState('');
  const [exClass, setExClass] = useState('7A');
  const [exDuration, setExDuration] = useState(60);
  const [exToken, setExToken] = useState('');
  const [exViolations, setExViolations] = useState(3);
  const [exDescription, setExDescription] = useState('');
  const [isSavingExam, setIsSavingExam] = useState(false);

  useEffect(() => {
    const u = tokenStorage.getUser();
    setUser(u);
    loadAllData();
  }, []);

  const loadAllData = async () => {
    setLoading(true);
    try {
      const [subjList, matList, assList, exmList, clsList] = await Promise.all([
        elearningApi.getSubjects(),
        elearningApi.getMaterials(),
        elearningApi.getAssignments(),
        elearningApi.getExams(),
        elearningApi.getClasses(),
      ]);
      setSubjects(subjList || []);
      setMaterials(matList || []);
      setAssignments(assList || []);
      setExams(exmList || []);
      setClasses(clsList || []);
    } catch (err) {
      console.error('Failed to load learning data:', err);
    } finally {
      setLoading(false);
    }
  };

  // Role helpers
  const role = String(user?.roleName || user?.role || user?.role_name || '').toUpperCase();
  const isSiswa = role.includes('SISWA') || role.includes('STUDENT');
  const isGuru = !isSiswa && !role.includes('KEPALA');

  // Matcher helper between an item (material/assignment/exam) and a subject
  const matchesSubject = (item, subj) => {
    if (!item || !subj) return false;
    const itemSubjName = (item.subject || '').trim().toLowerCase();
    const itemSubjCode = (item.subjectCode || '').trim().toUpperCase();
    const targetName = (subj.name || '').trim().toLowerCase();
    const targetCode = (subj.code || '').trim().toUpperCase();

    return (
      (targetName && itemSubjName === targetName) ||
      (targetCode && itemSubjCode === targetCode) ||
      (targetName && itemSubjName.includes(targetName)) ||
      (targetCode && itemSubjName.includes(targetCode))
    );
  };

  // Compute counters per subject
  const subjectStats = useMemo(() => {
    const stats = {};
    const safeSubjs = Array.isArray(subjects) ? subjects : [];
    const safeMats = Array.isArray(materials) ? materials : [];
    const safeAss = Array.isArray(assignments) ? assignments : [];
    const safeExms = Array.isArray(exams) ? exams : [];

    safeSubjs.forEach((subj) => {
      const matCount = safeMats.filter((m) => matchesSubject(m, subj)).length;
      const assCount = safeAss.filter((a) => matchesSubject(a, subj)).length;
      const exmCount = safeExms.filter((e) => matchesSubject(e, subj)).length;
      stats[subj.code] = { matCount, assCount, exmCount };
    });
    return stats;
  }, [subjects, materials, assignments, exams]);

  // Filtered Subject Cards
  const filteredSubjects = useMemo(() => {
    const safeSubjs = Array.isArray(subjects) ? subjects : [];
    return safeSubjs.filter((s) => {
      const matchCat = categoryFilter === 'ALL' || s.category === categoryFilter;
      const q = searchMapel.toLowerCase();
      const matchQuery =
        s.name.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q) ||
        (s.description && s.description.toLowerCase().includes(q));

      return matchCat && matchQuery;
    });
  }, [subjects, categoryFilter, searchMapel]);

  // Selected Subject Data
  const currentSubjectMaterials = useMemo(() => {
    if (!selectedSubject) return [];
    const safeMats = Array.isArray(materials) ? materials : [];
    return safeMats.filter((m) => matchesSubject(m, selectedSubject));
  }, [selectedSubject, materials]);

  const currentSubjectAssignments = useMemo(() => {
    if (!selectedSubject) return [];
    const safeAss = Array.isArray(assignments) ? assignments : [];
    return safeAss.filter((a) => matchesSubject(a, selectedSubject));
  }, [selectedSubject, assignments]);

  const currentSubjectExams = useMemo(() => {
    if (!selectedSubject) return [];
    const safeExms = Array.isArray(exams) ? exams : [];
    return safeExms.filter((e) => matchesSubject(e, selectedSubject));
  }, [selectedSubject, exams]);

  // Form open helpers for Guru
  const handleOpenCreateMaterial = (defaultSubj = null) => {
    const target = defaultSubj || selectedSubject || subjects[0] || { name: 'Matematika', code: 'MAT' };
    setMatTitle('');
    setMatSubject(target.name);
    setMatSubjectCode(target.code);
    setMatClass('7A');
    setMatType('PDF');
    setMatDescription('');
    setMatFileUrl('');
    setIsCreateMaterialOpen(true);
  };

  const handleOpenCreateAssignment = (defaultSubj = null) => {
    const target = defaultSubj || selectedSubject || subjects[0] || { name: 'Matematika', code: 'MAT' };
    setTugTitle('');
    setTugSubject(target.name);
    setTugSubjectCode(target.code);
    setTugClass('7A');
    setTugDueDate(new Date(Date.now() + 1000 * 60 * 60 * 24 * 5).toISOString().slice(0, 16));
    setTugMaxScore(100);
    setTugDescription('');
    setIsCreateAssignmentOpen(true);
  };

  const handleOpenCreateExam = (defaultSubj = null) => {
    const target = defaultSubj || selectedSubject || subjects[0] || { name: 'Matematika', code: 'MAT' };
    setExTitle('');
    setExSubject(target.name);
    setExSubjectCode(target.code);
    setExClass('7A');
    setExDuration(60);
    setExToken(Math.random().toString(36).substring(2, 8).toUpperCase());
    setExViolations(3);
    setExDescription('');
    setIsCreateExamOpen(true);
  };

  // Submit Handlers for Guru
  const handleSaveMaterial = async (e) => {
    e.preventDefault();
    if (!matTitle.trim()) {
      alert('Judul materi wajib diisi!');
      return;
    }
    setIsSavingMaterial(true);
    try {
      await elearningApi.createMaterial({
        title: matTitle,
        subject: matSubject,
        subjectCode: matSubjectCode,
        className: matClass,
        teacherName: user?.fullName || user?.full_name || 'Bapak/Ibu Guru',
        type: matType,
        description: matDescription,
        fileUrl: matFileUrl || (matType === 'VIDEO' ? 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' : '/docs/modul-pembelajaran.pdf'),
        fileName: matType === 'VIDEO' ? null : `${matTitle.replace(/\s+/g, '_')}.pdf`,
      });
      setIsCreateMaterialOpen(false);
      loadAllData();
      alert('Materi pembelajaran berhasil ditambahkan!');
    } catch (err) {
      alert('Gagal menambah materi: ' + err.message);
    } finally {
      setIsSavingMaterial(false);
    }
  };

  const handleSaveAssignment = async (e) => {
    e.preventDefault();
    if (!tugTitle.trim()) {
      alert('Judul tugas wajib diisi!');
      return;
    }
    setIsSavingAssignment(true);
    try {
      await elearningApi.createAssignment({
        title: tugTitle,
        subject: tugSubject,
        subjectCode: tugSubjectCode,
        className: tugClass,
        teacherName: user?.fullName || user?.full_name || 'Bapak/Ibu Guru',
        dueDate: new Date(tugDueDate).toISOString(),
        maxScore: Number(tugMaxScore) || 100,
        description: tugDescription,
        totalStudents: 32,
      });
      setIsCreateAssignmentOpen(false);
      loadAllData();
      alert('Tugas mandiri berhasil dibuat!');
    } catch (err) {
      alert('Gagal membuat tugas: ' + err.message);
    } finally {
      setIsSavingAssignment(false);
    }
  };

  const handleSaveExam = async (e) => {
    e.preventDefault();
    if (!exTitle.trim() || !exToken.trim()) {
      alert('Judul dan Token Ujian wajib diisi!');
      return;
    }
    setIsSavingExam(true);
    try {
      await elearningApi.createExam({
        title: exTitle,
        subject: exSubject,
        subjectCode: exSubjectCode,
        className: exClass,
        teacherName: user?.fullName || user?.full_name || 'Bapak/Ibu Guru',
        token: exToken.trim().toUpperCase(),
        durationMinutes: Number(exDuration) || 60,
        totalQuestions: 5,
        maxViolations: Number(exViolations) || 3,
        startTime: new Date().toISOString(),
        endTime: new Date(Date.now() + 1000 * 60 * 60 * 24 * 7).toISOString(),
        description: exDescription,
      });
      setIsCreateExamOpen(false);
      loadAllData();
      alert('Jadwal ujian berhasil diterbitkan! Guru dapat menyusun butir soal di menu e-Ujian.');
    } catch (err) {
      alert('Gagal menerbitkan ujian: ' + err.message);
    } finally {
      setIsSavingExam(false);
    }
  };

  // Student Actions
  const handleOpenSubmitAssignment = (item) => {
    setActiveSubmitModal(item);
    setSubmissionNotes('');
    setSubmissionFile('');
    setSubmitSuccess('');
  };

  const handleSubmitAssignment = async (e) => {
    e.preventDefault();
    if (!submissionNotes.trim() && !submissionFile.trim()) {
      alert('Harap masukkan catatan jawaban atau tautan berkas tugas!');
      return;
    }
    setIsSubmittingTask(true);
    try {
      await elearningApi.submitAssignment(activeSubmitModal.id, {
        studentId: user?.id || 'std-demo',
        studentName: user?.fullName || user?.full_name || 'Siswa Spenspra',
        notes: submissionNotes,
        fileUrl: submissionFile,
      });
      setSubmitSuccess('Tugas berhasil dikumpulkan!');
      setTimeout(() => {
        setActiveSubmitModal(null);
        loadAllData();
      }, 1200);
    } catch (err) {
      alert('Gagal mengumpulkan: ' + err.message);
    } finally {
      setIsSubmittingTask(false);
    }
  };

  const handleStartExam = (exam) => {
    setActiveExamModal(exam);
    setInputToken('');
    setTokenError('');
  };

  const handleVerifyExamToken = (e) => {
    e.preventDefault();
    if (!inputToken.trim()) {
      setTokenError('Token tidak boleh kosong!');
      return;
    }
    if (activeExamModal.token && inputToken.trim().toUpperCase() !== activeExamModal.token.toUpperCase()) {
      setTokenError('Token ujian salah! Silakan tanyakan kepada pengawas atau guru.');
      return;
    }
    // Valid token, navigate to CBT session
    router.push(`/ujian/${activeExamModal.id}?token=${encodeURIComponent(inputToken.trim().toUpperCase())}`);
  };

  const getTypeBadge = (type) => {
    switch (type) {
      case 'VIDEO':
        return <Badge tone="primary">Video Edukasi</Badge>;
      case 'SLIDE':
        return <Badge tone="warning">Slide Presentasi</Badge>;
      case 'PDF':
      default:
        return <Badge tone="info">Modul / Buku PDF</Badge>;
    }
  };

  return (
    <div ref={subjectRevealRef} className="page">
      {/* ================= VIEW 1: GRID KARTU MATA PELAJARAN ================= */}
      {!selectedSubject ? (
        <div className="space-y-6">
          {/* Header */}
          <PageHeader
            badge="Ruang Belajar Digital"
            category="elearning"
            metaBadges={[{ label: 'SMPN 1 Prambon', tone: 'info' }]}
            title="Materi & Mata Pelajaran"
            keyword="Mata Pelajaran"
            subtitle="Pilih kartu mata pelajaran di bawah untuk mengakses modul materi, tugas pengerjaan, dan jadwal kuis/ujian."
            actions={
              isGuru ? (
                <div className="actions">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => handleOpenCreateMaterial()}
                    startIcon={<Plus size={16} weight="duotone" aria-hidden="true" />}
                  >
                    + Materi
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleOpenCreateAssignment()}
                    startIcon={<ClipboardText size={16} weight="duotone" aria-hidden="true" />}
                  >
                    + Tugas
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleOpenCreateExam()}
                    startIcon={<Timer size={16} weight="duotone" aria-hidden="true" />}
                  >
                    + Ujian
                  </Button>
                </div>
              ) : null
            }
          />

          {/* Ringkasan Statistik Pembelajaran */}
          <section className="stats-grid" aria-label="Ringkasan Ruang Belajar">
            <StatCard
              label="Mata Pelajaran"
              value={subjects.length}
              hint="Kurikulum aktif"
              tone="primary"
              loading={loading}
              icon={<Books size={24} weight="duotone" aria-hidden="true" />}
            />
            <StatCard
              label="Modul Materi"
              value={materials.length}
              hint="Dokumen, slide, & video"
              tone="info"
              loading={loading}
              icon={<BookOpenText size={24} weight="duotone" aria-hidden="true" />}
            />
            <StatCard
              label="Tugas Kelas"
              value={assignments.length}
              hint="Penugasan mandiri"
              tone="warning"
              loading={loading}
              icon={<ClipboardText size={24} weight="duotone" aria-hidden="true" />}
            />
            <StatCard
              label="Jadwal e-Ujian"
              value={exams.length}
              hint="Kuis & evaluasi CBT"
              tone="success"
              loading={loading}
              icon={<Timer size={24} weight="duotone" aria-hidden="true" />}
            />
          </section>

          {/* Filter, Pencarian, dan Daftar Kartu Mata Pelajaran */}
          <Panel
            title="Daftar Mata Pelajaran"
            subtitle="Saring berdasarkan kategori kelompok atau cari nama dan kode mapel."
            icon={<Books size={20} weight="duotone" aria-hidden="true" />}
            badges={<Badge tone="info">{filteredSubjects.length} Mapel</Badge>}
          >
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={categoryFilter === 'ALL'}
                  onClick={() => setCategoryFilter('ALL')}
                  className={`tab ${categoryFilter === 'ALL' ? 'is-active' : ''}`}
                >
                  Semua Kategori ({subjects.length})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={categoryFilter === 'Umum'}
                  onClick={() => setCategoryFilter('Umum')}
                  className={`tab ${categoryFilter === 'Umum' ? 'is-active' : ''}`}
                >
                  Kelompok Umum
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={categoryFilter === 'Muatan Lokal'}
                  onClick={() => setCategoryFilter('Muatan Lokal')}
                  className={`tab ${categoryFilter === 'Muatan Lokal' ? 'is-active' : ''}`}
                >
                  Muatan Lokal
                </button>
              </div>

              <div className="w-full md:w-72 shrink-0">
                <input
                  type="search"
                  placeholder="Cari mata pelajaran atau kode..."
                  aria-label="Cari mata pelajaran atau kode"
                  value={searchMapel}
                  onChange={(e) => setSearchMapel(e.target.value)}
                  className="input"
                />
              </div>
            </div>

            {loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <div key={i} className="skeleton h-44" />
                ))}
              </div>
            ) : filteredSubjects.length === 0 ? (
              <div className="kv-panel items-center text-center py-8">
                <div className="list-title">Tidak ada mata pelajaran yang cocok</div>
                <p className="hint m-0">
                  Ubah kata kunci pencarian atau bersihkan filter kategori.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredSubjects.map((subj, idx) => {
                  const stat = subjectStats[subj.code] || { matCount: 0, assCount: 0, exmCount: 0 };
                  const subjTone = getSubjectTone(subj);
                  return (
                    <Tile
                      key={subj.id || subj.code}
                      tone={subjTone}
                      interactive
                      onClick={() => {
                        setSelectedSubject(subj);
                        setActiveTab('MATERI');
                      }}
                      className={`flex flex-col justify-between gap-4 reveal ${subjectsVisible ? 'is-visible' : ''} reveal-d${idx % 12}`}
                    >
                      <div className="space-y-3 min-w-0">
                        {/* Top Bar: Icon & Category */}
                        <div className="flex items-center justify-between gap-2">
                          <span className="tile__icon" aria-hidden="true">
                            {getSubjectIcon(subj)}
                          </span>
                          <div className="actions">
                            <Badge tone={subjTone} useToneVar>
                              {subj.code}
                            </Badge>
                            <Badge tone="info">{subj.category || 'Umum'}</Badge>
                          </div>
                        </div>

                        {/* Title & Description */}
                        <div className="min-w-0">
                          <h3 className="card-title m-0">{subj.name}</h3>
                          <p className="card-subtitle line-clamp-2">
                            {subj.description || 'Mata pelajaran resmi SMPN 1 Prambon sesuai capaian pembelajaran.'}
                          </p>
                        </div>
                      </div>

                      {/* Stats Counters & Action */}
                      <div className="space-y-3 w-full">
                        <div className="grid grid-cols-3 gap-2 text-center">
                          <div className="kv-panel p-2 gap-1">
                            <div className="stat-label">Materi</div>
                            <div className="list-title">{stat.matCount}</div>
                          </div>
                          <div className="kv-panel p-2 gap-1">
                            <div className="stat-label">Tugas</div>
                            <div className="list-title">{stat.assCount}</div>
                          </div>
                          <div className="kv-panel p-2 gap-1">
                            <div className="stat-label">Ujian</div>
                            <div className="list-title">{stat.exmCount}</div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <span className="list-title">Buka Ruang Belajar</span>
                          <ArrowRight size={16} weight="duotone" aria-hidden="true" />
                        </div>
                      </div>
                    </Tile>
                  );
                })}
              </div>
            )}
          </Panel>
        </div>
      ) : (
        /* ================= VIEW 2: DETAIL RUANG BELAJAR MAPEL TERPILIH ================= */
        <div className="space-y-6">
          {/* Header with Back Button */}
          <PageHeader
            badge={selectedSubject.code}
            tone={getSubjectTone(selectedSubject)}
            metaBadges={[
              { label: selectedSubject.category || 'Kurikulum Merdeka', tone: 'info' },
            ]}
            title={selectedSubject.name}
            subtitle={selectedSubject.description || 'Mata pelajaran resmi SMPN 1 Prambon sesuai capaian pembelajaran.'}
            backAction={
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setSelectedSubject(null)}
                startIcon={<ArrowLeft size={16} weight="duotone" aria-hidden="true" />}
              >
                Kembali ke Daftar Mata Pelajaran
              </Button>
            }
            actions={
              isGuru ? (
                <div className="actions">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => handleOpenCreateMaterial(selectedSubject)}
                    startIcon={<Plus size={16} weight="duotone" aria-hidden="true" />}
                  >
                    + Tambah Materi Mapel Ini
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleOpenCreateAssignment(selectedSubject)}
                    startIcon={<ClipboardText size={16} weight="duotone" aria-hidden="true" />}
                  >
                    + Beri Tugas Mapel Ini
                  </Button>
                </div>
              ) : null
            }
          />

          {/* Content Panel with Navigation Tabs */}
          <Panel
            title="Ruang Belajar Mata Pelajaran"
            subtitle="Akses modul pembelajaran, lembar tugas, serta jadwal kuis dan ujian CBT."
            icon={getSubjectIcon(selectedSubject)}
            badges={
              <Badge tone="primary">
                {currentSubjectMaterials.length + currentSubjectAssignments.length + currentSubjectExams.length} Item
              </Badge>
            }
          >
            {/* Navigation Tabs */}
            <div className="tabs overflow-x-auto" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'MATERI'}
                onClick={() => setActiveTab('MATERI')}
                className={`tab ${activeTab === 'MATERI' ? 'is-active' : ''}`}
              >
                <BookOpen size={16} weight="duotone" aria-hidden="true" />
                <span>Modul &amp; Materi</span>
                <Badge tone={activeTab === 'MATERI' ? 'primary' : 'info'}>
                  {currentSubjectMaterials.length}
                </Badge>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'TUGAS'}
                onClick={() => setActiveTab('TUGAS')}
                className={`tab ${activeTab === 'TUGAS' ? 'is-active' : ''}`}
              >
                <ClipboardText size={16} weight="duotone" aria-hidden="true" />
                <span>Tugas &amp; PR</span>
                <Badge tone={activeTab === 'TUGAS' ? 'primary' : 'info'}>
                  {currentSubjectAssignments.length}
                </Badge>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'UJIAN'}
                onClick={() => setActiveTab('UJIAN')}
                className={`tab ${activeTab === 'UJIAN' ? 'is-active' : ''}`}
              >
                <Timer size={16} weight="duotone" aria-hidden="true" />
                <span>e-Ujian &amp; Kuis CBT</span>
                <Badge tone={activeTab === 'UJIAN' ? 'primary' : 'info'}>
                  {currentSubjectExams.length}
                </Badge>
              </button>
            </div>

            {/* ================= TAB 1: MATERI ================= */}
            {activeTab === 'MATERI' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="section-heading">
                    Daftar Materi Pembelajaran ({currentSubjectMaterials.length})
                  </h2>
                  {isGuru && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleOpenCreateMaterial(selectedSubject)}
                    >
                      + Tambah Materi Baru
                    </Button>
                  )}
                </div>

                {currentSubjectMaterials.length === 0 ? (
                  <Tile tone="info" className="text-center space-y-3">
                    <div className="list-title">Belum ada materi untuk mata pelajaran ini</div>
                    <p className="hint max-w-md mx-auto">
                      Bapak/Ibu Guru pengampu belum mengunggah dokumen modul atau video pembelajaran untuk mata pelajaran ini.
                    </p>
                    {isGuru && (
                      <div>
                        <Button
                          variant="tone"
                          tone="primary"
                          size="sm"
                          onClick={() => handleOpenCreateMaterial(selectedSubject)}
                        >
                          Unggah Materi Sekarang
                        </Button>
                      </div>
                    )}
                  </Tile>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {currentSubjectMaterials.map((item) => {
                      const matTone =
                        item.type === 'VIDEO'
                          ? 'primary'
                          : item.type === 'SLIDE'
                            ? 'warning'
                            : 'info';
                      return (
                        <Tile
                          key={item.id}
                          tone={matTone}
                          className="flex flex-col justify-between gap-4"
                        >
                          <div className="space-y-3 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <Badge tone="primary">
                                Kelas {item.className || 'Semua'}
                              </Badge>
                              {getTypeBadge(item.type)}
                            </div>

                            <h3 className="card-title m-0 line-clamp-2">{item.title}</h3>

                            <p className="card-subtitle line-clamp-3">
                              {item.description || 'Pelajari materi ini dengan saksama untuk mendukung pemahaman topik.'}
                            </p>

                            <div className="kv-panel p-3">
                              <div className="kv-row">
                                <span className="list-meta truncate">
                                  Oleh: {item.teacherName || 'Guru Pengampu'}
                                </span>
                                <span className="list-meta shrink-0">
                                  {item.createdAt
                                    ? new Date(item.createdAt).toLocaleDateString('id-ID', {
                                        day: 'numeric',
                                        month: 'short',
                                      })
                                    : 'Baru'}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div>
                            {item.type === 'VIDEO' ? (
                              <Button
                                variant="tone"
                                tone={matTone}
                                size="sm"
                                className="w-full"
                                onClick={() => setActiveVideoModal(item)}
                                startIcon={<PlayCircle size={16} weight="duotone" aria-hidden="true" />}
                              >
                                Tonton Video
                              </Button>
                            ) : (
                              <Button
                                variant="tone"
                                tone={matTone}
                                size="sm"
                                className="w-full"
                                href={item.fileUrl || '#'}
                                external
                                startIcon={<DownloadSimple size={16} weight="duotone" aria-hidden="true" />}
                              >
                                Unduh Dokumen Modul
                              </Button>
                            )}
                          </div>
                        </Tile>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* ================= TAB 2: TUGAS ================= */}
            {activeTab === 'TUGAS' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="section-heading">
                    Daftar Tugas &amp; PR ({currentSubjectAssignments.length})
                  </h2>
                  {isGuru && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleOpenCreateAssignment(selectedSubject)}
                    >
                      + Beri Tugas Baru
                    </Button>
                  )}
                </div>

                {currentSubjectAssignments.length === 0 ? (
                  <Tile tone="info" className="text-center space-y-3">
                    <div className="list-title">Tidak ada tugas aktif untuk mata pelajaran ini</div>
                    <p className="hint max-w-md mx-auto">
                      Saat ini belum ada lembar tugas atau pekerjaan rumah yang ditugaskan oleh guru.
                    </p>
                    {isGuru && (
                      <div>
                        <Button
                          variant="tone"
                          tone="primary"
                          size="sm"
                          onClick={() => handleOpenCreateAssignment(selectedSubject)}
                        >
                          Buat Tugas Baru
                        </Button>
                      </div>
                    )}
                  </Tile>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {currentSubjectAssignments.map((task) => {
                      const isDueSoon =
                        task.dueDate &&
                        new Date(task.dueDate) - new Date() < 1000 * 60 * 60 * 48;
                      return (
                        <Tile
                          key={task.id}
                          tone={isDueSoon ? 'warning' : 'info'}
                          className="flex flex-col justify-between gap-4"
                        >
                          <div className="space-y-3 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <Badge tone="primary">
                                Kelas {task.className || '7A'}
                              </Badge>
                              <Badge tone="info">
                                Skor Maks: {task.maxScore || 100}
                              </Badge>
                            </div>

                            <div className="min-w-0">
                              <h3 className="card-title m-0">{task.title}</h3>
                              <p className="card-subtitle line-clamp-3">
                                {task.description || 'Kerjakan tugas sesuai arahan bapak/ibu guru pengampu.'}
                              </p>
                            </div>

                            <div className="kv-panel">
                              <div className="kv-row">
                                <span className="list-meta">Tenggat Waktu:</span>
                                <Badge tone="warning">
                                  {task.dueDate
                                    ? new Date(task.dueDate).toLocaleString('id-ID', {
                                        dateStyle: 'medium',
                                        timeStyle: 'short',
                                      })
                                    : 'Segera'}
                                </Badge>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-2">
                            <span className="list-meta truncate">
                              Guru: {task.teacherName || 'Guru Pengampu'}
                            </span>

                            {isSiswa ? (
                              <Button
                                variant="tone"
                                tone="primary"
                                size="sm"
                                className="shrink-0"
                                onClick={() => handleOpenSubmitAssignment(task)}
                              >
                                Kumpulkan Tugas
                              </Button>
                            ) : (
                              <Button
                                variant="tone"
                                tone="info"
                                size="sm"
                                className="shrink-0"
                                onClick={() => router.push('/guru/tugas')}
                              >
                                Kelola Penilaian
                              </Button>
                            )}
                          </div>
                        </Tile>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* ================= TAB 3: UJIAN CBT ================= */}
            {activeTab === 'UJIAN' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="section-heading">
                    Daftar e-Ujian &amp; Kuis CBT ({currentSubjectExams.length})
                  </h2>
                  {isGuru && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleOpenCreateExam(selectedSubject)}
                    >
                      + Buat Jadwal Ujian
                    </Button>
                  )}
                </div>

                {currentSubjectExams.length === 0 ? (
                  <Tile tone="primary" className="text-center space-y-3">
                    <div className="list-title">Tidak ada jadwal ujian untuk mata pelajaran ini</div>
                    <p className="hint max-w-md mx-auto">
                      Belum ada sesi ujian daring CBT atau kuis yang dijadwalkan oleh guru pengampu.
                    </p>
                    {isGuru && (
                      <div>
                        <Button
                          variant="tone"
                          tone="primary"
                          size="sm"
                          onClick={() => handleOpenCreateExam(selectedSubject)}
                        >
                          Terbitkan Jadwal Ujian
                        </Button>
                      </div>
                    )}
                  </Tile>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {currentSubjectExams.map((ex) => (
                      <Tile
                        key={ex.id}
                        tone="primary"
                        className="flex flex-col justify-between gap-4"
                      >
                        <div className="space-y-3 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <Badge tone="primary">
                              Kelas {ex.className || '7A'}
                            </Badge>
                            <StatusBadge
                              status={ex.status || 'ACTIVE'}
                              label={ex.status === 'ACTIVE' ? 'Sesi Aktif' : 'Akan Datang'}
                            />
                          </div>

                          <div className="min-w-0">
                            <h3 className="card-title m-0">{ex.title}</h3>
                            <p className="card-subtitle line-clamp-2">
                              {ex.description || 'Ujian berbasis komputer (CBT) dengan sistem anti-cheat terintegrasi.'}
                            </p>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <div className="kv-panel">
                              <span className="stat-label block">Durasi</span>
                              <span className="list-title">{ex.durationMinutes} Menit</span>
                            </div>
                            <div className="kv-panel">
                              <span className="stat-label block">Toleransi</span>
                              <Badge tone="warning">
                                Maks. {ex.maxViolations || 3}x Keluar
                              </Badge>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2">
                          <span className="list-meta">
                            {isGuru ? `Token: ${ex.token}` : 'Butuh Token Sesi'}
                          </span>

                          {isSiswa ? (
                            <Button
                              variant="tone"
                              tone="primary"
                              size="sm"
                              className="shrink-0"
                              onClick={() => handleStartExam(ex)}
                            >
                              Mulai Ujian
                            </Button>
                          ) : (
                            <Button
                              variant="tone"
                              tone="info"
                              size="sm"
                              className="shrink-0"
                              onClick={() => router.push('/guru/ujian')}
                            >
                              Kelola Soal
                            </Button>
                          )}
                        </div>
                      </Tile>
                    ))}
                  </div>
                )}
              </div>
            )}
          </Panel>
        </div>
      )}

      {/* ================= MODAL: TONTON VIDEO ================= */}
      <Modal
        isOpen={Boolean(activeVideoModal)}
        onClose={() => setActiveVideoModal(null)}
        title={activeVideoModal?.title || 'Video Pembelajaran'}
        subtitle={activeVideoModal ? `${activeVideoModal.subject} • ${activeVideoModal.teacherName || 'Guru Pengampu'}` : ''}
        size="lg"
      >
        <div className="space-y-4">
          {activeVideoModal?.videoUrl ? (
            <div className="w-full aspect-video overflow-hidden">
              <iframe
                src={activeVideoModal.videoUrl}
                title={activeVideoModal.title}
                className="w-full h-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          ) : (
            <div className="kv-panel items-center text-center py-8">
              <span className="list-meta">Video player placeholder</span>
            </div>
          )}
          {activeVideoModal?.description && (
            <p className="card-subtitle">{activeVideoModal.description}</p>
          )}
        </div>
      </Modal>

      {/* ================= MODAL: KUMPULKAN TUGAS (SISWA) ================= */}
      <Modal
        isOpen={Boolean(activeSubmitModal)}
        onClose={() => !isSubmittingTask && setActiveSubmitModal(null)}
        title="Kumpulkan Tugas Mandiri"
        subtitle={activeSubmitModal?.title || ''}
        size="md"
      >
        <form onSubmit={handleSubmitAssignment} className="form">
          {submitSuccess ? (
            <div className="alert alert-success field-full justify-center items-center">
              <CheckCircle size={18} weight="duotone" aria-hidden="true" />
              <span>{submitSuccess}</span>
            </div>
          ) : (
            <>
              <div className="field field-full">
                <label className="label" htmlFor="student-sub-notes">
                  Catatan Jawaban / Ringkasan
                </label>
                <textarea
                  id="student-sub-notes"
                  rows={3}
                  placeholder="Tuliskan ringkasan hasil pengerjaan tugas atau jawaban singkat Anda..."
                  value={submissionNotes}
                  onChange={(e) => setSubmissionNotes(e.target.value)}
                  className="textarea"
                />
              </div>

              <div className="field field-full">
                <label className="label" htmlFor="student-sub-file">
                  Tautan Berkas / Link Drive (Opsional)
                </label>
                <input
                  id="student-sub-file"
                  type="url"
                  placeholder="https://drive.google.com/... atau tautan dokumen tugas"
                  value={submissionFile}
                  onChange={(e) => setSubmissionFile(e.target.value)}
                  className="input"
                />
                <span className="hint">
                  Pastikan tautan Google Drive / Cloud Anda dapat diakses oleh guru pengampu.
                </span>
              </div>

              <div className="actions justify-end field-full">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setActiveSubmitModal(null)}
                  disabled={isSubmittingTask}
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  loading={isSubmittingTask}
                >
                  Kirimkan Tugas Sekarang
                </Button>
              </div>
            </>
          )}
        </form>
      </Modal>

      {/* ================= MODAL: VERIFIKASI TOKEN UJIAN (SISWA) ================= */}
      <Modal
        isOpen={Boolean(activeExamModal)}
        onClose={() => setActiveExamModal(null)}
        title="Masuk Sesi e-Ujian (CBT)"
        subtitle={activeExamModal ? `${activeExamModal.title} (${activeExamModal.subject})` : ''}
        size="sm"
      >
        <form onSubmit={handleVerifyExamToken} className="form">
          <div className="alert alert-info field-full">
            <div className="space-y-1">
              <div className="list-title">Ketentuan Selama Ujian:</div>
              <ul className="list-meta space-y-1">
                <li>• Durasi pengerjaan: {activeExamModal?.durationMinutes} Menit.</li>
                <li>• Sistem mencatat bila Anda berpindah aplikasi atau tab.</li>
                <li>• Maksimal toleransi: {activeExamModal?.maxViolations || 3}x peringatan.</li>
              </ul>
            </div>
          </div>

          <div className={`field field-full ${tokenError ? 'is-invalid' : ''}`}>
            <label className="label required" htmlFor="exam-token-verify">
              Masukkan Token Sesi Ujian
            </label>
            <input
              id="exam-token-verify"
              type="text"
              placeholder="CONTOH: MTK7A"
              value={inputToken}
              onChange={(e) => {
                setInputToken(e.target.value.toUpperCase());
                setTokenError('');
              }}
              className="input text-center"
              autoFocus
              required
            />
            {tokenError && <span className="error">{tokenError}</span>}
          </div>

          <div className="actions justify-end field-full">
            <button
              type="button"
              onClick={() => setActiveExamModal(null)}
              className="btn btn-secondary"
            >
              Batal
            </button>
            <button
              type="submit"
              className="btn btn-primary"
            >
              Mulai Mengerjakan Ujian
            </button>
          </div>
        </form>
      </Modal>

      {/* ================= MODAL: BUAT MATERI BARU (GURU) ================= */}
      <Modal
        isOpen={isCreateMaterialOpen}
        onClose={() => !isSavingMaterial && setIsCreateMaterialOpen(false)}
        title="Tambah Materi Pembelajaran Baru"
        subtitle="Materi akan langsung dapat dipelajari oleh siswa di ruang belajar mapel ini."
        size="md"
      >
        <form onSubmit={handleSaveMaterial} className="form">
          <div className="field field-full">
            <label className="label required" htmlFor="hub-mat-title">
              Judul Materi Pembelajaran
            </label>
            <input
              id="hub-mat-title"
              type="text"
              placeholder="Contoh: Bab 2 - Teorema Pythagoras dan Aplikasinya"
              value={matTitle}
              onChange={(e) => setMatTitle(e.target.value)}
              className="input"
              required
            />
          </div>

          <div className="field">
            <label className="label" htmlFor="hub-mat-subject">
              Mata Pelajaran
            </label>
            <select
              id="hub-mat-subject"
              value={matSubject}
              onChange={(e) => {
                setMatSubject(e.target.value);
                const matched = subjects.find((s) => s.name === e.target.value);
                setMatSubjectCode(matched?.code || 'MAPEL');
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
            <label className="label" htmlFor="hub-mat-class">
              Sasaran Rombel / Kelas
            </label>
            <select
              id="hub-mat-class"
              value={matClass}
              onChange={(e) => setMatClass(e.target.value)}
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
            <label className="label" htmlFor="hub-mat-type">
              Format Materi
            </label>
            <select
              id="hub-mat-type"
              value={matType}
              onChange={(e) => setMatType(e.target.value)}
              className="select"
            >
              <option value="PDF">Dokumen PDF / Modul</option>
              <option value="SLIDE">Slide Presentasi PPT</option>
              <option value="VIDEO">Video Edukasi (YouTube / Link)</option>
            </select>
          </div>

          <div className="field">
            <label className="label" htmlFor="hub-mat-url">
              Tautan Berkas / Video
            </label>
            <input
              id="hub-mat-url"
              type="text"
              placeholder={matType === 'VIDEO' ? 'https://www.youtube.com/watch?v=...' : 'https://drive.google.com/...'}
              value={matFileUrl}
              onChange={(e) => setMatFileUrl(e.target.value)}
              className="input"
            />
          </div>

          <div className="field field-full">
            <label className="label" htmlFor="hub-mat-desc">
              Deskripsi / Capaian Pembelajaran
            </label>
            <textarea
              id="hub-mat-desc"
              rows={3}
              placeholder="Jelaskan ringkasan materi, capaian pembelajaran, atau instruksi bagi siswa..."
              value={matDescription}
              onChange={(e) => setMatDescription(e.target.value)}
              className="textarea"
            />
          </div>

          <div className="actions justify-end field-full">
            <button
              type="button"
              disabled={isSavingMaterial}
              onClick={() => setIsCreateMaterialOpen(false)}
              className="btn btn-secondary"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSavingMaterial}
              className="btn btn-primary"
            >
              {isSavingMaterial && <span className="spinner" aria-hidden="true" />}
              <span>Terbitkan Materi</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* ================= MODAL: BUAT TUGAS BARU (GURU) ================= */}
      <Modal
        isOpen={isCreateAssignmentOpen}
        onClose={() => !isSavingAssignment && setIsCreateAssignmentOpen(false)}
        title="Buat Lembar Tugas & PR Baru"
        subtitle="Tugas akan muncul di kalender tugas siswa sesuai mata pelajaran ini."
        size="md"
      >
        <form onSubmit={handleSaveAssignment} className="form">
          <div className="field field-full">
            <label className="label required" htmlFor="hub-tug-title">
              Judul Tugas / Pekerjaan Rumah
            </label>
            <input
              id="hub-tug-title"
              type="text"
              placeholder="Contoh: Latihan 10 Soal Persamaan Linier Satu Variabel"
              value={tugTitle}
              onChange={(e) => setTugTitle(e.target.value)}
              className="input"
              required
            />
          </div>

          <div className="field">
            <label className="label" htmlFor="hub-tug-subject">
              Mata Pelajaran
            </label>
            <select
              id="hub-tug-subject"
              value={tugSubject}
              onChange={(e) => {
                setTugSubject(e.target.value);
                const matched = subjects.find((s) => s.name === e.target.value);
                setTugSubjectCode(matched?.code || 'MAPEL');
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
            <label className="label" htmlFor="hub-tug-class">
              Kelas / Rombel
            </label>
            <select
              id="hub-tug-class"
              value={tugClass}
              onChange={(e) => setTugClass(e.target.value)}
              className="select"
            >
              {classes.map((cls) => (
                <option key={cls.id || cls.name} value={cls.name}>
                  Kelas {cls.name}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label className="label required" htmlFor="hub-tug-due">
              Tenggat Waktu (Deadline)
            </label>
            <input
              id="hub-tug-due"
              type="datetime-local"
              value={tugDueDate}
              onChange={(e) => setTugDueDate(e.target.value)}
              className="input"
              required
            />
          </div>

          <div className="field">
            <label className="label required" htmlFor="hub-tug-score">
              Nilai Maksimal
            </label>
            <input
              id="hub-tug-score"
              type="number"
              value={tugMaxScore}
              onChange={(e) => setTugMaxScore(e.target.value)}
              min="10"
              max="100"
              className="input"
              required
            />
          </div>

          <div className="field field-full">
            <label className="label" htmlFor="hub-tug-desc">
              Petunjuk &amp; Instruksi Pengerjaan
            </label>
            <textarea
              id="hub-tug-desc"
              rows={3}
              placeholder="Tuliskan instruksi langkah pengerjaan, format berkas yang diterima, atau ketentuan lainnya..."
              value={tugDescription}
              onChange={(e) => setTugDescription(e.target.value)}
              className="textarea"
            />
          </div>

          <div className="actions justify-end field-full">
            <button
              type="button"
              disabled={isSavingAssignment}
              onClick={() => setIsCreateAssignmentOpen(false)}
              className="btn btn-secondary"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSavingAssignment}
              className="btn btn-primary"
            >
              {isSavingAssignment && <span className="spinner" aria-hidden="true" />}
              <span>Terbitkan Tugas</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* ================= MODAL: BUAT UJIAN BARU (GURU) ================= */}
      <Modal
        isOpen={isCreateExamOpen}
        onClose={() => !isSavingExam && setIsCreateExamOpen(false)}
        title="Jadwalkan Sesi e-Ujian (CBT)"
        subtitle="Setelah jadwal dibuat, Bapak/Ibu dapat mengelola butir soal melalui menu Bank Soal."
        size="md"
      >
        <form onSubmit={handleSaveExam} className="form">
          <div className="field field-full">
            <label className="label required" htmlFor="hub-ex-title">
              Nama Sesi Ujian / Kuis
            </label>
            <input
              id="hub-ex-title"
              type="text"
              placeholder="Contoh: Penilaian Tengah Semester (PTS) Ganjil"
              value={exTitle}
              onChange={(e) => setExTitle(e.target.value)}
              className="input"
              required
            />
          </div>

          <div className="field">
            <label className="label" htmlFor="hub-ex-subject">
              Mata Pelajaran
            </label>
            <select
              id="hub-ex-subject"
              value={exSubject}
              onChange={(e) => {
                setExSubject(e.target.value);
                const matched = subjects.find((s) => s.name === e.target.value);
                setExSubjectCode(matched?.code || 'MAPEL');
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
            <label className="label" htmlFor="hub-ex-class">
              Kelas Peserta
            </label>
            <select
              id="hub-ex-class"
              value={exClass}
              onChange={(e) => setExClass(e.target.value)}
              className="select"
            >
              {classes.map((cls) => (
                <option key={cls.id || cls.name} value={cls.name}>
                  Kelas {cls.name}
                </option>
              ))}
            </select>
          </div>

          <div className="field field-full">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="field">
                <label className="label required" htmlFor="hub-ex-token">
                  Token Ujian
                </label>
                <input
                  id="hub-ex-token"
                  type="text"
                  placeholder="TOKEN"
                  value={exToken}
                  onChange={(e) => setExToken(e.target.value.toUpperCase())}
                  className="input"
                  required
                />
              </div>

              <div className="field">
                <label className="label required" htmlFor="hub-ex-duration">
                  Durasi (Menit)
                </label>
                <input
                  id="hub-ex-duration"
                  type="number"
                  value={exDuration}
                  onChange={(e) => setExDuration(e.target.value)}
                  min="10"
                  max="180"
                  className="input"
                  required
                />
              </div>

              <div className="field">
                <label className="label required" htmlFor="hub-ex-violations">
                  Batas Toleransi
                </label>
                <input
                  id="hub-ex-violations"
                  type="number"
                  value={exViolations}
                  onChange={(e) => setExViolations(e.target.value)}
                  min="1"
                  max="10"
                  className="input"
                  required
                />
              </div>
            </div>
          </div>

          <div className="field field-full">
            <label className="label" htmlFor="hub-ex-desc">
              Keterangan / Kisi-kisi
            </label>
            <textarea
              id="hub-ex-desc"
              rows={2}
              placeholder="Catatan tambahan untuk siswa yang akan mengikuti ujian..."
              value={exDescription}
              onChange={(e) => setExDescription(e.target.value)}
              className="textarea"
            />
          </div>

          <div className="actions justify-end field-full">
            <button
              type="button"
              disabled={isSavingExam}
              onClick={() => setIsCreateExamOpen(false)}
              className="btn btn-secondary"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSavingExam}
              className="btn btn-primary"
            >
              {isSavingExam && <span className="spinner" aria-hidden="true" />}
              <span>Jadwalkan &amp; Terbitkan</span>
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
