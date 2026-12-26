'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarBlank,
  CaretLeft,
  CaretRight,
  Check,
  Clock,
  FlagBanner,
  PencilSimple,
  Plus,
  SignIn,
  Trash,
  UserPlus,
  UsersThree,
  X,
} from '@phosphor-icons/react';
import AppShell, { useKesiswaanAuth } from '@/components/AppShell';
import ConfirmModal from '@/components/ConfirmModal';
import LoadingSkeleton from '@/components/LoadingSkeleton';
import Modal from '@/components/Modal';
import Toast from '@/components/Toast';
import { Badge, Button, PageHeader, Panel, StatCard, Tile } from '@/components/ui';
import { kesiswaanApi } from '@/lib/kesiswaanApi';
import { buildSsoLoginUrl, isStudentRole } from '@/lib/tokenStorage';

const CATEGORIES = ['Akademik / Sains', 'Olahraga', 'Seni & Budaya', 'Keagamaan', 'Kepemimpinan & Bela Negara', 'Teknologi & Literasi'];

const DAY_OPTIONS = [
  { value: 1, label: 'Senin', short: 'Sen' },
  { value: 2, label: 'Selasa', short: 'Sel' },
  { value: 3, label: 'Rabu', short: 'Rab' },
  { value: 4, label: 'Kamis', short: 'Kam' },
  { value: 5, label: 'Jumat', short: 'Jum' },
  { value: 6, label: 'Sabtu', short: 'Sab' },
  { value: 7, label: 'Minggu', short: 'Min' },
];

const DAY_NAME_MAP = Object.fromEntries(DAY_OPTIONS.map((d) => [d.value, d.label]));

const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

function pad2(n) {
  return String(n).padStart(2, '0');
}

function toLocalDateStr(d) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function parseDaysList(raw) {
  if (Array.isArray(raw)) {
    return Array.from(new Set(raw.map(Number).filter((n) => n >= 1 && n <= 7))).sort((a, b) => a - b);
  }
  return Array.from(
    new Set(
      String(raw || '')
        .split(',')
        .map((s) => Number(s.trim()))
        .filter((n) => n >= 1 && n <= 7)
    )
  ).sort((a, b) => a - b);
}

function formatSchedulePreview(days, startTime, endTime) {
  const list = parseDaysList(days);
  if (list.length === 0) return '';
  const names = list.map((d) => DAY_NAME_MAP[d]).filter(Boolean);
  let dayText = names[0];
  if (names.length === 2) dayText = `${names[0]} & ${names[1]}`;
  else if (names.length > 2) dayText = `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`;
  const st = String(startTime || '').trim();
  const et = String(endTime || '').trim();
  if (st && et) return `${dayText}, ${st} - ${et} WIB`;
  if (st) return `${dayText}, ${st} WIB`;
  return dayText;
}

function buildMonthCells(year, monthIdx) {
  const first = new Date(year, monthIdx, 1);
  const wd = first.getDay();
  const offset = wd === 0 ? 6 : wd - 1;
  const start = new Date(year, monthIdx, 1 - offset);
  const cells = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    cells.push({
      dateStr: toLocalDateStr(d),
      dayNum: d.getDate(),
      inMonth: d.getMonth() === monthIdx,
    });
  }
  if (cells.slice(35).every((c) => !c.inMonth)) return cells.slice(0, 35);
  return cells;
}

function formatDateId(dateStr) {
  const parts = String(dateStr || '').split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr || '-';
  return `${parts[2]} ${MONTH_NAMES[(parts[1] || 1) - 1]} ${parts[0]}`;
}

function emptyEkskulForm() {
  return {
    name: '',
    category: CATEGORIES[0],
    schedule_info: '',
    schedule_days: [],
    schedule_start_time: '14:00',
    schedule_end_time: '16:00',
    schedule_start_date: '',
    schedule_end_date: '',
    location: '',
    advisor_sso_id: '',
    coach_type: 'MANUAL',
    coach_sso_id: '',
    coach_name: '',
    quota: '40',
    description: '',
  };
}

function emptySessionForm(ekskulId = '', dateStr = '') {
  return {
    id: '',
    extracurricular_id: ekskulId,
    title: '',
    session_date: dateStr || toLocalDateStr(new Date()),
    start_time: '14:00',
    end_time: '16:00',
    location: '',
    notes: '',
    is_cancelled: false,
  };
}

function EkskulContent() {
  const { user, role, period, loading } = useKesiswaanAuth();
  const isSiswa = isStudentRole(role);

  const [tab, setTab] = useState('master'); // 'master' | 'calendar' | 'members'
  const [ekskuls, setEkskuls] = useState([]);
  const [enrollments, setEnrollments] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [students, setStudents] = useState([]);

  const [loadingData, setLoadingData] = useState(false);
  const [banner, setBanner] = useState(null);
  const [confirmTarget, setConfirmTarget] = useState(null);

  const [editingId, setEditingId] = useState('');
  const [ekskulForm, setEkskulForm] = useState(emptyEkskulForm);

  // Kalender latihan state
  const nowInit = useMemo(() => new Date(), []);
  const [calMonth, setCalMonth] = useState({ year: nowInit.getFullYear(), month: nowInit.getMonth() });
  const [calFilterEkskulId, setCalFilterEkskulId] = useState('');
  const [calEvents, setCalEvents] = useState([]);
  const [calLoading, setCalLoading] = useState(false);
  const [sessionModalOpen, setSessionModalOpen] = useState(false);
  const [sessionForm, setSessionForm] = useState(() => emptySessionForm('', toLocalDateStr(new Date())));
  const [savingSession, setSavingSession] = useState(false);
  const [routineDetailEvent, setRoutineDetailEvent] = useState(null);

  const [filterEkskulId, setFilterEkskulId] = useState('');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [studentQuery, setStudentQuery] = useState('');
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [staffEnrollEkskulId, setStaffEnrollEkskulId] = useState('');
  const [staffEnrollNotes, setStaffEnrollNotes] = useState('');

  useEffect(() => {
    if (!user || isSiswa) return;
    Promise.all([
      kesiswaanApi.listSchoolPeople('GURU'),
      kesiswaanApi.listSchoolPeople('SISWA'),
    ])
      .then(([tList, sList]) => {
        setTeachers(Array.isArray(tList) ? tList.filter((t) => t && t.is_active !== false) : []);
        setStudents(Array.isArray(sList) ? sList.filter((s) => s && s.is_active !== false) : []);
      })
      .catch(() => {});
  }, [user, isSiswa]);

  const loadAll = useCallback(async () => {
    if (!user || isSiswa) return;
    setLoadingData(true);
    try {
      const [ekRes, enRes] = await Promise.all([
        kesiswaanApi.listExtracurriculars(false),
        kesiswaanApi.listEkskulEnrollments({
          extracurricularId: filterEkskulId,
        }),
      ]);
      if (ekRes?.success && Array.isArray(ekRes.data)) {
        setEkskuls(ekRes.data);
        if (ekRes.data.length > 0 && !staffEnrollEkskulId) {
          setStaffEnrollEkskulId(ekRes.data[0].id);
        }
      }
      if (enRes?.success && Array.isArray(enRes.data)) {
        setEnrollments(enRes.data);
      }
    } finally {
      setLoadingData(false);
    }
  }, [user, isSiswa, filterEkskulId, staffEnrollEkskulId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const loadCalendarEvents = useCallback(async () => {
    if (!user || isSiswa) return;
    setCalLoading(true);
    try {
      const cells = buildMonthCells(calMonth.year, calMonth.month);
      const from = cells[0]?.dateStr || '';
      const to = cells[cells.length - 1]?.dateStr || '';
      const res = await kesiswaanApi.listEkskulCalendar({
        from,
        to,
        extracurricularId: calFilterEkskulId,
      });
      if (res?.success && Array.isArray(res.data)) {
        setCalEvents(res.data);
      } else {
        setCalEvents([]);
      }
    } finally {
      setCalLoading(false);
    }
  }, [user, isSiswa, calMonth.year, calMonth.month, calFilterEkskulId]);

  useEffect(() => {
    loadCalendarEvents();
  }, [loadCalendarEvents]);

  const monthCells = useMemo(
    () => buildMonthCells(calMonth.year, calMonth.month),
    [calMonth.year, calMonth.month]
  );

  const eventsByDate = useMemo(() => {
    const map = {};
    for (const ev of calEvents) {
      const key = String(ev.start_date || '').slice(0, 10);
      if (!key) continue;
      if (!map[key]) map[key] = [];
      map[key].push(ev);
    }
    return map;
  }, [calEvents]);

  const todayStr = useMemo(() => toLocalDateStr(new Date()), []);

  const upcomingCalEvents = useMemo(() => {
    return calEvents
      .filter((ev) => String(ev.start_date || '') >= todayStr)
      .slice(0, 8);
  }, [calEvents, todayStr]);

  const schedulePreview = useMemo(
    () => formatSchedulePreview(ekskulForm.schedule_days, ekskulForm.schedule_start_time, ekskulForm.schedule_end_time),
    [ekskulForm.schedule_days, ekskulForm.schedule_start_time, ekskulForm.schedule_end_time]
  );

  const matchedStudents = useMemo(() => {
    const q = studentQuery.toLowerCase().trim();
    if (!q) return students.slice(0, 8);
    return students
      .filter((s) => {
        const name = String(s.full_name || '').toLowerCase();
        const nisn = String(s.nisn || '').toLowerCase();
        const cls = String(s.class_name || '').toLowerCase();
        return name.includes(q) || nisn.includes(q) || cls.includes(q);
      })
      .slice(0, 10);
  }, [students, studentQuery]);

  const visibleEnrollments = useMemo(() => {
    if (filterStatus === 'ALL') return enrollments;
    return enrollments.filter((e) => String(e.status || '').toUpperCase() === filterStatus);
  }, [enrollments, filterStatus]);

  const handleSaveEkskul = async (e) => {
    e.preventDefault();
    setBanner(null);
    const advisor = teachers.find((t) => t.id === ekskulForm.advisor_sso_id);
    const isSsoCoach = ekskulForm.coach_type === 'SSO';
    const coachTeacher = isSsoCoach ? teachers.find((t) => t.id === ekskulForm.coach_sso_id) : null;
    const autoScheduleInfo = formatSchedulePreview(
      ekskulForm.schedule_days,
      ekskulForm.schedule_start_time,
      ekskulForm.schedule_end_time
    );
    const payload = {
      name: ekskulForm.name,
      category: ekskulForm.category,
      schedule_info: ekskulForm.schedule_info.trim() || autoScheduleInfo,
      schedule_days: parseDaysList(ekskulForm.schedule_days).join(','),
      schedule_start_time: ekskulForm.schedule_start_time,
      schedule_end_time: ekskulForm.schedule_end_time,
      schedule_start_date: ekskulForm.schedule_start_date,
      schedule_end_date: ekskulForm.schedule_end_date,
      location: ekskulForm.location,
      advisor_sso_id: ekskulForm.advisor_sso_id,
      advisor_name: advisor?.full_name || '',
      coach_type: isSsoCoach ? 'SSO' : 'MANUAL',
      coach_sso_id: isSsoCoach ? ekskulForm.coach_sso_id : '',
      coach_name: isSsoCoach ? (coachTeacher?.full_name || '') : ekskulForm.coach_name.trim(),
      quota: Number(ekskulForm.quota || 0),
      description: ekskulForm.description,
    };

    const res = editingId
      ? await kesiswaanApi.updateExtracurricular(editingId, payload)
      : await kesiswaanApi.createExtracurricular(payload);

    if (res?.success) {
      setBanner({
        type: 'success',
        message: editingId ? 'Data ekstrakurikuler diperbarui.' : 'Ekstrakurikuler baru berhasil ditambahkan.',
      });
      setEditingId('');
      setEkskulForm(emptyEkskulForm());
      await Promise.all([loadAll(), loadCalendarEvents()]);
    } else {
      setBanner({ type: 'error', message: res?.error?.message || 'Gagal menyimpan ekstrakurikuler.' });
    }
  };

  const handleEditEkskul = (item) => {
    setEditingId(item.id);
    const hasSsoCoach = Boolean(item.coach_sso_id);
    const resolvedCoachType = item.coach_type
      ? String(item.coach_type).toUpperCase() === 'SSO' && hasSsoCoach
        ? 'SSO'
        : 'MANUAL'
      : hasSsoCoach
        ? 'SSO'
        : 'MANUAL';
    setEkskulForm({
      name: item.name || '',
      category: item.category || CATEGORIES[0],
      schedule_info: item.schedule_info || '',
      schedule_days: parseDaysList(item.schedule_days),
      schedule_start_time: item.schedule_start_time || '14:00',
      schedule_end_time: item.schedule_end_time || '16:00',
      schedule_start_date: item.schedule_start_date || '',
      schedule_end_date: item.schedule_end_date || '',
      location: item.location || '',
      advisor_sso_id: item.advisor_sso_id || '',
      coach_type: resolvedCoachType,
      coach_sso_id: resolvedCoachType === 'SSO' ? (item.coach_sso_id || '') : '',
      coach_name: item.coach_name || '',
      quota: String(item.quota ?? 0),
      description: item.description || '',
    });
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const toggleScheduleDay = (dayVal) => {
    setEkskulForm((prev) => {
      const current = parseDaysList(prev.schedule_days);
      const next = current.includes(dayVal)
        ? current.filter((d) => d !== dayVal)
        : [...current, dayVal].sort((a, b) => a - b);
      return { ...prev, schedule_days: next };
    });
  };

  const openCreateSessionModal = (presetDate = '', presetEkskulId = '') => {
    const chosenId = presetEkskulId || calFilterEkskulId || ekskuls[0]?.id || '';
    const ek = ekskuls.find((x) => x.id === chosenId);
    setSessionForm({
      id: '',
      extracurricular_id: chosenId,
      title: '',
      session_date: presetDate || todayStr,
      start_time: ek?.schedule_start_time || '14:00',
      end_time: ek?.schedule_end_time || '16:00',
      location: ek?.location || '',
      notes: '',
      is_cancelled: false,
    });
    setSessionModalOpen(true);
  };

  const openEditSessionFromEvent = (ev) => {
    if (ev.source_type === 'KHUSUS' && ev.session_id) {
      setSessionForm({
        id: ev.session_id,
        extracurricular_id: ev.extracurricular_id,
        title: ev.title || '',
        session_date: ev.start_date || todayStr,
        start_time: ev.start_time || '14:00',
        end_time: ev.end_time || '16:00',
        location: ev.location || '',
        notes: '',
        is_cancelled: Boolean(ev.is_cancelled),
      });
      setSessionModalOpen(true);
      return;
    }
    setRoutineDetailEvent(ev);
  };

  const openOverrideForRoutine = (ev, cancelled = false) => {
    setRoutineDetailEvent(null);
    setSessionForm({
      id: '',
      extracurricular_id: ev.extracurricular_id,
      title: cancelled ? `[Diliburkan] Latihan ${ev.extracurricular_name}` : ev.title,
      session_date: ev.start_date || todayStr,
      start_time: ev.start_time || '14:00',
      end_time: ev.end_time || '16:00',
      location: ev.location || '',
      notes: '',
      is_cancelled: cancelled,
    });
    setSessionModalOpen(true);
  };

  const handleSaveSession = async (e) => {
    e.preventDefault();
    if (!sessionForm.extracurricular_id) {
      setBanner({ type: 'error', message: 'Pilih ekstrakurikuler terlebih dahulu.' });
      return;
    }
    setSavingSession(true);
    setBanner(null);
    try {
      const payload = {
        extracurricular_id: sessionForm.extracurricular_id,
        title: sessionForm.title.trim(),
        session_date: sessionForm.session_date,
        start_time: sessionForm.start_time,
        end_time: sessionForm.end_time,
        location: sessionForm.location.trim(),
        notes: sessionForm.notes.trim(),
        is_cancelled: Boolean(sessionForm.is_cancelled),
      };
      const res = sessionForm.id
        ? await kesiswaanApi.updateEkskulSession(sessionForm.id, payload)
        : await kesiswaanApi.createEkskulSession(payload);
      if (res?.success) {
        setBanner({
          type: 'success',
          message: sessionForm.id ? 'Jadwal khusus diperbarui.' : 'Jadwal latihan khusus ditambahkan ke kalender siswa.',
        });
        setSessionModalOpen(false);
        await loadCalendarEvents();
      } else {
        setBanner({ type: 'error', message: res?.error?.message || 'Gagal menyimpan jadwal khusus.' });
      }
    } finally {
      setSavingSession(false);
    }
  };

  const shiftCalMonth = (delta) => {
    setCalMonth((prev) => {
      const d = new Date(prev.year, prev.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  };

  const handleStaffEnroll = async (e) => {
    e.preventDefault();
    if (!selectedStudent || !staffEnrollEkskulId) return;
    setBanner(null);
    const res = await kesiswaanApi.enrollEkskulByStaff({
      extracurricular_id: staffEnrollEkskulId,
      academic_year: period.academicYear,
      semester: period.semester,
      student_sso_id: selectedStudent.id || `nisn:${selectedStudent.nisn}`,
      student_nisn: selectedStudent.nisn || '',
      student_name: selectedStudent.full_name,
      class_name: selectedStudent.class_name || '',
      notes: staffEnrollNotes,
    });
    if (res?.success) {
      setBanner({
        type: 'success',
        message: `${selectedStudent.full_name} langsung didaftarkan dan disetujui ke ekstrakurikuler.`,
      });
      setSelectedStudent(null);
      setStudentQuery('');
      setStaffEnrollNotes('');
      await loadAll();
    } else {
      setBanner({ type: 'error', message: res?.error?.message || 'Gagal mendaftarkan siswa.' });
    }
  };

  const handleReviewEnrollment = async (id, status) => {
    const res = await kesiswaanApi.reviewEkskulEnrollment(id, { status });
    if (res?.success) {
      setBanner({
        type: 'success',
        message: status === 'APPROVED' ? 'Pendaftaran anggota disetujui.' : 'Pendaftaran ditolak.',
      });
      await loadAll();
    } else {
      setBanner({ type: 'error', message: res?.error?.message || 'Gagal memperbarui status anggota.' });
    }
  };

  const executeConfirm = async () => {
    const target = confirmTarget;
    setConfirmTarget(null);
    if (!target) return;
    const res =
      target.type === 'ekskul'
        ? await kesiswaanApi.deleteExtracurricular(target.id)
        : target.type === 'session'
          ? await kesiswaanApi.deleteEkskulSession(target.id)
          : await kesiswaanApi.removeEkskulEnrollment(target.id);
    if (res?.success) {
      setBanner({ type: 'success', message: 'Data berhasil dihapus.' });
      setSessionModalOpen(false);
      await Promise.all([loadAll(), loadCalendarEvents()]);
    } else {
      setBanner({ type: 'error', message: res?.error?.message || 'Gagal menghapus data.' });
    }
  };

  if (loading) {
    return (
      <AppShell>
        <LoadingSkeleton label="Memuat manajemen Ekstrakurikuler..." />
      </AppShell>
    );
  }

  if (!user) {
    return (
      <AppShell>
        <div className="page">
          <PageHeader
            badge="Ekstrakurikuler"
            category="ekskul"
            title="Ekstrakurikuler, Pembina & Anggota"
            keyword="Ekstrakurikuler"
            subtitle="Silakan masuk melalui SSO Spenspra untuk mengakses layanan Ekstrakurikuler."
          />
          <Panel
            title="Autentikasi Diperlukan"
            icon={<SignIn size={20} weight="duotone" />}
          >
            <Tile tone="success" className="flex flex-wrap items-center justify-between gap-4">
              <p className="list-meta m-0">
                Silakan masuk melalui SSO Spenspra untuk mengakses layanan Ekstrakurikuler.
              </p>
              <Button
                variant="primary"
                href={buildSsoLoginUrl('/ekskul')}
                endIcon={<ArrowRight size={16} weight="duotone" />}
              >
                Masuk dengan Akun SSO
              </Button>
            </Tile>
          </Panel>
        </div>
      </AppShell>
    );
  }

  if (isSiswa) {
    return (
      <AppShell>
        <div className="page">
          <PageHeader
            badge="Ekstrakurikuler"
            category="ekskul"
            title="Ekstrakurikuler"
            keyword="Ekstrakurikuler"
            subtitle="Siswa dapat melihat jadwal, pembina, guru ekskul, dan mendaftar ekstrakurikuler langsung dari Portal Siswa."
          />
          <Panel
            title="Gunakan Portal Siswa untuk Daftar Ekskul"
            icon={<UsersThree size={20} weight="duotone" />}
          >
            <Tile tone="info">
              <p className="list-meta m-0">
                Siswa dapat melihat jadwal, pembina, guru ekskul, dan mendaftar ekstrakurikuler langsung dari Portal Siswa.
              </p>
            </Tile>
          </Panel>
        </div>
      </AppShell>
    );
  }

  const pendingTotal = enrollments.filter((e) => e.status === 'PENDING').length;

  return (
    <AppShell>
      <div className="page">
        <PageHeader
          badge="Ekstrakurikuler"
          category="ekskul"
          metaBadges={[
            { label: `${ekskuls.length} Ekskul`, tone: 'success' },
            {
              label: pendingTotal > 0 ? `${pendingTotal} Pending` : `${enrollments.length} Anggota`,
              tone: pendingTotal > 0 ? 'warning' : 'info',
            },
          ]}
          title="Ekstrakurikuler, Pembina & Anggota"
          keyword="Ekstrakurikuler"
          subtitle="Kelola nama ekstrakurikuler, Pembina, Guru/Pelatih Ekskul, persetujuan pendaftar siswa, serta pendaftaran langsung oleh guru."
          actions={
            <div className="tabs shrink-0">
              <button
                type="button"
                onClick={() => setTab('master')}
                className={`tab ${tab === 'master' ? 'is-active' : ''}`}
              >
                Daftar Ekskul ({ekskuls.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('calendar')}
                className={`tab ${tab === 'calendar' ? 'is-active' : ''}`}
              >
                Kalender Latihan
              </button>
              <button
                type="button"
                onClick={() => setTab('members')}
                className={`tab ${tab === 'members' ? 'is-active' : ''}`}
              >
                Anggota &amp; Pendaftar {pendingTotal > 0 ? `(${pendingTotal} Pending)` : `(${enrollments.length})`}
              </button>
            </div>
          }
        />

        <Toast banner={banner} onClose={() => setBanner(null)} />
        <ConfirmModal
          open={confirmTarget !== null}
          title={
            confirmTarget?.type === 'ekskul'
              ? 'Hapus Ekstrakurikuler?'
              : confirmTarget?.type === 'session'
                ? 'Hapus Jadwal Khusus?'
                : 'Hapus Anggota Ekskul?'
          }
          message="Data yang dihapus tidak dapat dikembalikan."
          onCancel={() => setConfirmTarget(null)}
          onConfirm={executeConfirm}
        />

        <div className="stats-grid">
          <StatCard
            label="Total Ekstrakurikuler"
            value={ekskuls.length}
            tone="success"
            loading={loadingData}
            icon={<FlagBanner size={24} weight="duotone" />}
          />
          <StatCard
            label="Total Anggota & Pendaftar"
            value={enrollments.length}
            tone="info"
            loading={loadingData}
            icon={<UsersThree size={24} weight="duotone" />}
          />
          <StatCard
            label="Menunggu Persetujuan"
            value={pendingTotal}
            tone="warning"
            loading={loadingData}
            icon={<Clock size={24} weight="duotone" />}
          />
        </div>

        {tab === 'master' && (
          <div className="space-y-6">
            <Panel
              as="form"
              onSubmit={handleSaveEkskul}
              title={editingId ? 'Edit Data Ekstrakurikuler' : 'Tambah Ekstrakurikuler Baru'}
              icon={<FlagBanner size={20} weight="duotone" />}
            >
              <div className="form">
                <div className="field">
                  <label htmlFor="ek-nama" className="label required">Nama Ekstrakurikuler</label>
                  <input
                    id="ek-nama"
                    type="text"
                    required
                    value={ekskulForm.name}
                    onChange={(e) => setEkskulForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="cth: Pramuka / Futsal / Paskibra"
                    className="input"
                  />
                </div>
                <div className="field">
                  <label htmlFor="ek-kategori" className="label">Kategori</label>
                  <select
                    id="ek-kategori"
                    value={ekskulForm.category}
                    onChange={(e) => setEkskulForm((p) => ({ ...p, category: e.target.value }))}
                    className="select"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="ek-kuota" className="label">Kuota Maksimal (0 = Tanpa Batas)</label>
                  <input
                    id="ek-kuota"
                    type="number"
                    min="0"
                    placeholder="Contoh: 30"
                    value={ekskulForm.quota}
                    onChange={(e) => setEkskulForm((p) => ({ ...p, quota: e.target.value }))}
                    className="input"
                  />
                </div>
                <div className="field">
                  <label htmlFor="ek-pembina" className="label">Pembina Ekskul (SSO)</label>
                  <select
                    id="ek-pembina"
                    value={ekskulForm.advisor_sso_id}
                    onChange={(e) => setEkskulForm((p) => ({ ...p, advisor_sso_id: e.target.value }))}
                    className="select"
                  >
                    <option value="">-- Pilih Pembina --</option>
                    {teachers.map((t) => (
                      <option key={t.id} value={t.id}>{t.full_name}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="ek-pelatih-nama" className="label">Pelatih Ekskul</label>
                  <div className="flex flex-wrap gap-1.5 mb-1.5">
                    <button
                      type="button"
                      onClick={() => setEkskulForm((p) => ({ ...p, coach_type: 'MANUAL', coach_sso_id: '' }))}
                      className={`btn btn-sm ${ekskulForm.coach_type !== 'SSO' ? 'btn-primary' : 'btn-secondary'}`}
                    >
                      Input Manual / Pelatih Luar
                    </button>
                    <button
                      type="button"
                      onClick={() => setEkskulForm((p) => ({ ...p, coach_type: 'SSO' }))}
                      className={`btn btn-sm ${ekskulForm.coach_type === 'SSO' ? 'btn-primary' : 'btn-secondary'}`}
                    >
                      Pilih Guru SSO
                    </button>
                  </div>
                  {ekskulForm.coach_type === 'SSO' ? (
                    <select
                      id="ek-pelatih-nama"
                      value={ekskulForm.coach_sso_id}
                      onChange={(e) => {
                        const found = teachers.find((t) => t.id === e.target.value);
                        setEkskulForm((p) => ({
                          ...p,
                          coach_sso_id: e.target.value,
                          coach_name: found?.full_name || '',
                        }));
                      }}
                      className="select"
                    >
                      <option value="">-- Pilih Guru Ekskul (SSO) --</option>
                      {teachers.map((t) => (
                        <option key={t.id} value={t.id}>{t.full_name}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id="ek-pelatih-nama"
                      type="text"
                      value={ekskulForm.coach_name}
                      onChange={(e) => setEkskulForm((p) => ({ ...p, coach_name: e.target.value }))}
                      placeholder="cth: Coach Budi Santoso (Pelatih Luar)"
                      className="input"
                    />
                  )}
                </div>
                <div className="field">
                  <label htmlFor="ek-lokasi" className="label">Lokasi Kegiatan</label>
                  <input
                    id="ek-lokasi"
                    type="text"
                    value={ekskulForm.location}
                    onChange={(e) => setEkskulForm((p) => ({ ...p, location: e.target.value }))}
                    placeholder="cth: Lapangan Sekolah / Lab Komputer"
                    className="input"
                  />
                </div>
                <div className="field field-full">
                  <div className="kv-panel space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="list-title flex items-center gap-2">
                        <CalendarBlank size={18} weight="duotone" />
                        Jadwal Latihan Rutin (Otomatis ke Kalender Siswa)
                      </span>
                      {schedulePreview && (
                        <Badge tone="success">{schedulePreview}</Badge>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <span className="label">Pilih Hari Latihan</span>
                      <div className="flex flex-wrap gap-2">
                        {DAY_OPTIONS.map((d) => {
                          const selected = parseDaysList(ekskulForm.schedule_days).includes(d.value);
                          return (
                            <button
                              key={d.value}
                              type="button"
                              onClick={() => toggleScheduleDay(d.value)}
                              className={`btn btn-sm ${selected ? 'btn-primary' : 'btn-secondary'}`}
                            >
                              {d.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div className="field">
                        <label htmlFor="ek-jam-mulai" className="label">Jam Mulai</label>
                        <input
                          id="ek-jam-mulai"
                          type="time"
                          value={ekskulForm.schedule_start_time}
                          onChange={(e) => setEkskulForm((p) => ({ ...p, schedule_start_time: e.target.value }))}
                          className="input"
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="ek-jam-selesai" className="label">Jam Selesai</label>
                        <input
                          id="ek-jam-selesai"
                          type="time"
                          value={ekskulForm.schedule_end_time}
                          onChange={(e) => setEkskulForm((p) => ({ ...p, schedule_end_time: e.target.value }))}
                          className="input"
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="ek-tgl-mulai" className="label">Mulai Berlaku (Opsional)</label>
                        <input
                          id="ek-tgl-mulai"
                          type="date"
                          value={ekskulForm.schedule_start_date}
                          onChange={(e) => setEkskulForm((p) => ({ ...p, schedule_start_date: e.target.value }))}
                          className="input"
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="ek-tgl-selesai" className="label">Sampai Tanggal (Opsional)</label>
                        <input
                          id="ek-tgl-selesai"
                          type="date"
                          value={ekskulForm.schedule_end_date}
                          onChange={(e) => setEkskulForm((p) => ({ ...p, schedule_end_date: e.target.value }))}
                          className="input"
                        />
                      </div>
                    </div>
                    <div className="field">
                      <label htmlFor="ek-jadwal" className="label">Keterangan Jadwal (Opsional)</label>
                      <input
                        id="ek-jadwal"
                        type="text"
                        value={ekskulForm.schedule_info}
                        onChange={(e) => setEkskulForm((p) => ({ ...p, schedule_info: e.target.value }))}
                        placeholder={schedulePreview || 'Otomatis terisi dari hari & jam yang dipilih'}
                        className="input"
                      />
                    </div>
                  </div>
                </div>
                <div className="field field-full">
                  <label htmlFor="ek-deskripsi" className="label">Deskripsi Singkat</label>
                  <input
                    id="ek-deskripsi"
                    type="text"
                    value={ekskulForm.description}
                    onChange={(e) => setEkskulForm((p) => ({ ...p, description: e.target.value }))}
                    placeholder="Deskripsi singkat kegiatan ekstrakurikuler..."
                    className="input"
                  />
                </div>
              </div>
              <div className="actions justify-end">
                {editingId && (
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setEditingId('');
                      setEkskulForm(emptyEkskulForm());
                    }}
                  >
                    Batal Edit
                  </Button>
                )}
                <Button
                  type="submit"
                  variant="primary"
                  startIcon={<Plus size={16} weight="duotone" />}
                >
                  {editingId ? 'Simpan Perubahan' : 'Simpan Ekstrakurikuler'}
                </Button>
              </div>
            </Panel>

            <Panel
              title="Daftar Ekstrakurikuler"
              icon={<FlagBanner size={20} weight="duotone" />}
              badges={<Badge tone="success">{ekskuls.length} Ekskul</Badge>}
            >
              {ekskuls.length === 0 ? (
                <Tile tone="success" className="text-center py-8">
                  <p className="list-meta m-0">Belum ada data ekstrakurikuler.</p>
                </Tile>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {ekskuls.map((ek) => (
                    <Tile
                      key={ek.id}
                      tone="success"
                      className="flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <Badge tone="primary">{ek.category || 'Ekskul'}</Badge>
                          <Badge tone="success">
                            {ek.member_count || 0}{ek.quota > 0 ? `/${ek.quota}` : ''} Anggota
                          </Badge>
                        </div>
                        <h3 className="list-title m-0">{ek.name}</h3>
                        {ek.description && <p className="list-meta m-0">{ek.description}</p>}
                        <div className="list-meta space-y-1">
                          <p className="m-0"><strong>Pembina:</strong> {ek.advisor_name || '-'}</p>
                          <p className="m-0">
                            <strong>Pelatih:</strong> {ek.coach_name || '-'}
                            {ek.coach_name && !ek.coach_sso_id ? (
                              <span className="ml-1.5 text-xs font-medium text-[var(--primary)]">(Pelatih Luar)</span>
                            ) : null}
                          </p>
                          <p className="m-0"><strong>Jadwal:</strong> {ek.schedule_info || '-'} {ek.location ? `(${ek.location})` : ''}</p>
                        </div>
                      </div>
                      <div className="actions justify-end flex-wrap">
                        <Button
                          variant="secondary"
                          size="sm"
                          startIcon={<CalendarBlank size={14} weight="duotone" />}
                          onClick={() => {
                            setCalFilterEkskulId(ek.id);
                            setTab('calendar');
                          }}
                        >
                          Jadwal
                        </Button>
                        <Button
                          variant="tone"
                          tone="success"
                          size="sm"
                          startIcon={<PencilSimple size={14} weight="duotone" />}
                          onClick={() => handleEditEkskul(ek)}
                        >
                          Edit
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          startIcon={<Trash size={14} weight="duotone" />}
                          onClick={() => setConfirmTarget({ type: 'ekskul', id: ek.id })}
                        >
                          Hapus
                        </Button>
                      </div>
                    </Tile>
                  ))}
                </div>
              )}
            </Panel>
          </div>
        )}

        {tab === 'calendar' && (
          <div className="space-y-6">
            <Panel
              title={`Kalender Latihan — ${MONTH_NAMES[calMonth.month]} ${calMonth.year}`}
              subtitle="Klik tanggal untuk menambah jadwal khusus/uji coba, atau klik jadwal rutin untuk mengubah atau meliburkan tanggal tertentu. Semua perubahan langsung tampil di kalender siswa."
              icon={<CalendarBlank size={20} weight="duotone" />}
              action={
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={calFilterEkskulId}
                    onChange={(e) => setCalFilterEkskulId(e.target.value)}
                    className="select"
                    aria-label="Filter Kalender Ekstrakurikuler"
                  >
                    <option value="">Semua Ekstrakurikuler</option>
                    {ekskuls.map((ek) => (
                      <option key={ek.id} value={ek.id}>{ek.name}</option>
                    ))}
                  </select>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      const n = new Date();
                      setCalMonth({ year: n.getFullYear(), month: n.getMonth() });
                    }}
                  >
                    Hari Ini
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    aria-label="Bulan sebelumnya"
                    onClick={() => shiftCalMonth(-1)}
                  >
                    <CaretLeft size={14} weight="bold" />
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    aria-label="Bulan berikutnya"
                    onClick={() => shiftCalMonth(1)}
                  >
                    <CaretRight size={14} weight="bold" />
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    startIcon={<Plus size={14} weight="bold" />}
                    onClick={() => openCreateSessionModal(todayStr)}
                    disabled={ekskuls.length === 0}
                  >
                    Tambah Jadwal Khusus
                  </Button>
                </div>
              }
            >
              <div className="flex flex-wrap items-center gap-2 mb-3">
                <Badge tone="success">Rutin Mingguan</Badge>
                <Badge tone="info">Jadwal Khusus / Tambahan</Badge>
                <Badge tone="danger">Diliburkan</Badge>
                {calLoading && <span className="list-meta">Memuat jadwal...</span>}
              </div>

              <div className="overflow-x-auto">
                <div className="min-w-[700px]">
                  <div className="grid grid-cols-7 gap-1.5 mb-1.5 text-center">
                    {DAY_OPTIONS.map((d) => (
                      <div key={d.value} className="text-xs font-semibold text-[var(--text-muted)] py-1">
                        {d.short}
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-7 gap-1.5">
                    {monthCells.map((cell) => {
                      const dayEvents = eventsByDate[cell.dateStr] || [];
                      const isToday = cell.dateStr === todayStr;
                      return (
                        <div
                          key={cell.dateStr}
                          onClick={() => {
                            if (ekskuls.length > 0) openCreateSessionModal(cell.dateStr);
                          }}
                          className={`min-h-[96px] p-1.5 rounded-[var(--radius-sm)] border cursor-pointer transition-colors ${
                            isToday
                              ? 'border-[var(--primary)] bg-[var(--primary-soft)]'
                              : cell.inMonth
                                ? 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--primary)]'
                                : 'border-[var(--border)] bg-[var(--bg)] opacity-60'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-1">
                            <span className={`text-xs font-semibold ${isToday ? 'text-[var(--primary)]' : 'text-[var(--text)]'}`}>
                              {cell.dayNum}
                            </span>
                            {dayEvents.length > 0 && (
                              <span className="text-[10px] text-[var(--text-muted)]">{dayEvents.length}</span>
                            )}
                          </div>
                          <div className="space-y-1">
                            {dayEvents.slice(0, 3).map((ev) => {
                              const cls = ev.is_cancelled
                                ? 'bg-[var(--danger-soft,#fdecec)] text-[var(--danger,#b42318)] border border-[var(--danger,#b42318)]/30 line-through'
                                : ev.source_type === 'KHUSUS'
                                  ? 'bg-[var(--info-soft,#e8f3ff)] text-[var(--info,#175cd3)] border border-[var(--info,#175cd3)]/30'
                                  : 'bg-[var(--success-soft,#e7f8ef)] text-[var(--success,#067647)] border border-[var(--success,#067647)]/30';
                              return (
                                <button
                                  key={ev.id}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openEditSessionFromEvent(ev);
                                  }}
                                  title={`${ev.title} (${ev.start_time || ''}-${ev.end_time || ''} WIB)`}
                                  className={`w-full text-left text-[11px] leading-tight px-1.5 py-1 rounded truncate cursor-pointer ${cls}`}
                                >
                                  {ev.start_time ? `${ev.start_time} ` : ''}{ev.extracurricular_name}
                                </button>
                              );
                            })}
                            {dayEvents.length > 3 && (
                              <div className="text-[10px] text-[var(--text-muted)] px-1">
                                +{dayEvents.length - 3} lainnya
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </Panel>

            <Panel
              title="Jadwal Latihan Terdekat"
              icon={<Clock size={20} weight="duotone" />}
              badges={<Badge tone="primary">{upcomingCalEvents.length} Sesi</Badge>}
            >
              {upcomingCalEvents.length === 0 ? (
                <Tile tone="info" className="text-center py-6">
                  <p className="list-meta m-0">
                    Belum ada jadwal latihan pada periode ini. Atur hari latihan rutin pada data ekskul atau klik <strong>Tambah Jadwal Khusus</strong>.
                  </p>
                </Tile>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {upcomingCalEvents.map((ev) => (
                    <Tile
                      key={ev.id}
                      tone={ev.is_cancelled ? 'danger' : ev.source_type === 'KHUSUS' ? 'info' : 'success'}
                      className="flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone={ev.is_cancelled ? 'danger' : ev.source_type === 'KHUSUS' ? 'info' : 'success'}>
                            {ev.is_cancelled ? 'Diliburkan' : ev.source_type === 'KHUSUS' ? 'Khusus' : 'Rutin'}
                          </Badge>
                          <span className="list-meta">{formatDateId(ev.start_date)}</span>
                        </div>
                        <p className="list-title m-0 truncate">{ev.title}</p>
                        <p className="list-meta m-0">
                          {ev.start_time || '-'}–{ev.end_time || '-'} WIB
                          {ev.location ? ` · ${ev.location}` : ''}
                          {ev.coach_name ? ` · Pelatih: ${ev.coach_name}` : ''}
                        </p>
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => openEditSessionFromEvent(ev)}
                      >
                        {ev.source_type === 'KHUSUS' ? 'Edit' : 'Atur'}
                      </Button>
                    </Tile>
                  ))}
                </div>
              )}
            </Panel>
          </div>
        )}

        {tab === 'members' && (
          <div className="space-y-6">
            <Panel
              as="form"
              onSubmit={handleStaffEnroll}
              title="Daftarkan Siswa Langsung ke Ekskul"
              icon={<UserPlus size={20} weight="duotone" />}
              badges={
                <Badge tone="success">
                  Otomatis Aktif tanpa siswa perlu mengisi atau menyetujui
                </Badge>
              }
            >
              <div className="form">
                <div className="field">
                  <label htmlFor="ek-pilih-siswa" className="label required">Pilih Siswa SSO</label>
                  {selectedStudent ? (
                    <Tile tone="info" className="flex items-center justify-between gap-3">
                      <span className="list-title truncate">
                        {selectedStudent.full_name} ({selectedStudent.class_name || '-'})
                      </span>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => { setSelectedStudent(null); setStudentQuery(''); }}
                      >
                        Ganti
                      </Button>
                    </Tile>
                  ) : (
                    <>
                      <input
                        id="ek-pilih-siswa"
                        type="text"
                        value={studentQuery}
                        onChange={(e) => setStudentQuery(e.target.value)}
                        placeholder="Cari nama / NISN / kelas..."
                        className="input"
                      />
                      {matchedStudents.length > 0 && (
                        <div className="list max-h-40 overflow-y-auto">
                          {matchedStudents.map((st) => (
                            <Tile
                              key={st.id}
                              tone="info"
                              onClick={() => setSelectedStudent(st)}
                              className="flex items-center justify-between gap-3 w-full"
                            >
                              <span className="list-title">{st.full_name}</span>
                              <span className="list-meta">{st.class_name || '-'}</span>
                            </Tile>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
                <div className="field">
                  <label htmlFor="ek-tujuan" className="label required">Ekstrakurikuler Tujuan</label>
                  <select
                    id="ek-tujuan"
                    value={staffEnrollEkskulId}
                    onChange={(e) => setStaffEnrollEkskulId(e.target.value)}
                    className="select"
                  >
                    {ekskuls.map((ek) => (
                      <option key={ek.id} value={ek.id}>{ek.name}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="ek-catatan" className="label">Catatan (Opsional)</label>
                  <input
                    id="ek-catatan"
                    type="text"
                    value={staffEnrollNotes}
                    onChange={(e) => setStaffEnrollNotes(e.target.value)}
                    placeholder="cth: Anggota inti tim lomba..."
                    className="input"
                  />
                </div>
              </div>
              <div className="actions justify-end">
                <Button
                  type="submit"
                  variant="primary"
                  disabled={!selectedStudent || !staffEnrollEkskulId}
                  startIcon={<UserPlus size={16} weight="duotone" />}
                >
                  Daftarkan Siswa Langsung
                </Button>
              </div>
            </Panel>

            <Panel
              title={`Daftar Pendaftar & Anggota ${loadingData ? '(memuat...)' : ''}`}
              icon={<UsersThree size={20} weight="duotone" />}
              action={
                <div className="toolbar">
                  <select
                    value={filterEkskulId}
                    onChange={(e) => setFilterEkskulId(e.target.value)}
                    className="select"
                    aria-label="Filter Ekstrakurikuler"
                  >
                    <option value="">Semua Ekstrakurikuler</option>
                    {ekskuls.map((ek) => (
                      <option key={ek.id} value={ek.id}>{ek.name}</option>
                    ))}
                  </select>
                  <div className="tabs">
                    {['ALL', 'PENDING', 'APPROVED', 'REJECTED'].map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setFilterStatus(st)}
                        className={`tab ${filterStatus === st ? 'is-active' : ''}`}
                      >
                        {st === 'ALL' ? 'Semua' : st === 'PENDING' ? 'Menunggu' : st === 'APPROVED' ? 'Aktif' : 'Ditolak'}
                      </button>
                    ))}
                  </div>
                </div>
              }
            >
              {visibleEnrollments.length === 0 ? (
                <Tile tone="info" className="text-center py-8">
                  <p className="list-meta m-0">Belum ada data anggota pada filter ini.</p>
                </Tile>
              ) : (
                <div className="overflow-x-auto rounded-[var(--radius-sm)] border border-[var(--border)]">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Nama Siswa</th>
                        <th>Kelas</th>
                        <th>Ekstrakurikuler</th>
                        <th>Sumber Daftar</th>
                        <th>Status</th>
                        <th>Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleEnrollments.map((en) => (
                        <tr key={en.id}>
                          <td><span className="list-title">{en.student_name}</span></td>
                          <td>{en.class_name || '-'}</td>
                          <td>{en.extracurricular_name}</td>
                          <td>
                            <span className="list-meta">
                              {en.enrolled_by_role === 'GURU' ? `Didaftarkan ${en.enrolled_by_name || 'Guru'}` : 'Daftar Mandiri Siswa'}
                            </span>
                          </td>
                          <td>
                            <Badge
                              tone={
                                en.status === 'APPROVED'
                                  ? 'success'
                                  : en.status === 'PENDING'
                                    ? 'warning'
                                    : 'danger'
                              }
                            >
                              {en.status}
                            </Badge>
                          </td>
                          <td>
                            <div className="actions">
                              {en.status === 'PENDING' && (
                                <>
                                  <Button
                                    variant="primary"
                                    size="sm"
                                    startIcon={<Check size={14} weight="duotone" />}
                                    onClick={() => handleReviewEnrollment(en.id, 'APPROVED')}
                                  >
                                    Setujui
                                  </Button>
                                  <Button
                                    variant="danger"
                                    size="sm"
                                    startIcon={<X size={14} weight="duotone" />}
                                    onClick={() => handleReviewEnrollment(en.id, 'REJECTED')}
                                  >
                                    Tolak
                                  </Button>
                                </>
                              )}
                              <Button
                                variant="danger"
                                size="sm"
                                startIcon={<Trash size={14} weight="duotone" />}
                                onClick={() => setConfirmTarget({ type: 'enrollment', id: en.id })}
                              >
                                Hapus
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>
          </div>
        )}
        <Modal
          open={sessionModalOpen}
          onClose={() => setSessionModalOpen(false)}
          title={sessionForm.id ? 'Edit Jadwal Khusus Ekskul' : 'Tambah Jadwal Khusus / Liburkan Sesi'}
          subtitle="Perubahan ini otomatis tampil pada kalender siswa dan pengingat latihan."
          size="md"
        >
          <form onSubmit={handleSaveSession} className="space-y-4">
            <div className="form">
              <div className="field field-full">
                <label htmlFor="ses-ekskul" className="label required">Ekstrakurikuler</label>
                <select
                  id="ses-ekskul"
                  required
                  value={sessionForm.extracurricular_id}
                  onChange={(e) => {
                    const ek = ekskuls.find((x) => x.id === e.target.value);
                    setSessionForm((p) => ({
                      ...p,
                      extracurricular_id: e.target.value,
                      location: p.location || ek?.location || '',
                      start_time: p.id ? p.start_time : (ek?.schedule_start_time || p.start_time),
                      end_time: p.id ? p.end_time : (ek?.schedule_end_time || p.end_time),
                    }));
                  }}
                  className="select"
                >
                  <option value="">-- Pilih Ekstrakurikuler --</option>
                  {ekskuls.map((ek) => (
                    <option key={ek.id} value={ek.id}>{ek.name}</option>
                  ))}
                </select>
              </div>
              <div className="field field-full">
                <label htmlFor="ses-judul" className="label">Judul Agenda (Opsional)</label>
                <input
                  id="ses-judul"
                  type="text"
                  value={sessionForm.title}
                  onChange={(e) => setSessionForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="cth: Sparring / Latihan Gabungan / Gladi Bersih"
                  className="input"
                />
              </div>
              <div className="field">
                <label htmlFor="ses-tgl" className="label required">Tanggal</label>
                <input
                  id="ses-tgl"
                  type="date"
                  required
                  value={sessionForm.session_date}
                  onChange={(e) => setSessionForm((p) => ({ ...p, session_date: e.target.value }))}
                  className="input"
                />
              </div>
              <div className="field">
                <label htmlFor="ses-lokasi" className="label">Lokasi</label>
                <input
                  id="ses-lokasi"
                  type="text"
                  value={sessionForm.location}
                  onChange={(e) => setSessionForm((p) => ({ ...p, location: e.target.value }))}
                  placeholder="cth: Lapangan / GOR"
                  className="input"
                />
              </div>
              <div className="field">
                <label htmlFor="ses-mulai" className="label">Jam Mulai</label>
                <input
                  id="ses-mulai"
                  type="time"
                  value={sessionForm.start_time}
                  onChange={(e) => setSessionForm((p) => ({ ...p, start_time: e.target.value }))}
                  className="input"
                />
              </div>
              <div className="field">
                <label htmlFor="ses-selesai" className="label">Jam Selesai</label>
                <input
                  id="ses-selesai"
                  type="time"
                  value={sessionForm.end_time}
                  onChange={(e) => setSessionForm((p) => ({ ...p, end_time: e.target.value }))}
                  className="input"
                />
              </div>
              <div className="field field-full">
                <label htmlFor="ses-catatan" className="label">Catatan untuk Siswa</label>
                <textarea
                  id="ses-catatan"
                  rows={2}
                  value={sessionForm.notes}
                  onChange={(e) => setSessionForm((p) => ({ ...p, notes: e.target.value }))}
                  placeholder="cth: Membawa sepatu olahraga / kostum latihan..."
                  className="textarea"
                />
              </div>
              <div className="field field-full">
                <label className="check flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(sessionForm.is_cancelled)}
                    onChange={(e) => setSessionForm((p) => ({ ...p, is_cancelled: e.target.checked }))}
                  />
                  <span className="text-sm">Tandai latihan pada tanggal ini diliburkan</span>
                </label>
              </div>
            </div>
            <div className="actions justify-between flex-wrap pt-2">
              <div>
                {sessionForm.id && (
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    startIcon={<Trash size={14} weight="duotone" />}
                    onClick={() => setConfirmTarget({ type: 'session', id: sessionForm.id })}
                  >
                    Hapus Jadwal Khusus
                  </Button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <Button type="button" variant="secondary" onClick={() => setSessionModalOpen(false)}>
                  Batal
                </Button>
                <Button type="submit" variant="primary" loading={savingSession} disabled={savingSession}>
                  Simpan Jadwal
                </Button>
              </div>
            </div>
          </form>
        </Modal>

        <Modal
          open={Boolean(routineDetailEvent)}
          onClose={() => setRoutineDetailEvent(null)}
          title={routineDetailEvent?.title || 'Detail Jadwal Rutin'}
          subtitle="Jadwal ini dibuat otomatis dari jadwal mingguan ekstrakurikuler."
          size="sm"
        >
          {routineDetailEvent && (
            <div className="space-y-4">
              <div className="kv-panel space-y-1.5 list-meta">
                <p className="m-0"><strong>Tanggal:</strong> {formatDateId(routineDetailEvent.start_date)}</p>
                <p className="m-0"><strong>Waktu:</strong> {routineDetailEvent.start_time} – {routineDetailEvent.end_time} WIB</p>
                <p className="m-0"><strong>Lokasi:</strong> {routineDetailEvent.location || '-'}</p>
                <p className="m-0"><strong>Pembina:</strong> {routineDetailEvent.advisor_name || '-'}</p>
                <p className="m-0">
                  <strong>Pelatih:</strong> {routineDetailEvent.coach_name || '-'}
                  {routineDetailEvent.coach_name && routineDetailEvent.coach_type === 'MANUAL' ? ' (Pelatih Luar)' : ''}
                </p>
              </div>
              <div className="actions flex-wrap justify-end">
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => openOverrideForRoutine(routineDetailEvent, true)}
                >
                  Liburkan Tanggal Ini
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => openOverrideForRoutine(routineDetailEvent, false)}
                >
                  Ubah Jam / Lokasi
                </Button>
              </div>
            </div>
          )}
        </Modal>
      </div>
    </AppShell>
  );
}

export default function EkskulPage() {
  return <EkskulContent />;
}
