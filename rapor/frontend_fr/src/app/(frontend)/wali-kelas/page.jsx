'use client';

import React, { useEffect, useMemo, useState, useCallback } from 'react';
import dynamic from 'next/dynamic';
import { CheckCircle, ListChecks, LockKey } from '@phosphor-icons/react';
import { Badge, Button, Panel, Tile } from '@/components/ui';
import { tokenStorage } from '@/lib/common/tokenStorage';
import { accountApiAdapter } from '@/lib/features/auth/infrastructure/accountApiAdapter';
import { gradeApi } from '@/lib/gradeApi';
import { exportToExcelXml } from '@/lib/excelExport';
import { getSchoolAcademicPeriod, syncSchoolAcademicPeriod } from '@/lib/academicPeriod';
import { classApiAdapter } from '@/lib/features/classes/infrastructure/classApiAdapter';
import WaliKelasHeaderBanner from '@/features/wali-kelas/components/WaliKelasHeaderBanner';
import WaliKelasStatsBar from '@/features/wali-kelas/components/WaliKelasStatsBar';
import WaliKelasToolbar from '@/features/wali-kelas/components/WaliKelasToolbar';
import WaliKelasStudentTable, { SUBJECT_COLUMNS } from '@/features/wali-kelas/components/WaliKelasStudentTable';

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
  const [schoolKkm, setSchoolKkm] = useState(() => getSchoolAcademicPeriod().kkm);
  const [endorsement, setEndorsement] = useState(null);
  const [selectedStudentForReport, setSelectedStudentForReport] = useState(null);
  const [isBulkPrintModalOpen, setIsBulkPrintModalOpen] = useState(false);

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Mode Rapor: 'PTS' (Rapor Sisipan / UTS Nilai Asli) | 'AKHIR' (Rapor Akhir Semester / Gabungan Komponen)
  const [reportMode, setReportMode] = useState('PTS');

  // Data Wali Kelas (Otomatis dari SSO)
  const [teacherName, setTeacherName] = useState('-');
  const [teacherNip, setTeacherNip] = useState('-');

  // Kehadiran Siswa
  const [attendanceMap, setAttendanceMap] = useState({});
  const [isAttendanceModalOpen, setIsAttendanceModalOpen] = useState(false);
  const [tempAttendance, setTempAttendance] = useState({});
  const [attendanceSaveNotice, setAttendanceSaveNotice] = useState(false);
  const [isSavingAttendance, setIsSavingAttendance] = useState(false);
  const [allTeachers, setAllTeachers] = useState([]);

  useEffect(() => {
    syncSchoolAcademicPeriod().then((period) => {
      if (period?.year) setAcademicYear(period.year);
      if (period?.semester) setSemester(period.semester);
      if (period?.kkm) setSchoolKkm(period.kkm);
    });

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

  const fetchClassGrades = useCallback(async (className, year, sem, mode) => {
    if (!className) {
      setIsLoading(false);
      setGradesData([]);
      return;
    }
    setIsLoading(true);
    const cleanClass = className.replace(/^Kelas\s*/i, '');
    const currentYear = year || academicYear;
    const currentSem = sem || semester;
    const currentMode = mode || reportMode;

    try {
      const [res, ssoStudents, endRes] = await Promise.all([
        gradeApi.getGrades({
          className: cleanClass,
          assessmentType: currentMode,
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
          (e) =>
            (e.class_name === cleanClass || e.class_name === `Kelas ${cleanClass}`) &&
            (!e.assessment_type || e.assessment_type.toUpperCase() === currentMode)
        ) || endRes.data.find(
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
  }, [academicYear, semester, reportMode]);

  useEffect(() => {
    fetchClassGrades(selectedClass, academicYear, semester, reportMode);
  }, [selectedClass, academicYear, semester, reportMode, fetchClassGrades]);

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
      const att = attendanceMap[student.id] ||
                  (student.nisn && student.nisn !== '-' && attendanceMap[student.nisn]) ||
                  { hadir: 58, sakit: 0, izin: 0, alfa: 0 };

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

    const modeLabel = reportMode === 'AKHIR' ? 'RAPOR AKHIR SEMESTER' : 'RAPOR SISIPAN (UTS/PTS)';
    exportToExcelXml({
      filename: `Buku_Nilai_${reportMode}_Kelas_${selectedClass}_${academicYear.replace('/', '-')}_${semester}.xls`,
      sheetName: `Kelas ${selectedClass}`,
      title: `BUKU INDUK REKAPITULASI NILAI KELAS — ${modeLabel}`,
      subtitle: `SMP NEGERI 1 PRAMBON • ${modeLabel} • TAHUN AJARAN ${academicYear} SEMESTER ${semester.toUpperCase()}`,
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

  const fetchAttendance = useCallback(async (className, year, sem) => {
    if (!className) return;
    const cleanClass = className.replace(/^Kelas\s*/i, '').trim();
    const currentYear = year || academicYear;
    const currentSem = sem || semester;
    const storageKey = `spenspra_attendance_${cleanClass}_${currentYear.replace('/', '_')}_${currentSem}`;

    let localData = {};
    try {
      const stored = localStorage.getItem(storageKey);
      if (stored) {
        localData = JSON.parse(stored) || {};
      } else {
        // Smart Recovery: cari apakah ada draf kehadiran kelas ini di key sebelumnya (misal beda tahun/semester)
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && (k.startsWith(`spenspra_attendance_${cleanClass}`) || k.startsWith(`spenspra_attendance_Kelas ${cleanClass}`))) {
            const candidate = JSON.parse(localStorage.getItem(k));
            if (candidate && typeof candidate === 'object' && Object.keys(candidate).length > 0) {
              localData = candidate;
              break;
            }
          }
        }
      }
    } catch (e) {}

    try {
      const res = await gradeApi.getRaporAttendances({
        className: cleanClass,
        academicYear: currentYear,
        semester: currentSem.toUpperCase(),
      });
      if (res?.success && Array.isArray(res.data) && res.data.length > 0) {
        const serverMap = {};
        res.data.forEach((item) => {
          const entry = {
            hadir: Number(item.hadir) || 0,
            sakit: Number(item.sakit) || 0,
            izin: Number(item.izin) || 0,
            alfa: Number(item.alfa) || 0,
          };
          if (item.student_id) serverMap[item.student_id] = entry;
          if (item.nisn && item.nisn !== '-') serverMap[item.nisn] = entry;
        });
        const merged = { ...localData, ...serverMap };
        setAttendanceMap(merged);
        try {
          localStorage.setItem(storageKey, JSON.stringify(merged));
        } catch (e) {}
        return;
      }
    } catch (err) {
      console.warn('Gagal memuat rekap kehadiran dari server:', err);
    }

    if (Object.keys(localData).length > 0) {
      setAttendanceMap(localData);
    } else {
      setAttendanceMap({});
    }
  }, [academicYear, semester]);

  useEffect(() => {
    fetchAttendance(selectedClass, academicYear, semester);
  }, [selectedClass, academicYear, semester, fetchAttendance]);

  const handleOpenAttendanceModal = () => {
    const initialMap = {};
    studentsSummary.forEach((s) => {
      const att = attendanceMap[s.id] ||
                  (s.nisn && s.nisn !== '-' && attendanceMap[s.nisn]) ||
                  s.attendance ||
                  { hadir: 58, sakit: 0, izin: 0, alfa: 0 };
      initialMap[s.id] = {
        hadir: att?.hadir ?? 58,
        sakit: att?.sakit ?? 0,
        izin: att?.izin ?? 0,
        alfa: att?.alfa ?? 0,
      };
    });
    setTempAttendance(initialMap);
    setIsAttendanceModalOpen(true);
  };

  const handleSaveAttendance = async () => {
    if (!selectedClass) return;
    const cleanClass = selectedClass.replace(/^Kelas\s*/i, '').trim();
    const updated = {
      ...attendanceMap,
      ...tempAttendance,
    };
    setAttendanceMap(updated);

    const storageKey = `spenspra_attendance_${cleanClass}_${academicYear.replace('/', '_')}_${semester}`;
    try {
      localStorage.setItem(storageKey, JSON.stringify(updated));
    } catch (e) {}

    setIsSavingAttendance(true);
    try {
      const payload = {
        class_name: cleanClass,
        academic_year: academicYear,
        semester: semester.toUpperCase(),
        attendances: studentsSummary.map((s) => {
          const item = tempAttendance[s.id] || updated[s.id] || (s.nisn && s.nisn !== '-' && updated[s.nisn]) || s.attendance || { hadir: 58, sakit: 0, izin: 0, alfa: 0 };
          return {
            student_id: s.id,
            nisn: s.nisn && s.nisn !== '-' ? s.nisn : '',
            student_name: s.name,
            hadir: Number(item.hadir) || 0,
            sakit: Number(item.sakit) || 0,
            izin: Number(item.izin) || 0,
            alfa: Number(item.alfa) || 0,
          };
        }),
      };

      const res = await gradeApi.saveRaporAttendances(payload);
      if (res?.success) {
        setAttendanceSaveNotice('Data kehadiran siswa berhasil disimpan permanen ke server database!');
      } else {
        setAttendanceSaveNotice('Data kehadiran tersimpan di cache lokal browser.');
      }
    } catch (err) {
      console.warn('Gagal menyimpan kehadiran ke server:', err);
      setAttendanceSaveNotice('Data kehadiran tersimpan di cache lokal browser (server offline).');
    } finally {
      setIsSavingAttendance(false);
      setIsAttendanceModalOpen(false);
      setTimeout(() => setAttendanceSaveNotice(false), 5000);
    }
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

  const handleSaveSignature = async ({ signatureData, signatureType, notes, approverRole, principalName, principalNip, signatoryTitle }) => {
    try {
      const user = tokenStorage.getUser();
      const finalPrincipalName = principalName?.trim() || user?.fullName || user?.full_name || (approverRole === 'ADMIN' ? 'Administrator Kurikulum' : 'Kepala Sekolah SMPN 1 Prambon');
      const finalPrincipalNip = principalNip?.trim() || user?.nimNip || user?.nip || '';

      const payload = {
        class_name: selectedClass,
        academic_year: academicYear,
        semester: semester.toUpperCase(),
        assessment_type: reportMode,
        principal_id: user?.id || '',
        principal_name: finalPrincipalName,
        principal_nip: finalPrincipalNip,
        approver_role: approverRole || 'KEPALA_SEKOLAH',
        signatory_title: signatoryTitle || (approverRole === 'ADMIN' ? 'Administrator / Tim Kurikulum' : 'Kepala SMP Negeri 1 Prambon'),
        signature_type: signatureType,
        signature_data: signatureData,
        status: 'APPROVED',
        notes: notes || (approverRole === 'ADMIN' ? 'Disahkan oleh Administrator Kurikulum SMPN 1 Prambon' : 'Disahkan oleh Kepala Sekolah SMPN 1 Prambon'),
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
        <Panel>
          <Tile tone="primary" className="text-center py-8 flex items-center justify-center gap-2">
            <span className="spinner" aria-hidden="true" />
            <span className="list-meta">Memeriksa penugasan wali kelas...</span>
          </Tile>
        </Panel>
      </div>
    );
  }

  if (!isWalas && !isAdminOrKepalaSekolah) {
    return (
      <div className="page">
        <Panel className="text-center">
          <div className="flex justify-center">
            <Badge tone="warning">Akses Terkunci</Badge>
          </div>
          <div className="flex justify-center">
            <span className="tile__icon tone-warning" aria-hidden="true">
              <LockKey size={24} weight="duotone" />
            </span>
          </div>
          <h2 className="page-title">Anda Belum Ditugaskan Sebagai Wali Kelas</h2>
          <p className="hint max-w-lg mx-auto">
            Halaman Rekapitulasi dan Buku Nilai Wali Kelas hanya dapat diakses oleh Bapak/Ibu Guru yang telah ditugaskan secara resmi sebagai Wali Kelas untuk Tahun Ajaran <strong>{academicYear} ({semester})</strong>.
          </p>
          <Tile tone="warning" className="max-w-md mx-auto text-left space-y-2">
            <div className="kv-panel">
              <div className="kv-row">
                <span className="list-meta">Nama Guru</span>
                <strong className="list-title">{teacherName}</strong>
              </div>
              <div className="kv-row">
                <span className="list-meta">NIP</span>
                <strong className="list-title tabular-nums">{teacherNip}</strong>
              </div>
            </div>
            <p className="hint m-0">
              Jika Anda merupakan wali kelas aktif pada tahun ajaran ini, silakan hubungi <strong>Administrator e-Rapor</strong> untuk memperbarui penugasan kelas Anda di menu <em>Data Guru &amp; Walas</em>.
            </p>
          </Tile>
        </Panel>
      </div>
    );
  }

  return (
    <div className="page">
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

      {/* Notifikasi Penyimpanan Kehadiran */}
      {attendanceSaveNotice && (
        <div className="alert alert-success justify-between items-center">
          <div className="flex items-center gap-3 min-w-0">
            <CheckCircle size={20} weight="duotone" className="shrink-0" aria-hidden="true" />
            <span>
              {typeof attendanceSaveNotice === 'string'
                ? attendanceSaveNotice
                : 'Data kehadiran siswa berhasil disimpan dan otomatis masuk ke lembar Rapor Sisipan!'}
            </span>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setAttendanceSaveNotice(false)}
          >
            Tutup
          </Button>
        </div>
      )}

      {/* Switcher Jenis Rapor (Sisipan UTS Nilai Asli vs Akhir Semester Gabungan Komponen) */}
      <Panel
        title="Sumber Nilai Rapor"
        icon={<ListChecks size={20} weight="duotone" aria-hidden="true" />}
        badges={
          <Badge tone={reportMode === 'AKHIR' ? 'info' : 'primary'}>
            {reportMode === 'AKHIR' ? 'Rapor Akhir Semester' : 'Rapor Sisipan (UTS)'}
          </Badge>
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="tabs">
            <button
              type="button"
              onClick={() => setReportMode('PTS')}
              className={`tab ${reportMode === 'PTS' ? 'is-active' : ''}`}
            >
              Rapor Sisipan (UTS / PTS — Nilai Asli)
            </button>
            <button
              type="button"
              onClick={() => setReportMode('AKHIR')}
              className={`tab ${reportMode === 'AKHIR' ? 'is-active' : ''}`}
            >
              Rapor Akhir Semester (Nilai Akhir Komponen)
            </button>
          </div>
          <span className="hint">
            {reportMode === 'AKHIR'
              ? 'Menampilkan Nilai Akhir berbobot (Tugas, Keaktifan, UH, UTS asli, & UAS terkonversi).'
              : 'Menampilkan nilai asli Ujian Tengah Semester (PTS/UTS).'}
          </span>
        </div>
      </Panel>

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

      {/* 5. Modal Input Kehadiran Siswa (Lazy Loaded) */}
      <AttendanceModal
        isOpen={isAttendanceModalOpen}
        onClose={() => setIsAttendanceModalOpen(false)}
        selectedClass={selectedClass}
        studentsSummary={studentsSummary}
        tempAttendance={tempAttendance}
        updateTempAttendanceItem={updateTempAttendanceItem}
        onSaveAttendance={handleSaveAttendance}
        isSaving={isSavingAttendance}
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
