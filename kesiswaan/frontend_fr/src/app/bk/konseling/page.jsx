'use client';

import Link from 'next/link';
import React, { useCallback, useEffect, useState } from 'react';
import AppShell, { useKesiswaanAuth } from '@/components/AppShell';
import LoadingSkeleton from '@/components/LoadingSkeleton';
import Toast from '@/components/Toast';
import { kesiswaanApi } from '@/lib/kesiswaanApi';
import { buildSsoLoginUrl, isBKRole, isPrincipalRole, isStudentRole } from '@/lib/tokenStorage';

function todayIso() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export default function StudentKonselingPage() {
  const { user, role, period, loading } = useKesiswaanAuth();
  const isKepsek = isPrincipalRole(role);
  const isSiswa = isStudentRole(role);
  const isCounselor = isBKRole(role);

  const [bkConfig, setBkConfig] = useState(null);
  const [activeTab, setActiveTab] = useState('ai'); // ai | booking | resume
  const [myPlot, setMyPlot] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [activeSessionId, setActiveSessionId] = useState('');
  const [messages, setMessages] = useState([]);
  const [crisisAlert, setCrisisAlert] = useState(null);
  const [warningAlert, setWarningAlert] = useState(false);
  const [aiQuota, setAiQuota] = useState(null);
  const [consentChecked, setConsentChecked] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [sendingChat, setSendingChat] = useState(false);

  const [appointments, setAppointments] = useState([]);
  const [records, setRecords] = useState([]);
  const [banner, setBanner] = useState(null);

  const [bookingForm, setBookingForm] = useState({
    topic: '',
    description: '',
    preferred_date: todayIso(),
    preferred_time: '',
    urgency: '',
  });

  const className = user?.class_name || '';

  useEffect(() => {
    if (!user) return;
    kesiswaanApi.getBKConfig().then((res) => {
      if (res?.success && res.data) {
        setBkConfig(res.data);
        setBookingForm((prev) => ({
          ...prev,
          preferred_time: prev.preferred_time || res.data.default_preferred_time || '',
          urgency: prev.urgency || res.data.urgencies?.[0]?.value || '',
        }));
      }
    });
  }, [user]);

  const loadAll = useCallback(async () => {
    if (!user || isKepsek || !isSiswa) return;
    const [plotRes, sessRes, apptRes, recRes, quotaRes] = await Promise.all([
      className
        ? kesiswaanApi.findMyClassPlot({
            className,
            academicYear: period.academicYear,
            semester: period.semester,
          })
        : Promise.resolve(null),
      kesiswaanApi.listMyAISessions(),
      kesiswaanApi.listAppointments(),
      kesiswaanApi.listMyPublicRecords(),
      kesiswaanApi.getMyBKAIQuota(),
    ]);

    if (plotRes?.success) setMyPlot(plotRes.data || null);
    if (sessRes?.success) {
      const list = sessRes.data?.items || [];
      setSessions(list);
      if (list.length > 0 && !activeSessionId) {
        setActiveSessionId(list[0].id);
      }
    }
    if (apptRes?.success) setAppointments(apptRes.data?.items || []);
    if (recRes?.success) setRecords(recRes.data?.items || []);
    if (quotaRes?.success && quotaRes.data) setAiQuota(quotaRes.data);
  }, [user, isKepsek, isSiswa, className, period.academicYear, period.semester, activeSessionId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!activeSessionId || isKepsek || !isSiswa) {
      setMessages([]);
      return;
    }
    kesiswaanApi.getAISessionDetail(activeSessionId).then((res) => {
      if (res?.success && res.data) {
        setMessages(res.data.messages || []);
        setWarningAlert(false);
        if (res.data.session?.crisis_flag) {
          setCrisisAlert({ keyword: res.data.session.crisis_keyword });
        } else {
          setCrisisAlert(null);
        }
      }
    });
  }, [activeSessionId, isKepsek, isSiswa]);

  const handleStartNewSession = async () => {
    setBanner(null);
    const consentedNow = consentChecked || sessions.some((s) => Boolean(s.consent_accepted_at));
    if (!consentedNow) {
      setBanner({ type: 'error', message: 'Silakan centang persetujuan privasi terlebih dahulu sebelum memulai sesi.' });
      return;
    }
    const res = await kesiswaanApi.createAISession({
      academic_year: period.academicYear,
      semester: period.semester,
      student_nisn: user?.nisn || '',
      student_name: user?.name || user?.full_name || user?.username || 'Siswa',
      class_name: className,
      title: `Konsultasi ${todayIso()}`,
      privacy_consent_accepted: consentedNow,
    });
    if (res?.success && res.data?.session) {
      setSessions((prev) => [res.data.session, ...prev]);
      setActiveSessionId(res.data.session.id);
      setMessages(res.data.messages || []);
      setCrisisAlert(null);
      setWarningAlert(false);
    } else {
      setBanner({ type: 'error', message: res?.error?.message || 'Gagal memulai sesi AI BK.' });
    }
  };

  const handleSendChat = async (e) => {
    e.preventDefault();
    const content = chatInput.trim();
    if (!content || sendingChat) return;
    const consentedNow = consentChecked || sessions.some((s) => Boolean(s.consent_accepted_at));
    if (!consentedNow) {
      setBanner({ type: 'error', message: 'Silakan setujui pemberitahuan privasi terlebih dahulu sebelum mengirim pesan.' });
      return;
    }
    setSendingChat(true);
    setBanner(null);
    try {
      let sid = activeSessionId;
      if (!sid) {
        const created = await kesiswaanApi.createAISession({
          academic_year: period.academicYear,
          semester: period.semester,
          student_nisn: user?.nisn || '',
          student_name: user?.name || user?.full_name || user?.username || 'Siswa',
          class_name: className,
          title: content.slice(0, 48),
          initial_message: content,
          privacy_consent_accepted: consentedNow,
        });
        if (created?.success && created.data?.session) {
          setSessions((prev) => [created.data.session, ...prev]);
          setActiveSessionId(created.data.session.id);
          setMessages(created.data.messages || []);
          if (created.data.session.crisis_flag) {
            setCrisisAlert({ keyword: created.data.session.crisis_keyword });
          }
          setChatInput('');
          await loadAll();
        } else {
          setBanner({ type: 'error', message: created?.error?.message || 'Gagal mengirim pesan.' });
        }
        return;
      }

      const sent = await kesiswaanApi.sendAIMessage(sid, content);
      if (sent?.success && sent.data) {
        setMessages((prev) => [...prev, sent.data.user_message, sent.data.reply_message]);
        if (sent.data.crisis_detected) {
          setCrisisAlert({ keyword: sent.data.crisis_keyword });
          setWarningAlert(false);
        } else if (sent.data.warning_detected) {
          setWarningAlert(true);
        }
        setChatInput('');
        await loadAll();
      } else {
        setBanner({ type: 'error', message: sent?.error?.message || 'Gagal mengirim pesan ke Asisten AI BK.' });
      }
    } finally {
      setSendingChat(false);
    }
  };

  const handleSubmitBooking = async (e) => {
    e.preventDefault();
    setBanner(null);
    const res = await kesiswaanApi.createAppointment({
      academic_year: period.academicYear,
      semester: period.semester,
      student_nisn: user?.nisn || '',
      student_name: user?.name || user?.full_name || user?.username || 'Siswa',
      class_name: className,
      ai_session_id: activeSessionId || '',
      ...bookingForm,
    });
    if (res?.success && res.data) {
      setBanner({
        type: 'success',
        message: res.data.counselor_name
          ? `Permintaan konseling dijadwalkan & diteruskan otomatis ke ${res.data.counselor_name}.`
          : 'Permintaan konseling berhasil diajukan ke Tim Guru BK.',
      });
      setBookingForm({
        topic: '',
        description: '',
        preferred_date: todayIso(),
        preferred_time: bkConfig?.default_preferred_time || '',
        urgency: bkConfig?.urgencies?.[0]?.value || '',
      });
      await loadAll();
    } else {
      setBanner({ type: 'error', message: res?.error?.message || 'Gagal mengajukan booking konseling.' });
    }
  };

  const handleCancelBooking = async (id) => {
    const res = await kesiswaanApi.updateAppointment(id, { status: 'CANCELLED' });
    if (res?.success) {
      setBanner({ type: 'success', message: 'Booking konseling dibatalkan.' });
      await loadAll();
    }
  };

  const handleEmergencyEscalation = () => {
    setBookingForm((p) => ({
      ...p,
      topic: 'Permintaan Pendampingan Darurat Guru BK',
      urgency: 'CRISIS',
      preferred_date: todayIso(),
    }));
    setActiveTab('booking');
  };

  if (loading) {
    return (
      <AppShell>
        <LoadingSkeleton label="Memuat ruang konseling..." />
      </AppShell>
    );
  }

  if (!user) {
    return (
      <AppShell>
        <div className="kesiswaan-page max-w-lg mx-auto rounded-2xl border border-[#E5E7EB] bg-white p-6 text-center space-y-3">
          <h2 className="text-base font-bold text-[#172033]">Masuk untuk Memulai Konseling BK</h2>
          <p className="text-xs text-[#667085]">Percakapanmu bersama Bot AI BK dan Guru BK pembina kelas terlindungi privasi SSO.</p>
          <a href={buildSsoLoginUrl('/bk/konseling')} className="inline-block px-4 py-2 rounded-lg bg-[#4B3B78] text-xs font-bold text-white">
            Masuk dengan Akun SSO →
          </a>
        </div>
      </AppShell>
    );
  }

  if (isKepsek) {
    return (
      <AppShell>
        <div className="kesiswaan-page max-w-xl mx-auto rounded-2xl border border-[#E6B8B3] bg-[#FFF9F8] p-6 space-y-2 text-[#C0392B]">
          <h2 className="text-base font-bold">403 — Akses Privasi Bimbingan Konseling Dibatasi</h2>
          <p className="text-xs leading-relaxed">
            {bkConfig?.principal_denied_notice ||
              'Sesuai kode etik kerahasiaan konseling siswa, akun Kepala Sekolah tidak diperkenankan membuka isi percakapan Bot AI BK, booking pribadi, maupun catatan privat konseling individu.'}
          </p>
        </div>
      </AppShell>
    );
  }

  if (!isSiswa) {
    return (
      <AppShell>
        <div className="kesiswaan-page max-w-xl mx-auto rounded-2xl border border-[#E5E7EB] bg-white p-6 space-y-3">
          <h2 className="text-base font-bold text-[#172033]">Ruang Konseling Khusus Akun Siswa</h2>
          <p className="text-xs text-[#667085] leading-relaxed">
            Fitur curhat AI BK dan pengajuan konseling pribadi hanya tersedia untuk akun Siswa. Guru BK mengelola antrian darurat, jadwal tatap muka, dan catatan konseling melalui Panel Guru BK.
          </p>
          <div className="flex flex-wrap gap-2">
            {isCounselor && (
              <Link href="/bk/panel" className="px-4 py-2 rounded-lg bg-[#4B3B78] text-xs font-bold text-white">
                Buka Panel Guru BK →
              </Link>
            )}
            <Link href="/" className="px-4 py-2 rounded-lg border border-[#E5E7EB] text-xs font-semibold text-[#172033]">
              Kembali ke Beranda
            </Link>
          </div>
        </div>
      </AppShell>
    );
  }

  const activeSession = sessions.find((s) => s.id === activeSessionId) || null;
  const hasConsented = consentChecked || sessions.some((s) => Boolean(s.consent_accepted_at));
  const isSessionLocked = Boolean(
    crisisAlert || activeSession?.crisis_flag || activeSession?.status === 'ESCALATED'
  );
  const urgencies = Array.isArray(bkConfig?.urgencies) ? bkConfig.urgencies : [];
  const crisisHotlines = Array.isArray(bkConfig?.crisis_hotlines) ? bkConfig.crisis_hotlines : [];

  return (
    <AppShell>
      <div className="kesiswaan-page space-y-6">
      {/* Header & Rombel BK Info */}
      <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 sm:p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#E4F1F8] text-[#183A4B] border border-[#A8CBDD]">
            Bimbingan Konseling &amp; Asisten AI BK
          </span>
          <h1 className="text-xl font-bold text-[#172033]">
            Halo, {user.name || user.username} {className ? `(Kelas ${className})` : ''}
          </h1>
          <p className="text-xs text-[#667085]">
            Guru BK Pembina Kelasmu:{' '}
            <strong className="text-[#4B3B78]">
              {myPlot?.counselor_name ? `${myPlot.counselor_name}` : 'Belum diplotting per rombel (akan ditangani Tim BK)'}
            </strong>
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { id: 'ai', label: '1. Chat Bot AI BK' },
            { id: 'booking', label: '2. Booking Tatap Muka' },
            { id: 'resume', label: `3. Resume Resmi BK (${records.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold ${
                activeTab === t.id
                  ? 'bg-[#4B3B78] text-white'
                  : 'bg-[#F8F9FC] border border-[#E5E7EB] text-[#172033] hover:bg-[#EDEAF5]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </section>

      <Toast banner={banner} onClose={setBanner} />

      {crisisAlert && (
        <section className="rounded-[14px] border-2 border-[#C0392B] bg-[#FFF9F8] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5 text-[#C0392B]">
            <p className="text-xs font-bold uppercase tracking-wide">Prioritas Keselamatan Siswa (0-Token Crisis Escalation)</p>
            <p className="text-xs leading-relaxed">
              Pesanmu terdeteksi membutuhkan dukungan manusia segera. Sesi ini dikunci dan otomatis diteruskan ke Guru BK pembina kelasmu.
            </p>
            {crisisHotlines.length > 0 && (
              <ul className="text-[11px] list-disc pl-4 space-y-0.5">
                {crisisHotlines.map((hl, idx) => (
                  <li key={`${hl.contact || idx}`}>
                    <strong>{hl.name}</strong>: {hl.contact}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <button
            type="button"
            onClick={handleEmergencyEscalation}
            className="px-4 py-2 rounded-lg bg-[#C0392B] text-xs font-bold text-white shrink-0 hover:bg-[#A32E22]"
          >
            Booking Darurat Sekarang →
          </button>
        </section>
      )}

      {!crisisAlert && warningAlert && (
        <section className="rounded-[14px] border border-[#F9DD82] bg-[#FFF6D6] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1 text-[#5C4305]">
            <p className="text-xs font-bold">Butuh Teman Bicara Secara Langsung?</p>
            <p className="text-xs leading-relaxed">
              Ceritamu terdengar cukup berat. Kamu tetap bisa melanjutkan obrolan ini, dan kapan pun siap kamu boleh menjadwalkan pertemuan tatap muka bersama Guru BK pembina kelasmu.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('booking')}
            className="px-3.5 py-2 rounded-lg bg-[#4B3B78] text-xs font-bold text-white shrink-0 hover:bg-[#3D2E66]"
          >
            Jadwalkan Konseling BK →
          </button>
        </section>
      )}

      {/* TAB 1: BOT AI BK */}
      {activeTab === 'ai' && (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
          <aside className="rounded-[14px] border border-[#E5E7EB] bg-white p-4 space-y-3">
            <button
              type="button"
              onClick={handleStartNewSession}
              className="w-full px-3 py-2 rounded-lg bg-[#4B3B78] text-xs font-bold text-white hover:bg-[#3D2E66]"
            >
              + Mulai Sesi Curhat Baru
            </button>
            <div className="space-y-1.5 max-h-96 overflow-y-auto">
              {sessions.length === 0 ? (
                <p className="text-[11px] text-[#667085]">Belum ada sesi. Ketik ceritamu untuk mulai langsung.</p>
              ) : (
                sessions.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setActiveSessionId(s.id)}
                    className={`w-full text-left p-2.5 rounded-lg border text-xs ${
                      activeSessionId === s.id
                        ? 'bg-[#EDEAF5] border-[#B9B0D2] text-[#30264F] font-semibold'
                        : 'bg-white border-[#E5E7EB] hover:bg-[#F8F9FC]'
                    }`}
                  >
                    <div className="truncate">{s.title}</div>
                    <div className="text-[10px] text-[#667085] mt-0.5 flex items-center justify-between">
                      <span>{s.status}</span>
                      {s.crisis_flag && <span className="text-[#C0392B] font-bold">DARURAT</span>}
                    </div>
                  </button>
                ))
              )}
            </div>
          </aside>

          <section className="lg:col-span-3 rounded-[14px] border border-[#E5E7EB] bg-white flex flex-col min-h-115">
            <div className="border-b border-[#E5E7EB] px-5 py-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[#172033]">Asisten Pendamping Awal Bot AI BK</h2>
                <p className="text-[11px] text-[#667085]">
                  {bkConfig?.ai_model_label || 'Model AI Konfigurasi Server'} · Dilindungi Filter Darurat 0-Token &amp; Eskalasi Guru BK
                  {aiQuota && ` · Sisa kuota hari ini: ${aiQuota.remaining_today}/${aiQuota.daily_limit} pesan`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('booking')}
                className="px-3 py-1.5 rounded-lg border border-[#A8CBDD] bg-[#E4F1F8] text-[11px] font-bold text-[#183A4B]"
              >
                Lanjut Booking Tatap Muka
              </button>
            </div>

            <div className="flex-1 p-5 space-y-3 overflow-y-auto max-h-105">
              {!hasConsented && (
                <div className="rounded-xl border border-[#B9B0D2] bg-[#EDEAF5] p-4 space-y-2.5 text-xs text-[#30264F]">
                  <p className="font-bold">Pemberitahuan Privasi &amp; Persetujuan Konseling AI</p>
                  <p className="leading-relaxed">
                    {bkConfig?.consent_statement ||
                      'Memuat ketentuan privasi dan kebijakan retensi data layanan konseling...'}
                  </p>
                  <label className="flex items-start gap-2 cursor-pointer font-semibold">
                    <input
                      type="checkbox"
                      checked={consentChecked}
                      onChange={(e) => setConsentChecked(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>Saya telah membaca dan menyetujui ketentuan privasi layanan konseling ini.</span>
                  </label>
                </div>
              )}
              {messages.length === 0 ? (
                <div className="rounded-xl bg-[#F8F9FC] border border-[#E5E7EB] p-4 text-xs text-[#667085] leading-relaxed">
                  {bkConfig?.privacy_notice ||
                    'Halo! Kamu bisa menceritakan hal seputar belajar, pertemanan, keluarga, atau rencana masa depan di sini dengan aman. Ceritamu terjaga kerahasiaannya.'}
                </div>
              ) : (
                messages.map((m) => {
                  const isUser = m.role === 'USER';
                  const isCrisis = m.role === 'SYSTEM_CRISIS';
                  return (
                    <div key={m.id} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                      <div
                        className={`max-w-[85%] rounded-xl px-4 py-3 text-xs whitespace-pre-line leading-relaxed ${
                          isUser
                            ? 'bg-[#4B3B78] text-white'
                            : isCrisis
                              ? 'bg-[#FFF9F8] border-2 border-[#C0392B] text-[#C0392B]'
                              : 'bg-[#F8F9FC] border border-[#E5E7EB] text-[#172033]'
                        }`}
                      >
                        <p className="text-[10px] font-bold opacity-75 mb-1">
                          {isUser ? 'Kamu' : isCrisis ? 'Peringatan Darurat BK' : 'Asisten Bot AI BK'}
                        </p>
                        {m.content}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {isSessionLocked ? (
              <div className="border-t border-[#E6B8B3] bg-[#FFF9F8] p-4 text-xs text-[#C0392B] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span>
                  Sesi ini telah dikunci dari AI demi keselamatanmu dan dieskalasikan ke Guru BK. Untuk konsultasi baru, klik <strong>+ Mulai Sesi Curhat Baru</strong>.
                </span>
                <button
                  type="button"
                  onClick={handleEmergencyEscalation}
                  className="px-3 py-1.5 rounded-lg bg-[#C0392B] text-white font-bold text-[11px] shrink-0 hover:bg-[#A32E22]"
                >
                  Booking Tatap Muka
                </button>
              </div>
            ) : (
              <form onSubmit={handleSendChat} className="border-t border-[#E5E7EB] p-4 flex gap-2">
                <input
                  type="text"
                  value={chatInput}
                  disabled={!hasConsented}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder={hasConsented ? 'Ceritakan apa yang sedang kamu pikirkan...' : 'Setujui pemberitahuan privasi di atas terlebih dahulu...'}
                  className="flex-1 px-3.5 py-2.5 rounded-lg border border-[#E5E7EB] text-xs disabled:bg-[#F8F9FC]"
                />
                <button
                  type="submit"
                  disabled={!hasConsented || sendingChat || !chatInput.trim()}
                  className="px-4 py-2.5 rounded-lg bg-[#4B3B78] text-xs font-bold text-white hover:bg-[#3D2E66] disabled:opacity-50"
                >
                  {sendingChat ? 'Mengirim...' : 'Kirim'}
                </button>
              </form>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: BOOKING PERTEMUAN */}
      {activeTab === 'booking' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <form onSubmit={handleSubmitBooking} className="rounded-[14px] border border-[#E5E7EB] bg-white p-5 space-y-4">
            <h2 className="text-sm font-bold text-[#172033]">Ajukan Jadwal Konseling Tatap Muka</h2>
            <p className="text-[11px] text-[#667085]">
              Tujuan otomatis:{' '}
              <strong>{myPlot?.counselor_name ? `${myPlot.counselor_name} (Pembina ${myPlot.class_name})` : 'Tim Guru BK Sekolah'}</strong>
            </p>
            <div>
              <label className="block text-[11px] font-semibold text-[#667085] mb-1">Topik Singkat *</label>
              <input
                type="text"
                required
                value={bookingForm.topic}
                onChange={(e) => setBookingForm((p) => ({ ...p, topic: e.target.value }))}
                placeholder="cth: Bingung mengatur waktu belajar / masalah teman"
                className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#667085] mb-1">Cerita Singkat (Opsional)</label>
              <textarea
                rows={3}
                value={bookingForm.description}
                onChange={(e) => setBookingForm((p) => ({ ...p, description: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] text-xs"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-[#667085] mb-1">Tanggal *</label>
                <input
                  type="date"
                  required
                  value={bookingForm.preferred_date}
                  onChange={(e) => setBookingForm((p) => ({ ...p, preferred_date: e.target.value }))}
                  className="w-full px-2.5 py-2 rounded-lg border border-[#E5E7EB] text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#667085] mb-1">Jam Preferensi</label>
                <input
                  type="time"
                  value={bookingForm.preferred_time}
                  onChange={(e) => setBookingForm((p) => ({ ...p, preferred_time: e.target.value }))}
                  className="w-full px-2.5 py-2 rounded-lg border border-[#E5E7EB] text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#667085] mb-1">Prioritas</label>
                <select
                  value={bookingForm.urgency}
                  onChange={(e) => setBookingForm((p) => ({ ...p, urgency: e.target.value }))}
                  className="w-full px-2.5 py-2 rounded-lg border border-[#E5E7EB] text-xs"
                >
                  {urgencies.length === 0 ? (
                    <option value="">Memuat prioritas...</option>
                  ) : (
                    urgencies.map((u) => (
                      <option key={u.value} value={u.value}>
                        {u.label}
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#4B3B78] text-xs font-bold text-white hover:bg-[#3D2E66]">
              Kirim Permintaan Jadwal Konseling
            </button>
          </form>

          <section className="rounded-[14px] border border-[#E5E7EB] bg-white p-5 space-y-3">
            <h2 className="text-sm font-bold text-[#172033]">Status Jadwal Konseling Saya</h2>
            {appointments.length === 0 ? (
              <p className="text-xs text-[#667085]">Belum ada pengajuan konseling tatap muka.</p>
            ) : (
              <div className="space-y-2.5">
                {appointments.map((a) => (
                  <div key={a.id} className="rounded-[10px] border border-[#E5E7EB] p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#172033]">{a.topic}</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#EDEAF5] text-[#30264F]">
                        {a.status}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#667085]">
                      Jadwal: {a.scheduled_date || a.preferred_date} pukul {a.scheduled_time || a.preferred_time || '-'} · {a.location}
                    </p>
                    <p className="text-[11px] text-[#667085]">Guru BK: {a.counselor_name || 'Tim BK Sekolah'}</p>
                    {a.counselor_reply && (
                      <div className="rounded-lg bg-[#E4F1F8] border border-[#A8CBDD] p-2 text-[11px] text-[#183A4B]">
                        Pesan Guru BK: {a.counselor_reply}
                      </div>
                    )}
                    {a.status === 'PENDING' && (
                      <button
                        type="button"
                        onClick={() => handleCancelBooking(a.id)}
                        className="text-[11px] font-semibold text-[#C0392B] hover:underline"
                      >
                        Batalkan Permintaan
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: RESUME & FEEDBACK */}
      {activeTab === 'resume' && (
        <section className="rounded-[14px] border border-[#E5E7EB] bg-white p-5 space-y-3">
          <h2 className="text-sm font-bold text-[#172033]">Resume &amp; Feedback Resmi Sesi Konseling</h2>
          <p className="text-xs text-[#667085]">
            Ringkasan hasil pembinaan dan langkah tindak lanjut dari Guru BK pembina kelasmu.
          </p>
          {records.length === 0 ? (
            <p className="text-xs text-[#667085]">Belum ada resume sesi konseling yang diterbitkan.</p>
          ) : (
            <div className="space-y-3">
              {records.map((r) => (
                <div key={r.id} className="rounded-xl border border-[#B8DEC9] bg-[#F7FCF9] p-4 space-y-2">
                  <div className="flex flex-wrap justify-between gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-white text-[#2E7D5B] border border-[#B8DEC9]">
                      Bidang {r.category}
                    </span>
                    <span className="text-[11px] text-[#667085]">{r.session_date} · Oleh {r.counselor_name}</span>
                  </div>
                  <div>
                    <p className="text-[11px] font-bold text-[#172033]">Resume Konseling:</p>
                    <p className="text-xs text-[#172033] whitespace-pre-line">{r.student_resume || '-'}</p>
                  </div>
                  {r.student_feedback && (
                    <div>
                      <p className="text-[11px] font-bold text-[#2E7D5B]">Feedback Guru BK:</p>
                      <p className="text-xs text-[#172033] whitespace-pre-line">{r.student_feedback}</p>
                    </div>
                  )}
                  {r.follow_up_plan && (
                    <div>
                      <p className="text-[11px] font-bold text-[#4B3B78]">Rencana Tindak Lanjut:</p>
                      <p className="text-xs text-[#172033] whitespace-pre-line">{r.follow_up_plan}</p>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
    </AppShell>
  );
}
