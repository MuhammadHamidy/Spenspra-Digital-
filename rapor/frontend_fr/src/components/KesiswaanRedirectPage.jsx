'use client';

import React, { useEffect, useState } from 'react';
import { ArrowRight } from '@phosphor-icons/react';
import { PageBackgroundDecor } from '@/components/MotionPrimitives';
import { Badge, Button, Panel, Tile } from '@/components/ui';

function resolveSsoPortalBase() {
  if (process.env.NEXT_PUBLIC_SSO_URL) {
    return process.env.NEXT_PUBLIC_SSO_URL.replace(/\/+$/, '');
  }
  if (process.env.NEXT_PUBLIC_SSO_LOGIN_URL) {
    return process.env.NEXT_PUBLIC_SSO_LOGIN_URL.replace(/\/login.*$/, '').replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined') {
    const { protocol, hostname } = window.location;
    if (hostname.includes('localhost') || hostname === '127.0.0.1') {
      return 'http://localhost:3000';
    }
    if (hostname.includes('spenspra.com')) {
      return `${protocol}//sso.spenspra.com`;
    }
    if (hostname.includes('spenspra.sch.id')) {
      return `${protocol}//sso.spenspra.sch.id`;
    }
  }
  return 'https://sso.spenspra.com';
}

export function resolveKesiswaanFrontendBase() {
  if (process.env.NEXT_PUBLIC_KESISWAAN_URL) {
    return process.env.NEXT_PUBLIC_KESISWAAN_URL.replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined') {
    const { protocol, hostname } = window.location;
    if (hostname.includes('localhost') || hostname === '127.0.0.1') {
      return 'http://localhost:3005';
    }
    if (/^rapor\./i.test(hostname)) {
      return `${protocol}//${hostname.replace(/^rapor\./i, 'kesiswaan.')}`;
    }
    if (hostname.includes('spenspra.com')) {
      return `${protocol}//kesiswaan.spenspra.com`;
    }
    if (hostname.includes('spenspra.sch.id')) {
      return `${protocol}//kesiswaan.spenspra.sch.id`;
    }
  }
  return 'https://kesiswaan.spenspra.com';
}

export default function KesiswaanRedirectPage({
  targetPath = '/',
  title = 'Layanan Dipindahkan ke Portal Kesiswaan',
}) {
  const [targetUrl, setTargetUrl] = useState('');

  useEffect(() => {
    const cleanPath = targetPath.startsWith('/') ? targetPath : `/${targetPath}`;
    const query = typeof window !== 'undefined' ? window.location.search : '';
    const nextUrl = `${resolveKesiswaanFrontendBase()}${cleanPath}${query}`;
    setTargetUrl(nextUrl);
    const timer = setTimeout(() => {
      window.location.replace(nextUrl);
    }, 150);
    return () => clearTimeout(timer);
  }, [targetPath]);

  const fallbackUrl =
    targetUrl || `${resolveKesiswaanFrontendBase()}${targetPath.startsWith('/') ? targetPath : `/${targetPath}`}`;
  const ssoHome = `${resolveSsoPortalBase()}/guru`;

  return (
    <div className="callback-page overflow-hidden">
      <PageBackgroundDecor />
      <Panel className="callback-card">
        <Badge tone="primary">Portal Kesiswaan</Badge>
        <Tile tone="primary" className="w-full flex flex-col items-center gap-3 text-center">
          <span className="tile__icon" aria-hidden="true">
            <ArrowRight size={20} weight="duotone" />
          </span>
          <div className="space-y-1">
            <h1 className="card-title m-0">{title}</h1>
            <p className="hint m-0">
              Fitur Perangkat Pembelajaran, Presensi JP, Guru Piket, QR Kelas, dan Rekap WA Orang Tua kini berada di layanan terpisah <strong>Kesiswaan Spenspra</strong>. Anda sedang dialihkan otomatis...
            </p>
          </div>
        </Tile>
        <div className="actions justify-center">
          <Button
            href={fallbackUrl}
            variant="primary"
            endIcon={<ArrowRight size={16} weight="duotone" aria-hidden="true" />}
          >
            Buka di Layanan Kesiswaan
          </Button>
          <Button href={ssoHome} variant="secondary">
            Kembali ke Portal Guru
          </Button>
        </div>
      </Panel>
    </div>
  );
}
