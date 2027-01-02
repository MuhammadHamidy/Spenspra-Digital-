'use client';

import React, { useEffect, useRef, useState } from 'react';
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
    pathname.startsWith('/karya-tulis') ||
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
  const embedRootRef = useRef(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        const inIframe = window.self !== window.top;
        if (inIframe) {
          sessionStorage.setItem('spenspra_embed_mode', '1');
          setIsEmbedded(true);
        } else {
          sessionStorage.removeItem('spenspra_embed_mode');
          setIsEmbedded(false);
        }
      } catch {
        setIsEmbedded(false);
      }
    }
  }, [pathname]);

  useEffect(() => {
    if (!isEmbedded || typeof window === 'undefined') return undefined;
    try {
      window.parent?.postMessage(
        { type: 'SPENSPRA_EMBED_READY', app: 'perpus', path: pathname },
        '*'
      );
    } catch {}

    const prevHtmlOverflow = document.documentElement.style.overflowY;
    const prevBodyOverflow = document.body.style.overflowY;
    document.documentElement.style.overflowY = 'hidden';
    document.body.style.overflowY = 'hidden';
    document.documentElement.dataset.spEmbed = '1';
    document.documentElement.style.setProperty('--sp-embed-top', '0px');
    document.documentElement.style.setProperty('--sp-embed-vh', '760px');

    let rafId = 0;
    const postHeight = () => {
      const el = embedRootRef.current;
      if (!el) return;
      const height = Math.ceil(Math.max(el.scrollHeight, el.getBoundingClientRect().height)) + 24;
      try {
        window.parent?.postMessage(
          { type: 'SPENSPRA_EMBED_HEIGHT', app: 'perpus', height },
          '*'
        );
      } catch {}
    };
    const schedulePost = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(postHeight);
    };

    const resizeObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedulePost) : null;
    if (resizeObserver && embedRootRef.current) {
      resizeObserver.observe(embedRootRef.current);
    }
    const mutationObserver = typeof MutationObserver !== 'undefined' ? new MutationObserver(schedulePost) : null;
    if (mutationObserver && embedRootRef.current) {
      mutationObserver.observe(embedRootRef.current, { childList: true, subtree: true, attributes: true });
    }
    window.addEventListener('resize', schedulePost);
    const t1 = setTimeout(schedulePost, 150);
    const t2 = setTimeout(schedulePost, 500);
    schedulePost();

    const handleEmbedMessage = (event) => {
      if (event.source !== window.parent) return;
      if (event.data?.type === 'SPENSPRA_EMBED_VIEWPORT') {
        const top = Math.max(0, Math.round(Number(event.data.visibleTop) || 0));
        const vh = Math.max(320, Math.round(Number(event.data.visibleHeight) || 760));
        document.documentElement.style.setProperty('--sp-embed-top', `${top}px`);
        document.documentElement.style.setProperty('--sp-embed-vh', `${vh}px`);
        return;
      }
      if (event.data?.type !== 'SPENSPRA_EMBED_NAVIGATE') return;
      const nextPath = String(event.data.path || '');
      if (nextPath.startsWith('/') && !nextPath.startsWith('//')) {
        router.push(nextPath);
      }
    };

    window.addEventListener('message', handleEmbedMessage);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      clearTimeout(t1);
      clearTimeout(t2);
      resizeObserver?.disconnect();
      mutationObserver?.disconnect();
      window.removeEventListener('resize', schedulePost);
      window.removeEventListener('message', handleEmbedMessage);
      document.documentElement.style.overflowY = prevHtmlOverflow;
      document.body.style.overflowY = prevBodyOverflow;
      delete document.documentElement.dataset.spEmbed;
      document.documentElement.style.removeProperty('--sp-embed-top');
      document.documentElement.style.removeProperty('--sp-embed-vh');
    };
  }, [isEmbedded, pathname, router]);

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
      <div ref={embedRootRef} className="w-full bg-[var(--bg)] overflow-x-clip">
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
