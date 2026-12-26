'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import Navbar from './Navbar';
import Sidebar from './Sidebar';
import OnboardingTour from './OnboardingTour';
import { PageBackgroundDecor } from './MotionPrimitives';
import { tokenStorage } from '@/lib/common/tokenStorage';
import { useInactivityTimeout } from '@/hooks/useInactivityTimeout';
import { resolveRoleGuide, resolveTour } from '@/lib/tourGuides';

function RaporTourBridge({ pathname, user, role, disabled = false }) {
  const searchParams = useSearchParams();
  return (
    <OnboardingTour
      appKey="rapor"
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

export default function AppLayoutWrapper({ children, initialSidebarCollapsed = false }) {
  useInactivityTimeout();

  const pathname = usePathname() || '/';

  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(initialSidebarCollapsed);
  const [user, setUser] = useState(null);
  const [userLoaded, setUserLoaded] = useState(false);
  const [ssoBase, setSsoBase] = useState('http://sso.localhost');

  useEffect(() => {
    setSsoBase(resolveSsoBase());

    const syncUser = () => {
      setUser(tokenStorage.getUser());
      setUserLoaded(true);
    };
    syncUser();

    const handleProfileUpdated = (event) => {
      if (event?.detail) {
        setUser(event.detail);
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

  const roleStr = String(user?.roleName || user?.role || user?.role_id || '').toUpperCase();
  const isKepalaSekolah = roleStr.includes('KEPALA');
  const isAuthCallback = pathname.startsWith('/sso/callback');

  const toggleSidebar = () => {
    const nextCollapsed = !sidebarCollapsed;
    setSidebarCollapsed(nextCollapsed);
    document.cookie = `spenspra_sidebar_collapsed=${nextCollapsed}; path=/; max-age=31536000; SameSite=Lax`;
  };

  if (isAuthCallback) {
    return <div className="min-h-screen">{children}</div>;
  }

  if (!userLoaded) {
    return (
      <div className="min-h-screen">
        <main className="page">{children}</main>
      </div>
    );
  }

  const portalHref = isKepalaSekolah ? `${ssoBase}/kepsek` : `${ssoBase}/guru`;

  return (
    <div className={`app-shell relative ${sidebarCollapsed ? 'is-collapsed' : ''}`}>
      <Suspense fallback={<aside className="app-sidebar hidden md:block" aria-hidden="true" />}>
        <Sidebar
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
          collapsed={sidebarCollapsed}
          onToggleCollapsed={toggleSidebar}
          portalHref={portalHref}
        />
      </Suspense>
      <div className="app-content page-hero-shell">
        <PageBackgroundDecor />
        <Navbar onToggleMobileSidebar={() => setMobileSidebarOpen((previous) => !previous)} />
        <main className="app-main-content relative z-10">{children}</main>
      </div>
      <Suspense fallback={null}>
        <RaporTourBridge
          pathname={pathname}
          user={user}
          role={roleStr}
          disabled={isAuthCallback}
        />
      </Suspense>
    </div>
  );
}
