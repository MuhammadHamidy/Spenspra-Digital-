'use client';

import React, { useCallback, useEffect, useState } from 'react';

function prefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Mengamati kapan elemen masuk ke viewport untuk memicu kelas `.is-visible` pada `.reveal`.
 * Menggunakan callback ref, cek viewport langsung/scroll, serta failsafe timer agar elemen
 * (termasuk yang baru di-mount setelah loading atau di dalam iframe auto-height) tidak pernah
 * tertahan pada opacity: 0.
 */
export function useRevealOnScroll(threshold = 0) {
  const [node, setNode] = useState(null);
  const [visible, setVisible] = useState(false);
  const ref = useCallback((el) => {
    setNode(el);
  }, []);

  useEffect(() => {
    if (visible) return undefined;
    if (prefersReducedMotion() || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return undefined;
    }

    if (!node) return undefined;

    const isInViewport = () => {
      if (typeof window === 'undefined') return true;
      const rect = node.getBoundingClientRect();
      return rect.top < window.innerHeight + 120 && rect.bottom > -120;
    };

    const checkVisible = () => {
      if (isInViewport()) {
        setVisible(true);
      }
    };

    if (isInViewport()) {
      setVisible(true);
      return undefined;
    }

    const rafId = typeof requestAnimationFrame !== 'undefined' ? requestAnimationFrame(checkVisible) : 0;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      {
        threshold: Math.min(Math.max(Number(threshold) || 0, 0), 0.1),
        rootMargin: '120px 0px',
      }
    );

    observer.observe(node);
    window.addEventListener('scroll', checkVisible, { passive: true });
    const fallbackTimer = setTimeout(() => {
      setVisible(true);
    }, 700);

    return () => {
      if (rafId && typeof cancelAnimationFrame !== 'undefined') cancelAnimationFrame(rafId);
      clearTimeout(fallbackTimer);
      window.removeEventListener('scroll', checkVisible);
      observer.disconnect();
    };
  }, [node, threshold, visible]);

  return { ref, visible };
}

/**
 * Dekorasi latar SaaS sesuai design-system.md (blob, squircle gradien, garis kurva, dot grid hero).
 */
export function PageBackgroundDecor() {
  return (
    <div className="bg-decor" aria-hidden="true">
      <div className="hero-dots" />
      <div className="bg-decor__blob-tl" />
      <div className="bg-decor__blob-br" />
      <svg className="bg-decor__curve" viewBox="0 0 1440 900" preserveAspectRatio="none" fill="none">
        <path
          className="bg-decor__curve-path"
          d="M940 -40C990 120 1120 205 1480 145"
        />
        <path
          className="bg-decor__curve-path"
          d="M-40 760C160 690 320 740 410 940"
        />
      </svg>
      <div className="bg-decor__square" />
      <div className="bg-decor__square-bl" />
    </div>
  );
}

/**
 * Menghitung naik angka statistik dari 0 ke nilai target dalam durasi 800ms saat terlihat di layar.
 */
export function CountUpNumber({ value, duration = 800, format = true }) {
  const target = Number(value);
  const isValid = Number.isFinite(target);
  const { ref, visible } = useRevealOnScroll(0.1);
  const [displayValue, setDisplayValue] = useState(0);

  useEffect(() => {
    if (!isValid || target <= 0) {
      setDisplayValue(isValid ? target : 0);
      return undefined;
    }

    if (!visible) return undefined;

    if (prefersReducedMotion() || typeof requestAnimationFrame === 'undefined') {
      setDisplayValue(target);
      return undefined;
    }

    let frameId = 0;
    const startTime = performance.now();

    const step = (now) => {
      const progress = Math.min((now - startTime) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayValue(Math.round(target * eased));
      if (progress < 1) {
        frameId = requestAnimationFrame(step);
      } else {
        setDisplayValue(target);
      }
    };

    frameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frameId);
  }, [duration, isValid, target, visible]);

  const formatted = !isValid
    ? '0'
    : format
      ? new Intl.NumberFormat('id-ID').format(displayValue)
      : String(displayValue);

  return <span ref={ref}>{formatted}</span>;
}
