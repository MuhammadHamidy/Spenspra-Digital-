'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import {
  BookOpenText,
  CalendarBlank,
  CaretDown,
  Compass,
  GearSix,
  List,
  LockKey,
  SignOut,
  UserCircle,
} from '@phosphor-icons/react';
import { Badge, Button } from '@/components/ui';
import { tokenStorage } from '@/lib/common/tokenStorage';
import ProfileModal from './ProfileModal';
import ConfirmModal from './ConfirmModal';
import { triggerOpenRoleGuide, triggerRestartTour } from './OnboardingTour';

export default function Navbar({ onToggleMobileSidebar = () => {} }) {
  const router = useRouter();
  const pathname = usePathname();
  const [currentDateStr, setCurrentDateStr] = useState('');
  const [user, setUser] = useState(null);

  // Profile menu state
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);
  const [modalTab, setModalTab] = useState('profile'); // 'profile' | 'password'

  const dropdownRef = useRef(null);

  // Sync user state and date
  useEffect(() => {
    const now = new Date();
    const options = {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    };
    setCurrentDateStr(now.toLocaleDateString('id-ID', options));

    const loadUser = () => {
      setUser(tokenStorage.getUser());
    };
    loadUser();

    // Listen to real-time profile updates
    const handleProfileUpdated = (e) => {
      if (e?.detail) {
        setUser(e.detail);
      } else {
        loadUser();
      }
    };

    window.addEventListener('user-profile-updated', handleProfileUpdated);
    window.addEventListener('storage', loadUser);

    return () => {
      window.removeEventListener('user-profile-updated', handleProfileUpdated);
      window.removeEventListener('storage', loadUser);
    };
  }, []);

  // Close dropdown on outside click or Escape key
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsDropdownOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsDropdownOpen(false);
      }
    };

    if (isDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isDropdownOpen]);

  const getBreadcrumb = () => {
    if (pathname === '/') return { section: 'e-Rapor', sub: 'Ringkasan Utama' };
    if (pathname.startsWith('/sso/callback')) return { section: 'Autentikasi SSO', sub: 'Menyelesaikan Autentikasi' };
    if (pathname.startsWith('/penilaian/pts')) return { section: 'Penilaian', sub: 'Input Nilai USTS' };
    if (pathname.startsWith('/penilaian/uas')) return { section: 'Penilaian', sub: 'Input Nilai UAS / ASAS' };
    if (pathname.startsWith('/penilaian/tka')) return { section: 'Penilaian', sub: 'Hasil Ujian TKA' };
    if (pathname.startsWith('/penilaian/komponen')) return { section: 'Penilaian', sub: 'Nilai Akhir Komponen & Bobot' };
    if (pathname.startsWith('/presensi/jurnal')) return { section: 'Presensi', sub: 'Jurnal Mengajar & Guru Piket' };
    if (pathname.startsWith('/presensi/jadwal-piket')) return { section: 'Presensi', sub: 'Jadwal Mapel & Piket Harian' };
    if (pathname.startsWith('/presensi/wa-ortu')) return { section: 'Presensi', sub: 'Rekap Kehadiran Harian Orang Tua' };
    if (pathname.startsWith('/kurikulum/monitoring')) return { section: 'Kurikulum', sub: 'Monitoring Penugasan & Checklist' };
    if (pathname.startsWith('/kurikulum/perangkat')) return { section: 'Kurikulum', sub: 'Perangkat Pembelajaran' };
    if (pathname.startsWith('/admin/monitoring')) return { section: 'Monitoring', sub: 'Supervisi & Pengesahan' };
    if (pathname.startsWith('/wali-kelas')) return { section: 'Penilaian', sub: 'Wali Kelas' };
    if (pathname.includes('/attendance/session/')) return { section: 'Presensi', sub: 'Pemindai QR Kelas' };
    if (pathname.startsWith('/attendance/monitoring')) return { section: 'Presensi', sub: 'Monitoring Presensi' };
    if (pathname.startsWith('/attendance')) return { section: 'Presensi', sub: 'Daftar Sesi Kelas' };
    if (pathname.startsWith('/admin/import')) return { section: 'Administrasi', sub: 'Import Data' };
    if (pathname.startsWith('/admin/teachers')) return { section: 'Data Master', sub: 'Kelola Akun Guru' };
    if (pathname.startsWith('/admin/subjects')) return { section: 'Data Master', sub: 'Mata Pelajaran' };
    if (pathname.startsWith('/admin/schedule')) return { section: 'Data Master', sub: 'Pemetaan Jadwal' };
    if (pathname.startsWith('/admin/rekap')) return { section: 'Laporan', sub: 'Rekap Nilai' };
    if (pathname.startsWith('/students')) return { section: 'Data Master', sub: 'Data Siswa & Kartu QR' };
    if (pathname.startsWith('/profile')) return { section: 'Pengaturan', sub: 'Profil Akun' };
    return { section: 'e-Rapor', sub: 'SMP Negeri 1 Prambon' };
  };

  const breadcrumb = getBreadcrumb();
  const roleStr = String(user?.roleName || user?.role || user?.role_id || '').toUpperCase();
  const isKepalaSekolah = roleStr.includes('KEPALA');
  const isAdmin = roleStr.includes('ADMIN') || roleStr === 'SUPER_ADMIN';

  const displayName = user?.fullName || user?.full_name || (isKepalaSekolah ? 'Kepala Sekolah' : isAdmin ? 'Administrator Sekolah' : user?.username || 'Guru Pengampu');
  const displayNip = user?.nimNip || user?.nim_nip || user?.nip || (isKepalaSekolah ? 'Kepala Sekolah SMPN 1 Prambon' : isAdmin ? 'Akses Administrator' : 'Akses SSO Sekolah');
  const roleName = isKepalaSekolah ? 'Kepala Sekolah' : isAdmin ? 'Admin e-Rapor' : (user?.roleName || user?.role_name || 'Guru Pengampu');
  const initials = displayName
    .split(' ')
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('') || (isKepalaSekolah ? 'KS' : 'GR');

  const handleOpenModal = (tab) => {
    setModalTab(tab);
    setIsModalOpen(true);
    setIsDropdownOpen(false);
  };

  const handleLogout = () => {
    try {
      tokenStorage.clear();
      sessionStorage.clear();
      // Hapus data sesi, tapi PERTAHANKAN draf nilai & deskripsi capaian guru
      const PRESERVED_PREFIXES = ['spenspra_draft_', 'spenspra_pts_', 'spenspra_uas_', 'spenspra_topic_', 'spenspra_tour_'];
      Object.keys(localStorage).forEach((key) => {
        if (!PRESERVED_PREFIXES.some((p) => key.startsWith(p))) {
          localStorage.removeItem(key);
        }
      });
    } catch (e) {}
    setIsDropdownOpen(false);
    const isProd = typeof window !== 'undefined' && window.location.hostname.includes('spenspra.com');
    const isSch = typeof window !== 'undefined' && window.location.hostname.includes('spenspra.sch.id');
    const ssoBase = isProd
      ? 'https://sso.spenspra.com'
      : isSch
      ? 'https://sso.spenspra.sch.id'
      : (process.env.NEXT_PUBLIC_SSO_LOGIN_URL ? process.env.NEXT_PUBLIC_SSO_LOGIN_URL.replace(/\/login.*$/, '') : 'http://sso.localhost');
    window.location.href = `${ssoBase}/?logout=1`;
  };

  return (
    <>
      <header className="app-topbar navbar-bar">
        {/* Left: Hamburger (Mobile) & Breadcrumbs */}
        <div className="flex flex-1 items-center gap-2.5 sm:gap-3 min-w-0">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onToggleMobileSidebar}
            className="btn-icon md:hidden"
            aria-label="Buka Menu Navigasi"
          >
            <List size={20} weight="duotone" aria-hidden="true" />
          </Button>

          <div className="flex items-center gap-2 min-w-0">
            <Link href="/" className="list-meta hover:underline">
              {breadcrumb.section}
            </Link>
            <span className="list-meta">/</span>
            <span className="list-title truncate">{breadcrumb.sub}</span>
          </div>
        </div>

        {/* Right: Date & Interactive User Profile Info */}
        <div className="flex items-center gap-3">
          {/* Date Chip */}
          {currentDateStr && (
            <div className="hidden lg:inline-flex">
              <Badge tone="primary">
                <CalendarBlank size={14} weight="duotone" aria-hidden="true" />
                <span>{currentDateStr}</span>
              </Badge>
            </div>
          )}

          <span className="shell-divider hidden lg:block" />

          {/* User Profile Info Trigger (Clickable) */}
          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setIsDropdownOpen((prev) => !prev)}
              aria-expanded={isDropdownOpen}
              aria-haspopup="true"
              className="navbar-trigger"
              title="Klik untuk membuka menu profil & kata sandi"
            >
              <div className="shell-avatar overflow-hidden">
                {user?.avatar || user?.photo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={user.avatar || user.photo} alt="Profil" className="w-full h-full object-cover" />
                ) : (
                  <span>{initials}</span>
                )}
              </div>
              <div className="hidden md:block text-left max-w-40">
                <p className="list-title truncate">{displayName}</p>
                <p className="list-meta truncate">{displayNip}</p>
              </div>
              <CaretDown
                size={14}
                weight="duotone"
                aria-hidden="true"
                className={`transition-transform duration-200 hidden sm:block ${
                  isDropdownOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {/* Floating Popover Menu */}
            {isDropdownOpen && (
              <div className="shell-dropdown">
                {/* Header User Card */}
                <div className="shell-dropdown-head">
                  <div className="flex items-center gap-3">
                    <div className="shell-avatar overflow-hidden">
                      {user?.avatar || user?.photo ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={user.avatar || user.photo} alt="Profil" className="w-full h-full object-cover" />
                      ) : (
                        <span>{initials}</span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="list-title truncate">{displayName}</p>
                      <p className="list-meta truncate">{displayNip}</p>
                      <Badge tone="primary" className="mt-1">{roleName}</Badge>
                    </div>
                  </div>
                </div>

                {/* Quick Actions */}
                <div>
                  <button
                    type="button"
                    onClick={() => handleOpenModal('profile')}
                    className="shell-dropdown-item"
                  >
                    <UserCircle size={18} weight="duotone" className="shrink-0" aria-hidden="true" />
                    <span>Update Profile</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleOpenModal('password')}
                    className="shell-dropdown-item"
                  >
                    <LockKey size={18} weight="duotone" className="shrink-0" aria-hidden="true" />
                    <span>Ubah Password</span>
                  </button>

                  <Link
                    href="/profile"
                    onClick={() => setIsDropdownOpen(false)}
                    className="shell-dropdown-item"
                  >
                    <GearSix size={18} weight="duotone" className="shrink-0" aria-hidden="true" />
                    <span>Pengaturan Akun Lengkap</span>
                  </Link>

                  <button
                    type="button"
                    onClick={() => {
                      setIsDropdownOpen(false);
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
                      setIsDropdownOpen(false);
                      triggerOpenRoleGuide();
                    }}
                    className="shell-dropdown-item"
                  >
                    <BookOpenText size={18} weight="duotone" className="shrink-0" aria-hidden="true" />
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
                    <SignOut size={18} weight="duotone" className="shrink-0" aria-hidden="true" />
                    <span>Keluar (Logout)</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Interactive Profile & Password Modal */}
      <ProfileModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        initialTab={modalTab}
      />

      {/* Logout Confirmation Modal */}
      <ConfirmModal
        isOpen={isLogoutConfirmOpen}
        title="Konfirmasi Keluar Sesi"
        message="Apakah Anda yakin ingin keluar dari sistem e-Rapor? Seluruh sesi aktif di peramban ini akan diakhiri."
        confirmText="Ya, Keluar"
        cancelText="Batal"
        isDanger={true}
        onConfirm={handleLogout}
        onCancel={() => setIsLogoutConfirmOpen(false)}
      />
    </>
  );
}
