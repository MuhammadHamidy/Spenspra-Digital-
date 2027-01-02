'use client';

import React, { useState, useEffect, useRef, Suspense } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  BookOpenText,
  Books,
  CaretDown,
  Compass,
  House,
  List,
  SignOut,
  User,
} from '@phosphor-icons/react';
import { Button } from '@/components/ui';
import Sidebar from './Sidebar';
import ProfileModal from './ProfileModal';
import ConfirmModal from './ConfirmModal';
import OnboardingTour, {
  triggerOpenRoleGuide,
  triggerRestartTour,
} from './OnboardingTour';
import { PageBackgroundDecor } from './MotionPrimitives';
import { tokenStorage } from '@/lib/common/tokenStorage';
import { normalizeChannel } from '@/lib/features/cbtChannels/channelConfig';
import { useInactivityTimeout } from '@/hooks/useInactivityTimeout';
import { resolveRoleGuide, resolveTour } from '@/lib/tourGuides';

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
  BELAJAR: { title: 'ULANGAN HARIAN (UH)', badge: 'UH', bgClass: 'bg-[#5B4BA8] text-white' },
  UTS: { title: 'UJIAN UTS (ASTS)', badge: 'UTS', bgClass: 'bg-[#2563EB] text-white' },
  UAS: { title: 'UJIAN UAS (ASAS)', badge: 'UAS', bgClass: 'bg-[#4A3C8F] text-white' },
  TKA: { title: 'UJIAN TKA', badge: 'TKA', bgClass: 'bg-[#15803D] text-white' },
};

function AppLayoutContent({ children, initialSidebarCollapsed }) {
  useInactivityTimeout();

  const pathname = usePathname() || '';
  const router = useRouter();
  const searchParams = useSearchParams();
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [user, setUser] = useState(null);
  const [userLoaded, setUserLoaded] = useState(false);
  const [ssoBase, setSsoBase] = useState('http://sso.localhost');
  const mobileSidebarTriggerRef = useRef(null);

  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);
  const [isEmbedded, setIsEmbedded] = useState(false);
  const dropdownRef = useRef(null);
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
  }, [pathname, searchParams]);

  useEffect(() => {
    if (!isEmbedded || typeof window === 'undefined') return undefined;
    try {
      window.parent?.postMessage(
        { type: 'SPENSPRA_EMBED_READY', app: 'elearning', path: pathname },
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
          { type: 'SPENSPRA_EMBED_HEIGHT', app: 'elearning', height },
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
      <div className="min-h-screen w-full flex flex-col select-none overflow-x-hidden">
        {children}
      </div>
    );
  }

  // Mencegah kedipan sidebar sebelum status user terbaca
  if (!userLoaded) {
    return (
      <div className="app-shell min-h-screen">
        <div className="app-content-panel">
          <header className="shell-header" />
          <main className="app-content-main app-page-content">{children}</main>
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
  const isIsolatedExamChannel = isExamRoute && ['BELAJAR', 'UTS', 'UAS', 'TKA'].includes(queryChannel);
  const isolatedMeta = ISOLATED_CHANNEL_LABELS[queryChannel] || null;

  const handleLogout = () => {
    try {
      tokenStorage.clear();
      sessionStorage.clear();
      localStorage.clear();
    } catch (e) {}
    setIsDropdownOpen(false);
    window.location.href = `${ssoBase}/?logout=1`;
  };

  const closeMobileSidebar = () => {
    setMobileSidebarOpen(false);
    mobileSidebarTriggerRef.current?.focus();
  };

  if (isEmbedded) {
    return (
      <div ref={embedRootRef} className="w-full bg-[var(--bg)] overflow-x-clip">
        <main className="w-full p-4 sm:p-6">{children}</main>
      </div>
    );
  }

  return (
    <div className="app-shell min-h-screen flex">
      <Suspense fallback={<aside className="app-sidebar sidebar-panel hidden md:block w-64 shrink-0" />}>
        <Sidebar
          initialCollapsed={initialSidebarCollapsed}
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={closeMobileSidebar}
        />
      </Suspense>
      <div className="app-content-panel page-hero-shell flex flex-1 min-w-0 flex-col">
        <PageBackgroundDecor />
        <header className="shell-header print:hidden">
          <div className="shell-header-inner">
            {/* Zona 1: Brand / Kanal Terisolasi */}
            <div className="flex flex-1 items-center gap-2.5 sm:gap-3 min-w-0">
              <Button
                variant="ghost"
                onClick={() => setMobileSidebarOpen(true)}
                ref={mobileSidebarTriggerRef}
                className="btn-icon mobile-only-toggle"
                aria-label="Buka Menu Navigasi"
                aria-expanded={mobileSidebarOpen}
              >
                <List size={20} weight="duotone" aria-hidden="true" />
              </Button>
              <Link
                href={isIsolatedExamChannel ? (isSiswa ? `/ujian?channel=${queryChannel}` : `/guru/ujian?channel=${queryChannel}`) : '/'}
                className="flex flex-1 items-center gap-2.5 sm:gap-3 min-w-0"
              >
                {isolatedMeta ? (
                  <div
                    aria-hidden="true"
                    className={`w-10 h-10 rounded-[12px] inline-flex items-center justify-center shrink-0 font-bold text-xs tracking-wide shadow-sm ${isolatedMeta.bgClass}`}
                  >
                    {isolatedMeta.badge}
                  </div>
                ) : (
                  <div className="shell-brand-logo">
                    <Books size={20} weight="duotone" aria-hidden="true" className="text-primary-600" />
                  </div>
                )}
                <div className="min-w-0 leading-tight">
                  <p className="list-title truncate">
                    {isolatedMeta ? isolatedMeta.title : 'E-LEARNING SPENSPRA'}
                  </p>
                  <p className="hidden sm:block list-meta truncate">
                    {isolatedMeta ? 'SMP Negeri 1 Prambon' : 'Materi Pelajaran & Pengumpulan Tugas'}
                  </p>
                </div>
              </Link>
            </div>

            {/* Zona 2: Account Pill Dropdown (Navigasi tunggal via Sidebar) */}
            <div className="flex items-center gap-2 shrink-0">
              <div className="relative" ref={dropdownRef}>
                <button
                  type="button"
                  onClick={() => setIsDropdownOpen((p) => !p)}
                  className="navbar-trigger"
                  aria-expanded={isDropdownOpen}
                >
                  <span className="shell-avatar">
                    {initials}
                  </span>
                  <span className="hidden sm:block text-left min-w-0">
                    <span className="block list-title truncate max-w-[140px]">
                      {displayName}
                    </span>
                    <span className="block list-meta truncate">
                      {displaySub}
                    </span>
                  </span>
                  <CaretDown
                    size={14}
                    weight="bold"
                    aria-hidden="true"
                    className={`transition-transform ${isDropdownOpen ? 'rotate-180' : ''}`}
                  />
                </button>

                {isDropdownOpen && (
                  <div className="shell-dropdown">
                    <div className="shell-dropdown-head">
                      <p className="list-title truncate">{displayName}</p>
                      <p className="list-meta truncate">{displaySub}</p>
                    </div>

                    <a href={portalBackHref} className="shell-dropdown-item">
                      <ArrowLeft size={16} weight="duotone" aria-hidden="true" className="shrink-0" />
                      <span>Kembali ke {portalBackLabel}</span>
                    </a>

                    <a href={`${ssoBase}/`} className="shell-dropdown-item">
                      <House size={16} weight="duotone" aria-hidden="true" className="shrink-0" />
                      <span>Menu Utama Sekolah</span>
                    </a>

                    <button
                      type="button"
                      onClick={() => {
                        setIsDropdownOpen(false);
                        setIsProfileOpen(true);
                      }}
                      className="shell-dropdown-item"
                    >
                      <User size={16} weight="duotone" aria-hidden="true" className="shrink-0" />
                      <span>Profil Akun</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsDropdownOpen(false);
                        triggerRestartTour();
                      }}
                      className="shell-dropdown-item"
                    >
                      <Compass size={16} weight="duotone" aria-hidden="true" className="shrink-0" />
                      <span>Ulangi Tur Halaman</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsDropdownOpen(false);
                        triggerOpenRoleGuide();
                      }}
                      className="shell-dropdown-item"
                    >
                      <BookOpenText size={16} weight="duotone" aria-hidden="true" className="shrink-0" />
                      <span>Panduan Peran</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsDropdownOpen(false);
                        setIsLogoutConfirmOpen(true);
                      }}
                      className="shell-dropdown-item is-danger"
                    >
                      <SignOut size={16} weight="duotone" aria-hidden="true" className="shrink-0" />
                      <span>Keluar Sesi</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        <main className="app-content-main app-page-content app-page-transition relative z-10 flex-1 min-w-0">
          {children}
        </main>
      </div>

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

      <OnboardingTour
        appKey="elearning"
        pathname={pathname}
        searchParamsString={searchParams ? searchParams.toString() : ''}
        user={user}
        role={String(user?.roleName || user?.role || user?.role_id || '').toUpperCase()}
        disabled={isCBTExamRunning || pathname === '/login' || pathname.startsWith('/sso/callback')}
        resolveTour={resolveTour}
        resolveRoleGuide={resolveRoleGuide}
      />
    </div>
  );
}

export default function AppLayoutWrapper({ children, initialSidebarCollapsed = false }) {
  return (
    <Suspense
      fallback={
        <div className="app-shell min-h-screen">
          <div className="app-content-panel">
            <header className="shell-header" />
            <main className="app-content-main app-page-content">{children}</main>
          </div>
        </div>
      }
    >
      <AppLayoutContent initialSidebarCollapsed={initialSidebarCollapsed}>
        {children}
      </AppLayoutContent>
    </Suspense>
  );
}
