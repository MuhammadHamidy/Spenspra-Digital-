'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { kesiswaanApi } from '@/lib/kesiswaanApi';
import {
  buildSsoLoginUrl,
  canManagePlotting,
  getSsoPortalBaseUrl,
  getUserRole,
  isPrincipalRole,
  isStudentRole,
  tokenStorage,
} from '@/lib/tokenStorage';

export function useKesiswaanAuth() {
  const [user, setUser] = useState(null);
  const [period, setPeriod] = useState({ academicYear: '2026/2027', semester: 'GANJIL' });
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
      window.location.href = `${ssoBase}/login`;
    }
  };

  return { user, role: getUserRole(user), period, loading, logout };
}

export default function AppShell({ children }) {
  const pathname = usePathname();
  const { user, role, period, loading, logout } = useKesiswaanAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const isSiswa = isStudentRole(role);
  const isKepsek = isPrincipalRole(role);
  const showBKPanel = canManagePlotting(role) && !isKepsek;

  useEffect(() => {
    const savedState = document.cookie
      .split('; ')
      .find((cookie) => cookie.startsWith('kesiswaan-nav-collapsed='));
    if (savedState) setCollapsed(savedState.split('=')[1] === 'true');
  }, []);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen]);

  const canMonitorKurikulum =
    !!user &&
    !isSiswa &&
    (isKepsek || canManagePlotting(role) || ['ADMIN', 'SUPER_ADMIN', 'WAKA_KURIKULUM'].includes(role));

  const navItems = [
    { href: '/', label: 'Beranda Kesiswaan' },
    { href: '/ketertiban', label: 'Ketertiban & Prestasi', show: !!user },
    { href: '/kurikulum/perangkat', label: 'Perangkat Pembelajaran', show: !!user && !isSiswa },
    { href: '/kurikulum/monitoring', label: 'Monitoring Perangkat', show: canMonitorKurikulum },
    { href: '/presensi/jurnal', label: 'Presensi & Jurnal JP', show: !!user && !isSiswa },
    { href: '/presensi/jadwal-piket', label: 'Jadwal & Guru Piket', show: !!user && !isSiswa },
    { href: '/presensi/wa-ortu', label: 'Rekap WA Ortu', show: !!user && !isSiswa },
    { href: '/attendance', label: 'Presensi QR', show: !!user && !isSiswa },
    {
      href: '/bk/konseling',
      label: 'Konseling & Bot AI BK',
      show: !!user && isSiswa && !isKepsek,
    },
    { href: '/bk/panel', label: 'Panel Guru BK & Plotting', show: !!user && showBKPanel },
  ].filter((item) => item.show !== false);

  const ssoHomeUrl = isSiswa
    ? `${getSsoPortalBaseUrl()}/siswa`
    : user
      ? `${getSsoPortalBaseUrl()}/guru`
      : `${getSsoPortalBaseUrl()}/`;
  const ssoHomeLabel = isSiswa ? '← Portal Siswa' : user ? '← Portal Guru' : '← Portal SSO';
  const toggleSidebar = () => {
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = `kesiswaan-nav-collapsed=${next}; path=/; max-age=31536000; samesite=lax`;
  };

  return (
    <div className={`app-frame${collapsed ? ' is-collapsed' : ''}`}>
      {mobileOpen && (
        <button
          type="button"
          className="app-drawer-backdrop"
          aria-label="Tutup menu"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside className={`app-sidebar${mobileOpen ? ' is-open' : ''}`} aria-label="Navigasi utama">
        <Link href="/" className="app-brand" onClick={() => setMobileOpen(false)}>
          <span className="app-brand-logo">
            <img src="/image/new_logo_prambon.png" alt="Logo SMPN 1 Prambon" />
          </span>
          <span className="app-brand-copy">
            <strong>KESISWAAN &amp; BK SPENSPRA</strong>
            <small>SMP Negeri 1 Prambon · T.A {period.academicYear} ({period.semester})</small>
          </span>
        </Link>

        <nav className="app-nav">
          {navItems.map((item) => {
            const active = pathname === item.href || (item.href !== '/' && pathname?.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                title={collapsed ? item.label : undefined}
                aria-current={active ? 'page' : undefined}
                onClick={() => setMobileOpen(false)}
                className={`app-nav-link${active ? ' is-active' : ''}`}
              >
                <span className="app-nav-icon" aria-hidden="true">{item.label.charAt(0)}</span>
                <span className="app-nav-label">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="app-sidebar-bottom">
          {!loading && user && (
            <button type="button" onClick={logout} className="app-logout">
              Keluar
            </button>
          )}
          <button
            type="button"
            className="app-collapse-toggle"
            aria-label={collapsed ? 'Perbesar menu' : 'Perkecil menu'}
            aria-expanded={!collapsed}
            onClick={toggleSidebar}
          >
            <span aria-hidden="true">{collapsed ? '›' : '‹'}</span>
            <span className="app-nav-label">{collapsed ? 'Perbesar menu' : 'Perkecil menu'}</span>
          </button>
        </div>
      </aside>

      <div className="app-content">
        <header className="app-topbar">
          <button
            type="button"
            className="app-mobile-toggle"
            aria-label="Buka menu navigasi"
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen(true)}
          >
            <span aria-hidden="true">☰</span>
          </button>
          <div className="app-topbar-heading">
            <span className="app-topbar-title">KESISWAAN &amp; BK SPENSPRA</span>
            <span className="app-topbar-period">T.A {period.academicYear} ({period.semester})</span>
          </div>
          <div className="app-topbar-actions">
            <a href={ssoHomeUrl} className="app-sso-home">{ssoHomeLabel}</a>
            {!loading && user ? (
              <span className="app-user-chip">
                <span className="app-user-avatar" aria-hidden="true">
                  {(user.name || user.full_name || user.username || 'U').charAt(0).toUpperCase()}
                </span>
                <span className="app-user-copy">
                  <strong>{user.name || user.full_name || user.username}</strong>
                  <small>{role || 'USER'}</small>
                </span>
              </span>
            ) : !loading ? (
              <a href={buildSsoLoginUrl(pathname || '/')} className="app-login-link">Masuk SSO</a>
            ) : null}
          </div>
        </header>

        <main className="app-main">{children}</main>
      </div>
    </div>
  );
}
