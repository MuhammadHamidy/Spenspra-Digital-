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
import {
  VALID_TEACHER_TABS,
  buildTeacherNavTabs,
} from '@/lib/features/teacherPortal/teacherPortalConfig';

function TeacherPortalContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading } = useAuth();
  const { access } = useAdminAccess(user);

  const rawTab = String(searchParams?.get('tab') || 'beranda').toLowerCase();
  const [activeTab, setActiveTab] = useState(VALID_TEACHER_TABS.has(rawTab) ? rawTab : 'beranda');
  const [period, setPeriod] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [notifLoading, setNotifLoading] = useState(false);

  const role = getRole(user);
  const isSiswa = isStudentRole(role);
  const capabilities = getTeacherCapabilities(user, access);
  const navTabs = buildTeacherNavTabs(capabilities);

  useEffect(() => {
    setActiveTab(VALID_TEACHER_TABS.has(rawTab) ? rawTab : 'beranda');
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
  }, [user, isSiswa]);

  const handleSelectTab = (tabKey) => {
    setActiveTab(tabKey);
    router.replace(tabKey === 'beranda' ? '/guru' : `/guru?tab=${tabKey}`, { scroll: false });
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
          <div className="h-8 w-8 animate-spin rounded-full border-3 border-[#4F8FBB] border-t-transparent" />
          <p className="text-xs font-semibold text-[#667085]">Memuat Portal Khusus Guru...</p>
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

  return (
    <div className="space-y-6">
      {/* Header Profil Guru */}
      <section className="rounded-[16px] border border-[#E5E7EB] bg-white p-5 sm:p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#E4F1F8] text-[#183A4B] border border-[#A8CBDD]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#4F8FBB]" />
              <span>Portal Khusus Guru</span>
            </span>
            {capabilities.isProctor && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FFF6D6] text-[#5C4305] border border-[#F9DD82]">
                Proktor UAS/TKA
              </span>
            )}
            {capabilities.isWaliKelas && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#EDEAF5] text-[#30264F] border border-[#B9B0D2]">
                Wali Kelas
              </span>
            )}
            {period?.year && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#F8F9FC] text-[#667085] border border-[#E5E7EB]">
                T.A {period.year} · Semester {period.semester || 'AKTIF'}
              </span>
            )}
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#172033] tracking-tight">
            {displayName}
          </h1>
          <p className="text-xs text-[#667085]">
            NIP/ID: <span className="font-mono font-semibold text-[#172033]">{displayNip}</span> · {activeTabMeta.description}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {capabilities.isKepalaSekolah && (
            <Link
              href="/kepsek"
              className="px-3.5 py-2 rounded-[8px] bg-[#2E7D5B] text-xs font-bold text-white hover:bg-[#236348]"
            >
              Dashboard Eksekutif 5 Pilar →
            </Link>
          )}
          {capabilities.isUnifiedAdmin && (
            <Link
              href="/admin/hub"
              className="px-3.5 py-2 rounded-[8px] border border-[#B9B0D2] bg-[#FAF9FD] text-xs font-bold text-[#4B3B78] hover:bg-[#EDEAF5]"
            >
              Unified Admin Hub →
            </Link>
          )}
          <a
            href={cbtUhUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2 rounded-[8px] bg-[#4B3B78] text-xs font-bold text-white hover:bg-[#3D2E66]"
          >
            Spenspra Belajar ↗
          </a>
        </div>
      </section>

      {/* Mobile Tab Strip */}
      <div className="lg:hidden overflow-x-auto pb-1">
        <div className="inline-flex items-center gap-1.5 bg-white p-1.5 rounded-[12px] border border-[#E5E7EB] min-w-max">
          {navTabs.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => handleSelectTab(tab.key)}
                className={`px-3 py-2 rounded-[8px] text-xs font-bold whitespace-nowrap cursor-pointer transition ${
                  active
                    ? 'bg-[#4B3B78] text-white'
                    : 'text-[#667085] hover:bg-[#F8F9FC] hover:text-[#172033]'
                }`}
              >
                {tab.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Desktop Sidebar Tabs (7 Contextual Tabs) */}
        <aside className="hidden lg:block lg:col-span-3 rounded-[12px] border border-[#E5E7EB] bg-white p-3 shadow-xs space-y-1 sticky top-24">
          <p className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[#98A2B3]">
            Ruang Kerja Guru
          </p>
          {navTabs.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => handleSelectTab(tab.key)}
                className={`w-full text-left px-3 py-2.5 rounded-[8px] text-xs font-semibold transition flex items-center justify-between gap-2 cursor-pointer ${
                  active
                    ? 'bg-[#4B3B78] text-white shadow-xs'
                    : 'text-[#667085] hover:bg-[#FAF9FD] hover:text-[#30264F]'
                }`}
              >
                <span className="truncate">{tab.label}</span>
                {tab.badge && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold shrink-0 ${
                      active ? 'bg-white/20 text-white' : 'bg-[#FFF6D6] text-[#5C4305]'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </aside>

        {/* Tab Body */}
        <div className="lg:col-span-9 space-y-5">
          {/* TAB 1: BERANDA HARI INI */}
          {activeTab === 'beranda' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="rounded-[12px] border border-[#E5E7EB] bg-white p-4 shadow-xs space-y-1">
                  <p className="text-[11px] font-semibold text-[#667085]">Mata Pelajaran Diampu</p>
                  <p className="text-2xl font-bold text-[#172033]">{courseList.length}</p>
                  <p className="text-[11px] text-[#667085] truncate">
                    {courseList.length > 0 ? courseList.join(', ') : 'Sesuai plotting SSO/e-Rapor'}
                  </p>
                </div>
                <div className="rounded-[12px] border border-[#E5E7EB] bg-white p-4 shadow-xs space-y-1">
                  <p className="text-[11px] font-semibold text-[#667085]">Rombel Kelas Ajar</p>
                  <p className="text-2xl font-bold text-[#172033]">{classList.length}</p>
                  <p className="text-[11px] text-[#667085] truncate">
                    {classList.length > 0 ? classList.join(', ') : 'Belum ada kelas ter-plot'}
                  </p>
                </div>
                <div className="rounded-[12px] border border-[#E5E7EB] bg-white p-4 shadow-xs space-y-1">
                  <p className="text-[11px] font-semibold text-[#667085]">Notifikasi Masuk</p>
                  <p className="text-2xl font-bold text-[#4B3B78]">
                    {notifications.filter((n) => !n.is_read).length}
                  </p>
                  <p className="text-[11px] text-[#667085]">Jadwal, tugas piket &amp; info sistem</p>
                </div>
              </div>

              {/* Akses Cepat Lintas Modul */}
              <div className="rounded-[12px] border border-[#E5E7EB] bg-white p-5 shadow-xs space-y-3">
                <h2 className="text-base font-bold text-[#172033]">Pintasan Kerja Harian Guru</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {[
                    { label: 'Folder Perangkat Ajar', desc: 'RPP, RPE, Modul Ajar', action: () => handleSelectTab('perangkat') },
                    { label: 'Presensi & Mode Piket', desc: 'Absensi Mapel / JP', action: () => handleSelectTab('presensi') },
                    { label: 'e-Rapor & Penilaian', desc: 'Input nilai & Walas', action: () => handleSelectTab('rapor') },
                    { label: '4 Kanal CBT & Proktor', desc: 'UH, UTS, UAS, TKA', action: () => handleSelectTab('cbt') },
                  ].map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={item.action}
                      className="text-left rounded-[10px] border border-[#E5E7EB] bg-[#F8F9FC] p-4 hover:border-[#4B3B78] hover:bg-[#FAF9FD] transition cursor-pointer space-y-1"
                    >
                      <p className="text-xs font-bold text-[#172033]">{item.label}</p>
                      <p className="text-[11px] text-[#667085]">{item.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              {/* Panel Notifikasi In-App */}
              <div className="rounded-[12px] border border-[#E5E7EB] bg-white p-5 shadow-xs space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-[#172033]">Notifikasi Terbaru</h2>
                  {notifications.some((n) => !n.is_read) && (
                    <button
                      type="button"
                      onClick={handleMarkAllRead}
                      className="text-xs font-semibold text-[#4B3B78] hover:underline cursor-pointer"
                    >
                      Tandai Semua Dibaca
                    </button>
                  )}
                </div>

                {notifLoading ? (
                  <p className="text-xs text-[#667085]">Memuat notifikasi...</p>
                ) : notifications.length === 0 ? (
                  <p className="text-xs text-[#667085] py-3">
                    Belum ada notifikasi baru untuk akun Anda.
                  </p>
                ) : (
                  <div className="divide-y divide-[#E5E7EB]">
                    {notifications.map((n) => (
                      <div key={n.id} className="py-2.5 flex items-start justify-between gap-3">
                        <div className="space-y-0.5">
                          <p className={`text-xs font-bold ${n.is_read ? 'text-[#667085]' : 'text-[#172033]'}`}>
                            {n.title}
                          </p>
                          <p className="text-[11px] text-[#667085]">{n.body}</p>
                        </div>
                        {!n.is_read && (
                          <span className="w-2 h-2 rounded-full bg-[#4B3B78] shrink-0 mt-1.5" />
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
            <div className="rounded-[12px] border border-[#E5E7EB] bg-white p-6 shadow-xs space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-[#172033]">Folder Perangkat Pembelajaran per Mapel</h2>
                  <p className="text-xs text-[#667085]">
                    RPP, RPE, Modul Ajar, Capaian Pembelajaran (CP), Tujuan Pembelajaran (TP), &amp; AI Generator hemat token.
                  </p>
                </div>
                <a
                  href={buildPortalAppUrl('rapor', '/kurikulum/perangkat', user)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 rounded-[8px] bg-[#4B3B78] text-xs font-bold text-white hover:bg-[#3D2E66] self-start"
                >
                  Buka Perangkat Ajar &amp; AI ↗
                </a>
              </div>

              {courseList.length === 0 ? (
                <div className="rounded-[10px] border border-dashed border-[#E5E7EB] bg-[#F8F9FC] p-8 text-center space-y-2">
                  <p className="text-sm font-bold text-[#172033]">Folder Mapel Mengikuti Plotting Pengajar</p>
                  <p className="text-xs text-[#667085] max-w-md mx-auto">
                    Folder dokumen per mapel akan terisi otomatis berdasarkan mata pelajaran yang Anda ampu di SSO/e-Rapor.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {courseList.map((courseName) => (
                    <div key={courseName} className="rounded-[10px] border border-[#E5E7EB] bg-[#F8F9FC] p-4 space-y-2">
                      <span className="inline-block px-2 py-0.5 rounded-[6px] text-[10px] font-bold bg-[#EDEAF5] text-[#30264F]">
                        Folder Mapel
                      </span>
                      <h3 className="text-sm font-bold text-[#172033]">{courseName}</h3>
                      <p className="text-[11px] text-[#667085]">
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
            <div className="rounded-[12px] border border-[#E5E7EB] bg-white p-6 shadow-xs space-y-5">
              <div>
                <h2 className="text-lg font-bold text-[#172033]">Presensi Mapel/JP &amp; Mode Guru Piket</h2>
                <p className="text-xs text-[#667085]">
                  Buka pertemuan harian sesuai modul pembelajaran serta akses Guru Piket/Pengganti saat bertugas piket.
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-[10px] border border-[#E5E7EB] bg-[#F8F9FC] p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#EDEAF5] text-[#30264F]">
                      Presensi Mapel &amp; Jurnal JP
                    </span>
                    <h3 className="text-sm font-bold text-[#172033]">Buka Pertemuan &amp; Jurnal Mengajar</h3>
                    <p className="text-xs text-[#667085] leading-relaxed">
                      Catat materi CP/TP hari ini, status kehadiran 7 kategori per jam pelajaran (Hadir, Sakit, Izin, Alpha, Terlambat, Bolos, Dispensasi), scan QR siswa, serta sinkronkan usulan S/I/A ke Wali Kelas.
                    </p>
                  </div>
                  <a
                    href={buildPortalAppUrl('rapor', '/presensi/jurnal', user)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center px-4 py-2 rounded-[8px] bg-[#4B3B78] text-xs font-bold text-white hover:bg-[#3D2E66] self-start"
                  >
                    Buka Presensi &amp; Jurnal Piket ↗
                  </a>
                </div>
                <div className="rounded-[10px] border border-[#A8CBDD] bg-[#E4F1F8]/50 p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white text-[#183A4B] border border-[#A8CBDD]">
                      Penjadwalan Mapel &amp; Guru Piket
                    </span>
                    <h3 className="text-sm font-bold text-[#172033]">Jadwal Mengajar &amp; Mode Guru Piket</h3>
                    <p className="text-xs text-[#183A4B]/80 leading-relaxed">
                      Lihat jadwal pelajaran Senin–Sabtu serta daftar penjadwalan Guru Piket harian yang berhak membuka pertemuan sebagai guru pengganti.
                    </p>
                  </div>
                  <a
                    href={buildPortalAppUrl('rapor', '/presensi/jadwal-piket', user)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center px-4 py-2 rounded-[8px] border border-[#4F8FBB] bg-white text-xs font-bold text-[#183A4B] hover:bg-[#E4F1F8] self-start"
                  >
                    Lihat / Kelola Jadwal &amp; Piket ↗
                  </a>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: E-RAPOR & PENILAIAN */}
          {activeTab === 'rapor' && (
            <div className="rounded-[12px] border border-[#E5E7EB] bg-white p-6 shadow-xs space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-[#172033]">e-Rapor &amp; Penilaian Komponen Semester</h2>
                  <p className="text-xs text-[#667085]">
                    Input komponen Tugas, Keaktifan, UH, UTS, UAS, dan tarik nilai CBT dengan patokan bobot dari RPP Anda.
                  </p>
                </div>
                <a
                  href={raporUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 rounded-[8px] bg-[#4B3B78] text-xs font-bold text-white hover:bg-[#3D2E66] shrink-0"
                >
                  Buka Aplikasi e-Rapor ↗
                </a>
              </div>

              {capabilities.isWaliKelas && (
                <div className="rounded-[10px] border border-[#B9B0D2] bg-[#FAF9FD] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-[#30264F]">Tab Wali Kelas Aktif</p>
                    <p className="text-[11px] text-[#667085]">
                      Anda memiliki akses rekap nilai seluruh mapel, buku induk, serta usulan ketidakhadiran S/I/A untuk rombel binaan Anda.
                    </p>
                  </div>
                  <a
                    href={raporUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-bold text-[#4B3B78] hover:underline shrink-0"
                  >
                    Kelola Rombel Walas ↗
                  </a>
                </div>
              )}
            </div>
          )}

          {/* TAB 5: SPENSPRA BELAJAR & 4 KANAL CBT */}
          {activeTab === 'cbt' && (
            <div className="rounded-[12px] border border-[#E5E7EB] bg-white p-6 shadow-xs space-y-5">
              <div>
                <h2 className="text-lg font-bold text-[#172033]">Spenspra Belajar &amp; 4 Kanal Ujian CBT</h2>
                <p className="text-xs text-[#667085]">
                  Kelola pembelajaran dan ujian secara terpisah sesuai kanal. Proktor pada UAS &amp; TKA tetap memiliki akses penuh untuk memantau sesi dan melihat nilai siswa.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {[
                  { title: 'Kelola Materi Kelas', desc: 'Upload modul & video pembelajaran', href: cbtMateriUrl, badge: 'Spenspra Belajar' },
                  { title: 'Bank Tugas & Penilaian', desc: 'Penugasan & koreksi siswa', href: cbtTugasUrl, badge: 'Spenspra Belajar' },
                  { title: 'Ulangan Harian (UH)', desc: 'Kuis & evaluasi per mapel', href: cbtUhUrl, badge: 'Kanal BELAJAR' },
                  { title: 'Jadwal & Bank UTS', desc: 'Asesmen Tengah Semester', href: cbtUtsUrl, badge: 'Kanal UTS' },
                  { title: 'Jadwal & Bank UAS', desc: 'Asesmen Akhir Semester · Proktor', href: cbtUasUrl, badge: 'Kanal UAS · Proktor' },
                  { title: 'Jadwal & Bank TKA', desc: 'Tes Kemampuan Akademik · Proktor', href: cbtTkaUrl, badge: 'Kanal TKA · Proktor' },
                ].map((card) => (
                  <a
                    key={card.title}
                    href={card.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-[10px] border border-[#E5E7EB] bg-[#F8F9FC] p-4 hover:border-[#4B3B78] hover:bg-white transition flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#EDEAF5] text-[#30264F]">
                        {card.badge}
                      </span>
                      <h3 className="text-sm font-bold text-[#172033]">{card.title}</h3>
                      <p className="text-[11px] text-[#667085]">{card.desc}</p>
                    </div>
                    <span className="text-xs font-bold text-[#4B3B78]">Buka ↗</span>
                  </a>
                ))}
              </div>

              <div className="rounded-[10px] border border-[#F9DD82] bg-[#FFF6D6]/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <p className="text-xs font-bold text-[#5C4305]">
                    Panel Proktor UAS &amp; TKA (Pengawasan + Akses Nilai Siswa)
                  </p>
                  <p className="text-[11px] text-[#5C4305]/90">
                    Buka kunci layar, lihat log pelanggaran, koreksi esai, hitung ulang nilai, dan ekspor nilai ujian.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 shrink-0">
                  <a
                    href={cbtMonitorUasUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-[8px] bg-[#4B3B78] text-xs font-bold text-white"
                  >
                    Proktor UAS ↗
                  </a>
                  <a
                    href={cbtMonitorTkaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-[8px] bg-[#2E7D5B] text-xs font-bold text-white"
                  >
                    Proktor TKA ↗
                  </a>
                </div>
              </div>
            </div>
          )}

          {/* TAB 6: RUANG JABATAN KHUSUS (BK / TATIB / PROKTOR / ADMIN) */}
          {activeTab === 'jabatan' && (
            <div className="rounded-[12px] border border-[#E5E7EB] bg-white p-6 shadow-xs space-y-5">
              <div>
                <h2 className="text-lg font-bold text-[#172033]">Ruang Jabatan Khusus</h2>
                <p className="text-xs text-[#667085]">
                  Modul operasional sesuai tugas tambahan yang didelegasikan kepada akun Anda.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-[10px] border border-[#E5E7EB] bg-[#F8F9FC] p-5 flex flex-col justify-between gap-3">
                  <div className="space-y-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#E4F1F8] text-[#183A4B]">
                      Guru BK (Plotting per Rombel)
                    </span>
                    <h3 className="text-sm font-bold text-[#172033]">Konseling BK &amp; Katalog Poin</h3>
                    <p className="text-xs text-[#667085] leading-relaxed">
                      Kelola katalog jenis &amp; bobot poin pelanggaran secara mandiri, tanggapi booking konseling per rombel binaan, serta pisahkan catatan rahasia internal BK dari feedback siswa.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={buildPortalAppUrl('kesiswaan', '/bk/panel', user)}
                      className="px-3.5 py-2 rounded-[8px] bg-[#4B3B78] text-xs font-bold text-white hover:bg-[#3D2E66]"
                    >
                      Panel Konseling BK →
                    </a>
                    <a
                      href={buildPortalAppUrl('kesiswaan', '/tatib?tab=katalog', user)}
                      className="px-3.5 py-2 rounded-[8px] border border-[#B9B0D2] bg-white text-xs font-bold text-[#4B3B78] hover:bg-[#EDEAF5]"
                    >
                      Kelola Katalog Poin →
                    </a>
                  </div>
                </div>

                <div className="rounded-[10px] border border-[#E5E7EB] bg-[#F8F9FC] p-5 flex flex-col justify-between gap-3">
                  <div className="space-y-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#FFF6D6] text-[#5C4305]">
                      Tim Tata Tertib &amp; Prestasi
                    </span>
                    <h3 className="text-sm font-bold text-[#172033]">Input Poin Pelanggaran &amp; Prestasi (Nama/NISN/QR)</h3>
                    <p className="text-xs text-[#667085] leading-relaxed">
                      Catat pelanggaran atau prestasi siswa dengan cepat melalui pencarian NISN atau scan Kartu Barcode QR siswa dan sinkron otomatis ke Portal Siswa serta Wali Kelas.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={buildPortalAppUrl('kesiswaan', '/tatib', user)}
                      className="px-3.5 py-2 rounded-[8px] bg-[#4B3B78] text-xs font-bold text-white hover:bg-[#3D2E66]"
                    >
                      Input Tatib →
                    </a>
                    <a
                      href={buildPortalAppUrl('kesiswaan', '/tatib?tab=prestasi', user)}
                      className="px-3.5 py-2 rounded-[8px] border border-[#B9B0D2] bg-white text-xs font-bold text-[#4B3B78] hover:bg-[#EDEAF5]"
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
                      className="px-4 py-2 rounded-[8px] bg-[#4B3B78] text-xs font-bold text-white"
                    >
                      Buka Live Proctoring &amp; Nilai UAS ↗
                    </a>
                  )}
                  {capabilities.isUnifiedAdmin && (
                    <Link
                      href="/admin/hub"
                      className="px-4 py-2 rounded-[8px] border border-[#4B3B78] text-xs font-bold text-[#4B3B78]"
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
            <div className="rounded-[12px] border border-[#E5E7EB] bg-white p-6 shadow-xs space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-[#172033]">Karya Tulis &amp; Kurasi e-Perpustakaan</h2>
                  <p className="text-xs text-[#667085]">
                    Unggah karya tulis guru serta lakukan kurasi karya tulis siswa sebelum diterbitkan ke katalog publik dan Dashboard Kepala Sekolah.
                  </p>
                </div>
                <a
                  href={buildPortalAppUrl('perpus', '/karya-tulis', user)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 rounded-[8px] bg-[#2E7D5B] text-xs font-bold text-white shrink-0"
                >
                  Buka Karya Tulis &amp; Panel Kurasi ↗
                </a>
              </div>

              <div className="rounded-[10px] border border-[#A9D8BC] bg-[#F7FCF9] p-5 space-y-2">
                <p className="text-xs font-bold text-[#1C5038]">Alur Kurasi Wajib Karya Tulis (Fase 5A)</p>
                <p className="text-xs text-[#1C5038]/90 leading-relaxed">
                  Setiap cerpen, esai, artikel, resensi, atau karya ilmiah siswa berstatus awal <strong>PENDING_CURATION</strong> dan harus diperiksa kelayakannya oleh Guru Pembimbing atau Pustakawan terlebih dahulu sebelum tayang ke Kepala Sekolah.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function TeacherPortalPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-[#667085]">Memuat Portal Khusus Guru...</div>}>
      <TeacherPortalContent />
    </Suspense>
  );
}
