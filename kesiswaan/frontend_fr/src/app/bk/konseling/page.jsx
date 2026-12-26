'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  ArrowRight,
  BookOpen,
  CalendarCheck,
  ChatsCircle,
  FileText,
  Heart,
  Lightbulb,
  Lock,
  PaperPlaneTilt,
  Plus,
  ShieldWarning,
  Sparkle,
  UsersThree,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import AppShell, { useKesiswaanAuth } from '@/components/AppShell';
import LoadingSkeleton from '@/components/LoadingSkeleton';
import Toast from '@/components/Toast';
import { Badge, Button, PageHeader, Panel, StatCard, Tile } from '@/components/ui';
import { kesiswaanApi } from '@/lib/kesiswaanApi';
import { buildSsoLoginUrl, isBKRole, isPrincipalRole, isStudentRole } from '@/lib/tokenStorage';

const BK_HALODOC_SERVICES = [
  {
    id: 'akademik',
    title: 'Konsultasi Akademik & Belajar',
    desc: 'Kesulitan memahami materi, manajemen waktu belajar, nilai menurun, atau persiapan ujian.',
    badge: 'Belajar',
    tone: 'primary',
    starterPrompts: [
      'Saya kesulitan mengatur waktu belajar dan sering menunda tugas.',
      'Bagaimana cara fokus belajar agar nilai saya meningkat semester ini?',
      'Saya merasa gugup dan kurang percaya diri menghadapi ujian.',
    ],
  },
  {
    id: 'bullying',
    title: 'Perundungan / Bullying',
    desc: 'Mengalami atau melihat ejekan, pengucilan, ancaman, atau perundungan di sekolah maupun media sosial.',
    badge: 'Prioritas & Rahasia',
    tone: 'danger',
    priority: true,
    starterPrompts: [
      'Saya merasa sering diejek atau dikucilkan teman dan bingung harus berbuat apa.',
      'Teman saya mengalami perundungan, bagaimana cara aman menolongnya?',
      'Saya ingin bercerita secara rahasia sebelum berani melapor ke Guru BK.',
    ],
  },
  {
    id: 'keluarga',
    title: 'Keluarga & Pertemanan',
    desc: 'Konflik dengan sahabat, penyesuaian diri di kelas, atau komunikasi dengan orang tua di rumah.',
    badge: 'Sosial & Keluarga',
    tone: 'info',
    starterPrompts: [
      'Saya sedang bertengkar dengan teman dekat dan canggung di kelas.',
      'Saya sulit menceritakan masalah sekolah ke orang tua di rumah.',
      'Bagaimana cara beradaptasi dengan teman sekelas yang berbeda karakter?',
    ],
  },
  {
    id: 'stres',
    title: 'Manajemen Stres & Emosi',
    desc: 'Merasa cemas berlebihan, mudah marah, lelah mental, atau butuh ruang aman untuk menenangkan diri.',
    badge: 'Kesehatan Mental',
    tone: 'success',
    starterPrompts: [
      'Saya merasa tertekan dan cemas akhir-akhir ini, bagaimana cara menenangkan diri?',
      'Saya sering merasa lelah emosional karena banyak tuntutan sekaligus.',
      'Bisakah beri latihan pernapasan atau langkah sederhana mengurangi stres belajar?',
    ],
  },
  {
    id: 'karir',
    title: 'Minat Bakat & Masa Depan',
    desc: 'Menentukan ekstrakurikuler yang cocok, mengenali potensi diri, serta rencana jurusan SMA/SMK.',
    badge: 'Masa Depan',
    tone: 'warning',
    starterPrompts: [
      'Saya masih bingung mengenali minat dan bakat saya sendiri.',
      'Bagaimana mempertimbangkan pilihan SMA atau SMK sesuai kemampuan saya?',
      'Ekstrakurikuler apa yang sebaiknya saya pilih untuk melatih kepercayaan diri?',
    ],
  },
];

function ServiceIcon({ id }) {
  if (id === 'akademik') {
    return <BookOpen size={24} weight="duotone" aria-hidden="true" />;
  }
  if (id === 'bullying') {
    return <ShieldWarning size={24} weight="duotone" aria-hidden="true" />;
  }
  if (id === 'keluarga') {
    return <UsersThree size={24} weight="duotone" aria-hidden="true" />;
  }
  if (id === 'stres') {
    return <Heart size={24} weight="duotone" aria-hidden="true" />;
  }
  return <Lightbulb size={24} weight="duotone" aria-hidden="true" />;
}

function todayIso() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function StudentKonselingContent() {
  const searchParams = useSearchParams();
  const { user, role, period, loading } = useKesiswaanAuth();
  const isKepsek = isPrincipalRole(role);
  const isSiswa = isStudentRole(role);
  const isCounselor = isBKRole(role);

  const queryMode = String(searchParams?.get('mode') || '').toLowerCase();
  const queryTopic = String(searchParams?.get('topic') || '').toLowerCase();

  const [bkConfig, setBkConfig] = useState(null);
  const [activeTab, setActiveTab] = useState(
    ['layanan', 'ai', 'booking', 'resume'].includes(queryMode) ? queryMode : 'layanan'
  );
  const [selectedServiceId, setSelectedServiceId] = useState(queryTopic || '');
  const [showTopicPrompts, setShowTopicPrompts] = useState(true);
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
  const [autoBookedAppt, setAutoBookedAppt] = useState(null);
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
  const selectedService = BK_HALODOC_SERVICES.find((s) => s.id === selectedServiceId) || null;

  useEffect(() => {
    if (queryTopic) {
      const matched = BK_HALODOC_SERVICES.find((s) => s.id === queryTopic);
      if (matched) {
        setSelectedServiceId(matched.id);
        setBookingForm((p) => ({
          ...p,
          topic: p.topic || matched.title,
          urgency: matched.priority ? 'URGENT' : p.urgency,
        }));
      }
    }
    if (['layanan', 'ai', 'booking', 'resume'].includes(queryMode)) {
      setActiveTab(queryMode);
    }
  }, [queryMode, queryTopic]);

  const openServiceWithAI = (svc) => {
    setSelectedServiceId(svc.id);
    setShowTopicPrompts(true);
    setActiveTab('ai');
  };

  const openServiceWithBooking = (svc) => {
    setSelectedServiceId(svc.id);
    setBookingForm((p) => ({
      ...p,
      topic: svc.title,
      urgency: svc.priority ? (bkConfig?.urgencies?.find((u) => String(u.value).includes('URGENT') || String(u.value).includes('HIGH'))?.value || p.urgency) : p.urgency,
    }));
    setActiveTab('booking');
  };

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
    setShowTopicPrompts(false);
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
          if (created.data.auto_appointment) {
            setAutoBookedAppt(created.data.auto_appointment);
            setBanner({
              type: 'success',
              message: `Jadwal konseling otomatis berhasil dibuat untuk ${created.data.auto_appointment.scheduled_date} pukul ${created.data.auto_appointment.scheduled_time || '-'} WIB.`,
            });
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
        if (sent.data.auto_appointment) {
          setAutoBookedAppt(sent.data.auto_appointment);
          setBanner({
            type: 'success',
            message: `Jadwal konseling otomatis berhasil dibuat untuk ${sent.data.auto_appointment.scheduled_date} pukul ${sent.data.auto_appointment.scheduled_time || '-'} WIB.`,
          });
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
        <div className="kesiswaan-page page">
          <Panel
            title="Masuk untuk Memulai Konseling BK"
            subtitle="Percakapanmu bersama Bot AI BK dan Guru BK pembina kelas terlindungi privasi SSO."
            icon={<Lock size={20} weight="duotone" aria-hidden="true" />}
            className="max-w-lg mx-auto w-full text-center"
          >
            <div className="flex justify-center">
              <Button
                href={buildSsoLoginUrl('/bk/konseling')}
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

  if (isKepsek) {
    return (
      <AppShell>
        <div className="kesiswaan-page page">
          <div className="alert alert-danger max-w-xl mx-auto flex-col items-start">
            <div className="flex items-center gap-2">
              <ShieldWarning size={20} weight="duotone" aria-hidden="true" />
              <h2 className="card-title m-0">403 — Akses Privasi Bimbingan Konseling Dibatasi</h2>
            </div>
            <p className="leading-relaxed m-0">
              {bkConfig?.principal_denied_notice ||
                'Sesuai kode etik kerahasiaan konseling siswa, akun Kepala Sekolah tidak diperkenankan membuka isi percakapan Bot AI BK, booking pribadi, maupun catatan privat konseling individu.'}
            </p>
          </div>
        </div>
      </AppShell>
    );
  }

  if (!isSiswa) {
    return (
      <AppShell>
        <div className="kesiswaan-page page">
          <Panel
            title="Ruang Konseling Khusus Akun Siswa"
            subtitle="Fitur curhat AI BK dan pengajuan konseling pribadi hanya tersedia untuk akun Siswa. Guru BK mengelola antrian darurat, jadwal tatap muka, dan catatan konseling melalui Panel Guru BK."
            icon={<UsersThree size={20} weight="duotone" aria-hidden="true" />}
            className="max-w-xl mx-auto w-full"
          >
            <div className="actions">
              {isCounselor && (
                <Button
                  href="/bk/panel"
                  variant="primary"
                  endIcon={<ArrowRight size={16} weight="bold" aria-hidden="true" />}
                >
                  Buka Panel Guru BK
                </Button>
              )}
              <Button href="/" variant="secondary">
                Kembali ke Beranda
              </Button>
            </div>
          </Panel>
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
      <div className="kesiswaan-page page">
      {/* Header & Rombel BK Info */}
      <PageHeader
        badge="Bimbingan Konseling & Asisten AI BK"
        category="konseling"
        title={`Halo, ${user.name || user.username}${className ? ` (Kelas ${className})` : ''}`}
        keyword={user.name || user.username}
        subtitle={`Guru BK Pembina Kelasmu: ${myPlot?.counselor_name ? myPlot.counselor_name : 'Belum diplotting per rombel (akan ditangani Tim BK)'}`}
      />

      <div className="stats-grid">
        <StatCard
          label="Sesi AI BK"
          value={sessions.length}
          hint="Riwayat konsultasi"
          category="konseling"
          icon={<ChatsCircle size={24} weight="duotone" aria-hidden="true" />}
        />
        <StatCard
          label="Booking Tatap Muka"
          value={appointments.length}
          hint="Permintaan jadwal"
          tone="primary"
          icon={<CalendarCheck size={24} weight="duotone" aria-hidden="true" />}
        />
        <StatCard
          label="Resume Resmi BK"
          value={records.length}
          hint="Catatan & tindak lanjut"
          tone="success"
          icon={<FileText size={24} weight="duotone" aria-hidden="true" />}
        />
        <StatCard
          label="Sisa Kuota AI"
          value={aiQuota?.remaining_today ?? 0}
          hint={aiQuota ? `dari ${aiQuota.daily_limit} pesan hari ini` : 'Kuota pesan harian'}
          tone="warning"
          icon={<Sparkle size={24} weight="duotone" aria-hidden="true" />}
        />
      </div>

      <div className="tabs">
        {[
          { id: 'layanan', label: 'Layanan BK' },
          { id: 'ai', label: 'Tanya AI BK' },
          { id: 'booking', label: 'Booking Tatap Muka' },
          { id: 'resume', label: `Resume BK (${records.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`tab ${activeTab === t.id ? 'is-active' : ''}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <Toast banner={banner} onClose={setBanner} />

      {crisisAlert && (
        <section className="alert alert-danger flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <ShieldWarning size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1.5">
              <p className="font-bold uppercase tracking-wide m-0">Prioritas Keselamatan Siswa (0-Token Crisis Escalation)</p>
              <p className="leading-relaxed m-0">
                Pesanmu terdeteksi membutuhkan dukungan manusia segera. Sesi ini dikunci dan otomatis diteruskan ke Guru BK pembina kelasmu.
              </p>
              {crisisHotlines.length > 0 && (
                <ul className="list-disc pl-4 space-y-0.5">
                  {crisisHotlines.map((hl, idx) => (
                    <li key={`${hl.contact || idx}`}>
                      <strong>{hl.name}</strong>: {hl.contact}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
          <Button
            type="button"
            variant="danger"
            size="sm"
            onClick={handleEmergencyEscalation}
            className="shrink-0"
            endIcon={<ArrowRight size={14} weight="bold" aria-hidden="true" />}
          >
            Booking Darurat Sekarang
          </Button>
        </section>
      )}

      {!crisisAlert && warningAlert && (
        <section className="alert alert-warning flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <WarningCircle size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-bold m-0">Butuh Teman Bicara Secara Langsung?</p>
              <p className="leading-relaxed m-0">
                Ceritamu terdengar cukup berat. Kamu tetap bisa melanjutkan obrolan ini, dan kapan pun siap kamu boleh menjadwalkan pertemuan tatap muka bersama Guru BK pembina kelasmu.
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setActiveTab('booking')}
            className="shrink-0"
            endIcon={<ArrowRight size={14} weight="bold" aria-hidden="true" />}
          >
            Jadwalkan Konseling BK
          </Button>
        </section>
      )}

      {/* TAB 0: HUB LAYANAN BK KONSEP HALODOC */}
      {activeTab === 'layanan' && (
        <div className="space-y-5">
          <Panel
            title="Masih Ragu Bertemu Langsung? Tanya AI BK Terlebih Dahulu"
            subtitle={`AI BK membantu memberi saran awal dan menenangkan pikiranmu secara privat sebelum memutuskan jadwal konseling tatap muka bersama ${myPlot?.counselor_name || 'Guru BK Sekolah'}.`}
            icon={<Sparkle size={20} weight="duotone" aria-hidden="true" />}
            badges={
              <Badge tone="primary">
                Pilih Topik Konsultasi — Konsultasi Cepat &amp; Aman
              </Badge>
            }
            action={
              <Button
                type="button"
                variant="primary"
                onClick={() => setActiveTab('ai')}
                endIcon={<ArrowRight size={16} weight="bold" aria-hidden="true" />}
              >
                Tanya AI BK Sekarang
              </Button>
            }
          />

          <Panel
            title="Topik Layanan Konseling"
            icon={<ChatsCircle size={20} weight="duotone" aria-hidden="true" />}
          >
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {BK_HALODOC_SERVICES.map((svc) => (
                <Tile
                  key={svc.id}
                  tone={svc.tone}
                  className="flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="tile__icon" aria-hidden="true">
                        <ServiceIcon id={svc.id} />
                      </span>
                      <Badge tone={svc.tone} useToneVar>
                        {svc.badge}
                      </Badge>
                    </div>
                    <div>
                      <h3 className="list-title m-0">{svc.title}</h3>
                      <p className="card-subtitle leading-relaxed">{svc.desc}</p>
                    </div>
                  </div>

                  <div className="actions pt-2">
                    <Button
                      type="button"
                      variant="tone"
                      tone={svc.tone}
                      size="sm"
                      onClick={() => openServiceWithAI(svc)}
                      className="flex-1"
                    >
                      Tanya AI BK
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => openServiceWithBooking(svc)}
                      className="flex-1"
                    >
                      Booking Guru BK
                    </Button>
                  </div>
                </Tile>
              ))}
            </div>
          </Panel>
        </div>
      )}

      {/* TAB 1: BOT AI BK */}
      {activeTab === 'ai' && (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
          <Panel
            as="aside"
            title="Riwayat Sesi"
            icon={<ChatsCircle size={20} weight="duotone" aria-hidden="true" />}
          >
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleStartNewSession}
              className="w-full"
              startIcon={<Plus size={14} weight="bold" aria-hidden="true" />}
            >
              Mulai Sesi Curhat Baru
            </Button>
            <div className="list max-h-96 overflow-y-auto">
              {sessions.length === 0 ? (
                <Tile tone="info" className="text-center text-sm text-[var(--text-muted)]">
                  Belum ada sesi. Ketik ceritamu untuk mulai langsung.
                </Tile>
              ) : (
                sessions.map((s) => (
                  <Tile
                    key={s.id}
                    tone={activeSessionId === s.id ? 'primary' : 'info'}
                    interactive
                    onClick={() => setActiveSessionId(s.id)}
                    className={`w-full flex flex-col items-stretch gap-1.5 !p-3 ${
                      activeSessionId === s.id ? 'ring-2 ring-[var(--primary)]' : ''
                    }`}
                  >
                    <div className="list-title truncate">{s.title}</div>
                    <div className="list-meta flex items-center justify-between gap-2">
                      <Badge tone={activeSessionId === s.id ? 'primary' : 'info'}>
                        {s.status}
                      </Badge>
                      {s.crisis_flag && <Badge tone="danger">DARURAT</Badge>}
                    </div>
                  </Tile>
                ))
              )}
            </div>
          </Panel>

          <Panel
            title={`Asisten Konsultasi AI BK ${selectedService ? `· ${selectedService.title}` : ''}`}
            subtitle={`${bkConfig?.ai_enabled === false ? 'Mode Cadangan Lokal' : 'Asisten AI BK Aktif'} · Dilindungi Filter Darurat Otomatis & Eskalasi Guru BK${aiQuota ? ` · Sisa kuota hari ini: ${aiQuota.remaining_today}/${aiQuota.daily_limit} pesan` : ''}`}
            icon={<Sparkle size={20} weight="duotone" aria-hidden="true" />}
            action={
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setActiveTab('booking')}
                endIcon={<ArrowRight size={14} weight="bold" aria-hidden="true" />}
              >
                Lanjut Booking Guru BK
              </Button>
            }
            className="lg:col-span-3 flex flex-col min-h-115"
          >
            <div className="flex-1 space-y-3 overflow-y-auto max-h-105">
              {!hasConsented && (
                <div className="alert alert-info flex-col items-stretch gap-2">
                  <p className="font-bold m-0">Pemberitahuan Privasi &amp; Persetujuan Konseling AI</p>
                  <p className="leading-relaxed m-0">
                    {bkConfig?.consent_statement ||
                      'Memuat ketentuan privasi dan kebijakan retensi data layanan konseling...'}
                  </p>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={consentChecked}
                      onChange={(e) => setConsentChecked(e.target.checked)}
                    />
                    <span>Saya telah membaca dan menyetujui ketentuan privasi layanan konseling ini.</span>
                  </label>
                </div>
              )}
              {messages.length === 0 ? (
                <Tile tone="info" className="text-left leading-relaxed">
                  {bkConfig?.privacy_notice ||
                    'Halo! Kamu bisa menceritakan hal seputar belajar, pertemanan, keluarga, atau rencana masa depan di sini dengan aman. Ceritamu terjaga kerahasiaannya.'}
                </Tile>
              ) : (
                messages.map((m) => {
                  const isUser = m.role === 'USER';
                  const isCrisis = m.role === 'SYSTEM_CRISIS';
                  return (
                    <div key={m.id} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                      {isUser ? (
                        <div className="max-w-[85%] whitespace-pre-line leading-relaxed alert alert-info flex-col items-stretch gap-1">
                          <div>
                            <Badge tone="info">Kamu</Badge>
                          </div>
                          <div>{m.content}</div>
                        </div>
                      ) : isCrisis ? (
                        <div className="max-w-[85%] whitespace-pre-line leading-relaxed alert alert-danger flex-col items-stretch gap-1">
                          <div>
                            <Badge tone="danger">Peringatan Darurat BK</Badge>
                          </div>
                          <div>{m.content}</div>
                        </div>
                      ) : (
                        <Tile tone="primary" className="max-w-[85%] whitespace-pre-line leading-relaxed space-y-1.5">
                          <div>
                            <Badge tone="primary">Asisten Bot AI BK</Badge>
                          </div>
                          <div>{m.content}</div>
                          {m.total_tokens > 0 ? (
                            <p className="m-0 pt-1 text-[11px] text-[var(--text-muted)]">
                              {m.total_tokens} token ({m.prompt_tokens || 0} masuk / {m.completion_tokens || 0} keluar)
                            </p>
                          ) : m.model_used === 'bk-local-fallback' ? (
                            <p className="m-0 pt-1 text-[11px] text-[var(--text-muted)]">
                              Mode cadangan lokal
                            </p>
                          ) : null}
                        </Tile>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {selectedService && (
              <div className="kv-panel mt-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge tone="primary">
                    Topik Dipilih: {selectedService.title}
                  </Badge>
                  <div className="actions">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setShowTopicPrompts((prev) => !prev)}
                      endIcon={showTopicPrompts ? <X size={14} weight="bold" aria-hidden="true" /> : null}
                    >
                      {showTopicPrompts ? 'Tutup Contoh' : 'Lihat Contoh Pertanyaan'}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setSelectedServiceId('')}
                    >
                      Ganti / Tutup Topik
                    </Button>
                  </div>
                </div>
                {showTopicPrompts && (
                  <div className="flex flex-wrap gap-2">
                    {selectedService.starterPrompts.map((prompt, idx) => (
                      <Tile
                        key={`${selectedService.id}-p-${idx}`}
                        tone="primary"
                        interactive
                        onClick={() => setChatInput(prompt)}
                        className="text-left !p-3 text-sm"
                      >
                        {prompt}
                      </Tile>
                    ))}
                  </div>
                )}
              </div>
            )}

            {autoBookedAppt && (
              <div className="alert alert-success mt-3 flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <p className="font-bold m-0">Jadwal Konseling Otomatis Tercatat</p>
                  <p className="m-0 text-sm">
                    {autoBookedAppt.topic} · {autoBookedAppt.scheduled_date} ({autoBookedAppt.scheduled_time || '-'} WIB) · {autoBookedAppt.location || 'Ruang BK Sekolah'}
                    {autoBookedAppt.counselor_name ? ` · ${autoBookedAppt.counselor_name}` : ''}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setActiveTab('booking')}
                  className="shrink-0"
                >
                  Lihat di Jadwal Booking
                </Button>
              </div>
            )}

            {isSessionLocked ? (
              <div className="alert alert-danger mt-3 flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span>
                  Sesi ini telah dikunci dari AI demi keselamatanmu dan dieskalasikan ke Guru BK. Untuk konsultasi baru, klik <strong>+ Mulai Sesi Curhat Baru</strong>.
                </span>
                {!crisisAlert && (
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    onClick={handleEmergencyEscalation}
                    className="shrink-0"
                  >
                    Booking Tatap Muka
                  </Button>
                )}
              </div>
            ) : (
              <form onSubmit={handleSendChat} className="mt-3 flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={chatInput}
                  disabled={!hasConsented}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder={hasConsented ? 'Ceritakan apa yang sedang kamu pikirkan...' : 'Setujui pemberitahuan privasi di atas terlebih dahulu...'}
                  className="input flex-1"
                />
                <Button
                  type="submit"
                  variant="primary"
                  disabled={!hasConsented || sendingChat || !chatInput.trim()}
                  loading={sendingChat}
                  className="shrink-0"
                  endIcon={!sendingChat ? <PaperPlaneTilt size={16} weight="duotone" aria-hidden="true" /> : null}
                >
                  {sendingChat ? 'Mengirim...' : 'Kirim'}
                </Button>
              </form>
            )}
          </Panel>
        </div>
      )}

      {/* TAB 2: BOOKING PERTEMUAN */}
      {activeTab === 'booking' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <Panel
            as="form"
            onSubmit={handleSubmitBooking}
            title="Ajukan Jadwal Konseling Tatap Muka"
            subtitle={`Tujuan otomatis: ${myPlot?.counselor_name ? `${myPlot.counselor_name} (Pembina ${myPlot.class_name})` : 'Tim Guru BK Sekolah'}`}
            icon={<CalendarCheck size={20} weight="duotone" aria-hidden="true" />}
          >
            <div className="field">
              <label className="label">Topik Singkat *</label>
              <input
                type="text"
                required
                value={bookingForm.topic}
                onChange={(e) => setBookingForm((p) => ({ ...p, topic: e.target.value }))}
                placeholder="cth: Bingung mengatur waktu belajar / masalah teman"
                className="input"
              />
            </div>
            <div className="field">
              <label className="label">Cerita Singkat (Opsional)</label>
              <textarea
                rows={3}
                placeholder="Ceritakan secara singkat hal yang ingin didiskusikan..."
                value={bookingForm.description}
                onChange={(e) => setBookingForm((p) => ({ ...p, description: e.target.value }))}
                className="textarea"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="field">
                <label className="label">Tanggal *</label>
                <input
                  type="date"
                  required
                  value={bookingForm.preferred_date}
                  onChange={(e) => setBookingForm((p) => ({ ...p, preferred_date: e.target.value }))}
                  className="input"
                />
              </div>
              <div className="field">
                <label className="label">Jam Preferensi</label>
                <input
                  type="time"
                  value={bookingForm.preferred_time}
                  onChange={(e) => setBookingForm((p) => ({ ...p, preferred_time: e.target.value }))}
                  className="input"
                />
              </div>
              <div className="field">
                <label className="label">Prioritas</label>
                <select
                  value={bookingForm.urgency}
                  onChange={(e) => setBookingForm((p) => ({ ...p, urgency: e.target.value }))}
                  className="select"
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
            <div className="actions">
              <Button type="submit" variant="primary">
                Kirim Permintaan Jadwal Konseling
              </Button>
            </div>
          </Panel>

          <Panel
            title="Status Jadwal Konseling Saya"
            icon={<FileText size={20} weight="duotone" aria-hidden="true" />}
          >
            {appointments.length === 0 ? (
              <Tile tone="info" className="text-center text-sm text-[var(--text-muted)]">
                Belum ada pengajuan konseling tatap muka.
              </Tile>
            ) : (
              <div className="list">
                {appointments.map((a) => (
                  <Tile key={a.id} tone="info" className="flex flex-col items-stretch gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="list-title">{a.topic}</span>
                      <Badge tone="primary">
                        {a.status}
                      </Badge>
                    </div>
                    <p className="list-meta m-0">
                      Jadwal: {a.scheduled_date || a.preferred_date} pukul {a.scheduled_time || a.preferred_time || '-'} · {a.location}
                    </p>
                    <p className="list-meta m-0">Guru BK: {a.counselor_name || 'Tim BK Sekolah'}</p>
                    {a.counselor_reply && (
                      <div className="alert alert-info">
                        Pesan Guru BK: {a.counselor_reply}
                      </div>
                    )}
                    {a.status === 'PENDING' && (
                      <div className="actions">
                        <Button
                          type="button"
                          variant="danger"
                          size="sm"
                          onClick={() => handleCancelBooking(a.id)}
                        >
                          Batalkan Permintaan
                        </Button>
                      </div>
                    )}
                  </Tile>
                ))}
              </div>
            )}
          </Panel>
        </div>
      )}

      {/* TAB 3: RESUME & FEEDBACK */}
      {activeTab === 'resume' && (
        <Panel
          title="Resume & Feedback Resmi Sesi Konseling"
          subtitle="Ringkasan hasil pembinaan dan langkah tindak lanjut dari Guru BK pembina kelasmu."
          icon={<FileText size={20} weight="duotone" aria-hidden="true" />}
        >
          {records.length === 0 ? (
            <Tile tone="info" className="text-center text-sm text-[var(--text-muted)]">
              Belum ada resume sesi konseling yang diterbitkan.
            </Tile>
          ) : (
            <div className="list">
              {records.map((r) => (
                <Tile key={r.id} tone="success" className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge tone="success">
                      Bidang {r.category}
                    </Badge>
                    <span className="list-meta">{r.session_date} · Oleh {r.counselor_name}</span>
                  </div>
                  <div className="kv-panel">
                    <p className="list-title m-0">Resume Konseling:</p>
                    <p className="whitespace-pre-line m-0">{r.student_resume || '-'}</p>
                  </div>
                  {r.student_feedback && (
                    <div className="alert alert-success flex-col items-start gap-1">
                      <p className="list-title m-0">Feedback Guru BK:</p>
                      <p className="whitespace-pre-line m-0">{r.student_feedback}</p>
                    </div>
                  )}
                  {r.follow_up_plan && (
                    <div className="alert alert-info flex-col items-start gap-1">
                      <p className="list-title m-0">Rencana Tindak Lanjut:</p>
                      <p className="whitespace-pre-line m-0">{r.follow_up_plan}</p>
                    </div>
                  )}
                </Tile>
              ))}
            </div>
          )}
        </Panel>
      )}
    </div>
    </AppShell>
  );
}

export default function StudentKonselingPage() {
  return (
    <Suspense
      fallback={
        <div className="page">
          <Panel>
            <p className="list-meta m-0 text-center">Memuat ruang layanan BK...</p>
          </Panel>
        </div>
      }
    >
      <StudentKonselingContent />
    </Suspense>
  );
}
