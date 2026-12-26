'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpenText,
  CaretLeft,
  Lightbulb,
  Play,
  X,
} from '@phosphor-icons/react';

const TOUR_STORAGE_PREFIX = 'spenspra_tour_v1';
const SPOTLIGHT_PAD = 8;
const POPOVER_GAP = 16;
const VIEWPORT_MARGIN = 12;

export function triggerRestartTour() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('spenspra:restart-tour'));
  }
}

export function triggerOpenRoleGuide() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('spenspra:open-role-guide'));
  }
}

function isElementVisible(el) {
  if (!el || typeof window === 'undefined') return false;
  const rect = el.getBoundingClientRect();
  if (rect.width < 8 || rect.height < 8) return false;
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) {
    return false;
  }
  return true;
}

function findTargetElement(selectors) {
  if (typeof document === 'undefined' || !Array.isArray(selectors)) return null;
  for (const sel of selectors) {
    if (!sel) continue;
    try {
      const nodes = document.querySelectorAll(sel);
      for (const node of nodes) {
        if (isElementVisible(node)) return node;
      }
    } catch {
      // Ignore invalid selector
    }
  }
  return null;
}

function clamp(val, min, max) {
  if (max < min) return min;
  return Math.max(min, Math.min(max, val));
}

function computePopoverStyle(targetRect, popSize, vw, vh) {
  const pw = popSize.width || Math.min(384, vw - VIEWPORT_MARGIN * 2);
  const ph = popSize.height || 260;

  if (!targetRect) {
    return {
      top: clamp(Math.round((vh - ph) / 2), VIEWPORT_MARGIN, vh - ph - VIEWPORT_MARGIN),
      left: clamp(Math.round((vw - pw) / 2), VIEWPORT_MARGIN, vw - pw - VIEWPORT_MARGIN),
    };
  }

  const rightSpace = vw - (targetRect.right + POPOVER_GAP);
  const leftSpace = targetRect.left - POPOVER_GAP;
  const bottomSpace = vh - (targetRect.bottom + POPOVER_GAP);
  const topSpace = targetRect.top - POPOVER_GAP;

  let top = VIEWPORT_MARGIN;
  let left = VIEWPORT_MARGIN;

  if (rightSpace >= pw + VIEWPORT_MARGIN) {
    left = targetRect.right + POPOVER_GAP;
    top = clamp(targetRect.top + targetRect.height / 2 - ph / 2, VIEWPORT_MARGIN, vh - ph - VIEWPORT_MARGIN);
  } else if (leftSpace >= pw + VIEWPORT_MARGIN) {
    left = targetRect.left - POPOVER_GAP - pw;
    top = clamp(targetRect.top + targetRect.height / 2 - ph / 2, VIEWPORT_MARGIN, vh - ph - VIEWPORT_MARGIN);
  } else if (bottomSpace >= ph + VIEWPORT_MARGIN) {
    top = targetRect.bottom + POPOVER_GAP;
    left = clamp(targetRect.left + targetRect.width / 2 - pw / 2, VIEWPORT_MARGIN, vw - pw - VIEWPORT_MARGIN);
  } else if (topSpace >= ph + VIEWPORT_MARGIN) {
    top = targetRect.top - POPOVER_GAP - ph;
    left = clamp(targetRect.left + targetRect.width / 2 - pw / 2, VIEWPORT_MARGIN, vw - pw - VIEWPORT_MARGIN);
  } else {
    // Fallback: anchored cleanly at bottom center (mobile / oversized target)
    top = clamp(vh - ph - VIEWPORT_MARGIN, VIEWPORT_MARGIN, vh - ph - VIEWPORT_MARGIN);
    left = clamp(Math.round((vw - pw) / 2), VIEWPORT_MARGIN, vw - pw - VIEWPORT_MARGIN);
  }

  return { top: Math.round(top), left: Math.round(left) };
}

export default function OnboardingTour({
  appKey = 'app',
  pathname = '/',
  searchParamsString = '',
  user = null,
  role = '',
  disabled = false,
  resolveTour,
  resolveRoleGuide,
}) {
  const [mounted, setMounted] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [roleGuideOpen, setRoleGuideOpen] = useState(false);
  const [stepIdx, setStepIdx] = useState(0);
  const [targetRect, setTargetRect] = useState(null);
  const [viewport, setViewport] = useState({ vw: 1280, vh: 720 });
  const [popSize, setPopSize] = useState({ width: 384, height: 260 });
  const popoverRef = useRef(null);
  const targetElRef = useRef(null);

  useEffect(() => {
    setMounted(true);
    const updateVp = () => {
      setViewport({ vw: window.innerWidth, vh: window.innerHeight });
    };
    updateVp();
    window.addEventListener('resize', updateVp);
    return () => window.removeEventListener('resize', updateVp);
  }, []);

  const userKey = useMemo(() => {
    if (!user) return 'guest';
    return String(user.id || user.username || user.email || user.nisn || user.nip || 'user')
      .trim()
      .toLowerCase();
  }, [user]);

  const roleNorm = useMemo(() => {
    const raw = String(role || user?.peran || user?.roleName || user?.role || '')
      .trim()
      .toUpperCase();
    return raw || (user ? 'USER' : 'GUEST');
  }, [role, user]);

  const tourConfig = useMemo(() => {
    if (typeof resolveTour !== 'function') return null;
    try {
      return resolveTour({
        pathname: pathname || '/',
        searchParamsString: searchParamsString || '',
        role: roleNorm,
        user,
      });
    } catch {
      return null;
    }
  }, [resolveTour, pathname, searchParamsString, roleNorm, user]);

  const roleGuide = useMemo(() => {
    if (typeof resolveRoleGuide !== 'function') return null;
    try {
      return resolveRoleGuide({ role: roleNorm, user });
    } catch {
      return null;
    }
  }, [resolveRoleGuide, roleNorm, user]);

  const storageKey = useMemo(() => {
    const pageKey = tourConfig?.pageKey || pathname || '/';
    return `${TOUR_STORAGE_PREFIX}:${appKey}:${userKey}:${roleNorm}:${pageKey}`;
  }, [appKey, userKey, roleNorm, tourConfig?.pageKey, pathname]);

  const markSeen = useCallback(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(storageKey, 'done');
    } catch {
      // Ignore storage quota errors
    }
  }, [storageKey]);

  const steps = Array.isArray(tourConfig?.steps) ? tourConfig.steps : [];
  const activeStep = tourOpen && steps[stepIdx] ? steps[stepIdx] : null;

  // Auto-open for first-time visit to this page for this user & role
  useEffect(() => {
    if (!mounted || disabled || !tourConfig || steps.length === 0) {
      setTourOpen(false);
      return undefined;
    }
    let alreadySeen = false;
    try {
      alreadySeen = window.localStorage.getItem(storageKey) === 'done';
    } catch {
      alreadySeen = false;
    }
    if (alreadySeen) {
      setTourOpen(false);
      return undefined;
    }

    const timer = window.setTimeout(() => {
      setStepIdx(0);
      setTourOpen(true);
    }, 650);

    return () => window.clearTimeout(timer);
  }, [mounted, disabled, storageKey, tourConfig, steps.length]);

  // Listen to global replay & role guide events (including parent iframe postMessage)
  useEffect(() => {
    if (!mounted) return undefined;

    const handleRestart = () => {
      if (steps.length > 0 && !disabled) {
        setRoleGuideOpen(false);
        setStepIdx(0);
        setTourOpen(true);
      } else if (roleGuide) {
        setRoleGuideOpen(true);
      }
    };

    const handleOpenGuide = () => {
      if (roleGuide) {
        setTourOpen(false);
        setRoleGuideOpen(true);
      }
    };

    const handleMessage = (event) => {
      const type = event?.data?.type;
      if (type === 'SPENSPRA_EMBED_RESTART_TOUR') handleRestart();
      if (type === 'SPENSPRA_EMBED_OPEN_ROLE_GUIDE') handleOpenGuide();
    };

    window.addEventListener('spenspra:restart-tour', handleRestart);
    window.addEventListener('spenspra:open-role-guide', handleOpenGuide);
    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('spenspra:restart-tour', handleRestart);
      window.removeEventListener('spenspra:open-role-guide', handleOpenGuide);
      window.removeEventListener('message', handleMessage);
    };
  }, [mounted, steps.length, disabled, roleGuide]);

  const measureTarget = useCallback(() => {
    const el = targetElRef.current;
    if (!el || !isElementVisible(el)) {
      setTargetRect(null);
      return;
    }
    const r = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const top = clamp(r.top - SPOTLIGHT_PAD, 4, vh - 4);
    const left = clamp(r.left - SPOTLIGHT_PAD, 4, vw - 4);
    const right = clamp(r.right + SPOTLIGHT_PAD, left + 12, vw - 4);
    const bottom = clamp(r.bottom + SPOTLIGHT_PAD, top + 12, vh - 4);
    setTargetRect({
      top,
      left,
      right,
      bottom,
      width: right - left,
      height: bottom - top,
    });
  }, []);

  // Locate target element & keep spotlight synced on scroll/resize
  useEffect(() => {
    if (!tourOpen || !activeStep) {
      targetElRef.current = null;
      setTargetRect(null);
      return undefined;
    }

    const el = findTargetElement(activeStep.selectors);
    targetElRef.current = el;

    if (el) {
      const r = el.getBoundingClientRect();
      const inView = r.top >= 16 && r.bottom <= window.innerHeight - 16;
      if (!inView && r.height < window.innerHeight * 0.9) {
        try {
          el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
        } catch {
          // ignore
        }
      }
    }

    measureTarget();
    const t1 = window.setTimeout(measureTarget, 220);
    const t2 = window.setTimeout(measureTarget, 480);

    let rafId = null;
    const scheduleMeasure = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        measureTarget();
      });
    };

    window.addEventListener('resize', scheduleMeasure);
    window.addEventListener('scroll', scheduleMeasure, true);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', scheduleMeasure);
      window.removeEventListener('scroll', scheduleMeasure, true);
    };
  }, [tourOpen, activeStep, stepIdx, measureTarget]);

  // Measure popover size after rendering step
  useEffect(() => {
    if (!tourOpen || !popoverRef.current) return;
    const rect = popoverRef.current.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      setPopSize((prev) =>
        Math.abs(prev.width - rect.width) > 2 || Math.abs(prev.height - rect.height) > 2
          ? { width: rect.width, height: rect.height }
          : prev
      );
    }
  }, [tourOpen, stepIdx, targetRect]);

  const handleCloseTour = useCallback(() => {
    markSeen();
    setTourOpen(false);
  }, [markSeen]);

  const handleNext = useCallback(() => {
    if (stepIdx < steps.length - 1) {
      setStepIdx((i) => i + 1);
    } else {
      handleCloseTour();
    }
  }, [stepIdx, steps.length, handleCloseTour]);

  const handlePrev = useCallback(() => {
    setStepIdx((i) => Math.max(0, i - 1));
  }, []);

  // Keyboard navigation (Escape, ArrowLeft, ArrowRight)
  useEffect(() => {
    if (!tourOpen && !roleGuideOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (roleGuideOpen) setRoleGuideOpen(false);
        else if (tourOpen) handleCloseTour();
      } else if (tourOpen && e.key === 'ArrowRight') {
        handleNext();
      } else if (tourOpen && e.key === 'ArrowLeft') {
        handlePrev();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [tourOpen, roleGuideOpen, handleCloseTour, handleNext, handlePrev]);

  if (!mounted || typeof document === 'undefined') return null;

  const isLastStep = stepIdx >= steps.length - 1;
  const popPos = computePopoverStyle(targetRect, popSize, viewport.vw, viewport.vh);
  const roleLabel = roleGuide?.roleLabel || tourConfig?.roleLabel || (user ? roleNorm : 'Pengunjung');
  const replayHint =
    activeStep?.hint ||
    (isLastStep
      ? user
        ? 'Tur ini bisa kamu ulang kapan saja lewat menu profil di kanan atas, pilih Ulangi Tur Halaman.'
        : 'Tur ini bisa kamu ulang kapan saja lewat tombol Panduan di bagian atas halaman.'
      : '');

  return createPortal(
    <>
      {tourOpen && activeStep && (
        <div role="dialog" aria-modal="true" aria-label={`Panduan ${activeStep.title}`}>
          {targetRect ? (
            <>
              {/* 4 blurred mask strips keeping target crisp inside the hole */}
              <div
                className="sp-tour-mask-strip"
                style={{ top: 0, left: 0, right: 0, height: `${targetRect.top}px` }}
                onClick={handleCloseTour}
              />
              <div
                className="sp-tour-mask-strip"
                style={{
                  top: `${targetRect.bottom}px`,
                  left: 0,
                  right: 0,
                  bottom: 0,
                }}
                onClick={handleCloseTour}
              />
              <div
                className="sp-tour-mask-strip"
                style={{
                  top: `${targetRect.top}px`,
                  left: 0,
                  width: `${targetRect.left}px`,
                  height: `${targetRect.height}px`,
                }}
                onClick={handleCloseTour}
              />
              <div
                className="sp-tour-mask-strip"
                style={{
                  top: `${targetRect.top}px`,
                  left: `${targetRect.right}px`,
                  right: 0,
                  height: `${targetRect.height}px`,
                }}
                onClick={handleCloseTour}
              />
              <div
                className="sp-tour-spotlight"
                style={{
                  top: `${targetRect.top}px`,
                  left: `${targetRect.left}px`,
                  width: `${targetRect.width}px`,
                  height: `${targetRect.height}px`,
                }}
              />
            </>
          ) : (
            <div className="sp-tour-full-backdrop" onClick={handleCloseTour} />
          )}

          <div
            ref={popoverRef}
            className="sp-tour-popover"
            style={{ top: `${popPos.top}px`, left: `${popPos.left}px` }}
          >
            <div className="sp-tour-head">
              <div className="sp-tour-dots" role="tablist" aria-label="Progres panduan">
                {steps.map((s, idx) => (
                  <button
                    key={s.title || idx}
                    type="button"
                    onClick={() => setStepIdx(idx)}
                    className={`sp-tour-dot ${
                      idx === stepIdx ? 'is-active' : idx < stepIdx ? 'is-done' : ''
                    }`}
                    aria-label={`Langkah ${idx + 1}: ${s.title}`}
                  />
                ))}
              </div>
              <button
                type="button"
                onClick={handleCloseTour}
                className="sp-tour-skip-btn"
              >
                Lewati
              </button>
            </div>

            <div className="sp-tour-step-meta">
              <span className="sp-tour-step-label">
                LANGKAH {stepIdx + 1} DARI {steps.length}
              </span>
              {roleLabel && (
                <span className="sp-tour-role-chip">{roleLabel}</span>
              )}
            </div>

            <h3 className="sp-tour-title">{activeStep.title}</h3>

            {activeStep.description && (
              <p className="sp-tour-desc">{activeStep.description}</p>
            )}

            {Array.isArray(activeStep.items) && activeStep.items.length > 0 && (
              <ul className="sp-tour-items">
                {activeStep.items.map((it, idx) => (
                  <li key={idx}>
                    {it.label ? (
                      <>
                        <strong>{it.label}:</strong> {it.text}
                      </>
                    ) : (
                      it.text
                    )}
                  </li>
                ))}
              </ul>
            )}

            {replayHint && (
              <p className="sp-tour-hint">{replayHint}</p>
            )}

            <div className="sp-tour-footer">
              {roleGuide && (
                <button
                  type="button"
                  onClick={() => {
                    setTourOpen(false);
                    setRoleGuideOpen(true);
                  }}
                  className="sp-tour-guide-link"
                >
                  <BookOpenText size={15} weight="duotone" aria-hidden="true" />
                  <span>Panduan Peran</span>
                </button>
              )}

              <div className="sp-tour-actions">
                {stepIdx > 0 && (
                  <button
                    type="button"
                    onClick={handlePrev}
                    className="sp-tour-back-btn"
                    aria-label="Langkah sebelumnya"
                    title="Langkah sebelumnya"
                  >
                    <CaretLeft size={16} weight="bold" aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleNext}
                  className="sp-tour-next-btn"
                >
                  {isLastStep ? 'Selesai' : 'Lanjut'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {roleGuideOpen && roleGuide && (
        <div
          className="sp-role-guide-overlay"
          role="dialog"
          aria-modal="true"
          aria-label={`Panduan ${roleGuide.roleLabel}`}
          onClick={() => setRoleGuideOpen(false)}
        >
          <div className="sp-role-guide-card" onClick={(e) => e.stopPropagation()}>
            <div className="sp-role-guide-head">
              <div>
                <span className="sp-tour-role-chip" style={{ marginBottom: 6 }}>
                  {roleGuide.roleLabel}
                </span>
                <h2 className="sp-tour-title" style={{ marginBottom: 4 }}>
                  {roleGuide.title}
                </h2>
                {roleGuide.summary && (
                  <p className="sp-tour-desc" style={{ marginBottom: 0 }}>
                    {roleGuide.summary}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setRoleGuideOpen(false)}
                className="sp-tour-back-btn"
                aria-label="Tutup panduan peran"
              >
                <X size={16} weight="bold" aria-hidden="true" />
              </button>
            </div>

            <div className="sp-role-guide-body">
              {Array.isArray(roleGuide.workflows) && roleGuide.workflows.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {roleGuide.workflows.map((wf, idx) => (
                    <div key={wf.title || idx} className="sp-role-guide-step">
                      <span className="sp-role-guide-num">{idx + 1}</span>
                      <div>
                        <p style={{ margin: '0 0 2px', fontSize: 14, fontWeight: 600, color: 'var(--text, #1e1b3a)' }}>
                          {wf.title}
                        </p>
                        <p style={{ margin: 0, fontSize: 13, lineHeight: 1.55, color: 'var(--text-muted, #5f5b78)' }}>
                          {wf.text}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {Array.isArray(roleGuide.tips) && roleGuide.tips.length > 0 && (
                <div className="sp-role-guide-tips">
                  <p
                    style={{
                      margin: '0 0 6px',
                      fontSize: 13,
                      fontWeight: 700,
                      color: 'var(--primary, #5b4ba8)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                    }}
                  >
                    <Lightbulb size={16} weight="duotone" aria-hidden="true" />
                    Tips Penggunaan
                  </p>
                  <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.6, color: 'var(--text, #1e1b3a)' }}>
                    {roleGuide.tips.map((tip, idx) => (
                      <li key={idx}>{tip}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="sp-role-guide-foot">
              <p style={{ margin: 0, fontSize: 12, color: 'var(--text-muted, #5f5b78)' }}>
                Buka kembali lewat menu profil → <strong>Panduan Peran</strong>.
              </p>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {steps.length > 0 && !disabled && (
                  <button
                    type="button"
                    onClick={() => {
                      setRoleGuideOpen(false);
                      setStepIdx(0);
                      setTourOpen(true);
                    }}
                    className="sp-tour-next-btn"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                  >
                    <Play size={14} weight="fill" aria-hidden="true" />
                    <span>Mulai Tur Halaman Ini</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setRoleGuideOpen(false)}
                  className="sp-tour-skip-btn"
                  style={{ border: '1px solid var(--border-strong, #c9c5e2)', padding: '8px 14px' }}
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>,
    document.body
  );
}
