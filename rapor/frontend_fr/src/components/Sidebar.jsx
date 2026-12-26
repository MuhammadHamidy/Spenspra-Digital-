'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useSearchParams } from 'next/navigation';
import {
  CaretDown,
  CaretLeft,
  ChartBar,
  CheckCircle,
  ClipboardText,
  FileText,
  GearSix,
  House,
  Lock,
  NotePencil,
  Printer,
  ShieldCheck,
  SquaresFour,
  X,
} from '@phosphor-icons/react';
import { SidebarSubItem } from '@/components/ui';
import { tokenStorage } from '@/lib/common/tokenStorage';
function SidebarContent({
  mobileOpen = false,
  onCloseMobile = () => {},
  collapsed = false,
  onToggleCollapsed = () => {},
  portalHref = 'http://sso.localhost/guru',
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [user, setUser] = useState(null);

  // State untuk mengontrol dropdown sub-menu yang terbuka
  const [openSubMenus, setOpenSubMenus] = useState({
    monitoring: true,
    penilaian: true,
    supervisi: true,
  });

  const toggleSubMenu = (menuKey) => {
    setOpenSubMenus((prev) => ({
      ...prev,
      [menuKey]: !prev[menuKey],
    }));
  };

  useEffect(() => {
    const currentUser = tokenStorage.getUser();
    setUser(currentUser);
  }, []);

  const role = String(user?.roleName || user?.role || '').toUpperCase();
  const isAdmin = role.includes('ADMIN') || role === 'SUPER_ADMIN';
  const isKepalaSekolah = role.includes('KEPALA');
  const isGuru = !isAdmin && !isKepalaSekolah;
  const isWalas = isAdmin || isKepalaSekolah || Boolean(user?.className || user?.class_name);

  const currentTab = searchParams ? searchParams.get('tab') : null;
  const isCollapsed = collapsed && !mobileOpen;

  // Helper check status aktif
  const isItemActive = (item) => {
    if (item.subItems) {
      return item.subItems.some((sub) => isSubItemActive(sub));
    }
    if (item.href === '/') return pathname === '/';
    return pathname === item.href || (item.href !== '/' && pathname.startsWith(item.href));
  };

  const isSubItemActive = (sub) => {
    if (sub.tab) {
      const activeTabName = currentTab ? currentTab.toUpperCase() : 'TEACHERS';
      return pathname.startsWith('/admin/monitoring') && activeTabName === sub.tab.toUpperCase();
    }
    return pathname === sub.href;
  };

  // Menu untuk GURU
  const teacherMenuSections = [
    {
      section: 'Portal',
      items: [
        {
          label: 'Portal Guru',
          href: portalHref,
          external: true,
          icon: <House size={20} weight="duotone" aria-hidden="true" />,
        },
      ],
    },
    {
      section: 'Utama',
      items: [
        {
          label: 'Dashboard',
          href: '/',
          icon: <SquaresFour size={20} weight="duotone" aria-hidden="true" />,
        },
      ],
    },
    {
      section: 'Penilaian e-Rapor',
      items: [
        {
          label: 'Input Nilai PTS',
          href: '/penilaian/pts',
          icon: <NotePencil size={20} weight="duotone" aria-hidden="true" />,
        },
        {
          label: 'Input Nilai UAS',
          href: '/penilaian/uas',
          icon: <FileText size={20} weight="duotone" aria-hidden="true" />,
        },
        {
          label: 'Nilai Komponen',
          href: '/penilaian/komponen',
          icon: <ChartBar size={20} weight="duotone" aria-hidden="true" />,
        },
        {
          label: 'Hasil TKA',
          href: '/penilaian/tka',
          icon: <CheckCircle size={20} weight="duotone" aria-hidden="true" />,
        },
      ],
    },
    {
      section: 'Perwalian',
      items: [
        {
          label: 'Wali Kelas',
          href: '/wali-kelas',
          icon: <ClipboardText size={20} weight="duotone" aria-hidden="true" />,
        },
      ],
    },
  ];

  // Menu Administrator (Admin e-Rapor)
  const adminMenuSections = [
    {
      section: 'Utama',
      items: [
        {
          label: 'Dashboard',
          href: '/',
          icon: <SquaresFour size={20} weight="duotone" aria-hidden="true" />,
        },
      ],
    },
    {
      section: 'Administrasi Pusat',
      items: [
        {
          label: 'Panel Admin SSO',
          href: `${portalHref.replace(/\/(guru|siswa|admin.*)?$/, '')}/admin/erapor/subjects`,
          external: true,
          icon: <GearSix size={20} weight="duotone" aria-hidden="true" />,
        },
        {
          label: 'Rekapitulasi Nilai Walas',
          href: '/wali-kelas',
          icon: <ClipboardText size={20} weight="duotone" aria-hidden="true" />,
        },
      ],
    },
  ];

  // Menu untuk KEPALA SEKOLAH
  const kepalaSekolahMenuSections = [
    {
      section: 'Portal',
      items: [
        {
          label: 'Dashboard Kepsek',
          href: portalHref,
          external: true,
          icon: <House size={20} weight="duotone" aria-hidden="true" />,
        },
      ],
    },
    {
      section: 'Utama',
      items: [
        {
          label: 'Dashboard',
          href: '/',
          icon: <SquaresFour size={20} weight="duotone" aria-hidden="true" />,
        },
      ],
    },
    {
      section: 'Supervisi Eksekutif',
      items: [
        {
          key: 'supervisi',
          label: 'Monitoring & Pengesahan',
          href: '/admin/monitoring',
          icon: <ShieldCheck size={20} weight="duotone" aria-hidden="true" />,
          subItems: [
            {
              label: 'Progres Nilai & Tenggat Guru',
              href: '/admin/monitoring?tab=TEACHERS',
              tab: 'TEACHERS',
            },
            {
              label: 'Matriks Kelengkapan Rombel',
              href: '/admin/monitoring?tab=MATRIX',
              tab: 'MATRIX',
            },
            {
              label: 'Pengesahan Tanda Tangan Digital',
              href: '/admin/monitoring?tab=ENDORSEMENTS',
              tab: 'ENDORSEMENTS',
            },
          ],
        },
        {
          label: 'Rekap & Cetak Rapor',
          href: '/admin/rekap',
          icon: <Printer size={20} weight="duotone" aria-hidden="true" />,
        },
      ],
    },
  ];

  let menuSections = teacherMenuSections;
  if (isKepalaSekolah) {
    menuSections = kepalaSekolahMenuSections;
  } else if (isAdmin) {
    menuSections = adminMenuSections;
  }

  return (
    <>
      {/* Mobile Backdrop Overlay */}
      {mobileOpen && (
        <div onClick={onCloseMobile} className="sidebar-backdrop md:hidden" />
      )}

      {/* Sidebar Container */}
      <aside
        data-collapsed={isCollapsed ? 'true' : 'false'}
        className={`app-sidebar sidebar-panel fixed md:sticky md:top-4 top-0 inset-y-0 left-0 z-50 md:z-30 w-72 md:w-[var(--sidebar-w)] flex flex-col justify-between min-h-screen md:h-[calc(100vh-2rem)] md:min-h-0 shrink-0 select-none transition-transform duration-300 ease-in-out ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        }`}
      >
        <div className="overflow-y-auto flex-1">
          <div className="sidebar-brand">
            <div className="flex items-center gap-3 min-w-0">
              <div className="sidebar-logo">
                <Image
                  src="/image/new_logo_prambon.png"
                  alt="Logo SMP Negeri 1 Prambon"
                  width={36}
                  height={36}
                  className="object-contain w-full h-full"
                  priority
                />
              </div>
              <div className={isCollapsed ? 'hidden' : 'min-w-0'}>
                <h1 className="sidebar-title truncate">SMPN 1 PRAMBON</h1>
                <p className="sidebar-subtitle truncate">e-Rapor Spenspra</p>
              </div>
            </div>

            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Tutup menu"
              className="sidebar-toggle md:hidden"
            >
              <X size={20} weight="duotone" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onToggleCollapsed}
              aria-label={isCollapsed ? 'Perbesar menu' : 'Perkecil menu'}
              aria-expanded={!isCollapsed}
              title={isCollapsed ? 'Perbesar menu' : 'Perkecil menu'}
              className="sidebar-toggle hidden md:inline-flex"
            >
              <CaretLeft
                size={20}
                weight="duotone"
                aria-hidden="true"
                className={`transition-transform duration-200 ${isCollapsed ? 'rotate-180' : ''}`}
              />
            </button>
          </div>

          {/* Navigation Sections */}
          <nav className="sidebar-nav">
            {menuSections.map((sec, idx) => (
              <div key={idx}>
                {!isCollapsed && <p className="sidebar-section-label">{sec.section}</p>}
                <div className="space-y-1">
                  {sec.items.map((item) => {
                    const hasSub = Array.isArray(item.subItems) && item.subItems.length > 0;
                    const active = isItemActive(item);
                    const isOpen = hasSub && openSubMenus[item.key || item.label.toLowerCase()];

                    if (item.external) {
                      return (
                        <a
                          key={item.label}
                          href={item.href}
                          onClick={onCloseMobile}
                          aria-label={isCollapsed ? item.label : undefined}
                          title={isCollapsed ? item.label : undefined}
                          className="sidebar-link"
                        >
                          <span className="sidebar-link__icon" aria-hidden="true">
                            {item.icon}
                          </span>
                          {!isCollapsed && <span className="truncate">{item.label}</span>}
                        </a>
                      );
                    }

                    if (hasSub) {
                      return (
                        <div key={item.key || item.label} className="relative space-y-1">
                          <button
                            type="button"
                            onClick={() => toggleSubMenu(item.key || item.label.toLowerCase())}
                            aria-label={isCollapsed ? item.label : undefined}
                            aria-expanded={isOpen}
                            title={isCollapsed ? item.label : undefined}
                            className={`sidebar-link ${active ? 'is-active' : ''}`}
                          >
                            <span className="sidebar-link__icon" aria-hidden="true">
                              {item.icon}
                            </span>
                            {!isCollapsed && <span className="truncate">{item.label}</span>}
                            <CaretDown
                              size={14}
                              weight="bold"
                              aria-hidden="true"
                              className={`sidebar-link__chevron transition-transform duration-200 ${
                                isOpen ? 'rotate-180' : ''
                              } ${isCollapsed ? 'hidden' : ''}`}
                            />
                          </button>

                          {isOpen && (
                            <div className={`sidebar-sublist ${isCollapsed ? 'is-flyout' : ''}`}>
                              {item.subItems.map((sub) => {
                                const subActive = isSubItemActive(sub);
                                return (
                                  <SidebarSubItem
                                    key={sub.href}
                                    label={sub.label}
                                    href={sub.href}
                                    active={subActive}
                                    onClick={onCloseMobile}
                                  />
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    }

                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={onCloseMobile}
                        aria-label={isCollapsed ? item.label : undefined}
                        title={isCollapsed ? item.label : undefined}
                        className={`sidebar-link ${active ? 'is-active' : ''}`}
                      >
                        <span className="sidebar-link__icon" aria-hidden="true">
                          {item.icon}
                        </span>
                        {!isCollapsed && <span className="truncate">{item.label}</span>}
                        {item.isWalasOnly && !isWalas && (
                          <span className="sidebar-lock ml-auto">
                            <Lock size={12} weight="duotone" aria-hidden="true" />
                            <span>Terkunci</span>
                          </span>
                        )}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </div>
      </aside>
    </>
  );
}

export default function Sidebar(props) {
  return (
    <Suspense fallback={<aside className="app-sidebar hidden md:block" aria-hidden="true" />}>
      <SidebarContent {...props} />
    </Suspense>
  );
}
