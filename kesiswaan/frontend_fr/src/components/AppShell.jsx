'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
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
    const u = tokenStorage.getUser();
    const p = tokenStorage.getActivePeriod();
    setUser(u);
    setPeriod(p);
    setLoading(false);
  }, []);

  const logout = () => {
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
  const isSiswa = isStudentRole(role);
  const isKepsek = isPrincipalRole(role);
  const showBKPanel = canManagePlotting(role) && !isKepsek;

  const navItems = [
    { href: '/', label: 'Beranda Kesiswaan', show: true },
    { href: '/tatib', label: 'Tata Tertib & Prestasi', show: !!user },
    { href: '/bk/konseling', label: isSiswa ? 'Konseling & Bot AI BK' : 'Pratinjau Konseling Siswa', show: !!user && !isKepsek },
    { href: '/bk/panel', label: 'Panel Guru BK & Plotting', show: !!user && showBKPanel },
  ].filter((item) => item.show);

  const ssoHomeUrl = isSiswa
    ? `${getSsoPortalBaseUrl()}/siswa`
    : user
    ? `${getSsoPortalBaseUrl()}/guru`
    : `${getSsoPortalBaseUrl()}/`;
  const ssoHomeLabel = isSiswa ? '← Portal Siswa' : user ? '← Portal Guru' : '← Portal SSO';

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F9FC] text-[#172033]">
      <header className="sticky top-0 z-30 bg-white border-b border-[#E5E7EB]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link href="/" className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-lg border border-[#E5E7EB] bg-white p-1 flex items-center justify-center shrink-0">
                <img src="/image/new_logo_prambon.png" alt="Logo SMPN 1 Prambon" className="h-full w-full object-contain" />
              </div>
              <div>
                <p className="text-xs sm:text-sm font-bold text-[#4B3B78] leading-tight">
                  KESISWAAN &amp; BK SPENSPRA
                </p>
                <p className="text-[11px] text-[#667085] leading-tight">
                  SMP Negeri 1 Prambon · T.A {period.academicYear} ({period.semester})
                </p>
              </div>
            </Link>
          </div>

          <nav className="flex flex-wrap items-center gap-1.5">
            {navItems.map((item) => {
              const active = pathname === item.href || (item.href !== '/' && pathname?.startsWith(item.href));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-[#4B3B78] text-white'
                      : 'text-[#172033] hover:bg-[#EDEAF5] hover:text-[#30264F]'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <a
              href={ssoHomeUrl}
              className="px-3 py-1.5 rounded-lg border border-[#E5E7EB] bg-white text-[11px] font-semibold text-[#172033] hover:bg-[#F8F9FC]"
            >
              <span>{ssoHomeLabel}</span>
            </a>

            {!loading && user ? (
              <div className="flex items-center gap-2">
                <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EDEAF5] text-[#30264F] border border-[#B9B0D2] text-[11px] font-semibold">
                  <span>{user.name || user.full_name || user.username}</span>
                  <span className="opacity-70">· {role || 'USER'}</span>
                </span>
                <button
                  type="button"
                  onClick={logout}
                  className="px-3 py-1.5 rounded-lg border border-[#E6B8B3] bg-[#FFF9F8] text-[11px] font-bold text-[#C0392B] hover:bg-[#FDECEB]"
                >
                  Keluar
                </button>
              </div>
            ) : !loading ? (
              <a
                href={buildSsoLoginUrl(pathname || '/')}
                className="px-3.5 py-1.5 rounded-lg bg-[#4B3B78] text-[11px] font-bold text-white hover:bg-[#3D2E66]"
              >
                Masuk SSO
              </a>
            ) : null}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {children}
      </main>
    </div>
  );
}
