'use client';

import React, { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Navbar from './Navbar';
import Sidebar from './Sidebar';
import OnboardingTour from './OnboardingTour';
import { PageBackgroundDecor } from './MotionPrimitives';
import { tokenStorage } from '@/lib/common/tokenStorage';
import { resolveRoleGuide, resolveTour } from '@/lib/tourGuides';

export default function AppLayoutWrapper({ children }) {
  const pathname = usePathname();
  const router = useRouter();

  const isLoginPage = pathname === '/login';

  // Rute Portal Siswa & Publik (Desain e-Perpus Spenspra)
  // Halaman-halaman ini memiliki Navbar dan Footer tersendiri, TIDAK menggunakan Sidebar Admin
  const isStudentPortalPage =
    pathname === '/' ||
    pathname.startsWith('/bibliografi') ||
    pathname.startsWith('/bookmark') ||
    pathname.startsWith('/peminjaman') ||
    pathname === '/absensi' ||
    pathname === '/akun' ||
    pathname === '/pinjam' ||
    pathname === '/kiosk' ||
    pathname === '/layanan-mandiri' ||
    pathname === '/perpus' ||
    pathname === '/pembelajaran' ||
    pathname.startsWith('/sso') ||
    pathname.startsWith('/docs') ||
    pathname.startsWith('/tugas-literasi') ||
    pathname.startsWith('/reading-insights') ||
    pathname === '/riwayat-kunjungan';

  const [isAuthChecked, setIsAuthChecked] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isEmbedded, setIsEmbedded] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        const params = new URLSearchParams(window.location.search);
        if (params.get('embed') === '1') {
          sessionStorage.setItem('spenspra_embed_mode', '1');
        }
        setIsEmbedded(
          window.self !== window.top || sessionStorage.getItem('spenspra_embed_mode') === '1'
        );
      } catch {
        setIsEmbedded(false);
      }
    }
  }, [pathname]);

  useEffect(() => {
    setIsSidebarCollapsed(document.cookie.split('; ').includes('perpus_sidebar_collapsed=true'));
    tokenStorage.syncCookies();
    const user = tokenStorage.getUser();

    // Halaman admin pustakawan memerlukan login jika diakses langsung
    if (!user && !isStudentPortalPage && !isLoginPage) {
      setIsAuthenticated(false);
      setIsAuthChecked(true);
      router.replace('/login');
    } else if (user && isLoginPage) {
      setIsAuthenticated(true);
      setIsAuthChecked(true);
      router.replace('/pustakawan');
    } else {
      setIsAuthenticated(Boolean(user));
      setIsAuthChecked(true);
    }
  }, [pathname, isStudentPortalPage, isLoginPage, router]);

  // Loading state saat verifikasi awal
  if (!isAuthChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg)]">
        <div className="text-center space-y-3">
          <span className="spinner text-[var(--primary)]" aria-hidden="true" />
          <p className="list-meta m-0">Memeriksa Akses...</p>
        </div>
      </div>
    );
  }

  // 1. Standalone layout untuk halaman Login
  if (isLoginPage) {
    return (
      <div className="auth-shell min-h-screen flex flex-col w-full">
        <main className="w-full flex-1 flex">{children}</main>
      </div>
    );
  }

  if (isEmbedded && !isLoginPage) {
    const activeUser = tokenStorage.getUser();
    const activeRole = String(activeUser?.peran || activeUser?.roleName || activeUser?.role || '').toUpperCase();
    return (
      <div className="min-h-screen w-full bg-[var(--bg)]">
        <main className="w-full p-4 sm:p-6">{children}</main>
        <OnboardingTour
          appKey="perpus"
          pathname={pathname}
          user={activeUser}
          role={activeRole}
          disabled={pathname.startsWith('/sso') || pathname.startsWith('/kiosk') || pathname.startsWith('/layanan-mandiri')}
          resolveTour={resolveTour}
          resolveRoleGuide={resolveRoleGuide}
        />
      </div>
    );
  }

  // 2. Standalone layout untuk Portal Siswa & Publik
  if (isStudentPortalPage) {
    const activeUser = tokenStorage.getUser();
    const activeRole = String(activeUser?.peran || activeUser?.roleName || activeUser?.role || '').toUpperCase();
    return (
      <div className="portal-shell min-h-screen">
        <main className="portal-content w-full">{children}</main>
        <OnboardingTour
          appKey="perpus"
          pathname={pathname}
          user={activeUser}
          role={activeRole}
          disabled={pathname.startsWith('/sso') || pathname.startsWith('/kiosk') || pathname.startsWith('/layanan-mandiri')}
          resolveTour={resolveTour}
          resolveRoleGuide={resolveRoleGuide}
        />
      </div>
    );
  }

  // 3. Layout Area Administrasi Pustakawan (dengan Sidebar & Navbar Admin)
  const adminUser = tokenStorage.getUser();
  const adminRole = String(adminUser?.peran || adminUser?.roleName || adminUser?.role || 'PUSTAKAWAN').toUpperCase();
  return (
    <div
      className={`admin-shell min-h-screen${isSidebarCollapsed ? ' is-sidebar-collapsed' : ''}`}
    >
      <Sidebar
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        collapsed={isSidebarCollapsed}
        onToggleCollapsed={() => {
          const nextCollapsed = !isSidebarCollapsed;
          setIsSidebarCollapsed(nextCollapsed);
          document.cookie = `perpus_sidebar_collapsed=${nextCollapsed}; path=/; max-age=31536000; samesite=lax`;
        }}
      />
      <div className="admin-workspace page-hero-shell min-w-0">
        <PageBackgroundDecor />
        <Navbar
          mobileSidebarOpen={mobileSidebarOpen}
          onToggleMobileSidebar={() => setMobileSidebarOpen((prev) => !prev)}
        />
        <main className="app-content relative z-10">{children}</main>
      </div>
      <OnboardingTour
        appKey="perpus"
        pathname={pathname}
        user={adminUser}
        role={adminRole}
        resolveTour={resolveTour}
        resolveRoleGuide={resolveRoleGuide}
      />
    </div>
  );
}
