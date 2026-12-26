'use client';

import React, { useEffect, useState, useMemo } from 'react';
import {
  ArrowRight,
  Books,
  ChartBar,
  ChartLineUp,
  ChartPieSlice,
  CheckCircle,
  Clock,
  FileText,
  Medal,
  NotePencil,
  SealCheck,
  Trophy,
  UserFocus,
  Warning,
} from '@phosphor-icons/react';
import { useRevealOnScroll } from '@/components/MotionPrimitives';
import {
  Badge,
  Button,
  PageHeader,
  Panel,
  ServiceCard,
  StatCard,
  Tile,
} from '@/components/ui';
import { gradeApi } from '@/lib/gradeApi';
import { attendanceApi } from '@/lib/attendanceApi';
import { accountApiAdapter } from '@/lib/features/auth/infrastructure/accountApiAdapter';
import { tokenStorage } from '@/lib/common/tokenStorage';
import { deadlineApiAdapter } from '@/lib/features/deadlines/infrastructure/deadlineApiAdapter';

import { getSchoolAcademicPeriod, syncSchoolAcademicPeriod } from '@/lib/academicPeriod';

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

export default function MainPage() {
  const [user, setUser] = useState(null);
  const [academicYear, setAcademicYear] = useState(() => getSchoolAcademicPeriod().year);
  const [semester, setSemester] = useState(() => getSchoolAcademicPeriod().semester);
  const [schoolKkm, setSchoolKkm] = useState(() => getSchoolAcademicPeriod().kkm);
  const [levelFilter, setLevelFilter] = useState('ALL');
  const [deadlines, setDeadlines] = useState([]);
  const [endorsements, setEndorsements] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  // Data Scope Guru Pengampu & Wali Kelas
  const [teacherClassCodes, setTeacherClassCodes] = useState([]);
  const [teacherSubjectCodes, setTeacherSubjectCodes] = useState([]);
  const [walasClass, setWalasClass] = useState(null);
  const [teacherGrades, setTeacherGrades] = useState([]);

  // Data Murni dari Backend API
  const [serverSummary, setServerSummary] = useState(null);

  useEffect(() => {
    const currentUser = tokenStorage.getUser();
    setUser(currentUser);

    // Ambil sinkronisasi periode & KKM dari server Super Admin
    syncSchoolAcademicPeriod().then((period) => {
      if (period?.year) setAcademicYear(period.year);
      if (period?.semester) setSemester(period.semester);
      if (period?.kkm) setSchoolKkm(period.kkm);
    });
  }, []);

  useEffect(() => {
    const loadDashboardData = async () => {
      setIsLoading(true);
      try {
        const currentUser = tokenStorage.getUser();
        setUser(currentUser);
        const roleStr = String(currentUser?.roleName || currentUser?.role || '').toUpperCase();
        const isPrivileged = roleStr.includes('ADMIN') || roleStr.includes('KEPALA');
        const isTeacher = !isPrivileged;

        const promises = [
          gradeApi.getMonitoringSummary(schoolKkm).catch(() => null),
          deadlineApiAdapter.getDeadlines().catch(() => []),
          gradeApi.getEndorsements({ academicYear, semester }).catch(() => ({ data: [] })),
        ];

        if (isTeacher) {
          promises.push(attendanceApi.getClasses().catch(() => ({ data: [] })));
          promises.push(accountApiAdapter.getTeachers().catch(() => []));
          promises.push(gradeApi.getGrades({ academicYear, semester }).catch(() => ({ data: [] })));
        }

        const [sumRes, dlRes, endRes, clsRes, teachersRes, allGradesRes] = await Promise.all(promises);

        if (sumRes?.success && sumRes?.data) {
          setServerSummary(sumRes.data);
        } else {
          setServerSummary(null);
        }

        if (Array.isArray(dlRes)) {
          setDeadlines(dlRes);
        } else {
          setDeadlines([]);
        }

        if (endRes?.success && Array.isArray(endRes?.data)) {
          setEndorsements(endRes.data);
        } else {
          setEndorsements([]);
        }

        if (isTeacher && clsRes?.success && Array.isArray(clsRes.data)) {
          const myId = currentUser.id;
          const myNip = currentUser.nimNip || currentUser.nip || '';
          const myName = (currentUser.fullName || currentUser.full_name || '').toLowerCase();

          // 1. Dapatkan kelas dan mapel yang benar-benar ditugaskan ke guru ini
          const filtered = clsRes.data.filter((c) =>
            c.dosen_id === myId ||
            c.teacher_id === myId ||
            (myName && c.teacher_name && c.teacher_name.toLowerCase().includes(myName)) ||
            (myNip && (c.dosen_id?.includes(myNip) || c.teacher_nip?.includes(myNip)))
          );

          const tClasses = new Set();
          const tSubjects = new Set();
          const myTeachingPairs = new Set();

          filtered.forEach((c) => {
            const cName = (c.class_code || c.name || '').replace(/^Kelas\s*/i, '').trim();
            const rawSub = (c.course_code || c.course_id || '').toLowerCase().trim();
            if (cName) tClasses.add(cName);
            if (rawSub) {
              const cleanSub = rawSub.replace(/^crs-/, '');
              tSubjects.add(cleanSub);
              tSubjects.add(rawSub);
              if (cName) {
                myTeachingPairs.add(`${cName.toLowerCase()}__${cleanSub}`);
                myTeachingPairs.add(`${cName.toLowerCase()}__${rawSub}`);
              }
            }
          });

          // 2. Jika guru pernah menginput nilai sebelumnya, sertakan subject & class yang diinputnya
          if (allGradesRes?.success && Array.isArray(allGradesRes.data)) {
            allGradesRes.data.forEach((g) => {
              if (g.teacher_id && g.teacher_id === myId) {
                const s = (g.subject_code || '').toLowerCase().trim();
                const c = (g.class_name || '').replace(/^Kelas\s*/i, '').trim();
                if (s) {
                  tSubjects.add(s);
                  tSubjects.add(s.replace(/^crs-/, ''));
                }
                if (c) tClasses.add(c);
                if (s && c) {
                  myTeachingPairs.add(`${c.toLowerCase()}__${s}`);
                }
              }
            });
          }

          let myWalas = currentUser.className || currentUser.class_name;
          if (Array.isArray(teachersRes)) {
            const me = teachersRes.find(
              (t) =>
                t.id === currentUser.id ||
                (currentUser.nimNip && t.nim_nip === currentUser.nimNip) ||
                (t.full_name && currentUser.fullName && t.full_name.toLowerCase() === currentUser.fullName.toLowerCase())
            );
            if (me?.class_name) {
              myWalas = me.class_name;
            }
          }

          if (myWalas) {
            const cleanWalas = myWalas.replace(/^Kelas\s*/i, '').trim();
            setWalasClass(cleanWalas);
          } else {
            setWalasClass(null);
          }

          const classArray = [...tClasses];
          const subjectArray = [...tSubjects];
          setTeacherClassCodes(classArray);
          setTeacherSubjectCodes(subjectArray);

          // 3. Filter nilai HANYA untuk mata pelajaran dan kelas yang diampu guru ini
          if (allGradesRes?.success && Array.isArray(allGradesRes.data)) {
            const relevantGrades = allGradesRes.data.filter((g) => {
              if (g.score === null || g.score === undefined || Number(g.score) < 0) return false;
              if (g.teacher_id && g.teacher_id === myId) return true;

              const gClass = (g.class_name || '').replace(/^Kelas\s*/i, '').trim().toLowerCase();
              const gSub = (g.subject_code || '').toLowerCase().trim();
              const cleanSub = gSub.replace(/^crs-/, '');

              // Harus mapel yang diampu guru!
              const isMySubject = tSubjects.has(gSub) || tSubjects.has(cleanSub);
              if (!isMySubject) return false;

              // Harus kelas yang diajar guru ini
              const isMyClass = classArray.some((c) => c.toLowerCase() === gClass);
              return isMyClass;
            });
            setTeacherGrades(relevantGrades);
          } else {
            setTeacherGrades([]);
          }
        }
      } catch (err) {
        console.warn('Gagal memuat data analitik dashboard:', err);
        setServerSummary(null);
      } finally {
        setIsLoading(false);
      }
    };

    loadDashboardData();
  }, [academicYear, semester, schoolKkm]);

  const role = String(user?.roleName || user?.role || '').toUpperCase();
  const isAdmin = role.includes('ADMIN') || role === 'SUPER_ADMIN';
  const isKepalaSekolah = role.includes('KEPALA');
  const isTeacher = !isAdmin && !isKepalaSekolah;

  // ──────────────────────────────────────────────────────────
  // Perhitungan Data Murni (Scoped untuk Guru & Wali Kelas)
  // ──────────────────────────────────────────────────────────
  const rawClasses = useMemo(() => {
    if (isTeacher) {
      if (!teacherGrades || teacherGrades.length === 0) return [];
      const classMap = new Map();
      teacherGrades.forEach((g) => {
        const cName = (g.class_name || '').replace(/^Kelas\s*/i, '').trim();
        if (!cName) return;
        if (!classMap.has(cName)) {
          classMap.set(cName, { name: cName, scores: [], belowKkm: 0 });
        }
        const item = classMap.get(cName);
        const score = Number(g.score);
        item.scores.push(score);
        if (score < schoolKkm) {
          item.belowKkm++;
        }
      });

      return Array.from(classMap.values())
        .map((c) => {
          const graded = c.scores.length;
          const sum = c.scores.reduce((acc, val) => acc + val, 0);
          const avg = graded > 0 ? Number((sum / graded).toFixed(1)) : 0;
          const passed = Math.max(0, graded - c.belowKkm);
          const level = c.name.charAt(0);
          return {
            name: c.name,
            level,
            graded,
            belowKkm: c.belowKkm,
            passed,
            avg,
          };
        })
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    }

    if (!serverSummary?.classes || !Array.isArray(serverSummary.classes)) return [];
    return serverSummary.classes.map((c) => {
      const graded = Number(c.graded_count) || 0;
      const belowKkm = Number(c.below_kkm) || 0;
      const passed = Math.max(0, graded - belowKkm);
      const avg = Number(c.average_score?.toFixed(1)) || 0;
      const name = c.class_name ? c.class_name.replace(/^Kelas\s*/i, '') : '-';
      const level = name.charAt(0);
      return {
        name,
        level,
        graded,
        belowKkm,
        passed,
        avg,
      };
    });
  }, [serverSummary, isTeacher, teacherGrades, schoolKkm]);

  const filteredClasses = useMemo(() => {
    if (levelFilter === 'ALL') return rawClasses;
    return rawClasses.filter((c) => c.level === levelFilter);
  }, [rawClasses, levelFilter]);

  const rawSubjects = useMemo(() => {
    if (isTeacher) {
      if (!teacherGrades || teacherGrades.length === 0) return [];
      const subMap = new Map();
      teacherGrades.forEach((g) => {
        const sCode = (g.subject_code || '').toLowerCase().trim();
        const sName = g.subject_name || g.subject_code || 'Mata Pelajaran';
        if (!sCode) return;
        if (!subMap.has(sCode)) {
          subMap.set(sCode, { code: sCode, name: sName, scores: [] });
        }
        subMap.get(sCode).scores.push(Number(g.score));
      });

      return Array.from(subMap.values())
        .map((s) => {
          const graded = s.scores.length;
          const sum = s.scores.reduce((acc, val) => acc + val, 0);
          const avg = graded > 0 ? Number((sum / graded).toFixed(1)) : 0;
          return {
            code: s.code,
            name: s.name,
            avg,
            graded,
          };
        })
        .sort((a, b) => b.avg - a.avg);
    }

    if (!serverSummary?.subjects || !Array.isArray(serverSummary.subjects)) return [];
    return [...serverSummary.subjects]
      .map((s) => ({
        code: s.subject_code || '',
        name: s.subject_name || s.subject_code || 'Mata Pelajaran',
        avg: Number(s.average_score?.toFixed(1)) || 0,
        graded: Number(s.graded_count) || 0,
      }))
      .sort((a, b) => b.avg - a.avg);
  }, [serverSummary, isTeacher, teacherGrades]);

  // Metrik Sekolah / Scoped Guru
  const metrics = useMemo(() => {
    if (isTeacher && teacherGrades.length > 0) {
      const validScores = teacherGrades.filter(
        (g) => g.score !== null && g.score !== undefined && Number(g.score) >= 0
      );
      const totalGraded = validScores.length;
      const sumScore = validScores.reduce((acc, g) => acc + Number(g.score), 0);
      const schoolAvg = totalGraded > 0 ? Number((sumScore / totalGraded).toFixed(1)) : 0;
      const totalRemedial = validScores.filter((g) => Number(g.score) < schoolKkm).length;
      const totalPassed = Math.max(0, totalGraded - totalRemedial);
      const masteryRate = totalGraded > 0 ? Math.round((totalPassed / totalGraded) * 100) : 0;
      const endorsedCount = endorsements.filter((e) => e.status === 'APPROVED' || e.signature_data).length;

      return {
        totalStudents: totalGraded,
        totalGraded,
        schoolAvg,
        totalRemedial,
        totalPassed,
        masteryRate,
        endorsedCount,
        totalEndorsementsExpected: endorsements.length || rawClasses.length || 0,
      };
    }

    const totalStudents = Number(serverSummary?.total_students) || 0;
    const totalGraded = Number(serverSummary?.total_graded_students) || 0;
    const schoolAvg = serverSummary?.average_score ? Number(serverSummary.average_score.toFixed(1)) : 0;
    const totalRemedial = Number(serverSummary?.below_kkm) || 0;
    const totalPassed = Math.max(0, totalGraded - totalRemedial);
    const masteryRate = totalGraded > 0 ? Math.round((totalPassed / totalGraded) * 100) : 0;
    const endorsedCount = endorsements.filter((e) => e.status === 'APPROVED' || e.signature_data).length;

    return {
      totalStudents,
      totalGraded,
      schoolAvg,
      totalRemedial,
      totalPassed,
      masteryRate,
      endorsedCount,
      totalEndorsementsExpected: endorsements.length || rawClasses.length || 0,
    };
  }, [serverSummary, endorsements, rawClasses, isTeacher, teacherGrades, schoolKkm]);

  // Distribusi Predikat (Murni dari Backend / Scoped Guru)
  const predicateDistribution = useMemo(() => {
    if (isTeacher && teacherGrades.length > 0) {
      let a = 0, b = 0, c = 0, d = 0;
      teacherGrades.forEach((g) => {
        const pred = (g.predicate || '').toUpperCase();
        if (pred === 'A') a++;
        else if (pred === 'B') b++;
        else if (pred === 'C') c++;
        else if (pred === 'D') d++;
      });
      const total = a + b + c + d;

      return {
        A: { count: a, percent: total > 0 ? Math.round((a / total) * 100) : 0 },
        B: { count: b, percent: total > 0 ? Math.round((b / total) * 100) : 0 },
        C: { count: c, percent: total > 0 ? Math.round((c / total) * 100) : 0 },
        D: { count: d, percent: total > 0 ? Math.round((d / total) * 100) : 0 },
        total,
      };
    }

    const p = serverSummary?.predicate_distribution;
    const a = Number(p?.A) || 0;
    const b = Number(p?.B) || 0;
    const c = Number(p?.C) || 0;
    const d = Number(p?.D) || 0;
    const total = a + b + c + d;

    return {
      A: { count: a, percent: total > 0 ? Math.round((a / total) * 100) : 0 },
      B: { count: b, percent: total > 0 ? Math.round((b / total) * 100) : 0 },
      C: { count: c, percent: total > 0 ? Math.round((c / total) * 100) : 0 },
      D: { count: d, percent: total > 0 ? Math.round((d / total) * 100) : 0 },
      total,
    };
  }, [serverSummary, isTeacher, teacherGrades]);

  // Siswa Berprestasi & Remedial (Murni dari Backend / Scoped Guru)
  const topStudents = useMemo(() => {
    if (isTeacher) {
      if (!teacherGrades || teacherGrades.length === 0) return [];
      const stuMap = new Map();
      teacherGrades.forEach((g) => {
        const sid = g.student_id || g.nisn || g.student_name;
        if (!sid) return;
        if (!stuMap.has(sid)) {
          stuMap.set(sid, {
            student_id: g.student_id,
            nisn: g.nisn,
            student_name: g.student_name,
            class_name: (g.class_name || '').replace(/^Kelas\s*/i, '').trim(),
            scores: [],
          });
        }
        stuMap.get(sid).scores.push(Number(g.score));
      });

      return Array.from(stuMap.values())
        .map((s) => {
          const sum = s.scores.reduce((acc, val) => acc + val, 0);
          const avg = s.scores.length > 0 ? Number((sum / s.scores.length).toFixed(1)) : 0;
          return {
            ...s,
            average_score: avg,
          };
        })
        .sort((a, b) => b.average_score - a.average_score)
        .slice(0, 5);
    }

    if (!serverSummary?.top_students || !Array.isArray(serverSummary.top_students)) return [];
    return serverSummary.top_students.slice(0, 5);
  }, [serverSummary, isTeacher, teacherGrades]);

  const remedialStudents = useMemo(() => {
    if (isTeacher) {
      if (!teacherGrades || teacherGrades.length === 0) return [];
      const belowList = teacherGrades.filter((g) => Number(g.score) >= 0 && Number(g.score) < schoolKkm);
      const stuMap = new Map();
      belowList.forEach((g) => {
        const sid = g.student_id || g.nisn || g.student_name;
        if (!sid) return;
        const score = Number(g.score);
        const subName = g.subject_name || g.subject_code || 'Mapel';
        if (!stuMap.has(sid)) {
          stuMap.set(sid, {
            student_id: g.student_id,
            nisn: g.nisn,
            student_name: g.student_name,
            class_name: (g.class_name || '').replace(/^Kelas\s*/i, '').trim(),
            lowest_score: score,
            subjects: [subName],
          });
        } else {
          const item = stuMap.get(sid);
          if (score < item.lowest_score) {
            item.lowest_score = score;
          }
          if (!item.subjects.includes(subName)) {
            item.subjects.push(subName);
          }
        }
      });

      return Array.from(stuMap.values())
        .sort((a, b) => a.lowest_score - b.lowest_score)
        .slice(0, 5);
    }

    if (!serverSummary?.remedial_students || !Array.isArray(serverSummary.remedial_students)) return [];
    return serverSummary.remedial_students.slice(0, 5);
  }, [serverSummary, isTeacher, teacherGrades, schoolKkm]);

  const headerMetaBadges = [
    { label: 'Sistem Penilaian e-Rapor', tone: 'primary' },
    ...(isTeacher
      ? [
          {
            label: `Scope Guru: ${rawClasses.length} Rombel • ${rawSubjects.length} Mapel${
              walasClass ? ` • Walas ${walasClass}` : ''
            }`,
            tone: 'info',
          },
        ]
      : []),
  ];

  const predicateItems = [
    {
      grade: 'A',
      label: 'Sangat Baik (88 – 100)',
      tone: 'success',
      progressClass: 'progress-success',
      data: predicateDistribution.A,
    },
    {
      grade: 'B',
      label: 'Baik / Tuntas (76 – 87)',
      tone: 'info',
      progressClass: '',
      data: predicateDistribution.B,
    },
    {
      grade: 'C',
      label: 'Cukup (65 – 75)',
      tone: 'warning',
      progressClass: '',
      data: predicateDistribution.C,
    },
    {
      grade: 'D',
      label: 'Perlu Bimbingan (< 65)',
      tone: 'danger',
      progressClass: '',
      data: predicateDistribution.D,
    },
  ];

  const statItems = [
    {
      key: 'avg',
      label: isTeacher ? 'Rata-rata Kelas Diampu' : 'Rata-rata Nilai Sekolah',
      value: Number(metrics.schoolAvg) || 0,
      tone: metrics.schoolAvg > 0 && metrics.schoolAvg < schoolKkm ? 'danger' : 'primary',
      icon: <ChartLineUp size={24} weight="duotone" aria-hidden="true" />,
      hint:
        metrics.schoolAvg > 0
          ? `Standar KKM: ${schoolKkm} (${metrics.schoolAvg >= schoolKkm ? '+' : ''}${(
              metrics.schoolAvg - schoolKkm
            ).toFixed(1)} KKM)`
          : `Standar KKM: ${schoolKkm}`,
    },
    {
      key: 'mastery',
      label: 'Tingkat Ketuntasan',
      value: Number(metrics.masteryRate) || 0,
      tone: 'success',
      icon: <CheckCircle size={24} weight="duotone" aria-hidden="true" />,
      hint:
        metrics.totalGraded > 0
          ? `${metrics.masteryRate}% • ${metrics.totalPassed}/${metrics.totalGraded} dinilai • Target >= 75`
          : 'Belum ada data • Target kelulusan nilai >= 75',
    },
    {
      key: 'remedial',
      label: 'Perlu Bimbingan / Remedial',
      value: Number(metrics.totalRemedial) || 0,
      tone: metrics.totalRemedial > 0 ? 'warning' : 'success',
      icon: <Warning size={24} weight="duotone" aria-hidden="true" />,
      hint:
        metrics.totalRemedial > 0
          ? 'Perlu tindakan • Nilai capaian di bawah batas KKM'
          : 'Semua tuntas • Nilai capaian di bawah batas KKM',
    },
    {
      key: 'endorse',
      label: 'Pengesahan Rapor KS',
      value: Number(metrics.endorsedCount) || 0,
      tone: 'info',
      icon: <SealCheck size={24} weight="duotone" aria-hidden="true" />,
      hint: `/ ${
        metrics.totalEndorsementsExpected > 0 ? `${metrics.totalEndorsementsExpected} Rombel` : '-'
      } • Verifikasi tanda tangan digital`,
    },
  ];

  return (
    <div className="page">
        {/* ────────────────────────────────────────────────────────── */}
        {/* HEADER UTAMA & FILTER PERIODIK */}
        {/* ────────────────────────────────────────────────────────── */}
        <PageHeader
          badge="SMP NEGERI 1 PRAMBON"
          category="akademik"
          metaBadges={headerMetaBadges}
          title={
            isTeacher
              ? 'Dashboard Capaian Nilai Kelas & Mapel Diampu'
              : 'Dashboard Analitik Penilaian & Capaian Rapor'
          }
          keyword={isTeacher ? 'Capaian Nilai' : 'Analitik Penilaian'}
          subtitle={
            isTeacher
              ? 'Pemantauan capaian nilai siswa khusus untuk rombongan belajar dan mata pelajaran yang Anda ampu serta kelas perwalian.'
              : 'Supervisi terpadu mutu pembelajaran, ketuntasan KKM setiap rombel kelas, serta verifikasi pengesahan tanda tangan digital Kepala Sekolah.'
          }
          actions={
            <>
              <Badge tone="success">
                T.A {academicYear} • Semester {semester === 'GANJIL' ? 'Ganjil' : 'Genap'}
              </Badge>

              {(isAdmin || isKepalaSekolah) && (
                <Button
                  href="/admin/monitoring"
                  variant="primary"
                  size="sm"
                  endIcon={<ArrowRight size={16} weight="duotone" aria-hidden="true" />}
                >
                  Monitoring e-Rapor
                </Button>
              )}
            </>
          }
        />

        {/* ────────────────────────────────────────────────────────── */}
        {/* JADWAL & STATUS TENGGAT PENILAIAN RAPOR (QUICK INPUT NILAI) */}
        {/* ────────────────────────────────────────────────────────── */}
        {((deadlines && deadlines.length > 0) || isTeacher) && (
          <RevealBlock delay={0}>
            <Panel
              title="Jadwal & Batas Waktu Pengisian Nilai"
              subtitle="Akses cepat menu input nilai dan agenda resmi e-Rapor SMPN 1 Prambon"
              icon={<Clock size={20} weight="duotone" aria-hidden="true" />}
              action={
                isAdmin ? (
                  <Button
                    href="/admin/monitoring"
                    variant="ghost"
                    size="sm"
                    endIcon={<ArrowRight size={14} weight="duotone" aria-hidden="true" />}
                  >
                    Atur Batas Waktu
                  </Button>
                ) : null
              }
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {deadlines && deadlines.length > 0
                  ? deadlines.map((dl) => {
                      const dDate = dl.deadline_at ? new Date(dl.deadline_at) : null;
                      const isExpired = dDate ? dDate < new Date() : false;
                      const isOpen = dl.is_open && !isExpired;
                      const tone = isOpen ? 'success' : 'danger';

                      return (
                        <Tile
                          key={dl.id || dl.type}
                          tone={tone}
                          className="flex flex-wrap items-center justify-between gap-3"
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="actions">
                              <span className="list-title">{dl.title}</span>
                              <Badge tone={tone} useToneVar>
                                {isOpen ? 'Aktif Dibuka' : 'Ditutup'}
                              </Badge>
                            </div>
                            <p className="list-meta m-0">
                              Batas Waktu:{' '}
                              {dDate
                                ? dDate.toLocaleDateString('id-ID', { dateStyle: 'full' })
                                : 'Belum diatur'}
                            </p>
                          </div>

                          <Button
                            href={dl.type === 'PTS' ? '/penilaian/pts' : '/penilaian/uas'}
                            variant="tone"
                            tone={tone}
                            size="sm"
                            endIcon={<ArrowRight size={14} weight="duotone" aria-hidden="true" />}
                          >
                            Input Nilai
                          </Button>
                        </Tile>
                      );
                    })
                  : [
                      {
                        type: 'PTS',
                        title: 'Penilaian Tengah Semester (PTS)',
                        desc: 'Input nilai USTS per kelas dan mata pelajaran yang diampu',
                        href: '/penilaian/pts',
                        icon: <NotePencil size={24} weight="duotone" aria-hidden="true" />,
                      },
                      {
                        type: 'UAS',
                        title: 'Penilaian Akhir Semester (PAS/SAS)',
                        desc: 'Input nilai UAS / ASAS dan sinkronisasi dari hasil CBT',
                        href: '/penilaian/uas',
                        icon: <FileText size={24} weight="duotone" aria-hidden="true" />,
                      },
                    ].map((item) => (
                      <ServiceCard
                        key={item.type}
                        title={item.title}
                        description={item.desc}
                        icon={item.icon}
                        category="akademik"
                        badge={item.type}
                        ctaLabel="Input Nilai"
                        href={item.href}
                      />
                    ))}
              </div>
            </Panel>
          </RevealBlock>
        )}

        {/* ────────────────────────────────────────────────────────── */}
        {/* 4 KARTU METRIK UTAMA (EXECUTIVE KPI) */}
        {/* ────────────────────────────────────────────────────────── */}
        <section className="stats-grid">
          {statItems.map((item, idx) => (
            <RevealBlock key={item.key} delay={idx} className="h-full">
              <StatCard
                label={item.label}
                value={item.value}
                hint={item.hint}
                icon={item.icon}
                tone={item.tone}
                loading={isLoading}
                className="h-full"
              />
            </RevealBlock>
          ))}
        </section>

        {/* ────────────────────────────────────────────────────────── */}
        {/* GRID CHART UTAMA (ROW 1: NILAI KELAS & DISTRIBUSI PREDIKAT) */}
        {/* ────────────────────────────────────────────────────────── */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* CHART 1: Komparasi Rata-rata Nilai per Kelas vs KKM */}
          <RevealBlock delay={1} className="lg:col-span-8 flex">
            <Panel
              title="Komparasi Rata-rata Nilai per Kelas"
              subtitle={
                isTeacher
                  ? 'Grafik capaian rerata rombongan belajar yang Anda ampu & kelas perwalian.'
                  : 'Grafik perbandingan capaian rerata seluruh rombongan belajar.'
              }
              icon={<ChartBar size={20} weight="duotone" aria-hidden="true" />}
              badges={<Badge tone="primary">KKM: {schoolKkm}</Badge>}
              action={
                rawClasses.length > 0 ? (
                  <div className="tabs shrink-0">
                    {[
                      { key: 'ALL', label: 'Semua' },
                      { key: '7', label: 'Kls 7' },
                      { key: '8', label: 'Kls 8' },
                      { key: '9', label: 'Kls 9' },
                    ].map((f) => (
                      <button
                        key={f.key}
                        type="button"
                        onClick={() => setLevelFilter(f.key)}
                        className={`tab ${levelFilter === f.key ? 'is-active' : ''}`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                ) : null
              }
              className="flex-1 flex flex-col justify-between"
            >
              <div className="space-y-4">
                {filteredClasses.length === 0 ? (
                  <Tile tone="primary" className="text-center py-8 space-y-1">
                    <p className="list-title m-0">Belum Ada Data Penilaian Kelas</p>
                    <p className="list-meta m-0">
                      Diagram rata-rata kelas akan muncul otomatis setelah nilai peserta didik disimpan oleh guru pengampu.
                    </p>
                  </Tile>
                ) : (
                  <div className="list">
                    {filteredClasses.map((c) => {
                      const isAboveKkm = c.avg >= schoolKkm;
                      const tone = isAboveKkm ? 'success' : 'danger';
                      return (
                        <Tile key={c.name} tone={tone} className="space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="actions">
                              <span className="list-title">Kelas {c.name}</span>
                              <Badge tone={tone} useToneVar>
                                {c.graded} Nilai
                              </Badge>
                            </div>
                            <div className="actions">
                              <span className="list-meta">
                                Tuntas: {c.passed} • Remedial: {c.belowKkm}
                              </span>
                              <Badge tone={tone}>{c.avg}</Badge>
                            </div>
                          </div>
                          <progress
                            className={`progress ${isAboveKkm ? 'progress-success' : ''}`}
                            value={Math.min(100, Math.max(0, Number(c.avg) || 0))}
                            max={100}
                          />
                        </Tile>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="toolbar justify-between pt-2">
                <div className="actions">
                  <Badge tone="success">Rata-rata Di Atas KKM (&gt;= {schoolKkm})</Badge>
                  <Badge tone="danger">Di Bawah KKM (&lt; {schoolKkm})</Badge>
                </div>

                <Button
                  href="/wali-kelas"
                  variant="ghost"
                  size="sm"
                  endIcon={<ArrowRight size={14} weight="duotone" aria-hidden="true" />}
                >
                  Buka Rekapitulasi Rapor per Rombel
                </Button>
              </div>
            </Panel>
          </RevealBlock>

          {/* CHART 2: Distribusi Predikat Capaian Rapor */}
          <RevealBlock delay={2} className="lg:col-span-4 flex">
            <Panel
              title="Distribusi Predikat Nilai Rapor"
              subtitle={
                isTeacher
                  ? 'Proporsi predikat capaian siswa pada kelas & mapel yang Anda ampu.'
                  : 'Proporsi predikat capaian A, B, C, dan D siswa sekolah.'
              }
              icon={<Medal size={20} weight="duotone" aria-hidden="true" />}
              badges={<Badge tone="info">{predicateDistribution.total} Nilai Masuk</Badge>}
              className="flex-1 flex flex-col justify-between"
            >
              <div className="space-y-3">
                {predicateItems.map((item) => (
                  <Tile key={item.grade} tone={item.tone} className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="actions">
                        <Badge tone={item.tone}>{item.grade}</Badge>
                        <span className="list-title">{item.label}</span>
                      </div>
                      <Badge tone={item.tone}>{item.data.percent}%</Badge>
                    </div>
                    <progress
                      className={`progress ${item.progressClass}`.trim()}
                      value={item.data.percent}
                      max={100}
                    />
                    <span className="hint block">{item.data.count} Nilai</span>
                  </Tile>
                ))}
              </div>

              <p className="hint text-center m-0">
                Rentang predikat otomatis sesuai Kurikulum Merdeka
              </p>
            </Panel>
          </RevealBlock>
        </section>

        {/* ────────────────────────────────────────────────────────── */}
        {/* GRID CHART 3 & 4 (CAPAIAN MAPEL & KETUNTASAN PER KELAS) */}
        {/* ────────────────────────────────────────────────────────── */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* CHART 3: Analisis Capaian Rata-Rata per Mata Pelajaran */}
          <RevealBlock delay={3} className="lg:col-span-7 flex">
            <Panel
              title="Analisis Rata-rata per Mata Pelajaran"
              subtitle="Capaian nilai rerata mata pelajaran dari data penilaian e-Rapor."
              icon={<Books size={20} weight="duotone" aria-hidden="true" />}
              badges={<Badge tone="primary">{rawSubjects.length} Mapel Terdata</Badge>}
              className="flex-1 flex flex-col justify-between"
            >
              {rawSubjects.length === 0 ? (
                <Tile tone="primary" className="text-center py-8 space-y-1">
                  <p className="list-title m-0">Belum Ada Nilai Mata Pelajaran</p>
                  <p className="list-meta m-0">
                    Statistik mata pelajaran akan tampil setelah guru melakukan input nilai.
                  </p>
                </Tile>
              ) : (
                <div className="list">
                  {rawSubjects.map((sub, idx) => {
                    const isHighest = idx === 0 && rawSubjects.length > 1;
                    const isLowest = idx === rawSubjects.length - 1 && rawSubjects.length > 1;
                    const isAboveKkm = sub.avg >= schoolKkm;
                    const tone = isAboveKkm ? 'primary' : 'danger';

                    return (
                      <Tile key={sub.code || idx} tone={tone} className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="actions">
                            <span className="list-title">{sub.name}</span>
                            {isHighest && <Badge tone="success">Tertinggi</Badge>}
                            {isLowest && <Badge tone="warning">Perlu Penguatan</Badge>}
                          </div>
                          <div className="actions">
                            <span className="list-meta">({sub.graded} siswa)</span>
                            <Badge tone={tone}>{sub.avg}</Badge>
                          </div>
                        </div>

                        <progress
                          className={`progress ${isAboveKkm ? 'progress-success' : ''}`}
                          value={Math.min(100, Math.max(0, Number(sub.avg) || 0))}
                          max={100}
                        />
                      </Tile>
                    );
                  })}
                </div>
              )}

              <div className="kv-panel">
                <div className="kv-row">
                  <span className="hint m-0">Batas standar ketuntasan KKM {schoolKkm}</span>
                  <span className="hint m-0">Skala 0 – 100</span>
                </div>
              </div>
            </Panel>
          </RevealBlock>

          {/* CHART 4: Rasio Ketuntasan Belajar per Kelas */}
          <RevealBlock delay={4} className="lg:col-span-5 flex">
            <Panel
              title="Rasio Ketuntasan Belajar per Kelas"
              subtitle="Perbandingan siswa tuntas vs siswa yang memerlukan remedial."
              icon={<ChartPieSlice size={20} weight="duotone" aria-hidden="true" />}
              className="flex-1 flex flex-col justify-between"
            >
              <div className="space-y-4">
                {filteredClasses.length === 0 ? (
                  <Tile tone="info" className="text-center py-8 space-y-1">
                    <p className="list-title m-0">Belum Ada Data Rombel</p>
                    <p className="list-meta m-0">
                      Rasio ketuntasan akan terhitung otomatis sesuai data rombel.
                    </p>
                  </Tile>
                ) : (
                  <div className="list">
                    {filteredClasses.map((c) => {
                      const total = c.graded || 1;
                      const passPercent = c.graded > 0 ? Math.round((c.passed / total) * 100) : 0;
                      const tone = passPercent >= 75 ? 'success' : 'warning';

                      return (
                        <Tile key={c.name} tone={tone} className="space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="list-title">Kelas {c.name}</span>
                            <div className="actions">
                              <Badge tone="success">{c.passed} Tuntas</Badge>
                              <Badge tone="warning">{c.belowKkm} Remedial</Badge>
                              <span className="hint">({passPercent}%)</span>
                            </div>
                          </div>

                          <progress
                            className="progress progress-success"
                            value={passPercent}
                            max={100}
                          />
                        </Tile>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="kv-panel">
                <div className="kv-row">
                  <Badge tone="success">Total Tuntas: {metrics.totalPassed}</Badge>
                  <Badge tone="warning">Remedial: {metrics.totalRemedial}</Badge>
                </div>
                <p className="hint m-0">
                  Siswa dengan capaian di bawah batas KKM {schoolKkm} berhak mengikuti program tindak lanjut remedial.
                </p>
              </div>
            </Panel>
          </RevealBlock>
        </section>

        {/* ────────────────────────────────────────────────────────── */}
        {/* ACTIONABLE INSIGHTS: TOP STUDENTS & REMEDIAL FOCUS */}
        {/* ────────────────────────────────────────────────────────── */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Card: Top Siswa Berprestasi */}
          <RevealBlock delay={5} className="flex">
            <Panel
              title="Siswa Peraih Rata-Rata Tertinggi"
              subtitle="Peringkat capaian nilai tertinggi dari penilaian yang masuk"
              icon={<Trophy size={20} weight="duotone" aria-hidden="true" />}
              badges={<Badge tone="success">Prestasi</Badge>}
              className="flex-1"
            >
              {topStudents.length === 0 ? (
                <Tile tone="success" className="text-center py-8">
                  <p className="list-meta m-0">
                    Belum ada data peringkat siswa berprestasi untuk periode ini.
                  </p>
                </Tile>
              ) : (
                <div className="list">
                  {topStudents.map((s, i) => (
                    <Tile
                      key={s.student_id || s.nisn || i}
                      tone="success"
                      className="flex items-center justify-between gap-3 flex-wrap"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Badge tone={i === 0 ? 'warning' : 'primary'}>#{i + 1}</Badge>
                        <div className="min-w-0">
                          <p className="list-title truncate m-0">{s.student_name}</p>
                          <p className="list-meta m-0">
                            NISN: {s.nisn || '-'} • Kelas {s.class_name}
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <Badge tone="success">
                          {Number(s.average_score?.toFixed(1)) || s.average_score}
                        </Badge>
                        <span className="hint block mt-0.5">Rata-rata</span>
                      </div>
                    </Tile>
                  ))}
                </div>
              )}
            </Panel>
          </RevealBlock>

          {/* Card: Siswa Butuh Pendampingan Remedial */}
          <RevealBlock delay={6} className="flex">
            <Panel
              title="Siswa Prioritas Pendampingan Remedial"
              subtitle={`Peserta didik dengan nilai di bawah KKM ${schoolKkm}`}
              icon={<UserFocus size={20} weight="duotone" aria-hidden="true" />}
              badges={<Badge tone="warning">Perlu Tindakan</Badge>}
              className="flex-1"
            >
              {remedialStudents.length === 0 ? (
                <Tile tone="warning" className="text-center py-8">
                  <p className="list-meta m-0">
                    {metrics.totalGraded > 0
                      ? 'Seluruh siswa yang dinilai telah mencapai KKM 75 (tidak ada remedial).'
                      : 'Belum ada data penilaian remedial untuk periode ini.'}
                  </p>
                </Tile>
              ) : (
                <div className="list">
                  {remedialStudents.map((s, i) => (
                    <Tile
                      key={s.student_id || s.nisn || i}
                      tone="warning"
                      className="flex items-center justify-between gap-3 flex-wrap"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="list-title truncate m-0">{s.student_name}</p>
                        <p className="list-meta m-0">
                          Kelas {s.class_name} • Mapel:{' '}
                          <strong>
                            {Array.isArray(s.subjects)
                              ? s.subjects.join(', ')
                              : s.subjects || s.subject || 'Mapel Rapor'}
                          </strong>
                        </p>
                      </div>

                      <div className="text-right shrink-0">
                        <Badge tone="danger">
                          {Number(s.lowest_score?.toFixed(1)) || s.lowest_score}
                        </Badge>
                        <span className="hint block mt-0.5">KKM {schoolKkm}</span>
                      </div>
                    </Tile>
                  ))}
                </div>
              )}
            </Panel>
          </RevealBlock>
        </section>
    </div>
  );
}
