'use client';

import React, { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import { gradeApi } from '@/lib/gradeApi';
import { attendanceApi } from '@/lib/attendanceApi';
import { tokenStorage } from '@/lib/common/tokenStorage';
import { deadlineApiAdapter } from '@/lib/features/deadlines/infrastructure/deadlineApiAdapter';
import Pagination from '@/components/Pagination';
import { exportToExcelXml } from '@/lib/excelExport';
import Modal from '@/components/Modal';
import ImportGradesModal from '@/components/ImportGradesModal';
import { getSchoolAcademicPeriod, syncSchoolAcademicPeriod } from '@/lib/academicPeriod';
import { Badge, Button, PageHeader, Panel, Tile } from '@/components/ui';
import {
  ArrowRight,
  CalendarBlank,
  CheckCircle,
  ClipboardText,
  ClockCounterClockwise,
  FileArrowDown,
  FloppyDisk,
  Funnel,
  Info,
  Lock,
  LockOpen,
  SlidersHorizontal,
  UploadSimple,
  Users,
  Warning,
  WarningCircle,
} from '@phosphor-icons/react';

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
  const [teacherAssignments, setTeacherAssignments] = useState([]);
  const [allClassAllocations, setAllClassAllocations] = useState([]);
  const [subject, setSubject] = useState('');
  const [className, setClassName] = useState('');
  const [rows, setRows] = useState([]);
  const [saved, setSaved] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [search, setSearch] = useState('');
  const [showTemplateConfig, setShowTemplateConfig] = useState(true);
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
  const [revisiReason, setRevisiReason] = useState('');

  // Import Excel & Autosave Safeguard States
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [saveStatus, setSaveStatus] = useState('CLOUD_SAVED'); // 'CLOUD_SAVED' | 'LOCAL_DRAFT' | 'SAVING' | 'OFFLINE'
  const [lastSavedTime, setLastSavedTime] = useState(null);
  const [draftRecovery, setDraftRecovery] = useState(null);

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const roleStr = String(currentUser?.role || currentUser?.roleName || '').toUpperCase();
  const isTeacherRole = roleStr === 'GURU' || roleStr.includes('TEACHER');
  const isKepalaSekolah = roleStr.includes('KEPALA');

  // Load master courses & classes from backend filtered by logged-in teacher
  useEffect(() => {
    syncSchoolAcademicPeriod().then((period) => {
      if (period?.year) setAcademicYear(period.year);
      if (period?.semester) setSemester(period.semester);
    });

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
          setAllClassAllocations(clsRes.data);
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

          setTeacherAssignments(teacherClasses);

          const classNames = [...new Set(teacherClasses.map((c) => c.class_code || c.name || c.id).filter(Boolean))];
          setClasses(classNames);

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

  // Filter rombel/kelas secara dinamis sesuai mata pelajaran yang dipilih
  const classesForSubject = useMemo(() => {
    if (!subject) return [];
    const sourceList = isTeacherRole ? teacherAssignments : (allClassAllocations.length ? allClassAllocations : teacherAssignments);
    if (sourceList && sourceList.length > 0) {
      const target = subject.toLowerCase().trim();
      const matched = sourceList.filter((tc) => {
        const cCode = String(tc.course_code || tc.course_id || '').toLowerCase().trim();
        const cName = String(tc.course_name || '').toLowerCase().trim();
        return (
          cCode === target ||
          cCode === `crs-${target}` ||
          (cCode && cCode.includes(target)) ||
          (cName && cName.includes(target))
        );
      });
      const result = [...new Set(matched.map((c) => c.class_code || c.name || c.id).filter(Boolean))].sort();
      if (result.length > 0) return result;
    }
    return isTeacherRole ? [] : classes;
  }, [subject, isTeacherRole, classes, teacherAssignments, allClassAllocations]);

  // Otomatis pilih kelas pertama yang valid untuk mata pelajaran yang aktif
  useEffect(() => {
    if (classesForSubject.length > 0) {
      if (!className || !classesForSubject.includes(className)) {
        setClassName(classesForSubject[0]);
      }
    } else {
      setClassName('');
    }
  }, [classesForSubject, className]);

  const getTopicStorageKey = useCallback((cls, sbj, yr, sm) => {
    return `spenspra_pts_topic_${cls || ''}_${sbj || ''}_${String(yr || '').replace('/', '_')}_${sm || ''}`;
  }, []);

  // Simpan template di ref agar formatDescription stabil (tidak memicu reload data berulang)
  const predicateTemplatesRef = useRef(predicateTemplates);
  useEffect(() => {
    predicateTemplatesRef.current = predicateTemplates;
  }, [predicateTemplates]);

  const formatDescription = useCallback((predicate, customTemplates = null) => {
    if (!predicate || predicate === '-') return '';
    const activeTemplates = customTemplates || predicateTemplatesRef.current;
    const template = activeTemplates[predicate] || INITIAL_PREDICATE_DESCRIPTIONS[predicate] || '';
    // Pastikan tidak ada prefix "A: ", "B: ", "C: ", "D: "
    return template.replace(/^[A-D]:\s*/i, '').trim();
  }, []);

  // Bersihkan timer penyimpanan lokal saat unmount
  useEffect(() => {
    return () => {
      if (localDraftTimerRef.current) {
        clearTimeout(localDraftTimerRef.current);
      }
    };
  }, []);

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

      // 1. Pulihkan materi pokok / TP dari localStorage akun guru
      const topicKey = getTopicStorageKey(className, subject, academicYear, semester);
      let loadedTopic = '';
      try {
        loadedTopic = localStorage.getItem(topicKey) || '';
      } catch {}

      // 2. Jika di localStorage kosong (misal baru login di perangkat baru), ekstrak dari deskripsi nilai siswa di database
      if (!loadedTopic && res.success && Array.isArray(res.data) && res.data.length > 0) {
        for (const g of res.data) {
          if (g.description) {
            const m = g.description.match(/^(?:Sangat baik dalam|Baik dalam|Cukup dalam|Kurang dalam)\s+(.+)$/i);
            if (m && m[1]) {
              const candidate = m[1].trim();
              if (!candidate.startsWith('memahami materi pembelajaran')) {
                loadedTopic = candidate;
                try { localStorage.setItem(topicKey, loadedTopic); } catch {}
                break;
              }
            }
          }
        }
      }

      setQuickTopic(loadedTopic);
      const tTrim = loadedTopic.trim();
      const effectiveTemplates = {
        A: tTrim ? `Sangat baik dalam ${tTrim}` : INITIAL_PREDICATE_DESCRIPTIONS.A,
        B: tTrim ? `Baik dalam ${tTrim}` : INITIAL_PREDICATE_DESCRIPTIONS.B,
        C: tTrim ? `Cukup dalam ${tTrim}` : INITIAL_PREDICATE_DESCRIPTIONS.C,
        D: tTrim ? `Kurang dalam ${tTrim}` : INITIAL_PREDICATE_DESCRIPTIONS.D,
      };
      setPredicateTemplates(effectiveTemplates);

      if (res.success && Array.isArray(res.data) && res.data.length > 0) {
        let loadedRows = res.data.map((g) => {
          const hasScore = g.score !== undefined && g.score !== null && Number(g.score) >= 0;
          const pred = hasScore ? getPredicate(g.score) : '-';
          const defaultDesc = pred !== '-' ? (effectiveTemplates[pred] || formatDescription(pred, effectiveTemplates)) : '';
          const cleanDesc = g.description ? g.description.replace(/^[A-D]:\s*/i, '').trim() : '';
          return {
            id: g.student_id,
            person_id: g.person_id || null,
            nisn: String(g.nisn || '').trim().replace(/^(?:siswa|student|nisn)[_\-\s]+/i, '') || '-',
            name: g.student_name,
            className: g.class_name,
            score: hasScore ? String(g.score) : '',
            description: cleanDesc || defaultDesc,
          };
        });

        // 3. Pulihkan otomatis draf dari cache browser (nilai/deskripsi yang belum disimpan ke database)
        const currentDraftKey = `spenspra_draft_pts_${className}_${subject}_${String(academicYear).replace('/', '_')}_${semester}`;
        let restoredDraft = null;
        try {
          const rawDraft = localStorage.getItem(currentDraftKey);
          if (rawDraft) {
            const parsed = JSON.parse(rawDraft);
            if (Array.isArray(parsed.rows) && parsed.rows.length > 0) {
              const draftMap = new Map(parsed.rows.map((r) => [r.id, r]));
              loadedRows = loadedRows.map((row) => {
                const d = draftMap.get(row.id);
                return d ? { ...row, score: d.score ?? '', description: d.description ?? '' } : row;
              });
              restoredDraft = {
                time: parsed.timestamp
                  ? new Date(parsed.timestamp).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' })
                  : '-',
                count: parsed.count ?? 0,
              };
            }
          }
        } catch {}

        setRows(loadedRows);
        setDraftRecovery(restoredDraft);
        setSaveStatus(restoredDraft ? 'LOCAL_DRAFT' : 'CLOUD_SAVED');
      } else {
        setRows([]);
        setDraftRecovery(null);
      }
    } catch (err) {
      console.warn('Gagal memuat nilai dari server:', err);
      setRows([]);
    }
  }, [className, subject, academicYear, semester, formatDescription, getTopicStorageKey]);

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

  const localDraftTimerRef = useRef(null);

  const saveDraftLocally = useCallback((currentRows) => {
    if (localDraftTimerRef.current) {
      clearTimeout(localDraftTimerRef.current);
    }
    localDraftTimerRef.current = setTimeout(() => {
      try {
        const dataToSave = {
          rows: currentRows,
          timestamp: new Date().toISOString(),
          count: currentRows.filter((r) => r.score !== '' && r.score !== null).length,
        };
        localStorage.setItem(draftKey, JSON.stringify(dataToSave));
        setSaveStatus('LOCAL_DRAFT');
        setLastSavedTime(new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }));
      } catch (err) {
        console.warn('Gagal menyimpan draf lokal ke cache browser:', err);
      }
    }, 300);
  }, [draftKey]);

  // Catatan: draf lokal dipulihkan otomatis di loadStudentsAndGrades

  // Peringatan sebelum meninggalkan halaman jika belum disimpan ke server e-Rapor
  useEffect(() => {
    const handleBeforeUnload = (e) => {
      if (saveStatus === 'LOCAL_DRAFT') {
        e.preventDefault();
        e.returnValue = 'Perubahan nilai Anda tersimpan di cache lokal namun belum disimpan ke database e-Rapor. Yakin ingin keluar?';
        return e.returnValue;
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [saveStatus]);

  const handleDiscardDraft = () => {
    if (!confirm('Buang draf yang belum disimpan dan muat ulang nilai dari database?')) return;
    if (localDraftTimerRef.current) {
      clearTimeout(localDraftTimerRef.current);
      localDraftTimerRef.current = null;
    }
    try {
      localStorage.removeItem(draftKey);
    } catch {}
    setDraftRecovery(null);
    loadStudentsAndGrades();
  };

  const handleTopicChange = (e) => {
    const val = e.target.value;
    setQuickTopic(val);

    // Simpan permanen ke localStorage setiap pergantian isian materi pokok / TP
    if (className && subject) {
      const topicKey = getTopicStorageKey(className, subject, academicYear, semester);
      try {
        localStorage.setItem(topicKey, val);
      } catch (err) {
        console.warn('Gagal menyimpan materi pokok ke localStorage:', err);
      }
    }

    const topicTrim = val.trim();
    const newTemplates = {
      A: topicTrim ? `Sangat baik dalam ${topicTrim}` : INITIAL_PREDICATE_DESCRIPTIONS.A,
      B: topicTrim ? `Baik dalam ${topicTrim}` : INITIAL_PREDICATE_DESCRIPTIONS.B,
      C: topicTrim ? `Cukup dalam ${topicTrim}` : INITIAL_PREDICATE_DESCRIPTIONS.C,
      D: topicTrim ? `Kurang dalam ${topicTrim}` : INITIAL_PREDICATE_DESCRIPTIONS.D,
    };
    setPredicateTemplates(newTemplates);

    // Otomatis terapkan ke semua siswa yang sudah memiliki nilai & simpan ke cache lokal
    setRows((current) => {
      const updated = current.map((row) => {
        const pred = getPredicate(row.score);
        if (pred && pred !== '-') {
          return {
            ...row,
            description: newTemplates[pred],
          };
        }
        return row;
      });
      saveDraftLocally(updated);
      return updated;
    });
  };

  const updateScore = (id, value) => {
    if (isLocked || isKepalaSekolah) return;
    let cleanVal = value;
    if (cleanVal !== '') {
      const num = Number(cleanVal);
      if (!isNaN(num)) {
        if (num > 100) cleanVal = '100';
        else if (num < 0) cleanVal = '0';
        else cleanVal = String(num);
      }
    }
    const predicate = getPredicate(cleanVal);
    const autoDesc = cleanVal === '' ? '' : formatDescription(predicate);
    setRows((current) => {
      const updated = current.map((row) =>
        row.id === id
          ? { ...row, score: cleanVal, description: autoDesc }
          : row
      );
      saveDraftLocally(updated);
      return updated;
    });
    setSaved(false);
  };

  const updateDescription = (id, description) => {
    if (isLocked || isKepalaSekolah) return;
    setRows((current) => {
      const updated = current.map((row) => (row.id === id ? { ...row, description } : row));
      saveDraftLocally(updated);
      return updated;
    });
    setSaved(false);
  };

  const applyTemplateToAllStudents = () => {
    if (isLocked || isKepalaSekolah) return;

    // Simpan materi pokok / TP ke cache browser
    if (className && subject) {
      try {
        localStorage.setItem(getTopicStorageKey(className, subject, academicYear, semester), quickTopic);
      } catch {}
    }

    const updated = rows.map((row) => {
      const predicate = getPredicate(row.score);
      return {
        ...row,
        description: formatDescription(predicate),
      };
    });
    setRows(updated);
    saveDraftLocally(updated);
    setSaved(false);

    const filled = updated.filter((r) => r.score !== '' && r.score !== null).length;
    alert(
      `Deskripsi berhasil disimpan untuk ${filled} siswa kelas ${className}.\n\n` +
      'Klik tombol "Simpan Nilai USTS" agar nilai & deskripsi tersimpan ke database e-Rapor.'
    );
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
    } catch (err) {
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
    if (localDraftTimerRef.current) {
      clearTimeout(localDraftTimerRef.current);
      localDraftTimerRef.current = null;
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
        let desc = r.description;
        if (!desc && pred !== '-') {
          desc = formatDescription(pred);
        }
        return {
          student_id: r.id,
          person_id: r.person_id,
          nisn: r.nisn,
          student_name: r.name,
          score: numScore,
          description: hasScore && numScore >= 0 ? (desc || '') : '',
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
        const timeStr = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        setSaveStatus('CLOUD_SAVED');
        setLastSavedTime(timeStr);
        try { localStorage.removeItem(draftKey); } catch {}
        setSaveMessage(`Berhasil menyimpan ${res.data?.saved || payload.grades.length} nilai siswa ke database e-Rapor.`);
      } else {
        setSaveStatus('LOCAL_DRAFT');
        setSaveMessage(`Tersimpan lokal (${payload.grades.length} siswa). Server respons: ${res.error?.message || 'OK'}`);
      }
    } catch (err) {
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
        category="akademik"
        badge="Ujian Sumatif Tengah Semester"
        metaBadges={[
          { label: `T.A ${academicYear} · ${semester === 'GANJIL' ? 'Ganjil' : 'Genap'}`, category: 'data' },
        ]}
        title="Input Nilai USTS"
        keyword="USTS"
        subtitle="Input nilai Ujian Sumatif Tengah Semester (USTS) berdasarkan mata pelajaran yang diampu guru. Predikat dan deskripsi capaian kompetensi dibuat otomatis dari perolehan nilai."
      />

      {/* Banner Tenggat Pengisian Nilai PTS */}
      {ptsDeadline && (
        <div className={`alert ${ptsDeadline.is_open ? 'alert-info' : 'alert-danger'} justify-between items-center`}>
          <CalendarBlank size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1 flex-1 min-w-0">
            <div className="actions">
              <span className="list-title">{ptsDeadline.title}</span>
              {!ptsDeadline.is_open && <Badge category="danger">Ditutup</Badge>}
            </div>
            <p className="hint">
              Batas Pengisian:{' '}
              <strong>
                {ptsDeadline.deadline_at
                  ? new Date(ptsDeadline.deadline_at).toLocaleString('id-ID', {
                      dateStyle: 'full',
                      timeStyle: 'short',
                    }) + ' WIB'
                  : 'Belum diatur'}
              </strong>
              {ptsDeadline.announcement && ` · ${ptsDeadline.announcement}`}
            </p>
          </div>
        </div>
      )}

      {/* Banner Informasi Draf Tersimpan Lokal Otomatis Dimuat */}
      {draftRecovery && (
        <div className="alert alert-info flex-wrap justify-between items-center gap-3">
          <Info size={20} weight="duotone" className="shrink-0" aria-hidden="true" />
          <div className="space-y-1 flex-1 min-w-0">
            <p className="list-title">
              Draf Nilai Lokal Berhasil Dimuat Otomatis ({draftRecovery.time})
            </p>
            <p className="hint">
              Terdapat <strong>{draftRecovery.count} nilai siswa</strong> dari cache browser yang belum disimpan ke database server. Jangan lupa klik <strong>Simpan Nilai USTS</strong>.
            </p>
          </div>
          <div className="actions shrink-0">
            <Button
              variant="secondary"
              size="sm"
              onClick={handleDiscardDraft}
            >
              Buang Draf &amp; Reset
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setDraftRecovery(null)}
            >
              Mengerti
            </Button>
          </div>
        </div>
      )}

      {/* Banner Status Penguncian Nilai & Mode Kepala Sekolah */}
      {isLocked ? (
        <div className="alert alert-warning flex-wrap justify-between items-center gap-3">
          <Lock size={20} weight="duotone" className="shrink-0" aria-hidden="true" />
          <div className="space-y-1 flex-1 min-w-0">
            <div className="actions">
              <Badge category="perhatian">Nilai Terkunci / Final</Badge>
              <span className="list-title">
                Kelas {className} — {subject} ({academicYear} {semester})
              </span>
            </div>
            <p className="hint">
              Nilai telah difinalisasi oleh <strong>{lockDetails?.locked_by_name || 'Guru'}</strong>
              {lockDetails?.locked_at && ` pada ${new Date(lockDetails.locked_at).toLocaleString('id-ID')}`}.
              Pengubahan nilai dinonaktifkan untuk menjaga integritas data.
            </p>
          </div>
          {!isKepalaSekolah && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setShowUnlockModal(true)}
              startIcon={<LockOpen size={16} weight="duotone" aria-hidden="true" />}
              className="shrink-0"
            >
              Buka Kunci Nilai
            </Button>
          )}
        </div>
      ) : isKepalaSekolah ? (
        <div className="alert alert-info flex-wrap justify-between items-center gap-3">
          <Info size={20} weight="duotone" className="shrink-0" aria-hidden="true" />
          <div className="space-y-1 flex-1 min-w-0">
            <p className="list-title">Mode Supervisi &amp; Pemantauan Kepala Sekolah (Hanya Lihat)</p>
            <p className="hint">
              Kepala Sekolah memiliki wewenang untuk meninjau dan memonitor nilai siswa seluruh kelas. Penginputan nilai hanya dapat dilakukan oleh Guru Mata Pelajaran pengampu.
            </p>
          </div>
          <Badge category="akademik" className="shrink-0">Hak Akses: Read-Only</Badge>
        </div>
      ) : (
        <div className="alert alert-success flex-wrap justify-between items-center gap-3">
          <CheckCircle size={20} weight="duotone" className="shrink-0" aria-hidden="true" />
          <span className="flex-1 min-w-0">
            Status Nilai: <strong>Mode Draft / Terbuka</strong>. Guru masih dapat menginput dan mengubah nilai siswa.
          </span>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => handleToggleLock(true)}
            startIcon={<Lock size={16} weight="duotone" aria-hidden="true" />}
            className="shrink-0"
          >
            Finalisasi &amp; Kunci Nilai
          </Button>
        </div>
      )}

      {/* Banner Peringatan Guru Belum Ada Penugasan Mengajar */}
      {currentUser && (currentUser.role === 'GURU' || currentUser.roleName === 'GURU') && (classes.length === 0 || subjects.length === 0) && (
        <div className="alert alert-warning items-start gap-3">
          <Warning size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <p className="list-title">Belum Ada Penugasan Mata Pelajaran &amp; Kelas</p>
            <p className="hint">
              Akun Anda belum memiliki mata pelajaran atau rombel yang diatur pada jadwal e-Rapor untuk Tahun Ajaran <strong>{academicYear} ({semester})</strong>.
              Sistem tidak akan memasukkan data kelas atau mapel secara sembarangan. Silakan hubungi Administrator e-Rapor sekolah untuk mengatur penugasan mengampu di menu <em>Pengampu Mata Pelajaran</em>.
            </p>
          </div>
        </div>
      )}

      {/* Toolbar Filter & Aksi Cepat */}
      <Panel
        title="Filter Rombel & Mata Pelajaran"
        icon={<Funnel size={20} weight="duotone" aria-hidden="true" />}
      >
        <div className="form">
          <div className="field">
            <span className="label">Tahun Ajaran &amp; Semester</span>
            <div className="kv-panel flex-row items-center gap-2 py-2">
              <Badge category="akademik">{academicYear}</Badge>
              <Badge category="data">{semester === 'GANJIL' ? 'Ganjil' : 'Genap'}</Badge>
            </div>
          </div>
          <div className="field">
            <label className="label">Mata Pelajaran</label>
            <select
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
            <label className="label">Rombel</label>
            <select
              value={className}
              onChange={(event) => setClassName(event.target.value)}
              className="select"
            >
              {classesForSubject.length === 0 ? (
                <option value="">— Belum Ada Kelas —</option>
              ) : (
                classesForSubject.map((item) => (
                  <option key={item} value={item}>
                    Kelas {item}
                  </option>
                ))
              )}
            </select>
          </div>
          <div className="field">
            <label className="label">Cari Siswa</label>
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari NISN atau nama..."
              className="input"
            />
          </div>
        </div>

        {/* Tombol Cepat: Excel, Import, Log, Template */}
        <div className="kv-panel">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="actions">
              <Button
                variant="secondary"
                size="sm"
                onClick={handleDownloadTemplate}
                startIcon={<FileArrowDown size={16} weight="duotone" aria-hidden="true" />}
                title="Unduh format spreadsheet untuk penilaian offline di rumah"
              >
                Unduh Template Penilaian (.xls)
              </Button>

              {!isKepalaSekolah && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setIsImportModalOpen(true)}
                  startIcon={<UploadSimple size={16} weight="duotone" aria-hidden="true" />}
                  title="Impor nilai dari berkas Excel atau salin-tempel"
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
                variant="secondary"
                size="sm"
                onClick={() => setShowTemplateConfig(!showTemplateConfig)}
                startIcon={<SlidersHorizontal size={16} weight="duotone" aria-hidden="true" />}
              >
                {showTemplateConfig ? 'Sembunyikan Pengaturan Deskripsi' : 'Buka Pengaturan Deskripsi'}
              </Button>
            )}
          </div>
        </div>
      </Panel>

      {/* Panel Pengaturan Template Deskripsi Capaian */}
      {showTemplateConfig && (
        <Panel
          title={`Pengaturan Default Deskripsi Capaian — Kelas ${className} (${subjects.find((s) => s.code === subject)?.name || subject})`}
          subtitle={
            <>
              Ketikkan ringkasan <strong>Materi Pokok / Tujuan Pembelajaran (TP)</strong> pada kotak di bawah. Uraian capaian otomatis dirangkai untuk semua predikat (A, B, C, D) dan tersimpan permanen di akun Anda.
            </>
          }
          icon={<SlidersHorizontal size={20} weight="duotone" aria-hidden="true" />}
          badges={<Badge category="berhasil">Tersimpan Otomatis</Badge>}
        >
          <div className="kv-panel space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="input-materi-tp" className="label">
                Materi Pokok / Tujuan Pembelajaran (TP):
              </label>
              <span className="hint">
                Ketik materi pokok di sini — otomatis diaplikasikan ke semua predikat
              </span>
            </div>
            <textarea
              id="input-materi-tp"
              rows={3}
              disabled={isLocked || isKepalaSekolah}
              value={quickTopic}
              onChange={handleTopicChange}
              placeholder="Contoh: memahami makna ghibah, tabayun dan ruksah di kehidupan sehari-hari serta mampu mempraktikkan sikap bijak bermedia sosial"
              className="textarea"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Tile category="berhasil" className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Badge category="berhasil" useToneVar>Predikat A (86–100) · Sangat Baik</Badge>
                <span className="hint">Otomatis Terisi</span>
              </div>
              <p className="list-meta">{predicateTemplates.A}</p>
            </Tile>

            <Tile category="akademik" className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Badge category="akademik" useToneVar>Predikat B (76–85) · Baik</Badge>
                <span className="hint">Otomatis Terisi</span>
              </div>
              <p className="list-meta">{predicateTemplates.B}</p>
            </Tile>

            <Tile category="perhatian" className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Badge category="perhatian" useToneVar>Predikat C (66–75) · Cukup</Badge>
                <span className="hint">Otomatis Terisi</span>
              </div>
              <p className="list-meta">{predicateTemplates.C}</p>
            </Tile>

            <Tile category="danger" className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Badge category="danger" useToneVar>Predikat D (0–65) · Kurang</Badge>
                <span className="hint">Otomatis Terisi</span>
              </div>
              <p className="list-meta">{predicateTemplates.D}</p>
            </Tile>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="hint">
              Deskripsi di atas otomatis digunakan saat nilai siswa diinput. Klik &quot;Simpan Deskripsi&quot; untuk menyimpan deskripsi ke seluruh siswa kelas {className}.
            </span>
            <Button
              id="btn-simpan-deskripsi"
              variant="secondary"
              disabled={isLocked || isKepalaSekolah}
              onClick={applyTemplateToAllStudents}
              startIcon={<FloppyDisk size={16} weight="duotone" aria-hidden="true" />}
              title="Simpan deskripsi ke seluruh siswa kelas"
            >
              Simpan Deskripsi
            </Button>
          </div>
        </Panel>
      )}

      {isTeacherRole && (classes.length === 0 || subjects.length === 0 || !className || !subject) ? (
        <Panel>
          <Tile category="perhatian" className="text-center flex flex-col items-center gap-3">
            <WarningCircle size={32} weight="duotone" aria-hidden="true" />
            <Badge category="perhatian" useToneVar>Penugasan Belum Diatur</Badge>
            <h3 className="card-title m-0">Belum Ditentukan Mata Pelajaran &amp; Kelas Pengampu</h3>
            <p className="hint max-w-lg mx-auto">
              Akun Anda belum memiliki mata pelajaran atau rombongan belajar pengampu aktif pada Tahun Ajaran <strong>{academicYear} ({semester})</strong>.
              Anda tidak dapat menginputkan nilai siswa sebelum Administrator e-Rapor menetapkan penugasan mata pelajaran pengampu Anda di menu <em>Pengampu Mata Pelajaran</em>.
            </p>
          </Tile>
        </Panel>
      ) : (
        <Panel
          title={`Kelas ${className} · ${subjects.find((item) => item.code === subject)?.name || ''}`}
          subtitle={`${visibleRows.length} siswa terdata · Tahun ${academicYear} Semester ${semester}`}
          icon={<ClipboardText size={20} weight="duotone" aria-hidden="true" />}
          badges={
            saveStatus === 'LOCAL_DRAFT' ? (
              <Badge category="perhatian">
                Draf tersimpan di cache{lastSavedTime ? ` (${lastSavedTime} WIB)` : ''}
              </Badge>
            ) : saveStatus === 'CLOUD_SAVED' && lastSavedTime ? (
              <Badge category="berhasil">
                Tersimpan di database ({lastSavedTime} WIB)
              </Badge>
            ) : null
          }
          action={
            isKepalaSekolah ? (
              <Badge category="akademik">Mode Pantau Kepala Sekolah</Badge>
            ) : (
              <Button
                variant="primary"
                disabled={isSaving || isLocked}
                loading={isSaving}
                onClick={handleSaveGrades}
                startIcon={<FloppyDisk size={16} weight="duotone" aria-hidden="true" />}
              >
                {isSaving ? 'Menyimpan...' : 'Simpan Nilai USTS'}
              </Button>
            )
          }
        >
          {saved && (
            <div className="alert alert-success">
              <CheckCircle size={20} weight="duotone" className="shrink-0" aria-hidden="true" />
              <span>{saveMessage || 'Nilai USTS berhasil disimpan.'}</span>
            </div>
          )}

          <div className="table-wrap">
            <table className="table min-w-[820px]">
              <thead>
                <tr>
                  <th className="w-12">No</th>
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
                  const predCategory =
                    predicate === 'A'
                      ? 'berhasil'
                      : predicate === 'B'
                      ? 'akademik'
                      : predicate === 'C'
                      ? 'perhatian'
                      : predicate === 'D'
                      ? 'danger'
                      : 'data';
                  return (
                    <tr key={row.id} className="is-hover">
                      <td>{itemNo}</td>
                      <td>
                        <span className="list-meta">{row.nisn}</span>
                      </td>
                      <td>
                        <span className="list-title">{row.name}</span>
                      </td>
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
                        <div className="space-y-1">
                          <Badge category={predCategory}>{predicate}</Badge>
                          {predicate !== '-' && (
                            <span className="hint block">{PREDICATE_LABELS[predicate]}</span>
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
            <Tile category="data" className="text-center flex flex-col items-center gap-2">
              <Users size={32} weight="duotone" aria-hidden="true" />
              <span className="list-meta">Siswa tidak ditemukan pada rombel ini.</span>
            </Tile>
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

          <p className="hint m-0">Rentang predikat: A (86–100), B (76–85), C (66–75), D (0–65).</p>
        </Panel>
      )}

      {/* Modal Buka Kunci Nilai */}
      {showUnlockModal && (
        <Modal
          isOpen={showUnlockModal}
          onClose={() => setShowUnlockModal(false)}
          title="Buka Kunci Nilai untuk Revisi"
        >
          <div className="space-y-4">
            <p className="hint">
              Anda akan membuka status penguncian nilai <strong>Kelas {className} — {subject} ({academicYear} {semester})</strong>.
              Setiap perubahan nilai yang dilakukan setelah pembukaan kunci akan tercatat otomatis di <strong>Audit Trail (Log Perubahan)</strong>.
            </p>
            <div className="field">
              <label className="label">Alasan / Catatan Pembukaan Kunci:</label>
              <textarea
                rows={3}
                value={unlockReason}
                onChange={(e) => setUnlockReason(e.target.value)}
                placeholder="Contoh: Koreksi nilai tugas siswa setelah remidi atau perbaikan teknis"
                className="textarea"
              />
            </div>
            <div className="modal-foot">
              <Button
                variant="secondary"
                onClick={() => setShowUnlockModal(false)}
              >
                Batal
              </Button>
              <Button
                variant="primary"
                onClick={() => handleToggleLock(false, unlockReason)}
                startIcon={<LockOpen size={16} weight="duotone" aria-hidden="true" />}
              >
                Konfirmasi Buka Kunci
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Modal Riwayat Log Perubahan Nilai */}
      {showLogsModal && (
        <Modal
          isOpen={showLogsModal}
          onClose={() => setShowLogsModal(false)}
          title={`Riwayat Log Perubahan Nilai · Kelas ${className} (${subject})`}
        >
          <div className="space-y-4 max-h-[70vh] overflow-y-auto">
            {isLoadingLogs ? (
              <Tile category="data" className="text-center flex flex-col items-center gap-2">
                <span className="spinner" aria-hidden="true" />
                <span className="list-meta">Memuat log perubahan...</span>
              </Tile>
            ) : changeLogs.length === 0 ? (
              <Tile category="data" className="text-center flex flex-col items-center gap-2">
                <ClockCounterClockwise size={32} weight="duotone" aria-hidden="true" />
                <span className="list-meta">
                  Belum ada riwayat perubahan nilai yang tercatat untuk rombel dan mapel ini.
                </span>
              </Tile>
            ) : (
              <div className="list">
                {changeLogs.map((log) => (
                  <Tile key={log.id} category="data" className="space-y-2">
                    <div className="flex items-center justify-between gap-2 w-full">
                      <span className="list-title">{log.student_name}</span>
                      <span className="list-meta">
                        {new Date(log.created_at).toLocaleString('id-ID')}
                      </span>
                    </div>
                    <div className="actions">
                      <Badge category="data">{log.old_score !== null ? log.old_score : '-'}</Badge>
                      <ArrowRight size={14} weight="duotone" aria-hidden="true" />
                      <Badge category="akademik">
                        {log.new_score !== null ? log.new_score : '-'}
                      </Badge>
                      <span className="list-meta">
                        Diubah oleh: <strong>{log.changed_by_name || 'Guru'}</strong>
                      </span>
                    </div>
                    {log.reason && <p className="hint">&quot;{log.reason}&quot;</p>}
                  </Tile>
                ))}
              </div>
            )}
            <div className="modal-foot">
              <Button
                variant="secondary"
                onClick={() => setShowLogsModal(false)}
              >
                Tutup
              </Button>
            </div>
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
