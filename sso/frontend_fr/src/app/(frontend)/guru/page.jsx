'use client';

import React, { useEffect, useState, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/features/auth/presentation/useAuth';
import {
  getRole,
  isAdminRole,
  isStudentRole,
  isTeacherPortalRole,
  getTeacherCapabilities,
} from '@/lib/access/portalAccess';
import { useAdminAccess } from '@/lib/features/adminAccess/useAdminAccess';
import { adminAccessApi } from '@/lib/features/adminAccess/adminAccessApi';
import { accountApiAdapter } from '@/lib/features/auth/infrastructure/accountApiAdapter';
import { buildPortalAppUrl } from '@/lib/features/adminAccess/crossAppUrl';
import { PortalLauncherGrid, PortalSubpageHeader } from '@/components/PortalLauncherGrid';
import PortalAccountActions from '@/components/PortalAccountActions';
import TimeFrameCalendar from '@/components/TimeFrameCalendar';
import Skeleton from '@/components/Skeleton';
import { ToastContainer, useToast } from '@/components/Toast';
import {
  AUDIENCE_LABEL_MAP,
  CALENDAR_CATEGORIES,
  CATEGORY_LABEL_MAP,
  calendarApi,
  toCalendarCardEvent,
} from '@/lib/features/calendar/calendarApi';
import {
  VALID_TEACHER_TABS,
  buildTeacherNavTabs,
} from '@/lib/features/teacherPortal/teacherPortalConfig';

function TeacherPortalLoadingSkeleton() {
  return (
    <div aria-busy="true" aria-label="Memuat Portal Khusus Guru..." className="space-y-6">
      <section className="rounded-[24px] border border-[var(--border)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-md)]">
        <Skeleton className="h-8 w-2/3 max-w-sm" />
        <div className="mt-4 flex flex-wrap gap-2">
          <Skeleton className="h-7 w-28 rounded-full" />
          <Skeleton className="h-7 w-32 rounded-full" />
          <Skeleton className="h-7 w-24 rounded-full" />
        </div>
      </section>
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 md:gap-6" aria-hidden="true">
        {Array.from({ length: 5 }, (_, index) => (
          <div
            key={index}
            className="min-h-56 rounded-[24px] border border-[var(--border)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-md)]"
          >
            <Skeleton className="h-12 w-12 rounded-2xl" />
            <Skeleton className="mt-7 h-5 w-3/4" />
            <Skeleton className="mt-3 h-4 w-full" />
            <Skeleton className="mt-2 h-4 w-2/3" />
            <Skeleton className="mt-6 h-10 w-10 rounded-full" />
          </div>
        ))}
      </div>
      <section className="rounded-[24px] border border-[var(--border)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-md)]">
        <Skeleton className="h-6 w-56" />
        <Skeleton className="mt-5 h-48 w-full rounded-2xl" />
      </section>
    </div>
  );
}

function TeacherCalendarSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Memuat jadwal kalender..." className="space-y-3 p-5">
      <div className="grid grid-cols-7 gap-2" aria-hidden="true">
        {Array.from({ length: 7 }, (_, index) => (
          <Skeleton key={index} className="h-8 rounded-lg" />
        ))}
      </div>
      <div className="space-y-2" aria-hidden="true">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-10 rounded-xl" />
        ))}
      </div>
    </div>
  );
}

function TeacherPortalContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading } = useAuth();
  const { access } = useAdminAccess(user);
  const { toasts, addToast, removeToast } = useToast();

  const rawTab = String(searchParams?.get('tab') || '').toLowerCase();
  const [activeTab, setActiveTab] = useState(VALID_TEACHER_TABS.has(rawTab) ? rawTab : null);
  const [period, setPeriod] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [notifLoading, setNotifLoading] = useState(false);
  const [calendarEvents, setCalendarEvents] = useState([]);
  const [calendarLoading, setCalendarLoading] = useState(false);
  const [selectedCalendarEvent, setSelectedCalendarEvent] = useState(null);

  const role = getRole(user);
  const isAdmin = isAdminRole(role);
  const isSiswa = isStudentRole(role);
  const isTeacher = isTeacherPortalRole(role);
  const capabilities = getTeacherCapabilities(user, access);
  const navTabs = buildTeacherNavTabs(capabilities);

  useEffect(() => {
    setActiveTab(VALID_TEACHER_TABS.has(rawTab) ? rawTab : null);
  }, [rawTab]);

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/login?app=portal_guru');
      return;
    }
    if (!loading && user && !isTeacher) {
      router.replace(isAdmin ? '/superadmin' : isSiswa ? '/siswa' : '/');
    }
  }, [loading, user, isAdmin, isSiswa, isTeacher, router]);

  useEffect(() => {
    if (!user || !isTeacher) return;
    accountApiAdapter
      .getAcademicPeriod()
      .then((p) => {
        if (p) setPeriod(p);
      })
      .catch(() => {});

    setNotifLoading(true);
    adminAccessApi
      .getNotifications(10)
      .then((rows) => setNotifications(Array.isArray(rows) ? rows : []))
      .catch(() => setNotifications([]))
      .finally(() => setNotifLoading(false));

    setCalendarLoading(true);
    calendarApi
      .listEvents()
      .then((rows) => setCalendarEvents(Array.isArray(rows) ? rows : []))
      .catch(() => setCalendarEvents([]))
      .finally(() => setCalendarLoading(false));
  }, [user, isTeacher]);

  const handleSelectTab = (tabKey) => {
    setActiveTab(tabKey || null);
    router.push(tabKey ? `/guru?tab=${tabKey}` : '/guru');
  };

  const handleMarkAllRead = async () => {
    try {
      await adminAccessApi.markAllNotificationsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      addToast('Semua notifikasi sudah ditandai dibaca.', 'success');
    } catch {
      addToast('Notifikasi belum berhasil ditandai dibaca. Coba lagi.', 'error');
    }
  };

  if (loading || !user || !isTeacher) {
    return <TeacherPortalLoadingSkeleton />;
  }

  const displayName = user?.fullName || user?.full_name || user?.name || user?.username || 'Bapak/Ibu Guru';
  const displayNip = user?.nimNip || user?.nip || '-';
  const courseList = Array.isArray(user?.courseNames || user?.course_names || user?.courses)
    ? user?.courseNames || user?.course_names || user?.courses
    : [];
  const classList = Array.isArray(user?.classCodes || user?.class_codes || user?.classes)
    ? user?.classCodes || user?.class_codes || user?.classes
    : [];

  const activeTabMeta = navTabs.find((t) => t.key === activeTab) || navTabs[0];

  const perangkatUrl = buildPortalAppUrl('kesiswaan', '/kurikulum/perangkat', user);
  const presensiUrl = buildPortalAppUrl('kesiswaan', '/presensi/jurnal', user);
  const jadwalPiketUrl = buildPortalAppUrl('kesiswaan', '/presensi/jadwal-piket', user);
  const rekapKehadiranUrl = buildPortalAppUrl('kesiswaan', '/presensi/wa-ortu', user);
  const raporUrl = buildPortalAppUrl('rapor', '/', user);
  const nilaiUstsUrl = buildPortalAppUrl('rapor', '/penilaian/pts', user);
  const nilaiUasUrl = buildPortalAppUrl('rapor', '/penilaian/uas', user);
  const nilaiTkaUrl = buildPortalAppUrl('rapor', '/penilaian/tka', user);
  const nilaiKomponenUrl = buildPortalAppUrl('rapor', '/penilaian/komponen', user);
  const waliKelasUrl = buildPortalAppUrl('rapor', '/wali-kelas', user);
  const perpusKaryaUrl = buildPortalAppUrl('perpus', '/karya-tulis', user);
  const cbtMonitorUasUrl = buildPortalAppUrl('elearning', '/guru/monitoring?channel=UAS', user);
  const cbtUhUrl = buildPortalAppUrl('elearning', '/guru/ujian?channel=BELAJAR', user);
  const cbtUtsUrl = buildPortalAppUrl('elearning', '/guru/ujian?channel=UTS', user);
  const cbtTkaUrl = buildPortalAppUrl('elearning', '/guru/monitoring?channel=TKA', user);
  const bkPanelUrl = buildPortalAppUrl('kesiswaan', '/bk/panel', user);
  const ketertibanUrl = buildPortalAppUrl('kesiswaan', '/ketertiban', user);

  const unreadNotifCount = notifications.filter((n) => !n.is_read).length;
  const tabByKey = Object.fromEntries(navTabs.map((t) => [t.key, t]));
  const monitoringUrl = buildPortalAppUrl('kesiswaan', '/kurikulum/monitoring', user);

  const specialRoleCards = [
    ...(capabilities.isGuruBK
      ? [
          {
            key: 'guru_bk',
            title: 'Panel Konseling BK',
            description: 'Tanggapi jadwal booking konseling siswa per rombel binaan & kelola catatan BK.',
            icon: 'chat',
            tone: 'secondary',
            badge: 'Guru BK',
            ctaLabel: 'Buka Panel BK',
            href: bkPanelUrl,
          },
        ]
      : []),
    ...(capabilities.isGuruTatib
      ? [
          {
            key: 'tim_ketertiban',
            title: 'Ketertiban & Prestasi',
            description: 'Catat pelanggaran atau prestasi siswa via NISN/QR secara langsung.',
            icon: 'shield',
            tone: 'danger',
            badge: 'Tim Ketertiban',
            ctaLabel: 'Buka Input Ketertiban',
            href: ketertibanUrl,
          },
        ]
      : []),
    ...(capabilities.isProctor
      ? [
          {
            key: 'proktor_jabatan',
            title: 'Ruang Jabatan Proktor',
            description: 'Buka panel tugas khusus proktor dan pengelolaan sesi ujian.',
            icon: 'briefcase',
            tone: 'accent',
            badge: 'Proktor',
            ctaLabel: 'Buka Ruang Proktor',
            onClick: () => handleSelectTab('jabatan'),
          },
        ]
      : []),
  ];

  const teacherMetaBadges = [
    {
      label: `NIP ${displayNip}`,
    },
    ...(capabilities.isProctor
      ? [{ label: 'Proktor UAS/TKA', className: 'bg-accent-100 text-accent-1000 border border-accent-300' }]
      : []),
    ...(capabilities.isWaliKelas
      ? [{ label: 'Wali Kelas', className: 'bg-secondary-100 text-secondary-1000 border border-secondary-300' }]
      : []),
    ...(period?.year
      ? [{ label: `T.A ${period.year} · Semester ${period.semester || 'AKTIF'}` }]
      : []),
  ];

  const teacherLauncherCards = [
    {
      key: 'beranda',
      title: 'Beranda Hari Ini',
      description: tabByKey.beranda?.description || 'Ringkasan pengajaran, notifikasi masuk, dan informasi periode aktif.',
      icon: 'dashboard',
      tone: 'primary',
      featured: true,
      badge: unreadNotifCount > 0 ? `${unreadNotifCount} Notifikasi` : '',
      ctaLabel: 'Lihat Ringkasan',
      onClick: () => handleSelectTab('beranda'),
    },
    {
      key: 'perangkat',
      title: 'Perangkat Pembelajaran',
      description: tabByKey.perangkat?.description || 'RPP, RPE, Modul Ajar, CP, TP, ATP, dan sinkronisasi bobot nilai.',
      icon: 'folder',
      tone: 'secondary',
      ctaLabel: 'Buka Perangkat',
      href: perangkatUrl,
    },
    {
      key: 'presensi',
      title: 'Presensi & Jurnal JP',
      description: tabByKey.presensi?.description || 'Kelola presensi kelas dan jurnal mengajar per jam pelajaran.',
      icon: 'check',
      tone: 'success',
      ctaLabel: 'Buka Presensi',
      href: presensiUrl,
    },
    {
      key: 'jadwal_piket',
      title: 'Jadwal & Guru Piket',
      description: 'Lihat jadwal mengajar dan tugas Guru Piket harian.',
      icon: 'calendar',
      tone: 'primary',
      ctaLabel: 'Buka Jadwal',
      href: jadwalPiketUrl,
    },
    {
      key: 'rekap_kehadiran_harian',
      title: 'Rekap Kehadiran Harian',
      description: 'Kelola informasi rekap kehadiran harian siswa untuk disampaikan kepada orang tua melalui WhatsApp.',
      icon: 'chat',
      tone: 'success',
      ctaLabel: 'Buka Rekap Kehadiran',
      href: rekapKehadiranUrl,
    },
    {
      key: 'nilai_usts',
      title: 'Input Nilai USTS',
      description: 'Masukkan dan kelola nilai USTS untuk mata pelajaran yang Anda ampu.',
      icon: 'clipboard',
      tone: 'accent',
      ctaLabel: 'Input Nilai USTS',
      href: nilaiUstsUrl,
    },
    {
      key: 'nilai_uas',
      title: 'Input Nilai UAS',
      description: 'Masukkan dan kelola nilai UAS untuk mata pelajaran yang Anda ampu.',
      icon: 'clipboard',
      tone: 'primary',
      ctaLabel: 'Input Nilai UAS',
      href: nilaiUasUrl,
    },
    {
      key: 'nilai_tka',
      title: 'Nilai TKA',
      description: 'Tinjau dan kelola nilai TKA untuk mata pelajaran yang Anda ampu.',
      icon: 'chart',
      tone: 'secondary',
      ctaLabel: 'Buka Nilai TKA',
      href: nilaiTkaUrl,
    },
    {
      key: 'nilai_komponen',
      title: 'Nilai Akhir Komponen',
      description: 'Kelola nilai akhir komponen penilaian semester.',
      icon: 'clipboard',
      tone: 'secondary',
      ctaLabel: 'Buka Nilai Komponen',
      href: nilaiKomponenUrl,
    },
    ...(capabilities.isWaliKelas
      ? [
          {
            key: 'wali_kelas',
            title: 'Wali Kelas',
            description: 'Kelola rekap nilai dan informasi siswa pada kelas binaan.',
            icon: 'academic',
            tone: 'accent',
            badge: 'Wali Kelas',
            ctaLabel: 'Buka Wali Kelas',
            href: waliKelasUrl,
          },
        ]
      : []),
    {
      key: 'ulangan_harian',
      title: 'Ulangan Harian (UH)',
      description: 'Kelola dan pantau Ulangan Harian untuk mata pelajaran yang Anda ampu.',
      icon: 'academic',
      tone: 'secondary',
      ctaLabel: 'Buka Ulangan Harian',
      href: cbtUhUrl,
    },
    {
      key: 'uts',
      title: 'Ujian UTS (ASTS)',
      description: 'Kelola dan pantau ujian UTS untuk mata pelajaran dan rombel yang Anda ampu.',
      icon: 'clipboard',
      tone: 'accent',
      ctaLabel: 'Buka Ujian UTS',
      href: cbtUtsUrl,
    },
    ...(capabilities.isProctor
      ? [
          {
            key: 'uas',
            title: 'Ujian UAS (ASAS)',
            description: 'Kelola dan pantau ujian UAS sesuai penugasan proktor Anda.',
            icon: 'shield',
            tone: 'primary',
            badge: 'Proktor',
            ctaLabel: 'Buka Ujian UAS',
            href: cbtMonitorUasUrl,
          },
          {
            key: 'tka',
            title: 'Ujian TKA',
            description: 'Kelola dan pantau ujian TKA sesuai penugasan proktor Anda.',
            icon: 'chart',
            tone: 'success',
            badge: 'Proktor',
            ctaLabel: 'Buka Ujian TKA',
            href: cbtTkaUrl,
          },
        ]
      : []),
    {
      key: 'rapor',
      title: 'e-Rapor',
      description: 'Lihat ringkasan hasil belajar dan rekap rapor semester.',
      icon: 'clipboard',
      tone: 'accent',
      ctaLabel: 'Buka Ringkasan e-Rapor',
      href: raporUrl,
    },
    ...(specialRoleCards.length === 1
      ? specialRoleCards
      : specialRoleCards.length > 1
      ? [
          {
            key: 'jabatan',
            title: 'Ruang Jabatan Khusus',
            description: tabByKey.jabatan?.description || 'Panel tugas tambahan yang didelegasikan ke akun Anda.',
            icon: 'briefcase',
            tone: 'danger',
            badge: tabByKey.jabatan?.badge || '',
            ctaLabel: 'Pilih Jabatan',
            onClick: () => handleSelectTab('jabatan'),
          },
        ]
      : []),
    {
      key: 'karya',
      title: 'Karya Tulis & Kurasi',
      description: tabByKey.karya?.description || 'Unggah karya tulis guru serta kurasi naskah siswa e-Perpus.',
      icon: 'library',
      tone: 'success',
      ctaLabel: 'Buka Karya Tulis',
      href: perpusKaryaUrl,
    },
    ...(capabilities.isKepalaSekolah
      ? [
          {
            key: 'kepsek',
            title: 'Dashboard Eksekutif 5 Pilar',
            description: 'Pantau ringkasan 5 pilar akademik, presensi, literasi, kesiswaan & karya tulis.',
            icon: 'chart',
            tone: 'primary',
            ctaLabel: 'Buka Dashboard',
            href: '/kepsek',
          },
        ]
      : []),
    ...(capabilities.isUnifiedAdmin
      ? [
          {
            key: 'admin_hub',
            title: 'Unified Admin Hub',
            description: 'Kelola administrasi terpusat sekolah, hak akses, dan sub-menu unit.',
            icon: 'shield',
            tone: 'secondary',
            ctaLabel: 'Buka Admin Hub',
            href: '/admin/hub',
          },
        ]
      : []),
    ...(capabilities.isKepalaSekolah || capabilities.isUnifiedAdmin
      ? [
          {
            key: 'monitoring_perangkat',
            title: 'Monitoring Perangkat Ajar',
            description: 'Checklist penugasan RPP/Modul/RPE guru, tenggat waktu & pengingat otomatis.',
            icon: 'check',
            tone: 'accent',
            ctaLabel: 'Buka Monitoring',
            href: monitoringUrl,
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      {!activeTab ? (
        <>
          <PortalLauncherGrid
            greetingName={displayName}
            roleLabel="Portal Khusus Guru"
            metaBadges={teacherMetaBadges}
            cards={teacherLauncherCards}
          />
          <section id="kalender" className="pt-2">
            <TimeFrameCalendar
              title="Kalender Pendidikan Sekolah"
              subtitle="Agenda kegiatan sekolah, rapat dinas guru, jadwal ujian, dan hari libur SMPN 1 Prambon."
              events={calendarEvents.map(toCalendarCardEvent)}
              categories={CALENDAR_CATEGORIES}
              initialView="weekly"
              canCreate={capabilities.isUnifiedAdmin || capabilities.isKepalaSekolah}
              createLabel="Kelola di Admin Kalender"
              onCreateClick={() => router.push('/admin/kalender')}
              onSelectEvent={(card) => setSelectedCalendarEvent(card.raw)}
              loading={calendarLoading}
              loadingFallback={<TeacherCalendarSkeleton />}
              emptyMessage="Belum ada agenda kalender pada tanggal ini."
            />
          </section>
        </>
      ) : (
        <>
          <PortalSubpageHeader
            backLabel="Kembali ke Menu Portal Guru"
            onBack={() => handleSelectTab(null)}
            badgeLabel={`Portal Guru · NIP ${displayNip}`}
            title={activeTabMeta.label}
            description={activeTabMeta.description}
            actions={
              <>
                <PortalAccountActions />
                {capabilities.isKepalaSekolah || capabilities.isUnifiedAdmin ? (
                  <>
                  {capabilities.isKepalaSekolah && (
                    <Link
                      href="/kepsek"
                      className="px-3.5 py-2 rounded-full bg-success-500 text-xs font-semibold text-neutral-50 hover:bg-success-800 transition"
                    >
                      Dashboard Eksekutif 5 Pilar
                    </Link>
                  )}
                  {capabilities.isUnifiedAdmin && (
                    <Link
                      href="/admin/hub"
                      className="px-3.5 py-2 rounded-full border border-primary-300 bg-neutral-50 text-xs font-semibold text-primary-500 hover:bg-primary-100 transition"
                    >
                      Unified Admin Hub
                    </Link>
                  )}
                  </>
                ) : null}
              </>
            }
          />

          <div className="space-y-6">
          {/* TAB KALENDER PENDIDIKAN */}
          {activeTab === 'kalender' && (
            <TimeFrameCalendar
              title="Kalender Pendidikan Sekolah"
              subtitle="Agenda kegiatan sekolah, rapat dinas guru, jadwal ujian, dan hari libur SMPN 1 Prambon."
              events={calendarEvents.map(toCalendarCardEvent)}
              categories={CALENDAR_CATEGORIES}
              initialView="weekly"
              canCreate={capabilities.isUnifiedAdmin || capabilities.isKepalaSekolah}
              createLabel="Kelola di Admin Kalender"
              onCreateClick={() => router.push('/admin/kalender')}
              onSelectEvent={(card) => setSelectedCalendarEvent(card.raw)}
              loading={calendarLoading}
              loadingFallback={<TeacherCalendarSkeleton />}
              emptyMessage="Belum ada agenda kalender pada tanggal ini."
            />
          )}

          {/* TAB 1: BERANDA HARI INI */}
          {activeTab === 'beranda' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="rounded-2xl border border-primary-300/70 bg-neutral-50 overflow-hidden shadow-xs">
                  <div className="bg-primary-100/75 px-4 py-2.5 border-b border-primary-300/60">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-primary-800">Mata Pelajaran Diampu</p>
                  </div>
                  <div className="p-4 space-y-1">
                    <p className="text-2xl font-bold text-primary-500">{courseList.length}</p>
                    <p className="text-[11px] text-neutral-700 truncate">
                      {courseList.length > 0 ? courseList.join(', ') : 'Sesuai plotting SSO/e-Rapor'}
                    </p>
                  </div>
                </div>
                <div className="rounded-2xl border border-secondary-300/70 bg-neutral-50 overflow-hidden shadow-xs">
                  <div className="bg-secondary-100/80 px-4 py-2.5 border-b border-secondary-300/60">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-secondary-1000">Rombel Kelas Ajar</p>
                  </div>
                  <div className="p-4 space-y-1">
                    <p className="text-2xl font-bold text-secondary-700">{classList.length}</p>
                    <p className="text-[11px] text-neutral-700 truncate">
                      {classList.length > 0 ? classList.join(', ') : 'Belum ada kelas ter-plot'}
                    </p>
                  </div>
                </div>
                <div className="rounded-2xl border border-accent-300/80 bg-neutral-50 overflow-hidden shadow-xs">
                  <div className="bg-accent-100/80 px-4 py-2.5 border-b border-accent-300/70">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-accent-1000">Notifikasi Masuk</p>
                  </div>
                  <div className="p-4 space-y-1">
                    <p className="text-2xl font-bold text-accent-800">
                      {notifications.filter((n) => !n.is_read).length}
                    </p>
                    <p className="text-[11px] text-neutral-700">Jadwal, tugas piket &amp; info sistem</p>
                  </div>
                </div>
              </div>

              {/* Panel Notifikasi In-App */}
              <div className="rounded-2xl border border-neutral-300 bg-neutral-50 overflow-hidden shadow-xs">
                <div className="bg-neutral-100 border-b border-neutral-300 px-5 py-3.5 flex items-center justify-between gap-2">
                  <h2 className="text-sm sm:text-base font-bold text-neutral-1000">Notifikasi Terbaru</h2>
                  {notifications.some((n) => !n.is_read) && (
                    <button
                      type="button"
                      onClick={handleMarkAllRead}
                      className="design-button min-h-11 rounded-full px-4 py-2 text-xs font-semibold text-primary-700 hover:bg-primary-50 cursor-pointer"
                    >
                      Tandai Semua Dibaca
                    </button>
                  )}
                </div>

                <div className="p-5">
                  {notifLoading ? (
                    <div role="status" aria-label="Memuat notifikasi..." className="space-y-3">
                      <Skeleton className="h-4 w-3/4" />
                      <Skeleton className="h-4 w-full" />
                      <Skeleton className="h-4 w-1/2" />
                    </div>
                  ) : notifications.length === 0 ? (
                    <p className="text-xs text-neutral-700 py-3">
                      Belum ada notifikasi baru untuk akun Anda.
                    </p>
                  ) : (
                    <div className="divide-y divide-neutral-300">
                      {notifications.map((n) => (
                        <div key={n.id} className="py-2.5 flex items-start justify-between gap-3">
                          <div className="space-y-0.5">
                            <p className={`text-xs font-bold ${n.is_read ? 'text-neutral-700' : 'text-neutral-1000'}`}>
                              {n.title}
                            </p>
                            <p className="text-[11px] text-neutral-700">{n.body}</p>
                          </div>
                          {!n.is_read && (
                            <span className="w-2 h-2 rounded-full bg-primary-700 shrink-0 mt-1.5" />
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          {/* TAB 2: PERANGKAT PEMBELAJARAN (Fallback direct redirect view) */}
          {activeTab === 'perangkat' && (
            <div className="rounded-2xl border border-secondary-300 bg-neutral-50 overflow-hidden shadow-xs">
              <div className="bg-secondary-100/75 px-6 py-4 border-b border-secondary-300/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-neutral-1000">Folder Perangkat Pembelajaran per Mapel</h2>
                  <p className="text-xs text-neutral-700">
                    RPP, RPE, Modul Ajar, Capaian Pembelajaran (CP), Tujuan Pembelajaran (TP), ATP, dan sinkronisasi bobot nilai.
                  </p>
                </div>
                <a
                  href={perangkatUrl}
                  className="px-4 py-2 rounded-full bg-primary-700 text-xs font-bold text-neutral-50 hover:bg-primary-900 self-start shrink-0"
                >
                  Buka Perangkat Pembelajaran
                </a>
              </div>

              <div className="p-6">
                {courseList.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-neutral-300 bg-neutral-100 p-8 text-center space-y-2">
                    <p className="text-sm font-bold text-neutral-1000">Folder Mapel Mengikuti Plotting Pengajar</p>
                    <p className="text-xs text-neutral-700 max-w-md mx-auto">
                      Folder dokumen per mapel akan terisi otomatis berdasarkan mata pelajaran yang Anda ampu di SSO/e-Rapor.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {courseList.map((courseName) => (
                      <div key={courseName} className="rounded-xl border border-neutral-300 bg-neutral-100 p-4 space-y-2">
                        <span className="inline-block px-2 py-0.5 rounded-sm text-[10px] font-bold bg-primary-100 text-primary-800">
                          Folder Mapel
                        </span>
                        <h3 className="text-sm font-bold text-neutral-1000">{courseName}</h3>
                        <p className="text-[11px] text-neutral-700">
                          RPP · RPE · Modul Ajar · CP/TP · Bobot Nilai RPP
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: PRESENSI & JURNAL PIKET */}
          {activeTab === 'presensi' && (
            <div className="rounded-2xl border border-neutral-300 bg-neutral-50 p-6 shadow-xs space-y-5">
              <div>
                <h2 className="text-lg font-bold text-neutral-1000">Presensi Mapel/JP &amp; Mode Guru Piket</h2>
                <p className="text-xs text-neutral-700">
                  Buka pertemuan harian sesuai modul pembelajaran serta akses Guru Piket/Pengganti saat bertugas piket.
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl border border-primary-300/70 bg-primary-50 p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-primary-100 text-primary-800">
                      Presensi Mapel &amp; Jurnal JP
                    </span>
                    <h3 className="text-sm font-bold text-neutral-1000">Buka Pertemuan &amp; Jurnal Mengajar</h3>
                    <p className="text-xs text-neutral-700 leading-relaxed">
                      Catat materi CP/TP hari ini, status kehadiran 7 kategori per jam pelajaran (Hadir, Sakit, Izin, Alpha, Terlambat, Bolos, Dispensasi), scan QR siswa, serta sinkronkan usulan S/I/A ke Wali Kelas.
                    </p>
                  </div>
                  <a
                    href={presensiUrl}
                    className="inline-flex items-center justify-center px-4 py-2 rounded-full bg-primary-700 text-xs font-bold text-neutral-50 hover:bg-primary-900 self-start"
                  >
                    Buka Presensi &amp; Jurnal Piket
                  </a>
                </div>
                <div className="rounded-xl border border-secondary-300 bg-secondary-100/50 p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-neutral-50 text-secondary-1000 border border-secondary-300">
                      Penjadwalan Mapel &amp; Guru Piket
                    </span>
                    <h3 className="text-sm font-bold text-neutral-1000">Jadwal Mengajar &amp; Mode Guru Piket</h3>
                    <p className="text-xs text-secondary-1000/80 leading-relaxed">
                      Lihat jadwal pelajaran Senin–Sabtu serta daftar penjadwalan Guru Piket harian yang berhak membuka pertemuan sebagai guru pengganti.
                    </p>
                  </div>
                  <a
                    href={jadwalPiketUrl}
                    className="inline-flex items-center justify-center px-4 py-2 rounded-full border border-secondary-500 bg-neutral-50 text-xs font-bold text-secondary-1000 hover:bg-secondary-100 self-start"
                  >
                    Lihat Jadwal &amp; Piket
                  </a>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: E-RAPOR & PENILAIAN */}
          {activeTab === 'rapor' && (
            <div className="rounded-2xl border border-neutral-300 bg-neutral-50 p-6 shadow-xs space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-neutral-1000">e-Rapor &amp; Penilaian Komponen Semester</h2>
                  <p className="text-xs text-neutral-700">
                    Input komponen Tugas, Keaktifan, UH, UTS, UAS, dan tarik nilai CBT dengan patokan bobot dari RPP Anda.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <a
                    href={raporUrl}
                    className="px-4 py-2 rounded-full bg-primary-700 text-xs font-bold text-neutral-50 hover:bg-primary-900 shrink-0"
                  >
                    Buka Aplikasi e-Rapor
                  </a>
                  <a
                    href="https://erapor.spenspra.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 py-2 rounded-full border border-neutral-300 bg-neutral-100 text-xs font-bold text-neutral-1000 hover:border-primary-500 shrink-0"
                  >
                    e-Rapor Kemdikbud
                  </a>
                </div>
              </div>

              {capabilities.isWaliKelas && (
                <div className="rounded-xl border border-primary-300 bg-primary-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-primary-800">Tab Wali Kelas Aktif</p>
                    <p className="text-[11px] text-neutral-700">
                      Anda memiliki akses rekap nilai seluruh mapel, buku induk, serta usulan ketidakhadiran S/I/A untuk rombel binaan Anda.
                    </p>
                  </div>
                  <a
                    href={raporUrl}
                    className="text-xs font-bold text-primary-500 hover:underline shrink-0"
                  >
                    Kelola Rombel Walas
                  </a>
                </div>
              )}
            </div>
          )}

          {/* TAB 6: RUANG JABATAN KHUSUS (Hanya panel sesuai role aktif guru) */}
          {activeTab === 'jabatan' && (
            <div className="rounded-2xl border border-neutral-300 bg-neutral-50 overflow-hidden shadow-xs">
              <div className="bg-primary-100/65 px-6 py-4 border-b border-primary-300/60">
                <h2 className="text-base sm:text-lg font-bold text-neutral-1000">Ruang Jabatan Khusus</h2>
                <p className="text-xs text-neutral-700">
                  Modul operasional sesuai tugas tambahan yang didelegasikan kepada akun Anda.
                </p>
              </div>

              <div className="p-6 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {capabilities.isGuruBK && (
                    <div className="rounded-xl border border-secondary-300 bg-secondary-50 p-5 flex flex-col justify-between gap-3">
                      <div className="space-y-2">
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-secondary-100 text-secondary-1000">
                          Guru BK (Plotting per Rombel)
                        </span>
                        <h3 className="text-sm font-bold text-neutral-1000">Konseling BK &amp; Katalog Poin</h3>
                        <p className="text-xs text-neutral-700 leading-relaxed">
                          Kelola katalog jenis &amp; bobot poin pelanggaran secara mandiri, tanggapi booking konseling per rombel binaan, serta pisahkan catatan rahasia internal BK dari feedback siswa.
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <a
                          href={bkPanelUrl}
                          className="px-4 py-2 rounded-full bg-primary-700 text-xs font-bold text-neutral-50 hover:bg-primary-900"
                        >
                          Panel Konseling BK
                        </a>
                        <a
                          href={buildPortalAppUrl('kesiswaan', '/ketertiban?tab=katalog', user)}
                          className="px-4 py-2 rounded-full border border-primary-300 bg-neutral-50 text-xs font-bold text-primary-500 hover:bg-primary-100"
                        >
                          Kelola Katalog Poin
                        </a>
                      </div>
                    </div>
                  )}

                  {capabilities.isGuruTatib && (
                    <div className="rounded-xl border border-danger-300 bg-danger-50 p-5 flex flex-col justify-between gap-3">
                      <div className="space-y-2">
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-accent-100 text-accent-1000">
                          Tim Ketertiban &amp; Prestasi
                        </span>
                        <h3 className="text-sm font-bold text-neutral-1000">Input Poin Pelanggaran &amp; Prestasi (Nama/NISN/QR)</h3>
                        <p className="text-xs text-neutral-700 leading-relaxed">
                          Catat pelanggaran atau prestasi siswa dengan cepat melalui pencarian NISN atau scan Kartu Barcode QR siswa dan sinkron otomatis ke Portal Siswa serta Wali Kelas.
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <a
                          href={ketertibanUrl}
                          className="px-4 py-2 rounded-full bg-primary-700 text-xs font-bold text-neutral-50 hover:bg-primary-900"
                        >
                          Input Ketertiban
                        </a>
                        <a
                          href={buildPortalAppUrl('kesiswaan', '/ketertiban?tab=prestasi', user)}
                          className="px-4 py-2 rounded-full border border-primary-300 bg-neutral-50 text-xs font-bold text-primary-500 hover:bg-primary-100"
                        >
                          Catat Prestasi
                        </a>
                      </div>
                    </div>
                  )}
                </div>

                {(capabilities.isProctor || capabilities.isUnifiedAdmin) && (
                  <div className="flex flex-wrap gap-2.5 pt-2">
                    {capabilities.isProctor && (
                      <a
                        href={cbtMonitorUasUrl}
                        className="px-4 py-2 rounded-full bg-primary-700 text-xs font-bold text-neutral-50 hover:bg-primary-900"
                      >
                        Buka Live Proctoring &amp; Nilai UAS
                      </a>
                    )}
                    {capabilities.isUnifiedAdmin && (
                      <Link
                        href="/admin/hub"
                        className="px-4 py-2 rounded-full border border-primary-500 text-xs font-bold text-primary-500 hover:bg-primary-100"
                      >
                        Buka Unified Admin Hub
                      </Link>
                    )}
                  </div>
                )}

                {!capabilities.isGuruBK && !capabilities.isGuruTatib && !capabilities.isProctor && !capabilities.isUnifiedAdmin && (
                  <div className="rounded-xl border border-dashed border-neutral-300 bg-neutral-100 p-6 text-center text-xs text-neutral-700">
                    Akun Anda belum memiliki plotting jabatan tambahan khusus pada periode ini.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 7: KARYA TULIS & KURASI E-PERPUS */}
          {activeTab === 'karya' && (
            <div className="rounded-2xl border border-neutral-300 bg-neutral-50 p-6 shadow-xs space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-neutral-1000">Karya Tulis &amp; Kurasi e-Perpustakaan</h2>
                  <p className="text-xs text-neutral-700">
                    Unggah karya tulis guru serta lakukan kurasi karya tulis siswa sebelum diterbitkan ke katalog publik dan Dashboard Kepala Sekolah.
                  </p>
                </div>
                <a
                  href={perpusKaryaUrl}
                  className="px-4 py-2 rounded-full bg-success-500 text-xs font-bold text-neutral-50 hover:bg-success-800 shrink-0"
                >
                  Buka Karya Tulis &amp; Kurasi
                </a>
              </div>

              <div className="rounded-xl border border-success-300 bg-success-50 p-5 space-y-2">
                <p className="text-xs font-bold text-success-800">Alur Kurasi Wajib Karya Tulis (Fase 5A)</p>
                <p className="text-xs text-success-800/90 leading-relaxed">
                  Setiap cerpen, esai, artikel, resensi, atau karya ilmiah siswa berstatus awal <strong>PENDING_CURATION</strong> dan harus diperiksa kelayakannya oleh Guru Pembimbing atau Pustakawan terlebih dahulu sebelum tayang ke Kepala Sekolah.
                </p>
              </div>
            </div>
          )}
          </div>
        </>
      )}

      {/* Modal Detail Agenda Kalender Pendidikan */}
      {selectedCalendarEvent && (
        <div
          className="fixed inset-0 z-50 bg-neutral-1000/50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          onClick={() => setSelectedCalendarEvent(null)}
        >
          <div
            className="w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden rounded-2xl border border-neutral-300 bg-neutral-50 shadow-lg my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 flex items-start justify-between gap-2 border-b border-neutral-300 bg-primary-100/55 px-5 py-4">
              <div className="space-y-1">
                <div className="flex flex-wrap gap-1.5">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-neutral-50 text-primary-800 border border-primary-300">
                    {CATEGORY_LABEL_MAP[selectedCalendarEvent.category] || selectedCalendarEvent.category}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-secondary-100 text-secondary-1000 border border-secondary-300">
                    {AUDIENCE_LABEL_MAP[selectedCalendarEvent.audience] || selectedCalendarEvent.audience}
                  </span>
                </div>
                <h3 className="text-base sm:text-lg font-bold text-neutral-1000">{selectedCalendarEvent.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCalendarEvent(null)}
                className="text-xs font-semibold text-neutral-700 hover:text-neutral-1000 cursor-pointer shrink-0 p-1"
              >
                Tutup
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-2 text-xs text-neutral-700">
              <p>
                Tanggal:{' '}
                <strong className="text-neutral-1000">
                  {selectedCalendarEvent.start_date}
                  {selectedCalendarEvent.end_date &&
                  selectedCalendarEvent.end_date !== selectedCalendarEvent.start_date
                    ? ` s.d. ${selectedCalendarEvent.end_date}`
                    : ''}
                </strong>
              </p>
              <p>
                Waktu:{' '}
                <strong className="text-neutral-1000">
                  {selectedCalendarEvent.is_all_day
                    ? 'Sepanjang Hari'
                    : `${selectedCalendarEvent.start_time || '07:00'} – ${selectedCalendarEvent.end_time || 'Selesai'} WIB`}
                </strong>
              </p>
              {selectedCalendarEvent.location && (
                <p>
                  Lokasi: <strong className="text-neutral-1000">{selectedCalendarEvent.location}</strong>
                </p>
              )}
              {selectedCalendarEvent.description && (
                <p className="rounded-md border border-neutral-300 bg-neutral-100 p-3 text-neutral-1000 whitespace-pre-wrap leading-relaxed">
                  {selectedCalendarEvent.description}
                </p>
              )}
              <ToastContainer toasts={toasts} onRemove={removeToast} />
            </div>
            {(capabilities.isUnifiedAdmin || capabilities.isKepalaSekolah) && (
              <div className="shrink-0 flex justify-end px-5 py-3.5 border-t border-neutral-300 bg-neutral-100">
                <Link
                  href="/admin/kalender"
                  className="px-4 py-2 rounded-full bg-primary-700 hover:bg-primary-900 text-xs font-semibold text-neutral-50 shadow-sm"
                >
                  Kelola di Admin Kalender
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function TeacherPortalPage() {
  return (
    <Suspense fallback={<TeacherPortalLoadingSkeleton />}>
      <TeacherPortalContent />
    </Suspense>
  );
}
