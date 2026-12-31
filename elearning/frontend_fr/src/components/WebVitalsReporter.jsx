'use client';

import { useReportWebVitals } from 'next/web-vitals';

const THRESHOLDS = {
  LCP: [2500, 4000],
  INP: [200, 500],
  CLS: [0.1, 0.25],
  FCP: [1800, 3000],
  TTFB: [800, 1800],
};

function classifyMetric(name, value) {
  const pair = THRESHOLDS[name];
  if (!pair) return 'unknown';
  if (value <= pair[0]) return 'good';
  if (value <= pair[1]) return 'needs-improvement';
  return 'poor';
}

export default function WebVitalsReporter({ appName = 'elearning' }) {
  useReportWebVitals((metric) => {
    if (typeof window === 'undefined' || !metric?.name) return;

    const rating = metric.rating || classifyMetric(metric.name, metric.value);
    const entry = {
      name: metric.name,
      value: Math.round(metric.name === 'CLS' ? metric.value * 1000 : metric.value) / (metric.name === 'CLS' ? 1000 : 1),
      rating,
      navigationType: metric.navigationType || 'navigate',
      path: window.location.pathname,
      ts: Date.now(),
    };

    try {
      if (!window.__SPENSPRA_WEB_VITALS__) {
        window.__SPENSPRA_WEB_VITALS__ = {};
      }
      if (!window.__SPENSPRA_WEB_VITALS__[appName]) {
        window.__SPENSPRA_WEB_VITALS__[appName] = {};
      }
      window.__SPENSPRA_WEB_VITALS__[appName][metric.name] = entry;

      const storageKey = `spenspra_web_vitals_${appName}`;
      const existing = JSON.parse(window.sessionStorage.getItem(storageKey) || '{}');
      existing[metric.name] = entry;
      window.sessionStorage.setItem(storageKey, JSON.stringify(existing));
    } catch {
      // Ignore storage quota or restricted context errors
    }

    const debugEnabled =
      process.env.NODE_ENV !== 'production' ||
      window.location.search.includes('debug_vitals=1');
    if (debugEnabled) {
      const unit = metric.name === 'CLS' ? '' : 'ms';
      console.info(
        `[WebVitals:${appName}] ${metric.name}=${entry.value}${unit} (${rating}) @ ${entry.path}`
      );
    }
  });

  return null;
}
