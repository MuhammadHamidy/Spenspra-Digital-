'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { kesiswaanApi } from '@/lib/kesiswaanApi';
import {
  buildSsoLoginUrl,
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
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    const token = searchParams?.get('token') || searchParams?.get('access_token') || '';
    const userParam = searchParams?.get('user') || '';
    const academicYear = searchParams?.get('academic_year') || '';
    const semester = searchParams?.get('semester') || '';
    const redirect = searchParams?.get('redirect') || '';

    if (!token) {
      setStatus('Token SSO tidak ditemukan. Mengarahkan kembali ke Beranda Kesiswaan...');
      const timer = setTimeout(() => {
        router.replace('/');
      }, 1200);
      return () => {
        active = false;
        clearTimeout(timer);
      };
    }

    (async () => {
      const sessionRes = await kesiswaanApi.establishSession(token);
      if (!active) return;
      if (!sessionRes?.success || !sessionRes.data?.authenticated) {
        tokenStorage.clear();
        setFailed(true);
        setStatus(sessionRes?.error?.message || 'Gagal membangun sesi aman HttpOnly dengan server Kesiswaan.');
        return;
      }

      const serverUser = sessionRes.data.user || {};
      let userObj = parseUserQueryParam(userParam);
      const jwtPayload = decodeJwtPayload(token);
      userObj = {
        ...(jwtPayload ? {
          id: jwtPayload.user_id || jwtPayload.sub || '',
          username: jwtPayload.username || '',
          name: jwtPayload.name || jwtPayload.full_name || jwtPayload.username || 'Pengguna Spenspra',
          role: jwtPayload.role || '',
          class_name: jwtPayload.class_name || '',
          nisn: jwtPayload.nisn || '',
        } : {}),
        ...(userObj || {}),
        ...serverUser,
        id: serverUser.id || userObj?.id || '',
        role: serverUser.role || userObj?.role || '',
        name: serverUser.name || userObj?.name || serverUser.username || 'Pengguna Spenspra',
        class_name: serverUser.class_name || userObj?.class_name || '',
        nisn: serverUser.nisn || userObj?.nisn || '',
      };

      tokenStorage.setSession({
        user: userObj,
        academicYear,
        semester,
      });

      const role = getUserRole(userObj);
      let target = redirect && redirect.startsWith('/') ? redirect : '';
      if (!target) {
        if (isPrincipalRole(role)) {
          target = '/ketertiban';
        } else if (isStudentRole(role)) {
          target = '/bk/konseling';
        } else if (['GURU_BK', 'BK', 'KONSELOR', 'KESISWAAN'].includes(role)) {
          target = '/bk/panel';
        } else {
          target = '/';
        }
      }

      setStatus('Autentikasi aman berhasil! Membuka layanan Kesiswaan & BK...');
      router.replace(target);
    })();

    return () => {
      active = false;
    };
  }, [router, searchParams]);

  return (
    <div className="kesiswaan-callback">
      <div className="kesiswaan-callback-card space-y-3">
        <div className="kesiswaan-callback-logo">
          <img src="/image/new_logo_prambon.png" alt="SMPN 1 Prambon" className="h-full w-full object-contain" />
        </div>
        <h1 className="text-base font-bold text-[#172033]">SSO Callback — Kesiswaan &amp; BK</h1>
        <p className="text-xs text-[#667085]">{status}</p>
        {failed && (
          <a
            href={buildSsoLoginUrl('/')}
            className="inline-block px-4 py-2 rounded-lg bg-[#4B3B78] text-xs font-bold text-white"
          >
            Ulangi Masuk SSO →
          </a>
        )}
      </div>
    </div>
  );
}

export default function KesiswaanSsoCallbackPage() {
  return (
    <Suspense fallback={<div className="kesiswaan-callback-fallback p-8 text-center text-xs text-[#667085]">Memuat sesi SSO...</div>}>
      <SsoCallbackHandler />
    </Suspense>
  );
}
