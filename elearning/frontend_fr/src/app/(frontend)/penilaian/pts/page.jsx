'use client';

import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { gradeApi } from '@/lib/gradeApi';
import { attendanceApi } from '@/lib/attendanceApi';
import { tokenStorage } from '@/lib/common/tokenStorage';
import { deadlineApiAdapter } from '@/lib/features/deadlines/infrastructure/deadlineApiAdapter';
import Pagination from '@/components/Pagination';
import { exportToExcelXml } from '@/lib/excelExport';
import Modal from '@/components/Modal';
import ImportGradesModal from '@/components/ImportGradesModal';
import { getAcademicYearOptions, getSchoolAcademicPeriod } from '@/lib/academicPeriod';
import { elearningApi, normalizeClassCode, extractGradeLevelDigit } from '@/lib/elearningApi';
import {
  ArrowRight,
  ArrowsClockwise,
  Clock,
  ClockCounterClockwise,
  Crown,
  DownloadSimple,
  Exam,
  FileArrowUp,
  FileText,
  FloppyDisk,
  Funnel,
  GearSix,
  Lightning,
  Lock,
  LockOpen,
  SlidersHorizontal,
  Warning,
} from '@phosphor-icons/react';
import { Badge, Button, PageHeader, Panel, Tile } from '@/components/ui';
import { useRevealOnScroll } from '@/components/MotionPrimitives';

const PREDICATE_LABELS = {
  A: 'Sangat baik dalam',
  B: 'Baik dalam',
  C: 'Cukup dalam',
  D: 'Kurang dalam',
};

const INITIAL_PREDICATE_DESCRIPTIONS = {
  A: 'Sangat baik dalam memahami materi pembelajaran dan mampu menyelesaikannya secara mandiri.',
  B: 'Baik dalam memahami materi pembelajaran dan mampu menyelesaikannya dengan tepat.',
  C: 'Cukup dalam memahami materi pembelajaran, masih memerlukan latihan dan penguatan.',
  D: 'Kurang dalam memahami materi pembelajaran, perlu bimbingan dan pendampingan intensif.',
};

const getPredicate = (score) => {
  if (score === '' || score === null || score === undefined || Number.isNaN(Number(score))) return '-';
  if (Number(score) < 0) return '-';
  if (Number(score) >= 86) return 'A';
  if (Number(score) >= 76) return 'B';
  if (Number(score) >= 66) return 'C';
  return 'D';
};

export default function PenilaianPTSPage() {
  const [currentUser, setCurrentUser] = useState(null);
  const [subjects, setSubjects] = useState([]);
  const [classes, setClasses] = useState([]);
  const [subject, setSubject] = useState('');
  const [className, setClassName] = useState('');
  const [rows, setRows] = useState([]);
  const [saved, setSaved] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [search, setSearch] = useState('');
  const [showTemplateConfig, setShowTemplateConfig] = useState(false);
  const [predicateTemplates, setPredicateTemplates] = useState(INITIAL_PREDICATE_DESCRIPTIONS);
  const [quickTopic, setQuickTopic] = useState('');
  const [ptsDeadline, setPtsDeadline] = useState(null);

  // Filter Tahun Ajaran & Semester sinkron otomatis dengan Super Admin
  const [academicYear, setAcademicYear] = useState(() => getSchoolAcademicPeriod().year);
  const [semester, setSemester] = useState(() => getSchoolAcademicPeriod().semester);

  // Kunci Nilai & Audit Log States
  const [isLocked, setIsLocked] = useState(false);
  const [lockDetails, setLockDetails] = useState(null);
  const [showUnlockModal, setShowUnlockModal] = useState(false);
  const [unlockReason, setUnlockReason] = useState('');
  const [showLogsModal, setShowLogsModal] = useState(false);
  const [changeLogs, setChangeLogs] = useState([]);
  const [isLoadingLogs, setIsLoadingLogs] = useState(false);

  // Import Excel & Autosave Safeguard States
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [saveStatus, setSaveStatus] = useState('CLOUD_SAVED'); // 'CLOUD_SAVED' | 'LOCAL_DRAFT' | 'SAVING' | 'OFFLINE'
  const [lastSavedTime, setLastSavedTime] = useState(null);
  const [draftRecovery, setDraftRecovery] = useState(null);

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [isSyncingCbt, setIsSyncingCbt] = useState(false);

  const roleStr = String(currentUser?.role || currentUser?.roleName || '').toUpperCase();
  const isTeacherRole = roleStr === 'GURU' || roleStr.includes('TEACHER');
  const isKepalaSekolah = roleStr.includes('KEPALA');
  const { ref: tableRevealRef, visible: tableVisible } = useRevealOnScroll();

  // Load master courses & classes from backend filtered by logged-in teacher
  useEffect(() => {
    const period = getSchoolAcademicPeriod();
    if (period?.year) setAcademicYear(period.year);
    if (period?.semester) setSemester(period.semester);

    deadlineApiAdapter.getDeadlines().then((list) => {
      const dl = list.find((d) => d.type === 'PTS');
      if (dl) setPtsDeadline(dl);
    }).catch(() => {});

    const fetchMasterData = async () => {
      try {
        const user = tokenStorage.getUser();
        setCurrentUser(user);

        const [clsRes, crsRes] = await Promise.all([
          attendanceApi.getClasses(),
          attendanceApi.getCourses(),
        ]);

        let availableSubjects = [];
        if (crsRes.success && Array.isArray(crsRes.data) && crsRes.data.length > 0) {
          availableSubjects = crsRes.data.map((c) => ({ code: c.code, name: c.name }));
        }

        const roleUpper = String(user?.roleName || user?.role || user?.role_name || '').toUpperCase();
        const isTeacherRole = Boolean(user && (roleUpper === 'GURU' || roleUpper.includes('GURU') || roleUpper.includes('TEACHER')));

        if (clsRes.success && Array.isArray(clsRes.data)) {
          let teacherClasses = clsRes.data;
          // Filter ketat jika pengguna adalah GURU
          if (isTeacherRole) {
            const myName = (user.fullName || user.full_name || '').toLowerCase();
            const filtered = clsRes.data.filter((c) =>
              c.dosen_id === user.id ||
              c.teacher_id === user.id ||
              (myName && c.teacher_name && c.teacher_name.toLowerCase().includes(myName)) ||
              (user.nimNip && (c.dosen_id?.includes(user.nimNip) || c.teacher_nip?.includes(user.nimNip)))
            );
            // Jangan fallback ke semua kelas jika guru belum ditugaskan!
            teacherClasses = filtered;
          }

          const classNames = [...new Set(teacherClasses.map((c) => c.class_code || c.name || c.id).filter(Boolean))];
          setClasses(classNames);
          if (classNames.length > 0) {
            setClassName((prev) => (classNames.includes(prev) ? prev : classNames[0]));
          } else {
            setClassName('');
          }

          // Filter mapel yang diampu guru
          if (isTeacherRole) {
            const teacherCourseCodes = [...new Set(teacherClasses.map((c) => c.course_code || c.course_id).filter(Boolean))];
            const filteredSubjects = availableSubjects.filter((s) =>
              teacherCourseCodes.some((tc) => tc === s.code || tc === `crs-${s.code.toLowerCase()}`)
            );
            // Hanya mapel yang benar-benar ditugaskan admin!
            setSubjects(filteredSubjects);
            if (filteredSubjects.length > 0) {
              setSubject((prev) => (filteredSubjects.some((s) => s.code === prev) ? prev : filteredSubjects[0].code));
            } else {
              setSubject('');
            }
          } else {
            setSubjects(availableSubjects);
            if (availableSubjects.length > 0) {
              setSubject((prev) => (availableSubjects.some((s) => s.code === prev) ? prev : availableSubjects[0].code));
            }
          }
        }
      } catch (err) {
        console.warn('Gagal memuat master kelas/mapel dari server:', err);
      }
    };
    fetchMasterData();
  }, []);

  const formatDescription = useCallback((predicate) => {
    if (!predicate || predicate === '-') return '';
    const template = predicateTemplates[predicate] || INITIAL_PREDICATE_DESCRIPTIONS[predicate] || '';
    // Pastikan tidak ada prefix "A: ", "B: ", "C: ", "D: "
    return template.replace(/^[A-D]:\s*/i, '').trim();
  }, [predicateTemplates]);

  const handleApplyQuickTopic = () => {
    if (!quickTopic.trim()) return;
    const topic = quickTopic.trim();
    setPredicateTemplates({
      A: `Sangat baik dalam ${topic}`,
      B: `Baik dalam ${topic}`,
      C: `Cukup dalam ${topic}`,
      D: `Kurang dalam ${topic}`,
    });
  };

  const loadStudentsAndGrades = useCallback(async () => {
    setSaved(false);
    setSaveMessage('');
    if (!className || !subject) {
      setRows([]);
      setIsLocked(false);
      setLockDetails(null);
      return;
    }
    try {
      const [res, lockRes] = await Promise.all([
        gradeApi.getGrades({
          className,
          subjectCode: subject,
          assessmentType: 'PTS',
          academicYear,
          semester,
        }),
        gradeApi.getGradeLocks({
          className,
          subjectCode: subject,
          assessmentType: 'PTS',
          academicYear,
          semester,
        }),
      ]);

      if (lockRes?.success && lockRes.data && lockRes.data.is_locked) {
        setIsLocked(true);
        setLockDetails(lockRes.data);
      } else {
        setIsLocked(false);
        setLockDetails(null);
      }

      if (res.success && Array.isArray(res.data) && res.data.length > 0) {
        setRows(
          res.data.map((g) => {
            const hasScore = g.score !== undefined && g.score !== null && Number(g.score) >= 0;
            const pred = hasScore ? getPredicate(g.score) : '-';
            const defaultDesc = formatDescription(pred);
            const cleanDesc = g.description ? g.description.replace(/^[A-D]:\s*/i, '').trim() : '';
            return {
              id: g.student_id,
              person_id: g.person_id || null,
              nisn: g.nisn,
              name: g.student_name,
              className: g.class_name,
              score: hasScore ? String(g.score) : '',
              description: cleanDesc || defaultDesc,
            };
          })
        );
      } else {
        setRows([]);
      }
    } catch (err) {
      console.warn('Gagal memuat nilai dari server:', err);
      setRows([]);
    }
  }, [className, subject, academicYear, semester, formatDescription]);

  useEffect(() => {
    loadStudentsAndGrades();
  }, [loadStudentsAndGrades]);

  useEffect(() => {
    setCurrentPage(1);
  }, [className, subject, academicYear, semester, search]);

  const visibleRows = rows.filter(
    (row) =>
      !search || row.name.toLowerCase().includes(search.toLowerCase()) || row.nisn.includes(search)
  );

  const paginatedRows = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return visibleRows.slice(start, start + pageSize);
  }, [visibleRows, currentPage, pageSize]);

  const draftKey = `spenspra_draft_pts_${className}_${subject}_${academicYear.replace('/', '_')}_${semester}`;

  const saveDraftLocally = useCallback((currentRows) => {
    try {
      const dataToSave = {
        rows: currentRows,
        timestamp: new Date().toISOString(),
        count: currentRows.filter((r) => r.score !== '' && r.score !== null).length,
      };
      localStorage.setItem(draftKey, JSON.stringify(dataToSave));
      setSaveStatus('LOCAL_DRAFT');
      setLastSavedTime(new Date().toLocaleTimeString('id-ID'));
    } catch (err) {
      console.warn('Gagal menyimpan draf lokal:', err);
    }
  }, [draftKey]);

  // Cek apakah ada draf lokal tersimpan saat berganti kelas/mapel
  useEffect(() => {
    try {
      const rawDraft = localStorage.getItem(draftKey);
      if (rawDraft) {
        const parsed = JSON.parse(rawDraft);
        if (parsed.timestamp && parsed.count > 0 && Array.isArray(parsed.rows)) {
          const draftDate = new Date(parsed.timestamp);
          setDraftRecovery({
            time: draftDate.toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' }),
            count: parsed.count,
            rows: parsed.rows,
          });
        } else {
          setDraftRecovery(null);
        }
      } else {
        setDraftRecovery(null);
      }
    } catch {
      setDraftRecovery(null);
    }
  }, [draftKey]);

  // Peringatan sebelum meninggalkan halaman jika belum disimpan ke cloud
  useEffect(() => {
    const handleBeforeUnload = (e) => {
      if (saveStatus === 'LOCAL_DRAFT') {
        e.preventDefault();
        e.returnValue = 'Perubahan nilai Anda belum disimpan ke server e-Rapor. Yakin ingin keluar?';
        return e.returnValue;
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [saveStatus]);

  const handleRestoreDraft = () => {
    if (draftRecovery?.rows && Array.isArray(draftRecovery.rows)) {
      setRows(draftRecovery.rows);
      setSaveStatus('LOCAL_DRAFT');
      setDraftRecovery(null);
      setSaved(true);
      setSaveMessage('Draf lokal berhasil dipulihkan!');
    }
  };

  const handleDiscardDraft = () => {
    try {
      localStorage.removeItem(draftKey);
    } catch {}
    setDraftRecovery(null);
  };

  const updateScore = (id, value) => {
    if (isLocked) return;
    const score = value === '' ? '' : Math.max(0, Math.min(100, Number(value)));
    const predicate = getPredicate(score);
    const autoDesc = formatDescription(predicate);
    setRows((current) => {
      const updated = current.map((row) =>
        row.id === id
          ? { ...row, score, description: autoDesc }
          : row
      );
      saveDraftLocally(updated);
      return updated;
    });
    setSaved(false);
  };

  const updateDescription = (id, description) => {
    if (isLocked) return;
    setRows((current) => {
      const updated = current.map((row) => (row.id === id ? { ...row, description } : row));
      saveDraftLocally(updated);
      return updated;
    });
    setSaved(false);
  };

  const applyTemplateToAllStudents = () => {
    if (isLocked) return;
    setRows((current) =>
      current.map((row) => {
        const predicate = getPredicate(row.score);
        return {
          ...row,
          description: formatDescription(predicate),
        };
      })
    );
    setSaved(false);
  };

  const handleToggleLock = async (targetLockState, reason = '') => {
    try {
      const currentUser = tokenStorage.getUser();
      const res = await gradeApi.setGradeLock({
        class_name: className,
        subject_code: subject,
        assessment_type: 'PTS',
        academic_year: academicYear,
        semester: semester,
        is_locked: targetLockState,
        locked_by_id: currentUser?.id,
        locked_by_name: currentUser?.fullName || 'Guru Pengampu',
        notes: reason || (targetLockState ? 'Finalisasi nilai oleh guru pengampu' : 'Buka kunci untuk revisi nilai'),
      });
      if (res.success) {
        setIsLocked(targetLockState);
        setLockDetails(res.data);
        setShowUnlockModal(false);
        setUnlockReason('');
        setSaveMessage(targetLockState ? 'Nilai berhasil difinalisasi & dikunci.' : 'Kunci nilai berhasil dibuka.');
        setSaved(true);
      }
    } catch (err) {
      console.error('Gagal mengubah status kunci nilai:', err);
    }
  };

  const handleOpenLogs = async () => {
    setShowLogsModal(true);
    setIsLoadingLogs(true);
    try {
      const res = await gradeApi.getGradeLogs({
        className,
        subjectCode: subject,
        assessmentType: 'PTS',
        academicYear,
        semester,
      });
      if (res.success && Array.isArray(res.data)) {
        setChangeLogs(res.data);
      } else {
        setChangeLogs([]);
      }
    } catch {
      setChangeLogs([]);
    } finally {
      setIsLoadingLogs(false);
    }
  };

  const handleDownloadTemplate = () => {
    const currentSubjectObj = subjects.find((item) => item.code === subject);
    const subjectName = currentSubjectObj ? currentSubjectObj.name : subject;
    const currentUser = tokenStorage.getUser();

    exportToExcelXml({
      filename: `Format_Nilai_PTS_${className}_${subject}_${academicYear.replace('/', '-')}_${semester}.xls`,
      sheetName: `Format PTS ${className}`,
      title: 'FORMAT PENGISIAN NILAI OFFLINE (UJIAN SUMATIF TENGAH SEMESTER)',
      subtitle: `SMP NEGERI 1 PRAMBON • TAHUN AJARAN ${academicYear} SEMESTER ${semester}`,
      metadata: [
        { label: 'Kelas / Rombel', value: `Kelas ${className}` },
        { label: 'Mata Pelajaran', value: `${subject} - ${subjectName}` },
        { label: 'Guru Pengampu', value: currentUser?.fullName || currentUser?.full_name || 'Guru Pengampu' },
        { label: 'Panduan', value: 'Isi kolom Nilai USTS dengan angka 0-100. Setelah selesai, impor kembali via sistem.' },
        { label: 'Tanggal Cetak Format', value: new Date().toLocaleDateString('id-ID', { dateStyle: 'full' }) },
      ],
      headers: ['No', 'NISN', 'Nama Siswa', 'Kelas', 'Nilai USTS (0-100)', 'Panduan Predikat', 'Deskripsi Capaian (Opsional)'],
      rows: rows.map((r, idx) => {
        const scoreVal = r.score !== '' && r.score !== null && !isNaN(Number(r.score)) ? Number(r.score) : '';
        return [
          idx + 1,
          r.nisn,
          r.name,
          `Kelas ${className}`,
          scoreVal,
          '>=86 A, >=76 B, >=66 C, <66 D',
          r.description || '',
        ];
      }),
    });
  };

  const handleSyncFromCBT = async () => {
    if (isLocked) {
      alert('Nilai untuk kelas ini telah dikunci/finalisasi.');
      return;
    }
    if (!className || !subject) {
      alert('Pilih kelas dan mata pelajaran terlebih dahulu.');
      return;
    }

    setIsSyncingCbt(true);
    try {
      const exams = await elearningApi.getExams();
      const cNorm = normalizeClassCode(className);
      const classGrade = extractGradeLevelDigit(className);
      const currentSubjectObj = subjects.find((item) => item.code === subject);
      const subjectName = (currentSubjectObj?.name || subject || '').toLowerCase();

      const normStr = (s) => String(s || '').toLowerCase().trim().replace(/[^a-z0-9]/g, '');
      const curSubCodeNorm = normStr(subject);
      const curSubNameNorm = normStr(subjectName);

      const matchingExams = (exams || []).filter((ex) => {
        const exSub = normStr(ex.subject);
        const exCode = normStr(ex.subjectCode);
        const matchSub =
          (exCode && curSubCodeNorm && exCode === curSubCodeNorm) ||
          (exSub && curSubNameNorm && (exSub.includes(curSubNameNorm) || curSubNameNorm.includes(exSub))) ||
          (exCode && curSubNameNorm && curSubNameNorm.includes(exCode)) ||
          (exSub && curSubCodeNorm && (exSub.includes(curSubCodeNorm) || curSubCodeNorm === exSub));

        if (!matchSub) return false;

        const exNorm = normalizeClassCode(ex.className);
        const isCoordinator = ex.examCategory === 'SEMESTER_UAS' || ex.isCoordinatorExam || Boolean(ex.targetGradeLevel);
        const exGrade = extractGradeLevelDigit(ex.targetGradeLevel || ex.className || ex.title || ex.rawDescription || '');

        if (exNorm && exNorm === cNorm) return true;
        if (Array.isArray(ex.targetClasses) && ex.targetClasses.length > 0) {
          if (ex.targetClasses.some((tc) => normalizeClassCode(tc) === cNorm)) return true;
        }
        if (isCoordinator && classGrade && exGrade && classGrade === exGrade) {
          return true;
        }
        if (ex.targetGradeLevel && classGrade && String(ex.targetGradeLevel) === classGrade) {
          return true;
        }
        return false;
      });

      if (matchingExams.length === 0) {
        alert(`Tidak ditemukan jadwal ujian CBT yang sesuai untuk Mapel "${currentSubjectObj?.name || subject}" di Kelas ${className}.`);
        setIsSyncingCbt(false);
        return;
      }

      const studentScoreMap = new Map();
      for (const ex of matchingExams) {
        const sessions = await elearningApi.getExamMonitorSessions(ex.id);
        (sessions || []).forEach((sess) => {
          const sId = String(sess.studentId || sess.student_id || sess.id || '');
          const sNisn = String(sess.nisn || '');
          const sName = String(sess.studentName || sess.student_name || '').toLowerCase().trim();
          const score = typeof sess.score === 'number' ? sess.score : (sess.score !== undefined && sess.score !== null ? Number(sess.score) : null);

          if (score !== null && !isNaN(score)) {
            if (sId) studentScoreMap.set(sId, score);
            if (sNisn && sNisn !== '-') studentScoreMap.set(sNisn, score);
            if (sName) studentScoreMap.set(sName, score);
          }
        });

        if (typeof window !== 'undefined') {
          for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k && k.startsWith(`exam_session_${ex.id}_`)) {
              try {
                const sess = JSON.parse(localStorage.getItem(k));
                if (sess && sess.score !== null && sess.score !== undefined) {
                  const sId = String(sess.studentId || sess.student_id || '');
                  const score = Number(sess.score);
                  if (sId && !isNaN(score)) {
                    studentScoreMap.set(sId, score);
                  }
                }
              } catch {}
            }
          }
        }
      }

      let pulledCount = 0;
      setRows((prev) => {
        const updated = prev.map((r) => {
          const sId = String(r.id || '');
          const sNisn = String(r.nisn || '');
          const sName = String(r.name || '').toLowerCase().trim();

          const score =
            studentScoreMap.get(sId) ??
            (sNisn && sNisn !== '-' ? studentScoreMap.get(sNisn) : undefined) ??
            studentScoreMap.get(sName);

          if (score !== undefined && score !== null && !isNaN(score)) {
            pulledCount++;
            const finalScore = Math.min(100, Math.max(0, score));
            const pred = getPredicate(finalScore);
            const desc = formatDescription(pred);
            return {
              ...r,
              score: finalScore,
              description: r.description || desc,
            };
          }
          return r;
        });
        saveDraftLocally(updated);
        return updated;
      });

      if (pulledCount > 0) {
        setSaveStatus('LOCAL_DRAFT');
        setSaved(true);
        setSaveMessage(`Berhasil menarik ${pulledCount} nilai siswa dari CBT (${matchingExams.map((e) => e.title).join(', ')}). Klik "Simpan Nilai USTS" untuk menyimpan ke server.`);
      } else {
        alert(`Ditemukan ${matchingExams.length} ujian CBT, namun belum ada nilai siswa dari Kelas ${className} yang tersimpan.`);
      }
    } catch (err) {
      console.error('Gagal sinkron CBT:', err);
      alert('Terjadi kesalahan saat menyinkronkan CBT: ' + err.message);
    } finally {
      setIsSyncingCbt(false);
    }
  };

  const handleApplyImportedGrades = (updates) => {
    if (isLocked) {
      alert('Nilai untuk kelas ini telah dikunci/finalisasi.');
      return;
    }
    setRows((prev) => {
      const updated = prev.map((row) => {
        const match = updates.find((u) => u.studentId === row.id || (u.nisn && u.nisn === row.nisn));
        if (match && match.score !== null) {
          const score = match.score;
          const pred = getPredicate(score);
          const autoDesc = formatDescription(pred);
          return {
            ...row,
            score,
            description: match.description?.trim() || autoDesc,
          };
        }
        return row;
      });
      saveDraftLocally(updated);
      return updated;
    });
    setSaveStatus('LOCAL_DRAFT');
    setSaved(true);
    setSaveMessage(`Berhasil mengimpor nilai untuk ${updates.length} siswa. Data diamankan di draf lokal. Klik "Simpan Nilai USTS" untuk menyinkronkan ke database.`);
  };

  const handleSaveGrades = async () => {
    if (isLocked) {
      alert('Nilai untuk kelas dan mata pelajaran ini telah dikunci/finalisasi. Silakan ajukan pembukaan kunci terlebih dahulu.');
      return;
    }
    setIsSaving(true);
    setSaved(false);
    setSaveMessage('');

    const currentUser = tokenStorage.getUser();
    const currentSubjectObj = subjects.find((item) => item.code === subject);
    const subjectName = currentSubjectObj ? currentSubjectObj.name : subject;

    const payload = {
      class_name: className,
      subject_code: subject,
      subject_name: subjectName,
      assessment_type: 'PTS',
      academic_year: academicYear,
      semester: semester,
      teacher_id: currentUser?.id || '',
      teacher_name: currentUser?.fullName || currentUser?.full_name || 'Guru Pengampu',
      grades: rows.map((r) => {
        const hasScore = r.score !== '' && r.score !== null && !isNaN(Number(r.score)) && Number(r.score) >= 0;
        const numScore = hasScore ? Math.min(100, Math.max(0, Number(r.score))) : null;
        const pred = hasScore ? getPredicate(numScore) : '-';
        return {
          student_id: r.id,
          person_id: r.person_id,
          nisn: r.nisn,
          student_name: r.name,
          score: numScore,
          description: r.description || (pred !== '-' ? formatDescription(pred) : ''),
        };
      }),
    };

    if (payload.grades.length === 0) {
      setIsSaving(false);
      setSaveMessage('Belum ada siswa di kelas ini.');
      setSaved(true);
      return;
    }

    try {
      const res = await gradeApi.saveBulkGrades(payload);
      if (res.success) {
        setSaveStatus('CLOUD_SAVED');
        setLastSavedTime(new Date().toLocaleTimeString('id-ID'));
        try { localStorage.removeItem(draftKey); } catch {}
        setSaveMessage(`Berhasil menyimpan ${res.data?.saved || payload.grades.length} nilai siswa ke database e-Rapor.`);
      } else {
        setSaveStatus('LOCAL_DRAFT');
        setSaveMessage(`Tersimpan lokal (${payload.grades.length} siswa). Server respons: ${res.error?.message || 'OK'}`);
      }
    } catch {
      setSaveStatus('OFFLINE');
      setSaveMessage(`Tersimpan lokal (${payload.grades.length} siswa). Server offline.`);
    } finally {
      setIsSaving(false);
      setSaved(true);
    }
  };

  return (
    <div className="page">
      <PageHeader
        className="reveal-hero"
        category="akademik"
        badge="Penilaian e-Rapor"
        metaBadges={[
          { label: 'Ujian Sumatif Tengah Semester (USTS / PTS)', tone: 'primary' },
          { label: `${academicYear} • ${semester}`, tone: 'info' },
        ]}
        title="Input Nilai USTS"
        keyword="USTS"
        subtitle="Input nilai Ujian Sumatif Tengah Semester (USTS) berdasarkan mata pelajaran yang diampu guru. Predikat dan deskripsi capaian kompetensi dibuat otomatis dari perolehan nilai."
        actions={
          <>
            {saveStatus === 'LOCAL_DRAFT' && (
              <Badge tone="warning">
                Draf Lokal{lastSavedTime ? ` • ${lastSavedTime}` : ''}
              </Badge>
            )}
            {saveStatus === 'OFFLINE' && (
              <Badge tone="danger">Offline (Draf Lokal)</Badge>
            )}
            {saveStatus === 'CLOUD_SAVED' && lastSavedTime && (
              <Badge tone="success">Tersimpan • {lastSavedTime}</Badge>
            )}
          </>
        }
      />

      {/* Banner Tenggat Pengisian Nilai PTS */}
      {ptsDeadline && (
        <div
          className={`alert ${ptsDeadline.is_open ? 'alert-info tone-info' : 'alert-danger tone-danger'} justify-between items-center flex-wrap`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="tile__icon" aria-hidden="true">
              <Clock size={20} weight="duotone" />
            </span>
            <div className="min-w-0">
              <div className="actions">
                <span className="list-title">{ptsDeadline.title}</span>
                <Badge tone={ptsDeadline.is_open ? 'success' : 'danger'}>
                  {ptsDeadline.is_open ? 'Terbuka' : 'Ditutup'}
                </Badge>
              </div>
              <p className="list-meta m-0 mt-1">
                Batas Pengisian:{' '}
                <strong>
                  {ptsDeadline.deadline_at
                    ? new Date(ptsDeadline.deadline_at).toLocaleString('id-ID', {
                        dateStyle: 'full',
                        timeStyle: 'short',
                      }) + ' WIB'
                    : 'Belum diatur'}
                </strong>
                {ptsDeadline.announcement && ` • ${ptsDeadline.announcement}`}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Banner Pemulihan Draf Tersimpan Lokal (Autosave Safeguard) */}
      {draftRecovery && (
        <div className="alert alert-info tone-info justify-between items-center flex-wrap">
          <div className="flex items-center gap-3 min-w-0">
            <span className="tile__icon" aria-hidden="true">
              <FloppyDisk size={20} weight="duotone" />
            </span>
            <div className="min-w-0">
              <div className="list-title">
                Ditemukan Draf Nilai Tersimpan Otomatis ({draftRecovery.time})
              </div>
              <p className="list-meta m-0 mt-1">
                Terdapat <strong>{draftRecovery.count} nilai siswa</strong> yang belum tersinkronisasi ke server dari sesi sebelumnya. Ingin memulihkan data tersebut?
              </p>
            </div>
          </div>
          <div className="actions">
            <Button variant="ghost" size="sm" onClick={handleDiscardDraft}>
              Abaikan Draf
            </Button>
            <Button variant="secondary" size="sm" onClick={handleRestoreDraft}>
              Pulihkan Draf Sekarang
            </Button>
          </div>
        </div>
      )}

      {/* Banner Status Penguncian Nilai & Mode Kepala Sekolah */}
      {isLocked ? (
        <div className="alert alert-warning tone-warning justify-between items-center flex-wrap">
          <div className="flex items-center gap-3 min-w-0">
            <span className="tile__icon" aria-hidden="true">
              <Lock size={20} weight="duotone" />
            </span>
            <div className="min-w-0">
              <div className="actions">
                <Badge tone="warning">Nilai Terkunci / Final</Badge>
                <span className="list-title">
                  Kelas {className} — {subject} ({academicYear} {semester})
                </span>
              </div>
              <p className="list-meta m-0 mt-1">
                Nilai telah difinalisasi oleh <strong>{lockDetails?.locked_by_name || 'Guru'}</strong>
                {lockDetails?.locked_at && ` pada ${new Date(lockDetails.locked_at).toLocaleString('id-ID')}`}.
                Pengubahan nilai dinonaktifkan untuk menjaga integritas data.
              </p>
            </div>
          </div>
          {!isKepalaSekolah && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setShowUnlockModal(true)}
              startIcon={<LockOpen size={16} weight="duotone" aria-hidden="true" />}
            >
              Buka Kunci Nilai
            </Button>
          )}
        </div>
      ) : isKepalaSekolah ? (
        <div className="alert alert-info tone-info justify-between items-center flex-wrap">
          <div className="flex items-center gap-3 min-w-0">
            <span className="tile__icon" aria-hidden="true">
              <Crown size={20} weight="duotone" />
            </span>
            <div className="min-w-0">
              <div className="list-title">Mode Supervisi &amp; Pemantauan Kepala Sekolah (Hanya Lihat)</div>
              <p className="list-meta m-0 mt-1">
                Kepala Sekolah memiliki wewenang untuk meninjau dan memonitor nilai siswa seluruh kelas. Penginputan nilai hanya dapat dilakukan oleh Guru Mata Pelajaran pengampu.
              </p>
            </div>
          </div>
          <Badge tone="info">Hak Akses: Read-Only</Badge>
        </div>
      ) : (
        <div className="alert alert-success tone-success justify-between items-center flex-wrap">
          <div className="actions">
            <Badge tone="success">Mode Draft / Terbuka</Badge>
            <span>Guru masih dapat menginput dan mengubah nilai siswa.</span>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => handleToggleLock(true)}
            startIcon={<Lock size={16} weight="duotone" aria-hidden="true" />}
          >
            Finalisasi &amp; Kunci Nilai
          </Button>
        </div>
      )}

      {/* Banner Peringatan Guru Belum Ada Penugasan Mengajar */}
      {currentUser && (currentUser.role === 'GURU' || currentUser.roleName === 'GURU') && (classes.length === 0 || subjects.length === 0) && (
        <div className="alert alert-warning tone-warning">
          <span className="tile__icon" aria-hidden="true">
            <Warning size={20} weight="duotone" />
          </span>
          <div className="min-w-0">
            <div className="list-title">Belum Ada Penugasan Mata Pelajaran &amp; Kelas</div>
            <p className="list-meta m-0 mt-1">
              Akun Anda belum memiliki mata pelajaran atau rombel yang diatur pada jadwal e-Rapor untuk Tahun Ajaran <strong>{academicYear} ({semester})</strong>.
              Sistem tidak akan memasukkan data kelas atau mapel secara sembarangan. Silakan hubungi Administrator e-Rapor sekolah untuk mengatur penugasan mengampu di menu <em>Pengampu Mata Pelajaran</em>.
            </p>
          </div>
        </div>
      )}

      {/* Toolbar Filter & Aksi Tambahan */}
      <Panel
        title="Filter & Alat Penilaian"
        subtitle="Pilih tahun ajaran, semester, mata pelajaran, dan rombongan belajar."
        icon={<Funnel size={20} weight="duotone" aria-hidden="true" />}
      >
        <div className="form">
          <div className="field">
            <div className="flex items-center justify-between gap-2">
              <label className="label" htmlFor="pts-academic-year">Tahun Ajaran</label>
              {currentUser && (currentUser.role === 'GURU' || currentUser.roleName === 'GURU') && (
                <Badge tone="info">Terkunci Super Admin</Badge>
              )}
            </div>
            <select
              id="pts-academic-year"
              value={academicYear}
              disabled={Boolean(currentUser && (currentUser.role === 'GURU' || currentUser.roleName === 'GURU'))}
              onChange={(e) => setAcademicYear(e.target.value)}
              className="select"
            >
              {getAcademicYearOptions(academicYear).map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <div className="flex items-center justify-between gap-2">
              <label className="label" htmlFor="pts-semester">Semester</label>
              {currentUser && (currentUser.role === 'GURU' || currentUser.roleName === 'GURU') && (
                <Badge tone="info">Terkunci Super Admin</Badge>
              )}
            </div>
            <select
              id="pts-semester"
              value={semester}
              disabled={Boolean(currentUser && (currentUser.role === 'GURU' || currentUser.roleName === 'GURU'))}
              onChange={(e) => setSemester(e.target.value)}
              className="select"
            >
              <option value="GANJIL">Ganjil</option>
              <option value="GENAP">Genap</option>
            </select>
          </div>

          <div className="field">
            <label className="label" htmlFor="pts-subject">Mata Pelajaran</label>
            <select
              id="pts-subject"
              value={subject}
              onChange={(event) => setSubject(event.target.value)}
              className="select"
            >
              {subjects.length === 0 ? (
                <option value="">— Belum Ada Mapel Diampu —</option>
              ) : (
                subjects.map((item) => (
                  <option key={item.code} value={item.code}>
                    {item.code} — {item.name}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="field">
            <label className="label" htmlFor="pts-class">Rombel</label>
            <select
              id="pts-class"
              value={className}
              onChange={(event) => setClassName(event.target.value)}
              className="select"
            >
              {classes.length === 0 ? (
                <option value="">— Belum Ada Kelas —</option>
              ) : (
                classes.map((item) => (
                  <option key={item} value={item}>
                    Kelas {item}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="field">
            <label className="label" htmlFor="pts-search">Cari Siswa</label>
            <input
              id="pts-search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari NISN atau nama..."
              className="input"
            />
          </div>
        </div>

        {/* Bar Tombol Cepat: CBT, Excel, Import, Log, Template */}
        <div className="toolbar justify-between pt-2 border-t border-[var(--border)]">
          <div className="actions">
            {!isKepalaSekolah && (
              <Button
                variant="secondary"
                size="sm"
                loading={isSyncingCbt}
                onClick={handleSyncFromCBT}
                disabled={isSyncingCbt || isLocked || !className || !subject}
                title="Tarik nilai dari e-Ujian CBT untuk rombel ini"
                startIcon={<Lightning size={16} weight="duotone" aria-hidden="true" />}
              >
                {isSyncingCbt ? 'Menyinkronkan...' : 'Tarik Nilai dari CBT'}
              </Button>
            )}

            <Button
              variant="secondary"
              size="sm"
              onClick={handleDownloadTemplate}
              title="Unduh format spreadsheet untuk penilaian offline di rumah"
              startIcon={<DownloadSimple size={16} weight="duotone" aria-hidden="true" />}
            >
              Unduh Template Penilaian (.xls)
            </Button>

            {!isKepalaSekolah && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setIsImportModalOpen(true)}
                title="Impor nilai dari berkas Excel atau salin-tempel"
                startIcon={<FileArrowUp size={16} weight="duotone" aria-hidden="true" />}
              >
                Impor Nilai Excel
              </Button>
            )}

            <Button
              variant="secondary"
              size="sm"
              onClick={handleOpenLogs}
              startIcon={<ClockCounterClockwise size={16} weight="duotone" aria-hidden="true" />}
            >
              Log Perubahan Nilai
            </Button>
          </div>

          {!isKepalaSekolah && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowTemplateConfig(!showTemplateConfig)}
              startIcon={<GearSix size={16} weight="duotone" aria-hidden="true" />}
            >
              {showTemplateConfig ? 'Tutup Pengaturan' : 'Template Deskripsi'}
            </Button>
          )}
        </div>
      </Panel>

      {/* Panel Pengaturan Template Deskripsi Capaian */}
      {showTemplateConfig && (
        <Panel
          title={`Pengaturan Default Deskripsi Capaian — Kelas ${className} (${subjects.find((s) => s.code === subject)?.name || subject})`}
          subtitle='Format deskripsi rapor langsung berupa uraian capaian kompetensi siswa (tanpa label kode predikat seperti "C:").'
          icon={<SlidersHorizontal size={20} weight="duotone" aria-hidden="true" />}
        >
          {/* Quick Generator dari Materi Pokok / TP */}
          <Tile category="akademik" className="flex flex-wrap items-center gap-2">
            <label className="label shrink-0" htmlFor="pts-quick-topic">Materi Pokok / TP:</label>
            <input
              id="pts-quick-topic"
              type="text"
              value={quickTopic}
              onChange={(e) => setQuickTopic(e.target.value)}
              placeholder="Contoh: memahami makna ghibah, tabayun dan ruksah di kehidupan sehari-hari"
              className="input flex-1 min-w-[240px]"
            />
            <Button
              variant="tone"
              tone="primary"
              size="sm"
              onClick={handleApplyQuickTopic}
            >
              Isi ke 4 Predikat
            </Button>
          </Tile>

          <div className="form">
            <Tile tone="success" className="field">
              <label className="label flex items-center gap-2" htmlFor="pts-tpl-a">
                <Badge tone="success">Predikat A (86–100)</Badge>
                <span>Deskripsi Sangat Baik:</span>
              </label>
              <textarea
                id="pts-tpl-a"
                rows={2}
                value={predicateTemplates.A}
                onChange={(e) => setPredicateTemplates((prev) => ({ ...prev, A: e.target.value }))}
                className="textarea"
              />
            </Tile>

            <Tile tone="info" className="field">
              <label className="label flex items-center gap-2" htmlFor="pts-tpl-b">
                <Badge tone="info">Predikat B (76–85)</Badge>
                <span>Deskripsi Baik:</span>
              </label>
              <textarea
                id="pts-tpl-b"
                rows={2}
                value={predicateTemplates.B}
                onChange={(e) => setPredicateTemplates((prev) => ({ ...prev, B: e.target.value }))}
                className="textarea"
              />
            </Tile>

            <Tile tone="warning" className="field">
              <label className="label flex items-center gap-2" htmlFor="pts-tpl-c">
                <Badge tone="warning">Predikat C (66–75)</Badge>
                <span>Deskripsi Cukup:</span>
              </label>
              <textarea
                id="pts-tpl-c"
                rows={2}
                value={predicateTemplates.C}
                onChange={(e) => setPredicateTemplates((prev) => ({ ...prev, C: e.target.value }))}
                className="textarea"
              />
            </Tile>

            <Tile tone="danger" className="field">
              <label className="label flex items-center gap-2" htmlFor="pts-tpl-d">
                <Badge tone="danger">Predikat D (0–65)</Badge>
                <span>Deskripsi Kurang:</span>
              </label>
              <textarea
                id="pts-tpl-d"
                rows={2}
                value={predicateTemplates.D}
                onChange={(e) => setPredicateTemplates((prev) => ({ ...prev, D: e.target.value }))}
                className="textarea"
              />
            </Tile>
          </div>

          <div className="actions justify-end">
            <Button
              variant="secondary"
              size="sm"
              disabled={isLocked}
              onClick={applyTemplateToAllStudents}
              startIcon={<ArrowsClockwise size={16} weight="duotone" aria-hidden="true" />}
            >
              Terapkan ke Semua Siswa Kelas {className}
            </Button>
          </div>
        </Panel>
      )}

      {isTeacherRole && (classes.length === 0 || subjects.length === 0 || !className || !subject) ? (
        <Panel className="text-center py-8">
          <Tile tone="warning" className="max-w-lg mx-auto space-y-3 text-center">
            <span className="tile__icon mx-auto" aria-hidden="true">
              <Warning size={22} weight="duotone" />
            </span>
            <h3 className="card-title m-0">
              Belum Ditentukan Mata Pelajaran &amp; Kelas Pengampu
            </h3>
            <p className="hint max-w-lg mx-auto m-0">
              Akun Anda belum memiliki mata pelajaran atau rombongan belajar pengampu aktif pada Tahun Ajaran <strong>{academicYear} ({semester})</strong>.
              Anda tidak dapat menginputkan nilai siswa sebelum Administrator e-Rapor menetapkan penugasan mata pelajaran pengampu Anda di menu <em>Pengampu Mata Pelajaran</em>.
            </p>
          </Tile>
        </Panel>
      ) : (
        <div ref={tableRevealRef} className={`reveal ${tableVisible ? 'is-visible' : ''}`.trim()}>
          <Panel
            title={`Kelas ${className} • ${subjects.find((item) => item.code === subject)?.name || subject}`}
            subtitle={`${visibleRows.length} siswa terdata • Tahun ${academicYear} Semester ${semester}`}
            icon={<Exam size={20} weight="duotone" aria-hidden="true" />}
            action={
              isKepalaSekolah ? (
                <Badge tone="info">
                  <Crown size={14} weight="duotone" aria-hidden="true" />
                  <span>Mode Pantau Kepala Sekolah</span>
                </Badge>
              ) : (
                <Button
                  variant="primary"
                  loading={isSaving}
                  disabled={isSaving || isLocked}
                  onClick={handleSaveGrades}
                  startIcon={
                    isLocked ? (
                      <Lock size={16} weight="duotone" aria-hidden="true" />
                    ) : (
                      <FloppyDisk size={16} weight="duotone" aria-hidden="true" />
                    )
                  }
                >
                  {isLocked ? 'Nilai Terkunci (Final)' : isSaving ? 'Menyimpan...' : 'Simpan Nilai USTS'}
                </Button>
              )
            }
          >
            {saved && (
              <div className="alert alert-success">
                {saveMessage || 'Nilai USTS berhasil disimpan.'}
              </div>
            )}

            <div className="table-wrap">
              <table className="table min-w-[820px]">
                <thead>
                  <tr>
                    <th className="w-12 text-center">No</th>
                    <th>NISN</th>
                    <th>Nama lengkap</th>
                    <th className="w-32">Nilai</th>
                    <th className="w-36">Predikat</th>
                    <th className="min-w-[340px]">Deskripsi capaian</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedRows.map((row, index) => {
                    const predicate = getPredicate(row.score);
                    const itemNo = (currentPage - 1) * pageSize + index + 1;
                    const predicateTone =
                      predicate === 'A'
                        ? 'success'
                        : predicate === 'B'
                        ? 'info'
                        : predicate === 'C'
                        ? 'warning'
                        : predicate === 'D'
                        ? 'danger'
                        : 'primary';

                    return (
                      <tr key={row.id} className="is-hover">
                        <td className="text-center">{itemNo}</td>
                        <td>{row.nisn}</td>
                        <td><strong>{row.name}</strong></td>
                        <td>
                          <input
                            type="number"
                            min="0"
                            max="100"
                            disabled={isLocked || isKepalaSekolah}
                            value={row.score}
                            onChange={(event) => updateScore(row.id, event.target.value)}
                            className="input w-20 text-center"
                            aria-label={`Nilai ${row.name}`}
                          />
                        </td>
                        <td>
                          <div className="flex flex-col items-start gap-1">
                            <Badge tone={predicateTone}>{predicate}</Badge>
                            {predicate !== '-' && (
                              <span className="hint">{PREDICATE_LABELS[predicate]}</span>
                            )}
                          </div>
                        </td>
                        <td>
                          <textarea
                            value={row.description}
                            disabled={isLocked || isKepalaSekolah}
                            onChange={(event) => updateDescription(row.id, event.target.value)}
                            rows={2}
                            placeholder="Deskripsi capaian kompetensi..."
                            className="textarea"
                            aria-label={`Deskripsi ${row.name}`}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {visibleRows.length === 0 && (
              <div className="empty">Siswa tidak ditemukan pada rombel ini.</div>
            )}

            {/* Paginasi Data Siswa */}
            <Pagination
              currentPage={currentPage}
              totalItems={visibleRows.length}
              pageSize={pageSize}
              onPageChange={setCurrentPage}
              onPageSizeChange={(newSize) => {
                setPageSize(newSize);
                setCurrentPage(1);
              }}
              pageSizeOptions={[10, 20, 32]}
              itemLabel="siswa"
            />
          </Panel>
        </div>
      )}

      <p className="hint m-0">Rentang predikat: A (86–100), B (76–85), C (66–75), D (0–65).</p>

      {/* Modal Buka Kunci Nilai */}
      {showUnlockModal && (
        <Modal
          isOpen={showUnlockModal}
          onClose={() => setShowUnlockModal(false)}
          title="Buka Kunci Nilai untuk Revisi"
          footerActions={
            <>
              <Button variant="secondary" onClick={() => setShowUnlockModal(false)}>
                Batal
              </Button>
              <Button variant="primary" onClick={() => handleToggleLock(false, unlockReason)}>
                Konfirmasi Buka Kunci
              </Button>
            </>
          }
        >
          <div className="space-y-4">
            <p className="m-0">
              Anda akan membuka status penguncian nilai <strong>Kelas {className} — {subject} ({academicYear} {semester})</strong>.
              Setiap perubahan nilai yang dilakukan setelah pembukaan kunci akan tercatat otomatis di <strong>Audit Trail (Log Perubahan)</strong>.
            </p>
            <div className="field">
              <label className="label" htmlFor="pts-unlock-reason">
                Alasan / Catatan Pembukaan Kunci:
              </label>
              <textarea
                id="pts-unlock-reason"
                rows={3}
                value={unlockReason}
                onChange={(e) => setUnlockReason(e.target.value)}
                placeholder="Contoh: Koreksi nilai tugas siswa setelah remidi atau perbaikan teknis"
                className="textarea"
              />
            </div>
          </div>
        </Modal>
      )}

      {/* Modal Riwayat Log Perubahan Nilai */}
      {showLogsModal && (
        <Modal
          isOpen={showLogsModal}
          onClose={() => setShowLogsModal(false)}
          title={`Riwayat Log Perubahan Nilai • Kelas ${className} (${subject})`}
          size="lg"
          footerActions={
            <Button variant="secondary" onClick={() => setShowLogsModal(false)}>
              Tutup
            </Button>
          }
        >
          <div className="space-y-3">
            {isLoadingLogs ? (
              <div className="kv-panel flex-row items-center justify-center gap-2 py-8">
                <span className="spinner" aria-hidden="true" />
                <span>Memuat log perubahan...</span>
              </div>
            ) : changeLogs.length === 0 ? (
              <Tile category="akademik" className="text-center space-y-2 py-6">
                <span className="tile__icon mx-auto" aria-hidden="true">
                  <FileText size={22} weight="duotone" />
                </span>
                <p className="m-0">Belum ada riwayat perubahan nilai yang tercatat untuk rombel dan mapel ini.</p>
              </Tile>
            ) : (
              <div className="list">
                {changeLogs.map((log) => (
                  <Tile key={log.id} category="data" className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="list-title">{log.student_name}</span>
                      <span className="list-meta">{new Date(log.created_at).toLocaleString('id-ID')}</span>
                    </div>
                    <div className="actions">
                      <Badge tone="primary">{log.old_score !== null ? log.old_score : '-'}</Badge>
                      <ArrowRight size={14} weight="bold" aria-hidden="true" />
                      <Badge tone="info">{log.new_score !== null ? log.new_score : '-'}</Badge>
                      <span className="list-meta">
                        Diubah oleh: <strong>{log.changed_by_name || 'Guru'}</strong>
                      </span>
                    </div>
                    {log.reason && (
                      <div className="kv-panel">
                        <span className="hint">&quot;{log.reason}&quot;</span>
                      </div>
                    )}
                  </Tile>
                ))}
              </div>
            )}
          </div>
        </Modal>
      )}

      {/* Modal Impor Nilai Excel */}
      {isImportModalOpen && (
        <ImportGradesModal
          isOpen={isImportModalOpen}
          onClose={() => setIsImportModalOpen(false)}
          currentRows={rows}
          className={className}
          subjectName={subjects.find((item) => item.code === subject)?.name || subject}
          subjectCode={subject}
          onApplyGrades={handleApplyImportedGrades}
        />
      )}
    </div>
  );
}
