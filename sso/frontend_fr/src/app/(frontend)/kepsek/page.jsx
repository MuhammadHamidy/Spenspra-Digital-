'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowClockwise,
  DownloadSimple,
  WarningCircle,
} from '@phosphor-icons/react';
import { useAuth } from '@/lib/features/auth/presentation/useAuth';
import { getRole, isPrincipalRole, isTeacherPortalRole } from '@/lib/access/portalAccess';
import { useAdminAccess } from '@/lib/features/adminAccess/useAdminAccess';
import { buildPortalAppUrl } from '@/lib/features/adminAccess/crossAppUrl';
import { executiveApi } from '@/lib/features/kepsek/executiveApi';
import {
  AttendanceBarChart,
  HorizontalBarList,
  MonthlyVisitsLineChart,
} from '@/components/kepsek/KepsekCharts';

const T = {
  primary: '#5B4BA8',
  primaryHover: '#4A3C8F',
  bg: '#F6F5FC',
  surface: '#FFFFFF',
  border: '#E3E1F0',
  text: '#1E1B3A',
  muted: '#5F5B78',
  success: '#16794C',
  warning: '#A66300',
  warningBg: '#FFF4DF',
  warningBorder: '#F2DCAB',
  danger: '#B42318',
  dangerBg: '#FEF3F2',
};

const CARD = {
  background: T.surface,
  border: `1px solid ${T.border}`,
  borderRadius: '14px',
};

const NAV_ITEMS = [
  { id: 'ringkasan', label: 'Ringkasan' },
  { id: 'perangkat', label: 'Perangkat ajar' },
  { id: 'kehadiran', label: 'Kehadiran' },
  { id: 'perpus', label: 'Perpus' },
  { id: 'ujian', label: 'Ujian dan kesiswaan' },
  { id: 'karya', label: 'Karya tulis' },
];

const PERIOD_OPTIONS = [
  { id: 'week', label: 'Minggu ini' },
  { id: 'month', label: 'Bulan ini' },
  { id: 'semester', label: 'Semester ini' },
];

function formatTodayIndo() {
  try {
    return new Date().toLocaleDateString('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

function formatSemesterLabel(exec) {
  if (!exec?.academic_year) return 'Kepala Sekolah';
  const sem = String(exec.semester || '').toUpperCase() === 'GENAP' ? 'Genap' : 'Ganjil';
  return `Kepala Sekolah · Semester ${sem} ${exec.academic_year}`;
}

function KpiCard({ label, value, subtext, subColor, loading, error }) {
  return (
    <div className="p-5 flex flex-col justify-between gap-2 min-w-0" style={CARD}>
      <span className="text-xs font-medium" style={{ color: T.muted }}>
        {label}
      </span>
      {loading ? (
        <div className="h-9 w-24 rounded-lg animate-pulse" style={{ background: '#EFEDF8' }} />
      ) : error ? (
        <strong className="text-xl font-bold m-0" style={{ color: T.danger }}>
          Gagal dimuat
        </strong>
      ) : (
        <strong className="text-[28px] leading-tight font-bold tracking-tight tabular-nums" style={{ color: T.text }}>
          {value}
        </strong>
      )}
      <span className="text-xs leading-snug" style={{ color: subColor || T.muted }}>
        {loading ? 'Memuat data...' : error ? error : subtext}
      </span>
    </div>
  );
}

function PanelCard({ title, action, children, className = '' }) {
  return (
    <section className={`p-5 sm:p-6 space-y-4 ${className}`.trim()} style={CARD}>
      {(title || action) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {title && (
            <h2 className="text-[15px] font-semibold m-0" style={{ color: T.text }}>
              {title}
            </h2>
          )}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

function KepsekDashboardContent() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { access, loading: accessLoading } = useAdminAccess(user);
  const role = getRole(user);
  const allowed = isPrincipalRole(role, access);

  const [activeTab, setActiveTab] = useState('ringkasan');
  const [period, setPeriod] = useState('semester');
  const [data, setData] = useState(null);
  const [fetching, setFetching] = useState(false);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [pdfNotice, setPdfNotice] = useState(null);
  const [previewWork, setPreviewWork] = useState(null);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace('/login?app=kepsek');
    }
  }, [authLoading, user, router]);

  const loadAll = useCallback(async (targetPeriod = period) => {
    if (!user || !allowed) {
      setFetching(false);
      return;
    }
    setFetching(true);
    setPdfNotice(null);
    try {
      const res = await executiveApi.fetchDashboard(targetPeriod);
      setData(res);
    } finally {
      setFetching(false);
      setHasLoadedOnce(true);
    }
  }, [user, allowed, period]);

  useEffect(() => {
    if (authLoading || accessLoading) return;
    if (!user || !allowed) {
      setFetching(false);
      return;
    }
    loadAll(period);
  }, [authLoading, accessLoading, user, allowed, period, loadAll]);

  const exec = data?.executive || null;
  const perpus = data?.perpus || null;
  const cbtScores = data?.cbtScores || null;
  const exams = Array.isArray(data?.exams) ? data.exams : [];
  const documents = Array.isArray(data?.documents) ? data.documents : [];
  const journals = Array.isArray(data?.journals) ? data.journals : [];
  const literary = data?.literary || { summary: null, published: [] };
  const sources = data?.sources || {};

  const kesiswaanLoading = (!hasLoadedOnce && fetching) || (fetching && !data);
  const isInitialLoading = fetching && !data;

  const periodObj = PERIOD_OPTIONS.find((p) => p.id === period) || PERIOD_OPTIONS[2];

  const attendance = exec?.student_attendance || { has_data: false, daily_5_days: [] };
  const teacherPresence = exec?.teacher_presence || {
    has_data: false,
    completed_teachers: 0,
    scheduled_teachers: 0,
    pending_teachers: 0,
    unfinished_journals_count: 0,
  };
  const curriculum = exec?.curriculum || {
    has_data: false,
    complete_teachers: 0,
    total_teachers: 0,
    incomplete_teachers: 0,
    overdue_teachers: 0,
    pending_principal_approvals: 0,
    published_docs: 0,
    total_docs: 0,
    by_subject: [],
  };
  const kesiswaan = exec?.kesiswaan || {
    achievements_count: 0,
    violations_count: 0,
    high_point_students_count: 0,
    high_point_threshold: 25,
    recent_achievements: [],
    bk_privacy_note: 'Data konseling BK tidak ditampilkan per siswa.',
  };

  // Item nyata yang benar-benar memerlukan tindak lanjut (tanpa tombol pengingat)
  const actionItems = useMemo(() => {
    const items = [];
    if (curriculum.pending_principal_approvals > 0) {
      items.push({
        id: 'ttd-kepsek',
        text: `${curriculum.pending_principal_approvals} Modul Ajar menunggu persetujuan & tanda tangan pengesahan Anda.`,
        ctaLabel: 'Tinjau & TTD Pengesahan',
        href: buildPortalAppUrl('kesiswaan', '/kurikulum/perangkat', user),
        isPrimary: true,
      });
    }
    if (teacherPresence.unfinished_journals_count > 0) {
      items.push({
        id: 'jurnal-belum',
        text: `${teacherPresence.unfinished_journals_count} kelas belum ditutup atau jurnal mengajarnya belum diisi.`,
        ctaLabel: 'Lihat kehadiran',
        onClick: () => setActiveTab('kehadiran'),
      });
    }
    if (curriculum.incomplete_teachers > 0) {
      items.push({
        id: 'perangkat-belum',
        text: `${curriculum.incomplete_teachers} guru belum melengkapi perangkat ajar${curriculum.overdue_teachers > 0 ? ` (${curriculum.overdue_teachers} melewati tenggat)` : ''}.`,
        ctaLabel: 'Lihat perangkat ajar',
        onClick: () => setActiveTab('perangkat'),
      });
    }
    if ((perpus?.total_overdue_loans || 0) > 0) {
      items.push({
        id: 'perpus-telat',
        text: `${perpus.total_overdue_loans} peminjaman buku perpustakaan melewati batas pengembalian.`,
        ctaLabel: 'Lihat perpustakaan',
        onClick: () => setActiveTab('perpus'),
      });
    }
    return items;
  }, [curriculum, teacherPresence, perpus, user]);

  // Aktivitas terbaru gabungan dari data asli
  const recentActivities = useMemo(() => {
    const list = [];
    if (Array.isArray(exec?.recent_activities)) {
      exec.recent_activities.forEach((a) => list.push(a));
    }
    if (Array.isArray(literary.published) && literary.published.length > 0) {
      const latest = literary.published[0];
      list.push({
        kind: 'karya',
        title: `${literary.published.length} karya tulis siswa & guru lolos kurasi`,
        subtitle: latest?.title || '',
        timestamp: latest?.published_at || latest?.created_at || '',
      });
    }
    return list.slice(0, 6);
  }, [exec, literary]);

  const handleDownloadPdf = async () => {
    if (downloadingPdf) return;
    setDownloadingPdf(true);
    setPdfNotice(null);
    try {
      await executiveApi.downloadReportPdf(period, {
        period_label: periodObj.label,
        school_name: 'SMP Negeri 1 Prambon',
        principal_name: user?.fullName || user?.full_name || user?.name || 'Kepala Sekolah',
        perpus_visits: perpus?.period_visits ?? perpus?.total_all_visits ?? 0,
        perpus_overdue: perpus?.total_overdue_loans ?? 0,
        perpus_trend: Array.isArray(perpus?.monthly_visit_trend) ? perpus.monthly_visit_trend : [],
        cbt_scores: Array.isArray(cbtScores?.grades)
          ? cbtScores.grades.map((g) => ({
              label: g.label,
              average_score: g.average_score,
              attempt_count: g.attempt_count,
            }))
          : [],
        literary_count: literary?.published?.length || 0,
      });
      setPdfNotice({ type: 'success', text: `Laporan PDF (${periodObj.label}) berhasil diunduh.` });
    } catch (err) {
      setPdfNotice({ type: 'error', text: err?.message || 'Gagal mengunduh laporan PDF.' });
    } finally {
      setDownloadingPdf(false);
    }
  };

  if (authLoading || (!user && !authLoading) || accessLoading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center px-4" style={{ background: T.bg }}>
        <p className="text-sm m-0" style={{ color: T.muted }}>Memuat halaman Kepala Sekolah...</p>
      </div>
    );
  }

  if (!allowed) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center px-4" style={{ background: T.bg }}>
        <div className="max-w-md w-full p-6 text-center space-y-4" style={CARD}>
          <p className="text-sm font-medium m-0" style={{ color: T.danger }}>
            Halaman ringkasan ini dikhususkan untuk akun Kepala Sekolah.
          </p>
          <Link
            href="/"
            className="inline-flex items-center justify-center px-4 h-9 rounded-lg text-xs font-semibold no-underline"
            style={{ background: T.primary, color: '#FFFFFF' }}
          >
            Kembali ke Beranda
          </Link>
        </div>
      </div>
    );
  }

  const attendanceDeltaText = (() => {
    if (!attendance.has_data) return 'Belum ada catatan presensi siswa';
    if (attendance.delta_percent === undefined || attendance.delta_percent === null) {
      return `Data terakhir ${attendance.latest_date || ''}`;
    }
    const d = Number(attendance.delta_percent);
    if (d > 0) return `Naik ${d}% dari hari sebelumnya`;
    if (d < 0) return `Turun ${Math.abs(d)}% dari hari sebelumnya`;
    return 'Sama seperti hari sebelumnya';
  })();

  const attendanceDeltaColor = (() => {
    if (!attendance.has_data || attendance.delta_percent == null) return T.muted;
    return Number(attendance.delta_percent) > 0
      ? T.success
      : Number(attendance.delta_percent) < 0
        ? T.warning
        : T.muted;
  })();

  const failedSources = Object.entries(sources)
    .filter(([, s]) => s && s.ok === false)
    .map(([k, s]) => `${k === 'kesiswaan' ? 'Presensi & Kurikulum' : k === 'perpus' ? 'Perpustakaan' : k === 'cbt' ? 'Ujian CBT' : 'Karya tulis'}: ${s.error || 'gagal dimuat'}`);

  return (
    <div
      className="w-full min-h-[calc(100vh-72px)] px-4 sm:px-6 lg:px-8 py-6"
      style={{ background: T.bg, color: T.text, fontFamily: 'Poppins, system-ui, sans-serif' }}
    >
      <div className="max-w-[1280px] mx-auto space-y-5">
        {/* Sub-navigasi sesuai mockup */}
        <nav
          aria-label="Navigasi ringkasan sekolah"
          className="flex items-center gap-1 sm:gap-2 overflow-x-auto pb-1"
          style={{ borderBottom: `1px solid ${T.border}` }}
        >
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className="px-3 py-2 text-[13px] whitespace-nowrap border-0 bg-transparent cursor-pointer transition-colors shrink-0"
                style={{
                  fontWeight: active ? 600 : 500,
                  color: active ? T.primary : T.muted,
                  borderBottom: active ? `2px solid ${T.primary}` : '2px solid transparent',
                }}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Judul, tanggal, filter periode, muat ulang, unduh laporan */}
        <header className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight m-0" style={{ color: T.text }}>
              {activeTab === 'ringkasan'
                ? 'Ringkasan sekolah'
                : NAV_ITEMS.find((i) => i.id === activeTab)?.label || 'Ringkasan sekolah'}
            </h1>
            <p className="text-xs sm:text-[13px] m-0" style={{ color: T.muted }}>
              {formatSemesterLabel(exec)} · {formatTodayIndo()}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex items-center p-0.5 rounded-lg"
              style={{ background: T.surface, border: `1px solid ${T.border}` }}
              role="group"
              aria-label="Filter periode"
            >
              {PERIOD_OPTIONS.map((opt) => {
                const active = period === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPeriod(opt.id)}
                    className="px-3 h-8 rounded-md text-xs font-medium border-0 cursor-pointer transition-colors whitespace-nowrap"
                    style={{
                      background: active ? '#EDEAF9' : 'transparent',
                      color: active ? T.primary : T.muted,
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => loadAll(period)}
              disabled={fetching}
              className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-60"
              style={{ background: T.surface, border: `1px solid ${T.border}`, color: T.text }}
            >
              <ArrowClockwise size={14} weight="bold" className={fetching ? 'animate-spin' : ''} aria-hidden="true" />
              <span>{fetching ? 'Memuat...' : 'Muat ulang data'}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={downloadingPdf || !exec}
              className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-lg text-xs font-semibold border-0 cursor-pointer disabled:opacity-50"
              style={{ background: T.primary, color: '#FFFFFF' }}
            >
              <DownloadSimple size={14} weight="bold" aria-hidden="true" />
              <span>{downloadingPdf ? 'Menyiapkan PDF...' : 'Unduh laporan'}</span>
            </button>
          </div>
        </header>

        {/* Pemberitahuan Unduh PDF atau Sumber Gagal */}
        {pdfNotice && (
          <div
            className="px-4 py-2.5 rounded-xl text-xs font-medium flex items-center justify-between gap-2"
            style={{
              background: pdfNotice.type === 'error' ? T.dangerBg : '#E7F6EE',
              color: pdfNotice.type === 'error' ? T.danger : T.success,
              border: `1px solid ${pdfNotice.type === 'error' ? '#FECDCA' : '#B7E4CC'}`,
            }}
          >
            <span>{pdfNotice.text}</span>
            <button
              type="button"
              onClick={() => setPdfNotice(null)}
              className="bg-transparent border-0 text-xs font-semibold cursor-pointer"
              style={{ color: 'inherit' }}
            >
              Tutup
            </button>
          </div>
        )}

        {hasLoadedOnce && failedSources.length > 0 && (
          <div
            className="px-4 py-3 rounded-xl text-xs flex flex-wrap items-center justify-between gap-3"
            style={{ background: T.dangerBg, border: '1px solid #FECDCA', color: T.danger }}
          >
            <div className="flex items-start gap-2 min-w-0">
              <WarningCircle size={16} weight="duotone" className="shrink-0 mt-0.5" />
              <div>
                <strong className="block">Sebagian layanan belum dapat dihubungi</strong>
                <span>{failedSources.join(' · ')}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => loadAll(period)}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer shrink-0"
              style={{ background: T.surface, border: '1px solid #FECDCA', color: T.danger }}
            >
              Coba lagi
            </button>
          </div>
        )}

        {/* ==================== TAB: RINGKASAN ==================== */}
        {activeTab === 'ringkasan' && (
          <>
            {/* 4 Kartu Angka Utama */}
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <KpiCard
                label="Kehadiran siswa hari ini"
                value={attendance.has_data ? `${Math.round(attendance.latest_percent)}%` : '—'}
                subtext={attendanceDeltaText}
                subColor={attendanceDeltaColor}
                loading={isInitialLoading}
                error={hasLoadedOnce && sources.kesiswaan?.ok === false ? 'Data belum tersedia' : null}
              />
              <KpiCard
                label="Guru sudah presensi"
                value={
                  teacherPresence.has_data
                    ? `${teacherPresence.completed_teachers}/${teacherPresence.scheduled_teachers}`
                    : '—'
                }
                subtext={
                  teacherPresence.has_data
                    ? `${teacherPresence.pending_teachers} belum tutup kelas & isi jurnal`
                    : 'Belum ada jurnal pada periode ini'
                }
                subColor={teacherPresence.pending_teachers > 0 ? T.warning : T.muted}
                loading={isInitialLoading}
                error={hasLoadedOnce && sources.kesiswaan?.ok === false ? 'Data belum tersedia' : null}
              />
              <KpiCard
                label="Perangkat ajar lengkap"
                value={
                  curriculum.has_data
                    ? `${curriculum.complete_teachers}/${curriculum.total_teachers}`
                    : '—'
                }
                subtext={
                  curriculum.has_data
                    ? `${curriculum.incomplete_teachers} guru belum lengkap`
                    : 'Belum ada data perangkat ajar'
                }
                subColor={curriculum.incomplete_teachers > 0 ? T.warning : T.muted}
                loading={isInitialLoading}
                error={hasLoadedOnce && sources.kesiswaan?.ok === false ? 'Data belum tersedia' : null}
              />
              <KpiCard
                label={`Kunjungan perpus (${periodObj.label.toLowerCase()})`}
                value={perpus ? Number(perpus.period_visits ?? perpus.total_all_visits ?? 0).toLocaleString('id-ID') : '—'}
                subtext={
                  perpus
                    ? `Hari ini: ${perpus.today_visitors || 0} · Pinjam aktif: ${perpus.total_active_loans || 0}`
                    : 'Belum ada data kunjungan'
                }
                loading={isInitialLoading}
                error={hasLoadedOnce && sources.perpus?.ok === false ? 'Data belum tersedia' : null}
              />
            </section>

            {/* Banner Perlu Ditindaklanjuti / Semua Berjalan Baik */}
            {actionItems.length === 0 ? (
              <section
                className="px-5 py-4 flex items-center justify-between gap-3"
                style={CARD}
              >
                <div>
                  <h2 className="text-sm font-semibold m-0" style={{ color: T.success }}>
                    Semua berjalan baik
                  </h2>
                  <p className="text-xs m-0 mt-0.5" style={{ color: T.muted }}>
                    Tidak ada pengesahan Modul Ajar atau masalah operasional yang tertunda pada periode ini.
                  </p>
                </div>
              </section>
            ) : (
              <section
                className="p-5 space-y-3"
                style={{
                  background: T.warningBg,
                  border: `1px solid ${T.warningBorder}`,
                  borderRadius: '14px',
                }}
              >
                <h2 className="text-sm font-semibold m-0" style={{ color: T.text }}>
                  Perlu ditindaklanjuti
                </h2>
                <div className="space-y-2.5">
                  {actionItems.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-3 text-xs sm:text-[13px]"
                    >
                      <span style={{ color: T.text }}>{item.text}</span>
                      {item.href ? (
                        <a
                          href={item.href}
                          className="inline-flex items-center px-4 h-9 rounded-lg text-xs font-semibold no-underline shrink-0"
                          style={{
                            background: item.isPrimary ? T.primary : T.surface,
                            color: item.isPrimary ? '#FFFFFF' : T.primary,
                            border: item.isPrimary ? 'none' : `1px solid ${T.warningBorder}`,
                          }}
                        >
                          {item.ctaLabel}
                        </a>
                      ) : (
                        <button
                          type="button"
                          onClick={item.onClick}
                          className="inline-flex items-center px-4 h-9 rounded-lg text-xs font-semibold cursor-pointer shrink-0"
                          style={{
                            background: T.surface,
                            color: T.text,
                            border: `1px solid ${T.warningBorder}`,
                          }}
                        >
                          {item.ctaLabel}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Grid Grafik 2 Kolom */}
            <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <PanelCard title="Kehadiran siswa, 5 hari sekolah terakhir">
                <AttendanceBarChart
                  data={attendance.daily_5_days}
                  loading={kesiswaanLoading}
                  error={hasLoadedOnce && sources.kesiswaan?.ok === false ? sources.kesiswaan.error : null}
                  onRetry={() => loadAll(period)}
                />
              </PanelCard>

              <PanelCard title="Kelengkapan perangkat ajar per mapel">
                <HorizontalBarList
                  items={(curriculum.by_subject || []).map((s) => ({
                    label: s.subject_name,
                    value: s.percent,
                  }))}
                  maxValue={100}
                  unit="%"
                  colorMode="curriculum"
                  loading={kesiswaanLoading}
                  error={hasLoadedOnce && sources.kesiswaan?.ok === false ? sources.kesiswaan.error : null}
                  onRetry={() => loadAll(period)}
                />
              </PanelCard>

              <PanelCard title="Kunjungan perpus per bulan">
                <MonthlyVisitsLineChart
                  data={perpus?.monthly_visit_trend || []}
                  loading={isInitialLoading}
                  error={hasLoadedOnce && sources.perpus?.ok === false ? sources.perpus.error : null}
                  onRetry={() => loadAll(period)}
                />
              </PanelCard>

              <PanelCard title="Rata-rata nilai ujian CBT">
                <HorizontalBarList
                  items={(cbtScores?.grades || []).map((g) => ({
                    label: g.label,
                    value: g.average_score,
                  }))}
                  maxValue={100}
                  unit=""
                  colorMode="cbt"
                  footerText={cbtScores?.has_data ? 'Skala 0 sampai 100' : undefined}
                  loading={isInitialLoading}
                  error={hasLoadedOnce && sources.cbt?.ok === false ? sources.cbt.error : null}
                  onRetry={() => loadAll(period)}
                />
              </PanelCard>
            </section>

            {/* Kesiswaan & Aktivitas Terbaru */}
            <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <PanelCard title="Kesiswaan">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <strong className="block text-2xl font-bold tabular-nums" style={{ color: T.success }}>
                      {kesiswaan.achievements_count}
                    </strong>
                    <span className="text-xs" style={{ color: T.muted }}>
                      Prestasi {periodObj.label.toLowerCase()}
                    </span>
                  </div>
                  <div>
                    <strong className="block text-2xl font-bold tabular-nums" style={{ color: T.warning }}>
                      {kesiswaan.violations_count}
                    </strong>
                    <span className="text-xs" style={{ color: T.muted }}>
                      Kasus pelanggaran
                    </span>
                  </div>
                  <div>
                    <strong className="block text-2xl font-bold tabular-nums" style={{ color: T.text }}>
                      {kesiswaan.high_point_students_count}
                    </strong>
                    <span className="text-xs" style={{ color: T.muted }}>
                      Siswa poin {kesiswaan.high_point_threshold} ke atas
                    </span>
                  </div>
                </div>

                {kesiswaan.recent_achievements?.length > 0 && (
                  <div className="pt-2 space-y-1.5" style={{ borderTop: `1px solid ${T.border}` }}>
                    <span className="text-xs font-semibold block" style={{ color: T.text }}>
                      Prestasi terbaru
                    </span>
                    {kesiswaan.recent_achievements.slice(0, 3).map((a) => (
                      <div key={a.id} className="text-xs flex items-center justify-between gap-2">
                        <span className="truncate" style={{ color: T.text }}>
                          {a.student_name} ({a.class_name || '-'}) — {a.title}
                        </span>
                        <span className="shrink-0" style={{ color: T.success }}>
                          {a.level}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <p className="text-[11px] m-0" style={{ color: T.muted }}>
                  {kesiswaan.bk_privacy_note || 'Data konseling BK tidak ditampilkan per siswa.'}
                </p>
              </PanelCard>

              <PanelCard title="Aktivitas terbaru">
                {recentActivities.length === 0 ? (
                  <p className="text-xs m-0 py-4 text-center" style={{ color: T.muted }}>
                    Belum ada data aktivitas terbaru.
                  </p>
                ) : (
                  <ul className="list-none m-0 p-0 space-y-2.5">
                    {recentActivities.map((act, idx) => (
                      <li key={`${act.kind}-${idx}`} className="text-[13px] leading-snug" style={{ color: T.text }}>
                        <span>{act.title}</span>
                        {act.subtitle && (
                          <span className="block text-[11px]" style={{ color: T.muted }}>
                            {act.subtitle}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </PanelCard>
            </section>

            {/* Tautan Cepat */}
            <footer className="flex flex-wrap items-center gap-3 pt-1">
              {isTeacherPortalRole(role) && (
                <Link
                  href="/guru"
                  className="px-4 h-9 inline-flex items-center rounded-lg text-xs font-semibold no-underline"
                  style={{ background: T.surface, border: `1px solid ${T.border}`, color: T.text }}
                >
                  Portal mengajar
                </Link>
              )}
              <a
                href={buildPortalAppUrl('rapor', '/', user)}
                className="px-4 h-9 inline-flex items-center rounded-lg text-xs font-semibold no-underline"
                style={{ background: T.surface, border: `1px solid ${T.border}`, color: T.text }}
              >
                Supervisi e-Rapor
              </a>
              <a
                href={buildPortalAppUrl('kesiswaan', '/ketertiban', user)}
                className="px-4 h-9 inline-flex items-center rounded-lg text-xs font-semibold no-underline"
                style={{ background: T.surface, border: `1px solid ${T.border}`, color: T.text }}
              >
                Ketertiban dan prestasi
              </a>
            </footer>
          </>
        )}

        {/* ==================== SUB-HALAMAN: PERANGKAT AJAR ==================== */}
        {activeTab === 'perangkat' && (
          <PanelCard
            title="Perangkat ajar guru"
            action={
              <a
                href={buildPortalAppUrl('kesiswaan', '/kurikulum/perangkat', user)}
                className="px-4 h-9 inline-flex items-center rounded-lg text-xs font-semibold no-underline"
                style={{ background: T.primary, color: '#FFFFFF' }}
              >
                {curriculum.pending_principal_approvals > 0
                  ? `Tinjau & TTD (${curriculum.pending_principal_approvals})`
                  : 'Buka Perangkat Ajar'}
              </a>
            }
          >
            <p className="text-xs m-0" style={{ color: T.muted }}>
              {curriculum.complete_teachers}/{curriculum.total_teachers} guru lengkap · {curriculum.published_docs} dari {curriculum.total_docs} dokumen tersimpan/terbit · {curriculum.pending_principal_approvals} Modul Ajar menunggu tanda tangan Kepala Sekolah.
            </p>
            {documents.length === 0 ? (
              <p className="text-xs text-center py-6 m-0" style={{ color: T.muted }}>
                Belum ada dokumen perangkat ajar terdata.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr style={{ borderBottom: `1px solid ${T.border}`, color: T.muted }}>
                      <th className="py-2.5 pr-3 font-medium">Judul dokumen</th>
                      <th className="py-2.5 pr-3 font-medium">Guru</th>
                      <th className="py-2.5 pr-3 font-medium">Mapel / Kelas</th>
                      <th className="py-2.5 pr-3 font-medium">Status</th>
                      <th className="py-2.5 font-medium">Pengesahan Kepsek</th>
                    </tr>
                  </thead>
                  <tbody>
                    {documents.slice(0, 40).map((doc) => (
                      <tr key={doc.id} style={{ borderBottom: `1px solid ${T.border}` }}>
                        <td className="py-2.5 pr-3 font-medium" style={{ color: T.text }}>{doc.title}</td>
                        <td className="py-2.5 pr-3" style={{ color: T.muted }}>{doc.teacher_name || '-'}</td>
                        <td className="py-2.5 pr-3" style={{ color: T.muted }}>
                          {doc.subject_name || doc.subject_code} · Kelas {doc.grade_level}
                        </td>
                        <td className="py-2.5 pr-3" style={{ color: T.primary }}>
                          {doc.workflow_stage || doc.status}
                        </td>
                        <td className="py-2.5" style={{ color: doc.principal_approval_status === 'APPROVED' ? T.success : T.warning }}>
                          {doc.principal_approval_status === 'APPROVED'
                            ? 'Sudah TTD'
                            : doc.principal_approval_status === 'PENDING'
                              ? 'Menunggu TTD'
                              : '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </PanelCard>
        )}

        {/* ==================== SUB-HALAMAN: KEHADIRAN ==================== */}
        {activeTab === 'kehadiran' && (
          <PanelCard title="Jurnal mengajar & kehadiran kelas">
            <p className="text-xs m-0" style={{ color: T.muted }}>
              Guru dihitung sudah presensi apabila telah membuka kelas, menutup kelas, dan menulis jurnal mengajar ({teacherPresence.completed_teachers}/{teacherPresence.scheduled_teachers} guru selesai).
            </p>
            {journals.length === 0 ? (
              <p className="text-xs text-center py-6 m-0" style={{ color: T.muted }}>
                Belum ada jurnal kelas pada periode ini.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr style={{ borderBottom: `1px solid ${T.border}`, color: T.muted }}>
                      <th className="py-2.5 pr-3 font-medium">Tanggal</th>
                      <th className="py-2.5 pr-3 font-medium">Kelas / Mapel</th>
                      <th className="py-2.5 pr-3 font-medium">Guru</th>
                      <th className="py-2.5 pr-3 font-medium">Materi / Jurnal</th>
                      <th className="py-2.5 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {journals.slice(0, 40).map((j) => {
                      const hasJournal = Boolean(String(j.topic_summary || '').trim() || String(j.cp_tp_ref || '').trim());
                      const done = String(j.status || '').toUpperCase() === 'CLOSED' && hasJournal;
                      return (
                        <tr key={j.id} style={{ borderBottom: `1px solid ${T.border}` }}>
                          <td className="py-2.5 pr-3 tabular-nums">{j.session_date}</td>
                          <td className="py-2.5 pr-3 font-medium">{j.class_name} · {j.subject_name || j.subject_code}</td>
                          <td className="py-2.5 pr-3" style={{ color: T.muted }}>{j.recorded_by_teacher_name || j.scheduled_teacher_name || '-'}</td>
                          <td className="py-2.5 pr-3" style={{ color: T.muted }}>{j.topic_summary || j.cp_tp_ref || 'Jurnal belum diisi'}</td>
                          <td className="py-2.5 font-medium" style={{ color: done ? T.success : T.warning }}>
                            {done ? 'Selesai' : j.status !== 'CLOSED' ? 'Kelas belum ditutup' : 'Jurnal kosong'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </PanelCard>
        )}

        {/* ==================== SUB-HALAMAN: PERPUS ==================== */}
        {activeTab === 'perpus' && (
          <div className="space-y-4">
            <PanelCard title="Ringkasan perpustakaan">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                <div>
                  <span style={{ color: T.muted }}>Koleksi buku</span>
                  <strong className="block text-xl font-bold mt-1">{perpus?.total_books ?? '—'}</strong>
                </div>
                <div>
                  <span style={{ color: T.muted }}>Anggota aktif</span>
                  <strong className="block text-xl font-bold mt-1">{perpus?.total_members ?? '—'}</strong>
                </div>
                <div>
                  <span style={{ color: T.muted }}>Pinjaman aktif</span>
                  <strong className="block text-xl font-bold mt-1">{perpus?.total_active_loans ?? '—'}</strong>
                </div>
                <div>
                  <span style={{ color: T.muted }}>Pinjaman terlambat</span>
                  <strong className="block text-xl font-bold mt-1" style={{ color: (perpus?.total_overdue_loans || 0) > 0 ? T.warning : T.text }}>
                    {perpus?.total_overdue_loans ?? '—'}
                  </strong>
                </div>
              </div>
            </PanelCard>
            <PanelCard title="Kunjungan perpus per bulan">
              <MonthlyVisitsLineChart
                data={perpus?.monthly_visit_trend || []}
                loading={isInitialLoading}
                error={hasLoadedOnce && sources.perpus?.ok === false ? sources.perpus.error : null}
                onRetry={() => loadAll(period)}
              />
            </PanelCard>
          </div>
        )}

        {/* ==================== SUB-HALAMAN: UJIAN & KESISWAAN ==================== */}
        {activeTab === 'ujian' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <PanelCard title={`Ujian CBT (${exams.length})`}>
              {exams.length === 0 ? (
                <p className="text-xs text-center py-6 m-0" style={{ color: T.muted }}>
                  Belum ada jadwal ujian CBT.
                </p>
              ) : (
                <ul className="list-none m-0 p-0 space-y-2">
                  {exams.slice(0, 20).map((ex) => (
                    <li
                      key={ex.id}
                      className="py-2 flex items-center justify-between gap-2 text-xs"
                      style={{ borderBottom: `1px solid ${T.border}` }}
                    >
                      <div className="min-w-0">
                        <strong className="block truncate">{ex.title}</strong>
                        <span style={{ color: T.muted }}>{ex.exam_channel || 'UH'} · {ex.course_name || ex.class_code || '-'}</span>
                      </div>
                      <span className="shrink-0" style={{ color: T.primary }}>{ex.status || 'ACTIVE'}</span>
                    </li>
                  ))}
                </ul>
              )}
            </PanelCard>
            <PanelCard title="Rata-rata nilai ujian CBT per tingkat">
              <HorizontalBarList
                items={(cbtScores?.grades || []).map((g) => ({
                  label: g.label,
                  value: g.average_score,
                }))}
                maxValue={100}
                unit=""
                colorMode="cbt"
                footerText={cbtScores?.has_data ? 'Skala 0 sampai 100' : undefined}
                loading={isInitialLoading}
                error={hasLoadedOnce && sources.cbt?.ok === false ? sources.cbt.error : null}
                onRetry={() => loadAll(period)}
              />
              <p className="text-[11px] m-0 pt-2" style={{ color: T.muted }}>
                {kesiswaan.bk_privacy_note}
              </p>
            </PanelCard>
          </div>
        )}

        {/* ==================== SUB-HALAMAN: KARYA TULIS ==================== */}
        {activeTab === 'karya' && (
          <PanelCard title="Karya tulis lolos kurasi">
            {literary.published.length === 0 ? (
              <p className="text-xs text-center py-6 m-0" style={{ color: T.muted }}>
                Belum ada karya tulis yang lolos kurasi.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {literary.published.map((w) => (
                  <article
                    key={w.id}
                    className="p-4 flex flex-col justify-between gap-3 rounded-xl"
                    style={{ background: T.bg, border: `1px solid ${T.border}` }}
                  >
                    <div className="space-y-1">
                      <span className="text-[11px] font-semibold" style={{ color: T.primary }}>
                        {w.category}
                      </span>
                      <h3 className="text-sm font-semibold m-0" style={{ color: T.text }}>
                        {w.title}
                      </h3>
                      <p className="text-xs m-0" style={{ color: T.muted }}>
                        {w.author_name}{w.author_class ? ` (${w.author_class})` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPreviewWork(w)}
                      className="self-start px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                      style={{ background: T.surface, border: `1px solid ${T.border}`, color: T.primary }}
                    >
                      Baca ringkas
                    </button>
                  </article>
                ))}
              </div>
            )}
          </PanelCard>
        )}

        {previewWork && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            style={{ background: 'rgba(30, 27, 58, 0.35)' }}
            onClick={() => setPreviewWork(null)}
          >
            <div
              className="max-w-xl w-full p-6 space-y-3 max-h-[80vh] overflow-y-auto"
              style={CARD}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-xs font-semibold" style={{ color: T.primary }}>{previewWork.category}</span>
                  <h3 className="text-base font-bold m-0 mt-0.5">{previewWork.title}</h3>
                  <p className="text-xs m-0" style={{ color: T.muted }}>
                    {previewWork.author_name} {previewWork.author_class ? `(${previewWork.author_class})` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewWork(null)}
                  className="px-3 py-1 rounded-lg text-xs font-medium cursor-pointer"
                  style={{ background: T.bg, border: `1px solid ${T.border}`, color: T.text }}
                >
                  Tutup
                </button>
              </div>
              <p className="text-xs leading-relaxed whitespace-pre-wrap m-0" style={{ color: T.text }}>
                {previewWork.content_text || previewWork.synopsis || 'Tidak ada ringkasan teks.'}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function KepsekDashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[60vh] flex items-center justify-center" style={{ background: '#F6F5FC' }}>
          <p className="text-sm m-0" style={{ color: '#5F5B78' }}>Memuat ringkasan sekolah...</p>
        </div>
      }
    >
      <KepsekDashboardContent />
    </Suspense>
  );
}
