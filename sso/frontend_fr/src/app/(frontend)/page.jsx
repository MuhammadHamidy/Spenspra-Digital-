'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/features/auth/presentation/useAuth';
import {
  getRole,
  isAdminRole,
  isStudentRole,
  isTeacherPortalRole,
  getDefaultLandingPath,
} from '@/lib/access/portalAccess';
import SuperAdminDashboard from '@/components/SuperAdminDashboard';
import { tokenStorage } from '@/lib/common/tokenStorage';

const publicApplications = [
  {
    name: 'Spenspra Belajar',
    badge: '4 Kanal LMS & CBT',
    description: 'Pusat pembelajaran digital terpisah menjadi 4 kanal: Spenspra Belajar (Materi, Tugas, UH), UTS, UAS (Proktor), dan TKA (Proktor).',
    features: ['Spenspra Belajar', 'UTS & UAS Proktor', 'Ujian TKA'],
    key: 'elearning',
    theme: {
      badge: 'bg-primary-100 text-primary-800 border-primary-300',
      iconBg: 'bg-primary-100 text-primary-500 border-primary-300',
      hoverBorder: 'hover:border-primary-500',
    },
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
      </svg>
    ),
  },
  {
    name: 'Bimbingan Konseling (BK)',
    badge: 'Layanan Umum & Bot AI',
    description: 'Ruang konsultasi awal bersama Asisten AI hemat token serta penjadwalan tatap muka resmi dengan Guru BK pembina rombel.',
    features: ['Bot AI Konseling', 'Booking per Rombel', 'Feedback Resmi'],
    key: 'konseling',
    internalHref: '/konseling',
    theme: {
      badge: 'bg-secondary-100 text-secondary-1000 border-secondary-300',
      iconBg: 'bg-secondary-100 text-secondary-500 border-secondary-300',
      hoverBorder: 'hover:border-secondary-500',
    },
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
      </svg>
    ),
  },
  {
    name: 'e-Rapor Spenspra',
    badge: 'Kurikulum Merdeka',
    description: 'Pengelolaan nilai komponen semester, perumusan CP/TP & perangkat ajar, monitoring kemajuan nilai kelas, dan pencetakan rapor resmi.',
    features: ['Buku Induk Walas', 'Penilaian KKM 75', 'Cetak 3-Kolom'],
    key: 'rapor',
    theme: {
      badge: 'bg-primary-100 text-primary-800 border-primary-300',
      iconBg: 'bg-primary-100 text-primary-500 border-primary-300',
      hoverBorder: 'hover:border-primary-500',
    },
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
      </svg>
    ),
  },
  {
    name: 'e-Perpustakaan',
    badge: 'Pustaka & Karya Tulis',
    description: 'Katalog buku fisik dan digital sekolah, sirkulasi peminjaman barcode QR, pencatatan kunjungan, dan repositori karya tulis terkurasi.',
    features: ['Katalog Koleksi', 'Barcode QR', 'Karya Tulis'],
    key: 'perpus',
    theme: {
      badge: 'bg-success-50 text-success-800 border-success-300',
      iconBg: 'bg-success-50 text-success-500 border-success-300',
      hoverBorder: 'hover:border-success-500',
    },
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
      </svg>
    ),
  },
  {
    name: 'Presensi Digital QR',
    badge: 'Kehadiran Terpadu',
    description: 'Pencatatan presensi siswa per jam pelajaran & gerbang sekolah, sinkronisasi ke buku rapor walas, serta laporan kehadiran ke orang tua.',
    features: ['Scan Barcode QR', 'Jurnal Mengajar', 'Mode Guru Piket'],
    key: 'presensi',
    theme: {
      badge: 'bg-accent-100 text-accent-1000 border-accent-300',
      iconBg: 'bg-accent-100 text-accent-1000 border-accent-300',
      hoverBorder: 'hover:border-accent-500',
    },
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
      </svg>
    ),
  },
  {
    name: 'e-Rapor Kemdikbud',
    badge: 'Akses Langsung',
    description: 'Portal resmi e-Rapor SMPN 1 Prambon (erapor.spenspra.com). Dapat diakses langsung tanpa melalui login SSO.',
    features: ['Tanpa Login SSO', 'erapor.spenspra.com', 'Rapor Resmi'],
    key: 'erapor_external',
    directUrl: 'https://erapor.spenspra.com',
    theme: {
      badge: 'bg-success-50 text-success-800 border-success-300',
      iconBg: 'bg-success-50 text-success-500 border-success-300',
      hoverBorder: 'hover:border-success-500',
    },
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
      </svg>
    ),
  },
];

function PublicApplicationPortal() {
  return (
    <main className="min-h-screen bg-neutral-100 font-sans text-neutral-1000 flex flex-col justify-between">
      {/* Top Header */}
      <header className="sticky top-0 z-30 bg-white border-b border-neutral-300">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 sm:px-8 gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="h-11 w-11 rounded-[10px] bg-white p-1 border border-neutral-300 shadow-xs flex items-center justify-center shrink-0">
              <img src="/image/new_logo_prambon.png" alt="Logo SMPN 1 Prambon" className="h-full w-full object-contain" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="text-sm sm:text-base font-bold text-primary-500 leading-tight tracking-tight truncate">
                  SMP NEGERI 1 PRAMBON
                </p>
                <span className="hidden sm:inline-block px-2 py-0.5 rounded-full text-[9px] font-bold bg-primary-100 text-primary-800 border border-primary-300">
                  AKREDITASI A
                </span>
              </div>
              <p className="text-xs text-neutral-700 truncate">
                Portal Single Sign-On &amp; Ekosistem Layanan Sekolah
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/login?app=portal_siswa"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-md border border-primary-300 bg-primary-50 px-3.5 py-2 text-xs font-bold text-primary-500 hover:bg-primary-100 transition"
            >
              <span>Portal Siswa</span>
            </Link>
            <Link
              href="/login?app=admin"
              className="inline-flex items-center gap-2 rounded-md bg-primary-500 px-4 sm:px-5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-primary-700"
            >
              <span>Menu Admin</span>
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M14 5l7 7m0 0l-7 7m7-7H3" />
              </svg>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="mx-auto max-w-7xl w-full px-5 py-8 sm:px-8 sm:py-10 flex-1 space-y-10">
        {/* Hero Headline */}
        <section className="max-w-3xl space-y-2.5">
          <div className="inline-flex items-center gap-2 rounded-full bg-primary-100 px-3 py-1 text-[11px] font-bold text-primary-800 border border-primary-300">
            <span className="w-2 h-2 rounded-full bg-accent-500" />
            <span>Gerbang Terpisah: Zona Umum, Portal Siswa &amp; Portal Guru</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-bold leading-tight text-neutral-1000 tracking-tight">
            Pusat Akses Layanan Pendidikan Sekolah
          </h1>
          <p className="text-xs sm:text-sm leading-relaxed text-neutral-700 font-normal">
            Pilih gerbang portal sesuai peran Anda: Portal Khusus Siswa untuk memantau nilai, barcode, tatib &amp; konseling; Portal Khusus Guru untuk perangkat ajar &amp; pengajaran; atau layanan umum sekolah.
          </p>
        </section>

        {/* SECTION 1: GERBANG PORTAL KHUSUS SISWA & GURU */}
        <section aria-label="Portal Khusus Civitas" className="grid gap-5 md:grid-cols-2">
          {/* Portal Khusus Siswa */}
          <div className="rounded-xl border-2 border-primary-500 bg-white p-6 shadow-sm flex flex-col justify-between gap-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-primary-100 text-primary-800 border border-primary-300">
                  <span className="w-1.5 h-1.5 rounded-full bg-primary-500" />
                  <span>PORTAL KHUSUS SISWA</span>
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-accent-100 text-accent-1000 border border-accent-300">
                  Wajib Login SSO NISN
                </span>
              </div>
              <h2 className="text-xl font-bold text-neutral-1000">
                Portal Pribadi Peserta Didik
              </h2>
              <p className="text-xs sm:text-sm text-neutral-700 leading-relaxed">
                Akses terpusat 7 layanan pribadi siswa setelah login SSO: Jadwal Pelajaran, Kartu Barcode QR, Rekap Nilai Lengkap, Grafik Performa Belajar, Poin Pelanggaran, Prestasi, dan Bimbingan Konseling.
              </p>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {[
                  'Jadwal Pelajaran',
                  'Kartu Barcode Digital',
                  'Rekap Nilai (Tugas–TKA)',
                  'Grafik Performa',
                  'Poin Pelanggaran',
                  'Prestasi',
                  'Feedback BK',
                ].map((tag) => (
                  <span
                    key={tag}
                    className="px-2 py-0.5 rounded-sm text-[10px] font-semibold bg-neutral-100 text-neutral-1000 border border-neutral-300"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>

            <div className="pt-4 border-t border-neutral-300 flex flex-wrap items-center justify-between gap-3">
              <span className="text-[11px] font-medium text-neutral-700">
                Terarah langsung ke <code className="text-primary-500 font-semibold">/siswa</code>
              </span>
              <Link
                href="/login?app=portal_siswa"
                className="inline-flex items-center gap-2 rounded-md bg-primary-500 px-4 py-2.5 text-xs font-bold text-white hover:bg-primary-700 transition shadow-xs"
              >
                <span>Masuk Portal Khusus Siswa</span>
                <span>→</span>
              </Link>
            </div>
          </div>

          {/* Portal Khusus Guru */}
          <div className="rounded-xl border-2 border-secondary-500 bg-white p-6 shadow-sm flex flex-col justify-between gap-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-secondary-100 text-secondary-1000 border border-secondary-300">
                  <span className="w-1.5 h-1.5 rounded-full bg-secondary-500" />
                  <span>PORTAL KHUSUS GURU</span>
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-neutral-100 text-neutral-700 border border-neutral-300">
                  Ruang Kerja Pendidik
                </span>
              </div>
              <h2 className="text-xl font-bold text-neutral-1000">
                Ruang Kerja Terpadu Guru &amp; Jabatan
              </h2>
              <p className="text-xs sm:text-sm text-neutral-700 leading-relaxed">
                Satu meja kerja harian untuk Guru Mapel, Wali Kelas, Guru Piket, Proktor UAS/TKA, Guru BK, dan Tim Tata Tertib sesuai plotting penugasan resmi di SSO.
              </p>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {[
                  'Perangkat Ajar & RPP',
                  'Presensi & Mode Piket',
                  'e-Rapor & Walas',
                  '4 Kanal CBT & Proktor',
                  'Ruang BK / Tatib',
                  'Kurasi Karya Perpus',
                ].map((tag) => (
                  <span
                    key={tag}
                    className="px-2 py-0.5 rounded-sm text-[10px] font-semibold bg-neutral-100 text-neutral-1000 border border-neutral-300"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>

            <div className="pt-4 border-t border-neutral-300 flex flex-wrap items-center justify-between gap-3">
              <span className="text-[11px] font-medium text-neutral-700">
                Terarah langsung ke <code className="text-secondary-500 font-semibold">/guru</code>
              </span>
              <Link
                href="/login?app=portal_guru"
                className="inline-flex items-center gap-2 rounded-md bg-secondary-500 px-4 py-2.5 text-xs font-bold text-white hover:bg-[#3A759E] transition shadow-xs"
              >
                <span>Masuk Portal Khusus Guru</span>
                <span>→</span>
              </Link>
            </div>
          </div>
        </section>

        {/* SECTION 2: ZONA LAYANAN UMUM (GURU, STAF, & SISWA) */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-neutral-1000">
                Zona Layanan Umum &amp; Aplikasi Ekosistem
              </h2>
              <p className="text-xs text-neutral-700">
                Pilih aplikasi spesifik untuk langsung masuk menuju layanan terkait atau akses Konseling Umum &amp; Bot AI.
              </p>
            </div>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-label="Daftar aplikasi zona umum">
            {publicApplications.map((app) => {
              const targetHref = app.directUrl || app.internalHref || `/login?app=${encodeURIComponent(app.key)}`;
              const isExternalDirect = Boolean(app.directUrl);
              return (
                <a
                  key={app.key}
                  href={targetHref}
                  {...(isExternalDirect ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                  className={`group rounded-lg border border-neutral-300 bg-white p-5 shadow-xs transition-all duration-200 flex flex-col justify-between ${app.theme.hoverBorder} hover:shadow-md`}
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className={`w-11 h-11 rounded-[10px] flex items-center justify-center border transition-transform group-hover:scale-105 ${app.theme.iconBg}`}>
                        {app.icon}
                      </div>
                      <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${app.theme.badge}`}>
                        {app.badge}
                      </span>
                    </div>

                    <div>
                      <h3 className="text-base font-bold text-neutral-1000 group-hover:text-primary-500 transition-colors">
                        {app.name}
                      </h3>
                      <p className="mt-1.5 min-h-14 text-xs leading-relaxed text-neutral-700">
                        {app.description}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap pt-1">
                      {app.features.map((f, i) => (
                        <span key={i} className="px-2 py-0.5 rounded-sm text-[10px] font-medium bg-neutral-100 text-neutral-1000 border border-neutral-300">
                          {f}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="mt-5 pt-3.5 border-t border-neutral-300 flex items-center justify-between text-xs font-bold text-primary-500 group-hover:text-primary-800">
                    <span>
                      {isExternalDirect
                        ? 'Buka Langsung'
                        : app.internalHref
                          ? 'Buka Layanan Umum'
                          : 'Masuk Layanan'}
                    </span>
                    <span className="transition-transform group-hover:translate-x-1" aria-hidden="true">
                      {isExternalDirect ? '↗' : '→'}
                    </span>
                  </div>
                </a>
              );
            })}
          </div>
        </section>

        {/* Info Note Banner */}
        <div className="rounded-lg border border-secondary-300 bg-secondary-100 p-4 text-xs text-secondary-1000 flex items-start sm:items-center gap-3">
          <div className="w-6 h-6 rounded-sm bg-white text-secondary-1000 border border-secondary-300 flex items-center justify-center shrink-0 font-bold text-xs">
            i
          </div>
          <p className="leading-relaxed">
            Satu akun untuk semua layanan. Peserta Didik masuk lewat <strong>Portal Khusus Siswa</strong> untuk melihat nilai, kartu barcode, dan konseling; Pendidik masuk lewat <strong>Portal Khusus Guru</strong> untuk ruang kerja mengajar harian.
          </p>
        </div>
      </div>

      {/* Footer */}
      <footer className="border-t border-neutral-300 bg-white py-5 px-5 sm:px-8 text-xs text-neutral-700">
        <div className="mx-auto max-w-7xl flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-neutral-1000">SMP Negeri 1 Prambon</span>
            <span>•</span>
            <span>Kabupaten Sidoarjo</span>
            <span>•</span>
            <span>NPSN 20501867</span>
          </div>
          <p className="text-[11px] text-neutral-700">
            Hak Cipta © {new Date().getFullYear()} Spenspra Digital Ecosystem. All rights reserved.
          </p>
        </div>
      </footer>
    </main>
  );
}

export default function MainPage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const role = getRole(user);
  const isSuperAdmin = role === 'SUPER_ADMIN';

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.search.includes('logout=1')) {
      try {
        tokenStorage.clear();
        sessionStorage.clear();
        localStorage.removeItem('perpusdig_auth_token');
        localStorage.removeItem('perpusdig_auth_user');
        localStorage.removeItem('spenspra_session_active');
        localStorage.removeItem('spenspra_last_activity');
        localStorage.removeItem('sso_auth_token');
        localStorage.removeItem('sso_auth_user');
        localStorage.removeItem('elearning_auth_token');
        localStorage.removeItem('elearning_auth_user');
        window.history.replaceState({}, '', '/');
      } catch (e) {}
      return;
    }
    if (loading || !user) return;

    if (isSuperAdmin) {
      router.replace('/superadmin');
      return;
    }
    if (isAdminRole(role)) {
      router.replace('/admin/hub');
      return;
    }
    if (isStudentRole(role)) {
      router.replace('/siswa');
      return;
    }
    if (isTeacherPortalRole(role)) {
      router.replace('/guru');
      return;
    }
    const target = getDefaultLandingPath(user);
    if (target && target !== '/') {
      router.replace(target);
    }
  }, [user, loading, isSuperAdmin, role, router]);

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center bg-neutral-100">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-3 border-primary-500 border-t-transparent" />
          <p className="text-xs font-semibold text-neutral-700">Memuat portal SMPN 1 Prambon...</p>
        </div>
      </div>
    );
  }

  if (isSuperAdmin) {
    return <SuperAdminDashboard />;
  }

  return <PublicApplicationPortal />;
}
