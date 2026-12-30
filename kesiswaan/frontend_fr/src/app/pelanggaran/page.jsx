'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ClipboardText,
  ListBullets,
  Plus,
  ShieldWarning,
  SignIn,
  Siren,
  SlidersHorizontal,
  Warning,
  X,
} from '@phosphor-icons/react';
import AppShell, { useKesiswaanAuth } from '@/components/AppShell';
import LoadingSkeleton from '@/components/LoadingSkeleton';
import Toast from '@/components/Toast';
import { Badge, Button, PageHeader, Panel, Tile } from '@/components/ui';
import { VIOLATION_LEVELS, kesiswaanApi } from '@/lib/kesiswaanApi';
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

function PelanggaranContent() {
  const { user, role, period, loading } = useKesiswaanAuth();
  const isSiswa = isStudentRole(role);
  const canManage = canManageDiscipline(role);

  const [students, setStudents] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [categories, setCategories] = useState([]);
  const [violations, setViolations] = useState([]);
  const [settings, setSettings] = useState({ red_threshold: 100, warning_threshold: 50, is_configured: false });

  const [studentQuery, setStudentQuery] = useState('');
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [reporterTeacherId, setReporterTeacherId] = useState('');
  const [viewMode, setViewMode] = useState('mine'); // 'mine' | 'all'
  const [loadingData, setLoadingData] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [savingCategory, setSavingCategory] = useState(false);
  const [banner, setBanner] = useState(null);
  const [lastAlert, setLastAlert] = useState(null);

  const [catForm, setCatForm] = useState({
    code: '',
    category_name: '',
    level: 'RINGAN',
    default_points: 5,
    description: '',
  });

  const [form, setForm] = useState({
    category_id: '',
    points: '',
    incident_date: todayIso(),
    description: '',
    action_taken: '',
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
        const activeTeachers = Array.isArray(tList) ? tList.filter((t) => t && t.is_active !== false) : [];
        setTeachers(activeTeachers);
      })
      .catch(() => {});
  }, [user, isSiswa]);

  const loadData = useCallback(async () => {
    if (!user || isSiswa) return;
    setLoadingData(true);
    try {
      const [catRes, violRes, setRes] = await Promise.all([
        kesiswaanApi.listCategories(true),
        kesiswaanApi.listViolations({}),
        kesiswaanApi.getDisciplineSettings(),
      ]);
      if (catRes?.success && Array.isArray(catRes.data)) {
        setCategories(catRes.data);
        if (catRes.data.length > 0) {
          setForm((p) =>
            p.category_id
              ? p
              : {
                  ...p,
                  category_id: catRes.data[0].id,
                  points: String(catRes.data[0].default_points),
                }
          );
        }
      }
      if (violRes?.success && Array.isArray(violRes.data)) setViolations(violRes.data);
      if (setRes?.success && setRes.data) setSettings(setRes.data);
    } finally {
      setLoadingData(false);
    }
  }, [user, isSiswa]);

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
        const cls = String(s.class_name || '').toLowerCase();
        return name.includes(q) || nisn.includes(q) || cls.includes(q);
      })
      .slice(0, 10);
  }, [students, studentQuery]);

  const visibleViolations = useMemo(() => {
    if (viewMode === 'all' || !user?.id) return violations;
    return violations.filter(
      (v) =>
        v.recorded_by_sso_id === user.id ||
        (user.name && String(v.recorded_by_name || '').toLowerCase() === String(user.name).toLowerCase())
    );
  }, [violations, viewMode, user]);

  const handleCreateCategory = async (e) => {
    e.preventDefault();
    if (!canManage) return;
    setSavingCategory(true);
    setBanner(null);
    try {
      const payload = {
        code: String(catForm.code || '').trim(),
        category_name: String(catForm.category_name || '').trim(),
        level: catForm.level || 'RINGAN',
        default_points: Number(catForm.default_points || 0),
        description: String(catForm.description || '').trim(),
      };
      const res = await kesiswaanApi.createCategory(payload);
      if (res?.success) {
        const saved = res.data;
        if (saved?.id) {
          setCategories((prev) => (prev.some((c) => c.id === saved.id) ? prev : [...prev, saved]));
          setForm((p) => ({
            ...p,
            category_id: saved.id,
            points: String(saved.default_points ?? ''),
          }));
        }
        setBanner({
          type: 'success',
          message: `Jenis pelanggaran "${payload.category_name}" berhasil ditambahkan dan langsung dipilih.`,
        });
        setCatForm({ code: '', category_name: '', level: 'RINGAN', default_points: 5, description: '' });
        setIsCategoryModalOpen(false);
        await loadData();
      } else {
        setBanner({ type: 'error', message: res?.error?.message || 'Gagal menambahkan jenis pelanggaran.' });
      }
    } finally {
      setSavingCategory(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedStudent || !form.category_id) return;
    setSubmitting(true);
    setBanner(null);
    setLastAlert(null);
    try {
      const pickedTeacher = teachers.find((t) => t.id === reporterTeacherId);
      const res = await kesiswaanApi.recordViolation({
        academic_year: period.academicYear,
        semester: period.semester,
        student_sso_id: selectedStudent.id || `nisn:${selectedStudent.nisn}`,
        student_nisn: selectedStudent.nisn || '',
        student_name: selectedStudent.full_name,
        class_name: selectedStudent.class_name || '',
        category_id: form.category_id,
        points: form.points !== '' ? Number(form.points) : undefined,
        incident_date: form.incident_date,
        description: form.description,
        action_taken: form.action_taken,
        reporter_teacher_sso_id: pickedTeacher?.id || user?.id || '',
        reporter_teacher_name: pickedTeacher?.full_name || user?.name || user?.full_name || '',
      });

      if (res?.success && res.data) {
        const alert = res.data.threshold_alert;
        setLastAlert({
          studentName: selectedStudent.full_name,
          ...alert,
        });
        setBanner({
          type: alert?.is_red_status ? 'error' : alert?.notify_walas ? 'warning' : 'success',
          message: alert?.is_red_status
            ? `STATUS MERAH: Total poin ${selectedStudent.full_name} mencapai ${alert.total_points} poin (batas toleransi: ${alert.red_threshold}). Diteruskan ke Tim Ketertiban.`
            : `Laporan pelanggaran untuk ${selectedStudent.full_name} berhasil dicatat dan diteruskan ke Menu Ketertiban & Siswa.`,
        });
        setSelectedStudent(null);
        setStudentQuery('');
        setForm((p) => ({ ...p, description: '', action_taken: '' }));
        await loadData();
      } else {
        setBanner({ type: 'error', message: res?.error?.message || 'Gagal mencatat pelanggaran siswa.' });
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <AppShell>
        <LoadingSkeleton label="Memuat formulir Poin Pelanggaran..." />
      </AppShell>
    );
  }

  if (!user) {
    return (
      <AppShell>
        <div className="page">
          <PageHeader
            badge="Pelanggaran"
            category="pelanggaran"
            title="Catat Poin Pelanggaran Siswa"
            keyword="Pelanggaran"
            subtitle="Masuk melalui SSO Spenspra untuk mencatat poin pelanggaran siswa."
          />
          <Panel
            title="Autentikasi Diperlukan"
            icon={<SignIn size={20} weight="duotone" />}
          >
            <Tile tone="warning" className="flex flex-wrap items-center justify-between gap-4">
              <p className="list-meta m-0">Masuk melalui SSO Spenspra untuk mencatat poin pelanggaran siswa.</p>
              <Button
                variant="primary"
                href={buildSsoLoginUrl('/pelanggaran')}
                startIcon={<SignIn size={16} weight="duotone" />}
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
            badge="Pelanggaran"
            category="pelanggaran"
            title="Catat Poin Pelanggaran Siswa"
            keyword="Pelanggaran"
            subtitle="Siswa dapat melihat rincian poin pelanggaran melalui Portal Siswa atau halaman Ketertiban."
          />
          <Panel
            title="Menu Khusus Guru & Tim Ketertiban"
            icon={<ShieldWarning size={20} weight="duotone" />}
          >
            <Tile tone="info" className="flex flex-wrap items-center justify-between gap-4">
              <p className="list-meta m-0">
                Siswa dapat melihat rincian poin pelanggaran melalui Portal Siswa atau halaman Ketertiban.
              </p>
              <Button
                variant="primary"
                href="/ketertiban"
                endIcon={<ArrowRight size={16} weight="duotone" />}
              >
                Lihat Catatan Poin Saya
              </Button>
            </Tile>
          </Panel>
        </div>
      </AppShell>
    );
  }

  const redThreshold = settings?.red_threshold || 100;
  const isToleranceReady = Boolean(settings?.is_configured);

  return (
    <AppShell>
      <div className="page">
        <Toast banner={banner} onClose={() => setBanner(null)} />

        <PageHeader
          badge="Pelanggaran"
          category="pelanggaran"
          metaBadges={[{ label: `Batas Status Merah: ${redThreshold} Poin`, tone: 'danger' }]}
          title="Catat Poin Pelanggaran Siswa"
          keyword="Pelanggaran"
          subtitle="Pilih siswa, guru pelapor, jenis pelanggaran, dan catatan sanksi. Data otomatis masuk ke Portal Siswa dan Menu Ketertiban."
          actions={
            canManage ? (
              <div className="actions">
                <Button
                  variant="primary"
                  onClick={() => setIsCategoryModalOpen(true)}
                  startIcon={<Plus size={16} weight="duotone" />}
                >
                  Tambah Jenis Pelanggaran
                </Button>
                <Button
                  variant="secondary"
                  href="/ketertiban"
                  startIcon={<SlidersHorizontal size={16} weight="duotone" />}
                >
                  Kelola di Ketertiban
                </Button>
              </div>
            ) : null
          }
        />

        {lastAlert?.is_red_status && (
          <div className="alert alert-danger" role="alert">
            <Siren size={20} weight="duotone" className="shrink-0 mt-0.5" />
            <span>
              <strong>Peringatan Status Merah ({lastAlert.total_points} / {lastAlert.red_threshold} Poin).</strong>{' '}
              Siswa {lastAlert.studentName} telah melewati batas toleransi dan ditandai merah untuk ditindaklanjuti oleh Tim Ketertiban dan Guru BK.
            </span>
          </div>
        )}

        {!isToleranceReady && (
          <div className="alert alert-warning items-center justify-between flex-wrap" role="alert">
            <div className="flex items-start gap-3 min-w-0 flex-1">
              <Warning size={20} weight="duotone" className="shrink-0 mt-0.5" />
              <span>
                <strong>Batas toleransi belum diatur.</strong> Atur dan simpan Batas Toleransi Poin Pelanggaran di menu Ketertiban sebelum mencatat pelanggaran siswa.
              </span>
            </div>
            {canManage && (
              <Button
                variant="tone"
                tone="warning"
                size="sm"
                href="/ketertiban"
              >
                Atur Sekarang
              </Button>
            )}
          </div>
        )}

        <Panel
          as="form"
          onSubmit={handleSubmit}
          title="Formulir Pelanggaran Tata Tertib"
          icon={<ClipboardText size={20} weight="duotone" />}
        >
          <div className="form">
            <div className="field">
              <span className="label required">Siswa</span>
              {selectedStudent ? (
                <Tile tone="info" className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="list-title">{selectedStudent.full_name}</div>
                    <div className="list-meta">
                      Kelas {selectedStudent.class_name || '-'} · NISN {selectedStudent.nisn || '-'}
                    </div>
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
                    onChange={(e) => setStudentQuery(e.target.value)}
                    placeholder="Ketik nama, kelas, atau NISN siswa..."
                    className="input"
                    aria-label="Cari siswa"
                  />
                  {matchedStudents.length > 0 && (
                    <div className="list max-h-48 overflow-y-auto">
                      {matchedStudents.map((st) => (
                        <Tile
                          key={st.id}
                          tone="info"
                          onClick={() => setSelectedStudent(st)}
                          className="flex items-center justify-between gap-3 w-full"
                        >
                          <span className="list-title">{st.full_name}</span>
                          <span className="list-meta">
                            {st.class_name || '-'} · {st.nisn || '-'}
                          </span>
                        </Tile>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="field">
              <label className="label required" htmlFor="plg-guru">Guru pelapor</label>
              <select
                id="plg-guru"
                value={reporterTeacherId}
                onChange={(e) => setReporterTeacherId(e.target.value)}
                className="select"
              >
                {user?.id && !teachers.some((t) => t.id === user.id) && (
                  <option value={user.id}>{user.name || user.full_name || user.username} (Akun Anda)</option>
                )}
                {teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.full_name} {t.nip ? `(${t.nip})` : ''}
                  </option>
                ))}
              </select>
              <span className="hint">Otomatis terisi nama Anda, dapat diganti dengan guru lain.</span>
            </div>

            <div className="field">
              <div className="flex items-center justify-between gap-2">
                <label className="label required" htmlFor="plg-jenis">Jenis pelanggaran</label>
                {canManage && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    startIcon={<Plus size={14} weight="duotone" />}
                    onClick={() => setIsCategoryModalOpen(true)}
                  >
                    Tambah Jenis
                  </Button>
                )}
              </div>
              <select
                id="plg-jenis"
                value={form.category_id}
                onChange={(e) => {
                  const found = categories.find((c) => c.id === e.target.value);
                  setForm((p) => ({
                    ...p,
                    category_id: e.target.value,
                    points: found ? String(found.default_points) : p.points,
                  }));
                }}
                className="select"
              >
                <option value="">
                  {categories.length === 0 ? '-- Belum ada jenis pelanggaran --' : '-- Pilih jenis pelanggaran --'}
                </option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    [{c.level}] {c.category_name} ({c.default_points} pt)
                  </option>
                ))}
              </select>
              {categories.length === 0 && (
                <span className="hint">
                  {canManage
                    ? 'Belum ada jenis pelanggaran di katalog. Klik "+ Tambah Jenis" untuk menambahkan.'
                    : 'Belum ada jenis pelanggaran. Hubungi Admin / Tim Ketertiban untuk menambahkan katalog.'}
                </span>
              )}
            </div>

            <div className="field">
              <label className="label" htmlFor="plg-poin">Bobot poin</label>
              <input
                id="plg-poin"
                type="number"
                min="0"
                placeholder="Contoh: 10"
                value={form.points}
                onChange={(e) => setForm((p) => ({ ...p, points: e.target.value }))}
                className="input"
              />
            </div>

            <div className="field">
              <label className="label" htmlFor="plg-tgl">Tanggal kejadian</label>
              <input
                id="plg-tgl"
                type="date"
                value={form.incident_date}
                onChange={(e) => setForm((p) => ({ ...p, incident_date: e.target.value }))}
                className="input"
              />
            </div>

            <div className="field field-full">
              <label className="label" htmlFor="plg-ket">Keterangan pelanggaran</label>
              <textarea
                id="plg-ket"
                value={form.description}
                onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                placeholder="Jelaskan kronologi kejadian..."
                className="textarea"
              />
            </div>

            <div className="field field-full">
              <label className="label" htmlFor="plg-sanksi">Catatan hukuman / sanksi pembinaan</label>
              <textarea
                id="plg-sanksi"
                value={form.action_taken}
                onChange={(e) => setForm((p) => ({ ...p, action_taken: e.target.value }))}
                placeholder="Sanksi atau tugas pembinaan yang diberikan kepada siswa..."
                className="textarea"
              />
            </div>
          </div>

          <div className="actions">
            <Button
              type="submit"
              variant="primary"
              loading={submitting}
              disabled={!isToleranceReady || !selectedStudent || !form.category_id || submitting}
              startIcon={<Plus size={16} weight="duotone" />}
            >
              {submitting ? 'Menyimpan...' : 'Simpan Pelanggaran'}
            </Button>
          </div>
        </Panel>

        <Panel
          title={`Riwayat Laporan Pelanggaran ${loadingData ? '(memuat...)' : `(${visibleViolations.length})`}`}
          icon={<ListBullets size={20} weight="duotone" />}
          action={
            <div className="tabs">
              <button
                type="button"
                onClick={() => setViewMode('mine')}
                className={`tab ${viewMode === 'mine' ? 'is-active' : ''}`}
              >
                Laporan Saya
              </button>
              <button
                type="button"
                onClick={() => setViewMode('all')}
                className={`tab ${viewMode === 'all' ? 'is-active' : ''}`}
              >
                Semua Laporan ({violations.length})
              </button>
            </div>
          }
        >
          {visibleViolations.length === 0 ? (
            <Tile tone="warning" className="text-center py-8">
              <p className="list-meta m-0">Belum ada catatan pelanggaran pada tampilan ini.</p>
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
                  </tr>
                </thead>
                <tbody>
                  {visibleViolations.map((v) => (
                    <tr key={v.id}>
                      <td className="whitespace-nowrap">{v.incident_date}</td>
                      <td>
                        <div className="list-title">{v.student_name}</div>
                        <div className="list-meta">{v.class_name || '-'}</div>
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
                      <td>
                        <Badge tone="danger">+{v.points}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        {isCategoryModalOpen && canManage && (
          <div
            className="modal-overlay"
            style={{ zIndex: 1100 }}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setIsCategoryModalOpen(false);
            }}
          >
            <form onSubmit={handleCreateCategory} className="modal" role="dialog" aria-modal="true" aria-labelledby="plg-kat-title">
              <div className="modal-head" id="plg-kat-title">
                <span>Tambah Jenis Pelanggaran</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="btn-icon"
                  aria-label="Tutup"
                  onClick={() => setIsCategoryModalOpen(false)}
                >
                  <X size={16} weight="duotone" />
                </Button>
              </div>
              <div className="modal-body">
                <div className="form">
                  <div className="field">
                    <label className="label" htmlFor="plg-kode">Kode (opsional)</label>
                    <input
                      id="plg-kode"
                      placeholder="Otomatis jika kosong (mis. TTB-01)"
                      value={catForm.code}
                      onChange={(e) => setCatForm((p) => ({ ...p, code: e.target.value }))}
                      className="input"
                    />
                  </div>
                  <div className="field">
                    <label className="label required" htmlFor="plg-nama">Nama pelanggaran</label>
                    <input
                      id="plg-nama"
                      required
                      placeholder="Contoh: Terlambat masuk sekolah"
                      value={catForm.category_name}
                      onChange={(e) => setCatForm((p) => ({ ...p, category_name: e.target.value }))}
                      className="input"
                    />
                  </div>
                  <div className="field">
                    <label className="label" htmlFor="plg-level">Tingkat</label>
                    <select
                      id="plg-level"
                      value={catForm.level}
                      onChange={(e) => setCatForm((p) => ({ ...p, level: e.target.value }))}
                      className="select"
                    >
                      {VIOLATION_LEVELS.map((l) => (
                        <option key={l.code} value={l.code}>{l.label}</option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label className="label required" htmlFor="plg-bobot">Bobot poin</label>
                    <input
                      id="plg-bobot"
                      type="number"
                      min="0"
                      required
                      placeholder="Contoh: 10"
                      value={catForm.default_points}
                      onChange={(e) => setCatForm((p) => ({ ...p, default_points: e.target.value }))}
                      className="input"
                    />
                  </div>
                  <div className="field field-full">
                    <label className="label" htmlFor="plg-kat-desc">Keterangan / deskripsi (opsional)</label>
                    <textarea
                      id="plg-kat-desc"
                      placeholder="Rincian atau contoh pelanggaran..."
                      value={catForm.description}
                      onChange={(e) => setCatForm((p) => ({ ...p, description: e.target.value }))}
                      className="textarea"
                    />
                  </div>
                </div>
              </div>
              <div className="modal-foot">
                <Button type="button" variant="secondary" onClick={() => setIsCategoryModalOpen(false)}>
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
    </AppShell>
  );
}

export default function PelanggaranPage() {
  return <PelanggaranContent />;
}
