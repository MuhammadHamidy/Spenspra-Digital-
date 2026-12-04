'use client';

import React, { useState, Suspense } from 'react';
import Link from 'next/link';
import Navbar from './Navbar';
import Sidebar from './Sidebar';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/lib/features/auth/presentation/useAuth';
import { getRole, isStudentRole, isUnifiedAdminUser } from '@/lib/access/portalAccess';
import { useAdminAccess } from '@/lib/features/adminAccess/useAdminAccess';
import Image from 'next/image';
import { useInactivityTimeout } from '@/hooks/useInactivityTimeout';
import ConfirmModal from './ConfirmModal';

export default function AppLayoutWrapper({ children }) {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const role = getRole(user);
  const { access } = useAdminAccess(user);
  const isUnifiedAdmin = isUnifiedAdminUser(user, access);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);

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

    return (
      <div className="app-print-shell min-h-screen bg-neutral-100 text-neutral-1000 font-sans flex flex-col print:block print:min-h-0 print:h-auto print:bg-white">
        {/* Header Bersih & Minimalis Khusus Civitas Sesuai Design System */}
        <header className="sticky top-0 z-30 bg-white border-b border-neutral-300 px-4 sm:px-6 lg:px-8 py-3.5 shadow-xs">
          <div className="w-full max-w-7xl mx-auto flex items-center justify-between gap-3">
            <Link href={homePortalHref} className="flex items-center gap-3.5 min-w-0">
              <div className="h-11 w-11 rounded-[10px] bg-white p-1 border border-neutral-300 shadow-xs flex items-center justify-center shrink-0">
                <img
                  src="/image/new_logo_prambon.png"
                  alt="Logo SMPN 1 Prambon"
                  className="h-full w-full object-contain"
                />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="text-sm sm:text-base font-bold text-primary-500 leading-tight tracking-tight truncate">
                    SMP NEGERI 1 PRAMBON
                  </h1>
                  <span className="hidden md:inline-block px-2 py-0.5 rounded-full text-[9px] font-bold bg-primary-100 text-primary-800 border border-primary-300">
                    {isSiswa ? 'PORTAL SISWA' : 'PORTAL GURU'}
                  </span>
                </div>
                <p className="text-[11px] font-medium text-neutral-700 truncate">
                  {isSiswa
                    ? 'Portal Pribadi Peserta Didik Terintegrasi SSO'
                    : 'Ruang Kerja Pendidik & Jabatan Terpadu'}
                </p>
              </div>
            </Link>

            <div className="flex items-center gap-2.5 sm:gap-3.5 shrink-0">
              <nav className="hidden lg:flex items-center gap-1.5 mr-1">
                <Link
                  href={homePortalHref}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition ${
                    pathname === homePortalHref
                      ? 'bg-primary-100 text-primary-800'
                      : 'text-neutral-700 hover:bg-neutral-100 hover:text-neutral-1000'
                  }`}
                >
                  {isSiswa ? 'Portal Siswa' : 'Portal Guru'}
                </Link>
                <Link
                  href="/konseling"
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition ${
                    pathname.startsWith('/konseling')
                      ? 'bg-primary-100 text-primary-800'
                      : 'text-neutral-700 hover:bg-neutral-100 hover:text-neutral-1000'
                  }`}
                >
                  Konseling BK
                </Link>
                <Link
                  href="/profile"
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition ${
                    pathname.startsWith('/profile')
                      ? 'bg-primary-100 text-primary-800'
                      : 'text-neutral-700 hover:bg-neutral-100 hover:text-neutral-1000'
                  }`}
                >
                  Profil
                </Link>
                {isUnifiedAdmin && (
                  <Link
                    href="/admin/hub"
                    className="px-3 py-1.5 rounded-md text-xs font-bold bg-primary-500 text-white hover:bg-primary-700 transition"
                  >
                    Admin Hub
                  </Link>
                )}
              </nav>

              <div className="hidden sm:block text-right">
                <p className="text-xs font-bold text-neutral-1000 leading-tight">
                  {user?.fullName || user?.full_name || user?.username || 'Civitas Sekolah'}
                </p>
                <div className="flex items-center justify-end gap-1.5 mt-0.5">
                  <span className="text-[10px] font-semibold text-primary-800 bg-primary-100 px-1.5 py-0.5 rounded">
                    {roleBadge}
                  </span>
                  <span className="text-[10px] text-neutral-700 font-mono">
                    {user?.nimNip || user?.nip || user?.nisn || 'Terverifikasi'}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsLogoutConfirmOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-danger-300 bg-white text-danger-500 hover:bg-danger-50 text-xs font-semibold transition shadow-xs cursor-pointer"
                title="Keluar dari sesi Single Sign-On"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                </svg>
                <span>Keluar Sesi</span>
              </button>
            </div>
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
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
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
