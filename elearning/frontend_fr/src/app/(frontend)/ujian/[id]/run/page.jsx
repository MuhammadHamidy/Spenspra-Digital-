  'use client';

import React, { useState, useEffect, use, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { elearningApi } from '@/lib/elearningApi';
import { tokenStorage } from '@/lib/common/tokenStorage';
import { useProctoring } from '@/hooks/useProctoring';
import Button from '@/components/Button';
import Modal from '@/components/Modal';
import AppIcon from '@/components/AppIcon';
import MathText from '@/components/MathText';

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
      stimulus: 'text-xs leading-relaxed',
      question: 'text-xs sm:text-sm leading-relaxed',
      option: 'text-xs leading-normal',
    },
    base: {
      stimulus: 'text-xs sm:text-sm leading-relaxed',
      question: 'text-sm sm:text-base leading-relaxed',
      option: 'text-xs sm:text-sm leading-normal',
    },
    lg: {
      stimulus: 'text-sm sm:text-base leading-relaxed',
      question: 'text-base sm:text-lg leading-relaxed',
      option: 'text-sm sm:text-base leading-normal',
    },
    xl: {
      stimulus: 'text-base sm:text-lg leading-relaxed',
      question: 'text-lg sm:text-xl leading-relaxed',
      option: 'text-base sm:text-lg leading-normal',
    },
  }[fontSize] || {
    stimulus: 'text-xs sm:text-sm leading-relaxed',
    question: 'text-sm sm:text-base leading-relaxed',
    option: 'text-xs sm:text-sm leading-normal',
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
    isFullscreen,
    showWarningModal,
    warningMessage,
    dismissWarning,
    requestFullscreen,
    unlockSession,
    resetViolations,
    wakeLockActive,
    playAlarmSirene,
    stopAlarmSirene,
    testAlarmAudio,
  } = useProctoring({
    examId,
    maxViolations: 1, // Solusi 2: Zero-Tolerance (1x pelanggaran langsung terkunci)
    zeroTolerance: true,
    enabled: !loading && !finishResult && Boolean(session),
    // Jika ujian memiliki PIN Pengawas khusus, HANYA terima PIN Pengawas (jangan terima Token Ujian siswa!)
    unlockPin: exam?.supervisorPin || exam?.token || '',
    altUnlockPins: exam?.supervisorPin ? [exam.supervisorPin] : [exam?.token].filter(Boolean),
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
  // HANYA membuka otomatis setelah server benar-benar pernah mencatat LOCKED lalu berubah menjadi IN_PROGRESS
  // (ketika Pengawas/Proktor mengklik "Buka Kunci" di Monitoring), agar tidak pernah terbuka sendiri sebelum PIN diisi!
  useEffect(() => {
    if ((!isLocked && !isPermanentlyBlocked) || !examId || !session || finishResult) return;
    const studentId = session.studentId || user?.id || user?.nisn || '';
    if (!studentId) return;

    let seenServerLocked = isPermanentlyBlocked;

    const checkRemoteUnlock = async () => {
      try {
        const latest = await elearningApi.getStudentExamSession(examId, studentId);
        if (!latest) return;
        const srvStatus = String(latest.status || '').toUpperCase();
        const srvViol = Number(latest.violationsCount ?? latest.violations_count ?? 0);
        if (srvStatus === 'LOCKED') {
          seenServerLocked = true;
          return;
        }
        if (seenServerLocked && srvStatus === 'IN_PROGRESS' && srvViol <= examMaxViolations) {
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
    setIsUnlocking(true);
    setSupervisorPinError('');

    const examToken = String(exam?.token || '').trim().toUpperCase();
    const officialSupervisorPin = String(exam?.supervisorPin || '').trim().toUpperCase();

    // Tolak tegas jika siswa mencoba memasukkan Token Ujian padahal ujian memiliki PIN Pengawas khusus
    if (officialSupervisorPin && examToken && officialSupervisorPin !== examToken && entered === examToken) {
      setSupervisorPinError('Token ujian tidak dapat digunakan untuk membuka kunci! Minta PIN Pengawas ruangan.');
      setIsUnlocking(false);
      return;
    }

    const expectedPin = officialSupervisorPin || examToken;
    const isValidPin = Boolean(expectedPin && entered === expectedPin);

    const res = unlockSession(entered);
    if (!res.success || !isValidPin) {
      setSupervisorPinError(res.message || 'PIN Pengawas tidak cocok! Hubungi Pengawas di kelas.');
      setIsUnlocking(false);
      return;
    }

    // Beritahukan ke server backend agar status sesi kembali IN_PROGRESS (tetap pertahankan hitungan violation_count!)
    try {
      if (session?.sessionId) {
        await elearningApi.unlockStudentSession(examId, session.sessionId, { keepCount: true });
      }
      setSession((prev) => (prev ? { ...prev, status: 'IN_PROGRESS' } : prev));
    } catch (err) {
      console.warn('Gagal sinkronisasi unlock ke backend:', err);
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
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
        <div className="text-center space-y-3">
          <div className="w-12 h-12 border-4 border-[#4B3B78] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-white text-sm font-semibold tracking-wide">
            Menyiapkan Ruang Ujian & Sistem Anti-Cheat...
          </p>
        </div>
      </div>
    );
  }

  // Result state
  if (finishResult) {
    const isScoreVisible = exam?.showScoreToStudent !== false && !String(exam?.description || '').includes('[SCORE:0]');
    const canReviewAnswers = Boolean(exam?.showAnswersToStudent);

    return (
      <div className="min-h-screen bg-neutral-100 flex items-center justify-center p-4 select-none">
        <div className={`w-full bg-white rounded-[16px] p-6 sm:p-8 shadow-xl text-center space-y-6 animate-in zoom-in-95 transition-all ${showReviewSheet ? 'max-w-2xl' : 'max-w-md'}`}>
          <div className="w-16 h-16 rounded-full bg-success-100 text-success-600 mx-auto flex items-center justify-center">
            <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
            </svg>
          </div>

          <div className="space-y-1">
            <h2 className="text-2xl font-bold text-neutral-900">Ujian Telah Selesai!</h2>
            <p className="text-xs text-neutral-500">
              Jawaban Anda telah tersimpan dan diverifikasi oleh server CBT Spenspra.
            </p>
          </div>

          <div className="p-4 rounded-[12px] bg-neutral-50 border border-neutral-200/80 space-y-3">
            <div className="flex items-center justify-between text-xs text-neutral-600">
              <span>Peserta:</span>
              <span className="font-bold text-neutral-900">{user?.fullName || user?.full_name}</span>
            </div>
            <div className="flex items-center justify-between text-xs text-neutral-600">
              <span>Mata Pelajaran:</span>
              <span className="font-bold text-primary-500">{exam?.subject}</span>
            </div>

            {/* Skenario 1: Guru Menyembunyikan Nilai Siswa */}
            {!isScoreVisible ? (
              <div className="pt-2 border-t border-neutral-200 text-left">
                <div className="p-3 rounded-lg bg-neutral-100/90 border border-neutral-200 text-neutral-600 space-y-1">
                  <div className="flex items-center gap-1.5 font-bold text-xs text-neutral-800">
                    <AppIcon name="lock" color="grey" size={14} />
                    <span>Nilai Disembunyikan oleh Guru</span>
                  </div>
                  <p className="text-[11px] text-neutral-500 leading-relaxed">
                    Skor dan hasil evaluasi ujian tidak dipublikasikan secara langsung ke siswa. Silakan hubungi guru pengampu untuk informasi nilai akhir.
                  </p>
                </div>
              </div>
            ) : finishResult.totalMcq === 0 ? (
              /* Skenario 2: Ujian Murni Esai */
              <div className="pt-2 border-t border-neutral-200 space-y-2 text-left">
                <div className="flex items-center justify-between text-xs text-neutral-600">
                  <span>Tipe Ujian:</span>
                  <span className="font-bold text-primary-700 bg-primary-100 px-2.5 py-0.5 rounded-full">
                    Uraian / Esai ({finishResult.totalEssay || questions.length} Soal)
                  </span>
                </div>
                <div className="p-2.5 rounded-lg bg-success-50 border border-success-200 text-success-900 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-success-800">
                    <span>✓</span>
                    <span>Jawaban Esai Berhasil Disimpan</span>
                  </div>
                  <p className="text-[11px] text-success-700 leading-relaxed">
                    Seluruh lembar jawaban esai Anda telah tersimpan di sistem. Skor akhir akan dinilai dan dipublikasikan oleh Guru Pengampu setelah proses koreksi.
                  </p>
                </div>
              </div>
            ) : (
              /* Skenario 3: Ada Soal Objektif / PG & Nilai Ditampilkan */
              <>
                <div className="flex items-center justify-between text-xs text-neutral-600">
                  <span>Jawaban Benar (Objektif):</span>
                  <span className="font-bold text-success-600">
                    {finishResult.correctCount} / {finishResult.totalMcq} Soal
                  </span>
                </div>

                {finishResult.totalEssay > 0 && (
                  <div className="flex items-center justify-between text-xs text-neutral-600">
                    <span>Soal Uraian / Esai:</span>
                    <span className="font-bold text-primary-700 bg-primary-50 px-2 py-0.5 rounded border border-primary-200">
                      {finishResult.totalEssay} Soal (Koreksi Manual)
                    </span>
                  </div>
                )}

                <div className="pt-2 border-t border-neutral-200 flex items-center justify-between text-sm">
                  <span className="font-bold text-neutral-800">
                    {finishResult.totalEssay > 0 ? 'Skor Sementara (Objektif):' : 'Skor Akhir Ujian:'}
                  </span>
                  <span className="text-2xl font-black text-primary-500">{finishResult.score}</span>
                </div>
              </>
            )}

            {/* Opsi Buka Lembar Jawaban & Pembahasan */}
            {canReviewAnswers && isScoreVisible && (
              <div className="pt-2 border-t border-neutral-200 text-left">
                <button
                  type="button"
                  onClick={() => setShowReviewSheet(!showReviewSheet)}
                  className="w-full py-2.5 px-3.5 rounded-xl border border-primary-300 bg-primary-50 hover:bg-primary-100 text-primary-900 font-bold text-xs flex items-center justify-between transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <AppIcon name="file" color="purple" size={15} />
                    <span>{showReviewSheet ? 'Sembunyikan Lembar Jawaban' : 'Lihat Lembar Jawaban & Pembahasan'}</span>
                  </span>
                  <span className="text-xs font-bold text-primary-700">{showReviewSheet ? '▲ Tutup' : '▼ Buka'}</span>
                </button>

                {showReviewSheet && (
                  <div className="mt-3 max-h-80 overflow-y-auto space-y-3 pr-1 text-xs">
                    {(finishResult.reviewItems || []).length === 0 ? (
                      <p className="text-center text-neutral-500 py-3">Tidak ada data pembahasan untuk ditampilkan.</p>
                    ) : (
                      finishResult.reviewItems.map((item, idx) => {
                        const isCorrect = item.isCorrect;
                        const isEssay = item.type === 'ESSAY';
                        const badgeBg = isEssay
                          ? 'bg-blue-50 text-blue-800 border-blue-200'
                          : isCorrect
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-rose-50 text-rose-800 border-rose-200';
                        const badgeText = isEssay ? 'Uraian / Esai' : isCorrect ? 'Benar (+10)' : 'Salah (0)';

                        return (
                          <div key={item.questionId || idx} className="p-3.5 rounded-xl border border-neutral-200 bg-white space-y-2 shadow-2xs">
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-neutral-800">Soal No. {item.questionNumber || (idx + 1)}</span>
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${badgeBg}`}>
                                {badgeText}
                              </span>
                            </div>
                            <p className="text-neutral-700 leading-relaxed font-medium">{item.questionText}</p>

                            <div className="p-2.5 rounded-lg bg-neutral-50 border border-neutral-200 space-y-1.5 text-[11px]">
                              <div className="flex items-start gap-1">
                                <span className="text-neutral-500 font-semibold w-24 shrink-0">Jawaban Kamu:</span>
                                <span className={`font-bold flex-1 whitespace-pre-line ${isCorrect ? 'text-emerald-700' : isEssay ? 'text-blue-700' : 'text-rose-600'}`}>
                                  {item.studentAnswerDisplay || '-'}
                                </span>
                              </div>
                              <div className="flex items-start gap-1 pt-1.5 border-t border-neutral-200">
                                <span className="text-neutral-500 font-semibold w-24 shrink-0">Kunci Jawaban:</span>
                                <span className="font-bold text-neutral-900 flex-1 whitespace-pre-line">
                                  {item.correctAnswerDisplay || '-'}
                                </span>
                              </div>
                            </div>
                          </div>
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
            size="lg"
            className="w-full"
            onClick={() => router.push('/ujian')}
          >
            Kembali ke Portal Ujian
          </Button>
        </div>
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
    <div className="min-h-screen bg-neutral-100 flex flex-col select-none relative font-sans overscroll-none touch-pan-y">

      {/* GERBANG MASUK MODE UJIAN (SCROLLABLE DI LAYAR LANDSCAPE / ROTATED & SEMUA BROWSER NON-CHROME) */}
      {!hasStartedExam && !finishResult && (
        <div
          className="fixed inset-0 z-[9999] bg-neutral-950/95 overflow-y-auto overscroll-contain touch-manipulation"
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          <div className="min-h-full w-full flex items-start sm:items-center justify-center p-3 sm:p-4 py-6">
            <div className="max-w-md w-full bg-white rounded-2xl p-5 sm:p-7 text-center space-y-4 sm:space-y-5 shadow-2xl border border-neutral-200 my-auto">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#4B3B78] to-[#5B3E96] text-white mx-auto flex items-center justify-center text-2xl font-black shadow-md">
              CBT
            </div>

            <div className="space-y-1.5">
              <h2 className="text-xl font-black text-neutral-900 tracking-tight">
                Ruang Ujian Online CBT Spenspra
              </h2>
              <p className="text-xs text-neutral-600 leading-relaxed">
                {exam?.title} ({exam?.subject || 'Mata Pelajaran'})
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-left text-xs space-y-2 text-amber-950">
              <p className="font-bold flex items-center gap-1.5 text-amber-900">
                <AppIcon name="lock" color="yellow" size={16} />
                <span>Protokol Pengawasan Anti-Cheat Aktif:</span>
              </p>
              <ul className="list-disc pl-4 space-y-1 text-[11px] text-amber-800 leading-relaxed">
                <li>Layar perangkat Anda akan dikunci ke <strong>Mode Layar Penuh (Fullscreen)</strong>.</li>
                <li><strong>Sirene alarm darurat</strong> akan berbunyi otomatis dan lembar ujian terkunci jika menekan tombol <strong>Home</strong>, menarik status bar notifikasi, atau berpindah aplikasi.</li>
                <li>Jika terkunci, hanya <strong>Pengawas Ruangan</strong> yang dapat membukanya kembali dengan PIN Pengawas.</li>
              </ul>
            </div>

            <div className="p-3.5 rounded-xl bg-violet-50/80 border border-violet-200 text-left space-y-2 text-xs">
              <div className="flex items-center gap-1.5 font-bold text-violet-950">
                <AppIcon name="notification" color="purple" size={15} />
                <span>Pengaturan Audio & Mode Hening:</span>
              </div>
              <p className="text-[11px] text-violet-900 leading-relaxed">
                Pastikan HP Anda <strong>TIDAK dalam Mode Hening (Silent / Jangan Ganggu)</strong> dan <strong>Volume Media dinaikkan</strong> agar suara alarm darurat terdengar saat ada pelanggaran.
              </p>
              <button
                type="button"
                onClick={testAlarmAudio}
                className="w-full py-2 px-3 rounded-lg bg-white border border-violet-300 hover:bg-violet-100 text-violet-900 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
              >
                <AppIcon name="timer" color="purple" size={14} />
                <span>Uji Coba Suara & Getaran Alarm</span>
              </button>
            </div>

            <Button
              variant="primary"
              size="lg"
              className="w-full font-bold shadow-md min-h-[48px] text-sm bg-gradient-to-r from-[#4B3B78] to-[#5B3E96] hover:brightness-110 text-white flex items-center justify-center gap-2 cursor-pointer"
              onClick={() => {
                requestFullscreen();
                setHasStartedExam(true);
              }}
            >
              <AppIcon name="lock" color="white" size={16} />
              <span>Kunci Layar Penuh & Mulai Ujian</span>
            </Button>

            <p className="text-[11px] text-neutral-400">
              Durasi pengerjaan: {exam?.durationMinutes || 90} menit • Total {totalQuestions} soal
            </p>
            </div>
          </div>
        </div>
      )}

      {/* 1. ACCENT HEADER (Tema Brand Spenspra: Deep Violet / Indigo Gradient) */}
      <header className="bg-gradient-to-r from-[#3B2C63] via-[#4B3B78] to-[#5B3E96] text-white px-4 sm:px-6 py-3.5 relative overflow-hidden sticky top-0 z-30 shadow-md">
        {/* Dekoratif lingkaran */}
        <div className="absolute right-4 top-[-20px] w-28 h-28 rounded-full bg-white/5 pointer-events-none" />
        <div className="absolute right-16 top-[-10px] w-16 h-16 rounded-full bg-white/5 pointer-events-none" />
        <div className="absolute right-0 bottom-[-30px] w-20 h-20 rounded-full bg-white/5 pointer-events-none" />

        <div className="max-w-7xl mx-auto flex items-center gap-3">
          {/* Tombol Kembali */}
          <button
            type="button"
            onClick={() => router.push('/ujian')}
            className="w-8 h-8 flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 transition-colors shrink-0 text-white cursor-pointer"
            title="Kembali ke Portal Ujian"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M15 19l-7-7 7-7" />
            </svg>
          </button>

          {/* Judul Ujian */}
          <div className="flex-1 min-w-0">
            <h1 className="text-sm sm:text-base font-bold text-white truncate leading-tight">
              {exam?.title}
            </h1>
            <div className="flex items-center gap-3 mt-0.5">
              <span className="flex items-center gap-1 text-xs font-semibold text-white/80">
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                </svg>
                {totalQuestions} Soal
              </span>
              <span className="flex items-center gap-1 text-xs font-semibold text-white/80">
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                {exam?.durationMinutes || 90} menit
              </span>
            </div>
          </div>

          {/* Timer + Anti-Cheat + Fullscreen */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 text-white text-xs font-semibold border border-white/15">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span>Anti-Cheat</span>
            </div>
            {violationsCount > 0 && (
              <div className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-red-600 text-white text-xs font-bold animate-bounce shadow-xs">
                <span>⚠️ {violationsCount}/{exam?.maxViolations || 3}</span>
              </div>
            )}
            <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full font-mono text-sm font-bold border ${
              secondsLeft < 300
                ? 'bg-red-600 text-white border-red-400 animate-pulse'
                : 'bg-white/15 text-white border-white/20'
            }`}>
              <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span>{formatTime(secondsLeft)}</span>
            </div>
            <button
              type="button"
              onClick={requestFullscreen}
              className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-semibold transition-colors border border-white/20 cursor-pointer"
              title="Layar Penuh"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4" />
              </svg>
              Penuh
            </button>
          </div>
        </div>
      </header>

      {/* 2. MAIN BODY: Left Sidebar (Nomor Soal) + Right (Konten Soal) */}
      <div className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 flex flex-col lg:flex-row gap-5 items-start">

        {/* LEFT SIDEBAR: Nomor Soal */}
        <aside className="w-full lg:w-64 shrink-0 bg-white rounded-[12px] border border-neutral-200 shadow-sm p-4 space-y-3 lg:sticky lg:top-[90px]">
          <div className="flex items-center gap-2">
            <h3 className="text-xs font-bold uppercase tracking-widest text-neutral-700">
              Nomor Soal
            </h3>
            <span className="w-5 h-5 rounded-full bg-neutral-800 text-white flex items-center justify-center text-[10px] font-bold shrink-0 cursor-default" title="Klik nomor untuk berpindah soal">
              i
            </span>
          </div>

          {/* Grid Nomor Bulat */}
          <div className="grid grid-cols-5 gap-2">
            {questions.map((q, idx) => {
              const isCurrent = idx === currentIndex;
              const isAnswered = checkIsAnswered(q);
              const isDoubtful = Boolean(doubtfuls[q.id]);

              let circleClass = 'border-2 border-neutral-300 text-neutral-600 bg-white hover:border-neutral-400';
              if (isDoubtful) {
                circleClass = 'border-2 border-amber-500 bg-amber-400 text-neutral-900 font-bold';
              } else if (isAnswered) {
                circleClass = 'border-2 border-success-600 bg-success-600 text-white font-bold';
              }
              if (isCurrent) {
                circleClass = 'border-2 border-primary-600 bg-primary-50 text-primary-700 font-bold ring-2 ring-primary-300 ring-offset-1';
              }

              return (
                <button
                  key={q.id || idx}
                  type="button"
                  onClick={() => setCurrentIndex(idx)}
                  className={`w-full aspect-square rounded-full text-xs font-bold transition-all flex items-center justify-center cursor-pointer ${circleClass}`}
                  title={`Soal No. ${idx + 1}`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>

          {/* Legenda */}
          <div className="pt-3 border-t border-neutral-100 space-y-1.5 text-[11px] text-neutral-600 font-medium">
            <div className="flex items-center gap-2">
              <span className="w-3.5 h-3.5 rounded-full bg-success-600 border-2 border-success-600 shrink-0" />
              <span>Dijawab ({answeredCount})</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3.5 h-3.5 rounded-full bg-amber-400 border-2 border-amber-500 shrink-0" />
              <span>Ragu-Ragu ({doubtfulCount})</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3.5 h-3.5 rounded-full bg-white border-2 border-orange-500 shrink-0" />
              <span>Soal Aktif</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3.5 h-3.5 rounded-full bg-white border-2 border-neutral-300 shrink-0" />
              <span>Belum Dijawab ({unansweredCount})</span>
            </div>
          </div>

          <Button
            variant="accent"
            size="sm"
            className="w-full mt-1"
            onClick={() => setShowConfirmFinish(true)}
          >
            Selesaikan Ujian
          </Button>
        </aside>

        {/* RIGHT: Konten Soal */}
        <div className="flex-1 min-w-0 space-y-4">
          <div className="bg-white rounded-[12px] border border-neutral-200 shadow-sm p-5 sm:p-7 space-y-5">
            {/* Heading Soal + Pengatur Ukuran Font + Ragu-ragu */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-neutral-100">
              <h2 className="text-base sm:text-lg font-bold text-neutral-900">
                Soal Nomor {currentIndex + 1}
              </h2>

              <div className="flex items-center gap-2 flex-wrap">
                {/* Pengatur Ukuran Font */}
                <div
                  className="inline-flex items-center rounded-full border border-neutral-200 bg-neutral-50 p-0.5"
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
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer ${
                        fontSize === opt.key
                          ? 'bg-primary-600 text-white shadow-2xs'
                          : 'text-neutral-600 hover:text-neutral-900 hover:bg-neutral-200/70'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {/* Ragu-ragu Toggle */}
                <button
                  type="button"
                  onClick={handleToggleDoubtful}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer border ${
                    doubtfuls[currentQ?.id]
                      ? 'bg-amber-400 text-neutral-900 border-amber-500'
                      : 'bg-neutral-50 text-neutral-600 border-neutral-300 hover:bg-neutral-100'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={Boolean(doubtfuls[currentQ?.id])}
                    onChange={() => {}}
                    className="rounded text-amber-500 focus:ring-0"
                  />
                  <span>Ragu-Ragu</span>
                </button>
              </div>
            </div>

            {/* Question Content */}
            <div className="space-y-4">
              {/* 1. Stimulus Kasus / Wacana / Teks Bacaan (Jika ada) */}
              {currentQ?.stimulusText && (
                <div className="p-4 sm:p-5 rounded-xl bg-amber-50/70 border border-amber-200 text-amber-950 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-900 border-b border-amber-200 pb-2">
                    <AppIcon name="file" color="yellow" size={15} />
                    <span>Wacana / Stimulus Kasus</span>
                  </div>
                  <div className={`${fontClasses.stimulus} font-sans whitespace-pre-wrap text-amber-950`}>
                    <MathText text={currentQ.stimulusText} />
                  </div>
                </div>
              )}

              {/* 2. Gambar / Diagram / Flowchart Soal (Jika ada) */}
              {currentQ?.imageUrl && (
                <div className="p-3 sm:p-4 rounded-xl bg-neutral-50 border border-neutral-200 flex flex-col items-center justify-center">
                  <img
                    src={currentQ.imageUrl}
                    alt={`Gambar Soal No. ${currentIndex + 1}`}
                    className="max-h-72 sm:max-h-96 w-auto max-w-full rounded-lg object-contain bg-white shadow-xs p-1.5"
                  />
                  <span className="text-[11px] text-neutral-400 mt-1 italic">
                    Gambar Pendukung Soal No. {currentIndex + 1}
                  </span>
                </div>
              )}

              {/* 3. Teks Pertanyaan */}
              <div className={`${fontClasses.question} text-neutral-900 whitespace-pre-wrap font-medium`}>
                <MathText text={currentQ?.questionText} />
              </div>

              {/* Petunjuk Pengerjaan Berdasarkan Tipe Soal */}
              {currentQ?.type === 'MCQ' && (
                <div className="flex items-start gap-2 p-3 rounded-lg bg-blue-50 border border-blue-200 text-blue-800 text-xs">
                  <svg className="w-4 h-4 shrink-0 mt-0.5 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <span><strong>Pilihan Ganda (Tunggal):</strong> Silakan klik salah satu opsi jawaban yang paling tepat.</span>
                </div>
              )}

              {currentQ?.type === 'COMPLEX_MCQ' && (
                <div className="flex items-start gap-2 p-3 rounded-lg bg-primary-50 border border-primary-200 text-primary-900 text-xs">
                  <svg className="w-4 h-4 shrink-0 mt-0.5 text-primary-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <span><strong>Pilihan Ganda Kompleks:</strong> Centang semua pilihan yang Anda anggap benar (bisa memilih lebih dari satu jawaban).</span>
                </div>
              )}

              {currentQ?.type === 'TRUE_FALSE' && (
                <div className="flex items-start gap-2 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-950 text-xs">
                  <AppIcon name="survey" color="green" size={16} />
                  <span><strong>Benar / Salah:</strong> Tentukan apakah pernyataan di atas bernilai BENAR atau SALAH dengan menekan salah satu tombol pilihan di bawah.</span>
                </div>
              )}

              {currentQ?.type === 'MATCHING' && (
                <div className="flex items-start gap-2 p-3 rounded-lg bg-violet-50 border border-violet-200 text-violet-950 text-xs">
                  <AppIcon name="link" color="purple" size={16} />
                  <span><strong>Pencocokan / Menjodohkan:</strong> Pasangkan setiap premis di kolom kiri dengan pilihan jawaban yang cocok pada kolom kanan.</span>
                </div>
              )}

              {/* 4A. Pilihan Ganda Tunggal (Radio Style) */}
              {currentQ?.type === 'MCQ' && (
                <div className="space-y-2.5 pt-1">
                  {currentQ?.options?.map((opt, optIdx) => {
                    const isSelected = answers[currentQ.id]?.selectedOption === opt.key;
                    const displayLabel = exam?.shuffleOptions ? String.fromCharCode(65 + optIdx) : opt.key;

                    return (
                      <div
                        key={opt.key}
                        onClick={() => handleSelectOption(opt.key)}
                        className={`flex items-center gap-3.5 p-3.5 sm:p-4 rounded-2xl border-2 transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-primary-50 border-primary-500 shadow-xs ring-1 ring-primary-500/20'
                            : 'bg-white border-neutral-200 hover:border-primary-300 hover:bg-neutral-50/50'
                        }`}
                      >
                        <div
                          className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm shrink-0 transition-colors ${
                            isSelected
                              ? 'bg-primary-500 text-white'
                              : 'bg-neutral-100 text-neutral-700'
                          }`}
                        >
                          {displayLabel}
                        </div>
                        <div className="flex-1 min-w-0 pt-0.5">
                          {opt.text && (
                            <span className={`${fontClasses.option} text-neutral-800 block`}>
                              <MathText text={opt.text} />
                            </span>
                          )}
                          {(opt.imageUrl || opt.image_url) && (
                            <img
                              src={opt.imageUrl || opt.image_url}
                              alt={`Pilihan ${opt.key}`}
                              className="max-h-44 max-w-full rounded border border-neutral-200 bg-white p-1 object-contain my-1"
                            />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* 4B. Pilihan Ganda Kompleks (Checkbox Multi-Select) */}
              {currentQ?.type === 'COMPLEX_MCQ' && (
                <div className="space-y-2.5 pt-1">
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
                      <div
                        key={opt.key}
                        onClick={() => handleToggleComplexOption(opt.key)}
                        className={`flex items-center gap-3.5 p-3.5 sm:p-4 rounded-2xl border-2 transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-primary-50 border-primary-500 shadow-xs ring-1 ring-primary-500/20'
                            : 'bg-white border-neutral-200 hover:border-primary-300 hover:bg-neutral-50/50'
                        }`}
                      >
                        <div
                          className={`w-6 h-6 rounded-lg flex items-center justify-center text-xs font-black shrink-0 transition-colors border ${
                            isSelected
                              ? 'bg-primary-600 border-primary-600 text-white'
                              : 'bg-white border-neutral-300 text-transparent'
                          }`}
                        >
                          ✓
                        </div>
                        <span className="w-6 h-6 rounded-md bg-neutral-100 text-neutral-700 font-bold text-xs flex items-center justify-center shrink-0">
                          {displayLabel}
                        </span>
                        <div className="flex-1 min-w-0 pt-0.5">
                          {opt.text && (
                            <span className={`${fontClasses.option} text-neutral-800 block`}>
                              <MathText text={opt.text} />
                            </span>
                          )}
                          {(opt.imageUrl || opt.image_url) && (
                            <img
                              src={opt.imageUrl || opt.image_url}
                              alt={`Pilihan ${opt.key}`}
                              className="max-h-44 max-w-full rounded border border-neutral-200 bg-white p-1 object-contain my-1"
                            />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* 4C. Benar / Salah (True / False Interactive Buttons) */}
              {currentQ?.type === 'TRUE_FALSE' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  {(() => {
                    const ansVal = answers[currentQ.id]?.selectedOption;
                    const isTrue = ansVal === 'TRUE' || answers[currentQ.id]?.trueFalseAnswer === true;
                    const isFalse = ansVal === 'FALSE' || answers[currentQ.id]?.trueFalseAnswer === false;

                    return (
                      <>
                        <button
                          type="button"
                          onClick={() => handleSelectTrueFalse('TRUE')}
                          className={`p-5 rounded-2xl border-2 text-center transition-all cursor-pointer flex items-center justify-center gap-3 ${
                            isTrue
                              ? 'bg-emerald-600 border-emerald-700 text-white shadow-md ring-2 ring-emerald-500/30'
                              : 'bg-white border-neutral-200 hover:border-emerald-400 hover:bg-emerald-50/30 text-neutral-800'
                          }`}
                        >
                          <div className={`w-9 h-9 rounded-full flex items-center justify-center font-black text-base shrink-0 ${
                            isTrue ? 'bg-white/20 text-white' : 'bg-emerald-100 text-emerald-700'
                          }`}>
                            ✓
                          </div>
                          <div className="text-left">
                            <p className="font-bold text-sm sm:text-base leading-tight">BENAR (TRUE)</p>
                            <p className={`text-xs ${isTrue ? 'text-emerald-100' : 'text-neutral-500'}`}>Pernyataan di atas bernilai benar</p>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleSelectTrueFalse('FALSE')}
                          className={`p-5 rounded-2xl border-2 text-center transition-all cursor-pointer flex items-center justify-center gap-3 ${
                            isFalse
                              ? 'bg-rose-600 border-rose-700 text-white shadow-md ring-2 ring-rose-500/30'
                              : 'bg-white border-neutral-200 hover:border-rose-400 hover:bg-rose-50/30 text-neutral-800'
                          }`}
                        >
                          <div className={`w-9 h-9 rounded-full flex items-center justify-center font-black text-base shrink-0 ${
                            isFalse ? 'bg-white/20 text-white' : 'bg-rose-100 text-rose-700'
                          }`}>
                            ✕
                          </div>
                          <div className="text-left">
                            <p className="font-bold text-sm sm:text-base leading-tight">SALAH (FALSE)</p>
                            <p className={`text-xs ${isFalse ? 'text-rose-100' : 'text-neutral-500'}`}>Pernyataan di atas bernilai salah</p>
                          </div>
                        </button>
                      </>
                    );
                  })()}
                </div>
              )}

              {/* 4D. Menjodohkan / Pencocokan (Tampilan 2 Kolom: Kolom A Premis di Kiri, Kolom B Jawaban di Kanan) */}
              {currentQ?.type === 'MATCHING' && (
                <div className="pt-2">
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
                        <div className="p-4 rounded-xl border border-dashed border-neutral-300 text-center text-xs text-neutral-500">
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
                        <div className="lg:col-span-7 space-y-3">
                          <div className="flex items-center justify-between px-1">
                            <span className="text-xs font-extrabold uppercase tracking-wider text-neutral-700">
                              Kolom A — Pernyataan / Kasus
                            </span>
                            <span className="text-[11px] font-semibold text-violet-700">
                              {isMultiMatching ? 'Klik 1 atau lebih huruf Kolom B' : 'Klik 1 pasangan huruf Kolom B'}
                            </span>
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
                              <div
                                key={pair.id || pIdx}
                                className="p-3.5 sm:p-4 rounded-xl border border-neutral-200 bg-white space-y-3 shadow-2xs"
                              >
                                <div className="flex items-start gap-2.5">
                                  <span className="w-7 h-7 rounded-lg bg-neutral-800 text-white font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                                    {pIdx + 1}
                                  </span>
                                  <p className={`${fontClasses.option} font-semibold text-neutral-900 leading-snug flex-1`}>
                                    <MathText text={pair.left} />
                                  </p>
                                </div>

                                <div className="flex items-center flex-wrap gap-1.5 pl-0 sm:pl-9">
                                  <span className="text-xs font-semibold text-neutral-500 mr-1">Pasangkan:</span>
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
                                        className={`px-3 py-1.5 rounded-lg border-2 text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1 ${
                                          isChecked
                                            ? 'bg-violet-600 border-violet-600 text-white shadow-2xs'
                                            : 'bg-neutral-50 border-neutral-300 text-neutral-700 hover:border-violet-400 hover:bg-violet-50'
                                        }`}
                                      >
                                        {isChecked && <span>✓</span>}
                                        <span>{letter}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* Kolom B: Daftar Pilihan Jawaban (Tampil 1 Kali Rapi di Samping Kanan) */}
                        <div className="lg:col-span-5 rounded-2xl border-2 border-violet-200 bg-violet-50/40 p-4 space-y-2.5 lg:sticky lg:top-4">
                          <div className="text-xs font-extrabold uppercase tracking-wider text-violet-900">
                            Kolom B — Pilihan Jawaban ({allRightOptions.length} Opsi)
                          </div>
                          <div className="space-y-2">
                            {allRightOptions.map((optText, oIdx) => {
                              const letter = String.fromCharCode(65 + oIdx);
                              const displayOpt = String(optText || '').replace(/^[A-Z]\s*[.)\]:\-]\s+/, '').trim() || optText;
                              return (
                                <div
                                  key={oIdx}
                                  className="p-3 rounded-xl bg-white border border-violet-200/80 flex items-start gap-2.5 shadow-2xs"
                                >
                                  <span className="w-6 h-6 rounded-lg bg-violet-600 text-white font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                                    {letter}
                                  </span>
                                  <span className={`${fontClasses.option} flex-1 text-neutral-800 leading-snug`}>
                                    <MathText text={displayOpt} />
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* 4E. Essay Textarea (Mendukung jawaban per sub-poin a, b, c) */}
              {currentQ?.type === 'ESSAY' && (
                <div className="space-y-2 pt-2">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs text-neutral-600">
                    <label className="font-bold text-neutral-800">
                      Lembar Jawaban Uraian / Esai:
                    </label>
                    <span className="text-[11px] text-neutral-500">
                      Tuliskan jawaban per poin (misal: a. ..., b. ..., c. ...)
                    </span>
                  </div>
                  <textarea
                    rows={7}
                    placeholder="Tuliskan uraian jawaban Anda di sini secara lengkap dan terstruktur...&#10;Contoh:&#10;a. Berdasarkan teks di atas...&#10;b. Titik-titik pseudocode: (1) ... (2) ...&#10;c. Langkah algoritma flowchart..."
                    value={answers[currentQ.id]?.essayAnswer || ''}
                    onChange={(e) => handleEssayChange(e.target.value)}
                    className="w-full text-xs sm:text-sm p-3.5 rounded-xl border border-neutral-300 focus:outline-hidden focus:border-primary-500 focus:ring-1 focus:ring-primary-500 font-sans leading-relaxed"
                  />
                </div>
              )}
            </div>

            {/* Bottom Actions: Previous, Next, Finish */}
            <div className="pt-6 border-t border-neutral-200 flex items-center justify-between gap-3">
              <Button
                variant="outline"
                size="md"
                disabled={currentIndex === 0}
                onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
              >
                ← Sebelumnya
              </Button>

              <div className="flex items-center gap-2">
                {currentIndex < totalQuestions - 1 ? (
                  <Button
                    variant="primary"
                    size="md"
                    onClick={() => setCurrentIndex((prev) => Math.min(totalQuestions - 1, prev + 1))}
                  >
                    Selanjutnya →
                  </Button>
                ) : (
                  <Button
                    variant="accent"
                    size="md"
                    onClick={() => setShowConfirmFinish(true)}
                  >
                    Kumpulkan Ujian
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 3. PROCTORING WARNING MODAL (TAB SWITCH / WINDOW BLUR DETECTED) */}
      <Modal
        isOpen={showWarningModal && !isLocked}
        onClose={dismissWarning}
        title="Peringatan Pelanggaran Anti-Cheat!"
        size="md"
      >
        <div className="space-y-4 text-center">
          <div className="w-14 h-14 rounded-full bg-danger-100 text-danger-600 mx-auto flex items-center justify-center animate-bounce">
            <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>

          <div className="space-y-2">
            <h4 className="text-base font-bold text-neutral-900">
              Terdeteksi Aktivitas di Luar Jendela Ujian!
            </h4>
            <p className="text-xs text-neutral-600 leading-relaxed">
              {warningMessage || 'Anda terdeteksi membuka tab baru, meminimalkan browser, atau keluar dari mode fullscreen.'}
            </p>
            <p className="text-xs font-bold text-danger-600">
              Pelanggaran ke-{violationsCount} dari maksimal {exam?.maxViolations || 3} kali toleransi.
            </p>
          </div>

          <Button
            variant="danger"
            size="md"
            className="w-full"
            onClick={dismissWarning}
          >
            Saya Mengerti, Kembali ke Ujian
          </Button>
        </div>
      </Modal>

      {/* 4. FULLSCREEN SCREEN LOCK MODAL (LOCKED BY SYSTEM - KOMPATIBEL CHROME, MI BROWSER, SAFARI, FIREFOX) */}
      {(isLocked || isPermanentlyBlocked) && (
        <div
          className="fixed inset-0 z-[9999] bg-neutral-950/95 overflow-y-auto overscroll-contain touch-manipulation"
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          <div className="min-h-full w-full flex items-start sm:items-center justify-center p-3 sm:p-4 py-6">
            <div className="max-w-md w-full bg-white rounded-2xl p-4 sm:p-6 text-center space-y-4 shadow-2xl border-2 border-danger-500">
              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-danger-100 text-danger-600 mx-auto flex items-center justify-center shadow-inner shrink-0">
                <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
              </div>

              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-100 text-red-800 text-[11px] font-bold uppercase tracking-wider border border-red-300">
                  <span className="w-2 h-2 rounded-full bg-red-600 animate-ping"></span>
                  <AppIcon name="notification" color="red" size={14} />
                  <span>ALARM & SIRENE AKTIF!</span>
                </div>
                <h3 className="text-lg sm:text-xl font-black text-neutral-900 tracking-tight">
                  {isPermanentlyBlocked ? 'Akses Ujian Diblokir Permanen!' : 'Lembar Ujian Terkunci!'}
                </h3>
                <p className="text-xs text-neutral-600 leading-relaxed">
                  {isPermanentlyBlocked
                    ? `Anda telah mencapai batas maksimal pelanggaran (${totalViolationsReached}/${examMaxViolations}x). Sesi ujian dihentikan secara otomatis dan tidak dapat dibuka kembali dengan PIN.`
                    : (warningMessage || 'Terdeteksi menekan tombol Home, menarik panel notifikasi HP, berpindah tab, atau keluar dari peramban ujian.')}
                </p>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-[11px] font-bold text-rose-700">
                  <span>Pelanggaran Tercatat: {totalViolationsReached} / {examMaxViolations}x</span>
                </div>
              </div>

              {isPermanentlyBlocked ? (
                <div className="pt-2 border-t border-neutral-100 space-y-3">
                  <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs leading-relaxed text-left space-y-1">
                    <p className="font-bold">Ujian Tidak Dapat Diakses Lagi</p>
                    <p className="text-[11px] text-rose-800">
                      Batas toleransi {examMaxViolations}x pelanggaran sudah habis. Fitur buka kunci dengan PIN Pengawas telah dinonaktifkan. Silakan lapor kepada Pengawas / Proktor ruangan.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="danger"
                    size="md"
                    onClick={() => router.push('/ujian')}
                    className="w-full font-bold min-h-[46px] cursor-pointer"
                  >
                    Kembali ke Portal Ujian
                  </Button>
                </div>
              ) : (
                /* Kotak Pengawas Ruangan (hanya muncul selama belum mencapai batas maksimal pelanggaran) */
                <form onSubmit={handleSupervisorUnlockSubmit} className="pt-2 border-t border-neutral-100 space-y-3 text-left select-text">
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] space-y-1">
                    <p className="font-bold flex items-center gap-1.5">
                      <AppIcon name="profile" color="yellow" size={15} />
                      <span>Petunjuk Pengawas Ruangan:</span>
                    </p>
                    <p className="text-amber-800 leading-relaxed">
                      Sirene darurat sedang berbunyi. Masukkan <strong>PIN Pengawas</strong> resmi di bawah ini untuk menghentikan sirene dan membuka kembali lembar ujian siswa.
                    </p>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-neutral-800 block">
                      PIN Buka Kunci Pengawas
                    </label>
                    <input
                      type="password"
                      inputMode="text"
                      autoComplete="off"
                      placeholder="Masukkan PIN Pengawas"
                      value={supervisorPinInput}
                      onChange={(e) => {
                        setSupervisorPinInput(e.target.value.toUpperCase());
                        setSupervisorPinError('');
                      }}
                      className="w-full px-3.5 py-3 rounded-xl border-2 border-neutral-300 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/30 font-mono text-center tracking-widest text-base font-bold uppercase text-neutral-900 bg-neutral-50 select-text touch-manipulation"
                    />
                    {supervisorPinError && (
                      <p className="text-[11px] text-danger-600 font-semibold">{supervisorPinError}</p>
                    )}
                  </div>

                  <Button
                    type="submit"
                    variant="accent"
                    size="md"
                    loading={isUnlocking}
                    className="w-full font-bold shadow-xs min-h-[46px] flex items-center justify-center gap-2 touch-manipulation cursor-pointer"
                  >
                    <AppIcon name="unlock" color="black" size={16} />
                    <span>Matikan Alarm & Buka Kunci Ujian</span>
                  </Button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 5. CONFIRM FINISH MODAL */}
      <Modal
        isOpen={showConfirmFinish}
        onClose={() => !isFinishing && setShowConfirmFinish(false)}
        title="Konfirmasi Pengumpulan Ujian"
        size="md"
      >
        <div className="space-y-4">
          <p className="text-xs text-neutral-600 leading-relaxed">
            Apakah Anda yakin ingin menyelesaikan dan mengumpulkan ujian ini sekarang? Pastikan seluruh soal telah Anda periksa dengan seksama.
          </p>

          <div className="grid grid-cols-3 gap-2 p-3 rounded-[8px] bg-neutral-50 border border-neutral-200 text-center text-xs">
            <div>
              <p className="text-[10px] text-neutral-400">Dijawab</p>
              <p className="font-bold text-success-600">{answeredCount} Soal</p>
            </div>
            <div>
              <p className="text-[10px] text-neutral-400">Ragu-Ragu</p>
              <p className="font-bold text-amber-600">{doubtfulCount} Soal</p>
            </div>
            <div>
              <p className="text-[10px] text-neutral-400">Belum Dijawab</p>
              <p className="font-bold text-danger-600">{unansweredCount} Soal</p>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-neutral-100">
            <Button
              variant="outline"
              size="md"
              disabled={isFinishing}
              onClick={() => setShowConfirmFinish(false)}
            >
              Lanjutkan Mengerjakan
            </Button>
            <Button
              variant="accent"
              size="md"
              loading={isFinishing}
              onClick={() => handleFinishExam(true)}
            >
              Ya, Kumpulkan Sekarang
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
