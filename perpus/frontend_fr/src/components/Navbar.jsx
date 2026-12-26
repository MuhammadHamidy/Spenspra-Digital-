'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BookOpenText,
  CalendarBlank,
  CaretDown,
  Compass,
  House,
  List,
  SignOut,
  UserCircle,
} from '@phosphor-icons/react';
import { Badge, Button } from '@/components/ui';
import { useAuth } from '@/lib/features/auth/presentation/useAuth';
import { redirectToSsoLogout } from '@/lib/features/beranda/ssoHelper';
import { tokenStorage } from '@/lib/common/tokenStorage';
import {
  triggerOpenRoleGuide,
  triggerRestartTour,
} from '@/components/OnboardingTour';

export default function Navbar({ onToggleMobileSidebar = () => {}, mobileSidebarOpen = false }) {
  const { user } = useAuth();
  const pathname = usePathname();
  const [currentDateStr, setCurrentDateStr] = useState('');
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const profileMenuRef = useRef(null);

  useEffect(() => {
    const now = new Date();
    const options = {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    };
    setCurrentDateStr(now.toLocaleDateString('id-ID', options));
  }, []);

  // Close profile dropdown on outside click
  useEffect(() => {
    function handleClickOutside(event) {
      if (profileMenuRef.current && !profileMenuRef.current.contains(event.target)) {
        setIsProfileOpen(false);
      }
    }
    if (isProfileOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isProfileOpen]);

  const getBreadcrumb = () => {
    if (pathname === '/pustakawan') return { section: 'Perpustakaan', sub: 'Dashboard Utama' };
    if (pathname.startsWith('/pustakawan/absensi'))
      return { section: 'Sirkulasi', sub: 'Riwayat Pengunjung' };
    if (pathname.startsWith('/pustakawan/peminjaman'))
      return { section: 'Sirkulasi', sub: 'Riwayat Peminjaman' };
    if (pathname.startsWith('/books/import'))
      return { section: 'Katalog Buku', sub: 'Import Data Massal' };
    if (pathname.startsWith('/books/print-labels'))
      return { section: 'Katalog Buku', sub: 'Cetak Label Barcode' };
    if (pathname.startsWith('/books'))
      return { section: 'Katalog Buku', sub: 'Daftar & Barcode Eksemplar' };
    if (pathname.startsWith('/members'))
      return { section: 'Data Master', sub: 'Siswa & Guru Perpustakaan' };
    if (pathname.startsWith('/visitors'))
      return { section: 'Sirkulasi', sub: 'Riwayat Pengunjung' };
    if (pathname.startsWith('/loans/tracking'))
      return { section: 'Sirkulasi', sub: 'Tanggungan & Denda' };
    if (pathname.startsWith('/circulation'))
      return { section: 'Sirkulasi', sub: 'Riwayat Peminjaman' };
    if (pathname.startsWith('/reading-insights'))
      return { section: 'Literasi Siswa', sub: 'Resume & Wawasan Baca' };
    if (pathname.startsWith('/pustakawan/akun') || pathname.startsWith('/profile'))
      return { section: 'Pengaturan', sub: 'Akun Pustakawan' };
    return { section: 'Perpustakaan', sub: 'SMPN 1 Prambon' };
  };

  const breadcrumb = getBreadcrumb();

  const ssoPortalUrl =
    typeof window !== 'undefined' && window.location.hostname.includes('spenspra.com')
      ? 'https://sso.spenspra.com/dashboard'
      : typeof window !== 'undefined' && window.location.hostname.includes('spenspra.sch.id')
        ? 'https://sso.spenspra.sch.id/dashboard'
        : 'http://sso.localhost/dashboard';

  const displayName =
    user?.fullName ||
    user?.full_name ||
    user?.nama ||
    user?.name ||
    'Petugas Perpustakaan SMPN 1 Prambon';
  const roleName = user?.roleName || user?.role || user?.peran || 'ADMIN_PERPUS';
  const identifier =
    user?.nip || user?.nimNip || user?.username || user?.email || 'NIP/ID Terdaftar';

  const initials =
    displayName
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('') || 'PP';

  const handleLogout = () => {
    setIsProfileOpen(false);
    tokenStorage.clear();
    redirectToSsoLogout();
  };

  return (
    <header className="app-topbar navbar-bar">
      {/* Left: Mobile Toggle & Breadcrumb */}
      <div className="flex items-center gap-3 min-w-0">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onToggleMobileSidebar}
          className="btn-icon md:hidden"
          aria-label="Buka Menu"
          aria-expanded={mobileSidebarOpen}
          aria-controls="app-sidebar"
        >
          <List size={20} weight="duotone" aria-hidden="true" />
        </Button>

        <div className="topbar-title truncate">
          <Link href="/pustakawan" className="list-meta hover:underline truncate">
            {breadcrumb.section}
          </Link>
          <span className="hint">/</span>
          <span className="list-title truncate">{breadcrumb.sub}</span>
        </div>
      </div>

      {/* Right: Portal Link + Date Chip + User Profile Dropdown */}
      <div className="flex items-center gap-3 sm:gap-4 shrink-0">
        {/* Portal SSO Link */}
        <Button
          href={ssoPortalUrl}
          variant="secondary"
          size="sm"
          title="Kembali ke Portal Utama SSO SMPN 1 Prambon"
          startIcon={<House size={16} weight="duotone" aria-hidden="true" />}
        >
          <span className="hidden sm:inline">Portal Layanan SSO</span>
        </Button>

        {/* Date Chip */}
        {currentDateStr && (
          <div className="hidden lg:inline-flex">
            <Badge category="perpus">
              <CalendarBlank size={14} weight="duotone" aria-hidden="true" />
              <span>{currentDateStr}</span>
            </Badge>
          </div>
        )}

        {/* Interactive User Profile Dropdown Button */}
        <div className="relative" ref={profileMenuRef}>
          <button
            type="button"
            onClick={() => setIsProfileOpen((prev) => !prev)}
            title="Buka Menu Akun Pengguna"
            aria-expanded={isProfileOpen}
            aria-haspopup="true"
            className="navbar-trigger"
          >
            <div className="shell-avatar overflow-hidden">
              {user?.avatar || user?.photo || user?.foto ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={user.avatar || user.photo || user.foto}
                  alt="Profil"
                  className="w-full h-full object-cover"
                />
              ) : (
                <span>{initials}</span>
              )}
            </div>
            <div className="hidden sm:block text-left">
              <p className="list-title max-w-[160px] truncate m-0">{displayName}</p>
              <p className="hint uppercase truncate m-0">{roleName}</p>
            </div>
            <CaretDown
              size={14}
              weight="duotone"
              aria-hidden="true"
              className={`transition-transform duration-200 ${isProfileOpen ? 'rotate-180' : ''}`}
            />
          </button>

          {/* Dropdown Menu Popover */}
          {isProfileOpen && (
            <div className="shell-dropdown">
              {/* Header inside popover */}
              <div className="shell-dropdown-head">
                <div className="flex items-center gap-3">
                  <div className="shell-avatar overflow-hidden">
                    {user?.avatar || user?.photo || user?.foto ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={user.avatar || user.photo || user.foto}
                        alt="Profil"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span>{initials}</span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="list-title truncate m-0">{displayName}</p>
                    <div className="mt-0.5">
                      <Badge tone="primary" className="uppercase">
                        {roleName}
                      </Badge>
                    </div>
                    <p className="hint truncate mt-0.5 m-0">{identifier}</p>
                  </div>
                </div>
              </div>

              {/* Action Links */}
              <div className="py-1">
                <Link
                  href="/pustakawan/akun"
                  onClick={() => setIsProfileOpen(false)}
                  className="shell-dropdown-item"
                >
                  <UserCircle size={18} weight="duotone" className="shrink-0" aria-hidden="true" />
                  <span>Profil &amp; Akun Pustakawan</span>
                </Link>

                <a href={ssoPortalUrl} className="shell-dropdown-item">
                  <House size={18} weight="duotone" className="shrink-0" aria-hidden="true" />
                  <span>Portal Layanan SSO</span>
                </a>

                <button
                  type="button"
                  onClick={() => {
                    setIsProfileOpen(false);
                    triggerRestartTour();
                  }}
                  className="shell-dropdown-item"
                >
                  <Compass size={18} weight="duotone" className="shrink-0" aria-hidden="true" />
                  <span>Ulangi Tur Halaman</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsProfileOpen(false);
                    triggerOpenRoleGuide();
                  }}
                  className="shell-dropdown-item"
                >
                  <BookOpenText size={18} weight="duotone" className="shrink-0" aria-hidden="true" />
                  <span>Panduan Peran</span>
                </button>

                <button
                  type="button"
                  onClick={handleLogout}
                  className="shell-dropdown-item is-danger"
                >
                  <SignOut size={18} weight="duotone" className="shrink-0" aria-hidden="true" />
                  <span>Keluar Akun</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
