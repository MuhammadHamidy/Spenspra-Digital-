'use client';

import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/features/auth/presentation/useAuth';
import { getRole, isAdminRole } from '@/lib/access/portalAccess';
import { buildPortalAppUrl } from '@/lib/features/adminAccess/crossAppUrl';
import { Badge, Button, getCategoryTone } from '@/components/ui';

const APP_LABEL_MAP = {
  kesiswaan: 'Kesiswaan, Kurikulum & BK',
  elearning: 'e-Ujian CBT & Spenspra Belajar',
  perpus: 'e-Perpustakaan & Literasi',
  rapor: 'e-Rapor Spenspra',
};

function appendEmbedParam(rawPath) {
  const clean = String(rawPath || '/').trim() || '/';
  if (clean.includes('embed=1')) return clean;
  return clean.includes('?') ? `${clean}&embed=1` : `${clean}?embed=1`;
}

function AdminModuleEmbedContent() {
  const searchParams = useSearchParams();
  const { user, loading } = useAuth();
  const role = getRole(user);
  const isAdmin = isAdminRole(role);

  const app = String(searchParams?.get('app') || '').toLowerCase();
  const path = searchParams?.get('path') || '/';
  const title = searchParams?.get('title') || APP_LABEL_MAP[app] || 'Modul Sekolah';

  const iframeRef = useRef(null);
  const readyAppRef = useRef('');
  const activePathRef = useRef(path);
  const desiredPathRef = useRef(path);
  const viewportRafRef = useRef(0);
  desiredPathRef.current = path;
  const [iframeKey, setIframeKey] = useState(0);
  const [iframeHeight, setIframeHeight] = useState(760);
  const [bootTarget, setBootTarget] = useState(() => ({ app, path, key: 0 }));

  const sendViewportMetrics = useMemo(() => {
    const post = () => {
      const iframe = iframeRef.current;
      if (!iframe?.contentWindow || typeof window === 'undefined') return;
      const rect = iframe.getBoundingClientRect();
      const visibleTop = Math.max(0, Math.round(-rect.top));
      const visibleBottom = Math.min(rect.height, Math.round(window.innerHeight - rect.top));
      const visibleHeight = Math.max(320, Math.round(visibleBottom - visibleTop));
      try {
        iframe.contentWindow.postMessage(
          {
            type: 'SPENSPRA_EMBED_VIEWPORT',
            visibleTop,
            visibleHeight,
            viewportHeight: window.innerHeight,
          },
          '*'
        );
      } catch {}
    };
    return () => {
      if (typeof window === 'undefined') return;
      if (viewportRafRef.current) cancelAnimationFrame(viewportRafRef.current);
      viewportRafRef.current = requestAnimationFrame(post);
    };
  }, []);

  useEffect(() => {
    const handleMessage = (event) => {
      if (event?.data?.type === 'SPENSPRA_EMBED_HEIGHT') {
        const rawH = Number(event.data.height);
        if (Number.isFinite(rawH) && rawH > 0) {
          const clamped = Math.max(520, Math.min(20000, Math.ceil(rawH)));
          setIframeHeight((prev) => (Math.abs(prev - clamped) >= 2 ? clamped : prev));
        }
        sendViewportMetrics();
        return;
      }
      if (event?.data?.type === 'SPENSPRA_EMBED_READY' && event.data?.app) {
        const readyApp = String(event.data.app).toLowerCase();
        readyAppRef.current = readyApp;
        const reportedPath = event.data?.path ? String(event.data.path) : '';
        if (reportedPath) {
          activePathRef.current = reportedPath;
        }
        const desired = desiredPathRef.current;
        if (
          desired &&
          reportedPath &&
          desired.split('?')[0] !== reportedPath.split('?')[0] &&
          iframeRef.current?.contentWindow
        ) {
          activePathRef.current = desired;
          iframeRef.current.contentWindow.postMessage(
            { type: 'SPENSPRA_EMBED_NAVIGATE', path: appendEmbedParam(desired) },
            '*'
          );
        }
        sendViewportMetrics();
      }
    };
    window.addEventListener('message', handleMessage);
    window.addEventListener('scroll', sendViewportMetrics, { capture: true, passive: true });
    window.addEventListener('resize', sendViewportMetrics, { passive: true });
    sendViewportMetrics();
    return () => {
      if (viewportRafRef.current) cancelAnimationFrame(viewportRafRef.current);
      window.removeEventListener('message', handleMessage);
      window.removeEventListener('scroll', sendViewportMetrics, { capture: true });
      window.removeEventListener('resize', sendViewportMetrics);
    };
  }, [sendViewportMetrics]);

  useEffect(() => {
    sendViewportMetrics();
  }, [iframeHeight, sendViewportMetrics]);

  useEffect(() => {
    if (!app) return;
    setIframeHeight(760);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0 });
    }
    if (bootTarget.app !== app || bootTarget.key !== iframeKey) {
      readyAppRef.current = '';
      activePathRef.current = path;
      setBootTarget({ app, path, key: iframeKey });
      return;
    }
    if (activePathRef.current === path) return;

    const embedPath = appendEmbedParam(path);
    if (readyAppRef.current === app && iframeRef.current?.contentWindow) {
      activePathRef.current = path;
      iframeRef.current.contentWindow.postMessage(
        { type: 'SPENSPRA_EMBED_NAVIGATE', path: embedPath },
        '*'
      );
    } else {
      readyAppRef.current = '';
      activePathRef.current = path;
      setBootTarget({ app, path, key: iframeKey });
    }
  }, [app, path, iframeKey, bootTarget.app, bootTarget.key]);

  const iframeUrl = useMemo(() => {
    if (!user || !bootTarget.app) return '';
    return buildPortalAppUrl(bootTarget.app, appendEmbedParam(bootTarget.path), user);
  }, [bootTarget.app, bootTarget.path, user]);

  const fullPageUrl = useMemo(() => {
    if (!user || !app) return '';
    return buildPortalAppUrl(app, path, user);
  }, [app, path, user]);

  const handleReload = () => {
    readyAppRef.current = '';
    setIframeKey((k) => k + 1);
  };

  const handleRestartIframeTour = () => {
    if (iframeRef.current?.contentWindow) {
      iframeRef.current.contentWindow.postMessage({ type: 'SPENSPRA_EMBED_RESTART_TOUR' }, '*');
    }
  };

  if (loading) {
    return (
      <div className="page">
        <div className="empty">Menyiapkan ruang kerja modul...</div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="page">
        <div className="alert alert-danger">
          Akses modul terpadu hanya tersedia untuk Administrator Sekolah.
        </div>
      </div>
    );
  }

  if (!iframeUrl) {
    return (
      <div className="page">
        <div className="empty">
          Pilih salah satu menu modul di sidebar kiri untuk membukanya langsung di dalam panel admin ini.
        </div>
      </div>
    );
  }

  const moduleTone = getCategoryTone(app, 'primary');

  return (
    <div className="w-full min-w-0 flex flex-col px-3 sm:px-5 pb-6 gap-2.5">
      <div className="shrink-0 w-full min-w-0 flex flex-col md:flex-row md:items-center md:justify-between gap-2.5 px-3 sm:px-4 py-2.5 bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-md)]">
        <div className="flex flex-wrap items-center gap-2 min-w-0 md:flex-1">
          <Badge tone={moduleTone} className="max-w-full truncate shrink-0">
            {APP_LABEL_MAP[app] || app.toUpperCase()}
          </Badge>
          <h1 className="text-sm sm:text-base font-semibold text-[var(--text)] truncate min-w-0 m-0">
            {title}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 w-full md:w-auto md:shrink-0">
          <Button variant="secondary" size="sm" className="flex-1 md:flex-none justify-center" onClick={handleRestartIframeTour}>
            Panduan
          </Button>
          <Button variant="secondary" size="sm" className="flex-1 md:flex-none justify-center" onClick={handleReload}>
            Muat Ulang
          </Button>
          {fullPageUrl && (
            <Button variant="ghost" size="sm" className="flex-1 md:flex-none justify-center" href={fullPageUrl} external>
              Layar Penuh
            </Button>
          )}
        </div>
      </div>

      <div className="w-full overflow-hidden rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)]">
        <iframe
          ref={iframeRef}
          key={`${bootTarget.app}-${bootTarget.key}`}
          src={iframeUrl}
          title={title}
          scrolling="no"
          onLoad={sendViewportMetrics}
          allow="clipboard-write; clipboard-read; camera"
          style={{ height: `${iframeHeight}px`, minHeight: 'calc(100dvh - 150px)' }}
          className="w-full block border-0 overflow-hidden"
        />
      </div>
    </div>
  );
}

export default function AdminEmbeddedModulePage() {
  return (
    <Suspense
      fallback={
        <div className="page">
          <div className="empty">Memuat modul administrasi terpadu...</div>
        </div>
      }
    >
      <AdminModuleEmbedContent />
    </Suspense>
  );
}
