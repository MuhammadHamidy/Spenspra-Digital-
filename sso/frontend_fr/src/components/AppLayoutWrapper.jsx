'use client';

import React, { useState, useEffect, useRef, Suspense } from 'react';
import Link from 'next/link';
import Navbar from './Navbar';
import Sidebar from './Sidebar';
import { usePathname, useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/features/auth/presentation/useAuth';
import { getRole, isStudentRole, isUnifiedAdminUser } from '@/lib/access/portalAccess';
import { useAdminAccess } from '@/lib/features/adminAccess/useAdminAccess';
import Image from 'next/image';
import { useInactivityTimeout } from '@/hooks/useInactivityTimeout';
import ConfirmModal from './ConfirmModal';

function getInitials(name) {
  const parts = String(name || 'U').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
}

function CivitasCenterNav({ pathname, homePortalHref, isUnifiedAdmin, mobile = false }) {
  const searchParams = useSearchParams();
  const currentTab = String(searchParams?.get('tab') || '').toLowerCase();

  const items = [
    {
      label: 'Menu Utama',
      href: homePortalHref,
      active: pathname === homePortalHref && currentTab !== 'kalender',
    },
    {
      label: 'Kalender',
      href: `${homePortalHref}?tab=kalender`,
      active: pathname === homePortalHref && currentTab === 'kalender',
    },
    {
      label: 'Konseling BK',
      href: '/konseling',
      active: pathname.startsWith('/konseling'),
    },
    {
      label: 'Profil',
      href: '/profile',
      active: pathname.startsWith('/profile'),
    },
    ...(isUnifiedAdmin
      ? [
          {
            label: 'Admin Hub',
            href: '/admin/hub',
            active: pathname.startsWith('/admin'),
          },
        ]
      : []),
  ];

  return (
    <nav
      aria-label="Navigasi Portal Civitas"
      className={`inline-flex items-center gap-1 rounded-full bg-neutral-100 border border-neutral-300 p-1 ${
        mobile ? 'min-w-max' : ''
      }`}
    >
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition ${
            item.active
              ? 'bg-primary-500 text-neutral-50 shadow-sm'
              : 'text-neutral-700 hover:bg-neutral-50 hover:text-primary-500'
          }`}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}

export default function AppLayoutWrapper({ children }) {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const role = getRole(user);
  const { access } = useAdminAccess(user);
  const isUnifiedAdmin = isUnifiedAdminUser(user, access);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);
  const [isAccountDropdownOpen, setIsAccountDropdownOpen] = useState(false);
  const accountDropdownRef = useRef(null);

  useEffect(() => {
    const handleOutside = (event) => {
      if (accountDropdownRef.current && !accountDropdownRef.current.contains(event.target)) {
        setIsAccountDropdownOpen(false);
      }
    };
    const handleKey = (event) => {
      if (event.key === 'Escape') setIsAccountDropdownOpen(false);
    };
    if (isAccountDropdownOpen) {
      document.addEventListener('mousedown', handleOutside);
      document.addEventListener('keydown', handleKey);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [isAccountDropdownOpen]);

  // Pantau aktivitas & auto-logout setelah 15 menit idle
  useInactivityTimeout(() => {
    logout();
  });

  if (
    pathname === '/login' ||
    (pathname === '/' && !user) ||
    (pathname.startsWith('/konseling') && !user)
  ) {
    return children;
  }

  // Untuk Portal Siswa (/siswa), Portal Guru (/guru), Konseling (/konseling), atau Civitas non-admin:
  // gunakan shell header Civitas yang bersih sesuai DESIGN fix.md
  if (
    !isUnifiedAdmin ||
    pathname.startsWith('/siswa') ||
    pathname.startsWith('/guru') ||
    pathname.startsWith('/konseling')
  ) {
    const isSiswa = isStudentRole(role);
    const homePortalHref = isSiswa ? '/siswa' : '/guru';
    const roleBadge = isSiswa
      ? 'Peserta Didik'
      : role.includes('KEPALA')
      ? 'Kepala Sekolah'
      : role.includes('PROKTOR')
      ? 'Guru Proktor'
      : role === 'GURU_BK'
      ? 'Guru BK'
      : role === 'GURU_TATIB'
      ? 'Tim Tata Tertib'
      : role === 'WALI_KELAS'
      ? 'Wali Kelas'
      : role === 'ADMIN_PERPUS' || role === 'PUSTAKAWAN'
      ? 'Admin Perpustakaan'
      : role === 'ADMIN_RAPOR'
      ? 'Admin e-Rapor'
      : 'Pendidik';

    const displayName = user?.fullName || user?.full_name || user?.username || 'Civitas Sekolah';
    const displayId = user?.nimNip || user?.nip || user?.nisn || 'Terverifikasi';

    return (
      <div className="app-print-shell min-h-screen bg-neutral-100 text-neutral-1000 font-sans flex flex-col print:block print:min-h-0 print:h-auto print:bg-white">
        {/* Header 3-Zona Terpadu Sesuai DESIGN fix.md */}
        <header className="sticky top-0 z-30 bg-neutral-50 border-b border-neutral-300">
          <div className="w-full max-w-6xl mx-auto px-5 sm:px-8 h-[72px] flex items-center justify-between gap-4">
            {/* Kiri: Brand Sekolah & Identitas Portal */}
            <Link href={homePortalHref} className="flex items-center gap-3 min-w-0 shrink-0">
              <div className="h-10 w-10 rounded-md bg-neutral-50 p-1 border border-neutral-300 shadow-sm flex items-center justify-center shrink-0">
                <img
                  src="/image/new_logo_prambon.png"
                  alt="Logo SMPN 1 Prambon"
                  className="h-full w-full object-contain"
                />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm sm:text-base font-bold text-primary-500 leading-tight tracking-tight truncate">
                    SMP NEGERI 1 PRAMBON
                  </span>
                  <span className="hidden lg:inline-block px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-primary-100 text-primary-800 border border-primary-300">
                    {isSiswa ? 'Portal Siswa' : 'Portal Guru'}
                  </span>
                </div>
                <p className="text-xs text-neutral-700 truncate">
                  {isSiswa ? 'Portal Pribadi Peserta Didik' : 'Ruang Kerja Pendidik Terpadu'}
                </p>
              </div>
            </Link>

            {/* Tengah: Pill Navigation Terpusat */}
            <div className="hidden md:flex justify-center">
              <Suspense fallback={null}>
                <CivitasCenterNav
                  pathname={pathname}
                  homePortalHref={homePortalHref}
                  isUnifiedAdmin={isUnifiedAdmin}
                />
              </Suspense>
            </div>

            {/* Kanan: Account Pill Dropdown */}
            <div className="relative shrink-0" ref={accountDropdownRef}>
              <button
                type="button"
                onClick={() => setIsAccountDropdownOpen((prev) => !prev)}
                className="inline-flex items-center gap-2.5 rounded-full border border-neutral-300 bg-neutral-50 hover:border-primary-300 pl-1.5 pr-3 py-1 shadow-sm transition cursor-pointer"
                title="Menu Akun & Sesi"
              >
                <span className="w-8 h-8 rounded-full bg-primary-100 text-primary-700 border border-primary-300 font-bold text-xs flex items-center justify-center shrink-0">
                  {getInitials(displayName)}
                </span>
                <span className="hidden sm:block text-xs font-semibold text-neutral-1000 max-w-[140px] truncate">
                  {displayName}
                </span>
                <svg
                  className={`w-3.5 h-3.5 text-neutral-700 transition-transform ${
                    isAccountDropdownOpen ? 'rotate-180' : ''
                  }`}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                </svg>
              </button>

              {isAccountDropdownOpen && (
                <div className="absolute right-0 top-full mt-2 w-64 rounded-xl bg-neutral-50 border border-neutral-300 shadow-lg py-2 z-50">
                  <div className="px-4 py-3 border-b border-neutral-300 bg-primary-50 space-y-1">
                    <p className="text-xs font-bold text-neutral-1000 truncate">{displayName}</p>
                    <p className="text-[11px] font-mono text-neutral-700 truncate">{displayId}</p>
                    <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-primary-100 text-primary-800 border border-primary-300">
                      {roleBadge}
                    </span>
                  </div>

                  <div className="py-1">
                    <Link
                      href="/profile"
                      onClick={() => setIsAccountDropdownOpen(false)}
                      className="flex items-center justify-between px-4 py-2 text-xs font-semibold text-neutral-1000 hover:bg-primary-50 hover:text-primary-500 transition"
                    >
                      <span>Profil &amp; Keamanan Akun</span>
                      <span className="text-neutral-500">→</span>
                    </Link>
                    <Link
                      href={`${homePortalHref}?tab=kalender`}
                      onClick={() => setIsAccountDropdownOpen(false)}
                      className="flex items-center justify-between px-4 py-2 text-xs font-semibold text-neutral-1000 hover:bg-primary-50 hover:text-primary-500 transition"
                    >
                      <span>Kalender Pendidikan</span>
                      <span className="text-neutral-500">→</span>
                    </Link>
                    {isUnifiedAdmin && (
                      <Link
                        href="/admin/hub"
                        onClick={() => setIsAccountDropdownOpen(false)}
                        className="flex items-center justify-between px-4 py-2 text-xs font-semibold text-primary-500 hover:bg-primary-50 transition"
                      >
                        <span>Unified Admin Hub</span>
                        <span>→</span>
                      </Link>
                    )}
                  </div>

                  <div className="border-t border-neutral-300 pt-1 mt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setIsAccountDropdownOpen(false);
                        setIsLogoutConfirmOpen(true);
                      }}
                      className="w-full flex items-center gap-2 px-4 py-2 text-xs font-semibold text-danger-500 hover:bg-danger-50 transition cursor-pointer text-left"
                    >
                      <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                      </svg>
                      <span>Keluar Sesi</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Mobile Pill Strip */}
          <div className="md:hidden border-t border-neutral-300 bg-neutral-50 px-4 py-2 overflow-x-auto">
            <Suspense fallback={null}>
              <CivitasCenterNav
                pathname={pathname}
                homePortalHref={homePortalHref}
                isUnifiedAdmin={isUnifiedAdmin}
                mobile={true}
              />
            </Suspense>
          </div>
        </header>

        <ConfirmModal
          isOpen={isLogoutConfirmOpen}
          title="Konfirmasi Keluar Sesi"
          message="Keluar dari sesi portal SSO SMPN 1 Prambon? Seluruh sesi aktif pada layanan sekolah akan diakhiri secara aman."
          confirmText="Ya, Keluar Sesi"
          cancelText="Batal"
          isDanger={true}
          onConfirm={logout}
          onCancel={() => setIsLogoutConfirmOpen(false)}
        />

        {/* Konten Utama Terpusat */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-5 sm:px-8 py-6 sm:py-8">
          {children}
        </main>
      </div>
    );
  }

  // Tampilan Unified Admin Hub (Super Admin & Admin Sub-Bagian) memakai Sidebar dan Navbar terpadu
  return (
    <div className="app-print-shell min-h-screen flex bg-neutral-100 text-neutral-1000 font-sans relative print:block print:min-h-0 print:h-auto print:bg-white">
      <Suspense fallback={<aside className="hidden md:block w-64 bg-white border-r border-neutral-300 min-h-screen shrink-0 print:hidden" />}>
        <Sidebar
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
          access={access}
        />
      </Suspense>
      <div className="app-print-col flex-1 flex flex-col min-w-0 min-h-screen print:block print:min-h-0 print:h-auto print:overflow-visible">
        <Navbar onToggleMobileSidebar={() => setMobileSidebarOpen((prev) => !prev)} />
        <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto min-w-0 print:block print:p-0 print:m-0 print:overflow-visible">{children}</main>
      </div>
    </div>
  );
}
