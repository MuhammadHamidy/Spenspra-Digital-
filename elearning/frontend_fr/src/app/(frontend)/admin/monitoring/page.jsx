'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  ArrowRight,
  Certificate,
  ChartBar,
  CheckCircle,
  ClipboardText,
  ClockCountdown,
  DownloadSimple,
  GridFour,
  Hourglass,
  Info,
  PencilSimple,
  PenNib,
  Plus,
  SealCheck,
  Trash,
  Users,
  Warning,
  XCircle,
  WhatsappLogo,
} from '@phosphor-icons/react';
import dynamic from 'next/dynamic';
import Modal from '@/components/Modal';
import ConfirmModal from '@/components/ConfirmModal';

const DigitalSignatureModal = dynamic(() => import('@/components/DigitalSignatureModal'), {
  ssr: false,
  loading: () => null,
});
import {
  Badge,
  Button,
  PageHeader,
  Panel,
  StatCard,
  Tile,
} from '@/components/ui';
import { gradeApi } from '@/lib/gradeApi';
import { deadlineApiAdapter } from '@/lib/features/deadlines/infrastructure/deadlineApiAdapter';
import { exportToExcelXml } from '@/lib/excelExport';
import { tokenStorage } from '@/lib/common/tokenStorage';
import { attendanceApi } from '@/lib/attendanceApi';
import { getAcademicYearOptions, getSchoolAcademicPeriod } from '@/lib/academicPeriod';
import { classApiAdapter } from '@/lib/features/classes/infrastructure/classApiAdapter';

function AdminMonitoringContent() {
  const searchParams = useSearchParams();
  const [academicSummary, setAcademicSummary] = useState(null);
  const [deadlines, setDeadlines] = useState([]);
  const [selectedClass, setSelectedClass] = useState('ALL');
  const [searchTeacher, setSearchTeacher] = useState('');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [isLoading, setIsLoading] = useState(true);

  // Tab Utama: Progres Guru vs Pengesahan Kepala Sekolah vs Matriks Kelengkapan (dikontrol via Sidebar sub-menu)
  const [activeTab, setActiveTab] = useState('TEACHERS'); // 'TEACHERS' | 'ENDORSEMENTS' | 'MATRIX'
  const [matrixFilterGrade, setMatrixFilterGrade] = useState('ALL'); // 'ALL' | '7' | '8' | '9'
  const [matrixToast, setMatrixToast] = useState('');

  // Sinkronisasi activeTab dengan URL search params dari navigasi sub-menu Sidebar
  useEffect(() => {
    const tabParam = searchParams?.get('tab');
    if (tabParam) {
      const upper = tabParam.toUpperCase();
      if (['TEACHERS', 'MATRIX', 'ENDORSEMENTS'].includes(upper)) {
        setActiveTab(upper);
      }
    }
  }, [searchParams]);

  // Pengesahan Rapor States
  const [endorsements, setEndorsements] = useState([]);
  const [availableClasses, setAvailableClasses] = useState([]);
  const [availableCourses, setAvailableCourses] = useState([]);
  const [selectedClassForEndorsement, setSelectedClassForEndorsement] = useState('');
  const [isSignatureModalOpen, setIsSignatureModalOpen] = useState(false);
  const [academicYear, setAcademicYear] = useState(() => getSchoolAcademicPeriod().year);
  const [semester, setSemester] = useState(() => getSchoolAcademicPeriod().semester);
  const [schoolKkm, setSchoolKkm] = useState(() => getSchoolAcademicPeriod().kkm);
  const [savedSignatureData, setSavedSignatureData] = useState('');

  // Modal Deadline State
  const [isDeadlineModalOpen, setIsDeadlineModalOpen] = useState(false);
  const [editingDeadline, setEditingDeadline] = useState(null);
  const [formType, setFormType] = useState('PTS');
  const [formTitle, setFormTitle] = useState('');
  const [formDate, setFormDate] = useState('');
  const [formIsOpen, setFormIsOpen] = useState(true);
  const [formAnnouncement, setFormAnnouncement] = useState('');
  const [isSubmittingDeadline, setIsSubmittingDeadline] = useState(false);
  const [deleteConfirmConfig, setDeleteConfirmConfig] = useState(null);
  const [deadlineSuccessMsg, setDeadlineSuccessMsg] = useState('');

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [resSummary, resDeadlines, resEndorsements, resClasses, resCourses] = await Promise.all([
        gradeApi.getMonitoringSummary(schoolKkm),
        deadlineApiAdapter.getDeadlines(),
        gradeApi.getEndorsements({ academicYear, semester }).catch(() => ({ data: [] })),
        attendanceApi.getClasses().catch(() => ({ data: [] })),
        attendanceApi.getCourses().catch(() => ({ data: [] })),
      ]);

      if (resSummary?.success && resSummary?.data) {
        setAcademicSummary(resSummary.data);
      }
      setDeadlines(Array.isArray(resDeadlines) ? resDeadlines : []);
      setEndorsements(Array.isArray(resEndorsements?.data) ? resEndorsements.data : []);

      // Ekstraksi kelas dinamis langsung dari database
      let clsList = [];
      if (resClasses?.success && Array.isArray(resClasses.data) && resClasses.data.length > 0) {
        clsList = [...new Set(resClasses.data.map((c) => c.class_code || c.name || c.id).filter(Boolean))].sort();
      }
      if (clsList.length === 0 && resSummary?.data?.classes && Array.isArray(resSummary.data.classes)) {
        clsList = [...new Set(resSummary.data.classes.map((c) => c.class_name).filter(Boolean))].sort();
      }
      if (clsList.length === 0) {
        try {
          const masterRombel = await classApiAdapter.getMasterRombel();
          if (Array.isArray(masterRombel) && masterRombel.length > 0) {
            clsList = masterRombel;
          }
        } catch {}
      }
      if (clsList.length === 0) {
        clsList = [
          '7A', '7B', '7C', '7D', '7E', '7F', '7G', '7H', '7I', '7J',
          '8A', '8B', '8C', '8D', '8E', '8F', '8G', '8H', '8I', '8J',
          '9A', '9B', '9C', '9D', '9E', '9F', '9G', '9H', '9I', '9J'
        ];
      }
      setAvailableClasses(clsList);

      // Ekstraksi mapel dinamis langsung dari database
      if (resCourses?.success && Array.isArray(resCourses.data) && resCourses.data.length > 0) {
        setAvailableCourses(resCourses.data.map((c) => ({ code: c.code, name: c.name })));
      }
    } catch (err) {
      console.warn('Gagal memuat monitoring summary / deadlines / endorsements:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteTeacherGrades = (teacher) => {
    setDeleteConfirmConfig({
      title: 'Hapus Progres Nilai',
      message: `Apakah Anda yakin ingin menghapus seluruh data nilai yang diinput oleh Guru ${teacher.name} (${teacher.subjectName})? Tindakan ini akan menghapus data nilai tersebut dari database.`,
      type: 'danger',
      onConfirm: async () => {
        try {
          await gradeApi.deleteGrades({
            teacherId: teacher.id,
            subjectCode: teacher.subjectCode !== '-' ? teacher.subjectCode : undefined,
          });
          await loadData();
        } catch (err) {
          alert('Gagal menghapus nilai: ' + err.message);
        } finally {
          setDeleteConfirmConfig(null);
        }
      },
    });
  };

  const handleResetAllDummyGrades = () => {
    setDeleteConfirmConfig({
      title: 'Bersihkan Seluruh Nilai Uji Coba',
      message: 'Apakah Anda yakin ingin membersihkan SELURUH data nilai di e-Rapor? Seluruh nilai siswa di database akan di-reset menjadi kosong.',
      type: 'danger',
      onConfirm: async () => {
        try {
          await gradeApi.deleteGrades({ all: true });
          await loadData();
        } catch (err) {
          alert('Gagal membersihkan nilai: ' + err.message);
        } finally {
          setDeleteConfirmConfig(null);
        }
      },
    });
  };

  useEffect(() => {
    loadData();
  }, [academicYear, semester]);

  const handleOpenSignatureModal = (cls) => {
    setSelectedClassForEndorsement(cls);
    setIsSignatureModalOpen(true);
  };

  const handleSaveSignature = async ({ signatureData, signatureType, notes, principalName, principalNip }) => {
    try {
      const user = tokenStorage.getUser();
      const finalPrincipalName = principalName?.trim() || user?.fullName || user?.full_name || 'Kepala Sekolah SMPN 1 Prambon';
      const finalPrincipalNip = principalNip?.trim() || user?.nimNip || user?.nip || '';

      const allTargetClasses = availableClasses.length > 0 ? availableClasses : [
        '7A', '7B', '7C', '7D', '7E', '7F', '7G', '7H', '7I', '7J',
        '8A', '8B', '8C', '8D', '8E', '8F', '8G', '8H', '8I', '8J',
        '9A', '9B', '9C', '9D', '9E', '9F', '9G', '9H', '9I', '9J'
      ];
      const targetClasses = selectedClassForEndorsement === 'ALL'
        ? allTargetClasses
        : [selectedClassForEndorsement];

      const savePromises = targetClasses.map((cls) => {
        const payload = {
          class_name: cls,
          academic_year: academicYear,
          semester: semester,
          assessment_type: 'PTS',
          principal_id: user?.id || '',
          principal_name: finalPrincipalName,
          principal_nip: finalPrincipalNip,
          signature_type: signatureType,
          signature_data: signatureData,
          status: 'APPROVED',
          notes: notes || 'Disahkan oleh Kepala Sekolah SMPN 1 Prambon',
        };
        return gradeApi.saveEndorsement(payload);
      });

      const results = await Promise.all(savePromises);
      const isAllSuccess = results.every((r) => r && r.success);

      if (isAllSuccess || results.some((r) => r && r.success)) {
        setSavedSignatureData(signatureData);
        setIsSignatureModalOpen(false);
        const successText = selectedClassForEndorsement === 'ALL'
          ? `Seluruh rapor rombel (${allTargetClasses.join(', ')}) berhasil disahkan sekaligus oleh ${finalPrincipalName}!`
          : `Rapor Kelas ${selectedClassForEndorsement} berhasil disahkan oleh ${finalPrincipalName}!`;
        setDeadlineSuccessMsg(successText);
        setTimeout(() => setDeadlineSuccessMsg(''), 5000);
        await loadData();
      } else {
        alert(results[0]?.error?.message || 'Gagal menyimpan pengesahan ke server');
      }
    } catch (err) {
      console.error('Gagal mengesahkan rapor:', err);
      alert(`Terjadi kesalahan saat menyimpan pengesahan: ${err.message}`);
    }
  };

  const handleExportMonitoringExcel = () => {
    exportToExcelXml({
      filename: `Rekap_Monitoring_Nilai_Spenspra_${academicYear.replace('/', '-')}_${semester}.xls`,
      sheetName: 'Monitoring Guru',
      title: 'REKAPITULASI PROGRES PENGISIAN NILAI GURU',
      subtitle: `SMP NEGERI 1 PRAMBON • TAHUN AJARAN ${academicYear} SEMESTER ${semester}`,
      metadata: [
        { label: 'Total Guru Pengampu', value: totalGuru },
        { label: 'Guru Selesai Input', value: `${completedGuru} Guru` },
        { label: 'Guru Sedang Mengisi', value: `${inProgressGuru} Guru` },
        { label: 'Guru Belum Mulai', value: `${notStartedGuru} Guru` },
        { label: 'Rata-rata Nilai Sekolah', value: rataRataSekolah },
        { label: 'Tanggal Rekap', value: new Date().toLocaleDateString('id-ID', { dateStyle: 'full' }) },
      ],
      headers: ['No', 'Nama Guru', 'Mata Pelajaran', 'Rombel Diampu', 'Target Siswa', 'Siswa Ternilai', 'Persentase (%)', 'Status', 'Rerata Nilai', 'Pembaruan Terakhir'],
      rows: teacherList.map((t, idx) => [
        idx + 1,
        t.name,
        `${t.subjectCode} - ${t.subjectName}`,
        t.classes.join(', '),
        t.targetStudents,
        t.gradedStudents,
        t.percent,
        t.status === 'COMPLETED' ? 'SELESAI' : t.status === 'IN_PROGRESS' ? 'SEDANG MENGISI' : 'BELUM MULAI',
        t.averageScore,
        t.lastUpdated,
      ]),
    });
  };

  // Format list guru beserta progres penilaiannya
  const teacherList = useMemo(() => {
    if (academicSummary && Array.isArray(academicSummary.teachers)) {
      return academicSummary.teachers.map((t, idx) => {
        const classes = t.classes && t.classes.length > 0 ? t.classes : ['7A'];
        // Asumsi standar rombel SMP 32 siswa per kelas
        const targetStudents = 32 * classes.length;
        const graded = t.graded_count || 0;
        const percent = targetStudents > 0 ? Math.min(100, Math.round((graded / targetStudents) * 100)) : 0;

        let status = 'NOT_STARTED';
        if (percent >= 100 || (graded > 0 && graded >= 30)) {
          status = 'COMPLETED';
        } else if (graded > 0) {
          status = 'IN_PROGRESS';
        }

        return {
          id: t.teacher_id || `t-${idx}`,
          name: t.teacher_name || 'Guru Pengampu',
          subjectCode: t.subject_code || '-',
          subjectName: t.subject_name || t.subject_code || 'Mata Pelajaran',
          classes: classes,
          targetStudents,
          gradedStudents: graded,
          percent,
          status,
          averageScore: t.average_score ? Number(t.average_score.toFixed(1)) : 0,
          lastUpdated: t.last_updated
            ? new Date(t.last_updated).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' })
            : 'Belum ada aktivitas',
        };
      });
    }
    return [];
  }, [academicSummary]);

  const filteredTeachers = useMemo(() => {
    return teacherList.filter((t) => {
      const q = searchTeacher.toLowerCase().trim();
      const matchSearch =
        !q ||
        t.name.toLowerCase().includes(q) ||
        t.subjectName.toLowerCase().includes(q) ||
        t.subjectCode.toLowerCase().includes(q) ||
        t.classes.some((c) => c.toLowerCase().includes(q));

      const matchClass =
        selectedClass === 'ALL' || t.classes.some((c) => c.startsWith(selectedClass));

      const matchStatus =
        filterStatus === 'ALL' || t.status === filterStatus;

      return matchSearch && matchClass && matchStatus;
    });
  }, [teacherList, searchTeacher, selectedClass, filterStatus]);

  // Statistik Ringkasan
  const totalGuru = teacherList.length;
  const completedGuru = teacherList.filter((t) => t.status === 'COMPLETED').length;
  const inProgressGuru = teacherList.filter((t) => t.status === 'IN_PROGRESS').length;
  const notStartedGuru = teacherList.filter((t) => t.status === 'NOT_STARTED').length;

  const totalNilaiMasuk = academicSummary?.total_grades ?? 0;
  const rataRataSekolah = academicSummary?.average_score ? Number(academicSummary.average_score.toFixed(1)) : 0;

  // Daftar Mapel Resmi untuk Matriks Kurikulum (Dinamis dari Backend)
  const OFFICIAL_MATRIX_SUBJECTS = useMemo(() => {
    if (availableCourses.length > 0) return availableCourses;
    return [
      { code: 'PAI', name: 'Pend. Agama Islam' },
      { code: 'PP', name: 'Pendidikan Pancasila' },
      { code: 'BI', name: 'Bahasa Indonesia' },
      { code: 'MAT', name: 'Matematika' },
      { code: 'IPA', name: 'Ilmu Pengetahuan Alam' },
      { code: 'IPS', name: 'Ilmu Pengetahuan Sosial' },
      { code: 'BIG', name: 'Bahasa Inggris' },
      { code: 'PJOK', name: 'PJOK' },
      { code: 'INF', name: 'Informatika' },
      { code: 'SBP', name: 'Seni Budaya & Prakarya' },
      { code: 'BJ', name: 'Bahasa Jawa' },
      { code: 'BTQ', name: 'Baca Tulis Al Qur’an' },
    ];
  }, [availableCourses]);

  const ALL_CLASS_ROSTER = useMemo(() => {
    if (availableClasses.length > 0) return availableClasses;
    return [
      '7A', '7B', '7C', '7D', '7E', '7F', '7G', '7H', '7I', '7J',
      '8A', '8B', '8C', '8D', '8E', '8F', '8G', '8H', '8I', '8J',
      '9A', '9B', '9C', '9D', '9E', '9F', '9G', '9H', '9I', '9J'
    ];
  }, [availableClasses]);

  // Kalkulasi Matriks Kelengkapan Rombel x Mapel (Waka Kurikulum)
  const matrixData = useMemo(() => {
    const classes = ALL_CLASS_ROSTER.filter((cls) => {
      if (matrixFilterGrade === 'ALL') return true;
      return cls.startsWith(matrixFilterGrade);
    });

    let totalSlots = 0;
    let completedSlots = 0;
    let inProgressSlots = 0;
    let notStartedSlots = 0;

    const rows = classes.map((cls) => {
      const subjectStatus = {};
      let classCompletedCount = 0;

      OFFICIAL_MATRIX_SUBJECTS.forEach((subj) => {
        totalSlots++;
        const teacher = teacherList.find(
          (t) =>
            (t.subjectCode === subj.code || t.subjectName.toLowerCase().includes(subj.code.toLowerCase())) &&
            t.classes.some((c) => c.includes(cls) || cls.includes(c))
        );

        if (teacher) {
          if (teacher.status === 'COMPLETED' || teacher.percent >= 100) {
            subjectStatus[subj.code] = {
              status: 'COMPLETED',
              percent: 100,
              graded: 32,
              teacherName: teacher.name,
              score: teacher.averageScore,
            };
            completedSlots++;
            classCompletedCount++;
          } else if (teacher.status === 'IN_PROGRESS' || teacher.gradedStudents > 0) {
            subjectStatus[subj.code] = {
              status: 'IN_PROGRESS',
              percent: teacher.percent,
              graded: teacher.gradedStudents,
              teacherName: teacher.name,
              score: teacher.averageScore,
            };
            inProgressSlots++;
          } else {
            subjectStatus[subj.code] = {
              status: 'NOT_STARTED',
              percent: 0,
              graded: 0,
              teacherName: teacher.name,
              score: 0,
            };
            notStartedSlots++;
          }
        } else {
          subjectStatus[subj.code] = {
            status: 'NOT_STARTED',
            percent: 0,
            graded: 0,
            teacherName: 'Belum Ditugaskan',
            score: 0,
          };
          notStartedSlots++;
        }
      });

      const classProgress = Math.round((classCompletedCount / OFFICIAL_MATRIX_SUBJECTS.length) * 100);

      return {
        className: cls,
        subjects: subjectStatus,
        completedCount: classCompletedCount,
        totalSubjects: OFFICIAL_MATRIX_SUBJECTS.length,
        progressPercent: classProgress,
      };
    });

    const overallPercent = totalSlots > 0 ? Math.round((completedSlots / totalSlots) * 100) : 0;

    return {
      rows,
      totalSlots,
      completedSlots,
      inProgressSlots,
      notStartedSlots,
      overallPercent,
    };
  }, [teacherList, matrixFilterGrade, OFFICIAL_MATRIX_SUBJECTS, ALL_CLASS_ROSTER]);

  const handleCopyWaReminder = () => {
    const incompleteTeachers = teacherList.filter((t) => t.status !== 'COMPLETED');
    const deadlineObj = deadlines.find((d) => d.type === 'PTS') || deadlines[0];
    const deadlineStr = deadlineObj?.deadline_at
      ? new Date(deadlineObj.deadline_at).toLocaleDateString('id-ID', { dateStyle: 'full' })
      : 'Sesuai jadwal kurikulum';

    let msg = `*📢 PENGINGAT KELENGKAPAN NILAI E-RAPOR SMP NEGERI 1 PRAMBON*\n`;
    msg += `Tahun Ajaran: ${academicYear} • Semester ${semester}\n`;
    msg += `Batas Waktu Pengisian: *${deadlineStr}*\n\n`;
    msg += `Yth. Bapak/Ibu Guru SMPN 1 Prambon,\n`;
    msg += `Mohon kerja samanya untuk segera menyelesaikan penginputan nilai e-Rapor pada rombel berikut:\n\n`;

    if (incompleteTeachers.length === 0) {
      msg += `Alhamdulillah, seluruh guru pengampu telah menyelesaikan input nilai (100% Tuntas).\n`;
    } else {
      incompleteTeachers.forEach((t, idx) => {
        const statusLabel = t.status === 'IN_PROGRESS' ? `Sedang Mengisi (${t.percent}%)` : `Belum Mulai (0%)`;
        msg += `${idx + 1}. *${t.name}* (${t.subjectName})\n   ↳ Rombel: Kelas ${t.classes.join(', ')} [${statusLabel}]\n`;
      });
    }

    msg += `\nNilai yang lengkap diperlukan untuk proses pencetakan rapor massal dan penandatanganan kepala sekolah.\n`;
    msg += `Terima kasih atas dedikasi dan kerja sama Bapak/Ibu sekalian.\n`;
    msg += `_Waka Kurikulum SMP Negeri 1 Prambon_`;

    navigator.clipboard.writeText(msg).then(() => {
      setMatrixToast('Pesan WhatsApp berhasil disalin ke clipboard! Siap dipaste ke grup guru.');
      setTimeout(() => setMatrixToast(''), 4500);
    });
  };

  const handleExportMatrixExcel = () => {
    const headers = [
      'No',
      'Kelas / Rombel',
      ...OFFICIAL_MATRIX_SUBJECTS.map((s) => s.code),
      'Mapel Tuntas',
      'Persentase Kelengkapan',
      'Status Rombel',
    ];

    const rows = matrixData.rows.map((r, idx) => [
      idx + 1,
      `Kelas ${r.className}`,
      ...OFFICIAL_MATRIX_SUBJECTS.map((s) => {
        const cell = r.subjects[s.code];
        if (cell?.status === 'COMPLETED') return '100% (SELESAI)';
        if (cell?.status === 'IN_PROGRESS') return `${cell.percent}% (${cell.graded}/32)`;
        return '0% (BELUM)';
      }),
      `${r.completedCount} / ${r.totalSubjects}`,
      `${r.progressPercent}%`,
      r.progressPercent >= 100 ? 'LENGKAP' : 'BELUM LENGKAP',
    ]);

    exportToExcelXml({
      filename: `Matriks_Kelengkapan_Nilai_Spenspra_${academicYear.replace('/', '-')}_${semester}.xls`,
      sheetName: 'Matriks Kelengkapan',
      title: 'MATRIKS MONITORING KELENGKAPAN NILAI ROMBEL & MAPEL',
      subtitle: `SMP NEGERI 1 PRAMBON • TAHUN AJARAN ${academicYear} SEMESTER ${semester}`,
      metadata: [
        { label: 'Tahun Ajaran / Semester', value: `${academicYear} (${semester})` },
        { label: 'Total Slot Rombel x Mapel', value: `${matrixData.totalSlots} Slot` },
        { label: 'Slot Tuntas', value: `${matrixData.completedSlots} Slot (${matrixData.overallPercent}%)` },
        { label: 'Slot Menunggu', value: `${matrixData.inProgressSlots + matrixData.notStartedSlots} Slot` },
        { label: 'Tanggal Rekap', value: new Date().toLocaleDateString('id-ID', { dateStyle: 'full' }) },
      ],
      headers,
      rows,
    });
  };

  // Deadline handler
  const openCreateDeadlineModal = () => {
    setEditingDeadline(null);
    setFormType('PTS');
    setFormTitle('Penilaian Tengah Semester (PTS) Ganjil');
    setFormDate('');
    setFormIsOpen(true);
    setFormAnnouncement('');
    setIsDeadlineModalOpen(true);
  };

  const openEditDeadlineModal = (dl) => {
    setEditingDeadline(dl);
    setFormType(dl.type || 'PTS');
    setFormTitle(dl.title || '');
    // format date for datetime-local input
    if (dl.deadline_at) {
      const d = new Date(dl.deadline_at);
      const isoLocal = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
      setFormDate(isoLocal);
    } else {
      setFormDate('');
    }
    setFormIsOpen(dl.is_open ?? true);
    setFormAnnouncement(dl.announcement || '');
    setIsDeadlineModalOpen(true);
  };

  const handleDeleteDeadline = (dl) => {
    setDeleteConfirmConfig({
      title: 'Hapus Batas Waktu',
      message: `Apakah Anda yakin ingin menghapus jadwal batas waktu "${dl.title}"?`,
      isDanger: true,
      onConfirm: async () => {
        setDeleteConfirmConfig(null);
        try {
          const updated = await deadlineApiAdapter.deleteDeadline(dl.id || dl.type);
          setDeadlines(updated);
          setDeadlineSuccessMsg(`Jadwal batas waktu "${dl.title}" berhasil dihapus.`);
          setTimeout(() => setDeadlineSuccessMsg(''), 4000);
        } catch (err) {
          console.error(`Gagal menghapus jadwal tenggat: ${err.message}`);
        }
      },
    });
  };

  const handleSaveDeadline = async (e) => {
    e.preventDefault();
    setIsSubmittingDeadline(true);

    try {
      const payload = {
        id: editingDeadline?.id || `dl-${formType.toLowerCase()}-${Date.now()}`,
        type: formType,
        title: formTitle.trim() || `Tenggat Penilaian ${formType}`,
        deadline_at: formDate ? new Date(formDate).toISOString() : new Date().toISOString(),
        is_open: formIsOpen,
        announcement: formAnnouncement.trim(),
        academic_year: academicYear,
        semester: semester === 'GENAP' ? '2' : '1',
      };

      await deadlineApiAdapter.saveDeadline(payload);
      setDeadlineSuccessMsg(editingDeadline ? `Batas waktu ${payload.type} berhasil diperbarui.` : `Batas waktu baru berhasil ditambahkan.`);
      const updated = await deadlineApiAdapter.getDeadlines();
      setDeadlines(updated);
      setIsDeadlineModalOpen(false);
      setTimeout(() => setDeadlineSuccessMsg(''), 4000);
    } catch (err) {
      alert(`Gagal menyimpan tenggat: ${err.message}`);
    } finally {
      setIsSubmittingDeadline(false);
    }
  };

  return (
    <div className="page pb-12">
      {/* Header Halaman */}
      <PageHeader
        category="akademik"
        badge="SMPN 1 Prambon"
        title="Monitoring Akademik & Pengesahan Rapor"
        keyword="Monitoring"
        subtitle="Supervisi eksekutif Kepala Sekolah: pantau progres nilai guru, tenggat waktu, serta verifikasi & pengesahan tanda tangan digital rapor siswa."
        actions={
          <>
            {/* Selector Tahun Ajaran & Semester */}
            <div className="toolbar">
              <span className="hint hidden sm:block">Periode:</span>
              <select
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                aria-label="Tahun Ajaran"
                className="select"
              >
                {getAcademicYearOptions(academicYear).map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
              <select
                value={semester}
                onChange={(e) => setSemester(e.target.value)}
                aria-label="Semester"
                className="select"
              >
                <option value="GANJIL">Ganjil</option>
                <option value="GENAP">Genap</option>
              </select>
            </div>

            {/* Action Buttons Group */}
            <div className="actions shrink-0">
              <Button
                variant="secondary"
                onClick={handleExportMonitoringExcel}
                title="Unduh Rekap Monitoring Nilai ke Excel"
                startIcon={<DownloadSimple size={16} weight="duotone" aria-hidden="true" />}
              >
                Ekspor Excel (.xls)
              </Button>

              {activeTab === 'TEACHERS' && (
                <Button
                  variant="primary"
                  onClick={openCreateDeadlineModal}
                  title="Atur Batas Waktu Pengisian Nilai Guru"
                  startIcon={<Plus size={16} weight="duotone" aria-hidden="true" />}
                >
                  Tambah Batas Waktu
                </Button>
              )}
            </div>
          </>
        }
      />

      {/* Indikator Modul Sub-Menu Aktif (Navigasi via Sidebar) */}
      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="topbar-title flex-wrap">
            <span className="section-heading">Sub-Menu Aktif:</span>
            <Badge tone="primary">
              {activeTab === 'TEACHERS' && (
                <>
                  <ChartBar size={16} weight="duotone" aria-hidden="true" />
                  <span>Progres Pengisian Nilai &amp; Tenggat Guru</span>
                </>
              )}
              {activeTab === 'MATRIX' && (
                <>
                  <GridFour size={16} weight="duotone" aria-hidden="true" />
                  <span>Matriks Kelengkapan Rombel (Waka Kurikulum)</span>
                </>
              )}
              {activeTab === 'ENDORSEMENTS' && (
                <>
                  <SealCheck size={16} weight="duotone" aria-hidden="true" />
                  <span>Pengesahan Rapor Kepala Sekolah (Tanda Tangan Digital)</span>
                </>
              )}
            </Badge>
          </div>

          <div className="actions">
            {activeTab === 'MATRIX' && (
              <Badge tone="success">
                {matrixData.overallPercent}% Tuntas
              </Badge>
            )}
            {activeTab === 'ENDORSEMENTS' && (
              <Badge tone="info">
                {endorsements.length}/{ALL_CLASS_ROSTER.length} Disahkan
              </Badge>
            )}
          </div>
        </div>
      </Panel>

      {deadlineSuccessMsg && (
        <div className="alert alert-success">
          <CheckCircle size={20} weight="duotone" className="shrink-0" aria-hidden="true" />
          <span>{deadlineSuccessMsg}</span>
        </div>
      )}

      {/* Konten Tab 2: Pengesahan Rapor Kepala Sekolah */}
      {activeTab === 'ENDORSEMENTS' && (
        <div className="space-y-4">
          <Panel
            title="Verifikasi & Pengesahan Buku Rapor Sisipan"
            subtitle="Kepala Sekolah dapat membubuhkan tanda tangan resmi secara digital (melalui kanvas langsung atau unggah gambar) untuk mengesahkan lembar rapor siswa pada rombel bersangkutan atau seluruh rombel sekaligus."
            icon={<SealCheck size={20} weight="duotone" aria-hidden="true" />}
            badges={<Badge tone="primary">Otoritas Pengesahan Eksekutif</Badge>}
            action={
              <Button
                variant="primary"
                onClick={() => handleOpenSignatureModal('ALL')}
                startIcon={<PenNib size={16} weight="duotone" aria-hidden="true" />}
              >
                {`Sahkan Sekaligus Semua Rombel (${ALL_CLASS_ROSTER[0]} - ${ALL_CLASS_ROSTER[ALL_CLASS_ROSTER.length - 1]})`}
              </Button>
            }
          />

          {/* Kartu Status Rombel Pengesahan */}
          <Panel
            title="Status Pengesahan Per Rombel"
            subtitle={`Daftar status pengesahan rapor tahun ajaran ${academicYear} (${semester}).`}
            icon={<Certificate size={20} weight="duotone" aria-hidden="true" />}
          >
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {ALL_CLASS_ROSTER.map((cls) => {
                const itemEndorsement = endorsements.find((e) => e.class_name === cls || e.class_name === `Kelas ${cls}`);
                const isApproved = itemEndorsement && itemEndorsement.status === 'APPROVED';
                const cardTone = isApproved ? 'success' : 'warning';

                return (
                  <Tile
                    key={cls}
                    tone={cardTone}
                    interactive={isApproved}
                    className="flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3 pb-3 border-b border-[var(--border)]">
                        <div>
                          <span className="section-heading">
                            Rombel SMPN 1 Prambon
                          </span>
                          <h3 className="card-title m-0">Kelas {cls}</h3>
                        </div>
                        {isApproved ? (
                          <Badge tone="success">
                            <CheckCircle size={14} weight="duotone" aria-hidden="true" />
                            <span>Disahkan</span>
                          </Badge>
                        ) : (
                          <Badge tone="warning">
                            Menunggu
                          </Badge>
                        )}
                      </div>

                      <div className="kv-panel">
                        <div className="kv-row">
                          <span className="list-meta">Tahun Ajaran:</span>
                          <span className="list-title">{academicYear} ({semester})</span>
                        </div>
                        <div className="kv-row">
                          <span className="list-meta">Penandatangan:</span>
                          <span className="list-title text-right">
                            {isApproved
                              ? (itemEndorsement?.principal_name || 'Kepala Sekolah')
                              : '- (Menunggu Pengesahan)'}
                          </span>
                        </div>
                        {isApproved && itemEndorsement?.principal_nip && (
                          <div className="kv-row">
                            <span className="list-meta">NIP Kepala Sekolah:</span>
                            <span className="list-title">
                              {itemEndorsement.principal_nip}
                            </span>
                          </div>
                        )}
                        {isApproved && itemEndorsement?.signed_at && (
                          <div className="kv-row">
                            <span className="list-meta">Waktu Pengesahan:</span>
                            <span className="list-meta">
                              {new Date(itemEndorsement.signed_at).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' })}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Preview Tanda Tangan */}
                      {isApproved && itemEndorsement?.signature_data && (
                        <div className="kv-panel items-center justify-center h-20">
                          <img
                            src={itemEndorsement.signature_data}
                            alt={`TTD Kelas ${cls}`}
                            className="max-h-16 max-w-full"
                          />
                        </div>
                      )}
                    </div>

                    <div className="actions">
                      <Button
                        variant="tone"
                        tone={cardTone}
                        size="sm"
                        className="flex-1"
                        onClick={() => handleOpenSignatureModal(cls)}
                        startIcon={<PenNib size={14} weight="duotone" aria-hidden="true" />}
                      >
                        {isApproved ? 'Ubah Tanda Tangan' : 'Sahkan Rapor'}
                      </Button>
                      <Button
                        href={`/wali-kelas?class=${cls}`}
                        variant="ghost"
                        size="sm"
                      >
                        Buka Rapor
                      </Button>
                    </div>
                  </Tile>
                );
              })}
            </div>
          </Panel>
        </div>
      )}

      {/* Konten Tab 1: Progres Nilai Guru & Tenggat Waktu */}
      {activeTab === 'TEACHERS' && (
        <div className="space-y-4">
          {/* Kartu Status Tenggat Waktu */}
          <Panel
            title="Jadwal Batas Waktu Penilaian"
            subtitle="Atur jadwal tenggat pengisian nilai agar tampil di dashboard guru."
            icon={<ClockCountdown size={20} weight="duotone" aria-hidden="true" />}
            badges={<Badge tone="primary">{deadlines.length} Jadwal</Badge>}
          >
            {deadlines.length === 0 ? (
              <Tile tone="primary" className="text-center py-8">
                <div className="list-title">Belum ada jadwal batas waktu penilaian</div>
                <p className="hint mt-1 m-0">
                  Klik tombol &ldquo;Tambah Batas Waktu&rdquo; di atas untuk menetapkan jadwal pengisian nilai guru.
                </p>
              </Tile>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {deadlines.map((dl) => {
                  const deadlineDate = dl.deadline_at ? new Date(dl.deadline_at) : null;
                  const isPassed = deadlineDate ? deadlineDate < new Date() : false;
                  const isOpen = dl.is_open && !isPassed;
                  const cardTone = isOpen ? 'primary' : 'warning';

                  return (
                    <Tile
                      key={dl.id || dl.type}
                      tone={cardTone}
                      className="flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-3 flex-wrap pb-3 border-b border-[var(--border)]">
                          <div className="flex items-start gap-3 min-w-0">
                            <div className="tile__icon" aria-hidden="true">
                              <ClockCountdown size={20} weight="duotone" />
                            </div>
                            <div className="min-w-0">
                              <span className="section-heading">
                                {dl.type === 'PTS' ? 'Penilaian Tengah Semester (PTS)' : dl.type === 'UAS' ? 'Penilaian Akhir Semester (PAS)' : 'Penilaian Harian'}
                              </span>
                              <h3 className="card-title m-0">{dl.title}</h3>
                            </div>
                          </div>

                          <div className="actions shrink-0">
                            {!isOpen && (
                              <Badge tone="warning">
                                {isPassed ? 'Telah Berakhir' : 'Ditutup'}
                              </Badge>
                            )}

                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => openEditDeadlineModal(dl)}
                              title="Ubah tenggat waktu"
                              startIcon={<PencilSimple size={14} weight="duotone" aria-hidden="true" />}
                            >
                              Ubah
                            </Button>

                            <Button
                              variant="danger"
                              size="sm"
                              onClick={() => handleDeleteDeadline(dl)}
                              className="btn-icon"
                              title="Hapus jadwal tenggat ini"
                              aria-label="Hapus jadwal tenggat"
                            >
                              <Trash size={16} weight="duotone" aria-hidden="true" />
                            </Button>
                          </div>
                        </div>

                        <div className="kv-panel">
                          <div className="kv-row">
                            <span className="hint">Batas Pengisian</span>
                            <span className="list-title text-right">
                              {deadlineDate
                                ? deadlineDate.toLocaleString('id-ID', { dateStyle: 'full', timeStyle: 'short' }) + ' WIB'
                                : 'Belum diatur'}
                            </span>
                          </div>
                          <div className="kv-row">
                            <span className="hint">Visibilitas Guru</span>
                            <span className="list-title">
                              {isOpen ? 'Aktif di Dashboard' : 'Terkunci'}
                            </span>
                          </div>
                        </div>

                        {dl.announcement && (
                          <div className="alert alert-info">
                            <Info size={20} weight="duotone" className="shrink-0" aria-hidden="true" />
                            <span>{dl.announcement}</span>
                          </div>
                        )}
                      </div>
                    </Tile>
                  );
                })}
              </div>
            )}
          </Panel>

          {/* Ringkasan Status Progres Guru */}
          <div className="stats-grid">
            <StatCard
              label="Total Penugasan Mapel"
              value={totalGuru}
              hint="Guru pengampu aktif"
              tone="primary"
              loading={isLoading}
              icon={<Users size={24} weight="duotone" aria-hidden="true" />}
            />

            <StatCard
              label="Selesai 100%"
              value={completedGuru}
              hint="Guru telah input lengkap"
              tone="success"
              loading={isLoading}
              icon={<CheckCircle size={24} weight="duotone" aria-hidden="true" />}
            />

            <StatCard
              label="Sedang Mengisi"
              value={inProgressGuru}
              hint="Progres berjalan"
              tone="info"
              loading={isLoading}
              icon={<Hourglass size={24} weight="duotone" aria-hidden="true" />}
            />

            <StatCard
              label="Belum Mengisi"
              value={notStartedGuru}
              hint="Perlu diingatkan tenggat"
              tone="warning"
              loading={isLoading}
              icon={<Warning size={24} weight="duotone" aria-hidden="true" />}
            />
          </div>

          {/* Filter & Bar Pencarian */}
          <Panel>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="tabs">
                <button
                  type="button"
                  onClick={() => setFilterStatus('ALL')}
                  className={`tab ${filterStatus === 'ALL' ? 'is-active' : ''}`}
                >
                  Semua ({teacherList.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFilterStatus('COMPLETED')}
                  className={`tab ${filterStatus === 'COMPLETED' ? 'is-active' : ''}`}
                >
                  Selesai ({completedGuru})
                </button>
                <button
                  type="button"
                  onClick={() => setFilterStatus('IN_PROGRESS')}
                  className={`tab ${filterStatus === 'IN_PROGRESS' ? 'is-active' : ''}`}
                >
                  Sedang Mengisi ({inProgressGuru})
                </button>
                <button
                  type="button"
                  onClick={() => setFilterStatus('NOT_STARTED')}
                  className={`tab ${filterStatus === 'NOT_STARTED' ? 'is-active' : ''}`}
                >
                  Belum Mengisi ({notStartedGuru})
                </button>
              </div>

              <div className="actions">
                <Button
                  variant="danger"
                  size="sm"
                  onClick={handleResetAllDummyGrades}
                  title="Bersihkan seluruh data nilai dummy / uji coba dari database"
                  startIcon={<Trash size={14} weight="duotone" aria-hidden="true" />}
                >
                  Bersihkan Nilai Uji Coba
                </Button>
                <div className="w-full sm:w-80">
                  <input
                    type="text"
                    placeholder="Cari guru atau mata pelajaran..."
                    value={searchTeacher}
                    onChange={(e) => setSearchTeacher(e.target.value)}
                    className="input"
                  />
                </div>
              </div>
            </div>
          </Panel>

          {/* Tabel Pemantauan Progres Guru */}
          <div className="table-wrap">
            <table className="table min-w-[840px]">
              <thead>
                <tr>
                  <th className="w-12 text-center">No</th>
                  <th>Guru Pengampu</th>
                  <th>Mata Pelajaran</th>
                  <th>Rombel Ajar</th>
                  <th className="w-48">Progres Pengisian Nilai</th>
                  <th className="text-center w-28">Status</th>
                  <th className="text-right">Terakhir Update</th>
                  <th className="text-right w-28">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center">
                      <div className="actions justify-center">
                        <span className="spinner" aria-hidden="true" />
                        <span className="hint">Memuat data monitoring progres...</span>
                      </div>
                    </td>
                  </tr>
                ) : filteredTeachers.length === 0 ? (
                  <tr>
                    <td colSpan={8}>
                      <Tile tone="primary" className="text-center py-6">
                        <div className="list-title">Tidak ada guru ditemukan</div>
                        <p className="hint mt-1 m-0">
                          Coba ganti filter status atau kata kunci pencarian.
                        </p>
                      </Tile>
                    </td>
                  </tr>
                ) : (
                  filteredTeachers.map((teacher, idx) => (
                    <tr key={teacher.id || idx} className="is-hover">
                      <td className="text-center list-meta">
                        {idx + 1}
                      </td>
                      <td>
                        <div className="list-title">{teacher.name}</div>
                        <div className="list-meta">ID: {teacher.id}</div>
                      </td>
                      <td>
                        <Badge tone="info">
                          {teacher.subjectName}
                        </Badge>
                      </td>
                      <td>
                        <div className="actions">
                          {teacher.classes.map((cls, cIdx) => (
                            <Badge
                              key={cIdx}
                              tone="primary"
                            >
                              Kelas {cls}
                            </Badge>
                          ))}
                        </div>
                      </td>
                      <td>
                        <div className="space-y-1">
                          <div className="flex justify-between gap-2">
                            <span className="list-meta">{teacher.gradedStudents} siswa ternilai</span>
                            <span className="list-title">{teacher.percent}%</span>
                          </div>
                          <progress
                            className={`progress ${teacher.percent >= 100 ? 'progress-success' : ''}`}
                            value={teacher.percent}
                            max={100}
                          />
                        </div>
                      </td>
                      <td className="text-center">
                        {teacher.status === 'COMPLETED' ? (
                          <Badge tone="success">
                            Selesai
                          </Badge>
                        ) : teacher.status === 'IN_PROGRESS' ? (
                          <Badge tone="info">
                            Sedang Isi
                          </Badge>
                        ) : (
                          <Badge tone="warning">
                            Belum Mulai
                          </Badge>
                        )}
                      </td>
                      <td className="text-right list-meta">
                        {teacher.lastUpdated}
                      </td>
                      <td className="text-right">
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => handleDeleteTeacherGrades(teacher)}
                          title="Hapus data nilai pengampu ini dari database"
                        >
                          Hapus Nilai
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Konten Tab 3: Matriks Kelengkapan Rombel x Mapel (Waka Kurikulum) */}
      {activeTab === 'MATRIX' && (
        <div className="space-y-4">
          {matrixToast && (
            <div className="alert alert-success">
              <ClipboardText size={20} weight="duotone" className="shrink-0" aria-hidden="true" />
              <span>{matrixToast}</span>
            </div>
          )}

          {/* Banner Hero Waka Kurikulum */}
          <Panel
            title="Matriks Monitoring Kelengkapan Nilai Rombel & Mapel"
            subtitle="Pantau status pengisian nilai di tiap mata pelajaran dan rombel secara terpadu. Pastikan seluruh nilai terisi 100% sebelum pembagian rapor ke wali murid."
            icon={<GridFour size={20} weight="duotone" aria-hidden="true" />}
            badges={<Badge tone="primary">Dashboard Waka Kurikulum SMPN 1 Prambon</Badge>}
            action={
              <>
                <Button
                  variant="secondary"
                  onClick={handleCopyWaReminder}
                  title="Salin draf pengingat untuk diposting ke grup WhatsApp guru"
                  startIcon={<WhatsappLogo size={16} weight="duotone" aria-hidden="true" />}
                >
                  Salin Pesan Pengingat WA
                </Button>
                <Button
                  variant="secondary"
                  onClick={handleExportMatrixExcel}
                  startIcon={<DownloadSimple size={16} weight="duotone" aria-hidden="true" />}
                >
                  Unduh Matriks (.xls)
                </Button>
              </>
            }
          />

          {/* Kartu Statistik Matriks */}
          <div className="stats-grid">
            <StatCard
              label="Total Slot Nilai"
              value={matrixData.totalSlots}
              hint={`${matrixData.rows.length} Rombel × ${OFFICIAL_MATRIX_SUBJECTS.length} Mapel`}
              tone="primary"
              loading={isLoading}
              icon={<GridFour size={24} weight="duotone" aria-hidden="true" />}
            />

            <StatCard
              label="Tuntas / Lengkap"
              value={matrixData.completedSlots}
              hint={`${matrixData.overallPercent}% tercapai`}
              tone="success"
              loading={isLoading}
              icon={<CheckCircle size={24} weight="duotone" aria-hidden="true" />}
            />

            <StatCard
              label="Sedang Mengisi"
              value={matrixData.inProgressSlots}
              hint="Progres penginputan parsial"
              tone="info"
              loading={isLoading}
              icon={<Hourglass size={24} weight="duotone" aria-hidden="true" />}
            />

            <StatCard
              label="Belum Ada Nilai"
              value={matrixData.notStartedSlots}
              hint="Menunggu guru memulai input"
              tone="danger"
              loading={isLoading}
              icon={<XCircle size={24} weight="duotone" aria-hidden="true" />}
            />
          </div>

          {/* Filter Tingkat Kelas & Legend */}
          <Panel>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="actions">
                <span className="label">Filter Tingkat:</span>
                <div className="tabs">
                  <button
                    type="button"
                    onClick={() => setMatrixFilterGrade('ALL')}
                    className={`tab ${matrixFilterGrade === 'ALL' ? 'is-active' : ''}`}
                  >
                    Semua Kelas (7–9)
                  </button>
                  <button
                    type="button"
                    onClick={() => setMatrixFilterGrade('7')}
                    className={`tab ${matrixFilterGrade === '7' ? 'is-active' : ''}`}
                  >
                    Kelas 7
                  </button>
                  <button
                    type="button"
                    onClick={() => setMatrixFilterGrade('8')}
                    className={`tab ${matrixFilterGrade === '8' ? 'is-active' : ''}`}
                  >
                    Kelas 8
                  </button>
                  <button
                    type="button"
                    onClick={() => setMatrixFilterGrade('9')}
                    className={`tab ${matrixFilterGrade === '9' ? 'is-active' : ''}`}
                  >
                    Kelas 9
                  </button>
                </div>
              </div>

              {/* Legend Status Matriks */}
              <div className="actions">
                <Badge tone="success">
                  <CheckCircle size={14} weight="duotone" aria-hidden="true" />
                  <span>Lengkap (100%)</span>
                </Badge>
                <Badge tone="warning">Parsial (&lt;100%)</Badge>
                <Badge tone="danger">Belum Ada (0%)</Badge>
              </div>
            </div>
          </Panel>

          {/* Tabel Matriks Interaktif */}
          <div className="table-wrap">
            <table className="table min-w-[850px] text-center">
              <thead>
                <tr>
                  <th className="text-left w-24">Rombel</th>
                  {OFFICIAL_MATRIX_SUBJECTS.map((subj) => (
                    <th key={subj.code} className="text-center w-16" title={subj.name}>
                      {subj.code}
                    </th>
                  ))}
                  <th className="w-32 text-right">Progres Rombel</th>
                </tr>
              </thead>
              <tbody>
                {matrixData.rows.map((row) => (
                  <tr key={row.className} className="is-hover">
                    <td className="text-left">
                      <span className="list-title">Kelas {row.className}</span>
                    </td>

                    {OFFICIAL_MATRIX_SUBJECTS.map((subj) => {
                      const cell = row.subjects[subj.code];
                      const isCompleted = cell?.status === 'COMPLETED';
                      const isInProgress = cell?.status === 'IN_PROGRESS';

                      return (
                        <td
                          key={subj.code}
                          className="text-center"
                          title={`${subj.name} (${row.className}): ${
                            isCompleted
                              ? '100% Lengkap'
                              : isInProgress
                              ? `Progres: ${cell.percent}% (${cell.graded}/32 siswa)`
                              : 'Belum Mulai'
                          } • Guru: ${cell?.teacherName || '-'}`}
                        >
                          {isCompleted ? (
                            <Badge tone="success" aria-label="Lengkap">
                              <CheckCircle size={14} weight="duotone" aria-hidden="true" />
                            </Badge>
                          ) : isInProgress ? (
                            <Badge tone="warning">{cell.percent}%</Badge>
                          ) : (
                            <Badge tone="danger">0%</Badge>
                          )}
                        </td>
                      );
                    })}

                    <td className="text-right">
                      <div className="flex flex-col items-end gap-1">
                        <span className="list-title">
                          {row.completedCount} / {row.totalSubjects} Mapel
                        </span>
                        <progress
                          className={`progress w-20 ${row.progressPercent >= 100 ? 'progress-success' : ''}`}
                          value={row.progressPercent}
                          max={100}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Roster Tagihan Guru Belum Lengkap */}
          <Panel
            title="Daftar Guru Pengampu yang Perlu Ditindaklanjuti"
            subtitle="Gunakan tombol WA untuk mengingatkan guru secara personal"
            icon={<Warning size={20} weight="duotone" aria-hidden="true" />}
            badges={
              <Badge tone="warning">
                {teacherList.filter((t) => t.status !== 'COMPLETED').length} Guru
              </Badge>
            }
          >
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {teacherList
                .filter((t) => t.status !== 'COMPLETED')
                .map((t, idx) => {
                  const itemTone = t.status === 'IN_PROGRESS' ? 'info' : 'danger';
                  return (
                    <Tile
                      key={t.id || idx}
                      tone={itemTone}
                      className="flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="list-title m-0">{t.name}</h4>
                          <Badge tone={itemTone}>
                            {t.status === 'IN_PROGRESS' ? 'Sedang Isi' : 'Belum Mulai'}
                          </Badge>
                        </div>
                        <p className="list-meta mt-1">
                          {t.subjectName} ({t.subjectCode})
                        </p>
                        <div className="actions mt-2">
                          {t.classes.map((cls, cIdx) => (
                            <Badge
                              key={cIdx}
                              tone="primary"
                            >
                              Kelas {cls}
                            </Badge>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2">
                        <span className="list-meta">
                          Progres: <strong>{t.percent}%</strong>
                        </span>
                        <Button
                          href={`https://wa.me/?text=${encodeURIComponent(
                            `Halo Bapak/Ibu ${t.name}, mohon kesediaannya untuk menyelesaikan input nilai e-Rapor ${t.subjectName} untuk Kelas ${t.classes.join(', ')}. Terima kasih!`
                          )}`}
                          external
                          variant="tone"
                          tone={itemTone}
                          size="sm"
                          endIcon={<ArrowRight size={14} weight="duotone" aria-hidden="true" />}
                        >
                          Kirim WA
                        </Button>
                      </div>
                    </Tile>
                  );
                })}
            </div>
          </Panel>
        </div>
      )}

      {/* Modal Pengaturan Tenggat Waktu */}
      <Modal
        isOpen={isDeadlineModalOpen}
        onClose={() => setIsDeadlineModalOpen(false)}
        title={editingDeadline ? `Ubah Batas Waktu: ${formTitle || formType}` : 'Tambah Batas Waktu Penilaian'}
      >
        <form onSubmit={handleSaveDeadline} className="form">
          <div className="field">
            <label className="label" htmlFor="dl-type">
              Jenis Penilaian
            </label>
            <select
              id="dl-type"
              value={formType}
              onChange={(e) => {
                setFormType(e.target.value);
                const existing = deadlines.find((d) => d.type === e.target.value);
                if (existing) {
                  openEditDeadlineModal(existing);
                } else {
                  setFormTitle(`Penilaian ${e.target.value === 'PTS' ? 'Tengah Semester (PTS)' : 'Akhir Semester (PAS)'}`);
                }
              }}
              className="select"
            >
              <option value="PTS">Penilaian Tengah Semester (PTS)</option>
              <option value="UAS">Penilaian Akhir Semester (PAS)</option>
            </select>
          </div>

          <div className="field">
            <label className="label" htmlFor="dl-status">
              Status Penginputan
            </label>
            <select
              id="dl-status"
              value={formIsOpen ? 'OPEN' : 'CLOSED'}
              onChange={(e) => setFormIsOpen(e.target.value === 'OPEN')}
              className="select"
            >
              <option value="OPEN">Dibuka (Guru dapat input nilai)</option>
              <option value="CLOSED">Ditutup (Input nilai dikunci)</option>
            </select>
          </div>

          <div className="field field-full">
            <label className="label required" htmlFor="dl-title">
              Judul Periode Penilaian
            </label>
            <input
              id="dl-title"
              type="text"
              required
              value={formTitle}
              onChange={(e) => setFormTitle(e.target.value)}
              placeholder="Contoh: Penilaian Tengah Semester (PTS) Ganjil TA 2026/2027"
              className="input"
            />
          </div>

          <div className="field field-full">
            <label className="label required" htmlFor="dl-date">
              Batas Waktu Pengisian (Tanggal &amp; Jam)
            </label>
            <input
              id="dl-date"
              type="datetime-local"
              required
              value={formDate}
              onChange={(e) => setFormDate(e.target.value)}
              className="input"
            />
            <p className="hint">
              Batas waktu ini akan diinformasikan pada dashboard dan portal input guru.
            </p>
          </div>

          <div className="field field-full">
            <label className="label" htmlFor="dl-announcement">
              Pengumuman / Catatan untuk Guru
            </label>
            <textarea
              id="dl-announcement"
              rows={3}
              value={formAnnouncement}
              onChange={(e) => setFormAnnouncement(e.target.value)}
              placeholder="Contoh: Harap melengkapi nilai harian dan PTS sebelum batas waktu."
              className="textarea"
            />
          </div>

          <div className="actions justify-end field-full">
            <Button
              variant="secondary"
              onClick={() => setIsDeadlineModalOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={isSubmittingDeadline}
            >
              {isSubmittingDeadline ? 'Menyimpan...' : editingDeadline ? 'Simpan Perubahan' : 'Tambah Batas Waktu'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Pengesahan Rapor Kepala Sekolah */}
      <DigitalSignatureModal
        isOpen={isSignatureModalOpen}
        onClose={() => setIsSignatureModalOpen(false)}
        onSaveSignature={handleSaveSignature}
        className={selectedClassForEndorsement}
        initialSignature={
          (selectedClassForEndorsement === 'ALL'
            ? endorsements.find((e) => e.signature_data)?.signature_data
            : endorsements.find((e) => e.class_name === selectedClassForEndorsement || e.class_name === `Kelas ${selectedClassForEndorsement}`)?.signature_data) ||
          savedSignatureData
        }
        principalName={
          (selectedClassForEndorsement === 'ALL'
            ? endorsements.find((e) => e.principal_name)?.principal_name
            : endorsements.find((e) => e.class_name === selectedClassForEndorsement || e.class_name === `Kelas ${selectedClassForEndorsement}`)?.principal_name) ||
          tokenStorage.getUser()?.fullName ||
          tokenStorage.getUser()?.full_name ||
          ''
        }
        principalNip={
          (selectedClassForEndorsement === 'ALL'
            ? endorsements.find((e) => e.principal_nip)?.principal_nip
            : endorsements.find((e) => e.class_name === selectedClassForEndorsement || e.class_name === `Kelas ${selectedClassForEndorsement}`)?.principal_nip) ||
          tokenStorage.getUser()?.nimNip ||
          tokenStorage.getUser()?.nip ||
          ''
        }
      />

      {deleteConfirmConfig && (
        <ConfirmModal
          isOpen={true}
          title={deleteConfirmConfig.title}
          message={deleteConfirmConfig.message}
          isDanger={deleteConfirmConfig.isDanger !== false}
          onConfirm={deleteConfirmConfig.onConfirm}
          onCancel={() => setDeleteConfirmConfig(null)}
        />
      )}
    </div>
  );
}

export default function AdminMonitoringPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[400px] flex items-center justify-center p-8">
          <div className="actions">
            <span className="spinner" aria-hidden="true" />
            <span className="hint">Memuat Modul Monitoring &amp; Supervisi...</span>
          </div>
        </div>
      }
    >
      <AdminMonitoringContent />
    </Suspense>
  );
}
