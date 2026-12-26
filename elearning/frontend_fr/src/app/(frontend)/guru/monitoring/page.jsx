'use client';

import React, { useState, useEffect, useMemo, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowsClockwise,
  BookOpen,
  CaretDown,
  Check,
  CheckCircle,
  CheckSquare,
  Desktop,
  FileText,
  ListNumbers,
  Lock,
  LockOpen,
  Minus,
  PencilSimple,
  ShieldCheck,
  Star,
  Trash,
  Trophy,
  UserCheck,
  UsersThree,
  Warning,
  XCircle,
} from '@phosphor-icons/react';
import {
  Badge,
  Button,
  PageHeader,
  Panel,
  StatCard,
  Tile,
} from '@/components/ui';
import Modal from '@/components/Modal';
import ConfirmModal from '@/components/ConfirmModal';
import MathText from '@/components/MathText';
import { elearningApi, extractGradeLevelDigit, normalizeClassCode } from '@/lib/elearningApi';
import { tokenStorage } from '@/lib/common/tokenStorage';
import {
  CBT_CHANNELS_LIST,
  channelToCategory,
  getChannelMeta,
  normalizeChannel,
  resolveExamChannel,
} from '@/lib/features/cbtChannels/channelConfig';

// Pemeriksaan apakah sebuah event benar-benar merupakan pelanggaran kecurangan siswa
const isActualCheatingViolation = (type) => {
  const t = String(type || '').toUpperCase();
  return ['WINDOW_BLUR', 'TAB_SWITCH', 'FULLSCREEN_EXIT', 'INSPECT_ATTEMPT', 'PAGE_HIDE'].includes(t);
};

const formatViolationTypeLabel = (type) => {
  switch (type) {
    case 'WINDOW_BLUR':
      return 'Muncul Notifikasi / Buka Aplikasi Lain';
    case 'TAB_SWITCH':
      return 'Membuka Tab Lain';
    case 'FULLSCREEN_EXIT':
      return 'Keluar Layar Penuh Ujian';
    case 'PAGE_HIDE':
      return 'Menutup / Meminimalkan Ujian';
    case 'INSPECT_ATTEMPT':
      return 'Membuka Menu Pengembang';
    case 'SUPERVISOR_UNLOCK':
      return 'Buka Kunci Pengawas';
    case 'MAX_VIOLATIONS_REACHED':
      return 'Layar Terkunci Otomatis';
    default:
      return type || 'Pelanggaran Layar';
  }
};

const formatViolationDesc = (desc, type) => {
  if (!desc || (typeof desc === 'string' && (desc.trim().startsWith('{') || desc.includes('visibilityState')))) {
    if (type === 'WINDOW_BLUR') return 'Layar ujian tertutup sementara karena muncul notifikasi lain, menarik menu atas HP, menekan tombol Home, atau berpindah aplikasi.';
    if (type === 'TAB_SWITCH') return 'Membuka tab baru di browser atau beralih ke jendela browser lain saat ujian.';
    if (type === 'FULLSCREEN_EXIT') return 'Keluar dari mode layar penuh (fullscreen) saat mengerjakan ujian.';
    if (type === 'PAGE_HIDE') return 'Aplikasi ujian disembunyikan atau diminimalkan ke latar belakang.';
    if (type === 'INSPECT_ATTEMPT') return 'Mencoba membuka inspect element atau menu pengembang peramban.';
    if (type === 'SUPERVISOR_UNLOCK') return 'Layar ujian yang terkunci berhasil dibuka kembali oleh pengawas menggunakan token / PIN resmi.';
    if (type === 'MAX_VIOLATIONS_REACHED') return 'Sesi ujian otomatis terkunci karena terdeteksi keluar dari layar ujian.';
    return 'Terdeteksi keluar dari tampilan lembar ujian CBT.';
  }
  if (typeof desc === 'string') {
    if (desc.includes('Fokus') || desc.includes('WINDOW_BLUR')) {
      return 'Layar ujian tertutup sementara karena muncul notifikasi lain, menarik menu atas HP, menekan tombol Home, atau berpindah aplikasi.';
    }
    if (desc.includes('beralih aplikasi') || desc.includes('TAB_SWITCH')) {
      return 'Membuka tab baru di browser atau beralih ke jendela browser lain saat ujian.';
    }
    if (desc.includes('Layar Penuh') || desc.includes('FULLSCREEN_EXIT')) {
      return 'Keluar dari mode layar penuh (fullscreen) saat mengerjakan ujian.';
    }
  }
  return desc;
};

// Normalisasi tipe soal ke 5 jenis utama: MCQ, COMPLEX_MCQ, TRUE_FALSE, MATCHING, ESSAY
const normalizeQuestionType = (q) => {
  const raw = String(q?.type || q?.question_type || q?.questionType || '').trim().toUpperCase();
  if (raw === 'MCQ' || raw === 'PILIHAN_GANDA' || raw === 'PG') return 'MCQ';
  if (raw === 'COMPLEX_MCQ' || raw.includes('KOMPLEKS') || raw === 'COMPLEX' || raw === 'PG_KOMPLEKS') return 'COMPLEX_MCQ';
  if (raw === 'TRUE_FALSE' || raw.includes('BENAR') || raw.includes('SALAH') || raw === 'TF') return 'TRUE_FALSE';
  if (raw === 'MATCHING' || raw.includes('JODOH') || raw.includes('COCOK')) return 'MATCHING';
  if (raw === 'ESSAY' || raw.includes('URAIAN') || raw.includes('ESAI')) return 'ESSAY';

  // Fallback melalui inspeksi struktur atribut butir soal
  if (Array.isArray(q?.matchingPairs) && q.matchingPairs.length > 0) return 'MATCHING';
  if (q?.trueFalseAnswer !== undefined && q?.trueFalseAnswer !== null) return 'TRUE_FALSE';
  if (Array.isArray(q?.correctOptions) && q.correctOptions.length > 1) return 'COMPLEX_MCQ';
  if (Array.isArray(q?.options) && q.options.length > 0) {
    if (q?.correctOptions && Array.isArray(q.correctOptions) && q.correctOptions.length > 1) return 'COMPLEX_MCQ';
    return 'MCQ';
  }
  return 'ESSAY';
};

// Resolusi jawaban siswa dari berbagai format penyimpanan (ID, nomor urut, atau index)
const resolveStudentAnswer = (q, idx, answersObj) => {
  if (!answersObj) return null;
  const qNum = q.questionNumber || (idx + 1);
  const direct =
    answersObj[q.id] ??
    answersObj[String(q.id)] ??
    answersObj[qNum] ??
    answersObj[String(qNum)] ??
    answersObj[idx + 1] ??
    answersObj[String(idx + 1)] ??
    answersObj[`q-${qNum}`] ??
    answersObj[`q_${qNum}`] ??
    answersObj[`q-${idx + 1}`] ??
    answersObj[`q_${idx + 1}`];
  if (direct !== undefined && direct !== null) return direct;

  const values = Object.values(answersObj);
  const byQuestionId = values.find(
    (v) => v && typeof v === 'object' && (v.questionId === q.id || v.question_id === q.id || String(v.questionId) === String(q.id))
  );
  if (byQuestionId) return byQuestionId;

  const byQuestionNumber = values.find(
    (v) => v && typeof v === 'object' && (
      v.questionNumber === qNum ||
      v.question_number === qNum ||
      v.questionNumber === idx + 1 ||
      v.question_number === idx + 1
    )
  );
  if (byQuestionNumber) return byQuestionNumber;

  if (Array.isArray(answersObj) && answersObj[idx] !== undefined) {
    return answersObj[idx];
  }
  return null;
};

function LiveProctoringMonitoringContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryChannel = normalizeChannel(searchParams?.get('channel') || '');
  const queryExamId = searchParams?.get('examId') || '';
  const [user, setUser] = useState(null);
  const [exams, setExams] = useState([]);
  const [selectedExamId, setSelectedExamId] = useState(queryExamId);
  const [isExamPickerOpen, setIsExamPickerOpen] = useState(false);
  const [examPickerCategory, setExamPickerCategory] = useState(
    queryChannel ? channelToCategory(queryChannel) : 'ALL'
  );
  const [examPickerSearch, setExamPickerSearch] = useState('');
  const examPickerRef = React.useRef(null);
  const queryChannelMeta = queryChannel ? getChannelMeta(queryChannel) : null;

  useEffect(() => {
    setExamPickerCategory(queryChannel ? channelToCategory(queryChannel) : 'ALL');
  }, [queryChannel]);

  useEffect(() => {
    if (!isExamPickerOpen) return;
    const handleOutside = (e) => {
      if (examPickerRef.current && !examPickerRef.current.contains(e.target)) {
        setIsExamPickerOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setIsExamPickerOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [isExamPickerOpen]);

  const CHANNEL_TONE_MAP = {
    BELAJAR: 'primary',
    UTS: 'info',
    UAS: 'warning',
    TKA: 'success',
  };

  const getExamMeta = (ex) => {
    if (!ex) return { cat: 'REGULAR', ch: 'BELAJAR', badge: 'UH', tone: 'primary', target: '-', requiresProctor: false };
    const ch = resolveExamChannel(ex);
    const chMeta = getChannelMeta(ch);
    const cat = chMeta.category;
    const target = ex.targetGradeLevel
      ? `Tingkat ${ex.targetGradeLevel}`
      : (ex.className ? String(ex.className).replace(/\s*\([^)]*\)/g, '').trim() : '-');
    return {
      cat,
      ch,
      badge: chMeta.shortLabel,
      tone: CHANNEL_TONE_MAP[ch] || 'primary',
      target,
      requiresProctor: chMeta.requiresProctor,
    };
  };
  const [sessions, setSessions] = useState([]);
  const [classStudents, setClassStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeStudentAudit, setActiveStudentAudit] = useState(null);
  const [activeStudentAnswers, setActiveStudentAnswers] = useState(null);
  const [examQuestions, setExamQuestions] = useState([]);
  const [essayScores, setEssayScores] = useState({});
  const [savingGrade, setSavingGrade] = useState(false);
  const [regrading, setRegrading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedClassFilter, setSelectedClassFilter] = useState('ALL');
  const [activeFilter, setActiveFilter] = useState('ALL'); // ALL, VIOLATION, LOCKED, IN_PROGRESS, SUBMITTED, NOT_STARTED
  const [notice, setNotice] = useState(null);
  const [confirmModal, setConfirmModal] = useState({
    isOpen: false,
    title: '',
    message: '',
    confirmText: 'Ya, Buka Kunci',
    cancelText: 'Batal',
    isDanger: false,
    onConfirm: null,
  });

  useEffect(() => {
    setUser(tokenStorage.getUser());
    loadExamsList();
  }, []);

  const pickBestExamForChannel = (list, cat) => {
    const pool = cat && cat !== 'ALL'
      ? list.filter((ex) => channelToCategory(resolveExamChannel(ex)) === cat)
      : list;
    if (pool.length === 0) return null;
    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];
    return (
      pool.find((ex) => {
        if (ex.status === 'ACTIVE') return true;
        if (ex.scheduledDate === todayStr) return true;
        if (ex.startDateTime && ex.endDateTime) {
          const start = new Date(ex.startDateTime);
          const end = new Date(ex.endDateTime);
          return now >= start && now <= end;
        }
        return false;
      }) || pool[0]
    );
  };

  useEffect(() => {
    const nextCat = queryChannel ? channelToCategory(queryChannel) : 'ALL';
    setExamPickerCategory(nextCat);
    if (queryExamId) {
      setSelectedExamId(queryExamId);
      return;
    }
    if (exams.length > 0 && nextCat !== 'ALL') {
      const currentMeta = selectedExamId ? getExamMeta(exams.find((e) => e.id === selectedExamId)) : null;
      if (!currentMeta || currentMeta.cat !== nextCat) {
        const best = pickBestExamForChannel(exams, nextCat);
        if (best) setSelectedExamId(best.id);
      }
    }
  }, [queryChannel, queryExamId, exams]);

  const handleSelectChannelStrip = (chKey) => {
    const nextCat = chKey === 'ALL' ? 'ALL' : channelToCategory(chKey);
    setExamPickerCategory(nextCat);
    const best = pickBestExamForChannel(exams, nextCat);
    if (best) setSelectedExamId(best.id);
    router.replace(chKey === 'ALL' ? '/guru/monitoring' : `/guru/monitoring?channel=${chKey}`, { scroll: false });
  };

  const loadExamsList = async () => {
    try {
      const data = await elearningApi.getExams();
      const list = data || [];
      setExams(list);

      if (list.length > 0) {
        if (queryExamId && list.some((ex) => ex.id === queryExamId)) {
          setSelectedExamId(queryExamId);
        } else if (!selectedExamId) {
          const initialCat = queryChannel ? channelToCategory(queryChannel) : 'ALL';
          const activeExam = pickBestExamForChannel(list, initialCat) || list[0];
          setSelectedExamId(activeExam.id);
        }
      }
    } catch (e) {
      console.error('Failed to load exams list:', e);
    }
  };

  const selectedExam = useMemo(() => {
    return (Array.isArray(exams) ? exams : []).find((e) => e.id === selectedExamId) || exams[0] || null;
  }, [exams, selectedExamId]);

  const loadProctoringData = async () => {
    if (!selectedExamId) return;
    try {
      const currentExam = exams.find((e) => e.id === selectedExamId) || selectedExam;

      // 1. Fetch live proctoring websocket/storage sessions
      const liveData = await elearningApi.getLiveProctoringData(selectedExamId);
      const liveSessions = Array.isArray(liveData) ? liveData : liveData?.sessions || [];
      setSessions(Array.isArray(liveSessions) ? liveSessions : []);

      // 2. Fetch official class roster for this exam (KETAT sesuai jenjang/kelas ketentuan soal!)
      const isCoordinator = currentExam?.isCoordinatorExam || currentExam?.examCategory === 'SEMESTER_UAS' || Boolean(currentExam?.targetGradeLevel);
      if (isCoordinator) {
        const allStudents = await elearningApi.getStudents();
        const gradeLvl = extractGradeLevelDigit(
          currentExam?.targetGradeLevel || currentExam?.rawDescription || currentExam?.className || currentExam?.title || ''
        );
        const filtered = Array.isArray(allStudents)
          ? (gradeLvl
              ? allStudents.filter((st) => {
                  const stGrade = extractGradeLevelDigit(st.className || st.class_name || st.rombel || '');
                  return stGrade === gradeLvl;
                })
              : allStudents)
          : [];
        setClassStudents(filtered);
      } else if (currentExam?.className) {
        const students = await elearningApi.getStudentsByClass(currentExam.className);
        setClassStudents(Array.isArray(students) ? students : []);
      }
    } catch (e) {
      console.error('Failed to load proctoring data:', e);
    } finally {
      setLoading(false);
    }
  };

  // Poll live updates every 4 seconds
  useEffect(() => {
    if (selectedExamId) {
      setSelectedClassFilter('ALL');
      setLoading(true);
      loadProctoringData();
      // Polling tiap 8 detik & jeda otomatis jika tab tidak terlihat agar beban database jauh lebih ringan
      const interval = setInterval(() => {
        if (typeof document !== 'undefined' && document.hidden) return;
        loadProctoringData();
      }, 8000);
      return () => clearInterval(interval);
    }
  }, [selectedExamId, exams]);

  const handleUnlockStudent = (studentItem) => {
    setConfirmModal({
      isOpen: true,
      title: 'Buka Kunci Layar Siswa',
      message: `Buka kunci lembar ujian untuk siswa: ${studentItem.studentName}?\nSiswa akan diberikan dispensasi untuk melanjutkan pengerjaan.`,
      confirmText: 'Ya, Berikan Dispensasi',
      cancelText: 'Batal',
      isDanger: false,
      onConfirm: async () => {
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
        try {
          await elearningApi.unlockStudentSession(selectedExamId, studentItem.sessionId || studentItem.id);
          setNotice(`Kunci ujian untuk ${studentItem.studentName} berhasil dibuka.`);
          setTimeout(() => setNotice(null), 4000);
          loadProctoringData();
        } catch (e) {
          setNotice(`Gagal membuka kunci: ${e.message}`);
          setTimeout(() => setNotice(null), 4000);
        }
      },
    });
  };

  const handleDeleteStudentAnswers = (studentItem) => {
    const sessId = studentItem.sessionId || studentItem.id;
    const stdId = studentItem.studentId || studentItem.student_id;
    setConfirmModal({
      isOpen: true,
      title: 'Hapus Jawaban & Reset Sesi Siswa?',
      message: `Yakin ingin menghapus seluruh jawaban, skor, dan log pelanggaran milik ${studentItem.studentName}? Status siswa akan kembali "Belum Bergabung" sehingga dapat mengerjakan ujian ulang dari awal.`,
      confirmText: 'Ya, Hapus Jawaban',
      cancelText: 'Batal',
      isDanger: true,
      onConfirm: async () => {
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
        try {
          await elearningApi.deleteStudentSession(selectedExamId, sessId, stdId);
          if (
            activeStudentAnswers &&
            (activeStudentAnswers.sessionId === sessId || activeStudentAnswers.studentId === stdId)
          ) {
            setActiveStudentAnswers(null);
          }
          setNotice(`Jawaban dan sesi ujian milik ${studentItem.studentName} berhasil dihapus.`);
          setTimeout(() => setNotice(null), 4000);
          loadProctoringData();
        } catch (e) {
          setNotice(`Gagal menghapus jawaban siswa: ${e.message}`);
          setTimeout(() => setNotice(null), 4000);
        }
      },
    });
  };

  const handleRegradeAllScores = async () => {
    if (!selectedExamId || regrading) return;
    setRegrading(true);
    try {
      const res = await elearningApi.regradeExamSessions(selectedExamId);
      const count = res?.regraded_count ?? 0;
      await loadProctoringData();
      setNotice(`Berhasil menghitung ulang nilai ${count} siswa sesuai kunci jawaban & bobot poin terbaru!`);
      setTimeout(() => setNotice(null), 5000);
    } catch (e) {
      setNotice(`Gagal menghitung ulang nilai: ${e.message}`);
      setTimeout(() => setNotice(null), 5000);
    } finally {
      setRegrading(false);
    }
  };

  const handleResetAllExamAnswers = () => {
    if (!selectedExamId) return;
    const isFilteredClass = selectedClassFilter && selectedClassFilter !== 'ALL';
    const joinedInScope = classScopedRoster.filter((s) => s.status !== 'NOT_STARTED');
    const scopeLabel = isFilteredClass ? `Kelas ${selectedClassFilter}` : 'SEMUA KELAS pada ujian ini';

    setConfirmModal({
      isOpen: true,
      title: isFilteredClass ? `Reset Semua Jawaban ${scopeLabel}?` : 'Reset Semua Jawaban Siswa?',
      message: `Yakin ingin menghapus seluruh sesi, jawaban, skor, dan log pelanggaran untuk ${joinedInScope.length} siswa yang sudah bergabung di ${scopeLabel} (${selectedExam?.title || 'ujian ini'})?\n\nSemua siswa tersebut akan kembali ke status "Belum Bergabung" (0 jawaban) dan dapat mengerjakan ulang dari awal. Tindakan ini tidak dapat dibatalkan!`,
      confirmText: isFilteredClass ? `Ya, Reset ${scopeLabel}` : 'Ya, Reset Semua ke 0',
      cancelText: 'Batal',
      isDanger: true,
      onConfirm: async () => {
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
        try {
          const result = await elearningApi.deleteAllExamSessions(
            selectedExamId,
            isFilteredClass ? selectedClassFilter : ''
          );
          setActiveStudentAnswers(null);
          setActiveStudentAudit(null);
          const count = result?.deleted_count ?? joinedInScope.length;
          setNotice(`Berhasil mereset ${count} sesi & jawaban siswa (${scopeLabel}) kembali ke 0.`);
          setTimeout(() => setNotice(null), 5000);
          loadProctoringData();
        } catch (e) {
          setNotice(`Gagal mereset seluruh jawaban: ${e.message}`);
          setTimeout(() => setNotice(null), 5000);
        }
      },
    });
  };

  const handleOpenStudentAnswers = async (studentItem) => {
    setActiveStudentAnswers(studentItem);
    try {
      const qs = await elearningApi.getExamQuestions(selectedExamId);
      setExamQuestions(qs || []);

      // Ambil lembar jawaban segar langsung dari database server PostgreSQL
      let mergedAnswersMap = { ...(studentItem.answers || {}) };
      const effSessionId = studentItem.sessionId || studentItem.id;
      if (effSessionId && !String(effSessionId).startsWith('not-joined')) {
        const freshAnswers = await elearningApi.getSessionAnswers(effSessionId);
        if (freshAnswers && Object.keys(freshAnswers).length > 0) {
          mergedAnswersMap = { ...mergedAnswersMap, ...freshAnswers };
          studentItem.answers = mergedAnswersMap;
          setActiveStudentAnswers({ ...studentItem, answers: mergedAnswersMap });
        }
      }

      const dbEssayScores = {};
      Object.entries(mergedAnswersMap).forEach(([qKey, ansObj]) => {
        if (ansObj && typeof ansObj === 'object') {
          const val = Number(ansObj.scoreObtained ?? ansObj.score_obtained ?? 0);
          if (!Number.isNaN(val) && val > 0) {
            dbEssayScores[ansObj.questionId || ansObj.question_id || qKey] = val;
          }
        }
      });

      const sId = studentItem.studentId || studentItem.student_id;
      let localScores = {};
      if (typeof window !== 'undefined' && selectedExamId && sId) {
        try {
          const raw = localStorage.getItem(`essay_grades_${selectedExamId}_${sId}`);
          if (raw) localScores = JSON.parse(raw);
        } catch (_) {}
      }
      setEssayScores({
        ...localScores,
        ...(studentItem.essayGrades || {}),
        ...dbEssayScores,
      });
    } catch (err) {
      console.error('Gagal memuat butir soal:', err);
    }
  };

  const studentAnswers = useMemo(() => {
    if (!activeStudentAnswers) return {};
    let ans = activeStudentAnswers.answers;
    if (!ans || Object.keys(ans).length === 0) {
      const sId = activeStudentAnswers.studentId || activeStudentAnswers.student_id;
      const sessId = activeStudentAnswers.sessionId || activeStudentAnswers.id;
      if (typeof window !== 'undefined' && selectedExamId) {
        try {
          const keys = [
            `exam_session_${selectedExamId}_${sId}`,
            `exam_session_${sessId}`,
          ];
          for (const k of keys) {
            const raw = localStorage.getItem(k);
            if (raw) {
              const parsed = JSON.parse(raw);
              if (parsed.answers && Object.keys(parsed.answers).length > 0) {
                ans = parsed.answers;
                break;
              }
            }
          }
          if (!ans && localStorage) {
            for (let i = 0; i < localStorage.length; i++) {
              const k = localStorage.key(i);
              if (k && k.startsWith(`exam_session_${selectedExamId}_`)) {
                const parsed = JSON.parse(localStorage.getItem(k) || '{}');
                if (parsed.answers && Object.keys(parsed.answers).length > 0) {
                  const pName = (parsed.studentName || '').toLowerCase();
                  const curName = (activeStudentAnswers.studentName || '').toLowerCase();
                  if (curName && (pName.includes(curName) || curName.includes(pName))) {
                    ans = parsed.answers;
                    break;
                  }
                }
              }
            }
          }
        } catch (_) {}
      }
    }
    return ans || {};
  }, [activeStudentAnswers, selectedExamId]);

  // Kalkulasi rincian skor secara live untuk semua 5 jenis soal
  const scoreBreakdown = useMemo(() => {
    let totalMax = 0;
    let totalEarned = 0;
    let autoCorrectCount = 0;
    let autoTotalCount = 0;
    let essayCount = 0;
    let answeredCount = 0;

    examQuestions.forEach((q, idx) => {
      const qPoints = Number(q.points) > 0 ? Number(q.points) : 10;
      totalMax += qPoints;
      const qType = normalizeQuestionType(q);
      const ans = resolveStudentAnswer(q, idx, studentAnswers);

      if (qType === 'MCQ') {
        autoTotalCount++;
        const studentOpt = typeof ans === 'string' ? ans : (ans?.selectedOption || ans?.selected_option || '');
        if (studentOpt && String(studentOpt).trim() !== '') {
          answeredCount++;
        }
        const correctOpt = q.correctOption || q.correct_option || 'A';
        if (studentOpt && studentOpt.trim().toUpperCase() === correctOpt.trim().toUpperCase()) {
          totalEarned += qPoints;
          autoCorrectCount++;
        }
      } else if (qType === 'COMPLEX_MCQ') {
        autoTotalCount++;
        let studentOpts = [];
        if (Array.isArray(ans?.selectedOptions)) {
          studentOpts = ans.selectedOptions;
        } else if (typeof ans?.selectedOption === 'string' && ans.selectedOption && !ans.selectedOption.startsWith('{')) {
          studentOpts = ans.selectedOption.split(',').map((s) => s.trim()).filter(Boolean);
        } else if (typeof ans?.selected_option === 'string' && ans.selected_option && !ans.selected_option.startsWith('{')) {
          studentOpts = ans.selected_option.split(',').map((s) => s.trim()).filter(Boolean);
        } else if (typeof ans === 'string' && ans && !ans.startsWith('{')) {
          studentOpts = ans.split(',').map((s) => s.trim()).filter(Boolean);
        }
        if (studentOpts.length > 0) {
          answeredCount++;
        }
        const correctOpts = (Array.isArray(q.correctOptions) && q.correctOptions.length > 0)
          ? q.correctOptions
          : ((q.correctOption || q.correct_answer || 'A').split(',').map((s) => s.trim()).filter(Boolean));
        const sSorted = [...studentOpts].filter(Boolean).map((s) => s.toUpperCase()).sort().join(',');
        const cSorted = [...correctOpts].filter(Boolean).map((s) => s.toUpperCase()).sort().join(',');
        if (sSorted && sSorted === cSorted) {
          totalEarned += qPoints;
          autoCorrectCount++;
        }
      } else if (qType === 'TRUE_FALSE') {
        autoTotalCount++;
        const rawStudent = ans?.selectedOption ?? (ans?.trueFalseAnswer !== undefined ? (ans.trueFalseAnswer ? 'TRUE' : 'FALSE') : (typeof ans === 'string' ? ans : ''));
        const sNorm = String(rawStudent || '').trim().toUpperCase();
        const isStudentTrue = sNorm === 'TRUE' || sNorm === 'BENAR' || sNorm === 'T' || rawStudent === true;
        const isStudentFalse = sNorm === 'FALSE' || sNorm === 'SALAH' || sNorm === 'F' || rawStudent === false;
        if (isStudentTrue || isStudentFalse) {
          answeredCount++;
        }

        const rawCorrect = q.trueFalseAnswer !== undefined ? (q.trueFalseAnswer ? 'TRUE' : 'FALSE') : (q.correctOption || 'TRUE');
        const cNorm = String(rawCorrect || '').trim().toUpperCase();
        const isCorrectTrue = cNorm === 'TRUE' || cNorm === 'BENAR' || cNorm === 'T' || q.trueFalseAnswer === true;

        if ((isStudentTrue && isCorrectTrue) || (isStudentFalse && !isCorrectTrue)) {
          totalEarned += qPoints;
          autoCorrectCount++;
        }
      } else if (qType === 'MATCHING') {
        autoTotalCount++;
        let matchingAns = ans?.matchingAnswers;
        if (!matchingAns && typeof ans?.selectedOption === 'string' && ans.selectedOption.startsWith('{')) {
          try { matchingAns = JSON.parse(ans.selectedOption); } catch (_) {}
        }
        if (!matchingAns && typeof ans?.selected_option === 'string' && ans.selected_option.startsWith('{')) {
          try { matchingAns = JSON.parse(ans.selected_option); } catch (_) {}
        }
        if (!matchingAns && typeof ans === 'string' && ans.startsWith('{')) {
          try { matchingAns = JSON.parse(ans); } catch (_) {}
        }
        matchingAns = matchingAns || {};
        const pairs = Array.isArray(q.matchingPairs) ? q.matchingPairs : [];
        const normalizeMatchVals = (val) => {
          if (Array.isArray(val)) return val.map((v) => String(v || '').trim().toLowerCase()).filter(Boolean);
          const s = String(val || '').trim().toLowerCase();
          return s ? [s] : [];
        };
        const hasAnyMatched = pairs.length > 0
          ? pairs.some((p, pIdx) => {
              const val =
                matchingAns[p.id] ??
                matchingAns[String(p.id)] ??
                matchingAns[`idx_${pIdx}`] ??
                matchingAns[(p.left || '').trim()] ??
                matchingAns[pIdx + 1] ??
                matchingAns[String(pIdx + 1)];
              return normalizeMatchVals(val).length > 0;
            })
          : Object.keys(matchingAns).length > 0;
        if (hasAnyMatched) {
          answeredCount++;
        }
        if (pairs.length > 0) {
          let matched = 0;
          pairs.forEach((p, pIdx) => {
            const studentVal =
              matchingAns[p.id] ??
              matchingAns[String(p.id)] ??
              matchingAns[`idx_${pIdx}`] ??
              matchingAns[(p.left || '').trim()] ??
              matchingAns[pIdx + 1] ??
              matchingAns[String(pIdx + 1)] ??
              '';
            const studentSet = Array.from(new Set(normalizeMatchVals(studentVal))).sort();
            const expectedRaw = (Array.isArray(p.rights) && p.rights.length > 0) ? p.rights : (p.right ? [p.right] : []);
            const expectedSet = Array.from(new Set(normalizeMatchVals(expectedRaw))).sort();
            if (studentSet.length > 0 && studentSet.length === expectedSet.length && studentSet.every((v, idx) => v === expectedSet[idx])) {
              matched++;
            }
          });
          const ratio = matched / pairs.length;
          totalEarned += Math.round(ratio * qPoints);
          if (ratio === 1) autoCorrectCount++;
        }
      } else if (qType === 'ESSAY') {
        essayCount++;
        const essayText = typeof ans === 'string'
          ? ans
          : (ans?.essayAnswer || ans?.essay_answer || ans?.text || ans?.answer || ans?.content || '');
        if (essayText && String(essayText).trim() !== '') {
          answeredCount++;
        }
        const essayScore = Number(essayScores[q.id]) || 0;
        totalEarned += Math.min(qPoints, Math.max(0, essayScore));
      }
    });

    const totalQuestions = examQuestions.length;
    const unansweredCount = Math.max(0, totalQuestions - answeredCount);
    // Nilai akhir adalah akumulasi langsung poin yang diperoleh siswa (mis. 30 soal × 2 poin = maks 60)
    const finalScore = Math.round(totalEarned * 100) / 100;
    return {
      totalMax,
      totalEarned,
      finalScore,
      autoCorrectCount,
      autoTotalCount,
      essayCount,
      totalQuestions,
      answeredCount,
      unansweredCount,
    };
  }, [examQuestions, studentAnswers, essayScores]);

  const handleSaveEssayScore = async () => {
    if (!activeStudentAnswers) return;
    setSavingGrade(true);
    try {
      const sId = activeStudentAnswers.studentId || activeStudentAnswers.student_id;
      const { finalScore } = scoreBreakdown;
      const effSessionId = activeStudentAnswers.sessionId || activeStudentAnswers.id;

      // 1. Wajib simpan koreksi esai & nilai akhir ke database backend terlebih dahulu
      if (effSessionId && !String(effSessionId).startsWith('not-joined')) {
        await elearningApi.updateSessionScore(effSessionId, finalScore, essayScores);
      }

      // 2. Perbarui cache lokal setelah server mengonfirmasi sukses
      if (typeof window !== 'undefined' && selectedExamId && sId) {
        try {
          localStorage.setItem(`essay_grades_${selectedExamId}_${sId}`, JSON.stringify(essayScores));
          const monitorKey = `spenspra_elearning_proctoring_${selectedExamId}`;
          const liveSessions = JSON.parse(localStorage.getItem(monitorKey) || '[]');
          const idx = Array.isArray(liveSessions)
            ? liveSessions.findIndex((s) => s.studentId === sId || s.sessionId === effSessionId)
            : -1;
          if (idx >= 0) {
            liveSessions[idx].score = finalScore;
            liveSessions[idx].essayGrades = essayScores;
            localStorage.setItem(monitorKey, JSON.stringify(liveSessions));
          }
        } catch (_) {}
      }

      await loadProctoringData();
      setNotice(`Koreksi nilai akhir (${finalScore}) untuk ${activeStudentAnswers.studentName} berhasil disimpan!`);
      setTimeout(() => setNotice(null), 4000);
      setActiveStudentAnswers(null);
    } catch (err) {
      alert('Gagal menyimpan nilai: ' + err.message);
    } finally {
      setSavingGrade(false);
    }
  };

  // Merge official class roster with live student sessions
  const mergedRoster = useMemo(() => {
    const safeSessions = Array.isArray(sessions) ? sessions : [];

    if (classStudents.length === 0) {
      return safeSessions;
    }

    const matchedSessionKeys = new Set();
    const matchedStudentIds = new Set();

    const roster = classStudents.map((st) => {
      const stId = String(st.id || st.nisn || '');
      const stNisn = String(st.nisn || '');
      const stName = (st.fullName || st.full_name || st.name || 'Siswa').trim().toLowerCase();
      const stClass = st.className || st.class_name || selectedExam?.className || '-';

      // Find active live session by ID, NISN, or Name (including partial match)
      const liveSession = safeSessions.find((s) => {
        const sKey = String(s.sessionId || s.id || '');
        if (matchedSessionKeys.has(sKey)) return false;

        const sId = String(s.studentId || s.student_id || '');
        const sNisn = String(s.nisn || s.student_nisn || '');
        const sName = String(s.studentName || s.student_name || '').trim().toLowerCase();

        return (
          (stId && sId === stId) ||
          (stNisn && sNisn === stNisn) ||
          (sName && stName && (sName === stName || sName.includes(stName) || stName.includes(sName)))
        );
      });

      if (liveSession) {
        matchedSessionKeys.add(String(liveSession.sessionId || liveSession.id || ''));
        matchedStudentIds.add(String(liveSession.studentId || liveSession.student_id || ''));

        const vList = liveSession.violations || [];
        const actualViolCount = vList.filter((v) => isActualCheatingViolation(v.type)).length;
        const finalViolCount = actualViolCount > 0 ? actualViolCount : (vList.length === 0 ? Number(liveSession.violationsCount ?? liveSession.violation_count ?? 0) : 0);

        return {
          ...liveSession,
          sessionId: liveSession.sessionId || liveSession.id,
          studentId: stId || liveSession.studentId,
          nisn: st.nisn || liveSession.nisn || '-',
          studentName: st.fullName || st.full_name || liveSession.studentName,
          className: stClass,
          status: liveSession.status || 'IN_PROGRESS',
          violationsCount: finalViolCount,
          violations: vList,
        };
      }

      // Check offline submitted session in localStorage
      let localSavedSession = null;
      if (typeof window !== 'undefined' && selectedExam?.id) {
        try {
          const raw = localStorage.getItem(`exam_session_${selectedExam.id}_${stId}`);
          if (raw) localSavedSession = JSON.parse(raw);
        } catch (_) {}
      }

      if (localSavedSession) {
        const vList = localSavedSession.violations || [];
        const actualViolCount = vList.filter((v) => isActualCheatingViolation(v.type)).length;
        const finalViolCount = actualViolCount > 0 ? actualViolCount : (vList.length === 0 ? Number(localSavedSession.violationsCount || 0) : 0);

        return {
          sessionId: localSavedSession.id || `session-${stId}`,
          studentId: stId,
          studentName: st.fullName || st.full_name || st.name,
          nisn: st.nisn || '-',
          className: stClass,
          status: localSavedSession.status || 'SUBMITTED',
          score: localSavedSession.score,
          violationsCount: finalViolCount,
          violations: vList,
          answers: localSavedSession.answers || {},
        };
      }

      // Default: Not yet joined
      return {
        sessionId: `not-joined-${stId}`,
        studentId: stId,
        studentName: st.fullName || st.full_name || st.name,
        nisn: st.nisn || '-',
        className: stClass,
        status: 'NOT_STARTED',
        score: null,
        violationsCount: 0,
        violations: [],
      };
    });

    // PENTING: Siswa yang aktif mengerjakan tetapi tidak tercatat di roster kelas resmi,
    // tetap harus dimunculkan di bagian atas daftar monitor!
    safeSessions.forEach((s) => {
      const sKey = String(s.sessionId || s.id || '');
      const sId = String(s.studentId || s.student_id || '');
      if (!matchedSessionKeys.has(sKey) && (!sId || !matchedStudentIds.has(sId))) {
        const vList = s.violations || [];
        const actualViolCount = vList.filter((v) => isActualCheatingViolation(v.type)).length;
        const finalViolCount = actualViolCount > 0 ? actualViolCount : (vList.length === 0 ? Number(s.violationsCount ?? s.violation_count ?? 0) : 0);

        const foundStudent = (classStudents || []).find(
          (st) => String(st.id) === sId ||
                 (st.fullName && st.fullName.toLowerCase() === (s.studentName || s.student_name || '').toLowerCase())
        );
        const resolvedNisn = (s.nisn && s.nisn !== '-')
          ? s.nisn
          : (foundStudent?.nisn || s.student_nisn || s.studentNISN || '-');

        roster.unshift({
          ...s,
          sessionId: sKey || `ses-${Date.now()}`,
          studentId: sId || 'std-active',
          nisn: resolvedNisn,
          studentName: s.studentName || s.student_name || foundStudent?.fullName || 'Siswa Peserta',
          className: s.className || s.class_code || foundStudent?.className || selectedExam?.className || '-',
          status: s.status || 'IN_PROGRESS',
          score: s.score,
          violationsCount: finalViolCount,
          violations: vList,
        });
      }
    });

    // Saring ketat peserta agar HANYA siswa yang kelas/jenjangnya sesuai ketentuan ujian yang muncul
    const isCoordExam = selectedExam?.isCoordinatorExam || selectedExam?.examCategory === 'SEMESTER_UAS' || Boolean(selectedExam?.targetGradeLevel);
    const examGrade = extractGradeLevelDigit(
      selectedExam?.targetGradeLevel || selectedExam?.rawDescription || selectedExam?.className || selectedExam?.title || ''
    );
    const examClassNorm = normalizeClassCode(selectedExam?.className || '');

    return roster.filter((item) => {
      if (!selectedExam) return true;
      const itemClassRaw = item.className || item.class_code || '';
      if (isCoordExam && examGrade) {
        const itemGrade = extractGradeLevelDigit(itemClassRaw);
        return !itemGrade || itemGrade === examGrade;
      }
      if (!isCoordExam && examClassNorm) {
        const itemNorm = normalizeClassCode(itemClassRaw);
        return !itemNorm || itemNorm === examClassNorm;
      }
      return true;
    });
  }, [classStudents, sessions, selectedExam]);

  // Daftar rombel kelas yang tersedia (HANYA sesuai ketentuan kelas ujian yang dibuka)
  const availableClassFilters = useMemo(() => {
    const set = new Set();
    mergedRoster.forEach((s) => {
      const clean = String(s.className || '').replace(/^kelas\s+/i, '').trim();
      if (clean && clean !== '-') set.add(clean);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id', { numeric: true }));
  }, [mergedRoster]);

  // Roster yang sudah disaring berdasarkan dropdown kelas di navbar monitoring
  const classScopedRoster = useMemo(() => {
    if (selectedClassFilter === 'ALL') return mergedRoster;
    const targetNorm = normalizeClassCode(selectedClassFilter);
    return mergedRoster.filter((s) => normalizeClassCode(s.className) === targetNorm);
  }, [mergedRoster, selectedClassFilter]);

  // Statistics (mengikuti kelas yang sesuai ujian & filter rombel aktif)
  const totalStudents = classScopedRoster.length;
  const inProgressCount = classScopedRoster.filter((s) => s.status === 'IN_PROGRESS').length;
  const lockedCount = classScopedRoster.filter((s) => s.status === 'LOCKED').length;
  const submittedCount = classScopedRoster.filter((s) => s.status === 'SUBMITTED').length;
  const notStartedCount = classScopedRoster.filter((s) => s.status === 'NOT_STARTED').length;
  const violatingList = classScopedRoster.filter((s) => (s.violationsCount || 0) > 0);
  const totalViolations = classScopedRoster.reduce((acc, curr) => acc + (curr.violationsCount || 0), 0);

  // Filtered Roster
  const filteredRoster = useMemo(() => {
    return classScopedRoster.filter((s) => {
      // Tab Filter
      if (activeFilter === 'VIOLATION' && (s.violationsCount || 0) === 0) return false;
      if (activeFilter === 'LOCKED' && s.status !== 'LOCKED') return false;
      if (activeFilter === 'IN_PROGRESS' && s.status !== 'IN_PROGRESS') return false;
      if (activeFilter === 'SUBMITTED' && s.status !== 'SUBMITTED') return false;
      if (activeFilter === 'NOT_STARTED' && s.status !== 'NOT_STARTED') return false;

      // Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = (s.studentName || '').toLowerCase().includes(q);
        const matchesNisn = (s.nisn || '').toLowerCase().includes(q);
        return matchesName || matchesNisn;
      }
      return true;
    });
  }, [classScopedRoster, activeFilter, searchQuery]);

  // JIKA SEDANG MEMERIKSA JAWABAN SISWA: Tampilkan sebagai Halaman Penuh Mandiri (Bukan Modal Pop-up)
  if (activeStudentAnswers) {
    const {
      totalMax,
      totalEarned,
      finalScore,
      autoCorrectCount,
      autoTotalCount,
      essayCount,
      totalQuestions,
      answeredCount,
      unansweredCount,
    } = scoreBreakdown;

    const studentViolationsCount =
      ((activeStudentAnswers.violations || []).filter((v) => isActualCheatingViolation(v.type)).length) ||
      activeStudentAnswers.violationsCount ||
      0;

    return (
      <div className="page pb-24">
        {/* Page Header */}
        <PageHeader
          backAction={
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setActiveStudentAnswers(null)}
              startIcon={<ArrowLeft size={16} weight="duotone" aria-hidden="true" />}
            >
              Kembali ke Live Monitoring
            </Button>
          }
          badge="Koreksi Jawaban"
          tone="primary"
          metaBadges={[
            {
              label: activeStudentAnswers.status === 'SUBMITTED' ? 'Telah Selesai' : 'Sedang Mengerjakan',
              tone: activeStudentAnswers.status === 'SUBMITTED' ? 'success' : 'warning',
            },
          ]}
          title="Lembar Jawaban & Koreksi Siswa"
          keyword="Koreksi Siswa"
          subtitle={
            <>
              <strong>{activeStudentAnswers.studentName}</strong> • Kelas {activeStudentAnswers.className || selectedExam?.className} • NISN: {
                (activeStudentAnswers.nisn && activeStudentAnswers.nisn !== '-')
                  ? activeStudentAnswers.nisn
                  : (classStudents.find((s) => String(s.id) === String(activeStudentAnswers.studentId) || (s.fullName && s.fullName.toLowerCase() === (activeStudentAnswers.studentName || '').toLowerCase()))?.nisn || activeStudentAnswers.studentNISN || activeStudentAnswers.student_nisn || '-')
              }
            </>
          }
          actions={
            <>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setActiveStudentAnswers(null)}
              >
                Kembali
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={() => handleDeleteStudentAnswers(activeStudentAnswers)}
                title="Hapus seluruh jawaban & reset sesi ujian siswa ini"
                startIcon={<Trash size={16} weight="duotone" aria-hidden="true" />}
              >
                Hapus Jawaban
              </Button>
              <Button
                variant="secondary"
                size="sm"
                loading={savingGrade}
                disabled={savingGrade}
                onClick={handleSaveEssayScore}
                startIcon={<Check size={16} weight="duotone" aria-hidden="true" />}
              >
                {savingGrade ? 'Menyimpan...' : 'Simpan Koreksi & Nilai'}
              </Button>
            </>
          }
        />

        {/* Info Mata Pelajaran & Status Sesi */}
        <Panel
          title="Ringkasan Sesi Peserta"
          icon={<UserCheck size={20} weight="duotone" aria-hidden="true" />}
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Tile tone="primary" className="space-y-1">
              <div className="stat-label">Mata Pelajaran</div>
              <div className="card-title truncate m-0">{selectedExam?.subject || selectedExam?.title}</div>
              <div className="hint">Target: Kelas {selectedExam?.className || '-'}</div>
            </Tile>
            <Tile
              tone={activeStudentAnswers.status === 'SUBMITTED' ? 'success' : 'warning'}
              className="space-y-1"
            >
              <div className="stat-label">Status Sesi</div>
              <div className="card-title m-0">
                {activeStudentAnswers.status === 'SUBMITTED' ? 'Sudah Selesai' : 'Sedang Ujian'}
              </div>
              <div className="hint">Pelanggaran: {studentViolationsCount}x</div>
            </Tile>
          </div>
        </Panel>

        {/* KPI Stats Cards Numerik Siswa */}
        <section className="stats-grid" aria-label="Statistik penilaian siswa">
          <StatCard
            label="Soal Dijawab Siswa"
            value={answeredCount}
            tone="info"
            icon={<CheckSquare size={24} weight="duotone" aria-hidden="true" />}
            hint={`Dari ${totalQuestions} soal • ${
              unansweredCount > 0 ? `${unansweredCount} soal tidak dijawab` : 'Semua soal terjawab'
            }`}
          />
          <StatCard
            label="Jawaban Objektif Benar"
            value={autoCorrectCount}
            tone="success"
            icon={<CheckCircle size={24} weight="duotone" aria-hidden="true" />}
            hint={`Dari ${autoTotalCount} butir • ${
              essayCount > 0 ? `+ ${essayCount} Soal Esai (Total ${totalQuestions} Soal)` : 'PG, PGK, B/S, Jodoh'
            }`}
          />
          <StatCard
            label="Skor Akhir Siswa"
            value={finalScore}
            tone="primary"
            icon={<Trophy size={24} weight="duotone" aria-hidden="true" />}
            hint={`${totalEarned} dari ${totalMax} total poin (${totalQuestions} soal)`}
          />
        </section>

        {/* Daftar Butir Soal & Jawaban Siswa */}
        {examQuestions.length === 0 ? (
          <Panel>
            <Tile tone="info" className="text-center">
              <div className="actions justify-center py-6">
                <span className="spinner" aria-hidden="true" />
                <span className="hint">Memuat lembar soal dan jawaban siswa...</span>
              </div>
            </Tile>
          </Panel>
        ) : (
          <div className="list gap-4">
            {examQuestions.map((q, idx) => {
              const qType = normalizeQuestionType(q);
              const qPoints = Number(q.points) > 0 ? Number(q.points) : 10;
              const ans = resolveStudentAnswer(q, idx, studentAnswers);

              // Tipe Spesifik Data
              let typeTone = 'primary';
              let typeLabel = 'Soal';
              if (qType === 'MCQ') {
                typeTone = 'info';
                typeLabel = 'Pilihan Ganda';
              } else if (qType === 'COMPLEX_MCQ') {
                typeTone = 'info';
                typeLabel = 'Pilihan Ganda Kompleks';
              } else if (qType === 'TRUE_FALSE') {
                typeTone = 'primary';
                typeLabel = 'Benar / Salah';
              } else if (qType === 'MATCHING') {
                typeTone = 'warning';
                typeLabel = 'Menjodohkan / Pencocokan';
              } else if (qType === 'ESSAY') {
                typeTone = 'primary';
                typeLabel = 'Uraian / Esai';
              }

              // Periksa status jawaban untuk masing-masing tipe
              let statusBadge = null;

              if (qType === 'MCQ') {
                const studentOption = typeof ans === 'string' ? ans : (ans?.selectedOption || ans?.selected_option || '');
                const correctOption = q.correctOption || q.correct_option || 'A';
                const isAnswered = Boolean(studentOption && studentOption.trim());
                const isCorrect = isAnswered && studentOption.trim().toUpperCase() === correctOption.trim().toUpperCase();

                if (!isAnswered) {
                  statusBadge = <Badge tone="primary">Tidak Dijawab</Badge>;
                } else if (isCorrect) {
                  statusBadge = (
                    <Badge tone="success">
                      <Check size={12} weight="duotone" aria-hidden="true" />
                      <span>BENAR (+{qPoints} Poin)</span>
                    </Badge>
                  );
                } else {
                  statusBadge = (
                    <Badge tone="danger">
                      <XCircle size={12} weight="duotone" aria-hidden="true" />
                      <span>SALAH (0 Poin)</span>
                    </Badge>
                  );
                }
              } else if (qType === 'COMPLEX_MCQ') {
                let studentOpts = [];
                if (Array.isArray(ans?.selectedOptions)) {
                  studentOpts = ans.selectedOptions;
                } else if (typeof ans?.selectedOption === 'string' && ans.selectedOption && !ans.selectedOption.startsWith('{')) {
                  studentOpts = ans.selectedOption.split(',').map((s) => s.trim()).filter(Boolean);
                } else if (typeof ans?.selected_option === 'string' && ans.selected_option && !ans.selected_option.startsWith('{')) {
                  studentOpts = ans.selected_option.split(',').map((s) => s.trim()).filter(Boolean);
                } else if (typeof ans === 'string' && ans && !ans.startsWith('{')) {
                  studentOpts = ans.split(',').map((s) => s.trim()).filter(Boolean);
                }
                const correctOpts = (Array.isArray(q.correctOptions) && q.correctOptions.length > 0)
                  ? q.correctOptions
                  : ((q.correctOption || q.correct_answer || 'A').split(',').map((s) => s.trim()).filter(Boolean));
                const sSorted = [...studentOpts].filter(Boolean).map((s) => s.toUpperCase()).sort().join(',');
                const cSorted = [...correctOpts].filter(Boolean).map((s) => s.toUpperCase()).sort().join(',');
                const isAnswered = studentOpts.length > 0;
                const isCorrect = isAnswered && sSorted === cSorted;

                if (!isAnswered) {
                  statusBadge = <Badge tone="primary">Tidak Dijawab</Badge>;
                } else if (isCorrect) {
                  statusBadge = (
                    <Badge tone="success">
                      <Check size={12} weight="duotone" aria-hidden="true" />
                      <span>BENAR (+{qPoints} Poin)</span>
                    </Badge>
                  );
                } else {
                  statusBadge = (
                    <Badge tone="danger">
                      <XCircle size={12} weight="duotone" aria-hidden="true" />
                      <span>SALAH (Kunci: {correctOpts.join(', ')})</span>
                    </Badge>
                  );
                }
              } else if (qType === 'TRUE_FALSE') {
                const rawStudent = ans?.selectedOption ?? (ans?.trueFalseAnswer !== undefined ? (ans.trueFalseAnswer ? 'TRUE' : 'FALSE') : (typeof ans === 'string' ? ans : ''));
                const sNorm = String(rawStudent || '').trim().toUpperCase();
                const isStudentTrue = sNorm === 'TRUE' || sNorm === 'BENAR' || sNorm === 'T' || rawStudent === true;
                const isStudentFalse = sNorm === 'FALSE' || sNorm === 'SALAH' || sNorm === 'F' || rawStudent === false;
                const isAnswered = isStudentTrue || isStudentFalse;

                const rawCorrect = q.trueFalseAnswer !== undefined ? (q.trueFalseAnswer ? 'TRUE' : 'FALSE') : (q.correctOption || 'TRUE');
                const cNorm = String(rawCorrect || '').trim().toUpperCase();
                const isCorrectTrue = cNorm === 'TRUE' || cNorm === 'BENAR' || cNorm === 'T' || q.trueFalseAnswer === true;

                const isCorrect = isAnswered && ((isStudentTrue && isCorrectTrue) || (isStudentFalse && !isCorrectTrue));

                if (!isAnswered) {
                  statusBadge = <Badge tone="primary">Tidak Dijawab</Badge>;
                } else if (isCorrect) {
                  statusBadge = (
                    <Badge tone="success">
                      <Check size={12} weight="duotone" aria-hidden="true" />
                      <span>BENAR (+{qPoints} Poin)</span>
                    </Badge>
                  );
                } else {
                  statusBadge = (
                    <Badge tone="danger">
                      <XCircle size={12} weight="duotone" aria-hidden="true" />
                      <span>SALAH (Kunci: {isCorrectTrue ? 'Benar' : 'Salah'})</span>
                    </Badge>
                  );
                }
              } else if (qType === 'MATCHING') {
                let matchingAns = ans?.matchingAnswers;
                if (!matchingAns && typeof ans?.selectedOption === 'string' && ans.selectedOption.startsWith('{')) {
                  try { matchingAns = JSON.parse(ans.selectedOption); } catch (_) {}
                }
                if (!matchingAns && typeof ans?.selected_option === 'string' && ans.selected_option.startsWith('{')) {
                  try { matchingAns = JSON.parse(ans.selected_option); } catch (_) {}
                }
                if (!matchingAns && typeof ans === 'string' && ans.startsWith('{')) {
                  try { matchingAns = JSON.parse(ans); } catch (_) {}
                }
                matchingAns = matchingAns || {};
                const pairs = Array.isArray(q.matchingPairs) ? q.matchingPairs : [];
                const normVals = (val) => {
                  if (Array.isArray(val)) return val.map((v) => String(v || '').trim().toLowerCase()).filter(Boolean);
                  const s = String(val || '').trim().toLowerCase();
                  return s ? [s] : [];
                };
                let matchedCorrect = 0;
                let hasAnsweredAny = false;
                pairs.forEach((p, pIdx) => {
                  const studentVal =
                    matchingAns[p.id] ??
                    matchingAns[String(p.id)] ??
                    matchingAns[`idx_${pIdx}`] ??
                    matchingAns[(p.left || '').trim()] ??
                    matchingAns[pIdx + 1] ??
                    matchingAns[String(pIdx + 1)] ??
                    '';
                  const studentSet = Array.from(new Set(normVals(studentVal))).sort();
                  const expectedRaw = (Array.isArray(p.rights) && p.rights.length > 0) ? p.rights : (p.right ? [p.right] : []);
                  const expectedSet = Array.from(new Set(normVals(expectedRaw))).sort();
                  if (studentSet.length > 0) hasAnsweredAny = true;
                  if (studentSet.length > 0 && studentSet.length === expectedSet.length && studentSet.every((v, idx) => v === expectedSet[idx])) {
                    matchedCorrect++;
                  }
                });
                const earnedPoints = pairs.length > 0 ? Math.round((matchedCorrect / pairs.length) * qPoints) : 0;

                if (!hasAnsweredAny) {
                  statusBadge = <Badge tone="primary">Tidak Dijawab</Badge>;
                } else {
                  statusBadge = (
                    <Badge
                      tone={
                        earnedPoints === qPoints
                          ? 'success'
                          : earnedPoints > 0
                          ? 'warning'
                          : 'danger'
                      }
                    >
                      +{earnedPoints} / {qPoints} Poin ({matchedCorrect}/{pairs.length} Cocok)
                    </Badge>
                  );
                }
              } else if (qType === 'ESSAY') {
                const currentScore = essayScores[q.id];
                const isScored = currentScore !== undefined && currentScore !== '' && currentScore !== null;
                statusBadge = (
                  <Badge tone={isScored ? 'success' : 'warning'}>
                    {isScored ? `Telah Dinilai (${currentScore}/${qPoints} Poin)` : 'Menunggu Penilaian Guru'}
                  </Badge>
                );
              }

              return (
                <Panel
                  key={q.id || idx}
                  icon={<ListNumbers size={20} weight="duotone" aria-hidden="true" />}
                  title={`Soal #${idx + 1}`}
                  subtitle={`Bobot: ${qPoints} Poin`}
                  badges={<Badge tone={typeTone}>{typeLabel}</Badge>}
                  action={statusBadge}
                >
                  {/* Stimulus Kasus (jika ada) */}
                  {q.stimulusText && (
                    <Tile tone="warning" className="space-y-1">
                      <strong className="flex items-center gap-1.5">
                        <FileText size={16} weight="duotone" aria-hidden="true" />
                        <span>Wacana / Stimulus:</span>
                      </strong>
                      <div className="whitespace-pre-wrap">{q.stimulusText}</div>
                    </Tile>
                  )}

                  {/* Gambar Soal (jika ada) */}
                  {q.imageUrl && (
                    <div className="kv-panel items-center">
                      <img
                        src={q.imageUrl}
                        alt={`Gambar Soal #${idx + 1}`}
                        className="max-h-56 w-auto object-contain"
                      />
                    </div>
                  )}

                  {/* Teks Pertanyaan */}
                  <div className="card-title whitespace-pre-wrap">
                    <MathText text={q.questionText} />
                  </div>

                  {/* KONTEN TIPE 1: PILIHAN GANDA (MCQ) */}
                  {qType === 'MCQ' && (
                    <div className="space-y-2">
                      <div className="section-heading">Pilihan Jawaban &amp; Hasil:</div>
                      <div className="list">
                        {q.options?.map((opt) => {
                          const studentOption = typeof ans === 'string' ? ans : (ans?.selectedOption || ans?.selected_option || '');
                          const correctOption = q.correctOption || q.correct_option || 'A';
                          const isStudentPick = studentOption.trim().toUpperCase() === opt.key.toUpperCase();
                          const isKey = correctOption.trim().toUpperCase() === opt.key.toUpperCase();

                          const rowContent = (
                            <>
                              <div className="flex items-center gap-3 flex-1 min-w-0">
                                <Badge
                                  tone={
                                    isStudentPick
                                      ? isKey
                                        ? 'success'
                                        : 'danger'
                                      : isKey
                                      ? 'success'
                                      : 'primary'
                                  }
                                  className="shrink-0"
                                >
                                  {opt.key}
                                </Badge>
                                <div className="space-y-1 flex-1 min-w-0">
                                  {opt.text && <span className="block"><MathText text={opt.text} /></span>}
                                  {(opt.imageUrl || opt.image_url) && (
                                    <img
                                      src={opt.imageUrl || opt.image_url}
                                      alt={`Opsi ${opt.key}`}
                                      className="max-h-44 max-w-full object-contain"
                                    />
                                  )}
                                </div>
                              </div>
                              <div className="actions shrink-0">
                                {isStudentPick && (
                                  <Badge tone={isKey ? 'success' : 'danger'}>
                                    {isKey ? 'Pilihan Siswa (Benar)' : 'Pilihan Siswa (Salah)'}
                                  </Badge>
                                )}
                                {isKey && !isStudentPick && (
                                  <Badge tone="success">
                                    <Check size={12} weight="duotone" aria-hidden="true" />
                                    <span>Kunci Jawaban</span>
                                  </Badge>
                                )}
                              </div>
                            </>
                          );

                          if (isKey || (isStudentPick && !isKey)) {
                            return (
                              <Tile
                                key={opt.key}
                                tone={isKey ? 'success' : 'danger'}
                                className="flex items-center justify-between flex-wrap gap-3"
                              >
                                {rowContent}
                              </Tile>
                            );
                          }

                          return (
                            <div
                              key={opt.key}
                              className="kv-panel flex-row items-center justify-between flex-wrap gap-3"
                            >
                              {rowContent}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* KONTEN TIPE 2: PILIHAN GANDA KOMPLEKS (COMPLEX_MCQ) */}
                  {qType === 'COMPLEX_MCQ' && (
                    <div className="space-y-2">
                      {(() => {
                        let studentOpts = [];
                        if (Array.isArray(ans?.selectedOptions)) {
                          studentOpts = ans.selectedOptions;
                        } else if (typeof ans?.selectedOption === 'string' && ans.selectedOption && !ans.selectedOption.startsWith('{')) {
                          studentOpts = ans.selectedOption.split(',').map((s) => s.trim()).filter(Boolean);
                        } else if (typeof ans?.selected_option === 'string' && ans.selected_option && !ans.selected_option.startsWith('{')) {
                          studentOpts = ans.selected_option.split(',').map((s) => s.trim()).filter(Boolean);
                        } else if (typeof ans === 'string' && ans && !ans.startsWith('{')) {
                          studentOpts = ans.split(',').map((s) => s.trim()).filter(Boolean);
                        }
                        const correctOpts = (Array.isArray(q.correctOptions) && q.correctOptions.length > 0)
                          ? q.correctOptions
                          : ((q.correctOption || q.correct_answer || 'A').split(',').map((s) => s.trim()).filter(Boolean));

                        return (
                          <>
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <span className="section-heading">Opsi Jawaban (Multi-Pilihan):</span>
                              <span className="list-meta">
                                Kunci Benar: <strong>{correctOpts.join(', ')}</strong> | Dipilih Siswa: <strong>{studentOpts.length > 0 ? studentOpts.join(', ') : '(Tidak Dijawab)'}</strong>
                              </span>
                            </div>
                            <div className="list">
                              {q.options?.map((opt) => {
                                const isStudentPick = studentOpts.map((s) => s.toUpperCase()).includes(opt.key.toUpperCase());
                                const isKey = correctOpts.map((k) => k.toUpperCase()).includes(opt.key.toUpperCase());

                                const rowContent = (
                                  <>
                                    <div className="flex items-center gap-3 flex-1 min-w-0">
                                      <Badge
                                        tone={isStudentPick ? (isKey ? 'success' : 'danger') : 'primary'}
                                        className="shrink-0"
                                      >
                                        {isStudentPick ? (
                                          <Check size={12} weight="duotone" aria-hidden="true" />
                                        ) : (
                                          <Minus size={12} weight="duotone" aria-hidden="true" />
                                        )}
                                      </Badge>
                                      <strong className="shrink-0">{opt.key}.</strong>
                                      <div className="space-y-1 flex-1 min-w-0">
                                        {opt.text && <span className="block"><MathText text={opt.text} /></span>}
                                        {(opt.imageUrl || opt.image_url) && (
                                          <img
                                            src={opt.imageUrl || opt.image_url}
                                            alt={`Opsi ${opt.key}`}
                                            className="max-h-40 max-w-full object-contain"
                                          />
                                        )}
                                      </div>
                                    </div>
                                    <div className="actions shrink-0">
                                      {isStudentPick && (
                                        <Badge tone={isKey ? 'success' : 'danger'}>
                                          {isKey ? 'Dipilih Siswa (Benar)' : 'Dipilih Siswa (Salah)'}
                                        </Badge>
                                      )}
                                      {isKey && !isStudentPick && (
                                        <Badge tone="success">
                                          <Check size={12} weight="duotone" aria-hidden="true" />
                                          <span>Kunci Benar</span>
                                        </Badge>
                                      )}
                                    </div>
                                  </>
                                );

                                if (isKey || (isStudentPick && !isKey)) {
                                  return (
                                    <Tile
                                      key={opt.key}
                                      tone={isKey ? 'success' : 'danger'}
                                      className="flex items-center justify-between flex-wrap gap-3"
                                    >
                                      {rowContent}
                                    </Tile>
                                  );
                                }

                                return (
                                  <div
                                    key={opt.key}
                                    className="kv-panel flex-row items-center justify-between flex-wrap gap-3"
                                  >
                                    {rowContent}
                                  </div>
                                );
                              })}
                            </div>
                          </>
                        );
                      })()}
                    </div>
                  )}

                  {/* KONTEN TIPE 3: BENAR / SALAH (TRUE_FALSE) */}
                  {qType === 'TRUE_FALSE' && (
                    <div className="space-y-2">
                      {(() => {
                        const rawStudent = ans?.selectedOption ?? (ans?.trueFalseAnswer !== undefined ? (ans.trueFalseAnswer ? 'TRUE' : 'FALSE') : (typeof ans === 'string' ? ans : ''));
                        const sNorm = String(rawStudent || '').trim().toUpperCase();
                        const isStudentTrue = sNorm === 'TRUE' || sNorm === 'BENAR' || sNorm === 'T' || rawStudent === true;
                        const isStudentFalse = sNorm === 'FALSE' || sNorm === 'SALAH' || sNorm === 'F' || rawStudent === false;

                        const rawCorrect = q.trueFalseAnswer !== undefined ? (q.trueFalseAnswer ? 'TRUE' : 'FALSE') : (q.correctOption || 'TRUE');
                        const cNorm = String(rawCorrect || '').trim().toUpperCase();
                        const isCorrectTrue = cNorm === 'TRUE' || cNorm === 'BENAR' || cNorm === 'T' || q.trueFalseAnswer === true;

                        const trueContent = (
                          <>
                            <div className="flex items-center gap-3">
                              <Badge
                                tone={
                                  isStudentTrue
                                    ? isCorrectTrue ? 'success' : 'danger'
                                    : isCorrectTrue ? 'success' : 'primary'
                                }
                              >
                                B
                              </Badge>
                              <div>
                                <div className="list-title">BENAR</div>
                                <div className="hint">Pernyataan bernilai benar</div>
                              </div>
                            </div>
                            <div className="actions">
                              {isStudentTrue && (
                                <Badge tone={isCorrectTrue ? 'success' : 'danger'}>
                                  {isCorrectTrue ? 'Pilihan Siswa (Benar)' : 'Pilihan Siswa (Salah)'}
                                </Badge>
                              )}
                              {isCorrectTrue && !isStudentTrue && (
                                <Badge tone="success">
                                  <Check size={12} weight="duotone" aria-hidden="true" />
                                  <span>Kunci Benar</span>
                                </Badge>
                              )}
                            </div>
                          </>
                        );

                        const falseContent = (
                          <>
                            <div className="flex items-center gap-3">
                              <Badge
                                tone={
                                  isStudentFalse
                                    ? !isCorrectTrue ? 'success' : 'danger'
                                    : !isCorrectTrue ? 'success' : 'primary'
                                }
                              >
                                S
                              </Badge>
                              <div>
                                <div className="list-title">SALAH</div>
                                <div className="hint">Pernyataan bernilai salah</div>
                              </div>
                            </div>
                            <div className="actions">
                              {isStudentFalse && (
                                <Badge tone={!isCorrectTrue ? 'success' : 'danger'}>
                                  {!isCorrectTrue ? 'Pilihan Siswa (Benar)' : 'Pilihan Siswa (Salah)'}
                                </Badge>
                              )}
                              {!isCorrectTrue && !isStudentFalse && (
                                <Badge tone="success">
                                  <Check size={12} weight="duotone" aria-hidden="true" />
                                  <span>Kunci Benar</span>
                                </Badge>
                              )}
                            </div>
                          </>
                        );

                        return (
                          <>
                            <div className="section-heading">Pernyataan Benar atau Salah:</div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              {/* Option BENAR */}
                              {isCorrectTrue || isStudentTrue ? (
                                <Tile
                                  tone={isCorrectTrue ? 'success' : 'danger'}
                                  className="flex items-center justify-between gap-3"
                                >
                                  {trueContent}
                                </Tile>
                              ) : (
                                <div className="kv-panel flex-row items-center justify-between gap-3">
                                  {trueContent}
                                </div>
                              )}

                              {/* Option SALAH */}
                              {!isCorrectTrue || isStudentFalse ? (
                                <Tile
                                  tone={!isCorrectTrue ? 'success' : 'danger'}
                                  className="flex items-center justify-between gap-3"
                                >
                                  {falseContent}
                                </Tile>
                              ) : (
                                <div className="kv-panel flex-row items-center justify-between gap-3">
                                  {falseContent}
                                </div>
                              )}
                            </div>
                          </>
                        );
                      })()}
                    </div>
                  )}

                  {/* KONTEN TIPE 4: MENJODOHKAN / PENCOCOKAN (MATCHING) */}
                  {qType === 'MATCHING' && (
                    <div className="space-y-2">
                      {(() => {
                        let matchingAns = ans?.matchingAnswers;
                        if (!matchingAns && typeof ans?.selectedOption === 'string' && ans.selectedOption.startsWith('{')) {
                          try { matchingAns = JSON.parse(ans.selectedOption); } catch (_) {}
                        }
                        if (!matchingAns && typeof ans?.selected_option === 'string' && ans.selected_option.startsWith('{')) {
                          try { matchingAns = JSON.parse(ans.selected_option); } catch (_) {}
                        }
                        if (!matchingAns && typeof ans === 'string' && ans.startsWith('{')) {
                          try { matchingAns = JSON.parse(ans); } catch (_) {}
                        }
                        matchingAns = matchingAns || {};
                        const pairs = Array.isArray(q.matchingPairs) ? q.matchingPairs : [];

                        return (
                          <>
                            <div className="section-heading">Pasangan Menjodohkan / Pencocokan:</div>
                            <div className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--bg)]">
                              <table className="table">
                                <thead>
                                  <tr>
                                    <th className="w-10 text-center">#</th>
                                    <th>Premis / Pernyataan (Kiri)</th>
                                    <th>Jawaban Dipilih Siswa</th>
                                    <th>Kunci Pasangan Seharusnya</th>
                                    <th className="text-center">Status</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {pairs.map((p, pIdx) => {
                                    const rawStudentVal =
                                      matchingAns[p.id] ??
                                      matchingAns[String(p.id)] ??
                                      matchingAns[`idx_${pIdx}`] ??
                                      matchingAns[(p.left || '').trim()] ??
                                      matchingAns[pIdx + 1] ??
                                      matchingAns[String(pIdx + 1)] ??
                                      '';
                                    const studentList = Array.isArray(rawStudentVal)
                                      ? rawStudentVal.map((v) => String(v || '').trim()).filter(Boolean)
                                      : (String(rawStudentVal || '').trim() ? [String(rawStudentVal).trim()] : []);
                                    const expectedList = (Array.isArray(p.rights) && p.rights.length > 0)
                                      ? p.rights.map((v) => String(v || '').trim()).filter(Boolean)
                                      : (p.right ? [String(p.right).trim()] : []);
                                    const sSet = Array.from(new Set(studentList.map((v) => v.toLowerCase()))).sort();
                                    const eSet = Array.from(new Set(expectedList.map((v) => v.toLowerCase()))).sort();
                                    const hasStudent = studentList.length > 0;
                                    const matchOk = Boolean(hasStudent && sSet.length === eSet.length && sSet.every((v, idx) => v === eSet[idx]));

                                    return (
                                      <tr key={p.id || pIdx} className="is-hover">
                                        <td className="text-center">{pIdx + 1}</td>
                                        <td>
                                          <strong><MathText text={p.left} /></strong>
                                        </td>
                                        <td>
                                          {hasStudent ? (
                                            studentList.length > 1 ? (
                                              <div className="actions">
                                                {studentList.map((val, vIdx) => {
                                                  const itemOk = eSet.includes(val.toLowerCase());
                                                  return (
                                                    <Badge
                                                      key={vIdx}
                                                      tone={itemOk ? 'success' : 'danger'}
                                                    >
                                                      <MathText text={val} />
                                                    </Badge>
                                                  );
                                                })}
                                              </div>
                                            ) : (
                                              <Badge tone={matchOk ? 'success' : 'danger'}>
                                                <MathText text={studentList[0]} />
                                              </Badge>
                                            )
                                          ) : (
                                            <span className="hint">(Tidak Dijawab)</span>
                                          )}
                                        </td>
                                        <td>
                                          {expectedList.length > 1 ? (
                                            <div className="actions">
                                              {expectedList.map((val, vIdx) => (
                                                <Badge key={vIdx} tone="success">
                                                  <MathText text={val} />
                                                </Badge>
                                              ))}
                                            </div>
                                          ) : (
                                            <MathText text={expectedList[0] || p.right || ''} />
                                          )}
                                        </td>
                                        <td className="text-center">
                                          {matchOk ? (
                                            <Badge tone="success">
                                              <Check size={12} weight="duotone" aria-hidden="true" />
                                              <span>Cocok</span>
                                            </Badge>
                                          ) : hasStudent ? (
                                            <Badge tone="danger">
                                              <XCircle size={12} weight="duotone" aria-hidden="true" />
                                              <span>Tidak Cocok</span>
                                            </Badge>
                                          ) : (
                                            <Badge tone="primary">Kosong</Badge>
                                          )}
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          </>
                        );
                      })()}
                    </div>
                  )}

                  {/* KONTEN TIPE 5: URAIAN / ESAI (ESSAY) */}
                  {qType === 'ESSAY' && (
                    <div className="space-y-4">
                      {(() => {
                        const essayText = typeof ans === 'string'
                          ? ans
                          : (ans?.essayAnswer || ans?.essay_answer || ans?.text || ans?.answer || ans?.content || '');

                        return (
                          <>
                            <div className="field">
                              <span className="label flex items-center gap-1.5">
                                <PencilSimple size={16} weight="duotone" aria-hidden="true" />
                                <span>Lembar Jawaban Teks Siswa:</span>
                              </span>
                              <div className="kv-panel whitespace-pre-wrap min-h-24">
                                {essayText && essayText.trim() ? (
                                  essayText.trim()
                                ) : (
                                  <span className="hint">
                                    (Siswa tidak/belum menuliskan jawaban untuk butir esai ini)
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Pedoman Acuan Koreksi Guru */}
                            {q.essayRubric && (
                              <Tile tone="info" className="space-y-1">
                                <strong className="flex items-center gap-1.5">
                                  <BookOpen size={16} weight="duotone" aria-hidden="true" />
                                  <span>Pedoman / Kunci Acuan Koreksi Guru:</span>
                                </strong>
                                <p className="whitespace-pre-wrap m-0">{q.essayRubric}</p>
                              </Tile>
                            )}

                            {/* Form Penilaian Skor Guru */}
                            <Tile tone="warning" className="flex items-center justify-between flex-wrap gap-4">
                              <div>
                                <label className="label flex items-center gap-1.5" htmlFor={`essay-score-${q.id || idx}`}>
                                  <Star size={16} weight="duotone" aria-hidden="true" />
                                  <span>Beri Skor / Nilai Esai Ini:</span>
                                </label>
                                <p className="hint m-0">
                                  Maksimal bobot nilai: <strong>{qPoints} Poin</strong>. Nilai akhir di atas akan otomatis terkalkulasi.
                                </p>
                              </div>
                              <div className="actions">
                                <input
                                  id={`essay-score-${q.id || idx}`}
                                  type="number"
                                  min="0"
                                  max={qPoints}
                                  value={essayScores[q.id] !== undefined ? essayScores[q.id] : ''}
                                  onChange={(e) =>
                                    setEssayScores({
                                      ...essayScores,
                                      [q.id]: Math.min(qPoints, Math.max(0, Number(e.target.value))),
                                    })
                                  }
                                  placeholder="0"
                                  className="input w-24 text-center"
                                />
                                <span className="label">/ {qPoints} Poin</span>
                              </div>
                            </Tile>
                          </>
                        );
                      })()}
                    </div>
                  )}
                </Panel>
              );
            })}
          </div>
        )}

        {/* Sticky Action Footer */}
        <Panel className="sticky bottom-4 z-40">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Badge tone="success">{finalScore}</Badge>
              <div>
                <div className="list-title">
                  Total Nilai Akhir: {finalScore} / {totalMax}
                </div>
                <div className="list-meta">
                  Poin diperoleh: {totalEarned} dari {totalMax} total bobot soal
                </div>
              </div>
            </div>

            <div className="actions">
              <Button
                variant="secondary"
                size="md"
                onClick={() => setActiveStudentAnswers(null)}
              >
                Kembali
              </Button>
              <Button
                variant="primary"
                size="md"
                loading={savingGrade}
                disabled={savingGrade}
                onClick={handleSaveEssayScore}
                startIcon={<Check size={16} weight="duotone" aria-hidden="true" />}
              >
                {savingGrade ? 'Menyimpan...' : 'Simpan Koreksi & Nilai Akhir'}
              </Button>
            </div>
          </div>
        </Panel>

        {notice && (
          <div className="toast-wrap">
            <div className="toast toast-info">{notice}</div>
          </div>
        )}

        <ConfirmModal
          {...confirmModal}
          onCancel={() => setConfirmModal((prev) => ({ ...prev, isOpen: false }))}
        />
      </div>
    );
  }

  const activeExamMeta = getExamMeta(selectedExam);
  const isProctorMode =
    String(user?.roleName || user?.role || user?.role_name || '').toUpperCase().includes('PROKTOR') ||
    String(user?.roleName || user?.role || user?.role_name || '').toUpperCase().includes('KOORDINATOR') ||
    String(user?.roleName || user?.role || user?.role_name || '').toUpperCase().includes('ADMIN') ||
    activeExamMeta.requiresProctor;

  return (
    <div className="page">
      {/* Page Header */}
      <PageHeader
        badge={queryChannelMeta ? queryChannelMeta.label : 'Pantau CBT'}
        tone={queryChannelMeta ? activeExamMeta.tone : 'primary'}
        metaBadges={[
          { label: 'Live Anti-Cheat', tone: 'danger' },
          ...(isProctorMode
            ? [{ label: 'Mode Proktor Aktif · Pengawasan, Buka Kunci PIN & Rekap Nilai Siswa', tone: 'warning' }]
            : []),
        ]}
        title={queryChannelMeta ? `Pantau & Rekap Nilai — ${queryChannelMeta.label}` : 'Live Proctoring & Rekap Nilai CBT'}
        keyword={queryChannelMeta ? queryChannelMeta.label : 'Live Proctoring'}
        subtitle="Audit aktivitas siswa secara real-time, buka kunci pengawas, koreksi esai, hitung ulang nilai, dan ekspor hasil per kanal ujian."
        actions={
          <div ref={examPickerRef} className="relative w-full md:w-auto">
            {(() => {
              const activeMeta = activeExamMeta;
              const filteredPickerExams = (exams || []).filter((ex) => {
                const m = getExamMeta(ex);
                if (examPickerCategory !== 'ALL' && m.cat !== examPickerCategory) return false;
                if (examPickerSearch.trim()) {
                  const q = examPickerSearch.trim().toLowerCase();
                  const hay = `${ex.title || ''} ${ex.subject || ''} ${m.target} ${m.badge} ${ex.token || ''}`.toLowerCase();
                  if (!hay.includes(q)) return false;
                }
                return true;
              });

              return (
                <>
                  <Tile
                    interactive
                    tone={activeMeta.tone}
                    onClick={() => setIsExamPickerOpen((prev) => !prev)}
                    className="w-full md:w-80"
                  >
                    <div className="flex items-center justify-between gap-2 w-full">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="actions">
                          <span className="section-heading">Sesi Ujian</span>
                          {selectedExam && (
                            <Badge tone={activeMeta.tone}>{activeMeta.badge}</Badge>
                          )}
                          {selectedExam && (
                            <span className="hint">• {activeMeta.target}</span>
                          )}
                        </div>
                        <div className="list-title truncate">
                          {selectedExam?.title || 'Pilih Sesi Ujian...'}
                        </div>
                      </div>
                      <CaretDown size={16} weight="duotone" className="shrink-0" aria-hidden="true" />
                    </div>
                  </Tile>

                  {isExamPickerOpen && (
                    <div className="portal-panel absolute right-0 mt-2 w-full sm:w-96 z-50 overflow-hidden">
                      {/* Search & Category Tabs */}
                      <div className="p-3 space-y-3">
                        <input
                          type="text"
                          value={examPickerSearch}
                          onChange={(e) => setExamPickerSearch(e.target.value)}
                          placeholder="Cari judul ujian, mapel, tingkat, atau token..."
                          className="input"
                        />
                        {!queryChannel && (
                          <div className="tabs">
                            {[
                              { key: 'ALL', label: 'Semua' },
                              { key: 'SEMESTER_UAS', label: 'ASAS' },
                              { key: 'SEMESTER_UTS', label: 'ASTS' },
                              { key: 'TKA', label: 'TKA' },
                              { key: 'REGULAR', label: 'Reguler' },
                            ].map((tab) => {
                              const cnt = tab.key === 'ALL'
                                ? exams.length
                                : exams.filter((e) => getExamMeta(e).cat === tab.key).length;
                              const active = examPickerCategory === tab.key;
                              return (
                                <button
                                  key={tab.key}
                                  type="button"
                                  onClick={() => setExamPickerCategory(tab.key)}
                                  className={`tab ${active ? 'is-active' : ''}`.trim()}
                                >
                                  <span>{tab.label}</span>
                                  <Badge tone={active ? 'primary' : 'info'}>{cnt}</Badge>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* Exam List */}
                      <div className="max-h-72 overflow-y-auto p-2 list">
                        {filteredPickerExams.length === 0 ? (
                          <Tile tone="info" className="text-center">
                            <p className="list-meta m-0">Tidak ada sesi ujian yang cocok.</p>
                          </Tile>
                        ) : (
                          filteredPickerExams.map((ex) => {
                            const m = getExamMeta(ex);
                            const isSelected = ex.id === selectedExamId;
                            return (
                              <Tile
                                key={ex.id}
                                interactive
                                tone={m.tone}
                                onClick={() => {
                                  setSelectedExamId(ex.id);
                                  setIsExamPickerOpen(false);
                                }}
                                className={isSelected ? 'ring-2 ring-[var(--primary)]' : ''}
                              >
                                <div className="flex items-start justify-between gap-2 w-full">
                                  <div className="min-w-0 flex-1 space-y-1">
                                    <div className="actions">
                                      <Badge tone={m.tone}>{m.badge}</Badge>
                                      <span className="list-meta truncate">{ex.subject || 'Mapel'}</span>
                                      <span className="hint">• {m.target}</span>
                                    </div>
                                    <div className="list-title truncate">{ex.title}</div>
                                  </div>
                                  <div className="actions shrink-0">
                                    {ex.status === 'ACTIVE' && (
                                      <Badge tone="success">Aktif</Badge>
                                    )}
                                    {isSelected && (
                                      <Badge tone="primary">
                                        <Check size={12} weight="duotone" aria-hidden="true" />
                                      </Badge>
                                    )}
                                  </div>
                                </div>
                              </Tile>
                            );
                          })
                        )}
                      </div>
                    </div>
                  )}
                </>
              );
            })()}
          </div>
        }
      />

      {/* 4-Channel Filter Strip (hanya tampil bila tidak terkunci pada ?channel=) */}
      {!queryChannel && (
        <Panel className="py-3">
          <div className="tabs">
            <span className="hint">Kanal Ujian:</span>
            <button
              type="button"
              onClick={() => handleSelectChannelStrip('ALL')}
              className={`tab ${examPickerCategory === 'ALL' ? 'is-active' : ''}`.trim()}
            >
              <span>Semua Kanal</span>
              <Badge tone="primary">{exams.length}</Badge>
            </button>
            {CBT_CHANNELS_LIST.map((ch) => {
              const isActive = examPickerCategory === ch.category;
              const cnt = exams.filter((e) => getExamMeta(e).cat === ch.category).length;
              return (
                <button
                  key={ch.key}
                  type="button"
                  onClick={() => handleSelectChannelStrip(ch.key)}
                  className={`tab ${isActive ? 'is-active' : ''}`.trim()}
                >
                  <span>{ch.label}</span>
                  {ch.requiresProctor && (
                    <Badge tone="warning">Proktor</Badge>
                  )}
                  <Badge tone={isActive ? 'primary' : 'info'}>{cnt}</Badge>
                </button>
              );
            })}
          </div>
        </Panel>
      )}

      {/* KPI Stats Cards */}
      <section className="stats-grid" aria-label="Ringkasan statistik pengawasan ujian">
        <StatCard
          label="Total Siswa Kelas"
          value={totalStudents}
          tone="info"
          loading={loading}
          icon={<UsersThree size={24} weight="duotone" aria-hidden="true" />}
          hint={`Kelas ${selectedExam?.className || '-'} (${notStartedCount} belum mulai)`}
        />

        <StatCard
          label="Sedang Mengerjakan"
          value={inProgressCount}
          tone="primary"
          loading={loading}
          icon={<Desktop size={24} weight="duotone" aria-hidden="true" />}
          hint="Aktif di layar ujian CBT (Live)"
        />

        <StatCard
          label="Layar Terkunci"
          value={lockedCount}
          tone="danger"
          loading={loading}
          icon={<Lock size={24} weight="duotone" aria-hidden="true" />}
          hint="Perlu buka kunci pengawas"
        />

        <StatCard
          label="Telah Selesai"
          value={submittedCount}
          tone="success"
          loading={loading}
          icon={<CheckCircle size={24} weight="duotone" aria-hidden="true" />}
          hint="Jawaban sudah dikirim"
        />

        <StatCard
          label="Total Pelanggaran"
          value={totalViolations}
          tone="warning"
          loading={loading}
          icon={<Warning size={24} weight="duotone" aria-hidden="true" />}
          hint={`${violatingList.length} siswa tercatat melanggar`}
        />
      </section>

      {/* Main Roster Table */}
      <Panel
        title="Daftar Peserta & Pengawasan Ujian"
        subtitle={`Toleransi: ${selectedExam?.maxViolations || 3}x Pelanggaran`}
        icon={<ShieldCheck size={20} weight="duotone" aria-hidden="true" />}
        badges={
          <>
            <Badge tone="success">Sinkron Otomatis (4s)</Badge>
            <Badge tone="primary">Token: {selectedExam?.token || '-'}</Badge>
          </>
        }
      >
        {/* Table Toolbar */}
        <div className="toolbar justify-between">
          <div className="toolbar">
            {availableClassFilters.length > 1 && (
              <select
                value={selectedClassFilter}
                onChange={(e) => setSelectedClassFilter(e.target.value)}
                className="select"
                aria-label="Saring Kelas"
                title="Saring peserta per rombel kelas yang sesuai ujian"
              >
                <option value="ALL">
                  Semua Kelas ({availableClassFilters.length} Rombel)
                </option>
                {availableClassFilters.map((cls) => (
                  <option key={cls} value={cls}>
                    Kelas {cls}
                  </option>
                ))}
              </select>
            )}

            <input
              type="search"
              placeholder="Cari nama atau NISN siswa..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="input"
            />
          </div>

          {selectedExamId && (
            <div className="actions">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={regrading}
                disabled={regrading || submittedCount === 0}
                onClick={handleRegradeAllScores}
                title="Hitung ulang nilai seluruh siswa yang sudah selesai berdasarkan kunci jawaban & bobot poin terbaru di server"
                startIcon={<ArrowsClockwise size={16} weight="duotone" aria-hidden="true" />}
              >
                {regrading ? 'Menghitung...' : 'Hitung Ulang Nilai'}
              </Button>
              <Button
                type="button"
                variant="danger"
                size="sm"
                disabled={classScopedRoster.filter((s) => s.status !== 'NOT_STARTED').length === 0}
                onClick={handleResetAllExamAnswers}
                title="Hapus seluruh sesi, jawaban, dan log pelanggaran siswa pada ujian/kelas yang dipilih agar mulai dari 0"
                startIcon={<Trash size={16} weight="duotone" aria-hidden="true" />}
              >
                {selectedClassFilter !== 'ALL'
                  ? `Reset Jawaban ${selectedClassFilter}`
                  : 'Reset Semua Jawaban'}
              </Button>
            </div>
          )}
        </div>

        {/* Filter Quick Tabs */}
        <div className="tabs">
          {[
            { id: 'ALL', label: 'Semua Peserta', count: totalStudents },
            { id: 'VIOLATION', label: 'Melanggar', count: violatingList.length, highlight: violatingList.length > 0 },
            { id: 'LOCKED', label: 'Layar Terkunci', count: lockedCount, danger: lockedCount > 0 },
            { id: 'IN_PROGRESS', label: 'Sedang Ujian', count: inProgressCount },
            { id: 'SUBMITTED', label: 'Selesai', count: submittedCount },
            { id: 'NOT_STARTED', label: 'Belum Bergabung', count: notStartedCount },
          ].map((tab) => {
            const isActive = activeFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveFilter(tab.id)}
                className={`tab ${isActive ? 'is-active' : ''}`.trim()}
              >
                <span>{tab.label}</span>
                <Badge
                  tone={
                    tab.danger
                      ? 'danger'
                      : tab.highlight
                      ? 'warning'
                      : isActive
                      ? 'primary'
                      : 'info'
                  }
                >
                  {tab.count}
                </Badge>
              </button>
            );
          })}
        </div>

        {/* MOBILE & TABLET VIEW (< lg): Responsive Student Tiles */}
        <div className="lg:hidden list">
          {loading ? (
            <Tile tone="info" className="text-center">
              <div className="actions justify-center py-4">
                <span className="spinner" aria-hidden="true" />
                <span className="hint">Memuat data sinkronisasi kelas...</span>
              </div>
            </Tile>
          ) : filteredRoster.length === 0 ? (
            <Tile tone="primary" className="text-center">
              <p className="list-meta m-0">Tidak ada siswa yang sesuai dengan filter ini.</p>
            </Tile>
          ) : (
            filteredRoster.map((s) => {
              const isLocked = s.status === 'LOCKED';
              const isSubmitted = s.status === 'SUBMITTED';
              const isNotStarted = s.status === 'NOT_STARTED';
              const violations = s.violations || [];
              const actualViolations = violations.filter((v) => isActualCheatingViolation(v.type));
              const lastViolation = actualViolations.length > 0
                ? actualViolations[actualViolations.length - 1]
                : (violations.length > 0 ? violations[violations.length - 1] : null);
              const realViolCount = actualViolations.length > 0
                ? actualViolations.length
                : (violations.length === 0 ? Number(s.violationsCount || 0) : 0);

              const rowTone = isLocked
                ? 'danger'
                : isSubmitted
                ? 'success'
                : isNotStarted
                ? 'info'
                : 'primary';

              return (
                <Tile
                  key={s.sessionId || s.studentId}
                  tone={rowTone}
                  className="space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <Badge tone={rowTone} className="shrink-0">
                        {s.studentName.charAt(0)}
                      </Badge>
                      <div className="min-w-0">
                        <div className="list-title truncate">
                          {s.studentName}
                        </div>
                        <div className="list-meta">
                          Kelas {s.className || selectedExam?.className || '-'} • NISN: {s.nisn || '-'}
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0">
                      {isLocked ? (
                        <Badge tone="danger">
                          <Lock size={12} weight="duotone" aria-hidden="true" />
                          <span>TERKUNCI</span>
                        </Badge>
                      ) : isSubmitted ? (
                        <Badge tone="success">
                          <span>SELESAI {s.score !== null && s.score !== undefined ? `(${s.score})` : ''}</span>
                        </Badge>
                      ) : isNotStarted ? (
                        <Badge tone="info">Belum Mulai</Badge>
                      ) : (
                        <Badge tone="info">MENGERJAKAN</Badge>
                      )}
                    </div>
                  </div>

                  {/* Violation info row */}
                  <div className="kv-panel flex-row items-center justify-between gap-2 flex-wrap">
                    <Badge
                      tone={
                        realViolCount >= (selectedExam?.maxViolations || 3)
                          ? 'danger'
                          : realViolCount > 0
                          ? 'warning'
                          : 'success'
                      }
                      className="shrink-0"
                    >
                      Pelanggaran: {realViolCount}x
                    </Badge>
                    {lastViolation ? (
                      <span className="list-meta truncate">
                        {formatViolationTypeLabel(lastViolation.type)} ({new Date(lastViolation.timestamp).toLocaleTimeString('id-ID')} WIB)
                      </span>
                    ) : (
                      <span className="hint">Tidak ada pelanggaran</span>
                    )}
                  </div>

                  {/* Actions row */}
                  {(s.status !== 'NOT_STARTED' || violations.length > 0 || isLocked) && (
                    <div className="actions">
                      {s.status !== 'NOT_STARTED' && (
                        <>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => handleOpenStudentAnswers(s)}
                            startIcon={<PencilSimple size={14} weight="duotone" aria-hidden="true" />}
                          >
                            Periksa Jawaban
                          </Button>
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() => handleDeleteStudentAnswers(s)}
                            title="Hapus jawaban & reset sesi ujian siswa ini"
                            startIcon={<Trash size={14} weight="duotone" aria-hidden="true" />}
                          >
                            Hapus
                          </Button>
                        </>
                      )}
                      {violations.length > 0 && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setActiveStudentAudit(s)}
                        >
                          Riwayat ({violations.length})
                        </Button>
                      )}
                      {isLocked && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => handleUnlockStudent(s)}
                          startIcon={<LockOpen size={14} weight="duotone" aria-hidden="true" />}
                        >
                          Buka Kunci
                        </Button>
                      )}
                    </div>
                  )}
                </Tile>
              );
            })
          )}
        </div>

        {/* DESKTOP VIEW (>= lg): Table Content */}
        <div className="hidden lg:block overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--bg)]">
          <table className="table">
            <thead>
              <tr>
                <th>Nama Siswa</th>
                <th>Kelas</th>
                <th>Status Sesi</th>
                <th className="text-center">Pelanggaran</th>
                <th>Log Pelanggaran Terakhir</th>
                <th className="text-right">Aksi Pengawas</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center">
                    <div className="actions justify-center">
                      <span className="spinner" aria-hidden="true" />
                      <span className="hint">Memuat data sinkronisasi kelas...</span>
                    </div>
                  </td>
                </tr>
              ) : filteredRoster.length === 0 ? (
                <tr>
                  <td colSpan={6}>
                    <Tile tone="primary" className="text-center">
                      <p className="list-meta m-0">Tidak ada siswa yang sesuai dengan filter ini.</p>
                    </Tile>
                  </td>
                </tr>
              ) : (
                filteredRoster.map((s) => {
                  const isLocked = s.status === 'LOCKED';
                  const isSubmitted = s.status === 'SUBMITTED';
                  const isNotStarted = s.status === 'NOT_STARTED';
                  const violations = s.violations || [];
                  const actualViolations = violations.filter((v) => isActualCheatingViolation(v.type));
                  const lastViolation = actualViolations.length > 0
                    ? actualViolations[actualViolations.length - 1]
                    : (violations.length > 0 ? violations[violations.length - 1] : null);
                  const realViolCount = actualViolations.length > 0
                    ? actualViolations.length
                    : (violations.length === 0 ? Number(s.violationsCount || 0) : 0);

                  const avatarTone = isLocked
                    ? 'danger'
                    : isSubmitted
                    ? 'success'
                    : isNotStarted
                    ? 'info'
                    : 'primary';

                  return (
                    <tr
                      key={s.sessionId || s.studentId}
                      className="is-hover"
                    >
                      <td>
                        <div className="flex items-center gap-3">
                          <Badge tone={avatarTone} className="shrink-0">
                            {s.studentName.charAt(0)}
                          </Badge>
                          <div className="min-w-0">
                            <div className="list-title truncate max-w-52">
                              {s.studentName}
                            </div>
                            <div className="list-meta">
                              NISN: {s.nisn || '-'}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="whitespace-nowrap">
                        Kelas {s.className || selectedExam?.className || '-'}
                      </td>

                      <td className="whitespace-nowrap">
                        {isLocked ? (
                          <Badge tone="danger">
                            <Lock size={12} weight="duotone" aria-hidden="true" />
                            <span>LAYAR TERKUNCI</span>
                          </Badge>
                        ) : isSubmitted ? (
                          <Badge tone="success">
                            <span>SELESAI {s.score !== null && s.score !== undefined ? `(${s.score})` : ''}</span>
                          </Badge>
                        ) : isNotStarted ? (
                          <Badge tone="info">Belum Bergabung</Badge>
                        ) : (
                          <Badge tone="info">MENGERJAKAN</Badge>
                        )}
                      </td>

                      <td className="text-center">
                        <Badge
                          tone={
                            realViolCount >= (selectedExam?.maxViolations || 3)
                              ? 'danger'
                              : realViolCount > 0
                              ? 'warning'
                              : 'success'
                          }
                        >
                          {realViolCount}x
                        </Badge>
                      </td>

                      <td>
                        {lastViolation ? (
                          <div className="space-y-1">
                            <div className="actions">
                              <Badge tone="danger">
                                {formatViolationTypeLabel(lastViolation.type)}
                              </Badge>
                              <span className="hint">
                                {new Date(lastViolation.timestamp).toLocaleTimeString('id-ID')} WIB
                              </span>
                            </div>
                            <p className="list-meta line-clamp-1 max-w-64 m-0" title={formatViolationDesc(lastViolation.description, lastViolation.type)}>
                              {formatViolationDesc(lastViolation.description, lastViolation.type)}
                            </p>
                          </div>
                        ) : (
                          <span className="hint">- Bersih -</span>
                        )}
                      </td>

                      <td className="text-right whitespace-nowrap">
                        <div className="actions justify-end">
                          {s.status !== 'NOT_STARTED' && (
                            <>
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => handleOpenStudentAnswers(s)}
                                title="Periksa dan koreksi lembar jawaban siswa"
                                startIcon={<PencilSimple size={14} weight="duotone" aria-hidden="true" />}
                              >
                                Periksa Jawaban
                              </Button>
                              <Button
                                variant="danger"
                                size="sm"
                                onClick={() => handleDeleteStudentAnswers(s)}
                                title="Hapus seluruh jawaban & reset sesi siswa agar dapat ujian ulang"
                                startIcon={<Trash size={14} weight="duotone" aria-hidden="true" />}
                              >
                                Hapus
                              </Button>
                            </>
                          )}

                          {violations.length > 0 && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setActiveStudentAudit(s)}
                            >
                              Riwayat ({violations.length})
                            </Button>
                          )}

                          {isLocked && (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => handleUnlockStudent(s)}
                              startIcon={<LockOpen size={14} weight="duotone" aria-hidden="true" />}
                            >
                              Buka Kunci
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Audit Detail Modal */}
      <Modal
        isOpen={Boolean(activeStudentAudit)}
        onClose={() => setActiveStudentAudit(null)}
        title="Riwayat Audit Aktivitas & Pelanggaran Layar"
        subtitle={
          activeStudentAudit
            ? `${activeStudentAudit.studentName} (Kelas ${activeStudentAudit.className || selectedExam?.className})`
            : ''
        }
        size="md"
      >
        <div className="space-y-4">
          {(() => {
            const rawViolations = activeStudentAudit?.violations || [];
            const actualViolations = rawViolations.filter((v) => isActualCheatingViolation(v.type));
            const totalActual = actualViolations.length > 0 ? actualViolations.length : (rawViolations.length === 0 ? Number(activeStudentAudit?.violationsCount || 0) : 0);
            let violIndexCounter = 0;

            return (
              <>
                <Tile
                  tone={totalActual > 0 ? 'danger' : 'success'}
                  className="flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="list-title">Total Pelanggaran Siswa:</div>
                    <p className="hint m-0">
                      (Membuka tab baru, muncul notifikasi/keluar aplikasi, keluar fullscreen)
                    </p>
                  </div>
                  <Badge tone={totalActual > 0 ? 'danger' : 'success'} className="shrink-0">
                    {totalActual} Kali Kejadian
                  </Badge>
                </Tile>

                <div className="list max-h-72 overflow-y-auto">
                  {rawViolations.length === 0 ? (
                    <Tile tone="info" className="text-center">
                      <p className="list-meta m-0">
                        Belum ada catatan aktivitas atau pelanggaran untuk siswa ini.
                      </p>
                    </Tile>
                  ) : (
                    rawViolations.map((v, i) => {
                      const isCheating = isActualCheatingViolation(v.type);
                      const isUnlock = v.type === 'SUPERVISOR_UNLOCK';

                      let badgeTone = 'warning';
                      let tagLabel = 'Catatan Sistem';

                      if (isCheating) {
                        violIndexCounter++;
                        badgeTone = 'danger';
                        tagLabel = `Pelanggaran #${violIndexCounter}`;
                      } else if (isUnlock) {
                        badgeTone = 'success';
                        tagLabel = 'Tindakan Pengawas';
                      } else {
                        badgeTone = 'warning';
                        tagLabel = 'Status Sistem';
                      }

                      return (
                        <Tile
                          key={i}
                          tone={badgeTone}
                          className="space-y-2"
                        >
                          <div className="flex items-center justify-between flex-wrap gap-2">
                            <Badge tone={badgeTone}>
                              {tagLabel}: {formatViolationTypeLabel(v.type)}
                            </Badge>
                            <span className="hint">
                              {new Date(v.timestamp).toLocaleTimeString('id-ID')} WIB
                            </span>
                          </div>
                          <p className="list-meta m-0">
                            {formatViolationDesc(v.description, v.type)}
                          </p>
                        </Tile>
                      );
                    })
                  )}
                </div>
              </>
            );
          })()}

          <div className="actions justify-end pt-2">
            {activeStudentAudit?.status === 'LOCKED' && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  handleUnlockStudent(activeStudentAudit);
                  setActiveStudentAudit(null);
                }}
                startIcon={<LockOpen size={14} weight="duotone" aria-hidden="true" />}
              >
                Buka Kunci Layar Siswa
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setActiveStudentAudit(null)}
            >
              Tutup
            </Button>
          </div>
        </div>
      </Modal>

      {notice && (
        <div className="toast-wrap">
          <div className="toast toast-info">{notice}</div>
        </div>
      )}

      {/* Confirmation Modal */}
      <ConfirmModal
        {...confirmModal}
        onCancel={() => setConfirmModal((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
}

export default function LiveProctoringMonitoringPage() {
  return (
    <Suspense
      fallback={
        <div className="page">
          <Panel>
            <Tile tone="info" className="text-center">
              <div className="actions justify-center py-4">
                <span className="spinner" aria-hidden="true" />
                <span className="hint">Memuat live proctoring CBT...</span>
              </div>
            </Tile>
          </Panel>
        </div>
      }
    >
      <LiveProctoringMonitoringContent />
    </Suspense>
  );
}
