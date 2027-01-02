'use client';

import React, { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { CaretDown, CaretLeft, Compass, House, SignOut } from '@phosphor-icons/react';
import ConfirmModal from '@/components/ConfirmModal';
import OnboardingTour, {
  triggerOpenRoleGuide,
  triggerRestartTour,
} from '@/components/OnboardingTour';
import { PageBackgroundDecor } from '@/components/MotionPrimitives';
import { Badge, Button } from '@/components/ui';
import { kesiswaanApi } from '@/lib/kesiswaanApi';
import { resolveRoleGuide, resolveTour } from '@/lib/tourGuides';

function KesiswaanTourBridge({ pathname, user, role, disabled = false }) {
  const searchParams = useSearchParams();
  return (
    <OnboardingTour
      appKey="kesiswaan"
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
import {
  buildSsoLoginUrl,
  computeDefaultAcademicPeriod,
  getSsoPortalBaseUrl,
  getUserRole,
  isPrincipalRole,
  isStudentRole,
  tokenStorage,
} from '@/lib/tokenStorage';

export function useKesiswaanAuth() {
  const [user, setUser] = useState(null);
  const [period, setPeriod] = useState(() => computeDefaultAcademicPeriod());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const cachedUser = tokenStorage.getUser();
    const p = tokenStorage.getActivePeriod();
    setUser(cachedUser);
    setPeriod(p);

    kesiswaanApi
      .getCurrentSession()
      .then((res) => {
        if (!active) return;
        if (res?.success && res.data?.user) {
          const merged = { ...(cachedUser || {}), ...res.data.user };
          tokenStorage.setSession({ user: merged });
          setUser(merged);
        } else if (
          res?.error?.code === 'HTTP_401' ||
          res?.error?.code === 'UNAUTHORIZED' ||
          res?.error?.code === 'TOKEN_REVOKED'
        ) {
          tokenStorage.clear();
          setUser(null);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });

    kesiswaanApi
      .getAcademicPeriod()
      .then((live) => {
        if (active && live?.year) {
          setPeriod({ academicYear: live.year, semester: live.semester || 'GANJIL' });
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  const logout = async () => {
    await kesiswaanApi.logoutSession().catch(() => {});
    tokenStorage.clear();
    setUser(null);
    const ssoBase = getSsoPortalBaseUrl();
    if (typeof window !== 'undefined') {
      window.location.href = `${ssoBase}/?logout=1`;
    }
  };

  return { user, role: getUserRole(user), period, loading, logout };
}

function getInitials(name) {
  const parts = String(name || 'U').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
}

function getBreadcrumb(pathname) {
  if (!pathname || pathname === '/') {
    return { section: 'Kesiswaan', sub: 'Beranda Layanan' };
  }
  if (pathname.startsWith('/pelanggaran')) {
    return { section: 'Kesiswaan', sub: 'Catat Poin Pelanggaran' };
  }
  if (pathname.startsWith('/sikap')) {
    return { section: 'Kesiswaan', sub: 'Jurnal Penilaian Sikap' };
  }
  if (pathname.startsWith('/kebiasaan')) {
    return { section: 'Kesiswaan', sub: 'Jurnal 7 Kebiasaan' };
  }
  if (pathname.startsWith('/ekskul')) {
    return { section: 'Kesiswaan', sub: 'Ekstrakurikuler' };
  }
  if (pathname.startsWith('/ketertiban')) {
    return { section: 'Kesiswaan', sub: 'Ketertiban & Poin Pelanggaran' };
  }
  if (pathname.startsWith('/prestasi')) {
    return { section: 'Kesiswaan', sub: 'Prestasi Siswa' };
  }
  if (pathname.startsWith('/bk/konseling')) {
    return { section: 'Bimbingan Konseling', sub: 'Ruang Konseling' };
  }
  if (pathname.startsWith('/bk/panel')) {
    return { section: 'Bimbingan Konseling', sub: 'Panel Guru BK' };
  }
  if (pathname.startsWith('/kurikulum/perangkat')) {
    return { section: 'Kurikulum', sub: 'Perangkat Pembelajaran' };
  }
  if (pathname.startsWith('/kurikulum/monitoring')) {
    return { section: 'Kurikulum', sub: 'Monitoring Perangkat' };
  }
  if (pathname.startsWith('/presensi/jurnal')) {
    return { section: 'Presensi', sub: 'Jurnal Mengajar JP' };
  }
  if (pathname.startsWith('/presensi/jadwal-piket')) {
    return { section: 'Presensi', sub: 'Jadwal & Guru Piket' };
  }
  if (pathname.startsWith('/presensi/wa-ortu')) {
    return { section: 'Presensi', sub: 'Rekap WA Orang Tua' };
  }
  if (pathname.startsWith('/attendance/session')) {
    return { section: 'Presensi', sub: 'Sesi Pemindai QR' };
  }
  if (pathname.startsWith('/attendance/monitoring')) {
    return { section: 'Presensi', sub: 'Monitoring QR' };
  }
  if (pathname.startsWith('/attendance')) {
    return { section: 'Presensi', sub: 'Presensi QR Kelas' };
  }
  return { section: 'Kesiswaan', sub: 'Layanan Sekolah' };
}

function formatRoleLabel(role) {
  const r = String(role || '').toUpperCase();
  if (!r) return 'Pengguna';
  if (r === 'SISWA' || r === 'STUDENT' || r === 'MURID') return 'Peserta Didik';
  if (r.includes('KEPALA')) return 'Kepala Sekolah';
  if (r === 'SUPER_ADMIN') return 'Super Admin';
  if (r === 'ADMIN') return 'Admin Sekolah';
  if (r === 'GURU_BK' || r === 'BK' || r === 'KONSELOR') return 'Guru BK';
  if (r === 'WAKA_KURIKULUM') return 'Waka Kurikulum';
  if (r === 'WAKA_KESISWAAN') return 'Waka Kesiswaan';
  if (r === 'WALI_KELAS') return 'Wali Kelas';
  if (r === 'GURU') return 'Pendidik';
  return r.replace(/_/g, ' ');
}

export default function AppShell({ children, hideBackgroundDecor = false }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, role, period, loading, logout } = useKesiswaanAuth();
  const isSiswa = isStudentRole(role);
  const isKepsek = isPrincipalRole(role);
  const isAdmin = role === 'ADMIN' || role === 'SUPER_ADMIN';

  const [isAccountOpen, setIsAccountOpen] = useState(false);
  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);
  const [isEmbedded, setIsEmbedded] = useState(false);
  const dropdownRef = useRef(null);
  const embedRootRef = useRef(null);

  useEffect(() => {
    setIsAccountOpen(false);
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
        { type: 'SPENSPRA_EMBED_READY', app: 'kesiswaan', path: pathname },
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
      const height =
        Math.ceil(
          Math.max(el.scrollHeight, el.getBoundingClientRect().height, document.body.scrollHeight || 0)
        ) + 24;
      try {
        window.parent?.postMessage(
          { type: 'SPENSPRA_EMBED_HEIGHT', app: 'kesiswaan', height },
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
      resizeObserver.observe(document.body);
    }
    const mutationObserver = typeof MutationObserver !== 'undefined' ? new MutationObserver(schedulePost) : null;
    if (mutationObserver && embedRootRef.current) {
      mutationObserver.observe(embedRootRef.current, { childList: true, subtree: true, attributes: true });
    }
    window.addEventListener('resize', schedulePost);
    const t1 = setTimeout(schedulePost, 150);
    const t2 = setTimeout(schedulePost, 500);
    const t3 = setTimeout(schedulePost, 1200);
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
      clearTimeout(t3);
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
    if (!isAccountOpen) return undefined;
    const handleOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsAccountOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setIsAccountOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [isAccountOpen]);

  const ssoBase = getSsoPortalBaseUrl();
  const ssoHomeUrl = isSiswa
    ? `${ssoBase}/siswa`
    : isKepsek
      ? `${ssoBase}/kepsek`
      : isAdmin
        ? `${ssoBase}/superadmin`
        : user
          ? `${ssoBase}/guru`
          : `${ssoBase}/`;

  const ssoHomeLabel = isSiswa
    ? 'Portal Siswa'
    : isKepsek
      ? 'Dashboard Kepsek'
      : isAdmin
        ? 'Panel Admin'
        : user
          ? 'Portal Guru'
          : 'Portal SSO';

  const breadcrumb = getBreadcrumb(pathname);
  const displayName = user?.name || user?.full_name || user?.fullName || user?.username || 'Pengguna';
  const displayId = user?.nip || user?.nimNip || user?.nisn || user?.username || '-';
  const defaultPeriod = computeDefaultAcademicPeriod();
  const periodYear = period?.year || period?.academicYear || defaultPeriod.academicYear;
  const periodSem = String(period?.semester || defaultPeriod.semester).toUpperCase();
  const periodSemLabel = periodSem === 'GENAP' ? 'Genap' : 'Ganjil';

  if (isEmbedded) {
    return (
      <div ref={embedRootRef} className="w-full bg-[var(--bg)] overflow-x-clip">
        <main className="app-main w-full">{children}</main>
        <Suspense fallback={null}>
          <KesiswaanTourBridge
            pathname={pathname}
            user={user}
            role={role}
            disabled={pathname.startsWith('/sso/callback')}
          />
        </Suspense>
      </div>
    );
  }

  return (
    <div
      className={hideBackgroundDecor ? 'app-frame' : 'app-frame page-hero-shell'}
      style={hideBackgroundDecor ? { background: '#F3F2FC' } : undefined}
    >
      {!hideBackgroundDecor && <PageBackgroundDecor />}
      <div className="app-content relative z-10">
        <header className="shell-header print:hidden">
          <div className="shell-header-inner">
            {/* Left: Single Contextual Back + Logo + Dynamic Breadcrumb */}
            <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
              <Button
                href={ssoHomeUrl}
                variant="secondary"
                size="sm"
                className="shrink-0"
                title={`Kembali ke ${ssoHomeLabel}`}
                startIcon={<CaretLeft size={14} weight="bold" aria-hidden="true" />}
              >
                <span className="hidden sm:inline">{ssoHomeLabel}</span>
                <span className="sm:hidden">Portal</span>
              </Button>

              <span className="shell-divider hidden sm:block" aria-hidden="true" />

              <Link href="/" className="flex min-w-0 flex-1 items-center gap-2.5">
                <span className="shell-brand-logo">
                  <img
                    src="/image/new_logo_prambon.png"
                    alt="Logo SMP Negeri 1 Prambon"
                    className="h-full w-full object-contain"
                  />
                </span>
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="hidden sm:inline list-meta shrink-0">
                    {breadcrumb.section}
                  </span>
                  <span className="hidden sm:inline list-meta" aria-hidden="true">/</span>
                  <span className="list-title truncate max-w-[115px] sm:max-w-xs">
                    {breadcrumb.sub}
                  </span>
                </div>
              </Link>
            </div>

            {/* Right: Active Period Pill + Account Pill Dropdown */}
            <div className="flex shrink-0 items-center gap-2.5">
              <Badge tone="primary" className="hidden md:inline-flex">
                T.A {periodYear} · {periodSemLabel}
              </Badge>

              {!loading && user ? (
                <div className="relative" ref={dropdownRef}>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setIsAccountOpen((prev) => !prev)}
                    aria-expanded={isAccountOpen}
                    aria-haspopup="menu"
                    title="Menu Akun & Navigasi"
                    endIcon={
                      <CaretDown
                        size={14}
                        weight="bold"
                        className={`transition-transform duration-150 ${
                          isAccountOpen ? 'rotate-180' : ''
                        }`}
                        aria-hidden="true"
                      />
                    }
                  >
                    <span className="inline-flex items-center gap-2">
                      <span className="shell-avatar">
                        {getInitials(displayName)}
                      </span>
                      <span className="hidden max-w-36 truncate sm:block">
                        {displayName}
                      </span>
                    </span>
                  </Button>

                  {isAccountOpen && (
                    <div role="menu" className="shell-dropdown">
                      <div className="shell-dropdown-head">
                        <p className="list-title truncate">{displayName}</p>
                        <p className="list-meta truncate">{displayId}</p>
                        <Badge tone="primary" className="self-start">
                          {formatRoleLabel(role)}
                        </Badge>
                      </div>

                      <div>
                        {pathname !== '/' && !isSiswa && (
                          <Link
                            href="/"
                            onClick={() => setIsAccountOpen(false)}
                            className="shell-dropdown-item"
                          >
                            <House size={16} weight="duotone" className="shrink-0" aria-hidden="true" />
                            <span>Beranda Kesiswaan</span>
                          </Link>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setIsAccountOpen(false);
                            triggerRestartTour();
                          }}
                          className="shell-dropdown-item"
                        >
                          <Compass size={16} weight="duotone" className="shrink-0" aria-hidden="true" />
                          <span>Ulangi Tur Halaman</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsAccountOpen(false);
                            triggerOpenRoleGuide();
                          }}
                          className="shell-dropdown-item"
                        >
                          <Compass size={16} weight="duotone" className="shrink-0" aria-hidden="true" />
                          <span>Panduan Peran</span>
                        </button>
                        <a
                          href={ssoHomeUrl}
                          onClick={() => setIsAccountOpen(false)}
                          className="shell-dropdown-item"
                        >
                          <CaretLeft size={16} weight="bold" className="shrink-0" aria-hidden="true" />
                          <span>Kembali ke {ssoHomeLabel}</span>
                        </a>
                      </div>

                      <div>
                        <button
                          type="button"
                          onClick={() => {
                            setIsAccountOpen(false);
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
              ) : !loading ? (
                <Button
                  href={buildSsoLoginUrl(pathname || '/')}
                  variant="primary"
                  size="sm"
                >
                  Masuk SSO
                </Button>
              ) : null}
            </div>
          </div>
        </header>

        <ConfirmModal
          isOpen={isLogoutConfirmOpen}
          title="Konfirmasi Keluar Sesi"
          message="Apakah Anda yakin ingin keluar dari sesi SSO SMPN 1 Prambon? Seluruh akses portal sekolah aktif akan diakhiri."
          confirmText="Ya, Keluar Sesi"
          cancelText="Batal"
          isDanger={true}
          onConfirm={logout}
          onCancel={() => setIsLogoutConfirmOpen(false)}
        />

        <main className="app-main flex-1 w-full">
          {children}
        </main>
        <Suspense fallback={null}>
          <KesiswaanTourBridge
            pathname={pathname}
            user={user}
            role={role}
            disabled={pathname.startsWith('/sso/callback')}
          />
        </Suspense>
      </div>
    </div>
  );
}
