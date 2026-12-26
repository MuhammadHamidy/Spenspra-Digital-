'use client';

import React, { useState, useEffect, useRef, Suspense } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useSearchParams } from 'next/navigation';
import {
  Books,
  CalendarCheck,
  CaretLeft,
  ChartBar,
  ClipboardText,
  Eye,
  FileText,
  House,
  ShieldCheck,
  X,
} from '@phosphor-icons/react';
import { Badge } from '@/components/ui';
import { tokenStorage } from '@/lib/common/tokenStorage';
import { normalizeChannel } from '@/lib/features/cbtChannels/channelConfig';

const SIDEBAR_ICONS = {
  home: House,
  materi: Books,
  tugas: ClipboardText,
  uh: FileText,
  uts: CalendarCheck,
  uas: ShieldCheck,
  tka: ChartBar,
  monitor: Eye,
};

function SidebarGlyph({ name }) {
  const IconComp = SIDEBAR_ICONS[name] || FileText;
  return <IconComp size={20} weight="duotone" aria-hidden="true" />;
}

function SidebarContent({
  initialCollapsed = false,
  mobileOpen = false,
  onCloseMobile = () => {},
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const sidebarRef = useRef(null);
  const [user, setUser] = useState(null);
  const [isCollapsed, setIsCollapsed] = useState(initialCollapsed);

  useEffect(() => {
    const currentUser = tokenStorage.getUser();
    setUser(currentUser);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    sidebarRef.current?.querySelector('a')?.focus();
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onCloseMobile();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileOpen, onCloseMobile]);

  const toggleCollapsed = () => {
    setIsCollapsed((current) => {
      const next = !current;
      document.cookie = `spenspra-sidebar-collapsed=${next ? '1' : '0'}; path=/; max-age=31536000; samesite=lax`;
      return next;
    });
  };

  const role = String(user?.roleName || user?.role || user?.role_name || '').toUpperCase();
  const isSiswa = role.includes('SISWA') || role.includes('STUDENT');
  const isProctor =
    role.includes('PROKTOR') ||
    role.includes('KOORDINATOR_UAS') ||
    Boolean(user?.isProktor || user?.is_proktor) ||
    (Array.isArray(user?.additionalRoles) &&
      user.additionalRoles.some((r) => String(r).toUpperCase().includes('PROKTOR')));
  const isAdmin = role.includes('ADMIN') || role === 'SUPER_ADMIN';
  const isKepalaSekolah = role.includes('KEPALA');
  const canProctorExam = isProctor || isAdmin || isKepalaSekolah;

  const activeChannel = normalizeChannel(searchParams?.get('channel') || '');
  const isExamRoute =
    pathname.startsWith('/ujian') ||
    pathname.startsWith('/guru/ujian') ||
    pathname.startsWith('/guru/monitoring');
  const isIsolatedExamChannel = isExamRoute && ['BELAJAR', 'UTS', 'UAS', 'TKA'].includes(activeChannel);

  const isItemActive = (item) => {
    const [targetPath, queryStr] = String(item.href || '').split('?');
    if (queryStr) {
      const params = new URLSearchParams(queryStr);
      const itemChannel = normalizeChannel(params.get('channel') || '');
      return pathname === targetPath && activeChannel === itemChannel;
    }
    if (targetPath === '/') return pathname === '/';
    return pathname === targetPath || (targetPath !== '/' && pathname.startsWith(targetPath));
  };

  // ================= 1. MENU TERISOLASI PER KANAL UJIAN (UH / UTS / UAS / TKA) =================
  const isolatedExamSections = isIsolatedExamChannel
    ? [
        {
          section:
            activeChannel === 'BELAJAR'
              ? 'Ulangan Harian (UH)'
              : activeChannel === 'UTS'
                ? 'Ujian UTS (ASTS)'
                : activeChannel === 'UAS'
                  ? 'Ujian UAS (ASAS)'
                  : 'Ujian TKA',
          items: isSiswa
            ? [
                {
                  label:
                    activeChannel === 'BELAJAR'
                      ? 'Daftar Ulangan Harian'
                      : `Daftar Ujian ${activeChannel}`,
                  href: `/ujian?channel=${activeChannel}`,
                  iconKey: activeChannel === 'BELAJAR' ? 'uh' : activeChannel.toLowerCase(),
                },
              ]
            : [
                {
                  label:
                    activeChannel === 'BELAJAR'
                      ? 'Soal & Jadwal UH'
                      : `Soal & Jadwal ${activeChannel}`,
                  href: `/guru/ujian?channel=${activeChannel}`,
                  iconKey: activeChannel === 'BELAJAR' ? 'uh' : activeChannel.toLowerCase(),
                },
                ...(activeChannel === 'BELAJAR' || activeChannel === 'UTS' || canProctorExam
                  ? [
                      {
                        label:
                          activeChannel === 'BELAJAR'
                            ? 'Pantau & Nilai UH'
                            : activeChannel === 'UTS'
                              ? 'Pantau & Nilai UTS'
                              : `Live Proctoring ${activeChannel}`,
                        href: `/guru/monitoring?channel=${activeChannel}`,
                        badge: ['UAS', 'TKA'].includes(activeChannel) ? 'Proktor' : undefined,
                        badgeTone: ['UAS', 'TKA'].includes(activeChannel) ? 'danger' : undefined,
                        iconKey: 'monitor',
                      },
                    ]
                  : []),
              ],
        },
      ]
    : null;

  // ================= 2. MENU SISWA (E-LEARNING: MATERI & TUGAS) =================
  const studentMenuSections = [
    {
      section: 'e-Learning',
      items: [
        { label: 'Dashboard', href: '/', iconKey: 'home' },
        { label: 'Materi Pelajaran', href: '/materi', iconKey: 'materi' },
        { label: 'Tugas & PR Siswa', href: '/tugas', iconKey: 'tugas' },
      ],
    },
  ];

  // ================= 3. MENU GURU (E-LEARNING: MATERI & TUGAS) =================
  const teacherMenuSections = [
    {
      section: 'e-Learning (Mapel)',
      items: [
        { label: 'Dashboard Guru', href: '/', iconKey: 'home' },
        { label: 'Kelola Materi Kelas', href: '/guru/materi', iconKey: 'materi' },
        { label: 'Bank Tugas & Penilaian', href: '/guru/tugas', iconKey: 'tugas' },
      ],
    },
  ];

  // ================= 4. MENU ADMIN / PROKTOR / KEPSEK =================
  const adminMenuSections = [
    {
      section: 'Utama',
      items: [{ label: 'Dashboard LMS & CBT', href: '/', iconKey: 'home' }],
    },
    {
      section: 'Spenspra Belajar',
      items: [
        { label: 'Bank Materi Sekolah', href: '/guru/materi', iconKey: 'materi' },
        { label: 'Bank Tugas Sekolah', href: '/guru/tugas', iconKey: 'tugas' },
        { label: 'Ulangan Harian (UH)', href: '/guru/ujian?channel=BELAJAR', iconKey: 'uh' },
      ],
    },
    {
      section: 'Kanal Ujian & Proktor',
      items: [
        { label: 'Jadwal & Bank UTS', href: '/guru/ujian?channel=UTS', iconKey: 'uts' },
        {
          label: 'Jadwal & Bank UAS',
          href: '/guru/ujian?channel=UAS',
          badge: 'Proktor',
          badgeTone: 'lock',
          iconKey: 'uas',
        },
        {
          label: 'Jadwal & Bank TKA',
          href: '/guru/ujian?channel=TKA',
          badge: 'Proktor',
          badgeTone: 'lock',
          iconKey: 'tka',
        },
        ...(canProctorExam
          ? [
              {
                label: 'Proktor Live & Nilai UAS',
                href: '/guru/monitoring?channel=UAS',
                badge: 'Live',
                badgeTone: 'danger',
                iconKey: 'monitor',
              },
              {
                label: 'Proktor Live & Nilai TKA',
                href: '/guru/monitoring?channel=TKA',
                badge: 'Live',
                badgeTone: 'danger',
                iconKey: 'monitor',
              },
            ]
          : []),
      ],
    },
  ];

  const menuSections = isolatedExamSections
    ? isolatedExamSections
    : isSiswa
      ? studentMenuSections
      : isAdmin || isKepalaSekolah
        ? adminMenuSections
        : teacherMenuSections;

  return (
    <>
      {mobileOpen && (
        <div
          onClick={onCloseMobile}
          className="sidebar-backdrop md:hidden"
          aria-hidden="true"
        />
      )}

      <aside
        ref={sidebarRef}
        className={`app-sidebar sidebar-panel fixed inset-y-0 left-0 z-50 md:sticky md:top-0 md:z-30 flex min-h-screen shrink-0 select-none flex-col justify-between transition-[transform,width] duration-300 ease-in-out ${
          isCollapsed ? 'md:w-[72px]' : 'w-[260px]'
        } ${mobileOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}`}
        aria-label="Menu navigasi"
      >
        <div className="overflow-y-auto flex-1">
          {/* Header Branding */}
          <div className={`sidebar-brand ${isCollapsed ? 'md:flex-col md:justify-center' : ''}`}>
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
              <div className={`min-w-0 ${isCollapsed ? 'md:hidden' : ''}`}>
                <h1 className="sidebar-title truncate">
                  SMPN 1 PRAMBON
                </h1>
                <p className="sidebar-subtitle truncate">
                  {isIsolatedExamChannel ? 'Portal Ujian CBT' : 'e-Learning & Tugas'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onCloseMobile}
                className="sidebar-toggle mobile-only-toggle"
                aria-label="Tutup menu navigasi"
              >
                <X size={18} weight="bold" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={toggleCollapsed}
                className="sidebar-toggle desktop-only-toggle"
                aria-label={isCollapsed ? 'Perbesar menu' : 'Perkecil menu'}
                aria-expanded={!isCollapsed}
                title={isCollapsed ? 'Perbesar menu' : 'Perkecil menu'}
              >
                <CaretLeft
                  size={18}
                  weight="bold"
                  aria-hidden="true"
                  className={`transition-transform duration-200 ${isCollapsed ? 'rotate-180' : ''}`}
                />
              </button>
            </div>
          </div>

          {/* Navigation Menu */}
          <nav className="sidebar-nav">
            {menuSections.map((sec, idx) => (
              <div key={idx}>
                <p className={`sidebar-section-label ${isCollapsed ? 'md:sr-only' : ''}`}>
                  {sec.section}
                </p>
                <div className="space-y-1">
                  {sec.items.map((item) => {
                    const active = isItemActive(item);

                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={onCloseMobile}
                        aria-label={item.label}
                        aria-current={active ? 'page' : undefined}
                        title={isCollapsed ? item.label : undefined}
                        className={`sidebar-link ${active ? 'is-active' : ''} ${
                          isCollapsed ? 'md:justify-center md:px-0' : ''
                        }`}
                      >
                        <span className="sidebar-link__icon" aria-hidden="true">
                          <SidebarGlyph name={item.iconKey} />
                        </span>
                        <span className={`truncate ${isCollapsed ? 'md:sr-only' : ''}`}>
                          {item.label}
                        </span>

                        {item.badge && !isCollapsed && (
                          item.badgeTone === 'danger' ? (
                            <Badge tone="danger" className="ml-auto">
                              {item.badge}
                            </Badge>
                          ) : (
                            <span className="sidebar-lock ml-auto">
                              {item.badge}
                            </span>
                          )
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

export default function Sidebar({
  initialCollapsed = false,
  mobileOpen = false,
  onCloseMobile = () => {},
}) {
  return (
    <Suspense fallback={<aside className="app-sidebar sidebar-panel hidden md:block w-[260px] min-h-screen shrink-0" />}>
      <SidebarContent
        initialCollapsed={initialCollapsed}
        mobileOpen={mobileOpen}
        onCloseMobile={onCloseMobile}
      />
    </Suspense>
  );
}
