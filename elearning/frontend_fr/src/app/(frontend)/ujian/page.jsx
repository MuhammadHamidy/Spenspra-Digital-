'use client';

import React, { useState, useEffect, useMemo, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Card from '@/components/Card';
import Button from '@/components/Button';
import StatusBadge from '@/components/StatusBadge';
import Input from '@/components/Input';
import ConfirmModal from '@/components/ConfirmModal';
import AppIcon from '@/components/AppIcon';
import TimeFrameCalendar from '@/components/TimeFrameCalendar';
import { elearningApi, isItemForStudent, ensureStudentClassSynced } from '@/lib/elearningApi';
import { tokenStorage } from '@/lib/common/tokenStorage';
import {
  CBT_CHANNELS_LIST,
  getChannelMeta,
  normalizeChannel,
  resolveExamChannel,
} from '@/lib/features/cbtChannels/channelConfig';

function StudentExamsHubContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryChannel = normalizeChannel(searchParams?.get('channel') || '');
  const [activeChannel, setActiveChannel] = useState(queryChannel || 'ALL');
  const [user, setUser] = useState(null);
  const [exams, setExams] = useState([]);
  const [examSessions, setExamSessions] = useState({});
  const [classAssignments, setClassAssignments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState('calendar'); // 'calendar' | 'list'
  const [calendarSelectedExam, setCalendarSelectedExam] = useState(null);

  useEffect(() => {
    setActiveChannel(queryChannel || 'ALL');
  }, [queryChannel]);

  const handleSelectChannel = (ch) => {
    const next = ch === 'ALL' ? 'ALL' : (normalizeChannel(ch) || 'ALL');
    setActiveChannel(next);
    router.replace(next === 'ALL' ? '/ujian' : `/ujian?channel=${next}`, { scroll: false });
  };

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

  const channelCounts = useMemo(() => {
    const counts = { ALL: studentScopedExams.length, BELAJAR: 0, UTS: 0, UAS: 0, TKA: 0 };
    studentScopedExams.forEach((ex) => {
      const ch = resolveExamChannel(ex);
      counts[ch] = (counts[ch] || 0) + 1;
    });
    return counts;
  }, [studentScopedExams]);

  const filteredExams = useMemo(() => {
    if (activeChannel === 'ALL') return studentScopedExams;
    return studentScopedExams.filter((ex) => resolveExamChannel(ex) === activeChannel);
  }, [studentScopedExams, activeChannel]);

  const activeChannelMeta = activeChannel !== 'ALL' ? getChannelMeta(activeChannel) : null;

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

  return (
    <div className="space-y-5 max-w-7xl mx-auto px-2 sm:px-0 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-5 rounded-lg border border-neutral-300">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold text-neutral-1000 tracking-tight">
              {activeChannelMeta ? activeChannelMeta.label : 'Jadwal e-Ujian & Penilaian CBT'}
            </h1>
            {activeChannelMeta?.requiresProctor && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-accent-100 text-accent-1000 border border-accent-300">
                Pengawasan Proktor &amp; PIN
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-neutral-600">
            {activeChannelMeta
              ? `${activeChannelMeta.description} Khusus Kelas ${studentClass || 'Anda'}.`
              : `Berikut jadwal ujian aktif khusus untuk Kelas ${studentClass || 'Anda'}. Pilih kanal ujian lalu masukkan token untuk mulai.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-center">
          <div className="inline-flex items-center rounded-full bg-neutral-100 border border-neutral-300 p-1">
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`px-3 py-1 rounded-full text-xs font-semibold transition cursor-pointer ${
                viewMode === 'calendar'
                  ? 'bg-primary-500 text-neutral-50 shadow-sm'
                  : 'text-neutral-700 hover:text-neutral-1000'
              }`}
            >
              Kalender
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`px-3 py-1 rounded-full text-xs font-semibold transition cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-primary-500 text-neutral-50 shadow-sm'
                  : 'text-neutral-700 hover:text-neutral-1000'
              }`}
            >
              Daftar Kartu
            </button>
          </div>
          {studentClass && (
            <div className="px-3 py-1.5 rounded-full bg-primary-100 border border-primary-300 text-primary-800 text-xs font-bold flex items-center gap-1.5 shrink-0">
              <span>Rombel: Kelas {studentClass}</span>
            </div>
          )}
        </div>
      </div>

      {/* 4-Channel Switcher Bar */}
      <div className="max-w-full overflow-x-auto pb-1">
        <div className="inline-flex items-center gap-1.5 bg-neutral-100 p-1.5 rounded-lg border border-neutral-300 min-w-max">
          <button
            type="button"
            onClick={() => handleSelectChannel('ALL')}
            className={`px-3.5 py-2 rounded-md text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeChannel === 'ALL'
                ? 'bg-primary-500 text-white shadow-xs'
                : 'text-neutral-600 hover:text-neutral-1000 hover:bg-white'
            }`}
          >
            <span>Semua Kanal</span>
            <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${activeChannel === 'ALL' ? 'bg-white/20 text-white' : 'bg-white text-neutral-600 border border-neutral-300'}`}>
              {channelCounts.ALL}
            </span>
          </button>
          {CBT_CHANNELS_LIST.map((ch) => {
            const isActive = activeChannel === ch.key;
            return (
              <button
                key={ch.key}
                type="button"
                onClick={() => handleSelectChannel(ch.key)}
                className={`px-3.5 py-2 rounded-md text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
                  isActive
                    ? ch.activeTabClass
                    : 'text-neutral-600 hover:text-neutral-1000 hover:bg-white'
                }`}
              >
                <span>{ch.label}</span>
                {ch.requiresProctor && (
                  <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold ${isActive ? 'bg-white/20 text-white' : 'bg-accent-100 text-accent-1000'}`}>
                    Proktor
                  </span>
                )}
                <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${isActive ? 'bg-white/20 text-white' : 'bg-white text-neutral-600 border border-neutral-300'}`}>
                  {channelCounts[ch.key] || 0}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Petunjuk Anti-Cheat */}
      <div className="p-4 rounded-lg bg-success-50 border border-success-300 text-success-700 flex items-start gap-3">
        <span className="w-8 h-8 rounded-md bg-success-500 text-white flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">
          CBT
        </span>
        <div className="space-y-1">
          <p className="text-xs sm:text-sm font-bold text-success-700">
            {activeChannel === 'BELAJAR'
              ? 'Spenspra Belajar — Ulangan Harian (UH) Guru Mapel'
              : activeChannelMeta?.requiresProctor
              ? `Pengawasan Proktor Aktif — ${activeChannelMeta.label}`
              : 'Petunjuk Keamanan Ujian Daring (Kiosk Anti-Cheat)'}
          </p>
          <p className="text-[11px] sm:text-xs text-success-700/90 leading-relaxed">
            {activeChannel === 'BELAJAR'
              ? 'Ulangan Harian dikelola langsung oleh guru mapel masing-masing kelas. Pastikan token dari guru sudah sesuai sebelum memulai.'
              : activeChannelMeta?.requiresProctor
              ? 'Ujian ini diawasi oleh Guru Proktor dengan Token Masuk dan PIN Pengawas ruangan. Dilarang berpindah tab, menarik bilah notifikasi, atau keluar dari layar penuh.'
              : 'Sistem dilengkapi pengawas otomatis. Dilarang membuka tab lain, berpindah aplikasi, atau menarik bilah notifikasi. Pelanggaran melebihi batas toleransi akan mengunci layar ujian.'}
          </p>
        </div>
      </div>

      {/* Exam Schedule: TimeFrame Calendar View or Card List View */}
      {viewMode === 'calendar' ? (
        <TimeFrameCalendar
          title="Jadwal Ujian CBT"
          subtitle="Klik salah satu jadwal ujian pada kalender untuk melihat detail dan mulai mengerjakan."
          events={filteredExams.map((exam) => {
            const session = examSessions[exam.id];
            const isCompleted = session?.status === 'SUBMITTED' || session?.status === 'COMPLETED';
            const isLocked = session?.status === 'LOCKED';
            const live = getExamLiveStatus(exam);
            const ch = resolveExamChannel(exam);
            const dateStr =
              exam.scheduledDate ||
              (exam.startDateTime ? String(exam.startDateTime).split('T')[0] : '') ||
              new Date().toISOString().split('T')[0];
            return {
              id: exam.id,
              title: exam.title,
              description: `${exam.subject || 'Mapel'} · Durasi ${exam.durationMinutes || 60} menit`,
              category: ch,
              startDate: dateStr,
              endDate: dateStr,
              startTime: exam.startTime || '08:00',
              endTime: exam.endTime || '09:30',
              isAllDay: false,
              location: exam.targetGradeLevel ? `Tingkat ${exam.targetGradeLevel}` : `Kelas ${exam.className || studentClass}`,
              badge: isCompleted ? 'Selesai' : isLocked ? 'Terkunci' : live.label,
              raw: exam,
            };
          })}
          categories={[
            { key: 'BELAJAR', label: 'Spenspra Belajar (UH)', tone: 'primary' },
            { key: 'UTS', label: 'Ujian UTS (ASTS)', tone: 'secondary' },
            { key: 'UAS', label: 'Ujian UAS (ASAS)', tone: 'accent' },
            { key: 'TKA', label: 'Ujian TKA', tone: 'success' },
          ]}
          initialView="weekly"
          canCreate={false}
          loading={loading}
          onSelectEvent={(card) => setCalendarSelectedExam(card.raw)}
          emptyMessage={
            studentClass
              ? `Tidak ada jadwal ujian CBT untuk Kelas ${studentClass} pada tanggal ini.`
              : 'Belum ada jadwal ujian pada tanggal ini.'
          }
        />
      ) : loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-48 bg-neutral-100 rounded-lg animate-pulse border border-neutral-200" />
          ))}
        </div>
      ) : filteredExams.length === 0 ? (
        <Card noPadding className="p-12 text-center rounded-lg bg-white border border-neutral-200">
          <span className="text-3xl">📅</span>
          <p className="text-sm font-bold text-neutral-800 mt-2">Tidak Ada Jadwal Ujian untuk Kelas Anda</p>
          <p className="text-xs text-neutral-500 mt-1 max-w-md mx-auto">
            {studentClass
              ? `Saat ini belum ada jadwal ujian CBT yang diterbitkan untuk Kelas ${studentClass}.`
              : 'Akun Anda belum memiliki penugasan rombel kelas aktif.'}
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredExams.map((exam) => {
            const session = examSessions[exam.id];
            const isCompleted = session?.status === 'SUBMITTED' || session?.status === 'COMPLETED';
            const isLocked = session?.status === 'LOCKED';
            const isInProgress = session?.status === 'IN_PROGRESS';
            const isScoreVisible = exam.showScoreToStudent !== false && !String(exam.description || '').includes('[SCORE:0]');

            return (
              <Card
                key={exam.id}
                noPadding
                className={`p-5 flex flex-col justify-between transition-all rounded-lg border ${
                  isCompleted
                    ? 'border-success-300 bg-white shadow-2xs'
                    : isLocked
                    ? 'border-danger-300 bg-danger-50/20'
                    : 'border-neutral-200 bg-white hover:border-primary-400 hover:shadow-xs'
                }`}
              >
                <div className="space-y-3.5">
                  {/* Top Badges */}
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {(() => {
                        const chMeta = getChannelMeta(exam);
                        return (
                          <span className={`px-2.5 py-0.5 rounded-full border text-[10px] font-bold ${chMeta.badgeStyle}`}>
                            {chMeta.shortLabel}
                            {exam.targetGradeLevel ? ` · Tk. ${exam.targetGradeLevel}` : ''}
                            {chMeta.requiresProctor ? ' · Proktor' : ''}
                          </span>
                        );
                      })()}
                      <span className="px-2.5 py-0.5 rounded-full bg-primary-100 text-primary-800 text-[10px] font-bold">
                        {exam.subject}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-700 text-[10px] font-semibold">
                        {exam.targetGradeLevel ? `Tingkat ${exam.targetGradeLevel}` : `Kelas ${exam.className}`}
                      </span>
                    </div>

                    {isCompleted ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-success-100 text-success-800 border border-success-300">
                        ✓ Telah Selesai
                      </span>
                    ) : isLocked ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-danger-100 text-danger-800 border border-danger-300 animate-pulse">
                        🔒 Terkunci
                      </span>
                    ) : (
                      <StatusBadge
                        status={getExamLiveStatus(exam).status}
                        label={getExamLiveStatus(exam).label}
                      />
                    )}
                  </div>

                  {/* Title & Description */}
                  <div>
                    <h3 className="text-base font-bold text-neutral-900 tracking-tight">
                      {exam.title}
                    </h3>
                    <p className="text-xs text-neutral-500 mt-1 line-clamp-2 leading-relaxed">
                      {(exam.description || '')
                        .replace(/\[(?:ASAS|PIN|CAT|SHUFFLE_Q|SHUFFLE_OPT|SCORE|ANSWERS):[^\]]*\]/gi, '')
                        .trim() || 'Ujian berbasis komputer (CBT) dengan pengawasan anti-cheat.'}
                    </p>
                  </div>

                  {/* Schedule & Timing Info (Requirement 6) */}
                  <div className="p-3 rounded-md bg-neutral-50 border border-neutral-200 space-y-2 text-xs">
                    <div className="flex items-center justify-between text-neutral-700">
                      <span className="text-[11px] font-medium text-neutral-500 flex items-center gap-1">
                        <span>📅</span> Tanggal:
                      </span>
                      <span className="font-bold text-neutral-800">
                        {exam.scheduledDate || (exam.startDateTime ? exam.startDateTime.split('T')[0] : 'Hari Ini')}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-neutral-700">
                      <span className="text-[11px] font-medium text-neutral-500 flex items-center gap-1">
                        <span>⏰</span> Jam / Batas Akhir:
                      </span>
                      <span className="font-bold text-neutral-800 font-mono">
                        {exam.startTime || '08:00'} - {exam.endTime || '09:30'} WIB
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1 border-t border-neutral-200/60 text-center">
                      <div>
                        <p className="text-[10px] text-neutral-400 font-medium">Durasi Ujian</p>
                        <p className="text-xs font-bold text-neutral-800">{exam.durationMinutes} Menit</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-neutral-400 font-medium">Pengajar</p>
                        <p className="text-xs font-bold text-neutral-800 truncate" title={resolveClassTeacherName(exam)}>
                          {resolveClassTeacherName(exam)}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Score Card if Submitted & Configured to Show */}
                  {isCompleted && (
                    isScoreVisible ? (
                      <div className="p-3 rounded-md bg-success-50 border border-success-200 flex items-center justify-between">
                        <div className="space-y-0.5">
                          <p className="text-[11px] font-semibold text-success-800">Hasil Penilaian CBT:</p>
                          <p className="text-[10px] text-success-600">
                            {session.submittedAt
                              ? `Dikumpulkan: ${new Date(session.submittedAt).toLocaleTimeString('id-ID')} WIB`
                              : 'Jawaban tersimpan di sistem'}
                          </p>
                        </div>
                        <div className="text-right">
                          <span className="text-2xl font-black text-success-700">
                            {session.score !== undefined && session.score !== null ? session.score : 0}
                          </span>
                          <span className="text-xs font-bold text-success-600"> / 100</span>
                        </div>
                      </div>
                    ) : (
                      <div className="p-3 rounded-md bg-neutral-50 border border-neutral-200 flex items-center justify-between">
                        <div className="space-y-0.5">
                          <p className="text-[11px] font-semibold text-neutral-700">Status Pengumpulan:</p>
                          <p className="text-[10px] text-neutral-500">
                            {session.submittedAt
                              ? `Dikumpulkan: ${new Date(session.submittedAt).toLocaleTimeString('id-ID')} WIB`
                              : 'Jawaban telah tersimpan di server'}
                          </p>
                        </div>
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-neutral-200 text-neutral-700">
                          Menunggu Publikasi Nilai
                        </span>
                      </div>
                    )
                  )}
                </div>

                {/* Action Button */}
                <div className="pt-4 mt-1">
                  {isCompleted ? (
                    <Button
                      variant="outline"
                      size="md"
                      disabled
                      className="w-full min-h-[42px] font-bold bg-neutral-100 text-neutral-500 border-neutral-200 cursor-not-allowed"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <AppIcon name="tick" color="gray" size={14} />
                        <span>
                          {isScoreVisible
                            ? `Ujian Telah Dikerjakan (Skor: ${session.score ?? '-'})`
                            : 'Ujian Telah Dikerjakan'}
                        </span>
                      </span>
                    </Button>
                  ) : isLocked ? (
                    <Button
                      variant="outline"
                      size="md"
                      disabled
                      className="w-full min-h-[42px] font-bold bg-danger-50 text-danger-700 border-danger-300 cursor-not-allowed"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <AppIcon name="lock" color="red" size={14} />
                        <span>Layar Terkunci - Hubungi Pengawas</span>
                      </span>
                    </Button>
                  ) : isInProgress ? (
                    <Button
                      variant="primary"
                      size="md"
                      className="w-full min-h-[42px] font-bold shadow-xs cursor-pointer"
                      onClick={() => router.push(`/ujian/${exam.id}/run`)}
                    >
                      ⚡ Lanjutkan Pengerjaan Ujian
                    </Button>
                  ) : getExamLiveStatus(exam).canStart ? (
                    <Button
                      variant="primary"
                      size="md"
                      className="w-full min-h-[42px] font-bold shadow-xs cursor-pointer"
                      onClick={() => handleOpenTokenModal(exam)}
                    >
                      🔑 Masukkan Token & Mulai Ujian
                    </Button>
                  ) : getExamLiveStatus(exam).status === 'UPCOMING' ? (
                    <Button
                      variant="outline"
                      size="md"
                      disabled
                      className="w-full min-h-[42px] font-bold bg-neutral-100 text-neutral-500 border-neutral-300 cursor-not-allowed"
                      title="Ujian belum dapat dimulai sebelum jam yang ditentukan"
                    >
                      ⏳ Ujian Belum Dimulai ({getExamLiveStatus(exam).label})
                    </Button>
                  ) : (
                    <Button
                      variant="outline"
                      size="md"
                      disabled
                      className="w-full min-h-[42px] font-bold bg-neutral-100 text-neutral-400 border-neutral-200 cursor-not-allowed"
                    >
                      ⏹️ Waktu Pengerjaan Telah Berakhir
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Fullscreen Kiosk Preparation View */}
      {selectedExam && (
        <div className="fixed inset-0 z-50 bg-neutral-950/95 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 select-none overflow-y-auto">
          <div className="max-w-md w-full my-auto bg-white rounded-lg p-5 sm:p-6 space-y-4 shadow-2xl border-2 border-primary-600 animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-md bg-primary-600 text-white flex items-center justify-center font-bold text-sm shadow-xs shrink-0">
                  🔒
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-bold text-neutral-900 tracking-tight">
                    Mode Kiosk Pengawas Ujian
                  </h2>
                  <p className="text-[11px] text-neutral-500 font-medium">
                    {selectedExam.title} • Kelas {selectedExam.className}
                  </p>
                </div>
              </div>
            </div>

            {/* Peringatan Sistem Anti-Cheat */}
            <div className="p-3.5 rounded-md bg-amber-50 border border-amber-200 text-amber-950 text-xs space-y-1">
              <p className="font-bold flex items-center gap-1.5 text-amber-900">
                <span>🛡️</span>
                <span>Protokol Keamanan CBT:</span>
              </p>
              <ul className="list-disc list-inside space-y-1 text-[11px] text-amber-900 leading-relaxed">
                <li>Layar otomatis dikunci ke mode <strong>Layar Penuh (Kiosk)</strong>.</li>
                <li><strong>Jangan meminimalkan peramban</strong>, menarik bilah notifikasi, atau membuka aplikasi lain.</li>
                <li>Toleransi pelanggaran: <strong>Maks. {selectedExam.maxViolations || 3}x</strong> sebelum terkunci permanen.</li>
              </ul>
            </div>

            {/* Peringatan jika terdeteksi blur */}
            {prepWarning && (
              <div className="p-3 rounded-md bg-danger-50 border border-danger-200 text-danger-700 text-xs font-semibold flex items-center gap-2">
                <span className="text-base shrink-0">🚨</span>
                <span className="leading-snug">{prepWarning}</span>
              </div>
            )}

            {/* Form Input Token */}
            <form onSubmit={handleStartExam} className="space-y-3.5 pt-1">
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-neutral-800">
                    Token Sesi Ujian:
                  </label>
                  <span className="text-[11px] text-neutral-500">Minta kepada guru/pengawas</span>
                </div>
                <Input
                  type="text"
                  placeholder="CONTOH: MAT7A1"
                  value={examToken}
                  onChange={(e) => {
                    setExamToken(e.target.value.toUpperCase());
                    setTokenError('');
                  }}
                  className="text-center font-mono text-base tracking-widest uppercase font-black"
                  error={tokenError}
                  autoFocus
                />
                {tokenError && (
                  <p className="text-[11px] text-danger-600 font-semibold">{tokenError}</p>
                )}
              </div>

              <div className="flex flex-col-reverse sm:flex-row items-center gap-2 pt-2 border-t border-neutral-100">
                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  disabled={isVerifying}
                  onClick={() => setCancelModalOpen(true)}
                  className="w-full sm:w-1/3 min-h-[42px] cursor-pointer"
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  loading={isVerifying}
                  className="w-full sm:w-2/3 font-bold min-h-[42px] cursor-pointer"
                >
                  Mulai Ujian Sekarang
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Detail & Aksi Ujian dari Kalender */}
      {calendarSelectedExam && (() => {
        const exam = calendarSelectedExam;
        const session = examSessions[exam.id];
        const isCompleted = session?.status === 'SUBMITTED' || session?.status === 'COMPLETED';
        const isLocked = session?.status === 'LOCKED';
        const isInProgress = session?.status === 'IN_PROGRESS';
        const isScoreVisible =
          exam.showScoreToStudent !== false && !String(exam.description || '').includes('[SCORE:0]');
        const live = getExamLiveStatus(exam);
        const chMeta = getChannelMeta(exam);

        return (
          <div
            className="fixed inset-0 z-50 bg-neutral-1000/50 flex items-center justify-center p-4"
            onClick={() => setCalendarSelectedExam(null)}
          >
            <div
              className="w-full max-w-md rounded-xl border border-neutral-300 bg-neutral-50 p-6 space-y-4 shadow-lg"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-2 border-b border-neutral-300 pb-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap gap-1.5">
                    <span className={`px-2.5 py-0.5 rounded-full border text-[10px] font-bold ${chMeta.badgeStyle}`}>
                      {chMeta.shortLabel}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-primary-100 text-primary-800 text-[10px] font-bold">
                      {exam.subject}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-neutral-1000">{exam.title}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setCalendarSelectedExam(null)}
                  className="text-xs font-semibold text-neutral-700 cursor-pointer"
                >
                  Tutup
                </button>
              </div>

              <div className="p-3 rounded-md bg-neutral-100 border border-neutral-300 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-neutral-700">Tanggal:</span>
                  <strong className="text-neutral-1000">
                    {exam.scheduledDate || (exam.startDateTime ? exam.startDateTime.split('T')[0] : 'Hari Ini')}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-neutral-700">Waktu:</span>
                  <strong className="text-neutral-1000">
                    {exam.startTime || '08:00'} – {exam.endTime || '09:30'} WIB
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-neutral-700">Durasi &amp; Pengajar:</span>
                  <strong className="text-neutral-1000">
                    {exam.durationMinutes} Menit · {resolveClassTeacherName(exam)}
                  </strong>
                </div>
              </div>

              {isCompleted && isScoreVisible && (
                <div className="p-3 rounded-md bg-success-50 border border-success-300 flex items-center justify-between text-xs">
                  <span className="font-semibold text-success-800">Hasil Penilaian CBT</span>
                  <strong className="text-xl font-bold text-success-700">
                    {session.score ?? 0} / 100
                  </strong>
                </div>
              )}

              <div className="pt-1">
                {isCompleted ? (
                  <Button variant="outline" size="md" disabled className="w-full font-bold bg-neutral-100 text-neutral-700">
                    {isScoreVisible ? `Ujian Telah Dikerjakan (Skor: ${session.score ?? '-'})` : 'Ujian Telah Dikerjakan'}
                  </Button>
                ) : isLocked ? (
                  <Button variant="outline" size="md" disabled className="w-full font-bold bg-danger-50 text-danger-500 border-danger-300">
                    Layar Terkunci - Hubungi Pengawas
                  </Button>
                ) : isInProgress ? (
                  <Button
                    variant="primary"
                    size="md"
                    className="w-full font-bold cursor-pointer"
                    onClick={() => {
                      setCalendarSelectedExam(null);
                      router.push(`/ujian/${exam.id}/run`);
                    }}
                  >
                    ⚡ Lanjutkan Pengerjaan Ujian
                  </Button>
                ) : live.canStart ? (
                  <Button
                    variant="primary"
                    size="md"
                    className="w-full font-bold cursor-pointer"
                    onClick={() => {
                      setCalendarSelectedExam(null);
                      handleOpenTokenModal(exam);
                    }}
                  >
                    🔑 Masukkan Token &amp; Mulai Ujian
                  </Button>
                ) : live.status === 'UPCOMING' ? (
                  <Button variant="outline" size="md" disabled className="w-full font-bold bg-neutral-100 text-neutral-700">
                    ⏳ Ujian Belum Dimulai ({live.label})
                  </Button>
                ) : (
                  <Button variant="outline" size="md" disabled className="w-full font-bold bg-neutral-100 text-neutral-500">
                    ⏹️ Waktu Pengerjaan Telah Berakhir
                  </Button>
                )}
              </div>
            </div>
          </div>
        );
      })()}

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
    <Suspense fallback={<div className="p-6 text-xs text-neutral-600">Memuat jadwal kanal ujian CBT...</div>}>
      <StudentExamsHubContent />
    </Suspense>
  );
}
