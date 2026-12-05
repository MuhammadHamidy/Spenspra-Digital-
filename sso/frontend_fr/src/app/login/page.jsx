'use client';

import React, { useState, Suspense } from 'react';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/features/auth/presentation/useAuth';
import { authApiAdapter } from '@/lib/features/auth/infrastructure/authApiAdapter';
import { getDynamicAppUrl } from '@/lib/common/urlHelper';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [queueState, setQueueState] = useState(null);
  const [statusNote, setStatusNote] = useState('');
  const [redirectTarget, setRedirectTarget] = useState('');
  const unmountedRef = React.useRef(false);

  React.useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
    };
  }, []);

  // Reset form loading state jika user menekan tombol Back browser (bfcache)
  React.useEffect(() => {
    const handlePageShow = (event) => {
      if (event.persisted) {
        setLoading(false);
        setQueueState(null);
        setStatusNote('');
      }
    };
    window.addEventListener('pageshow', handlePageShow);
    return () => window.removeEventListener('pageshow', handlePageShow);
  }, []);

  const reason = searchParams.get('reason');
  const isLogout = searchParams.get('logout') === '1' || searchParams.get('logout') === 'true';
  const [showPassword, setShowPassword] = useState(false);

  // Jika parameter logout=1 diterima, pastikan seluruh token sesi dibersihkan tuntas
  React.useEffect(() => {
    if (isLogout) {
      try {
        sessionStorage.clear();
        localStorage.removeItem('perpusdig_auth_token');
        localStorage.removeItem('perpusdig_auth_user');
        localStorage.removeItem('spenspra_session_active');
        localStorage.removeItem('spenspra_last_activity');
        localStorage.removeItem('sso_auth_token');
        localStorage.removeItem('sso_auth_user');
        localStorage.removeItem('elearning_auth_token');
        localStorage.removeItem('elearning_auth_user');
        sessionStorage.removeItem('sso_login_queue_ticket');
      } catch (e) {}
    }
  }, [isLogout]);

  // Ambil parameter app target dari query URL
  const appParam = (searchParams.get('app') || '').toLowerCase();
  const redirectUriParam = searchParams.get('redirect_uri') || searchParams.get('redirect') || '';

  const getTargetAppName = () => {
    if (appParam === 'portal_siswa' || appParam === 'siswa' || redirectUriParam.startsWith('/siswa')) return 'Portal Khusus Siswa';
    if (appParam === 'portal_guru' || appParam === 'guru' || redirectUriParam.startsWith('/guru')) return 'Portal Khusus Guru';
    if (appParam === 'konseling' || appParam === 'bk' || redirectUriParam.startsWith('/konseling')) return 'Layanan Bimbingan Konseling (BK)';
    if (appParam === 'rapor' || appParam === 'erapor') return 'e-Rapor Spenspra';
    if (appParam === 'elearning' || appParam === 'belajar') return 'Spenspra Belajar';
    if (appParam === 'perpus' || appParam === 'perpusdig') return 'e-Perpustakaan';
    if (appParam === 'presensi') return 'Presensi Digital QR';
    return '';
  };
  const targetAppName = getTargetAppName();

  // Ambil target redirect dari query string jika ada secara eksplisit
  React.useEffect(() => {
    const raw = searchParams.get('redirect_uri') || searchParams.get('app') || searchParams.get('redirect');
    if (raw) {
      if (raw.toLowerCase() === 'erapor' || raw.toLowerCase() === 'rapor') {
        setRedirectTarget(getDynamicAppUrl(process.env.NEXT_PUBLIC_RAPOR_URL, 'rapor'));
      } else if (raw.toLowerCase() === 'perpus' || raw.toLowerCase() === 'perpusdig') {
        setRedirectTarget(getDynamicAppUrl(process.env.NEXT_PUBLIC_PERPUS_URL, 'perpus'));
      } else if (raw.toLowerCase() === 'belajar' || raw.toLowerCase() === 'elearning') {
        setRedirectTarget(getDynamicAppUrl(process.env.NEXT_PUBLIC_ELEARNING_URL || process.env.NEXT_PUBLIC_BELAJAR_URL, 'belajar'));
      } else {
        setRedirectTarget(raw);
      }
    } else {
      try {
        sessionStorage.removeItem('sso_login_redirect_target');
      } catch {}
      setRedirectTarget('');
    }
  }, [searchParams]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;
    setError('');
    setQueueState(null);
    setStatusNote('');
    setLoading(true);

    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    let redirecting = false;

    const redirectTo = (url) => {
      redirecting = true;
      try {
        sessionStorage.removeItem('sso_login_queue_ticket');
      } catch {}
      setQueueState(null);
      setStatusNote('Login berhasil! Mengalihkan ke aplikasi...');
      window.location.href = url;
    };

    try {
      // 1. Masuk ke Antrean Virtual Login sambil mempertahankan tiket lama jika ada
      let savedTicket = '';
      try {
        savedTicket = sessionStorage.getItem('sso_login_queue_ticket') || '';
      } catch {}

      let qRes = await authApiAdapter.enterLoginQueue(savedTicket).catch(() => null);
      const ticketId = qRes?.ticket_id || savedTicket || '';
      if (ticketId) {
        try {
          sessionStorage.setItem('sso_login_queue_ticket', ticketId);
        } catch {}
      }

      let pollCount = 0;
      let consecutivePollErrors = 0;

      while (qRes && qRes.status === 'waiting' && pollCount < 120) {
        if (unmountedRef.current) return;
        pollCount += 1;
        setQueueState({
          ticketId,
          position: qRes.position || 1,
          queueLength: qRes.queue_length || 1,
          estimatedWaitSec: qRes.estimated_wait_sec || 2,
        });
        await sleep((qRes.poll_after_ms || 2000) + Math.floor(Math.random() * 400));
        if (unmountedRef.current) return;
        try {
          qRes = await authApiAdapter.checkLoginQueue(ticketId);
          consecutivePollErrors = 0;
        } catch {
          consecutivePollErrors += 1;
          if (consecutivePollErrors >= 3) {
            qRes = { status: 'ready', ticket_id: ticketId };
          }
        }
      }

      if (unmountedRef.current) return;
      setQueueState(null);
      setStatusNote('Memverifikasi akun SSO...');

      // 2. Proses Login dengan Auto-Retry Jitter untuk error sementara (429/502/503/504)
      let res = null;
      const maxAttempts = 3;
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
          res = await login(username, password, ticketId);
          try {
            sessionStorage.removeItem('sso_login_queue_ticket');
          } catch {}
          break;
        } catch (loginErr) {
          if (Number(loginErr?.status) === 401) {
            try {
              sessionStorage.removeItem('sso_login_queue_ticket');
            } catch {}
          }
          const isTransient = Boolean(loginErr?.isNetworkError) || [429, 502, 503, 504].includes(Number(loginErr?.status));
          if (!isTransient || attempt === maxAttempts) {
            throw loginErr;
          }
          setStatusNote('Koneksi sedang padat, mencoba masuk otomatis...');
          await sleep(2500 + Math.floor(Math.random() * 2000));
          if (unmountedRef.current) return;
        }
      }

      const user = res?.user || {};
      const roleName = (user.roleName || user.role || user.role_name || '').toUpperCase();

      const requestedApp = (
        searchParams.get('app') ||
        searchParams.get('redirect_uri') ||
        searchParams.get('redirect') ||
        redirectTarget ||
        ''
      ).toLowerCase();

      try {
        sessionStorage.removeItem('sso_login_redirect_target');
      } catch {}

      const userPayload = {
        id: user?.id || user?.person_id || '',
        username: user?.username || '',
        fullName: user?.fullName || user?.full_name || user?.name || '',
        roleName: roleName,
        peran: roleName,
        className: user?.className || user?.class_name || user?.kelas || '',
        nimNip: user?.nimNip || user?.nip || user?.nisn || '',
        courseNames: user?.courseNames || user?.course_names || user?.courses || [],
        courseIds: user?.courseIds || user?.course_ids || [],
        classCodes: user?.classCodes || user?.class_codes || user?.classes || [],
        classIds: user?.classIds || user?.class_ids || [],
      };
      const encodedUser = typeof window !== 'undefined' ? btoa(unescape(encodeURIComponent(JSON.stringify(userPayload)))) : '';
      const token = res?.token || '';

      const isProctor = ['PROKTOR', 'ADMIN_PROKTOR', 'KOORDINATOR_UAS', 'GURU_PROKTOR'].includes(roleName);
      const isDualGuruProctor = ['PROKTOR', 'GURU_PROKTOR', 'KOORDINATOR_UAS'].includes(roleName);
      const isKepalaSekolah = roleName === 'KEPALA_SEKOLAH';
      const isSiswa = roleName.includes('SISWA') || roleName.includes('STUDENT');
      const isEducator = isProctor || ['GURU', 'WALI_KELAS', 'PENDIDIK', 'GURU_BK', 'GURU_TATIB', 'KEPALA_SEKOLAH', 'TENDIK', 'TENAGA_KEPENDIDIKAN'].includes(roleName);
      const isPureAdmin = ['ADMIN', 'ADMIN_RAPOR', 'ADMIN_ABSENSI', 'ADMIN_PROKTOR', 'ADMIN_PERPUS', 'PUSTAKAWAN'].includes(roleName);

      // 0. PORTAL KHUSUS SISWA / PORTAL KHUSUS GURU / KONSELING
      if (requestedApp === 'portal_siswa' || requestedApp === 'siswa' || requestedApp.startsWith('/siswa')) {
        if (!isSiswa) {
          setError('Portal Khusus Siswa hanya dapat diakses menggunakan akun Peserta Didik (NISN).');
          setLoading(false);
          return;
        }
        redirectTo('/siswa');
        return;
      }

      if (requestedApp === 'portal_guru' || requestedApp === 'guru' || requestedApp.startsWith('/guru')) {
        if (!isEducator && !isPureAdmin) {
          setError('Portal Khusus Guru hanya dapat diakses menggunakan akun Guru / Pendidik.');
          setLoading(false);
          return;
        }
        redirectTo('/guru');
        return;
      }

      if (requestedApp === 'konseling' || requestedApp === 'bk' || requestedApp.startsWith('/konseling')) {
        if (isSiswa) {
          redirectTo('/siswa?tab=bk');
          return;
        }
        if (isEducator) {
          redirectTo('/guru?tab=jabatan');
          return;
        }
        redirectTo('/konseling');
        return;
      }

      // Matriks izin akses aplikasi per peran
      const canAccessApp = (appKey) => {
        if (roleName === 'SUPER_ADMIN' || roleName === 'SUPER-ADMIN') return false;
        if (appKey === 'rapor') {
          return ['ADMIN_RAPOR', 'GURU', 'WALI_KELAS', 'PROKTOR', 'GURU_PROKTOR', 'KOORDINATOR_UAS', 'KEPALA_SEKOLAH', 'SISWA', 'TENAGA_KEPENDIDIKAN'].includes(roleName);
        }
        if (appKey === 'elearning') {
          return ['PROKTOR', 'ADMIN_PROKTOR', 'GURU_PROKTOR', 'KOORDINATOR_UAS', 'GURU', 'WALI_KELAS', 'SISWA', 'TENAGA_KEPENDIDIKAN'].includes(roleName);
        }
        if (appKey === 'perpus') {
          return ['ADMIN_PERPUS', 'PUSTAKAWAN', 'GURU', 'WALI_KELAS', 'PROKTOR', 'GURU_PROKTOR', 'KOORDINATOR_UAS', 'KEPALA_SEKOLAH', 'SISWA', 'TENAGA_KEPENDIDIKAN'].includes(roleName);
        }
        return true;
      };

      // 1. SUPER_ADMIN: Selalu wajib masuk ke Dashboard Super Admin Pusat (tidak bisa masuk ke aplikasi satelit)
      if (roleName === 'SUPER_ADMIN' || roleName === 'SUPER-ADMIN') {
        if (requestedApp && ['rapor', 'erapor', 'elearning', 'belajar', 'perpus', 'perpusdig'].some((k) => requestedApp.includes(k))) {
          setError('Akun Super Admin hanya memiliki akses ke Portal SSO Pusat dan tidak dapat masuk ke aplikasi satelit.');
          setLoading(false);
          return;
        }
        redirectTo('/superadmin');
        return;
      }

      // 2. ADMIN RAPOR MURNI: Jika tidak ada target spesifik, masuk ke halaman Administrasi e-Rapor
      if ((roleName === 'ADMIN_RAPOR' || roleName === 'ADMIN-RAPOR') && !requestedApp) {
        const raporBaseUrl = getDynamicAppUrl(process.env.NEXT_PUBLIC_RAPOR_URL, 'rapor');
        redirectTo(`${raporBaseUrl}/sso/callback?access_token=${encodeURIComponent(token)}&institution_id=smpn1prambon&sub=${encodeURIComponent(user?.id || '')}&user=${encodedUser}&redirect=${encodeURIComponent('/admin/teachers')}`);
        return;
      }

      // 3. ADMIN PERPUS (Pustakawan): Jika tidak ada target spesifik, langsung ke Meja Administrasi Pustakawan
      if ((roleName === 'ADMIN_PERPUS' || roleName === 'PUSTAKAWAN') && !requestedApp) {
        const perpusBaseUrl = getDynamicAppUrl(process.env.NEXT_PUBLIC_PERPUS_URL, 'perpus');
        redirectTo(`${perpusBaseUrl}/sso/callback?access_token=${encodeURIComponent(token)}&institution_id=smpn1prambon&sub=${encodeURIComponent(user?.id || '')}&user=${encodedUser}&redirect=${encodeURIComponent('/pustakawan')}`);
        return;
      }

      // Jika login ulang karena sesi habis (inactivity/expired) atau tidak ada menu aplikasi yang dipilih,
      // selalu arahkan kembali ke Dashboard Awal / Menu Utama SSO ('/') agar pengguna tidak nyasar ke menu lain.
      const isSessionReLogin = reason === 'inactivity' || reason === 'expired' || reason === 'session_expired';
      if (isSessionReLogin) {
        redirectTo('/');
        return;
      }

      // 4. DIRECT REDIRECT BERDASARKAN SISTEM YANG DIPILIH DI AWAL:
      // Pengguna mengklik kartu tertentu (e-Rapor, Belajar, Perpustakaan, atau Presensi) di portal depan,
      // maka sistem LANGSUNG meluncurkan aplikasi tujuan tanpa menampilkan ulang menu dashboard!
      if (requestedApp) {
        // A. e-Rapor Spenspra
        if (['rapor', 'erapor', 'e-rapor'].some((k) => requestedApp.includes(k))) {
          if (!canAccessApp('rapor')) {
            setError(`Akun dengan peran ${roleName} tidak memiliki hak akses ke layanan e-Rapor.`);
            setLoading(false);
            return;
          }
          const raporBaseUrl = getDynamicAppUrl(process.env.NEXT_PUBLIC_RAPOR_URL, 'rapor');
          const raporRole = roleName === 'ADMIN_RAPOR'
            ? 'ADMIN_RAPOR'
            : isKepalaSekolah
              ? 'KEPALA_SEKOLAH'
              : (isEducator || isDualGuruProctor)
                ? (roleName === 'WALI_KELAS' ? 'WALI_KELAS' : 'GURU')
                : 'SISWA';
          const rPayload = { ...userPayload, roleName: raporRole, peran: raporRole };
          const rEncoded = typeof window !== 'undefined' ? btoa(unescape(encodeURIComponent(JSON.stringify(rPayload)))) : '';
          redirectTo(`${raporBaseUrl}/sso/callback?access_token=${encodeURIComponent(token)}&institution_id=smpn1prambon&sub=${encodeURIComponent(user?.id || '')}&user=${rEncoded}`);
          return;
        }

        // B. Spenspra Belajar (LMS & CBT e-Ujian)
        if (['elearning', 'belajar', 'lms', 'cbt', 'ujian'].some((k) => requestedApp.includes(k))) {
          if (!canAccessApp('elearning')) {
            setError(`Akun dengan peran ${roleName} tidak memiliki hak akses ke layanan Spenspra Belajar.`);
            setLoading(false);
            return;
          }
          const belajarBaseUrl = getDynamicAppUrl(process.env.NEXT_PUBLIC_ELEARNING_URL || process.env.NEXT_PUBLIC_BELAJAR_URL, 'belajar');
          const belajarRole = isProctor ? roleName : (isEducator ? 'GURU' : 'SISWA');
          const bPayload = { ...userPayload, roleName: belajarRole, peran: belajarRole };
          const bEncoded = typeof window !== 'undefined' ? btoa(unescape(encodeURIComponent(JSON.stringify(bPayload)))) : '';
          redirectTo(`${belajarBaseUrl}/sso/callback?access_token=${encodeURIComponent(token)}&institution_id=smpn1prambon&sub=${encodeURIComponent(user?.id || '')}&user=${bEncoded}`);
          return;
        }

        // C. e-Perpustakaan
        if (['perpus', 'perpusdig', 'perpustakaan', 'pustaka'].some((k) => requestedApp.includes(k))) {
          if (!canAccessApp('perpus')) {
            setError(`Akun dengan peran ${roleName} tidak memiliki hak akses ke layanan e-Perpustakaan.`);
            setLoading(false);
            return;
          }
          const perpusBaseUrl = getDynamicAppUrl(process.env.NEXT_PUBLIC_PERPUS_URL, 'perpus');
          const isLibrarian = ['ADMIN_PERPUS', 'PUSTAKAWAN'].includes(roleName);
          const destination = isLibrarian ? '/pustakawan' : '/';
          const perpusRole = isLibrarian ? 'ADMIN_PERPUS' : (isKepalaSekolah ? 'KEPALA_SEKOLAH' : (isEducator ? 'GURU' : 'SISWA'));
          const pPayload = {
            id: user?.id || user?.person_id || '',
            username: user?.username || '',
            fullName: user?.fullName || user?.full_name || user?.name || '',
            roleName: perpusRole,
            nama: user?.fullName || user?.full_name || user?.name || '',
            peran: perpusRole,
            nimNip: user?.nimNip || user?.nip || user?.nisn || '',
            kelas_atau_jabatan: user?.className || user?.kelas || (isEducator ? 'Pendidik' : 'Peserta Didik'),
          };
          const pEncoded = typeof window !== 'undefined' ? btoa(unescape(encodeURIComponent(JSON.stringify(pPayload)))) : '';
          redirectTo(`${perpusBaseUrl}/sso/callback?access_token=${encodeURIComponent(token)}&institution_id=smpn1prambon&sub=${encodeURIComponent(user?.id || '')}&user=${pEncoded}&redirect=${encodeURIComponent(destination)}`);
          return;
        }

        // D. Presensi Digital QR
        if (requestedApp.includes('presensi')) {
          redirectTo('/presensi');
          return;
        }

        // E. Direct Web URL (misal redirect_uri external)
        if (requestedApp.startsWith('http://') || requestedApp.startsWith('https://')) {
          redirectTo(requestedApp);
          return;
        }
      }

      // 5. Default Civitas (Siswa / Guru / Admin) jika tidak memilih aplikasi satelit spesifik:
      // Arahkan langsung ke Portal Khusus Siswa (/siswa), Portal Khusus Guru (/guru), atau Unified Admin Hub (/admin/hub).
      if (isSiswa) {
        redirectTo('/siswa');
        return;
      }
      if (isEducator) {
        redirectTo('/guru');
        return;
      }
      if (isPureAdmin) {
        redirectTo('/admin/hub');
        return;
      }
      redirectTo('/');
      return;
    } catch (err) {
      setError(err.message || 'Login gagal. Periksa kembali username/NIP dan kata sandi Anda.');
    } finally {
      if (!redirecting) {
        setQueueState(null);
        setStatusNote('');
        setLoading(false);
      }
    }
  };

  return (
    <div className="w-full max-w-105 bg-white rounded-2xl shadow-xl border border-slate-200 p-8 sm:p-9">
      {/* Header Identitas & Logo Sekolah (Vertikal Terpusat Tanpa Deskripsi Panjang) */}
      <div className="flex flex-col items-center text-center mb-6">
        <div className="w-16 h-16 bg-white rounded-2xl p-2 shadow-2xs border border-slate-200 flex items-center justify-center mb-3">
          <Image
            src="/image/logo-prambon.png"
            alt="Logo SMPN 1 Prambon"
            width={48}
            height={48}
            className="object-contain"
            priority
          />
        </div>
        <h1 className="text-lg font-bold tracking-tight text-slate-900 leading-tight">
          SMPN 1 PRAMBON
        </h1>
        <p className="text-xs text-slate-500 font-medium mt-0.5">
          Portal Masuk Single Sign-On (SSO)
        </p>

        {targetAppName && !isLogout && (
          <div className="mt-3.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary-50 border border-primary-200 text-primary-800 text-[11px] font-semibold animate-in fade-in">
            <span className="w-1.5 h-1.5 rounded-full bg-primary-600 animate-pulse" />
            <span>Menuju Langsung: <strong className="font-bold text-primary-900">{targetAppName}</strong></span>
          </div>
        )}
      </div>

      {isLogout && (
        <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 flex items-center gap-2.5">
          <svg className="w-4 h-4 text-emerald-600 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
          </svg>
          <span>Anda telah berhasil keluar dari akun SSO Spenspra.</span>
        </div>
      )}

      {reason === 'inactivity' && (
        <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 flex items-center gap-2.5">
          <svg className="w-4 h-4 text-amber-600 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          <span>Sesi berakhir otomatis karena tidak ada aktivitas selama 15 menit. Silakan masuk kembali.</span>
        </div>
      )}

      {reason === 'expired' && (
        <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 flex items-center gap-2.5">
          <svg className="w-4 h-4 text-amber-600 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          <span>Sesi Anda telah kedaluwarsa. Silakan masuk kembali.</span>
        </div>
      )}

      {reason === 'unauthorized_app' && (
        <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 flex items-center gap-2.5">
          <svg className="w-4 h-4 text-rose-600 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
          </svg>
          <span>Akun Anda tidak memiliki hak akses ke aplikasi yang dituju. Silakan masuk menggunakan akun yang sesuai.</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Username / NIP / NISN
          </label>
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
            disabled={loading}
            autoComplete="username"
            placeholder="Masukkan Username, NIP, atau NISN"
            className="w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition disabled:bg-slate-50 disabled:text-slate-500"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Kata Sandi (Password)
          </label>
          <div className="relative">
            <input
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              disabled={loading}
              autoComplete="current-password"
              placeholder="Masukkan kata sandi akun"
              className="w-full rounded-md border border-slate-300 bg-white pl-3.5 pr-10 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition disabled:bg-slate-50 disabled:text-slate-500"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
              aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
              title={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
            >
              {showPassword ? (
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18" />
                </svg>
              ) : (
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                </svg>
              )}
            </button>
          </div>
        </div>

        {queueState && (
          <div className="rounded-lg border border-indigo-200 bg-indigo-50 p-3.5 text-xs text-indigo-900 space-y-1.5">
            <div className="flex items-center justify-between gap-2 font-semibold">
              <span className="inline-flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-indigo-600 animate-pulse" />
                <span>Ruang Tunggu Login Virtual</span>
              </span>
              <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[11px] font-bold text-indigo-800">
                Antrean ke-{queueState.position}
              </span>
            </div>
            <p className="text-[11px] text-indigo-800 leading-relaxed">
              {queueState.queueLength} peserta menunggu • Estimasi tunggu ~{queueState.estimatedWaitSec} detik.
              Mohon tunggu di halaman ini tanpa me-refresh. Anda akan masuk otomatis saat giliran tiba.
            </p>
          </div>
        )}

        {error && (
          <div className="rounded-md border border-danger-300 bg-danger-50 p-3 text-xs text-danger-500 flex items-start gap-2">
            <span>⚠️</span>
            <span>{error}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-md bg-primary-500 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-primary-700 active:bg-primary-800 transition disabled:opacity-60 cursor-pointer"
        >
          {loading
            ? (queueState ? `Mengantre Login (#${queueState.position})...` : (statusNote || 'Memverifikasi Sesi SSO...'))
            : 'Masuk ke Akun'}
        </button>
      </form>

      <div className="mt-5 pt-4 border-t border-slate-100 flex flex-col items-center gap-2 text-center">
        <a
          href="/?logout=1"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary-500 hover:text-primary-800 transition"
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
          </svg>
          <span>Kembali ke Halaman Beranda Portal</span>
        </a>
        <p className="text-[11px] text-slate-400">
          Lupa kata sandi atau kendala akun? Hubungi Super Admin / Tim TI Sekolah.
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <main className="min-h-screen bg-slate-50 flex items-center justify-center p-4 sm:p-6 font-sans">
      <Suspense fallback={<div className="text-xs text-slate-500 font-semibold">Memuat halaman login SSO...</div>}>
        <LoginForm />
      </Suspense>
    </main>
  );
}
