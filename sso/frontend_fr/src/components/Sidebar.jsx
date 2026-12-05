'use client';

import React, { useState, Suspense } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/features/auth/presentation/useAuth';
import { getRole } from '@/lib/access/portalAccess';
import { resolveAdminMenuHref } from '@/lib/features/adminAccess/crossAppUrl';

const FALLBACK_SUPERADMIN_MENUS = [
  {
    code: 'sso_identity',
    label: 'Identitas & Akses SSO',
    sub_menus: [
      { code: 'master_rombel', label: 'Rombongan Belajar', href: '/admin/master-data?tab=rombel', target_app: 'sso' },
      { code: 'master_siswa', label: 'Data Siswa', href: '/admin/master-data?tab=siswa', target_app: 'sso' },
      { code: 'master_guru', label: 'Guru & GTK', href: '/admin/master-data?tab=guru_staf', target_app: 'sso' },
      { code: 'master_semester', label: 'T.A & Semester', href: '/admin/master-data?tab=semester', target_app: 'sso' },
      { code: 'kalender_pendidikan', label: 'Kalender Pendidikan', href: '/admin/kalender', target_app: 'sso' },
      { code: 'class_promotion', label: 'Kenaikan Kelas & Mutasi', href: '/admin/promotions', target_app: 'sso' },
      { code: 'app_access', label: 'Akses Aplikasi', href: '/admin/app-access', target_app: 'sso' },
      { code: 'sub_admin', label: 'Delegasi Sub-Admin', href: '/admin/sub-admin', target_app: 'sso' },
      { code: 'barcodes', label: 'Kartu QR / Barcode', href: '/students', target_app: 'sso' },
      { code: 'import_excel', label: 'Import Excel', href: '/admin/import', target_app: 'sso' },
      { code: 'audit_log', label: 'Audit Log', href: '/admin/audit-log', target_app: 'sso' },
    ],
  },
];

const MODULE_ICONS = {
  sso_identity: '⚙️',
  akademik_rapor: '📘',
  kurikulum_presensi: '🗓️',
  cbt_proktor: '💻',
  kesiswaan_bk: '🛡️',
  perpus_literasi: '📚',
};

function SidebarContent({ mobileOpen = false, onCloseMobile = () => {}, access = null }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const role = getRole(user);
  const isSuperAdmin = role === 'SUPER_ADMIN';

  const [openGroups, setOpenGroups] = useState({
    sso_identity: true,
    akademik_rapor: true,
    kurikulum_presensi: false,
    cbt_proktor: false,
    kesiswaan_bk: false,
    perpus_literasi: false,
  });

  const toggleGroup = (code) => {
    setOpenGroups((prev) => ({ ...prev, [code]: !prev[code] }));
  };

  const currentTab = searchParams ? searchParams.get('tab') : null;
  const currentSection = searchParams ? searchParams.get('section') : null;

  const menus =
    Array.isArray(access?.menus) && access.menus.length > 0
      ? access.menus
      : isSuperAdmin
      ? FALLBACK_SUPERADMIN_MENUS
      : [];

  const isSubMenuActive = (sub) => {
    if (!sub || sub.target_app !== 'sso') return false;
    if (sub.href.includes('?tab=')) {
      const targetTab = sub.href.split('?tab=')[1];
      return pathname.startsWith('/admin/master-data') && (currentTab || 'rombel').toLowerCase() === targetTab.toLowerCase();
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
          className="fixed inset-0 bg-neutral-1000/50 backdrop-blur-xs z-40 md:hidden transition-opacity"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 md:sticky md:top-0 flex min-h-screen w-64 shrink-0 select-none flex-col justify-between border-r border-neutral-300 bg-white text-neutral-1000 shadow-lg md:shadow-sm transition-transform duration-300 ease-in-out ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        }`}
      >
        <div className="flex-1 overflow-y-auto">
          {/* Brand Header (Clean solid surface sesuai DESIGN fix.md) */}
          <div className="flex items-center justify-between border-b border-neutral-300 bg-white px-4 py-3.5">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-neutral-300 bg-white p-1 shadow-xs">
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
                <h1 className="truncate text-sm font-bold leading-tight tracking-tight text-primary-500">
                  SMPN 1 PRAMBON
                </h1>
                <p className="mt-0.5 truncate text-[11px] font-semibold text-neutral-700">
                  Unified Admin Hub
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onCloseMobile}
              className="md:hidden p-1.5 rounded-lg text-neutral-500 hover:text-neutral-1000 hover:bg-neutral-100 transition-colors"
              aria-label="Tutup Menu"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* Navigation Menus */}
          <nav className="space-y-4 p-3">
            {/* Section: Utama */}
            <div>
              <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                Utama
              </p>
              <div className="space-y-0.5">
                {isSuperAdmin && (
                  <Link
                    href="/superadmin"
                    onClick={onCloseMobile}
                    className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-all ${
                      pathname === '/superadmin' || pathname === '/'
                        ? 'bg-primary-500 font-semibold text-white shadow-xs'
                        : 'text-neutral-700 hover:bg-primary-50 hover:text-primary-700'
                    }`}
                  >
                    <span className="w-4 text-center text-sm">⌂</span>
                    <span className="truncate">Beranda Super Admin</span>
                  </Link>
                )}

                <Link
                  href="/admin/hub"
                  onClick={onCloseMobile}
                  className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-all ${
                    pathname === '/admin/hub' && !currentSection
                      ? 'bg-primary-500 font-semibold text-white shadow-xs'
                      : 'text-neutral-700 hover:bg-primary-50 hover:text-primary-700'
                  }`}
                >
                  <span className="w-4 text-center text-sm">🏛️</span>
                  <span className="truncate">Admin Hub Terpadu</span>
                </Link>
              </div>
            </div>

            {/* Section: Modul Terdelegasi dari Backend */}
            {menus.length > 0 && (
              <div>
                <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                  Modul Administrasi
                </p>
                <div className="space-y-1.5">
                  {menus.map((mod) => {
                    const isOpen = Boolean(openGroups[mod.code]);
                    const icon = MODULE_ICONS[mod.code] || '📁';
                    const hasActiveChild = (mod.sub_menus || []).some(isSubMenuActive);

                    return (
                      <div key={mod.code}>
                        <button
                          type="button"
                          onClick={() => toggleGroup(mod.code)}
                          className={`w-full flex items-center justify-between rounded-lg px-3 py-2 text-xs font-semibold transition-all cursor-pointer ${
                            hasActiveChild
                              ? 'bg-primary-100 text-primary-700'
                              : 'text-neutral-800 hover:bg-primary-50 hover:text-primary-700'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <span className="w-4 text-center text-sm shrink-0">{icon}</span>
                            <span className="truncate">{mod.label}</span>
                          </span>
                          <svg
                            className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${
                              isOpen ? 'rotate-180' : ''
                            }`}
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                          </svg>
                        </button>

                        {isOpen && Array.isArray(mod.sub_menus) && mod.sub_menus.length > 0 && (
                          <div className="pl-5 pr-1 pt-1 pb-1 space-y-1 border-l-2 border-primary-300 ml-4 my-1">
                            {mod.sub_menus.map((sub) => {
                              const resolved = resolveAdminMenuHref(sub, user);
                              const active = isSubMenuActive(sub);

                              if (resolved.external) {
                                return (
                                  <a
                                    key={`${mod.code}-${sub.code}`}
                                    href={resolved.href}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={onCloseMobile}
                                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md text-[11px] font-medium text-neutral-700 hover:text-primary-700 hover:bg-primary-50 transition-all"
                                  >
                                    <span className="flex items-center gap-2 min-w-0">
                                      <span className="w-1.5 h-1.5 rounded-full bg-secondary-500 shrink-0" />
                                      <span className="truncate">{sub.label}</span>
                                    </span>
                                    <span className="text-[10px] text-neutral-500 shrink-0">↗</span>
                                  </a>
                                );
                              }

                              return (
                                <Link
                                  key={`${mod.code}-${sub.code}`}
                                  href={resolved.href}
                                  onClick={onCloseMobile}
                                  className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md text-[11px] font-medium transition-all ${
                                    active
                                      ? 'bg-primary-500 text-white font-semibold shadow-xs'
                                      : 'text-neutral-700 hover:text-primary-700 hover:bg-primary-50'
                                  }`}
                                >
                                  <span className="flex items-center gap-2 min-w-0">
                                    <span
                                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                        active ? 'bg-white' : 'bg-neutral-500'
                                      }`}
                                    />
                                    <span className="truncate">{sub.label}</span>
                                  </span>
                                  {sub.badge && (
                                    <span className="px-1.5 py-0.5 rounded-full text-[9px] font-semibold bg-accent-100 text-accent-1000 shrink-0">
                                      {sub.badge}
                                    </span>
                                  )}
                                </Link>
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
              <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                Akun
              </p>
              <div className="space-y-0.5">
                {[
                  ['Profil Pengguna', '/profile', '👤'],
                  ['Dokumentasi SSO', '/docs', '📖'],
                ].map(([label, href, icon]) => {
                  const active = pathname === href || pathname.startsWith(`${href}/`);
                  return (
                    <Link
                      key={href}
                      href={href}
                      onClick={onCloseMobile}
                      className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-all ${
                        active
                          ? 'bg-primary-500 font-semibold text-white shadow-xs'
                          : 'text-neutral-700 hover:bg-primary-50 hover:text-primary-700'
                      }`}
                    >
                      <span className="w-4 text-center text-sm">{icon}</span>
                      <span className="truncate">{label}</span>
                    </Link>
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
        <aside className="hidden md:block w-64 bg-white border-r border-neutral-300 min-h-screen shrink-0" />
      }
    >
      <SidebarContent {...props} />
    </Suspense>
  );
}
