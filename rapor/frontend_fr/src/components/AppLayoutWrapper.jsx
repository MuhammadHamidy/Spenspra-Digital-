'use client';

import React, { useEffect, useRef, useState, Suspense } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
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
  const router = useRouter();

  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(initialSidebarCollapsed);
  const [user, setUser] = useState(null);
  const [userLoaded, setUserLoaded] = useState(false);
  const [ssoBase, setSsoBase] = useState('http://sso.localhost');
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
        { type: 'SPENSPRA_EMBED_READY', app: 'rapor', path: pathname },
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
          { type: 'SPENSPRA_EMBED_HEIGHT', app: 'rapor', height },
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
      <div className={isEmbedded ? 'w-full' : 'min-h-screen'}>
        <main className="page">{children}</main>
      </div>
    );
  }

  if (isEmbedded && !isAuthCallback) {
    return (
      <div ref={embedRootRef} className="w-full bg-[var(--bg)] overflow-x-clip">
        <main className="w-full p-4 sm:p-6">{children}</main>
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
