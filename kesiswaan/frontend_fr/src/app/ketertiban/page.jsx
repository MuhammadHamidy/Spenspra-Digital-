'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  ChatsCircle,
  CheckCircle,
  ClipboardText,
  ListBullets,
  PencilSimple,
  Plus,
  ShieldWarning,
  SignIn,
  Siren,
  SlidersHorizontal,
  Trash,
  Warning,
  X,
} from '@phosphor-icons/react';
import AppShell, { useKesiswaanAuth } from '@/components/AppShell';
import ConfirmModal from '@/components/ConfirmModal';
import LoadingSkeleton from '@/components/LoadingSkeleton';
import Toast from '@/components/Toast';
import { Badge, Button, PageHeader, Panel, StatCard, Tile } from '@/components/ui';
import {
  VIOLATION_LEVELS,
  kesiswaanApi,
} from '@/lib/kesiswaanApi';
import {
  buildSsoLoginUrl,
  canManageDiscipline,
  isStudentRole,
} from '@/lib/tokenStorage';

function todayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function levelTone(level) {
  const code = String(level || '').toUpperCase();
  if (code === 'BERAT') return 'danger';
  if (code === 'SEDANG') return 'info';
  return 'warning';
}

function KetertibanContent() {
  const searchParams = useSearchParams();
  const { user, role, period, loading } = useKesiswaanAuth();
  const initialTab = String(searchParams?.get('tab') || 'pelanggaran').toLowerCase();
  const [activeTab, setActiveTab] = useState(
    ['pelanggaran', 'katalog'].includes(initialTab) ? initialTab : 'pelanggaran'
  );

  const isSiswa = isStudentRole(role);
  const canManage = canManageDiscipline(role);

  const [students, setStudents] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [categories, setCategories] = useState([]);
  const [violations, setViolations] = useState([]);
  const [summary, setSummary] = useState(null);
  const [settings, setSettings] = useState({ red_threshold: 100, warning_threshold: 50, is_configured: false });
  const [thresholdForm, setThresholdForm] = useState({ red_threshold: '100', warning_threshold: '50' });
  const [savingThreshold, setSavingThreshold] = useState(false);
  const [reporterTeacherId, setReporterTeacherId] = useState('');
  const [myViolations, setMyViolations] = useState({ total_points: 0, threshold_alert: null, violations: [] });

  const [studentQuery, setStudentQuery] = useState('');
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [manualStudent, setManualStudent] = useState({ id: '', nisn: '', name: '', class_name: '' });
  const [classFilter, setClassFilter] = useState('');
  const [loadingData, setLoadingData] = useState(false);
  const [banner, setBanner] = useState(null);
  const [deleteRequest, setDeleteRequest] = useState(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [savingCategory, setSavingCategory] = useState(false);
  const [showManualStudent, setShowManualStudent] = useState(false);

  const [violForm, setViolForm] = useState({
    category_id: '',
    points: '',
    incident_date: todayIso(),
    description: '',
    action_taken: '',
  });

  const [catForm, setCatForm] = useState({
    code: '',
    category_name: '',
    level: 'RINGAN',
    default_points: 5,
    description: '',
  });

  useEffect(() => {
    if (!user || isSiswa) return;
    setReporterTeacherId((prev) => prev || user.id || '');
    Promise.all([
      kesiswaanApi.listSchoolPeople('SISWA'),
      kesiswaanApi.listSchoolPeople('GURU'),
    ])
      .then(([sList, tList]) => {
        setStudents(Array.isArray(sList) ? sList.filter((s) => s && s.is_active !== false) : []);
        setTeachers(Array.isArray(tList) ? tList.filter((t) => t && t.is_active !== false) : []);
      })
      .catch(() => {});
  }, [user, isSiswa]);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoadingData(true);
    try {
      if (isSiswa) {
        const [vRes, cRes] = await Promise.all([
          kesiswaanApi.getMyViolations({ nisn: user.nisn || '' }),
          kesiswaanApi.listCategories(true),
        ]);
        if (vRes?.success && vRes.data) setMyViolations(vRes.data);
        if (cRes?.success && Array.isArray(cRes.data)) setCategories(cRes.data);
        return;
      }

      const [catRes, violRes, sumRes, setRes] = await Promise.all([
        kesiswaanApi.listCategories(false),
        kesiswaanApi.listViolations({ className: classFilter }),
        kesiswaanApi.getDisciplineSummary(),
        kesiswaanApi.getDisciplineSettings(),
      ]);

      if (catRes?.success && Array.isArray(catRes.data)) {
        setCategories(catRes.data);
        const activeCats = catRes.data.filter((c) => c && c.is_active !== false);
        if (activeCats.length > 0) {
          setViolForm((p) =>
            p.category_id
              ? p
              : {
                  ...p,
                  category_id: activeCats[0].id,
                  points: String(activeCats[0].default_points),
                }
          );
        }
      }
      if (violRes?.success && Array.isArray(violRes.data)) setViolations(violRes.data);
      if (sumRes?.success && sumRes.data) setSummary(sumRes.data);
      if (setRes?.success && setRes.data) {
        setSettings(setRes.data);
        setThresholdForm({
          red_threshold: String(setRes.data.red_threshold || 100),
          warning_threshold: String(setRes.data.warning_threshold || 50),
        });
      }
    } finally {
      setLoadingData(false);
    }
  }, [user, isSiswa, classFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const matchedStudents = useMemo(() => {
    const q = studentQuery.toLowerCase().trim();
    if (!q) return students.slice(0, 8);
    return students
      .filter((s) => {
        const name = String(s.full_name || '').toLowerCase();
        const nisn = String(s.nisn || '').toLowerCase();
        const token = String(s.barcode_token || '').toLowerCase();
        const cls = String(s.class_name || '').toLowerCase();
        return name.includes(q) || nisn.includes(q) || token.includes(q) || cls.includes(q);
      })
      .slice(0, 10);
  }, [students, studentQuery]);

  const classOptions = useMemo(
    () => [...new Set(students.map((s) => s.class_name).filter(Boolean))].sort(),
    [students]
  );

  const effectiveStudent = selectedStudent
    ? {
        id: selectedStudent.id,
        nisn: selectedStudent.nisn || '',
        name: selectedStudent.full_name,
        class_name: selectedStudent.class_name || '',
      }
    : manualStudent.name.trim()
      ? manualStudent
      : null;

  const handleSelectStudent = (st) => {
    setSelectedStudent(st);
    setStudentQuery(`${st.full_name} (${st.class_name || '-'} · ${st.nisn || '-'})`);
  };

  const handleRecordViolation = async (e) => {
    e.preventDefault();
    if (isSiswa || !effectiveStudent || !violForm.category_id) return;
    setBanner(null);
    const pickedTeacher = teachers.find((t) => t.id === reporterTeacherId);
    const res = await kesiswaanApi.recordViolation({
      academic_year: period.academicYear,
      semester: period.semester,
      student_sso_id: effectiveStudent.id || `nisn:${effectiveStudent.nisn}`,
      student_nisn: effectiveStudent.nisn || '',
      student_name: effectiveStudent.name,
      class_name: effectiveStudent.class_name || '',
      category_id: violForm.category_id,
      points: violForm.points !== '' ? Number(violForm.points) : undefined,
      incident_date: violForm.incident_date,
      description: violForm.description,
      action_taken: violForm.action_taken,
      reporter_teacher_sso_id: pickedTeacher?.id || user?.id || '',
      reporter_teacher_name: pickedTeacher?.full_name || user?.name || user?.full_name || '',
    });
    if (res?.success && res.data) {
      const alert = res.data.threshold_alert;
      setBanner({
        type: alert?.is_red_status ? 'error' : alert?.notify_walas ? 'warning' : 'success',
        message: alert?.is_red_status
          ? `STATUS MERAH: Total poin ${effectiveStudent.name} mencapai ${alert.total_points} / ${alert.red_threshold} poin.`
          : alert?.notify_walas
            ? `Pelanggaran dicatat. PERINGATAN WALI KELAS: Total poin ${effectiveStudent.name} kini ${alert.total_points} (${alert.alert_title}).`
            : `Pelanggaran untuk ${effectiveStudent.name} berhasil dicatat (Total poin: ${alert?.total_points || 0}).`,
      });
      setViolForm((p) => ({ ...p, description: '', action_taken: '' }));
      setIsFormOpen(false);
      await loadData();
    } else {
      setBanner({ type: 'error', message: res?.error?.message || 'Gagal mencatat pelanggaran siswa.' });
    }
  };

  const handleSaveThreshold = async (e) => {
    e.preventDefault();
    if (!canManage) return;
    setSavingThreshold(true);
    setBanner(null);
    try {
      const redVal = Number(thresholdForm.red_threshold || 100);
      const warnVal = Number(thresholdForm.warning_threshold || Math.floor(redVal / 2));
      const res = await kesiswaanApi.updateDisciplineSettings({
        red_threshold: redVal,
        warning_threshold: warnVal,
      });
      if (res?.success && res.data) {
        setSettings(res.data);
        setBanner({
          type: 'success',
          message: `Batas toleransi diperbarui: Status Merah >= ${res.data.red_threshold} poin, Peringatan >= ${res.data.warning_threshold} poin.`,
        });
        await loadData();
      } else {
        setBanner({ type: 'error', message: res?.error?.message || 'Gagal memperbarui batas toleransi.' });
      }
    } finally {
      setSavingThreshold(false);
    }
  };

  const handleDeleteViolation = async (id) => {
    const res = await kesiswaanApi.deleteViolation(id);
    if (res?.success) {
      setBanner({ type: 'success', message: 'Catatan pelanggaran dihapus.' });
      await loadData();
    } else {
      setBanner({ type: 'error', message: res?.error?.message || 'Gagal menghapus pelanggaran.' });
    }
  };

  const openCreateCategoryModal = () => {
    setEditingCategory(null);
    setCatForm({ code: '', category_name: '', level: 'RINGAN', default_points: 5, description: '' });
    setIsCategoryModalOpen(true);
  };

  const openEditCategoryModal = (cat) => {
    setEditingCategory(cat);
    setCatForm({
      code: cat.code || '',
      category_name: cat.category_name || '',
      level: cat.level || 'RINGAN',
      default_points: cat.default_points ?? 5,
      description: cat.description || '',
    });
    setIsCategoryModalOpen(true);
  };

  const handleSaveCategory = async (e) => {
    e.preventDefault();
    if (!canManage) return;
    setSavingCategory(true);
    setBanner(null);
    try {
      const payload = {
        ...catForm,
        code: String(catForm.code || '').trim(),
        category_name: String(catForm.category_name || '').trim(),
        default_points: Number(catForm.default_points || 0),
        description: String(catForm.description || '').trim(),
      };
      const res = editingCategory
        ? await kesiswaanApi.updateCategory(editingCategory.id, payload)
        : await kesiswaanApi.createCategory(payload);
      if (res?.success) {
        const saved = res.data;
        if (!editingCategory && saved?.id) {
          setCategories((prev) => (prev.some((c) => c.id === saved.id) ? prev : [...prev, saved]));
          setViolForm((p) => ({
            ...p,
            category_id: saved.id,
            points: String(saved.default_points ?? p.points),
          }));
        }
        setBanner({
          type: 'success',
          message: editingCategory
            ? `Jenis pelanggaran "${payload.category_name}" berhasil diperbarui.`
            : `Jenis pelanggaran "${payload.category_name}" ditambahkan ke katalog dan siap dipilih.`,
        });
        setCatForm({ code: '', category_name: '', level: 'RINGAN', default_points: 5, description: '' });
        setEditingCategory(null);
        setIsCategoryModalOpen(false);
        await loadData();
      } else {
        setBanner({ type: 'error', message: res?.error?.message || 'Gagal menyimpan jenis pelanggaran.' });
      }
    } finally {
      setSavingCategory(false);
    }
  };

  const handleDeleteCategory = async (id) => {
    const res = await kesiswaanApi.deleteCategory(id);
    if (res?.success) {
      setBanner({ type: 'success', message: 'Kategori katalog dihapus.' });
      await loadData();
    } else {
      setBanner({ type: 'error', message: res?.error?.message || 'Kategori tidak dapat dihapus karena masih digunakan.' });
    }
  };

  const handleConfirmDelete = async () => {
    const request = deleteRequest;
    setDeleteRequest(null);
    if (!request) return;

    if (request.type === 'violation') await handleDeleteViolation(request.id);
    if (request.type === 'category') await handleDeleteCategory(request.id);
  };

  if (loading) {
    return <LoadingSkeleton label="Memuat modul Ketertiban & Poin Pelanggaran..." />;
  }

  if (!user) {
    return (
      <div className="page">
        <PageHeader
          badge="Ketertiban"
          category="ketertiban"
          title="Ketertiban & Poin Pelanggaran"
          keyword="Ketertiban"
          subtitle="Silakan masuk melalui SSO Spenspra untuk mengakses layanan Ketertiban."
        />
        <Panel
          title="Autentikasi Diperlukan"
          icon={<SignIn size={20} weight="duotone" />}
        >
          <Tile tone="warning" className="flex flex-wrap items-center justify-between gap-4">
            <p className="list-meta m-0">Silakan masuk melalui SSO Spenspra untuk mengakses layanan Ketertiban.</p>
            <Button
              variant="primary"
              href={buildSsoLoginUrl('/ketertiban')}
              startIcon={<SignIn size={16} weight="duotone" />}
            >
              Masuk dengan Akun SSO
            </Button>
          </Tile>
        </Panel>
      </div>
    );
  }

  if (isSiswa) {
    const alert = myViolations.threshold_alert;
    const statusTone = alert?.is_red_status ? 'danger' : alert?.notify_walas ? 'warning' : 'success';
    return (
      <div className="page">
        <PageHeader
          badge="Ketertiban"
          category={alert?.is_red_status ? 'danger' : 'ketertiban'}
          metaBadges={[
            { label: `Kelas ${user.class_name || '-'}`, tone: 'info' },
            { label: `NISN ${user.nisn || '-'}`, tone: 'primary' },
          ]}
          title={`Catatan Kedisiplinan — ${user.name || user.username}`}
          keyword="Kedisiplinan"
          subtitle={`Kelas ${user.class_name || '-'} · NISN ${user.nisn || '-'}`}
          actions={
            <Button
              variant="secondary"
              href="/bk/konseling"
              startIcon={<ChatsCircle size={16} weight="duotone" />}
            >
              Bimbingan Konseling
            </Button>
          }
        />

        <div className="stats-grid">
          <StatCard
            label="Akumulasi poin pelanggaran"
            value={Number(myViolations.total_points || 0)}
            tone={alert?.is_red_status ? 'danger' : 'warning'}
            loading={loadingData}
            icon={<ShieldWarning size={24} weight="duotone" />}
          />
          <StatCard
            label="Status ambang batas"
            value={(myViolations.violations || []).length}
            hint={alert?.alert_title || 'Aman / Tertib'}
            tone={statusTone}
            loading={loadingData}
            icon={<CheckCircle size={24} weight="duotone" />}
          />
        </div>

        <Panel
          title="Riwayat Pelanggaran Saya"
          icon={<ClipboardText size={20} weight="duotone" />}
          badges={<Badge tone={statusTone}>{alert?.alert_title || 'Aman / Tertib'}</Badge>}
        >
          {(myViolations.violations || []).length === 0 ? (
            <Tile tone="success">
              <div className="flex items-center gap-3">
                <CheckCircle size={20} weight="duotone" className="shrink-0" />
                <span>Belum ada catatan pelanggaran pada semester ini. Pertahankan sikap tertibmu!</span>
              </div>
            </Tile>
          ) : (
            <div className="list">
              {(myViolations.violations || []).map((v) => (
                <Tile
                  key={v.id}
                  tone={levelTone(v.level)}
                  className="flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="list-title">{v.category_name}</div>
                    <div className="list-meta">{v.incident_date} · {v.description || '-'}</div>
                  </div>
                  <div className="actions">
                    <Badge tone={levelTone(v.level)}>{v.level}</Badge>
                    <Badge tone="danger">+{v.points} poin</Badge>
                  </div>
                </Tile>
              ))}
            </div>
          )}
        </Panel>
      </div>
    );
  }

  const isToleranceReady = Boolean(settings?.is_configured);
  const redLimit = summary?.red_threshold || settings.red_threshold || 100;
  const recordDisabled = !isToleranceReady;
  const activeCategories = categories.filter((c) => c && c.is_active !== false);

  return (
    <div className="page">
      <Toast banner={banner} onClose={setBanner} />
      <ConfirmModal
        open={deleteRequest !== null}
        title={deleteRequest?.type === 'violation' ? 'Hapus Catatan Pelanggaran?' : 'Hapus Kategori Pelanggaran?'}
        message="Data yang dihapus tidak dapat dikembalikan. Lanjutkan penghapusan?"
        onCancel={() => setDeleteRequest(null)}
        onConfirm={handleConfirmDelete}
      />

      <PageHeader
        badge="Ketertiban"
        category="ketertiban"
        metaBadges={[
          { label: `T.A ${period.year || period.academicYear} (${period.semester})`, tone: 'info' },
          { label: canManage ? 'Penuh' : 'Pantau & Catat', tone: 'primary' },
        ]}
        title="Ketertiban & Poin Pelanggaran"
        keyword="Ketertiban"
        subtitle={`T.A ${period.year || period.academicYear} (${period.semester}) · Hak kelola: ${canManage ? 'Penuh (BK/Ketertiban/Kesiswaan/Admin)' : 'Pantau & catat pelanggaran'}`}
        actions={
          <div className="actions">
            {canManage && (
              <Button
                variant={activeTab === 'katalog' ? 'primary' : 'secondary'}
                onClick={openCreateCategoryModal}
                startIcon={<Plus size={16} weight="duotone" />}
              >
                Tambah Jenis Pelanggaran
              </Button>
            )}
            {activeTab === 'pelanggaran' && (
              <Button
                variant="primary"
                disabled={recordDisabled}
                onClick={() => setIsFormOpen(true)}
                title={recordDisabled ? 'Simpan Batas Toleransi terlebih dahulu' : undefined}
                startIcon={<Plus size={16} weight="duotone" />}
              >
                Catat Pelanggaran
              </Button>
            )}
          </div>
        }
      />

      {summary && (
        <div className="stats-grid">
          <StatCard
            label="Total kasus"
            value={Number(summary.total_violations || 0)}
            tone="warning"
            loading={loadingData}
            icon={<ClipboardText size={24} weight="duotone" />}
          />
          <StatCard
            label={`Status merah (≥ ${redLimit} pt)`}
            value={Number(summary.red_alert_count || 0)}
            hint="siswa"
            tone="danger"
            loading={loadingData}
            icon={<Siren size={24} weight="duotone" />}
          />
        </div>
      )}

      {canManage && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Panel
            as="form"
            onSubmit={handleSaveThreshold}
            title="Batas Toleransi Poin Pelanggaran"
            icon={<SlidersHorizontal size={20} weight="duotone" />}
            badges={
              isToleranceReady ? (
                <Badge tone="success">Aktif · Merah ≥ {settings.red_threshold || 100} poin</Badge>
              ) : (
                <Badge tone="warning">Wajib diatur dahulu</Badge>
              )
            }
          >
            {!isToleranceReady ? (
              <Tile tone="warning">
                <div className="flex items-start gap-3">
                  <Warning size={20} weight="duotone" className="shrink-0 mt-0.5" />
                  <span>Atur dan simpan batas toleransi terlebih dahulu sebelum mencatat poin pelanggaran siswa.</span>
                </div>
              </Tile>
            ) : (
              <p className="hint m-0">
                Siswa yang total poinnya mencapai batas status merah otomatis ditandai merah di halaman Ketertiban dan Portal Siswa.
              </p>
            )}
            <div className="form">
              <div className="field">
                <label className="label" htmlFor="kt-merah">Batas status merah</label>
                <input
                  id="kt-merah"
                  type="number"
                  min="10"
                  max="10000"
                  placeholder="Contoh: 100"
                  value={thresholdForm.red_threshold}
                  onChange={(e) => setThresholdForm((p) => ({ ...p, red_threshold: e.target.value }))}
                  className="input"
                />
              </div>
              <div className="field">
                <label className="label" htmlFor="kt-warn">Batas peringatan wali kelas</label>
                <input
                  id="kt-warn"
                  type="number"
                  min="1"
                  max="9999"
                  placeholder="Contoh: 50"
                  value={thresholdForm.warning_threshold}
                  onChange={(e) => setThresholdForm((p) => ({ ...p, warning_threshold: e.target.value }))}
                  className="input"
                />
              </div>
            </div>
            <div className="actions">
              <Button
                type="submit"
                variant="primary"
                loading={savingThreshold}
                disabled={savingThreshold}
              >
                {savingThreshold ? 'Menyimpan...' : 'Simpan Batas Toleransi'}
              </Button>
            </div>
          </Panel>

          <Panel
            title="Siswa Status Merah"
            icon={<Siren size={20} weight="duotone" />}
            badges={<Badge tone="danger">{summary?.red_students?.length || 0} siswa</Badge>}
          >
            {!summary?.red_students || summary.red_students.length === 0 ? (
              <Tile tone="success" className="text-center py-8">
                <p className="list-meta m-0">Belum ada siswa yang mencapai batas {settings.red_threshold || 100} poin.</p>
              </Tile>
            ) : (
              <div className="list">
                {summary.red_students.map((st) => (
                  <Tile
                    key={st.student_sso_id}
                    tone="danger"
                    className="flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="list-title">{st.student_name}</div>
                      <div className="list-meta">Kelas {st.class_name || '-'} · {st.violation_count} pelanggaran</div>
                    </div>
                    <Badge tone="danger">{st.total_points} / {redLimit} pt</Badge>
                  </Tile>
                ))}
              </div>
            )}
          </Panel>
        </div>
      )}

      {!canManage && !isToleranceReady && (
        <Panel>
          <Tile tone="warning">
            <div className="flex items-start gap-3">
              <Warning size={20} weight="duotone" className="shrink-0 mt-0.5" />
              <span>
                Batas toleransi poin pelanggaran belum ditetapkan oleh Tim Ketertiban / Admin. Pencatatan pelanggaran menunggu pengaturan batas toleransi disimpan.
              </span>
            </div>
          </Tile>
        </Panel>
      )}

      <Panel
        title={
          activeTab === 'pelanggaran'
            ? `Riwayat Pelanggaran Tercatat ${loadingData ? '(memuat...)' : ''}`
            : 'Katalog Poin Pelanggaran Resmi'
        }
        icon={
          activeTab === 'pelanggaran' ? (
            <ClipboardText size={20} weight="duotone" />
          ) : (
            <ListBullets size={20} weight="duotone" />
          )
        }
        action={
          <div className="toolbar">
            <div className="tabs">
              {[
                { id: 'pelanggaran', label: 'Riwayat Pelanggaran' },
                { id: 'katalog', label: 'Katalog Poin' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                    setIsFormOpen(false);
                  }}
                  className={`tab ${activeTab === tab.id ? 'is-active' : ''}`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="select"
              aria-label="Filter rombel"
            >
              <option value="">Semua Kelas / Rombel</option>
              {classOptions.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <Button variant="ghost" size="sm" href="/prestasi">
              Menu Prestasi
            </Button>
          </div>
        }
      >
        {activeTab === 'pelanggaran' && (
          violations.length === 0 ? (
            <Tile tone="warning" className="text-center py-8">
              <p className="list-meta m-0">Belum ada data pelanggaran sesuai filter saat ini.</p>
            </Tile>
          ) : (
            <div className="overflow-x-auto rounded-[var(--radius-sm)] border border-[var(--border)]">
              <table className="table">
                <thead>
                  <tr>
                    <th>Tanggal</th>
                    <th>Siswa &amp; Kelas</th>
                    <th>Pelanggaran</th>
                    <th>Catatan Hukuman</th>
                    <th>Guru Pelapor</th>
                    <th>Poin</th>
                    {canManage && <th>Aksi</th>}
                  </tr>
                </thead>
                <tbody>
                  {violations.map((v) => (
                    <tr key={v.id}>
                      <td className="whitespace-nowrap">{v.incident_date}</td>
                      <td>
                        <div className="list-title">{v.student_name}</div>
                        <div className="list-meta">{v.class_name || '-'} · {v.student_nisn || '-'}</div>
                      </td>
                      <td>
                        <div className="actions">
                          <Badge tone={levelTone(v.level)}>{v.level}</Badge>
                          <span className="list-title">{v.category_name}</span>
                        </div>
                        {v.description && <p className="list-meta m-0">{v.description}</p>}
                      </td>
                      <td>{v.action_taken || '-'}</td>
                      <td>{v.recorded_by_name || '-'}</td>
                      <td><Badge tone="danger">+{v.points}</Badge></td>
                      {canManage && (
                        <td>
                          <Button
                            variant="danger"
                            size="sm"
                            startIcon={<Trash size={14} weight="duotone" />}
                            onClick={() => setDeleteRequest({ type: 'violation', id: v.id })}
                          >
                            Hapus
                          </Button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}

        {activeTab === 'katalog' && (
          categories.length === 0 ? (
            <Tile tone="warning" className="text-center py-8 space-y-3">
              <p className="list-meta m-0">Katalog belum berisi jenis pelanggaran.</p>
              {canManage && (
                <div className="flex justify-center">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={openCreateCategoryModal}
                    startIcon={<Plus size={14} weight="duotone" />}
                  >
                    Tambah Jenis Pelanggaran
                  </Button>
                </div>
              )}
            </Tile>
          ) : (
            <div className="list">
              {categories.map((cat) => (
                <Tile
                  key={cat.id}
                  tone={levelTone(cat.level)}
                  className="flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="actions">
                      <Badge tone="primary">{cat.code}</Badge>
                      <Badge tone={levelTone(cat.level)}>{cat.level}</Badge>
                    </div>
                    <div className="list-title">{cat.category_name}</div>
                    {cat.description && <div className="list-meta">{cat.description}</div>}
                  </div>
                  <div className="actions">
                    <Badge tone="danger">+{cat.default_points} pt</Badge>
                    {canManage && (
                      <>
                        <Button
                          variant="secondary"
                          size="sm"
                          startIcon={<PencilSimple size={14} weight="duotone" />}
                          onClick={() => openEditCategoryModal(cat)}
                        >
                          Ubah
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          startIcon={<Trash size={14} weight="duotone" />}
                          onClick={() => setDeleteRequest({ type: 'category', id: cat.id })}
                        >
                          Hapus
                        </Button>
                      </>
                    )}
                  </div>
                </Tile>
              ))}
            </div>
          )
        )}
      </Panel>

      {isFormOpen && activeTab === 'pelanggaran' && !isSiswa && isToleranceReady && (
        <div className="modal-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) setIsFormOpen(false); }}>
          <form onSubmit={handleRecordViolation} className="modal modal-lg" role="dialog" aria-modal="true" aria-labelledby="kt-form-title">
            <div className="modal-head" id="kt-form-title">
              <span>Catat Pelanggaran</span>
              <Button
                variant="ghost"
                size="sm"
                className="btn-icon"
                aria-label="Tutup"
                onClick={() => setIsFormOpen(false)}
              >
                <X size={16} weight="duotone" />
              </Button>
            </div>
            <div className="modal-body">
              <div className="field">
                <div className="actions">
                  <span className="label required">Siswa</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setShowManualStudent((v) => !v);
                      setSelectedStudent(null);
                    }}
                  >
                    {showManualStudent ? 'Cari dari daftar siswa' : 'Input manual'}
                  </Button>
                </div>
                {!showManualStudent ? (
                  selectedStudent ? (
                    <Tile tone="info" className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="list-title">{selectedStudent.full_name}</div>
                        <div className="list-meta">Kelas {selectedStudent.class_name || '-'} · NISN {selectedStudent.nisn || '-'}</div>
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setSelectedStudent(null);
                          setStudentQuery('');
                        }}
                      >
                        Ganti
                      </Button>
                    </Tile>
                  ) : (
                    <>
                      <input
                        type="text"
                        value={studentQuery}
                        onChange={(e) => {
                          setStudentQuery(e.target.value);
                          setSelectedStudent(null);
                        }}
                        placeholder="Cari nama, NISN, barcode, atau kelas..."
                        className="input"
                        aria-label="Cari siswa"
                      />
                      {matchedStudents.length > 0 && (
                        <div className="list max-h-48 overflow-y-auto">
                          {matchedStudents.map((st) => (
                            <Tile
                              key={st.id}
                              tone="info"
                              onClick={() => handleSelectStudent(st)}
                              className="flex items-center justify-between gap-3 w-full"
                            >
                              <span className="list-title">{st.full_name}</span>
                              <span className="list-meta">{st.class_name || '-'} · NISN {st.nisn || '-'}</span>
                            </Tile>
                          ))}
                        </div>
                      )}
                    </>
                  )
                ) : (
                  <div className="form">
                    <div className="field">
                      <label className="label required" htmlFor="kt-m-nama">Nama siswa</label>
                      <input id="kt-m-nama" placeholder="Nama lengkap siswa" value={manualStudent.name} onChange={(e) => setManualStudent((p) => ({ ...p, name: e.target.value }))} className="input" />
                    </div>
                    <div className="field">
                      <label className="label" htmlFor="kt-m-nisn">NISN</label>
                      <input id="kt-m-nisn" placeholder="Contoh: 0091234567" value={manualStudent.nisn} onChange={(e) => setManualStudent((p) => ({ ...p, nisn: e.target.value }))} className="input" />
                    </div>
                    <div className="field">
                      <label className="label" htmlFor="kt-m-kelas">Kelas</label>
                      <input id="kt-m-kelas" value={manualStudent.class_name} onChange={(e) => setManualStudent((p) => ({ ...p, class_name: e.target.value }))} placeholder="Contoh: 7A" className="input" />
                    </div>
                  </div>
                )}
              </div>

              <div className="form">
                <div className="field">
                  <label className="label" htmlFor="kt-guru">Guru pelapor</label>
                  <select id="kt-guru" value={reporterTeacherId} onChange={(e) => setReporterTeacherId(e.target.value)} className="select">
                    {user?.id && !teachers.some((t) => t.id === user.id) && (
                      <option value={user.id}>{user.name || user.full_name || user.username}</option>
                    )}
                    {teachers.map((t) => (
                      <option key={t.id} value={t.id}>{t.full_name}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <div className="flex items-center justify-between gap-2">
                    <label className="label required" htmlFor="kt-jenis">Jenis pelanggaran</label>
                    {canManage && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        startIcon={<Plus size={14} weight="duotone" />}
                        onClick={openCreateCategoryModal}
                      >
                        Tambah Jenis
                      </Button>
                    )}
                  </div>
                  <select
                    id="kt-jenis"
                    value={violForm.category_id}
                    onChange={(e) => {
                      const found = activeCategories.find((c) => c.id === e.target.value);
                      setViolForm((p) => ({
                        ...p,
                        category_id: e.target.value,
                        points: found ? String(found.default_points) : p.points,
                      }));
                    }}
                    className="select"
                  >
                    <option value="">
                      {activeCategories.length === 0 ? '-- Belum ada jenis pelanggaran --' : '-- Pilih jenis pelanggaran --'}
                    </option>
                    {activeCategories.map((c) => (
                      <option key={c.id} value={c.id}>[{c.level}] {c.category_name} ({c.default_points} pt)</option>
                    ))}
                  </select>
                  {activeCategories.length === 0 && (
                    <span className="hint">
                      {canManage
                        ? 'Belum ada jenis pelanggaran di katalog. Klik "+ Tambah Jenis" untuk menambahkan.'
                        : 'Belum ada jenis pelanggaran. Hubungi Admin / Tim Ketertiban untuk menambahkan katalog.'}
                    </span>
                  )}
                </div>
                <div className="field">
                  <label className="label" htmlFor="kt-poin">Bobot poin</label>
                  <input id="kt-poin" type="number" min="0" placeholder="Contoh: 10" value={violForm.points} onChange={(e) => setViolForm((p) => ({ ...p, points: e.target.value }))} className="input" />
                </div>
                <div className="field">
                  <label className="label" htmlFor="kt-tgl">Tanggal kejadian</label>
                  <input id="kt-tgl" type="date" value={violForm.incident_date} onChange={(e) => setViolForm((p) => ({ ...p, incident_date: e.target.value }))} className="input" />
                </div>
                <div className="field field-full">
                  <label className="label" htmlFor="kt-ket">Keterangan pelanggaran</label>
                  <textarea id="kt-ket" value={violForm.description} onChange={(e) => setViolForm((p) => ({ ...p, description: e.target.value }))} placeholder="Kronologi atau keterangan pelanggaran..." className="textarea" />
                </div>
                <div className="field field-full">
                  <label className="label" htmlFor="kt-sanksi">Catatan hukuman / sanksi</label>
                  <textarea id="kt-sanksi" value={violForm.action_taken} onChange={(e) => setViolForm((p) => ({ ...p, action_taken: e.target.value }))} placeholder="Catatan hukuman atau pembinaan..." className="textarea" />
                </div>
              </div>
            </div>
            <div className="modal-foot">
              <Button variant="secondary" onClick={() => setIsFormOpen(false)}>Batal</Button>
              <Button type="submit" variant="primary" disabled={!effectiveStudent || !violForm.category_id}>Simpan</Button>
            </div>
          </form>
        </div>
      )}

      {isCategoryModalOpen && canManage && (
        <div
          className="modal-overlay"
          style={{ zIndex: 1100 }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setIsCategoryModalOpen(false);
              setEditingCategory(null);
            }
          }}
        >
          <form onSubmit={handleSaveCategory} className="modal" role="dialog" aria-modal="true" aria-labelledby="kt-kat-title">
            <div className="modal-head" id="kt-kat-title">
              <span>{editingCategory ? 'Ubah Jenis Pelanggaran' : 'Tambah Jenis Pelanggaran'}</span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="btn-icon"
                aria-label="Tutup"
                onClick={() => {
                  setIsCategoryModalOpen(false);
                  setEditingCategory(null);
                }}
              >
                <X size={16} weight="duotone" />
              </Button>
            </div>
            <div className="modal-body">
              <div className="form">
                <div className="field">
                  <label className="label" htmlFor="kt-kode">Kode (opsional)</label>
                  <input id="kt-kode" placeholder="Otomatis jika kosong (mis. TTB-01)" value={catForm.code} onChange={(e) => setCatForm((p) => ({ ...p, code: e.target.value }))} className="input" />
                </div>
                <div className="field">
                  <label className="label required" htmlFor="kt-nama">Nama pelanggaran</label>
                  <input id="kt-nama" required placeholder="Contoh: Terlambat masuk sekolah" value={catForm.category_name} onChange={(e) => setCatForm((p) => ({ ...p, category_name: e.target.value }))} className="input" />
                </div>
                <div className="field">
                  <label className="label" htmlFor="kt-level">Tingkat</label>
                  <select id="kt-level" value={catForm.level} onChange={(e) => setCatForm((p) => ({ ...p, level: e.target.value }))} className="select">
                    {VIOLATION_LEVELS.map((l) => (
                      <option key={l.code} value={l.code}>{l.label}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label className="label required" htmlFor="kt-bobot">Bobot poin</label>
                  <input id="kt-bobot" type="number" min="0" required placeholder="Contoh: 10" value={catForm.default_points} onChange={(e) => setCatForm((p) => ({ ...p, default_points: e.target.value }))} className="input" />
                </div>
                <div className="field field-full">
                  <label className="label" htmlFor="kt-kat-desc">Keterangan / deskripsi (opsional)</label>
                  <textarea id="kt-kat-desc" placeholder="Rincian atau contoh pelanggaran..." value={catForm.description} onChange={(e) => setCatForm((p) => ({ ...p, description: e.target.value }))} className="textarea" />
                </div>
              </div>
            </div>
            <div className="modal-foot">
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setIsCategoryModalOpen(false);
                  setEditingCategory(null);
                }}
              >
                Batal
              </Button>
              <Button type="submit" variant="primary" loading={savingCategory} disabled={savingCategory}>
                {savingCategory ? 'Menyimpan...' : 'Simpan'}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default function KetertibanPage() {
  return (
    <AppShell>
      <Suspense fallback={<LoadingSkeleton label="Memuat Ketertiban..." />}>
        <KetertibanContent />
      </Suspense>
    </AppShell>
  );
}
