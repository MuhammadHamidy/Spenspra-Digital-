'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';

const TONE_ICON_COLORS = {
  primary: 'text-primary-300',
  secondary: 'text-secondary-300',
  accent: 'text-accent-300',
  success: 'text-success-300',
  danger: 'text-danger-300',
};

const TONE_BADGE_CLASSES = {
  primary: 'bg-primary-100 text-primary-800 border border-primary-300',
  secondary: 'bg-secondary-100 text-secondary-1000 border border-secondary-300',
  accent: 'bg-accent-100 text-accent-1000 border border-accent-300',
  success: 'bg-success-50 text-success-800 border border-success-300',
  danger: 'bg-danger-50 text-danger-500 border border-danger-300',
};

const TONE_PALETTES = {
  primary: ['#B9B0D2', '#4B3B78', '#EDEAF5', '#3D2E66'],
  featured: ['#EDEAF5', '#B9B0D2', '#3D2E66', '#FAF9FD'],
  secondary: ['#A8CBDD', '#4F8FBB', '#E4F1F8', '#397394'],
  accent: ['#F9DD82', '#F2C94C', '#FFF6D6', '#D8A91F'],
  success: ['#A9D8BC', '#2E7D5B', '#F7FCF9', '#1C5038'],
  danger: ['#F1B4AC', '#C0392B', '#FFF9F8', '#7D261E'],
};

function CardIcon({ name, className = 'w-7 h-7' }) {
  switch (name) {
    case 'dashboard':
      return (
        <svg className={className} fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
      );
    case 'calendar':
      return (
        <svg className={className} fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path strokeLinecap="round" d="M16 3v4M8 3v4M3 10h18" />
        </svg>
      );
    case 'qr':
      return (
        <svg className={className} fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
          <rect x="3" y="3" width="7" height="7" rx="1" />
          <rect x="14" y="3" width="7" height="7" rx="1" />
          <rect x="3" y="14" width="7" height="7" rx="1" />
          <path strokeLinecap="round" d="M14 14h3v3h-3zM19 14v3M14 20h6M19 19v2" />
        </svg>
      );
    case 'chart':
      return (
        <svg className={className} fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 19h16M7 15v-4M12 15V7M17 15v-6" />
        </svg>
      );
    case 'shield':
      return (
        <svg className={className} fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 3l7 3v5c0 5-3.5 8.5-7 10-3.5-1.5-7-5-7-10V6l7-3z" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M9.5 12l1.8 1.8 3.7-3.8" />
        </svg>
      );
    case 'trophy':
      return (
        <svg className={className} fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M8 4h8v5a4 4 0 01-8 0V4zM8 6H5v2a3 3 0 003 3M16 6h3v2a3 3 0 01-3 3M12 13v4M9 20h6" />
        </svg>
      );
    case 'chat':
      return (
        <svg className={className} fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M21 11.5a8.38 8.38 0 01-.9 3.8 8.5 8.5 0 01-7.6 4.7 8.38 8.38 0 01-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 01-.9-3.8 8.5 8.5 0 014.7-7.6 8.38 8.38 0 013.8-.9h.5a8.48 8.48 0 018 8v.5z" />
        </svg>
      );
    case 'folder':
      return (
        <svg className={className} fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z" />
        </svg>
      );
    case 'check':
      return (
        <svg className={className} fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="9" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M8.5 12.5l2.5 2.5 4.5-5" />
        </svg>
      );
    case 'clipboard':
      return (
        <svg className={className} fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 4h6a1 1 0 011 1v1H8V5a1 1 0 011-1z" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h12a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 12h6M9 16h4" />
        </svg>
      );
    case 'academic':
      return (
        <svg className={className} fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 4l9 4.5-9 4.5-9-4.5L12 4z" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M6 10.5v5.2c0 1.4 2.7 2.8 6 2.8s6-1.4 6-2.8v-5.2" />
        </svg>
      );
    case 'briefcase':
      return (
        <svg className={className} fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
          <rect x="3" y="7" width="18" height="13" rx="2" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 7V5a1 1 0 011-1h4a1 1 0 011 1v2M3 12h18" />
        </svg>
      );
    case 'library':
    default:
      return (
        <svg className={className} fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 19V6a2 2 0 012-2h4a2 2 0 012 2v13M12 19V6a2 2 0 012-2h4a2 2 0 012 2v13M4 19a2 2 0 002 2h4M20 19a2 2 0 01-2 2h-4" />
        </svg>
      );
  }
}

function GeometricMotif({ motifIndex = 0, tone = 'primary', featured = false }) {
  const palette = featured ? TONE_PALETTES.featured : TONE_PALETTES[tone] || TONE_PALETTES.primary;
  const [c1, c2, c3, c4] = palette;
  const variant = motifIndex % 6;

  return (
    <svg
      viewBox="0 0 112 96"
      aria-hidden="true"
      className={`pointer-events-none select-none absolute bottom-0 right-0 w-28 h-24 ${
        featured ? 'opacity-35' : 'opacity-85'
      }`}
    >
      {variant === 0 && (
        <>
          <rect x="52" y="16" width="28" height="28" rx="6" fill={c1} />
          <circle cx="94" cy="40" r="14" fill={c3} />
          <circle cx="44" cy="76" r="18" fill={c2} />
          <path d="M68 96 A32 32 0 0 1 100 64 L100 96 Z" fill={c1} />
          <circle cx="88" cy="76" r="16" fill={c4} />
        </>
      )}
      {variant === 1 && (
        <>
          <rect x="34" y="34" width="38" height="38" rx="6" fill={c1} />
          <path d="M72 34 L112 34 L112 96 L72 96 Z" fill={c2} />
          <circle cx="48" cy="78" r="16" fill={c4} />
          <path d="M72 72 A24 24 0 0 1 96 96 L72 96 Z" fill={c3} />
        </>
      )}
      {variant === 2 && (
        <>
          <path d="M40 72 C40 42 72 28 112 28 L112 96 L40 96 Z" fill={c1} />
          <circle cx="44" cy="78" r="16" fill={c2} />
          <rect x="66" y="54" width="46" height="42" fill={c4} />
          <circle cx="94" cy="52" r="12" fill={c3} />
        </>
      )}
      {variant === 3 && (
        <>
          <rect x="26" y="64" width="32" height="32" rx="16" fill={c1} />
          <path d="M52 50 C52 28 86 28 86 50 L86 96 L52 96 Z" fill={c2} />
          <circle cx="92" cy="36" r="16" fill={c4} />
          <rect x="80" y="62" width="32" height="34" fill={c1} />
        </>
      )}
      {variant === 4 && (
        <>
          <rect x="32" y="42" width="40" height="40" fill={c1} />
          <circle cx="82" cy="40" r="16" fill={c3} />
          <circle cx="52" cy="76" r="18" fill={c2} />
          <path d="M76 52 A36 36 0 0 1 112 88 L112 96 L76 96 Z" fill={c4} />
        </>
      )}
      {variant === 5 && (
        <>
          <path d="M34 36 L74 36 L74 76 A40 40 0 0 1 34 36 Z" fill={c1} />
          <circle cx="92" cy="42" r="16" fill={c2} />
          <rect x="38" y="64" width="32" height="32" rx="16" fill={c3} />
          <path d="M74 62 L112 62 L112 96 L74 96 Z" fill={c4} />
        </>
      )}
    </svg>
  );
}

export function PortalLauncherGrid({
  greetingName,
  roleLabel,
  metaBadges = [],
  headerAction = null,
  cards = [],
}) {
  const [greeting, setGreeting] = useState('Selamat Datang');

  useEffect(() => {
    const hour = new Date().getHours();
    if (hour < 11) setGreeting('Selamat Pagi');
    else if (hour < 15) setGreeting('Selamat Siang');
    else if (hour < 18) setGreeting('Selamat Sore');
    else setGreeting('Selamat Malam');
  }, []);

  const firstName = String(greetingName || 'Civitas').trim();

  return (
    <div className="space-y-8">
      {/* Header Greeting Bersih Sesuai DESIGN fix.md */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-2.5">
          <h1 className="text-[26px] sm:text-[32px] font-bold leading-[1.25] text-neutral-1000 tracking-tight">
            {greeting}, {firstName}!
          </h1>
          <div className="flex flex-wrap items-center gap-2">
            {roleLabel && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-primary-100 text-primary-800 border border-primary-300">
                <span className="w-1.5 h-1.5 rounded-full bg-primary-500" />
                <span>{roleLabel}</span>
              </span>
            )}
            {metaBadges.map((b) => (
              <span
                key={b.label}
                className={`px-3 py-1 rounded-full text-xs font-semibold ${
                  b.className || 'bg-neutral-50 text-neutral-700 border border-neutral-300'
                }`}
              >
                {b.label}
              </span>
            ))}
          </div>
        </div>

        {headerAction && <div className="shrink-0">{headerAction}</div>}
      </section>

      {/* Grid Kartu Launcher (Tanpa Sidebar) */}
      <section aria-label="Menu Utama Portal" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {cards.map((card, idx) => {
          const featured = Boolean(card.featured);
          const tone = card.tone || 'primary';
          const iconColorClass = featured ? 'text-primary-100' : TONE_ICON_COLORS[tone] || 'text-primary-300';
          const badgeClass = featured
            ? 'bg-primary-700 text-neutral-50 border border-primary-300'
            : TONE_BADGE_CLASSES[tone] || TONE_BADGE_CLASSES.primary;

          const baseClassName = `min-h-[216px] rounded-lg p-6 shadow-md transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg relative overflow-hidden flex flex-col justify-between text-left group cursor-pointer ${
            featured
              ? 'bg-primary-500 hover:bg-primary-700 text-neutral-50 border border-primary-500'
              : 'bg-neutral-50 border border-neutral-300 hover:border-primary-300 text-neutral-1000'
          }`;

          const innerContent = (
            <>
              <div className="relative z-10 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-h-[22px]">
                    {card.badge && (
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${badgeClass}`}>
                        {card.badge}
                      </span>
                    )}
                  </div>
                  <div className={`shrink-0 ${iconColorClass}`}>
                    <CardIcon name={card.icon} className="w-7 h-7" />
                  </div>
                </div>

                <div className="space-y-1.5 pr-4">
                  <h2
                    className={`text-[18px] sm:text-[20px] font-bold leading-[1.35] ${
                      featured ? 'text-neutral-50' : 'text-neutral-1000'
                    }`}
                  >
                    {card.title}
                  </h2>
                  <p
                    className={`text-xs leading-[1.55] max-w-[82%] ${
                      featured ? 'text-primary-100' : 'text-neutral-700'
                    }`}
                  >
                    {card.description}
                  </p>
                </div>
              </div>

              <div className="relative z-10 pt-4 flex items-center gap-2">
                <span
                  className={`inline-flex items-center transition-transform duration-200 group-hover:translate-x-1 ${
                    featured ? 'text-neutral-50' : 'text-neutral-1000'
                  }`}
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14m-5-5l5 5-5 5" />
                  </svg>
                </span>
                {card.external && (
                  <span
                    className={`text-[10px] font-semibold ${
                      featured ? 'text-primary-100' : 'text-neutral-700'
                    }`}
                  >
                    Buka layanan
                  </span>
                )}
              </div>

              <GeometricMotif motifIndex={idx} tone={tone} featured={featured} />
            </>
          );

          if (card.href && card.external) {
            return (
              <a
                key={card.key || card.title}
                href={card.href}
                target="_blank"
                rel="noopener noreferrer"
                className={baseClassName}
              >
                {innerContent}
              </a>
            );
          }

          if (card.href) {
            return (
              <Link key={card.key || card.title} href={card.href} className={baseClassName}>
                {innerContent}
              </Link>
            );
          }

          return (
            <button
              key={card.key || card.title}
              type="button"
              onClick={card.onClick}
              className={baseClassName}
            >
              {innerContent}
            </button>
          );
        })}
      </section>
    </div>
  );
}

export function PortalSubpageHeader({
  backLabel = 'Kembali ke Menu Utama',
  onBack,
  badgeLabel,
  title,
  description,
  actions = null,
}) {
  return (
    <section className="space-y-4">
      <div>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 rounded-md border border-neutral-300 bg-neutral-50 px-3.5 py-2 text-xs font-semibold text-neutral-1000 shadow-sm hover:bg-neutral-100 transition cursor-pointer"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M19 12H5m5-5l-5 5 5 5" />
          </svg>
          <span>{backLabel}</span>
        </button>
      </div>

      <div className="rounded-lg border border-neutral-300 bg-neutral-50 p-5 sm:p-6 shadow-md flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          {badgeLabel && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-primary-100 text-primary-800 border border-primary-300">
              {badgeLabel}
            </span>
          )}
          <h1 className="text-[22px] sm:text-[28px] font-bold leading-[1.3] text-neutral-1000 tracking-tight">
            {title}
          </h1>
          {description && <p className="text-xs text-neutral-700 leading-relaxed">{description}</p>}
        </div>

        {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
      </div>
    </section>
  );
}
