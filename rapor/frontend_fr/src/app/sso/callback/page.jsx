'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, WarningCircle } from '@phosphor-icons/react';
import { PageBackgroundDecor } from '@/components/MotionPrimitives';
import { Badge, Button, Panel, Tile } from '@/components/ui';
import { tokenStorage } from '@/lib/common/tokenStorage';
import { computeCurrentAcademicPeriod } from '@/lib/academicPeriod';

function CallbackLoadingState() {
  return (
    <div className="callback-page overflow-hidden">
      <PageBackgroundDecor />
      <Panel className="callback-card">
        <Badge tone="primary">Autentikasi SSO</Badge>
        <Tile tone="primary" className="w-full flex flex-col items-center gap-2 text-center">
          <span className="spinner" aria-hidden="true" />
          <p className="list-title m-0">Menyelesaikan autentikasi SSO...</p>
          <p className="hint m-0">Mohon tunggu sebentar, Anda sedang dialihkan.</p>
        </Tile>
      </Panel>
    </div>
  );
}

function SSOCallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [error, setError] = useState('');

  useEffect(() => {
    const accessToken = searchParams.get('access_token');
    const institutionId = searchParams.get('institution_id') || 'smpn1prambon';
    const encodedUser = searchParams.get('user');

    if (!accessToken) {
      setError('Callback SSO tidak lengkap. Token autentikasi wajib dikirim.');
      return;
    }

    let user = { id: searchParams.get('sub') || '', roleName: 'GURU' };

    // Ekstrak klaim dari payload JWT sebagai baseline jika parameter ?user tidak dikirim
    try {
      const parts = accessToken.split('.');
      if (parts.length === 3) {
        const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
        const jwtClaims = JSON.parse(decodeURIComponent(escape(atob(base64))));
        user = {
          ...user,
          id: jwtClaims.sub || jwtClaims.id || user.id,
          fullName: jwtClaims.full_name || jwtClaims.fullName || jwtClaims.name || '',
          full_name: jwtClaims.full_name || jwtClaims.fullName || jwtClaims.name || '',
          roleName: jwtClaims.role_name || jwtClaims.roleName || jwtClaims.role || user.roleName,
          role: jwtClaims.role_name || jwtClaims.roleName || jwtClaims.role || user.roleName,
          username: jwtClaims.username || '',
          nisn: jwtClaims.nisn || '',
          nimNip: jwtClaims.nip || jwtClaims.nim_nip || jwtClaims.nisn || '',
          className: jwtClaims.class_name || jwtClaims.className || '',
        };
      }
    } catch (jwtErr) {
      console.warn('Gagal mendekode payload JWT:', jwtErr);
    }

    if (encodedUser) {
      try {
        const normalized = encodedUser.replace(/ /g, '+');
        const decoded = decodeURIComponent(escape(atob(normalized)));
        user = { ...user, ...JSON.parse(decoded) };
      } catch {
        try {
          const normalized = encodedUser.replace(/ /g, '+');
          user = { ...user, ...JSON.parse(atob(normalized)) };
        } catch (e) {
          console.warn('Gagal membaca data pengguna dari SSO callback:', e);
        }
      }
    }

    tokenStorage.setToken(accessToken);
    tokenStorage.setInstitutionId(institutionId);
    tokenStorage.setUser(user);

    // Sinkronisasi Tahun Ajaran, Semester, dan KKM dari Super Admin SSO
    const academicYear = searchParams.get('academic_year');
    const academicSemester = searchParams.get('academic_semester');
    const schoolKkm = searchParams.get('school_kkm');

    if (academicYear || academicSemester || schoolKkm) {
      try {
        const defPeriod = computeCurrentAcademicPeriod();
        const periodData = {
          year: academicYear || defPeriod.year,
          semester: (academicSemester || defPeriod.semester).toUpperCase(),
          kkm: Number(schoolKkm) || defPeriod.kkm,
        };
        localStorage.setItem('spenspra_academic_period', JSON.stringify(periodData));
        if (schoolKkm) {
          localStorage.setItem('spenspra_school_kkm', String(schoolKkm));
        }

        const isProd = typeof window !== 'undefined' && window.location.hostname.includes('spenspra');
        const domainPart = isProd ? '; domain=.spenspra.com' : '';
        document.cookie = `spenspra_academic_year=${encodeURIComponent(periodData.year)}; path=/${domainPart}; max-age=31536000; SameSite=Lax`;
        document.cookie = `spenspra_academic_semester=${encodeURIComponent(periodData.semester)}; path=/${domainPart}; max-age=31536000; SameSite=Lax`;
        document.cookie = `spenspra_school_kkm=${encodeURIComponent(periodData.kkm)}; path=/${domainPart}; max-age=31536000; SameSite=Lax`;

        document.cookie = `spenspra_academic_year=${encodeURIComponent(periodData.year)}; path=/; max-age=31536000; SameSite=Lax`;
        document.cookie = `spenspra_academic_semester=${encodeURIComponent(periodData.semester)}; path=/; max-age=31536000; SameSite=Lax`;
        document.cookie = `spenspra_school_kkm=${encodeURIComponent(periodData.kkm)}; path=/; max-age=31536000; SameSite=Lax`;
      } catch (err) {}
    }

    const redirectPath = searchParams.get('redirect');
    router.replace(redirectPath || '/');
  }, [router, searchParams]);

  if (error) {
    const ssoLoginUrl =
      typeof window !== 'undefined' && window.location.hostname.includes('spenspra.com')
        ? 'https://sso.spenspra.com/login'
        : typeof window !== 'undefined' && window.location.hostname.includes('spenspra.sch.id')
          ? 'https://sso.spenspra.sch.id/login'
          : (process.env.NEXT_PUBLIC_SSO_LOGIN_URL || 'http://sso.localhost/login');

    return (
      <div className="callback-page overflow-hidden">
        <PageBackgroundDecor />
        <Panel className="callback-card">
          <Badge tone="danger">Autentikasi Gagal</Badge>
          <Tile tone="danger" className="w-full flex flex-col items-center gap-2 text-center">
            <span className="tile__icon" aria-hidden="true">
              <WarningCircle size={20} weight="duotone" />
            </span>
            <h1 className="card-title m-0">Gagal Menyelesaikan Autentikasi</h1>
            <p className="hint m-0">{error}</p>
          </Tile>
          <div className="actions justify-center">
            <Button
              href={ssoLoginUrl}
              variant="primary"
              startIcon={<ArrowLeft size={16} weight="duotone" aria-hidden="true" />}
            >
              Kembali ke Login SSO
            </Button>
          </div>
        </Panel>
      </div>
    );
  }

  return <CallbackLoadingState />;
}

export default function SSOCallbackPage() {
  return (
    <Suspense fallback={<CallbackLoadingState />}>
      <SSOCallbackContent />
    </Suspense>
  );
}
