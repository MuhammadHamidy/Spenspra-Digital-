'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/lib/features/auth/presentation/useAuth';
import { getRole } from '@/lib/access/portalAccess';
import ConfirmModal from './ConfirmModal';

export default function Navbar({ onToggleMobileSidebar = () => {} }) {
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
    if (pathname.startsWith('/admin/master-data')) return { section: 'Panel Admin', sub: 'Data Master' };
    if (pathname.startsWith('/admin/kalender')) return { section: 'Panel Admin', sub: 'Kalender Pendidikan' };
    if (pathname.startsWith('/admin/promotions')) return { section: 'Panel Admin', sub: 'Kenaikan Kelas & Mutasi' };
    if (pathname.startsWith('/admin/app-access')) return { section: 'Panel Admin', sub: 'Akses Aplikasi' };
    if (pathname.startsWith('/admin/import')) return { section: 'Panel Admin', sub: 'Import Excel' };
    if (pathname.startsWith('/admin/audit-log')) return { section: 'Panel Admin', sub: 'Audit Log' };
    if (pathname.startsWith('/admin/erapor/teachers')) return { section: 'Pengelolaan e-Rapor', sub: 'Data Guru & Walas' };
    if (pathname.startsWith('/admin/erapor/schedule')) return { section: 'Pengelolaan e-Rapor', sub: 'Pengampu Mata Pelajaran' };
    if (pathname.startsWith('/admin/erapor/subjects')) return { section: 'Pengelolaan e-Rapor', sub: 'Mata Pelajaran Rapor' };
    if (pathname.startsWith('/admin/erapor/monitoring')) return { section: 'Pengelolaan e-Rapor', sub: 'Monitoring & Supervisi' };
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
    <header className="h-18 bg-neutral-50 border-b border-neutral-300 px-5 sm:px-8 flex items-center justify-between sticky top-0 z-30">
      {/* Left: Hamburger (mobile) + Breadcrumbs */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onToggleMobileSidebar}
          className="design-button md:hidden min-h-11 min-w-11 p-2 rounded-full text-neutral-700 hover:text-neutral-1000 hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500 cursor-pointer"
          aria-label="Buka Menu Navigasi"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>

        <div className="flex items-center gap-2 text-xs text-neutral-700">
          <Link href="/" className="hover:text-primary-500 transition-colors font-semibold">
            {breadcrumb.section}
          </Link>
          <span className="text-neutral-500">/</span>
          <span className="text-neutral-1000 font-bold truncate max-w-40 sm:max-w-none">{breadcrumb.sub}</span>
        </div>
      </div>

      {/* Right: Account Pill Dropdown */}
      <div className="relative" ref={dropdownRef}>
        <button
          type="button"
          onClick={() => setIsProfileDropdownOpen(!isProfileDropdownOpen)}
          className="design-button inline-flex min-h-11 items-center gap-2.5 rounded-full border border-neutral-300 bg-neutral-50 hover:border-primary-300 pl-3 pr-2 py-1 shadow-sm cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500"
          title="Buka Menu Profil & Akun"
        >
          <div className="hidden md:block text-right">
            <p className="text-xs font-bold text-neutral-1000 leading-tight">
              {user?.fullName || user?.full_name || user?.username || 'Pengguna'}
            </p>
            <p className="text-[10px] text-neutral-700 uppercase tracking-wider font-semibold">
              {role === 'ADMIN' ? 'Admin Sekolah' : role}
            </p>
          </div>

          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-100 text-primary-700 border border-primary-300 overflow-hidden shrink-0">
            {user?.avatar || user?.photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={user.avatar || user.photo} alt="Profil" className="w-full h-full object-cover" />
            ) : (
              <svg className="w-4 h-4 text-primary-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
            )}
          </div>

          <svg
            className={`w-3.5 h-3.5 text-neutral-700 transition-transform duration-200 ${isProfileDropdownOpen ? 'rotate-180 text-neutral-1000' : ''}`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
          </svg>
        </button>

        {/* PROFILE DROPDOWN MENU */}
        {isProfileDropdownOpen && (
          <div className="absolute right-0 top-full mt-2 w-64 rounded-xl bg-neutral-50 shadow-lg border border-neutral-300 py-2 z-50">
            <div className="px-4 py-3 border-b border-neutral-300 bg-primary-50">
              <p className="text-xs font-bold text-neutral-1000 truncate">
                {user?.fullName || user?.full_name || user?.username || 'Pengguna SSO'}
              </p>
              <p className="text-[11px] font-mono text-neutral-700 truncate mt-0.5">
                {user?.nimNip || user?.nip || user?.username || '-'}
              </p>
              <div className="mt-1.5">
                <span className="rounded-full bg-primary-100 px-2.5 py-0.5 text-[10px] font-semibold text-primary-800 uppercase tracking-wider border border-primary-300">
                  {role === 'ADMIN' ? 'Admin Sekolah' : role}
                </span>
              </div>
            </div>

            <div className="py-1">
              <Link
                href="/profile"
                onClick={() => setIsProfileDropdownOpen(false)}
                className="flex items-center gap-2.5 px-4 py-2.5 text-xs text-neutral-1000 hover:bg-primary-50 hover:text-primary-500 transition"
              >
                <span className="text-sm">👤</span>
                <div>
                  <div className="font-semibold">Profil & Keamanan Akun</div>
                  <div className="text-[10px] text-neutral-700">Atur sandi & data diri</div>
                </div>
              </Link>

              {Boolean(user?.roleName === 'ADMIN') && (
                <Link
                  href="/students"
                  onClick={() => setIsProfileDropdownOpen(false)}
                  className="flex items-center gap-2.5 px-4 py-2.5 text-xs text-neutral-1000 hover:bg-primary-50 hover:text-primary-500 transition"
                >
                  <span className="text-sm">🪪</span>
                  <div>
                    <div className="font-semibold">Kelola Barcode Digital</div>
                    <div className="text-[10px] text-neutral-700">Prambon barcode token</div>
                  </div>
                </Link>
              )}
            </div>

            <div className="border-t border-neutral-300 pt-1 mt-1">
              <button
                type="button"
                onClick={() => {
                  setIsProfileDropdownOpen(false);
                  setIsLogoutConfirmOpen(true);
                }}
                className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs font-semibold text-danger-500 hover:bg-danger-50 transition cursor-pointer text-left"
              >
                <svg className="w-4 h-4 text-danger-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                </svg>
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

