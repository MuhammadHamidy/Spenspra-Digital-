'use client';

import React, { useEffect, useMemo, useState, useCallback } from 'react';
import dynamic from 'next/dynamic';
import { tokenStorage } from '@/lib/common/tokenStorage';
import { accountApiAdapter } from '@/lib/features/auth/infrastructure/accountApiAdapter';
import { gradeApi } from '@/lib/gradeApi';
import { exportToExcelXml } from '@/lib/excelExport';
import { getSchoolAcademicPeriod } from '@/lib/academicPeriod';
import { classApiAdapter } from '@/lib/features/classes/infrastructure/classApiAdapter';
import { elearningApi } from '@/lib/elearningApi';
import WaliKelasHeaderBanner from '@/features/wali-kelas/components/WaliKelasHeaderBanner';
import WaliKelasStatsBar from '@/features/wali-kelas/components/WaliKelasStatsBar';
import WaliKelasToolbar from '@/features/wali-kelas/components/WaliKelasToolbar';
import WaliKelasStudentTable, { SUBJECT_COLUMNS } from '@/features/wali-kelas/components/WaliKelasStudentTable';
import {
  ArrowsClockwise,
  BookOpenText,
  CheckCircle,
  DownloadSimple,
  Lock,
  Trophy,
  X,
} from '@phosphor-icons/react';
import { Badge, Button, Panel, Tile } from '@/components/ui';
import { useRevealOnScroll } from '@/components/MotionPrimitives';

// Lazy loading modals agar tidak membebani initial bundle
const StudentReportModal = dynamic(() => import('@/components/StudentReportModal'), {
  ssr: false,
  loading: () => null,
});

const BulkStudentReportModal = dynamic(() => import('@/components/BulkStudentReportModal'), {
  ssr: false,
  loading: () => null,
});

const AttendanceModal = dynamic(() => import('@/features/wali-kelas/components/AttendanceModal'), {
  ssr: false,
  loading: () => null,
});

const DigitalSignatureModal = dynamic(() => import('@/components/DigitalSignatureModal'), {
  ssr: false,
  loading: () => null,
});

export default function WaliKelasRaporPage() {
  const [selectedClass, setSelectedClass] = useState('');
  const [availableClasses, setAvailableClasses] = useState([]);
  const [isAdminOrKepalaSekolah, setIsAdminOrKepalaSekolah] = useState(false);
  const [isSignatureModalOpen, setIsSignatureModalOpen] = useState(false);
  const [isWalas, setIsWalas] = useState(false);
  const [isCheckingWalas, setIsCheckingWalas] = useState(true);
  const [gradesData, setGradesData] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [academicYear, setAcademicYear] = useState(() => getSchoolAcademicPeriod().year);
  const [semester, setSemester] = useState(() => getSchoolAcademicPeriod().semester);
  const [schoolKkm] = useState(() => getSchoolAcademicPeriod().kkm);
  const [endorsement, setEndorsement] = useState(null);
  const [selectedStudentForReport, setSelectedStudentForReport] = useState(null);
  const [isBulkPrintModalOpen, setIsBulkPrintModalOpen] = useState(false);

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Data Wali Kelas (Otomatis dari SSO)
  const [teacherName, setTeacherName] = useState('-');
  const [teacherNip, setTeacherNip] = useState('-');

  // State Tab & Rekap Hasil Ujian UAS / ASAS Semester
  const [walasActiveTab, setWalasActiveTab] = useState('RAPOR_SUMMARY'); // 'RAPOR_SUMMARY' | 'UAS_RECAP'
  const [uasRecapData, setUasRecapData] = useState(null);
  const [isLoadingUasRecap, setIsLoadingUasRecap] = useState(false);
  const [uasSearchQuery, setUasSearchQuery] = useState('');

  // Kehadiran Siswa
  const [attendanceMap, setAttendanceMap] = useState({});
  const [isAttendanceModalOpen, setIsAttendanceModalOpen] = useState(false);
  const [tempAttendance, setTempAttendance] = useState({});
  const [attendanceSaveNotice, setAttendanceSaveNotice] = useState(false);
  const [allTeachers, setAllTeachers] = useState([]);
  const { ref: uasRecapRevealRef, visible: uasRecapVisible } = useRevealOnScroll();

  useEffect(() => {
    const period = getSchoolAcademicPeriod();
    if (period?.year) setAcademicYear(period.year);
    if (period?.semester) setSemester(period.semester);

    const user = tokenStorage.getUser();
    if (user) {
      if (user.fullName || user.full_name) {
        setTeacherName(user.fullName || user.full_name);
      }
      if (user.nimNip || user.nip) {
        setTeacherNip(user.nimNip || user.nip);
      }
      const roleStr = String(user.role || user.roleName || user.role_id || '').toUpperCase();
      const isPrivileged = roleStr.includes('ADMIN') || roleStr.includes('KEPALA');
      setIsAdminOrKepalaSekolah(isPrivileged);

      if (isPrivileged) {
        setIsWalas(true);
      }

      classApiAdapter.getAll().then((classes) => {
        if (Array.isArray(classes) && classes.length > 0) {
          const unique = [...new Set(classes.map((c) => (c.class_code || c.name || '').replace(/^Kelas\s*/i, '').trim()).filter(Boolean))].sort();
          if (unique.length > 0) {
            setAvailableClasses(unique);
            if (isPrivileged) {
              setSelectedClass((prev) => (prev && unique.includes(prev) ? prev : unique[0]));
            }
          }
        }
      });

      const directClass = user.className || user.class_name;

      accountApiAdapter.getTeachers().then((teachers) => {
        if (Array.isArray(teachers)) {
          setAllTeachers(teachers);
          const me = teachers.find(
            (t) =>
              t.id === user.id ||
              (user.nimNip && t.nim_nip === user.nimNip) ||
              (t.full_name && user.fullName && t.full_name.toLowerCase() === user.fullName.toLowerCase())
          );

          if (isPrivileged) {
            setIsWalas(true);
            setIsCheckingWalas(false);
            return;
          }

          const assignedClass = me?.class_name || directClass;
          if (assignedClass) {
            const clean = assignedClass.replace(/^Kelas\s*/i, '').trim();
            setSelectedClass(clean);
            setIsWalas(true);
          } else {
            setIsWalas(false);
            setSelectedClass('');
          }
        } else {
          if (!isPrivileged) {
            if (directClass) {
              const clean = directClass.replace(/^Kelas\s*/i, '').trim();
              setSelectedClass(clean);
              setIsWalas(true);
            } else {
              setIsWalas(false);
              setSelectedClass('');
            }
          }
        }
        setIsCheckingWalas(false);
      }).catch(() => {
        if (!isPrivileged) {
          if (directClass) {
            const clean = directClass.replace(/^Kelas\s*/i, '').trim();
            setSelectedClass(clean);
            setIsWalas(true);
          } else {
            setIsWalas(false);
            setSelectedClass('');
          }
        }
        setIsCheckingWalas(false);
      });
    } else {
      setIsCheckingWalas(false);
    }
  }, []);

  useEffect(() => {
    if (isAdminOrKepalaSekolah && allTeachers.length > 0) {
      const cleanClass = selectedClass.replace(/^Kelas\s*/i, '').trim();
      const walas = allTeachers.find((t) => {
        const c = (t.class_name || t.className || '').replace(/^Kelas\s*/i, '').trim();
        return c.toLowerCase() === cleanClass.toLowerCase();
      });
      if (walas) {
        setTeacherName(walas.full_name || walas.fullName || `Wali Kelas ${cleanClass}`);
        setTeacherNip(walas.nim_nip || walas.nip || '-');
      } else {
        setTeacherName(`Wali Kelas ${cleanClass}`);
        setTeacherNip('-');
      }
    }
  }, [selectedClass, isAdminOrKepalaSekolah, allTeachers]);

  const fetchClassGrades = useCallback(async (className, year, sem) => {
    if (!className) {
      setIsLoading(false);
      setGradesData([]);
      return;
    }
    setIsLoading(true);
    const cleanClass = className.replace(/^Kelas\s*/i, '');
    const currentYear = year || academicYear;
    const currentSem = sem || semester;

    try {
      const [res, ssoStudents, endRes] = await Promise.all([
        gradeApi.getGrades({
          className: cleanClass,
          assessmentType: 'PTS',
          academicYear: currentYear,
          semester: currentSem.toUpperCase(),
        }),
        accountApiAdapter.getStudents().catch(() => []),
        gradeApi.getEndorsements({
          academicYear: currentYear,
          semester: currentSem.toUpperCase(),
        }).catch(() => ({ data: [] })),
      ]);

      if (endRes?.success && Array.isArray(endRes.data)) {
        const found = endRes.data.find(
          (e) => e.class_name === cleanClass || e.class_name === `Kelas ${cleanClass}`
        );
        setEndorsement(found || null);
      } else {
        setEndorsement(null);
      }

      let loadedGrades = [];
      if (res?.success && Array.isArray(res.data) && res.data.length > 0) {
        loadedGrades = res.data;
      }

      const matchingSsoStudents = (Array.isArray(ssoStudents) ? ssoStudents : []).filter((s) => {
        const sClass = (s.class_name || s.className || '').replace(/^Kelas\s*/i, '').trim();
        return sClass.toLowerCase() === cleanClass.toLowerCase() ||
               (cleanClass === '7A' && (sClass === 'VII-A' || sClass === 'VII A'));
      });

      const existingStudentIds = new Set(loadedGrades.map((g) => g.student_id || g.nisn));
      matchingSsoStudents.forEach((student) => {
        const sid = student.id || student.nisn;
        if (!existingStudentIds.has(sid)) {
          loadedGrades.push({
            student_id: student.id,
            person_id: student.person_id || null,
            nisn: student.nisn || student.nim_nip || '-',
            student_name: student.full_name || student.fullName || student.name,
            class_name: cleanClass,
            score: -1,
            subject_code: '',
            predicate: '-',
            description: '',
          });
        }
      });

      setGradesData(loadedGrades);
    } catch (err) {
      console.warn('Gagal memuat nilai kelas dari e-Rapor API:', err);
      try {
        const ssoStudents = await accountApiAdapter.getStudents();
        const fallback = (Array.isArray(ssoStudents) ? ssoStudents : [])
          .filter((s) => {
            const sClass = (s.class_name || s.className || '').replace(/^Kelas\s*/i, '').trim();
            return sClass.toLowerCase() === cleanClass.toLowerCase() ||
                   (cleanClass === '7A' && (sClass === 'VII-A' || sClass === 'VII A'));
          })
          .map((s) => ({
            student_id: s.id,
            person_id: s.person_id || null,
            nisn: s.nisn || s.nim_nip || '-',
            student_name: s.full_name || s.fullName || s.name,
            class_name: cleanClass,
            score: -1,
            subject_code: '',
            predicate: '-',
            description: '',
          }));
        setGradesData(fallback);
      } catch {
        setGradesData([]);
      }
    } finally {
      setIsLoading(false);
    }
  }, [academicYear, semester]);

  useEffect(() => {
    fetchClassGrades(selectedClass, academicYear, semester);
  }, [selectedClass, academicYear, semester, fetchClassGrades]);

  const studentsSummary = useMemo(() => {
    const studentMap = {};

    gradesData.forEach((item) => {
      const sId = item.student_id || item.nisn;
      if (!sId) return;
      if (!studentMap[sId]) {
        studentMap[sId] = {
          id: sId,
          nisn: item.nisn || '-',
          name: item.student_name || 'Siswa',
          className: item.class_name || selectedClass,
          scores: {},
          descriptions: {},
        };
      }
      if (typeof item.score === 'number' && item.score >= 0) {
        studentMap[sId].scores[item.subject_code] = item.score;
      }
      if (item.description) {
        studentMap[sId].descriptions[item.subject_code] = item.description;
      }
    });

    const studentsList = Object.values(studentMap).map((student) => {
      const scoreValues = Object.values(student.scores).filter((v) => typeof v === 'number');
      const totalScore = scoreValues.reduce((acc, curr) => acc + curr, 0);
      const avgScore = scoreValues.length > 0 ? Number((totalScore / scoreValues.length).toFixed(1)) : 0;
      const isComplete = SUBJECT_COLUMNS.every((col) => student.scores[col.code] !== undefined);
      const isPassed = avgScore >= schoolKkm;
      const att = attendanceMap[student.id] || { hadir: 58, sakit: 0, izin: 0, alfa: 0 };

      return {
        ...student,
        totalScore,
        avgScore,
        isComplete,
        isPassed,
        attendance: att,
      };
    });

    studentsList.sort((a, b) => {
      if (b.avgScore !== a.avgScore) return b.avgScore - a.avgScore;
      return a.name.localeCompare(b.name);
    });

    return studentsList.map((student, idx) => ({
      ...student,
      rank: student.avgScore > 0 ? idx + 1 : '-',
    }));
  }, [gradesData, selectedClass, attendanceMap, schoolKkm]);

  const filteredStudents = useMemo(() => {
    if (!searchQuery) return studentsSummary;
    const q = searchQuery.toLowerCase();
    return studentsSummary.filter(
      (s) => s.name.toLowerCase().includes(q) || s.nisn.includes(q)
    );
  }, [studentsSummary, searchQuery]);

  useEffect(() => {
    setCurrentPage(1);
  }, [selectedClass, searchQuery]);

  const paginatedStudents = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredStudents.slice(start, start + pageSize);
  }, [filteredStudents, currentPage, pageSize]);

  const totalStudents = studentsSummary.length;
  const classAverage =
    totalStudents > 0
      ? Number((studentsSummary.reduce((acc, s) => acc + s.avgScore, 0) / totalStudents).toFixed(1))
      : 0;
  const passedStudents = studentsSummary.filter((s) => s.isPassed).length;
  const remedialStudents = totalStudents - passedStudents;

  const handlePrint = () => {
    window.print();
  };

  const handleExportExcel = () => {
    const headers = [
      'No',
      'NISN',
      'Nama Siswa',
      'Kelas',
      ...SUBJECT_COLUMNS.map((c) => c.label),
      'Total Nilai',
      'Rata-rata',
      'Peringkat',
      'Hadir',
      'Sakit',
      'Izin',
      'Alfa',
      'Status KKM (75)',
    ];

    const rows = studentsSummary.map((s, idx) => {
      const subjectScores = SUBJECT_COLUMNS.map((c) => {
        const val = s.scores[c.code];
        return typeof val === 'number' ? val : '-';
      });
      return [
        idx + 1,
        s.nisn,
        s.name,
        `Kelas ${selectedClass}`,
        ...subjectScores,
        s.totalScore,
        s.avgScore,
        s.rank,
        s.attendance?.hadir ?? 58,
        s.attendance?.sakit ?? 0,
        s.attendance?.izin ?? 0,
        s.attendance?.alfa ?? 0,
        s.isPassed ? 'TUNTAS' : 'REMEDIAL',
      ];
    });

    exportToExcelXml({
      filename: `Buku_Nilai_Kelas_${selectedClass}_${academicYear.replace('/', '-')}_${semester}.xls`,
      sheetName: `Kelas ${selectedClass}`,
      title: 'BUKU INDUK REKAPITULASI NILAI KELAS',
      subtitle: `SMP NEGERI 1 PRAMBON • TAHUN AJARAN ${academicYear} SEMESTER ${semester.toUpperCase()}`,
      metadata: [
        { label: 'Kelas Binaan', value: `Kelas ${selectedClass}` },
        { label: 'Wali Kelas', value: `${teacherName} (NIP. ${teacherNip})` },
        { label: 'Status Pengesahan', value: endorsement?.status === 'APPROVED' ? 'DISAHKAN KEPALA SEKOLAH' : 'BELUM DISAHKAN' },
        { label: 'Rata-rata Kelas', value: classAverage },
        { label: 'Tanggal Unduh', value: new Date().toLocaleDateString('id-ID', { dateStyle: 'full' }) },
      ],
      headers,
      rows,
    });
  };

  const attendanceStorageKey = `spenspra_attendance_${selectedClass}_${academicYear.replace('/', '_')}_${semester}`;

  useEffect(() => {
    if (!selectedClass) return;
    try {
      const stored = localStorage.getItem(`spenspra_attendance_${selectedClass}_${academicYear.replace('/', '_')}_${semester}`);
      if (stored) {
        setAttendanceMap(JSON.parse(stored));
      }
    } catch (e) {}
  }, [selectedClass, academicYear, semester]);

  const handleOpenAttendanceModal = () => {
    const initialMap = {};
    studentsSummary.forEach((s) => {
      initialMap[s.id] = {
        hadir: s.attendance?.hadir ?? 58,
        sakit: s.attendance?.sakit ?? 0,
        izin: s.attendance?.izin ?? 0,
        alfa: s.attendance?.alfa ?? 0,
      };
    });
    setTempAttendance(initialMap);
    setIsAttendanceModalOpen(true);
  };

  const handleSaveAttendance = () => {
    const updated = {
      ...attendanceMap,
      ...tempAttendance,
    };
    setAttendanceMap(updated);
    try {
      localStorage.setItem(attendanceStorageKey, JSON.stringify(updated));
    } catch (e) {}
    setIsAttendanceModalOpen(false);
    setAttendanceSaveNotice(true);
    setTimeout(() => setAttendanceSaveNotice(false), 4000);
  };

  const loadUasRecap = useCallback(async (cls) => {
    if (!cls) return;
    setIsLoadingUasRecap(true);
    try {
      const res = await elearningApi.getUASClassRecap(cls);
      setUasRecapData(res);
    } catch (err) {
      console.error('Failed to load UAS recap:', err);
    } finally {
      setIsLoadingUasRecap(false);
    }
  }, []);

  useEffect(() => {
    if (selectedClass) {
      loadUasRecap(selectedClass);
    }
  }, [selectedClass, loadUasRecap]);

  const handleExportUasExcel = () => {
    if (!uasRecapData || !uasRecapData.matrix || uasRecapData.matrix.length === 0) {
      alert('Belum ada data nilai UAS untuk diekspor!');
      return;
    }

    const subjects = uasRecapData.subjects || [];
    const headers = [
      'No',
      'NISN',
      'Nama Siswa',
      'Kelas',
      ...subjects.map((sb) => sb.name || sb.code),
      'Total Nilai',
      'Rata-rata',
      'Peringkat Kelas',
    ];

    const rows = uasRecapData.matrix.map((row, idx) => {
      const subScores = subjects.map((sb) => {
        const key = sb.code || sb.name;
        const score = row.scores[key];
        return typeof score === 'number' ? score : '-';
      });

      return [
        idx + 1,
        row.nisn || '-',
        row.name,
        `Kelas ${selectedClass}`,
        ...subScores,
        row.totalScore || 0,
        row.average !== null ? row.average : '-',
        row.rank || '-',
      ];
    });

    exportToExcelXml({
      filename: `Rekap_Nilai_UAS_ASAS_Kelas_${selectedClass}_${academicYear.replace('/', '-')}.xls`,
      sheetName: `UAS Kelas ${selectedClass}`,
      title: 'REKAPITULASI HASIL ASESMEN SUMATIF AKHIR SEMESTER (ASAS / UAS)',
      subtitle: `SMP NEGERI 1 PRAMBON • TAHUN AJARAN ${academicYear} SEMESTER ${semester.toUpperCase()}`,
      metadata: [
        { label: 'Kelas Binaan', value: `Kelas ${selectedClass}` },
        { label: 'Wali Kelas', value: `${teacherName} (NIP. ${teacherNip})` },
        { label: 'Total Siswa Terdaftar (SSO)', value: uasRecapData.students.length },
        { label: 'Total Ujian UAS Terbit', value: uasRecapData.uasExams.length },
        { label: 'Tanggal Ekspor', value: new Date().toLocaleDateString('id-ID', { dateStyle: 'full' }) },
      ],
      headers,
      rows,
    });
  };

  const updateTempAttendanceItem = (studentId, field, value) => {
    const num = Math.max(0, parseInt(value, 10) || 0);
    setTempAttendance((prev) => ({
      ...prev,
      [studentId]: {
        ...(prev[studentId] || { hadir: 60, sakit: 0, izin: 0, alfa: 0 }),
        [field]: num,
      },
    }));
  };

  const handleSaveSignature = async ({ signatureData, signatureType, notes, principalName, principalNip }) => {
    try {
      const user = tokenStorage.getUser();
      const finalPrincipalName = principalName?.trim() || user?.fullName || user?.full_name || 'Kepala Sekolah SMPN 1 Prambon';
      const finalPrincipalNip = principalNip?.trim() || user?.nimNip || user?.nip || '';

      const payload = {
        class_name: selectedClass,
        academic_year: academicYear,
        semester: semester.toUpperCase(),
        assessment_type: 'PTS',
        principal_id: user?.id || '',
        principal_name: finalPrincipalName,
        principal_nip: finalPrincipalNip,
        signature_type: signatureType,
        signature_data: signatureData,
        status: 'APPROVED',
        notes: notes || 'Disahkan oleh Kepala Sekolah SMPN 1 Prambon',
      };

      const res = await gradeApi.saveEndorsement(payload);
      if (res?.success) {
        setEndorsement(payload);
        setIsSignatureModalOpen(false);
      } else {
        alert(res?.error?.message || 'Gagal menyimpan pengesahan ke server');
      }
    } catch (err) {
      alert(`Terjadi kesalahan saat menyimpan pengesahan: ${err.message}`);
    }
  };

  if (isCheckingWalas) {
    return (
      <div className="page">
        <Panel className="py-16 flex flex-col items-center justify-center gap-3">
          <span className="spinner" aria-hidden="true" />
          <p className="list-meta m-0">Memeriksa penugasan wali kelas...</p>
        </Panel>
      </div>
    );
  }

  if (!isWalas && !isAdminOrKepalaSekolah) {
    return (
      <div className="page">
        <Panel className="max-w-2xl mx-auto text-center space-y-4">
          <span className="tile__icon mx-auto" aria-hidden="true">
            <Lock size={22} weight="duotone" />
          </span>
          <div>
            <Badge tone="warning">Akses Terkunci</Badge>
          </div>
          <h2 className="page-title">
            Anda Belum Ditugaskan Sebagai Wali Kelas
          </h2>
          <p className="page-subtitle max-w-lg mx-auto">
            Halaman Rekapitulasi dan Buku Nilai Wali Kelas hanya dapat diakses oleh Bapak/Ibu Guru yang telah ditugaskan secara resmi sebagai Wali Kelas untuk Tahun Ajaran <strong>{academicYear} ({semester})</strong>.
          </p>
          <Tile category="akademik" className="max-w-md mx-auto text-left space-y-2">
            <div className="list-title">Nama Guru: {teacherName}</div>
            <div className="list-meta">NIP: {teacherNip}</div>
            <p className="hint m-0">
              Jika Anda merupakan wali kelas aktif pada tahun ajaran ini, silakan hubungi <strong>Administrator e-Rapor</strong> untuk memperbarui penugasan kelas Anda di menu <em>Data Guru &amp; Walas</em>.
            </p>
          </Tile>
        </Panel>
      </div>
    );
  }

  return (
    <div className="page pb-12">
      {/* 1. Header Banner */}
      <WaliKelasHeaderBanner
        selectedClass={selectedClass}
        teacherName={teacherName}
        teacherNip={teacherNip}
        academicYear={academicYear}
        semester={semester}
        setAcademicYear={setAcademicYear}
        setSemester={setSemester}
        endorsement={endorsement}
        isAdminOrKepalaSekolah={isAdminOrKepalaSekolah}
        onOpenSignature={() => setIsSignatureModalOpen(true)}
      />

      {/* Tab Navigation Menu Wali Kelas */}
      <div className="tabs print:hidden" role="tablist" aria-label="Menu Wali Kelas">
        <button
          type="button"
          role="tab"
          aria-selected={walasActiveTab === 'RAPOR_SUMMARY'}
          onClick={() => setWalasActiveTab('RAPOR_SUMMARY')}
          className={`tab ${walasActiveTab === 'RAPOR_SUMMARY' ? 'is-active' : ''}`.trim()}
        >
          <BookOpenText size={18} weight="duotone" aria-hidden="true" />
          <span>Buku Nilai Rapor Sisipan &amp; Kehadiran</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={walasActiveTab === 'UAS_RECAP'}
          onClick={() => {
            setWalasActiveTab('UAS_RECAP');
            if (!uasRecapData && selectedClass) loadUasRecap(selectedClass);
          }}
          className={`tab ${walasActiveTab === 'UAS_RECAP' ? 'is-active' : ''}`.trim()}
        >
          <Trophy size={18} weight="duotone" aria-hidden="true" />
          <span>Rekapitulasi Hasil UAS / ASAS Semester (CBT)</span>
        </button>
      </div>

      {/* Notifikasi Penyimpanan Kehadiran */}
      {attendanceSaveNotice && (
        <div className="alert alert-success tone-success justify-between items-center print:hidden">
          <div className="flex items-center gap-2">
            <CheckCircle size={20} weight="duotone" className="shrink-0" aria-hidden="true" />
            <span>Data kehadiran siswa berhasil disimpan dan otomatis masuk ke lembar Rapor Sisipan!</span>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setAttendanceSaveNotice(false)}
            className="btn-icon"
            aria-label="Tutup notifikasi"
          >
            <X size={16} weight="bold" aria-hidden="true" />
          </Button>
        </div>
      )}

      {/* KONTEN TAB 1: BUKU NILAI RAPOR & KEHADIRAN */}
      {walasActiveTab === 'RAPOR_SUMMARY' && (
        <>
          {/* 2. Filter & Stat Bar */}
          <WaliKelasStatsBar
            kkm={schoolKkm}
            selectedClass={selectedClass}
            setSelectedClass={setSelectedClass}
            isAdminOrKepalaSekolah={isAdminOrKepalaSekolah}
            availableClasses={availableClasses}
            totalStudents={totalStudents}
            classAverage={classAverage}
            passedStudents={passedStudents}
            remedialStudents={remedialStudents}
          />

          {/* 3. Action Toolbar */}
          <WaliKelasToolbar
            onOpenAttendance={handleOpenAttendanceModal}
            onPrint={handlePrint}
            onExportExcel={handleExportExcel}
            onBulkPrint={() => setIsBulkPrintModalOpen(true)}
            isAdminOrKepalaSekolah={isAdminOrKepalaSekolah}
            onOpenSignature={() => setIsSignatureModalOpen(true)}
          />

          {/* 4. Tabel Nilai & Paginasi */}
          <WaliKelasStudentTable
            kkm={schoolKkm}
            isLoading={isLoading}
            selectedClass={selectedClass}
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            paginatedStudents={paginatedStudents}
            filteredStudentsCount={filteredStudents.length}
            currentPage={currentPage}
            pageSize={pageSize}
            setCurrentPage={setCurrentPage}
            setPageSize={setPageSize}
            onSelectStudentForReport={setSelectedStudentForReport}
          />
        </>
      )}

      {/* KONTEN TAB 2: REKAPITULASI HASIL UAS / ASAS SEMESTER (CBT SERENTAK) */}
      {walasActiveTab === 'UAS_RECAP' && (
        <div className="space-y-4">
          {/* Toolbar UAS Rekap */}
          <Panel
            title={`Rekapitulasi Nilai Seluruh Mata Pelajaran Kelas ${selectedClass}`}
            subtitle="Nilai CBT mengalir otomatis dari lembar pengerjaan siswa. Data siswa & mata pelajaran terintegrasi 100% dari SSO & e-Rapor."
            icon={<Trophy size={20} weight="duotone" aria-hidden="true" />}
            badges={<Badge tone="primary">UAS / ASAS Semester</Badge>}
            action={
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  loading={isLoadingUasRecap}
                  onClick={() => loadUasRecap(selectedClass)}
                  disabled={isLoadingUasRecap}
                  title="Muat Ulang Data Nilai dari Server"
                  startIcon={<ArrowsClockwise size={16} weight="duotone" aria-hidden="true" />}
                >
                  {isLoadingUasRecap ? 'Memuat...' : 'Segarkan'}
                </Button>

                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleExportUasExcel}
                  disabled={!uasRecapData?.matrix?.length}
                  title="Unduh format spreadsheet Excel (.xlsx)"
                  startIcon={<DownloadSimple size={16} weight="duotone" aria-hidden="true" />}
                >
                  Unduh Rekap Excel (.xlsx)
                </Button>
              </>
            }
          >
            {/* Filter Pencarian Siswa */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="w-full max-w-xs">
                <input
                  type="text"
                  placeholder="Cari siswa atau NISN..."
                  aria-label="Cari siswa atau NISN"
                  value={uasSearchQuery}
                  onChange={(e) => setUasSearchQuery(e.target.value)}
                  className="input"
                />
              </div>

              <div className="actions">
                <span className="list-meta">
                  Total Siswa (SSO): <strong>{uasRecapData?.students?.length || 0}</strong>
                </span>
                <span className="list-meta">•</span>
                <span className="list-meta">
                  Ujian Terbit: <strong>{uasRecapData?.uasExams?.length || 0} Mapel</strong>
                </span>
              </div>
            </div>
          </Panel>

          {/* Tabel Matriks Nilai UAS */}
          <div ref={uasRecapRevealRef} className={`reveal ${uasRecapVisible ? 'is-visible' : ''}`.trim()}>
            <Panel>
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th className="w-10 text-center">No</th>
                      <th className="min-w-[110px]">NISN</th>
                      <th className="min-w-[180px]">Nama Siswa</th>
                      {(uasRecapData?.subjects || []).map((sb) => (
                        <th key={sb.id || sb.code} className="text-center min-w-[70px]" title={sb.name}>
                          {sb.code || sb.name}
                        </th>
                      ))}
                      <th className="text-center min-w-[75px]">Total</th>
                      <th className="text-center min-w-[75px]">Rata²</th>
                      <th className="text-center min-w-[65px]">Rank</th>
                    </tr>
                  </thead>
                  <tbody>
                    {isLoadingUasRecap ? (
                      <tr>
                        <td colSpan={(uasRecapData?.subjects?.length || 0) + 6}>
                          <div className="empty flex flex-col items-center gap-2">
                            <span className="spinner" aria-hidden="true" />
                            <span>Mengambil rekap nilai UAS dari server e-learning &amp; SSO...</span>
                          </div>
                        </td>
                      </tr>
                    ) : !uasRecapData?.matrix?.length ? (
                      <tr>
                        <td colSpan={(uasRecapData?.subjects?.length || 0) + 6}>
                          <div className="empty space-y-1">
                            <div className="list-title">Belum Ada Data Siswa atau Nilai UAS Terdaftar</div>
                            <div className="list-meta">
                              Pastikan siswa terdaftar pada Kelas {selectedClass} di SSO dan ujian UAS telah diterbitkan koordinator mapel.
                            </div>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      uasRecapData.matrix
                        .filter((row) => {
                          if (!uasSearchQuery.trim()) return true;
                          const q = uasSearchQuery.toLowerCase();
                          return (row.name && row.name.toLowerCase().includes(q)) || (row.nisn && row.nisn.includes(q));
                        })
                        .map((row, idx) => (
                          <tr key={row.studentId || idx} className="is-hover">
                            <td className="text-center">
                              <span className="list-meta">{idx + 1}</span>
                            </td>
                            <td>
                              <span className="list-meta">{row.nisn}</span>
                            </td>
                            <td>
                              <span className="list-title">{row.name}</span>
                            </td>
                            {(uasRecapData?.subjects || []).map((sb) => {
                              const key = sb.code || sb.name;
                              const score = row.scores[key];
                              return (
                                <td key={key} className="text-center">
                                  {score !== null && score !== undefined ? (
                                    score < 75 ? (
                                      <Badge tone="danger">{score}</Badge>
                                    ) : (
                                      <span className="list-title">{score}</span>
                                    )
                                  ) : (
                                    <span className="hint">-</span>
                                  )}
                                </td>
                              );
                            })}
                            <td className="text-center">
                              <span className="list-title">{row.totalScore > 0 ? row.totalScore : '-'}</span>
                            </td>
                            <td className="text-center">
                              {row.average !== null ? (
                                <Badge tone="primary">{row.average}</Badge>
                              ) : (
                                <span className="hint">-</span>
                              )}
                            </td>
                            <td className="text-center">
                              {row.rank !== '-' ? (
                                <Badge tone="warning">#{row.rank}</Badge>
                              ) : (
                                <span className="hint">-</span>
                              )}
                            </td>
                          </tr>
                        ))
                    )}
                  </tbody>

                  {/* Footer Statistik per Mapel */}
                  {uasRecapData?.matrix?.length > 0 && (
                    <tfoot>
                      <tr>
                        <td colSpan={3} className="text-right">
                          <span className="list-title">Rata-Rata Kelas:</span>
                        </td>
                        {(uasRecapData?.subjects || []).map((sb) => {
                          const key = sb.code || sb.name;
                          const avg = uasRecapData.subjectStats?.[key]?.average;
                          return (
                            <td key={key} className="text-center">
                              <Badge tone="primary">
                                {avg !== null && avg !== undefined ? avg : '-'}
                              </Badge>
                            </td>
                          );
                        })}
                        <td colSpan={3}></td>
                      </tr>
                      <tr>
                        <td colSpan={3} className="text-right">
                          <span className="list-meta">Nilai Tertinggi / Terendah:</span>
                        </td>
                        {(uasRecapData?.subjects || []).map((sb) => {
                          const key = sb.code || sb.name;
                          const stat = uasRecapData.subjectStats?.[key];
                          return (
                            <td key={key} className="text-center">
                              <span className="list-meta">
                                {stat?.count > 0 ? `${stat.highest}/${stat.lowest}` : '-'}
                              </span>
                            </td>
                          );
                        })}
                        <td colSpan={3}></td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </Panel>
          </div>
        </div>
      )}

      {/* 5. Modal Input Kehadiran Siswa (Lazy Loaded) */}
      <AttendanceModal
        isOpen={isAttendanceModalOpen}
        onClose={() => setIsAttendanceModalOpen(false)}
        selectedClass={selectedClass}
        studentsSummary={studentsSummary}
        tempAttendance={tempAttendance}
        updateTempAttendanceItem={updateTempAttendanceItem}
        onSaveAttendance={handleSaveAttendance}
      />

      {/* 6. Modal Pratinjau & Cetak Rapor Siswa (Lazy Loaded) */}
      {selectedStudentForReport && (
        <StudentReportModal
          isOpen={Boolean(selectedStudentForReport)}
          onClose={() => setSelectedStudentForReport(null)}
          student={selectedStudentForReport}
          selectedClass={selectedClass}
          teacherName={teacherName}
          teacherNip={teacherNip}
          reportDate=""
          academicYear={academicYear}
          semester={semester}
          endorsement={endorsement}
        />
      )}

      {/* 7. Modal Cetak Massal Rapor 1 Rombel */}
      {isBulkPrintModalOpen && (
        <BulkStudentReportModal
          isOpen={isBulkPrintModalOpen}
          onClose={() => setIsBulkPrintModalOpen(false)}
          students={studentsSummary}
          selectedClass={selectedClass}
          teacherName={teacherName}
          teacherNip={teacherNip}
          endorsement={endorsement}
          academicYear={academicYear}
          semester={semester}
        />
      )}

      {/* 8. Modal Pengesahan Rapor Kepala Sekolah (TTD & Stempel) */}
      {isSignatureModalOpen && (
        <DigitalSignatureModal
          isOpen={isSignatureModalOpen}
          onClose={() => setIsSignatureModalOpen(false)}
          onSaveSignature={handleSaveSignature}
          className={selectedClass}
          initialSignature={endorsement?.signature_data || ''}
          principalName={endorsement?.principal_name || tokenStorage.getUser()?.fullName || tokenStorage.getUser()?.full_name || ''}
          principalNip={endorsement?.principal_nip || tokenStorage.getUser()?.nimNip || tokenStorage.getUser()?.nip || ''}
        />
      )}
    </div>
  );
}
