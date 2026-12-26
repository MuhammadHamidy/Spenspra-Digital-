'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { Compass, List, SignIn, User, X } from '@phosphor-icons/react';
import { Button } from '@/components/ui';
import ProfileMenu from './ProfileMenu';
import { redirectToSsoLogin } from '@/lib/features/beranda/ssoHelper';
import { triggerRestartTour } from '@/components/OnboardingTour';

export default function Navbar({ user }) {
  const pathname = usePathname() || '/';
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const userRole = (user?.peran || user?.roleName || user?.role || '').toUpperCase();
  const isGuest = !user || !userRole;
  const isLibrarianOrAdmin =
    userRole === 'PUSTAKAWAN' ||
    userRole === 'ADMIN_PERPUS' ||
    userRole === 'ADMIN' ||
    userRole === 'SUPER_ADMIN';
  const isTeacher = userRole === 'GURU' || userRole === 'WALI_KELAS';

  const visibleNavLinks = isGuest
    ? [
        {
          name: 'Beranda',
          href: '/',
          isActive: (path) => path === '/',
        },
        {
          name: 'Bibliografi',
          href: '/bibliografi',
          isActive: (path) => path.startsWith('/bibliografi'),
        },
        {
          name: 'Karya Siswa',
          href: '/karya-tulis',
          isActive: (path) => path.startsWith('/karya-tulis'),
        },
      ]
    : isLibrarianOrAdmin
      ? [
          {
            name: 'Panel Pustakawan',
            href: '/pustakawan',
            isActive: (path) => path.startsWith('/pustakawan'),
          },
          {
            name: 'Bibliografi',
            href: '/bibliografi',
            isActive: (path) => path.startsWith('/bibliografi'),
          },
          {
            name: 'Presensi Kunjungan',
            href: '/absensi',
            isActive: (path) => path.startsWith('/absensi') || path.startsWith('/riwayat-kunjungan'),
          },
          {
            name: 'Karya Siswa & Guru',
            href: '/karya-tulis',
            isActive: (path) => path.startsWith('/karya-tulis'),
          },
          {
            name: 'Koreksi Literasi & Kuis',
            href: '/reading-insights',
            isActive: (path) => path.startsWith('/reading-insights'),
          },
        ]
      : isTeacher
        ? [
            {
              name: 'Beranda',
              href: '/',
              isActive: (path) => path === '/',
            },
            {
              name: 'Bibliografi',
              href: '/bibliografi',
              isActive: (path) => path.startsWith('/bibliografi'),
            },
            {
              name: 'Bookmark',
              href: '/bookmark',
              isActive: (path) => path.startsWith('/bookmark'),
            },
            {
              name: 'Presensi Kunjungan',
              href: '/absensi',
              isActive: (path) => path.startsWith('/absensi') || path.startsWith('/riwayat-kunjungan'),
            },
            {
              name: 'Karya Siswa & Guru',
              href: '/karya-tulis',
              isActive: (path) => path.startsWith('/karya-tulis'),
            },
            {
              name: 'Koreksi Literasi & Kuis',
              href: '/reading-insights',
              isActive: (path) => path.startsWith('/reading-insights'),
            },
          ]
        : [
            {
              name: 'Beranda',
              href: '/',
              isActive: (path) => path === '/',
            },
            {
              name: 'Bibliografi',
              href: '/bibliografi',
              isActive: (path) => path.startsWith('/bibliografi'),
            },
            {
              name: 'Bookmark',
              href: '/bookmark',
              isActive: (path) => path.startsWith('/bookmark'),
            },
            {
              name: 'Peminjaman Buku',
              href: '/peminjaman',
              isActive: (path) => path.startsWith('/peminjaman') || path.startsWith('/pinjam'),
            },
            {
              name: 'Tugas Literasi',
              href: '/tugas-literasi',
              isActive: (path) => path.startsWith('/tugas-literasi'),
            },
            {
              name: 'Karya Siswa',
              href: '/karya-tulis',
              isActive: (path) => path.startsWith('/karya-tulis'),
            },
          ];

  return (
    <header className="portal-topbar relative z-40 bg-transparent border-b-0">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 min-h-[72px] flex items-center justify-between gap-4">
        {/* Left: Logo SMPN 1 Prambon Sidoarjo */}
        <Link href="/" className="flex items-center gap-3 group shrink-0">
          <div className="w-11 h-11 relative shrink-0">
            <Image
              src="/image/new_logo_prambon.png"
              alt="Logo SMPN 1 Prambon"
              width={44}
              height={44}
              className="w-full h-full object-contain group-hover:scale-105 transition-transform"
              priority
            />
          </div>
        </Link>

        {/* Center: Navigation Links */}
        <nav
          id="portal-navigation"
          className={`hidden md:flex items-center gap-6 ${mobileNavOpen ? 'mobile-nav-open' : ''}`}
          aria-label="Navigasi utama"
        >
          {visibleNavLinks.map((item) => {
            const isActive = item.isActive(pathname);
            return (
              <Link
                key={item.name}
                href={item.href}
                onClick={() => setMobileNavOpen(false)}
                className={`text-sm py-2 transition-colors whitespace-nowrap border-b-2 ${
                  isActive
                    ? 'text-[var(--primary)] font-semibold border-[var(--primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--primary)] font-medium border-transparent'
                }`}
              >
                {item.name}
              </Link>
            );
          })}
        </nav>

        {/* Right: Mobile Toggle & Account Trigger */}
        <div className="relative flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setMobileNavOpen((open) => !open)}
            className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--primary)] hover:bg-[var(--primary-soft)] transition-colors md:hidden cursor-pointer"
            aria-label={mobileNavOpen ? 'Tutup Menu' : 'Buka Menu'}
            aria-expanded={mobileNavOpen}
            aria-controls="portal-navigation"
          >
            {mobileNavOpen ? (
              <X size={20} weight="duotone" aria-hidden="true" />
            ) : (
              <List size={20} weight="duotone" aria-hidden="true" />
            )}
          </button>

          {user ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                className="w-10 h-10 rounded-full bg-[var(--primary)] text-[var(--surface)] hover:bg-[var(--primary-hover)] flex items-center justify-center overflow-hidden transition-colors cursor-pointer"
                title={user.nama || 'Akun Siswa'}
                aria-label="Menu Akun Siswa"
                aria-expanded={menuOpen}
              >
                {user.foto ? (
                  <Image
                    src={user.foto}
                    alt={user.nama || 'Foto Siswa'}
                    width={40}
                    height={40}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <User size={20} weight="duotone" aria-hidden="true" />
                )}
              </button>
              <ProfileMenu user={user} isOpen={menuOpen} onClose={() => setMenuOpen(false)} />
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => triggerRestartTour()}
                startIcon={<Compass size={16} weight="duotone" aria-hidden="true" />}
                title="Panduan Pengunjung"
                aria-label="Panduan Pengunjung"
              >
                <span className="hidden sm:inline">Panduan</span>
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => redirectToSsoLogin()}
                startIcon={<SignIn size={16} weight="duotone" aria-hidden="true" />}
                title="Masuk Akun Siswa (SSO)"
                aria-label="Masuk Akun Siswa"
              >
                Masuk
              </Button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
