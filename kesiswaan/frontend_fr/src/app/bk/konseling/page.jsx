'use client';

import React, { useCallback, useEffect, useState } from 'react';
import AppShell, { useKesiswaanAuth } from '@/components/AppShell';
import { kesiswaanApi } from '@/lib/kesiswaanApi';
import { buildSsoLoginUrl, isPrincipalRole } from '@/lib/tokenStorage';

function todayIso() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export default function StudentKonselingPage() {
  const { user, role, period, loading } = useKesiswaanAuth();
  const isKepsek = isPrincipalRole(role);

  const [activeTab, setActiveTab] = useState('ai'); // ai | booking | resume
  const [myPlot, setMyPlot] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [activeSessionId, setActiveSessionId] = useState('');
  const [messages, setMessages] = useState([]);
  const [crisisAlert, setCrisisAlert] = useState(null);
  const [chatInput, setChatInput] = useState('');
  const [sendingChat, setSendingChat] = useState(false);

  const [appointments, setAppointments] = useState([]);
  const [records, setRecords] = useState([]);
  const [banner, setBanner] = useState(null);

  const [bookingForm, setBookingForm] = useState({
    topic: '',
    description: '',
    preferred_date: todayIso(),
    preferred_time: '09:30',
    urgency: 'NORMAL',
  });

  const className = user?.class_name || '';

  const loadAll = useCallback(async () => {
    if (!user || isKepsek) return;
    const [plotRes, sessRes, apptRes, recRes] = await Promise.all([
      className
        ? kesiswaanApi.findMyClassPlot({
            className,
            academicYear: period.academicYear,
            semester: period.semester,
          })
        : Promise.resolve(null),
      kesiswaanApi.listMyAISessions(),
      kesiswaanApi.listAppointments(),
      kesiswaanApi.listMyPublicRecords({ nisn: user.nisn || '' }),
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
  }, [user, isKepsek, className, period.academicYear, period.semester, activeSessionId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!activeSessionId || isKepsek) {
      setMessages([]);
      return;
    }
    kesiswaanApi.getAISessionDetail(activeSessionId).then((res) => {
      if (res?.success && res.data) {
        setMessages(res.data.messages || []);
        if (res.data.session?.crisis_flag) {
          setCrisisAlert({ keyword: res.data.session.crisis_keyword });
        } else {
          setCrisisAlert(null);
        }
      }
    });
  }, [activeSessionId, isKepsek]);

  const handleStartNewSession = async () => {
    setBanner(null);
    const res = await kesiswaanApi.createAISession({
      academic_year: period.academicYear,
      semester: period.semester,
      student_nisn: user?.nisn || '',
      student_name: user?.name || user?.full_name || user?.username || 'Siswa',
      class_name: className,
      title: `Konsultasi ${todayIso()}`,
    });
    if (res?.success && res.data?.session) {
      setSessions((prev) => [res.data.session, ...prev]);
      setActiveSessionId(res.data.session.id);
      setMessages(res.data.messages || []);
      setCrisisAlert(null);
    } else {
      setBanner({ type: 'error', message: res?.error?.message || 'Gagal memulai sesi AI BK.' });
    }
  };

  const handleSendChat = async (e) => {
    e.preventDefault();
    const content = chatInput.trim();
    if (!content || sendingChat) return;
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
        });
        if (created?.success && created.data?.session) {
          setSessions((prev) => [created.data.session, ...prev]);
          setActiveSessionId(created.data.session.id);
          setMessages(created.data.messages || []);
          if (created.data.session.crisis_flag) {
            setCrisisAlert({ keyword: created.data.session.crisis_keyword });
          }
          setChatInput('');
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
        preferred_time: '09:30',
        urgency: 'NORMAL',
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
        <div className="p-8 text-center text-xs text-[#667085]">Memuat ruang konseling...</div>
      </AppShell>
    );
  }

  if (!user) {
    return (
      <AppShell>
        <div className="max-w-lg mx-auto rounded-[16px] border border-[#E5E7EB] bg-white p-6 text-center space-y-3">
          <h2 className="text-base font-bold text-[#172033]">Masuk untuk Memulai Konseling BK</h2>
          <p className="text-xs text-[#667085]">Percakapanmu bersama Bot AI BK dan Guru BK pembina kelas terlindungi privasi SSO.</p>
          <a href={buildSsoLoginUrl('/bk/konseling')} className="inline-block px-4 py-2 rounded-[8px] bg-[#4B3B78] text-xs font-bold text-white">
            Masuk dengan Akun SSO →
          </a>
        </div>
      </AppShell>
    );
  }

  if (isKepsek) {
    return (
      <AppShell>
        <div className="max-w-xl mx-auto rounded-[16px] border border-[#E6B8B3] bg-[#FFF9F8] p-6 space-y-2 text-[#C0392B]">
          <h2 className="text-base font-bold">403 — Akses Privasi Bimbingan Konseling Dibatasi</h2>
          <p className="text-xs leading-relaxed">
            Sesuai kode etik kerahasiaan konseling siswa SMP Negeri 1 Prambon, akun Kepala Sekolah tidak diperkenankan membuka isi percakapan Bot AI BK, booking pribadi, maupun catatan privat konseling individu.
          </p>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-6">
      {/* Header & Rombel BK Info */}
      <section className="rounded-[16px] border border-[#E5E7EB] bg-white p-5 sm:p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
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
              className={`px-3.5 py-2 rounded-[8px] text-xs font-bold ${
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

      {banner && (
        <div
          className={`rounded-[10px] border p-3.5 text-xs font-medium ${
            banner.type === 'error'
              ? 'bg-[#FFF9F8] border-[#E6B8B3] text-[#C0392B]'
              : 'bg-[#F7FCF9] border-[#B8DEC9] text-[#2E7D5B]'
          }`}
        >
          {banner.message}
        </div>
      )}

      {crisisAlert && (
        <section className="rounded-[14px] border-2 border-[#C0392B] bg-[#FFF9F8] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1 text-[#C0392B]">
            <p className="text-xs font-bold uppercase tracking-wide">Prioritas Keselamatan Siswa (0-Token Crisis Escalation)</p>
            <p className="text-xs leading-relaxed">
              Pesanmu terdeteksi membutuhkan dukungan manusia segera. Kamu tidak sendirian — hubungi Guru BK pembina kelasmu sekarang, wali kelas, atau layanan Healing119 (telepon 119 ext 8 / 112).
            </p>
          </div>
          <button
            type="button"
            onClick={handleEmergencyEscalation}
            className="px-4 py-2 rounded-[8px] bg-[#C0392B] text-xs font-bold text-white shrink-0 hover:bg-[#A32E22]"
          >
            Booking Darurat Sekarang →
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
              className="w-full px-3 py-2 rounded-[8px] bg-[#4B3B78] text-xs font-bold text-white hover:bg-[#3D2E66]"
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
                    className={`w-full text-left p-2.5 rounded-[8px] border text-xs ${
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

          <section className="lg:col-span-3 rounded-[14px] border border-[#E5E7EB] bg-white flex flex-col min-h-[460px]">
            <div className="border-b border-[#E5E7EB] px-5 py-3 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-[#172033]">Asisten Pendamping Awal Bot AI BK</h2>
                <p className="text-[11px] text-[#667085]">Gemini 2.5 Flash-Lite · Dilindungi Filter Darurat 0-Token &amp; Eskalasi Guru BK</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('booking')}
                className="px-3 py-1.5 rounded-[8px] border border-[#A8CBDD] bg-[#E4F1F8] text-[11px] font-bold text-[#183A4B]"
              >
                Lanjut Booking Tatap Muka
              </button>
            </div>

            <div className="flex-1 p-5 space-y-3 overflow-y-auto max-h-[420px]">
              {messages.length === 0 ? (
                <div className="rounded-[12px] bg-[#F8F9FC] border border-[#E5E7EB] p-4 text-xs text-[#667085] leading-relaxed">
                  Halo! Kamu bisa menceritakan hal seputar belajar, pertemanan, keluarga, atau rencana masa depan di sini dengan aman. Ceritamu terjaga kerahasiaannya.
                </div>
              ) : (
                messages.map((m) => {
                  const isUser = m.role === 'USER';
                  const isCrisis = m.role === 'SYSTEM_CRISIS';
                  return (
                    <div key={m.id} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                      <div
                        className={`max-w-[85%] rounded-[12px] px-4 py-3 text-xs whitespace-pre-line leading-relaxed ${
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

            <form onSubmit={handleSendChat} className="border-t border-[#E5E7EB] p-4 flex gap-2">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Ceritakan apa yang sedang kamu pikirkan..."
                className="flex-1 px-3.5 py-2.5 rounded-[8px] border border-[#E5E7EB] text-xs"
              />
              <button
                type="submit"
                disabled={sendingChat || !chatInput.trim()}
                className="px-4 py-2.5 rounded-[8px] bg-[#4B3B78] text-xs font-bold text-white hover:bg-[#3D2E66] disabled:opacity-50"
              >
                {sendingChat ? 'Mengirim...' : 'Kirim'}
              </button>
            </form>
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
                className="w-full px-3 py-2 rounded-[8px] border border-[#E5E7EB] text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#667085] mb-1">Cerita Singkat (Opsional)</label>
              <textarea
                rows={3}
                value={bookingForm.description}
                onChange={(e) => setBookingForm((p) => ({ ...p, description: e.target.value }))}
                className="w-full px-3 py-2 rounded-[8px] border border-[#E5E7EB] text-xs"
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
                  className="w-full px-2.5 py-2 rounded-[8px] border border-[#E5E7EB] text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#667085] mb-1">Jam Preferensi</label>
                <input
                  type="time"
                  value={bookingForm.preferred_time}
                  onChange={(e) => setBookingForm((p) => ({ ...p, preferred_time: e.target.value }))}
                  className="w-full px-2.5 py-2 rounded-[8px] border border-[#E5E7EB] text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#667085] mb-1">Prioritas</label>
                <select
                  value={bookingForm.urgency}
                  onChange={(e) => setBookingForm((p) => ({ ...p, urgency: e.target.value }))}
                  className="w-full px-2.5 py-2 rounded-[8px] border border-[#E5E7EB] text-xs"
                >
                  <option value="NORMAL">Normal</option>
                  <option value="URGENT">Segera</option>
                  <option value="CRISIS">Darurat</option>
                </select>
              </div>
            </div>
            <button type="submit" className="px-4 py-2 rounded-[8px] bg-[#4B3B78] text-xs font-bold text-white hover:bg-[#3D2E66]">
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
                      <div className="rounded-[8px] bg-[#E4F1F8] border border-[#A8CBDD] p-2 text-[11px] text-[#183A4B]">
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
                <div key={r.id} className="rounded-[12px] border border-[#B8DEC9] bg-[#F7FCF9] p-4 space-y-2">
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
