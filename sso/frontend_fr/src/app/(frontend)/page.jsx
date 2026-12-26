'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import {
  ArrowUpRight,
  Books,
  ChartBar,
  ChatsCircle,
  ClockCountdown,
  EnvelopeSimple,
  FolderOpen,
  Globe,
  GraduationCap,
  MapPin,
  Notebook,
  Phone,
  ShieldCheck,
} from '@phosphor-icons/react';
import { useAuth } from '@/lib/features/auth/presentation/useAuth';
import {
  getRole,
  isPrincipalRole,
  isStudentRole,
  isTeacherPortalRole,
  getDefaultLandingPath,
} from '@/lib/access/portalAccess';
import { PageBackgroundDecor, useRevealOnScroll } from '@/components/MotionPrimitives';
import { tokenStorage } from '@/lib/common/tokenStorage';
import { getDynamicAppUrl } from '@/lib/common/urlHelper';

const SuperAdminDashboard = dynamic(() => import('@/components/SuperAdminDashboard'), { ssr: false });

const categoryTabs = [
  { key: 'all', label: 'Semua' },
  { key: 'ujian', label: 'Ujian Sekolah' },
  { key: 'layanan', label: 'Layanan Sekolah' },
];

const allPortalCards = [
  {
    key: 'uh',
    category: 'ujian',
    title: 'Ulangan Harian',
    shortText: 'Evaluasi harian (UH)',
    href: '/login?app=uh',
    Icon: Notebook,
  },
  {
    key: 'uts',
    category: 'ujian',
    title: 'Ujian UTS',
    shortText: 'Asesmen Tengah Semester',
    href: '/login?app=uts',
    Icon: ClockCountdown,
  },
  {
    key: 'uas',
    category: 'ujian',
    title: 'Ujian UAS',
    shortText: 'Asesmen Akhir Semester',
    href: '/login?app=uas',
    Icon: ShieldCheck,
  },
  {
    key: 'tka',
    category: 'ujian',
    title: 'Ujian TKA',
    shortText: 'Tes Kemampuan Akademik',
    href: '/login?app=tka',
    Icon: ChartBar,
  },
  {
    key: 'konseling',
    category: 'layanan',
    title: 'Konseling BK',
    shortText: 'Layanan & konsultasi siswa',
    href: '/konseling',
    Icon: ChatsCircle,
  },
  {
    key: 'perpus',
    category: 'layanan',
    title: 'e-Perpustakaan',
    shortText: 'Katalog buku & literasi',
    href: process.env.NEXT_PUBLIC_PERPUS_URL || 'https://perpus.spenspra.com',
    Icon: Books,
  },
  {
    key: 'perangkat',
    category: 'layanan',
    title: 'Perangkat Ajar',
    shortText: 'RPP, modul, & silabus',
    href: '/perangkat',
    Icon: FolderOpen,
  },
  {
    key: 'erapor_kemdikbud',
    category: 'layanan',
    title: 'e-Rapor Kemdikbud',
    shortText: 'Pengolahan nilai & rapor resmi',
    href: 'https://erapor.spenspra.com',
    external: true,
    Icon: GraduationCap,
  },
];

function FeaturePortalCard({ card, index, visible }) {
  const linkProps = card.external ? { target: '_blank', rel: 'noopener noreferrer' } : {};
  const CardIcon = card.Icon;
  const delayClass = `reveal-d${Math.min(index, 11)}`;

  return (
    <a
      href={card.href}
      {...linkProps}
      className={`card card-interactive feature-card reveal ${visible ? 'is-visible' : ''} ${delayClass}`}
    >
      <span className="feature-card__arrow" aria-hidden="true">
        <ArrowUpRight size={16} weight="bold" />
      </span>
      <span className="feature-card__icon" aria-hidden="true">
        <CardIcon size={32} weight="duotone" />
      </span>
      <span className="feature-card__body">
        <span className="feature-card__title">{card.title}</span>
        <span className="feature-card__text">{card.shortText}</span>
      </span>
    </a>
  );
}

function PublicApplicationPortal() {
  const [activeCategory, setActiveCategory] = useState('all');
  const [perpusUrl, setPerpusUrl] = useState(
    process.env.NEXT_PUBLIC_PERPUS_URL || 'https://perpus.spenspra.com'
  );
  const { ref: gridRef, visible } = useRevealOnScroll(0);

  useEffect(() => {
    setPerpusUrl(getDynamicAppUrl(process.env.NEXT_PUBLIC_PERPUS_URL, 'perpus'));
  }, []);

  const cardsWithResolvedLinks = allPortalCards.map((card) =>
    card.key === 'perpus' ? { ...card, href: perpusUrl } : card
  );

  const visibleCards =
    activeCategory === 'all'
      ? cardsWithResolvedLinks
      : cardsWithResolvedLinks.filter((card) => card.category === activeCategory);

  return (
    <div className="page-hero-shell flex flex-col">
      <PageBackgroundDecor />

      <header className="hero-topbar">
        <div className="flex min-w-0 items-center gap-3">
          <img
            src="/image/new_logo_prambon.png"
            alt="Logo SMPN 1 Prambon"
            className="shell-brand-logo shrink-0"
          />
          <div className="min-w-0">
            <p className="list-title truncate">SMP Negeri 1 Prambon</p>
            <p className="list-meta truncate">Portal layanan sekolah</p>
          </div>
        </div>

        <div className="actions shrink-0">
          <Link href="/login?app=admin" className="btn btn-secondary btn-sm">
            Masuk Admin
          </Link>
          <Link href="/login" className="btn btn-primary btn-sm">
            Masuk Akun
          </Link>
        </div>
      </header>

      <main className="page flex-1">
        <section className="hero-display">
          <h1 className="hero-display-title reveal-hero reveal-d0">
            Portal Spenspra.
          </h1>
          <p className="hero-display-subtitle reveal-hero reveal-d1">
            Satu akun untuk mengakses portal belajar, ujian, rapor, dan layanan sekolah.
          </p>

          <div className="tabs mt-6 reveal-hero reveal-d2" role="tablist" aria-label="Kategori Layanan Portal">
            {categoryTabs.map((tab) => {
              const isActive = activeCategory === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveCategory(tab.key)}
                  className={`tab${isActive ? ' is-active' : ''}`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </section>

        <section
          ref={gridRef}
          aria-label="Layanan Portal Spenspra"
          className="feature-grid"
        >
          {visibleCards.map((card, idx) => (
            <FeaturePortalCard
              key={card.key}
              card={card}
              index={idx}
              visible={visible}
            />
          ))}
        </section>
      </main>

      <footer className="hero-footer flex-col items-stretch gap-5">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 w-full">
          <div className="md:col-span-4 flex items-start gap-3 min-w-0">
            <img
              src="/image/new_logo_prambon.png"
              alt="Logo SMPN 1 Prambon"
              className="shell-brand-logo shrink-0"
            />
            <div className="min-w-0">
              <p className="list-title truncate">SMP Negeri 1 Prambon</p>
              <p className="list-meta">Portal layanan sekolah terpadu</p>
            </div>
          </div>

          <div className="md:col-span-4 space-y-1.5 min-w-0">
            <p className="list-title flex items-center gap-1.5">
              <MapPin size={16} weight="duotone" className="text-[var(--primary)] shrink-0" aria-hidden="true" />
              <span>Alamat</span>
            </p>
            <p className="list-meta">
              Desa Wirobiting, Kec. Prambon, Kab. Sidoarjo, Jawa Timur 61264
            </p>
          </div>

          <div className="md:col-span-4 space-y-1.5 min-w-0">
            <p className="list-title">Kontak</p>
            <ul className="space-y-1 text-xs text-[var(--text-muted)]">
              <li>
                <a
                  href="tel:0318975960"
                  className="inline-flex items-center gap-1.5 hover:text-[var(--primary)] transition-colors"
                >
                  <Phone size={16} weight="duotone" className="shrink-0" aria-hidden="true" />
                  <span>(031) 8975960</span>
                </a>
              </li>
              <li>
                <a
                  href="mailto:smpn1prambon@yahoo.com"
                  className="inline-flex items-center gap-1.5 hover:text-[var(--primary)] transition-colors"
                >
                  <EnvelopeSimple size={16} weight="duotone" className="shrink-0" aria-hidden="true" />
                  <span>smpn1prambon@yahoo.com</span>
                </a>
              </li>
              <li>
                <a
                  href="https://spenspra.sch.id"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 hover:text-[var(--primary)] transition-colors"
                >
                  <Globe size={16} weight="duotone" className="shrink-0" aria-hidden="true" />
                  <span>spenspra.sch.id</span>
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="w-full pt-4 border-t border-[var(--border)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
          <span className="font-semibold text-[var(--text)]">Spenspra Digital Ecosystem</span>
          <span>Hak Cipta © {new Date().getFullYear()} SMP Negeri 1 Prambon. Seluruh hak cipta dilindungi.</span>
        </div>
      </footer>
    </div>
  );
}

export default function MainPage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const role = getRole(user);
  const isAdmin = role === 'ADMIN';

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.search.includes('logout=1')) {
      try {
        tokenStorage.clear();
        sessionStorage.clear();
        localStorage.removeItem('perpusdig_auth_token');
        localStorage.removeItem('perpusdig_auth_user');
        localStorage.removeItem('spenspra_session_active');
        localStorage.removeItem('spenspra_last_activity');
        localStorage.removeItem('sso_auth_token');
        localStorage.removeItem('sso_auth_user');
        localStorage.removeItem('elearning_auth_token');
        localStorage.removeItem('elearning_auth_user');
        window.history.replaceState({}, '', '/');
      } catch (e) {}
      return;
    }
    if (loading || !user) return;

    if (isAdmin) {
      router.replace('/superadmin');
      return;
    }
    if (isPrincipalRole(role)) {
      router.replace('/kepsek');
      return;
    }
    if (isStudentRole(role)) {
      router.replace('/siswa');
      return;
    }
    if (isTeacherPortalRole(role)) {
      router.replace('/guru');
      return;
    }
    const target = getDefaultLandingPath(user);
    if (target && target !== '/') {
      router.replace(target);
    }
  }, [user, loading, isAdmin, role, router]);

  if (loading) {
    return (
      <div className="page">
        <div className="skeleton h-12 w-64" />
        <div className="feature-grid">
          <div className="card min-h-36"><div className="skeleton h-8 w-8 mb-6" /><div className="skeleton h-4 w-32 mb-2" /><div className="skeleton h-4 w-40" /></div>
          <div className="card min-h-36"><div className="skeleton h-8 w-8 mb-6" /><div className="skeleton h-4 w-32 mb-2" /><div className="skeleton h-4 w-40" /></div>
          <div className="card min-h-36"><div className="skeleton h-8 w-8 mb-6" /><div className="skeleton h-4 w-32 mb-2" /><div className="skeleton h-4 w-40" /></div>
          <div className="card min-h-36"><div className="skeleton h-8 w-8 mb-6" /><div className="skeleton h-4 w-32 mb-2" /><div className="skeleton h-4 w-40" /></div>
        </div>
      </div>
    );
  }

  if (isAdmin) {
    return <SuperAdminDashboard />;
  }

  return <PublicApplicationPortal />;
}
