'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  decodeJwtPayload,
  getUserRole,
  isPrincipalRole,
  isStudentRole,
  tokenStorage,
} from '@/lib/tokenStorage';

function parseUserQueryParam(raw) {
  if (!raw) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;

  let parsed = null;
  if (trimmed.startsWith('{')) {
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      parsed = null;
    }
  }
  if (!parsed) {
    try {
      const b64 = trimmed.replace(/-/g, '+').replace(/_/g, '/');
      const json = decodeURIComponent(escape(atob(b64)));
      parsed = JSON.parse(json);
    } catch {
      parsed = null;
    }
  }
  if (!parsed || typeof parsed !== 'object') return null;

  return {
    id: parsed.id || parsed.user_id || parsed.person_id || parsed.sub || '',
    username: parsed.username || '',
    name: parsed.name || parsed.fullName || parsed.full_name || parsed.username || 'Pengguna Spenspra',
    role: parsed.role || parsed.roleName || parsed.peran || '',
    class_name: parsed.class_name || parsed.className || parsed.kelas || '',
    nisn: parsed.nisn || parsed.nimNip || '',
    nip: parsed.nip || '',
  };
}

function SsoCallbackHandler() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [status, setStatus] = useState('Memproses autentikasi Single Sign-On Spenspra...');

  useEffect(() => {
    const token = searchParams?.get('token') || searchParams?.get('access_token') || '';
    const userParam = searchParams?.get('user') || '';
    const academicYear = searchParams?.get('academic_year') || '2026/2027';
    const semester = searchParams?.get('semester') || 'GANJIL';
    const redirect = searchParams?.get('redirect') || '';

    if (!token) {
      setStatus('Token SSO tidak ditemukan. Mengarahkan kembali ke Beranda Kesiswaan...');
      const timer = setTimeout(() => {
        router.replace('/');
      }, 1200);
      return () => clearTimeout(timer);
    }

    let userObj = parseUserQueryParam(userParam);
    const jwtPayload = decodeJwtPayload(token);
    if (!userObj && jwtPayload) {
      userObj = {
        id: jwtPayload.user_id || jwtPayload.sub || '',
        username: jwtPayload.username || '',
        name: jwtPayload.name || jwtPayload.full_name || jwtPayload.username || 'Pengguna Spenspra',
        role: jwtPayload.role || '',
        class_name: jwtPayload.class_name || '',
        nisn: jwtPayload.nisn || '',
      };
    } else if (userObj && jwtPayload) {
      userObj = {
        ...userObj,
        id: userObj.id || jwtPayload.user_id || jwtPayload.sub || '',
        role: userObj.role || jwtPayload.role || '',
        class_name: userObj.class_name || jwtPayload.class_name || '',
        nisn: userObj.nisn || jwtPayload.nisn || '',
      };
    }

    tokenStorage.setSession({
      token,
      user: userObj,
      academicYear,
      semester,
    });

    const role = getUserRole(userObj);
    let target = redirect && redirect.startsWith('/') ? redirect : '';
    if (!target) {
      if (isPrincipalRole(role)) {
        target = '/tatib';
      } else if (isStudentRole(role)) {
        target = '/bk/konseling';
      } else if (['GURU_BK', 'BK', 'KONSELOR', 'KESISWAAN'].includes(role)) {
        target = '/bk/panel';
      } else {
        target = '/';
      }
    }

    setStatus('Autentikasi berhasil! Membuka layanan Kesiswaan & BK...');
    router.replace(target);
  }, [router, searchParams]);

  return (
    <div className="min-h-screen bg-[#F8F9FC] flex items-center justify-center p-6">
      <div className="max-w-md w-full rounded-[16px] border border-[#E5E7EB] bg-white p-6 text-center space-y-3 shadow-xs">
        <div className="mx-auto h-12 w-12 rounded-[10px] border border-[#E5E7EB] p-1.5 flex items-center justify-center">
          <img src="/image/new_logo_prambon.png" alt="SMPN 1 Prambon" className="h-full w-full object-contain" />
        </div>
        <h1 className="text-base font-bold text-[#172033]">SSO Callback — Kesiswaan &amp; BK</h1>
        <p className="text-xs text-[#667085]">{status}</p>
      </div>
    </div>
  );
}

export default function KesiswaanSsoCallbackPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs text-[#667085]">Memuat sesi SSO...</div>}>
      <SsoCallbackHandler />
    </Suspense>
  );
}
