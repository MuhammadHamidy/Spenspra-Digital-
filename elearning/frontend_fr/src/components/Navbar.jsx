'use client';

import React, { useState, useEffect, useRef, Suspense } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import {
  CalendarBlank,
  CaretDown,
  Gear,
  List,
  Lock,
  SignOut,
  User,
} from '@phosphor-icons/react';
import { Badge, Button } from '@/components/ui';
import { tokenStorage } from '@/lib/common/tokenStorage';
import { getChannelMeta, normalizeChannel } from '@/lib/features/cbtChannels/channelConfig';
import ProfileModal from './ProfileModal';
import ConfirmModal from './ConfirmModal';

function NavbarContent({ onToggleMobileSidebar = () => {} }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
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

  const activeChannel = normalizeChannel(searchParams?.get('channel') || '');
  const activeChannelMeta = activeChannel ? getChannelMeta(activeChannel) : null;

  const getBreadcrumb = () => {
    if (pathname === '/') return { section: 'Spenspra Belajar', sub: 'Ringkasan 4 Kanal CBT & LMS' };
    if (pathname.startsWith('/sso/callback')) return { section: 'Autentikasi SSO', sub: 'Menyelesaikan Autentikasi' };
    if (pathname.startsWith('/materi')) return { section: 'Spenspra Belajar', sub: 'Daftar Materi Pembelajaran' };
    if (pathname.startsWith('/tugas')) return { section: 'Spenspra Belajar', sub: 'Daftar Penugasan & PR' };
    if (pathname.includes('/ujian/') && pathname.includes('/run')) return { section: 'e-Ujian CBT', sub: 'Pengerjaan Ujian (Proctoring Aktif)' };
    if (pathname.startsWith('/ujian')) {
      return {
        section: activeChannelMeta ? activeChannelMeta.label : 'e-Ujian CBT',
        sub: activeChannelMeta?.requiresProctor ? 'Jadwal & Token Pengawas (Proktor)' : 'Jadwal & Token Ujian',
      };
    }
    if (pathname.startsWith('/guru/materi')) return { section: 'Spenspra Belajar', sub: 'Kelola Materi Kelas' };
    if (pathname.startsWith('/guru/tugas')) return { section: 'Spenspra Belajar', sub: 'Bank Tugas & Penilaian' };
    if (pathname.startsWith('/guru/ujian')) {
      return {
        section: activeChannelMeta ? activeChannelMeta.label : 'Bank Soal & Jadwal CBT',
        sub: activeChannelMeta?.requiresProctor ? 'Kanal Terawasi Proktor & PIN' : 'Kelola Soal & Jadwal',
      };
    }
    if (pathname.startsWith('/guru/monitoring')) {
      return {
        section: activeChannelMeta
          ? `${activeChannelMeta.label}${activeChannelMeta.requiresProctor ? ' (Proktor)' : ''}`
          : 'e-Ujian CBT',
        sub: 'Live Proctoring & Nilai',
      };
    }
    if (pathname.startsWith('/profile')) return { section: 'Pengaturan', sub: 'Profil Akun' };
    return { section: 'Spenspra Belajar', sub: 'SMP Negeri 1 Prambon' };
  };

  const breadcrumb = getBreadcrumb();
  const roleStr = String(user?.roleName || user?.role || user?.role_id || '').toUpperCase();
  const isSiswa = roleStr.includes('SISWA') || roleStr.includes('STUDENT');
  const isKepalaSekolah = roleStr.includes('KEPALA');
  const isAdmin = roleStr.includes('ADMIN') || roleStr === 'SUPER_ADMIN';

  const displayName = user?.fullName || user?.full_name || (isSiswa ? 'Siswa Belajar' : isKepalaSekolah ? 'Kepala Sekolah' : isAdmin ? 'Administrator LMS' : user?.username || 'Guru Pengampu');
  const displayNip = user?.nimNip || user?.nim_nip || user?.nip || (isSiswa ? `Kelas ${user?.className || user?.class_name || '7A'}` : isKepalaSekolah ? 'Kepala Sekolah SMPN 1 Prambon' : isAdmin ? 'Akses Administrator' : 'Akses SSO Sekolah');
  const roleName = isSiswa ? 'Siswa' : isKepalaSekolah ? 'Kepala Sekolah' : isAdmin ? 'Admin LMS' : (user?.roleName || user?.role_name || 'Guru Pengampu');

  const handleOpenModal = (tab) => {
    setModalTab(tab);
    setIsModalOpen(true);
    setIsDropdownOpen(false);
  };

  const handleLogout = () => {
    try {
      tokenStorage.clear();
      sessionStorage.clear();
      localStorage.clear();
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
      <header className="navbar-bar">
        {/* Left: Hamburger (Mobile) & Breadcrumbs */}
        <div className="flex items-center gap-3 min-w-0">
          <Button
            variant="ghost"
            onClick={onToggleMobileSidebar}
            className="btn-icon md:hidden"
            aria-label="Buka Menu Navigasi"
          >
            <List size={20} weight="duotone" aria-hidden="true" />
          </Button>

          <div className="topbar-title">
            <Link href="/" className="list-meta">
              {breadcrumb.section}
            </Link>
            <span className="hint">/</span>
            <span className="list-title truncate max-w-40 sm:max-w-none">{breadcrumb.sub}</span>
          </div>
        </div>

        {/* Right: Date & Interactive User Profile Info */}
        <div className="flex items-center gap-3 sm:gap-4 shrink-0">
          {/* Date Chip */}
          {currentDateStr && (
            <Badge tone="primary" className="hidden lg:inline-flex">
              <CalendarBlank size={14} weight="duotone" aria-hidden="true" className="shrink-0" />
              <span>{currentDateStr}</span>
            </Badge>
          )}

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
                  <User size={16} weight="duotone" aria-hidden="true" />
                )}
              </div>
              <div className="hidden md:block text-left max-w-40 min-w-0">
                <p className="list-title leading-tight truncate">
                  {displayName}
                </p>
                <p className="hint truncate">
                  {displayNip}
                </p>
              </div>
              {/* Chevron icon */}
              <CaretDown
                size={14}
                weight="bold"
                aria-hidden="true"
                className={`hidden sm:block transition-transform duration-200 ${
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
                        <User size={16} weight="duotone" aria-hidden="true" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="list-title truncate">
                        {displayName}
                      </p>
                      <p className="list-meta truncate">
                        {displayNip}
                      </p>
                      <div>
                        <Badge tone="primary">{roleName}</Badge>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Quick Actions */}
                <div className="py-1">
                  <button
                    type="button"
                    onClick={() => handleOpenModal('profile')}
                    className="shell-dropdown-item"
                  >
                    <User size={16} weight="duotone" aria-hidden="true" className="shrink-0" />
                    <span>Update Profile</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleOpenModal('password')}
                    className="shell-dropdown-item"
                  >
                    <Lock size={16} weight="duotone" aria-hidden="true" className="shrink-0" />
                    <span>Ubah Password</span>
                  </button>

                  <Link
                    href="/profile"
                    onClick={() => setIsDropdownOpen(false)}
                    className="shell-dropdown-item"
                  >
                    <Gear size={16} weight="duotone" aria-hidden="true" className="shrink-0" />
                    <span>Pengaturan Akun Lengkap</span>
                  </Link>
                </div>

                {/* Divider & Logout */}
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      setIsDropdownOpen(false);
                      setIsLogoutConfirmOpen(true);
                    }}
                    className="shell-dropdown-item is-danger"
                  >
                    <SignOut size={16} weight="duotone" aria-hidden="true" className="shrink-0" />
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
        message="Apakah Anda yakin ingin keluar dari sistem e-Learning? Seluruh sesi aktif di peramban ini akan diakhiri."
        confirmText="Ya, Keluar"
        cancelText="Batal"
        isDanger={true}
        onConfirm={handleLogout}
        onCancel={() => setIsLogoutConfirmOpen(false)}
      />
    </>
  );
}

export default function Navbar({ onToggleMobileSidebar = () => {} }) {
  return (
    <Suspense fallback={<header className="navbar-bar" />}>
      <NavbarContent onToggleMobileSidebar={onToggleMobileSidebar} />
    </Suspense>
  );
}
