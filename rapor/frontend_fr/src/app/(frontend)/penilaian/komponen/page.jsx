'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { attendanceApi } from '@/lib/attendanceApi';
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
  const [academicYear, setAcademicYear] = useState(initialPeriod.year || '2026/2027');
  const [semester, setSemester] = useState(initialPeriod.semester || 'GANJIL');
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

  return (
    <div className="space-y-6 pb-12">
      {/* Header Halaman */}
      <section className="rounded-xl border border-neutral-300 bg-white p-5 sm:p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-primary-100 text-primary-800 border border-primary-300">
              <span className="w-1.5 h-1.5 rounded-full bg-primary-500" />
              <span>Nilai Akhir Komponen Fleksibel</span>
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-success-50 text-success-800 border border-success-300">
              KKM = {kkm}
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-neutral-100 text-neutral-700 border border-neutral-300">
              T.A {academicYear} · Semester {semester}
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-neutral-1000 tracking-tight">
            Pengolahan Nilai Komponen &amp; Bobot
          </h1>
          <p className="text-xs text-neutral-700">
            Atur bobot komponen (Tugas, Keaktifan, UH, UTS, UAS, TKA, atau komponen khusus) berjumlah 100%, tarik skor CBT, lalu hitung Nilai Akhir otomatis.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setIsRppModalOpen(true)}
            className="px-3.5 py-2 rounded-md border border-neutral-300 bg-neutral-100 text-xs font-bold text-neutral-1000 hover:border-primary-500 cursor-pointer"
          >
            Referensi RPP / Perangkat Ajar
          </button>
          <button
            type="button"
            onClick={handleOpenCbtModal}
            disabled={isReadOnlyRole || !subject || !className}
            className="px-3.5 py-2 rounded-md border border-secondary-300 bg-secondary-100 text-xs font-bold text-secondary-1000 hover:bg-[#d5e8f3] disabled:opacity-50 cursor-pointer"
          >
            Tarik Nilai CBT
          </button>
          <button
            type="button"
            onClick={handleSaveAllGrades}
            disabled={isReadOnlyRole || isSavingGrades || rows.length === 0}
            className="px-4 py-2 rounded-md bg-primary-500 text-xs font-bold text-white hover:bg-primary-700 disabled:opacity-50 cursor-pointer"
          >
            {isSavingGrades
              ? 'Menyimpan...'
              : dirtyCount > 0
              ? `Simpan & Hitung Nilai Akhir (${dirtyCount})`
              : 'Simpan & Hitung Nilai Akhir'}
          </button>
        </div>
      </section>

      {statusBanner && (
        <div
          className={`rounded-lg border px-4 py-3 text-xs font-semibold flex items-center justify-between gap-3 ${
            statusBanner.type === 'success'
              ? 'border-success-300 bg-success-50 text-success-800'
              : 'border-[#E6B8B3] bg-danger-50 text-danger-500'
          }`}
        >
          <span>{statusBanner.message}</span>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="underline text-[11px] font-bold cursor-pointer shrink-0"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Filter Konteks Kelas & Mapel */}
      <section className="rounded-lg border border-neutral-300 bg-white p-4 sm:p-5 shadow-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div>
            <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
              Mata Pelajaran
            </label>
            <select
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold text-neutral-1000 focus:outline-none focus:border-primary-500"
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

          <div>
            <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
              Rombel Kelas
            </label>
            <select
              value={className}
              onChange={(e) => setClassName(e.target.value)}
              className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold text-neutral-1000 focus:outline-none focus:border-primary-500"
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

          <div>
            <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
              Tahun Ajaran
            </label>
            <input
              type="text"
              value={academicYear}
              onChange={(e) => setAcademicYear(e.target.value)}
              className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold text-neutral-1000 focus:outline-none focus:border-primary-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
              Semester
            </label>
            <select
              value={semester}
              onChange={(e) => setSemester(e.target.value)}
              className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold text-neutral-1000 focus:outline-none focus:border-primary-500"
            >
              <option value="GANJIL">GANJIL</option>
              <option value="GENAP">GENAP</option>
            </select>
          </div>
        </div>
      </section>

      {/* Panel Konfigurasi Komponen & Bobot */}
      <section className="rounded-lg border border-neutral-300 bg-white shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-neutral-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-neutral-100">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-neutral-1000">
                Konfigurasi Komponen &amp; Bobot Penilaian
              </h2>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                  isWeightValid
                    ? 'bg-success-50 text-success-800 border-success-300'
                    : 'bg-danger-50 text-danger-500 border-[#E6B8B3]'
                }`}
              >
                Total Bobot: {draftTotalWeight}% {isWeightValid ? '✓' : '(Wajib 100%)'}
              </span>
              {isDefaultConfig && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-primary-100 text-primary-800">
                  Preset Standar
                </span>
              )}
            </div>
            <p className="text-[11px] text-neutral-700">
              Sesuaikan komponen dan persentase bobot sesuai RPP atau perangkat pembelajaran Anda sebelum menghitung Nilai Akhir.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setIsConfigOpen((v) => !v)}
            className="text-xs font-bold text-primary-500 hover:underline self-start sm:self-center cursor-pointer"
          >
            {isConfigOpen ? 'Sembunyikan Bobot ▲' : 'Atur Bobot ▼'}
          </button>
        </div>

        {isConfigOpen && (
          <div className="p-5 space-y-4">
            <div className="overflow-x-auto rounded-[10px] border border-neutral-300">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-neutral-100 text-neutral-700 border-b border-neutral-300">
                  <tr>
                    <th className="px-3 py-2.5 font-bold w-36">Kode Komponen</th>
                    <th className="px-3 py-2.5 font-bold">Label Komponen</th>
                    <th className="px-3 py-2.5 font-bold w-56">Sumber Nilai</th>
                    <th className="px-3 py-2.5 font-bold w-32">Bobot (%)</th>
                    <th className="px-3 py-2.5 font-bold w-20 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-300">
                  {draftConfigs.map((cfg, idx) => (
                    <tr key={`${cfg.component_code}-${idx}`} className="hover:bg-primary-50">
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          value={cfg.component_code}
                          disabled={isReadOnlyRole}
                          onChange={(e) => handleUpdateDraftConfig(idx, 'component_code', e.target.value)}
                          className="w-full rounded-sm border border-neutral-300 px-2.5 py-1.5 font-mono text-xs font-bold text-neutral-1000 focus:outline-none focus:border-primary-500"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          value={cfg.component_label}
                          disabled={isReadOnlyRole}
                          onChange={(e) => handleUpdateDraftConfig(idx, 'component_label', e.target.value)}
                          className="w-full rounded-sm border border-neutral-300 px-2.5 py-1.5 text-xs text-neutral-1000 focus:outline-none focus:border-primary-500"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <select
                          value={cfg.source_type || 'MANUAL'}
                          disabled={isReadOnlyRole}
                          onChange={(e) => handleUpdateDraftConfig(idx, 'source_type', e.target.value)}
                          className="w-full rounded-sm border border-neutral-300 bg-white px-2.5 py-1.5 text-xs text-neutral-1000 focus:outline-none focus:border-primary-500"
                        >
                          {COMPONENT_SOURCE_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="1"
                          value={cfg.weight_pct}
                          disabled={isReadOnlyRole}
                          onChange={(e) => handleUpdateDraftConfig(idx, 'weight_pct', e.target.value)}
                          className="w-full rounded-sm border border-neutral-300 px-2.5 py-1.5 text-xs font-bold text-neutral-1000 focus:outline-none focus:border-primary-500"
                        />
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          disabled={isReadOnlyRole || draftConfigs.length <= 1}
                          onClick={() => handleRemoveConfigRow(idx)}
                          className="px-2 py-1 rounded-sm text-[11px] font-bold text-danger-500 hover:bg-danger-50 disabled:opacity-40 cursor-pointer"
                        >
                          Hapus
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isReadOnlyRole}
                  onClick={handleAddConfigRow}
                  className="px-3 py-1.5 rounded-md border border-primary-300 bg-primary-50 text-xs font-bold text-primary-500 hover:bg-primary-100 disabled:opacity-50 cursor-pointer"
                >
                  + Tambah Komponen
                </button>
                <button
                  type="button"
                  disabled={isReadOnlyRole}
                  onClick={handleResetPresetConfig}
                  className="px-3 py-1.5 rounded-md border border-neutral-300 bg-white text-xs font-semibold text-neutral-700 hover:border-primary-500 disabled:opacity-50 cursor-pointer"
                >
                  Reset Preset Standar (100%)
                </button>
              </div>

              <button
                type="button"
                disabled={isReadOnlyRole || !isWeightValid || isSavingConfig || !subject || !className}
                onClick={handleSaveConfig}
                className="px-4 py-2 rounded-md bg-primary-500 text-xs font-bold text-white hover:bg-primary-700 disabled:opacity-50 cursor-pointer"
              >
                {isSavingConfig ? 'Menyimpan Bobot...' : 'Simpan Konfigurasi Bobot'}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Ringkasan KPI */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-lg border border-neutral-300 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase text-neutral-700">Total Siswa Rombel</p>
          <p className="text-2xl font-bold text-neutral-1000 mt-1">{kpiStats.total}</p>
        </div>
        <div className="rounded-lg border border-neutral-300 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase text-neutral-700">Rata-Rata Nilai Akhir</p>
          <p className="text-2xl font-bold text-primary-500 mt-1">
            {kpiStats.average !== null ? kpiStats.average : '-'}
          </p>
        </div>
        <div className="rounded-lg border border-success-300 bg-success-50 p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase text-success-800">Tuntas KKM (≥ {kkm})</p>
          <p className="text-2xl font-bold text-success-500 mt-1">{kpiStats.passedCount}</p>
        </div>
        <div className="rounded-lg border border-[#E6B8B3] bg-danger-50 p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase text-danger-500">Perlu Remedial (&lt; {kkm})</p>
          <p className="text-2xl font-bold text-danger-500 mt-1">{kpiStats.remedialCount}</p>
        </div>
      </section>

      {/* Grid Input Nilai Komponen */}
      <section className="rounded-lg border border-neutral-300 bg-white shadow-xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-neutral-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-neutral-1000">
              Daftar Nilai Komponen Siswa — {selectedSubjectObj.name || subject} ({className || '-'})
            </h2>
            <p className="text-[11px] text-neutral-700">
              Nilai Akhir dihitung langsung berdasarkan bobot komponen aktif dan disinkronkan ke rekap e-Rapor.
            </p>
          </div>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama / NISN siswa..."
            className="w-full sm:w-64 rounded-md border border-neutral-300 px-3 py-2 text-xs text-neutral-1000 focus:outline-none focus:border-primary-500"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-neutral-100 text-neutral-700 border-b border-neutral-300">
              <tr>
                <th className="px-3 py-3 font-bold w-10 text-center">No</th>
                <th className="px-3 py-3 font-bold min-w-50">Siswa</th>
                {configs.map((cfg) => (
                  <th key={cfg.component_code} className="px-2.5 py-3 font-bold text-center min-w-25">
                    <div className="text-neutral-1000">{cfg.component_code}</div>
                    <div className="text-[10px] font-semibold text-primary-500">{cfg.weight_pct}%</div>
                  </th>
                ))}
                <th className="px-3 py-3 font-bold text-center min-w-24">Nilai Akhir</th>
                <th className="px-3 py-3 font-bold text-center w-20">Predikat</th>
                <th className="px-3 py-3 font-bold text-center w-28">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-300">
              {loadingGrid ? (
                <tr>
                  <td colSpan={configs.length + 5} className="px-4 py-12 text-center text-neutral-700">
                    Memuat data siswa dan rincian komponen nilai...
                  </td>
                </tr>
              ) : computedRows.length === 0 ? (
                <tr>
                  <td colSpan={configs.length + 5} className="px-4 py-12 text-center text-neutral-700">
                    Belum ada data siswa pada kelas {className || 'terpilih'} atau pilih mata pelajaran &amp; kelas terlebih dahulu.
                  </td>
                </tr>
              ) : (
                computedRows.map((row) => (
                  <tr key={row.id} className="hover:bg-primary-50">
                    <td className="px-3 py-2.5 text-center font-semibold text-neutral-700">{row.absenNo}</td>
                    <td className="px-3 py-2.5">
                      <div className="font-bold text-neutral-1000">{row.name}</div>
                      <div className="text-[11px] font-mono text-neutral-700">NISN: {row.nisn}</div>
                    </td>
                    {configs.map((cfg) => {
                      const code = String(cfg.component_code || '').toUpperCase();
                      const val = row.scores ? row.scores[code] ?? '' : '';
                      const isDirty = Boolean(dirtyCells[`${row.id}|${code}`]);
                      return (
                        <td key={`${row.id}-${code}`} className="px-2 py-2 text-center">
                          <input
                            type="number"
                            min="0"
                            max="100"
                            step="0.01"
                            placeholder="-"
                            disabled={isReadOnlyRole}
                            value={val}
                            onChange={(e) => handleCellScoreChange(row.id, code, e.target.value)}
                            className={`w-20 rounded-sm border px-2 py-1.5 text-center text-xs font-bold focus:outline-none focus:border-primary-500 ${
                              isDirty
                                ? 'border-primary-500 bg-primary-100/40 text-primary-800'
                                : 'border-neutral-300 bg-white text-neutral-1000'
                            }`}
                          />
                        </td>
                      );
                    })}
                    <td className="px-3 py-2.5 text-center font-bold text-sm text-neutral-1000">
                      {row.finalScore !== null ? row.finalScore : '-'}
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <span className="inline-flex items-center justify-center w-7 h-7 rounded-full text-xs font-bold bg-primary-100 text-primary-800">
                        {row.predicate}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      {row.finalScore === null ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-neutral-100 text-neutral-700 border border-neutral-300">
                          Belum Dinilai
                        </span>
                      ) : row.isPassed ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-success-50 text-success-800 border border-success-300">
                          Tuntas
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-danger-50 text-danger-500 border border-[#E6B8B3]">
                          Remedial
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Modal Referensi RPP / Perangkat Ajar */}
      {isRppModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-xl border border-neutral-300 bg-white p-6 shadow-xl space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-start justify-between gap-3 shrink-0">
              <div>
                <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary-100 text-primary-800 mb-1">
                  Referensi RPP &amp; Perangkat Pembelajaran ({selectedSubjectObj.name || subject})
                </span>
                <h3 className="text-base font-bold text-neutral-1000">
                  Lihat RPP / Modul Ajar &amp; Samakan Bobot Penilaian
                </h3>
                <p className="text-[11px] text-neutral-700 mt-0.5">
                  Tautan aktif: {sourceDocId ? <span className="font-mono font-bold text-success-500">{sourceDocId}</span> : 'Belum ditautkan'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsRppModalOpen(false)}
                className="text-xs font-bold text-neutral-700 hover:text-neutral-1000 cursor-pointer"
              >
                Tutup ✕
              </button>
            </div>

            <div className="overflow-y-auto space-y-3 pr-1 flex-1">
              {loadingRppDocs ? (
                <p className="text-xs text-neutral-700 py-6 text-center">
                  Memuat RPP &amp; perangkat pembelajaran untuk mapel ini...
                </p>
              ) : rppDocs.length === 0 ? (
                <div className="rounded-lg border border-dashed border-neutral-300 bg-neutral-100 p-6 text-center space-y-2 text-xs text-neutral-700">
                  <p className="font-bold text-neutral-1000">Belum Ada RPP / Perangkat Ajar Terimpan</p>
                  <p>
                    Buat RPP atau Modul Ajar terlebih dahulu pada menu <strong>Perangkat Ajar &amp; AI</strong> agar dapat dijadikan referensi bobot dan capaian saat menilai.
                  </p>
                </div>
              ) : (
                rppDocs.map((doc) => {
                  const parsed = parseDocumentContent(doc.content_json);
                  const weights = parsed.bobot_penilaian || [];
                  const isLinked = sourceDocId === doc.id;
                  return (
                    <div
                      key={doc.id}
                      className={`rounded-lg border p-4 space-y-2.5 ${
                        isLinked ? 'border-primary-500 bg-primary-100/30' : 'border-neutral-300 bg-neutral-100'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded-sm text-[10px] font-bold bg-primary-100 text-primary-800">
                            {doc.doc_type} · Kelas {doc.grade_level}
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white border border-neutral-300 text-neutral-700">
                            {doc.status}
                          </span>
                        </div>
                        <span className="text-[11px] text-neutral-700">Oleh: {doc.teacher_name || 'Guru Mapel'}</span>
                      </div>

                      <h4 className="text-xs font-bold text-neutral-1000">{doc.title}</h4>
                      {parsed.capaian_pembelajaran && (
                        <p className="text-[11px] text-neutral-700 line-clamp-2">
                          <strong>CP:</strong> {parsed.capaian_pembelajaran}
                        </p>
                      )}
                      {Array.isArray(parsed.tujuan_pembelajaran) && parsed.tujuan_pembelajaran.length > 0 && (
                        <p className="text-[11px] text-neutral-700 line-clamp-2">
                          <strong>TP:</strong> {parsed.tujuan_pembelajaran.join(' · ')}
                        </p>
                      )}

                      {weights.length > 0 && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <div className="flex flex-wrap gap-1.5">
                            {weights.map((w) => (
                              <span
                                key={w.component_code}
                                className="px-2 py-0.5 rounded-sm text-[10px] font-bold bg-white border border-neutral-300 text-neutral-1000"
                              >
                                {w.component_code}: {w.weight_pct}%
                              </span>
                            ))}
                          </div>
                          {!isReadOnlyRole && (
                            <button
                              type="button"
                              onClick={() => handleApplyWeightsFromRpp(doc, parsed)}
                              className="px-3 py-1.5 rounded-md bg-primary-500 text-[11px] font-bold text-white hover:bg-primary-700 cursor-pointer"
                            >
                              {isLinked ? 'Terapkan Ulang Bobot Ini' : 'Terapkan Bobot dari RPP Ini'}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            <div className="flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setIsRppModalOpen(false)}
                className="px-4 py-2 rounded-md bg-primary-500 text-xs font-bold text-white hover:bg-primary-700 cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Tarik Nilai CBT */}
      {isCbtModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="w-full max-w-xl rounded-xl border border-neutral-300 bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-secondary-100 text-secondary-1000 mb-1">
                  Integrasi CBT Spenspra Belajar
                </span>
                <h3 className="text-base font-bold text-neutral-1000">
                  Tarik Nilai CBT ke Komponen Rapor
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsCbtModalOpen(false)}
                className="text-xs font-bold text-neutral-700 hover:text-neutral-1000 cursor-pointer"
              >
                Tutup ✕
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                  Target Kolom Komponen
                </label>
                <select
                  value={selectedCbtCompCode}
                  onChange={(e) => {
                    setSelectedCbtCompCode(e.target.value);
                    setSelectedExamId('');
                  }}
                  className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold text-neutral-1000"
                >
                  {configs.map((cfg) => (
                    <option key={cfg.component_code} value={cfg.component_code}>
                      {cfg.component_code} — {cfg.component_label} ({cfg.weight_pct}%)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                  Pilih Ujian CBT
                </label>
                {loadingCbtExams ? (
                  <p className="text-xs text-neutral-700 py-2">Memuat daftar ujian dari server CBT...</p>
                ) : filteredCbtExams.length === 0 ? (
                  <div className="rounded-md border border-neutral-300 bg-neutral-100 p-3 text-xs text-neutral-700">
                    Tidak ditemukan ujian CBT yang cocok untuk komponen {selectedCbtCompCode} pada mata pelajaran ini.
                  </div>
                ) : (
                  <select
                    value={selectedExamId}
                    onChange={(e) => setSelectedExamId(e.target.value)}
                    className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold text-neutral-1000"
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

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsCbtModalOpen(false)}
                className="px-3.5 py-2 rounded-md border border-neutral-300 text-xs font-bold text-neutral-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={!selectedExamId || isPullingCbt}
                onClick={handlePullCbtScores}
                className="px-4 py-2 rounded-md bg-primary-500 text-xs font-bold text-white hover:bg-primary-700 disabled:opacity-50 cursor-pointer"
              >
                {isPullingCbt ? 'Menarik Nilai...' : 'Terapkan ke Tabel'}
              </button>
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
        <div className="rounded-lg border border-neutral-300 bg-white p-8 text-center text-xs text-neutral-700">
          Memuat halaman pengolahan nilai komponen...
        </div>
      }
    >
      <PenilaianKomponenContent />
    </Suspense>
  );
}
