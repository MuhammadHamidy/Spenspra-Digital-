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

const TONE_STYLES = {
  primary: {
    bannerBg: 'bg-primary-100',
    pill: 'bg-primary-100 text-primary-800 group-hover:bg-primary-500 group-hover:text-neutral-50',
  },
  secondary: {
    bannerBg: 'bg-secondary-100',
    pill: 'bg-secondary-100 text-secondary-800 group-hover:bg-secondary-500 group-hover:text-neutral-50',
  },
  accent: {
    bannerBg: 'bg-accent-100',
    pill: 'bg-accent-100 text-accent-1000 group-hover:bg-accent-500 group-hover:text-neutral-1000',
  },
  success: {
    bannerBg: 'bg-success-50 border-b border-success-300',
    pill: 'bg-success-50 text-success-800 border border-success-300 group-hover:bg-success-500 group-hover:text-neutral-50',
  },
  danger: {
    bannerBg: 'bg-danger-50 border-b border-danger-300',
    pill: 'bg-danger-50 text-danger-500 border border-danger-300 group-hover:bg-danger-500 group-hover:text-neutral-50',
  },
};

const portalGateCards = [
  {
    key: 'portal_siswa',
    title: 'Portal Khusus Siswa',
    description:
      'Jadwal pelajaran, kalender pendidikan, kartu barcode QR, rekap nilai lengkap, grafik performa KKM, poin tatib, prestasi, dan resume BK.',
    ctaLabel: 'Masuk Portal Siswa',
    href: '/login?app=portal_siswa',
    tone: 'primary',
  },
  {
    key: 'portal_guru',
    title: 'Portal Khusus Guru',
    description:
      'Ruang kerja pribadi pendidik: kalender pendidikan, perangkat pembelajaran, presensi & jurnal piket, e-Rapor, wali kelas, jabatan, serta kurasi.',
    ctaLabel: 'Masuk Portal Guru',
    href: '/login?app=portal_guru',
    tone: 'secondary',
  },
];

const examGateCards = [
  {
    key: 'uts',
    title: 'Ujian UTS (ASTS)',
    description:
      'Asesmen Sumatif Tengah Semester serentak untuk tingkat VII, VIII, dan IX dengan jadwal terjadwal otomatis.',
    ctaLabel: 'Masuk Ujian UTS',
    href: '/login?app=uts',
    tone: 'secondary',
  },
  {
    key: 'uas',
    title: 'Ujian UAS (ASAS)',
    description:
      'Asesmen Sumatif Akhir Semester terawasi Guru Proktor dengan sistem token sesi dan PIN pengawas.',
    ctaLabel: 'Masuk Ujian UAS',
    href: '/login?app=uas',
    tone: 'primary',
  },
  {
    key: 'tka',
    title: 'Ujian TKA',
    description:
      'Tes Kemampuan Akademik sekolah terawasi Guru Proktor dengan pengawasan langsung dan rekap hasil.',
    ctaLabel: 'Masuk Ujian TKA',
    href: '/login?app=tka',
    tone: 'success',
  },
];

const publicServiceCards = [
  {
    key: 'belajar',
    title: 'Spenspra Belajar',
    description:
      'Pusat pembelajaran harian berisi materi pelajaran, tugas kelas, dan Ulangan Harian (UH).',
    ctaLabel: 'Masuk Belajar',
    href: '/login?app=belajar',
    tone: 'secondary',
  },
  {
    key: 'konseling',
    title: 'Bimbingan Konseling (BK)',
    description:
      'Konsultasi awal bersama Asisten Bot AI BK serta penjadwalan tatap muka dengan Guru BK pembina rombel.',
    ctaLabel: 'Buka Konseling',
    href: '/konseling',
    tone: 'success',
  },
  {
    key: 'perpus',
    title: 'e-Perpustakaan',
    description:
      'Katalog buku fisik dan digital, sirkulasi peminjaman barcode QR, kunjungan, dan repositori karya tulis terkurasi.',
    ctaLabel: 'Masuk Perpustakaan',
    href: '/login?app=perpus',
    tone: 'accent',
  },
];

function ServiceCardIllustration({ type }) {
  switch (type) {
    case 'portal_siswa':
      return (
        <svg viewBox="0 0 120 84" className="w-28 h-20" aria-hidden="true">
          <rect x="24" y="18" width="72" height="50" rx="8" fill="#FFFFFF" stroke="#172033" strokeWidth="2" />
          <rect x="34" y="28" width="20" height="22" rx="4" fill="#B9B0D2" stroke="#172033" strokeWidth="1.75" />
          <circle cx="44" cy="36" r="4" fill="#4B3B78" />
          <path d="M38 47c1.8-3 10.2-3 12 0" stroke="#172033" strokeWidth="1.75" strokeLinecap="round" fill="none" />
          <line x1="62" y1="32" x2="86" y2="32" stroke="#4B3B78" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="62" y1="40" x2="82" y2="40" stroke="#667085" strokeWidth="2" strokeLinecap="round" />
          <line x1="62" y1="48" x2="76" y2="48" stroke="#667085" strokeWidth="2" strokeLinecap="round" />
          <circle cx="92" cy="20" r="10" fill="#F2C94C" stroke="#172033" strokeWidth="1.75" />
          <path d="M88 20l3 3 5-6" stroke="#172033" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </svg>
      );
    case 'portal_guru':
      return (
        <svg viewBox="0 0 120 84" className="w-28 h-20" aria-hidden="true">
          <rect x="20" y="16" width="80" height="52" rx="8" fill="#FFFFFF" stroke="#172033" strokeWidth="2" />
          <rect x="28" y="24" width="64" height="12" rx="3" fill="#A8CBDD" stroke="#172033" strokeWidth="1.5" />
          <circle cx="34" cy="30" r="2" fill="#172033" />
          <circle cx="41" cy="30" r="2" fill="#172033" />
          <rect x="28" y="42" width="26" height="18" rx="4" fill="#4F8FBB" stroke="#172033" strokeWidth="1.5" />
          <line x1="62" y1="45" x2="88" y2="45" stroke="#172033" strokeWidth="2" strokeLinecap="round" />
          <line x1="62" y1="53" x2="82" y2="53" stroke="#4F8FBB" strokeWidth="2" strokeLinecap="round" />
          <circle cx="96" cy="58" r="10" fill="#F2C94C" stroke="#172033" strokeWidth="1.75" />
          <path d="M93 58h6M96 55v6" stroke="#172033" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'uts':
      return (
        <svg viewBox="0 0 120 84" className="w-28 h-20" aria-hidden="true">
          <rect x="24" y="16" width="66" height="52" rx="8" fill="#FFFFFF" stroke="#172033" strokeWidth="2" />
          <rect x="34" y="24" width="46" height="10" rx="3" fill="#A8CBDD" stroke="#172033" strokeWidth="1.5" />
          <circle cx="40" cy="44" r="4" fill="#4F8FBB" />
          <line x1="50" y1="44" x2="78" y2="44" stroke="#172033" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="40" cy="56" r="4" fill="#A8CBDD" stroke="#172033" strokeWidth="1.5" />
          <line x1="50" y1="56" x2="72" y2="56" stroke="#667085" strokeWidth="2" strokeLinecap="round" />
          <circle cx="90" cy="24" r="11" fill="#F2C94C" stroke="#172033" strokeWidth="1.75" />
          <path d="M90 19v5l3.5 2" stroke="#172033" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </svg>
      );
    case 'uas':
      return (
        <svg viewBox="0 0 120 84" className="w-28 h-20" aria-hidden="true">
          <rect x="22" y="16" width="68" height="52" rx="8" fill="#FFFFFF" stroke="#172033" strokeWidth="2" />
          <rect x="32" y="25" width="48" height="10" rx="3" fill="#B9B0D2" stroke="#172033" strokeWidth="1.5" />
          <line x1="32" y1="44" x2="64" y2="44" stroke="#172033" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="32" y1="53" x2="58" y2="53" stroke="#667085" strokeWidth="2" strokeLinecap="round" />
          <path d="M88 30l12 5v10c0 8-5.5 14.5-12 17-6.5-2.5-12-9-12-17V35l12-5z" fill="#4B3B78" stroke="#172033" strokeWidth="1.75" strokeLinejoin="round" />
          <path d="M83 46l3.5 3.5 6.5-7" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </svg>
      );
    case 'tka':
      return (
        <svg viewBox="0 0 120 84" className="w-28 h-20" aria-hidden="true">
          <rect x="22" y="16" width="76" height="52" rx="8" fill="#FFFFFF" stroke="#172033" strokeWidth="2" />
          <rect x="34" y="42" width="10" height="18" rx="2.5" fill="#A9D8BC" stroke="#172033" strokeWidth="1.5" />
          <rect x="50" y="34" width="10" height="26" rx="2.5" fill="#2E7D5B" stroke="#172033" strokeWidth="1.5" />
          <rect x="66" y="26" width="10" height="34" rx="2.5" fill="#4B3B78" stroke="#172033" strokeWidth="1.5" />
          <circle cx="90" cy="24" r="10" fill="#A9D8BC" stroke="#172033" strokeWidth="1.75" />
          <path d="M85.5 24l3 3 6-6" stroke="#172033" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </svg>
      );
    case 'belajar':
    case 'elearning':
      return (
        <svg viewBox="0 0 120 84" className="w-28 h-20" aria-hidden="true">
          <rect x="22" y="18" width="76" height="46" rx="7" fill="#FFFFFF" stroke="#172033" strokeWidth="2" />
          <path d="M16 64h88l-4 6H20l-4-6z" fill="#A8CBDD" stroke="#172033" strokeWidth="1.75" strokeLinejoin="round" />
          <rect x="31" y="26" width="28" height="28" rx="4" fill="#4F8FBB" stroke="#172033" strokeWidth="1.5" />
          <path d="M41 34l10 6-10 6V34z" fill="#FFFFFF" />
          <line x1="66" y1="32" x2="88" y2="32" stroke="#172033" strokeWidth="2" strokeLinecap="round" />
          <line x1="66" y1="40" x2="84" y2="40" stroke="#4F8FBB" strokeWidth="2" strokeLinecap="round" />
          <line x1="66" y1="48" x2="80" y2="48" stroke="#667085" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'konseling':
      return (
        <svg viewBox="0 0 120 84" className="w-28 h-20" aria-hidden="true">
          <rect x="20" y="16" width="54" height="36" rx="10" fill="#FFFFFF" stroke="#172033" strokeWidth="2" />
          <path d="M30 52l-6 10 14-10" fill="#FFFFFF" stroke="#172033" strokeWidth="2" strokeLinejoin="round" />
          <line x1="31" y1="29" x2="62" y2="29" stroke="#2E7D5B" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="31" y1="38" x2="54" y2="38" stroke="#667085" strokeWidth="2" strokeLinecap="round" />
          <circle cx="84" cy="48" r="18" fill="#A9D8BC" stroke="#172033" strokeWidth="2" />
          <circle cx="78" cy="46" r="2.2" fill="#172033" />
          <circle cx="90" cy="46" r="2.2" fill="#172033" />
          <path d="M78 53c2 2.8 10 2.8 12 0" stroke="#172033" strokeWidth="2" strokeLinecap="round" fill="none" />
        </svg>
      );
    case 'rapor':
      return (
        <svg viewBox="0 0 120 84" className="w-28 h-20" aria-hidden="true">
          <rect x="28" y="14" width="56" height="56" rx="7" fill="#FFFFFF" stroke="#172033" strokeWidth="2" />
          <rect x="44" y="10" width="24" height="10" rx="3" fill="#F2C94C" stroke="#172033" strokeWidth="1.75" />
          <rect x="38" y="42" width="8" height="18" rx="2" fill="#4B3B78" />
          <rect x="52" y="34" width="8" height="26" rx="2" fill="#F2C94C" stroke="#172033" strokeWidth="1.25" />
          <rect x="66" y="28" width="8" height="32" rx="2" fill="#2E7D5B" />
          <circle cx="88" cy="54" r="11" fill="#F9DD82" stroke="#172033" strokeWidth="1.75" />
          <path d="M84 54l3 3 5-6" stroke="#172033" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </svg>
      );
    case 'perpus':
      return (
        <svg viewBox="0 0 120 84" className="w-28 h-20" aria-hidden="true">
          <rect x="26" y="20" width="16" height="46" rx="3" fill="#F2C94C" stroke="#172033" strokeWidth="1.75" />
          <rect x="45" y="14" width="18" height="52" rx="3" fill="#FFFFFF" stroke="#172033" strokeWidth="1.75" />
          <rect x="66" y="22" width="18" height="44" rx="3" fill="#A8CBDD" stroke="#172033" strokeWidth="1.75" />
          <line x1="20" y1="68" x2="100" y2="68" stroke="#172033" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="88" cy="30" r="11" fill="#FFFFFF" stroke="#172033" strokeWidth="1.75" />
          <path d="M84 30h8M88 26v8" stroke="#4B3B78" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'presensi':
      return (
        <svg viewBox="0 0 120 84" className="w-28 h-20" aria-hidden="true">
          <rect x="28" y="16" width="48" height="52" rx="7" fill="#FFFFFF" stroke="#172033" strokeWidth="2" />
          <rect x="36" y="24" width="12" height="12" rx="2" fill="#2E7D5B" />
          <rect x="54" y="24" width="12" height="12" rx="2" fill="#A9D8BC" stroke="#172033" strokeWidth="1.25" />
          <rect x="36" y="42" width="12" height="12" rx="2" fill="#A9D8BC" stroke="#172033" strokeWidth="1.25" />
          <rect x="54" y="42" width="12" height="12" rx="2" fill="#172033" />
          <circle cx="84" cy="48" r="13" fill="#A9D8BC" stroke="#172033" strokeWidth="2" />
          <path d="M79 48l3.5 3.5L90 44" stroke="#172033" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </svg>
      );
    case 'erapor_external':
    default:
      return (
        <svg viewBox="0 0 120 84" className="w-28 h-20" aria-hidden="true">
          <rect x="22" y="16" width="76" height="52" rx="8" fill="#FFFFFF" stroke="#172033" strokeWidth="2" />
          <rect x="30" y="24" width="60" height="10" rx="3" fill="#B9B0D2" />
          <line x1="30" y1="43" x2="64" y2="43" stroke="#172033" strokeWidth="2" strokeLinecap="round" />
          <line x1="30" y1="52" x2="54" y2="52" stroke="#667085" strokeWidth="2" strokeLinecap="round" />
          <circle cx="80" cy="50" r="11" fill="#4B3B78" />
          <path d="M76 54l8-8m0 0h-6m6 0v6" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </svg>
      );
  }
}

function CurvedServiceCard({ card }) {
  const tone = TONE_STYLES[card.tone] || TONE_STYLES.primary;
  const linkProps = card.external ? { target: '_blank', rel: 'noopener noreferrer' } : {};

  return (
    <a
      href={card.href}
      {...linkProps}
      className="group rounded-lg border border-neutral-300 bg-neutral-50 shadow-md overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg"
    >
      {/* Top Pastel Illustration Band */}
      <div className={`h-32 sm:h-36 px-6 pb-3 flex items-center justify-center ${tone.bannerBg}`}>
        <div className="transition-transform duration-200 group-hover:scale-105">
          <ServiceCardIllustration type={card.key} />
        </div>
      </div>

      {/* Curved White Overlapping Body */}
      <div className="relative -mt-4 rounded-t-xl bg-neutral-50 px-6 pt-5 pb-6 flex-1 flex flex-col justify-between gap-5">
        <div className="space-y-2">
          <div className="flex items-start justify-between gap-3">
            <h3 className="text-[18px] sm:text-[20px] font-bold leading-[1.35] text-neutral-1000 group-hover:text-primary-500 transition-colors">
              {card.title}
            </h3>
            <span
              className="text-base font-semibold text-neutral-700 group-hover:text-primary-500 shrink-0 leading-none pt-1"
              aria-hidden="true"
            >
              +
            </span>
          </div>
          <p className="min-h-14 text-xs leading-[1.6] text-neutral-700 font-normal">
            {card.description}
          </p>
        </div>

        <div className="flex justify-center pt-1">
          <span
            className={`inline-flex items-center justify-center rounded-full px-5 py-2 text-xs font-semibold transition-colors ${tone.pill}`}
          >
            {card.ctaLabel}
          </span>
        </div>
      </div>
    </a>
  );
}

function PublicApplicationPortal() {
  return (
    <main className="min-h-screen bg-neutral-100 font-sans text-neutral-1000 flex flex-col justify-between">
      {/* Minimalist 3-Zone Top Navbar */}
      <header className="sticky top-0 z-30 bg-neutral-50 border-b border-neutral-300">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 sm:px-8 h-[72px] gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-md bg-neutral-50 p-1 border border-neutral-300 shadow-sm flex items-center justify-center shrink-0">
              <img
                src="/image/new_logo_prambon.png"
                alt="Logo SMPN 1 Prambon"
                className="h-full w-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="text-sm sm:text-base font-bold text-primary-500 leading-tight tracking-tight truncate">
                  SMP NEGERI 1 PRAMBON
                </p>
                <span className="hidden lg:inline-block px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-primary-100 text-primary-800 border border-primary-300">
                  Akreditasi A
                </span>
              </div>
              <p className="text-xs text-neutral-700 truncate">
                Ekosistem Layanan Pendidikan Terpadu
              </p>
            </div>
          </div>

          <nav
            aria-label="Navigasi Portal Utama"
            className="hidden md:inline-flex items-center gap-1 rounded-full bg-neutral-100 border border-neutral-300 p-1"
          >
            <Link
              href="/login?app=portal_siswa"
              className="px-3.5 py-1.5 rounded-full text-xs font-semibold text-neutral-700 hover:bg-neutral-50 hover:text-primary-500 transition"
            >
              Portal Siswa
            </Link>
            <Link
              href="/login?app=portal_guru"
              className="px-3.5 py-1.5 rounded-full text-xs font-semibold text-neutral-700 hover:bg-neutral-50 hover:text-primary-500 transition"
            >
              Portal Guru
            </Link>
            <a
              href="#ujian"
              className="px-3.5 py-1.5 rounded-full text-xs font-semibold text-neutral-700 hover:bg-neutral-50 hover:text-primary-500 transition"
            >
              Ujian CBT
            </a>
            <a
              href="#layanan"
              className="px-3.5 py-1.5 rounded-full text-xs font-semibold text-neutral-700 hover:bg-neutral-50 hover:text-primary-500 transition"
            >
              Layanan
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/login?app=admin"
              className="inline-flex items-center gap-2 rounded-full bg-primary-500 px-5 py-2 text-xs font-semibold text-neutral-50 shadow-sm transition hover:bg-primary-700 active:bg-primary-800"
            >
              <span>Menu Admin</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content Shell */}
      <div className="mx-auto max-w-6xl w-full px-5 sm:px-8 py-10 flex-1 space-y-12">
        {/* Hero Headline */}
        <section className="max-w-3xl space-y-2.5">
          <div className="inline-flex items-center gap-2 rounded-full bg-primary-100 px-3 py-1 text-xs font-semibold text-primary-800 border border-primary-300">
            <span className="w-2 h-2 rounded-full bg-accent-500" />
            <span>Single Sign-On Sekolah • Satu Akun Semua Layanan</span>
          </div>
          <h1 className="text-[28px] sm:text-[32px] font-bold leading-[1.25] text-neutral-1000 tracking-tight">
            Pusat Akses Layanan Pendidikan Sekolah
          </h1>
          <p className="text-xs sm:text-sm leading-relaxed text-neutral-700 font-normal">
            Masuk ke Portal Pribadi Siswa atau Guru untuk aktivitas harian, akses gerbang Ujian UTS, UAS, dan TKA secara langsung, atau jelajahi layanan umum SMP Negeri 1 Prambon.
          </p>
        </section>

        {/* SECTION 1: PORTAL PRIBADI CIVITAS */}
        <section aria-label="Gerbang Portal Siswa dan Guru" className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[20px] sm:text-[24px] font-bold leading-[1.3] text-neutral-1000">
              Portal Pribadi Civitas
            </h2>
            <span className="text-xs font-semibold text-neutral-700">Siswa &amp; Pendidik</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {portalGateCards.map((card) => (
              <CurvedServiceCard key={card.key} card={card} />
            ))}
          </div>
        </section>

        {/* SECTION 2: GERBANG UJIAN SEKOLAH (CBT) */}
        <section id="ujian" aria-label="Gerbang Ujian Sekolah" className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div className="space-y-1">
              <h2 className="text-[20px] sm:text-[24px] font-bold leading-[1.3] text-neutral-1000">
                Gerbang Ujian Sekolah (CBT)
              </h2>
              <p className="text-xs text-neutral-700">
                Pilih kanal ujian sesuai jadwal pelaksanaan UTS, UAS, atau TKA sekolah.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {examGateCards.map((card) => (
              <CurvedServiceCard key={card.key} card={card} />
            ))}
          </div>
        </section>

        {/* SECTION 3: LAYANAN UMUM SEKOLAH */}
        <section id="layanan" aria-label="Layanan Umum Sekolah" className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div className="space-y-1">
              <h2 className="text-[20px] sm:text-[24px] font-bold leading-[1.3] text-neutral-1000">
                Layanan Umum Sekolah
              </h2>
              <p className="text-xs text-neutral-700">
                Akses pembelajaran harian, bimbingan konseling, dan perpustakaan digital sekolah.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {publicServiceCards.map((card) => (
              <CurvedServiceCard key={card.key} card={card} />
            ))}
          </div>
        </section>
      </div>

      {/* Multi-Column Info Footer + Bottom Copyright Bar */}
      <footer className="bg-neutral-50 border-t border-neutral-300 mt-8">
        <div className="mx-auto max-w-6xl px-5 sm:px-8 py-8 grid grid-cols-2 sm:grid-cols-4 gap-6 text-xs">
          <div className="col-span-2 sm:col-span-1 space-y-1.5">
            <p className="font-bold text-neutral-1000">SMP Negeri 1 Prambon</p>
            <p className="text-neutral-700 leading-relaxed">
              Kabupaten Sidoarjo, Jawa Timur
              <br />
              NPSN 20501867
            </p>
          </div>
          <div className="space-y-1.5">
            <p className="font-bold text-neutral-1000">Portal Civitas</p>
            <ul className="space-y-1 text-neutral-700">
              <li>
                <Link href="/login?app=portal_siswa" className="hover:text-primary-500">
                  Portal Khusus Siswa
                </Link>
              </li>
              <li>
                <Link href="/login?app=portal_guru" className="hover:text-primary-500">
                  Portal Khusus Guru
                </Link>
              </li>
              <li>
                <Link href="/login?app=admin" className="hover:text-primary-500">
                  Menu Admin Sekolah
                </Link>
              </li>
            </ul>
          </div>
          <div className="space-y-1.5">
            <p className="font-bold text-neutral-1000">Ujian Sekolah (CBT)</p>
            <ul className="space-y-1 text-neutral-700">
              <li>
                <Link href="/login?app=uts" className="hover:text-primary-500">
                  Ujian UTS (ASTS)
                </Link>
              </li>
              <li>
                <Link href="/login?app=uas" className="hover:text-primary-500">
                  Ujian UAS (ASAS)
                </Link>
              </li>
              <li>
                <Link href="/login?app=tka" className="hover:text-primary-500">
                  Ujian TKA
                </Link>
              </li>
            </ul>
          </div>
          <div className="space-y-1.5">
            <p className="font-bold text-neutral-1000">Layanan Sekolah</p>
            <ul className="space-y-1 text-neutral-700">
              <li>
                <Link href="/login?app=belajar" className="hover:text-primary-500">
                  Spenspra Belajar
                </Link>
              </li>
              <li>
                <Link href="/konseling" className="hover:text-primary-500">
                  Bimbingan Konseling (BK)
                </Link>
              </li>
              <li>
                <Link href="/login?app=perpus" className="hover:text-primary-500">
                  e-Perpustakaan
                </Link>
              </li>
              <li>
                <a
                  href="https://erapor.spenspra.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-primary-500"
                >
                  e-Rapor Kemdikbud ↗
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-neutral-300 bg-neutral-100 py-4 px-5 sm:px-8 text-xs text-neutral-700">
          <div className="mx-auto max-w-6xl flex flex-col sm:flex-row items-center justify-between gap-2">
            <span className="font-semibold text-neutral-1000">Spenspra Digital Ecosystem</span>
            <span>
              Hak Cipta © {new Date().getFullYear()} SMP Negeri 1 Prambon. All rights reserved.
            </span>
          </div>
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
