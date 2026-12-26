'use client';

import React, { useEffect, useState } from 'react';
import { ArrowRight } from '@phosphor-icons/react';
import { PageBackgroundDecor } from '@/components/MotionPrimitives';
import { Badge, Button, Panel, Tile } from '@/components/ui';

export function resolveSsoPortalBase() {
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
    if (/^rapor\./i.test(hostname)) {
      return `${protocol}//${hostname.replace(/^rapor\./i, 'sso.')}`;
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

export default function SsoAdminRedirectPage({
  targetPath = '/admin/erapor/subjects',
  title = 'Pengelolaan e-Rapor Dipindahkan ke Panel Admin SSO',
}) {
  const [targetUrl, setTargetUrl] = useState('');

  useEffect(() => {
    const cleanPath = targetPath.startsWith('/') ? targetPath : `/${targetPath}`;
    const query = typeof window !== 'undefined' ? window.location.search : '';
    const nextUrl = `${resolveSsoPortalBase()}${cleanPath}${query}`;
    setTargetUrl(nextUrl);
    const timer = setTimeout(() => {
      window.location.replace(nextUrl);
    }, 150);
    return () => clearTimeout(timer);
  }, [targetPath]);

  const fallbackUrl =
    targetUrl || `${resolveSsoPortalBase()}${targetPath.startsWith('/') ? targetPath : `/${targetPath}`}`;

  return (
    <div className="callback-page overflow-hidden">
      <PageBackgroundDecor />
      <Panel className="callback-card">
        <Badge tone="primary">Administrasi Pusat SSO</Badge>
        <Tile tone="primary" className="w-full flex flex-col items-center gap-3 text-center">
          <span className="tile__icon" aria-hidden="true">
            <ArrowRight size={20} weight="duotone" />
          </span>
          <div className="space-y-1">
            <h1 className="card-title m-0">{title}</h1>
            <p className="hint m-0">
              Halaman administrasi dan pengelolaan e-Rapor kini terpusat di <strong>Panel Admin SSO Spenspra</strong>. Anda sedang dialihkan otomatis...
            </p>
          </div>
        </Tile>
        <div className="actions justify-center">
          <Button
            href={fallbackUrl}
            variant="primary"
            endIcon={<ArrowRight size={16} weight="duotone" aria-hidden="true" />}
          >
            Buka di Panel Admin SSO
          </Button>
        </div>
      </Panel>
    </div>
  );
}
