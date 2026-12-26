'use client';

import React, { useState, useEffect, use, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  BellRinging,
  CaretDown,
  CaretUp,
  CheckCircle,
  CheckSquare,
  ClipboardText,
  CornersOut,
  FileText,
  LinkSimple,
  ListChecks,
  LockKey,
  LockKeyOpen,
  SpeakerHigh,
  Square,
  Timer,
  UserCheck,
  Warning,
  XCircle,
} from '@phosphor-icons/react';
import { elearningApi } from '@/lib/elearningApi';
import { tokenStorage } from '@/lib/common/tokenStorage';
import { useProctoring } from '@/hooks/useProctoring';
import Modal from '@/components/Modal';
import Input from '@/components/Input';
import MathText from '@/components/MathText';
import { Badge, Button, Panel, Tile } from '@/components/ui';
import { CountUpNumber } from '@/components/MotionPrimitives';

// Deterministic seeded shuffle (FNV-1a + Mulberry32) agar tiap siswa mendapat urutan acak unik
// namun tetap konsisten apabila browser di-refresh di tengah ujian.
function hashSeed(str) {
  let h = 2166136261 >>> 0;
  const s = String(str || '');
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seededShuffle(list, seedStr) {
  const arr = Array.isArray(list) ? [...list] : [];
  if (arr.length <= 1) return arr;
  let a = hashSeed(seedStr);
  const nextRand = () => {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(nextRand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export default function CBTExamRunnerPage({ params }) {
  const router = useRouter();
  const unwrappedParams = use(params);
  const examId = unwrappedParams.id;

  const [user, setUser] = useState(null);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);
  const [exam, setExam] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [hasStartedExam, setHasStartedExam] = useState(false);

  // Answers & Doubtful states
  const [answers, setAnswers] = useState({});
  const [doubtfuls, setDoubtfuls] = useState({});
  const [secondsLeft, setSecondsLeft] = useState(3600);

  // Modals
  const [showConfirmFinish, setShowConfirmFinish] = useState(false);
  const [isFinishing, setIsFinishing] = useState(false);
  const [finishResult, setFinishResult] = useState(null);
  const [showReviewSheet, setShowReviewSheet] = useState(false);

  // Solusi 2: Supervisor Unlock PIN State
  const [supervisorPinInput, setSupervisorPinInput] = useState('');
  const [supervisorPinError, setSupervisorPinError] = useState('');
  const [isUnlocking, setIsUnlocking] = useState(false);

  // Ukuran Font Soal (A- / A / A+)
  const [fontSize, setFontSize] = useState(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('cbt_exam_font_size');
        if (saved && ['sm', 'base', 'lg', 'xl'].includes(saved)) return saved;
      } catch (_) {}
    }
    return 'base';
  });

  const handleChangeFontSize = (sizeKey) => {
    setFontSize(sizeKey);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('cbt_exam_font_size', sizeKey);
      } catch (_) {}
    }
  };

  const fontClasses = {
    sm: {
      stimulus: 'text-xs',
      question: 'text-xs sm:text-sm',
      option: 'text-xs',
    },
    base: {
      stimulus: 'text-xs sm:text-sm',
      question: 'text-sm sm:text-base',
      option: 'text-xs sm:text-sm',
    },
    lg: {
      stimulus: 'text-sm sm:text-base',
      question: 'text-base sm:text-lg',
      option: 'text-sm sm:text-base',
    },
    xl: {
      stimulus: 'text-base sm:text-lg',
      question: 'text-lg sm:text-xl',
      option: 'text-base sm:text-lg',
    },
  }[fontSize] || {
    stimulus: 'text-xs sm:text-sm',
    question: 'text-sm sm:text-base',
    option: 'text-xs sm:text-sm',
  };

  // Load Exam and Student Session
  useEffect(() => {
    const currentUser = tokenStorage.getUser();
    setUser(currentUser);

    const initExam = async () => {
      setLoading(true);
      try {
        const [examData, questionsData] = await Promise.all([
          elearningApi.getExamById(examId),
          elearningApi.getExamQuestions(examId),
        ]);

        if (!examData) {
          alert('Ujian tidak ditemukan!');
          router.push('/ujian');
          return;
        }

        setExam(examData);
        const studentSeed = currentUser?.id || currentUser?.nisn || currentUser?.username || 'student';
        let preparedQuestions = Array.isArray(questionsData) ? [...questionsData] : [];
        if (examData.shuffleQuestions && preparedQuestions.length > 1) {
          preparedQuestions = seededShuffle(preparedQuestions, `${examId}:${studentSeed}:QUESTIONS`);
        }
        if (examData.shuffleOptions) {
          preparedQuestions = preparedQuestions.map((q) => {
            if ((q.type === 'MCQ' || q.type === 'COMPLEX_MCQ') && Array.isArray(q.options) && q.options.length > 1) {
              return {
                ...q,
                options: seededShuffle(q.options, `${examId}:${studentSeed}:OPTIONS:${q.id}`),
              };
            }
            return q;
          });
        }
        setQuestions(preparedQuestions);

        const scheduleEnd = examData.endDateTime
          ? new Date(examData.endDateTime)
          : (examData.scheduledDate && examData.endTime
              ? new Date(`${examData.scheduledDate}T${examData.endTime}:00`)
              : null);
        const scheduleStart = examData.startDateTime
          ? new Date(examData.startDateTime)
          : (examData.scheduledDate && examData.startTime
              ? new Date(`${examData.scheduledDate}T${examData.startTime}:00`)
              : null);
        if (scheduleStart && !isNaN(scheduleStart.getTime()) && Date.now() < scheduleStart.getTime()) {
          alert('Ujian belum memasuki jadwal pengerjaan.');
          router.push('/ujian');
          return;
        }
        if (scheduleEnd && !isNaN(scheduleEnd.getTime()) && Date.now() >= scheduleEnd.getTime()) {
          alert('Waktu ujian telah berakhir.');
          router.push('/ujian');
          return;
        }

        // Resume or get active session
        const sess = await elearningApi.startExamSession(examId, examData.token || '', currentUser);
        setSession(sess);
        if (sess) {
          // ANTISIPASI: Jika siswa sudah pernah menyelesaikan ujian (SUBMITTED), langsung tampilkan layar selesai
          // dan JANGAN biarkan siswa mengulang ujian kembali!
          if (sess.status === 'SUBMITTED') {
            setAnswers(sess.answers || {});
            setHasStartedExam(true);
            setFinishResult({
              score: sess.score ?? 0,
              correctCount: sess.correctCount ?? null,
              totalAutoGraded: sess.totalAutoGraded ?? (questionsData || []).filter((q) => q.type !== 'ESSAY').length,
              totalQuestions: (questionsData || []).length,
              reviewItems: sess.reviewItems || [],
              alreadySubmitted: true,
            });
            return;
          }

          setAnswers(sess.answers || {});
          setDoubtfuls(sess.doubtfuls || {});
          const scheduleEnd = examData.endDateTime
            ? new Date(examData.endDateTime)
            : (examData.scheduledDate && examData.endTime
                ? new Date(`${examData.scheduledDate}T${examData.endTime}:00`)
                : null);
          const durationSeconds = (examData.durationMinutes || 60) * 60;
          const scheduleRemaining = scheduleEnd && !isNaN(scheduleEnd.getTime())
            ? Math.max(0, Math.floor((scheduleEnd.getTime() - Date.now()) / 1000))
            : durationSeconds;
          setSecondsLeft(Math.min(sess.remainingSeconds || durationSeconds, scheduleRemaining));

          // Sinkronkan jawaban lokal ke backend jika ada
          if (sess.sessionId && sess.answers && Object.keys(sess.answers).length > 0) {
            for (const [qId, a] of Object.entries(sess.answers)) {
              elearningApi.saveAnswer(
                sess.sessionId,
                examId,
                currentUser?.id,
                qId,
                a.selectedOption || '',
                a.essayAnswer || '',
                Boolean(a.isDoubtful)
              );
            }
          }
        }

      } catch (err) {
        console.error(err);
        alert(err.message || 'Gagal memuat sesi ujian!');
        router.push('/ujian');
      } finally {
        setLoading(false);
      }
    };

    initExam();
  }, [examId, router]);

  // Anti-Cheat Engine callback: auto submit or lock
  const handleLockSession = useCallback(async () => {
    // Sesi ujian terkunci otomatis dicatat langsung bersamaan dengan event pelanggaran terakhir (WINDOW_BLUR, TAB_SWITCH, dll.)
    // Tidak perlu merekam log pelanggaran ganda agar riwayat tetap bersih dan akurat
  }, []);

  // Violation recorder
  const handleViolationRecorded = useCallback((violation) => {
    setSession((prev) => {
      if (!prev) return prev;
      const nextCount = Number(prev.violationsCount ?? prev.violations_count ?? 0) + 1;
      return {
        ...prev,
        status: 'LOCKED',
        violationsCount: nextCount,
        violations_count: nextCount,
      };
    });
    if (session && user) {
      elearningApi.recordViolationLog(session.sessionId, examId, user.id, violation);
    }
  }, [session, examId, user]);

  // Connect Proctoring Engine (Solusi 2: Zero Tolerance & Kiosk Auto-Lock)
  const {
    violationsCount,
    isLocked,
    showWarningModal,
    warningMessage,
    dismissWarning,
    requestFullscreen,
    resetViolations,
    testAlarmAudio,
  } = useProctoring({
    examId,
    maxViolations: 1, // Solusi 2: Zero-Tolerance (1x pelanggaran langsung terkunci)
    zeroTolerance: true,
    enabled: !loading && !finishResult && Boolean(session),
    // Validasi PIN Pengawas dilakukan otoritatif di backend (PIN tidak dikirim ke browser siswa)
    unlockPin: '',
    altUnlockPins: [],
    onLock: handleLockSession,
    onViolation: handleViolationRecorded,
    onUnlock: async (unlockInfo) => {
      if (session && user) {
        await elearningApi.recordViolationLog(session.sessionId, examId, user.id, {
          type: 'SUPERVISOR_UNLOCK',
          description: `Kunci ujian berhasil dibuka kembali oleh pengawas dengan PIN resmi (${unlockInfo.pin}).`,
          timestamp: new Date().toISOString(),
        });
      }
      setSupervisorPinInput('');
      setSupervisorPinError('');
    },
  });

  // Kiosk-Mode Touch & Overscroll Lockdown (Cegah munculnya tab bar browser saat scrolling di HP)
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.body.style.overscrollBehavior = 'none';
      document.documentElement.style.overscrollBehavior = 'none';
      return () => {
        document.body.style.overscrollBehavior = '';
        document.documentElement.style.overscrollBehavior = '';
      };
    }
  }, []);

  const examMaxViolations = Math.max(1, Number(exam?.maxViolations || exam?.max_violations || 3));
  const totalViolationsReached = Math.max(
    Number(violationsCount || 0),
    Number(session?.violationsCount || session?.violations_count || 0)
  );
  // Pelanggaran ke-1 s.d. ke-examMaxViolations masih bisa dibuka dengan PIN Pengawas;
  // jika MELEBIHI batas toleransi (> examMaxViolations), layar langsung terkunci permanen!
  const isPermanentlyBlocked = totalViolationsReached > examMaxViolations;

  // Polling otomatis saat layar siswa terkunci / terblokir permanen:
  // Jika Pengawas/Proktor mengklik "Buka Kunci" di Monitoring, layar siswa langsung terbuka otomatis!
  useEffect(() => {
    if ((!isLocked && !isPermanentlyBlocked) || !examId || !session || finishResult) return;
    const studentId = session.studentId || user?.id || user?.nisn || '';
    if (!studentId) return;

    const checkRemoteUnlock = async () => {
      try {
        const latest = await elearningApi.getStudentExamSession(examId, studentId);
        if (!latest) return;
        const srvStatus = String(latest.status || '').toUpperCase();
        const srvViol = Number(latest.violationsCount ?? latest.violations_count ?? 0);
        if (srvStatus === 'IN_PROGRESS' && srvViol < examMaxViolations) {
          resetViolations();
          setSession((prev) => (prev ? {
            ...prev,
            status: 'IN_PROGRESS',
            violationsCount: srvViol,
            violations_count: srvViol,
          } : prev));
          setSupervisorPinInput('');
          setSupervisorPinError('');
        }
      } catch (_) {}
    };

    const interval = setInterval(checkRemoteUnlock, 4000);
    return () => clearInterval(interval);
  }, [isLocked, isPermanentlyBlocked, examId, session, user, finishResult, examMaxViolations, resetViolations]);

  // Auto-refresh soal super ringan: cek endpoint /questions/version (~50 byte dari RAM server, 0 query DB)
  // tiap ~60 detik + jitter acak. Hanya mengunduh ulang daftar soal apabila guru benar-benar menyimpan perubahan soal!
  useEffect(() => {
    if (loading || finishResult || !exam || !examId) return;

    const studentSeed = user?.id || user?.nisn || user?.username || 'student';
    let lastVersion = null;
    let cancelled = false;

    // Ambil versi awal tanpa mengunduh ulang soal
    elearningApi.getExamQuestionsVersion(examId).then((v) => {
      if (!cancelled && v) lastVersion = v;
    }).catch(() => {});

    const checkAndSyncQuestions = async () => {
      if (cancelled) return;
      try {
        const latestVersion = await elearningApi.getExamQuestionsVersion(examId);
        if (!latestVersion) return;
        if (!lastVersion) {
          lastVersion = latestVersion;
          return;
        }
        if (latestVersion === lastVersion) return;

        lastVersion = latestVersion;
        const latestRaw = await elearningApi.getExamQuestions(examId);
        if (cancelled || !Array.isArray(latestRaw) || latestRaw.length === 0) return;

        let prepared = [...latestRaw];
        if (exam.shuffleQuestions && prepared.length > 1) {
          prepared = seededShuffle(prepared, `${examId}:${studentSeed}:QUESTIONS`);
        }
        if (exam.shuffleOptions) {
          prepared = prepared.map((q) => {
            if ((q.type === 'MCQ' || q.type === 'COMPLEX_MCQ') && Array.isArray(q.options) && q.options.length > 1) {
              return {
                ...q,
                options: seededShuffle(q.options, `${examId}:${studentSeed}:OPTIONS:${q.id}`),
              };
            }
            return q;
          });
        }

        setQuestions(prepared);
        setCurrentIndex((prev) => Math.min(prev, Math.max(0, prepared.length - 1)));
      } catch (_) {}
    };

    // Interval 60 detik + jitter acak 0-15 detik agar ratusan siswa tidak menembak server di detik yang sama
    const pollMs = 60000 + Math.floor(Math.random() * 15000);
    const interval = setInterval(checkAndSyncQuestions, pollMs);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [loading, finishResult, exam, examId, user]);

  // Handler Buka Kunci oleh Pengawas Ruangan
  const handleSupervisorUnlockSubmit = async (e) => {
    e.preventDefault();
    if (isPermanentlyBlocked) {
      setSupervisorPinError(
        `Batas maksimal ${examMaxViolations}x pelanggaran telah tercapai. Ujian terkunci permanen dan tidak dapat dibuka dengan PIN.`
      );
      return;
    }
    const entered = supervisorPinInput.trim().toUpperCase();
    if (!entered) {
      setSupervisorPinError('Harap masukkan PIN Pengawas!');
      return;
    }
    if (!session?.sessionId) {
      setSupervisorPinError('Sesi ujian belum tersedia di server. Silakan hubungi Pengawas.');
      return;
    }
    setIsUnlocking(true);
    setSupervisorPinError('');

    // Validasi PIN Pengawas 100% di backend (POST /sessions/:id/unlock) agar PIN tidak pernah terekspos ke browser siswa
    try {
      await elearningApi.unlockStudentSession(examId, session.sessionId, {
        keepCount: true,
        pin: entered,
      });
    } catch (err) {
      setSupervisorPinError(err?.message || 'PIN Pengawas tidak cocok! Hubungi Pengawas di kelas.');
      setIsUnlocking(false);
      return;
    }

    resetViolations();
    setSession((prev) => (prev ? { ...prev, status: 'IN_PROGRESS' } : prev));
    if (user) {
      elearningApi.recordViolationLog(session.sessionId, examId, user.id, {
        type: 'SUPERVISOR_UNLOCK',
        description: 'Kunci ujian berhasil dibuka kembali oleh pengawas (terverifikasi PIN server).',
        timestamp: new Date().toISOString(),
      }).catch(() => {});
    }

    setSupervisorPinInput('');
    setSupervisorPinError('');
    setIsUnlocking(false);
  };

  // Countdown Timer
  useEffect(() => {
    if (loading || finishResult || isLocked) return;

    const timer = setInterval(() => {
      const scheduleEnd = exam?.endDateTime
        ? new Date(exam.endDateTime)
        : (exam?.scheduledDate && exam?.endTime
            ? new Date(`${exam.scheduledDate}T${exam.endTime}:00`)
            : null);

      if (scheduleEnd && !isNaN(scheduleEnd.getTime()) && Date.now() >= scheduleEnd.getTime()) {
        clearInterval(timer);
        handleFinishExam(true);
        return 0;
      }

      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          handleFinishExam(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [loading, finishResult, isLocked]);

  // Format Seconds to MM:SS or HH:MM:SS
  const formatTime = (secs) => {
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    if (h > 0) {
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const currentQ = questions[currentIndex] || null;

  // Handle Select Option (MCQ Tunggal)
  const handleSelectOption = (key) => {
    if (!currentQ || isLocked) return;
    const isCurrentDoubtful = doubtfuls[currentQ.id] || false;
    const newAnswers = {
      ...answers,
      [currentQ.id]: {
        ...answers[currentQ.id],
        selectedOption: key,
        isDoubtful: isCurrentDoubtful,
      },
    };
    setAnswers(newAnswers);

    const activeStudentId = session?.studentId || user?.id || user?.nisn || 'std-active';
    elearningApi.saveAnswer(
      session?.sessionId,
      examId,
      activeStudentId,
      currentQ.id,
      key,
      '',
      isCurrentDoubtful
    );
  };

  // Handle Toggle Option (Pilihan Ganda Kompleks - Multi-Select)
  const handleToggleComplexOption = (key) => {
    if (!currentQ || isLocked) return;
    const isCurrentDoubtful = doubtfuls[currentQ.id] || false;
    const prevAns = answers[currentQ.id] || {};
    const currentList = Array.isArray(prevAns.selectedOptions)
      ? prevAns.selectedOptions
      : (typeof prevAns.selectedOption === 'string' && prevAns.selectedOption && !prevAns.selectedOption.startsWith('{')
          ? prevAns.selectedOption.split(',').map((s) => s.trim()).filter(Boolean)
          : []);
    const nextList = currentList.includes(key)
      ? currentList.filter((k) => k !== key)
      : [...currentList, key];
    const serialized = nextList.join(',');

    const newAnswers = {
      ...answers,
      [currentQ.id]: {
        ...prevAns,
        selectedOptions: nextList,
        selectedOption: serialized,
        isDoubtful: isCurrentDoubtful,
      },
    };
    setAnswers(newAnswers);

    const activeStudentId = session?.studentId || user?.id || user?.nisn || 'std-active';
    elearningApi.saveAnswer(
      session?.sessionId,
      examId,
      activeStudentId,
      currentQ.id,
      serialized,
      '',
      isCurrentDoubtful
    );
  };

  // Handle Select True / False (Benar atau Salah)
  const handleSelectTrueFalse = (val) => {
    if (!currentQ || isLocked) return;
    const isCurrentDoubtful = doubtfuls[currentQ.id] || false;
    const newAnswers = {
      ...answers,
      [currentQ.id]: {
        ...answers[currentQ.id],
        selectedOption: val, // 'TRUE' | 'FALSE'
        trueFalseAnswer: val === 'TRUE',
        isDoubtful: isCurrentDoubtful,
      },
    };
    setAnswers(newAnswers);

    const activeStudentId = session?.studentId || user?.id || user?.nisn || 'std-active';
    elearningApi.saveAnswer(
      session?.sessionId,
      examId,
      activeStudentId,
      currentQ.id,
      val,
      '',
      isCurrentDoubtful
    );
  };

  // Handle Select Matching Pair (Menjodohkan / Pencocokan)
  const handleSelectMatchingPair = (pairId, rightVal, leftText, pIdx) => {
    if (!currentQ || isLocked) return;
    const isCurrentDoubtful = doubtfuls[currentQ.id] || false;
    const prevAns = answers[currentQ.id] || {};
    let prevMatching = prevAns.matchingAnswers;
    if (!prevMatching && typeof prevAns.selectedOption === 'string' && prevAns.selectedOption.startsWith('{')) {
      try {
        prevMatching = JSON.parse(prevAns.selectedOption);
      } catch (_) {}
    }
    prevMatching = prevMatching || {};
    const nextMatching = { ...prevMatching };
    if (pairId !== undefined && pairId !== null && pairId !== '') {
      nextMatching[pairId] = rightVal;
      nextMatching[String(pairId)] = rightVal;
    }
    if (leftText) {
      nextMatching[String(leftText).trim()] = rightVal;
    }
    if (pIdx !== undefined && pIdx !== null) {
      nextMatching[pIdx + 1] = rightVal;
      nextMatching[String(pIdx + 1)] = rightVal;
      nextMatching[`idx_${pIdx}`] = rightVal;
    }
    const serialized = JSON.stringify(nextMatching);

    const newAnswers = {
      ...answers,
      [currentQ.id]: {
        ...prevAns,
        matchingAnswers: nextMatching,
        selectedOption: serialized,
        isDoubtful: isCurrentDoubtful,
      },
    };
    setAnswers(newAnswers);

    const activeStudentId = session?.studentId || user?.id || user?.nisn || 'std-active';
    elearningApi.saveAnswer(
      session?.sessionId,
      examId,
      activeStudentId,
      currentQ.id,
      serialized,
      '',
      isCurrentDoubtful
    );
  };

  // Handle Essay Answer
  const handleEssayChange = (text) => {
    if (!currentQ || isLocked) return;
    const isCurrentDoubtful = doubtfuls[currentQ.id] || false;
    const newAnswers = {
      ...answers,
      [currentQ.id]: {
        essayAnswer: text,
        isDoubtful: isCurrentDoubtful,
      },
    };
    setAnswers(newAnswers);

    const activeStudentId = session?.studentId || user?.id || user?.nisn || 'std-active';

    elearningApi.saveAnswer(
      session?.sessionId,
      examId,
      activeStudentId,
      currentQ.id,
      '',
      text,
      isCurrentDoubtful
    );
  };

  // Toggle Doubtful
  const handleToggleDoubtful = () => {
    if (!currentQ || isLocked) return;
    const currentVal = doubtfuls[currentQ.id] || false;
    const newVal = !currentVal;
    const updated = { ...doubtfuls, [currentQ.id]: newVal };
    setDoubtfuls(updated);

    const activeStudentId = session?.studentId || user?.id || user?.nisn || 'std-active';
    const ans = answers[currentQ.id];
    elearningApi.saveAnswer(
      session?.sessionId,
      examId,
      activeStudentId,
      currentQ.id,
      ans?.selectedOption || '',
      ans?.essayAnswer || '',
      newVal
    );
  };

  // Finish and Submit
  const handleFinishExam = async (force = false) => {
    if (!force && !showConfirmFinish) {
      setShowConfirmFinish(true);
      return;
    }

    setIsFinishing(true);
    try {
      const activeStudentId = session?.studentId || user?.id || user?.nisn || 'std-active';
      const res = await elearningApi.finishExamSession(session?.sessionId, examId, activeStudentId, answers);
      setFinishResult(res);
      setShowConfirmFinish(false);
    } catch (err) {
      alert('Gagal mengirimkan jawaban: ' + err.message);
    } finally {
      setIsFinishing(false);
    }
  };


  // Keyboard shortcut listener (A, B, C, D, E)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (isLocked || showConfirmFinish || finishResult) return;
      if (currentQ?.type === 'MCQ') {
        const key = e.key.toUpperCase();
        if (['A', 'B', 'C', 'D', 'E'].includes(key)) {
          const exists = currentQ.options.some((o) => o.key === key);
          if (exists) handleSelectOption(key);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentQ, isLocked, showConfirmFinish, finishResult]);

  // Loading state
  if (loading) {
    return (
      <div className="callback-page">
        <Panel className="callback-card">
          <span className="spinner" aria-hidden="true" />
          <p className="card-title m-0">Menyiapkan Ruang Ujian &amp; Sistem Anti-Cheat...</p>
          <p className="card-subtitle m-0">Mohon tunggu sebentar, sesi ujian Anda sedang dimuat.</p>
        </Panel>
      </div>
    );
  }

  // Result state
  if (finishResult) {
    const isScoreVisible = exam?.showScoreToStudent !== false && !String(exam?.description || '').includes('[SCORE:0]');
    const canReviewAnswers = Boolean(exam?.showAnswersToStudent);

    return (
      <div className="page">
        <Panel className={`mx-auto w-full flex flex-col gap-5 ${showReviewSheet ? 'max-w-2xl' : 'max-w-md'}`.trim()}>
          <div className="flex flex-col items-center text-center gap-2">
            <span className="tile__icon tone-success">
              <CheckCircle size={24} weight="duotone" aria-hidden="true" />
            </span>
            <h1 className="page-title m-0">Ujian Telah Selesai!</h1>
            <p className="page-subtitle m-0">
              Jawaban Anda telah tersimpan dan diverifikasi oleh server CBT Spenspra.
            </p>
          </div>

          <div className="kv-panel flex flex-col gap-3">
            <div className="kv-row">
              <span className="list-meta">Peserta</span>
              <span className="list-title">{user?.fullName || user?.full_name}</span>
            </div>
            <div className="kv-row">
              <span className="list-meta">Mata Pelajaran</span>
              <Badge tone="primary">{exam?.subject}</Badge>
            </div>

            {/* Skenario 1: Guru Menyembunyikan Nilai Siswa */}
            {!isScoreVisible ? (
              <div className="alert alert-info flex-col items-start">
                <div className="flex items-center gap-2">
                  <LockKey size={16} weight="duotone" aria-hidden="true" />
                  <strong>Nilai Disembunyikan oleh Guru</strong>
                </div>
                <p className="m-0">
                  Skor dan hasil evaluasi ujian tidak dipublikasikan secara langsung ke siswa. Silakan hubungi guru pengampu untuk informasi nilai akhir.
                </p>
              </div>
            ) : finishResult.totalMcq === 0 ? (
              /* Skenario 2: Ujian Murni Esai */
              <div className="flex flex-col gap-3">
                <div className="kv-row">
                  <span className="list-meta">Tipe Ujian</span>
                  <Badge tone="primary">
                    Uraian / Esai ({finishResult.totalEssay || questions.length} Soal)
                  </Badge>
                </div>
                <div className="alert alert-success flex-col items-start">
                  <div className="flex items-center gap-2">
                    <CheckCircle size={16} weight="duotone" aria-hidden="true" />
                    <strong>Jawaban Esai Berhasil Disimpan</strong>
                  </div>
                  <p className="m-0">
                    Seluruh lembar jawaban esai Anda telah tersimpan di sistem. Skor akhir akan dinilai dan dipublikasikan oleh Guru Pengampu setelah proses koreksi.
                  </p>
                </div>
              </div>
            ) : (
              /* Skenario 3: Ada Soal Objektif / PG & Nilai Ditampilkan */
              <div className="flex flex-col gap-3">
                <div className="kv-row">
                  <span className="list-meta">Jawaban Benar (Objektif)</span>
                  <Badge tone="success">
                    {finishResult.correctCount} / {finishResult.totalMcq} Soal
                  </Badge>
                </div>

                {finishResult.totalEssay > 0 && (
                  <div className="kv-row">
                    <span className="list-meta">Soal Uraian / Esai</span>
                    <Badge tone="primary">
                      {finishResult.totalEssay} Soal (Koreksi Manual)
                    </Badge>
                  </div>
                )}

                <Tile tone="primary" className="flex items-center justify-between gap-3">
                  <span className="stat-label">
                    {finishResult.totalEssay > 0 ? 'Skor Sementara (Objektif)' : 'Skor Akhir Ujian'}
                  </span>
                  <strong className="stat-value">
                    <CountUpNumber value={Number(finishResult.score ?? 0)} />
                  </strong>
                </Tile>
              </div>
            )}

            {/* Opsi Buka Lembar Jawaban & Pembahasan */}
            {canReviewAnswers && isScoreVisible && (
              <div className="flex flex-col gap-3 pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  className="w-full justify-between"
                  onClick={() => setShowReviewSheet(!showReviewSheet)}
                  startIcon={<FileText size={16} weight="duotone" aria-hidden="true" />}
                  endIcon={
                    showReviewSheet ? (
                      <CaretUp size={16} weight="duotone" aria-hidden="true" />
                    ) : (
                      <CaretDown size={16} weight="duotone" aria-hidden="true" />
                    )
                  }
                >
                  {showReviewSheet ? 'Sembunyikan Lembar Jawaban' : 'Lihat Lembar Jawaban & Pembahasan'}
                </Button>

                {showReviewSheet && (
                  <div className="list max-h-80 overflow-y-auto">
                    {(finishResult.reviewItems || []).length === 0 ? (
                      <div className="kv-panel text-center">Tidak ada data pembahasan untuk ditampilkan.</div>
                    ) : (
                      finishResult.reviewItems.map((item, idx) => {
                        const isCorrect = item.isCorrect;
                        const isEssay = item.type === 'ESSAY';
                        const badgeTone = isEssay
                          ? 'info'
                          : isCorrect
                          ? 'success'
                          : 'danger';
                        const badgeText = isEssay ? 'Uraian / Esai' : isCorrect ? 'Benar (+10)' : 'Salah (0)';

                        return (
                          <Tile
                            key={item.questionId || idx}
                            tone={badgeTone}
                            className="flex flex-col gap-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="list-title">Soal No. {item.questionNumber || (idx + 1)}</span>
                              <Badge tone={badgeTone}>{badgeText}</Badge>
                            </div>
                            <p className="m-0">{item.questionText}</p>

                            <div className="kv-panel flex flex-col gap-2">
                              <div className="flex items-start gap-2">
                                <span className="list-meta w-24 shrink-0">Jawaban Kamu:</span>
                                <span className="list-title flex-1 whitespace-pre-wrap">
                                  {item.studentAnswerDisplay || '-'}
                                </span>
                              </div>
                              <div className="flex items-start gap-2">
                                <span className="list-meta w-24 shrink-0">Kunci Jawaban:</span>
                                <span className="list-title flex-1 whitespace-pre-wrap">
                                  {item.correctAnswerDisplay || '-'}
                                </span>
                              </div>
                            </div>
                          </Tile>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <Button
            variant="primary"
            className="w-full"
            onClick={() => router.push('/ujian')}
          >
            Kembali ke Portal Ujian
          </Button>
        </Panel>
      </div>
    );
  }

  // Helper mengecek apakah suatu nomor soal sudah dijawab oleh siswa
  const checkIsAnswered = (q) => {
    if (!q) return false;
    const ans = answers[q.id];
    if (!ans) return false;
    if (q.type === 'MCQ' || q.type === 'TRUE_FALSE') {
      return Boolean(ans.selectedOption && String(ans.selectedOption).trim() !== '');
    }
    if (q.type === 'COMPLEX_MCQ') {
      if (Array.isArray(ans.selectedOptions) && ans.selectedOptions.length > 0) return true;
      return Boolean(ans.selectedOption && String(ans.selectedOption).trim() !== '');
    }
    if (q.type === 'MATCHING') {
      let mAns = ans.matchingAnswers;
      if (!mAns && typeof ans.selectedOption === 'string' && ans.selectedOption.startsWith('{')) {
        try {
          mAns = JSON.parse(ans.selectedOption);
        } catch (_) {}
      }
      mAns = mAns || {};
      const pairs = Array.isArray(q.matchingPairs) ? q.matchingPairs : [];
      return pairs.length > 0 && pairs.some((p, pIdx) => {
        const val =
          mAns[p.id] ??
          mAns[String(p.id)] ??
          mAns[`idx_${pIdx}`] ??
          mAns[(p.left || '').trim()] ??
          mAns[pIdx + 1] ??
          mAns[String(pIdx + 1)];
        if (Array.isArray(val)) return val.filter((v) => String(v || '').trim() !== '').length > 0;
        return Boolean(val && String(val).trim() !== '');
      });
    }
    if (q.type === 'ESSAY') {
      return Boolean(ans.essayAnswer && String(ans.essayAnswer).trim() !== '');
    }
    return Boolean(ans.selectedOption || ans.essayAnswer);
  };

  // Answer status summary
  const totalQuestions = questions.length;
  const answeredCount = questions.filter((q) => checkIsAnswered(q)).length;
  const doubtfulCount = questions.filter((q) => Boolean(doubtfuls[q.id])).length;
  const unansweredCount = Math.max(0, totalQuestions - answeredCount);

  return (
    <div className="min-h-screen flex flex-col relative">

      {/* GERBANG MASUK MODE UJIAN */}
      {isMounted && !hasStartedExam && !finishResult && createPortal(
        <div className="modal-overlay">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="exam-gate-title"
            className="modal modal-sm"
          >
            <div className="modal-head">
              <div className="flex items-center gap-3 min-w-0">
                <span className="service-icon">
                  <LockKey size={18} weight="duotone" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <div id="exam-gate-title">Ruang Ujian Online CBT Spenspra</div>
                  <p className="modal-subtitle truncate">
                    {exam?.title} ({exam?.subject || 'Mata Pelajaran'})
                  </p>
                </div>
              </div>
              <Badge tone="primary" className="shrink-0">CBT</Badge>
            </div>

            <div className="modal-body">
              <div className="alert alert-warning flex-col items-start">
                <div className="flex items-center gap-2">
                  <LockKey size={16} weight="duotone" aria-hidden="true" />
                  <strong>Protokol Pengawasan Anti-Cheat Aktif:</strong>
                </div>
                <ul className="pl-4 m-0 space-y-1">
                  <li>Layar perangkat Anda akan dikunci ke <strong>Mode Layar Penuh (Fullscreen)</strong>.</li>
                  <li><strong>Sirene alarm darurat</strong> akan berbunyi otomatis dan lembar ujian terkunci jika menekan tombol <strong>Home</strong>, menarik status bar notifikasi, atau berpindah aplikasi.</li>
                  <li>Jika terkunci, hanya <strong>Pengawas Ruangan</strong> yang dapat membukanya kembali dengan PIN Pengawas.</li>
                </ul>
              </div>

              <div className="kv-panel flex flex-col gap-2">
                <div className="flex items-center gap-2 list-title">
                  <SpeakerHigh size={16} weight="duotone" aria-hidden="true" />
                  <span>Pengaturan Audio &amp; Mode Hening:</span>
                </div>
                <p className="list-meta m-0">
                  Pastikan HP Anda <strong>TIDAK dalam Mode Hening (Silent / Jangan Ganggu)</strong> dan <strong>Volume Media dinaikkan</strong> agar suara alarm darurat terdengar saat ada pelanggaran.
                </p>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={testAlarmAudio}
                  startIcon={<BellRinging size={15} weight="duotone" aria-hidden="true" />}
                >
                  Uji Coba Suara &amp; Getaran Alarm
                </Button>
              </div>

              <p className="hint text-center m-0">
                Durasi pengerjaan: {exam?.durationMinutes || 90} menit · Total {totalQuestions} soal
              </p>
            </div>

            <div className="modal-foot">
              <Button
                variant="primary"
                className="w-full"
                startIcon={<LockKey size={16} weight="duotone" aria-hidden="true" />}
                onClick={() => {
                  requestFullscreen();
                  setHasStartedExam(true);
                }}
              >
                Kunci Layar Penuh &amp; Mulai Ujian
              </Button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* 1. PORTAL HEADER */}
      <header className="portal-header px-4 py-3">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
          {/* Tombol Kembali */}
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => router.push('/ujian')}
            className="shrink-0"
            title="Kembali ke Portal Ujian"
            aria-label="Kembali ke Portal Ujian"
            startIcon={<ArrowLeft size={16} weight="duotone" aria-hidden="true" />}
          >
            <span className="hidden sm:inline">Portal</span>
          </Button>

          {/* Judul Ujian */}
          <div className="flex-1 min-w-0">
            <div className="hero-title m-0 truncate">{exam?.title}</div>
            <p className="hero-subtitle m-0 truncate">
              {totalQuestions} Soal · {exam?.durationMinutes || 90} menit
            </p>
          </div>

          {/* Timer + Anti-Cheat + Fullscreen */}
          <div className="actions shrink-0">
            <Badge tone="primary" className="hidden md:inline-flex">Anti-Cheat</Badge>
            {violationsCount > 0 && (
              <Badge tone="danger">
                Pelanggaran {violationsCount}/{exam?.maxViolations || 3}
              </Badge>
            )}
            <Badge tone={secondsLeft < 300 ? 'danger' : 'primary'}>
              <Timer size={14} weight="duotone" aria-hidden="true" />
              <span>{formatTime(secondsLeft)}</span>
            </Badge>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={requestFullscreen}
              className="hidden sm:inline-flex shrink-0"
              title="Layar Penuh"
              startIcon={<CornersOut size={15} weight="duotone" aria-hidden="true" />}
            >
              Penuh
            </Button>
          </div>
        </div>
      </header>

      {/* 2. MAIN BODY: Left Sidebar (Nomor Soal) + Right (Konten Soal) */}
      <div className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 flex flex-col lg:flex-row gap-5 items-start">

        {/* LEFT SIDEBAR: Nomor Soal */}
        <Panel
          as="aside"
          title="Nomor Soal"
          icon={<ListChecks size={20} weight="duotone" aria-hidden="true" />}
          badges={
            <Badge tone="primary" title="Klik nomor untuk berpindah soal">
              {answeredCount}/{totalQuestions}
            </Badge>
          }
          className="w-full lg:w-64 shrink-0 lg:sticky lg:top-20"
        >
          <progress
            className="progress progress-success"
            value={answeredCount}
            max={Math.max(1, totalQuestions)}
          />

          {/* Grid Nomor Soal */}
          <div className="kv-panel">
            <div className="grid grid-cols-5 gap-2">
              {questions.map((q, idx) => {
                const isCurrent = idx === currentIndex;
                const isAnswered = checkIsAnswered(q);
                const isDoubtful = Boolean(doubtfuls[q.id]);

                return (
                  <button
                    key={q.id || idx}
                    type="button"
                    onClick={() => setCurrentIndex(idx)}
                    className={`choice-card items-center justify-center py-2 px-1 ${
                      isCurrent ? 'is-active' : !isDoubtful && isAnswered ? 'is-complete' : ''
                    }`.trim()}
                    title={`Soal No. ${idx + 1}`}
                  >
                    {isDoubtful && !isCurrent ? (
                      <Badge tone="warning">{idx + 1}</Badge>
                    ) : (
                      <span className="list-title">{idx + 1}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Legenda */}
          <div className="kv-panel flex flex-col gap-2">
            <div className="kv-row">
              <Badge tone="success">Dijawab</Badge>
              <span className="list-title">{answeredCount}</span>
            </div>
            <div className="kv-row">
              <Badge tone="warning">Ragu-Ragu</Badge>
              <span className="list-title">{doubtfulCount}</span>
            </div>
            <div className="kv-row">
              <Badge tone="primary">Soal Aktif</Badge>
              <span className="list-title">No. {currentIndex + 1}</span>
            </div>
            <div className="kv-row">
              <Badge tone="info">Belum Dijawab</Badge>
              <span className="list-title">{unansweredCount}</span>
            </div>
          </div>

          <Button
            variant="secondary"
            size="sm"
            className="w-full"
            onClick={() => setShowConfirmFinish(true)}
          >
            Selesaikan Ujian
          </Button>
        </Panel>

        {/* RIGHT: Konten Soal */}
        <Panel
          title={`Soal Nomor ${currentIndex + 1}`}
          icon={<ClipboardText size={20} weight="duotone" aria-hidden="true" />}
          className="flex-1 min-w-0 w-full"
          action={
            <div className="actions">
              {/* Pengatur Ukuran Font */}
              <div
                className="actions"
                role="group"
                aria-label="Ukuran Huruf Soal"
              >
                {[
                  { key: 'sm', label: 'A-', title: 'Ukuran Huruf Kecil' },
                  { key: 'base', label: 'A', title: 'Ukuran Huruf Normal' },
                  { key: 'lg', label: 'A+', title: 'Ukuran Huruf Besar' },
                  { key: 'xl', label: 'A++', title: 'Ukuran Huruf Sangat Besar' },
                ].map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => handleChangeFontSize(opt.key)}
                    title={opt.title}
                    className={`tab ${fontSize === opt.key ? 'is-active' : ''}`.trim()}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {/* Ragu-ragu Toggle */}
              <Button
                type="button"
                size="sm"
                variant={doubtfuls[currentQ?.id] ? 'tone' : 'secondary'}
                tone={doubtfuls[currentQ?.id] ? 'warning' : 'primary'}
                onClick={handleToggleDoubtful}
              >
                <span className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={Boolean(doubtfuls[currentQ?.id])}
                    onChange={() => {}}
                    tabIndex={-1}
                  />
                  <span>Ragu-Ragu</span>
                </span>
              </Button>
            </div>
          }
        >
          {/* Question Content */}
          <div className="flex flex-col gap-4">
            {/* 1. Stimulus Kasus / Wacana / Teks Bacaan (Jika ada) */}
            {currentQ?.stimulusText && (
              <div className="kv-panel flex flex-col gap-2">
                <div className="doc-section-title flex items-center gap-2">
                  <FileText size={16} weight="duotone" aria-hidden="true" />
                  <span>Wacana / Stimulus Kasus</span>
                </div>
                <div className={`${fontClasses.stimulus} whitespace-pre-wrap`}>
                  <MathText text={currentQ.stimulusText} />
                </div>
              </div>
            )}

            {/* 2. Gambar / Diagram / Flowchart Soal (Jika ada) */}
            {currentQ?.imageUrl && (
              <div className="kv-panel flex flex-col items-center justify-center gap-2">
                <img
                  src={currentQ.imageUrl}
                  alt={`Gambar Soal No. ${currentIndex + 1}`}
                  className="max-h-72 sm:max-h-96 w-auto max-w-full"
                />
                <span className="hint">Gambar Pendukung Soal No. {currentIndex + 1}</span>
              </div>
            )}

            {/* 3. Teks Pertanyaan */}
            <div className={`${fontClasses.question} whitespace-pre-wrap`}>
              <MathText text={currentQ?.questionText} />
            </div>

            {/* Petunjuk Pengerjaan Berdasarkan Tipe Soal */}
            {currentQ?.type === 'MCQ' && (
              <div className="alert alert-info">
                <span><strong>Pilihan Ganda (Tunggal):</strong> Silakan klik salah satu opsi jawaban yang paling tepat.</span>
              </div>
            )}

            {currentQ?.type === 'COMPLEX_MCQ' && (
              <div className="alert alert-info">
                <span><strong>Pilihan Ganda Kompleks:</strong> Centang semua pilihan yang Anda anggap benar (bisa memilih lebih dari satu jawaban).</span>
              </div>
            )}

            {currentQ?.type === 'TRUE_FALSE' && (
              <div className="alert alert-info">
                <CheckCircle size={16} weight="duotone" aria-hidden="true" className="shrink-0 mt-0.5" />
                <span><strong>Benar / Salah:</strong> Tentukan apakah pernyataan di atas bernilai BENAR atau SALAH dengan menekan salah satu tombol pilihan di bawah.</span>
              </div>
            )}

            {currentQ?.type === 'MATCHING' && (
              <div className="alert alert-info">
                <LinkSimple size={16} weight="duotone" aria-hidden="true" className="shrink-0 mt-0.5" />
                <span><strong>Pencocokan / Menjodohkan:</strong> Pasangkan setiap premis di kolom kiri dengan pilihan jawaban yang cocok pada kolom kanan.</span>
              </div>
            )}

            {/* 4A. Pilihan Ganda Tunggal (Radio Style) */}
            {currentQ?.type === 'MCQ' && (
              <div className="kv-panel flex flex-col gap-3">
                {currentQ?.options?.map((opt, optIdx) => {
                  const isSelected = answers[currentQ.id]?.selectedOption === opt.key;
                  const displayLabel = exam?.shuffleOptions ? String.fromCharCode(65 + optIdx) : opt.key;

                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => handleSelectOption(opt.key)}
                      className={`choice-card ${isSelected ? 'is-active' : ''}`.trim()}
                    >
                      <div className="flex items-center gap-3 w-full">
                        <Badge tone={isSelected ? 'info' : 'primary'} className="shrink-0">
                          {displayLabel}
                        </Badge>
                        <div className="flex-1 min-w-0">
                          {opt.text && (
                            <span className={`${fontClasses.option} block`}>
                              <MathText text={opt.text} />
                            </span>
                          )}
                          {(opt.imageUrl || opt.image_url) && (
                            <img
                              src={opt.imageUrl || opt.image_url}
                              alt={`Pilihan ${opt.key}`}
                              className="max-h-44 max-w-full mt-1"
                            />
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* 4B. Pilihan Ganda Kompleks (Checkbox Multi-Select) */}
            {currentQ?.type === 'COMPLEX_MCQ' && (
              <div className="kv-panel flex flex-col gap-3">
                {currentQ?.options?.map((opt, optIdx) => {
                  const curAns = answers[currentQ.id] || {};
                  const selectedList = Array.isArray(curAns.selectedOptions)
                    ? curAns.selectedOptions
                    : (typeof curAns.selectedOption === 'string' && curAns.selectedOption && !curAns.selectedOption.startsWith('{')
                        ? curAns.selectedOption.split(',').map((s) => s.trim()).filter(Boolean)
                        : []);
                  const isSelected = selectedList.includes(opt.key);
                  const displayLabel = exam?.shuffleOptions ? String.fromCharCode(65 + optIdx) : opt.key;

                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => handleToggleComplexOption(opt.key)}
                      className={`choice-card ${isSelected ? 'is-active' : ''}`.trim()}
                    >
                      <div className="flex items-center gap-3 w-full">
                        <Badge tone={isSelected ? 'success' : 'primary'} className="shrink-0">
                          {isSelected ? (
                            <CheckSquare size={14} weight="duotone" aria-hidden="true" />
                          ) : (
                            <Square size={14} weight="duotone" aria-hidden="true" />
                          )}
                        </Badge>
                        <Badge tone={isSelected ? 'info' : 'primary'} className="shrink-0">
                          {displayLabel}
                        </Badge>
                        <div className="flex-1 min-w-0">
                          {opt.text && (
                            <span className={`${fontClasses.option} block`}>
                              <MathText text={opt.text} />
                            </span>
                          )}
                          {(opt.imageUrl || opt.image_url) && (
                            <img
                              src={opt.imageUrl || opt.image_url}
                              alt={`Pilihan ${opt.key}`}
                              className="max-h-44 max-w-full mt-1"
                            />
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* 4C. Benar / Salah (True / False Interactive Buttons) */}
            {currentQ?.type === 'TRUE_FALSE' && (
              <div className="kv-panel grid grid-cols-1 sm:grid-cols-2 gap-4">
                {(() => {
                  const ansVal = answers[currentQ.id]?.selectedOption;
                  const isTrue = ansVal === 'TRUE' || answers[currentQ.id]?.trueFalseAnswer === true;
                  const isFalse = ansVal === 'FALSE' || answers[currentQ.id]?.trueFalseAnswer === false;

                  return (
                    <>
                      <button
                        type="button"
                        onClick={() => handleSelectTrueFalse('TRUE')}
                        className={`choice-card ${isTrue ? 'is-active' : ''}`.trim()}
                      >
                        <div className="flex items-center gap-3 w-full">
                          <Badge tone="success" className="shrink-0">
                            <CheckCircle size={14} weight="duotone" aria-hidden="true" />
                          </Badge>
                          <div className="min-w-0">
                            <div className="list-title">BENAR (TRUE)</div>
                            <div className="list-meta">Pernyataan di atas bernilai benar</div>
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSelectTrueFalse('FALSE')}
                        className={`choice-card ${isFalse ? 'is-active' : ''}`.trim()}
                      >
                        <div className="flex items-center gap-3 w-full">
                          <Badge tone="danger" className="shrink-0">
                            <XCircle size={14} weight="duotone" aria-hidden="true" />
                          </Badge>
                          <div className="min-w-0">
                            <div className="list-title">SALAH (FALSE)</div>
                            <div className="list-meta">Pernyataan di atas bernilai salah</div>
                          </div>
                        </div>
                      </button>
                    </>
                  );
                })()}
              </div>
            )}

            {/* 4D. Menjodohkan / Pencocokan (Tampilan 2 Kolom: Kolom A Premis di Kiri, Kolom B Jawaban di Kanan) */}
            {currentQ?.type === 'MATCHING' && (
              <div>
                {(() => {
                  const pairs = Array.isArray(currentQ?.matchingPairs) ? currentQ.matchingPairs : [];
                  const allRightOptions = Array.from(
                    new Set([
                      ...(Array.isArray(currentQ?.matchingRightOptions) ? currentQ.matchingRightOptions : []),
                      ...pairs.flatMap((p) => (Array.isArray(p.rights) && p.rights.length > 0 ? p.rights : [p.right])),
                    ].map((s) => String(s || '').trim()).filter(Boolean))
                  );
                  const isMultiMatching =
                    pairs.some((p) => Array.isArray(p.rights) && p.rights.length > 1);

                  if (pairs.length === 0) {
                    return (
                      <div className="kv-panel text-center">
                        Belum ada item pencocokan untuk butir soal ini.
                      </div>
                    );
                  }

                  const curAns = answers[currentQ.id] || {};
                  let mMap = curAns.matchingAnswers;
                  if (!mMap && typeof curAns.selectedOption === 'string' && curAns.selectedOption.startsWith('{')) {
                    try {
                      mMap = JSON.parse(curAns.selectedOption);
                    } catch (_) {}
                  }
                  mMap = mMap || {};

                  return (
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                      {/* Kolom A: Pernyataan / Premis */}
                      <div className="lg:col-span-7 flex flex-col gap-3">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="section-heading">Kolom A — Pernyataan / Kasus</span>
                          <Badge tone="primary">
                            {isMultiMatching ? 'Klik 1 atau lebih huruf Kolom B' : 'Klik 1 pasangan huruf Kolom B'}
                          </Badge>
                        </div>
                        {pairs.map((pair, pIdx) => {
                          const pairKey = pair.id !== undefined && pair.id !== null && pair.id !== '' ? pair.id : pIdx + 1;
                          const rawSelected =
                            mMap[pairKey] ??
                            mMap[String(pairKey)] ??
                            mMap[`idx_${pIdx}`] ??
                            mMap[(pair.left || '').trim()] ??
                            mMap[pIdx + 1] ??
                            mMap[String(pIdx + 1)] ??
                            (isMultiMatching ? [] : '');
                          const selectedList = Array.isArray(rawSelected)
                            ? rawSelected
                            : (rawSelected ? [rawSelected] : []);

                          return (
                            <Tile
                              key={pair.id || pIdx}
                              tone="primary"
                              className="flex flex-col gap-3"
                            >
                              <div className="flex items-start gap-2">
                                <Badge tone="primary" className="shrink-0">{pIdx + 1}</Badge>
                                <p className={`${fontClasses.option} list-title m-0 flex-1`}>
                                  <MathText text={pair.left} />
                                </p>
                              </div>

                              <div className="actions">
                                <span className="hint">Pasangkan:</span>
                                {allRightOptions.map((optText, oIdx) => {
                                  const letter = String.fromCharCode(65 + oIdx);
                                  const isChecked = selectedList.includes(optText);
                                  return (
                                    <button
                                      key={oIdx}
                                      type="button"
                                      onClick={() => {
                                        if (isMultiMatching) {
                                          const nextList = isChecked
                                            ? selectedList.filter((item) => item !== optText)
                                            : [...selectedList, optText];
                                          handleSelectMatchingPair(pairKey, nextList, pair.left, pIdx);
                                        } else {
                                          handleSelectMatchingPair(pairKey, isChecked ? '' : optText, pair.left, pIdx);
                                        }
                                      }}
                                      className={`choice-card w-auto py-1 px-3 ${isChecked ? 'is-active' : ''}`.trim()}
                                    >
                                      <span className="flex items-center gap-1">
                                        {isChecked && (
                                          <CheckCircle size={13} weight="duotone" aria-hidden="true" />
                                        )}
                                        <span>{letter}</span>
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            </Tile>
                          );
                        })}
                      </div>

                      {/* Kolom B: Daftar Pilihan Jawaban */}
                      <Tile tone="info" className="lg:col-span-5 flex flex-col gap-3 lg:sticky lg:top-20">
                        <div className="doc-section-title">
                          Kolom B — Pilihan Jawaban ({allRightOptions.length} Opsi)
                        </div>
                        <div className="list">
                          {allRightOptions.map((optText, oIdx) => {
                            const letter = String.fromCharCode(65 + oIdx);
                            const displayOpt = String(optText || '').replace(/^[A-Z]\s*[.)\]:\-]\s+/, '').trim() || optText;
                            return (
                              <div key={oIdx} className="kv-panel py-2.5 px-3">
                                <div className="flex items-start gap-2 min-w-0">
                                  <Badge tone="primary" className="shrink-0">{letter}</Badge>
                                  <span className={`${fontClasses.option} flex-1`}>
                                    <MathText text={displayOpt} />
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </Tile>
                    </div>
                  );
                })()}
              </div>
            )}

            {/* 4E. Essay Textarea */}
            {currentQ?.type === 'ESSAY' && (
              <div className="kv-panel field">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <label className="label">Lembar Jawaban Uraian / Esai</label>
                  <span className="hint">
                    Tuliskan jawaban per poin (misal: a. ..., b. ..., c. ...)
                  </span>
                </div>
                <textarea
                  rows={7}
                  placeholder="Tuliskan uraian jawaban Anda di sini secara lengkap dan terstruktur...&#10;Contoh:&#10;a. Berdasarkan teks di atas...&#10;b. Titik-titik pseudocode: (1) ... (2) ...&#10;c. Langkah algoritma flowchart..."
                  value={answers[currentQ.id]?.essayAnswer || ''}
                  onChange={(e) => handleEssayChange(e.target.value)}
                  className="textarea"
                />
              </div>
            )}
          </div>

          {/* Bottom Actions: Previous, Next, Finish */}
          <div className="flex items-center justify-between gap-3 pt-4">
            <Button
              variant="secondary"
              disabled={currentIndex === 0}
              onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
              startIcon={<ArrowLeft size={16} weight="duotone" aria-hidden="true" />}
            >
              Sebelumnya
            </Button>

            <div className="actions">
              {currentIndex < totalQuestions - 1 ? (
                <Button
                  variant="primary"
                  onClick={() => setCurrentIndex((prev) => Math.min(totalQuestions - 1, prev + 1))}
                  endIcon={<ArrowRight size={16} weight="duotone" aria-hidden="true" />}
                >
                  Selanjutnya
                </Button>
              ) : (
                <Button
                  variant="primary"
                  onClick={() => setShowConfirmFinish(true)}
                >
                  Kumpulkan Ujian
                </Button>
              )}
            </div>
          </div>
        </Panel>
      </div>

      {/* 3. PROCTORING WARNING MODAL (TAB SWITCH / WINDOW BLUR DETECTED) */}
      <Modal
        isOpen={showWarningModal && !isLocked}
        onClose={dismissWarning}
        title="Peringatan Pelanggaran Anti-Cheat!"
        size="md"
        footerActions={
          <Button
            variant="danger"
            className="w-full"
            onClick={dismissWarning}
          >
            Saya Mengerti, Kembali ke Ujian
          </Button>
        }
      >
        <div className="flex flex-col items-center text-center gap-3">
          <span className="tile__icon tone-danger">
            <Warning size={24} weight="duotone" aria-hidden="true" />
          </span>
          <h4 className="card-title m-0">
            Terdeteksi Aktivitas di Luar Jendela Ujian!
          </h4>
          <p className="list-meta m-0">
            {warningMessage || 'Anda terdeteksi membuka tab baru, meminimalkan browser, atau keluar dari mode fullscreen.'}
          </p>
          <Badge tone="danger">
            Pelanggaran ke-{violationsCount} dari maksimal {exam?.maxViolations || 3} kali toleransi.
          </Badge>
        </div>
      </Modal>

      {/* 4. FULLSCREEN SCREEN LOCK MODAL */}
      {isMounted && (isLocked || isPermanentlyBlocked) && createPortal(
        <div className="modal-overlay">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="exam-lock-title"
            className="modal modal-sm"
          >
            <div className="modal-head">
              <div className="flex items-center gap-2 min-w-0">
                <LockKey size={18} weight="duotone" aria-hidden="true" />
                <span id="exam-lock-title" className="truncate">
                  {isPermanentlyBlocked ? 'Akses Ujian Diblokir Permanen!' : 'Lembar Ujian Terkunci!'}
                </span>
              </div>
              <Badge tone="danger" className="shrink-0">ALARM AKTIF</Badge>
            </div>

            {isPermanentlyBlocked ? (
              <>
                <div className="modal-body">
                  <p className="m-0">
                    {`Anda telah mencapai batas maksimal pelanggaran (${totalViolationsReached}/${examMaxViolations}x). Sesi ujian dihentikan secara otomatis dan tidak dapat dibuka kembali dengan PIN.`}
                  </p>
                  <div>
                    <Badge tone="danger">
                      Pelanggaran Tercatat: {totalViolationsReached} / {examMaxViolations}x
                    </Badge>
                  </div>
                  <div className="alert alert-danger flex-col items-start">
                    <strong>Ujian Tidak Dapat Diakses Lagi</strong>
                    <p className="m-0">
                      Batas toleransi {examMaxViolations}x pelanggaran sudah habis. Fitur buka kunci dengan PIN Pengawas telah dinonaktifkan. Silakan lapor kepada Pengawas / Proktor ruangan.
                    </p>
                  </div>
                </div>
                <div className="modal-foot">
                  <Button
                    type="button"
                    variant="danger"
                    onClick={() => router.push('/ujian')}
                    className="w-full"
                  >
                    Kembali ke Portal Ujian
                  </Button>
                </div>
              </>
            ) : (
              <form onSubmit={handleSupervisorUnlockSubmit} className="flex flex-col flex-1 min-h-0">
                <div className="modal-body">
                  <p className="m-0">
                    {warningMessage || 'Terdeteksi menekan tombol Home, menarik panel notifikasi HP, berpindah tab, atau keluar dari peramban ujian.'}
                  </p>
                  <div>
                    <Badge tone="danger">
                      Pelanggaran Tercatat: {totalViolationsReached} / {examMaxViolations}x
                    </Badge>
                  </div>
                  <div className="alert alert-warning flex-col items-start">
                    <div className="flex items-center gap-2">
                      <UserCheck size={16} weight="duotone" aria-hidden="true" />
                      <strong>Petunjuk Pengawas Ruangan:</strong>
                    </div>
                    <p className="m-0">
                      Sirene darurat sedang berbunyi. Masukkan <strong>PIN Pengawas</strong> resmi di bawah ini untuk menghentikan sirene dan membuka kembali lembar ujian siswa.
                    </p>
                  </div>

                  <Input
                    id="supervisor-pin-input"
                    type="password"
                    inputMode="text"
                    autoComplete="off"
                    label="PIN Buka Kunci Pengawas"
                    placeholder="Masukkan PIN Pengawas"
                    value={supervisorPinInput}
                    onChange={(e) => {
                      setSupervisorPinInput(e.target.value.toUpperCase());
                      setSupervisorPinError('');
                    }}
                    error={supervisorPinError}
                    className="text-center"
                  />
                </div>
                <div className="modal-foot">
                  <Button
                    type="submit"
                    variant="primary"
                    loading={isUnlocking}
                    className="w-full"
                    startIcon={<LockKeyOpen size={16} weight="duotone" aria-hidden="true" />}
                  >
                    Matikan Alarm &amp; Buka Kunci Ujian
                  </Button>
                </div>
              </form>
            )}
          </div>
        </div>,
        document.body
      )}

      {/* 5. CONFIRM FINISH MODAL */}
      <Modal
        isOpen={showConfirmFinish}
        onClose={() => !isFinishing && setShowConfirmFinish(false)}
        title="Konfirmasi Pengumpulan Ujian"
        size="md"
        footerActions={
          <>
            <Button
              variant="secondary"
              disabled={isFinishing}
              onClick={() => setShowConfirmFinish(false)}
            >
              Lanjutkan Mengerjakan
            </Button>
            <Button
              variant="primary"
              loading={isFinishing}
              onClick={() => handleFinishExam(true)}
            >
              Ya, Kumpulkan Sekarang
            </Button>
          </>
        }
      >
        <p className="m-0">
          Apakah Anda yakin ingin menyelesaikan dan mengumpulkan ujian ini sekarang? Pastikan seluruh soal telah Anda periksa dengan seksama.
        </p>

        <div className="grid grid-cols-3 gap-2">
          <Tile tone="success" className="text-center flex flex-col items-center gap-1 p-3">
            <span className="stat-label">Dijawab</span>
            <Badge tone="success">{answeredCount} Soal</Badge>
          </Tile>
          <Tile tone="warning" className="text-center flex flex-col items-center gap-1 p-3">
            <span className="stat-label">Ragu-Ragu</span>
            <Badge tone="warning">{doubtfulCount} Soal</Badge>
          </Tile>
          <Tile tone="danger" className="text-center flex flex-col items-center gap-1 p-3">
            <span className="stat-label">Belum Dijawab</span>
            <Badge tone="danger">{unansweredCount} Soal</Badge>
          </Tile>
        </div>
      </Modal>
    </div>
  );
}
