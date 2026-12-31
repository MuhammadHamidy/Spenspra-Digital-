'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowRight, WarningCircle } from '@phosphor-icons/react';
import { PageBackgroundDecor } from '@/components/MotionPrimitives';
import { Badge, Button, Panel, Tile } from '@/components/ui';
import { tokenStorage } from '@/lib/common/tokenStorage';

function CallbackLoadingState() {
  return (
    <div className="callback-page">
      <PageBackgroundDecor />
      <Panel className="callback-card">
        <div className="shell-brand-logo">
          <img
            src="/image/new_logo_prambon.png"
            alt="SMPN 1 Prambon"
            className="h-full w-full object-contain"
          />
        </div>
        <Badge category="perpus">Single Sign-On</Badge>
        <Tile category="akademik" className="w-full flex items-center justify-center gap-2.5 text-left">
          <span className="spinner shrink-0 text-[var(--primary)]" aria-hidden="true" />
          <div>
            <p className="list-title m-0">
              Menyelesaikan autentikasi Perpustakaan Digital...
            </p>
            <p className="list-meta m-0">Mohon tunggu sebentar, Anda sedang dialihkan.</p>
          </div>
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
    const completeAuthentication = async () => {
      try {
        const accessToken = searchParams.get('access_token');
        const institutionId = searchParams.get('institution_id') || 'smpn1prambon';
        const encodedUser = searchParams.get('user');

        if (!accessToken) {
          setError('Callback SSO tidak lengkap. Token autentikasi wajib dikirim.');
          return;
        }

        let user = { id: searchParams.get('sub') || '', roleName: 'SISWA' };

        // Ekstrak klaim langsung dari payload JWT sebagai baseline yang valid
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
              positions: Array.isArray(jwtClaims.positions)
                ? jwtClaims.positions.map((p) => String(p).toUpperCase())
                : [],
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

        // Simpan token & institusi terlebih dahulu
        tokenStorage.setToken(accessToken);
        tokenStorage.setInstitutionId(institutionId);

        // Pastikan field nama, peran, dan kelas_atau_jabatan tersedia untuk beranda perpustakaan
        if (!user.nama)
          user.nama = user.fullName || user.full_name || user.username || 'Pengguna Spenspra';
        if (!user.peran) user.peran = user.roleName || 'SISWA';
        if (!user.kelas_atau_jabatan)
          user.kelas_atau_jabatan = user.className || user.kelas || 'Peserta Didik';

        const rawRoleUpper = (user.roleName || user.peran || user.role || '').toUpperCase();
        const userPositions = Array.isArray(user.positions)
          ? user.positions.map((p) => String(p).toUpperCase())
          : [];
        const hasPustakawanPos =
          userPositions.includes('PUSTAKAWAN') ||
          userPositions.includes('KEPALA_PERPUSTAKAAN');
        if (hasPustakawanPos && !['ADMIN', 'SUPER_ADMIN', 'SISWA'].includes(rawRoleUpper)) {
          user.baseRole = rawRoleUpper;
          user.roleName = 'PUSTAKAWAN';
          user.role = 'PUSTAKAWAN';
          user.peran = 'PUSTAKAWAN';
        }
        user.positions = userPositions;
        const roleUpper = (user.roleName || user.peran || user.role || '').toUpperCase();
        const isLibrarian =
          roleUpper === 'ADMIN' ||
          roleUpper === 'ADMIN_PERPUS' ||
          roleUpper === 'PUSTAKAWAN' ||
          roleUpper === 'SUPER_ADMIN' ||
          (hasPustakawanPos && roleUpper !== 'SISWA');

        tokenStorage.setUser(user);

        // Fallback cadangan di sessionStorage saja (Mode Session Only)
        try {
          sessionStorage.setItem('perpusdig_auth_token', accessToken);
          sessionStorage.setItem('access_token', accessToken);
          sessionStorage.setItem('perpusdig_auth_user', JSON.stringify(user));
          localStorage.removeItem('perpusdig_auth_token');
          localStorage.removeItem('perpusdig_auth_user');
          localStorage.removeItem('access_token');
        } catch (e) {}

        let destination = searchParams.get('redirect');
        if (destination && destination.includes('embed=1') && typeof window !== 'undefined') {
          try {
            sessionStorage.setItem('spenspra_embed_mode', '1');
          } catch {}
        }
        if (!destination || destination === '/sso/callback') {
          if (isLibrarian) {
            destination = '/pustakawan';
          } else {
            destination = '/';
          }
        }

        // Siswa dan Guru tanpa jabatan Pustakawan diarahkan ke beranda utama
        if (
          (rawRoleUpper === 'SISWA' || roleUpper === 'GURU') &&
          !isLibrarian &&
          destination.startsWith('/pustakawan')
        ) {
          destination = '/';
        }

        router.replace(destination);
      } catch (err) {
        console.error('Error saat memproses SSO callback:', err);
        setError(
          'Terjadi kendala saat menyelesaikan login: ' + (err?.message || 'Gagal autentikasi')
        );
      }
    };

    completeAuthentication();
  }, [router, searchParams]);

  if (error) {
    const ssoLoginHref =
      typeof window !== 'undefined' && window.location.hostname.includes('spenspra.com')
        ? 'https://sso.spenspra.com/login'
        : typeof window !== 'undefined' && window.location.hostname.includes('spenspra.sch.id')
          ? 'https://sso.spenspra.sch.id/login'
          : process.env.NEXT_PUBLIC_SSO_LOGIN_URL || 'http://sso.localhost/login';

    return (
      <div className="callback-page">
        <PageBackgroundDecor />
        <Panel className="callback-card">
          <div className="shell-brand-logo">
            <img
              src="/image/new_logo_prambon.png"
              alt="SMPN 1 Prambon"
              className="h-full w-full object-contain"
            />
          </div>
          <Badge tone="danger">Autentikasi Gagal</Badge>
          <h3 className="card-title m-0">Gagal Menyelesaikan Autentikasi</h3>
          <Tile tone="danger" className="w-full flex items-center gap-2.5 text-left">
            <WarningCircle size={20} weight="duotone" className="shrink-0" aria-hidden="true" />
            <p className="list-meta m-0">{error}</p>
          </Tile>
          <Button
            href={ssoLoginHref}
            variant="primary"
            endIcon={<ArrowRight size={16} weight="bold" aria-hidden="true" />}
          >
            Kembali ke Login SSO
          </Button>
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
