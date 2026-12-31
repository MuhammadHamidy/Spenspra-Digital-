'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Bell,
  BookOpenText,
  Books,
  Briefcase,
  ChalkboardTeacher,
  CheckCircle,
  ClipboardText,
  FolderOpen,
} from '@phosphor-icons/react';
import { Badge, Button, Panel, StatCard, Tile } from '@/components/ui';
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
import { kesiswaanApi } from '@/lib/features/kesiswaan/kesiswaanApi';

function toEkskulTeacherCalendarEvent(ev) {
  const isCancelled = Boolean(ev.is_cancelled);
  const rawTitle = String(ev.title || `Latihan ${ev.extracurricular_name || 'Ekskul'}`);
  return {
    id: ev.id,
    title: isCancelled && !rawTitle.toLowerCase().includes('diliburkan') ? `[Diliburkan] ${rawTitle}` : rawTitle,
    description: ev.description || '',
    category: 'EKSKUL',
    startDate: String(ev.start_date || '').slice(0, 10),
    endDate: String(ev.end_date || ev.start_date || '').slice(0, 10),
    startTime: ev.start_time || '',
    endTime: ev.end_time || '',
    isAllDay: false,
    isNonEffective: false,
    location: ev.location || '',
    badge: isCancelled ? 'Diliburkan' : ev.source_type === 'KHUSUS' ? 'Jadwal Khusus' : 'Rutin Ekskul',
    raw: {
      ...ev,
      category: 'EKSKUL',
      audience: 'SISWA',
      is_ekskul_session: true,
    },
  };
}

function TeacherPortalLoadingSkeleton() {
  return (
    <div aria-busy="true" aria-label="Memuat Portal Khusus Guru..." className="page space-y-6">
      <section className="hero-card">
        <div className="w-full space-y-4">
          <Skeleton className="h-8 w-2/3 max-w-sm" />
          <div className="flex flex-wrap gap-2">
            <Skeleton className="h-7 w-28" />
            <Skeleton className="h-7 w-32" />
            <Skeleton className="h-7 w-24" />
          </div>
        </div>
      </section>
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 md:gap-6" aria-hidden="true">
        {Array.from({ length: 5 }, (_, index) => (
          <div key={index} className="card min-h-56 space-y-3">
            <Skeleton className="h-12 w-12" />
            <Skeleton className="mt-4 h-5 w-3/4" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="mt-4 h-9 w-28" />
          </div>
        ))}
      </div>
      <section className="card space-y-4">
        <Skeleton className="h-6 w-56" />
        <Skeleton className="h-48 w-full" />
      </section>
    </div>
  );
}

function TeacherCalendarSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Memuat jadwal kalender..." className="space-y-3 p-5">
      <div className="grid grid-cols-7 gap-2" aria-hidden="true">
        {Array.from({ length: 7 }, (_, index) => (
          <Skeleton key={index} className="h-8" />
        ))}
      </div>
      <div className="space-y-2" aria-hidden="true">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-10" />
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
  const [ekskulCalendarEvents, setEkskulCalendarEvents] = useState([]);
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
    Promise.all([
      calendarApi.listEvents().catch(() => []),
      kesiswaanApi.listEkskulCalendar().catch(() => ({ success: false, data: [] })),
    ])
      .then(([rows, ekRes]) => {
        setCalendarEvents(Array.isArray(rows) ? rows : []);
        setEkskulCalendarEvents(ekRes?.success && Array.isArray(ekRes.data) ? ekRes.data : []);
      })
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

  const mergedCalendarEvents = [
    ...calendarEvents.map(toCalendarCardEvent),
    ...ekskulCalendarEvents.map(toEkskulTeacherCalendarEvent),
  ];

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
  const pustakawanUrl = buildPortalAppUrl('perpus', '/pustakawan', user);
  const cbtMonitorUasUrl = buildPortalAppUrl('elearning', '/guru/monitoring?channel=UAS', user);
  const cbtUhUrl = buildPortalAppUrl('elearning', '/guru/ujian?channel=BELAJAR', user);
  const cbtUtsUrl = buildPortalAppUrl('elearning', '/guru/ujian?channel=UTS', user);
  const cbtUasUrl = buildPortalAppUrl('elearning', '/guru/ujian?channel=UAS', user);
  const cbtTkaUrl = buildPortalAppUrl('elearning', '/guru/monitoring?channel=TKA', user);
  const bkPanelUrl = buildPortalAppUrl('kesiswaan', '/bk/panel', user);
  const ketertibanUrl = buildPortalAppUrl('kesiswaan', '/ketertiban', user);
  const pelanggaranUrl = buildPortalAppUrl('kesiswaan', '/pelanggaran', user);
  const sikapUrl = buildPortalAppUrl('kesiswaan', '/sikap', user);
  const kebiasaanUrl = buildPortalAppUrl('kesiswaan', '/kebiasaan', user);
  const ekskulUrl = buildPortalAppUrl('kesiswaan', '/ekskul', user);
  const prestasiUrl = buildPortalAppUrl('kesiswaan', '/prestasi', user);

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
            title: 'Ketertiban & Poin Pelanggaran',
            description: 'Atur batas toleransi, catat poin pelanggaran, dan pantau siswa status merah.',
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

  const POSITION_BADGE_MAP = {
    primary: 'badge-primary',
    secondary: 'badge-info',
    accent: 'badge-warning',
    success: 'badge-success',
    danger: 'badge-danger',
  };

  const teacherMetaBadges = [
    {
      label: `NIP ${displayNip}`,
    },
    ...(capabilities.isKepalaSekolah ? [{ label: 'Kepala Sekolah' }] : []),
    ...(capabilities.isWakaKurikulum ? [{ label: 'Waka Kurikulum' }] : []),
    ...(capabilities.isWakaKesiswaan ? [{ label: 'Waka Kesiswaan' }] : []),
    ...(capabilities.isGuruTatib ? [{ label: 'Tim Ketertiban' }] : []),
    ...(capabilities.isGuruBK ? [{ label: 'Guru BK' }] : []),
    ...(capabilities.isPustakawan ? [{ label: 'Pustakawan' }] : []),
    ...(capabilities.isProctor ? [{ label: 'Proktor UAS/TKA' }] : []),
    ...(capabilities.isWaliKelas
      ? [
          {
            label: capabilities.getPositionScope?.('WALI_KELAS')
              ? `Wali Kelas ${capabilities.getPositionScope('WALI_KELAS')}`
              : 'Wali Kelas',
          },
        ]
      : []),
    ...(capabilities.isPembinaEkskul
      ? [
          {
            label: capabilities.getPositionScope?.('PEMBINA_EKSKUL')
              ? `Pembina ${capabilities.getPositionScope('PEMBINA_EKSKUL')}`
              : 'Pembina Ekskul',
          },
        ]
      : []),
    ...(period?.year
      ? [{ label: `T.A ${period.year} · Semester ${period.semester || 'AKTIF'}` }]
      : []),
  ];

  // Menu Utama Mengajar (6 kartu ringkas agar tidak membingungkan guru)
  const teacherLauncherCards = [
    {
      key: 'beranda',
      title: 'Beranda & Kalender',
      description: tabByKey.beranda?.description || 'Ringkasan pengajaran, notifikasi masuk, dan agenda sekolah.',
      icon: 'dashboard',
      tone: 'primary',
      featured: true,
      badge: unreadNotifCount > 0 ? `${unreadNotifCount} Notifikasi` : '',
      ctaLabel: 'Lihat Ringkasan',
      onClick: () => handleSelectTab('beranda'),
    },
    {
      key: 'perangkat',
      title: 'Perangkat Pembelajaran AI',
      description: 'Susun Modul Ajar, RPP, ATP, Prota/Promes dengan Asisten AI dan unduh format resmi sekolah.',
      icon: 'folder',
      tone: 'secondary',
      ctaLabel: 'Buka Perangkat AI',
      href: perangkatUrl,
    },
    {
      key: 'presensi',
      title: 'Absensi & Jurnal Kelas',
      description: 'Catat kehadiran siswa per jam pelajaran, materi yang diajarkan, serta CP & TP pertemuan.',
      icon: 'check',
      tone: 'success',
      ctaLabel: 'Buka Presensi',
      href: presensiUrl,
    },
    {
      key: 'elearning',
      title: 'e-Learning (Materi & Tugas)',
      description: 'Kelola materi ajar kelas dan tugas mandiri untuk siswa.',
      icon: 'library',
      tone: 'secondary',
      ctaLabel: 'Buka e-Learning',
      href: buildPortalAppUrl('elearning', '/', user),
    },
    {
      key: 'uh',
      title: 'Ulangan Harian (UH)',
      description: 'Susun soal Ulangan Harian (UH) dan pantau nilai harian siswa.',
      icon: 'clipboard',
      tone: 'primary',
      ctaLabel: 'Kelola UH',
      href: cbtUhUrl,
    },
    {
      key: 'uts',
      title: 'Ujian UTS (ASTS)',
      description: 'Kelola bank soal, jadwal, dan hasil Asesmen Tengah Semester.',
      icon: 'calendar',
      tone: 'secondary',
      ctaLabel: 'Kelola UTS',
      href: cbtUtsUrl,
    },
    {
      key: 'uas',
      title: 'Ujian UAS (ASAS)',
      description: capabilities.isProctor
        ? 'Kelola bank soal UAS serta live proctoring ruang ujian.'
        : 'Kelola bank soal dan jadwal Asesmen Akhir Semester.',
      icon: 'shield',
      tone: 'primary',
      badge: capabilities.isProctor ? 'Proktor' : '',
      ctaLabel: 'Kelola UAS',
      href: cbtUasUrl,
    },
    {
      key: 'rapor',
      title: 'e-Rapor & Input Nilai',
      description: 'Satu pintu untuk input nilai harian, USTS, UAS, TKA, dan rekap nilai semester mapel Anda.',
      icon: 'clipboard',
      tone: 'accent',
      ctaLabel: 'Buka e-Rapor',
      href: raporUrl,
    },
    {
      key: 'erapor_kemdikbud',
      title: 'e-Rapor Kemdikbud',
      description: 'Portal eksternal pengolahan nilai dan e-Rapor Kemdikbudristek resmi sekolah.',
      icon: 'academic',
      tone: 'primary',
      ctaLabel: 'Buka e-Rapor Kemdikbud',
      href: 'https://erapor.spenspra.com',
      external: true,
    },
    {
      key: 'karya',
      title: 'Perpustakaan & Karya Tulis',
      description: tabByKey.karya?.description || 'Unggah karya tulis guru serta kurasi naskah siswa di e-Perpus.',
      icon: 'library',
      tone: 'success',
      ctaLabel: 'Buka e-Perpus',
      href: perpusKaryaUrl,
    },
    {
      key: 'sikap',
      title: 'Jurnal Penilaian Sikap',
      description: 'Catat observasi sikap spiritual & sosial siswa beserta apresiasi atau tindak lanjut yang langsung tampil di Portal Siswa.',
      icon: 'check',
      tone: 'success',
      ctaLabel: 'Buka Jurnal Sikap',
      href: sikapUrl,
    },
    {
      key: 'pelanggaran',
      title: 'Catat Poin Pelanggaran',
      description: 'Laporkan pelanggaran tata tertib siswa beserta keterangan & hukuman untuk diproses Tim Ketertiban.',
      icon: 'shield',
      tone: 'danger',
      ctaLabel: 'Catat Pelanggaran',
      href: pelanggaranUrl,
    },
    {
      key: 'prestasi_ekskul',
      title: 'Prestasi & Ekstrakurikuler',
      description: 'Daftarkan atau setujui prestasi siswa serta kelola anggota & pembinaan ekstrakurikuler.',
      icon: 'trophy',
      tone: 'accent',
      ctaLabel: 'Kelola Ekskul',
      href: ekskulUrl,
      secondaryHref: prestasiUrl,
    },
  ];

  // Kartu Gabungan Sesuai Struktur Jabatan Tambahan (Multi-Role Aditif)
  const walasScope = capabilities.getPositionScope?.('WALI_KELAS');
  const ekskulScope = capabilities.getPositionScope?.('PEMBINA_EKSKUL');
  const positionCards = [
    ...(capabilities.isKepalaSekolah
      ? [
          {
            key: 'pos_kepsek',
            badge: 'Kepala Sekolah',
            title: 'Dashboard Eksekutif 5 Pilar',
            desc: 'Pemantauan terpadu kurikulum, presensi, literasi, ketertiban, prestasi, dan karya tulis.',
            cta: 'Buka Dashboard Kepsek',
            href: '/kepsek',
            tone: 'primary',
          },
        ]
      : []),
    ...(capabilities.isWakaKurikulum
      ? [
          {
            key: 'pos_wakakur',
            badge: 'Waka Kurikulum',
            title: 'Monitoring Perangkat Ajar',
            desc: 'Checklist kelengkapan perangkat guru, tenggat waktu pengumpulan, dan pengaturan template.',
            cta: 'Buka Monitoring',
            href: monitoringUrl,
            tone: 'secondary',
          },
        ]
      : []),
    ...(capabilities.isGuruTatib
      ? [
          {
            key: 'pos_tatib',
            badge: capabilities.isWakaKesiswaan ? 'Waka Kesiswaan · Ketertiban' : 'Tim Ketertiban',
            title: 'Ketertiban & Poin Pelanggaran',
            desc: 'Kelola laporan pelanggaran, tindak lanjut pembinaan, batas toleransi merah, dan prestasi.',
            cta: 'Buka Menu Ketertiban',
            href: ketertibanUrl,
            tone: 'danger',
          },
        ]
      : []),
    ...(capabilities.isGuruBK
      ? [
          {
            key: 'pos_bk',
            badge: 'Guru BK',
            title: 'Panel Bimbingan Konseling',
            desc: 'Tanggapi booking konseling siswa, sesi prioritas perundungan, dan resume resmi BK.',
            cta: 'Buka Panel BK',
            href: bkPanelUrl,
            tone: 'secondary',
          },
        ]
      : []),
    ...(capabilities.isWaliKelas
      ? [
          {
            key: 'pos_walas',
            badge: walasScope ? `Wali Kelas ${walasScope}` : 'Wali Kelas',
            title: 'Panel Wali Kelas',
            desc: 'Rekap nilai akhir kelas binaan, absensi bulanan, dan pengesahan rapor semester.',
            cta: 'Buka Panel Walas',
            href: waliKelasUrl,
            tone: 'accent',
          },
          {
            key: 'pos_walas_kebiasaan',
            badge: walasScope ? `Wali Kelas ${walasScope}` : 'Wali Kelas',
            title: 'Monitoring 7 Kebiasaan',
            desc: 'Pantau ceklis harian 7 Kebiasaan Anak Indonesia Hebat, lihat TTD wali murid, beri catatan & TTD validasi wali kelas.',
            cta: 'Monitoring 7 Kebiasaan',
            href: kebiasaanUrl,
            tone: 'primary',
          },
        ]
      : []),
    ...(capabilities.isProctor
      ? [
          {
            key: 'pos_proktor',
            badge: 'Proktor Ujian',
            title: 'Live Proctoring UAS & TKA',
            desc: 'Awasi sesi ujian sekolah secara live, kelola token/PIN pengawas, dan unduh hasil.',
            cta: 'Buka Proktor Live',
            href: cbtMonitorUasUrl,
            tone: 'primary',
          },
        ]
      : []),
    ...(capabilities.isGuruPiket
      ? [
          {
            key: 'pos_piket',
            badge: 'Guru Piket',
            title: 'Jadwal & Jurnal Piket Harian',
            desc: 'Bantu membuka presensi kelas pengganti dan kelola rekap kehadiran harian orang tua.',
            cta: 'Buka Jadwal Piket',
            href: jadwalPiketUrl,
            tone: 'success',
          },
        ]
      : []),
    ...(capabilities.isPembinaEkskul
      ? [
          {
            key: 'pos_ekskul',
            badge: ekskulScope ? `Pembina ${ekskulScope}` : 'Pembina Ekskul',
            title: 'Pembinaan Ekstrakurikuler',
            desc: 'Kelola informasi pembina, pelatih, persetujuan pendaftar, dan daftarkan anggota siswa.',
            cta: 'Kelola Ekstrakurikuler',
            href: ekskulUrl,
            tone: 'success',
          },
        ]
      : []),
    ...(capabilities.isPustakawan
      ? [
          {
            key: 'pos_pustakawan',
            badge: 'Pustakawan',
            title: 'Panel Pustakawan (e-Perpus)',
            desc: 'Kelola katalog buku, sirkulasi peminjaman dan pengembalian, anggota, kunjungan, serta konten perpustakaan.',
            cta: 'Buka Panel Pustakawan',
            href: pustakawanUrl,
            tone: 'success',
          },
        ]
      : []),
    ...(capabilities.isUnifiedAdmin
      ? [
          {
            key: 'pos_admin',
            badge: 'Admin',
            title: 'Unified Admin Hub',
            desc: 'Administrasi terpusat data master, struktur jabatan sekolah, dan akses unit layanan.',
            cta: 'Buka Admin Hub',
            href: '/admin/hub',
            tone: 'secondary',
          },
        ]
      : []),
  ];

  const positionIconMap = {
    pos_kepsek: 'briefcase',
    pos_wakakur: 'check',
    pos_tatib: 'shield',
    pos_bk: 'chat',
    pos_walas: 'clipboard',
    pos_proktor: 'shield',
    pos_piket: 'calendar',
    pos_ekskul: 'trophy',
    pos_pustakawan: 'library',
    pos_admin: 'dashboard',
  };

  const extraSections =
    positionCards.length > 0
      ? [
          {
            id: 'jabatan-tambahan',
            title: 'Menu Jabatan Tambahan',
            subtitle: 'Otomatis aktif dari Struktur Jabatan Sekolah — digabungkan dengan menu mengajar utama.',
            cards: positionCards.map((pc) => ({
              key: pc.key,
              title: pc.title,
              description: pc.desc,
              ctaLabel: pc.cta,
              href: pc.href,
              badge: pc.badge,
              tone: pc.tone,
              icon: positionIconMap[pc.key] || 'briefcase',
            })),
          },
        ]
      : [];

  return (
    <div className="space-y-6">
      {!activeTab ? (
        <PortalLauncherGrid
          greetingName={displayName}
          roleLabel="Portal Khusus Guru"
          metaBadges={teacherMetaBadges}
          cards={teacherLauncherCards}
          extraSections={extraSections}
        >
          <section id="kalender">
            <TimeFrameCalendar
              title="Kalender Pendidikan Sekolah"
              subtitle="Agenda kegiatan sekolah, rapat dinas guru, jadwal ujian, dan hari libur SMPN 1 Prambon."
              events={mergedCalendarEvents}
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
        </PortalLauncherGrid>
      ) : (
        <div className="page space-y-6">
          <PortalSubpageHeader
            backLabel="Kembali ke Menu Portal Guru"
            onBack={() => handleSelectTab(null)}
            badgeLabel={`Portal Guru · NIP ${displayNip}`}
            title={activeTabMeta.label}
            description={activeTabMeta.description}
            actions={
              <>
                <PortalAccountActions />
                {capabilities.isKepalaSekolah && (
                  <Button href="/kepsek" variant="secondary" size="sm">
                    Dashboard Eksekutif 5 Pilar
                  </Button>
                )}
                {capabilities.isUnifiedAdmin && (
                  <Button href="/admin/hub" variant="secondary" size="sm">
                    Unified Admin Hub
                  </Button>
                )}
              </>
            }
          />

          <div className="space-y-6">
            {/* TAB KALENDER PENDIDIKAN */}
            {activeTab === 'kalender' && (
              <TimeFrameCalendar
                title="Kalender Pendidikan Sekolah"
                subtitle="Agenda kegiatan sekolah, rapat dinas guru, jadwal ujian, dan hari libur SMPN 1 Prambon."
                events={mergedCalendarEvents}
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
                <div className="stats-grid">
                  <StatCard
                    label="Mata Pelajaran Diampu"
                    value={courseList.length}
                    hint={courseList.length > 0 ? courseList.join(', ') : 'Sesuai plotting SSO/e-Rapor'}
                    category="akademik"
                    icon={<Books size={24} weight="duotone" />}
                  />
                  <StatCard
                    label="Rombel Kelas Ajar"
                    value={classList.length}
                    hint={classList.length > 0 ? classList.join(', ') : 'Belum ada kelas ter-plot'}
                    category="siswa"
                    icon={<ChalkboardTeacher size={24} weight="duotone" />}
                  />
                  <StatCard
                    label="Notifikasi Masuk"
                    value={unreadNotifCount}
                    hint="Jadwal, tugas piket & info sistem"
                    category="presensi"
                    icon={<Bell size={24} weight="duotone" />}
                  />
                </div>

                {/* Panel Notifikasi In-App */}
                <Panel
                  title="Notifikasi Terbaru"
                  icon={<Bell size={20} weight="duotone" />}
                  action={
                    notifications.some((n) => !n.is_read) && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={handleMarkAllRead}
                      >
                        Tandai Semua Dibaca
                      </Button>
                    )
                  }
                >
                  {notifLoading ? (
                    <div role="status" aria-label="Memuat notifikasi..." className="space-y-3">
                      <Skeleton className="h-4 w-3/4" />
                      <Skeleton className="h-4 w-full" />
                      <Skeleton className="h-4 w-1/2" />
                    </div>
                  ) : notifications.length === 0 ? (
                    <div className="empty">
                      Belum ada notifikasi baru untuk akun Anda.
                    </div>
                  ) : (
                    <div className="list">
                      {notifications.map((n) => (
                        <Tile
                          key={n.id}
                          category={n.is_read ? 'akademik' : 'presensi'}
                          className="flex items-center justify-between gap-3 flex-wrap"
                        >
                          <div className="space-y-0.5 min-w-0">
                            <p className={n.is_read ? 'list-meta font-semibold' : 'list-title'}>
                              {n.title}
                            </p>
                            <p className="list-meta">{n.body}</p>
                          </div>
                          {!n.is_read && (
                            <Badge category="presensi" useToneVar className="shrink-0">Baru</Badge>
                          )}
                        </Tile>
                      ))}
                    </div>
                  )}
                </Panel>
              </>
            )}

            {/* TAB 2: PERANGKAT PEMBELAJARAN (Fallback direct redirect view) */}
            {activeTab === 'perangkat' && (
              <Panel
                title="Folder Perangkat Pembelajaran per Mapel"
                subtitle="RPP, RPE, Modul Ajar, Capaian Pembelajaran (CP), Tujuan Pembelajaran (TP), ATP, dan sinkronisasi bobot nilai."
                icon={<FolderOpen size={20} weight="duotone" />}
                action={
                  <Button href={perangkatUrl} variant="primary" size="sm" className="shrink-0">
                    Buka Perangkat Pembelajaran
                  </Button>
                }
              >
                {courseList.length === 0 ? (
                  <div className="empty space-y-1">
                    <p className="list-title">Folder Mapel Mengikuti Plotting Pengajar</p>
                    <p className="list-meta max-w-md mx-auto">
                      Folder dokumen per mapel akan terisi otomatis berdasarkan mata pelajaran yang Anda ampu di SSO/e-Rapor.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {courseList.map((courseName) => (
                      <Tile key={courseName} category="kurikulum" className="space-y-2">
                        <Badge category="kurikulum" useToneVar>Folder Mapel</Badge>
                        <h3 className="list-title">{courseName}</h3>
                        <p className="list-meta">
                          RPP · RPE · Modul Ajar · CP/TP · Bobot Nilai RPP
                        </p>
                      </Tile>
                    ))}
                  </div>
                )}
              </Panel>
            )}

            {/* TAB 3: PRESENSI & JURNAL PIKET */}
            {activeTab === 'presensi' && (
              <Panel
                title="Presensi Mapel/JP & Mode Guru Piket"
                subtitle="Buka pertemuan harian sesuai modul pembelajaran serta akses Guru Piket/Pengganti saat bertugas piket."
                icon={<CheckCircle size={20} weight="duotone" />}
              >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Tile category="presensi" className="flex flex-col justify-between gap-4">
                    <div className="space-y-2">
                      <Badge category="presensi" useToneVar>Presensi Mapel &amp; Jurnal JP</Badge>
                      <h3 className="list-title">Buka Pertemuan &amp; Jurnal Mengajar</h3>
                      <p className="list-meta">
                        Catat materi CP/TP hari ini, status kehadiran 7 kategori per jam pelajaran (Hadir, Sakit, Izin, Alpha, Terlambat, Bolos, Dispensasi), scan QR siswa, serta sinkronkan usulan S/I/A ke Wali Kelas.
                      </p>
                    </div>
                    <Button href={presensiUrl} variant="primary" size="sm" className="self-start">
                      Buka Presensi &amp; Jurnal Piket
                    </Button>
                  </Tile>
                  <Tile category="presensi" className="flex flex-col justify-between gap-4">
                    <div className="space-y-2">
                      <Badge category="siswa">Penjadwalan Mapel &amp; Guru Piket</Badge>
                      <h3 className="list-title">Jadwal Mengajar &amp; Mode Guru Piket</h3>
                      <p className="list-meta">
                        Lihat jadwal pelajaran Senin–Sabtu serta daftar penjadwalan Guru Piket harian yang berhak membuka pertemuan sebagai guru pengganti.
                      </p>
                    </div>
                    <Button href={jadwalPiketUrl} variant="tone" category="presensi" size="sm" className="self-start">
                      Lihat Jadwal &amp; Piket
                    </Button>
                  </Tile>
                </div>
              </Panel>
            )}

            {/* TAB 4: E-RAPOR & PENILAIAN */}
            {activeTab === 'rapor' && (
              <Panel
                title="e-Rapor & Penilaian Komponen Semester"
                subtitle="Input komponen Tugas, Keaktifan, UH, UTS, UAS, dan tarik nilai CBT dengan patokan bobot dari RPP Anda."
                icon={<ClipboardText size={20} weight="duotone" />}
                action={
                  <>
                    <Button href={raporUrl} variant="primary" size="sm" className="shrink-0">
                      Buka Aplikasi e-Rapor
                    </Button>
                    <Button
                      href="https://erapor.spenspra.com"
                      external
                      variant="secondary"
                      size="sm"
                      className="shrink-0"
                    >
                      e-Rapor Kemdikbud
                    </Button>
                  </>
                }
              >
                {capabilities.isWaliKelas && (
                  <div className="alert alert-info flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="list-title">Tab Wali Kelas Aktif</p>
                      <p className="list-meta">
                        Anda memiliki akses rekap nilai seluruh mapel, buku induk, serta usulan ketidakhadiran S/I/A untuk rombel binaan Anda.
                      </p>
                    </div>
                    <Button href={raporUrl} variant="ghost" size="sm" className="shrink-0">
                      Kelola Rombel Walas
                    </Button>
                  </div>
                )}
              </Panel>
            )}

            {/* TAB 6: RUANG JABATAN KHUSUS (Hanya panel sesuai role aktif guru) */}
            {activeTab === 'jabatan' && (
              <Panel
                title="Ruang Jabatan Khusus"
                subtitle="Modul operasional sesuai tugas tambahan yang didelegasikan kepada akun Anda."
                icon={<Briefcase size={20} weight="duotone" />}
              >
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {capabilities.isGuruBK && (
                      <Tile category="konseling" className="flex flex-col justify-between gap-3">
                        <div className="space-y-2">
                          <Badge category="konseling">Guru BK (Plotting per Rombel)</Badge>
                          <h3 className="list-title">Konseling BK &amp; Katalog Poin</h3>
                          <p className="list-meta">
                            Kelola katalog jenis &amp; bobot poin pelanggaran secara mandiri, tanggapi booking konseling per rombel binaan, serta pisahkan catatan rahasia internal BK dari feedback siswa.
                          </p>
                        </div>
                        <div className="actions">
                          <Button href={bkPanelUrl} variant="tone" category="konseling" size="sm">
                            Panel Konseling BK
                          </Button>
                          <Button
                            href={buildPortalAppUrl('kesiswaan', '/ketertiban?tab=katalog', user)}
                            variant="ghost"
                            size="sm"
                          >
                            Kelola Katalog Poin
                          </Button>
                        </div>
                      </Tile>
                    )}

                    {capabilities.isGuruTatib && (
                      <Tile category="pelanggaran" className="flex flex-col justify-between gap-3">
                        <div className="space-y-2">
                          <Badge tone="danger">Tim Ketertiban</Badge>
                          <h3 className="list-title">Input Poin Pelanggaran (Nama/NISN/QR)</h3>
                          <p className="list-meta">
                            Catat pelanggaran siswa dengan cepat melalui pencarian NISN atau scan Kartu Barcode QR siswa dan sinkron otomatis ke Portal Siswa serta Wali Kelas.
                          </p>
                        </div>
                        <div className="actions">
                          <Button href={ketertibanUrl} variant="tone" category="pelanggaran" size="sm">
                            Input Ketertiban
                          </Button>
                          <Button
                            href={buildPortalAppUrl('kesiswaan', '/prestasi', user)}
                            variant="ghost"
                            size="sm"
                          >
                            Catat Prestasi
                          </Button>
                        </div>
                      </Tile>
                    )}
                  </div>

                  {(capabilities.isProctor || capabilities.isUnifiedAdmin) && (
                    <div className="actions pt-2">
                      {capabilities.isProctor && (
                        <Button href={cbtMonitorUasUrl} variant="primary" size="sm">
                          Buka Live Proctoring &amp; Nilai UAS
                        </Button>
                      )}
                      {capabilities.isUnifiedAdmin && (
                        <Button href="/admin/hub" variant="secondary" size="sm">
                          Buka Unified Admin Hub
                        </Button>
                      )}
                    </div>
                  )}

                  {!capabilities.isGuruBK && !capabilities.isGuruTatib && !capabilities.isProctor && !capabilities.isUnifiedAdmin && (
                    <div className="empty">
                      Akun Anda belum memiliki plotting jabatan tambahan khusus pada periode ini.
                    </div>
                  )}
                </div>
              </Panel>
            )}

            {/* TAB 7: KARYA TULIS & KURASI E-PERPUS */}
            {activeTab === 'karya' && (
              <Panel
                title="Karya Tulis & Kurasi e-Perpustakaan"
                subtitle="Unggah karya tulis guru serta lakukan kurasi karya tulis siswa sebelum diterbitkan ke katalog publik dan Dashboard Kepala Sekolah."
                icon={<BookOpenText size={20} weight="duotone" />}
                action={
                  <Button href={perpusKaryaUrl} variant="primary" size="sm" className="shrink-0">
                    Buka Karya Tulis &amp; Kurasi
                  </Button>
                }
              >
                <div className="alert alert-success space-y-1 flex-col items-start">
                  <p className="list-title">Alur Kurasi Wajib Karya Tulis (Fase 5A)</p>
                  <p className="list-meta">
                    Setiap cerpen, esai, artikel, resensi, atau karya ilmiah siswa berstatus awal <strong>PENDING_CURATION</strong> dan harus diperiksa kelayakannya oleh Guru Pembimbing atau Pustakawan terlebih dahulu sebelum tayang ke Kepala Sekolah.
                  </p>
                </div>
              </Panel>
            )}
          </div>
        </div>
      )}

      {/* Modal Detail Agenda Kalender Pendidikan */}
      {selectedCalendarEvent && (
        <div
          className="modal-overlay"
          onClick={() => setSelectedCalendarEvent(null)}
        >
          <div
            className="modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-head">
              <div className="space-y-1">
                <div className="flex flex-wrap gap-1.5">
                  <Badge category="akademik">
                    {CATEGORY_LABEL_MAP[selectedCalendarEvent.category] || selectedCalendarEvent.category}
                  </Badge>
                  <Badge category="siswa">
                    {AUDIENCE_LABEL_MAP[selectedCalendarEvent.audience] || selectedCalendarEvent.audience}
                  </Badge>
                </div>
                <h3 className="m-0">{selectedCalendarEvent.title}</h3>
              </div>
              <Button
                variant="ghost"
                size="sm"
                className="shrink-0"
                onClick={() => setSelectedCalendarEvent(null)}
              >
                Tutup
              </Button>
            </div>
            <div className="modal-body space-y-2">
              <p className="list-meta">
                Tanggal:{' '}
                <strong>
                  {selectedCalendarEvent.start_date}
                  {selectedCalendarEvent.end_date &&
                  selectedCalendarEvent.end_date !== selectedCalendarEvent.start_date
                    ? ` s.d. ${selectedCalendarEvent.end_date}`
                    : ''}
                </strong>
              </p>
              <p className="list-meta">
                Waktu:{' '}
                <strong>
                  {selectedCalendarEvent.is_all_day
                    ? 'Sepanjang Hari'
                    : `${selectedCalendarEvent.start_time || '07:00'} – ${selectedCalendarEvent.end_time || 'Selesai'} WIB`}
                </strong>
              </p>
              {selectedCalendarEvent.location && (
                <p className="list-meta">
                  Lokasi: <strong>{selectedCalendarEvent.location}</strong>
                </p>
              )}
              {selectedCalendarEvent.is_ekskul_session && (
                <div className="kv-panel space-y-1.5 list-meta">
                  <p className="m-0">
                    Jenis Jadwal:{' '}
                    <strong>
                      {selectedCalendarEvent.is_cancelled
                        ? 'Diliburkan'
                        : selectedCalendarEvent.source_type === 'KHUSUS'
                          ? 'Jadwal Khusus / Tambahan'
                          : 'Rutin Mingguan'}
                    </strong>
                  </p>
                  {selectedCalendarEvent.advisor_name && (
                    <p className="m-0">Pembina: <strong>{selectedCalendarEvent.advisor_name}</strong></p>
                  )}
                  {selectedCalendarEvent.coach_name && (
                    <p className="m-0">
                      Pelatih:{' '}
                      <strong>
                        {selectedCalendarEvent.coach_name}
                        {selectedCalendarEvent.coach_type === 'MANUAL' ? ' (Pelatih Luar)' : ''}
                      </strong>
                    </p>
                  )}
                </div>
              )}
              {selectedCalendarEvent.description && (
                <div className="kv-panel whitespace-pre-wrap">
                  {selectedCalendarEvent.description}
                </div>
              )}
            </div>
            {(capabilities.isUnifiedAdmin || capabilities.isKepalaSekolah) && (
              <div className="modal-foot">
                <Button href="/admin/kalender" variant="primary" size="sm">
                  Kelola di Admin Kalender
                </Button>
              </div>
            )}
          </div>
        </div>
      )}

      <ToastContainer toasts={toasts} onRemove={removeToast} />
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
