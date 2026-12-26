'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowRight, WarningCircle } from '@phosphor-icons/react';
import { PageBackgroundDecor } from '@/components/MotionPrimitives';
import { Badge, Button, Panel, Tile } from '@/components/ui';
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
      if (target && target.includes('embed=1') && typeof window !== 'undefined') {
        try {
          sessionStorage.setItem('spenspra_embed_mode', '1');
        } catch {}
      }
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

      const serviceLabel = target?.startsWith('/bk') ? 'BK' : 'Kesiswaan';
      setStatus(`Autentikasi aman berhasil! Membuka layanan ${serviceLabel}...`);
      router.replace(target);
    })();

    return () => {
      active = false;
    };
  }, [router, searchParams]);

  const redirectParam = searchParams?.get('redirect') || '';
  const isEmbeddedView =
    redirectParam.includes('embed=1') ||
    (typeof window !== 'undefined' && window.self !== window.top);

  if (isEmbeddedView && !failed) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[var(--bg)]">
        <div className="inline-flex items-center gap-3 px-4 py-3 rounded-[var(--radius-md)] bg-[var(--surface)] border border-[var(--border)] shadow-sm text-sm text-[var(--text-muted)]">
          <span className="spinner shrink-0" aria-hidden="true" />
          <span>Membuka modul...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="callback-page">
      <PageBackgroundDecor />
      <Panel className="callback-card">
        <div className="shell-brand-logo">
          <img src="/image/new_logo_prambon.png" alt="SMPN 1 Prambon" className="h-full w-full object-contain" />
        </div>
        <Badge tone={failed ? 'danger' : 'primary'}>
          {failed ? 'Autentikasi Gagal' : 'Single Sign-On'}
        </Badge>
        <h1 className="card-title m-0">SSO Callback — Spenspra</h1>
        <Tile tone={failed ? 'danger' : 'primary'} className="w-full flex items-center justify-center gap-2.5 text-left">
          {failed ? (
            <WarningCircle size={20} weight="duotone" className="shrink-0" aria-hidden="true" />
          ) : (
            <span className="spinner shrink-0" aria-hidden="true" />
          )}
          <p className="list-meta m-0">{status}</p>
        </Tile>
        {failed && (
          <Button
            href={buildSsoLoginUrl('/')}
            variant="primary"
            endIcon={<ArrowRight size={16} weight="bold" aria-hidden="true" />}
          >
            Ulangi Masuk SSO
          </Button>
        )}
      </Panel>
    </div>
  );
}

export default function KesiswaanSsoCallbackPage() {
  return (
    <Suspense
      fallback={
        <div className="callback-page">
          <PageBackgroundDecor />
          <Panel className="callback-card">
            <p className="list-meta m-0">Memuat sesi SSO...</p>
          </Panel>
        </div>
      }
    >
      <SsoCallbackHandler />
    </Suspense>
  );
}
