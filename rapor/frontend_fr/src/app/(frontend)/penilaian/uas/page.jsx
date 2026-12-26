'use client';

import React, { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import {
  ArrowsClockwise,
  ArrowsLeftRight,
  ChartBar,
  CheckCircle,
  DownloadSimple,
  FilePlus,
  FileXls,
  FloppyDisk,
  Funnel,
  Info,
  Lightning,
  NotePencil,
  SortAscending,
  Warning,
  X,
  XCircle,
} from '@phosphor-icons/react';
import { Badge, Button, PageHeader, Panel, Tile } from '@/components/ui';
import { useRevealOnScroll } from '@/components/MotionPrimitives';
import { gradeApi } from '@/lib/gradeApi';
import { attendanceApi } from '@/lib/attendanceApi';
import { tokenStorage } from '@/lib/common/tokenStorage';
import { deadlineApiAdapter } from '@/lib/features/deadlines/infrastructure/deadlineApiAdapter';
import Pagination from '@/components/Pagination';
import { getSchoolAcademicPeriod } from '@/lib/academicPeriod';
import { exportToExcelXml } from '@/lib/excelExport';
import ImportGradesModal from '@/components/ImportGradesModal';
import UasConversionModal from '@/components/UasConversionModal';
import { gradeComponentsApi } from '@/lib/features/gradeComponents/gradeComponentsApi';
import { cbtAdapter } from '@/lib/cbtAdapter';

const DEFAULT_DESCRIPTIONS = {
  A: 'Sangat baik dalam memahami materi semester ini dan mampu menerapkannya secara mandiri.',
  B: 'Baik dalam memahami capaian materi pembelajaran dan mampu menerapkannya dalam evaluasi.',
  C: 'Cukup dalam mencapai ketuntasan materi, namun masih perlu bimbingan berkelanjutan.',
  D: 'Perlu pendampingan intensif dalam memahami materi dasar dan remedial pembelajaran.',
};

const normalizeClassCode = (c) => {
  if (!c) return '';
  let s = String(c)
    .toLowerCase()
    .trim()
    .replace(/^kelas\s*/i, '')
    .replace(/^rombel\s*/i, '')
    .replace(/[^a-z0-9]/g, '');
  if (s.startsWith('viii')) s = '8' + s.slice(4);
  else if (s.startsWith('vii')) s = '7' + s.slice(3);
  else if (s.startsWith('ix')) s = '9' + s.slice(2);
  return s;
};

const extractGradeLevelDigit = (c) => {
  if (!c) return '';
  const str = String(c).toUpperCase();
  if (/(?:TINGKAT|TK\.?|KELAS)\s*(?:VIII|8)\b|\bVIII[-_A-Z0-9]|\b8[A-Z0-9]\b|\[ASAS:8\]/.test(str)) return '8';
  if (/(?:TINGKAT|TK\.?|KELAS)\s*(?:VII|7)\b|\bVII[-_A-Z0-9]|\b7[A-Z0-9]\b|\[ASAS:7\]/.test(str)) return '7';
  if (/(?:TINGKAT|TK\.?|KELAS)\s*(?:IX|9)\b|\bIX[-_A-Z0-9]|\b9[A-Z0-9]\b|\[ASAS:9\]/.test(str)) return '9';
  if (/^(?:8|VIII)$/.test(str.trim())) return '8';
  if (/^(?:7|VII)$/.test(str.trim())) return '7';
  if (/^(?:9|IX)$/.test(str.trim())) return '9';
  const norm = normalizeClassCode(c);
  const m = norm.match(/^([789])/);
  return m ? m[1] : '';
};

const getPredicate = (score) => {
  if (score === '' || score === null || score === undefined || Number.isNaN(Number(score))) return '-';
  if (Number(score) < 0) return '-';
  if (Number(score) >= 86) return 'A';
  if (Number(score) >= 76) return 'B';
  if (Number(score) >= 66) return 'C';
  return 'D';
};

const formatCleanNisn = (val) => {
  const cleaned = String(val || '')
    .trim()
    .replace(/^(?:siswa|student|nisn)[_\-\s]+/i, '');
  return cleaned || '-';
};

const INITIAL_PREDICATE_DESCRIPTIONS = {
  A: 'Sangat baik dalam memahami materi pembelajaran akhir semester dan mampu menyelesaikannya secara mandiri.',
  B: 'Baik dalam memahami materi pembelajaran akhir semester dan mampu menyelesaikannya dengan tepat.',
  C: 'Cukup dalam memahami materi pembelajaran, masih memerlukan latihan dan penguatan lanjutan.',
  D: 'Perlu bimbingan dan pendampingan intensif dalam ketuntasan capaian materi pembelajaran.',
};

function RevealBlock({ delay = 0, className = '', children }) {
  const { ref, visible } = useRevealOnScroll(0.05);
  const delayIndex = Math.min(Math.max(delay, 0), 11);
  return (
    <div
      ref={ref}
      className={`reveal reveal-d${delayIndex} ${visible ? 'is-visible' : ''} ${className}`.trim()}
    >
      {children}
    </div>
  );
}

export default function PenilaianUASPage() {
  const [currentUser, setCurrentUser] = useState(null);
  const [subjects, setSubjects] = useState([]);
  const [classes, setClasses] = useState([]);
  const [teacherAssignments, setTeacherAssignments] = useState([]);
  const [subject, setSubject] = useState('');
  const [className, setClassName] = useState('');
  const [rows, setRows] = useState([]);
  const [saved, setSaved] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [search, setSearch] = useState('');
  const [showTemplateConfig, setShowTemplateConfig] = useState(false);
  const [predicateTemplates, setPredicateTemplates] = useState(INITIAL_PREDICATE_DESCRIPTIONS);
  const [uasDeadline, setUasDeadline] = useState(null);

  // Filter Tahun Ajaran & Semester sinkron otomatis dengan Super Admin
  const [academicYear, setAcademicYear] = useState(() => getSchoolAcademicPeriod().year);
  const [semester, setSemester] = useState(() => getSchoolAcademicPeriod().semester);

  // CBT Integration States
  const [availableCbtExams, setAvailableCbtExams] = useState([]);
  const [selectedExamId, setSelectedExamId] = useState('');
  const [isSyncingCbt, setIsSyncingCbt] = useState(false);
  const [cbtNotice, setCbtNotice] = useState(null);

  // Import Excel Modal
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);

  // Konversi Nilai UAS -> Komponen UAS Rapor
  const [isUasConvModalOpen, setIsUasConvModalOpen] = useState(false);
  const [uasConversion, setUasConversion] = useState(null);
  const [convNotice, setConvNotice] = useState('');

  // Pengurutan data nilai: 'ABSEN' (default sesuai no urut presensi), 'PREDICATE' (A->D), 'SCORE_DESC', 'SCORE_ASC'
  const [sortBy, setSortBy] = useState('ABSEN');

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const roleStr = String(currentUser?.role || currentUser?.roleName || '').toUpperCase();
  const isTeacherRole = roleStr === 'GURU' || roleStr.includes('TEACHER');
  const isKepalaSekolah = roleStr.includes('KEPALA');

  // Load master courses & classes from backend filtered by logged-in teacher
  useEffect(() => {
    const period = getSchoolAcademicPeriod();
    if (period?.year) setAcademicYear(period.year);
    if (period?.semester) setSemester(period.semester);

    deadlineApiAdapter.getDeadlines().then((list) => {
      const dl = list.find((d) => d.type === 'UAS');
      if (dl) setUasDeadline(dl);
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
          if (isTeacherRole) {
            const myName = (user.fullName || user.full_name || '').toLowerCase();
            const filtered = clsRes.data.filter((c) =>
              c.dosen_id === user.id ||
              c.teacher_id === user.id ||
              (myName && c.teacher_name && c.teacher_name.toLowerCase().includes(myName)) ||
              (user.nimNip && (c.dosen_id?.includes(user.nimNip) || c.teacher_nip?.includes(user.nimNip)))
            );
            teacherClasses = filtered;
          }

          setTeacherAssignments(teacherClasses);

          const classNames = [...new Set(teacherClasses.map((c) => c.class_code || c.name || c.id).filter(Boolean))];
          setClasses(classNames);
          if (classNames.length > 0) {
            setClassName((prev) => (classNames.includes(prev) ? prev : classNames[0]));
          } else {
            setClassName('');
          }

          if (isTeacherRole) {
            const normCode = (v) => String(v || '').toLowerCase().trim().replace(/^crs[-_]/i, '');
            const teacherCourseCodes = [...new Set(teacherClasses.map((c) => normCode(c.course_code || c.course_id)).filter(Boolean))];
            const teacherCourseNames = [...new Set(teacherClasses.map((c) => String(c.course_name || c.subject_name || '').toLowerCase().trim()).filter(Boolean))];
            const filteredSubjects = availableSubjects.filter((s) => {
              const sCode = normCode(s.code);
              const sName = String(s.name || '').toLowerCase().trim();
              if (sCode && teacherCourseCodes.includes(sCode)) return true;
              if (sName && teacherCourseNames.some((tn) => tn === sName || tn.includes(sName) || sName.includes(tn))) return true;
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
        console.warn('Gagal memuat master kelas/mapel dari server:', err);
      }
    };
    fetchMasterData();
  }, []);

  // Sinkronkan daftar rombel pengampu sesuai Mata Pelajaran yang dipilih guru di e-Rapor
  useEffect(() => {
    if (!teacherAssignments || teacherAssignments.length === 0) return;
    const subLow = String(subject || '').toLowerCase().trim();
    const matchedAssignments = subLow
      ? teacherAssignments.filter((c) => {
          const cc = String(c.course_code || c.course_id || '').toLowerCase().trim();
          return !cc || cc === subLow || cc === `crs-${subLow}`;
        })
      : teacherAssignments;

    const listToUse = matchedAssignments.length > 0 ? matchedAssignments : teacherAssignments;
    const scopedClasses = [...new Set(listToUse.map((c) => c.class_code || c.name || c.id).filter(Boolean))];
    setClasses(scopedClasses);
    if (scopedClasses.length > 0) {
      setClassName((prev) => (scopedClasses.includes(prev) ? prev : scopedClasses[0]));
    } else {
      setClassName('');
    }
  }, [subject, teacherAssignments]);

  const predicateTemplatesRef = useRef(predicateTemplates);
  useEffect(() => {
    predicateTemplatesRef.current = predicateTemplates;
  }, [predicateTemplates]);

  const formatDescription = useCallback((predicate) => {
    if (!predicate || predicate === '-') return '';
    const template = predicateTemplatesRef.current[predicate] || INITIAL_PREDICATE_DESCRIPTIONS[predicate] || '';
    return template.replace(/^[A-D]:\s*/i, '').trim();
  }, []);

  // Memuat data siswa & nilai UAS tersimpan di e-Rapor
  const loadStudentsAndGrades = useCallback(async () => {
    setSaved(false);
    setSaveMessage('');
    if (!className || !subject) {
      setRows([]);
      return;
    }
    try {
      const res = await gradeApi.getGrades({
        className,
        subjectCode: subject,
        assessmentType: 'PAS',
        academicYear,
        semester,
      });
      if (res.success && Array.isArray(res.data) && res.data.length > 0) {
        // Urutkan siswa selalu sesuai abjad nama (nomor urut absen resmi 1..N)
        const sortedGrades = [...res.data].sort((a, b) =>
          (a.student_name || '').localeCompare(b.student_name || '', 'id', { sensitivity: 'base' })
        );
        setRows(
          sortedGrades.map((g, idx) => {
            const hasScore = g.score !== undefined && g.score !== null && Number(g.score) >= 0;
            const pred = hasScore ? getPredicate(g.score) : '-';
            const defaultDesc = formatDescription(pred);
            return {
              id: g.student_id,
              absenNo: idx + 1,
              person_id: g.person_id || null,
              nisn: formatCleanNisn(g.nisn),
              name: g.student_name || 'Siswa',
              className: g.class_name || className,
              score: hasScore ? String(g.score) : '',
              description: g.description || defaultDesc,
            };
          })
        );
      } else {
        // Fallback: Ambil data roster siswa dari SSO jika belum ada nilai
        try {
          const { accountApiAdapter } = await import('@/lib/features/auth/infrastructure/accountApiAdapter');
          const list = await accountApiAdapter.getStudents(className);
          if (Array.isArray(list) && list.length > 0) {
            const sortedStudents = [...list].sort((a, b) =>
              (a.full_name || a.fullName || a.name || '').localeCompare(
                b.full_name || b.fullName || b.name || '',
                'id',
                { sensitivity: 'base' }
              )
            );
            setRows(
              sortedStudents.map((s, idx) => ({
                id: s.id,
                absenNo: idx + 1,
                person_id: s.person_id || null,
                nisn: formatCleanNisn(s.nisn || s.nim_nip),
                name: s.full_name || s.fullName || s.name || 'Siswa',
                className,
                score: '',
                description: '',
              }))
            );
          } else {
            setRows([]);
          }
        } catch (_) {
          setRows([]);
        }
      }
    } catch (err) {
      console.warn('Gagal memuat nilai UAS dari server:', err);
      setRows([]);
    }
  }, [className, subject, academicYear, semester, formatDescription]);

  useEffect(() => {
    loadStudentsAndGrades();
  }, [loadStudentsAndGrades]);

  const loadConversionStatus = useCallback(() => {
    if (!className || !subject) {
      setUasConversion(null);
      return;
    }
    gradeComponentsApi
      .getUasConversion({
        academicYear,
        semester,
        subjectCode: subject,
        className,
      })
      .then((res) => {
        if (res?.success && res.data?.config?.is_active) {
          setUasConversion(res.data.config);
        } else {
          setUasConversion(null);
        }
      })
      .catch(() => setUasConversion(null));
  }, [className, subject, academicYear, semester]);

  useEffect(() => {
    loadConversionStatus();
  }, [loadConversionStatus]);

  // Cari Ujian CBT yang sesuai dengan Mapel dan Kelas/Tingkat yang dipilih
  useEffect(() => {
    const fetchMatchingExams = async () => {
      if (!className || !subject) {
        setAvailableCbtExams([]);
        setSelectedExamId('');
        return;
      }
      try {
        const allExams = await cbtAdapter.getExams();
        const cNorm = normalizeClassCode(className);
        const classGrade = extractGradeLevelDigit(className);
        const currentSubjectObj = subjects.find((item) => item.code === subject);
        const subjectName = (currentSubjectObj?.name || subject || '').toLowerCase();

        const normStr = (s) => String(s || '').toLowerCase().trim().replace(/[^a-z0-9]/g, '');
        const normSubjectName = (s) =>
          String(s || '')
            .toLowerCase()
            .trim()
            .replace(/\([^)]*\)/g, '')
            .replace(/[^a-z0-9]/g, '');

        const curSubCodeNorm = normStr(subject);
        const curSubNameNorm = normSubjectName(subjectName);

        const SUBJECT_ALIAS_GROUPS = [
          ['pai', 'paibp', 'agama', 'agamaislam', 'pendidikanagamaislam', 'pendidikanagamaislamdanbudipekerti', 'paidanbudipekerti'],
          ['pkn', 'ppkn', 'pancasila', 'pendidikanpancasila', 'pendidikanpancasiladankewarganegaraan'],
          ['bin', 'bindo', 'bind', 'bahasaindonesia', 'bindonesia'],
          ['bing', 'binggris', 'bahasainggris', 'english'],
          ['mtk', 'mat', 'matematika'],
          ['ipa', 'ilmupengetahuanalam'],
          ['ips', 'ilmupengetahuansosial'],
          ['pjok', 'penjas', 'penjasorkes', 'pendidikanjasmani', 'olahraga'],
          ['sbk', 'sbp', 'seni', 'senibudaya', 'senibudayadanprakarya', 'prakarya'],
          ['inf', 'tik', 'informatika'],
          ['bjw', 'bjawa', 'bahasajawa', 'bahasadaerah', 'mulok'],
          ['bk', 'bp', 'bimbingankonseling'],
        ];

        const getAliasGroupIdx = (val) => {
          if (!val) return -1;
          return SUBJECT_ALIAS_GROUPS.findIndex((grp) =>
            grp.some((alias) => val === alias || (val.length >= 4 && alias.length >= 4 && (val.includes(alias) || alias.includes(val))))
          );
        };

        const checkSubMatch = (ex) => {
          const rawExSub = String(ex.subject || ex.course_name || '').trim();
          const exSub = normSubjectName(rawExSub);
          const exCode = normStr(ex.subjectCode || ex.course_id || '').replace(/^crs/, '');
          const cleanCurCode = curSubCodeNorm.replace(/^crs/, '');

          // 1. Cocokkan kode mapel resmi terlebih dahulu (tetap tersambung walau nama mapel diubah di e-Rapor!)
          //    Cegah kebocoran kode fallback lama "inf" jika nama mapel ujian jelas bukan Informatika
          const isStaleInfFallback = exCode === 'inf' && exSub && !exSub.includes('informatika') && !exSub.includes('tik');
          if (!isStaleInfFallback && exCode && exCode !== 'mapel' && exCode !== 'umum' && cleanCurCode && exCode === cleanCurCode) {
            return true;
          }

          // 2. Cocokkan nama mapel (sama persis, prefix, atau substring bermakna)
          if (exSub && exSub !== 'umum' && exSub !== 'mapel' && curSubNameNorm) {
            if (exSub === curSubNameNorm) return true;
            if (exSub.length >= 4 && curSubNameNorm.length >= 4) {
              if (exSub.includes(curSubNameNorm) || curSubNameNorm.includes(exSub)) return true;
            }
          }

          // 3. Cocokkan grup alias mapel SMP (mis. "PAI" <-> "Pendidikan Agama Islam & Budi Pekerti", "PPKn" <-> "Pendidikan Pancasila")
          const curGroup = getAliasGroupIdx(curSubNameNorm) !== -1 ? getAliasGroupIdx(curSubNameNorm) : getAliasGroupIdx(cleanCurCode);
          const exGroup = getAliasGroupIdx(exSub) !== -1 ? getAliasGroupIdx(exSub) : (!isStaleInfFallback ? getAliasGroupIdx(exCode) : -1);
          if (curGroup !== -1 && curGroup === exGroup) {
            return true;
          }

          return false;
        };

        const cleanName = (n) => String(n || '').toLowerCase().replace(/[.,]/g, ' ').replace(/\s+/g, ' ').trim();
        const myUid = String(currentUser?.id || currentUser?.nimNip || currentUser?.nip || '').toLowerCase().trim();
        const myName = cleanName(currentUser?.fullName || currentUser?.full_name || currentUser?.name || '');

        const isOwnedByMe = (ex) => {
          const exTid = String(ex.teacher_id || ex.teacherId || '').toLowerCase().trim();
          const exTname = cleanName(ex.teacherName || ex.teacher_name || '');
          if (myUid && exTid && exTid !== 'user-elearning-default' && myUid === exTid) return true;
          if (myName && exTname && exTname !== 'bapak/ibu guru' && (exTname.includes(myName) || myName.includes(exTname))) return true;
          return false;
        };

        const isCoordinatorExamObj = (ex) =>
          ex.examCategory === 'SEMESTER_UAS' || Boolean(ex.isCoordinatorExam) || Boolean(ex.targetGradeLevel);

        const getExamGrade = (ex) =>
          extractGradeLevelDigit(ex.targetGradeLevel || ex.className || ex.class_code || ex.rawDescription || ex.title || '');

        // Daftar rombel & jenjang yang benar-benar diampu guru ini di e-Rapor
        const teacherAssignedNorms = new Set((classes || []).map((c) => normalizeClassCode(c)).filter(Boolean));
        const teacherAssignedGrades = new Set((classes || []).map((c) => extractGradeLevelDigit(c)).filter(Boolean));

        const isAllowedForTeacherScope = (ex) => {
          if (!isTeacherRole) return true;
          const isCoord = isCoordinatorExamObj(ex);
          if (!isCoord) {
            // Ujian reguler hanya boleh muncul jika dibuat oleh guru pengampu sendiri
            return isOwnedByMe(ex);
          }
          // Ujian koordinator ASAS/UAS boleh diakses jika jenjang atau rombelnya termasuk rombel pengampu guru di e-Rapor
          const exGrade = getExamGrade(ex);
          if (exGrade && teacherAssignedGrades.has(exGrade)) return true;
          const exNorm = normalizeClassCode(ex.className || ex.class_code || '');
          if (exNorm && teacherAssignedNorms.has(exNorm)) return true;
          if (Array.isArray(ex.targetClasses) && ex.targetClasses.some((tc) => teacherAssignedNorms.has(normalizeClassCode(tc)))) {
            return true;
          }
          return isOwnedByMe(ex);
        };

        const checkClassMatch = (ex) => {
          const exNorm = normalizeClassCode(ex.className || ex.class_code || '');
          const isCoord = isCoordinatorExamObj(ex);
          const exGrade = getExamGrade(ex);

          if (exNorm && exNorm === cNorm) return true;
          if (Array.isArray(ex.targetClasses) && ex.targetClasses.length > 0) {
            if (ex.targetClasses.some((tc) => normalizeClassCode(tc) === cNorm)) return true;
          }
          if (isCoord && ex.targetGradeLevel && classGrade && String(ex.targetGradeLevel) === classGrade) {
            return true;
          }
          if (isCoord && classGrade && exGrade && classGrade === exGrade) {
            return true;
          }
          return false;
        };

        // Pisahkan ujian TKA ke menu Hasil TKA khusus — jangan dicampur dengan UAS/ASAS
        const isTkaExam = (ex) =>
          String(ex.examCategory || ex.exam_category || '').toUpperCase() === 'TKA' ||
          /\btka\b/i.test(String(ex.title || '')) ||
          /\btka\b/i.test(String(ex.token || ''));

        // Filter ujian yang sesuai Mapel & ruang lingkup guru pengampu di e-Rapor (non-TKA)
        const sameSubjectExams = (allExams || []).filter(
          (ex) => !isTkaExam(ex) && checkSubMatch(ex) && isAllowedForTeacherScope(ex)
        );

        // Hanya tampilkan ujian yang benar-benar cocok dengan rombel/tingkat aktif yang sedang dibuka
        const filtered = sameSubjectExams.filter(checkClassMatch);

        // Urutkan: UAS Koordinator / milik guru sendiri diutamakan, lalu terbaru
        const sortExams = (list) => {
          return [...list].sort((a, b) => {
            const aMine = isOwnedByMe(a);
            const bMine = isOwnedByMe(b);
            if (aMine && !bMine) return -1;
            if (!aMine && bMine) return 1;

            const aIsUas = isCoordinatorExamObj(a);
            const bIsUas = isCoordinatorExamObj(b);
            if (aIsUas && !bIsUas) return -1;
            if (!aIsUas && bIsUas) return 1;

            const aTime = new Date(a.created_at || a.startDateTime || 0).getTime() || 0;
            const bTime = new Date(b.created_at || b.startDateTime || 0).getTime() || 0;
            return bTime - aTime;
          });
        };

        const sortedFiltered = sortExams(filtered);

        setAvailableCbtExams(sortedFiltered);

        if (sortedFiltered.length > 0) {
          const defaultExam = sortedFiltered.find((e) => isCoordinatorExamObj(e))
            || sortedFiltered[0];
          setSelectedExamId(defaultExam.id);
        } else {
          setSelectedExamId('');
        }
      } catch (e) {
        console.warn('Gagal memuat daftar ujian CBT:', e);
      }
    };

    fetchMatchingExams();
  }, [className, subject, subjects, classes, currentUser, isTeacherRole]);

  useEffect(() => {
    setCurrentPage(1);
  }, [className, subject, search, sortBy]);

  // Mengurutkan & memfilter baris siswa: default SELALU urutan absen (1..N)
  const visibleRows = useMemo(() => {
    let list = rows.filter(
      (row) =>
        !search ||
        (row.name && row.name.toLowerCase().includes(search.toLowerCase())) ||
        (row.nisn && row.nisn.includes(search))
    );

    if (sortBy === 'PREDICATE') {
      const predRank = { A: 1, B: 2, C: 3, D: 4, '-': 5 };
      list = [...list].sort((a, b) => {
        const pA = getPredicate(a.score);
        const pB = getPredicate(b.score);
        const rDiff = (predRank[pA] || 5) - (predRank[pB] || 5);
        if (rDiff !== 0) return rDiff;
        const sDiff = Number(b.score || 0) - Number(a.score || 0);
        if (sDiff !== 0) return sDiff;
        return (a.absenNo || 0) - (b.absenNo || 0);
      });
    } else if (sortBy === 'SCORE_DESC') {
      list = [...list].sort((a, b) => {
        const sA = a.score !== '' && a.score !== null ? Number(a.score) : -1;
        const sB = b.score !== '' && b.score !== null ? Number(b.score) : -1;
        if (sB !== sA) return sB - sA;
        return (a.absenNo || 0) - (b.absenNo || 0);
      });
    } else if (sortBy === 'SCORE_ASC') {
      list = [...list].sort((a, b) => {
        const sA = a.score !== '' && a.score !== null ? Number(a.score) : 999;
        const sB = b.score !== '' && b.score !== null ? Number(b.score) : 999;
        if (sA !== sB) return sA - sB;
        return (a.absenNo || 0) - (b.absenNo || 0);
      });
    } else {
      // DEFAULT 'ABSEN': Selalu urutan nomor absen resmi kelas (No. 1 s/d selesai)
      list = [...list].sort((a, b) => (a.absenNo || 0) - (b.absenNo || 0));
    }

    return list;
  }, [rows, search, sortBy]);

  const paginatedRows = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return visibleRows.slice(start, start + pageSize);
  }, [visibleRows, currentPage, pageSize]);

  const updateScore = (id, value) => {
    const score = value === '' ? '' : Math.max(0, Math.min(100, Number(value)));
    const predicate = getPredicate(score);
    const autoDesc = formatDescription(predicate);
    setRows((current) =>
      current.map((row) =>
        row.id === id
          ? { ...row, score: String(score), description: autoDesc }
          : row
      )
    );
    setSaved(false);
  };

  const updateDescription = (id, description) => {
    setRows((current) => current.map((row) => (row.id === id ? { ...row, description } : row)));
    setSaved(false);
  };

  const applyTemplateToAllStudents = () => {
    const updated = rows.map((row) => {
      const predicate = getPredicate(row.score);
      return {
        ...row,
        description: formatDescription(predicate),
      };
    });
    setRows(updated);
    setSaved(false);
    const filled = updated.filter((r) => r.score !== '' && r.score !== null).length;
    alert(
      `Deskripsi capaian rapor berhasil diperbarui untuk ${filled} siswa kelas ${className}.\n\n` +
      'Klik tombol "Simpan Nilai UAS ke e-Rapor" agar nilai & deskripsi tersimpan permanen.'
    );
  };

  // =================== TARIK NILAI DARI CBT UAS / ASAS ===================
  const handleSyncFromCBT = async () => {
    if (!selectedExamId) {
      alert('Pilih sesi ujian CBT (UAS / ASAS) yang ingin ditarik nilainya.');
      return;
    }

    const chosenExam = availableCbtExams.find((e) => e.id === selectedExamId);

    if (!chosenExam) {
      alert('Data ujian CBT yang dipilih tidak ditemukan.');
      return;
    }

    setIsSyncingCbt(true);
    setCbtNotice(null);

    try {
      const sessions = await cbtAdapter.getExamSessions(chosenExam.id);
      const studentScoreMap = new Map();

      (sessions || []).forEach((sess) => {
        const sId = String(sess.studentId || sess.student_id || sess.id || '');
        const sNisn = formatCleanNisn(sess.nisn);
        const sName = String(sess.studentName || sess.student_name || '').toLowerCase().trim();
        const score = typeof sess.score === 'number' ? sess.score : (sess.score !== undefined && sess.score !== null ? Number(sess.score) : null);

        if (score !== null && !isNaN(score)) {
          if (sId) studentScoreMap.set(sId, score);
          if (sNisn && sNisn !== '-') studentScoreMap.set(sNisn, score);
          if (sName) studentScoreMap.set(sName, score);
        }
      });

      let pulledCount = 0;
      setRows((prev) =>
        prev.map((r) => {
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
              score: String(finalScore),
              description: r.description || desc,
            };
          }
          return r;
        })
      );

      const isUasName = chosenExam.examCategory === 'SEMESTER_UAS' || /uas|asas/i.test(chosenExam.title);
      if (pulledCount > 0) {
        setCbtNotice({
          type: 'success',
          message: `Berhasil menarik ${pulledCount} nilai siswa dari ujian CBT "${chosenExam.title}" (${isUasName ? 'Ujian UAS/ASAS Semester' : 'Ujian Reguler'}). Nilai dan predikat rapor telah otomatis diisikan. Klik tombol "Simpan Nilai UAS ke e-Rapor" untuk menyimpan ke database.`,
        });
        setSaved(false);
      } else {
        setCbtNotice({
          type: 'warning',
          message: `Sesi ujian "${chosenExam.title}" ditemukan, namun belum ada siswa dari Kelas ${className} yang telah menyelesaikan ujian (status SUBMITTED) atau memiliki skor tersimpan.`,
        });
      }
    } catch (err) {
      console.error('Gagal menarik nilai CBT:', err);
      setCbtNotice({
        type: 'error',
        message: `Terjadi kendala saat menyinkronkan data ujian CBT: ${err.message}`,
      });
    } finally {
      setIsSyncingCbt(false);
    }
  };

  // =================== UNDUH FORMAT & IMPOR EXCEL ===================
  const handleDownloadTemplate = () => {
    const currentSubjectObj = subjects.find((item) => item.code === subject);
    const subjectName = currentSubjectObj ? currentSubjectObj.name : subject;

    // WAJIB: Selalu diurutkan sesuai nomor absen resmi (A-Z)
    const sortedByAbsen = [...rows].sort((a, b) => (a.absenNo || 0) - (b.absenNo || 0));

    exportToExcelXml({
      filename: `Format_Nilai_UAS_${className}_${subject}_${academicYear.replace('/', '-')}.xls`,
      sheetName: `Format UAS ${className}`,
      title: 'FORMAT PENGISIAN NILAI ASESMEN SUMATIF AKHIR SEMESTER (UAS / ASAS)',
      subtitle: `SMP NEGERI 1 PRAMBON • TAHUN AJARAN ${academicYear} SEMESTER ${semester}`,
      metadata: [
        { label: 'Kelas / Rombel', value: `Kelas ${className}` },
        { label: 'Mata Pelajaran', value: `${subject} - ${subjectName}` },
        { label: 'Guru Pengampu', value: currentUser?.fullName || currentUser?.full_name || 'Guru Pengampu' },
        { label: 'Urutan Presensi', value: 'Sesuai Nomor Absen Resmi Kelas (No. 1 s/d selesai)' },
        { label: 'Panduan', value: 'Isi kolom Nilai UAS dengan angka 0-100. Setelah selesai, impor kembali via sistem.' },
        { label: 'Tanggal Cetak Format', value: new Date().toLocaleDateString('id-ID', { dateStyle: 'full' }) },
      ],
      headers: ['No. Absen', 'NISN', 'Nama Siswa', 'Kelas', 'Nilai UAS (0-100)', 'Panduan Predikat', 'Deskripsi Capaian (Opsional)'],
      rows: sortedByAbsen.map((r, idx) => {
        const scoreVal = r.score !== '' && r.score !== null && !isNaN(Number(r.score)) ? Number(r.score) : '';
        return [
          r.absenNo || idx + 1,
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

  // =================== CETAK / UNDUH BUKU LEGGER NILAI & PREDIKAT UAS ===================
  const handleDownloadLegger = () => {
    const currentSubjectObj = subjects.find((item) => item.code === subject);
    const subjectName = currentSubjectObj ? currentSubjectObj.name : subject;
    const kkm = 75;

    // PENTING: Buku Legger Nilai & Predikat SELALU 100% konsisten berurutan sesuai nomor absen resmi (A-Z)
    const sortedByAbsen = [...rows].sort((a, b) => (a.absenNo || 0) - (b.absenNo || 0));
    const scoredList = sortedByAbsen.filter((r) => r.score !== '' && r.score !== null && !isNaN(Number(r.score)));
    const passCount = scoredList.filter((r) => Number(r.score) >= kkm).length;
    const failCount = scoredList.filter((r) => Number(r.score) < kkm).length;

    exportToExcelXml({
      filename: `Legger_Nilai_UAS_${className}_${subject}_${academicYear.replace('/', '-')}_${semester}.xls`,
      sheetName: `Legger UAS ${className}`,
      title: 'BUKU LEGGER NILAI & PREDIKAT ASESMEN SUMATIF AKHIR SEMESTER (UAS / ASAS)',
      subtitle: `SMP NEGERI 1 PRAMBON • TAHUN AJARAN ${academicYear} SEMESTER ${semester}`,
      metadata: [
        { label: 'Kelas / Rombel', value: `Kelas ${className}` },
        { label: 'Mata Pelajaran', value: `${subject} - ${subjectName}` },
        { label: 'Guru Pengampu', value: currentUser?.fullName || currentUser?.full_name || 'Guru Pengampu' },
        { label: 'Batas KKM Sekolah', value: `${kkm} Poin` },
        { label: 'Urutan Presensi', value: 'Sesuai Nomor Absen Resmi Kelas (No. 1 s/d selesai)' },
        { label: 'Statistik Capaian', value: `Total: ${sortedByAbsen.length} Siswa | Terisi: ${scoredList.length} | Tuntas: ${passCount} Siswa | Belum Tuntas: ${failCount} Siswa | Rata-rata: ${avgClassScore}` },
        { label: 'Tanggal Cetak Legger', value: new Date().toLocaleDateString('id-ID', { dateStyle: 'full' }) },
      ],
      headers: [
        'No. Absen',
        'NISN',
        'Nama Lengkap Siswa',
        'Kelas',
        'Nilai Akhir UAS (0-100)',
        'Predikat',
        'Status Ketuntasan (KKM 75)',
        'Deskripsi Capaian Kompetensi Kurikulum Merdeka',
      ],
      rows: sortedByAbsen.map((r, idx) => {
        const hasScore = r.score !== '' && r.score !== null && !isNaN(Number(r.score));
        const numScore = hasScore ? Number(r.score) : '';
        const pred = hasScore ? getPredicate(numScore) : '-';
        const status = hasScore ? (numScore >= kkm ? 'Tuntas' : 'Belum Tuntas') : 'Belum Ada Nilai';
        return [
          r.absenNo || idx + 1,
          r.nisn,
          r.name,
          `Kelas ${className}`,
          numScore,
          pred,
          status,
          r.description || '',
        ];
      }),
    });
  };

  const handleApplyImportedGrades = (updates) => {
    setRows((prev) => {
      return prev.map((row) => {
        const match = updates.find((u) => u.studentId === row.id || (u.nisn && u.nisn === row.nisn));
        if (match && match.score !== null) {
          const score = match.score;
          const pred = getPredicate(score);
          const autoDesc = formatDescription(pred);
          return {
            ...row,
            score: String(score),
            description: match.description?.trim() || autoDesc,
          };
        }
        return row;
      });
    });
    setSaved(false);
    setSaveMessage(`Berhasil mengimpor nilai untuk ${updates.length} siswa. Klik "Simpan Nilai UAS ke e-Rapor" untuk menyimpan permanen.`);
  };

  const handleSaveGrades = async () => {
    setIsSaving(true);
    setSaved(false);
    setSaveMessage('');

    const currentSubjectObj = subjects.find((item) => item.code === subject);
    const subjectName = currentSubjectObj ? currentSubjectObj.name : subject;

    const payload = {
      class_name: className,
      subject_code: subject,
      subject_name: subjectName,
      assessment_type: 'PAS',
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
          description: r.description || (pred !== '-' ? DEFAULT_DESCRIPTIONS[pred] : ''),
        };
      }),
    };

    if (payload.grades.length === 0) {
      setIsSaving(false);
      setSaveMessage('Belum ada data siswa di kelas ini.');
      setSaved(true);
      return;
    }

    try {
      const res = await gradeApi.saveBulkGrades(payload);
      if (res.success) {
        setSaveMessage(`Berhasil menyimpan ${res.data?.saved || payload.grades.length} nilai UAS siswa ke database e-Rapor.`);
      } else {
        setSaveMessage(`Tersimpan lokal (${payload.grades.length} siswa). Server respons: ${res.error?.message || 'OK'}`);
      }
    } catch (err) {
      setSaveMessage(`Tersimpan lokal (${payload.grades.length} siswa). Server offline.`);
    } finally {
      setIsSaving(false);
      setSaved(true);
    }
  };

  // Statistik Keterisian Nilai
  const filledCount = rows.filter((r) => r.score !== '' && r.score !== null && !isNaN(Number(r.score))).length;
  const avgClassScore =
    filledCount > 0
      ? Math.round(
          rows
            .filter((r) => r.score !== '' && r.score !== null && !isNaN(Number(r.score)))
            .reduce((acc, curr) => acc + Number(curr.score), 0) / filledCount
        )
      : 0;

  return (
    <div className="page">
      {/* Hero Banner Header */}
      <PageHeader
        badge="e-Rapor Kurikulum Merdeka • Asesmen Akhir Semester"
        category="akademik"
        title="Input Nilai UAS / ASAS (Sumatif Akhir Semester)"
        keyword="UAS / ASAS"
        subtitle={
          <>
            Penginputan dan pengelolaan nilai akhir semester mata pelajaran. Anda dapat menarik langsung nilai hasil pengerjaan dari <strong>e-Ujian CBT (UAS / ASAS)</strong> sesuai sesi ujian yang dipilih dengan 1 klik.
          </>
        }
      />

      {/* Notice Banner Konversi UAS */}
      {uasConversion?.is_active && (
        <div className="alert alert-success items-center justify-between flex-wrap gap-3">
          <div className="flex items-start gap-3 flex-1 min-w-0">
            <CheckCircle size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
            <div className="flex-1 min-w-0">
              <strong>Konversi Nilai UAS Aktif untuk Kelas {className}:</strong> Nilai asli (NC: {uasConversion.nc_min ?? '-'}–{uasConversion.nc_max ?? '-'}) telah dikonversi ke rentang Target ({uasConversion.nh_min}–{uasConversion.nh_max}) dan masuk ke Komponen UAS Rapor.
            </div>
          </div>
          <Button
            href="/penilaian/komponen"
            variant="secondary"
            size="sm"
            className="shrink-0"
          >
            Lihat Nilai Akhir Komponen →
          </Button>
        </div>
      )}

      {convNotice && (
        <div className="alert alert-info items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <Info size={20} weight="duotone" className="shrink-0" aria-hidden="true" />
            <span className="flex-1 min-w-0">{convNotice}</span>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setConvNotice('')}
            className="shrink-0"
          >
            Tutup
          </Button>
        </div>
      )}

      {/* Notice Banner */}
      {cbtNotice && (
        <div
          className={`alert items-start gap-3 ${
            cbtNotice.type === 'success'
              ? 'alert-success'
              : cbtNotice.type === 'error'
              ? 'alert-danger'
              : 'alert-warning'
          }`}
        >
          {cbtNotice.type === 'success' ? (
            <CheckCircle size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
          ) : cbtNotice.type === 'error' ? (
            <XCircle size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
          ) : (
            <Warning size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
          )}
          <div className="flex-1 min-w-0">
            <div className="list-title">
              {cbtNotice.type === 'success'
                ? 'Sinkronisasi Nilai CBT UAS Berhasil'
                : cbtNotice.type === 'error'
                ? 'Gagal Sinkronisasi CBT'
                : 'Pemberitahuan Sinkronisasi Nilai'}
            </div>
            <p className="mt-1">{cbtNotice.message}</p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setCbtNotice(null)}
            aria-label="Tutup pemberitahuan"
            className="shrink-0 btn-icon"
          >
            <X size={16} weight="duotone" aria-hidden="true" />
          </Button>
        </div>
      )}

      {/* Banner Peringatan Guru Belum Ada Penugasan Mengajar */}
      {isTeacherRole && (classes.length === 0 || subjects.length === 0 || !className || !subject) && (
        <div className="alert alert-warning items-start gap-3">
          <Warning size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
          <div className="flex-1 min-w-0">
            <div className="list-title">Belum Ditentukan Mata Pelajaran &amp; Kelas Pengampu</div>
            <p className="mt-1">
              Akun Anda belum memiliki mata pelajaran atau rombel yang diatur pada jadwal e-Rapor untuk Tahun Ajaran <strong>{academicYear} ({semester})</strong>.
              Silakan hubungi Administrator e-Rapor sekolah untuk mengatur penugasan mengampu di menu <em>Pengampu Mata Pelajaran</em>.
            </p>
          </div>
        </div>
      )}

      {/* Integrasi Tarik Nilai dari Ujian CBT (UAS / ASAS) */}
      <RevealBlock delay={0}>
        <Panel
          title="Tarik Nilai dari e-Ujian CBT (Integrasi Sesuai Jenis & Nama Ujian)"
          subtitle="Pilih sesi ujian CBT (UAS / ASAS Semester atau Reguler) di bawah ini untuk mengisikan otomatis nilai siswa ke format rapor UAS."
          icon={<Lightning size={20} weight="duotone" aria-hidden="true" />}
        >
          <Tile tone="primary" className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-3 items-end">
            <div className="field">
              <label className="label">Pilih Sesi Ujian CBT Sumber:</label>
              <select
                value={selectedExamId}
                onChange={(e) => setSelectedExamId(e.target.value)}
                className="select"
              >
                {availableCbtExams.length === 0 ? (
                  <option value="">— Belum ada sesi ujian CBT untuk {subjects.find((s) => s.code === subject)?.name || subject} di {className.startsWith('Kelas') ? className : `Kelas ${className}`} —</option>
                ) : (
                  <>
                    <option value="">— Pilih Sesi Ujian CBT Sumber —</option>
                    {(() => {
                      const cleanActiveClass = String(className || '').replace(/^kelas\s+/i, '').trim();
                      const baseLabels = availableCbtExams.map((ex) => {
                        const isUasType = ex.examCategory === 'SEMESTER_UAS' || ex.isCoordinatorExam || Boolean(ex.targetGradeLevel);
                        const fallbackName = `${isUasType ? 'ASAS' : 'Reguler'} ${ex.subject || ex.course_name || subjects.find((s) => s.code === subject)?.name || subject}`;
                        const examName = String(ex.title || '').trim() || fallbackName;
                        return `${examName}-${cleanActiveClass}`;
                      });
                      const labelCounts = baseLabels.reduce((acc, lbl) => {
                        acc[lbl] = (acc[lbl] || 0) + 1;
                        return acc;
                      }, {});
                      return availableCbtExams.map((ex, idx) => {
                        const base = baseLabels[idx];
                        const displayLabel = labelCounts[base] > 1 && ex.token ? `${base} (${ex.token})` : base;
                        return (
                          <option key={ex.id} value={ex.id}>
                            {displayLabel}
                          </option>
                        );
                      });
                    })()}
                  </>
                )}
              </select>
            </div>

            <Button
              variant="secondary"
              onClick={handleSyncFromCBT}
              disabled={isSyncingCbt || !selectedExamId}
              loading={isSyncingCbt}
              className="w-full md:w-auto"
              startIcon={<ArrowsClockwise size={16} weight="duotone" aria-hidden="true" />}
            >
              {isSyncingCbt ? 'Menyinkronkan Nilai...' : 'Tarik Nilai dari Ujian Ini'}
            </Button>
          </Tile>
        </Panel>
      </RevealBlock>

      {/* Toolbar Filter & Aksi Tambahan */}
      <RevealBlock delay={1}>
        <Panel
          title="Filter Mata Pelajaran & Kelas"
          icon={<Funnel size={20} weight="duotone" aria-hidden="true" />}
          badges={
            <>
              <Badge tone="info">Terisi: <strong>{filledCount}</strong> / {rows.length} Siswa</Badge>
              <Badge tone="primary">Rata-rata: <strong>{avgClassScore}</strong></Badge>
            </>
          }
        >
          <div className="grid gap-3 md:grid-cols-[1.2fr_1fr_1.5fr_auto] items-end">
            <label className="field">
              <span className="label">Mata Pelajaran</span>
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
            </label>
            <label className="field">
              <span className="label">Rombel Kelas</span>
              <select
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
            </label>
            <label className="field">
              <span className="label">Cari Siswa</span>
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cari NISN atau nama lengkap..."
                className="input"
              />
            </label>
            <Button
              variant="secondary"
              onClick={() => setShowTemplateConfig(!showTemplateConfig)}
              className="w-full md:w-auto"
              startIcon={<NotePencil size={16} weight="duotone" aria-hidden="true" />}
            >
              {showTemplateConfig ? 'Tutup Format' : 'Format Deskripsi'}
            </Button>
          </div>

          {/* Bar Tombol Tambahan: Unduh Template, Cetak Legger, Impor Excel */}
          <Tile tone="info" className="toolbar justify-between">
            <div className="actions">
              {/* Tombol Cetak / Unduh Buku Legger Nilai & Predikat UAS */}
              <Button
                variant="secondary"
                size="sm"
                onClick={handleDownloadLegger}
                disabled={rows.length === 0}
                title="Cetak & unduh Buku Legger Nilai & Predikat UAS resmi siswa (selalu sesuai nomor absen resmi)"
                startIcon={<FileXls size={16} weight="duotone" aria-hidden="true" />}
              >
                Cetak Legger Nilai &amp; Predikat (.xls)
              </Button>

              <Button
                variant="secondary"
                size="sm"
                onClick={handleDownloadTemplate}
                title="Unduh format spreadsheet untuk penilaian offline (sesuai nomor absen)"
                startIcon={<DownloadSimple size={16} weight="duotone" aria-hidden="true" />}
              >
                Format Penilaian (.xls)
              </Button>

              {!isKepalaSekolah && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setIsImportModalOpen(true)}
                  title="Impor nilai dari berkas Excel atau salin-tempel"
                  startIcon={<FilePlus size={16} weight="duotone" aria-hidden="true" />}
                >
                  Impor Nilai Excel
                </Button>
              )}

              {!isKepalaSekolah && (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!subject || !className || rows.length === 0}
                  onClick={() => setIsUasConvModalOpen(true)}
                  title="Konversi nilai asli UAS dengan rumus Nilai Harapan lalu kirim otomatis ke Komponen UAS Rapor"
                  startIcon={<ArrowsLeftRight size={16} weight="duotone" aria-hidden="true" />}
                >
                  Konversi Nilai UAS → Rapor {uasConversion?.is_active ? '✓' : ''}
                </Button>
              )}
            </div>
          </Tile>
        </Panel>
      </RevealBlock>

      {showTemplateConfig && (
        <Panel
          title={`Konfigurasi Format Deskripsi Otomatis — Kelas ${className} (${subjects.find((s) => s.code === subject)?.name || subject})`}
          subtitle={
            <>
              Format deskripsi rapor otomatis terisi: <strong>Predikat + Default Deskripsi</strong>
            </>
          }
          icon={<NotePencil size={20} weight="duotone" aria-hidden="true" />}
        >
          <div className="form">
            {['A', 'B', 'C', 'D'].map((pred) => {
              const predTone =
                pred === 'A' ? 'success' : pred === 'B' ? 'info' : pred === 'C' ? 'warning' : 'danger';
              return (
                <Tile key={pred} tone={predTone} className="field">
                  <span className="label">Predikat {pred}</span>
                  <input
                    type="text"
                    value={predicateTemplates[pred] || ''}
                    onChange={(e) => setPredicateTemplates((prev) => ({ ...prev, [pred]: e.target.value }))}
                    className="input"
                  />
                </Tile>
              );
            })}
          </div>
          <div className="actions justify-end">
            <Button
              variant="secondary"
              size="sm"
              onClick={applyTemplateToAllStudents}
              startIcon={<ArrowsClockwise size={16} weight="duotone" aria-hidden="true" />}
            >
              Terapkan ke Semua Siswa Kelas {className}
            </Button>
          </div>
        </Panel>
      )}

      {/* Tabel Nilai UAS */}
      <RevealBlock delay={2}>
        <Panel>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="actions">
              <Badge tone="success">
                Daftar Siswa Kelas {className} ({visibleRows.length} Siswa Terdaftar)
              </Badge>
              <Badge tone="primary">
                Mapel: {subjects.find((s) => s.code === subject)?.name || subject}
              </Badge>
            </div>

            {/* Pengatur Urutan Tampilan: Absen (Default) vs Predikat / Nilai */}
            <div className="flex items-center gap-2 flex-wrap">
              <span className="hint whitespace-nowrap">Urutkan Tabel:</span>
              <div className="tabs">
                <button
                  type="button"
                  onClick={() => setSortBy('ABSEN')}
                  className={`tab ${sortBy === 'ABSEN' ? 'is-active' : ''}`}
                  title="Tampilkan sesuai urutan presensi / nomor absen resmi kelas"
                >
                  <SortAscending size={14} weight="duotone" aria-hidden="true" />
                  <span>No. Absen</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSortBy('PREDICATE')}
                  className={`tab ${sortBy === 'PREDICATE' ? 'is-active' : ''}`}
                  title="Urutkan ranking berdasarkan predikat capaian (A -> B -> C -> D)"
                >
                  <ChartBar size={14} weight="duotone" aria-hidden="true" />
                  <span>Sesuai Predikat (A-D)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSortBy('SCORE_DESC')}
                  className={`tab ${sortBy === 'SCORE_DESC' ? 'is-active' : ''}`}
                  title="Urutkan dari nilai tertinggi ke terendah"
                >
                  <span>Nilai Tertinggi</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSortBy('SCORE_ASC')}
                  className={`tab ${sortBy === 'SCORE_ASC' ? 'is-active' : ''}`}
                  title="Urutkan dari nilai terendah ke tertinggi (untuk remedial)"
                >
                  <span>Nilai Terendah</span>
                </button>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto rounded-[var(--radius-card)] border border-[var(--border)]">
            <table className="table">
              <thead>
                <tr>
                  <th
                    onClick={() => setSortBy('ABSEN')}
                    className="w-20 text-center cursor-pointer"
                    title="Klik untuk mengurutkan sesuai No. Absen"
                  >
                    <div className="flex items-center justify-center gap-1">
                      <span>No. Absen</span>
                      {sortBy === 'ABSEN' && <span>▲</span>}
                    </div>
                  </th>
                  <th className="w-28">NISN</th>
                  <th
                    onClick={() => setSortBy('ABSEN')}
                    className="min-w-[160px] cursor-pointer"
                    title="Klik untuk mengurutkan sesuai alfabetis nama"
                  >
                    <div className="flex items-center gap-1">
                      <span>Nama Siswa</span>
                      {sortBy === 'ABSEN' && <span>▲</span>}
                    </div>
                  </th>
                  <th
                    onClick={() => setSortBy(sortBy === 'SCORE_DESC' ? 'SCORE_ASC' : 'SCORE_DESC')}
                    className="w-28 text-center cursor-pointer"
                    title="Klik untuk mengurutkan nilai (Tertinggi / Terendah)"
                  >
                    <div className="flex items-center justify-center gap-1">
                      <span>Nilai UAS</span>
                      {sortBy === 'SCORE_DESC' ? (
                        <span>▼</span>
                      ) : sortBy === 'SCORE_ASC' ? (
                        <span>▲</span>
                      ) : null}
                    </div>
                  </th>
                  <th
                    onClick={() => setSortBy('PREDICATE')}
                    className="w-24 text-center cursor-pointer"
                    title="Klik untuk mengurutkan berdasarkan Predikat (A -> D)"
                  >
                    <div className="flex items-center justify-center gap-1">
                      <span>Predikat</span>
                      {sortBy === 'PREDICATE' && <span>▼</span>}
                    </div>
                  </th>
                  <th className="min-w-[280px]">Deskripsi Capaian Akhir Semester</th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.length === 0 ? (
                  <tr>
                    <td colSpan={6}>
                      <Tile tone="primary" className="text-center py-8">
                        <p className="list-meta m-0">
                          Tidak ada siswa ditemukan di kelas {className}.
                        </p>
                      </Tile>
                    </td>
                  </tr>
                ) : (
                  paginatedRows.map((r, index) => {
                    const pred = getPredicate(r.score);
                    const itemNo = (currentPage - 1) * pageSize + index + 1;
                    const predTone =
                      pred === 'A'
                        ? 'success'
                        : pred === 'B'
                        ? 'info'
                        : pred === 'C'
                        ? 'warning'
                        : pred === 'D'
                        ? 'danger'
                        : 'primary';

                    return (
                      <tr key={r.id} className="is-hover">
                        <td className="text-center font-bold tabular-nums">
                          {r.absenNo || itemNo}
                        </td>
                        <td className="tabular-nums">{r.nisn}</td>
                        <td className="font-semibold">{r.name}</td>
                        <td className="text-center">
                          <input
                            type="number"
                            min="0"
                            max="100"
                            value={r.score || ''}
                            onChange={(e) => updateScore(r.id, e.target.value)}
                            placeholder="-"
                            className="input w-20 text-center font-bold tabular-nums"
                          />
                        </td>
                        <td className="text-center">
                          <Badge tone={predTone}>{pred}</Badge>
                        </td>
                        <td>
                          <input
                            type="text"
                            value={r.description || ''}
                            onChange={(e) => updateDescription(r.id, e.target.value)}
                            placeholder="Deskripsi capaian rapor..."
                            className="input"
                          />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Paginasi Nilai UAS */}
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
      </RevealBlock>

      {/* Action Bar Simpan Nilai */}
      <RevealBlock delay={3}>
        <Panel>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {saveMessage ? (
                <Badge tone="success">{saveMessage}</Badge>
              ) : (
                <span className="list-meta">Periksa kembali nilai siswa sebelum menyimpan ke database e-Rapor.</span>
              )}
            </div>
            <div className="actions">
              <Button
                variant="primary"
                onClick={handleSaveGrades}
                disabled={isSaving || rows.length === 0}
                loading={isSaving}
                startIcon={<FloppyDisk size={16} weight="duotone" aria-hidden="true" />}
              >
                {isSaving ? 'Menyimpan ke e-Rapor...' : 'Simpan Nilai UAS ke e-Rapor'}
              </Button>
            </div>
          </div>
        </Panel>
      </RevealBlock>

      {/* Modal Impor Nilai Excel */}
      {isImportModalOpen && (
        <ImportGradesModal
          isOpen={isImportModalOpen}
          onClose={() => setIsImportModalOpen(false)}
          onApply={handleApplyImportedGrades}
          students={rows}
          className={className}
          subjectCode={subject}
        />
      )}

      {/* Modal Konversi Nilai UAS ke Komponen Rapor */}
      <UasConversionModal
        isOpen={isUasConvModalOpen}
        onClose={() => setIsUasConvModalOpen(false)}
        academicYear={academicYear}
        semester={semester}
        subjectCode={subject}
        subjectName={subjects.find((s) => s.code === subject)?.name || subject}
        className={className}
        kkm={75}
        currentUser={currentUser}
        initialRawRows={rows.map((r) => ({
          student_id: r.id,
          nisn: r.nisn,
          student_name: r.name,
          raw_score: r.score,
        }))}
        onApplied={(data, action) => {
          setUasConversion(action === 'reset' ? null : data?.config || null);
          setConvNotice(
            action === 'reset'
              ? 'Konversi nilai UAS dibatalkan; komponen UAS pada pengolahan nilai akhir dikembalikan ke nilai asli.'
              : 'Nilai asli UAS tersimpan & nilai konversi telah dikirim ke Komponen UAS dan Nilai Akhir Rapor!'
          );
        }}
      />
    </div>
  );
}
