'use client';

import React, { useCallback, useEffect, useMemo, useState, Suspense } from 'react';
import Link from 'next/link';
import AppShell from '@/components/AppShell';
import { tokenStorage } from '@/lib/tokenStorage';
import { DOC_TYPES, kurikulumApi } from '@/lib/kurikulumApi';

const DEFAULT_REQUIRED_TYPES = ['RPP', 'MODUL_AJAR', 'RPE'];

const CELL_STATUS_META = {
  SUBMITTED_ON_TIME: {
    label: 'Terkumpul',
    sub: 'Tepat waktu',
    badgeClass: 'bg-success-50 text-success-800 border-success-300',
  },
  SUBMITTED_LATE: {
    label: 'Terkumpul',
    sub: 'Lewat tenggat',
    badgeClass: 'bg-accent-100 text-accent-1000 border-accent-300',
  },
  DRAFT_ONLY: {
    label: 'Masih Draft',
    sub: 'Belum Publish',
    badgeClass: 'bg-accent-100 text-accent-1000 border-accent-300',
  },
  OVERDUE: {
    label: 'Belum Dibuat',
    sub: 'Terlewat',
    badgeClass: 'bg-danger-50 text-danger-500 border-[#E6B8B3]',
  },
  PENDING: {
    label: 'Belum Dibuat',
    sub: 'Menunggu',
    badgeClass: 'bg-neutral-100 text-neutral-700 border-neutral-300',
  },
};

const DOC_LABEL_MAP = Object.fromEntries(DOC_TYPES.map((d) => [d.code, d.label]));

function formatDateId(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatDateTimeId(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function toInputDate(iso) {
  if (!iso) {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().slice(0, 10);
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

function MonitoringPerangkatContent() {
  const [currentUser, setCurrentUser] = useState(null);
  const [userLoaded, setUserLoaded] = useState(false);

  const [academicYear, setAcademicYear] = useState('2026/2027');
  const [semester, setSemester] = useState('GANJIL');

  useEffect(() => {
    setCurrentUser(tokenStorage.getUser());
    const period = tokenStorage.getActivePeriod();
    if (period?.academicYear) setAcademicYear(period.academicYear);
    if (period?.semester) setSemester(period.semester);
    setUserLoaded(true);
  }, []);

  const role = String(currentUser?.roleName || currentUser?.role || '').toUpperCase();
  const canManage = ['ADMIN', 'ADMIN_RAPOR', 'ADMIN_KESISWAAN', 'WAKA_KESISWAAN', 'KESISWAAN', 'SUPER_ADMIN', 'KEPALA_SEKOLAH'].includes(role);
  const [selectedAssignmentId, setSelectedAssignmentId] = useState('');
  const [search, setSearch] = useState('');
  const [onlyIncomplete, setOnlyIncomplete] = useState(false);

  const [data, setData] = useState(null);
  const [remindersHistory, setRemindersHistory] = useState([]);
  const [activeTab, setActiveTab] = useState('matrix'); // 'matrix' | 'reminders'
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);

  const [selectedTeacherIds, setSelectedTeacherIds] = useState([]);

  // Assignment create/edit modal
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [editingAssignId, setEditingAssignId] = useState('');
  const [savingAssign, setSavingAssign] = useState(false);
  const [assignForm, setAssignForm] = useState({
    title: '',
    description: '',
    academic_year: '2026/2027',
    semester: 'GANJIL',
    required_doc_types: DEFAULT_REQUIRED_TYPES,
    target_scope: 'ALL_TEACHERS',
    target_teacher_ids: [],
    subject_code: '',
    grade_level: '',
    due_date: toInputDate(),
    require_published: true,
    is_active: true,
  });

  // Reminder modal
  const [remindModalOpen, setRemindModalOpen] = useState(false);
  const [remindTargets, setRemindTargets] = useState([]); // TeacherChecklistRow[]
  const [remindMessage, setRemindMessage] = useState('');
  const [remindSendWA, setRemindSendWA] = useState(true);
  const [sendingReminder, setSendingReminder] = useState(false);

  // Cell doc detail modal
  const [cellPreview, setCellPreview] = useState(null);

  const loadChecklist = useCallback(async () => {
    if (!userLoaded) return;
    if (!canManage) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await kurikulumApi.getMonitoringChecklist({
        assignmentId: selectedAssignmentId,
        academicYear,
        semester,
      });
      if (res?.success && res.data) {
        setData(res.data);
        const activeId = res.data.assignment?.id || '';
        if (!selectedAssignmentId && activeId) {
          setSelectedAssignmentId(activeId);
        }
        if (activeId) {
          const remRes = await kurikulumApi.listReminders(activeId);
          if (remRes?.success && Array.isArray(remRes.data)) {
            setRemindersHistory(remRes.data);
          }
        } else {
          setRemindersHistory([]);
        }
      } else {
        setBanner({ type: 'error', message: res?.error?.message || 'Gagal memuat data monitoring.' });
      }
    } finally {
      setLoading(false);
    }
  }, [userLoaded, canManage, selectedAssignmentId, academicYear, semester]);

  useEffect(() => {
    loadChecklist();
  }, [loadChecklist]);

  const activeAssignment = data?.assignment || null;
  const assignments = data?.assignments || [];
  const summary = data?.summary || {};
  const allRows = data?.rows || [];
  const teachers = data?.teachers || [];

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allRows.filter((row) => {
      if (onlyIncomplete && row.is_complete) return false;
      if (!q) return true;
      const hay = [row.teacher_name, row.nip, ...(row.course_names || [])]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [allRows, search, onlyIncomplete]);

  const incompleteRows = useMemo(() => allRows.filter((r) => !r.is_complete), [allRows]);

  const requiredDocTypes = useMemo(() => {
    const types = activeAssignment?.required_doc_types;
    return Array.isArray(types) && types.length > 0 ? types : DEFAULT_REQUIRED_TYPES;
  }, [activeAssignment]);

  const openCreateModal = (preset = false) => {
    setEditingAssignId('');
    setAssignForm({
      title: preset ? `Kelengkapan Perangkat Ajar ${semester} ${academicYear}` : '',
      description: preset
        ? 'Penugasan rutin penyusunan perangkat pembelajaran guru (RPP, Modul Ajar, RPE).'
        : '',
      academic_year: academicYear,
      semester,
      required_doc_types: DEFAULT_REQUIRED_TYPES,
      target_scope: 'ALL_TEACHERS',
      target_teacher_ids: [],
      subject_code: '',
      grade_level: '',
      due_date: toInputDate(),
      require_published: true,
      is_active: true,
    });
    setAssignModalOpen(true);
  };

  const openEditModal = () => {
    if (!activeAssignment) return;
    setEditingAssignId(activeAssignment.id);
    setAssignForm({
      title: activeAssignment.title || '',
      description: activeAssignment.description || '',
      academic_year: activeAssignment.academic_year || academicYear,
      semester: activeAssignment.semester || semester,
      required_doc_types: activeAssignment.required_doc_types || DEFAULT_REQUIRED_TYPES,
      target_scope: activeAssignment.target_scope || 'ALL_TEACHERS',
      target_teacher_ids: activeAssignment.target_teacher_ids || [],
      subject_code: activeAssignment.subject_code || '',
      grade_level: activeAssignment.grade_level || '',
      due_date: toInputDate(activeAssignment.due_date),
      require_published: Boolean(activeAssignment.require_published),
      is_active: Boolean(activeAssignment.is_active),
    });
    setAssignModalOpen(true);
  };

  const handleSaveAssignment = async (e) => {
    e.preventDefault();
    if (savingAssign) return;
    if (!assignForm.required_doc_types || assignForm.required_doc_types.length === 0) {
      setBanner({ type: 'error', message: 'Pilih minimal 1 jenis dokumen yang wajib dikumpulkan.' });
      return;
    }
    setSavingAssign(true);
    setBanner(null);
    try {
      const payload = {
        ...assignForm,
        target_teacher_ids:
          assignForm.target_scope === 'SELECTED' ? assignForm.target_teacher_ids : [],
      };
      const res = editingAssignId
        ? await kurikulumApi.updateAssignment(editingAssignId, payload)
        : await kurikulumApi.createAssignment(payload);

      if (res?.success && res.data) {
        setAssignModalOpen(false);
        setSelectedAssignmentId(res.data.id);
        setBanner({
          type: 'success',
          message: editingAssignId
            ? 'Penugasan perangkat ajar berhasil diperbarui.'
            : 'Penugasan perangkat ajar berhasil dibuat. Checklist progres guru siap dipantau.',
        });
        await loadChecklist();
      } else {
        setBanner({ type: 'error', message: res?.error?.message || 'Gagal menyimpan penugasan.' });
      }
    } finally {
      setSavingAssign(false);
    }
  };

  const handleDeleteAssignment = async () => {
    if (!activeAssignment) return;
    if (!window.confirm(`Hapus penugasan "${activeAssignment.title}" beserta log pengingatnya?`)) {
      return;
    }
    const res = await kurikulumApi.deleteAssignment(activeAssignment.id);
    if (res?.success) {
      setSelectedAssignmentId('');
      setBanner({ type: 'success', message: 'Penugasan perangkat ajar telah dihapus.' });
      await loadChecklist();
    } else {
      setBanner({ type: 'error', message: res?.error?.message || 'Gagal menghapus penugasan.' });
    }
  };

  const openReminderModal = (targets) => {
    if (!activeAssignment) return;
    const rowsToRemind = Array.isArray(targets) && targets.length > 0 ? targets : incompleteRows;
    if (rowsToRemind.length === 0) {
      setBanner({ type: 'success', message: 'Seluruh guru pada penugasan ini sudah tuntas 100%.' });
      return;
    }
    setRemindTargets(rowsToRemind);
    setRemindMessage('');
    setRemindSendWA(true);
    setRemindModalOpen(true);
  };

  const handleSendReminders = async (e) => {
    e.preventDefault();
    if (!activeAssignment || sendingReminder) return;
    setSendingReminder(true);
    setBanner(null);
    try {
      const res = await kurikulumApi.sendReminders(activeAssignment.id, {
        teacher_sso_ids: remindTargets.map((r) => r.teacher_sso_id || r.teacher_name),
        message: remindMessage.trim(),
        send_wa: remindSendWA,
      });
      if (res?.success && Array.isArray(res.data)) {
        const waSent = res.data.filter((r) => r.wa_status === 'SENT').length;
        setRemindModalOpen(false);
        setSelectedTeacherIds([]);
        setBanner({
          type: 'success',
          message: `Pengingat berhasil dikirim ke ${res.data.length} guru (Notifikasi Aplikasi: ${res.data.length}, WhatsApp terkirim: ${waSent}).`,
        });
        await loadChecklist();
      } else {
        setBanner({ type: 'error', message: res?.error?.message || 'Gagal mengirim pengingat.' });
      }
    } finally {
      setSendingReminder(false);
    }
  };

  const handleExportCSV = () => {
    if (!activeAssignment || filteredRows.length === 0) return;
    const headers = [
      'Nama Guru',
      'NIP',
      'Mata Pelajaran',
      'Selesai',
      'Total Wajib',
      'Progres (%)',
      ...requiredDocTypes.map((dt) => DOC_LABEL_MAP[dt] || dt),
      'Kekurangan',
    ];
    const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const lines = [headers.map(escapeCsv).join(',')];
    for (const row of filteredRows) {
      const cols = [
        row.teacher_name,
        row.nip || '-',
        (row.course_names || []).join('; ') || '-',
        row.completed_count,
        row.required_count,
        Math.round(row.progress_percent || 0),
        ...requiredDocTypes.map((dt) => {
          const cell = row.cells?.[dt];
          const meta = CELL_STATUS_META[cell?.status] || CELL_STATUS_META.PENDING;
          return cell?.latest_doc ? `${meta.label} (${cell.latest_doc.title})` : `${meta.label} (${meta.sub})`;
        }),
        (row.missing_doc_types || []).join(', ') || 'Lengkap',
      ];
      lines.push(cols.map(escapeCsv).join(','));
    }
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Checklist_Perangkat_Ajar_${academicYear.replace('/', '-')}_${semester}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const toggleDocTypeInForm = (code) => {
    setAssignForm((prev) => {
      const exists = prev.required_doc_types.includes(code);
      const next = exists
        ? prev.required_doc_types.filter((c) => c !== code)
        : [...prev.required_doc_types, code];
      return { ...prev, required_doc_types: next };
    });
  };

  const toggleSelectTeacher = (id) => {
    setSelectedTeacherIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllVisible = () => {
    const visibleIds = filteredRows.map((r) => r.teacher_sso_id).filter(Boolean);
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedTeacherIds.includes(id));
    setSelectedTeacherIds(allSelected ? [] : visibleIds);
  };

  if (!userLoaded) {
    return (
      <div className="rounded-xl border border-neutral-300 bg-white p-8 text-center text-xs text-neutral-700">
        Memuat sesi pengguna &amp; data monitoring...
      </div>
    );
  }

  if (!canManage) {
    return (
      <div className="rounded-xl border border-neutral-300 bg-white p-8 text-center space-y-3">
        <h1 className="text-lg font-bold text-neutral-1000">Akses Khusus Admin &amp; Kepala Sekolah</h1>
        <p className="text-xs text-neutral-700">
          Untuk melihat target penugasan dan mengunggah perangkat ajar Anda, silakan buka halaman Perangkat Ajar.
        </p>
        <Link
          href="/kurikulum/perangkat"
          className="inline-flex px-4 py-2 rounded-md bg-primary-500 text-xs font-bold text-white"
        >
          Buka Perangkat Ajar Saya
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-12">
      {/* Header */}
      <section className="rounded-xl border border-neutral-300 bg-white p-5 sm:p-6 shadow-xs flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-primary-100 text-primary-800 border border-primary-300">
              Supervisi &amp; Monitoring Kurikulum
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-secondary-100 text-secondary-1000 border border-secondary-300">
              Deteksi Otomatis Upload &amp; Editor
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-neutral-1000">
            Dashboard Checklist Penugasan Perangkat Ajar Guru
          </h1>
          <p className="text-xs text-neutral-700">
            Pantau progres pengumpulan RPP, Modul Ajar, RPE, CP/TP/ATP, Prota &amp; Promes per guru dan kirim pengingat langsung bila melewati tenggat.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            href="/kurikulum/perangkat"
            className="px-3.5 py-2 rounded-md border border-neutral-300 bg-white text-xs font-bold text-neutral-1000 hover:border-primary-500"
          >
            Buka Bank Perangkat Ajar
          </Link>
          <button
            type="button"
            onClick={() => openCreateModal(false)}
            className="px-3.5 py-2 rounded-md bg-primary-500 text-xs font-bold text-white hover:bg-primary-700 cursor-pointer"
          >
            + Buat Penugasan Baru
          </button>
          {activeAssignment && incompleteRows.length > 0 && (
            <button
              type="button"
              onClick={() => openReminderModal(incompleteRows)}
              className="px-3.5 py-2 rounded-md bg-accent-100 border border-accent-300 text-xs font-bold text-accent-1000 hover:bg-accent-200 cursor-pointer"
            >
              Ingatkan Belum Tuntas ({incompleteRows.length})
            </button>
          )}
        </div>
      </section>

      {banner && (
        <div
          className={`rounded-lg border px-4 py-3 text-xs font-semibold flex items-center justify-between gap-3 ${
            banner.type === 'success'
              ? 'border-success-300 bg-success-50 text-success-800'
              : 'border-[#E6B8B3] bg-danger-50 text-danger-500'
          }`}
        >
          <span>{banner.message}</span>
          <button type="button" onClick={() => setBanner(null)} className="underline text-[11px] font-bold cursor-pointer">
            Tutup
          </button>
        </div>
      )}

      {/* Period & Assignment Selector */}
      <section className="rounded-xl border border-neutral-300 bg-white p-4 shadow-xs flex flex-wrap items-end gap-3 justify-between">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-[10px] font-bold text-neutral-700 uppercase mb-1">Tahun Ajaran</label>
            <select
              value={academicYear}
              onChange={(e) => {
                setAcademicYear(e.target.value);
                setSelectedAssignmentId('');
              }}
              className="rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold"
            >
              <option value="2025/2026">2025/2026</option>
              <option value="2026/2027">2026/2027</option>
              <option value="2027/2028">2027/2028</option>
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-bold text-neutral-700 uppercase mb-1">Semester</label>
            <select
              value={semester}
              onChange={(e) => {
                setSemester(e.target.value);
                setSelectedAssignmentId('');
              }}
              className="rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold"
            >
              <option value="GANJIL">Semester Ganjil</option>
              <option value="GENAP">Semester Genap</option>
            </select>
          </div>
          {assignments.length > 0 && (
            <div className="min-w-[260px]">
              <label className="block text-[10px] font-bold text-neutral-700 uppercase mb-1">Pilih Penugasan Aktif</label>
              <select
                value={activeAssignment?.id || ''}
                onChange={(e) => setSelectedAssignmentId(e.target.value)}
                className="w-full rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs font-bold text-neutral-1000"
              >
                {assignments.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title} (Tenggat: {formatDateId(a.due_date)})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {activeAssignment && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                new Date() > new Date(activeAssignment.due_date)
                  ? 'bg-danger-50 text-danger-500 border-[#E6B8B3]'
                  : 'bg-primary-100 text-primary-800 border-primary-300'
              }`}
            >
              Tenggat: {formatDateId(activeAssignment.due_date)}
            </span>
            <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-neutral-100 text-neutral-700 border border-neutral-300">
              {activeAssignment.require_published ? 'Wajib PUBLISHED' : 'Draft / Published Dihitung'}
            </span>
            <button
              type="button"
              onClick={openEditModal}
              className="px-2.5 py-1 rounded-md border border-neutral-300 text-[11px] font-bold text-neutral-1000 hover:border-primary-500 cursor-pointer"
            >
              Sunting
            </button>
            <button
              type="button"
              onClick={handleDeleteAssignment}
              className="px-2.5 py-1 rounded-md border border-[#E6B8B3] bg-danger-50 text-[11px] font-bold text-danger-500 cursor-pointer"
            >
              Hapus
            </button>
          </div>
        )}
      </section>

      {loading ? (
        <div className="rounded-xl border border-neutral-300 bg-white p-10 text-center text-xs text-neutral-700">
          Memuat matriks checklist progres perangkat ajar guru...
        </div>
      ) : !activeAssignment ? (
        <section className="rounded-xl border border-dashed border-neutral-300 bg-white p-8 text-center space-y-3">
          <h2 className="text-base font-bold text-neutral-1000">
            Belum Ada Penugasan Perangkat Ajar di Periode {semester} {academicYear}
          </h2>
          <p className="text-xs text-neutral-700 max-w-xl mx-auto">
            Buat target penugasan (misalnya RPP, Modul Ajar, dan RPE) agar progres seluruh guru otomatis terlacak di dashboard checklist ini.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => openCreateModal(true)}
              className="px-4 py-2 rounded-md bg-primary-500 text-xs font-bold text-white hover:bg-primary-700 cursor-pointer"
            >
              + Buat Penugasan Standar (RPP, Modul Ajar, RPE)
            </button>
            <button
              type="button"
              onClick={() => openCreateModal(false)}
              className="px-4 py-2 rounded-md border border-neutral-300 bg-white text-xs font-bold text-neutral-1000 cursor-pointer"
            >
              Atur Penugasan Kustom
            </button>
          </div>
        </section>
      ) : (
        <>
          {/* KPI Summary Cards */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-neutral-300 bg-white p-4 shadow-xs">
              <p className="text-[11px] font-bold text-neutral-700 uppercase">Guru Tuntas 100%</p>
              <p className="mt-1 text-2xl font-extrabold text-success-800">
                {summary.complete_teachers ?? 0}{' '}
                <span className="text-sm font-semibold text-neutral-700">/ {summary.total_teachers ?? 0}</span>
              </p>
              <p className="mt-1 text-[11px] text-neutral-700">Seluruh jenis dokumen terpenuhi</p>
            </div>

            <div className="rounded-xl border border-neutral-300 bg-white p-4 shadow-xs">
              <p className="text-[11px] font-bold text-neutral-700 uppercase">Kelengkapan Kolektif</p>
              <p className="mt-1 text-2xl font-extrabold text-primary-500">
                {Math.round(summary.overall_percent || 0)}%
              </p>
              <div className="mt-2 h-2 w-full rounded-full bg-neutral-100 overflow-hidden">
                <div
                  className="h-full bg-primary-500 rounded-full transition-all"
                  style={{ width: `${Math.min(100, Math.round(summary.overall_percent || 0))}%` }}
                />
              </div>
            </div>

            <div className="rounded-xl border border-neutral-300 bg-white p-4 shadow-xs">
              <p className="text-[11px] font-bold text-neutral-700 uppercase">Belum Lengkap / Terlewat</p>
              <p className="mt-1 text-2xl font-extrabold text-danger-500">
                {summary.incomplete_teachers ?? 0}{' '}
                <span className="text-xs font-bold text-danger-500">
                  ({summary.overdue_teachers ?? 0} lewat tenggat)
                </span>
              </p>
              <p className="mt-1 text-[11px] text-neutral-700">Butuh tindak lanjut atau pengingat</p>
            </div>

            <div className="rounded-xl border border-neutral-300 bg-white p-4 shadow-xs">
              <p className="text-[11px] font-bold text-neutral-700 uppercase">Pengingat Terkirim</p>
              <p className="mt-1 text-2xl font-extrabold text-neutral-1000">
                {summary.reminders_sent_count ?? 0}
              </p>
              <p className="mt-1 text-[11px] text-neutral-700">Total notifikasi &amp; WA pada penugasan ini</p>
            </div>
          </section>

          {/* Breakdown per Jenis Dokumen */}
          {(summary.doc_type_stats || []).length > 0 && (
            <section className="rounded-xl border border-neutral-300 bg-white p-4 shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs font-bold uppercase tracking-wide text-neutral-700">
                  Progres per Jenis Dokumen ({activeAssignment.title})
                </h2>
                {activeAssignment.description && (
                  <p className="text-xs text-neutral-700">{activeAssignment.description}</p>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {summary.doc_type_stats.map((st) => (
                  <div key={st.doc_type} className="rounded-lg border border-neutral-300 p-3 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-neutral-1000">{DOC_LABEL_MAP[st.doc_type] || st.doc_type}</span>
                      <span className="font-bold text-primary-500">{Math.round(st.percent || 0)}%</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-neutral-100 overflow-hidden">
                      <div
                        className="h-full bg-primary-500 rounded-full"
                        style={{ width: `${Math.min(100, Math.round(st.percent || 0))}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[11px] text-neutral-700">
                      <span>Sudah: {st.submitted_count}/{st.target_count}</span>
                      <span>{st.draft_count > 0 ? `Draft: ${st.draft_count}` : `Belum: ${st.missing_count}`}</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* View Switcher & Filters */}
          <section className="rounded-xl border border-neutral-300 bg-white shadow-xs overflow-hidden">
            <div className="p-4 border-b border-neutral-300 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('matrix')}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer ${
                    activeTab === 'matrix'
                      ? 'bg-primary-500 text-white'
                      : 'bg-neutral-100 text-neutral-700 hover:text-neutral-1000'
                  }`}
                >
                  Matriks Checklist Guru ({filteredRows.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('reminders')}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer ${
                    activeTab === 'reminders'
                      ? 'bg-primary-500 text-white'
                      : 'bg-neutral-100 text-neutral-700 hover:text-neutral-1000'
                  }`}
                >
                  Riwayat Pengingat ({remindersHistory.length})
                </button>
              </div>

              {activeTab === 'matrix' && (
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Cari nama, NIP, mapel..."
                    className="rounded-md border border-neutral-300 px-3 py-1.5 text-xs w-52"
                  />
                  <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-1000 cursor-pointer px-2">
                    <input
                      type="checkbox"
                      checked={onlyIncomplete}
                      onChange={(e) => setOnlyIncomplete(e.target.checked)}
                    />
                    Hanya yang belum lengkap
                  </label>
                  {selectedTeacherIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        openReminderModal(
                          allRows.filter((r) => selectedTeacherIds.includes(r.teacher_sso_id))
                        )
                      }
                      className="px-3 py-1.5 rounded-md bg-accent-100 border border-accent-300 text-xs font-bold text-accent-1000 cursor-pointer"
                    >
                      Ingatkan Terpilih ({selectedTeacherIds.length})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleExportCSV}
                    className="px-3 py-1.5 rounded-md border border-neutral-300 bg-white text-xs font-bold text-neutral-1000 hover:border-primary-500 cursor-pointer"
                  >
                    Ekspor CSV
                  </button>
                </div>
              )}
            </div>

            {activeTab === 'matrix' ? (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-neutral-100 border-b border-neutral-300 text-neutral-700">
                    <tr>
                      <th className="py-3 px-3 w-8">
                        <input
                          type="checkbox"
                          onChange={toggleSelectAllVisible}
                          checked={
                            filteredRows.length > 0 &&
                            filteredRows.every((r) => selectedTeacherIds.includes(r.teacher_sso_id))
                          }
                        />
                      </th>
                      <th className="py-3 px-3 min-w-[200px]">Nama Guru &amp; Mapel</th>
                      <th className="py-3 px-3 min-w-[130px]">Progres</th>
                      {requiredDocTypes.map((dt) => (
                        <th key={dt} className="py-3 px-3 min-w-[155px]">
                          {DOC_LABEL_MAP[dt] || dt}
                        </th>
                      ))}
                      <th className="py-3 px-3 min-w-[135px] text-right">Pengingat</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-300">
                    {filteredRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={requiredDocTypes.length + 4}
                          className="py-8 text-center text-neutral-700"
                        >
                          Tidak ada guru yang cocok dengan filter pencarian.
                        </td>
                      </tr>
                    ) : (
                      filteredRows.map((row) => (
                        <tr key={row.teacher_sso_id || row.teacher_name} className="hover:bg-neutral-50 align-top">
                          <td className="py-3 px-3">
                            <input
                              type="checkbox"
                              checked={selectedTeacherIds.includes(row.teacher_sso_id)}
                              onChange={() => toggleSelectTeacher(row.teacher_sso_id)}
                            />
                          </td>
                          <td className="py-3 px-3">
                            <p className="font-bold text-neutral-1000">{row.teacher_name}</p>
                            <p className="text-[11px] text-neutral-700">
                              {row.nip ? `NIP ${row.nip}` : 'NIP -'}
                              {row.phone ? ` · WA ${row.phone}` : ' · Tanpa No WA'}
                            </p>
                            {(row.course_names || []).length > 0 && (
                              <div className="mt-1 flex flex-wrap gap-1">
                                {row.course_names.slice(0, 3).map((c) => (
                                  <span
                                    key={c}
                                    className="px-1.5 py-0.5 rounded text-[10px] bg-neutral-100 text-neutral-700 border border-neutral-300"
                                  >
                                    {c}
                                  </span>
                                ))}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex items-center justify-between font-bold mb-1">
                              <span className={row.is_complete ? 'text-success-800' : 'text-neutral-1000'}>
                                {row.completed_count}/{row.required_count}
                              </span>
                              <span className="text-[11px] text-neutral-700">
                                {Math.round(row.progress_percent || 0)}%
                              </span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-neutral-100 overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  row.is_complete
                                    ? 'bg-success-500'
                                    : row.has_overdue
                                    ? 'bg-danger-500'
                                    : 'bg-primary-500'
                                }`}
                                style={{ width: `${Math.min(100, Math.round(row.progress_percent || 0))}%` }}
                              />
                            </div>
                            {!row.is_complete && (row.missing_doc_types || []).length > 0 && (
                              <p className="mt-1 text-[10px] font-semibold text-danger-500">
                                Kurang: {row.missing_doc_types.join(', ')}
                              </p>
                            )}
                          </td>
                          {requiredDocTypes.map((dt) => {
                            const cell = row.cells?.[dt] || { status: 'PENDING' };
                            const meta = CELL_STATUS_META[cell.status] || CELL_STATUS_META.PENDING;
                            return (
                              <td key={dt} className="py-3 px-3">
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${meta.badgeClass}`}
                                >
                                  {meta.label} · {meta.sub}
                                </span>
                                {cell.latest_doc && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setCellPreview({
                                        teacherName: row.teacher_name,
                                        doc: cell.latest_doc,
                                        statusMeta: meta,
                                      })
                                    }
                                    className="mt-1 block text-left text-[11px] font-semibold text-primary-500 hover:underline line-clamp-2 cursor-pointer"
                                  >
                                    {cell.latest_doc.title}
                                  </button>
                                )}
                              </td>
                            );
                          })}
                          <td className="py-3 px-3 text-right space-y-1">
                            {row.is_complete ? (
                              <span className="inline-flex px-2.5 py-1 rounded-md bg-success-50 text-success-800 border border-success-300 text-[11px] font-bold">
                                Tuntas
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => openReminderModal([row])}
                                className="px-2.5 py-1 rounded-md bg-accent-100 border border-accent-300 text-[11px] font-bold text-accent-1000 hover:bg-accent-200 cursor-pointer"
                              >
                                Ingatkan
                              </button>
                            )}
                            {row.reminder_count > 0 && (
                              <p className="text-[10px] text-neutral-700">
                                {row.reminder_count}× diingatkan
                              </p>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-neutral-100 border-b border-neutral-300 text-neutral-700">
                    <tr>
                      <th className="py-3 px-4">Waktu Kirim</th>
                      <th className="py-3 px-4">Guru Tujuan</th>
                      <th className="py-3 px-4">Dokumen Belum Lengkap</th>
                      <th className="py-3 px-4">Pesan Pengingat</th>
                      <th className="py-3 px-4">Kanal &amp; Status WA</th>
                      <th className="py-3 px-4">Status Baca Guru</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-300">
                    {remindersHistory.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-neutral-700">
                          Belum ada pengingat yang dikirim untuk penugasan ini.
                        </td>
                      </tr>
                    ) : (
                      remindersHistory.map((rem) => (
                        <tr key={rem.id} className="align-top">
                          <td className="py-3 px-4 whitespace-nowrap text-neutral-700">
                            {formatDateTimeId(rem.sent_at)}
                            <p className="text-[10px]">Oleh: {rem.sent_by_name || 'Admin'}</p>
                          </td>
                          <td className="py-3 px-4 font-bold text-neutral-1000">
                            {rem.teacher_name}
                            {rem.teacher_phone && (
                              <p className="text-[10px] font-normal text-neutral-700">{rem.teacher_phone}</p>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex flex-wrap gap-1">
                              {(rem.missing_doc_types || []).map((m) => (
                                <span
                                  key={m}
                                  className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-danger-50 text-danger-500 border border-[#E6B8B3]"
                                >
                                  {m}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="py-3 px-4 max-w-md text-neutral-1000">{rem.message}</td>
                          <td className="py-3 px-4">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-secondary-100 text-secondary-1000">
                              {rem.channel}
                            </span>
                            <p className="mt-1 text-[10px] text-neutral-700">
                              WA: <strong>{rem.wa_status}</strong>
                              {rem.wa_error ? ` (${rem.wa_error})` : ''}
                            </p>
                          </td>
                          <td className="py-3 px-4">
                            {rem.read_at ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-success-50 text-success-800 border border-success-300">
                                Dibaca {formatDateTimeId(rem.read_at)}
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-neutral-100 text-neutral-700 border border-neutral-300">
                                Belum dibaca
                              </span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      {/* Modal Buat/Edit Penugasan */}
      {assignModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveAssignment}
            className="w-full max-w-2xl rounded-xl border border-neutral-300 bg-white p-6 space-y-4 my-8"
          >
            <div className="flex items-center justify-between border-b border-neutral-300 pb-3">
              <h3 className="text-base font-bold text-neutral-1000">
                {editingAssignId ? 'Sunting Penugasan Perangkat Ajar' : 'Buat Penugasan Perangkat Ajar Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setAssignModalOpen(false)}
                className="text-xs font-bold text-neutral-700 hover:text-neutral-1000 cursor-pointer"
              >
                Tutup
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                  Judul Penugasan
                </label>
                <input
                  type="text"
                  required
                  value={assignForm.title}
                  onChange={(e) => setAssignForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="Contoh: Pengumpulan RPP, Modul Ajar & RPE Semester Ganjil"
                  className="w-full rounded-md border border-neutral-300 px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">Tahun Ajaran</label>
                <select
                  value={assignForm.academic_year}
                  onChange={(e) => setAssignForm((p) => ({ ...p, academic_year: e.target.value }))}
                  className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-xs"
                >
                  <option value="2025/2026">2025/2026</option>
                  <option value="2026/2027">2026/2027</option>
                  <option value="2027/2028">2027/2028</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">Semester</label>
                <select
                  value={assignForm.semester}
                  onChange={(e) => setAssignForm((p) => ({ ...p, semester: e.target.value }))}
                  className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-xs"
                >
                  <option value="GANJIL">Semester Ganjil</option>
                  <option value="GENAP">Semester Genap</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">Tenggat Waktu</label>
                <input
                  type="date"
                  required
                  value={assignForm.due_date}
                  onChange={(e) => setAssignForm((p) => ({ ...p, due_date: e.target.value }))}
                  className="w-full rounded-md border border-neutral-300 px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">Sasaran Guru</label>
                <select
                  value={assignForm.target_scope}
                  onChange={(e) => setAssignForm((p) => ({ ...p, target_scope: e.target.value }))}
                  className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-xs"
                >
                  <option value="ALL_TEACHERS">Semua Guru</option>
                  <option value="SELECTED">Pilih Guru Tertentu</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                  Jenis Dokumen yang Diwajibkan
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {DOC_TYPES.map((dt) => {
                    const checked = assignForm.required_doc_types.includes(dt.code);
                    return (
                      <label
                        key={dt.code}
                        className={`flex items-center gap-2 rounded-md border px-2.5 py-2 text-xs font-semibold cursor-pointer ${
                          checked
                            ? 'border-primary-500 bg-primary-50 text-primary-800'
                            : 'border-neutral-300 bg-white text-neutral-1000'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleDocTypeInForm(dt.code)}
                        />
                        <span>{dt.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {assignForm.target_scope === 'SELECTED' && (
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                    Pilih Guru Target ({assignForm.target_teacher_ids.length} dipilih)
                  </label>
                  <div className="max-h-40 overflow-y-auto rounded-md border border-neutral-300 p-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {teachers.map((t) => {
                      const tId = t.id || t.ID || t.full_name || t.FullName;
                      const tName = t.full_name || t.FullName;
                      const checked = assignForm.target_teacher_ids.includes(tId);
                      return (
                        <label key={tId} className="flex items-center gap-2 text-xs cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setAssignForm((p) => ({
                                ...p,
                                target_teacher_ids: checked
                                  ? p.target_teacher_ids.filter((x) => x !== tId)
                                  : [...p.target_teacher_ids, tId],
                              }))
                            }
                          />
                          <span className="truncate">{tName}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">Catatan / Instruksi</label>
                <textarea
                  rows={2}
                  value={assignForm.description}
                  onChange={(e) => setAssignForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Arahan singkat untuk guru..."
                  className="w-full rounded-md border border-neutral-300 px-3 py-2 text-xs"
                />
              </div>

              <div className="sm:col-span-2 flex flex-wrap gap-4 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-neutral-1000 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={assignForm.require_published}
                    onChange={(e) => setAssignForm((p) => ({ ...p, require_published: e.target.checked }))}
                  />
                  Wajib berstatus PUBLISHED (dokumen masih Draft ditandai belum tuntas)
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-neutral-1000 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={assignForm.is_active}
                    onChange={(e) => setAssignForm((p) => ({ ...p, is_active: e.target.checked }))}
                  />
                  Tampilkan sebagai penugasan aktif ke guru
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-neutral-300">
              <button
                type="button"
                onClick={() => setAssignModalOpen(false)}
                className="px-4 py-2 rounded-md border border-neutral-300 text-xs font-bold text-neutral-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingAssign}
                className="px-4 py-2 rounded-md bg-primary-500 text-xs font-bold text-white hover:bg-primary-700 disabled:opacity-60 cursor-pointer"
              >
                {savingAssign ? 'Menyimpan...' : editingAssignId ? 'Simpan Perubahan' : 'Terbitkan Penugasan'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Kirim Pengingat */}
      {remindModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSendReminders}
            className="w-full max-w-lg rounded-xl border border-neutral-300 bg-white p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-neutral-300 pb-3">
              <h3 className="text-base font-bold text-neutral-1000">
                Kirim Pengingat Perangkat Ajar ({remindTargets.length} Guru)
              </h3>
              <button
                type="button"
                onClick={() => setRemindModalOpen(false)}
                className="text-xs font-bold text-neutral-700 cursor-pointer"
              >
                Tutup
              </button>
            </div>

            <div className="max-h-36 overflow-y-auto rounded-lg border border-neutral-300 bg-neutral-50 p-3 space-y-1.5 text-xs">
              {remindTargets.map((r) => (
                <div key={r.teacher_sso_id || r.teacher_name} className="flex items-center justify-between gap-2">
                  <span className="font-bold text-neutral-1000 truncate">{r.teacher_name}</span>
                  <span className="text-[11px] font-semibold text-danger-500 shrink-0">
                    Kurang: {(r.missing_doc_types || []).join(', ') || '-'}
                  </span>
                </div>
              ))}
            </div>

            <div>
              <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                Pesan Tambahan (Opsional)
              </label>
              <textarea
                rows={3}
                value={remindMessage}
                onChange={(e) => setRemindMessage(e.target.value)}
                placeholder="Kosongkan untuk menggunakan pesan otomatis berisi daftar dokumen yang belum dibuat dan tenggat waktu."
                className="w-full rounded-md border border-neutral-300 px-3 py-2 text-xs"
              />
            </div>

            <label className="flex items-center gap-2 text-xs font-semibold text-neutral-1000 cursor-pointer">
              <input
                type="checkbox"
                checked={remindSendWA}
                onChange={(e) => setRemindSendWA(e.target.checked)}
              />
              <span>
                Kirim juga via WhatsApp Gateway ({remindTargets.filter((r) => Boolean(r.phone)).length}/{remindTargets.length} guru punya nomor WA)
              </span>
            </label>

            <div className="flex justify-end gap-2 pt-2 border-t border-neutral-300">
              <button
                type="button"
                onClick={() => setRemindModalOpen(false)}
                className="px-4 py-2 rounded-md border border-neutral-300 text-xs font-bold text-neutral-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={sendingReminder}
                className="px-4 py-2 rounded-md bg-primary-500 text-xs font-bold text-white hover:bg-primary-700 disabled:opacity-60 cursor-pointer"
              >
                {sendingReminder ? 'Mengirim...' : 'Kirim Pengingat Sekarang'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Detail Dokumen Sel */}
      {cellPreview && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl border border-neutral-300 bg-white p-6 space-y-4">
            <div className="flex items-start justify-between gap-2 border-b border-neutral-300 pb-3">
              <div>
                <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold border ${cellPreview.statusMeta.badgeClass}`}>
                  {cellPreview.doc.doc_type} · {cellPreview.statusMeta.label} ({cellPreview.statusMeta.sub})
                </span>
                <h3 className="mt-1.5 text-sm font-bold text-neutral-1000">{cellPreview.doc.title}</h3>
                <p className="text-[11px] text-neutral-700">
                  Guru: {cellPreview.teacherName} · {cellPreview.doc.subject_name || '-'} Kelas {cellPreview.doc.grade_level}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCellPreview(null)}
                className="text-xs font-bold text-neutral-700 cursor-pointer"
              >
                Tutup
              </button>
            </div>

            <div className="text-xs text-neutral-700 space-y-1">
              <p>Status Dokumen: <strong className="text-neutral-1000">{cellPreview.doc.status}</strong></p>
              <p>Terakhir Diperbarui: <strong className="text-neutral-1000">{formatDateTimeId(cellPreview.doc.updated_at)}</strong></p>
              <p>
                Sumber:{' '}
                <strong className="text-neutral-1000">
                  {cellPreview.doc.is_uploaded ? 'File Terunggah Langsung' : 'Editor Modular / AI e-Rapor'}
                </strong>
              </p>
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-neutral-300">
              {cellPreview.doc.is_uploaded ? (
                <button
                  type="button"
                  onClick={() => kurikulumApi.downloadUploadedFile(cellPreview.doc.id, cellPreview.doc.title)}
                  className="px-4 py-2 rounded-md bg-primary-500 text-xs font-bold text-white hover:bg-primary-700 cursor-pointer"
                >
                  Unduh File Lampiran
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => kurikulumApi.downloadExport(cellPreview.doc.id, 'html', cellPreview.doc.title)}
                    className="px-3.5 py-2 rounded-md border border-neutral-300 text-xs font-bold text-neutral-1000 cursor-pointer"
                  >
                    Pratinjau / Cetak PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => kurikulumApi.downloadExport(cellPreview.doc.id, 'docx', cellPreview.doc.title)}
                    className="px-3.5 py-2 rounded-md bg-primary-500 text-xs font-bold text-white cursor-pointer"
                  >
                    Unduh DOCX
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function MonitoringPerangkatPage() {
  return (
    <AppShell>
      <Suspense
        fallback={
          <div className="rounded-xl border border-neutral-300 bg-white p-8 text-center text-xs text-neutral-700">
            Memuat halaman monitoring perangkat ajar...
          </div>
        }
      >
        <MonitoringPerangkatContent />
      </Suspense>
    </AppShell>
  );
}
