'use client';

import React, { useState, useEffect, useRef, Suspense } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import Navbar from './Navbar';
import Sidebar from './Sidebar';
import ProfileModal from './ProfileModal';
import ConfirmModal from './ConfirmModal';
import { tokenStorage } from '@/lib/common/tokenStorage';
import { normalizeChannel } from '@/lib/features/cbtChannels/channelConfig';
import { useInactivityTimeout } from '@/hooks/useInactivityTimeout';

function resolveSsoBase() {
  if (typeof window !== 'undefined') {
    const host = window.location.hostname || '';
    if (host.includes('spenspra.com')) return 'https://sso.spenspra.com';
    if (host.includes('spenspra.sch.id')) return 'https://sso.spenspra.sch.id';
    if (host.includes('localhost') || host === '127.0.0.1') return 'http://localhost:3000';
  }
  return process.env.NEXT_PUBLIC_SSO_LOGIN_URL
    ? process.env.NEXT_PUBLIC_SSO_LOGIN_URL.replace(/\/login.*$/, '')
    : 'http://sso.localhost';
}

const ISOLATED_CHANNEL_LABELS = {
  UTS: { title: 'UJIAN UTS (ASTS)', badge: 'UTS', tone: 'bg-secondary-50 border-secondary-300 text-secondary-700' },
  UAS: { title: 'UJIAN UAS (ASAS)', badge: 'UAS', tone: 'bg-primary-50 border-primary-300 text-primary-700' },
  TKA: { title: 'UJIAN TKA', badge: 'TKA', tone: 'bg-success-50 border-success-300 text-success-700' },
};

function AppLayoutContent({ children }) {
  useInactivityTimeout();

  const pathname = usePathname() || '';
  const searchParams = useSearchParams();
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [user, setUser] = useState(null);
  const [userLoaded, setUserLoaded] = useState(false);
  const [ssoBase, setSsoBase] = useState('http://sso.localhost');

  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);
  const dropdownRef = useRef(null);

  useEffect(() => {
    setSsoBase(resolveSsoBase());

    const syncUser = () => {
      setUser(tokenStorage.getUser());
      setUserLoaded(true);
    };
    syncUser();

    const handleProfileUpdated = (e) => {
      if (e?.detail) {
        setUser(e.detail);
        setUserLoaded(true);
      } else {
        syncUser();
      }
    };

    window.addEventListener('user-profile-updated', handleProfileUpdated);
    window.addEventListener('storage', syncUser);
    return () => {
      window.removeEventListener('user-profile-updated', handleProfileUpdated);
      window.removeEventListener('storage', syncUser);
    };
  }, []);

  useEffect(() => {
    if (!isDropdownOpen) return undefined;
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsDropdownOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setIsDropdownOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isDropdownOpen]);

  // Mode Ujian Kiosk (/ujian/[id]/run):
  // Sembunyikan header & navigasi secara total selama pengerjaan soal
  const isCBTExamRunning = pathname.includes('/ujian/') && pathname.includes('/run');
  if (isCBTExamRunning) {
    return (
      <div className="min-h-screen w-full bg-neutral-900 flex flex-col font-sans select-none overflow-x-hidden">
        {children}
      </div>
    );
  }

  // Mencegah kedipan sidebar sebelum status user terbaca
  if (!userLoaded) {
    return (
      <div className="min-h-screen bg-neutral-100 text-neutral-1000 font-sans">
        <header className="h-16 bg-neutral-50 border-b border-neutral-300" />
        <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {children}
        </main>
      </div>
    );
  }

  // Admin LMS tetap menggunakan Sidebar + Navbar pada route /admin/*
  if (pathname.startsWith('/admin')) {
    return (
      <div className="min-h-screen flex bg-neutral-100 text-neutral-1000 font-sans relative">
        <Suspense fallback={<aside className="hidden md:block w-64 bg-neutral-50 border-r border-neutral-300 min-h-screen shrink-0" />}>
          <Sidebar
            mobileOpen={mobileSidebarOpen}
            onCloseMobile={() => setMobileSidebarOpen(false)}
          />
        </Suspense>
        <div className="flex-1 flex flex-col min-w-0 min-h-screen">
          <Navbar
            onToggleMobileSidebar={() => setMobileSidebarOpen((prev) => !prev)}
          />
          <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto min-w-0">
            {children}
          </main>
        </div>
      </div>
    );
  }

  const roleStr = String(user?.roleName || user?.role || user?.role_id || '').toUpperCase();
  const isSiswa = roleStr.includes('SISWA') || roleStr.includes('STUDENT');
  const isKepalaSekolah = roleStr.includes('KEPALA');
  const isAdmin = roleStr.includes('ADMIN') || roleStr === 'SUPER_ADMIN';
  const portalBackHref = isSiswa
    ? `${ssoBase}/siswa`
    : !isAdmin && !isKepalaSekolah
    ? `${ssoBase}/guru`
    : `${ssoBase}/`;
  const portalBackLabel = isSiswa ? 'Portal Siswa' : !isAdmin && !isKepalaSekolah ? 'Portal Guru' : 'Menu Utama';

  const displayName = user?.fullName || user?.full_name || (isSiswa ? 'Siswa Belajar' : user?.username || 'Guru Pengampu');
  const displaySub = isSiswa
    ? `Kelas ${user?.className || user?.class_name || '-'}`
    : user?.nimNip || user?.nim_nip || user?.nip || (user?.roleName || user?.role_name || 'Pendidik');
  const initials =
    displayName
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('') || (isSiswa ? 'SW' : 'GR');

  const queryChannel = normalizeChannel(searchParams?.get('channel') || '');
  const isExamRoute =
    pathname.startsWith('/ujian') ||
    pathname.startsWith('/guru/ujian') ||
    pathname.startsWith('/guru/monitoring');
  const isIsolatedExamChannel = isExamRoute && ['UTS', 'UAS', 'TKA'].includes(queryChannel);
  const isolatedMeta = ISOLATED_CHANNEL_LABELS[queryChannel] || null;

  const navItems = isIsolatedExamChannel
    ? isSiswa
      ? [
          {
            label: `Daftar Ujian ${queryChannel}`,
            href: `/ujian?channel=${queryChannel}`,
            active: true,
          },
        ]
      : [
          {
            label: 'Soal & Jadwal',
            href: `/guru/ujian?channel=${queryChannel}`,
            active: pathname.startsWith('/guru/ujian'),
          },
          {
            label: 'Pantau & Nilai',
            href: `/guru/monitoring?channel=${queryChannel}`,
            active: pathname.startsWith('/guru/monitoring'),
          },
        ]
    : isSiswa
    ? [
        { label: 'Beranda', href: '/', active: pathname === '/' },
        { label: 'Materi', href: '/materi', active: pathname.startsWith('/materi') },
        { label: 'Tugas', href: '/tugas', active: pathname.startsWith('/tugas') },
        {
          label: 'Ulangan Harian',
          href: '/ujian?channel=BELAJAR',
          active: pathname.startsWith('/ujian'),
        },
      ]
    : [
        { label: 'Beranda', href: '/', active: pathname === '/' },
        { label: 'Materi', href: '/guru/materi', active: pathname.startsWith('/guru/materi') },
        { label: 'Tugas', href: '/guru/tugas', active: pathname.startsWith('/guru/tugas') },
        {
          label: 'Ulangan Harian',
          href: '/guru/ujian?channel=BELAJAR',
          active: pathname.startsWith('/guru/ujian'),
        },
        {
          label: 'Nilai UH',
          href: '/guru/monitoring?channel=BELAJAR',
          active: pathname.startsWith('/guru/monitoring'),
        },
      ];

  const handleLogout = () => {
    try {
      tokenStorage.clear();
      sessionStorage.clear();
      localStorage.clear();
    } catch (e) {}
    setIsDropdownOpen(false);
    window.location.href = `${ssoBase}/?logout=1`;
  };

  return (
    <div className="min-h-screen flex flex-col bg-neutral-100 text-neutral-1000 font-sans">
      <header className="sticky top-0 z-30 bg-neutral-50 border-b border-neutral-300 shadow-xs">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          {/* Zona 1: Brand / Kanal Terisolasi */}
          <Link
            href={isIsolatedExamChannel ? (isSiswa ? `/ujian?channel=${queryChannel}` : `/guru/ujian?channel=${queryChannel}`) : '/'}
            className="flex items-center gap-3 min-w-0 shrink-0 group"
          >
            <div
              className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 transition ${
                isolatedMeta
                  ? isolatedMeta.tone
                  : 'bg-primary-50 border-primary-300 text-primary-700 group-hover:bg-primary-100'
              }`}
            >
              {isolatedMeta ? (
                <span className="text-[11px] font-bold tracking-tight">{isolatedMeta.badge}</span>
              ) : (
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                </svg>
              )}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-neutral-1000 tracking-tight truncate">
                {isolatedMeta ? isolatedMeta.title : 'SPENSPRA BELAJAR'}
              </p>
              <p className="hidden sm:block text-[11px] text-neutral-700 truncate">
                {isolatedMeta ? 'SMP Negeri 1 Prambon' : 'Materi, Tugas & Ulangan Harian'}
              </p>
            </div>
          </Link>

          {/* Zona 2: Pill Navigasi Fokus (Desktop) */}
          <nav
            aria-label="Navigasi Utama"
            className="hidden md:flex items-center gap-1 rounded-full bg-neutral-100 border border-neutral-300 p-1"
          >
            {navItems.map((item) => (
              <Link
                key={item.href + item.label}
                href={item.href}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition whitespace-nowrap ${
                  item.active
                    ? 'bg-primary-500 text-neutral-50 shadow-xs'
                    : 'text-neutral-700 hover:text-neutral-1000 hover:bg-neutral-50'
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          {/* Zona 3: Kembali & Account Pill Dropdown */}
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={portalBackHref}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-neutral-300 bg-neutral-50 hover:border-primary-300 hover:text-primary-700 text-xs font-semibold text-neutral-800 transition"
            >
              <span>← Kembali</span>
            </a>

            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => setIsDropdownOpen((p) => !p)}
                className="flex items-center gap-2 rounded-full border border-neutral-300 bg-neutral-50 hover:border-primary-300 pl-1.5 pr-3 py-1 transition cursor-pointer"
                aria-expanded={isDropdownOpen}
              >
                <span className="w-8 h-8 rounded-full bg-primary-500 text-neutral-50 text-xs font-bold flex items-center justify-center shrink-0">
                  {initials}
                </span>
                <span className="hidden sm:block text-left min-w-0">
                  <span className="block text-xs font-bold text-neutral-1000 truncate max-w-[140px] leading-tight">
                    {displayName}
                  </span>
                  <span className="block text-[10px] font-medium text-neutral-700 truncate">
                    {displaySub}
                  </span>
                </span>
                <svg
                  className={`w-3.5 h-3.5 text-neutral-700 transition-transform ${
                    isDropdownOpen ? 'rotate-180' : ''
                  }`}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                </svg>
              </button>

              {isDropdownOpen && (
                <div className="absolute right-0 mt-2 w-60 rounded-xl border border-neutral-300 bg-neutral-50 shadow-lg p-1.5 z-50 space-y-1">
                  <div className="px-3 py-2 border-b border-neutral-300">
                    <p className="text-xs font-bold text-neutral-1000 truncate">{displayName}</p>
                    <p className="text-[11px] text-neutral-700 truncate">{displaySub}</p>
                  </div>

                  <a
                    href={portalBackHref}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold text-neutral-800 hover:bg-neutral-100 transition"
                  >
                    <svg className="w-4 h-4 text-primary-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" />
                    </svg>
                    <span>Kembali ke {portalBackLabel}</span>
                  </a>

                  <a
                    href={`${ssoBase}/`}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold text-neutral-800 hover:bg-neutral-100 transition"
                  >
                    <svg className="w-4 h-4 text-secondary-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
                    </svg>
                    <span>Menu Utama Sekolah</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => {
                      setIsDropdownOpen(false);
                      setIsProfileOpen(true);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold text-neutral-800 hover:bg-neutral-100 transition cursor-pointer text-left"
                  >
                    <svg className="w-4 h-4 text-neutral-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                    </svg>
                    <span>Profil Akun</span>
                  </button>

                  <div className="pt-1 border-t border-neutral-300">
                    <button
                      type="button"
                      onClick={() => {
                        setIsDropdownOpen(false);
                        setIsLogoutConfirmOpen(true);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold text-danger-500 hover:bg-danger-50 transition cursor-pointer text-left"
                    >
                      <svg className="w-4 h-4 text-danger-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                      </svg>
                      <span>Keluar Sesi</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Bar Navigasi Mobile */}
        <div className="md:hidden border-t border-neutral-300 bg-neutral-50 px-4 py-2 overflow-x-auto">
          <div className="flex items-center gap-1.5 min-w-max">
            {navItems.map((item) => (
              <Link
                key={item.href + item.label}
                href={item.href}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap ${
                  item.active
                    ? 'bg-primary-500 text-neutral-50'
                    : 'bg-neutral-100 text-neutral-700 border border-neutral-300'
                }`}
              >
                {item.label}
              </Link>
            ))}
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {children}
      </main>

      <ProfileModal
        isOpen={isProfileOpen}
        onClose={() => setIsProfileOpen(false)}
        initialTab="profile"
      />

      <ConfirmModal
        isOpen={isLogoutConfirmOpen}
        title="Konfirmasi Keluar Sesi"
        message="Apakah Anda yakin ingin keluar dari sistem e-Learning? Seluruh sesi aktif di peramban ini akan diakhiri."
        confirmText="Ya, Keluar"
        cancelText="Batal"
        isDanger={true}
        onConfirm={handleLogout}
        onCancel={() => setIsLogoutConfirmOpen(false)}
      />
    </div>
  );
}

export default function AppLayoutWrapper({ children }) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-neutral-100 text-neutral-1000 font-sans">
          <header className="h-16 bg-neutral-50 border-b border-neutral-300" />
          <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
            {children}
          </main>
        </div>
      }
    >
      <AppLayoutContent>{children}</AppLayoutContent>
    </Suspense>
  );
}
