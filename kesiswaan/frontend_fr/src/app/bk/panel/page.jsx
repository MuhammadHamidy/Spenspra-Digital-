'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  CalendarCheck,
  ClipboardText,
  FileText,
  Lock,
  ShieldCheck,
  ShieldWarning,
  UsersThree,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import AppShell, { useKesiswaanAuth } from '@/components/AppShell';
import ConfirmModal from '@/components/ConfirmModal';
import LoadingSkeleton from '@/components/LoadingSkeleton';
import Toast from '@/components/Toast';
import { Badge, Button, PageHeader, Panel, StatCard, Tile } from '@/components/ui';
import { kesiswaanApi } from '@/lib/kesiswaanApi';
import {
  buildSsoLoginUrl,
  canManagePlotting,
  isBKRole,
  isPrincipalRole,
} from '@/lib/tokenStorage';

function todayIso() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export default function BKCounselorPanelPage() {
  const { user, role, period, loading } = useKesiswaanAuth();
  const isKepsek = isPrincipalRole(role);
  const canPlot = canManagePlotting(role) && !isKepsek;
  const canCounsel = isBKRole(role) && !isKepsek;

  const [bkConfig, setBkConfig] = useState(null);
  const [selectedCrisisDetail, setSelectedCrisisDetail] = useState(null);
  const [loadingCrisisDetail, setLoadingCrisisDetail] = useState(false);
  const [auditLogs, setAuditLogs] = useState([]);

  const [activeTab, setActiveTab] = useState('antrian'); // antrian | catatan | plotting
  const [plots, setPlots] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [crisisSessions, setCrisisSessions] = useState([]);
  const [records, setRecords] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [students, setStudents] = useState([]);
  const [banner, setBanner] = useState(null);
  const [deletePlotId, setDeletePlotId] = useState(null);

  const [plotForm, setPlotForm] = useState({
    class_name: '',
    counselor_sso_id: '',
    counselor_name: '',
    counselor_nip: '',
    notes: '',
  });

  const [replyEdit, setReplyEdit] = useState(null); // { id, status, scheduled_date, scheduled_time, location, counselor_reply }

  const [recForm, setRecForm] = useState({
    appointment_id: '',
    student_sso_id: '',
    student_nisn: '',
    student_name: '',
    class_name: '',
    session_date: todayIso(),
    category: '',
    private_counselor_notes: '',
    student_resume: '',
    student_feedback: '',
    follow_up_plan: '',
  });

  useEffect(() => {
    if (!canCounsel && canPlot) {
      setActiveTab('plotting');
    }
  }, [canCounsel, canPlot]);

  useEffect(() => {
    if (!user) return;
    kesiswaanApi.getBKConfig().then((res) => {
      if (res?.success && res.data) {
        setBkConfig(res.data);
        setRecForm((prev) => ({
          ...prev,
          category: prev.category || res.data.categories?.[0]?.value || '',
        }));
      }
    });
  }, [user]);

  useEffect(() => {
    if (!user || isKepsek || !canPlot) return;
    Promise.all([kesiswaanApi.listSchoolPeople('GURU'), kesiswaanApi.listSchoolPeople('SISWA')])
      .then(([gList, sList]) => {
        setTeachers(Array.isArray(gList) ? gList : []);
        setStudents(Array.isArray(sList) ? sList : []);
      })
      .catch(() => {});
  }, [user, isKepsek, canPlot]);

  const loadData = useCallback(async () => {
    if (!user || isKepsek || !canPlot) return;
    const plotRes = await kesiswaanApi.listPlots({
      academicYear: period.academicYear,
      semester: period.semester,
    });
    if (plotRes?.success) setPlots(plotRes.data?.items || []);

    if (canCounsel) {
      const [apptRes, crisisRes, recRes, auditRes] = await Promise.all([
        kesiswaanApi.listAppointments(),
        kesiswaanApi.listCrisisAISessions(),
        kesiswaanApi.listCounselorRecords(),
        kesiswaanApi.listBKAuditLogs(30),
      ]);
      if (apptRes?.success) setAppointments(apptRes.data?.items || []);
      if (crisisRes?.success) setCrisisSessions(crisisRes.data?.items || []);
      if (recRes?.success) setRecords(recRes.data?.items || []);
      if (auditRes?.success) setAuditLogs(auditRes.data?.items || []);
    }
  }, [user, isKepsek, canPlot, canCounsel, period.academicYear, period.semester]);

  useEffect(() => {
    loadData();
    if (!canCounsel || isKepsek) return undefined;
    const timer = setInterval(loadData, 30000);
    return () => clearInterval(timer);
  }, [loadData, canCounsel, isKepsek]);

  const handleOpenCrisisTranscript = async (sessionId) => {
    setLoadingCrisisDetail(true);
    const res = await kesiswaanApi.getAISessionDetail(sessionId);
    setLoadingCrisisDetail(false);
    if (res?.success && res.data) {
      setSelectedCrisisDetail(res.data);
    } else {
      setBanner({ type: 'error', message: res?.error?.message || 'Gagal membuka transkrip sesi darurat.' });
    }
  };

  const handleUpdateCrisisStatus = async (sessionId, status) => {
    const res = await kesiswaanApi.updateAISessionStatus(sessionId, status);
    if (res?.success) {
      setBanner({ type: 'success', message: `Status eskalasi sesi diperbarui menjadi ${status}.` });
      if (selectedCrisisDetail?.session?.id === sessionId) {
        setSelectedCrisisDetail((prev) => (prev ? { ...prev, session: res.data } : null));
      }
      await loadData();
    } else {
      setBanner({ type: 'error', message: res?.error?.message || 'Gagal memperbarui status sesi darurat.' });
    }
  };

  const handleSavePlot = async (e) => {
    e.preventDefault();
    setBanner(null);
    const res = await kesiswaanApi.upsertPlot({
      academic_year: period.academicYear,
      semester: period.semester,
      ...plotForm,
    });
    if (res?.success && res.data) {
      setBanner({
        type: 'success',
        message: `Plotting BK kelas ${res.data.class_name} -> ${res.data.counselor_name} disimpan.`,
      });
      setPlotForm({ class_name: '', counselor_sso_id: '', counselor_name: '', counselor_nip: '', notes: '' });
      await loadData();
    } else {
      setBanner({ type: 'error', message: res?.error?.message || 'Gagal menyimpan plotting BK.' });
    }
  };

  const handleDeletePlot = async (id) => {
    const res = await kesiswaanApi.deletePlot(id);
    if (res?.success) {
      setBanner({ type: 'success', message: 'Plotting BK dihapus.' });
      await loadData();
    }
  };

  const handleSaveReply = async (e) => {
    e.preventDefault();
    if (!replyEdit) return;
    const res = await kesiswaanApi.updateAppointment(replyEdit.id, {
      status: replyEdit.status,
      scheduled_date: replyEdit.scheduled_date,
      scheduled_time: replyEdit.scheduled_time,
      location: replyEdit.location,
      counselor_reply: replyEdit.counselor_reply,
    });
    if (res?.success) {
      setBanner({ type: 'success', message: 'Jadwal & tanggapan konseling diperbarui.' });
      setReplyEdit(null);
      await loadData();
    } else {
      setBanner({ type: 'error', message: res?.error?.message || 'Gagal memperbarui jadwal.' });
    }
  };

  const handleOpenRecordFromAppt = (appt) => {
    setRecForm({
      appointment_id: appt.id,
      student_sso_id: appt.student_sso_id,
      student_nisn: appt.student_nisn || '',
      student_name: appt.student_name,
      class_name: appt.class_name || '',
      session_date: todayIso(),
      category: bkConfig?.categories?.[0]?.value || '',
      private_counselor_notes: '',
      student_resume: '',
      student_feedback: '',
      follow_up_plan: '',
    });
    setActiveTab('catatan');
  };

  const handleSaveRecord = async (e) => {
    e.preventDefault();
    setBanner(null);
    const res = await kesiswaanApi.createSessionRecord({
      academic_year: period.academicYear,
      semester: period.semester,
      ...recForm,
      student_sso_id: recForm.student_sso_id || `nisn:${recForm.student_nisn}`,
    });
    if (res?.success) {
      setBanner({
        type: 'success',
        message: `Catatan konseling untuk ${recForm.student_name} tersimpan (Catatan Privat terpisah aman dari Resume Siswa).`,
      });
      setRecForm({
        appointment_id: '',
        student_sso_id: '',
        student_nisn: '',
        student_name: '',
        class_name: '',
        session_date: todayIso(),
        category: bkConfig?.categories?.[0]?.value || '',
        private_counselor_notes: '',
        student_resume: '',
        student_feedback: '',
        follow_up_plan: '',
      });
      await loadData();
    } else {
      setBanner({ type: 'error', message: res?.error?.message || 'Gagal menyimpan catatan konseling.' });
    }
  };

  if (loading) {
    return (
      <AppShell>
        <LoadingSkeleton label="Memuat Panel Guru BK..." />
      </AppShell>
    );
  }

  if (!user) {
    return (
      <AppShell>
        <div className="page">
          <Panel
            title="Autentikasi Diperlukan"
            icon={<Lock size={20} weight="duotone" aria-hidden="true" />}
            className="max-w-lg mx-auto w-full text-center"
          >
            <div className="flex justify-center">
              <Button
                href={buildSsoLoginUrl('/bk/panel')}
                variant="primary"
                endIcon={<ArrowRight size={16} weight="bold" aria-hidden="true" />}
              >
                Masuk dengan Akun SSO
              </Button>
            </div>
          </Panel>
        </div>
      </AppShell>
    );
  }

  if (isKepsek || !canPlot) {
    return (
      <AppShell>
        <div className="page">
          <div className="alert alert-danger max-w-xl mx-auto w-full flex-col gap-2">
            <div className="flex items-center gap-2">
              <ShieldWarning size={20} weight="duotone" aria-hidden="true" />
              <h2 className="font-bold m-0">403 — Akses Dibatasi</h2>
            </div>
            <p className="m-0">
              {isKepsek
                ? bkConfig?.principal_denied_notice ||
                  'Panel kerja Guru BK dan catatan rahasia konseling tidak dapat diakses oleh Kepala Sekolah.'
                : 'Panel kerja Guru BK, catatan rahasia konseling, dan alert siswa hanya dapat diakses oleh Guru BK / Konselor & Admin Kesiswaan yang berwenang.'}
            </p>
          </div>
        </div>
      </AppShell>
    );
  }

  const uniqueClasses = [...new Set(students.map((s) => s.class_name).filter(Boolean))].sort();
  const bkCategories = Array.isArray(bkConfig?.categories) ? bkConfig.categories : [];
  const apptStatuses = Array.isArray(bkConfig?.appointment_statuses) ? bkConfig.appointment_statuses : [];
  const crisisSessionStatuses = Array.isArray(bkConfig?.crisis_session_statuses) ? bkConfig.crisis_session_statuses : [];
  const crisisStatusLabelMap = Object.fromEntries(crisisSessionStatuses.map((s) => [s.value, s.label]));

  return (
    <AppShell>
      <div className="page">
        <PageHeader
          badge="Ruang Kerja Konselor & Admin BK"
          tone="success"
          metaBadges={[{ label: `Periode ${period.academicYear} (${period.semester})`, tone: 'primary' }]}
          title="Panel Guru BK, Privasi Konseling & Plotting Rombel"
          keyword="Panel Guru BK"
          subtitle={`Periode ${period.academicYear} (${period.semester}) · Pembina BK 1-to-1 per Rombel`}
        />

        <div className="stats-grid">
          {canCounsel && (
            <>
              <StatCard
                label="Antrian Booking"
                value={appointments.length}
                hint="Permintaan konseling"
                category="konseling"
                icon={<CalendarCheck size={24} weight="duotone" aria-hidden="true" />}
              />
              <StatCard
                label="Alert Darurat"
                value={crisisSessions.length}
                hint="Eskalasi Bot AI"
                tone={crisisSessions.length > 0 ? 'danger' : 'success'}
                icon={<WarningCircle size={24} weight="duotone" aria-hidden="true" />}
              />
              <StatCard
                label="Catatan Konseling"
                value={records.length}
                hint="Arsip sesi privat"
                tone="success"
                icon={<FileText size={24} weight="duotone" aria-hidden="true" />}
              />
            </>
          )}
          <StatCard
            label="Plotting Rombel"
            value={plots.length}
            hint="Pembina BK aktif"
            tone="primary"
            icon={<UsersThree size={24} weight="duotone" aria-hidden="true" />}
          />
        </div>

        <div className="tabs">
          {canCounsel && (
            <>
              <button
                type="button"
                onClick={() => setActiveTab('antrian')}
                className={`tab ${activeTab === 'antrian' ? 'is-active' : ''}`}
              >
                Antrian Booking &amp; Darurat ({appointments.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('catatan')}
                className={`tab ${activeTab === 'catatan' ? 'is-active' : ''}`}
              >
                Catatan Privat vs Resume ({records.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('audit')}
                className={`tab ${activeTab === 'audit' ? 'is-active' : ''}`}
              >
                Log Akses Privasi ({auditLogs.length})
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setActiveTab('plotting')}
            className={`tab ${activeTab === 'plotting' ? 'is-active' : ''}`}
          >
            Plotting Guru BK per Rombel ({plots.length})
          </button>
        </div>

      <Toast banner={banner} onClose={setBanner} />
      <ConfirmModal
        open={deletePlotId !== null}
        title="Hapus Plotting Pembina BK?"
        message="Apakah Anda yakin ingin menghapus pemetaan Guru BK untuk rombel ini?"
        confirmText="Ya, Hapus"
        cancelText="Batal"
        onCancel={() => setDeletePlotId(null)}
        onConfirm={async () => {
          const id = deletePlotId;
          setDeletePlotId(null);
          if (id !== null) await handleDeletePlot(id);
        }}
      />

      {/* TAB 1: ANTRIAN BOOKING & DARURAT */}
      {activeTab === 'antrian' && canCounsel && (
        <div className="space-y-5">
          {crisisSessions.length > 0 && (
            <Panel
              title={`Peringatan Darurat Bot AI (${crisisSessions.length})`}
              icon={<WarningCircle size={20} weight="duotone" aria-hidden="true" />}
              badges={<Badge tone="danger">Pembaruan otomatis setiap 30 detik</Badge>}
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 w-full">
                {crisisSessions.map((cs) => (
                  <Tile key={cs.id} tone="danger" className="flex flex-col items-stretch gap-2">
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <div className="list-title">{cs.student_name} ({cs.class_name || '-'})</div>
                        <div className="list-meta">Terpicu kata kunci: {cs.crisis_keyword || '-'}</div>
                      </div>
                      <Badge tone="danger">
                        {crisisStatusLabelMap[cs.status] || cs.status || '-'}
                      </Badge>
                    </div>
                    <div className="actions">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => handleOpenCrisisTranscript(cs.id)}
                      >
                        Lihat Transkrip
                      </Button>
                      {crisisSessionStatuses
                        .filter((st) => st.value !== cs.status && st.value !== 'ESCALATED')
                        .map((st) => (
                          <Button
                            key={st.value}
                            type="button"
                            size="sm"
                            variant={st.value === 'FALSE_ALARM' ? 'ghost' : 'secondary'}
                            onClick={() => handleUpdateCrisisStatus(cs.id, st.value)}
                          >
                            {st.label}
                          </Button>
                        ))}
                    </div>
                  </Tile>
                ))}
              </div>
              {loadingCrisisDetail && (
                <p className="hint flex items-center gap-2"><span className="spinner" /> Memuat transkrip percakapan darurat...</p>
              )}
              {selectedCrisisDetail && (
                <div className="kv-panel w-full space-y-3">
                  <div className="card-head">
                    <div>
                      <h3 className="card-title">
                        Transkrip Darurat: {selectedCrisisDetail.session?.student_name} ({selectedCrisisDetail.session?.class_name || '-'})
                      </h3>
                      <p className="card-subtitle">Status: {selectedCrisisDetail.session?.status}</p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setSelectedCrisisDetail(null)}
                      endIcon={<X size={14} weight="bold" aria-hidden="true" />}
                    >
                      Tutup
                    </Button>
                  </div>
                  <div className="max-h-64 overflow-y-auto space-y-2">
                    {(selectedCrisisDetail.messages || []).map((m) => (
                      m.role === 'USER' ? (
                        <div key={m.id} className="whitespace-pre-line alert alert-info flex-col gap-1">
                          <Badge tone="info" className="self-start">{m.role}</Badge>
                          <div>{m.content}</div>
                        </div>
                      ) : m.role === 'SYSTEM_CRISIS' ? (
                        <div key={m.id} className="whitespace-pre-line alert alert-danger flex-col gap-1">
                          <Badge tone="danger" className="self-start">{m.role}</Badge>
                          <div>{m.content}</div>
                        </div>
                      ) : (
                        <Tile key={m.id} tone="primary" className="whitespace-pre-line flex flex-col items-start gap-1">
                          <Badge tone="primary">{m.role}</Badge>
                          <div>{m.content}</div>
                        </Tile>
                      )
                    ))}
                  </div>
                </div>
              )}
            </Panel>
          )}

          {replyEdit && (
            <Panel
              as="form"
              onSubmit={handleSaveReply}
              title="Atur Jadwal & Tanggapi Permintaan Konseling"
              icon={<CalendarCheck size={20} weight="duotone" aria-hidden="true" />}
            >
              <div className="form">
                <div className="field">
                  <select
                    value={replyEdit.status}
                    onChange={(e) => setReplyEdit((p) => ({ ...p, status: e.target.value }))}
                    className="select"
                  >
                    {apptStatuses.length === 0 ? (
                      <option value={replyEdit.status}>{replyEdit.status}</option>
                    ) : (
                      apptStatuses.map((st) => (
                        <option key={st.value} value={st.value}>
                          {st.label}
                        </option>
                      ))
                    )}
                  </select>
                </div>
                <div className="field">
                  <input
                    type="date"
                    value={replyEdit.scheduled_date}
                    onChange={(e) => setReplyEdit((p) => ({ ...p, scheduled_date: e.target.value }))}
                    className="input"
                  />
                </div>
                <div className="field">
                  <input
                    type="time"
                    value={replyEdit.scheduled_time}
                    onChange={(e) => setReplyEdit((p) => ({ ...p, scheduled_time: e.target.value }))}
                    className="input"
                  />
                </div>
                <div className="field">
                  <input
                    type="text"
                    value={replyEdit.location}
                    onChange={(e) => setReplyEdit((p) => ({ ...p, location: e.target.value }))}
                    placeholder="Lokasi"
                    className="input"
                  />
                </div>
                <div className="field field-full">
                  <input
                    type="text"
                    value={replyEdit.counselor_reply}
                    onChange={(e) => setReplyEdit((p) => ({ ...p, counselor_reply: e.target.value }))}
                    placeholder="Pesan konfirmasi untuk siswa..."
                    className="input"
                  />
                </div>
              </div>
              <div className="actions">
                <Button type="submit" variant="primary">
                  Simpan Konfirmasi
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setReplyEdit(null)}
                >
                  Batal
                </Button>
              </div>
            </Panel>
          )}

          <Panel
            title="Daftar Pengajuan Konseling Siswa"
            icon={<ClipboardText size={20} weight="duotone" aria-hidden="true" />}
          >
            {appointments.length === 0 ? (
              <Tile tone="info" className="text-center text-sm text-[var(--text-muted)]">
                Belum ada pengajuan booking konseling masuk.
              </Tile>
            ) : (
              <div className="list">
                {appointments.map((a) => (
                  <Tile
                    key={a.id}
                    tone={a.urgency !== 'NORMAL' ? 'warning' : 'info'}
                    className="flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="list-title">{a.student_name} ({a.class_name || '-'})</span>
                        <Badge tone="primary">{a.status}</Badge>
                        {a.urgency !== 'NORMAL' && (
                          <Badge tone="danger">{a.urgency}</Badge>
                        )}
                      </div>
                      <p className="font-semibold m-0">{a.topic}</p>
                      <p className="list-meta m-0">
                        Jadwal: {a.scheduled_date || a.preferred_date} ({a.scheduled_time || a.preferred_time || '-'}) · Pembina: {a.counselor_name || '-'}
                      </p>
                    </div>
                    <div className="actions shrink-0">
                      <Button
                        type="button"
                        variant="tone"
                        tone="info"
                        size="sm"
                        onClick={() =>
                          setReplyEdit({
                            id: a.id,
                            status: a.status === 'PENDING' ? 'CONFIRMED' : a.status,
                            scheduled_date: a.scheduled_date || a.preferred_date,
                            scheduled_time: a.scheduled_time || a.preferred_time,
                            location: a.location || bkConfig?.default_location || '',
                            counselor_reply: a.counselor_reply || '',
                          })
                        }
                      >
                        Atur Jadwal
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => handleOpenRecordFromAppt(a)}
                        endIcon={<ArrowRight size={14} weight="bold" aria-hidden="true" />}
                      >
                        Tulis Catatan Sesi
                      </Button>
                    </div>
                  </Tile>
                ))}
              </div>
            )}
          </Panel>
        </div>
      )}

      {/* TAB 2: CATATAN PRIVAT VS RESUME */}
      {activeTab === 'catatan' && canCounsel && (
        <div className="space-y-5">
          <Panel
            as="form"
            onSubmit={handleSaveRecord}
            title="Buat Catatan Sesi Konseling (Pemisahan Privasi Ketat)"
            icon={<ShieldCheck size={20} weight="duotone" aria-hidden="true" />}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="field">
                <label className="label required">Nama Siswa</label>
                <input
                  type="text"
                  required
                  placeholder="Nama lengkap siswa"
                  value={recForm.student_name}
                  onChange={(e) => setRecForm((p) => ({ ...p, student_name: e.target.value }))}
                  className="input"
                />
              </div>
              <div className="field">
                <label className="label required">NISN / ID SSO</label>
                <input
                  type="text"
                  required
                  placeholder="NISN atau ID SSO"
                  value={recForm.student_nisn}
                  onChange={(e) => setRecForm((p) => ({ ...p, student_nisn: e.target.value }))}
                  className="input"
                />
              </div>
              <div className="field">
                <label className="label">Kelas</label>
                <input
                  type="text"
                  placeholder="cth: 8B"
                  value={recForm.class_name}
                  onChange={(e) => setRecForm((p) => ({ ...p, class_name: e.target.value }))}
                  className="input"
                />
              </div>
              <div className="field">
                <label className="label">Bidang Layanan</label>
                <select
                  value={recForm.category}
                  onChange={(e) => setRecForm((p) => ({ ...p, category: e.target.value }))}
                  className="select"
                >
                  {bkCategories.length === 0 ? (
                    <option value="">Memuat kategori...</option>
                  ) : (
                    bkCategories.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div className="field">
                <label className="label">Tanggal Sesi</label>
                <input
                  type="date"
                  value={recForm.session_date}
                  onChange={(e) => setRecForm((p) => ({ ...p, session_date: e.target.value }))}
                  className="input"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <Tile tone="danger" className="flex flex-col items-stretch gap-2">
                <Badge tone="danger" className="self-start">
                  RAHASIA KHUSUS GURU BK · PRIVATE
                </Badge>
                <p className="m-0 text-sm">
                  Catatan klinis/asesmen di bawah ini TIDAK PERNAH dikirim ke siswa maupun Kepala Sekolah.
                </p>
                <textarea
                  rows={4}
                  value={recForm.private_counselor_notes}
                  onChange={(e) => setRecForm((p) => ({ ...p, private_counselor_notes: e.target.value }))}
                  placeholder="Catatan observasi rahasia khusus konselor BK..."
                  className="textarea"
                />
              </Tile>

              <Tile tone="success" className="flex flex-col items-stretch gap-2">
                <Badge tone="success" className="self-start">
                  TERBUKA UNTUK SISWA · RESUME &amp; FEEDBACK
                </Badge>
                <textarea
                  rows={2}
                  value={recForm.student_resume}
                  onChange={(e) => setRecForm((p) => ({ ...p, student_resume: e.target.value }))}
                  placeholder="Resume sesi yang dapat dibaca siswa..."
                  className="textarea"
                />
                <input
                  type="text"
                  value={recForm.student_feedback}
                  onChange={(e) => setRecForm((p) => ({ ...p, student_feedback: e.target.value }))}
                  placeholder="Feedback / pesan dukungan untuk siswa..."
                  className="input"
                />
                <input
                  type="text"
                  value={recForm.follow_up_plan}
                  onChange={(e) => setRecForm((p) => ({ ...p, follow_up_plan: e.target.value }))}
                  placeholder="Rencana tindak lanjut bersama..."
                  className="input"
                />
              </Tile>
            </div>

            <div className="actions">
              <Button type="submit" variant="primary">
                Simpan Catatan Sesi Konseling
              </Button>
            </div>
          </Panel>

          <Panel
            title="Arsip Catatan Konseling Guru BK"
            icon={<FileText size={20} weight="duotone" aria-hidden="true" />}
          >
            {records.length === 0 ? (
              <Tile tone="info" className="text-center text-sm text-[var(--text-muted)]">
                Belum ada arsip catatan konseling.
              </Tile>
            ) : (
              <div className="list">
                {records.map((r) => (
                  <div key={r.id} className="kv-panel space-y-3">
                    <div className="flex flex-wrap justify-between gap-2">
                      <span className="list-title">{r.student_name} ({r.class_name || '-'}) · {r.category}</span>
                      <span className="list-meta">{r.session_date}</span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 w-full">
                      <div className="alert alert-danger flex-col gap-1">
                        <strong>Private Notes BK:</strong>
                        <p className="m-0 whitespace-pre-line">{r.private_counselor_notes || '-'}</p>
                      </div>
                      <div className="alert alert-success flex-col gap-1">
                        <strong>Resume Siswa:</strong>
                        <p className="m-0 whitespace-pre-line">{r.student_resume || '-'}</p>
                        {r.student_feedback && <p className="m-0 mt-1 font-medium">Feedback: {r.student_feedback}</p>}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>
      )}

      {/* TAB 3: PLOTTING GURU BK PER ROMBEL */}
      {activeTab === 'plotting' && (
        <div className="space-y-5">
          <Panel
            as="form"
            onSubmit={handleSavePlot}
            title="Atur Plotting 1-to-1 Guru BK Pembina Rombel"
            subtitle="Setiap rombel (kelas) dipetakan ke tepat satu Guru BK pembina aktif untuk menerima eskalasi darurat dan booking otomatis siswa kelas tersebut."
            icon={<UsersThree size={20} weight="duotone" aria-hidden="true" />}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="field">
                <label className="label required">Nama Kelas / Rombel</label>
                <input
                  type="text"
                  required
                  list="spenspra-classes"
                  placeholder="cth: 7A"
                  value={plotForm.class_name}
                  onChange={(e) => setPlotForm((p) => ({ ...p, class_name: e.target.value }))}
                  className="input"
                />
                <datalist id="spenspra-classes">
                  {uniqueClasses.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
              <div className="field">
                <label className="label">Pilih Guru BK dari SSO</label>
                <select
                  value={plotForm.counselor_sso_id}
                  onChange={(e) => {
                    const g = teachers.find((t) => String(t.id) === e.target.value);
                    setPlotForm((p) => ({
                      ...p,
                      counselor_sso_id: e.target.value,
                      counselor_name: g ? g.full_name : p.counselor_name,
                      counselor_nip: g ? g.nip || '' : p.counselor_nip,
                    }));
                  }}
                  className="select"
                >
                  <option value="">-- Pilih Guru / Isi Manual --</option>
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.full_name} {t.nip ? `(${t.nip})` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label className="label required">Nama Guru BK</label>
                <input
                  type="text"
                  required
                  placeholder="Nama Pembina BK"
                  value={plotForm.counselor_name}
                  onChange={(e) =>
                    setPlotForm((p) => ({
                      ...p,
                      counselor_name: e.target.value,
                      counselor_sso_id: p.counselor_sso_id || `manual:${e.target.value}`,
                    }))
                  }
                  className="input"
                />
              </div>
              <div className="field">
                <label className="label">NIP (Opsional)</label>
                <input
                  type="text"
                  placeholder="NIP"
                  value={plotForm.counselor_nip}
                  onChange={(e) => setPlotForm((p) => ({ ...p, counselor_nip: e.target.value }))}
                  className="input"
                />
              </div>
            </div>
            <div className="actions">
              <Button type="submit" variant="primary">
                Simpan Plotting Rombel
              </Button>
            </div>
          </Panel>

          <Panel
            title="Daftar Plotting Rombel Aktif"
            icon={<UsersThree size={20} weight="duotone" aria-hidden="true" />}
          >
            {plots.length === 0 ? (
              <Tile tone="primary" className="text-center text-sm text-[var(--text-muted)]">
                Belum ada plotting pembina BK per rombel.
              </Tile>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {plots.map((pl) => (
                  <Tile key={pl.id} tone="primary" className="flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <Badge tone="primary">
                        Kelas {pl.class_name}
                      </Badge>
                      <div className="list-title">{pl.counselor_name}</div>
                      <div className="list-meta">NIP {pl.counselor_nip || '-'}</div>
                    </div>
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      onClick={() => setDeletePlotId(pl.id)}
                      className="shrink-0"
                    >
                      Hapus
                    </Button>
                  </Tile>
                ))}
              </div>
            )}
          </Panel>
        </div>
      )}

      {/* TAB 4: LOG AKSES PRIVASI SAYA */}
      {activeTab === 'audit' && canCounsel && (
        <Panel
          title="Log Audit Akses Privasi Konselor"
          subtitle="Hanya mencatat metadata akses (aksi, ID sumber daya, waktu, IP). Isi catatan konseling tidak pernah disimpan di log audit."
          icon={<ShieldCheck size={20} weight="duotone" aria-hidden="true" />}
          badges={
            bkConfig ? (
              <Badge tone="primary">
                Enkripsi Kolom: {bkConfig.encryption_enabled ? 'Aktif (AES-256-GCM)' : 'Belum dikonfigurasi'} · Retensi: {bkConfig.retention_days} hari
              </Badge>
            ) : null
          }
        >
          {auditLogs.length === 0 ? (
            <Tile tone="info" className="text-center text-sm text-[var(--text-muted)]">
              Belum ada riwayat akses sensitif tercatat.
            </Tile>
          ) : (
            <div className="overflow-x-auto border border-[var(--border)] rounded-[var(--radius-card)]">
              <table className="table">
                <thead>
                  <tr>
                    <th>Waktu</th>
                    <th>Aksi</th>
                    <th>Sumber Daya</th>
                    <th>Alamat IP</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLogs.map((al) => (
                    <tr key={al.id} className="is-hover">
                      <td className="whitespace-nowrap">
                        {al.created_at ? new Date(al.created_at).toLocaleString('id-ID') : '-'}
                      </td>
                      <td className="font-semibold">{al.action}</td>
                      <td>
                        {al.resource_type} {al.resource_id ? `(${al.resource_id})` : ''}
                      </td>
                      <td>{al.ip_address || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      )}
    </div>
    </AppShell>
  );
}
