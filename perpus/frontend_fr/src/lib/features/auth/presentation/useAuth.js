'use client';

import { useState, useEffect, useCallback } from 'react';
import { tokenStorage } from '@/lib/common/tokenStorage';
import { httpClient } from '@/lib/common/httpClient';
import { loginUseCase, logoutUseCase } from '../application/loginUseCase';
import { useRouter, usePathname } from 'next/navigation';

let lastValidatedToken = null;
let lastValidatedAt = 0;
const SESSION_CHECK_TTL_MS = 5 * 60 * 1000;

function isSameUser(a, b) {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    String(a.id || '') === String(b.id || '') &&
    String(a.username || '') === String(b.username || '') &&
    String(a.roleName || a.peran || '') === String(b.roleName || b.peran || '') &&
    String(a.fullName || a.nama || '') === String(b.fullName || b.nama || '')
  );
}

function isPublicPerpusRoute(pathname) {
  return (
    pathname === '/login' ||
    pathname === '/' ||
    pathname === '/perpus' ||
    pathname === '/bibliografi' ||
    pathname.startsWith('/bibliografi/') ||
    pathname === '/karya-tulis' ||
    pathname === '/layanan-mandiri' ||
    pathname === '/kiosk' ||
    pathname.startsWith('/sso/callback')
  );
}

export function useAuth() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const pathname = usePathname();

  // Memvalidasi apakah sesi token dan server backend benar-benar aktif
  const validateSession = useCallback(async () => {
    tokenStorage.syncCookies();
    const storedUser = tokenStorage.getUser();
    const token = tokenStorage.getToken();

    if (!storedUser || !token) {
      lastValidatedToken = null;
      lastValidatedAt = 0;
      setUser((prev) => (prev === null ? prev : null));
      setLoading((prev) => (prev ? false : prev));
      // Jika mencoba mengakses rute terproteksi (bukan rute publik perpustakaan)
      if (!isPublicPerpusRoute(pathname)) {
        router.replace('/login');
      }
      return;
    }

    const now = Date.now();
    if (lastValidatedToken === token && now - lastValidatedAt < SESSION_CHECK_TTL_MS) {
      setUser((prev) => (isSameUser(prev, storedUser) ? prev : storedUser));
      setLoading((prev) => (prev ? false : prev));
      if (pathname === '/login') {
        router.replace('/');
      }
      return;
    }

    try {
      // Tes koneksi langsung ke backend (dibatasi maksimal 1x per 5 menit per token)
      await httpClient.get('/roles', { cache: 'no-store' });
      lastValidatedToken = token;
      lastValidatedAt = Date.now();
      setUser((prev) => (isSameUser(prev, storedUser) ? prev : storedUser));
      if (pathname === '/login') {
        router.replace('/');
      }
    } catch (err) {
      console.warn('[useAuth] Backend tidak merespons atau sesi tidak valid:', err.message);
      lastValidatedToken = null;
      lastValidatedAt = 0;
      // Hapus sesi lokal karena backend mati atau token tidak valid
      tokenStorage.clear();
      setUser((prev) => (prev === null ? prev : null));
      if (!isPublicPerpusRoute(pathname)) {
        router.replace('/login?error=backend_offline');
      }
    } finally {
      setLoading((prev) => (prev ? false : prev));
    }
  }, [pathname, router]);

  useEffect(() => {
    validateSession();
  }, [validateSession]);

  const login = async (username, password) => {
    setLoading(true);
    try {
      const res = await loginUseCase(username, password);
      setUser(res.user);
      return res;
    } catch (err) {
      tokenStorage.clear();
      setUser(null);
      const errStr = (err?.message || '').toLowerCase();
      if (errStr.includes('fetch') || errStr.includes('network') || errStr.includes('koneksi') || errStr.includes('failed to fetch')) {
        throw new Error('Gagal terhubung ke server backend (Server Offline). Pastikan server backend Go API sudah dijalankan di port 8080.');
      }
      throw new Error(err.message || 'Login gagal. Periksa kembali NIP/Username dan Kata Sandi Anda.');
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    logoutUseCase();
    setUser(null);
    if (typeof window !== 'undefined') {
      const isProd = window.location.hostname.includes('spenspra.com');
      const isSch = window.location.hostname.includes('spenspra.sch.id');
      const targetHome = isProd
        ? 'https://spenspra.com/'
        : isSch
        ? 'https://spenspra.sch.id/'
        : (process.env.NEXT_PUBLIC_SSO_PORTAL_URL || (process.env.NEXT_PUBLIC_SSO_LOGIN_URL ? process.env.NEXT_PUBLIC_SSO_LOGIN_URL.replace(/\/login.*$/, '') : 'http://sso.localhost'));
      window.location.href = targetHome;
    } else {
      router.replace('/');
    }
  };

  return {
    user,
    loading,
    login,
    logout,
    isAuthenticated: !!user,
  };
}
