'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import {
  Books,
  CaretLeft,
  ChartBar,
  CheckCircle,
  Eye,
  House,
  Newspaper,
  SignOut,
  SquaresFour,
  UserCircle,
  UsersThree,
  Warning,
  X,
} from '@phosphor-icons/react';
import { Button } from '@/components/ui';
import { useAuth } from '@/lib/features/auth/presentation/useAuth';
import { useInactivityTimeout } from '@/hooks/useInactivityTimeout';
import ConfirmModal from './ConfirmModal';

export default function Sidebar({
  mobileOpen = false,
  onCloseMobile = () => {},
  collapsed = false,
  onToggleCollapsed = () => {},
}) {
  const pathname = usePathname();
  const { logout } = useAuth();
  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);

  useInactivityTimeout(() => {
    logout();
  });

  const isCollapsed = collapsed && !mobileOpen;

  const ssoPortalUrl =
    typeof window !== 'undefined' && window.location.hostname.includes('spenspra.com')
      ? 'https://sso.spenspra.com/dashboard'
      : typeof window !== 'undefined' && window.location.hostname.includes('spenspra.sch.id')
        ? 'https://sso.spenspra.sch.id/dashboard'
        : 'http://sso.localhost/dashboard';

  const menuSections = [
    {
      section: 'Utama',
      items: [
        {
          label: 'Dashboard',
          href: '/pustakawan',
          icon: <SquaresFour size={20} weight="duotone" aria-hidden="true" />,
        },
        {
          label: 'Riwayat Pengunjung',
          href: '/pustakawan/absensi',
          icon: <Eye size={20} weight="duotone" aria-hidden="true" />,
        },
        {
          label: 'Riwayat Peminjaman',
          href: '/pustakawan/peminjaman',
          icon: <ChartBar size={20} weight="duotone" aria-hidden="true" />,
        },
        {
          label: 'Berita & Slider',
          href: '/pustakawan/berita',
          icon: <Newspaper size={20} weight="duotone" aria-hidden="true" />,
        },
      ],
    },
    {
      section: 'Sirkulasi & Koleksi',
      items: [
        {
          label: 'Daftar Buku',
          href: '/books',
          icon: <Books size={20} weight="duotone" aria-hidden="true" />,
        },
        {
          label: 'Data Siswa & Guru',
          href: '/members',
          icon: <UsersThree size={20} weight="duotone" aria-hidden="true" />,
        },
        {
          label: 'Tanggungan & Denda',
          href: '/loans/tracking',
          icon: <Warning size={20} weight="duotone" aria-hidden="true" />,
        },
        {
          label: 'Koreksi Literasi & Kuis',
          href: '/reading-insights',
          icon: <CheckCircle size={20} weight="duotone" aria-hidden="true" />,
        },
      ],
    },
    {
      section: 'Pengaturan',
      items: [
        {
          label: 'Akun Pustakawan',
          href: '/pustakawan/akun',
          icon: <UserCircle size={20} weight="duotone" aria-hidden="true" />,
        },
      ],
    },
  ];

  return (
    <>
      {/* Mobile Drawer Backdrop */}
      {mobileOpen && (
        <div
          onClick={onCloseMobile}
          className="sidebar-backdrop md:hidden"
          aria-hidden="true"
        />
      )}

      {/* Main Sidebar */}
      <aside
        id="app-sidebar"
        aria-label="Menu utama"
        className={`app-sidebar sidebar-panel fixed md:sticky top-0 left-0 z-40 md:z-30 w-64 md:w-[var(--sidebar-w)] h-screen flex flex-col justify-between shrink-0 select-none transition-transform duration-200 ease-in-out ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        }`}
      >
        <div className="flex flex-col flex-1 min-h-0">
          {/* Header Branding */}
          <div className="sidebar-brand shrink-0">
            <Link
              href="/pustakawan"
              onClick={onCloseMobile}
              className="sidebar-brand-link flex items-center gap-3 min-w-0"
            >
              <div className="sidebar-logo">
                <Image
                  src="/image/new_logo_prambon.png"
                  alt="Logo SMPN 1 Prambon"
                  width={34}
                  height={34}
                  className="w-full h-full object-contain"
                  priority
                />
              </div>
              <div className={isCollapsed ? 'hidden' : 'min-w-0'}>
                <h1 className="sidebar-title truncate">SMPN 1 PRAMBON</h1>
                <p className="sidebar-subtitle truncate">Perpustakaan Digital</p>
              </div>
            </Link>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onToggleCollapsed}
              className="btn-icon hidden md:inline-flex shrink-0"
              aria-label={isCollapsed ? 'Perbesar menu' : 'Perkecil menu'}
              aria-expanded={!isCollapsed}
              title={isCollapsed ? 'Perbesar menu' : 'Perkecil menu'}
            >
              <CaretLeft
                size={20}
                weight="duotone"
                aria-hidden="true"
                className={`transition-transform duration-200 ${isCollapsed ? 'rotate-180' : ''}`}
              />
            </Button>

            {/* Mobile Close Button */}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onCloseMobile}
              className="btn-icon md:hidden shrink-0"
              aria-label="Tutup Menu"
            >
              <X size={20} weight="duotone" aria-hidden="true" />
            </Button>
          </div>

          {/* Navigation Items */}
          <nav className="sidebar-nav sidebar-section-nav flex-1 overflow-y-auto">
            {menuSections.map((section) => (
              <div key={section.section}>
                {!isCollapsed && (
                  <p className="sidebar-section-label">{section.section}</p>
                )}
                <div className="space-y-1">
                  {section.items.map((item) => {
                    const isActive =
                      item.href === '/pustakawan'
                        ? pathname === '/pustakawan'
                        : pathname === item.href ||
                          (item.href !== '/' && pathname.startsWith(item.href));

                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        target={item.isExternal ? '_blank' : undefined}
                        onClick={onCloseMobile}
                        aria-current={isActive ? 'page' : undefined}
                        aria-label={item.label}
                        title={isCollapsed ? item.label : undefined}
                        className={`sidebar-link ${isActive ? 'is-active' : ''} ${
                          isCollapsed ? '!justify-center !px-0' : ''
                        }`.trim()}
                      >
                        <span className="sidebar-link__icon" aria-hidden="true">
                          {item.icon}
                        </span>
                        {!isCollapsed && (
                          <span className="sidebar-link-label truncate">{item.label}</span>
                        )}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </div>

        {/* Footer Navigation & Logout */}
        <div className="sidebar-footer p-3 border-t border-[var(--border)] shrink-0 space-y-2">
          <Button
            href={ssoPortalUrl}
            variant="secondary"
            size="sm"
            className="w-full"
            title="Kembali ke Portal Utama SSO"
            aria-label="Portal Layanan SSO"
            startIcon={<House size={20} weight="duotone" aria-hidden="true" />}
          >
            {!isCollapsed ? <span className="sidebar-footer-label">Portal Layanan SSO</span> : ''}
          </Button>

          <Button
            type="button"
            variant="danger"
            size="sm"
            onClick={() => setIsLogoutConfirmOpen(true)}
            aria-label="Keluar Sesi"
            title="Keluar Sesi"
            className="w-full"
            startIcon={<SignOut size={20} weight="duotone" aria-hidden="true" />}
          >
            {!isCollapsed ? <span className="sidebar-footer-label">Keluar Sesi</span> : ''}
          </Button>
        </div>

        {/* Logout Confirmation Modal */}
        <ConfirmModal
          isOpen={isLogoutConfirmOpen}
          title="Konfirmasi Keluar Sesi"
          message="Apakah Anda yakin ingin keluar dari sistem Perpustakaan? Sesi aktif di peramban ini akan diakhiri."
          confirmText="Ya, Keluar"
          cancelText="Batal"
          isDanger={true}
          onConfirm={logout}
          onCancel={() => setIsLogoutConfirmOpen(false)}
        />
      </aside>
    </>
  );
}
