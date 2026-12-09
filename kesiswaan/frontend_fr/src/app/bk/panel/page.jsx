'use client';

import React, { useCallback, useEffect, useState } from 'react';
import AppShell, { useKesiswaanAuth } from '@/components/AppShell';
import ConfirmModal from '@/components/ConfirmModal';
import LoadingSkeleton from '@/components/LoadingSkeleton';
import Toast from '@/components/Toast';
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
        <div className="kesiswaan-page max-w-lg mx-auto rounded-2xl border border-[#E5E7EB] bg-white p-6 text-center space-y-3">
          <h2 className="text-base font-bold text-[#172033]">Autentikasi Diperlukan</h2>
          <a href={buildSsoLoginUrl('/bk/panel')} className="inline-block px-4 py-2 rounded-lg bg-[#4B3B78] text-xs font-bold text-white">
            Masuk dengan Akun SSO →
          </a>
        </div>
      </AppShell>
    );
  }

  if (isKepsek || !canPlot) {
    return (
      <AppShell>
        <div className="kesiswaan-page max-w-xl mx-auto rounded-2xl border border-[#E6B8B3] bg-[#FFF9F8] p-6 space-y-2 text-[#C0392B]">
          <h2 className="text-base font-bold">403 — Akses Dibatasi</h2>
          <p className="text-xs leading-relaxed">
            {isKepsek
              ? bkConfig?.principal_denied_notice ||
                'Panel kerja Guru BK dan catatan rahasia konseling tidak dapat diakses oleh Kepala Sekolah.'
              : 'Panel kerja Guru BK, catatan rahasia konseling, dan alert siswa hanya dapat diakses oleh Guru BK / Konselor & Admin Kesiswaan yang berwenang.'}
          </p>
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
      <div className="kesiswaan-page space-y-6 pb-8">
      <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 sm:p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#F7FCF9] text-[#2E7D5B] border border-[#B8DEC9]">
            Ruang Kerja Konselor &amp; Admin BK
          </span>
          <h1 className="text-xl font-bold text-[#172033]">Panel Guru BK, Privasi Konseling &amp; Plotting Rombel</h1>
          <p className="text-xs text-[#667085]">
            Periode {period.academicYear} ({period.semester}) · Pembina BK 1-to-1 per Rombel
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {canCounsel && (
            <>
              <button
                type="button"
                onClick={() => setActiveTab('antrian')}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold ${
                  activeTab === 'antrian' ? 'bg-[#4B3B78] text-white' : 'bg-[#F8F9FC] border border-[#E5E7EB]'
                }`}
              >
                Antrian Booking &amp; Darurat ({appointments.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('catatan')}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold ${
                  activeTab === 'catatan' ? 'bg-[#4B3B78] text-white' : 'bg-[#F8F9FC] border border-[#E5E7EB]'
                }`}
              >
                Catatan Privat vs Resume ({records.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('audit')}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold ${
                  activeTab === 'audit' ? 'bg-[#4B3B78] text-white' : 'bg-[#F8F9FC] border border-[#E5E7EB]'
                }`}
              >
                Log Akses Privasi ({auditLogs.length})
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setActiveTab('plotting')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold ${
              activeTab === 'plotting' ? 'bg-[#4B3B78] text-white' : 'bg-[#F8F9FC] border border-[#E5E7EB]'
            }`}
          >
            Plotting Guru BK per Rombel ({plots.length})
          </button>
        </div>
      </section>

      <Toast banner={banner} onClose={setBanner} />
      <ConfirmModal
        open={deletePlotId !== null}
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
            <section className="rounded-[14px] border-2 border-[#C0392B] bg-[#FFF9F8] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[#C0392B]">Peringatan Darurat Bot AI ({crisisSessions.length})</h2>
                <span className="text-[11px] text-[#C0392B]">Pembaruan otomatis setiap 30 detik</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {crisisSessions.map((cs) => (
                  <div key={cs.id} className="rounded-[10px] bg-white border border-[#E6B8B3] p-3 text-xs space-y-2">
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <strong className="text-[#172033]">{cs.student_name} ({cs.class_name || '-'})</strong>
                        <p className="text-[11px] text-[#667085] mt-0.5">Terpicu kata kunci: {cs.crisis_keyword || '-'}</p>
                      </div>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FFF9F8] border border-[#E6B8B3] text-[#C0392B]">
                        {crisisStatusLabelMap[cs.status] || cs.status || '-'}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleOpenCrisisTranscript(cs.id)}
                        className="px-2.5 py-1 rounded-md border border-[#E5E7EB] text-[11px] font-semibold hover:bg-[#EDEAF5]"
                      >
                        Lihat Transkrip
                      </button>
                      {crisisSessionStatuses
                        .filter((st) => st.value !== cs.status && st.value !== 'ESCALATED')
                        .map((st) => (
                          <button
                            key={st.value}
                            type="button"
                            onClick={() => handleUpdateCrisisStatus(cs.id, st.value)}
                            className={`px-2.5 py-1 rounded-md text-[11px] font-semibold ${
                              st.value === 'CLOSED'
                                ? 'bg-[#2E7D5B] text-white hover:bg-[#236348]'
                                : st.value === 'FALSE_ALARM'
                                  ? 'border border-[#E5E7EB] bg-[#F8F9FC] text-[#172033] hover:bg-[#EDEAF5]'
                                  : 'bg-[#4B3B78] text-white hover:bg-[#3D2E66]'
                            }`}
                          >
                            {st.label}
                          </button>
                        ))}
                    </div>
                  </div>
                ))}
              </div>
              {loadingCrisisDetail && (
                <p className="text-xs text-[#667085]">Memuat transkrip percakapan darurat...</p>
              )}
              {selectedCrisisDetail && (
                <div className="rounded-xl border border-[#E6B8B3] bg-white p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 border-b border-[#E5E7EB] pb-2">
                    <div>
                      <h3 className="text-xs font-bold text-[#172033]">
                        Transkrip Darurat: {selectedCrisisDetail.session?.student_name} ({selectedCrisisDetail.session?.class_name || '-'})
                      </h3>
                      <p className="text-[11px] text-[#667085]">Status: {selectedCrisisDetail.session?.status}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedCrisisDetail(null)}
                      className="text-[11px] font-semibold text-[#667085] hover:text-[#172033]"
                    >
                      Tutup ✕
                    </button>
                  </div>
                  <div className="max-h-64 overflow-y-auto space-y-2 text-xs">
                    {(selectedCrisisDetail.messages || []).map((m) => (
                      <div
                        key={m.id}
                        className={`rounded-lg p-2.5 whitespace-pre-line ${
                          m.role === 'USER'
                            ? 'bg-[#EDEAF5] text-[#172033]'
                            : m.role === 'SYSTEM_CRISIS'
                              ? 'bg-[#FFF9F8] border border-[#E6B8B3] text-[#C0392B]'
                              : 'bg-[#F8F9FC] border border-[#E5E7EB] text-[#172033]'
                        }`}
                      >
                        <p className="text-[10px] font-bold opacity-75 mb-0.5">{m.role}</p>
                        {m.content}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {replyEdit && (
            <form onSubmit={handleSaveReply} className="rounded-[14px] border border-[#B9B0D2] bg-[#EDEAF5] p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#30264F]">Atur Jadwal &amp; Tanggapi Permintaan Konseling</h3>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <select
                  value={replyEdit.status}
                  onChange={(e) => setReplyEdit((p) => ({ ...p, status: e.target.value }))}
                  className="px-3 py-2 rounded-lg border border-[#E5E7EB] bg-white text-xs"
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
                <input
                  type="date"
                  value={replyEdit.scheduled_date}
                  onChange={(e) => setReplyEdit((p) => ({ ...p, scheduled_date: e.target.value }))}
                  className="px-3 py-2 rounded-lg border border-[#E5E7EB] bg-white text-xs"
                />
                <input
                  type="time"
                  value={replyEdit.scheduled_time}
                  onChange={(e) => setReplyEdit((p) => ({ ...p, scheduled_time: e.target.value }))}
                  className="px-3 py-2 rounded-lg border border-[#E5E7EB] bg-white text-xs"
                />
                <input
                  type="text"
                  value={replyEdit.location}
                  onChange={(e) => setReplyEdit((p) => ({ ...p, location: e.target.value }))}
                  placeholder="Lokasi"
                  className="px-3 py-2 rounded-lg border border-[#E5E7EB] bg-white text-xs"
                />
              </div>
              <input
                type="text"
                value={replyEdit.counselor_reply}
                onChange={(e) => setReplyEdit((p) => ({ ...p, counselor_reply: e.target.value }))}
                placeholder="Pesan konfirmasi untuk siswa..."
                className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] bg-white text-xs"
              />
              <div className="flex gap-2">
                <button type="submit" className="px-4 py-2 rounded-lg bg-[#4B3B78] text-xs font-bold text-white">
                  Simpan Konfirmasi
                </button>
                <button
                  type="button"
                  onClick={() => setReplyEdit(null)}
                  className="px-4 py-2 rounded-lg bg-white border border-[#E5E7EB] text-xs font-semibold"
                >
                  Batal
                </button>
              </div>
            </form>
          )}

          <section className="rounded-[14px] border border-[#E5E7EB] bg-white p-5 space-y-3">
            <h2 className="text-sm font-bold text-[#172033]">Daftar Pengajuan Konseling Siswa</h2>
            {appointments.length === 0 ? (
              <p className="text-xs text-[#667085]">Belum ada pengajuan booking konseling masuk.</p>
            ) : (
              <div className="space-y-2.5">
                {appointments.map((a) => (
                  <div key={a.id} className="rounded-[10px] border border-[#E5E7EB] p-4 flex flex-col sm:flex-row justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <strong className="text-xs text-[#172033]">{a.student_name} ({a.class_name || '-'})</strong>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#EDEAF5] text-[#30264F]">{a.status}</span>
                        {a.urgency !== 'NORMAL' && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FFF9F8] text-[#C0392B] border border-[#E6B8B3]">{a.urgency}</span>
                        )}
                      </div>
                      <p className="text-xs font-semibold text-[#4B3B78]">{a.topic}</p>
                      <p className="text-[11px] text-[#667085]">
                        Jadwal: {a.scheduled_date || a.preferred_date} ({a.scheduled_time || a.preferred_time || '-'}) · Pembina: {a.counselor_name || '-'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-start gap-2 shrink-0">
                      <button
                        type="button"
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
                        className="px-3 py-1.5 rounded-lg border border-[#E5E7EB] text-[11px] font-semibold hover:bg-[#EDEAF5]"
                      >
                        Atur Jadwal
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenRecordFromAppt(a)}
                        className="px-3 py-1.5 rounded-lg bg-[#2E7D5B] text-[11px] font-bold text-white hover:bg-[#236348]"
                      >
                        Tulis Catatan Sesi →
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: CATATAN PRIVAT VS RESUME */}
      {activeTab === 'catatan' && canCounsel && (
        <div className="space-y-5">
          <form onSubmit={handleSaveRecord} className="rounded-[14px] border border-[#E5E7EB] bg-white p-5 space-y-4">
            <h2 className="text-sm font-bold text-[#172033]">Buat Catatan Sesi Konseling (Pemisahan Privasi Ketat)</h2>

            <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
              <input
                type="text"
                required
                placeholder="Nama Siswa *"
                value={recForm.student_name}
                onChange={(e) => setRecForm((p) => ({ ...p, student_name: e.target.value }))}
                className="px-3 py-2 rounded-lg border border-[#E5E7EB] text-xs"
              />
              <input
                type="text"
                required
                placeholder="NISN / ID SSO *"
                value={recForm.student_nisn}
                onChange={(e) => setRecForm((p) => ({ ...p, student_nisn: e.target.value }))}
                className="px-3 py-2 rounded-lg border border-[#E5E7EB] text-xs"
              />
              <input
                type="text"
                placeholder="Kelas (cth: 8B)"
                value={recForm.class_name}
                onChange={(e) => setRecForm((p) => ({ ...p, class_name: e.target.value }))}
                className="px-3 py-2 rounded-lg border border-[#E5E7EB] text-xs"
              />
              <select
                value={recForm.category}
                onChange={(e) => setRecForm((p) => ({ ...p, category: e.target.value }))}
                className="px-3 py-2 rounded-lg border border-[#E5E7EB] text-xs"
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
              <input
                type="date"
                value={recForm.session_date}
                onChange={(e) => setRecForm((p) => ({ ...p, session_date: e.target.value }))}
                className="px-3 py-2 rounded-lg border border-[#E5E7EB] text-xs"
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-xl border border-[#E6B8B3] bg-[#FFF9F8] p-4 space-y-2">
                <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-white text-[#C0392B] border border-[#E6B8B3]">
                  RAHASIA KHUSUS GURU BK · PRIVATE
                </span>
                <p className="text-[11px] text-[#C0392B]">
                  Catatan klinis/asesmen di bawah ini TIDAK PERNAH dikirim ke siswa maupun Kepala Sekolah.
                </p>
                <textarea
                  rows={4}
                  value={recForm.private_counselor_notes}
                  onChange={(e) => setRecForm((p) => ({ ...p, private_counselor_notes: e.target.value }))}
                  placeholder="Catatan observasi rahasia khusus konselor BK..."
                  className="w-full px-3 py-2 rounded-lg border border-[#E6B8B3] bg-white text-xs"
                />
              </div>

              <div className="rounded-xl border border-[#B8DEC9] bg-[#F7FCF9] p-4 space-y-2">
                <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-white text-[#2E7D5B] border border-[#B8DEC9]">
                  TERBUKA UNTUK SISWA · RESUME &amp; FEEDBACK
                </span>
                <textarea
                  rows={2}
                  value={recForm.student_resume}
                  onChange={(e) => setRecForm((p) => ({ ...p, student_resume: e.target.value }))}
                  placeholder="Resume sesi yang dapat dibaca siswa..."
                  className="w-full px-3 py-2 rounded-lg border border-[#B8DEC9] bg-white text-xs"
                />
                <input
                  type="text"
                  value={recForm.student_feedback}
                  onChange={(e) => setRecForm((p) => ({ ...p, student_feedback: e.target.value }))}
                  placeholder="Feedback / pesan dukungan untuk siswa..."
                  className="w-full px-3 py-2 rounded-lg border border-[#B8DEC9] bg-white text-xs"
                />
                <input
                  type="text"
                  value={recForm.follow_up_plan}
                  onChange={(e) => setRecForm((p) => ({ ...p, follow_up_plan: e.target.value }))}
                  placeholder="Rencana tindak lanjut bersama..."
                  className="w-full px-3 py-2 rounded-lg border border-[#B8DEC9] bg-white text-xs"
                />
              </div>
            </div>

            <button type="submit" className="px-4 py-2 rounded-lg bg-[#4B3B78] text-xs font-bold text-white hover:bg-[#3D2E66]">
              Simpan Catatan Sesi Konseling
            </button>
          </form>

          <section className="rounded-[14px] border border-[#E5E7EB] bg-white p-5 space-y-3">
            <h2 className="text-sm font-bold text-[#172033]">Arsip Catatan Konseling Guru BK</h2>
            {records.length === 0 ? (
              <p className="text-xs text-[#667085]">Belum ada arsip catatan konseling.</p>
            ) : (
              <div className="space-y-3">
                {records.map((r) => (
                  <div key={r.id} className="rounded-[10px] border border-[#E5E7EB] p-4 space-y-2">
                    <div className="flex justify-between text-xs">
                      <strong>{r.student_name} ({r.class_name || '-'}) · {r.category}</strong>
                      <span className="text-[#667085]">{r.session_date}</span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
                      <div className="rounded-lg bg-[#FFF9F8] border border-[#E6B8B3] p-2.5">
                        <strong className="text-[#C0392B]">Private Notes BK:</strong>
                        <p className="text-[#172033] mt-0.5 whitespace-pre-line">{r.private_counselor_notes || '-'}</p>
                      </div>
                      <div className="rounded-lg bg-[#F7FCF9] border border-[#B8DEC9] p-2.5">
                        <strong className="text-[#2E7D5B]">Resume Siswa:</strong>
                        <p className="text-[#172033] mt-0.5 whitespace-pre-line">{r.student_resume || '-'}</p>
                        {r.student_feedback && <p className="text-[#4B3B78] mt-1">Feedback: {r.student_feedback}</p>}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: PLOTTING GURU BK PER ROMBEL */}
      {activeTab === 'plotting' && (
        <div className="space-y-5">
          <form onSubmit={handleSavePlot} className="rounded-[14px] border border-[#E5E7EB] bg-white p-5 space-y-4">
            <h2 className="text-sm font-bold text-[#172033]">Atur Plotting 1-to-1 Guru BK Pembina Rombel</h2>
            <p className="text-xs text-[#667085]">
              Setiap rombel (kelas) dipetakan ke tepat satu Guru BK pembina aktif untuk menerima eskalasi darurat dan booking otomatis siswa kelas tersebut.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#667085] mb-1">Nama Kelas / Rombel *</label>
                <input
                  type="text"
                  required
                  list="spenspra-classes"
                  placeholder="cth: 7A"
                  value={plotForm.class_name}
                  onChange={(e) => setPlotForm((p) => ({ ...p, class_name: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] text-xs"
                />
                <datalist id="spenspra-classes">
                  {uniqueClasses.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#667085] mb-1">Pilih Guru BK dari SSO</label>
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
                  className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] text-xs"
                >
                  <option value="">-- Pilih Guru / Isi Manual --</option>
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.full_name} {t.nip ? `(${t.nip})` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#667085] mb-1">Nama Guru BK *</label>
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
                  className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#667085] mb-1">NIP (Opsional)</label>
                <input
                  type="text"
                  placeholder="NIP"
                  value={plotForm.counselor_nip}
                  onChange={(e) => setPlotForm((p) => ({ ...p, counselor_nip: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] text-xs"
                />
              </div>
            </div>
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#2E7D5B] text-xs font-bold text-white hover:bg-[#236348]">
              Simpan Plotting Rombel
            </button>
          </form>

          <section className="rounded-[14px] border border-[#E5E7EB] bg-white p-5 space-y-3">
            <h2 className="text-sm font-bold text-[#172033]">Daftar Plotting Rombel Aktif</h2>
            {plots.length === 0 ? (
              <p className="text-xs text-[#667085]">Belum ada plotting pembina BK per rombel.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {plots.map((pl) => (
                  <div key={pl.id} className="rounded-[10px] border border-[#E5E7EB] p-3.5 flex justify-between gap-3">
                    <div>
                      <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#EDEAF5] text-[#30264F]">
                        Kelas {pl.class_name}
                      </span>
                      <p className="text-xs font-bold text-[#172033] mt-1">{pl.counselor_name}</p>
                      <p className="text-[11px] text-[#667085]">NIP {pl.counselor_nip || '-'}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDeletePlotId(pl.id)}
                      className="text-[11px] text-[#C0392B] hover:underline self-start"
                    >
                      Hapus
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 4: LOG AKSES PRIVASI SAYA */}
      {activeTab === 'audit' && canCounsel && (
        <section className="rounded-[14px] border border-[#E5E7EB] bg-white p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#172033]">Log Audit Akses Privasi Konselor</h2>
              <p className="text-xs text-[#667085]">
                Hanya mencatat metadata akses (aksi, ID sumber daya, waktu, IP). Isi catatan konseling tidak pernah disimpan di log audit.
              </p>
            </div>
            {bkConfig && (
              <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#EDEAF5] text-[#30264F]">
                Enkripsi Kolom: {bkConfig.encryption_enabled ? 'Aktif (AES-256-GCM)' : 'Belum dikonfigurasi'} · Retensi: {bkConfig.retention_days} hari
              </span>
            )}
          </div>
          {auditLogs.length === 0 ? (
            <p className="text-xs text-[#667085]">Belum ada riwayat akses sensitif tercatat.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E5E7EB] text-[11px] text-[#667085]">
                    <th className="py-2 pr-3">Waktu</th>
                    <th className="py-2 pr-3">Aksi</th>
                    <th className="py-2 pr-3">Sumber Daya</th>
                    <th className="py-2">Alamat IP</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLogs.map((al) => (
                    <tr key={al.id} className="border-b border-[#F3F4F6]">
                      <td className="py-2 pr-3 whitespace-nowrap text-[#667085]">
                        {al.created_at ? new Date(al.created_at).toLocaleString('id-ID') : '-'}
                      </td>
                      <td className="py-2 pr-3 font-semibold text-[#172033]">{al.action}</td>
                      <td className="py-2 pr-3 text-[#4B3B78]">
                        {al.resource_type} {al.resource_id ? `(${al.resource_id})` : ''}
                      </td>
                      <td className="py-2 text-[#667085]">{al.ip_address || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
    </AppShell>
  );
}
