'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowSquareOut,
  CheckCircle,
  Eye,
  HourglassMedium,
  Medal,
  Plus,
  Trash,
  Trophy,
  X,
  XCircle,
} from '@phosphor-icons/react';
import AppShell, { useKesiswaanAuth } from '@/components/AppShell';
import ConfirmModal from '@/components/ConfirmModal';
import LoadingSkeleton from '@/components/LoadingSkeleton';
import Toast from '@/components/Toast';
import { Badge, Button, PageHeader, Panel, StatCard, Tile } from '@/components/ui';
import { ACHIEVEMENT_LEVELS, kesiswaanApi } from '@/lib/kesiswaanApi';
import { lessonPresensiApi } from '@/lib/lessonPresensiApi';
import { buildSsoLoginUrl, canRecordAchievement, isStudentRole } from '@/lib/tokenStorage';

const STATUS_BADGE = {
  PENDING: { tone: 'warning', label: 'Menunggu' },
  APPROVED: { tone: 'success', label: 'Disetujui' },
  REJECTED: { tone: 'danger', label: 'Ditolak' },
};

const EMPTY_FORM = {
  student_sso_id: '',
  category_type: 'AKADEMIK',
  subject_code: '',
  extracurricular_id: '',
  title: '',
  level: 'KABUPATEN',
  rank_or_predicate: '',
  achieved_date: '',
  organizer: '',
  notes: '',
};

function isImage(mime, name) {
  return /^image\//.test(mime || '') || /\.(png|jpe?g|webp)$/i.test(name || '');
}

function PrestasiContent() {
  const { user, role, loading } = useKesiswaanAuth();
  const isSiswa = isStudentRole(role);
  const canRecord = canRecordAchievement(role);

  const [items, setItems] = useState([]);
  const [students, setStudents] = useState([]);
  const [extras, setExtras] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [loadingData, setLoadingData] = useState(false);
  const [banner, setBanner] = useState(null);
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [certFile, setCertFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [detail, setDetail] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);

  const load = useCallback(async () => {
    if (!user) return;
    setLoadingData(true);
    try {
      if (isSiswa) {
        const res = await kesiswaanApi.getMyAchievements({ nisn: user?.nimNip || user?.username || '' });
        if (res?.success && Array.isArray(res.data)) setItems(res.data);
        return;
      }
      const [listRes, stuRes, exRes, schRes] = await Promise.all([
        kesiswaanApi.listAchievements({ categoryType: typeFilter, approvalStatus: statusFilter }),
        kesiswaanApi.listSchoolPeople('SISWA'),
        kesiswaanApi.listExtracurriculars(true),
        lessonPresensiApi.getSchedules({}).catch(() => null),
      ]);
      if (listRes?.success && Array.isArray(listRes.data)) setItems(listRes.data);
      if (stuRes?.success && Array.isArray(stuRes.data)) setStudents(stuRes.data);
      if (exRes?.success && Array.isArray(exRes.data)) setExtras(exRes.data);
      const sch = Array.isArray(schRes?.data) ? schRes.data : [];
      const seen = new Map();
      sch.forEach((s) => {
        const key = `${s.subject_code}|${s.teacher_sso_id}`;
        if (s.subject_code && !seen.has(key)) seen.set(key, s);
      });
      setSubjects(Array.from(seen.values()));
    } finally {
      setLoadingData(false);
    }
  }, [user, isSiswa, typeFilter, statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!loading && !user && typeof window !== 'undefined') {
      window.location.href = buildSsoLoginUrl();
    }
  }, [loading, user]);

  const summary = useMemo(
    () => ({
      total: items.length,
      pending: items.filter((i) => i.approval_status === 'PENDING').length,
      approved: items.filter((i) => i.approval_status === 'APPROVED').length,
    }),
    [items]
  );

  async function handleSubmit(e) {
    e.preventDefault();
    const student = students.find((s) => String(s.id) === String(form.student_sso_id));
    if (!student) return setBanner({ type: 'error', message: 'Pilih siswa terlebih dahulu.' });
    const payload = {
      student_sso_id: student.id,
      student_nisn: student.nim_nip || student.nisn || '',
      student_name: student.full_name,
      class_name: student.class_name || '',
      category_type: form.category_type,
      title: form.title,
      level: form.level,
      rank_or_predicate: form.rank_or_predicate,
      achieved_date: form.achieved_date,
      organizer: form.organizer,
      notes: form.notes,
    };
    if (form.category_type === 'AKADEMIK') {
      const sub = subjects.find((s) => `${s.subject_code}|${s.teacher_sso_id}` === form.subject_code);
      if (!sub) return setBanner({ type: 'error', message: 'Pilih mata pelajaran.' });
      payload.subject_code = sub.subject_code;
      payload.subject_name = sub.subject_name;
      payload.target_approver_sso_id = sub.teacher_sso_id;
      payload.target_approver_name = sub.teacher_name;
    } else {
      const ex = extras.find((x) => String(x.id) === String(form.extracurricular_id));
      if (!ex) return setBanner({ type: 'error', message: 'Pilih ekstrakurikuler.' });
      payload.extracurricular_id = ex.id;
      payload.extracurricular_name = ex.name;
      payload.target_approver_sso_id = ex.advisor_sso_id || ex.coach_sso_id || '';
      payload.target_approver_name = ex.advisor_name || ex.coach_name || '';
    }
    setSaving(true);
    try {
      if (certFile) {
        const up = await kesiswaanApi.uploadAchievementCertificate(certFile);
        if (!up?.success) throw new Error(up?.message || 'Gagal mengunggah sertifikat');
        payload.certificate_url = up.data.certificate_url;
        payload.certificate_file_name = up.data.certificate_file_name;
        payload.certificate_mime_type = up.data.certificate_mime_type;
      }
      const res = await kesiswaanApi.recordAchievement(payload);
      if (!res?.success) throw new Error(res?.message || 'Gagal menyimpan prestasi');
      setBanner({ type: 'success', message: 'Prestasi berhasil dicatat.' });
      setForm(EMPTY_FORM);
      setCertFile(null);
      setShowForm(false);
      load();
    } catch (err) {
      setBanner({ type: 'error', message: err.message || 'Gagal menyimpan prestasi' });
    } finally {
      setSaving(false);
    }
  }

  async function review(status) {
    if (!detail) return;
    if (status === 'REJECTED' && !rejectReason.trim()) {
      return setBanner({ type: 'error', message: 'Isi alasan penolakan.' });
    }
    const res = await kesiswaanApi.reviewAchievement(detail.id, { status, rejection_reason: rejectReason });
    if (res?.success) {
      setBanner({ type: 'success', message: status === 'APPROVED' ? 'Prestasi disetujui.' : 'Prestasi ditolak.' });
      setDetail(null);
      setRejectReason('');
      load();
    } else {
      setBanner({ type: 'error', message: res?.message || 'Gagal memproses persetujuan.' });
    }
  }

  async function confirmDelete() {
    const t = deleteTarget;
    setDeleteTarget(null);
    if (!t) return;
    const res = await kesiswaanApi.deleteAchievement(t.id);
    if (res?.success) {
      setBanner({ type: 'success', message: 'Prestasi dihapus.' });
      load();
    } else setBanner({ type: 'error', message: res?.message || 'Gagal menghapus.' });
  }

  if (loading || !user) return <LoadingSkeleton />;

  const certUrl = detail?.certificate_url ? kesiswaanApi.resolveCertificateUrl(detail.certificate_url) : '';

  return (
    <div className="page">
      <Toast banner={banner} onClose={setBanner} />

      <PageHeader
        badge="Prestasi"
        category="prestasi"
        metaBadges={[
          { label: `Total ${summary.total}`, tone: 'primary' },
          { label: `Menunggu ${summary.pending}`, tone: 'warning' },
          { label: `Disetujui ${summary.approved}`, tone: 'success' },
        ]}
        title="Prestasi Siswa"
        keyword="Prestasi"
        subtitle={`Total ${summary.total} · Menunggu ${summary.pending} · Disetujui ${summary.approved}`}
        actions={
          canRecord && !isSiswa ? (
            <Button
              variant="primary"
              onClick={() => setShowForm(true)}
              startIcon={<Plus size={16} weight="duotone" />}
            >
              Catat Prestasi
            </Button>
          ) : null
        }
      />

      <div className="stats-grid">
        <StatCard
          label="Total Prestasi"
          value={summary.total}
          tone="primary"
          loading={loadingData}
          icon={<Trophy size={24} weight="duotone" />}
        />
        <StatCard
          label="Menunggu"
          value={summary.pending}
          tone="warning"
          loading={loadingData}
          icon={<HourglassMedium size={24} weight="duotone" />}
        />
        <StatCard
          label="Disetujui"
          value={summary.approved}
          tone="success"
          loading={loadingData}
          icon={<CheckCircle size={24} weight="duotone" />}
        />
      </div>

      <Panel
        title="Daftar Prestasi Siswa"
        icon={<Medal size={20} weight="duotone" />}
        action={
          !isSiswa ? (
            <div className="toolbar">
              <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="select" aria-label="Kategori">
                <option value="">Semua Kategori</option>
                <option value="AKADEMIK">Akademik (Mapel)</option>
                <option value="NON_AKADEMIK">Non-Akademik (Ekskul)</option>
              </select>
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="select" aria-label="Status">
                <option value="">Semua Status</option>
                <option value="PENDING">Menunggu</option>
                <option value="APPROVED">Disetujui</option>
                <option value="REJECTED">Ditolak</option>
              </select>
            </div>
          ) : null
        }
      >
        {loadingData && <p className="hint m-0">Memuat…</p>}
        {!loadingData && items.length === 0 && (
          <Tile tone="primary" className="text-center py-8">
            <p className="list-meta m-0">Belum ada data prestasi.</p>
          </Tile>
        )}
        {items.length > 0 && (
          <div className="list">
            {items.map((a) => {
              const st = STATUS_BADGE[a.approval_status] || { tone: 'primary', label: a.approval_status };
              const itemTone = a.category_type === 'AKADEMIK' ? 'primary' : 'success';
              return (
                <Tile
                  key={a.id}
                  tone={itemTone}
                  className="flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="list-title">
                      {a.title}
                      {a.rank_or_predicate ? ` · ${a.rank_or_predicate}` : ''}
                    </div>
                    <div className="list-meta">
                      {a.student_name} {a.class_name ? `(${a.class_name})` : ''} · {a.level} ·{' '}
                      {a.category_type === 'AKADEMIK' ? `Akademik: ${a.subject_name || '-'}` : `Non-Akademik: ${a.extracurricular_name || '-'}`}
                      {a.target_approver_name ? ` · Penyetuju: ${a.target_approver_name}` : ''}
                    </div>
                  </div>
                  <div className="actions">
                    <Badge tone={st.tone}>{st.label}</Badge>
                    <Button
                      variant="tone"
                      tone={itemTone}
                      size="sm"
                      startIcon={<Eye size={14} weight="duotone" />}
                      onClick={() => { setDetail(a); setRejectReason(''); }}
                    >
                      Detail
                    </Button>
                    {!isSiswa && (
                      <Button
                        variant="danger"
                        size="sm"
                        startIcon={<Trash size={14} weight="duotone" />}
                        onClick={() => setDeleteTarget(a)}
                      >
                        Hapus
                      </Button>
                    )}
                  </div>
                </Tile>
              );
            })}
          </div>
        )}
      </Panel>

      {showForm && canRecord && !isSiswa && (
        <div className="modal-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) setShowForm(false); }}>
          <form onSubmit={handleSubmit} className="modal modal-lg" role="dialog" aria-modal="true" aria-labelledby="prestasi-form-title">
            <div className="modal-head" id="prestasi-form-title">
              <span>Catat Prestasi</span>
              <Button
                variant="ghost"
                size="sm"
                className="btn-icon"
                aria-label="Tutup"
                onClick={() => setShowForm(false)}
              >
                <X size={16} weight="duotone" />
              </Button>
            </div>
            <div className="modal-body">
              <div className="form">
                <div className="field">
                  <label className="label required" htmlFor="pr-siswa">Siswa</label>
                  <select id="pr-siswa" required value={form.student_sso_id} onChange={(e) => setForm({ ...form, student_sso_id: e.target.value })} className="select">
                    <option value="">— Pilih Siswa —</option>
                    {students.map((s) => (
                      <option key={s.id} value={s.id}>{s.full_name} {s.class_name ? `(${s.class_name})` : ''}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label className="label required" htmlFor="pr-kategori">Kategori</label>
                  <select id="pr-kategori" value={form.category_type} onChange={(e) => setForm({ ...form, category_type: e.target.value, subject_code: '', extracurricular_id: '' })} className="select">
                    <option value="AKADEMIK">Akademik</option>
                    <option value="NON_AKADEMIK">Non-Akademik</option>
                  </select>
                </div>
                <div className="field field-full">
                  {form.category_type === 'AKADEMIK' ? (
                    <>
                      <label className="label required" htmlFor="pr-mapel">Mata pelajaran / guru pengampu</label>
                      <select id="pr-mapel" required value={form.subject_code} onChange={(e) => setForm({ ...form, subject_code: e.target.value })} className="select">
                        <option value="">— Pilih —</option>
                        {subjects.map((s) => (
                          <option key={`${s.subject_code}|${s.teacher_sso_id}`} value={`${s.subject_code}|${s.teacher_sso_id}`}>
                            {s.subject_name} — {s.teacher_name}
                          </option>
                        ))}
                      </select>
                    </>
                  ) : (
                    <>
                      <label className="label required" htmlFor="pr-ekskul">Ekstrakurikuler / pembina</label>
                      <select id="pr-ekskul" required value={form.extracurricular_id} onChange={(e) => setForm({ ...form, extracurricular_id: e.target.value })} className="select">
                        <option value="">— Pilih —</option>
                        {extras.map((x) => (
                          <option key={x.id} value={x.id}>{x.name} — {x.advisor_name || x.coach_name || 'Belum ada pembina'}</option>
                        ))}
                      </select>
                    </>
                  )}
                </div>
                <div className="field field-full">
                  <label className="label required" htmlFor="pr-title">Nama prestasi / lomba</label>
                  <input id="pr-title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="input" placeholder="Contoh: Bupati Cup" />
                </div>
                <div className="field">
                  <label className="label required" htmlFor="pr-level">Tingkat</label>
                  <select id="pr-level" value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value })} className="select">
                    {ACHIEVEMENT_LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label className="label" htmlFor="pr-rank">Juara / predikat</label>
                  <input id="pr-rank" placeholder="Contoh: Juara 1 / Medali Emas" value={form.rank_or_predicate} onChange={(e) => setForm({ ...form, rank_or_predicate: e.target.value })} className="input" />
                </div>
                <div className="field">
                  <label className="label required" htmlFor="pr-date">Tanggal</label>
                  <input id="pr-date" type="date" required value={form.achieved_date} onChange={(e) => setForm({ ...form, achieved_date: e.target.value })} className="input" />
                </div>
                <div className="field">
                  <label className="label" htmlFor="pr-org">Penyelenggara</label>
                  <input id="pr-org" placeholder="Contoh: Dinas Pendidikan Kabupaten Sidoarjo" value={form.organizer} onChange={(e) => setForm({ ...form, organizer: e.target.value })} className="input" />
                </div>
                <div className="field field-full">
                  <label className="label" htmlFor="pr-cert">Sertifikat</label>
                  <input id="pr-cert" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(e) => setCertFile(e.target.files?.[0] || null)} className="input" />
                  <span className="hint">JPG, PNG, WEBP, atau PDF. Maksimal 5MB.</span>
                </div>
              </div>
            </div>
            <div className="modal-foot">
              <Button variant="secondary" onClick={() => setShowForm(false)}>Batal</Button>
              <Button type="submit" variant="primary" loading={saving} disabled={saving}>{saving ? 'Menyimpan…' : 'Simpan'}</Button>
            </div>
          </form>
        </div>
      )}

      {detail && (
        <div className="modal-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) setDetail(null); }}>
          <div className="modal modal-lg" role="dialog" aria-modal="true" aria-labelledby="prestasi-detail-title">
            <div className="modal-head" id="prestasi-detail-title">
              <span>Detail Prestasi</span>
              <Button
                variant="ghost"
                size="sm"
                className="btn-icon"
                aria-label="Tutup"
                onClick={() => setDetail(null)}
              >
                <X size={16} weight="duotone" />
              </Button>
            </div>
            <div className="modal-body">
              <Tile tone={detail.category_type === 'AKADEMIK' ? 'primary' : 'success'}>
                <div className="form">
                  <div className="field"><span className="label">Siswa</span><span>{detail.student_name} ({detail.class_name})</span></div>
                  <div className="field"><span className="label">Prestasi</span><span>{detail.title}</span></div>
                  <div className="field"><span className="label">Tingkat</span><span>{detail.level}</span></div>
                  <div className="field"><span className="label">Juara</span><span>{detail.rank_or_predicate || '-'}</span></div>
                  <div className="field"><span className="label">Tanggal</span><span>{detail.achieved_date || '-'}</span></div>
                  <div className="field"><span className="label">Penyelenggara</span><span>{detail.organizer || '-'}</span></div>
                  <div className="field"><span className="label">Kategori</span><span>{detail.category_type === 'AKADEMIK' ? `Akademik — ${detail.subject_name || '-'}` : `Non-Akademik — ${detail.extracurricular_name || '-'}`}</span></div>
                  <div className="field"><span className="label">Penyetuju</span><span>{detail.target_approver_name || '-'}</span></div>
                  {detail.notes && <div className="field field-full"><span className="label">Catatan</span><span>{detail.notes}</span></div>}
                  {detail.rejection_reason && <div className="field field-full"><span className="label">Alasan ditolak</span><span>{detail.rejection_reason}</span></div>}
                </div>
              </Tile>
              <div className="kv-panel">
                <span className="label">Sertifikat / bukti</span>
                {!certUrl && <span className="hint">Tidak ada sertifikat dilampirkan.</span>}
                {certUrl && isImage(detail.certificate_mime_type, detail.certificate_file_name) && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={certUrl} alt="Sertifikat" className="max-h-96 w-full object-contain" />
                )}
                {certUrl && !isImage(detail.certificate_mime_type, detail.certificate_file_name) && (
                  <iframe src={certUrl} title="Sertifikat" className="h-96 w-full" />
                )}
                {certUrl && (
                  <div>
                    <Button
                      variant="secondary"
                      size="sm"
                      href={certUrl}
                      external
                      endIcon={<ArrowSquareOut size={14} weight="duotone" />}
                    >
                      Buka di tab baru
                    </Button>
                  </div>
                )}
              </div>
              {!isSiswa && detail.approval_status === 'PENDING' && (
                <div className="field">
                  <label className="label" htmlFor="pr-reject">Alasan penolakan (wajib bila menolak)</label>
                  <input id="pr-reject" placeholder="Tuliskan alasan penolakan prestasi..." value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} className="input" />
                </div>
              )}
            </div>
            {!isSiswa && detail.approval_status === 'PENDING' && (
              <div className="modal-foot">
                <Button
                  variant="danger"
                  startIcon={<XCircle size={16} weight="duotone" />}
                  onClick={() => review('REJECTED')}
                >
                  Tolak
                </Button>
                <Button
                  variant="primary"
                  startIcon={<CheckCircle size={16} weight="duotone" />}
                  onClick={() => review('APPROVED')}
                >
                  Setujui
                </Button>
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmModal
        open={!!deleteTarget}
        title="Hapus Prestasi"
        message={`Hapus prestasi "${deleteTarget?.title || ''}"?`}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

export default function PrestasiPage() {
  return (
    <AppShell>
      <Suspense fallback={<LoadingSkeleton />}>
        <PrestasiContent />
      </Suspense>
    </AppShell>
  );
}
