'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BookOpenText,
  Compass,
  IdentificationCard,
  SignOut,
  User,
} from '@phosphor-icons/react';
import { useAuth } from '@/lib/features/auth/presentation/useAuth';
import { getRole } from '@/lib/access/portalAccess';
import ConfirmModal from './ConfirmModal';
import { triggerOpenRoleGuide, triggerRestartTour } from './OnboardingTour';

export default function Navbar({ onToggleMobileSidebar = () => {}, isSidebarOpen = true }) {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const role = getRole(user);
  const [currentDateStr, setCurrentDateStr] = useState('');
  const [isProfileDropdownOpen, setIsProfileDropdownOpen] = useState(false);
  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);
  const dropdownRef = useRef(null);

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

  // Menutup dropdown ketika klik di luar elemen
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsProfileDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const getBreadcrumb = () => {
    if (pathname === '/superadmin') return { section: 'Admin Sekolah', sub: 'Pusat Kendali Digital' };
    if (pathname === '/dashboard') return { section: 'Portal Civitas', sub: 'Layanan Sekolah' };
    if (pathname.startsWith('/siswa')) return { section: 'Portal Khusus Siswa', sub: 'Ruang Pribadi Peserta Didik' };
    if (pathname.startsWith('/guru')) return { section: 'Portal Khusus Guru', sub: 'Ruang Kerja Pendidik Terpadu' };
    if (pathname.startsWith('/konseling')) return { section: 'Bimbingan Konseling', sub: 'Layanan BK & Bot AI' };
    if (pathname === '/') return { section: 'SSO Spenspra', sub: 'Beranda' };
    if (pathname.startsWith('/admin/hub')) return { section: 'Admin Hub', sub: 'Beranda Terpadu' };
    if (pathname.startsWith('/admin/modul')) return { section: 'Admin Terpadu', sub: 'Modul Sekolah' };
    if (pathname.startsWith('/admin/master-data')) return { section: 'Panel Admin', sub: 'Data Master' };
    if (pathname.startsWith('/admin/jabatan')) return { section: 'Panel Admin', sub: 'Struktur Jabatan Sekolah' };
    if (pathname.startsWith('/admin/kalender')) return { section: 'Panel Admin', sub: 'Kalender Pendidikan' };
    if (pathname.startsWith('/admin/promotions')) return { section: 'Panel Admin', sub: 'Kenaikan Kelas & Mutasi' };
    if (pathname.startsWith('/admin/app-access')) return { section: 'Panel Admin', sub: 'Akses Aplikasi' };
    if (pathname.startsWith('/admin/import')) return { section: 'Panel Admin', sub: 'Import Excel' };
    if (pathname.startsWith('/admin/audit-log')) return { section: 'Panel Admin', sub: 'Audit Log' };
    if (pathname.startsWith('/admin/erapor/teachers')) return { section: 'Pengelolaan e-Rapor', sub: 'Penetapan Wali Kelas' };
    if (pathname.startsWith('/admin/erapor/schedule')) return { section: 'Pengelolaan e-Rapor', sub: 'Pengampu Mata Pelajaran' };
    if (pathname.startsWith('/admin/erapor/subjects')) return { section: 'Pengelolaan e-Rapor', sub: 'Mata Pelajaran Rapor' };
    if (pathname.startsWith('/admin/erapor/monitoring')) return { section: 'Pengelolaan e-Rapor', sub: 'Monitoring & Pengesahan' };
    if (pathname.startsWith('/admin/erapor/komponen')) return { section: 'Pengelolaan e-Rapor', sub: 'Nilai Akhir Komponen' };
    if (pathname.startsWith('/admin/erapor/wali-kelas')) return { section: 'Pengelolaan e-Rapor', sub: 'Rekapitulasi Nilai Walas' };
    if (pathname.startsWith('/admin/erapor/backup')) return { section: 'Pengelolaan e-Rapor', sub: 'Backup & Restore Data' };
    if (pathname.startsWith('/students')) return { section: 'Layanan Identitas', sub: 'Kartu QR / Barcode' };
    if (pathname.startsWith('/profile')) return { section: 'Akun', sub: 'Profil Pengguna' };
    if (pathname.startsWith('/docs')) return { section: 'Bantuan', sub: 'Dokumentasi SSO' };
    return { section: 'SSO Spenspra', sub: 'SMP Negeri 1 Prambon' };
  };

  const breadcrumb = getBreadcrumb();

  return (
    <header className="navbar-bar">
      {/* Left: Hamburger (mobile) + Breadcrumbs */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1 overflow-hidden">
        <button
          type="button"
          onClick={onToggleMobileSidebar}
          className="sidebar-toggle shrink-0"
          aria-label={isSidebarOpen ? 'Sembunyikan Sidebar' : 'Tampilkan Sidebar'}
          title={isSidebarOpen ? 'Sembunyikan Sidebar' : 'Tampilkan Sidebar'}
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>

        <div className="topbar-title min-w-0 flex-1">
          <Link href="/" className="list-meta hidden sm:inline whitespace-nowrap shrink-0">
            {breadcrumb.section}
          </Link>
          <span className="hint hidden sm:inline shrink-0">/</span>
          <span className="list-title truncate min-w-0">{breadcrumb.sub}</span>
        </div>
      </div>

      {/* Right: Account Pill Dropdown */}
      <div className="relative shrink-0" ref={dropdownRef}>
        <button
          type="button"
          onClick={() => setIsProfileDropdownOpen(!isProfileDropdownOpen)}
          className="navbar-trigger"
          title="Buka Menu Profil & Akun"
        >
          <div className="hidden md:block text-right">
            <p className="list-title leading-tight">
              {user?.fullName || user?.full_name || user?.username || 'Pengguna'}
            </p>
            <p className="hint uppercase">
              {role === 'ADMIN' ? 'Admin Sekolah' : role}
            </p>
          </div>

          <div className="shell-avatar overflow-hidden">
            {user?.avatar || user?.photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={user.avatar || user.photo} alt="Profil" className="w-full h-full object-cover" />
            ) : (
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
            )}
          </div>

          <svg
            className={`w-3.5 h-3.5 transition-transform duration-200 ${isProfileDropdownOpen ? 'rotate-180' : ''}`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
          </svg>
        </button>

        {/* PROFILE DROPDOWN MENU */}
        {isProfileDropdownOpen && (
          <div className="shell-dropdown">
            <div className="shell-dropdown-head">
              <p className="list-title truncate">
                {user?.fullName || user?.full_name || user?.username || 'Pengguna SSO'}
              </p>
              <p className="list-meta truncate">
                {user?.nimNip || user?.nip || user?.username || '-'}
              </p>
              <div>
                <span className="badge badge-primary uppercase">
                  {role === 'ADMIN' ? 'Admin Sekolah' : role}
                </span>
              </div>
            </div>

            <div className="py-1.5">
              <Link
                href="/profile"
                onClick={() => setIsProfileDropdownOpen(false)}
                className="shell-dropdown-item"
              >
                <User size={18} weight="duotone" className="shrink-0 text-[var(--primary)]" aria-hidden="true" />
                <div className="min-w-0 flex-1 leading-snug">
                  <div className="list-title">Profil &amp; Keamanan Akun</div>
                  <div className="hint">Atur sandi &amp; data diri</div>
                </div>
              </Link>

              <button
                type="button"
                onClick={() => {
                  setIsProfileDropdownOpen(false);
                  triggerRestartTour();
                }}
                className="shell-dropdown-item"
              >
                <Compass size={18} weight="duotone" className="shrink-0 text-[var(--primary)]" aria-hidden="true" />
                <div className="min-w-0 flex-1 leading-snug">
                  <div className="list-title">Ulangi Tur Halaman</div>
                  <div className="hint">Lihat panduan langkah halaman ini</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsProfileDropdownOpen(false);
                  triggerOpenRoleGuide();
                }}
                className="shell-dropdown-item"
              >
                <BookOpenText size={18} weight="duotone" className="shrink-0 text-[var(--primary)]" aria-hidden="true" />
                <div className="min-w-0 flex-1 leading-snug">
                  <div className="list-title">Panduan Peran</div>
                  <div className="hint">Ringkasan tugas &amp; alur kerja</div>
                </div>
              </button>

              {Boolean(user?.roleName === 'ADMIN') && (
                <Link
                  href="/students"
                  onClick={() => setIsProfileDropdownOpen(false)}
                  className="shell-dropdown-item"
                >
                  <IdentificationCard size={18} weight="duotone" className="shrink-0 text-[var(--primary)]" aria-hidden="true" />
                  <div className="min-w-0 flex-1 leading-snug">
                    <div className="list-title">Kelola Barcode Digital</div>
                    <div className="hint">Prambon barcode token</div>
                  </div>
                </Link>
              )}
            </div>

            <div className="border-t border-[var(--border)] py-1">
              <button
                type="button"
                onClick={() => {
                  setIsProfileDropdownOpen(false);
                  setIsLogoutConfirmOpen(true);
                }}
                className="shell-dropdown-item is-danger"
              >
                <SignOut size={18} weight="duotone" className="shrink-0" aria-hidden="true" />
                <span>Keluar Sesi (Logout)</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Logout Confirmation Modal */}
      <ConfirmModal
        isOpen={isLogoutConfirmOpen}
        title="Konfirmasi Keluar Sesi"
        message="Apakah Anda yakin ingin keluar dari Single Sign-On (SSO)? Seluruh akses portal sekolah aktif akan diakhiri."
        confirmText="Ya, Keluar"
        cancelText="Batal"
        isDanger={true}
        onConfirm={logout}
        onCancel={() => setIsLogoutConfirmOpen(false)}
      />
    </header>
  );
}

