'use client';

import React, { useState, useEffect, useMemo, useRef, Suspense } from 'react';
import { createPortal } from 'react-dom';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  CalendarBlank,
  CheckCircle,
  ClipboardText,
  ClockCountdown,
  Exam,
  LockKey,
  ShieldCheck,
  Warning,
} from '@phosphor-icons/react';
import Input from '@/components/Input';
import ConfirmModal from '@/components/ConfirmModal';
import { Badge, Button, PageHeader, Panel, StatCard, Tile } from '@/components/ui';
import { useRevealOnScroll } from '@/components/MotionPrimitives';
import { elearningApi, isItemForStudent, ensureStudentClassSynced } from '@/lib/elearningApi';
import { tokenStorage } from '@/lib/common/tokenStorage';
import {
  getChannelMeta,
  normalizeChannel,
  resolveExamChannel,
} from '@/lib/features/cbtChannels/channelConfig';

const CHANNEL_TONE_MAP = {
  BELAJAR: 'primary',
  UTS: 'info',
  UAS: 'primary',
  TKA: 'success',
};

function StudentExamsHubContent() {
  const { ref: listRevealRef, visible: listVisible } = useRevealOnScroll(0);
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryChannel = normalizeChannel(searchParams?.get('channel') || '');
  const startExamId = searchParams?.get('start') || '';
  const autoOpenedRef = useRef(false);
  const [activeChannel, setActiveChannel] = useState(queryChannel || 'BELAJAR');
  const [user, setUser] = useState(null);
  const [exams, setExams] = useState([]);
  const [examSessions, setExamSessions] = useState({});
  const [classAssignments, setClassAssignments] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setActiveChannel(queryChannel || 'BELAJAR');
  }, [queryChannel]);

  // Modal Token & Kiosk Prep Lock
  const [selectedExam, setSelectedExam] = useState(null);
  const [examToken, setExamToken] = useState('');
  const [tokenError, setTokenError] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [prepWarning, setPrepWarning] = useState('');
  const [cancelModalOpen, setCancelModalOpen] = useState(false);

  // Live timer ticking every 5 seconds to automatically activate/complete exams at scheduled times
  const [currentTime, setCurrentTime] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 5000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const init = async () => {
      const currentUser = tokenStorage.getUser();
      const syncedUser = await ensureStudentClassSynced(currentUser);
      setUser(syncedUser);
      await loadExams(syncedUser);
    };
    init();
  }, []);

  const loadExams = async (currentUser) => {
    setLoading(true);
    try {
      const [data, assignmentsData] = await Promise.all([
        elearningApi.getExams(),
        elearningApi.getClassAssignments().catch(() => []),
      ]);
      setExams(data || []);
      setClassAssignments(Array.isArray(assignmentsData) ? assignmentsData : []);

      const u = currentUser || tokenStorage.getUser();
      if (u && data) {
        const uId = u.id || u.nisn || 'guest';
        const nowMs = Date.now();
        const sessionMap = {};
        // Hanya cek sesi untuk ujian yang SUDAH mulai atau selesai (jangan tembak API untuk 10+ ujian masa depan!)
        const relevantExams = data.filter((ex) => {
          const st = String(ex.status || '').toUpperCase();
          if (st === 'ACTIVE' || st === 'COMPLETED' || st === 'CLOSED') return true;
          const startStr = ex.startDateTime || (ex.scheduledDate && ex.startTime ? `${ex.scheduledDate}T${ex.startTime}:00` : ex.start_time);
          if (!startStr) return true;
          const startMs = new Date(startStr).getTime();
          return isNaN(startMs) || nowMs >= startMs;
        });
        const results = await Promise.all(
          relevantExams.map(async (ex) => {
            const sess = await elearningApi.getStudentExamSession(ex.id, uId);
            return [ex.id, sess];
          })
        );
        results.forEach(([exId, sess]) => {
          if (sess) sessionMap[exId] = sess;
        });
        setExamSessions(sessionMap);
      }
    } catch (e) {
      console.error('Failed to load exams:', e);
    } finally {
      setLoading(false);
    }
  };

  // Normalizer for class comparison (e.g., "Kelas 7A" -> "7a", "VII-A" -> "7a")
  const normalizeClass = (c) => {
    if (!c) return '';
    let norm = String(c).toLowerCase().trim()
      .replace(/^kelas\s*/, '')
      .replace(/^rombel\s*/, '')
      .replace(/[^a-z0-9]/g, '');

    // Roman numeral normalization
    norm = norm.replace(/^viii/, '8').replace(/^vii/, '7').replace(/^ix/, '9');
    return norm;
  };

  // Filter exams strictly to student's enrolled class
  const studentClass =
    user?.className ||
    user?.class_name ||
    user?.rombel ||
    (Array.isArray(user?.classCodes) && user.classCodes.length > 0 ? user.classCodes[0] : '') ||
    '';
  const studentClassNorm = normalizeClass(studentClass);

  // Cari nama guru pengampu sebenarnya untuk rombel kelas siswa & mapel ujian ini
  const resolveClassTeacherName = (exam) => {
    if (!exam) return 'Guru Mapel';
    if (studentClassNorm && Array.isArray(classAssignments) && classAssignments.length > 0) {
      const examSubjName = String(exam.subject || exam.course_name || '').trim().toLowerCase();
      const examSubjCode = String(exam.subjectCode || exam.course_id || '').trim().toUpperCase().replace(/^CRS[-_]/i, '');

      const matched = classAssignments.find((a) => {
        if (!a) return false;
        const tName = String(a.teacher_name || a.dosen_name || a.teacherName || '').trim();
        if (!tName) return false; // Abaikan baris yang belum ada nama gurunya agar lanjut ke data e-Rapor

        const aClass = normalizeClass(a.class_code || a.className || a.class_name || '');
        if (!aClass || aClass !== studentClassNorm) return false;

        const aSubjName = String(a.course_name || a.subject_name || a.subject || '').trim().toLowerCase();
        const aSubjCode = String(a.course_code || a.subject_code || a.course_id || '').trim().toUpperCase().replace(/^CRS[-_]/i, '');

        if (examSubjCode && examSubjCode !== 'MAPEL' && aSubjCode && aSubjCode === examSubjCode) return true;
        if (examSubjName && aSubjName && (aSubjName === examSubjName || aSubjName.includes(examSubjName) || examSubjName.includes(aSubjName))) return true;
        return false;
      });

      const assignedTeacher = matched?.teacher_name || matched?.dosen_name || matched?.teacherName || '';
      if (assignedTeacher.trim()) return assignedTeacher.trim();
    }
    const isCoordExam = exam.isCoordinatorExam || ['SEMESTER_UAS', 'SEMESTER_UTS', 'TKA'].includes(String(exam.examCategory || '').toUpperCase()) || Boolean(exam.targetGradeLevel);
    if (isCoordExam) {
      return exam.subject ? `Guru Mapel ${exam.subject}` : 'Tim Guru Mapel';
    }
    return exam.teacherName || 'Guru Mapel';
  };

  const studentScopedExams = useMemo(() => {
    if (!user) return [];
    return exams.filter((ex) => isItemForStudent(ex, user));
  }, [exams, user]);

  const filteredExams = useMemo(() => {
    return studentScopedExams.filter((ex) => resolveExamChannel(ex) === activeChannel);
  }, [studentScopedExams, activeChannel]);

  const activeChannelMeta = getChannelMeta(activeChannel);

  // Evaluasi jadwal pengerjaan sesuai jam ujian secara real-time
  const getExamLiveStatus = (exam) => {
    const s = String(exam.status || '').toUpperCase();
    if (s === 'COMPLETED' || s === 'CLOSED') {
      return { status: 'COMPLETED', label: 'Waktu Ujian Berakhir', canStart: false };
    }

    let startDate = null;
    let endDate = null;

    if (exam.startDateTime) {
      startDate = new Date(exam.startDateTime);
    } else if (exam.scheduledDate && exam.startTime) {
      startDate = new Date(`${exam.scheduledDate}T${exam.startTime}:00`);
    } else if (exam.start_time) {
      startDate = new Date(exam.start_time);
    }

    if (exam.endDateTime) {
      endDate = new Date(exam.endDateTime);
    } else if (exam.scheduledDate && exam.endTime) {
      endDate = new Date(`${exam.scheduledDate}T${exam.endTime}:00`);
    } else if (exam.end_time) {
      endDate = new Date(exam.end_time);
    }

    if (startDate && !isNaN(startDate.getTime())) {
      if (currentTime < startDate) {
        const timeDiffMs = startDate.getTime() - currentTime.getTime();
        const minsLeft = Math.ceil(timeDiffMs / (1000 * 60));
        let label = 'Akan Datang';
        if (minsLeft <= 60 && minsLeft > 0) {
          label = `Mulai ${minsLeft} mnt lagi`;
        } else {
          label = `Mulai pkl ${exam.startTime || '08:00'}`;
        }
        return { status: 'UPCOMING', label, canStart: false };
      }

      if (endDate && !isNaN(endDate.getTime())) {
        if (currentTime > endDate) {
          return { status: 'COMPLETED', label: 'Waktu Ujian Berakhir', canStart: false };
        }
      }

      // Pada jam yang ditentukan (startDate <= currentTime <= endDate): status AKTIF & TERSEDIA
      return { status: 'ACTIVE', label: 'Aktif / Tersedia', canStart: true };
    }

    if (s === 'ACTIVE') {
      return { status: 'ACTIVE', label: 'Aktif / Tersedia', canStart: true };
    }

    return { status: 'UPCOMING', label: 'Akan Datang', canStart: false };
  };

  const examStats = useMemo(() => {
    let active = 0;
    let upcoming = 0;
    let completed = 0;

    filteredExams.forEach((exam) => {
      const session = examSessions[exam.id];
      const isCompleted = session?.status === 'SUBMITTED' || session?.status === 'COMPLETED';
      const isLocked = session?.status === 'LOCKED';
      const liveStatus = getExamLiveStatus(exam);

      if (isCompleted) {
        completed += 1;
      } else if (!isLocked && liveStatus.canStart) {
        active += 1;
      } else if (!isLocked && liveStatus.status === 'UPCOMING') {
        upcoming += 1;
      }
    });

    return {
      total: filteredExams.length,
      active,
      upcoming,
      completed,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filteredExams, examSessions, currentTime]);

  // Kunci Layar sejak siswa memilih ujian
  const handleOpenTokenModal = async (exam) => {
    setSelectedExam(exam);
    setExamToken('');
    setTokenError('');
    setPrepWarning('');

    // Masuk mode Layar Penuh seketika
    if (typeof document !== 'undefined') {
      try {
        const root = document.documentElement;
        if (root.requestFullscreen) {
          await root.requestFullscreen();
        } else if (root.webkitRequestFullscreen) {
          await root.webkitRequestFullscreen();
        }
      } catch (err) {
        console.warn('Fullscreen request:', err);
      }
    }

    // Aktifkan Screen Wake Lock agar layar HP tidak redup/mati
    if (typeof navigator !== 'undefined' && 'wakeLock' in navigator) {
      try {
        await navigator.wakeLock.request('screen');
      } catch (err) {
        console.warn('WakeLock request:', err);
      }
    }
  };

  // Buka modal token otomatis saat masuk via pintasan "?start=<examId>"
  useEffect(() => {
    if (loading || !startExamId || autoOpenedRef.current || exams.length === 0) return;
    const targetExam =
      studentScopedExams.find((ex) => String(ex.id) === String(startExamId)) ||
      exams.find((ex) => String(ex.id) === String(startExamId));
    if (!targetExam) return;

    autoOpenedRef.current = true;
    setActiveChannel(resolveExamChannel(targetExam));
    const sess = examSessions[targetExam.id];
    const isDone =
      sess &&
      ['SUBMITTED', 'GRADED', 'COMPLETED'].includes(String(sess.status || '').toUpperCase());
    if (!isDone && getExamLiveStatus(targetExam).canStart) {
      handleOpenTokenModal(targetExam);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, startExamId, exams, studentScopedExams, examSessions]);

  // Pantau fokus layar selama persiapan ujian
  useEffect(() => {
    if (!selectedExam) return;

    const handleBlur = () => {
      setPrepWarning('Fokus layar hilang! Terdeteksi menarik panel notifikasi HP, menekan tombol Home, atau beralih aplikasi.');
    };

    const handleVisibility = () => {
      if (document.hidden) {
        setPrepWarning('Terdeteksi meminimalkan jendela peramban atau berpindah tab!');
      }
    };

    window.addEventListener('blur', handleBlur);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [selectedExam]);

  const handleStartExam = async (e) => {
    e.preventDefault();
    if (!examToken.trim()) {
      setTokenError('Harap masukkan token ujian!');
      return;
    }

    setIsVerifying(true);
    setTokenError('');
    try {
      await elearningApi.startExamSession(selectedExam.id, examToken, user);
      router.push(`/ujian/${selectedExam.id}/run`);
    } catch (err) {
      setTokenError(err.message || 'Token tidak valid!');
      setIsVerifying(false);
    }
  };

  const activeChannelTone = CHANNEL_TONE_MAP[activeChannel] || 'primary';
  const headerMetaBadges = [
    { label: 'Portal Ujian Siswa', tone: 'primary' },
    ...(activeChannelMeta?.requiresProctor
      ? [{ label: 'Pengawasan Proktor & PIN', tone: 'warning' }]
      : []),
    ...(studentClass
      ? [{ label: `Rombel: Kelas ${studentClass}`, tone: 'info' }]
      : []),
  ];

  return (
    <div ref={listRevealRef} className="page">
      {/* Header */}
      <PageHeader
        badge={activeChannelMeta ? activeChannelMeta.shortLabel : 'e-Ujian CBT'}
        tone={activeChannelTone}
        metaBadges={headerMetaBadges}
        title={activeChannelMeta ? activeChannelMeta.label : 'Jadwal e-Ujian & Penilaian CBT'}
        keyword={activeChannel === 'BELAJAR' ? 'Belajar' : 'Ujian'}
        subtitle={
          activeChannelMeta
            ? `${activeChannelMeta.description} Khusus Kelas ${studentClass || 'Anda'}.`
            : `Berikut jadwal ujian aktif khusus untuk Kelas ${studentClass || 'Anda'}. Pilih kanal ujian lalu masukkan token untuk mulai.`
        }
      />

      {/* Ringkasan Jadwal Ujian */}
      <section className="stats-grid" aria-label="Ringkasan Jadwal Ujian">
        <StatCard
          label="Total Jadwal"
          value={examStats.total}
          hint="Ujian pada kanal aktif"
          tone="primary"
          loading={loading}
          icon={<ClipboardText size={24} weight="duotone" aria-hidden="true" />}
        />
        <StatCard
          label="Aktif / Tersedia"
          value={examStats.active}
          hint="Siap dikerjakan sekarang"
          tone="success"
          loading={loading}
          icon={<ClockCountdown size={24} weight="duotone" aria-hidden="true" />}
        />
        <StatCard
          label="Akan Datang"
          value={examStats.upcoming}
          hint="Menunggu jadwal mulai"
          tone="info"
          loading={loading}
          icon={<CalendarBlank size={24} weight="duotone" aria-hidden="true" />}
        />
        <StatCard
          label="Telah Selesai"
          value={examStats.completed}
          hint="Sudah dikumpulkan"
          tone="warning"
          loading={loading}
          icon={<CheckCircle size={24} weight="duotone" aria-hidden="true" />}
        />
      </section>

      {/* Petunjuk Anti-Cheat */}
      <div className="alert alert-success">
        <ShieldCheck size={20} weight="duotone" aria-hidden="true" className="shrink-0 mt-0.5" />
        <div className="flex flex-col gap-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <Badge tone="success" className="shrink-0">CBT</Badge>
            <strong>
              {activeChannel === 'BELAJAR'
                ? 'Spenspra Belajar — Ulangan Harian (UH) Guru Mapel'
                : activeChannelMeta?.requiresProctor
                ? `Pengawasan Proktor Aktif — ${activeChannelMeta.label}`
                : 'Petunjuk Keamanan Ujian Daring (Kiosk Anti-Cheat)'}
            </strong>
          </div>
          <p className="m-0">
            {activeChannel === 'BELAJAR'
              ? 'Ulangan Harian dikelola langsung oleh guru mapel masing-masing kelas. Pastikan token dari guru sudah sesuai sebelum memulai.'
              : activeChannelMeta?.requiresProctor
              ? 'Ujian ini diawasi oleh Guru Proktor dengan Token Masuk dan PIN Pengawas ruangan. Dilarang berpindah tab, menarik bilah notifikasi, atau keluar dari layar penuh.'
              : 'Sistem dilengkapi pengawas otomatis. Dilarang membuka tab lain, berpindah aplikasi, atau menarik bilah notifikasi. Pelanggaran melebihi batas toleransi akan mengunci layar ujian.'}
          </p>
        </div>
      </div>

      {/* Daftar Kartu Ujian */}
      <Panel
        title="Daftar Jadwal Ujian"
        subtitle="Pilih ujian yang tersedia untuk memasukkan token dan memulai mode kiosk CBT."
        icon={<Exam size={20} weight="duotone" aria-hidden="true" />}
        badges={<Badge tone={activeChannelTone}>{filteredExams.length} Jadwal</Badge>}
      >
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="skeleton h-48" />
            ))}
          </div>
        ) : filteredExams.length === 0 ? (
          <div className="kv-panel items-center text-center py-8 gap-2">
            <CalendarBlank size={28} weight="duotone" aria-hidden="true" />
            <p className="list-title m-0">Tidak Ada Jadwal Ujian untuk Kelas Anda</p>
            <p className="list-meta m-0 max-w-md mx-auto">
              {studentClass
                ? `Saat ini belum ada jadwal ujian CBT yang diterbitkan untuk Kelas ${studentClass}.`
                : 'Akun Anda belum memiliki penugasan rombel kelas aktif.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredExams.map((exam, idx) => {
              const session = examSessions[exam.id];
              const isCompleted = session?.status === 'SUBMITTED' || session?.status === 'COMPLETED';
              const isLocked = session?.status === 'LOCKED';
              const isInProgress = session?.status === 'IN_PROGRESS';
              const isScoreVisible = exam.showScoreToStudent !== false && !String(exam.description || '').includes('[SCORE:0]');
              const chMeta = getChannelMeta(exam);
              const channelTone = CHANNEL_TONE_MAP[chMeta.key] || 'primary';
              const liveStatus = getExamLiveStatus(exam);
              const liveTone =
                liveStatus.status === 'ACTIVE'
                  ? 'success'
                  : liveStatus.status === 'UPCOMING'
                  ? 'info'
                  : 'warning';
              const tileTone = isLocked
                ? 'danger'
                : isCompleted
                ? 'success'
                : liveStatus.status === 'ACTIVE' || isInProgress
                ? channelTone
                : liveStatus.status === 'UPCOMING'
                ? 'info'
                : 'primary';

              return (
                <Tile
                  key={exam.id}
                  tone={tileTone}
                  className={`flex flex-col justify-between gap-4 reveal ${listVisible ? 'is-visible' : ''} reveal-d${idx % 12}`}
                >
                  <div className="flex flex-col gap-3">
                    {/* Top Badges */}
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="actions">
                        <Badge tone={channelTone}>
                          {chMeta.shortLabel}
                          {exam.targetGradeLevel ? ` · Tk. ${exam.targetGradeLevel}` : ''}
                          {chMeta.requiresProctor ? ' · Proktor' : ''}
                        </Badge>
                        <Badge tone="primary">{exam.subject}</Badge>
                        <Badge tone="info">
                          {exam.targetGradeLevel ? `Tingkat ${exam.targetGradeLevel}` : `Kelas ${exam.className}`}
                        </Badge>
                      </div>

                      {isCompleted ? (
                        <Badge tone="success">
                          <CheckCircle size={13} weight="duotone" aria-hidden="true" />
                          <span>Telah Selesai</span>
                        </Badge>
                      ) : isLocked ? (
                        <Badge tone="danger">Terkunci</Badge>
                      ) : (
                        <Badge tone={liveTone}>{liveStatus.label}</Badge>
                      )}
                    </div>

                    {/* Title & Description */}
                    <div>
                      <h3 className="card-title m-0">{exam.title}</h3>
                      <p className="card-subtitle line-clamp-2">
                        {(exam.description || '')
                          .replace(/\[(?:ASAS|PIN|CAT|SHUFFLE_Q|SHUFFLE_OPT|SCORE|ANSWERS):[^\]]*\]/gi, '')
                          .trim() || 'Ujian berbasis komputer (CBT) dengan pengawasan anti-cheat.'}
                      </p>
                    </div>

                    {/* Schedule & Timing Info */}
                    <div className="kv-panel flex flex-col gap-2">
                      <div className="kv-row">
                        <span className="list-meta">Tanggal</span>
                        <span className="list-title">
                          {exam.scheduledDate || (exam.startDateTime ? exam.startDateTime.split('T')[0] : 'Hari Ini')}
                        </span>
                      </div>

                      <div className="kv-row">
                        <span className="list-meta">Jam / Batas Akhir</span>
                        <span className="list-title">
                          {exam.startTime || '08:00'} - {exam.endTime || '09:30'} WIB
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-2">
                        <div>
                          <div className="hint">Durasi Ujian</div>
                          <div className="list-title">{exam.durationMinutes} Menit</div>
                        </div>
                        <div className="min-w-0">
                          <div className="hint">Pengajar</div>
                          <div className="list-title truncate" title={resolveClassTeacherName(exam)}>
                            {resolveClassTeacherName(exam)}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Score Card if Submitted & Configured to Show */}
                    {isCompleted && (
                      isScoreVisible ? (
                        <div className="alert alert-success items-center justify-between">
                          <div className="flex flex-col gap-1">
                            <strong>Hasil Penilaian CBT</strong>
                            <span className="hint">
                              {session.submittedAt
                                ? `Dikumpulkan: ${new Date(session.submittedAt).toLocaleTimeString('id-ID')} WIB`
                                : 'Jawaban tersimpan di sistem'}
                            </span>
                          </div>
                          <div className="text-right shrink-0">
                            <span className="stat-value">
                              {session.score !== undefined && session.score !== null ? session.score : 0}
                            </span>
                            <span className="hint"> / 100</span>
                          </div>
                        </div>
                      ) : (
                        <div className="kv-panel flex-row items-center justify-between gap-2 flex-wrap">
                          <div className="flex flex-col gap-1">
                            <span className="list-title">Status Pengumpulan</span>
                            <span className="hint">
                              {session.submittedAt
                                ? `Dikumpulkan: ${new Date(session.submittedAt).toLocaleTimeString('id-ID')} WIB`
                                : 'Jawaban telah tersimpan di server'}
                            </span>
                          </div>
                          <Badge tone="warning">Menunggu Publikasi Nilai</Badge>
                        </div>
                      )
                    )}
                  </div>

                  {/* Action Button */}
                  <div className="pt-2">
                    {isCompleted ? (
                      <Button
                        variant="secondary"
                        disabled
                        className="w-full"
                        startIcon={<CheckCircle size={16} weight="duotone" aria-hidden="true" />}
                      >
                        {isScoreVisible
                          ? `Ujian Telah Dikerjakan (Skor: ${session.score ?? '-'})`
                          : 'Ujian Telah Dikerjakan'}
                      </Button>
                    ) : isLocked ? (
                      <Button
                        variant="danger"
                        disabled
                        className="w-full"
                        startIcon={<LockKey size={16} weight="duotone" aria-hidden="true" />}
                      >
                        Layar Terkunci - Hubungi Pengawas
                      </Button>
                    ) : isInProgress ? (
                      <Button
                        variant="tone"
                        tone={tileTone}
                        className="w-full"
                        onClick={() => router.push(`/ujian/${exam.id}/run`)}
                      >
                        Lanjutkan Pengerjaan Ujian
                      </Button>
                    ) : liveStatus.canStart ? (
                      <Button
                        variant="tone"
                        tone={tileTone}
                        className="w-full"
                        onClick={() => handleOpenTokenModal(exam)}
                      >
                        Masukkan Token &amp; Mulai Ujian
                      </Button>
                    ) : liveStatus.status === 'UPCOMING' ? (
                      <Button
                        variant="secondary"
                        disabled
                        className="w-full"
                        title="Ujian belum dapat dimulai sebelum jam yang ditentukan"
                      >
                        Ujian Belum Dimulai ({liveStatus.label})
                      </Button>
                    ) : (
                      <Button
                        variant="secondary"
                        disabled
                        className="w-full"
                      >
                        Waktu Pengerjaan Telah Berakhir
                      </Button>
                    )}
                  </div>
                </Tile>
              );
            })}
          </div>
        )}
      </Panel>

      {/* Fullscreen Kiosk Preparation Modal */}
      {selectedExam && typeof document !== 'undefined' && createPortal(
        <div className="modal-overlay">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="kiosk-heading"
            className="modal modal-sm"
          >
            <div className="modal-head">
              <div className="flex items-center gap-3 min-w-0">
                <span className="service-icon">
                  <LockKey size={18} weight="duotone" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <div id="kiosk-heading">Mode Kiosk Pengawas Ujian</div>
                  <p className="modal-subtitle truncate">
                    {selectedExam.title} · Kelas {selectedExam.className}
                  </p>
                </div>
              </div>
              <Badge tone="primary" className="shrink-0">Kiosk</Badge>
            </div>

            <form onSubmit={handleStartExam} className="flex flex-col flex-1 min-h-0">
              <div className="modal-body">
                {/* Peringatan Sistem Anti-Cheat */}
                <div className="alert alert-warning flex-col items-start">
                  <strong>Protokol Keamanan CBT:</strong>
                  <ul className="pl-4 m-0 space-y-1">
                    <li>Layar otomatis dikunci ke mode <strong>Layar Penuh (Kiosk)</strong>.</li>
                    <li><strong>Jangan meminimalkan peramban</strong>, menarik bilah notifikasi, atau membuka aplikasi lain.</li>
                    <li>Toleransi pelanggaran: <strong>Maks. {selectedExam.maxViolations || 3}x</strong> sebelum terkunci permanen.</li>
                  </ul>
                </div>

                {/* Peringatan jika terdeteksi blur */}
                {prepWarning && (
                  <div className="alert alert-danger">
                    <Warning size={16} weight="duotone" aria-hidden="true" className="shrink-0 mt-0.5" />
                    <span>{prepWarning}</span>
                  </div>
                )}

                {/* Input Token */}
                <Input
                  id="exam-token-input"
                  label="Token Sesi Ujian"
                  required
                  type="text"
                  placeholder="CONTOH: MAT7A1"
                  value={examToken}
                  onChange={(e) => {
                    setExamToken(e.target.value.toUpperCase());
                    setTokenError('');
                  }}
                  className="text-center"
                  error={tokenError}
                  helperText="Minta token masuk kepada guru atau pengawas ruangan."
                  autoFocus
                />
              </div>

              <div className="modal-foot">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={isVerifying}
                  onClick={() => setCancelModalOpen(true)}
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  loading={isVerifying}
                >
                  Mulai Ujian Sekarang
                </Button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Confirm Modal Batal Persiapan Ujian */}
      <ConfirmModal
        isOpen={cancelModalOpen}
        title="Batalkan Persiapan Ujian?"
        message="Anda akan keluar dari mode persiapan ujian dan kembali ke daftar jadwal ujian."
        confirmText="Ya, Batalkan"
        cancelText="Lanjutkan Persiapan"
        isDanger={false}
        onCancel={() => setCancelModalOpen(false)}
        onConfirm={() => {
          setCancelModalOpen(false);
          setSelectedExam(null);
          if (typeof document !== 'undefined' && document.fullscreenElement && document.exitFullscreen) {
            document.exitFullscreen().catch(() => {});
          }
        }}
      />
    </div>
  );
}

export default function StudentExamsHubPage() {
  return (
    <Suspense
      fallback={
        <div className="page">
          <Panel>
            <div className="kv-panel items-center text-center py-8">
              Memuat jadwal kanal ujian CBT...
            </div>
          </Panel>
        </div>
      }
    >
      <StudentExamsHubContent />
    </Suspense>
  );
}
