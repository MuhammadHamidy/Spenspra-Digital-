'use client';

import React, { useEffect, useState, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/features/auth/presentation/useAuth';
import {
  getRole,
  isStudentRole,
  getTeacherCapabilities,
} from '@/lib/access/portalAccess';
import { useAdminAccess } from '@/lib/features/adminAccess/useAdminAccess';
import { adminAccessApi } from '@/lib/features/adminAccess/adminAccessApi';
import { accountApiAdapter } from '@/lib/features/auth/infrastructure/accountApiAdapter';
import { buildPortalAppUrl } from '@/lib/features/adminAccess/crossAppUrl';
import { PortalLauncherGrid, PortalSubpageHeader } from '@/components/PortalLauncherGrid';
import TimeFrameCalendar from '@/components/TimeFrameCalendar';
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

function TeacherPortalContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading } = useAuth();
  const { access } = useAdminAccess(user);

  const rawTab = String(searchParams?.get('tab') || '').toLowerCase();
  const [activeTab, setActiveTab] = useState(VALID_TEACHER_TABS.has(rawTab) ? rawTab : null);
  const [period, setPeriod] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [notifLoading, setNotifLoading] = useState(false);
  const [calendarEvents, setCalendarEvents] = useState([]);
  const [calendarLoading, setCalendarLoading] = useState(false);
  const [selectedCalendarEvent, setSelectedCalendarEvent] = useState(null);

  const role = getRole(user);
  const isSiswa = isStudentRole(role);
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
    if (!loading && user && isSiswa) {
      router.replace('/siswa');
    }
  }, [loading, user, isSiswa, router]);

  useEffect(() => {
    if (!user || isSiswa) return;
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
  }, [user, isSiswa]);

  const handleSelectTab = (tabKey) => {
    setActiveTab(tabKey || null);
    router.push(tabKey ? `/guru?tab=${tabKey}` : '/guru');
  };

  const handleMarkAllRead = async () => {
    try {
      await adminAccessApi.markAllNotificationsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    } catch {}
  };

  if (loading || !user || isSiswa) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-3 border-secondary-500 border-t-transparent" />
          <p className="text-xs font-semibold text-neutral-700">Memuat Portal Khusus Guru...</p>
        </div>
      </div>
    );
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

  const cbtMateriUrl = buildPortalAppUrl('elearning', '/guru/materi', user);
  const cbtTugasUrl = buildPortalAppUrl('elearning', '/guru/tugas', user);
  const cbtUhUrl = buildPortalAppUrl('elearning', '/guru/ujian?channel=BELAJAR', user);
  const cbtUtsUrl = buildPortalAppUrl('elearning', '/guru/ujian?channel=UTS', user);
  const cbtUasUrl = buildPortalAppUrl('elearning', '/guru/ujian?channel=UAS', user);
  const cbtTkaUrl = buildPortalAppUrl('elearning', '/guru/ujian?channel=TKA', user);
  const cbtMonitorUasUrl = buildPortalAppUrl('elearning', '/guru/monitoring?channel=UAS', user);
  const cbtMonitorTkaUrl = buildPortalAppUrl('elearning', '/guru/monitoring?channel=TKA', user);
  const raporUrl = buildPortalAppUrl('rapor', '/', user);
  const perpusUrl = buildPortalAppUrl('perpus', '/', user);

  const unreadNotifCount = notifications.filter((n) => !n.is_read).length;
  const tabByKey = Object.fromEntries(navTabs.map((t) => [t.key, t]));
  const monitoringUrl = buildPortalAppUrl('rapor', '/kurikulum/monitoring', user);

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
      onClick: () => handleSelectTab('beranda'),
    },
    {
      key: 'perangkat',
      title: 'Perangkat Pembelajaran',
      description: tabByKey.perangkat?.description || 'RPP, RPE, Modul Ajar, CP, TP, ATP, dan sinkronisasi bobot nilai.',
      icon: 'folder',
      tone: 'secondary',
      onClick: () => handleSelectTab('perangkat'),
    },
    {
      key: 'presensi',
      title: 'Presensi & Jurnal Piket',
      description: tabByKey.presensi?.description || 'Buka sesi presensi per jam pelajaran & mode Guru Piket.',
      icon: 'check',
      tone: 'success',
      onClick: () => handleSelectTab('presensi'),
    },
    {
      key: 'rapor',
      title: 'e-Rapor & Penilaian',
      description: tabByKey.rapor?.description || 'Input nilai komponen semester & pengelolaan buku induk Walas.',
      icon: 'clipboard',
      tone: 'accent',
      badge: tabByKey.rapor?.badge || '',
      onClick: () => handleSelectTab('rapor'),
    },
    {
      key: 'cbt',
      title: 'Spenspra Belajar & CBT',
      description: tabByKey.cbt?.description || 'Kelola materi, tugas, UH, UTS, serta panel Proktor UAS & TKA.',
      icon: 'academic',
      tone: 'primary',
      badge: tabByKey.cbt?.badge || '',
      onClick: () => handleSelectTab('cbt'),
    },
    {
      key: 'jabatan',
      title: 'Ruang Jabatan Khusus',
      description: tabByKey.jabatan?.description || 'Panel tugas BK, Tim Tata Tertib, Proktor, & Kepala Sekolah.',
      icon: 'briefcase',
      tone: 'danger',
      badge: tabByKey.jabatan?.badge || '',
      onClick: () => handleSelectTab('jabatan'),
    },
    {
      key: 'karya',
      title: 'Karya Tulis & Kurasi',
      description: tabByKey.karya?.description || 'Unggah karya tulis guru serta kurasi naskah siswa e-Perpus.',
      icon: 'library',
      tone: 'success',
      onClick: () => handleSelectTab('karya'),
    },
    ...(capabilities.isKepalaSekolah
      ? [
          {
            key: 'kepsek',
            title: 'Dashboard Eksekutif 5 Pilar',
            description: 'Pantau ringkasan 5 pilar akademik, presensi, literasi, kesiswaan & karya tulis.',
            icon: 'chart',
            tone: 'primary',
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
            href: monitoringUrl,
            external: true,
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
              capabilities.isKepalaSekolah || capabilities.isUnifiedAdmin ? (
                <>
                  {capabilities.isKepalaSekolah && (
                    <Link
                      href="/kepsek"
                      className="px-3.5 py-2 rounded-md bg-success-500 text-xs font-semibold text-neutral-50 hover:bg-success-800"
                    >
                      Dashboard Eksekutif 5 Pilar →
                    </Link>
                  )}
                  {capabilities.isUnifiedAdmin && (
                    <Link
                      href="/admin/hub"
                      className="px-3.5 py-2 rounded-md border border-primary-300 bg-primary-50 text-xs font-semibold text-primary-500 hover:bg-primary-100"
                    >
                      Unified Admin Hub →
                    </Link>
                  )}
                </>
              ) : null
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
              emptyMessage="Belum ada agenda kalender pada tanggal ini."
            />
          )}

          {/* TAB 1: BERANDA HARI INI */}
          {activeTab === 'beranda' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="rounded-lg border border-neutral-300 bg-white p-4 shadow-xs space-y-1">
                  <p className="text-[11px] font-semibold text-neutral-700">Mata Pelajaran Diampu</p>
                  <p className="text-2xl font-bold text-neutral-1000">{courseList.length}</p>
                  <p className="text-[11px] text-neutral-700 truncate">
                    {courseList.length > 0 ? courseList.join(', ') : 'Sesuai plotting SSO/e-Rapor'}
                  </p>
                </div>
                <div className="rounded-lg border border-neutral-300 bg-white p-4 shadow-xs space-y-1">
                  <p className="text-[11px] font-semibold text-neutral-700">Rombel Kelas Ajar</p>
                  <p className="text-2xl font-bold text-neutral-1000">{classList.length}</p>
                  <p className="text-[11px] text-neutral-700 truncate">
                    {classList.length > 0 ? classList.join(', ') : 'Belum ada kelas ter-plot'}
                  </p>
                </div>
                <div className="rounded-lg border border-neutral-300 bg-white p-4 shadow-xs space-y-1">
                  <p className="text-[11px] font-semibold text-neutral-700">Notifikasi Masuk</p>
                  <p className="text-2xl font-bold text-primary-500">
                    {notifications.filter((n) => !n.is_read).length}
                  </p>
                  <p className="text-[11px] text-neutral-700">Jadwal, tugas piket &amp; info sistem</p>
                </div>
              </div>

              {/* Panel Notifikasi In-App */}
              <div className="rounded-lg border border-neutral-300 bg-white p-5 shadow-xs space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-neutral-1000">Notifikasi Terbaru</h2>
                  {notifications.some((n) => !n.is_read) && (
                    <button
                      type="button"
                      onClick={handleMarkAllRead}
                      className="text-xs font-semibold text-primary-500 hover:underline cursor-pointer"
                    >
                      Tandai Semua Dibaca
                    </button>
                  )}
                </div>

                {notifLoading ? (
                  <p className="text-xs text-neutral-700">Memuat notifikasi...</p>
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
                          <span className="w-2 h-2 rounded-full bg-primary-500 shrink-0 mt-1.5" />
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {/* TAB 2: PERANGKAT PEMBELAJARAN */}
          {activeTab === 'perangkat' && (
            <div className="rounded-lg border border-neutral-300 bg-white p-6 shadow-xs space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-neutral-1000">Folder Perangkat Pembelajaran per Mapel</h2>
                  <p className="text-xs text-neutral-700">
                    RPP, RPE, Modul Ajar, Capaian Pembelajaran (CP), Tujuan Pembelajaran (TP), ATP, dan sinkronisasi bobot nilai.
                  </p>
                </div>
                <a
                  href={buildPortalAppUrl('rapor', '/kurikulum/perangkat', user)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 rounded-md bg-primary-500 text-xs font-bold text-white hover:bg-primary-700 self-start"
                >
                  Buka Perangkat Pembelajaran ↗
                </a>
              </div>

              {courseList.length === 0 ? (
                <div className="rounded-[10px] border border-dashed border-neutral-300 bg-neutral-100 p-8 text-center space-y-2">
                  <p className="text-sm font-bold text-neutral-1000">Folder Mapel Mengikuti Plotting Pengajar</p>
                  <p className="text-xs text-neutral-700 max-w-md mx-auto">
                    Folder dokumen per mapel akan terisi otomatis berdasarkan mata pelajaran yang Anda ampu di SSO/e-Rapor.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {courseList.map((courseName) => (
                    <div key={courseName} className="rounded-[10px] border border-neutral-300 bg-neutral-100 p-4 space-y-2">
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
          )}

          {/* TAB 3: PRESENSI & JURNAL PIKET */}
          {activeTab === 'presensi' && (
            <div className="rounded-lg border border-neutral-300 bg-white p-6 shadow-xs space-y-5">
              <div>
                <h2 className="text-lg font-bold text-neutral-1000">Presensi Mapel/JP &amp; Mode Guru Piket</h2>
                <p className="text-xs text-neutral-700">
                  Buka pertemuan harian sesuai modul pembelajaran serta akses Guru Piket/Pengganti saat bertugas piket.
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-[10px] border border-neutral-300 bg-neutral-100 p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary-100 text-primary-800">
                      Presensi Mapel &amp; Jurnal JP
                    </span>
                    <h3 className="text-sm font-bold text-neutral-1000">Buka Pertemuan &amp; Jurnal Mengajar</h3>
                    <p className="text-xs text-neutral-700 leading-relaxed">
                      Catat materi CP/TP hari ini, status kehadiran 7 kategori per jam pelajaran (Hadir, Sakit, Izin, Alpha, Terlambat, Bolos, Dispensasi), scan QR siswa, serta sinkronkan usulan S/I/A ke Wali Kelas.
                    </p>
                  </div>
                  <a
                    href={buildPortalAppUrl('rapor', '/presensi/jurnal', user)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center px-4 py-2 rounded-md bg-primary-500 text-xs font-bold text-white hover:bg-primary-700 self-start"
                  >
                    Buka Presensi &amp; Jurnal Piket ↗
                  </a>
                </div>
                <div className="rounded-[10px] border border-secondary-300 bg-secondary-100/50 p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white text-secondary-1000 border border-secondary-300">
                      Penjadwalan Mapel &amp; Guru Piket
                    </span>
                    <h3 className="text-sm font-bold text-neutral-1000">Jadwal Mengajar &amp; Mode Guru Piket</h3>
                    <p className="text-xs text-secondary-1000/80 leading-relaxed">
                      Lihat jadwal pelajaran Senin–Sabtu serta daftar penjadwalan Guru Piket harian yang berhak membuka pertemuan sebagai guru pengganti.
                    </p>
                  </div>
                  <a
                    href={buildPortalAppUrl('rapor', '/presensi/jadwal-piket', user)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center px-4 py-2 rounded-md border border-secondary-500 bg-white text-xs font-bold text-secondary-1000 hover:bg-secondary-100 self-start"
                  >
                    Lihat / Kelola Jadwal &amp; Piket ↗
                  </a>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: E-RAPOR & PENILAIAN */}
          {activeTab === 'rapor' && (
            <div className="rounded-lg border border-neutral-300 bg-white p-6 shadow-xs space-y-5">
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
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 py-2 rounded-md bg-primary-500 text-xs font-bold text-white hover:bg-primary-700 shrink-0"
                  >
                    Buka Aplikasi e-Rapor ↗
                  </a>
                  <a
                    href="https://erapor.spenspra.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 py-2 rounded-md border border-neutral-300 bg-neutral-100 text-xs font-bold text-neutral-1000 hover:border-primary-500 shrink-0"
                  >
                    e-Rapor Kemdikbud ↗
                  </a>
                </div>
              </div>

              {capabilities.isWaliKelas && (
                <div className="rounded-[10px] border border-primary-300 bg-primary-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-primary-800">Tab Wali Kelas Aktif</p>
                    <p className="text-[11px] text-neutral-700">
                      Anda memiliki akses rekap nilai seluruh mapel, buku induk, serta usulan ketidakhadiran S/I/A untuk rombel binaan Anda.
                    </p>
                  </div>
                  <a
                    href={raporUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-bold text-primary-500 hover:underline shrink-0"
                  >
                    Kelola Rombel Walas ↗
                  </a>
                </div>
              )}
            </div>
          )}

          {/* TAB 5: SPENSPRA BELAJAR & GERBANG UJIAN SEKOLAH */}
          {activeTab === 'cbt' && (
            <div className="space-y-5">
              {/* Grup 1: Spenspra Belajar */}
              <div className="rounded-lg border border-neutral-300 bg-white p-6 shadow-xs space-y-4">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-neutral-1000">
                    Spenspra Belajar (Pembelajaran Harian)
                  </h2>
                  <p className="text-xs text-neutral-700">
                    Kelola materi pelajaran, penugasan kelas, dan Ulangan Harian (UH) untuk rombel yang Anda ampu.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  {[
                    { title: 'Materi Pelajaran', desc: 'Upload modul bacaan & video ajar', href: cbtMateriUrl, badge: 'Spenspra Belajar' },
                    { title: 'Tugas & PR', desc: 'Buat penugasan & koreksi kiriman siswa', href: cbtTugasUrl, badge: 'Spenspra Belajar' },
                    { title: 'Ulangan Harian (UH)', desc: 'Susun kuis & rekap nilai ulangan harian', href: cbtUhUrl, badge: 'Ulangan Harian' },
                  ].map((card) => (
                    <a
                      key={card.title}
                      href={card.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-lg border border-neutral-300 bg-neutral-100 p-4 hover:border-primary-500 hover:bg-white transition flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1.5">
                        <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary-100 text-primary-800">
                          {card.badge}
                        </span>
                        <h3 className="text-sm font-bold text-neutral-1000">{card.title}</h3>
                        <p className="text-[11px] text-neutral-700">{card.desc}</p>
                      </div>
                      <span className="text-xs font-bold text-primary-500">Buka ↗</span>
                    </a>
                  ))}
                </div>
              </div>

              {/* Grup 2: Gerbang Ujian Sekolah (Terpisah per Kanal) */}
              <div className="rounded-lg border border-neutral-300 bg-white p-6 shadow-xs space-y-4">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-neutral-1000">
                    Gerbang Ujian Sekolah (UTS, UAS, &amp; TKA)
                  </h2>
                  <p className="text-xs text-neutral-700">
                    Setiap kanal ujian terpisah halamannya agar pengelolaan jadwal, soal, dan proctoring tetap fokus.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  {[
                    {
                      title: 'Ujian UTS (ASTS)',
                      desc: 'Asesmen Sumatif Tengah Semester serentak tingkat 7, 8, dan 9.',
                      href: cbtUtsUrl,
                      monitorHref: buildPortalAppUrl('elearning', '/guru/monitoring?channel=UTS', user),
                      badge: 'Kanal UTS',
                      tone: 'bg-secondary-100 text-secondary-900',
                    },
                    {
                      title: 'Ujian UAS (ASAS)',
                      desc: 'Asesmen Akhir Semester terawasi Guru Proktor & PIN Pengawas.',
                      href: cbtUasUrl,
                      monitorHref: cbtMonitorUasUrl,
                      badge: 'Kanal UAS · Proktor',
                      tone: 'bg-primary-100 text-primary-800',
                    },
                    {
                      title: 'Ujian TKA',
                      desc: 'Tes Kemampuan Akademik sekolah terawasi Guru Proktor.',
                      href: cbtTkaUrl,
                      monitorHref: cbtMonitorTkaUrl,
                      badge: 'Kanal TKA · Proktor',
                      tone: 'bg-success-50 text-success-800',
                    },
                  ].map((card) => (
                    <div
                      key={card.title}
                      className="rounded-lg border border-neutral-300 bg-neutral-100 p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1.5">
                        <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${card.tone}`}>
                          {card.badge}
                        </span>
                        <h3 className="text-sm font-bold text-neutral-1000">{card.title}</h3>
                        <p className="text-[11px] text-neutral-700">{card.desc}</p>
                      </div>
                      <div className="pt-2 border-t border-neutral-300 flex items-center justify-between gap-2">
                        <a
                          href={card.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-bold text-primary-500 hover:underline"
                        >
                          Soal &amp; Jadwal ↗
                        </a>
                        <a
                          href={card.monitorHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-bold text-secondary-700 hover:underline"
                        >
                          Pantau &amp; Nilai ↗
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 6: RUANG JABATAN KHUSUS (BK / TATIB / PROKTOR / ADMIN) */}
          {activeTab === 'jabatan' && (
            <div className="rounded-lg border border-neutral-300 bg-white p-6 shadow-xs space-y-5">
              <div>
                <h2 className="text-lg font-bold text-neutral-1000">Ruang Jabatan Khusus</h2>
                <p className="text-xs text-neutral-700">
                  Modul operasional sesuai tugas tambahan yang didelegasikan kepada akun Anda.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-[10px] border border-neutral-300 bg-neutral-100 p-5 flex flex-col justify-between gap-3">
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
                      href={buildPortalAppUrl('kesiswaan', '/bk/panel', user)}
                      className="px-3.5 py-2 rounded-md bg-primary-500 text-xs font-bold text-white hover:bg-primary-700"
                    >
                      Panel Konseling BK →
                    </a>
                    <a
                      href={buildPortalAppUrl('kesiswaan', '/tatib?tab=katalog', user)}
                      className="px-3.5 py-2 rounded-md border border-primary-300 bg-white text-xs font-bold text-primary-500 hover:bg-primary-100"
                    >
                      Kelola Katalog Poin →
                    </a>
                  </div>
                </div>

                <div className="rounded-[10px] border border-neutral-300 bg-neutral-100 p-5 flex flex-col justify-between gap-3">
                  <div className="space-y-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-accent-100 text-accent-1000">
                      Tim Tata Tertib &amp; Prestasi
                    </span>
                    <h3 className="text-sm font-bold text-neutral-1000">Input Poin Pelanggaran &amp; Prestasi (Nama/NISN/QR)</h3>
                    <p className="text-xs text-neutral-700 leading-relaxed">
                      Catat pelanggaran atau prestasi siswa dengan cepat melalui pencarian NISN atau scan Kartu Barcode QR siswa dan sinkron otomatis ke Portal Siswa serta Wali Kelas.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={buildPortalAppUrl('kesiswaan', '/tatib', user)}
                      className="px-3.5 py-2 rounded-md bg-primary-500 text-xs font-bold text-white hover:bg-primary-700"
                    >
                      Input Tatib →
                    </a>
                    <a
                      href={buildPortalAppUrl('kesiswaan', '/tatib?tab=prestasi', user)}
                      className="px-3.5 py-2 rounded-md border border-primary-300 bg-white text-xs font-bold text-primary-500 hover:bg-primary-100"
                    >
                      Catat Prestasi →
                    </a>
                  </div>
                </div>
              </div>

              {(capabilities.isProctor || capabilities.isUnifiedAdmin) && (
                <div className="flex flex-wrap gap-2.5 pt-2">
                  {capabilities.isProctor && (
                    <a
                      href={cbtMonitorUasUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-4 py-2 rounded-md bg-primary-500 text-xs font-bold text-white"
                    >
                      Buka Live Proctoring &amp; Nilai UAS ↗
                    </a>
                  )}
                  {capabilities.isUnifiedAdmin && (
                    <Link
                      href="/admin/hub"
                      className="px-4 py-2 rounded-md border border-primary-500 text-xs font-bold text-primary-500"
                    >
                      Buka Unified Admin Hub →
                    </Link>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 7: KARYA TULIS & KURASI E-PERPUS */}
          {activeTab === 'karya' && (
            <div className="rounded-lg border border-neutral-300 bg-white p-6 shadow-xs space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-neutral-1000">Karya Tulis &amp; Kurasi e-Perpustakaan</h2>
                  <p className="text-xs text-neutral-700">
                    Unggah karya tulis guru serta lakukan kurasi karya tulis siswa sebelum diterbitkan ke katalog publik dan Dashboard Kepala Sekolah.
                  </p>
                </div>
                <a
                  href={buildPortalAppUrl('perpus', '/karya-tulis', user)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 rounded-md bg-success-500 text-xs font-bold text-white shrink-0"
                >
                  Buka Karya Tulis &amp; Panel Kurasi ↗
                </a>
              </div>

              <div className="rounded-[10px] border border-success-300 bg-success-50 p-5 space-y-2">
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
          className="fixed inset-0 z-50 bg-neutral-1000/50 flex items-center justify-center p-4"
          onClick={() => setSelectedCalendarEvent(null)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-neutral-300 bg-neutral-50 p-6 space-y-4 shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 border-b border-neutral-300 pb-3">
              <div className="space-y-1">
                <div className="flex flex-wrap gap-1.5">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-primary-100 text-primary-800 border border-primary-300">
                    {CATEGORY_LABEL_MAP[selectedCalendarEvent.category] || selectedCalendarEvent.category}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-secondary-100 text-secondary-1000 border border-secondary-300">
                    {AUDIENCE_LABEL_MAP[selectedCalendarEvent.audience] || selectedCalendarEvent.audience}
                  </span>
                </div>
                <h3 className="text-lg font-bold text-neutral-1000">{selectedCalendarEvent.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCalendarEvent(null)}
                className="text-xs font-semibold text-neutral-700 cursor-pointer"
              >
                Tutup
              </button>
            </div>
            <div className="space-y-2 text-xs text-neutral-700">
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
            </div>
            {(capabilities.isUnifiedAdmin || capabilities.isKepalaSekolah) && (
              <div className="flex justify-end pt-3 border-t border-neutral-300">
                <Link
                  href="/admin/kalender"
                  className="px-4 py-2 rounded-md bg-primary-500 hover:bg-primary-700 text-xs font-semibold text-neutral-50 shadow-sm"
                >
                  Kelola di Admin Kalender →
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
    <Suspense fallback={<div className="p-6 text-xs text-neutral-700">Memuat Portal Khusus Guru...</div>}>
      <TeacherPortalContent />
    </Suspense>
  );
}
