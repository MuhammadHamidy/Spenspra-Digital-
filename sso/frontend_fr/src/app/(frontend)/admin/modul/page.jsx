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
  desiredPathRef.current = path;
  const [iframeKey, setIframeKey] = useState(0);
  const [bootTarget, setBootTarget] = useState(() => ({ app, path, key: 0 }));

  useEffect(() => {
    const handleMessage = (event) => {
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
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  useEffect(() => {
    if (!app) return;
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
    <div className="h-full w-full min-w-0 flex flex-col min-h-0 px-3 sm:px-5 pb-3 gap-2">
      <div className="shrink-0 w-full min-w-0 flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-2 bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-md)]">
        <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
          <Badge tone={moduleTone} className="shrink-0">
            {APP_LABEL_MAP[app] || app.toUpperCase()}
          </Badge>
          <h1 className="text-sm sm:text-base font-semibold truncate m-0">{title}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <Button variant="secondary" size="sm" onClick={handleRestartIframeTour}>
            Panduan
          </Button>
          <Button variant="secondary" size="sm" onClick={handleReload}>
            Muat Ulang
          </Button>
          {fullPageUrl && (
            <Button variant="ghost" size="sm" href={fullPageUrl} external>
              Layar Penuh
            </Button>
          )}
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-hidden rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)]">
        <iframe
          ref={iframeRef}
          key={`${bootTarget.app}-${bootTarget.key}`}
          src={iframeUrl}
          title={title}
          allow="clipboard-write; clipboard-read; camera"
          className="w-full h-full block border-0"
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
