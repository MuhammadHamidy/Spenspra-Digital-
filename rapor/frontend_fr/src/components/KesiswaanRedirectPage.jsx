'use client';

import React, { useEffect, useState } from 'react';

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
    <div className="min-h-[60vh] flex items-center justify-center p-6">
      <div className="max-w-md w-full rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4 text-center">
        <div className="mx-auto w-10 h-10 rounded-full bg-indigo-50 text-indigo-700 flex items-center justify-center font-bold text-sm">
          →
        </div>
        <div className="space-y-1">
          <h1 className="text-base font-bold text-slate-900">{title}</h1>
          <p className="text-xs text-slate-600 leading-relaxed">
            Fitur Perangkat Pembelajaran, Presensi JP, Guru Piket, QR Kelas, dan Rekap WA Orang Tua kini berada di layanan terpisah <strong>Kesiswaan Spenspra</strong>. Anda sedang dialihkan otomatis...
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2 justify-center pt-1">
          <a
            href={fallbackUrl}
            className="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-indigo-700 text-xs font-bold text-white hover:bg-indigo-800"
          >
            Buka di Layanan Kesiswaan →
          </a>
          <a
            href={ssoHome}
            className="inline-flex items-center justify-center px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Kembali ke Portal Guru
          </a>
        </div>
      </div>
    </div>
  );
}
