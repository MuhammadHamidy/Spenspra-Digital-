'use client';

import { useState, useEffect, useCallback } from 'react';
import { tokenStorage } from '@/lib/common/tokenStorage';
import { loginUseCase, logoutUseCase } from '../application/loginUseCase';
import { useRouter, usePathname } from 'next/navigation';

function isSameUser(a, b) {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    String(a.id || '') === String(b.id || '') &&
    String(a.username || '') === String(b.username || '') &&
    String(a.roleName || '') === String(b.roleName || '') &&
    String(a.fullName || '') === String(b.fullName || '') &&
    String(a.className || '') === String(b.className || '') &&
    String(a.email || '') === String(b.email || '') &&
    String(a.phone || '') === String(b.phone || '') &&
    String(a.photoUrl || '') === String(b.photoUrl || '')
  );
}

export function useAuth() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const pathname = usePathname();

  // Memvalidasi apakah sesi token dan server backend benar-benar aktif
  const validateSession = useCallback(async () => {
    // Jika ada parameter logout=1 di halaman manapun (termasuk Beranda '/'), bersihkan seluruh sesi
    if (typeof window !== 'undefined' && window.location.search.includes('logout=1')) {
      try {
        tokenStorage.clear();
        sessionStorage.clear();
        localStorage.removeItem('perpusdig_auth_token');
        localStorage.removeItem('perpusdig_auth_user');
        localStorage.removeItem('spenspra_session_active');
        localStorage.removeItem('spenspra_last_activity');
        localStorage.removeItem('sso_auth_token');
        localStorage.removeItem('sso_auth_user');
        localStorage.removeItem('elearning_auth_token');
        localStorage.removeItem('elearning_auth_user');
        window.history.replaceState({}, '', pathname || '/');
      } catch (e) {}
      setUser(null);
      setLoading(false);
      return;
    }

    if (pathname === '/login') {
      const stored = tokenStorage.getUser();
      setUser((prev) => (isSameUser(prev, stored) ? prev : stored));
      setLoading((prev) => (prev ? false : prev));
      return;
    }

    const storedUser = tokenStorage.getUser();
    const token = tokenStorage.getToken();

    if (!storedUser || !token) {
      setUser((prev) => (prev === null ? prev : null));
      setLoading((prev) => (prev ? false : prev));
      const isPublicRoute =
        pathname === '/' ||
        pathname === '/kiosk' ||
        pathname === '/perangkat' ||
        pathname.startsWith('/perangkat/');
      if (!isPublicRoute) {
        router.replace('/login');
      }
      return;
    }

    setUser((prev) => (isSameUser(prev, storedUser) ? prev : storedUser));
    setLoading((prev) => (prev ? false : prev));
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
      const isNetworkErr = Boolean(err?.isNetworkError)
        || errStr.includes('fetch')
        || errStr.includes('load failed')
        || errStr.includes('network')
        || errStr.includes('koneksi')
        || errStr.includes('terputus');
      if (isNetworkErr) {
        const netErr = new Error('Koneksi ke server terputus sementara (jaringan HP atau server sedang padat). Silakan tunggu beberapa detik lalu klik Masuk kembali.');
        netErr.status = err?.status || 503;
        netErr.isNetworkError = true;
        throw netErr;
      }
      const outErr = new Error(err.message || 'Login gagal. Periksa kembali NIP/Username dan Kata Sandi Anda.');
      if (err?.status) outErr.status = err.status;
      outErr.isNetworkError = Boolean(err?.isNetworkError);
      throw outErr;
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    logoutUseCase();
    setUser(null);
    setLoading(false);
    if (typeof window !== 'undefined') {
      window.location.href = '/?logout=1';
    } else {
      router.replace('/?logout=1');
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
