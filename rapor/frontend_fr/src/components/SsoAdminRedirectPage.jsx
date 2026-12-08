'use client';

import React, { useEffect, useState } from 'react';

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
    <div className="min-h-[60vh] flex items-center justify-center p-6">
      <div className="max-w-md w-full rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4 text-center">
        <div className="mx-auto w-10 h-10 rounded-full bg-indigo-50 text-indigo-700 flex items-center justify-center font-bold text-sm">
          →
        </div>
        <div className="space-y-1">
          <h1 className="text-base font-bold text-slate-900">{title}</h1>
          <p className="text-xs text-slate-600 leading-relaxed">
            Halaman administrasi dan pengelolaan e-Rapor kini terpusat di <strong>Panel Admin SSO Spenspra</strong>. Anda sedang dialihkan otomatis...
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2 justify-center pt-1">
          <a
            href={fallbackUrl}
            className="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-indigo-700 text-xs font-bold text-white hover:bg-indigo-800"
          >
            Buka di Panel Admin SSO →
          </a>
        </div>
      </div>
    </div>
  );
}
