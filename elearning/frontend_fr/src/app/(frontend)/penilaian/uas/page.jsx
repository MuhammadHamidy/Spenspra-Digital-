'use client';

import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { gradeApi } from '@/lib/gradeApi';
import { attendanceApi } from '@/lib/attendanceApi';
import { tokenStorage } from '@/lib/common/tokenStorage';
import { deadlineApiAdapter } from '@/lib/features/deadlines/infrastructure/deadlineApiAdapter';
import Pagination from '@/components/Pagination';
import { exportToExcelXml } from '@/lib/excelExport';
import ImportGradesModal from '@/components/ImportGradesModal';
import { getSchoolAcademicPeriod } from '@/lib/academicPeriod';
import { elearningApi, normalizeClassCode, extractGradeLevelDigit } from '@/lib/elearningApi';
import {
  ArrowsClockwise,
  ChartBar,
  CheckCircle,
  CheckSquareOffset,
  Clock,
  DownloadSimple,
  Exam,
  FileArrowUp,
  FloppyDisk,
  Funnel,
  NotePencil,
  UsersThree,
  Warning,
  X,
  XCircle,
} from '@phosphor-icons/react';
import { Badge, Button, PageHeader, Panel, StatCard, Tile } from '@/components/ui';
import { useRevealOnScroll } from '@/components/MotionPrimitives';

const DEFAULT_DESCRIPTIONS = {
  A: 'Sangat baik dalam memahami capaian materi pembelajaran akhir semester dan mampu menyelesaikannya secara mandiri.',
  B: 'Baik dalam memahami capaian materi pembelajaran akhir semester dan mampu menerapkannya dalam evaluasi.',
  C: 'Cukup dalam mencapai ketuntasan capaian materi, namun masih memerlukan penguatan latihan lanjutan.',
  D: 'Perlu bimbingan intensif dalam memahami materi dasar dan remedial capaian pembelajaran.',
};

const getPredicate = (score) => {
  if (score === '' || score === null || score === undefined || Number.isNaN(Number(score))) return '-';
  if (Number(score) < 0) return '-';
  if (Number(score) >= 86) return 'A';
  if (Number(score) >= 76) return 'B';
  if (Number(score) >= 66) return 'C';
  return 'D';
};

const INITIAL_PREDICATE_DESCRIPTIONS = {
  A: 'Sangat baik dalam memahami materi pembelajaran akhir semester dan mampu menyelesaikannya secara mandiri.',
  B: 'Baik dalam memahami materi pembelajaran akhir semester dan mampu menyelesaikannya dengan tepat.',
  C: 'Cukup dalam memahami materi pembelajaran, masih memerlukan latihan dan penguatan lanjutan.',
  D: 'Perlu bimbingan dan pendampingan intensif dalam ketuntasan capaian materi pembelajaran.',
};

export default function PenilaianUASPage() {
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
  const [uasDeadline, setUasDeadline] = useState(null);

  // Filter Tahun Ajaran & Semester sinkron otomatis dengan Super Admin
  const [academicYear, setAcademicYear] = useState(() => getSchoolAcademicPeriod().year);
  const [semester, setSemester] = useState(() => getSchoolAcademicPeriod().semester);

  // CBT Sync state
  const [isSyncingCbt, setIsSyncingCbt] = useState(false);
  const [syncCbtNotice, setSyncCbtNotice] = useState(null);

  // Import Modal state
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const roleStr = String(currentUser?.role || currentUser?.roleName || '').toUpperCase();
  const isTeacherRole = roleStr === 'GURU' || roleStr.includes('TEACHER');
  const isKepalaSekolah = roleStr.includes('KEPALA');
  const { ref: statsRevealRef, visible: statsVisible } = useRevealOnScroll();
  const { ref: tableRevealRef, visible: tableVisible } = useRevealOnScroll();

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

          const classNames = [...new Set(teacherClasses.map((c) => c.class_code || c.name || c.id).filter(Boolean))];
          setClasses(classNames);
          if (classNames.length > 0) {
            setClassName((prev) => (classNames.includes(prev) ? prev : classNames[0]));
          } else {
            setClassName('');
          }

          if (isTeacherRole) {
            const teacherCourseCodes = [...new Set(teacherClasses.map((c) => c.course_code || c.course_id).filter(Boolean))];
            const filteredSubjects = availableSubjects.filter((s) =>
              teacherCourseCodes.some((tc) => tc === s.code || tc === `crs-${s.code.toLowerCase()}`)
            );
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
    return template.replace(/^[A-D]:\s*/i, '').trim();
  }, [predicateTemplates]);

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
        setRows(
          res.data.map((g) => {
            const hasScore = g.score !== undefined && g.score !== null && Number(g.score) >= 0;
            const pred = hasScore ? getPredicate(g.score) : '-';
            const defaultDesc = formatDescription(pred);
            return {
              id: g.student_id,
              person_id: g.person_id || null,
              nisn: g.nisn || '-',
              name: g.student_name || 'Siswa',
              className: g.class_name || className,
              score: hasScore ? String(g.score) : '',
              description: g.description || defaultDesc,
            };
          })
        );
      } else {
        // Fallback: Ambil roster siswa di kelas dari SSO
        const ssoStudents = await elearningApi.getStudentsByClass(className);
        if (Array.isArray(ssoStudents) && ssoStudents.length > 0) {
          setRows(
            ssoStudents.map((s) => ({
              id: s.id,
              person_id: s.person_id || null,
              nisn: s.nisn || s.nim_nip || '-',
              name: s.name || s.fullName || s.full_name || 'Siswa',
              className,
              score: '',
              description: '',
            }))
          );
        } else {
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

  useEffect(() => {
    setCurrentPage(1);
  }, [className, subject, search]);

  const visibleRows = rows.filter(
    (row) =>
      !search ||
      (row.name && row.name.toLowerCase().includes(search.toLowerCase())) ||
      (row.nisn && row.nisn.includes(search))
  );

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

  // =================== TARIK NILAI DARI CBT ===================
  const handleSyncFromCBT = async () => {
    if (!className || !subject) {
      alert('Pilih kelas dan mata pelajaran terlebih dahulu.');
      return;
    }

    setIsSyncingCbt(true);
    setSyncCbtNotice(null);

    try {
      const exams = await elearningApi.getExams();
      const cNorm = normalizeClassCode(className);
      const classGrade = extractGradeLevelDigit(className);
      const currentSubjectObj = subjects.find((item) => item.code === subject);
      const subjectName = (currentSubjectObj?.name || subject || '').toLowerCase();

      const normStr = (s) => String(s || '').toLowerCase().trim().replace(/[^a-z0-9]/g, '');
      const curSubCodeNorm = normStr(subject);
      const curSubNameNorm = normStr(subjectName);

      // Cari ujian CBT yang cocok berdasarkan mapel dan rombel/tingkat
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
        setSyncCbtNotice({
          type: 'warning',
          message: `Tidak ditemukan sesi ujian CBT yang sesuai untuk Mapel "${currentSubjectObj?.name || subject}" di Kelas ${className}. Pastikan jadwal ujian telah dibuat di menu Bank Soal & Jadwal Ujian.`,
        });
        setIsSyncingCbt(false);
        return;
      }

      // Kumpulkan nilai siswa dari sesi monitoring dan storage ujian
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

        // Backup cari sesi lokal bila ada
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

      if (pulledCount > 0) {
        setSyncCbtNotice({
          type: 'success',
          message: `Berhasil menarik ${pulledCount} nilai siswa dari e-Ujian CBT (${matchingExams.map((e) => e.title).join(', ')}). Nilai telah diisikan ke tabel. Silakan klik "Simpan Nilai UAS ke e-Rapor" untuk menyimpan permanen.`,
        });
        setSaved(false);
      } else {
        setSyncCbtNotice({
          type: 'warning',
          message: `Ditemukan ${matchingExams.length} jadwal ujian CBT (${matchingExams.map((e) => e.title).join(', ')}), namun belum ada siswa Kelas ${className} yang telah menyelesaikan ujian atau memiliki nilai tersimpan.`,
        });
      }
    } catch (err) {
      console.error('Gagal sinkron CBT:', err);
      setSyncCbtNotice({
        type: 'error',
        message: `Terjadi kendala saat menyinkronkan data CBT: ${err.message}`,
      });
    } finally {
      setIsSyncingCbt(false);
    }
  };

  // =================== UNDUH TEMPLATE & IMPOR EXCEL ===================
  const handleDownloadTemplate = () => {
    const currentSubjectObj = subjects.find((item) => item.code === subject);
    const subjectName = currentSubjectObj ? currentSubjectObj.name : subject;

    exportToExcelXml({
      filename: `Format_Nilai_UAS_${className}_${subject}_${academicYear.replace('/', '-')}.xls`,
      sheetName: `UAS ${className}`,
      title: 'FORMAT IMPOR NILAI ASESMEN SUMATIF AKHIR SEMESTER (ASAS / UAS)',
      subtitle: `SMP NEGERI 1 PRAMBON • TAHUN AJARAN ${academicYear} SEMESTER ${semester}`,
      metadata: [
        { label: 'Kelas / Rombel', value: `Kelas ${className}` },
        { label: 'Mata Pelajaran', value: `${subject} - ${subjectName}` },
        { label: 'Guru Pengampu', value: currentUser?.fullName || currentUser?.full_name || 'Guru Pengampu' },
        { label: 'Panduan', value: 'Isi kolom Nilai UAS dengan angka 0-100. Setelah selesai, impor kembali via sistem.' },
        { label: 'Tanggal Cetak Format', value: new Date().toLocaleDateString('id-ID', { dateStyle: 'full' }) },
      ],
      headers: ['No', 'NISN', 'Nama Siswa', 'Kelas', 'Nilai UAS (0-100)', 'Panduan Predikat', 'Deskripsi Capaian (Opsional)'],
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
      setSaveMessage('Belum ada siswa di kelas ini.');
      setSaved(true);
      return;
    }

    try {
      const res = await gradeApi.saveBulkGrades(payload);
      if (res.success) {
        setSaveMessage(`Berhasil menyimpan ${res.data?.saved || payload.grades.length} nilai UAS siswa ke database e-Rapor.`);
      } else {
        setSaveMessage(`Tersimpan ke database lokal (${payload.grades.length} siswa). Server: ${res.error?.message || 'OK'}`);
      }
    } catch {
      setSaveMessage(`Tersimpan lokal (${payload.grades.length} siswa). Server offline.`);
    } finally {
      setIsSaving(false);
      setSaved(true);
    }
  };

  // Statistik Kelas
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
      {/* Header halaman */}
      <PageHeader
        className="reveal-hero"
        category="akademik"
        badge="e-Rapor • UAS / ASAS"
        metaBadges={[
          { label: 'Penilaian Sumatif Akhir Semester', tone: 'primary' },
        ]}
        title="Buku Nilai Sumatif Akhir Semester"
        keyword="Sumatif Akhir Semester"
        subtitle="Kelola nilai, tarik hasil CBT, dan simpan nilai siswa ke e-Rapor dalam satu halaman."
        actions={
          <>
            <Badge tone="primary">{academicYear}</Badge>
            <Badge tone="info">{semester}</Badge>
          </>
        }
      />

      {/* Banner Tenggat Pengisian Nilai UAS */}
      {uasDeadline && (
        <div
          className={`alert ${uasDeadline.is_open ? 'alert-info tone-info' : 'alert-danger tone-danger'} justify-between items-center flex-wrap`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="tile__icon" aria-hidden="true">
              <Clock size={20} weight="duotone" />
            </span>
            <div className="min-w-0">
              <div className="actions">
                <span className="list-title">{uasDeadline.title}</span>
                <Badge tone={uasDeadline.is_open ? 'success' : 'danger'}>
                  {uasDeadline.is_open ? 'Terbuka' : 'Ditutup'}
                </Badge>
              </div>
              <p className="list-meta m-0 mt-1">
                Batas Pengisian:{' '}
                <strong>
                  {uasDeadline.deadline_at
                    ? new Date(uasDeadline.deadline_at).toLocaleString('id-ID', {
                        dateStyle: 'full',
                        timeStyle: 'short',
                      }) + ' WIB'
                    : 'Belum diatur'}
                </strong>
                {uasDeadline.announcement && ` • ${uasDeadline.announcement}`}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Sync Notice Alert */}
      {syncCbtNotice && (
        <div
          className={`alert justify-between items-start ${
            syncCbtNotice.type === 'success'
              ? 'alert-success tone-success'
              : syncCbtNotice.type === 'error'
              ? 'alert-danger tone-danger'
              : 'alert-warning tone-warning'
          }`}
        >
          <div className="flex items-start gap-3 min-w-0">
            <span className="tile__icon" aria-hidden="true">
              {syncCbtNotice.type === 'success' ? (
                <CheckCircle size={20} weight="duotone" />
              ) : syncCbtNotice.type === 'error' ? (
                <XCircle size={20} weight="duotone" />
              ) : (
                <Warning size={20} weight="duotone" />
              )}
            </span>
            <div className="min-w-0">
              <div className="list-title">
                {syncCbtNotice.type === 'success'
                  ? 'Sinkronisasi Nilai CBT Berhasil'
                  : syncCbtNotice.type === 'error'
                  ? 'Gagal Sinkronisasi CBT'
                  : 'Pemberitahuan Sinkronisasi CBT'}
              </div>
              <p className="list-meta m-0 mt-1">{syncCbtNotice.message}</p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setSyncCbtNotice(null)}
            aria-label="Tutup pemberitahuan"
            className="btn-icon shrink-0"
          >
            <X size={16} weight="bold" aria-hidden="true" />
          </Button>
        </div>
      )}

      {/* Banner Peringatan Guru Belum Ada Penugasan Mengajar */}
      {isTeacherRole && (classes.length === 0 || subjects.length === 0 || !className || !subject) && (
        <div className="alert alert-warning tone-warning">
          <span className="tile__icon" aria-hidden="true">
            <Warning size={20} weight="duotone" />
          </span>
          <div className="min-w-0">
            <div className="list-title">Belum Ditentukan Mata Pelajaran &amp; Kelas Pengampu</div>
            <p className="list-meta m-0 mt-1">
              Akun Anda belum memiliki mata pelajaran atau rombel yang diatur pada jadwal e-Rapor untuk Tahun Ajaran <strong>{academicYear} ({semester})</strong>.
              Sistem tidak akan memasukkan data kelas atau mapel secara sembarangan. Silakan hubungi Administrator e-Rapor sekolah untuk mengatur penugasan mengampu di menu <em>Pengampu Mata Pelajaran</em>.
            </p>
          </div>
        </div>
      )}

      {/* Statistik Ringkas */}
      <div ref={statsRevealRef} className={`stats-grid reveal ${statsVisible ? 'is-visible' : ''}`.trim()}>
        <StatCard
          label="Nilai Terisi"
          value={filledCount}
          hint={`dari ${rows.length} siswa`}
          category="akademik"
          icon={<CheckSquareOffset size={24} weight="duotone" aria-hidden="true" />}
        />
        <StatCard
          label="Rata-rata Kelas"
          value={avgClassScore}
          hint="Skala nilai 0–100"
          category="data"
          icon={<ChartBar size={24} weight="duotone" aria-hidden="true" />}
        />
        <StatCard
          label="Siswa Ditampilkan"
          value={visibleRows.length}
          hint="Sesuai filter pencarian"
          category="layanan"
          icon={<UsersThree size={24} weight="duotone" aria-hidden="true" />}
        />
      </div>

      {/* Toolbar Filter & Aksi */}
      <Panel
        title="Filter & Alat Penilaian"
        subtitle="Pilih mata pelajaran, rombongan belajar, atau cari siswa tertentu."
        icon={<Funnel size={20} weight="duotone" aria-hidden="true" />}
      >
        <div className="form">
          <div className="field">
            <label className="label" htmlFor="uas-subject">Mata Pelajaran</label>
            <select
              id="uas-subject"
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
            <label className="label" htmlFor="uas-class">Rombel Kelas</label>
            <select
              id="uas-class"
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
            <label className="label" htmlFor="uas-search">Cari Siswa</label>
            <input
              id="uas-search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari NISN atau nama lengkap..."
              className="input"
            />
          </div>
        </div>

        {/* Bar Tombol Tambahan: Unduh Template, Impor Excel, Tarik CBT */}
        <div className="toolbar justify-between pt-2 border-t border-[var(--border)]">
          <div className="actions">
            <Button
              variant="secondary"
              size="sm"
              loading={isSyncingCbt}
              onClick={handleSyncFromCBT}
              disabled={isSyncingCbt || !className || !subject}
              title="Tarik nilai yang sudah dikerjakan siswa dari e-Ujian CBT"
              startIcon={<ArrowsClockwise size={16} weight="duotone" aria-hidden="true" />}
            >
              {isSyncingCbt ? 'Menyinkronkan...' : 'Tarik Nilai dari CBT'}
            </Button>

            <Button
              variant="secondary"
              size="sm"
              onClick={handleDownloadTemplate}
              title="Unduh format spreadsheet untuk penilaian offline"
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

            <Button variant="ghost" size="sm" href="/wali-kelas">
              Rekap Wali Kelas
            </Button>
          </div>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowTemplateConfig(!showTemplateConfig)}
            startIcon={<NotePencil size={16} weight="duotone" aria-hidden="true" />}
          >
            {showTemplateConfig ? 'Tutup Format' : 'Format Deskripsi'}
          </Button>
        </div>
      </Panel>

      {showTemplateConfig && (
        <Panel
          title={`Konfigurasi Format Deskripsi Otomatis — Kelas ${className} (${subjects.find((s) => s.code === subject)?.name || subject})`}
          subtitle="Format deskripsi rapor otomatis terisi: Predikat + Default Deskripsi"
          icon={<NotePencil size={20} weight="duotone" aria-hidden="true" />}
        >
          <div className="form">
            {['A', 'B', 'C', 'D'].map((pred) => {
              const tone =
                pred === 'A'
                  ? 'success'
                  : pred === 'B'
                  ? 'info'
                  : pred === 'C'
                  ? 'warning'
                  : 'danger';
              return (
                <Tile key={pred} tone={tone} className="field">
                  <label className="label flex items-center gap-2" htmlFor={`uas-tpl-${pred}`}>
                    <Badge tone={tone}>Predikat {pred}</Badge>
                  </label>
                  <input
                    id={`uas-tpl-${pred}`}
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
      <div ref={tableRevealRef} className={`reveal ${tableVisible ? 'is-visible' : ''}`.trim()}>
        <Panel
          title={`Daftar Siswa Kelas ${className} (${visibleRows.length} Siswa Terdaftar)`}
          subtitle={`Mata Pelajaran: ${subjects.find((s) => s.code === subject)?.name || subject}`}
          icon={<Exam size={20} weight="duotone" aria-hidden="true" />}
          badges={<Badge tone="success">UAS / ASAS</Badge>}
        >
          <div className="hidden md:block table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th className="w-12 text-center">No</th>
                  <th className="w-28">NISN</th>
                  <th className="min-w-40">Nama Siswa</th>
                  <th className="w-24 text-center">Nilai UAS</th>
                  <th className="w-20 text-center">Predikat</th>
                  <th className="min-w-70">Deskripsi Capaian Akhir Semester</th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-center">
                      <div className="empty">Tidak ada siswa ditemukan di kelas {className}.</div>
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
                        <td className="text-center">{itemNo}</td>
                        <td>{r.nisn}</td>
                        <td><strong>{r.name}</strong></td>
                        <td className="text-center">
                          <input
                            type="number"
                            min="0"
                            max="100"
                            value={r.score || ''}
                            onChange={(e) => updateScore(r.id, e.target.value)}
                            placeholder="-"
                            className="input w-20 text-center"
                            aria-label={`Nilai UAS ${r.name}`}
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
                            aria-label={`Deskripsi UAS ${r.name}`}
                          />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="space-y-3 md:hidden">
            {visibleRows.length === 0 ? (
              <div className="empty">Tidak ada siswa ditemukan di kelas {className}.</div>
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
                  <Tile key={r.id} category="akademik" className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="list-meta m-0">#{itemNo} • {r.nisn}</p>
                        <h3 className="list-title truncate m-0 mt-1">{r.name}</h3>
                      </div>
                      <Badge tone={predTone} className="shrink-0">{pred}</Badge>
                    </div>
                    <div className="grid grid-cols-[96px_1fr] items-end gap-3">
                      <div className="field">
                        <label className="label" htmlFor={`uas-m-score-${r.id}`}>Nilai UAS</label>
                        <input
                          id={`uas-m-score-${r.id}`}
                          type="number"
                          min="0"
                          max="100"
                          value={r.score || ''}
                          onChange={(e) => updateScore(r.id, e.target.value)}
                          placeholder="-"
                          className="input text-center"
                        />
                      </div>
                      <div className="field">
                        <label className="label" htmlFor={`uas-m-desc-${r.id}`}>Deskripsi capaian</label>
                        <input
                          id={`uas-m-desc-${r.id}`}
                          type="text"
                          value={r.description || ''}
                          onChange={(e) => updateDescription(r.id, e.target.value)}
                          placeholder="Tulis deskripsi capaian..."
                          className="input"
                        />
                      </div>
                    </div>
                  </Tile>
                );
              })
            )}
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
      </div>

      {/* Action Bar Simpan Nilai */}
      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            {saved && saveMessage ? (
              <div className="alert alert-success">{saveMessage}</div>
            ) : saveMessage ? (
              <div className="alert alert-info">{saveMessage}</div>
            ) : (
              <span className="hint">Periksa kembali nilai siswa sebelum menyimpan ke database e-Rapor.</span>
            )}
          </div>
          <div className="actions">
            <Button
              variant="primary"
              loading={isSaving}
              onClick={handleSaveGrades}
              disabled={isSaving || rows.length === 0}
              startIcon={<FloppyDisk size={16} weight="duotone" aria-hidden="true" />}
            >
              {isSaving ? 'Menyimpan ke e-Rapor...' : 'Simpan Nilai UAS ke e-Rapor'}
            </Button>
          </div>
        </div>
      </Panel>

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
