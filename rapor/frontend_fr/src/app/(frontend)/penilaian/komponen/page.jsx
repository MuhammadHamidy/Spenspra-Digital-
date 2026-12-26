'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { attendanceApi } from '@/lib/attendanceApi';
import { gradeApi } from '@/lib/gradeApi';
import { cbtAdapter } from '@/lib/cbtAdapter';
import { tokenStorage } from '@/lib/common/tokenStorage';
import { getSchoolAcademicPeriod } from '@/lib/academicPeriod';
import {
  COMPONENT_SOURCE_OPTIONS,
  DEFAULT_GRADE_COMPONENTS,
  computeClientWeightedScore,
  gradeComponentsApi,
} from '@/lib/features/gradeComponents/gradeComponentsApi';
import { kurikulumApi, parseDocumentContent } from '@/lib/features/kurikulum/kurikulumApi';
import UasConversionModal from '@/components/UasConversionModal';
import { Badge, Button, PageHeader, Panel, StatCard, Tile } from '@/components/ui';
import { useRevealOnScroll } from '@/components/MotionPrimitives';
import {
  ArrowCounterClockwise,
  ArrowsClockwise,
  BookOpen,
  CaretDown,
  CaretUp,
  ChartLineUp,
  CheckCircle,
  CloudArrowDown,
  DownloadSimple,
  FloppyDisk,
  Funnel,
  ListChecks,
  Plus,
  SlidersHorizontal,
  Trash,
  Users,
  WarningCircle,
  X,
} from '@phosphor-icons/react';

const formatCleanNisn = (val) => {
  const cleaned = String(val || '')
    .trim()
    .replace(/^(?:siswa|student|nisn)[_\-\s]+/i, '');
  return cleaned || '-';
};

const normalizeCodeInput = (val) =>
  String(val || '')
    .toUpperCase()
    .replace(/[^A-Z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);

const mapSourceTypeToCbtCategories = (sourceType) => {
  switch (String(sourceType || '').toUpperCase()) {
    case 'CBT_UTS':
      return ['SEMESTER_UTS'];
    case 'CBT_UAS':
      return ['SEMESTER_UAS'];
    case 'CBT_TKA':
      return ['TKA'];
    case 'CBT_UH':
      return ['REGULAR'];
    default:
      return ['REGULAR', 'SEMESTER_UTS', 'SEMESTER_UAS', 'TKA'];
  }
};

function PenilaianKomponenContent() {
  const [currentUser, setCurrentUser] = useState(null);
  const [subjects, setSubjects] = useState([]);
  const [classes, setClasses] = useState([]);
  const [teacherAssignments, setTeacherAssignments] = useState([]);
  const [subject, setSubject] = useState('');
  const [className, setClassName] = useState('');

  const initialPeriod = getSchoolAcademicPeriod();
  const [academicYear, setAcademicYear] = useState(initialPeriod.year);
  const [semester, setSemester] = useState(initialPeriod.semester);
  const [kkm] = useState(Number(initialPeriod.kkm || 75) || 75);

  const [configs, setConfigs] = useState(DEFAULT_GRADE_COMPONENTS);
  const [draftConfigs, setDraftConfigs] = useState(DEFAULT_GRADE_COMPONENTS);
  const [isDefaultConfig, setIsDefaultConfig] = useState(true);
  const [sourceDocId, setSourceDocId] = useState(null);
  const [isConfigOpen, setIsConfigOpen] = useState(true);
  const [isSavingConfig, setIsSavingConfig] = useState(false);

  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState('');
  const [loadingGrid, setLoadingGrid] = useState(false);
  const [isSavingGrades, setIsSavingGrades] = useState(false);
  const [dirtyCells, setDirtyCells] = useState({});
  const [statusBanner, setStatusBanner] = useState(null);

  // Referensi RPP Modal (terhubung Kurikulum & Perangkat Ajar Fase 3)
  const [isRppModalOpen, setIsRppModalOpen] = useState(false);
  const [rppDocs, setRppDocs] = useState([]);
  const [loadingRppDocs, setLoadingRppDocs] = useState(false);

  // Tarik Nilai CBT Modal
  const [isCbtModalOpen, setIsCbtModalOpen] = useState(false);
  const [cbtExams, setCbtExams] = useState([]);
  const [loadingCbtExams, setLoadingCbtExams] = useState(false);
  const [selectedCbtCompCode, setSelectedCbtCompCode] = useState('UH');
  const [selectedExamId, setSelectedExamId] = useState('');
  const [isPullingCbt, setIsPullingCbt] = useState(false);

  // Konversi Nilai UAS & Tarik Nilai UTS Asli
  const [uasConversion, setUasConversion] = useState(null);
  const [isUasConvModalOpen, setIsUasConvModalOpen] = useState(false);
  const [isPullingUts, setIsPullingUts] = useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);

  const handleDownloadGradePdf = async () => {
    setIsDownloadingPdf(true);
    try {
      const res = await gradeComponentsApi.downloadGradeJournalPDF({
        academicYear,
        semester,
        subjectCode: subject,
        subjectName: selectedSubjectObj?.name || subject,
        className,
        kkm,
      });
      if (!res?.success) {
        setStatusBanner({
          type: 'error',
          message: res?.error?.message || 'Gagal mengunduh PDF Jurnal Nilai.',
        });
      }
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const roleStr = String(currentUser?.role || currentUser?.roleName || '').toUpperCase();
  const isReadOnlyRole = roleStr.includes('KEPALA');

  const selectedSubjectObj = useMemo(
    () => subjects.find((s) => s.code === subject) || { code: subject, name: subject },
    [subjects, subject]
  );

  // Muat master kelas & mapel
  useEffect(() => {
    const period = getSchoolAcademicPeriod();
    if (period?.year) setAcademicYear(period.year);
    if (period?.semester) setSemester(period.semester);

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
        const isTeacher = Boolean(
          user && (roleUpper === 'GURU' || roleUpper.includes('GURU') || roleUpper.includes('TEACHER'))
        );

        if (clsRes.success && Array.isArray(clsRes.data)) {
          let teacherClasses = clsRes.data;
          if (isTeacher) {
            const myName = (user.fullName || user.full_name || '').toLowerCase();
            teacherClasses = clsRes.data.filter(
              (c) =>
                c.dosen_id === user.id ||
                c.teacher_id === user.id ||
                (myName && c.teacher_name && c.teacher_name.toLowerCase().includes(myName)) ||
                (user.nimNip && (c.dosen_id?.includes(user.nimNip) || c.teacher_nip?.includes(user.nimNip)))
            );
          }

          setTeacherAssignments(teacherClasses);

          const classNames = [...new Set(teacherClasses.map((c) => c.class_code || c.name || c.id).filter(Boolean))];
          setClasses(classNames);
          if (classNames.length > 0) {
            setClassName((prev) => (classNames.includes(prev) ? prev : classNames[0]));
          } else {
            setClassName('');
          }

          if (isTeacher) {
            const normCode = (v) => String(v || '').toLowerCase().trim().replace(/^crs[-_]/i, '');
            const teacherCourseCodes = [
              ...new Set(teacherClasses.map((c) => normCode(c.course_code || c.course_id)).filter(Boolean)),
            ];
            const teacherCourseNames = [
              ...new Set(
                teacherClasses.map((c) => String(c.course_name || c.subject_name || '').toLowerCase().trim()).filter(Boolean)
              ),
            ];
            const filteredSubjects = availableSubjects.filter((s) => {
              const sCode = normCode(s.code);
              const sName = String(s.name || '').toLowerCase().trim();
              if (sCode && teacherCourseCodes.includes(sCode)) return true;
              if (
                sName &&
                teacherCourseNames.some((tn) => tn === sName || tn.includes(sName) || sName.includes(tn))
              ) {
                return true;
              }
              return false;
            });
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
        console.warn('Gagal memuat master kelas/mapel:', err);
      }
    };

    fetchMasterData();
  }, []);

  // Sinkronkan kelas saat mapel berubah
  useEffect(() => {
    if (!teacherAssignments || teacherAssignments.length === 0) return;
    const subLow = String(subject || '').toLowerCase().trim();
    const matched = subLow
      ? teacherAssignments.filter((c) => {
          const cc = String(c.course_code || c.course_id || '').toLowerCase().trim();
          return !cc || cc === subLow || cc === `crs-${subLow}`;
        })
      : teacherAssignments;

    const listToUse = matched.length > 0 ? matched : teacherAssignments;
    const scopedClasses = [...new Set(listToUse.map((c) => c.class_code || c.name || c.id).filter(Boolean))];
    setClasses(scopedClasses);
    if (scopedClasses.length > 0) {
      setClassName((prev) => (scopedClasses.includes(prev) ? prev : scopedClasses[0]));
    } else {
      setClassName('');
    }
  }, [subject, teacherAssignments]);

  const applyGridResponse = useCallback(
    async (data) => {
      if (!data) return;
      const nextConfigs =
        Array.isArray(data.configs) && data.configs.length > 0 ? data.configs : DEFAULT_GRADE_COMPONENTS;
      setConfigs(nextConfigs);
      setDraftConfigs(nextConfigs.map((c) => ({ ...c })));
      setIsDefaultConfig(Boolean(data.is_default_config));
      setSourceDocId(data.source_doc_id || null);
      setUasConversion(data.uas_conversion || null);

      let serverRows = Array.isArray(data.rows) ? data.rows : [];
      if (serverRows.length === 0 && className) {
        try {
          const { accountApiAdapter } = await import('@/lib/features/auth/infrastructure/accountApiAdapter');
          const list = await accountApiAdapter.getStudents(className);
          if (Array.isArray(list) && list.length > 0) {
            serverRows = [...list]
              .sort((a, b) =>
                (a.full_name || a.fullName || a.name || '').localeCompare(
                  b.full_name || b.fullName || b.name || '',
                  'id',
                  { sensitivity: 'base' }
                )
              )
              .map((s) => ({
                student_id: s.id,
                person_id: s.person_id || null,
                nisn: formatCleanNisn(s.nisn || s.nim_nip),
                student_name: s.full_name || s.fullName || s.name || 'Siswa',
                class_name: className,
                component_scores: {},
              }));
          }
        } catch (_) {
          // Biarkan kosong
        }
      }

      setRows(
        serverRows.map((r, idx) => {
          const scores = {};
          nextConfigs.forEach((cfg) => {
            const code = String(cfg.component_code || '').toUpperCase();
            const val = r.component_scores ? r.component_scores[code] : null;
            scores[code] = val !== null && val !== undefined && Number(val) >= 0 ? String(val) : '';
          });
          return {
            id: r.student_id,
            absenNo: idx + 1,
            person_id: r.person_id || null,
            nisn: formatCleanNisn(r.nisn),
            name: r.student_name || 'Siswa',
            className: r.class_name || className,
            scores,
            rawScores: r.raw_component_scores || {},
            convertedComponents: r.converted_components || {},
          };
        })
      );
      setDirtyCells({});
    },
    [className]
  );

  const loadGrid = useCallback(async () => {
    if (!subject || !className) {
      setRows([]);
      return;
    }
    setLoadingGrid(true);
    setStatusBanner(null);
    try {
      const res = await gradeComponentsApi.getGrid({
        academicYear,
        semester,
        subjectCode: subject,
        subjectName: selectedSubjectObj.name,
        className,
        kkm,
      });
      if (res?.success && res.data) {
        await applyGridResponse(res.data);
      } else {
        setStatusBanner({
          type: 'error',
          message: res?.error?.message || 'Gagal memuat data komponen nilai dari server.',
        });
      }
    } finally {
      setLoadingGrid(false);
    }
  }, [subject, selectedSubjectObj.name, className, academicYear, semester, kkm, applyGridResponse]);

  useEffect(() => {
    loadGrid();
  }, [loadGrid]);

  const draftTotalWeight = useMemo(() => {
    const sum = draftConfigs.reduce((acc, item) => acc + (Number(item.weight_pct) || 0), 0);
    return Math.round(sum * 100) / 100;
  }, [draftConfigs]);

  const isWeightValid = Math.abs(draftTotalWeight - 100) <= 0.01 && draftConfigs.length > 0;

  const handleUpdateDraftConfig = (idx, field, value) => {
    setDraftConfigs((prev) =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        if (field === 'component_code') {
          return { ...item, component_code: normalizeCodeInput(value) };
        }
        if (field === 'weight_pct') {
          return { ...item, weight_pct: value === '' ? '' : Number(value) };
        }
        return { ...item, [field]: value };
      })
    );
  };

  const handleAddConfigRow = () => {
    const nextIdx = draftConfigs.length + 1;
    let candidate = `KOMP_${nextIdx}`;
    if (!draftConfigs.some((c) => c.component_code === 'PRAKTIK')) candidate = 'PRAKTIK';
    else if (!draftConfigs.some((c) => c.component_code === 'TKA')) candidate = 'TKA';

    setDraftConfigs((prev) => [
      ...prev,
      {
        component_code: candidate,
        component_label: candidate === 'PRAKTIK' ? 'Praktik / Keterampilan' : candidate === 'TKA' ? 'TKA' : `Komponen ${nextIdx}`,
        weight_pct: 0,
        source_type: candidate === 'TKA' ? 'CBT_TKA' : 'MANUAL',
        display_order: nextIdx,
      },
    ]);
  };

  const handleRemoveConfigRow = (idx) => {
    if (draftConfigs.length <= 1) return;
    setDraftConfigs((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleResetPresetConfig = () => {
    setDraftConfigs(DEFAULT_GRADE_COMPONENTS.map((c) => ({ ...c })));
  };

  const handleSaveConfig = async () => {
    if (!isWeightValid || isReadOnlyRole) return;
    setIsSavingConfig(true);
    setStatusBanner(null);
    try {
      const payload = {
        academic_year: academicYear,
        semester,
        subject_code: subject,
        subject_name: selectedSubjectObj.name,
        class_name: className,
        source_doc_id: sourceDocId,
        components: draftConfigs.map((c, idx) => ({
          component_code: normalizeCodeInput(c.component_code),
          component_label: String(c.component_label || '').trim(),
          weight_pct: Number(c.weight_pct || 0),
          source_type: c.source_type || 'MANUAL',
          display_order: idx + 1,
        })),
      };
      const res = await gradeComponentsApi.saveConfig(payload);
      if (res?.success && res.data) {
        setStatusBanner({
          type: 'success',
          message: 'Konfigurasi komponen & bobot (100%) berhasil disimpan. Grid Nilai Akhir diperbarui.',
        });
        await loadGrid();
      } else {
        setStatusBanner({
          type: 'error',
          message: res?.error?.message || 'Gagal menyimpan konfigurasi bobot komponen.',
        });
      }
    } finally {
      setIsSavingConfig(false);
    }
  };

  const handleCellScoreChange = (studentId, compCode, rawValue) => {
    if (isReadOnlyRole) return;
    let cleaned = rawValue;
    if (cleaned !== '') {
      const num = Number(cleaned);
      if (!Number.isNaN(num)) {
        if (num > 100) cleaned = '100';
        if (num < 0) cleaned = '0';
      }
    }

    setRows((prev) =>
      prev.map((row) =>
        row.id === studentId
          ? {
              ...row,
              scores: {
                ...row.scores,
                [compCode]: cleaned,
              },
            }
          : row
      )
    );
    setDirtyCells((prev) => ({
      ...prev,
      [`${studentId}|${compCode}`]: true,
    }));
  };

  const handleSaveAllGrades = async () => {
    if (isReadOnlyRole || !subject || !className || rows.length === 0) return;
    setIsSavingGrades(true);
    setStatusBanner(null);
    try {
      const items = [];
      for (const row of rows) {
        for (const cfg of configs) {
          const code = String(cfg.component_code || '').toUpperCase();
          const rawVal = row.scores ? row.scores[code] : '';
          const key = `${row.id}|${code}`;
          // Kirim sel yang terisi atau yang baru saja diubah/dikosongkan oleh guru
          if ((rawVal !== '' && rawVal !== null && rawVal !== undefined) || dirtyCells[key]) {
            const numericScore =
              rawVal === '' || rawVal === null || rawVal === undefined ? null : Number(rawVal);
            items.push({
              student_id: row.id,
              student_nisn: row.nisn === '-' ? '' : row.nisn,
              student_name: row.name,
              component_code: code,
              item_label: 'Nilai Utama',
              score: numericScore,
              source_ref_id: '',
            });
          }
        }
      }

      if (items.length === 0) {
        setStatusBanner({
          type: 'error',
          message: 'Belum ada nilai komponen yang diisikan atau diubah.',
        });
        setIsSavingGrades(false);
        return;
      }

      const res = await gradeComponentsApi.saveBulk({
        academic_year: academicYear,
        semester,
        subject_code: subject,
        subject_name: selectedSubjectObj.name,
        class_name: className,
        teacher_id: currentUser?.id || '',
        teacher_name: currentUser?.fullName || currentUser?.full_name || '',
        kkm,
        items,
      });

      if (res?.success && res.data) {
        await applyGridResponse(res.data);
        setStatusBanner({
          type: 'success',
          message: `Berhasil menyimpan ${items.length} entri nilai komponen dan menyinkronkan Nilai Akhir ke e-Rapor.`,
        });
      } else {
        setStatusBanner({
          type: 'error',
          message: res?.error?.message || 'Gagal menyimpan nilai komponen.',
        });
      }
    } finally {
      setIsSavingGrades(false);
    }
  };

  useEffect(() => {
    if (!isRppModalOpen || !subject) return;
    setLoadingRppDocs(true);
    kurikulumApi
      .listDocuments({
        academicYear,
        semester,
        subjectCode: subject,
        scope: 'all',
      })
      .then((res) => {
        if (res?.success && Array.isArray(res.data)) {
          setRppDocs(res.data);
        } else {
          setRppDocs([]);
        }
      })
      .finally(() => setLoadingRppDocs(false));
  }, [isRppModalOpen, subject, academicYear, semester]);

  const handleApplyWeightsFromRpp = (doc, parsedContent) => {
    const weights = Array.isArray(parsedContent?.bobot_penilaian)
      ? parsedContent.bobot_penilaian
      : [];
    if (weights.length === 0) return;
    setDraftConfigs(
      weights.map((w, idx) => ({
        component_code: w.component_code,
        component_label: w.component_label,
        weight_pct: Number(w.weight_pct || 0),
        source_type: w.source_type || 'MANUAL',
        display_order: idx + 1,
      }))
    );
    setSourceDocId(doc.id);
    setIsConfigOpen(true);
    setIsRppModalOpen(false);
    setStatusBanner({
      type: 'success',
      message: `Bobot penilaian dari "${doc.title}" telah dimuat ke tabel konfigurasi. Klik "Simpan Konfigurasi Bobot" untuk menerapkannya ke kelas ${className}.`,
    });
  };

  // Buka modal CBT dan muat ujian yang tersedia
  const handleOpenCbtModal = async () => {
    const firstCbtComp =
      configs.find((c) => String(c.source_type || '').startsWith('CBT_'))?.component_code ||
      configs[0]?.component_code ||
      'UH';
    setSelectedCbtCompCode(firstCbtComp);
    setSelectedExamId('');
    setIsCbtModalOpen(true);
    setLoadingCbtExams(true);
    try {
      const list = await cbtAdapter.getExams();
      setCbtExams(Array.isArray(list) ? list : []);
    } finally {
      setLoadingCbtExams(false);
    }
  };

  const filteredCbtExams = useMemo(() => {
    const cfg = configs.find((c) => c.component_code === selectedCbtCompCode);
    const allowedCats = mapSourceTypeToCbtCategories(cfg?.source_type);
    const subjLower = String(selectedSubjectObj?.name || subject || '').toLowerCase();

    return cbtExams.filter((ex) => {
      const cat = String(ex.examCategory || ex.exam_category || 'REGULAR').toUpperCase();
      if (cfg?.source_type?.startsWith('CBT_') && !allowedCats.includes(cat)) {
        return false;
      }
      if (!subjLower) return true;
      const exSubj = String(ex.course_name || ex.subject || ex.course_id || '').toLowerCase();
      return !exSubj || exSubj.includes(subjLower) || subjLower.includes(exSubj) || exSubj === String(subject).toLowerCase();
    });
  }, [cbtExams, configs, selectedCbtCompCode, selectedSubjectObj, subject]);

  const handlePullCbtScores = async () => {
    if (!selectedExamId || !selectedCbtCompCode) return;
    setIsPullingCbt(true);
    try {
      const sessions = await cbtAdapter.getExamSessions(selectedExamId);
      if (!Array.isArray(sessions) || sessions.length === 0) {
        setStatusBanner({
          type: 'error',
          message: 'Ujian CBT terpilih belum memiliki data peserta/nilai yang dikumpulkan.',
        });
        setIsCbtModalOpen(false);
        return;
      }

      const normalizeKey = (v) => String(v || '').toLowerCase().trim();
      const scoreById = new Map();
      const scoreByNisn = new Map();
      const scoreByName = new Map();

      sessions.forEach((sess) => {
        const rawScore = sess.finalScore ?? sess.final_score ?? sess.score ?? sess.total_score;
        if (rawScore === null || rawScore === undefined || Number.isNaN(Number(rawScore))) return;
        const val = String(Math.round(Number(rawScore) * 100) / 100);
        if (sess.studentId || sess.student_id) {
          scoreById.set(String(sess.studentId || sess.student_id).trim(), val);
        }
        if (sess.nisn || sess.student_nisn) {
          scoreByNisn.set(formatCleanNisn(sess.nisn || sess.student_nisn).toLowerCase(), val);
        }
        if (sess.studentName || sess.student_name) {
          scoreByName.set(normalizeKey(sess.studentName || sess.student_name), val);
        }
      });

      let matchedCount = 0;
      const nextDirty = { ...dirtyCells };

      setRows((prev) =>
        prev.map((row) => {
          const matched =
            scoreById.get(String(row.id).trim()) ||
            (row.nisn && row.nisn !== '-' ? scoreByNisn.get(row.nisn.toLowerCase()) : undefined) ||
            scoreByName.get(normalizeKey(row.name));
          if (matched === undefined) return row;
          matchedCount++;
          nextDirty[`${row.id}|${selectedCbtCompCode}`] = true;
          return {
            ...row,
            scores: {
              ...row.scores,
              [selectedCbtCompCode]: matched,
            },
          };
        })
      );

      setDirtyCells(nextDirty);
      setIsCbtModalOpen(false);
      setStatusBanner({
        type: matchedCount > 0 ? 'success' : 'error',
        message:
          matchedCount > 0
            ? `Berhasil menarik ${matchedCount} nilai CBT ke kolom ${selectedCbtCompCode}. Klik "Simpan & Hitung Nilai Akhir" untuk menyimpan ke database.`
            : 'Tidak ditemukan kecocokan siswa pada sesi ujian CBT tersebut dengan daftar siswa rombel ini.',
      });
    } finally {
      setIsPullingCbt(false);
    }
  };

  const handlePullUtsScores = async () => {
    if (isReadOnlyRole || !subject || !className) return;
    setIsPullingUts(true);
    setStatusBanner(null);
    try {
      const res = await gradeApi.getGrades({
        className,
        subjectCode: subject,
        assessmentType: 'PTS',
        academicYear,
        semester,
      });
      const list = res?.success && Array.isArray(res.data) ? res.data : [];
      if (list.length === 0) {
        setStatusBanner({
          type: 'error',
          message: `Belum ada nilai PTS / UTS tersimpan di Rapor Sisipan untuk ${selectedSubjectObj.name || subject} (${className}).`,
        });
        return;
      }

      const normalizeKey = (v) => String(v || '').toLowerCase().trim();
      const byId = new Map();
      const byNisn = new Map();
      const byName = new Map();
      list.forEach((g) => {
        if (g.score === null || g.score === undefined || Number(g.score) < 0) return;
        const val = String(Math.round(Number(g.score) * 100) / 100);
        if (g.student_id) byId.set(String(g.student_id).trim(), val);
        if (g.nisn) byNisn.set(formatCleanNisn(g.nisn).toLowerCase(), val);
        if (g.student_name) byName.set(normalizeKey(g.student_name), val);
      });

      let matchedCount = 0;
      const nextDirty = { ...dirtyCells };
      setRows((prev) =>
        prev.map((row) => {
          const matched =
            byId.get(String(row.id).trim()) ||
            (row.nisn && row.nisn !== '-' ? byNisn.get(row.nisn.toLowerCase()) : undefined) ||
            byName.get(normalizeKey(row.name));
          if (matched === undefined) return row;
          matchedCount++;
          nextDirty[`${row.id}|UTS`] = true;
          return {
            ...row,
            scores: {
              ...row.scores,
              UTS: matched,
            },
          };
        })
      );
      setDirtyCells(nextDirty);
      setStatusBanner({
        type: matchedCount > 0 ? 'success' : 'error',
        message:
          matchedCount > 0
            ? `Berhasil menarik ${matchedCount} nilai asli UTS/PTS ke kolom UTS (tanpa konversi). Klik "Simpan & Hitung Nilai Akhir" untuk menyimpan.`
            : 'Tidak ditemukan kecocokan data siswa PTS dengan daftar rombel ini.',
      });
    } finally {
      setIsPullingUts(false);
    }
  };

  const computedRows = useMemo(() => {
    const query = search.toLowerCase().trim();
    return rows
      .filter((r) => {
        if (!query) return true;
        return r.name.toLowerCase().includes(query) || r.nisn.toLowerCase().includes(query);
      })
      .map((r) => {
        const calc = computeClientWeightedScore(configs, r.scores, kkm);
        return {
          ...r,
          ...calc,
        };
      });
  }, [rows, search, configs, kkm]);

  const kpiStats = useMemo(() => {
    const graded = computedRows.filter((r) => r.finalScore !== null);
    const passed = graded.filter((r) => r.isPassed).length;
    const avg =
      graded.length > 0
        ? Math.round((graded.reduce((sum, r) => sum + r.finalScore, 0) / graded.length) * 100) / 100
        : null;
    return {
      total: computedRows.length,
      gradedCount: graded.length,
      passedCount: passed,
      remedialCount: graded.length - passed,
      average: avg,
    };
  }, [computedRows]);

  const dirtyCount = Object.keys(dirtyCells).length;
  const statsReveal = useRevealOnScroll(0.1);

  return (
    <div className="page">
      {/* Header Halaman */}
      <PageHeader
        category="akademik"
        badge="Nilai Akhir Komponen Fleksibel"
        metaBadges={[
          { label: `KKM = ${kkm}`, category: 'berhasil' },
          { label: `T.A ${academicYear} · Semester ${semester}`, category: 'data' },
        ]}
        title="Pengolahan Nilai Komponen & Bobot"
        keyword="Komponen"
        subtitle="Atur bobot komponen (Tugas, Keaktifan, UH, UTS, UAS, TKA, atau komponen khusus) berjumlah 100%, tarik skor CBT, lalu hitung Nilai Akhir otomatis."
        actions={
          <div className="actions">
            <Button
              variant="secondary"
              onClick={handleDownloadGradePdf}
              disabled={isDownloadingPdf || !subject || !className}
              loading={isDownloadingPdf}
              startIcon={<DownloadSimple size={16} weight="bold" aria-hidden="true" />}
            >
              Unduh PDF Jurnal Nilai
            </Button>
            <Button
              variant="primary"
              onClick={handleSaveAllGrades}
              disabled={isReadOnlyRole || isSavingGrades || rows.length === 0}
              loading={isSavingGrades}
              startIcon={<FloppyDisk size={16} weight="duotone" aria-hidden="true" />}
            >
              {isSavingGrades
                ? 'Menyimpan...'
                : dirtyCount > 0
                ? `Simpan & Hitung Nilai Akhir (${dirtyCount})`
                : 'Simpan & Hitung Nilai Akhir'}
            </Button>
          </div>
        }
      />

      {statusBanner && (
        <div
          className={`alert items-center justify-between gap-3 ${
            statusBanner.type === 'success' ? 'alert-success' : 'alert-danger'
          }`}
        >
          {statusBanner.type === 'success' ? (
            <CheckCircle size={20} weight="duotone" className="shrink-0" aria-hidden="true" />
          ) : (
            <WarningCircle size={20} weight="duotone" className="shrink-0" aria-hidden="true" />
          )}
          <span className="flex-1 min-w-0">{statusBanner.message}</span>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setStatusBanner(null)}
            startIcon={<X size={16} weight="duotone" aria-hidden="true" />}
            className="shrink-0"
          >
            Tutup
          </Button>
        </div>
      )}

      {/* Filter Konteks Kelas & Mapel */}
      <Panel
        title="Filter Konteks & Integrasi Nilai"
        subtitle="Pilih mata pelajaran, rombel kelas, tahun ajaran, dan semester sebelum mengelola bobot atau menarik nilai."
        icon={<Funnel size={20} weight="duotone" aria-hidden="true" />}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="field">
            <label className="label">Mata Pelajaran</label>
            <select
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="select"
            >
              {subjects.length === 0 ? (
                <option value="">Belum ada mata pelajaran terplot</option>
              ) : (
                subjects.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.name} ({s.code})
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="field">
            <label className="label">Rombel Kelas</label>
            <select
              value={className}
              onChange={(e) => setClassName(e.target.value)}
              className="select"
            >
              {classes.length === 0 ? (
                <option value="">Belum ada kelas terplot</option>
              ) : (
                classes.map((cls) => (
                  <option key={cls} value={cls}>
                    Kelas {cls}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="field">
            <label className="label">Tahun Ajaran</label>
            <input
              type="text"
              value={academicYear}
              onChange={(e) => setAcademicYear(e.target.value)}
              className="input"
            />
          </div>

          <div className="field">
            <label className="label">Semester</label>
            <select
              value={semester}
              onChange={(e) => setSemester(e.target.value)}
              className="select"
            >
              <option value="GANJIL">GANJIL</option>
              <option value="GENAP">GENAP</option>
            </select>
          </div>
        </div>

        <div className="kv-panel">
          <div className="actions">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setIsRppModalOpen(true)}
              startIcon={<BookOpen size={16} weight="duotone" aria-hidden="true" />}
            >
              Referensi RPP / Perangkat Ajar
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={handleOpenCbtModal}
              disabled={isReadOnlyRole || !subject || !className}
              startIcon={<CloudArrowDown size={16} weight="duotone" aria-hidden="true" />}
            >
              Tarik Nilai CBT
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={handlePullUtsScores}
              disabled={isReadOnlyRole || isPullingUts || !subject || !className}
              loading={isPullingUts}
              startIcon={<ArrowsClockwise size={16} weight="duotone" aria-hidden="true" />}
              title="Tarik nilai PTS/UTS asli tanpa konversi ke kolom UTS"
            >
              {isPullingUts ? 'Menarik UTS...' : 'Tarik UTS (Nilai Asli)'}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setIsUasConvModalOpen(true)}
              disabled={isReadOnlyRole || !subject || !className}
              startIcon={<SlidersHorizontal size={16} weight="duotone" aria-hidden="true" />}
              endIcon={
                uasConversion?.is_active ? (
                  <CheckCircle size={14} weight="duotone" aria-hidden="true" />
                ) : null
              }
              title="Hitung konversi nilai asli UAS (menggunakan Nilai Harapan) lalu masukkan ke komponen UAS Rapor"
            >
              Konversi Nilai UAS
            </Button>
          </div>
        </div>
      </Panel>

      {/* Panel Konfigurasi Komponen & Bobot */}
      <Panel
        title="Konfigurasi Komponen & Bobot Penilaian"
        subtitle="Sesuaikan komponen dan persentase bobot sesuai RPP atau perangkat pembelajaran Anda sebelum menghitung Nilai Akhir."
        icon={<SlidersHorizontal size={20} weight="duotone" aria-hidden="true" />}
        badges={
          <>
            <Badge category={isWeightValid ? 'berhasil' : 'danger'}>
              {isWeightValid ? (
                <CheckCircle size={14} weight="duotone" aria-hidden="true" />
              ) : (
                <WarningCircle size={14} weight="duotone" aria-hidden="true" />
              )}
              <span>
                Total Bobot: {draftTotalWeight}% {isWeightValid ? '' : '(Wajib 100%)'}
              </span>
            </Badge>
            {isDefaultConfig && <Badge category="akademik">Preset Standar</Badge>}
          </>
        }
        action={
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setIsConfigOpen((v) => !v)}
            endIcon={
              isConfigOpen ? (
                <CaretUp size={16} weight="duotone" aria-hidden="true" />
              ) : (
                <CaretDown size={16} weight="duotone" aria-hidden="true" />
              )
            }
          >
            {isConfigOpen ? 'Sembunyikan Bobot' : 'Atur Bobot'}
          </Button>
        }
      >
        {isConfigOpen && (
          <div className="space-y-4">
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th className="w-36">Kode Komponen</th>
                    <th>Label Komponen</th>
                    <th className="w-56">Sumber Nilai</th>
                    <th className="w-32">Bobot (%)</th>
                    <th className="w-24 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {draftConfigs.map((cfg, idx) => (
                    <tr key={`${cfg.component_code}-${idx}`} className="is-hover">
                      <td>
                        <input
                          type="text"
                          value={cfg.component_code}
                          disabled={isReadOnlyRole}
                          onChange={(e) => handleUpdateDraftConfig(idx, 'component_code', e.target.value)}
                          className="input font-bold"
                        />
                      </td>
                      <td>
                        <input
                          type="text"
                          value={cfg.component_label}
                          disabled={isReadOnlyRole}
                          onChange={(e) => handleUpdateDraftConfig(idx, 'component_label', e.target.value)}
                          className="input"
                        />
                      </td>
                      <td>
                        <select
                          value={cfg.source_type || 'MANUAL'}
                          disabled={isReadOnlyRole}
                          onChange={(e) => handleUpdateDraftConfig(idx, 'source_type', e.target.value)}
                          className="select"
                        >
                          {COMPONENT_SOURCE_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="1"
                          value={cfg.weight_pct}
                          disabled={isReadOnlyRole}
                          onChange={(e) => handleUpdateDraftConfig(idx, 'weight_pct', e.target.value)}
                          className="input font-bold"
                        />
                      </td>
                      <td className="text-right">
                        <Button
                          variant="danger"
                          size="sm"
                          disabled={isReadOnlyRole || draftConfigs.length <= 1}
                          onClick={() => {
                            if (typeof window === 'undefined' || window.confirm(`Hapus komponen "${cfg.component_label || cfg.component_code || 'ini'}"?`)) {
                              handleRemoveConfigRow(idx);
                            }
                          }}
                          startIcon={<Trash size={14} weight="duotone" aria-hidden="true" />}
                        >
                          Hapus
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="actions">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={isReadOnlyRole}
                  onClick={handleAddConfigRow}
                  startIcon={<Plus size={16} weight="duotone" aria-hidden="true" />}
                >
                  Tambah Komponen
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={isReadOnlyRole}
                  onClick={handleResetPresetConfig}
                  startIcon={<ArrowCounterClockwise size={16} weight="duotone" aria-hidden="true" />}
                >
                  Reset Preset Standar (100%)
                </Button>
              </div>

              <Button
                variant="secondary"
                size="sm"
                disabled={isReadOnlyRole || !isWeightValid || isSavingConfig || !subject || !className}
                loading={isSavingConfig}
                onClick={handleSaveConfig}
                startIcon={<FloppyDisk size={16} weight="duotone" aria-hidden="true" />}
              >
                {isSavingConfig ? 'Menyimpan Bobot...' : 'Simpan Konfigurasi Bobot'}
              </Button>
            </div>
          </div>
        )}
      </Panel>

      {/* Ringkasan KPI */}
      <section ref={statsReveal.ref} className="stats-grid">
        <div className={`reveal reveal-d0 ${statsReveal.visible ? 'is-visible' : ''}`}>
          <StatCard
            category="data"
            label="Total Siswa Rombel"
            value={kpiStats.total}
            icon={<Users size={24} weight="duotone" aria-hidden="true" />}
          />
        </div>
        <div className={`reveal reveal-d1 ${statsReveal.visible ? 'is-visible' : ''}`}>
          {kpiStats.average !== null ? (
            <StatCard
              category="akademik"
              label="Rata-Rata Nilai Akhir"
              value={kpiStats.average}
              icon={<ChartLineUp size={24} weight="duotone" aria-hidden="true" />}
            />
          ) : (
            <Tile category="akademik" className="accent-top h-full flex flex-col justify-between gap-1">
              <div className="stat-card__head">
                <span className="stat-label">Rata-Rata Nilai Akhir</span>
                <span className="stat-card__icon" aria-hidden="true">
                  <ChartLineUp size={24} weight="duotone" />
                </span>
              </div>
              <strong className="stat-value">-</strong>
            </Tile>
          )}
        </div>
        <div className={`reveal reveal-d2 ${statsReveal.visible ? 'is-visible' : ''}`}>
          <StatCard
            category="berhasil"
            label={`Tuntas KKM (≥ ${kkm})`}
            value={kpiStats.passedCount}
            hint="Tuntas"
            icon={<CheckCircle size={24} weight="duotone" aria-hidden="true" />}
          />
        </div>
        <div className={`reveal reveal-d3 ${statsReveal.visible ? 'is-visible' : ''}`}>
          <StatCard
            category="danger"
            label={`Perlu Remedial (< ${kkm})`}
            value={kpiStats.remedialCount}
            hint="Remedial"
            icon={<WarningCircle size={24} weight="duotone" aria-hidden="true" />}
          />
        </div>
      </section>

      {/* Grid Input Nilai Komponen */}
      <Panel
        title={`Daftar Nilai Komponen Siswa — ${selectedSubjectObj.name || subject} (${className || '-'})`}
        subtitle="Nilai Akhir dihitung langsung berdasarkan bobot komponen aktif dan disinkronkan ke rekap e-Rapor."
        icon={<ListChecks size={20} weight="duotone" aria-hidden="true" />}
        action={
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama / NISN siswa..."
            className="input w-full sm:w-64"
            aria-label="Cari nama atau NISN siswa"
          />
        }
      >
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th className="w-10 text-center">No</th>
                <th className="min-w-50">Siswa</th>
                {configs.map((cfg) => {
                  const code = String(cfg.component_code || '').toUpperCase();
                  return (
                    <th key={cfg.component_code} className="text-center min-w-25">
                      <div>{cfg.component_code}</div>
                      <div className="hint">{cfg.weight_pct}%</div>
                      {code === 'UTS' && (
                        <div className="hint">(Nilai Asli)</div>
                      )}
                      {code === 'UAS' && uasConversion?.is_active && (
                        <div className="mt-1">
                          <Badge category="berhasil">
                            Konversi ({uasConversion.nh_min}–{uasConversion.nh_max})
                          </Badge>
                        </div>
                      )}
                    </th>
                  );
                })}
                <th className="text-center min-w-24">Nilai Akhir</th>
                <th className="text-center w-20">Predikat</th>
                <th className="text-center w-28">Status</th>
              </tr>
            </thead>
            <tbody>
              {loadingGrid ? (
                <tr>
                  <td colSpan={configs.length + 5}>
                    <Tile category="data" className="text-center flex flex-col items-center gap-2">
                      <span className="spinner" aria-hidden="true" />
                      <span className="list-meta">Memuat data siswa dan rincian komponen nilai...</span>
                    </Tile>
                  </td>
                </tr>
              ) : computedRows.length === 0 ? (
                <tr>
                  <td colSpan={configs.length + 5}>
                    <Tile category="data" className="text-center flex flex-col items-center gap-2">
                      <Users size={32} weight="duotone" aria-hidden="true" />
                      <span className="list-meta">
                        Belum ada data siswa pada kelas {className || 'terpilih'} atau pilih mata pelajaran &amp; kelas terlebih dahulu.
                      </span>
                    </Tile>
                  </td>
                </tr>
              ) : (
                computedRows.map((row) => (
                  <tr key={row.id} className="is-hover">
                    <td className="text-center font-semibold">{row.absenNo}</td>
                    <td>
                      <div className="list-title">{row.name}</div>
                      <div className="list-meta">NISN: {row.nisn}</div>
                    </td>
                    {configs.map((cfg) => {
                      const code = String(cfg.component_code || '').toUpperCase();
                      const val = row.scores ? row.scores[code] ?? '' : '';
                      const isDirty = Boolean(dirtyCells[`${row.id}|${code}`]);
                      const rawVal = row.rawScores ? row.rawScores[code] : null;
                      const isConverted = Boolean(row.convertedComponents && row.convertedComponents[code]);
                      return (
                        <td key={`${row.id}-${code}`} className="text-center align-top">
                          <input
                            type="number"
                            min="0"
                            max="100"
                            step="0.01"
                            placeholder="-"
                            disabled={isReadOnlyRole}
                            value={val}
                            onChange={(e) => handleCellScoreChange(row.id, code, e.target.value)}
                            className="input w-20 text-center font-bold"
                          />
                          {rawVal !== null && rawVal !== undefined && (
                            <div className="list-meta mt-1">
                              Asli: {rawVal}
                            </div>
                          )}
                          {isDirty ? (
                            <div className="mt-1">
                              <Badge category="akademik">Diubah</Badge>
                            </div>
                          ) : isConverted ? (
                            <div className="mt-1">
                              <Badge category="berhasil">Konversi</Badge>
                            </div>
                          ) : null}
                        </td>
                      );
                    })}
                    <td className="text-center font-bold">
                      {row.finalScore !== null ? row.finalScore : '-'}
                    </td>
                    <td className="text-center">
                      <Badge category="akademik">
                        {row.predicate}
                      </Badge>
                    </td>
                    <td className="text-center">
                      {row.finalScore === null ? (
                        <Badge category="data">Belum Dinilai</Badge>
                      ) : row.isPassed ? (
                        <Badge category="berhasil">Tuntas</Badge>
                      ) : (
                        <Badge category="danger">Remedial</Badge>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Panel>

      <UasConversionModal
        isOpen={isUasConvModalOpen}
        onClose={() => setIsUasConvModalOpen(false)}
        academicYear={academicYear}
        semester={semester}
        subjectCode={subject}
        subjectName={selectedSubjectObj.name}
        className={className}
        kkm={kkm}
        currentUser={currentUser}
        onApplied={async (_, action) => {
          await loadGrid();
          setStatusBanner({
            type: 'success',
            message:
              action === 'reset'
                ? 'Konversi UAS dibatalkan. Kolom UAS dikembalikan ke nilai asli dan Nilai Akhir dihitung ulang.'
                : 'Konversi nilai UAS berhasil diterapkan ke komponen UAS dan Nilai Akhir Rapor.',
          });
        }}
      />

      {/* Modal Referensi RPP / Perangkat Ajar */}
      {isRppModalOpen && (
        <div className="modal-overlay">
          <div className="modal modal-lg">
            <div className="modal-head">
              <div>
                <Badge category="akademik">
                  Referensi RPP &amp; Perangkat Pembelajaran ({selectedSubjectObj.name || subject})
                </Badge>
                <h3 className="mt-2">
                  Lihat RPP / Modul Ajar &amp; Samakan Bobot Penilaian
                </h3>
                <p className="modal-subtitle">
                  Tautan aktif: {sourceDocId ? <strong>{sourceDocId}</strong> : 'Belum ditautkan'}
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setIsRppModalOpen(false)}
                startIcon={<X size={16} weight="duotone" aria-hidden="true" />}
              >
                Tutup
              </Button>
            </div>

            <div className="modal-body">
              {loadingRppDocs ? (
                <Tile category="data" className="text-center flex flex-col items-center gap-2">
                  <span className="spinner" aria-hidden="true" />
                  <span className="list-meta">Memuat RPP &amp; perangkat pembelajaran untuk mapel ini...</span>
                </Tile>
              ) : rppDocs.length === 0 ? (
                <Tile category="perhatian" className="text-center flex flex-col items-center gap-2">
                  <BookOpen size={32} weight="duotone" aria-hidden="true" />
                  <div className="list-title">Belum Ada RPP / Perangkat Ajar Tersimpan</div>
                  <p className="list-meta">
                    Buat RPP atau Modul Ajar terlebih dahulu pada menu <strong>Perangkat Ajar &amp; AI</strong> agar dapat dijadikan referensi bobot dan capaian saat menilai.
                  </p>
                </Tile>
              ) : (
                rppDocs.map((doc) => {
                  const parsed = parseDocumentContent(doc.content_json);
                  const weights = parsed.bobot_penilaian || [];
                  const isLinked = sourceDocId === doc.id;
                  return (
                    <Tile
                      key={doc.id}
                      category={isLinked ? 'berhasil' : 'akademik'}
                      className="space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="actions">
                          <Badge category="akademik">
                            {doc.doc_type} · Kelas {doc.grade_level}
                          </Badge>
                          <Badge category="data">{doc.status}</Badge>
                          {isLinked && (
                            <Badge category="berhasil">Tertaut</Badge>
                          )}
                        </div>
                        <span className="list-meta">Oleh: {doc.teacher_name || 'Guru Mapel'}</span>
                      </div>

                      <h4 className="list-title">{doc.title}</h4>
                      {parsed.capaian_pembelajaran && (
                        <p className="list-meta line-clamp-2">
                          <strong>CP:</strong> {parsed.capaian_pembelajaran}
                        </p>
                      )}
                      {Array.isArray(parsed.tujuan_pembelajaran) && parsed.tujuan_pembelajaran.length > 0 && (
                        <p className="list-meta line-clamp-2">
                          <strong>TP:</strong> {parsed.tujuan_pembelajaran.join(' · ')}
                        </p>
                      )}

                      {weights.length > 0 && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <div className="actions">
                            {weights.map((w) => (
                              <Badge key={w.component_code} category="data">
                                {w.component_code}: {w.weight_pct}%
                              </Badge>
                            ))}
                          </div>
                          {!isReadOnlyRole && (
                            <Button
                              variant="tone"
                              category={isLinked ? 'berhasil' : 'akademik'}
                              size="sm"
                              onClick={() => handleApplyWeightsFromRpp(doc, parsed)}
                            >
                              {isLinked ? 'Terapkan Ulang Bobot Ini' : 'Terapkan Bobot dari RPP Ini'}
                            </Button>
                          )}
                        </div>
                      )}
                    </Tile>
                  );
                })
              )}
            </div>

            <div className="modal-foot">
              <Button
                variant="primary"
                onClick={() => setIsRppModalOpen(false)}
              >
                Tutup
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Tarik Nilai CBT */}
      {isCbtModalOpen && (
        <div className="modal-overlay">
          <div className="modal">
            <div className="modal-head">
              <div>
                <Badge category="data">
                  Integrasi CBT Spenspra Belajar
                </Badge>
                <h3 className="mt-2">
                  Tarik Nilai CBT ke Komponen Rapor
                </h3>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setIsCbtModalOpen(false)}
                startIcon={<X size={16} weight="duotone" aria-hidden="true" />}
              >
                Tutup
              </Button>
            </div>

            <div className="modal-body">
              <div className="field">
                <label className="label">Target Kolom Komponen</label>
                <select
                  value={selectedCbtCompCode}
                  onChange={(e) => {
                    setSelectedCbtCompCode(e.target.value);
                    setSelectedExamId('');
                  }}
                  className="select"
                >
                  {configs.map((cfg) => (
                    <option key={cfg.component_code} value={cfg.component_code}>
                      {cfg.component_code} — {cfg.component_label} ({cfg.weight_pct}%)
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label className="label">Pilih Ujian CBT</label>
                {loadingCbtExams ? (
                  <p className="hint">Memuat daftar ujian dari server CBT...</p>
                ) : filteredCbtExams.length === 0 ? (
                  <Tile category="perhatian" className="text-center">
                    Tidak ditemukan ujian CBT yang cocok untuk komponen {selectedCbtCompCode} pada mata pelajaran ini.
                  </Tile>
                ) : (
                  <select
                    value={selectedExamId}
                    onChange={(e) => setSelectedExamId(e.target.value)}
                    className="select"
                  >
                    <option value="">-- Pilih Ujian CBT --</option>
                    {filteredCbtExams.map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        [{ex.examCategory}] {ex.title} — {ex.className || ex.targetGradeLevel || 'Semua Kelas'}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            <div className="modal-foot">
              <Button
                variant="secondary"
                onClick={() => setIsCbtModalOpen(false)}
              >
                Batal
              </Button>
              <Button
                variant="primary"
                disabled={!selectedExamId || isPullingCbt}
                loading={isPullingCbt}
                onClick={handlePullCbtScores}
                startIcon={<CloudArrowDown size={16} weight="duotone" aria-hidden="true" />}
              >
                {isPullingCbt ? 'Menarik Nilai...' : 'Terapkan ke Tabel'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function PenilaianKomponenPage() {
  return (
    <Suspense
      fallback={
        <div className="page">
          <Panel>
            <Tile category="data" className="text-center flex flex-col items-center gap-2">
              <span className="spinner" aria-hidden="true" />
              <span className="list-meta">Memuat halaman pengolahan nilai komponen...</span>
            </Tile>
          </Panel>
        </div>
      }
    >
      <PenilaianKomponenContent />
    </Suspense>
  );
}
