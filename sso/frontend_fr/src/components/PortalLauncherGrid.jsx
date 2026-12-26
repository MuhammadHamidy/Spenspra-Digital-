'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowUpRight,
  Books,
  Briefcase,
  CalendarBlank,
  ChartBar,
  ChatsCircle,
  CheckCircle,
  ClipboardText,
  FolderOpen,
  GraduationCap,
  QrCode,
  ShieldCheck,
  SquaresFour,
  Trophy,
  UserCircle,
  UsersThree,
} from '@phosphor-icons/react';
import { useRevealOnScroll } from '@/components/MotionPrimitives';
import { Button, PageHeader } from '@/components/ui';
import { getBadgeToneClass, getToneClass } from '@/lib/design/categories';

const ICON_COMPONENTS = {
  dashboard: SquaresFour,
  user: UserCircle,
  calendar: CalendarBlank,
  qr: QrCode,
  chart: ChartBar,
  shield: ShieldCheck,
  trophy: Trophy,
  chat: ChatsCircle,
  folder: FolderOpen,
  check: CheckCircle,
  clipboard: ClipboardText,
  academic: GraduationCap,
  briefcase: Briefcase,
  library: Books,
  ekskul: UsersThree,
};

function CardIcon({ name }) {
  const IconComp = ICON_COMPONENTS[name] || Books;
  return <IconComp size={32} weight="duotone" aria-hidden="true" />;
}

function LauncherCard({ card, index, visible }) {
  const categoryKey = card.category || card.tone || card.key || 'primary';
  const toneClass = getToneClass(categoryKey);
  const badgeClass = getBadgeToneClass(categoryKey);
  const delayClass = `reveal-d${Math.min(index, 11)}`;
  const baseClassName = `card card-interactive feature-card ${toneClass} accent-top reveal ${visible ? 'is-visible' : ''} ${delayClass}`;

  const innerContent = (
    <>
      {card.badge ? (
        <span className={`badge ${badgeClass} feature-card__badge max-w-[65%] truncate`}>
          {card.badge}
        </span>
      ) : (
        <span className="feature-card__arrow" aria-hidden="true">
          <ArrowUpRight size={16} weight="bold" />
        </span>
      )}

      <span className="feature-card__icon">
        <CardIcon name={card.icon} />
      </span>

      <span className="feature-card__body">
        <span className="feature-card__title">{card.title}</span>
        <span className="feature-card__text line-clamp-2">{card.ctaLabel || card.description}</span>
      </span>
    </>
  );

  if (card.href && card.external) {
    return (
      <a
        href={card.href}
        target="_blank"
        rel="noopener noreferrer"
        className={baseClassName}
      >
        {innerContent}
      </a>
    );
  }

  if (card.href && /^https?:\/\//i.test(card.href)) {
    return (
      <a href={card.href} className={baseClassName}>
        {innerContent}
      </a>
    );
  }

  if (card.href) {
    return (
      <Link href={card.href} className={baseClassName}>
        {innerContent}
      </Link>
    );
  }

  return (
    <button
      type="button"
      onClick={card.onClick}
      className={baseClassName}
    >
      {innerContent}
    </button>
  );
}

function LauncherSectionBlock({ section }) {
  const { ref, visible } = useRevealOnScroll(0);

  return (
    <section
      id={section.id}
      ref={ref}
      aria-label={section.title}
      className="section-block"
    >
      <div>
        <h2 className="section-title">{section.title}</h2>
        <span className="section-accent" aria-hidden="true" />
        {section.subtitle && <p className="card-subtitle">{section.subtitle}</p>}
      </div>
      <div className="feature-grid">
        {section.cards.map((card, idx) => (
          <LauncherCard
            key={card.key || card.title}
            card={card}
            index={idx}
            visible={visible}
          />
        ))}
      </div>
    </section>
  );
}

export function PortalLauncherGrid({
  greetingName,
  roleLabel,
  metaBadges = [],
  headerAction = null,
  cards = [],
  extraSections = [],
  children = null,
}) {
  const [greeting, setGreeting] = useState('Selamat Datang');
  const { ref: gridRef, visible } = useRevealOnScroll(0);

  useEffect(() => {
    const hour = new Date().getHours();
    if (hour < 11) setGreeting('Selamat Pagi');
    else if (hour < 15) setGreeting('Selamat Siang');
    else if (hour < 18) setGreeting('Selamat Sore');
    else setGreeting('Selamat Malam');
  }, []);

  const firstName = String(greetingName || 'Civitas').trim();

  return (
    <div className="page flex-1 space-y-12">
        {/* Header greeting gaya Features. */}
        <section className="hero-display mb-0 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="min-w-0 space-y-3">
            <h1 className="hero-display-title reveal-hero reveal-d0">
              {greeting}, {firstName}.
            </h1>
            <div className="flex flex-wrap items-center gap-2 reveal-hero reveal-d1">
              {roleLabel && (
                <span className="badge badge-primary">{roleLabel}</span>
              )}
              {metaBadges.map((b) => (
                <span key={b.label} className="badge">
                  {b.label}
                </span>
              ))}
            </div>
          </div>

          {headerAction && (
            <div className="w-full shrink-0 sm:w-auto reveal-hero reveal-d2">
              {headerAction}
            </div>
          )}
        </section>

        {/* Grid Kartu Launcher */}
        <section ref={gridRef} aria-label="Menu Utama Portal" className="feature-grid">
          {cards.map((card, idx) => (
            <LauncherCard
              key={card.key || card.title}
              card={card}
              index={idx}
              visible={visible}
            />
          ))}
        </section>

        {extraSections.map((section) => (
          <LauncherSectionBlock key={section.id || section.title} section={section} />
        ))}

        {children}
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
    <PageHeader
      backAction={
        <Button
          variant="secondary"
          size="sm"
          onClick={onBack}
          startIcon={<ArrowLeft size={14} weight="bold" aria-hidden="true" />}
        >
          {backLabel}
        </Button>
      }
      badge={badgeLabel}
      title={title}
      subtitle={description}
      actions={actions}
    />
  );
}
