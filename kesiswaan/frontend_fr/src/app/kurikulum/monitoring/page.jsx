'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import {
  BellRinging,
  BookOpen,
  CalendarBlank,
  ChartBar,
  CheckCircle,
  ClockCountdown,
  DownloadSimple,
  FileText,
  LockKey,
  PaperPlaneTilt,
  PencilSimple,
  Plus,
  Printer,
  Table,
  Trash,
} from '@phosphor-icons/react';
import AppShell from '@/components/AppShell';
import ConfirmModal from '@/components/ConfirmModal';
import LoadingSkeleton from '@/components/LoadingSkeleton';
import Modal from '@/components/Modal';
import { CountUpNumber, useRevealOnScroll } from '@/components/MotionPrimitives';
import Toast from '@/components/Toast';
import { Badge, Button, PageHeader, Panel, StatCard, Tile } from '@/components/ui';
import { tokenStorage } from '@/lib/tokenStorage';
import { kurikulumApi } from '@/lib/kurikulumApi';

const CELL_STATUS_META = {
  SUBMITTED_ON_TIME: {
    label: 'Selesai',
    sub: 'Tepat waktu',
    tone: 'success',
  },
  SUBMITTED_LATE: {
    label: 'Terlambat',
    sub: 'Lewat tenggat',
    tone: 'warning',
  },
  DRAFT_ONLY: {
    label: 'Masih Draf',
    sub: 'Belum diterbitkan',
    tone: 'warning',
  },
  OVERDUE: {
    label: 'Terlambat',
    sub: 'Belum dibuat (lewat tenggat)',
    tone: 'danger',
  },
  PENDING: {
    label: 'Belum Dibuat',
    sub: 'Belum ada dokumen',
    tone: 'primary',
  },
};

const DOC_TYPE_TONES = {
  RPP: 'primary',
  MODUL_AJAR: 'info',
  BEDAH_CP: 'primary',
  LKPD: 'info',
  RPE: 'warning',
  PROTA: 'warning',
  PROMES: 'warning',
  CP: 'success',
  TP: 'success',
  ATP: 'success',
};

function RevealBlock({ index = 0, className = '', children }) {
  const { ref, visible } = useRevealOnScroll(0.05);
  const delayClass = `reveal-d${Math.min(index, 11)}`;
  return (
    <div ref={ref} className={`reveal ${visible ? 'is-visible' : ''} ${delayClass} ${className}`.trim()}>
      {children}
    </div>
  );
}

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
  const [kurikulumMeta, setKurikulumMeta] = useState(null);
  const [metaLoaded, setMetaLoaded] = useState(false);

  const [academicYear, setAcademicYear] = useState('');
  const [semester, setSemester] = useState('');

  useEffect(() => {
    setCurrentUser(tokenStorage.getUser());
    setUserLoaded(true);

    kurikulumApi
      .getMeta()
      .then((res) => {
        if (res?.success && res.data) {
          const meta = res.data;
          setKurikulumMeta(meta);
          const ay = meta.active_period?.academic_year || '';
          const sem = meta.active_period?.semester || '';
          if (ay) setAcademicYear(ay);
          if (sem) setSemester(sem);
          setAssignForm((prev) => ({
            ...prev,
            academic_year: ay || prev.academic_year,
            semester: sem || prev.semester,
            required_doc_types:
              Array.isArray(meta.default_required_doc_types) &&
              meta.default_required_doc_types.length > 0
                ? meta.default_required_doc_types
                : prev.required_doc_types,
          }));
        } else if (res?.error?.message) {
          setBanner({ type: 'error', message: res.error.message });
        }
      })
      .catch(() => {
        setBanner({ type: 'error', message: 'Gagal terhubung ke server backend Kurikulum.' });
      })
      .finally(() => {
        setMetaLoaded(true);
      });
  }, []);

  const docTypes = useMemo(() => kurikulumMeta?.doc_types || [], [kurikulumMeta]);
  const docLabelMap = useMemo(
    () => Object.fromEntries(docTypes.map((d) => [d.code, d.label])),
    [docTypes]
  );
  const defaultRequiredTypes = useMemo(
    () => kurikulumMeta?.default_required_doc_types || [],
    [kurikulumMeta]
  );
  const semesters = useMemo(() => kurikulumMeta?.semesters || [], [kurikulumMeta]);
  const academicYears = useMemo(() => {
    const list = Array.isArray(kurikulumMeta?.academic_years) ? kurikulumMeta.academic_years : [];
    return academicYear && !list.includes(academicYear) ? [academicYear, ...list] : list;
  }, [kurikulumMeta, academicYear]);

  const role = String(currentUser?.roleName || currentUser?.role || '').toUpperCase();
  const isReadOnlyPrincipal = role.includes('KEPALA');
  const canManage = [
    'ADMIN',
    'WAKA_KURIKULUM',
    'ADMIN_RAPOR',
    'ADMIN_KESISWAAN',
    'WAKA_KESISWAAN',
    'KESISWAAN',
    'SUPER_ADMIN',
    'KEPALA_SEKOLAH',
  ].includes(role);
  const canEditAssignments = canManage && !isReadOnlyPrincipal;
  const [selectedAssignmentId, setSelectedAssignmentId] = useState('');
  const [search, setSearch] = useState('');
  const [onlyIncomplete, setOnlyIncomplete] = useState(false);

  const [data, setData] = useState(null);
  const [remindersHistory, setRemindersHistory] = useState([]);
  const [activeTab, setActiveTab] = useState('matrix'); // 'matrix' | 'reminders'
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);
  const [deleteTargetAssign, setDeleteTargetAssign] = useState(null);
  const [deletingAssign, setDeletingAssign] = useState(false);

  const [selectedTeacherIds, setSelectedTeacherIds] = useState([]);

  // Assignment create/edit modal
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [editingAssignId, setEditingAssignId] = useState('');
  const [savingAssign, setSavingAssign] = useState(false);
  const [assignForm, setAssignForm] = useState({
    title: '',
    description: '',
    academic_year: '',
    semester: '',
    required_doc_types: [],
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

  const loadChecklist = useCallback(async (overrideAssignmentId) => {
    if (!userLoaded || !metaLoaded) return;
    if (!canManage) {
      setLoading(false);
      return;
    }
    const targetAssignId =
      overrideAssignmentId !== undefined ? overrideAssignmentId : selectedAssignmentId;
    setLoading(true);
    try {
      const res = await kurikulumApi.getMonitoringChecklist({
        assignmentId: targetAssignId,
        academicYear,
        semester,
      });
      if (res?.success && res.data) {
        setData(res.data);
        const activeId = res.data.assignment?.id || '';
        if (activeId !== selectedAssignmentId) {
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
  }, [userLoaded, metaLoaded, canManage, selectedAssignmentId, academicYear, semester]);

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
    return Array.isArray(types) && types.length > 0 ? types : defaultRequiredTypes;
  }, [activeAssignment, defaultRequiredTypes]);

  const openCreateModal = (preset = false) => {
    setEditingAssignId('');
    setAssignForm({
      title: preset ? `Kelengkapan Perangkat Ajar ${semester} ${academicYear}` : '',
      description: preset
        ? 'Penugasan rutin penyusunan perangkat pembelajaran guru.'
        : '',
      academic_year: academicYear,
      semester,
      required_doc_types: defaultRequiredTypes,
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

  const openEditModal = (targetAssign = activeAssignment) => {
    const item = targetAssign || activeAssignment;
    if (!item) return;
    setEditingAssignId(item.id);
    setAssignForm({
      title: item.title || '',
      description: item.description || '',
      academic_year: item.academic_year || academicYear,
      semester: item.semester || semester,
      required_doc_types: item.required_doc_types || defaultRequiredTypes,
      target_scope: item.target_scope || 'ALL_TEACHERS',
      target_teacher_ids: item.target_teacher_ids || [],
      subject_code: item.subject_code || '',
      grade_level: item.grade_level || '',
      due_date: toInputDate(item.due_date),
      require_published: Boolean(item.require_published),
      is_active: Boolean(item.is_active),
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
        await loadChecklist(res.data.id);
      } else {
        setBanner({ type: 'error', message: res?.error?.message || 'Gagal menyimpan penugasan.' });
      }
    } finally {
      setSavingAssign(false);
    }
  };

  const handleDeleteAssignment = async () => {
    if (!deleteTargetAssign || deletingAssign) return;
    setDeletingAssign(true);
    setBanner(null);
    try {
      const deletedId = deleteTargetAssign.id;
      const deletedTitle = deleteTargetAssign.title;
      const res = await kurikulumApi.deleteAssignment(deletedId);
      if (res?.success) {
        setDeleteTargetAssign(null);
        const nextSelectedId = selectedAssignmentId === deletedId ? '' : selectedAssignmentId;
        setSelectedAssignmentId(nextSelectedId);
        setBanner({ type: 'success', message: `Penugasan "${deletedTitle}" berhasil dihapus.` });
        await loadChecklist(nextSelectedId);
      } else {
        setDeleteTargetAssign(null);
        setBanner({ type: 'error', message: res?.error?.message || 'Gagal menghapus penugasan.' });
      }
    } finally {
      setDeletingAssign(false);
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
      ...requiredDocTypes.map((dt) => docLabelMap[dt] || dt),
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
      <div className="page">
        <LoadingSkeleton label="Memuat sesi pengguna & data monitoring..." />
      </div>
    );
  }

  if (!canManage) {
    return (
      <div className="page">
        <Panel
          title="Akses Khusus Admin & Kepala Sekolah"
          icon={<LockKey size={20} weight="duotone" aria-hidden="true" />}
        >
          <p className="hint">
            Untuk melihat target penugasan dan mengunggah perangkat ajar Anda, silakan buka halaman Perangkat Ajar.
          </p>
          <div className="actions">
            <Button
              variant="primary"
              href="/kurikulum/perangkat"
            >
              Buka Perangkat Ajar Saya
            </Button>
          </div>
        </Panel>
      </div>
    );
  }

  return (
    <div className="page">
      <Toast banner={banner} onClose={setBanner} />
      <ConfirmModal
        isOpen={Boolean(deleteTargetAssign)}
        isDanger={true}
        isLoading={deletingAssign}
        title="Hapus Penugasan Perangkat Ajar?"
        message={`Hapus penugasan "${deleteTargetAssign?.title || ''}" beserta seluruh log pengingatnya?`}
        confirmText={deletingAssign ? 'Menghapus...' : 'Ya, Hapus'}
        cancelText="Batal"
        onCancel={() => !deletingAssign && setDeleteTargetAssign(null)}
        onConfirm={handleDeleteAssignment}
      />

      {/* Header */}
      <PageHeader
        badge={isReadOnlyPrincipal ? 'Mode Pantau Kepala Sekolah (Lihat Saja)' : 'Supervisi & Monitoring Kurikulum'}
        category="kurikulum"
        title="Dashboard Checklist Penugasan Perangkat Ajar Guru"
        keyword="Perangkat Ajar"
        subtitle="Kelola penugasan resmi perangkat ajar, pantau progres checklist guru, dan kirim pengingat bila melewati tenggat."
        actions={
          <>
            {canEditAssignments && (
              <Button
                variant="primary"
                onClick={() => openCreateModal(false)}
                startIcon={<Plus size={16} weight="duotone" aria-hidden="true" />}
              >
                Buat Penugasan Baru
              </Button>
            )}
            {canEditAssignments && activeAssignment && incompleteRows.length > 0 && (
              <Button
                variant="secondary"
                onClick={() => openReminderModal(incompleteRows)}
                startIcon={<BellRinging size={16} weight="duotone" aria-hidden="true" />}
              >
                Ingatkan Belum Tuntas ({incompleteRows.length})
              </Button>
            )}
          </>
        }
      />

      {/* Period & Assignment Selector */}
      <Panel
        title="Periode & Penugasan Aktif"
        icon={<CalendarBlank size={20} weight="duotone" aria-hidden="true" />}
      >
        <div className="form">
          <div className="field">
            <label className="label">Tahun Ajaran</label>
            <select
              value={academicYear}
              onChange={(e) => {
                setAcademicYear(e.target.value);
                setSelectedAssignmentId('');
              }}
              className="select"
            >
              {academicYears.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label className="label">Semester</label>
            <select
              value={semester}
              onChange={(e) => {
                setSemester(e.target.value);
                setSelectedAssignmentId('');
              }}
              className="select"
            >
              {semesters.map((sm) => (
                <option key={sm.code} value={sm.code}>
                  {sm.label}
                </option>
              ))}
            </select>
          </div>
          {assignments.length > 0 && (
            <div className="field">
              <label className="label">Pilih Penugasan Aktif</label>
              <select
                value={activeAssignment?.id || ''}
                onChange={(e) => setSelectedAssignmentId(e.target.value)}
                className="select"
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

        {assignments.length > 0 && (
          <div className="list">
            {assignments.map((a) => {
              const isSelected = activeAssignment?.id === a.id;
              const isPastDue = new Date() > new Date(a.due_date);
              return (
                <div
                  key={a.id}
                  className={`list-item ${isSelected ? 'border border-[var(--primary)] bg-[var(--primary-soft)]' : 'border border-[var(--border)]'}`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="actions">
                      <span className="list-title">{a.title}</span>
                      {isSelected && <Badge tone="primary">Dipilih</Badge>}
                      <Badge tone={isPastDue ? 'danger' : 'info'}>
                        Tenggat: {formatDateId(a.due_date)}
                      </Badge>
                      <Badge tone="primary">
                        {(a.required_doc_types || []).length} dok. wajib
                      </Badge>
                      <Badge tone={a.require_published ? 'warning' : 'success'}>
                        {a.require_published ? 'Wajib PUBLISHED' : 'Draft / Published'}
                      </Badge>
                    </div>
                  </div>
                  <div className="actions shrink-0">
                    {!isSelected && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setSelectedAssignmentId(a.id)}
                      >
                        Pilih
                      </Button>
                    )}
                    {canEditAssignments && (
                      <>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => openEditModal(a)}
                          startIcon={<PencilSimple size={14} weight="duotone" aria-hidden="true" />}
                        >
                          Sunting
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => setDeleteTargetAssign(a)}
                          startIcon={<Trash size={14} weight="duotone" aria-hidden="true" />}
                        >
                          Hapus
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Panel>

      {loading ? (
        <LoadingSkeleton label="Memuat matriks checklist progres perangkat ajar guru..." />
      ) : !activeAssignment ? (
        <Panel>
          <Tile tone="primary" className="text-center py-8 space-y-3">
            <h2 className="card-title m-0">
              Belum Ada Penugasan Resmi di Periode {semester} {academicYear}
            </h2>
            <p className="hint max-w-xl mx-auto">
              Buat penugasan resmi untuk menetapkan daftar dokumen wajib, tenggat waktu, dan mengirim pengingat WhatsApp/notifikasi kepada guru. Arsip dokumen guru tersedia pada menu Perangkat Pembelajaran.
            </p>
            {canEditAssignments && (
              <div className="actions justify-center">
                <Button
                  variant="primary"
                  onClick={() => openCreateModal(true)}
                  startIcon={<Plus size={16} weight="duotone" aria-hidden="true" />}
                >
                  Buat Penugasan Standar ({defaultRequiredTypes.map((dt) => docLabelMap[dt] || dt).join(', ')})
                </Button>
              </div>
            )}
          </Tile>
        </Panel>
      ) : (
        <>
          {/* KPI Summary Cards */}
          <section className="stats-grid">
            <StatCard
              label="Guru Tuntas 100%"
              value={summary.complete_teachers ?? 0}
              hint={`Dari ${summary.total_teachers ?? 0} guru · Seluruh jenis dokumen terpenuhi`}
              tone="success"
              icon={<CheckCircle size={24} weight="duotone" aria-hidden="true" />}
            />

            <StatCard
              label="Kelengkapan Kolektif (%)"
              value={Math.round(summary.overall_percent || 0)}
              hint="Persentase kelengkapan seluruh target guru"
              tone="info"
              icon={<ChartBar size={24} weight="duotone" aria-hidden="true" />}
            />

            <StatCard
              label="Belum Lengkap / Terlewat"
              value={summary.incomplete_teachers ?? 0}
              hint={`${summary.overdue_teachers ?? 0} lewat tenggat · Butuh tindak lanjut atau pengingat`}
              tone={(summary.overdue_teachers ?? 0) > 0 ? 'danger' : 'warning'}
              icon={<ClockCountdown size={24} weight="duotone" aria-hidden="true" />}
            />

            <StatCard
              label="Pengingat Terkirim"
              value={summary.reminders_sent_count ?? 0}
              hint="Total notifikasi & WA pada penugasan ini"
              tone="primary"
              icon={<BellRinging size={24} weight="duotone" aria-hidden="true" />}
            />
          </section>

          {/* Breakdown per Jenis Dokumen */}
          {(summary.doc_type_stats || []).length > 0 && (
            <Panel
              title={`Progres per Jenis Dokumen (${activeAssignment.title})`}
              subtitle={activeAssignment.description}
              icon={<BookOpen size={20} weight="duotone" aria-hidden="true" />}
            >
              <div className="stats-grid">
                {summary.doc_type_stats.map((st, idx) => {
                  const dtTone = DOC_TYPE_TONES[st.doc_type] || 'primary';
                  const pct = Math.round(st.percent || 0);
                  return (
                    <RevealBlock key={st.doc_type} index={idx}>
                      <Tile tone={dtTone} className="space-y-2 h-full">
                        <div className="flex items-center justify-between gap-2">
                          <span className="list-title">{docLabelMap[st.doc_type] || st.doc_type}</span>
                          <Badge tone={dtTone}>
                            <CountUpNumber value={pct} />%
                          </Badge>
                        </div>
                        <progress
                          className="progress"
                          max={100}
                          value={Math.min(100, pct)}
                        />
                        <div className="flex justify-between gap-2">
                          <span className="hint">
                            Sudah: {st.submitted_count}/{st.target_count}
                          </span>
                          <span className="hint">
                            {st.draft_count > 0 ? `Draft: ${st.draft_count}` : `Belum: ${st.missing_count}`}
                          </span>
                        </div>
                      </Tile>
                    </RevealBlock>
                  );
                })}
              </div>
            </Panel>
          )}

          {/* View Switcher & Filters */}
          <Panel
            title="Matriks Checklist & Riwayat Pengingat"
            icon={<Table size={20} weight="duotone" aria-hidden="true" />}
            action={
              activeTab === 'matrix' && (
                <div className="toolbar">
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Cari nama, NIP, mapel..."
                    aria-label="Cari nama, NIP, atau mata pelajaran guru"
                    className="input"
                  />
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={onlyIncomplete}
                      onChange={(e) => setOnlyIncomplete(e.target.checked)}
                    />
                    <span>Hanya yang belum lengkap</span>
                  </label>
                  {selectedTeacherIds.length > 0 && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        openReminderModal(
                          allRows.filter((r) => selectedTeacherIds.includes(r.teacher_sso_id))
                        )
                      }
                      startIcon={<BellRinging size={14} weight="duotone" aria-hidden="true" />}
                    >
                      Ingatkan Terpilih ({selectedTeacherIds.length})
                    </Button>
                  )}
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleExportCSV}
                    startIcon={<DownloadSimple size={14} weight="duotone" aria-hidden="true" />}
                  >
                    Ekspor CSV
                  </Button>
                </div>
              )
            }
          >
            <div className="tabs">
              <button
                type="button"
                onClick={() => setActiveTab('matrix')}
                className={`tab ${activeTab === 'matrix' ? 'is-active' : ''}`}
              >
                <Table size={16} weight="duotone" aria-hidden="true" />
                <span>Matriks Checklist Guru ({filteredRows.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('reminders')}
                className={`tab ${activeTab === 'reminders' ? 'is-active' : ''}`}
              >
                <BellRinging size={16} weight="duotone" aria-hidden="true" />
                <span>Riwayat Pengingat ({remindersHistory.length})</span>
              </button>
            </div>

            {activeTab === 'matrix' ? (
              <div className="table-wrap shadow-none border border-[var(--border)]">
                <table className="table">
                  <thead>
                    <tr>
                      <th className="w-8">
                        <input
                          type="checkbox"
                          aria-label="Pilih semua guru yang tampil"
                          onChange={toggleSelectAllVisible}
                          checked={
                            filteredRows.length > 0 &&
                            filteredRows.every((r) => selectedTeacherIds.includes(r.teacher_sso_id))
                          }
                        />
                      </th>
                      <th className="min-w-[200px]">Nama Guru &amp; Mapel</th>
                      <th className="min-w-[130px]">Progres</th>
                      {requiredDocTypes.map((dt) => (
                        <th key={dt} className="min-w-[155px]">
                          {docLabelMap[dt] || dt}
                        </th>
                      ))}
                      <th className="min-w-[135px]">Pengingat</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRows.length === 0 ? (
                      <tr>
                        <td colSpan={requiredDocTypes.length + 4}>
                          <Tile tone="primary" className="text-center my-2">
                            Tidak ada guru yang cocok dengan filter pencarian.
                          </Tile>
                        </td>
                      </tr>
                    ) : (
                      filteredRows.map((row) => (
                        <tr key={row.teacher_sso_id || row.teacher_name} className="is-hover">
                          <td>
                            <input
                              type="checkbox"
                              aria-label={`Pilih ${row.teacher_name}`}
                              checked={selectedTeacherIds.includes(row.teacher_sso_id)}
                              onChange={() => toggleSelectTeacher(row.teacher_sso_id)}
                            />
                          </td>
                          <td>
                            <p className="list-title">{row.teacher_name}</p>
                            <p className="list-meta">
                              {row.nip ? `NIP ${row.nip}` : 'NIP -'}
                              {row.phone ? ` · WA ${row.phone}` : ' · Tanpa No WA'}
                            </p>
                            {(row.course_names || []).length > 0 && (
                              <div className="actions mt-1">
                                {row.course_names.slice(0, 3).map((c) => (
                                  <Badge key={c} tone="info">
                                    {c}
                                  </Badge>
                                ))}
                              </div>
                            )}
                          </td>
                          <td>
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <span className="list-title">
                                {row.completed_count}/{row.required_count}
                              </span>
                              <span className="list-meta">{Math.round(row.progress_percent || 0)}%</span>
                            </div>
                            <progress
                              className={`progress ${row.is_complete ? 'progress-success' : ''}`}
                              max={100}
                              value={Math.min(100, Math.round(row.progress_percent || 0))}
                            />
                            {!row.is_complete && (row.missing_doc_types || []).length > 0 && (
                              <p className="error mt-1">Kurang: {row.missing_doc_types.join(', ')}</p>
                            )}
                          </td>
                          {requiredDocTypes.map((dt) => {
                            const cell = row.cells?.[dt] || { status: 'PENDING' };
                            const meta = CELL_STATUS_META[cell.status] || CELL_STATUS_META.PENDING;
                            return (
                              <td key={dt}>
                                <Badge tone={meta.tone}>
                                  {meta.label} · {meta.sub}
                                </Badge>
                                {cell.latest_doc && (
                                  <div className="mt-1">
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      onClick={() =>
                                        setCellPreview({
                                          teacherName: row.teacher_name,
                                          doc: cell.latest_doc,
                                          statusMeta: meta,
                                        })
                                      }
                                      className="max-w-[180px]"
                                      title={cell.latest_doc.title}
                                      startIcon={<FileText size={14} weight="duotone" aria-hidden="true" />}
                                    >
                                      <span className="truncate">{cell.latest_doc.title}</span>
                                    </Button>
                                  </div>
                                )}
                              </td>
                            );
                          })}
                          <td>
                            <div className="space-y-1">
                              {row.is_complete ? (
                                <Badge tone="success">Tuntas</Badge>
                              ) : (
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => openReminderModal([row])}
                                  startIcon={<BellRinging size={14} weight="duotone" aria-hidden="true" />}
                                >
                                  Ingatkan
                                </Button>
                              )}
                              {row.reminder_count > 0 && (
                                <p className="list-meta">{row.reminder_count}× diingatkan</p>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="table-wrap shadow-none border border-[var(--border)]">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Waktu Kirim</th>
                      <th>Guru Tujuan</th>
                      <th>Dokumen Belum Lengkap</th>
                      <th>Pesan Pengingat</th>
                      <th>Kanal &amp; Status WA</th>
                      <th>Status Baca Guru</th>
                    </tr>
                  </thead>
                  <tbody>
                    {remindersHistory.length === 0 ? (
                      <tr>
                        <td colSpan={6}>
                          <Tile tone="primary" className="text-center my-2">
                            Belum ada pengingat yang dikirim untuk penugasan ini.
                          </Tile>
                        </td>
                      </tr>
                    ) : (
                      remindersHistory.map((rem) => (
                        <tr key={rem.id} className="is-hover">
                          <td className="whitespace-nowrap">
                            <span>{formatDateTimeId(rem.sent_at)}</span>
                            <p className="list-meta">Oleh: {rem.sent_by_name || 'Admin'}</p>
                          </td>
                          <td>
                            <span className="list-title">{rem.teacher_name}</span>
                            {rem.teacher_phone && <p className="list-meta">{rem.teacher_phone}</p>}
                          </td>
                          <td>
                            <div className="actions">
                              {(rem.missing_doc_types || []).map((m) => (
                                <Badge key={m} tone="danger">
                                  {m}
                                </Badge>
                              ))}
                            </div>
                          </td>
                          <td className="max-w-md">{rem.message}</td>
                          <td>
                            <Badge tone="info">{rem.channel}</Badge>
                            <p className="list-meta mt-1">
                              WA: <strong>{rem.wa_status}</strong>
                              {rem.wa_error ? ` (${rem.wa_error})` : ''}
                            </p>
                          </td>
                          <td>
                            {rem.read_at ? (
                              <Badge tone="success">
                                Dibaca {formatDateTimeId(rem.read_at)}
                              </Badge>
                            ) : (
                              <Badge tone="warning">Belum dibaca</Badge>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </>
      )}

      {/* Modal Buat/Edit Penugasan */}
      <Modal
        isOpen={assignModalOpen}
        onClose={() => !savingAssign && setAssignModalOpen(false)}
        title={editingAssignId ? 'Sunting Penugasan Perangkat Ajar' : 'Buat Penugasan Perangkat Ajar Baru'}
        size="lg"
        footerActions={
          <>
            <Button
              variant="secondary"
              disabled={savingAssign}
              onClick={() => setAssignModalOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="assign-perangkat-form"
              variant="primary"
              loading={savingAssign}
              disabled={savingAssign}
            >
              {savingAssign ? 'Menyimpan...' : editingAssignId ? 'Simpan Perubahan' : 'Terbitkan Penugasan'}
            </Button>
          </>
        }
      >
        <form id="assign-perangkat-form" onSubmit={handleSaveAssignment} className="form">
          <div className="field field-full">
            <label className="label required">Judul Penugasan</label>
            <input
              type="text"
              required
              value={assignForm.title}
              onChange={(e) => setAssignForm((p) => ({ ...p, title: e.target.value }))}
              placeholder="Contoh: Pengumpulan RPP, Modul Ajar & RPE Semester Ganjil"
              className="input"
            />
          </div>

          <div className="field">
            <label className="label">Tahun Ajaran</label>
            <select
              value={assignForm.academic_year}
              onChange={(e) => setAssignForm((p) => ({ ...p, academic_year: e.target.value }))}
              className="select"
            >
              {academicYears.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label className="label">Semester</label>
            <select
              value={assignForm.semester}
              onChange={(e) => setAssignForm((p) => ({ ...p, semester: e.target.value }))}
              className="select"
            >
              {semesters.map((sm) => (
                <option key={sm.code} value={sm.code}>
                  {sm.label}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label className="label required">Tenggat Waktu</label>
            <input
              type="date"
              required
              value={assignForm.due_date}
              onChange={(e) => setAssignForm((p) => ({ ...p, due_date: e.target.value }))}
              className="input"
            />
          </div>

          <div className="field">
            <label className="label">Sasaran Guru</label>
            <select
              value={assignForm.target_scope}
              onChange={(e) => setAssignForm((p) => ({ ...p, target_scope: e.target.value }))}
              className="select"
            >
              <option value="ALL_TEACHERS">Semua Guru</option>
              <option value="SELECTED">Pilih Guru Tertentu</option>
            </select>
          </div>

          <div className="field field-full">
            <label className="label">Jenis Dokumen yang Diwajibkan</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {docTypes.map((dt) => {
                const checked = assignForm.required_doc_types.includes(dt.code);
                return (
                  <Tile
                    key={dt.code}
                    tone={checked ? 'primary' : 'info'}
                    className="p-2.5 h-full"
                  >
                    <label className="check items-start">
                      <input
                        type="checkbox"
                        className="mt-0.5"
                        checked={checked}
                        onChange={() => toggleDocTypeInForm(dt.code)}
                      />
                      <span className="leading-snug">{dt.label}</span>
                    </label>
                  </Tile>
                );
              })}
            </div>
          </div>

          {assignForm.target_scope === 'SELECTED' && (
            <div className="field field-full">
              <label className="label">
                Pilih Guru Target ({assignForm.target_teacher_ids.length} dipilih)
              </label>
              <Tile tone="primary" className="max-h-40 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2 p-3">
                {teachers.map((t) => {
                  const tId = t.id || t.ID || t.full_name || t.FullName;
                  const tName = t.full_name || t.FullName;
                  const checked = assignForm.target_teacher_ids.includes(tId);
                  return (
                    <label key={tId} className="check">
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
              </Tile>
            </div>
          )}

          <div className="field field-full">
            <label className="label">Catatan / Instruksi</label>
            <textarea
              rows={2}
              value={assignForm.description}
              onChange={(e) => setAssignForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="Arahan singkat untuk guru..."
              className="textarea"
            />
          </div>

          <div className="field field-full">
            <div className="actions">
              <label className="check">
                <input
                  type="checkbox"
                  checked={assignForm.require_published}
                  onChange={(e) =>
                    setAssignForm((p) => ({ ...p, require_published: e.target.checked }))
                  }
                />
                <span>Wajib berstatus PUBLISHED (dokumen masih Draft ditandai belum tuntas)</span>
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={assignForm.is_active}
                  onChange={(e) => setAssignForm((p) => ({ ...p, is_active: e.target.checked }))}
                />
                <span>Tampilkan sebagai penugasan aktif ke guru</span>
              </label>
            </div>
          </div>
        </form>
      </Modal>

      {/* Modal Kirim Pengingat */}
      <Modal
        isOpen={remindModalOpen}
        onClose={() => !sendingReminder && setRemindModalOpen(false)}
        title={`Kirim Pengingat Perangkat Ajar (${remindTargets.length} Guru)`}
        footerActions={
          <>
            <Button
              variant="secondary"
              disabled={sendingReminder}
              onClick={() => setRemindModalOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="remind-perangkat-form"
              variant="primary"
              loading={sendingReminder}
              disabled={sendingReminder}
              startIcon={<PaperPlaneTilt size={16} weight="duotone" aria-hidden="true" />}
            >
              {sendingReminder ? 'Mengirim...' : 'Kirim Pengingat Sekarang'}
            </Button>
          </>
        }
      >
        <form id="remind-perangkat-form" onSubmit={handleSendReminders} className="space-y-4">
          <Tile tone="warning" className="max-h-36 overflow-y-auto space-y-2 p-3">
            {remindTargets.map((r) => (
              <div key={r.teacher_sso_id || r.teacher_name} className="flex items-center justify-between gap-2">
                <span className="list-title truncate">{r.teacher_name}</span>
                <span className="error shrink-0">
                  Kurang: {(r.missing_doc_types || []).join(', ') || '-'}
                </span>
              </div>
            ))}
          </Tile>

          <div className="field">
            <label className="label">Pesan Tambahan (Opsional)</label>
            <textarea
              rows={3}
              value={remindMessage}
              onChange={(e) => setRemindMessage(e.target.value)}
              placeholder="Kosongkan untuk menggunakan pesan otomatis berisi daftar dokumen yang belum dibuat dan tenggat waktu."
              className="textarea"
            />
          </div>

          <label className="check">
            <input
              type="checkbox"
              checked={remindSendWA}
              onChange={(e) => setRemindSendWA(e.target.checked)}
            />
            <span>
              Kirim juga via WhatsApp Gateway ({remindTargets.filter((r) => Boolean(r.phone)).length}/
              {remindTargets.length} guru punya nomor WA)
            </span>
          </label>
        </form>
      </Modal>

      {/* Modal Detail Dokumen Sel */}
      <Modal
        isOpen={Boolean(cellPreview)}
        onClose={() => setCellPreview(null)}
        size="sm"
        title={cellPreview?.doc?.title || 'Detail Dokumen'}
        subtitle={
          cellPreview
            ? `Guru: ${cellPreview.teacherName} · ${cellPreview.doc.subject_name || '-'} Kelas ${cellPreview.doc.grade_level}`
            : ''
        }
        footerActions={
          cellPreview &&
          (cellPreview.doc.is_uploaded ? (
            <Button
              variant="primary"
              onClick={() => kurikulumApi.downloadUploadedFile(cellPreview.doc.id, cellPreview.doc.title)}
              startIcon={<DownloadSimple size={16} weight="duotone" aria-hidden="true" />}
            >
              Unduh File Lampiran
            </Button>
          ) : (
            <>
              <Button
                variant="secondary"
                onClick={() => kurikulumApi.downloadExport(cellPreview.doc.id, 'html', cellPreview.doc.title)}
                startIcon={<Printer size={16} weight="duotone" aria-hidden="true" />}
              >
                Pratinjau / Cetak PDF
              </Button>
              <Button
                variant="primary"
                onClick={() => kurikulumApi.downloadExport(cellPreview.doc.id, 'docx', cellPreview.doc.title)}
                startIcon={<DownloadSimple size={16} weight="duotone" aria-hidden="true" />}
              >
                Unduh DOCX
              </Button>
            </>
          ))
        }
      >
        {cellPreview && (
          <div className="space-y-3">
            <div>
              <Badge tone={cellPreview.statusMeta.tone}>
                {cellPreview.doc.doc_type} · {cellPreview.statusMeta.label} ({cellPreview.statusMeta.sub})
              </Badge>
            </div>
            <div className="kv-panel">
              <div className="kv-row">
                <span className="list-meta">Status Dokumen</span>
                <Badge tone={cellPreview.doc.status === 'PUBLISHED' ? 'success' : 'warning'}>
                  {cellPreview.doc.status}
                </Badge>
              </div>
              <div className="kv-row">
                <span className="list-meta">Terakhir Diperbarui</span>
                <strong className="list-title">{formatDateTimeId(cellPreview.doc.updated_at)}</strong>
              </div>
              <div className="kv-row">
                <span className="list-meta">Sumber</span>
                <strong className="list-title">
                  {cellPreview.doc.is_uploaded ? 'File Terunggah Langsung' : 'Editor Modular / AI e-Rapor'}
                </strong>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

export default function MonitoringPerangkatPage() {
  return (
    <AppShell>
      <Suspense
        fallback={
          <div className="page">
            <LoadingSkeleton label="Memuat halaman monitoring perangkat ajar..." />
          </div>
        }
      >
        <MonitoringPerangkatContent />
      </Suspense>
    </AppShell>
  );
}
