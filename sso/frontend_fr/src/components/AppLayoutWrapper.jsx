'use client';

import React, { useState, useEffect, useRef, Suspense } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { CaretDown, SignOut } from '@phosphor-icons/react';
import { PageBackgroundDecor } from './MotionPrimitives';
import { usePathname, useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/features/auth/presentation/useAuth';
import { getRole, isStudentRole, isUnifiedAdminUser } from '@/lib/access/portalAccess';
import { useAdminAccess } from '@/lib/features/adminAccess/useAdminAccess';
import { useInactivityTimeout } from '@/hooks/useInactivityTimeout';
import OnboardingTour, {
  triggerOpenRoleGuide,
  triggerRestartTour,
} from './OnboardingTour';
import { resolveRoleGuide, resolveTour } from '@/lib/tourGuides';

function SsoTourBridge({ pathname, user, role, disabled = false }) {
  const searchParams = useSearchParams();
  return (
    <OnboardingTour
      appKey="sso"
      pathname={pathname}
      searchParamsString={searchParams ? searchParams.toString() : ''}
      user={user}
      role={role}
      disabled={disabled}
      resolveTour={resolveTour}
      resolveRoleGuide={resolveRoleGuide}
    />
  );
}

const Navbar = dynamic(() => import('./Navbar'), { ssr: false });
const Sidebar = dynamic(() => import('./Sidebar'), { ssr: false });
const ConfirmModal = dynamic(() => import('./ConfirmModal'), { ssr: false });

function getInitials(name) {
  const parts = String(name || 'U').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
}

export default function AppLayoutWrapper({ children }) {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const role = getRole(user);
  const { access } = useAdminAccess(user);
  const isUnifiedAdmin = isUnifiedAdminUser(user, access);
  const isSiswa = isStudentRole(role);
  const isPortalRoute =
    pathname.startsWith('/siswa') ||
    pathname.startsWith('/guru') ||
    pathname.startsWith('/kepsek');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);
  const [isAccountDropdownOpen, setIsAccountDropdownOpen] = useState(false);
  const accountDropdownRef = useRef(null);

  const handleToggleSidebar = () => {
    if (typeof window !== 'undefined' && window.innerWidth >= 768) {
      setDesktopSidebarOpen((prev) => !prev);
    } else {
      setMobileSidebarOpen((prev) => !prev);
    }
  };

  useEffect(() => {
    setMobileSidebarOpen(false);
  }, [pathname]);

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
    (pathname.startsWith('/konseling') && !user) ||
    (pathname.startsWith('/perangkat') && !user)
  ) {
    return children;
  }

  // Portal civitas uses a centered photo-backed shell; other pages keep the compact layout.
  if (
    !isUnifiedAdmin ||
    pathname.startsWith('/siswa') ||
    pathname.startsWith('/guru') ||
    pathname.startsWith('/kepsek') ||
    pathname.startsWith('/konseling') ||
    pathname.startsWith('/perangkat')
  ) {
    const isKepsek = role.includes('KEPALA');
    const homePortalHref = isSiswa ? '/siswa' : isKepsek ? '/kepsek' : '/guru';
    const roleBadge = isSiswa
      ? 'Peserta Didik'
      : role.includes('KEPALA')
      ? 'Kepala Sekolah'
      : role.includes('PROKTOR')
      ? 'Guru Proktor'
      : role === 'GURU_BK'
      ? 'Guru BK'
      : role === 'GURU_TATIB'
      ? 'Tim Ketertiban'
      : role === 'WALI_KELAS'
      ? 'Wali Kelas'
      : 'Pendidik';

    const displayName = user?.fullName || user?.full_name || user?.username || 'Civitas Sekolah';
    const displayId = user?.nimNip || user?.nip || user?.nisn || 'Terverifikasi';
    const isKepsekPage = pathname.startsWith('/kepsek');
    const shellClassName = isKepsekPage ? 'min-h-screen' : 'page-hero-shell min-h-screen';
    const panelClassName = 'app-print-shell flex min-h-screen flex-col print:block print:min-h-0 print:h-auto';

    return (
      <div className={shellClassName} style={isKepsekPage ? { background: '#F6F5FC' } : undefined}>
        {!isKepsekPage && <PageBackgroundDecor />}
        <div className={panelClassName}>
          <header className="shell-header print:hidden">
            <div className="shell-header-inner">
              <Link href={homePortalHref} className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
                <div className="shell-brand-logo">
                  <img
                    src="/image/new_logo_prambon.png"
                    alt="Logo SMPN 1 Prambon"
                    className="h-full w-full object-contain"
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="list-title truncate">
                      SMP Negeri 1 Prambon
                    </span>
                    {isPortalRoute && (
                      <span className="portal-header-badge hidden sm:inline-flex">
                        {isSiswa ? 'Portal Siswa' : 'Portal Guru'}
                      </span>
                    )}
                  </div>
                  <p className="list-meta truncate">
                    {isSiswa ? 'Portal Peserta Didik' : 'Ruang Kerja Pendidik'}
                  </p>
                </div>
              </Link>

              <div className="relative shrink-0" ref={accountDropdownRef}>
                <button
                  type="button"
                  onClick={() => setIsAccountDropdownOpen((prev) => !prev)}
                  className="portal-header-btn"
                  aria-expanded={isAccountDropdownOpen}
                  aria-haspopup="menu"
                  title="Menu Akun & Sesi"
                >
                  <span className="shell-avatar">
                    {getInitials(displayName)}
                  </span>
                  <span className="hidden max-w-36 truncate text-xs font-semibold sm:block">
                    {displayName}
                  </span>
                  <CaretDown
                    size={14}
                    weight="bold"
                    className={`transition-transform ${isAccountDropdownOpen ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                </button>

                {isAccountDropdownOpen && (
                  <div className="shell-dropdown">
                    <div className="shell-dropdown-head">
                      <p className="list-title truncate">{displayName}</p>
                      <p className="list-meta truncate">{displayId}</p>
                      <div>
                        <span className="badge badge-primary">{roleBadge}</span>
                      </div>
                    </div>

                    <div className="py-1">
                      <Link
                        href="/profile"
                        onClick={() => setIsAccountDropdownOpen(false)}
                        className="shell-dropdown-item"
                      >
                        <span>Profil &amp; Keamanan Akun</span>
                      </Link>
                      <button
                        type="button"
                        onClick={() => {
                          setIsAccountDropdownOpen(false);
                          triggerRestartTour();
                        }}
                        className="shell-dropdown-item"
                      >
                        <span>Ulangi Tur Halaman</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsAccountDropdownOpen(false);
                          triggerOpenRoleGuide();
                        }}
                        className="shell-dropdown-item"
                      >
                        <span>Panduan Peran</span>
                      </button>
                      {isUnifiedAdmin && (
                        <Link
                          href="/admin/hub"
                          onClick={() => setIsAccountDropdownOpen(false)}
                          className="shell-dropdown-item"
                        >
                          <span>Unified Admin Hub</span>
                        </Link>
                      )}
                    </div>

                    <div>
                      <button
                        type="button"
                        onClick={() => {
                          setIsAccountDropdownOpen(false);
                          setIsLogoutConfirmOpen(true);
                        }}
                        className="shell-dropdown-item is-danger"
                      >
                        <SignOut size={16} weight="duotone" className="shrink-0" aria-hidden="true" />
                        <span>Keluar Sesi</span>
                      </button>
                    </div>
                  </div>
                )}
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

          <main className="design-page-enter flex-1 w-full min-w-0">
            {children}
          </main>
          <Suspense fallback={null}>
            <SsoTourBridge
              pathname={pathname}
              user={user}
              role={role}
              disabled={pathname === '/login' || pathname.startsWith('/docs')}
            />
          </Suspense>
        </div>
      </div>
    );
  }

  // Satu Admin Sekolah memakai navigasi terpadu untuk seluruh modul administrasi.
  const isEmbeddedModuleRoute = pathname.startsWith('/admin/modul');

  return (
    <div className="app-print-shell min-h-screen flex relative print:block print:min-h-0 print:h-auto">
      <Suspense fallback={<aside className="app-sidebar sidebar-panel hidden md:block w-[260px] min-h-screen shrink-0 print:hidden" />}>
        <Sidebar
          mobileOpen={mobileSidebarOpen}
          desktopOpen={desktopSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
          access={access}
        />
      </Suspense>
      <div
        className={`app-print-col flex-1 flex flex-col min-w-0 min-h-screen print:block print:min-h-0 print:h-auto print:overflow-visible ${
          isEmbeddedModuleRoute ? 'bg-[var(--bg)]' : 'page-hero-shell'
        }`}
      >
        {!isEmbeddedModuleRoute && <PageBackgroundDecor />}
        <Navbar
          onToggleMobileSidebar={handleToggleSidebar}
          isSidebarOpen={desktopSidebarOpen}
        />
        <main
          className={
            isEmbeddedModuleRoute
              ? 'relative z-10 flex-1 min-w-0 p-0 print:block print:p-0 print:m-0 print:overflow-visible'
              : 'app-admin-main design-page-enter relative z-10 flex-1 min-w-0 print:block print:p-0 print:m-0 print:overflow-visible'
          }
        >
          {children}
        </main>
        <Suspense fallback={null}>
          <SsoTourBridge
            pathname={pathname}
            user={user}
            role={role}
            disabled={isEmbeddedModuleRoute || pathname === '/login' || pathname.startsWith('/docs')}
          />
        </Suspense>
      </div>
    </div>
  );
}
