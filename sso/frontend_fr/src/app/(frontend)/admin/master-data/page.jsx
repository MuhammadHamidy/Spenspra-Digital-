'use client';

import { Suspense, useEffect, useState, useCallback, useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  ArrowsClockwise,
  CalendarBlank,
  CalendarCheck,
  ChartBar,
  CheckCircle,
  ClockCounterClockwise,
  Copy,
  EnvelopeSimple,
  Eye,
  EyeSlash,
  GraduationCap,
  IdentificationCard,
  Key,
  LockKey,
  Medal,
  PaperPlaneTilt,
  PencilSimple,
  Plus,
  QrCode,
  Student,
  ThumbsUp,
  Trash,
  UsersThree,
  Warning,
  WarningCircle,
  WhatsappLogo,
  X,
} from '@phosphor-icons/react';
import { schoolPeopleApi } from '@/lib/features/schoolPeopleApi';
import { classApiAdapter } from '@/lib/features/classes/infrastructure/classApiAdapter';
import { accountApiAdapter } from '@/lib/features/auth/infrastructure/accountApiAdapter';
import {
  computeCurrentAcademicPeriod,
  getAcademicYearOptions,
  getDefaultDateRangeForPeriod,
  getNextAcademicYear,
} from '@/lib/rapor/academicPeriod';
import Pagination from '@/components/Pagination';
import { ToastContainer, useToast } from '@/components/Toast';
import ConfirmModal from '@/components/ConfirmModal';
import {
  Badge,
  Button,
  PageHeader,
  Panel,
  StatCard,
  Tile,
} from '@/components/ui';

function PasswordVisibilityIcon({ visible }) {
  if (visible) {
    return <EyeSlash size={16} weight="duotone" aria-hidden="true" />;
  }
  return <Eye size={16} weight="duotone" aria-hidden="true" />;
}

function MasterDataContent() {
  const searchParams = useSearchParams();
  // Tabs: 'rombel' | 'siswa' | 'guru_staf' | 'semester' (dikontrol via Sidebar sub-menu)
  const [activeTab, setActiveTab] = useState('rombel');

  // Sinkronisasi tab dengan URL search params dari navigasi sub-menu Sidebar
  useEffect(() => {
    const tabParam = searchParams?.get('tab');
    if (tabParam) {
      const lower = tabParam.toLowerCase();
      if (['rombel', 'siswa', 'guru_staf', 'semester'].includes(lower)) {
        setActiveTab(lower);
      }
    }
  }, [searchParams]);

  // Master Data States
  const [classes, setClasses] = useState([]);
  const [students, setStudents] = useState([]);
  const [staff, setStaff] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const { toasts, addToast, removeToast } = useToast();
  // Alias agar tidak perlu ubah semua call setNotice secara manual
  const setNotice = (msg, type = 'success') => { if (msg) addToast(msg, type); };

  // Dialog Konfirmasi Kustom (Menggantikan window.confirm default)
  const [confirmDialog, setConfirmDialog] = useState({
    isOpen: false,
    title: '',
    message: '',
    confirmText: 'Ya, Lanjutkan',
    cancelText: 'Batal',
    isDanger: true,
    isLoading: false,
    onConfirm: () => {},
  });

  const closeConfirm = () => {
    setConfirmDialog((prev) => ({ ...prev, isOpen: false, isLoading: false }));
  };

  // Search & Filter
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('ALL');
  const [studentStatusFilter, setStudentStatusFilter] = useState('ALL');
  const [rombelSearch, setRombelSearch] = useState('');
  const [gradeFilter, setGradeFilter] = useState('ALL');
  const [staffSearch, setStaffSearch] = useState('');
  const [staffTypeFilter, setStaffTypeFilter] = useState('ALL');

  // Bulk Selection States
  const [selectedStaffIds, setSelectedStaffIds] = useState([]);
  const [isDeletingBulkStaff, setIsDeletingBulkStaff] = useState(false);
  const [selectedStudentIds, setSelectedStudentIds] = useState([]);
  const [isDeletingBulkStudent, setIsDeletingBulkStudent] = useState(false);

  // Pagination & Filter: Siswa
  const [studentPage, setStudentPage] = useState(1);
  const [studentPageSize, setStudentPageSize] = useState(10);

  const studentClassFilterOptions = useMemo(() => {
    const set = new Set();
    classes.forEach((c) => {
      if (c?.class_code) set.add(String(c.class_code).trim());
    });
    students.forEach((s) => {
      if (s?.class_name) set.add(String(s.class_name).trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  }, [classes, students]);

  const filteredStudents = useMemo(() => {
    return students.filter((s) => {
      const matchSearch =
        !search ||
        s.full_name?.toLowerCase().includes(search.toLowerCase()) ||
        s.nisn?.includes(search);
      const matchClass = classFilter === 'ALL' || s.class_name === classFilter;
      const statusVal = String(s.student_status || (s.is_active === false ? 'TRANSFERRED_OUT' : 'ACTIVE')).toUpperCase();
      const matchStatus = studentStatusFilter === 'ALL' || statusVal === studentStatusFilter;
      return matchSearch && matchClass && matchStatus;
    });
  }, [students, search, classFilter, studentStatusFilter]);

  useEffect(() => {
    setStudentPage(1);
  }, [search, classFilter, studentStatusFilter]);

  const paginatedStudents = useMemo(() => {
    const start = (studentPage - 1) * studentPageSize;
    return filteredStudents.slice(start, start + studentPageSize);
  }, [filteredStudents, studentPage, studentPageSize]);

  // Pagination & Filter: Guru & Staf
  const [staffPage, setStaffPage] = useState(1);
  const [staffPageSize, setStaffPageSize] = useState(10);

  const filteredStaff = useMemo(() => {
    return staff.filter((p) => {
      const matchSearch =
        !staffSearch.trim() ||
        p.full_name?.toLowerCase().includes(staffSearch.toLowerCase()) ||
        p.nip?.includes(staffSearch) ||
        p.email?.toLowerCase().includes(staffSearch.toLowerCase());
      const matchType = staffTypeFilter === 'ALL' || p.person_type === staffTypeFilter;
      return matchSearch && matchType;
    });
  }, [staff, staffSearch, staffTypeFilter]);

  useEffect(() => {
    setStaffPage(1);
  }, [staffSearch, staffTypeFilter]);

  const paginatedStaff = useMemo(() => {
    const start = (staffPage - 1) * staffPageSize;
    return filteredStaff.slice(start, start + staffPageSize);
  }, [filteredStaff, staffPage, staffPageSize]);

  // Pagination & Filter: Rombel
  const [rombelPage, setRombelPage] = useState(1);
  const [rombelPageSize, setRombelPageSize] = useState(12);

  const filteredClasses = useMemo(() => {
    return classes.filter((cls) => {
      const matchSearch =
        !rombelSearch.trim() ||
        cls.class_code?.toLowerCase().includes(rombelSearch.toLowerCase()) ||
        cls.room?.toLowerCase().includes(rombelSearch.toLowerCase());
      const grade =
        cls.grade_level ||
        (cls.class_code?.startsWith('VII-')
          ? '7'
          : cls.class_code?.startsWith('VIII-')
          ? '8'
          : cls.class_code?.startsWith('IX-')
          ? '9'
          : '');
      const matchGrade = gradeFilter === 'ALL' || grade === gradeFilter;
      return matchSearch && matchGrade;
    });
  }, [classes, rombelSearch, gradeFilter]);

  useEffect(() => {
    setRombelPage(1);
  }, [rombelSearch, gradeFilter]);

  const paginatedClasses = useMemo(() => {
    const start = (rombelPage - 1) * rombelPageSize;
    return filteredClasses.slice(start, start + rombelPageSize);
  }, [filteredClasses, rombelPage, rombelPageSize]);

  // Modal Rombel (Add / Edit)
  const [isClassModalOpen, setIsClassModalOpen] = useState(false);
  const [editingClassId, setEditingClassId] = useState(null);
  const [classForm, setClassForm] = useState({ class_code: '', grade_level: '7', room: '' });

  // Modal Civitas Pengguna (Add / Edit)
  const [isPersonModalOpen, setIsPersonModalOpen] = useState(false);
  const [editingPersonId, setEditingPersonId] = useState(null);
  const [personForm, setPersonForm] = useState({
    person_type: 'SISWA',
    full_name: '',
    nisn: '',
    nip: '',
    email: '',
    phone: '',
    parent_phone: '',
    parent_name: '',
    class_name: '',
    password: '',
  });

  // Manajemen Password Guru (Lihat & Atur Password)
  const [savedPasswords, setSavedPasswords] = useState({});
  const [visiblePasswords, setVisiblePasswords] = useState({});
  const [passwordModal, setPasswordModal] = useState(null);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [showModalPassword, setShowModalPassword] = useState(true);
  const [showPersonPassword, setShowPersonPassword] = useState(false);

  // Modal Detail Lengkap Pendidik & Staf
  const [detailStaffModal, setDetailStaffModal] = useState(null);
  const [isDetailStaffModalOpen, setIsDetailStaffModalOpen] = useState(false);
  const [showDetailPassword, setShowDetailPassword] = useState(false);

  const handleOpenDetailStaff = (p) => {
    setDetailStaffModal(p);
    setShowDetailPassword(false);
    setIsDetailStaffModalOpen(true);
  };

  useEffect(() => {
    try {
      const stored = localStorage.getItem('spenspra_staff_passwords');
      if (stored) {
        setSavedPasswords(JSON.parse(stored));
      }
    } catch (e) {}
  }, []);

  // Modal Kirim Kredensial Guru
  const [credentialModal, setCredentialModal] = useState(null);
  const [sendingEmail, setSendingEmail] = useState(false);

  // Pengaturan Akademik (Tahun Ajaran & Semester)
  const [academicPeriod, setAcademicPeriod] = useState(() => computeCurrentAcademicPeriod());
  const [isPeriodModalOpen, setIsPeriodModalOpen] = useState(false);
  const [periodForm, setPeriodForm] = useState(() => {
    const def = computeCurrentAcademicPeriod();
    return {
      year: def.year,
      semester: def.semester,
      kkm: def.kkm,
      startDate: def.startDate,
      endDate: def.endDate,
    };
  });
  const [periodHistory, setPeriodHistory] = useState([]);
  const [isClosePeriodModalOpen, setIsClosePeriodModalOpen] = useState(false);
  const [closingPeriod, setClosingPeriod] = useState(false);

  const getLocalTodayIso = () => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  const getPeriodDateStatus = (item) => {
    const statusUpper = String(item?.status || '').toUpperCase();
    if (statusUpper === 'DITUTUP') {
      return { kind: 'CLOSED', label: 'Ditutup / Berakhir', tone: 'info' };
    }
    if (statusUpper !== 'AKTIF') {
      return { kind: 'ARCHIVED', label: 'Arsip / Ditutup', tone: 'info' };
    }
    const todayIso = getLocalTodayIso();
    const startDate = String(item?.startDate || '').trim().slice(0, 10);
    const endDate = String(item?.endDate || '').trim().slice(0, 10);
    if (endDate && endDate < todayIso) {
      return { kind: 'EXPIRED', label: 'Aktif (Lewat Batas Tanggal)', tone: 'warning' };
    }
    if (startDate && startDate > todayIso) {
      return { kind: 'UPCOMING', label: 'Aktif (Belum Dimulai)', tone: 'info' };
    }
    return { kind: 'ACTIVE', label: 'Aktif Berjalan', tone: 'success' };
  };

  const getNextPeriodInfo = (periodObj) => {
    const curYear = periodObj?.year || computeCurrentAcademicPeriod().year;
    const curSem = String(periodObj?.semester || 'GANJIL').toUpperCase();
    const nextSem = curSem === 'GANJIL' ? 'GENAP' : 'GANJIL';
    const nextYear = curSem === 'GANJIL' ? curYear : getNextAcademicYear(curYear);
    const range = getDefaultDateRangeForPeriod(nextYear, nextSem);
    return {
      year: nextYear,
      semester: nextSem,
      startDate: range.startDate,
      endDate: range.endDate,
      kkm: Number(periodObj?.kkm) || 75,
    };
  };

  const syncPeriodToClientStorage = (periodObj) => {
    try {
      const kkmVal = Number(periodObj?.kkm) || 75;
      localStorage.setItem('spenspra_academic_period', JSON.stringify(periodObj));
      localStorage.setItem('spenspra_school_kkm', String(kkmVal));

      const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
      const domainAttr = hostname.includes('spenspra.com') ? '; domain=.spenspra.com' : '';

      document.cookie = `spenspra_academic_year=${encodeURIComponent(periodObj.year)}; path=/; max-age=31536000; SameSite=Lax${domainAttr}`;
      document.cookie = `spenspra_academic_semester=${encodeURIComponent(periodObj.semester)}; path=/; max-age=31536000; SameSite=Lax${domainAttr}`;
      document.cookie = `spenspra_school_kkm=${encodeURIComponent(kkmVal)}; path=/; max-age=31536000; SameSite=Lax${domainAttr}`;

      document.cookie = `spenspra_academic_year=${encodeURIComponent(periodObj.year)}; path=/; max-age=31536000; SameSite=Lax`;
      document.cookie = `spenspra_academic_semester=${encodeURIComponent(periodObj.semester)}; path=/; max-age=31536000; SameSite=Lax`;
      document.cookie = `spenspra_school_kkm=${encodeURIComponent(kkmVal)}; path=/; max-age=31536000; SameSite=Lax`;
    } catch (e) {}
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [classList, peopleList, accountList] = await Promise.all([
        classApiAdapter.getAll().catch(() => []),
        schoolPeopleApi.list().catch(() => []),
        accountApiAdapter.getAll().catch(() => []),
      ]);

      setClasses(Array.isArray(classList) ? classList : []);

      setAccounts(Array.isArray(accountList) ? accountList : []);

      const sList = peopleList.filter((p) => p.person_type === 'SISWA');
      const gList = peopleList.filter((p) =>
        ['GURU', 'TENAGA_KEPENDIDIKAN', 'KEPALA_SEKOLAH'].includes(p.person_type)
      );

      setStudents(sList);
      setStaff(gList);
    } catch (err) {
      console.warn('Gagal memuat master data:', err);
      setError('Gagal memuat master data dari server.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    // 1. Muat periode aktif & riwayat langsung dari backend server SSO
    accountApiAdapter.getAcademicPeriod().then((serverPeriod) => {
      if (serverPeriod?.year && serverPeriod?.semester) {
        const defaultRange = getDefaultDateRangeForPeriod(serverPeriod.year, serverPeriod.semester);
        const normalized = {
          ...computeCurrentAcademicPeriod(),
          ...serverPeriod,
          startDate: serverPeriod.startDate || defaultRange.startDate,
          endDate: serverPeriod.endDate || defaultRange.endDate,
        };
        setAcademicPeriod(normalized);
        setPeriodForm((prev) => ({ ...prev, ...normalized }));
        try {
          localStorage.setItem('spenspra_academic_period', JSON.stringify(normalized));
          if (normalized.kkm) localStorage.setItem('spenspra_school_kkm', String(normalized.kkm));
        } catch (e) {}

        if (Array.isArray(serverPeriod.period_history) && serverPeriod.period_history.length > 0) {
          setPeriodHistory(serverPeriod.period_history);
        } else {
          setPeriodHistory([
            {
              id: `p-${normalized.year}-${normalized.semester}`,
              year: normalized.year,
              semester: normalized.semester,
              startDate: normalized.startDate,
              endDate: normalized.endDate,
              kkm: normalized.kkm,
              status: 'AKTIF',
            },
          ]);
        }
        return;
      }
    }).catch(() => {});

    try {
      const def = computeCurrentAcademicPeriod();
      let activeKkm = def.kkm;
      const storedKkm = localStorage.getItem('spenspra_school_kkm');
      if (storedKkm && Number(storedKkm) > 0) activeKkm = Number(storedKkm);

      const stored = localStorage.getItem('spenspra_academic_period');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed?.kkm && Number(parsed.kkm) > 0) activeKkm = Number(parsed.kkm);
        if (parsed?.year && parsed?.semester) {
          const defRange = getDefaultDateRangeForPeriod(parsed.year, parsed.semester);
          const merged = {
            ...def,
            ...parsed,
            kkm: activeKkm,
            startDate: parsed.startDate || defRange.startDate,
            endDate: parsed.endDate || defRange.endDate,
          };
          setAcademicPeriod(merged);
          setPeriodForm((prev) => ({ ...prev, ...merged }));
          setPeriodHistory((prev) =>
            prev.length > 0
              ? prev.map((item) => ({
                  ...item,
                  status: item.year === merged.year && item.semester === merged.semester ? 'AKTIF' : 'ARSIP',
                }))
              : [
                  {
                    id: `p-${merged.year}-${merged.semester}`,
                    year: merged.year,
                    semester: merged.semester,
                    startDate: merged.startDate,
                    endDate: merged.endDate,
                    kkm: activeKkm,
                    status: 'AKTIF',
                  },
                ]
          );
        }
      }
    } catch (e) {}
  }, []);

  // ────────────────────────────────────────────────────────
  // Aksi Periode Akademik (Tahun Ajaran & Semester)
  // ────────────────────────────────────────────────────────
  const handleOpenEditPeriod = () => {
    const defRange = getDefaultDateRangeForPeriod(academicPeriod.year, academicPeriod.semester);
    setPeriodForm({
      year: academicPeriod.year,
      semester: academicPeriod.semester,
      kkm: academicPeriod.kkm || 75,
      startDate: academicPeriod.startDate || defRange.startDate,
      endDate: academicPeriod.endDate || defRange.endDate,
    });
    setIsPeriodModalOpen(true);
  };

  const handleSaveAcademicPeriod = async (e) => {
    e.preventDefault();
    const defPeriod = computeCurrentAcademicPeriod();
    const cleanYear = periodForm.year?.trim() || defPeriod.year;
    const cleanSem = (periodForm.semester || defPeriod.semester).toUpperCase();
    const cleanKkm = Number(periodForm.kkm) || 75;
    const defRange = getDefaultDateRangeForPeriod(cleanYear, cleanSem);
    const cleanStart = periodForm.startDate || defRange.startDate;
    const cleanEnd = periodForm.endDate || defRange.endDate;
    const updated = {
      ...academicPeriod,
      year: cleanYear,
      semester: cleanSem,
      kkm: cleanKkm,
      startDate: cleanStart,
      endDate: cleanEnd,
      status: 'AKTIF',
    };
    setAcademicPeriod(updated);

    // Simpan ke database backend server SSO
    try {
      await accountApiAdapter.setAcademicPeriod(updated);
      const refreshed = await accountApiAdapter.getAcademicPeriod().catch(() => null);
      if (Array.isArray(refreshed?.period_history) && refreshed.period_history.length > 0) {
        setPeriodHistory(refreshed.period_history);
      }
    } catch (apiErr) {
      console.warn('Gagal simpan ke server:', apiErr);
    }

    try {
      localStorage.setItem('spenspra_academic_period', JSON.stringify(updated));
      localStorage.setItem('spenspra_school_kkm', String(cleanKkm));

      const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
      const domainAttr = hostname.includes('spenspra.com') ? '; domain=.spenspra.com' : '';

      document.cookie = `spenspra_academic_year=${encodeURIComponent(updated.year)}; path=/; max-age=31536000; SameSite=Lax${domainAttr}`;
      document.cookie = `spenspra_academic_semester=${encodeURIComponent(updated.semester)}; path=/; max-age=31536000; SameSite=Lax${domainAttr}`;
      document.cookie = `spenspra_school_kkm=${encodeURIComponent(cleanKkm)}; path=/; max-age=31536000; SameSite=Lax${domainAttr}`;

      // Set juga host cookie lokal sebagai fallback
      document.cookie = `spenspra_academic_year=${encodeURIComponent(updated.year)}; path=/; max-age=31536000; SameSite=Lax`;
      document.cookie = `spenspra_academic_semester=${encodeURIComponent(updated.semester)}; path=/; max-age=31536000; SameSite=Lax`;
      document.cookie = `spenspra_school_kkm=${encodeURIComponent(cleanKkm)}; path=/; max-age=31536000; SameSite=Lax`;
    } catch (err) {}

    setPeriodHistory((prev) => {
      const exists = prev.find((p) => p.year === updated.year && p.semester === updated.semester);
      if (exists) {
        return prev.map((p) =>
          p.year === updated.year && p.semester === updated.semester
            ? { ...p, startDate: updated.startDate, endDate: updated.endDate, kkm: updated.kkm, status: 'AKTIF' }
            : { ...p, status: 'ARSIP' }
        );
      }
      return [
        {
          id: `p-${Date.now()}`,
          year: updated.year,
          semester: updated.semester,
          status: 'AKTIF',
          studentsCount: students.length,
          startDate: updated.startDate,
          endDate: updated.endDate,
          kkm: updated.kkm,
        },
        ...prev.map((p) => ({ ...p, status: 'ARSIP' })),
      ];
    });

    setIsPeriodModalOpen(false);
    setNotice(
      `Periode akademik aktif berhasil diubah ke Tahun Ajaran ${updated.year} - Semester ${
        updated.semester === 'GENAP' ? 'Genap' : 'Ganjil'
      } (Standar KKM: ${cleanKkm}). Seluruh sistem e-Rapor dan modul sekolah telah disinkronkan.`
    );
  };

  const handleQuickActivatePeriod = async (p) => {
    const activeKkm = academicPeriod.kkm || 75;
    const defRange = getDefaultDateRangeForPeriod(p.year, p.semester);
    const updated = {
      ...academicPeriod,
      year: p.year,
      semester: p.semester,
      startDate: p.startDate || defRange.startDate,
      endDate: p.endDate || defRange.endDate,
      status: 'AKTIF',
      kkm: activeKkm,
    };
    setAcademicPeriod(updated);
    setPeriodForm((prev) => ({
      ...prev,
      year: p.year,
      semester: p.semester,
      startDate: updated.startDate,
      endDate: updated.endDate,
      kkm: activeKkm,
    }));

    // Simpan ke database backend server SSO
    try {
      await accountApiAdapter.setAcademicPeriod(updated);
      const refreshed = await accountApiAdapter.getAcademicPeriod().catch(() => null);
      if (Array.isArray(refreshed?.period_history) && refreshed.period_history.length > 0) {
        setPeriodHistory(refreshed.period_history);
      }
    } catch (apiErr) {
      console.warn('Gagal simpan ke server:', apiErr);
    }

    try {
      localStorage.setItem('spenspra_academic_period', JSON.stringify(updated));
      localStorage.setItem('spenspra_school_kkm', String(activeKkm));

      const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
      const domainAttr = hostname.includes('spenspra.com') ? '; domain=.spenspra.com' : '';

      document.cookie = `spenspra_academic_year=${encodeURIComponent(updated.year)}; path=/; max-age=31536000; SameSite=Lax${domainAttr}`;
      document.cookie = `spenspra_academic_semester=${encodeURIComponent(updated.semester)}; path=/; max-age=31536000; SameSite=Lax${domainAttr}`;
      document.cookie = `spenspra_school_kkm=${encodeURIComponent(activeKkm)}; path=/; max-age=31536000; SameSite=Lax${domainAttr}`;

      document.cookie = `spenspra_academic_year=${encodeURIComponent(updated.year)}; path=/; max-age=31536000; SameSite=Lax`;
      document.cookie = `spenspra_academic_semester=${encodeURIComponent(updated.semester)}; path=/; max-age=31536000; SameSite=Lax`;
      document.cookie = `spenspra_school_kkm=${encodeURIComponent(activeKkm)}; path=/; max-age=31536000; SameSite=Lax`;
    } catch (err) {}

    setPeriodHistory((prev) =>
      prev.map((item) => ({
        ...item,
        status: item.id === p.id ? 'AKTIF' : 'ARSIP',
      }))
    );

    setNotice(
      `Periode aktif berhasil dialihkan ke Tahun Ajaran ${p.year} - Semester ${
        p.semester === 'GENAP' ? 'Genap' : 'Ganjil'
      }.`
    );
  };

  const handleClosePeriodOnly = async () => {
    if (closingPeriod) return;
    setClosingPeriod(true);
    try {
      const closedPeriod = {
        ...academicPeriod,
        status: 'DITUTUP',
      };
      await accountApiAdapter.setAcademicPeriod(closedPeriod);
      const refreshed = await accountApiAdapter.getAcademicPeriod().catch(() => null);
      if (refreshed?.year) {
        setAcademicPeriod((prev) => ({ ...prev, ...refreshed }));
        if (Array.isArray(refreshed.period_history) && refreshed.period_history.length > 0) {
          setPeriodHistory(refreshed.period_history);
        }
      } else {
        setAcademicPeriod(closedPeriod);
        setPeriodHistory((prev) => prev.map((item) => ({ ...item, status: 'ARSIP' })));
      }
      syncPeriodToClientStorage(closedPeriod);
      setIsClosePeriodModalOpen(false);
      setNotice(
        `Tahun Ajaran ${closedPeriod.year} Semester ${
          closedPeriod.semester === 'GENAP' ? 'Genap' : 'Ganjil'
        } telah diakhiri dan diarsipkan.`
      );
    } catch (err) {
      console.warn('Gagal menutup periode akademik:', err);
      setError(err?.message || 'Gagal mengakhiri periode akademik di server.');
    } finally {
      setClosingPeriod(false);
    }
  };

  const handleCloseAndAdvancePeriod = async () => {
    if (closingPeriod) return;
    setClosingPeriod(true);
    try {
      const next = getNextPeriodInfo(academicPeriod);
      const nextPeriod = {
        ...academicPeriod,
        ...next,
        status: 'AKTIF',
      };
      await accountApiAdapter.setAcademicPeriod(nextPeriod);
      const refreshed = await accountApiAdapter.getAcademicPeriod().catch(() => null);
      if (refreshed?.year) {
        setAcademicPeriod((prev) => ({ ...prev, ...refreshed }));
        setPeriodForm((prev) => ({ ...prev, ...refreshed }));
        if (Array.isArray(refreshed.period_history) && refreshed.period_history.length > 0) {
          setPeriodHistory(refreshed.period_history);
        }
      } else {
        setAcademicPeriod(nextPeriod);
        setPeriodForm((prev) => ({ ...prev, ...nextPeriod }));
        setPeriodHistory((prev) => [
          {
            id: `p-${Date.now()}`,
            ...nextPeriod,
          },
          ...prev.map((item) => ({ ...item, status: 'ARSIP' })),
        ]);
      }
      syncPeriodToClientStorage(nextPeriod);
      setIsClosePeriodModalOpen(false);
      setNotice(
        `Periode sebelumnya telah diarsipkan dan Tahun Ajaran ${nextPeriod.year} - Semester ${
          nextPeriod.semester === 'GENAP' ? 'Genap' : 'Ganjil'
        } (${nextPeriod.startDate} s/d ${nextPeriod.endDate}) sekarang aktif.`
      );
    } catch (err) {
      console.warn('Gagal beralih ke periode berikutnya:', err);
      setError(err?.message || 'Gagal mengaktifkan periode berikutnya di server.');
    } finally {
      setClosingPeriod(false);
    }
  };

  // ────────────────────────────────────────────────────────
  // Aksi Rombel (Tambah / Edit / Hapus)
  // ────────────────────────────────────────────────────────
  const handleOpenAddClass = () => {
    setEditingClassId(null);
    setClassForm({ class_code: '', grade_level: '7', room: '' });
    setIsClassModalOpen(true);
  };

  const handleOpenEditClass = (cls) => {
    setEditingClassId(cls.id);
    setClassForm({
      class_code: cls.class_code || '',
      grade_level: cls.grade_level || cls.class_code?.split('-')[0] || '7',
      room: cls.room || '',
    });
    setIsClassModalOpen(true);
  };

  const handleSaveClass = async (e) => {
    e.preventDefault();
    const rawCode = classForm.class_code.trim();
    if (!rawCode) return;

    // Validasi penolakan duplikasi Rombel
    const normInput = rawCode.toUpperCase().replace(/^KELAS\s*/, '').replace(/[-\s]/g, '');
    const isDuplicate = classes.some((c) => {
      if (editingClassId && c.id === editingClassId) return false;
      const normExisting = (c.class_code || '').trim().toUpperCase().replace(/^KELAS\s*/, '').replace(/[-\s]/g, '');
      return normExisting === normInput;
    });

    if (isDuplicate) {
      setNotice(`Rombel "${rawCode}" sudah terdaftar di data master. Tidak dapat menambahkan rombel ganda.`, 'error');
      return;
    }

    try {
      if (editingClassId && !editingClassId.startsWith('c-init-')) {
        await classApiAdapter.update(editingClassId, {
          class_code: rawCode,
          room: classForm.room.trim() || `Ruang ${rawCode}`,
          grade_level: classForm.grade_level,
        });
        setNotice(`Rombel ${rawCode} berhasil diperbarui.`);
      } else {
        await classApiAdapter.create({
          class_code: rawCode,
          room: classForm.room.trim() || `Ruang ${rawCode}`,
          grade_level: classForm.grade_level,
        });
        setNotice(`Rombel ${rawCode} berhasil ditambahkan.`);
      }

      setIsClassModalOpen(false);
      setClassForm({ class_code: '', grade_level: '7', room: '' });

      loadAll();
    } catch (err) {
      setError(err.message || 'Gagal menyimpan rombel.');
    }
  };

  const handleDeleteClass = (cls) => {
    setConfirmDialog({
      isOpen: true,
      title: 'Hapus Rombel',
      message: `Hapus rombel ${cls.class_code}?\nRombel ini akan dihapus dari data master.`,
      confirmText: 'Ya, Hapus Rombel',
      cancelText: 'Batal',
      isDanger: true,
      isLoading: false,
      onConfirm: async () => {
        setConfirmDialog((prev) => ({ ...prev, isLoading: true }));
        try {
          if (cls.id && !cls.id.startsWith('c-init-')) {
            await classApiAdapter.delete(cls.id);
          }
          setClasses((prev) => prev.filter((c) => (c.id ? c.id !== cls.id : c.class_code !== cls.class_code)));
          setNotice(`Rombel ${cls.class_code} berhasil dihapus.`);
          closeConfirm();
        } catch (err) {
          setError(err.message || 'Gagal menghapus rombel.');
          closeConfirm();
        }
      },
    });
  };

  // ────────────────────────────────────────────────────────
  const findMatchingAccount = useCallback((p) => {
    const cleanNisn = String(p.nisn || '').trim();
    const cleanNip = String(p.nip || '').trim();
    return accounts.find(
      (a) =>
        a.person_id === p.id ||
        a.id === p.id ||
        (cleanNip && (a.nim_nip === cleanNip || a.username === cleanNip)) ||
        (cleanNisn && (a.nisn === cleanNisn || a.nim_nip === cleanNisn || a.username === cleanNisn || a.username === `siswa_${cleanNisn}`))
    );
  }, [accounts]);

  const getStaffUsername = useCallback((p) => {
    const matchingAcc = findMatchingAccount(p);
    if (matchingAcc?.username) return matchingAcc.username;
    if (p.person_type === 'SISWA') return p.nisn || generateUsernameFromName(p.full_name);
    return p.nip || generateUsernameFromName(p.full_name);
  }, [findMatchingAccount]);

  const getStaffPassword = useCallback((p) => {
    const username = getStaffUsername(p);
    const matchingAcc = findMatchingAccount(p) || accounts.find((a) => a.username === username);
    if (matchingAcc?.initial_password) return matchingAcc.initial_password;
    if (matchingAcc?.password) return matchingAcc.password;
    if (p.id && savedPasswords[p.id]) return savedPasswords[p.id];
    if (p.nisn && savedPasswords[p.nisn]) return savedPasswords[p.nisn];
    if (p.nip && savedPasswords[p.nip]) return savedPasswords[p.nip];
    if (username && savedPasswords[username]) return savedPasswords[username];
    if (p.person_type === 'SISWA') return 'password123';
    return 'Spenspra2026';
  }, [savedPasswords, accounts, findMatchingAccount, getStaffUsername]);

  const togglePasswordVisibility = (id) => {
    setVisiblePasswords((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const handleOpenPasswordModal = (p) => {
    const username = getStaffUsername(p);
    const currentPwd = getStaffPassword(p);
    const matchingAcc = findMatchingAccount(p) || accounts.find((a) => a.username === username);

    setPasswordModal({
      id: p.id,
      accountId: matchingAcc?.id || '',
      hasAccount: Boolean(matchingAcc),
      personType: p.person_type || 'GURU',
      className: p.class_name || '',
      nisn: p.nisn || '',
      nip: p.nip || '',
      fullName: p.full_name,
      username: username,
      password: currentPwd,
      email: p.email || matchingAcc?.email || '',
      phone: p.phone || matchingAcc?.phone || '',
    });
    setShowModalPassword(true);
    setIsPasswordModalOpen(true);
  };

  const handleSavePasswordModal = async (e) => {
    e.preventDefault();
    if (!passwordModal || !passwordModal.password.trim()) return;

    try {
      const newPassword = passwordModal.password.trim();
      if (passwordModal.hasAccount && passwordModal.accountId) {
        await accountApiAdapter.resetPassword(passwordModal.accountId, {
          newPassword,
          sendEmail: false,
        });
      } else {
        const created = await accountApiAdapter.create({
          person_id: passwordModal.id,
          username: passwordModal.username,
          password: newPassword,
          full_name: passwordModal.fullName,
          email: passwordModal.email || `${passwordModal.username}@spenspra.sch.id`,
          phone: passwordModal.phone || '',
          nim_nip: passwordModal.nip || passwordModal.nisn || passwordModal.username,
          nisn: passwordModal.nisn || '',
          class_name: passwordModal.className || '',
          role_name: passwordModal.personType || 'SISWA',
          role_id: passwordModal.personType || 'SISWA',
        });
        if (created?.id) {
          setAccounts((prev) => [...prev, { ...created, password: newPassword, initial_password: newPassword }]);
        }
      }

      const updated = {
        ...savedPasswords,
        [passwordModal.id]: newPassword,
        [passwordModal.username]: newPassword,
        ...(passwordModal.nisn ? { [passwordModal.nisn]: newPassword } : {}),
      };
      setSavedPasswords(updated);
      try {
        localStorage.setItem('spenspra_staff_passwords', JSON.stringify(updated));
      } catch (err) {}

      setAccounts((prev) =>
        prev.map((acc) =>
          acc.id === passwordModal.accountId || acc.person_id === passwordModal.id || acc.username === passwordModal.username
            ? { ...acc, password: newPassword, initial_password: newPassword }
            : acc
        )
      );

      setNotice(`Kata sandi akun ${passwordModal.fullName} (${passwordModal.username}) berhasil diperbarui.`);
      setIsPasswordModalOpen(false);
      setPasswordModal(null);

    } catch (err) {
      setError(err.message || 'Gagal memperbarui kata sandi akun.');
    }
  };

  // ────────────────────────────────────────────────────────
  // Aksi Civitas (Siswa / Guru / Staf)
  // ────────────────────────────────────────────────────────
  const handleOpenAddPerson = (type) => {
    setEditingPersonId(null);
    setPersonForm({
      person_type: type,
      full_name: '',
      nisn: '',
      nip: '',
      email: '',
      phone: '',
      parent_phone: '',
      parent_name: '',
      class_name: '',
      password: '',
    });
    setIsPersonModalOpen(true);
  };

  const handleOpenEditPerson = (p) => {
    setEditingPersonId(p.id);
    const pwd = getStaffPassword(p);
    setPersonForm({
      person_type: p.person_type || 'SISWA',
      full_name: p.full_name || '',
      nisn: p.nisn || '',
      nip: p.nip || '',
      email: p.email || '',
      phone: p.phone || '',
      parent_phone: p.parent_phone || p.phone || '',
      parent_name: p.parent_name || '',
      class_name: p.class_name || '',
      password: pwd || '',
    });
    setIsPersonModalOpen(true);
  };

const sanitizePersonName = (val) => String(val || '').replace(/[0-9]/g, '');

const generateUsernameFromName = (name) => {
  if (!name) return 'guru_' + Math.floor(1000 + Math.random() * 9000);
  const clean = name.toLowerCase()
    .replace(/(s\.pd\.|s\.pd|m\.pd\.|m\.pd|s\.kom\.|s\.kom|s\.si\.|s\.si|m\.si\.|m\.si|drs\.|drs|dra\.|dra|gr\.|gr)/gi, '')
    .replace(/[^a-z0-9]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  return clean || 'guru_' + Math.floor(1000 + Math.random() * 9000);
};

  const handleSavePerson = async (e) => {
    e.preventDefault();
    const rawFullName = personForm.full_name.trim();
    if (!rawFullName) return;
    if (/\d/.test(rawFullName) || /\d/.test(personForm.parent_name || '')) {
      setNotice('Nama lengkap dan nama orang tua/wali tidak boleh mengandung angka.', 'error');
      return;
    }

    const isSiswa = personForm.person_type === 'SISWA';
    const cleanNip = personForm.nip?.trim() || '';
    const cleanNisn = personForm.nisn?.trim() || '';

    // Validasi penolakan data duplikat yang dimasukkan 2 kali
    if (!editingPersonId) {
      if (isSiswa && cleanNisn) {
        const dupStudent = students.find((s) => s.nisn && s.nisn.trim() === cleanNisn);
        if (dupStudent) {
          setNotice(`Siswa dengan NISN "${cleanNisn}" (${dupStudent.full_name}) sudah terdaftar di database.`, 'error');
          return;
        }
      }
      if (!isSiswa) {
        if (cleanNip) {
          const dupNip = staff.find((p) => p.nip && p.nip.trim() === cleanNip);
          if (dupNip) {
            setNotice(`Pendidik/Staf dengan NIP "${cleanNip}" (${dupNip.full_name}) sudah terdaftar di database.`, 'error');
            return;
          }
        }
        const normName = rawFullName.toLowerCase();
        const dupName = staff.find((p) => (p.full_name || '').trim().toLowerCase() === normName);
        if (dupName) {
          setNotice(`Pendidik/Staf dengan nama "${rawFullName}" sudah terdaftar di database.`, 'error');
          return;
        }
      }
    }

    try {
      const identifier = isSiswa
        ? (cleanNisn || `user-${Date.now()}`)
        : (cleanNip || generateUsernameFromName(rawFullName));

      const defaultEmail = personForm.email?.trim() || `${identifier}@spenspra.sch.id`;
      const passToSave = personForm.password?.trim() || (isSiswa ? cleanNisn : 'Spenspra2026');

      if (editingPersonId) {
        // Mode Edit: Update identitas di school_people
        await schoolPeopleApi.update(editingPersonId, {
          full_name: rawFullName,
          nisn: isSiswa ? cleanNisn : '',
          nip: isSiswa ? '' : cleanNip,
          email: defaultEmail,
          phone: (personForm.phone?.trim() || personForm.parent_phone?.trim() || ''),
          parent_phone: personForm.parent_phone?.trim() || '',
          parent_name: personForm.parent_name?.trim() || '',
          class_name: personForm.class_name?.trim() || '',
          person_type: personForm.person_type,
        });

        // Sinkronkan ke akun login SSO di tabel accounts jika ada
        const matchingAcc = accounts.find(
          (a) => a.person_id === editingPersonId || a.id === editingPersonId || a.username === identifier
        );
        if (matchingAcc) {
          try {
            await accountApiAdapter.update(matchingAcc.id, {
              full_name: rawFullName,
              email: defaultEmail,
              phone: (personForm.phone?.trim() || personForm.parent_phone?.trim() || ''),
              class_name: personForm.class_name?.trim() || '',
              password: passToSave,
            });
          } catch (accErr) {
            console.warn('Gagal update akun:', accErr);
          }
        }

        if (passToSave) {
          const updated = {
            ...savedPasswords,
            [editingPersonId]: passToSave,
            [identifier]: passToSave,
          };
          setSavedPasswords(updated);
          try {
            localStorage.setItem('spenspra_staff_passwords', JSON.stringify(updated));
          } catch (err) {}
        }

        setNotice(`Data ${rawFullName} berhasil diperbarui.`);
      } else {
        // Mode Tambah Baru: Buat di school_people & accounts
        const createdPerson = await schoolPeopleApi.create({
          ...personForm,
          full_name: rawFullName,
          email: defaultEmail,
        });

        try {
          await accountApiAdapter.create({
            username: identifier,
            email: defaultEmail,
            full_name: rawFullName,
            role_name: personForm.person_type,
            role_id: personForm.person_type,
            nim_nip: cleanNip || cleanNisn,
            nisn: cleanNisn,
            phone: personForm.phone?.trim() || '',
            class_name: personForm.class_name?.trim() || '',
            person_id: createdPerson?.id || '',
            password: passToSave,
          });
        } catch (accErr) {
          console.warn('Akun SSO mungkin sudah terbuat:', accErr?.message);
        }

        if (passToSave) {
          const updated = {
            ...savedPasswords,
            [createdPerson?.id || identifier]: passToSave,
            [identifier]: passToSave,
          };
          setSavedPasswords(updated);
          try {
            localStorage.setItem('spenspra_staff_passwords', JSON.stringify(updated));
          } catch (err) {}
        }

        setNotice(`Data ${rawFullName} berhasil dibuat & akun SSO aktif (User: ${identifier}).`);
      }

      setIsPersonModalOpen(false);

      loadAll();
    } catch (err) {
      setError(err.message || 'Gagal menyimpan data pengguna.');
    }
  };

  // Hapus Pengguna Terpadu (Cascading delete dengan ConfirmModal)
  const handleDeletePerson = (id, name) => {
    setConfirmDialog({
      isOpen: true,
      title: 'Hapus Data Pengguna',
      message: `Hapus ${name}?\nTindakan ini menghapus data civitas, kartu barcode, akun SSO, dan seluruh akses aplikasi secara permanen.`,
      confirmText: 'Ya, Hapus Data',
      cancelText: 'Batal',
      isDanger: true,
      isLoading: false,
      onConfirm: async () => {
        setConfirmDialog((prev) => ({ ...prev, isLoading: true }));
        try {
          // 1. Hapus identitas & barcode
          await schoolPeopleApi.delete(id);

          // 2. Hapus akun SSO login terkait
          const targetPerson = [...students, ...staff].find((p) => p.id === id);
          const identifier = targetPerson?.nisn || targetPerson?.nip;

          const matchingAccounts = accounts.filter(
            (acc) =>
              acc.id === id ||
              acc.person_id === id ||
              (identifier && (acc.nim_nip === identifier || acc.username === identifier || acc.nisn === identifier))
          );

          for (const acc of matchingAccounts) {
            try {
              await accountApiAdapter.delete(acc.id);
            } catch (delErr) {
              console.warn('Gagal menghapus akun terkait:', delErr?.message);
            }
          }

          // 3. Bersihkan cache password & selection jika ada
          setSavedPasswords((prev) => {
            const next = { ...prev };
            delete next[id];
            if (identifier) delete next[identifier];
            try {
              localStorage.setItem('spenspra_staff_passwords', JSON.stringify(next));
            } catch (e) {}
            return next;
          });
          setSelectedStaffIds((prev) => prev.filter((item) => item !== id));
          setSelectedStudentIds((prev) => prev.filter((item) => item !== id));

          setNotice(`Seluruh data & akses ${name} berhasil dihapus dari sistem.`);
          closeConfirm();
          loadAll();
        } catch (err) {
          setError(err.message || 'Gagal menghapus data.');
          closeConfirm();
        }
      },
    });
  };

  // ────────────────────────────────────────────────────────
  // Aksi Seleksi & Hapus Massal Guru & Staf
  // ────────────────────────────────────────────────────────
  const handleToggleSelectStaff = (id) => {
    setSelectedStaffIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleToggleSelectAllStaff = () => {
    const pageIds = paginatedStaff.map((p) => p.id);
    const allSelectedOnPage = pageIds.length > 0 && pageIds.every((id) => selectedStaffIds.includes(id));
    if (allSelectedOnPage) {
      setSelectedStaffIds((prev) => prev.filter((id) => !pageIds.includes(id)));
    } else {
      setSelectedStaffIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  };

  const handleSelectAllFilteredStaff = () => {
    setSelectedStaffIds(filteredStaff.map((p) => p.id));
  };

  const handleClearStaffSelection = () => {
    setSelectedStaffIds([]);
  };

  const handleDeleteSelectedStaff = () => {
    if (selectedStaffIds.length === 0) return;
    const count = selectedStaffIds.length;

    setConfirmDialog({
      isOpen: true,
      title: 'Hapus Guru / Staf Terpilih',
      message: `Hapus ${count} data guru / staf terpilih?\n\nTindakan ini akan menghapus identitas civitas, kartu barcode, akun SSO, dan akses secara permanen.`,
      confirmText: `Ya, Hapus (${count}) Data`,
      cancelText: 'Batal',
      isDanger: true,
      isLoading: false,
      onConfirm: async () => {
        setConfirmDialog((prev) => ({ ...prev, isLoading: true }));
        setIsDeletingBulkStaff(true);
        setNotice(`Sedang menghapus ${count} data guru & akun SSO terkait...`);

        try {
          const selectedPeople = staff.filter((p) => selectedStaffIds.includes(p.id));
          const chunkSize = 5;

          for (let i = 0; i < selectedPeople.length; i += chunkSize) {
            const chunk = selectedPeople.slice(i, i + chunkSize);
            await Promise.all(
              chunk.map(async (person) => {
                try {
                  await schoolPeopleApi.delete(person.id);
                } catch (delErr) {
                  console.warn('Gagal menghapus person:', person.id, delErr);
                }

                const identifier = person.nip || person.nisn;
                const matching = accounts.filter(
                  (acc) =>
                    acc.id === person.id ||
                    acc.person_id === person.id ||
                    (identifier && (acc.nim_nip === identifier || acc.username === identifier || acc.nisn === identifier))
                );

                await Promise.all(
                  matching.map((acc) =>
                    accountApiAdapter.delete(acc.id).catch((accErr) => {
                      console.warn('Gagal menghapus akun:', acc.id, accErr);
                    })
                  )
                );
              })
            );
          }

          setSavedPasswords((prev) => {
            const next = { ...prev };
            selectedPeople.forEach((p) => {
              delete next[p.id];
              if (p.nip) delete next[p.nip];
              const username = getStaffUsername(p);
              if (username) delete next[username];
            });
            try {
              localStorage.setItem('spenspra_staff_passwords', JSON.stringify(next));
            } catch (e) {}
            return next;
          });

          setSelectedStaffIds([]);
          setNotice(`Berhasil menghapus ${count} data guru & staf dari sistem.`);
          closeConfirm();
          await loadAll();
        } catch (err) {
          setError(err.message || 'Gagal menghapus data guru terpilih.');
          closeConfirm();
        } finally {
          setIsDeletingBulkStaff(false);
        }
      },
    });
  };

  const handleDeleteAllStaff = () => {
    if (staff.length === 0) {
      setNotice('Tidak ada data guru atau tenaga kependidikan untuk dihapus.', 'info');
      return;
    }

    const count = staff.length;
    setConfirmDialog({
      isOpen: true,
      title: 'Hapus SEMUA Guru & Tenaga Kependidikan',
      message:
        `PERINGATAN: Apakah Anda yakin ingin menghapus SEMUA (${count}) data Guru & Tenaga Kependidikan?\n\n` +
        `Tindakan ini akan:\n` +
        `1. Menghapus seluruh data identitas GTK & barcode token.\n` +
        `2. Menghapus seluruh akun login SSO GTK terkait.\n\n` +
        `Tindakan ini permanen dan TIDAK DAPAT DIBATALKAN. Lanjutkan?`,
      confirmText: `Hapus SEMUA (${count}) GTK`,
      cancelText: 'Batal',
      isDanger: true,
      isLoading: false,
      onConfirm: async () => {
        setConfirmDialog((prev) => ({ ...prev, isLoading: true }));
        setIsDeletingBulkStaff(true);
        setNotice(`Sedang menghapus SEMUA ${count} data guru & akun SSO... Mohon jangan tutup browser.`);

        try {
          const allStaff = [...staff];
          const chunkSize = 5;

          for (let i = 0; i < allStaff.length; i += chunkSize) {
            const chunk = allStaff.slice(i, i + chunkSize);
            await Promise.all(
              chunk.map(async (person) => {
                try {
                  await schoolPeopleApi.delete(person.id);
                } catch (e) {
                  console.warn('Gagal menghapus person:', person.id, e);
                }

                const identifier = person.nip || person.nisn;
                const matching = accounts.filter(
                  (acc) =>
                    acc.id === person.id ||
                    acc.person_id === person.id ||
                    (identifier && (acc.nim_nip === identifier || acc.username === identifier || acc.nisn === identifier))
                );

                await Promise.all(
                  matching.map((acc) =>
                    accountApiAdapter.delete(acc.id).catch((e) => {
                      console.warn('Gagal menghapus akun:', acc.id, e);
                    })
                  )
                );
              })
            );
          }

          setSavedPasswords({});
          try {
            localStorage.removeItem('spenspra_staff_passwords');
          } catch (e) {}

          setSelectedStaffIds([]);
          setNotice(`Seluruh data ${count} Guru & Tenaga Kependidikan berhasil dihapus.`);
          closeConfirm();
          await loadAll();
        } catch (err) {
          setError(err.message || 'Gagal menghapus seluruh data guru.');
          closeConfirm();
        } finally {
          setIsDeletingBulkStaff(false);
        }
      },
    });
  };

  // ────────────────────────────────────────────────────────
  // Aksi Seleksi & Hapus Massal Siswa
  // ────────────────────────────────────────────────────────
  const handleToggleSelectStudent = (id) => {
    setSelectedStudentIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleToggleSelectAllStudents = () => {
    const pageIds = paginatedStudents.map((s) => s.id);
    const allSelectedOnPage = pageIds.length > 0 && pageIds.every((id) => selectedStudentIds.includes(id));
    if (allSelectedOnPage) {
      setSelectedStudentIds((prev) => prev.filter((id) => !pageIds.includes(id)));
    } else {
      setSelectedStudentIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  };

  const handleSelectAllFilteredStudents = () => {
    setSelectedStudentIds(filteredStudents.map((s) => s.id));
  };

  const handleClearStudentSelection = () => {
    setSelectedStudentIds([]);
  };

  const handleDeleteSelectedStudents = () => {
    if (selectedStudentIds.length === 0) return;
    const count = selectedStudentIds.length;

    setConfirmDialog({
      isOpen: true,
      title: 'Hapus Siswa Terpilih',
      message: `Hapus ${count} data siswa yang dipilih?\n\nTindakan ini menghapus data siswa, kartu barcode, dan akun SSO secara permanen.`,
      confirmText: `Ya, Hapus (${count}) Siswa`,
      cancelText: 'Batal',
      isDanger: true,
      isLoading: false,
      onConfirm: async () => {
        setConfirmDialog((prev) => ({ ...prev, isLoading: true }));
        setIsDeletingBulkStudent(true);
        setNotice(`Sedang menghapus ${count} data siswa & akun terkait...`);

        try {
          const selectedPeople = students.filter((s) => selectedStudentIds.includes(s.id));
          const chunkSize = 5;

          for (let i = 0; i < selectedPeople.length; i += chunkSize) {
            const chunk = selectedPeople.slice(i, i + chunkSize);
            await Promise.all(
              chunk.map(async (person) => {
                try {
                  await schoolPeopleApi.delete(person.id);
                } catch (e) {}

                const identifier = person.nisn || person.nip;
                const matching = accounts.filter(
                  (acc) =>
                    acc.id === person.id ||
                    acc.person_id === person.id ||
                    (identifier && (acc.nim_nip === identifier || acc.username === identifier || acc.nisn === identifier))
                );

                await Promise.all(matching.map((acc) => accountApiAdapter.delete(acc.id).catch(() => {})));
              })
            );
          }

          setSelectedStudentIds([]);
          setNotice(`Berhasil menghapus ${count} data siswa dari sistem.`);
          closeConfirm();
          await loadAll();
        } catch (err) {
          setError(err.message || 'Gagal menghapus beberapa data siswa terpilih.');
          closeConfirm();
        } finally {
          setIsDeletingBulkStudent(false);
        }
      },
    });
  };

  const handleDeleteAllStudents = () => {
    if (students.length === 0) {
      setNotice('Tidak ada data siswa untuk dihapus.', 'info');
      return;
    }

    const count = students.length;
    setConfirmDialog({
      isOpen: true,
      title: 'Hapus SEMUA Data Siswa',
      message:
        `PERINGATAN: Apakah Anda yakin ingin menghapus SEMUA (${count}) data Siswa?\n\n` +
        `Tindakan ini akan:\n` +
        `1. Menghapus seluruh data master identitas siswa & barcode token.\n` +
        `2. Menghapus seluruh akun login SSO siswa terkait.\n\n` +
        `Tindakan ini permanen dan TIDAK DAPAT DIBATALKAN. Lanjutkan?`,
      confirmText: `Hapus SEMUA (${count}) Siswa`,
      cancelText: 'Batal',
      isDanger: true,
      isLoading: false,
      onConfirm: async () => {
        setConfirmDialog((prev) => ({ ...prev, isLoading: true }));
        setIsDeletingBulkStudent(true);
        setNotice(`Sedang menghapus seluruh ${count} data siswa... Mohon jangan tutup browser.`);

        try {
          const allStudents = [...students];
          const chunkSize = 5;

          for (let i = 0; i < allStudents.length; i += chunkSize) {
            const chunk = allStudents.slice(i, i + chunkSize);
            await Promise.all(
              chunk.map(async (person) => {
                try {
                  await schoolPeopleApi.delete(person.id);
                } catch (e) {}

                const identifier = person.nisn || person.nip;
                const matching = accounts.filter(
                  (acc) =>
                    acc.id === person.id ||
                    acc.person_id === person.id ||
                    (identifier && (acc.nim_nip === identifier || acc.username === identifier || acc.nisn === identifier))
                );

                await Promise.all(matching.map((acc) => accountApiAdapter.delete(acc.id).catch(() => {})));
              })
            );
          }

          setSelectedStudentIds([]);
          setNotice(`Seluruh data ${count} Siswa berhasil dihapus.`);
          closeConfirm();
          await loadAll();
        } catch (err) {
          setError(err.message || 'Gagal menghapus seluruh data siswa.');
          closeConfirm();
        } finally {
          setIsDeletingBulkStudent(false);
        }
      },
    });
  };

  // ────────────────────────────────────────────────────────
  // Pengiriman Kredensial Akun Guru
  // ────────────────────────────────────────────────────────
  const handleOpenCredentialModal = (p) => {
    const username = getStaffUsername(p);
    const pwd = getStaffPassword(p);
    const matchingAcc = accounts.find(
      (a) => a.person_id === p.id || a.id === p.id || a.username === username
    );

    setCredentialModal({
      id: p.id,
      accountId: matchingAcc?.id || p.id,
      fullName: p.full_name,
      username: username,
      defaultPassword: pwd,
      email: p.email || matchingAcc?.email || '',
      phone: p.phone || matchingAcc?.phone || '',
    });
  };

  const handleSendEmailDirect = async () => {
    if (!credentialModal) return;
    if (!credentialModal.email) {
      alert('Alamat email belum diisi pada data guru ini. Silakan klik tombol "Edit" dan isi alamat email terlebih dahulu.');
      return;
    }
    setSendingEmail(true);
    try {
      await accountApiAdapter.sendAccessEmail({
        id: credentialModal.accountId || credentialModal.id,
        email: credentialModal.email,
        fullName: credentialModal.fullName,
        username: credentialModal.username,
        password: credentialModal.defaultPassword,
      });
      setNotice(`Kredensial berhasil dikirimkan ke email ${credentialModal.email}.`);

      setCredentialModal(null);
    } catch (err) {
      alert(`Pengiriman via SMTP: ${err.message}\n\nAnda dapat menggunakan tombol alternatif di bawah: "Buka Email Client" atau "Kirim WhatsApp".`);
    } finally {
      setSendingEmail(false);
    }
  };

  const barcodeCount = useMemo(
    () =>
      students.filter((s) => s.barcode_token).length +
      staff.filter((p) => p.barcode_token).length,
    [students, staff]
  );

  const activeSubMenuMeta = useMemo(() => {
    if (activeTab === 'rombel') {
      return {
        label: `Rombongan Belajar (Rombel) · ${classes.length} Rombel Terdata`,
        category: 'rombel',
      };
    }
    if (activeTab === 'siswa') {
      return {
        label: `Data Siswa & Rombel · ${students.length} Siswa Terdaftar`,
        category: 'siswa',
      };
    }
    if (activeTab === 'guru_staf') {
      return {
        label: `Guru & Tenaga Kependidikan · ${staff.length} GTK Terdata`,
        category: 'guru',
      };
    }
    return {
      label: `Tahun Ajaran ${academicPeriod.year} · Semester ${academicPeriod.semester}`,
      category: 'akademik',
    };
  }, [activeTab, classes.length, students.length, staff.length, academicPeriod.year, academicPeriod.semester]);

  return (
    <div className="page space-y-6">
      {/* Header */}
      <PageHeader
        badge="Identitas & Data Master"
        category="identitas"
        metaBadges={[activeSubMenuMeta]}
        title="Data Master Terpadu SSO"
        keyword="SSO"
        subtitle="Pusat master data identitas civitas sekolah, rombongan belajar, semester, dan manajemen kredensial akun."
        actions={
          <>
            {activeTab === 'rombel' && (
              <Button
                variant="primary"
                onClick={handleOpenAddClass}
                startIcon={<Plus size={16} weight="bold" aria-hidden="true" />}
              >
                Tambah Rombel
              </Button>
            )}
            {activeTab === 'siswa' && (
              <Button
                variant="primary"
                onClick={() => handleOpenAddPerson('SISWA')}
                startIcon={<Plus size={16} weight="bold" aria-hidden="true" />}
              >
                Tambah Siswa Baru
              </Button>
            )}
            {activeTab === 'guru_staf' && (
              <Button
                variant="primary"
                onClick={() => handleOpenAddPerson('GURU')}
                startIcon={<Plus size={16} weight="bold" aria-hidden="true" />}
              >
                Tambah Guru / Staf
              </Button>
            )}
          </>
        }
      />

      {/* Ringkasan Statistik Data Master (Lapisan 1 di atas --bg) */}
      <div className="stats-grid">
        <StatCard
          label="Pendidik & GTK"
          value={staff.length}
          loading={loading}
          category="guru"
          icon={<UsersThree size={24} weight="duotone" />}
          hint={`${staff.filter((p) => p.person_type === 'GURU').length} Guru · ${staff.filter((p) => p.person_type !== 'GURU').length} Staf & Kepsek`}
        />
        <StatCard
          label="Total Siswa"
          value={students.length}
          loading={loading}
          category="siswa"
          icon={<Student size={24} weight="duotone" />}
          hint={`${students.filter((s) => s.class_name).length} siswa masuk rombel`}
        />
        <StatCard
          label="Rombel Aktif"
          value={classes.length}
          loading={loading}
          category="rombel"
          icon={<GraduationCap size={24} weight="duotone" />}
          hint="Tingkat VII, VIII, IX"
        />
        <StatCard
          label="Barcode Terbit"
          value={barcodeCount}
          loading={loading}
          category="barcode"
          icon={<QrCode size={24} weight="duotone" />}
          hint="Kartu identitas digital aktif"
        />
        <StatCard
          label="Akun SSO"
          value={accounts.length}
          loading={loading}
          category="sso"
          icon={<IdentificationCard size={24} weight="duotone" />}
          hint="Akun pengguna terdaftar"
        />
      </div>

      {error && (
        <div className="alert alert-danger" role="alert">
          <Warning size={20} weight="duotone" className="shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Floating Toast Notifications */}
      <ToastContainer toasts={toasts} onRemove={removeToast} />

      {/* ──────────────────────────────────────────────────────── */}
      {/* TAB 1: ROMBONGAN BELAJAR */}
      {/* ──────────────────────────────────────────────────────── */}
      {activeTab === 'rombel' && (
        <div className="space-y-4">
          <Panel
            title="Daftar Rombel Resmi SMPN 1 Prambon"
            subtitle="Rombel di SSO memuat nama baku, tingkat, dan ruang. Anda dapat menambah, mengubah, dan menghapus rombel sewaktu-waktu."
            icon={<GraduationCap size={20} weight="duotone" />}
            badges={<Badge category="rombel">{filteredClasses.length} rombel ditemukan</Badge>}
          >
            <div className="toolbar justify-between">
              <div className="toolbar">
                <input
                  type="text"
                  placeholder="Cari nama rombel (mis. VII-A)..."
                  value={rombelSearch}
                  onChange={(e) => setRombelSearch(e.target.value)}
                  className="input"
                />
                <select
                  value={gradeFilter}
                  onChange={(e) => setGradeFilter(e.target.value)}
                  className="select"
                >
                  <option value="ALL">Semua Tingkat</option>
                  <option value="7">Tingkat 7 (Kelas VII)</option>
                  <option value="8">Tingkat 8 (Kelas VIII)</option>
                  <option value="9">Tingkat 9 (Kelas IX)</option>
                </select>
              </div>
              <span className="list-meta">
                {filteredClasses.length} rombel ditemukan
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
              {paginatedClasses.length === 0 ? (
                <div className="kv-panel items-center text-center py-8 col-span-full">
                  <span className="list-meta">
                    Tidak ada rombel yang sesuai dengan pencarian atau filter tingkat.
                  </span>
                </div>
              ) : (
                paginatedClasses.map((cls) => (
                  <Tile
                    key={cls.id || cls.class_code}
                    category="rombel"
                    interactive
                    className="flex flex-col justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="card-title m-0">{cls.class_code}</span>
                        <Badge category="rombel">
                          Tingkat {cls.grade_level || cls.class_code.split('-')[0]}
                        </Badge>
                      </div>
                      <p className="list-meta mt-2">{cls.room || 'Ruang Kelas'}</p>
                      <p className="hint mt-1">Status: Terdaftar di Database SSO</p>
                    </div>

                    <div className="actions justify-end">
                      <Button
                        variant="tone"
                        category="rombel"
                        size="sm"
                        onClick={() => handleOpenEditClass(cls)}
                        startIcon={<PencilSimple size={14} weight="bold" aria-hidden="true" />}
                      >
                        Edit
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => handleDeleteClass(cls)}
                        startIcon={<Trash size={14} weight="bold" aria-hidden="true" />}
                      >
                        Hapus
                      </Button>
                    </div>
                  </Tile>
                ))
              )}
            </div>

            {filteredClasses.length > rombelPageSize && (
              <div className="pt-2">
                <Pagination
                  currentPage={rombelPage}
                  totalItems={filteredClasses.length}
                  pageSize={rombelPageSize}
                  onPageChange={setRombelPage}
                  onPageSizeChange={(newSize) => {
                    setRombelPageSize(newSize);
                    setRombelPage(1);
                  }}
                  pageSizeOptions={[12, 24, 48]}
                  itemLabel="rombel"
                />
              </div>
            )}
          </Panel>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────── */}
      {/* TAB 2: DATA SISWA & KEANGGOTAAN ROMBEL */}
      {/* ──────────────────────────────────────────────────────── */}
      {activeTab === 'siswa' && (
        <div className="space-y-4">
          <Panel>
            <div className="toolbar justify-between">
              <div className="toolbar">
                <input
                  type="text"
                  placeholder="Cari nama atau NISN siswa..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="input"
                />
                <select
                  value={classFilter}
                  onChange={(e) => setClassFilter(e.target.value)}
                  className="select"
                >
                  <option value="ALL">Semua Rombel</option>
                  {studentClassFilterOptions.map((clsCode) => (
                    <option key={clsCode} value={clsCode}>
                      {clsCode}
                    </option>
                  ))}
                </select>
                <select
                  value={studentStatusFilter}
                  onChange={(e) => setStudentStatusFilter(e.target.value)}
                  className="select"
                >
                  <option value="ALL">Semua Status</option>
                  <option value="ACTIVE">Aktif</option>
                  <option value="GRADUATED">Lulus / Alumni</option>
                  <option value="TRANSFERRED_OUT">Mutasi Keluar</option>
                </select>
              </div>
              <div className="actions">
                <Badge category="siswa">
                  {filteredStudents.length} siswa ditemukan
                </Badge>
                {students.length > 0 && (
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={handleDeleteAllStudents}
                    disabled={isDeletingBulkStudent}
                    title="Hapus seluruh data siswa dari database"
                    startIcon={<Trash size={16} weight="bold" aria-hidden="true" />}
                  >
                    Hapus Semua Siswa
                  </Button>
                )}
              </div>
            </div>
          </Panel>

          {/* Bar Aksi Seleksi Massal Siswa */}
          {selectedStudentIds.length > 0 && (
            <div className="alert alert-danger items-center justify-between flex-wrap">
              <div className="actions">
                <Badge tone="danger">{selectedStudentIds.length}</Badge>
                <span>{selectedStudentIds.length} siswa dipilih</span>
                {selectedStudentIds.length < filteredStudents.length && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleSelectAllFilteredStudents}
                  >
                    Pilih semua {filteredStudents.length} siswa
                  </Button>
                )}
              </div>
              <div className="actions">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleClearStudentSelection}
                >
                  Batal Pilihan
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  onClick={handleDeleteSelectedStudents}
                  disabled={isDeletingBulkStudent}
                  startIcon={<Trash size={16} weight="bold" aria-hidden="true" />}
                >
                  Hapus Terpilih ({selectedStudentIds.length})
                </Button>
              </div>
            </div>
          )}

          <Panel
            title="Daftar Siswa & Keanggotaan Rombel"
            subtitle="Kelola identitas siswa, penempatan rombel, kredensial akun SSO, dan barcode token."
            icon={<Student size={20} weight="duotone" />}
            badges={<Badge category="siswa">{students.length} Siswa Terdaftar</Badge>}
          >
            <div className="table-wrap shadow-none border border-[var(--border)]">
              <table className="table">
                <thead>
                  <tr>
                    <th className="w-10 text-center">
                      <input
                        type="checkbox"
                        checked={
                          paginatedStudents.length > 0 &&
                          paginatedStudents.every((s) => selectedStudentIds.includes(s.id))
                        }
                        onChange={handleToggleSelectAllStudents}
                        className="cursor-pointer"
                        title="Pilih semua di halaman ini"
                      />
                    </th>
                    <th>Nama Siswa &amp; NISN</th>
                    <th>Rombel / Status</th>
                    <th>Email &amp; Kontak</th>
                    <th>Barcode Token</th>
                    <th className="text-center whitespace-nowrap">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedStudents.length === 0 ? (
                    <tr>
                      <td colSpan={6}>
                        <div className="kv-panel items-center text-center py-6">
                          <span className="list-meta">
                            Tidak ada data siswa yang cocok dengan filter atau pencarian.
                          </span>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    paginatedStudents.map((s) => (
                        <tr key={s.id} className="is-hover">
                          <td className="text-center">
                            <input
                              type="checkbox"
                              checked={selectedStudentIds.includes(s.id)}
                              onChange={() => handleToggleSelectStudent(s.id)}
                              className="cursor-pointer"
                            />
                          </td>
                          <td>
                            <div className="flex items-center gap-3">
                              <div className="service-icon font-semibold text-xs">
                                {s.full_name?.slice(0, 2).toUpperCase() || 'SW'}
                              </div>
                              <div>
                                <div className="list-title">{s.full_name}</div>
                                {s.nisn ? (
                                  <div className="list-meta">NISN: {s.nisn}</div>
                                ) : (
                                  <div className="hint">Tanpa NISN</div>
                                )}
                              </div>
                            </div>
                          </td>
                          <td>
                            {s.student_status === 'GRADUATED' ? (
                              <Badge category="aktif">
                                Lulus / Alumni{s.graduation_year ? ` (${s.graduation_year})` : ''}
                              </Badge>
                            ) : s.student_status === 'TRANSFERRED_OUT' ? (
                              <Badge tone="danger">Mutasi Keluar</Badge>
                            ) : (
                              <Badge category={s.class_name ? 'akademik' : 'perhatian'}>
                                {s.class_name || 'Belum ada rombel'}
                              </Badge>
                            )}
                          </td>
                          <td>
                            <div className="list-title">{s.email || '-'}</div>
                            <div className="list-meta">{s.phone || s.parent_phone || '-'}</div>
                          </td>
                          <td>
                            <span
                              className="block max-w-[180px] truncate font-mono text-xs text-[var(--text-muted)]"
                              title={s.barcode_token || '-'}
                            >
                              {s.barcode_token || '-'}
                            </span>
                          </td>
                          <td className="text-center">
                            <div className="inline-flex items-center justify-center gap-2 whitespace-nowrap">
                              <Button
                                variant="secondary"
                                size="sm"
                                className="whitespace-nowrap"
                                onClick={() => handleOpenDetailStaff(s)}
                                startIcon={<Eye size={16} weight="duotone" aria-hidden="true" />}
                              >
                                Lihat Detail
                              </Button>
                              <Button
                                variant="danger"
                                size="sm"
                                className="whitespace-nowrap"
                                onClick={() => handleDeletePerson(s.id, s.full_name)}
                                title={`Hapus ${s.full_name}`}
                                startIcon={<Trash size={16} weight="bold" aria-hidden="true" />}
                              >
                                Hapus
                              </Button>
                            </div>
                          </td>
                        </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <Pagination
              currentPage={studentPage}
              totalItems={filteredStudents.length}
              pageSize={studentPageSize}
              onPageChange={setStudentPage}
              onPageSizeChange={(newSize) => {
                setStudentPageSize(newSize);
                setStudentPage(1);
              }}
              pageSizeOptions={[10, 25, 50, 100]}
              itemLabel="siswa"
            />
          </Panel>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────── */}
      {/* TAB 3: GURU & TENAGA KEPENDIDIKAN (Dengan Email & No. HP) */}
      {/* ──────────────────────────────────────────────────────── */}
      {activeTab === 'guru_staf' && (
        <div className="space-y-4">
          <Panel>
            <div className="toolbar justify-between">
              <div className="toolbar">
                <input
                  type="text"
                  placeholder="Cari nama, NIP, atau email..."
                  value={staffSearch}
                  onChange={(e) => setStaffSearch(e.target.value)}
                  className="input"
                />
                <select
                  value={staffTypeFilter}
                  onChange={(e) => setStaffTypeFilter(e.target.value)}
                  className="select"
                >
                  <option value="ALL">Semua Jenis Identitas</option>
                  <option value="GURU">Guru (Tenaga Pendidik)</option>
                  <option value="TENAGA_KEPENDIDIKAN">Tenaga Kependidikan (TU/Staf)</option>
                  <option value="KEPALA_SEKOLAH">Kepala Sekolah</option>
                </select>
              </div>

              <div className="actions">
                <Badge category="guru">
                  {filteredStaff.length} orang ditemukan
                </Badge>
                {staff.length > 0 && (
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={handleDeleteAllStaff}
                    disabled={isDeletingBulkStaff}
                    title="Hapus seluruh data Guru & Tenaga Kependidikan dari database"
                    startIcon={<Trash size={16} weight="bold" aria-hidden="true" />}
                  >
                    Hapus Semua Guru
                  </Button>
                )}
              </div>
            </div>
          </Panel>

          {/* Bar Aksi Seleksi Massal Guru & Staf */}
          {selectedStaffIds.length > 0 && (
            <div className="alert alert-danger items-center justify-between flex-wrap">
              <div className="actions">
                <Badge tone="danger">{selectedStaffIds.length}</Badge>
                <span>{selectedStaffIds.length} guru &amp; staf dipilih</span>
                {selectedStaffIds.length < filteredStaff.length && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleSelectAllFilteredStaff}
                  >
                    Pilih semua {filteredStaff.length} orang
                  </Button>
                )}
              </div>
              <div className="actions">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleClearStaffSelection}
                >
                  Batal Pilihan
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  onClick={handleDeleteSelectedStaff}
                  disabled={isDeletingBulkStaff}
                  startIcon={<Trash size={16} weight="bold" aria-hidden="true" />}
                >
                  Hapus Terpilih ({selectedStaffIds.length})
                </Button>
              </div>
            </div>
          )}

          <Panel
            title="Daftar Guru & Tenaga Kependidikan"
            subtitle="Kelola identitas pendidik, staf TU, kepala sekolah, serta detail akun SSO."
            icon={<UsersThree size={20} weight="duotone" />}
            badges={<Badge category="guru">{staff.length} GTK Terdata</Badge>}
          >
            <div className="table-wrap shadow-none border border-[var(--border)]">
              <table className="table">
                <thead>
                  <tr>
                    <th className="w-10 text-center">
                      <input
                        type="checkbox"
                        checked={
                          paginatedStaff.length > 0 &&
                          paginatedStaff.every((p) => selectedStaffIds.includes(p.id))
                        }
                        onChange={handleToggleSelectAllStaff}
                        className="cursor-pointer"
                        title="Pilih semua di halaman ini"
                      />
                    </th>
                    <th>Nama Pendidik &amp; NIP</th>
                    <th>Jenis Identitas</th>
                    <th>Email &amp; Kontak</th>
                    <th>Barcode Token</th>
                    <th className="text-center whitespace-nowrap">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedStaff.length === 0 ? (
                    <tr>
                      <td colSpan={6}>
                        <div className="kv-panel items-center text-center py-6">
                          <span className="list-meta">
                            Tidak ada pendidik atau staf yang sesuai dengan filter atau pencarian.
                          </span>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    paginatedStaff.map((p) => {
                      const isSelected = selectedStaffIds.includes(p.id);
                      return (
                        <tr key={p.id} className="is-hover">
                          <td className="text-center">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => handleToggleSelectStaff(p.id)}
                              className="cursor-pointer"
                            />
                          </td>
                          <td>
                            <div className="flex items-center gap-3">
                              <div className="service-icon font-semibold text-xs">
                                {p.full_name?.slice(0, 2).toUpperCase() || 'GT'}
                              </div>
                              <div>
                                <div className="list-title">{p.full_name}</div>
                                {p.nip ? (
                                  <div className="list-meta">NIP: {p.nip}</div>
                                ) : (
                                  <div className="hint">Tanpa NIP (Akun Nama)</div>
                                )}
                              </div>
                            </div>
                          </td>
                          <td>
                            <Badge category="guru">
                              {p.person_type}
                            </Badge>
                          </td>
                          <td>
                            <div className="list-title">{p.email || '-'}</div>
                            <div className="list-meta">{p.phone || '-'}</div>
                          </td>
                          <td>
                            <span
                              className="block max-w-[180px] truncate font-mono text-xs text-[var(--text-muted)]"
                              title={p.barcode_token || '-'}
                            >
                              {p.barcode_token || '-'}
                            </span>
                          </td>
                          <td className="text-center">
                            <div className="inline-flex items-center justify-center gap-2 whitespace-nowrap">
                              <Button
                                variant="secondary"
                                size="sm"
                                className="whitespace-nowrap"
                                onClick={() => handleOpenDetailStaff(p)}
                                startIcon={<Eye size={16} weight="duotone" aria-hidden="true" />}
                              >
                                Lihat Detail
                              </Button>
                              <Button
                                variant="danger"
                                size="sm"
                                className="whitespace-nowrap"
                                onClick={() => handleDeletePerson(p.id, p.full_name)}
                                title={`Hapus ${p.full_name}`}
                                startIcon={<Trash size={16} weight="bold" aria-hidden="true" />}
                              >
                                Hapus
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <Pagination
              currentPage={staffPage}
              totalItems={filteredStaff.length}
              pageSize={staffPageSize}
              onPageChange={setStaffPage}
              onPageSizeChange={(newSize) => {
                setStaffPageSize(newSize);
                setStaffPage(1);
              }}
              pageSizeOptions={[10, 25, 50, 100]}
              itemLabel="pendidik & staf"
            />
          </Panel>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────── */}
      {/* TAB 4: TAHUN AJARAN & SEMESTER */}
      {/* ──────────────────────────────────────────────────────── */}
      {activeTab === 'semester' && (() => {
        const activePeriodStatus = getPeriodDateStatus({
          ...academicPeriod,
          status: academicPeriod.status || 'AKTIF',
        });
        const isPeriodClosed = String(academicPeriod.status || '').toUpperCase() === 'DITUTUP';
        return (
        <div className="space-y-4">
          {/* Panel Utama: Periode Aktif Berjalan */}
          <Panel
            title={`Tahun Ajaran ${academicPeriod.year}`}
            subtitle={`Semester ${academicPeriod.semester === 'GENAP' ? 'Genap (Semester II)' : 'Ganjil (Semester I)'}`}
            icon={<CalendarCheck size={20} weight="duotone" />}
            badges={
              <Badge tone={activePeriodStatus.tone}>
                {activePeriodStatus.label}
              </Badge>
            }
            action={
              <div className="actions">
                {!isPeriodClosed && (
                  <Button
                    variant="secondary"
                    onClick={() => setIsClosePeriodModalOpen(true)}
                  >
                    Akhiri Periode
                  </Button>
                )}
                <Button
                  variant="primary"
                  onClick={handleOpenEditPeriod}
                  startIcon={<PencilSimple size={16} weight="bold" aria-hidden="true" />}
                >
                  {isPeriodClosed ? 'Aktifkan / Ganti Periode' : 'Ganti Semester / Periode Aktif'}
                </Button>
              </div>
            }
          >
            {activePeriodStatus.kind === 'EXPIRED' && (
              <div className="alert alert-warning mb-4">
                <Warning size={20} weight="duotone" className="shrink-0" aria-hidden="true" />
                <span>
                  Rentang tanggal akhir periode ini ({academicPeriod.endDate}) telah melewati tanggal hari ini. Anda dapat menyelesaikan pengisian data atau klik{' '}
                  <strong>Akhiri Periode</strong> untuk mengarsipkan dan membuka semester berikutnya.
                </span>
              </div>
            )}
            {activePeriodStatus.kind === 'CLOSED' && (
              <div className="alert alert-info mb-4">
                <WarningCircle size={20} weight="duotone" className="shrink-0" aria-hidden="true" />
                <span>
                  Periode akademik ini berstatus <strong>Ditutup / Berakhir</strong>. Klik <strong>Aktifkan / Ganti Periode</strong> untuk memulai tahun ajaran atau semester baru.
                </span>
              </div>
            )}
            {/* Parameter & Ketentuan Standar (Layer 2 Tile di dalam Panel) */}
            <div className="stats-grid">
              <Tile category="aktif" className="flex flex-col justify-between gap-2">
                <div className="stat-card__head">
                  <span className="stat-label">Standar KKM Sekolah</span>
                  <span className="tile__icon" aria-hidden="true">
                    <CheckCircle size={24} weight="duotone" />
                  </span>
                </div>
                <div className="actions">
                  <span className="stat-value text-[var(--tone)]">{academicPeriod.kkm}</span>
                  <Badge category="aktif">Skala 0 - 100</Badge>
                </div>
                <span className="hint m-0">Acuan ketuntasan minimal e-Rapor</span>
              </Tile>

              <Tile category="rapor" className="flex flex-col justify-between gap-2">
                <div className="stat-card__head">
                  <span className="stat-label">Rentang Waktu Semester</span>
                  <span className="tile__icon" aria-hidden="true">
                    <CalendarBlank size={24} weight="duotone" />
                  </span>
                </div>
                <span className="stat-value text-xl text-[var(--tone)]">
                  {academicPeriod.startDate || '-'} s/d {academicPeriod.endDate || '-'}
                </span>
                <span className="hint m-0">Kalender pendidikan resmi</span>
              </Tile>

              <Tile category="akademik" className="flex flex-col justify-between gap-2">
                <div className="stat-card__head">
                  <span className="stat-label">Status Integrasi Modul</span>
                  <span className="tile__icon" aria-hidden="true">
                    <ArrowsClockwise size={24} weight="duotone" />
                  </span>
                </div>
                <div>
                  <Badge category="aktif">Tersinkronisasi Penuh</Badge>
                </div>
                <span className="hint m-0">e-Rapor &amp; Perpustakaan Digital</span>
              </Tile>
            </div>
          </Panel>

          {/* Panel Referensi: Skala Predikat Kurikulum Merdeka */}
          <Panel
            title="Skala Predikat Penilaian Rapor (SMPN 1 Prambon)"
            subtitle="Rumusan interval predikat otomatis yang diterapkan pada nilai akhir e-Rapor:"
            icon={<ChartBar size={20} weight="duotone" />}
          >
            <div className="stats-grid">
              <Tile tone="success" className="flex flex-col justify-between gap-2">
                <div className="stat-card__head">
                  <Badge tone="success">Predikat A</Badge>
                  <span className="tile__icon" aria-hidden="true">
                    <Medal size={24} weight="duotone" />
                  </span>
                </div>
                <span className="stat-value text-[var(--tone)]">88 – 100</span>
                <span className="hint m-0">Sangat Baik</span>
              </Tile>
              <Tile tone="info" className="flex flex-col justify-between gap-2">
                <div className="stat-card__head">
                  <Badge tone="info">Predikat B</Badge>
                  <span className="tile__icon" aria-hidden="true">
                    <ThumbsUp size={24} weight="duotone" />
                  </span>
                </div>
                <span className="stat-value text-[var(--tone)]">76 – 87</span>
                <span className="hint m-0">Baik (Tuntas)</span>
              </Tile>
              <Tile tone="warning" className="flex flex-col justify-between gap-2">
                <div className="stat-card__head">
                  <Badge tone="warning">Predikat C</Badge>
                  <span className="tile__icon" aria-hidden="true">
                    <WarningCircle size={24} weight="duotone" />
                  </span>
                </div>
                <span className="stat-value text-[var(--tone)]">65 – 75</span>
                <span className="hint m-0">Cukup (Ambang Batas)</span>
              </Tile>
              <Tile tone="danger" className="flex flex-col justify-between gap-2">
                <div className="stat-card__head">
                  <Badge tone="danger">Predikat D</Badge>
                  <span className="tile__icon" aria-hidden="true">
                    <Warning size={24} weight="duotone" />
                  </span>
                </div>
                <span className="stat-value text-[var(--tone)]">&lt; 65</span>
                <span className="hint m-0">Perlu Bimbingan</span>
              </Tile>
            </div>
          </Panel>

          {/* Tabel Riwayat & Arsip Periode Akademik */}
          <Panel
            title="Riwayat Periode Akademik"
            subtitle="Daftar semester aktif dan arsip semester sebelumnya"
            icon={<ClockCounterClockwise size={20} weight="duotone" />}
          >
            <div className="table-wrap shadow-none border border-[var(--border)]">
              <table className="table">
                <thead>
                  <tr>
                    <th>Tahun Ajaran</th>
                    <th>Semester</th>
                    <th>Rentang Tanggal</th>
                    <th>Status</th>
                    <th className="text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {periodHistory.length === 0 ? (
                    <tr>
                      <td colSpan={5}>
                        <div className="kv-panel items-center text-center py-6">
                          <span className="list-meta">
                            Belum ada riwayat periode akademik yang tersimpan.
                          </span>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    periodHistory.map((item) => {
                      const isCurrent = item.status === 'AKTIF';
                      const periodStatus = getPeriodDateStatus(item);
                      return (
                        <tr key={item.id} className="is-hover">
                          <td>
                            <span className="list-title">{item.year}</span>
                          </td>
                          <td>
                            {item.semester === 'GENAP' ? 'Genap (Semester 2)' : 'Ganjil (Semester 1)'}
                          </td>
                          <td>
                            {item.startDate ? `${item.startDate} — ${item.endDate}` : '-'}
                          </td>
                          <td>
                            <Badge tone={periodStatus.tone}>
                              {periodStatus.label}
                            </Badge>
                          </td>
                          <td className="text-right">
                            {isCurrent ? (
                              <div className="inline-flex items-center justify-end gap-2">
                                <Badge tone={periodStatus.kind === 'EXPIRED' ? 'warning' : 'success'}>
                                  {periodStatus.kind === 'EXPIRED' ? 'Lewat Batas Tanggal' : 'Sedang Digunakan'}
                                </Badge>
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => setIsClosePeriodModalOpen(true)}
                                >
                                  Akhiri
                                </Button>
                              </div>
                            ) : (
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => handleQuickActivatePeriod(item)}
                              >
                                Jadikan Aktif
                              </Button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>
        );
      })()}

      {/* ──────────────────────────────────────────────────────── */}
      {/* MODAL TAMBAH / EDIT ROMBEL */}
      {/* ──────────────────────────────────────────────────────── */}
      {isClassModalOpen && (
        <div className="modal-overlay">
          <div className="modal modal-sm">
            <div className="modal-head">
              <div>
                <div>
                  {editingClassId ? 'Edit Rombongan Belajar' : 'Tambah Rombongan Belajar (Rombel)'}
                </div>
                <p className="modal-subtitle">Format baku contoh: VII-A, VIII-B, IX-C.</p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setIsClassModalOpen(false)}
                className="btn-icon"
                aria-label="Tutup modal"
              >
                <X size={16} weight="bold" aria-hidden="true" />
              </Button>
            </div>

            <form onSubmit={handleSaveClass} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="modal-body">
                <div className="field">
                  <label className="label required">Nama Rombel</label>
                  <input
                    type="text"
                    required
                    placeholder="cth: VII-A"
                    value={classForm.class_code}
                    onChange={(e) => setClassForm({ ...classForm, class_code: e.target.value })}
                    className="input"
                  />
                </div>

                <div className="field">
                  <label className="label">Tingkat Kelas</label>
                  <select
                    value={classForm.grade_level}
                    onChange={(e) => setClassForm({ ...classForm, grade_level: e.target.value })}
                    className="select"
                  >
                    <option value="7">Tingkat 7 (Kelas VII)</option>
                    <option value="8">Tingkat 8 (Kelas VIII)</option>
                    <option value="9">Tingkat 9 (Kelas IX)</option>
                  </select>
                </div>

                <div className="field">
                  <label className="label">Ruang Kelas</label>
                  <input
                    type="text"
                    placeholder="cth: Ruang 101"
                    value={classForm.room}
                    onChange={(e) => setClassForm({ ...classForm, room: e.target.value })}
                    className="input"
                  />
                </div>
              </div>

              <div className="modal-foot">
                <Button
                  variant="secondary"
                  onClick={() => setIsClassModalOpen(false)}
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                >
                  Simpan Rombel
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────── */}
      {/* MODAL TAMBAH / EDIT CIVITAS (SISWA / GURU / STAF) */}
      {/* ──────────────────────────────────────────────────────── */}
      {isPersonModalOpen && (
        <div className="modal-overlay">
          <div className="modal">
            <div className="modal-head">
              <div>
                <div>
                  {editingPersonId ? 'Edit Data' : 'Tambah'}{' '}
                  {personForm.person_type === 'SISWA' ? 'Siswa' : 'Guru / Staf'}
                </div>
                <p className="modal-subtitle">
                  Akun login SSO dan barcode akan disinkronkan secara otomatis.
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setIsPersonModalOpen(false)}
                className="btn-icon"
                aria-label="Tutup modal"
              >
                <X size={16} weight="bold" aria-hidden="true" />
              </Button>
            </div>

            <form onSubmit={handleSavePerson} autoComplete="off" className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="modal-body">
                <div className="field">
                  <label className="label required">Nama Lengkap</label>
                  <input
                    type="text"
                    name="staff_full_name"
                    autoComplete="off"
                    required
                    placeholder="Nama lengkap"
                    value={personForm.full_name}
                    onChange={(e) => setPersonForm({ ...personForm, full_name: sanitizePersonName(e.target.value) })}
                    className="input"
                  />
                </div>

                {personForm.person_type === 'SISWA' ? (
                  <>
                    <div className="field">
                      <label className="label required">NISN</label>
                      <input
                        type="text"
                        required
                        placeholder="Nomor Induk Siswa Nasional"
                        value={personForm.nisn}
                        onChange={(e) => setPersonForm({ ...personForm, nisn: e.target.value })}
                        className="input"
                      />
                    </div>

                    <div className="field">
                      <label className="label">Rombongan Belajar</label>
                      <select
                        value={personForm.class_name}
                        onChange={(e) => setPersonForm({ ...personForm, class_name: e.target.value })}
                        className="select"
                      >
                        <option value="">Pilih Rombel...</option>
                        {classes.map((c) => (
                          <option key={c.id || c.class_code} value={c.class_code}>
                            {c.class_code}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="field">
                      <label className="label">No. WhatsApp Orang Tua (untuk Laporan Kehadiran)</label>
                      <input
                        type="tel"
                        placeholder="081234567890"
                        value={personForm.parent_phone || ''}
                        onChange={(e) => setPersonForm({ ...personForm, parent_phone: e.target.value, phone: e.target.value })}
                        className="input"
                      />
                    </div>

                    <div className="field">
                      <label className="label">Nama Orang Tua / Wali (Opsional)</label>
                      <input
                        type="text"
                        placeholder="Nama orang tua / wali murid"
                        value={personForm.parent_name || ''}
                        onChange={(e) => setPersonForm({ ...personForm, parent_name: sanitizePersonName(e.target.value) })}
                        className="input"
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <div className="field">
                      <div className="flex items-center justify-between gap-2">
                        <label className="label">NIP (Opsional)</label>
                        <span className="hint">Boleh dikosongkan jika belum ada NIP</span>
                      </div>
                      <input
                        type="text"
                        name="staff_nip"
                        autoComplete="off"
                        placeholder="Nomor Induk Pegawai (bisa dikosongkan)"
                        value={personForm.nip}
                        onChange={(e) => setPersonForm({ ...personForm, nip: e.target.value })}
                        className="input"
                      />
                      <span className="hint">
                        Bila NIP kosong, username akun login SSO otomatis dibuat dari nama guru ({generateUsernameFromName(personForm.full_name || 'nama_guru')}).
                      </span>
                    </div>

                    <div className="field">
                      <label className="label">Jenis Identitas</label>
                      <select
                        value={personForm.person_type}
                        onChange={(e) => setPersonForm({ ...personForm, person_type: e.target.value })}
                        className="select"
                      >
                        <option value="GURU">Guru (Tenaga Pendidik)</option>
                        <option value="TENAGA_KEPENDIDIKAN">Tenaga Kependidikan (TU/Staff)</option>
                        <option value="KEPALA_SEKOLAH">Kepala Sekolah</option>
                      </select>
                    </div>

                    <div className="field">
                      <label className="label required">Alamat Email</label>
                      <input
                        type="email"
                        name="staff_email"
                        autoComplete="off"
                        required
                        placeholder="nama@spenspra.sch.id / email guru"
                        value={personForm.email}
                        onChange={(e) => setPersonForm({ ...personForm, email: e.target.value })}
                        className="input"
                      />
                      <span className="hint">Digunakan untuk mengirimkan informasi akun dan reset password.</span>
                    </div>

                    <div className="field">
                      <label className="label">Nomor WhatsApp / HP</label>
                      <input
                        type="tel"
                        name="staff_phone"
                        autoComplete="off"
                        placeholder="08123456789"
                        value={personForm.phone}
                        onChange={(e) => setPersonForm({ ...personForm, phone: e.target.value })}
                        className="input"
                      />
                    </div>

                    <div className="field">
                      <div className="flex items-center justify-between gap-2">
                        <label className="label">Kata Sandi Akun SSO</label>
                        <span className="hint">Password login guru</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type={showPersonPassword ? 'text' : 'password'}
                          name="staff_new_password"
                          autoComplete="new-password"
                          placeholder={editingPersonId ? 'Biarkan atau ubah sandi' : 'Default: NIP / Username'}
                          value={personForm.password || ''}
                          onChange={(e) => setPersonForm({ ...personForm, password: e.target.value })}
                          className="input"
                        />
                        <Button
                          variant="secondary"
                          onClick={() => setShowPersonPassword(!showPersonPassword)}
                          className="btn-icon shrink-0"
                          aria-label={showPersonPassword ? 'Sembunyikan Sandi' : 'Lihat Sandi'}
                          title={showPersonPassword ? 'Sembunyikan Sandi' : 'Lihat Sandi'}
                        >
                          <PasswordVisibilityIcon visible={showPersonPassword} />
                        </Button>
                      </div>
                      <span className="hint">
                        Admin dapat menentukan sandi langsung di sini. Jika dikosongkan, sandi default adalah NIP atau Username.
                      </span>
                    </div>
                  </>
                )}
              </div>

              <div className="modal-foot">
                <Button
                  variant="secondary"
                  onClick={() => setIsPersonModalOpen(false)}
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                >
                  Simpan &amp; Sinkronkan
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────── */}
      {/* MODAL PENGIRIMAN KREDENSIAL GURU */}
      {/* ──────────────────────────────────────────────────────── */}
      {credentialModal && (
        <div className="modal-overlay">
          <div className="modal">
            <div className="modal-head">
              <div>
                <div>Kirim Akses Akun SSO</div>
                <p className="modal-subtitle">
                  Kirimkan detail login (Username &amp; Password) kepada {credentialModal.fullName}.
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setCredentialModal(null)}
                className="btn-icon"
                aria-label="Tutup modal"
              >
                <X size={16} weight="bold" aria-hidden="true" />
              </Button>
            </div>

            <div className="modal-body">
              <div className="kv-panel">
                <div className="kv-row">
                  <span className="list-meta">Nama Pengguna:</span>
                  <span className="list-title text-right">{credentialModal.fullName}</span>
                </div>
                <div className="kv-row">
                  <span className="list-meta">Username SSO:</span>
                  <span className="list-title">{credentialModal.username}</span>
                </div>
                <div className="kv-row">
                  <span className="list-meta">Password Default:</span>
                  <span className="list-title">{credentialModal.defaultPassword}</span>
                </div>
                <div className="kv-row">
                  <span className="list-meta">Email Tujuan:</span>
                  <span className="list-title text-right">{credentialModal.email || 'Belum diisi'}</span>
                </div>
                <div className="kv-row">
                  <span className="list-meta">No. WhatsApp:</span>
                  <span className="list-title">{credentialModal.phone || 'Belum diisi'}</span>
                </div>
              </div>

              <div className="space-y-2">
                <p className="label">Pilih Metode Pengiriman:</p>

                <div className="grid gap-2 sm:grid-cols-2">
                  {/* 1. Kirim Email Langsung via SMTP Backend */}
                  <Tile
                    category="akademik"
                    disabled={sendingEmail || !credentialModal.email}
                    onClick={handleSendEmailDirect}
                    className="flex flex-col items-start gap-1.5 p-3.5 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <span className="flex items-center gap-2 list-title">
                      <PaperPlaneTilt size={18} weight="duotone" className="text-[var(--tone)] shrink-0" aria-hidden="true" />
                      <span>{sendingEmail ? 'Sedang Mengirim...' : 'Kirim Email Otomatis'}</span>
                    </span>
                    <span className="list-meta">Kirim notifikasi akun via server email</span>
                  </Tile>

                  {/* 2. Buka Mail Client (Mailto) */}
                  {/* Dynamic Portal Login URL */}
                  {(() => {
                    const portalUrl = typeof window !== 'undefined' ? `${window.location.origin}/login` : 'https://sso.spenspra.com/login';
                    return (
                      <>
                        <Tile
                          category="data"
                          href={`mailto:${credentialModal.email}?subject=Kredensial%20Akun%20SSO%20SMPN%201%20Prambon&body=Yth.%20${encodeURIComponent(
                            credentialModal.fullName
                          )},%0A%0ABerikut%20adalah%20informasi%20akses%20akun%20SSO%20SMPN%201%20Prambon%20Anda:%0A- Username:%20${encodeURIComponent(
                            credentialModal.username
                          )}%0A- Password:%20${encodeURIComponent(
                            credentialModal.defaultPassword
                          )}%0A- Tautan:%20${encodeURIComponent(portalUrl)}%0A%0ASilakan%20login%20dan%20segera%20ganti%20password%20Anda.`}
                          className="flex flex-col items-start gap-1.5 p-3.5"
                        >
                          <span className="flex items-center gap-2 list-title">
                            <EnvelopeSimple size={18} weight="duotone" className="text-[var(--tone)] shrink-0" aria-hidden="true" />
                            <span>Buka Email Client</span>
                          </span>
                          <span className="list-meta">Buka via Outlook / Gmail langsung</span>
                        </Tile>

                        {/* 3. Kirim via WhatsApp */}
                        <Tile
                          category="layanan"
                          href={`https://wa.me/${(credentialModal.phone || '').replace(/[^0-9]/g, '')}?text=Halo%20${encodeURIComponent(
                            credentialModal.fullName
                          )},%20berikut%20adalah%20akun%20SSO%20SMPN%201%20Prambon%20Anda:%0AUsername:%20${encodeURIComponent(
                            credentialModal.username
                          )}%0APassword:%20${encodeURIComponent(
                            credentialModal.defaultPassword
                          )}%0APortal:%20${encodeURIComponent(portalUrl)}`}
                          external
                          className="flex flex-col items-start gap-1.5 p-3.5"
                        >
                          <span className="flex items-center gap-2 list-title">
                            <WhatsappLogo size={18} weight="duotone" className="text-[var(--tone)] shrink-0" aria-hidden="true" />
                            <span>Kirim via WhatsApp</span>
                          </span>
                          <span className="list-meta">Kirimkan format teks via WhatsApp Web</span>
                        </Tile>

                        {/* 4. Salin Teks Kredensial */}
                        <Tile
                          category="akademik"
                          onClick={() => {
                            const text = `Akun SSO SMPN 1 Prambon:\nNama: ${credentialModal.fullName}\nUsername: ${credentialModal.username}\nPassword: ${credentialModal.defaultPassword}\nPortal: ${portalUrl}`;
                            navigator.clipboard.writeText(text);
                            setNotice('Kredensial berhasil disalin ke clipboard!');
                          }}
                          className="flex flex-col items-start gap-1.5 p-3.5"
                        >
                          <span className="flex items-center gap-2 list-title">
                            <Copy size={18} weight="duotone" className="text-[var(--tone)] shrink-0" aria-hidden="true" />
                            <span>Salin Teks</span>
                          </span>
                          <span className="list-meta">Salin informasi akun ke clipboard</span>
                        </Tile>
                      </>
                    );
                  })()}
                </div>
              </div>
            </div>

            <div className="modal-foot">
              <Button
                variant="secondary"
                onClick={() => setCredentialModal(null)}
              >
                Tutup
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────── */}
      {/* MODAL UBAH PERIODE AKADEMIK (TAHUN AJARAN & SEMESTER) */}
      {/* ──────────────────────────────────────────────────────── */}
      {isPeriodModalOpen && (
        <div className="modal-overlay">
          <div className="modal">
            <div className="modal-head">
              <div>
                <div>Ubah Periode Akademik Aktif</div>
                <p className="modal-subtitle">
                  Tentukan tahun ajaran dan semester aktif untuk e-Rapor dan sistem sekolah.
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setIsPeriodModalOpen(false)}
                className="btn-icon"
                aria-label="Tutup modal"
              >
                <X size={16} weight="bold" aria-hidden="true" />
              </Button>
            </div>

            <form onSubmit={handleSaveAcademicPeriod} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="modal-body">
                <div className="field">
                  <div className="flex items-center justify-between gap-2">
                    <label className="label required">Tahun Ajaran</label>
                    <span className="hint">Dapat diketik manual</span>
                  </div>
                  <input
                    type="text"
                    required
                    placeholder={`Contoh: ${computeCurrentAcademicPeriod().year}`}
                    value={periodForm.year}
                    onChange={(e) => setPeriodForm({ ...periodForm, year: e.target.value })}
                    className="input"
                  />
                  {/* Saran Cepat Tahun Ajaran */}
                  <div className="actions mt-1">
                    <span className="hint">Saran Cepat:</span>
                    {getAcademicYearOptions(periodForm.year).map((yr) => (
                      <button
                        key={yr}
                        type="button"
                        onClick={() => {
                          const rng = getDefaultDateRangeForPeriod(yr, periodForm.semester);
                          setPeriodForm({ ...periodForm, year: yr, ...rng });
                        }}
                        className={`tab ${periodForm.year === yr ? 'is-active' : ''}`}
                      >
                        {yr}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="field">
                  <label className="label required">Semester Aktif</label>
                  <div className="grid grid-cols-2 gap-2">
                    <Tile
                      category={periodForm.semester === 'GANJIL' ? 'akademik' : 'data'}
                      onClick={() => {
                        const rng = getDefaultDateRangeForPeriod(periodForm.year, 'GANJIL');
                        setPeriodForm({ ...periodForm, semester: 'GANJIL', ...rng });
                      }}
                      className={`flex items-center justify-between gap-2 p-3.5 ${
                        periodForm.semester === 'GANJIL' ? 'ring-2 ring-[var(--primary)]' : ''
                      }`}
                    >
                      <span className="list-title">Semester Ganjil (1)</span>
                      {periodForm.semester === 'GANJIL' && (
                        <Badge category="akademik">Aktif</Badge>
                      )}
                    </Tile>
                    <Tile
                      category={periodForm.semester === 'GENAP' ? 'akademik' : 'data'}
                      onClick={() => {
                        const rng = getDefaultDateRangeForPeriod(periodForm.year, 'GENAP');
                        setPeriodForm({ ...periodForm, semester: 'GENAP', ...rng });
                      }}
                      className={`flex items-center justify-between gap-2 p-3.5 ${
                        periodForm.semester === 'GENAP' ? 'ring-2 ring-[var(--primary)]' : ''
                      }`}
                    >
                      <span className="list-title">Semester Genap (2)</span>
                      {periodForm.semester === 'GENAP' && (
                        <Badge category="akademik">Aktif</Badge>
                      )}
                    </Tile>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="field">
                    <label className="label">Tanggal Mulai</label>
                    <input
                      type="date"
                      value={periodForm.startDate}
                      onChange={(e) => setPeriodForm({ ...periodForm, startDate: e.target.value })}
                      className="input"
                    />
                  </div>
                  <div className="field">
                    <label className="label">Tanggal Selesai</label>
                    <input
                      type="date"
                      value={periodForm.endDate}
                      onChange={(e) => setPeriodForm({ ...periodForm, endDate: e.target.value })}
                      className="input"
                    />
                  </div>
                </div>

                <div className="field">
                  <label className="label required">Standar KKM Sekolah (Ketuntasan Minimal)</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min="50"
                      max="100"
                      required
                      value={periodForm.kkm}
                      onChange={(e) => setPeriodForm({ ...periodForm, kkm: e.target.value })}
                      className="input"
                    />
                    <span className="hint whitespace-nowrap">/ 100</span>
                  </div>
                  <span className="hint">
                    Standar KKM ini otomatis menjadi acuan standar kelulusan &amp; ambang remedial di seluruh dashboard dan e-Rapor.
                  </span>
                </div>

                <div className="alert alert-warning">
                  <Warning size={20} weight="duotone" className="shrink-0" aria-hidden="true" />
                  <div>
                    <div className="list-title">Perhatian Pengubahan Periode:</div>
                    <div className="list-meta">Mengubah periode aktif akan memperbarui acuan nilai dan absensi pada seluruh portal aplikasi (e-Rapor &amp; Perpustakaan).</div>
                  </div>
                </div>
              </div>

              <div className="modal-foot">
                <Button
                  variant="secondary"
                  onClick={() => setIsPeriodModalOpen(false)}
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                >
                  Terapkan &amp; Simpan
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────── */}
      {/* MODAL KONFIRMASI AKHIRI PERIODE / TAHUN AJARAN */}
      {/* ──────────────────────────────────────────────────────── */}
      {isClosePeriodModalOpen && (() => {
        const nextInfo = getNextPeriodInfo(academicPeriod);
        return (
          <div className="modal-overlay">
            <div className="modal modal-md">
              <div className="modal-head">
                <div>
                  <div>Akhiri Periode Akademik Saat Ini</div>
                  <p className="modal-subtitle">
                    T.A {academicPeriod.year} · Semester {academicPeriod.semester === 'GENAP' ? 'Genap (II)' : 'Ganjil (I)'} ({academicPeriod.startDate} — {academicPeriod.endDate})
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setIsClosePeriodModalOpen(false)}
                  className="btn-icon"
                  aria-label="Tutup modal"
                >
                  <X size={16} weight="bold" aria-hidden="true" />
                </Button>
              </div>

              <div className="modal-body space-y-4">
                <div className="alert alert-warning">
                  <Warning size={20} weight="duotone" className="shrink-0" aria-hidden="true" />
                  <div>
                    <div className="list-title">Pilih tindakan pengakhiran tahun ajaran / semester:</div>
                    <div className="list-meta">
                      Anda dapat langsung membuka semester berikutnya ({nextInfo.year} · Semester {nextInfo.semester === 'GENAP' ? 'Genap' : 'Ganjil'}, {nextInfo.startDate} s/d {nextInfo.endDate}) atau hanya menutup &amp; mengarsipkan periode saat ini.
                    </div>
                  </div>
                </div>
              </div>

              <div className="modal-foot flex-wrap gap-2">
                <Button
                  variant="secondary"
                  onClick={() => setIsClosePeriodModalOpen(false)}
                  disabled={closingPeriod}
                >
                  Batal
                </Button>
                <Button
                  variant="secondary"
                  onClick={handleClosePeriodOnly}
                  loading={closingPeriod}
                  disabled={closingPeriod}
                >
                  Tutup &amp; Arsipkan Saja
                </Button>
                <Button
                  variant="primary"
                  onClick={handleCloseAndAdvancePeriod}
                  loading={closingPeriod}
                  disabled={closingPeriod}
                >
                  Akhiri &amp; Buka {nextInfo.year} ({nextInfo.semester === 'GENAP' ? 'Genap' : 'Ganjil'})
                </Button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ──────────────────────────────────────────────────────── */}
      {/* MODAL LIHAT DETAIL SISWA, PENDIDIK & STAF */}
      {/* ──────────────────────────────────────────────────────── */}
      {isDetailStaffModalOpen && detailStaffModal && (() => {
        const isStudentDetail = detailStaffModal.person_type === 'SISWA';
        return (
        <div className="modal-overlay">
          <div className="modal modal-lg">
            {/* Header Modal */}
            <div className="modal-head">
              <div>
                <h3 className="card-title m-0">
                  {isStudentDetail ? 'Detail Profil & Kredensial Siswa' : 'Detail Profil & Kredensial Pendidik'}
                </h3>
                <p className="modal-subtitle">
                  Rincian identitas lengkap dan informasi akses login SSO civitas sekolah.
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setIsDetailStaffModalOpen(false);
                  setDetailStaffModal(null);
                }}
                className="btn-icon"
                aria-label="Tutup modal"
              >
                <X size={16} weight="bold" aria-hidden="true" />
              </Button>
            </div>

            <div className="modal-body overflow-x-hidden">
              {/* Tile Profil Utama (Layer 2 di dalam Modal putih) */}
              <Tile category={isStudentDetail ? 'siswa' : 'guru'} className="flex items-center justify-between gap-3 p-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="tile__icon font-semibold text-xs">
                    {detailStaffModal.full_name?.slice(0, 2).toUpperCase() || (isStudentDetail ? 'SW' : 'GT')}
                  </div>
                  <div className="min-w-0">
                    <div className="actions">
                      <span className="list-title truncate">{detailStaffModal.full_name}</span>
                      {isStudentDetail ? (
                        detailStaffModal.student_status === 'GRADUATED' ? (
                          <Badge category="aktif">
                            Lulus / Alumni{detailStaffModal.graduation_year ? ` (${detailStaffModal.graduation_year})` : ''}
                          </Badge>
                        ) : detailStaffModal.student_status === 'TRANSFERRED_OUT' ? (
                          <Badge tone="danger">Mutasi Keluar</Badge>
                        ) : (
                          <Badge category={detailStaffModal.class_name ? 'akademik' : 'perhatian'}>
                            {detailStaffModal.class_name || 'Belum ada rombel'}
                          </Badge>
                        )
                      ) : (
                        <Badge category="guru">{detailStaffModal.person_type}</Badge>
                      )}
                    </div>
                    <div className="list-meta mt-1">
                      {isStudentDetail
                        ? (detailStaffModal.nisn ? `NISN: ${detailStaffModal.nisn}` : 'Tanpa NISN (Siswa Terdaftar)')
                        : (detailStaffModal.nip ? `NIP: ${detailStaffModal.nip}` : 'Tanpa NIP (Pendidik Terdaftar)')}
                    </div>
                  </div>
                </div>
              </Tile>

              {/* Box Kredensial Akun SSO (Layer 2 Tile) */}
              <Tile category="sso" className="space-y-3">
                <div className="card-head">
                  <div className="card-title flex items-center gap-2">
                    <LockKey size={18} weight="duotone" className="text-[var(--tone)] shrink-0" aria-hidden="true" />
                    <span>Kredensial Akun Login SSO</span>
                  </div>
                  <Button
                    variant="tone"
                    category="sso"
                    size="sm"
                    onClick={() => {
                      const user = getStaffUsername(detailStaffModal);
                      const pass = getStaffPassword(detailStaffModal);
                      const portalOrigin = typeof window !== 'undefined' ? window.location.origin : 'https://sso.spenspra.com';
                      const msg = `*AKUN SSO SMPN 1 PRAMBON*\n\nNama: ${detailStaffModal.full_name}\nUsername: ${user}\nPassword: ${pass}\n\nLogin ke: ${portalOrigin}`;
                      navigator.clipboard.writeText(msg);
                      setNotice('Format kredensial akun berhasil disalin ke clipboard.');
                    }}
                    startIcon={<Copy size={14} weight="bold" aria-hidden="true" />}
                  >
                    Salin Info Lengkap
                  </Button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Kolom Username */}
                  <div className="field">
                    <span className="label">Username SSO</span>
                    <div className="kv-panel p-3">
                      <div className="kv-row">
                        <span className="list-title truncate">
                          {getStaffUsername(detailStaffModal)}
                        </span>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            navigator.clipboard.writeText(getStaffUsername(detailStaffModal));
                            setNotice('Username disalin.');
                          }}
                          className="btn-icon shrink-0"
                          title="Salin Username"
                          aria-label="Salin Username"
                        >
                          <Copy size={14} weight="bold" aria-hidden="true" />
                        </Button>
                      </div>
                    </div>
                  </div>

                  {/* Kolom Password */}
                  <div className="field">
                    <span className="label">Kata Sandi SSO</span>
                    <div className="kv-panel p-3">
                      <div className="kv-row">
                        <span className="list-title truncate">
                          {showDetailPassword ? getStaffPassword(detailStaffModal) : '••••••••'}
                        </span>
                        <div className="actions shrink-0">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setShowDetailPassword(!showDetailPassword)}
                            className="btn-icon"
                            aria-label={showDetailPassword ? 'Sembunyikan Sandi' : 'Lihat Sandi'}
                            title={showDetailPassword ? 'Sembunyikan Sandi' : 'Lihat Sandi'}
                          >
                            <PasswordVisibilityIcon visible={showDetailPassword} />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              navigator.clipboard.writeText(getStaffPassword(detailStaffModal));
                              setNotice('Kata sandi disalin.');
                            }}
                            className="btn-icon"
                            title="Salin Kata Sandi"
                            aria-label="Salin Kata Sandi"
                          >
                            <Copy size={14} weight="bold" aria-hidden="true" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end">
                  <Button
                    variant="tone"
                    category="sso"
                    size="sm"
                    onClick={() => {
                      const target = detailStaffModal;
                      setIsDetailStaffModalOpen(false);
                      handleOpenPasswordModal(target);
                    }}
                    startIcon={<Key size={14} weight="bold" aria-hidden="true" />}
                  >
                    Ubah / Atur Kata Sandi
                  </Button>
                </div>
              </Tile>

              {/* Data Kontak & Barcode (.kv-panel + .kv-row) */}
              <div className="kv-panel space-y-2.5">
                {isStudentDetail && (
                  <div className="kv-row gap-3">
                    <span className="list-meta shrink-0">Rombel / Kelas:</span>
                    <span className="list-title min-w-0 text-right">{detailStaffModal.class_name || '-'}</span>
                  </div>
                )}
                {isStudentDetail && (detailStaffModal.parent_name || detailStaffModal.parent_phone) && (
                  <div className="kv-row gap-3">
                    <span className="list-meta shrink-0">Orang Tua / Wali:</span>
                    <span className="list-title min-w-0 break-all text-right">
                      {[detailStaffModal.parent_name, detailStaffModal.parent_phone].filter(Boolean).join(' · ')}
                    </span>
                  </div>
                )}
                <div className="kv-row gap-3">
                  <span className="list-meta shrink-0">Email Civitas:</span>
                  <span className="list-title min-w-0 break-all text-right">{detailStaffModal.email || '-'}</span>
                </div>
                <div className="kv-row gap-3">
                  <span className="list-meta shrink-0">Nomor HP / WhatsApp:</span>
                  <span className="list-title min-w-0 break-all text-right">{detailStaffModal.phone || '-'}</span>
                </div>
                <div className="space-y-2 pt-1 border-t border-[var(--border)]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="list-meta">Barcode Token Kartu Digital</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="shrink-0"
                      onClick={() => {
                        navigator.clipboard.writeText(detailStaffModal.barcode_token || '');
                        setNotice('Barcode token disalin.');
                      }}
                      startIcon={<Copy size={14} weight="bold" aria-hidden="true" />}
                    >
                      Salin Token
                    </Button>
                  </div>
                  <div className="tone-success rounded-[var(--radius-sm)] bg-[var(--tone-soft)] text-[var(--tone-text)] px-3 py-2 font-mono text-xs font-medium break-all leading-relaxed">
                    {detailStaffModal.barcode_token || '-'}
                  </div>
                </div>
              </div>
            </div>

            {/* Footer Aksi Modal */}
            <div className="modal-foot justify-between">
              <Button
                variant="danger"
                onClick={() => {
                  const target = detailStaffModal;
                  setIsDetailStaffModalOpen(false);
                  setDetailStaffModal(null);
                  handleDeletePerson(target.id, target.full_name);
                }}
              >
                {isStudentDetail ? 'Hapus Siswa' : 'Hapus Guru'}
              </Button>

              <div className="actions">
                <Button
                  variant="secondary"
                  onClick={() => {
                    const target = detailStaffModal;
                    setIsDetailStaffModalOpen(false);
                    setDetailStaffModal(null);
                    handleOpenEditPerson(target);
                  }}
                  startIcon={<PencilSimple size={16} weight="bold" aria-hidden="true" />}
                >
                  Edit Data
                </Button>
                <Button
                  variant="primary"
                  onClick={() => {
                    setIsDetailStaffModalOpen(false);
                    setDetailStaffModal(null);
                  }}
                >
                  Tutup
                </Button>
              </div>
            </div>
          </div>
        </div>
        );
      })()}

      {/* ──────────────────────────────────────────────────────── */}
      {/* MODAL KHUSUS: ATUR KATA SANDI AKUN GURU */}
      {/* ──────────────────────────────────────────────────────── */}
      {isPasswordModalOpen && passwordModal && (
        <div className="modal-overlay">
          <div className="modal modal-sm">
            <div className="modal-head">
              <div>
                <div>Kelola &amp; Atur Kata Sandi Guru</div>
                <p className="modal-subtitle">
                  Admin dapat melihat dan menentukan kata sandi login akun {passwordModal.fullName}.
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setIsPasswordModalOpen(false);
                  setPasswordModal(null);
                }}
                className="btn-icon"
                aria-label="Tutup modal"
              >
                <X size={16} weight="bold" aria-hidden="true" />
              </Button>
            </div>

            <form onSubmit={handleSavePasswordModal} autoComplete="off" className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="modal-body">
                <div className="kv-panel">
                  <div className="kv-row">
                    <span className="list-meta">Nama Lengkap:</span>
                    <span className="list-title text-right">{passwordModal.fullName}</span>
                  </div>
                  <div className="kv-row">
                    <span className="list-meta">Username Login SSO:</span>
                    <div className="actions">
                      <Badge category="sso">
                        {passwordModal.username}
                      </Badge>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          navigator.clipboard.writeText(passwordModal.username);
                          setNotice('Username disalin ke clipboard.');
                        }}
                        className="btn-icon"
                        title="Salin Username"
                        aria-label="Salin Username"
                      >
                        <Copy size={14} weight="bold" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                </div>

                <div className="field">
                  <div className="flex items-center justify-between gap-2">
                    <label className="label required">Kata Sandi Akun</label>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setPasswordModal({
                          ...passwordModal,
                          password: passwordModal.username || 'Spenspra2026',
                        });
                      }}
                    >
                      Set ke Username Default
                    </Button>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type={showModalPassword ? 'text' : 'password'}
                      name="teacher_new_password"
                      autoComplete="new-password"
                      required
                      value={passwordModal.password}
                      onChange={(e) => setPasswordModal({ ...passwordModal, password: e.target.value })}
                      className="input"
                      placeholder="Masukkan kata sandi baru"
                    />
                    <Button
                      variant="secondary"
                      onClick={() => setShowModalPassword(!showModalPassword)}
                      className="btn-icon shrink-0"
                      aria-label={showModalPassword ? 'Sembunyikan Sandi' : 'Lihat Sandi'}
                      title={showModalPassword ? 'Sembunyikan Sandi' : 'Lihat Sandi'}
                    >
                      <PasswordVisibilityIcon visible={showModalPassword} />
                    </Button>
                  </div>
                  <span className="hint">
                    Klik icon mata untuk melihat kata sandi. Guru dapat langsung menggunakan sandi ini untuk login SSO dan e-Rapor.
                  </span>
                </div>
              </div>

              <div className="modal-foot">
                <Button
                  variant="secondary"
                  onClick={() => {
                    setIsPasswordModalOpen(false);
                    setPasswordModal(null);
                  }}
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                >
                  Simpan Perubahan Sandi
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Dialog Konfirmasi Kustom */}
      <ConfirmModal
        isOpen={confirmDialog.isOpen}
        title={confirmDialog.title}
        message={confirmDialog.message}
        confirmText={confirmDialog.confirmText}
        cancelText={confirmDialog.cancelText}
        isDanger={confirmDialog.isDanger}
        isLoading={confirmDialog.isLoading}
        onConfirm={confirmDialog.onConfirm}
        onCancel={closeConfirm}
      />
    </div>
  );
}

export default function MasterDataPage() {
  return (
    <Suspense
      fallback={
        <div className="page">
          <div className="empty flex items-center justify-center gap-2">
            <span className="spinner" />
            <span>Memuat Modul Data Master...</span>
          </div>
        </div>
      }
    >
      <MasterDataContent />
    </Suspense>
  );
}
