'use client';

import React, { useState, Suspense } from 'react';
import Image from 'next/image';
import { usePathname, useSearchParams } from 'next/navigation';
import {
  BookBookmark,
  BookOpenText,
  CalendarCheck,
  FolderOpen,
  House,
  IdentificationCard,
  ShieldCheck,
  SquaresFour,
  UserCircle,
} from '@phosphor-icons/react';
import { useAuth } from '@/lib/features/auth/presentation/useAuth';
import { getRole } from '@/lib/access/portalAccess';
import { resolveAdminMenuHref } from '@/lib/features/adminAccess/crossAppUrl';
import { SidebarItem, SidebarSubItem } from '@/components/ui/SidebarItem';

const FALLBACK_ADMIN_MENUS = [
  {
    code: 'sso_identity',
    label: 'Identitas & Akses SSO',
    sub_menus: [
      { code: 'master_rombel', label: 'Rombongan Belajar', href: '/admin/master-data?tab=rombel', target_app: 'sso' },
      { code: 'master_siswa', label: 'Data Siswa', href: '/admin/master-data?tab=siswa', target_app: 'sso' },
      { code: 'master_guru', label: 'Guru & GTK', href: '/admin/master-data?tab=guru_staf', target_app: 'sso' },
      { code: 'master_semester', label: 'T.A & Semester', href: '/admin/master-data?tab=semester', target_app: 'sso' },
      { code: 'jabatan_sekolah', label: 'Struktur Jabatan Sekolah', href: '/admin/jabatan', target_app: 'sso' },
      { code: 'kalender_pendidikan', label: 'Kalender Pendidikan', href: '/admin/kalender', target_app: 'sso' },
      { code: 'class_promotion', label: 'Kenaikan Kelas & Mutasi', href: '/admin/promotions', target_app: 'sso' },
      { code: 'app_access', label: 'Akses Aplikasi', href: '/admin/app-access', target_app: 'sso' },
      { code: 'barcodes', label: 'Kartu QR / Barcode', href: '/students', target_app: 'sso' },
      { code: 'import_excel', label: 'Import Excel', href: '/admin/import', target_app: 'sso' },
      { code: 'audit_log', label: 'Audit Log', href: '/admin/audit-log', target_app: 'sso' },
    ],
  },
  {
    code: 'akademik_rapor',
    label: 'Pengelolaan e-Rapor',
    sub_menus: [
      { code: 'rapor_teachers', label: 'Penetapan Wali Kelas', href: '/admin/erapor/teachers', target_app: 'sso' },
      { code: 'rapor_classes', label: 'Pengampu Mata Pelajaran', href: '/admin/erapor/schedule', target_app: 'sso' },
      { code: 'rapor_courses', label: 'Mata Pelajaran Rapor', href: '/admin/erapor/subjects', target_app: 'sso' },
      { code: 'rapor_monitoring', label: 'Monitoring & Pengesahan', href: '/admin/erapor/monitoring', target_app: 'sso' },
      { code: 'rapor_komponen', label: 'Nilai Akhir Komponen', href: '/admin/erapor/komponen', target_app: 'sso' },
      { code: 'rapor_walas', label: 'Rekapitulasi Nilai Walas', href: '/admin/erapor/wali-kelas', target_app: 'sso' },
      { code: 'rapor_backup', label: 'Backup & Restore Data', href: '/admin/erapor/backup', target_app: 'sso' },
    ],
  },
];

const HIDDEN_ADMIN_MENU_CODES = new Set(['cbt_proktor', 'perpus_literasi']);

const SIDEBAR_ICONS = {
  home: House,
  hub: SquaresFour,
  sso_identity: IdentificationCard,
  akademik_rapor: BookOpenText,
  kurikulum_presensi: CalendarCheck,
  kesiswaan_bk: ShieldCheck,
  profile: UserCircle,
  docs: BookBookmark,
};

function SidebarGlyph({ code }) {
  const IconComp = SIDEBAR_ICONS[code] || FolderOpen;
  return <IconComp size={20} weight="duotone" aria-hidden="true" />;
}

function SidebarContent({ mobileOpen = false, desktopOpen = true, onCloseMobile = () => {}, access = null }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const role = getRole(user);
  const isAdmin = role === 'ADMIN';

  const [openGroups, setOpenGroups] = useState({
    sso_identity: true,
    akademik_rapor: true,
    kurikulum_presensi: false,
    kesiswaan_bk: false,
  });

  const toggleGroup = (code) => {
    setOpenGroups((prev) => ({ ...prev, [code]: !prev[code] }));
  };

  const currentTab = searchParams ? searchParams.get('tab') : null;
  const currentSection = searchParams ? searchParams.get('section') : null;

  const rawMenus =
    Array.isArray(access?.menus) && access.menus.length > 0
      ? access.menus
      : isAdmin
      ? FALLBACK_ADMIN_MENUS
      : [];
  const menus = rawMenus.filter((mod) => !HIDDEN_ADMIN_MENU_CODES.has(mod?.code));

  const isSubMenuActive = (sub) => {
    if (!sub) return false;
    if (sub.target_app && sub.target_app !== 'sso') {
      const appParam = searchParams ? searchParams.get('app') : null;
      const pathParam = searchParams ? searchParams.get('path') : null;
      return pathname === '/admin/modul' && appParam === sub.target_app && pathParam === sub.href;
    }
    if (sub.href.includes('?tab=')) {
      const [basePath, targetTab] = sub.href.split('?tab=');
      const defaultTab = basePath.includes('/monitoring') ? 'TEACHERS' : 'rombel';
      return pathname.startsWith(basePath) && (currentTab || defaultTab).toLowerCase() === targetTab.toLowerCase();
    }
    if (sub.href.includes('?section=')) {
      const targetSec = sub.href.split('?section=')[1];
      return pathname.startsWith('/admin/hub') && currentSection === targetSec;
    }
    return pathname === sub.href || pathname.startsWith(`${sub.href}/`);
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="sidebar-backdrop md:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`app-sidebar sidebar-panel fixed inset-y-0 left-0 z-50 flex h-dvh w-[260px] shrink-0 select-none flex-col justify-between transition-transform duration-300 ease-in-out ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        } ${desktopOpen ? 'md:sticky md:top-0 md:h-dvh md:translate-x-0' : 'md:hidden'}`}
      >
        <div className="flex-1 overflow-y-auto">
          {/* Brand Header */}
          <div className="sidebar-brand">
            <div className="flex items-center gap-3 min-w-0">
              <div className="sidebar-logo">
                <Image
                  src="/image/new_logo_prambon.png"
                  alt="Logo SMP Negeri 1 Prambon"
                  width={36}
                  height={36}
                  className="h-full w-full object-contain"
                  priority
                />
              </div>
              <div className="min-w-0">
                <h1 className="sidebar-title truncate">
                  SMPN 1 PRAMBON
                </h1>
                <p className="sidebar-subtitle truncate">
                  Unified Admin Hub
                </p>
              </div>
            </div>
          </div>

          {/* Navigation Menus */}
          <nav className="sidebar-nav">
            {/* Section: Utama */}
            <div>
              <p className="sidebar-section-label">Utama</p>
              <div className="space-y-1">
                {isAdmin && (
                  <SidebarItem
                    href="/superadmin"
                    onClick={onCloseMobile}
                    active={pathname === '/superadmin' || pathname === '/'}
                    icon={<SidebarGlyph code="home" />}
                    label="Beranda Admin"
                  />
                )}

                <SidebarItem
                  href="/admin/hub"
                  onClick={onCloseMobile}
                  active={pathname === '/admin/hub' && !currentSection}
                  icon={<SidebarGlyph code="hub" />}
                  label="Admin Hub Terpadu"
                />
              </div>
            </div>

            {/* Section: Modul Terdelegasi dari Backend */}
            {menus.length > 0 && (
              <div>
                <p className="sidebar-section-label">Modul Administrasi</p>
                <div className="space-y-1">
                  {menus.map((mod) => {
                    const isOpen = Boolean(openGroups[mod.code]);
                    const hasActiveChild = (mod.sub_menus || []).some(isSubMenuActive);

                    return (
                      <div key={mod.code}>
                        <SidebarItem
                          onClick={() => toggleGroup(mod.code)}
                          active={hasActiveChild && !isOpen}
                          icon={<SidebarGlyph code={mod.code} />}
                          label={mod.label}
                          hasChildren
                          isOpen={isOpen}
                        />

                        {isOpen && Array.isArray(mod.sub_menus) && mod.sub_menus.length > 0 && (
                          <div className="sidebar-sublist">
                            {mod.sub_menus.map((sub) => {
                              const resolved = resolveAdminMenuHref(sub, user);
                              const active = isSubMenuActive(sub);

                              return (
                                <SidebarSubItem
                                  key={`${mod.code}-${sub.code}`}
                                  href={resolved.href}
                                  external={resolved.external}
                                  onClick={onCloseMobile}
                                  active={active}
                                  label={sub.label}
                                  badge={sub.badge}
                                />
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Section: Akun */}
            <div>
              <p className="sidebar-section-label">Akun</p>
              <div className="space-y-1">
                {[
                  ['Profil Pengguna', '/profile', 'profile'],
                  ['Dokumentasi SSO', '/docs', 'docs'],
                ].map(([label, href, iconCode]) => {
                  const active = pathname === href || pathname.startsWith(`${href}/`);
                  return (
                    <SidebarItem
                      key={href}
                      href={href}
                      onClick={onCloseMobile}
                      active={active}
                      icon={<SidebarGlyph code={iconCode} />}
                      label={label}
                    />
                  );
                })}
              </div>
            </div>
          </nav>
        </div>
      </aside>
    </>
  );
}

export default function Sidebar(props) {
  return (
    <Suspense
      fallback={
        <aside className="app-sidebar sidebar-panel hidden md:block w-[260px] min-h-screen shrink-0" />
      }
    >
      <SidebarContent {...props} />
    </Suspense>
  );
}
