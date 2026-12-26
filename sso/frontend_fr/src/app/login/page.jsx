'use client';

import React, { useState, Suspense } from 'react';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/features/auth/presentation/useAuth';
import { tokenStorage } from '@/lib/common/tokenStorage';
import { getDynamicAppUrl } from '@/lib/common/urlHelper';
import { PageBackgroundDecor } from '@/components/MotionPrimitives';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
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
      } catch (e) {}
    }
  }, [isLogout]);

  // Ambil parameter app target dari query URL
  const appParam = (searchParams.get('app') || '').toLowerCase();
  const redirectUriParam = searchParams.get('redirect_uri') || searchParams.get('redirect') || '';

  const getTargetAppName = () => {
    if (appParam === 'admin' || appParam === 'admin_hub' || redirectUriParam.startsWith('/admin') || redirectUriParam.startsWith('/superadmin')) return 'Menu Khusus Admin Sekolah';
    if (appParam === 'portal_siswa' || appParam === 'siswa' || redirectUriParam.startsWith('/siswa')) return 'Portal Khusus Siswa';
    if (appParam === 'portal_guru' || appParam === 'guru' || redirectUriParam.startsWith('/guru')) return 'Portal Khusus Guru';
    if (appParam === 'konseling' || appParam === 'bk' || redirectUriParam.startsWith('/konseling')) return 'Layanan Bimbingan Konseling (BK)';
    if (appParam === 'perangkat' || appParam === 'kurikulum' || redirectUriParam.startsWith('/kurikulum')) return 'Perangkat Pembelajaran Guru';
    if (appParam === 'rapor' || appParam === 'erapor') return 'e-Rapor Spenspra';
    if (appParam === 'uh') return 'Ulangan Harian (UH)';
    if (appParam === 'uts') return 'Ujian UTS (ASTS)';
    if (appParam === 'uas') return 'Ujian UAS (ASAS)';
    if (appParam === 'tka') return 'Ujian TKA';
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
      } else if (['belajar', 'elearning', 'uh', 'uts', 'uas', 'tka'].includes(raw.toLowerCase())) {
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
    setStatusNote('Memverifikasi akun SSO, mohon tunggu...');
    setLoading(true);

    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    let redirecting = false;

    const redirectTo = (url) => {
      redirecting = true;
      setStatusNote('Login berhasil! Mengalihkan ke aplikasi...');
      window.location.href = url;
    };

    try {
      // Langsung proses login (tanpa ruang tunggu polling) dengan auto-retry jitter saat padat/jaringan HP putus
      let res = null;
      const maxAttempts = 3;
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
          res = await login(username, password);
          break;
        } catch (loginErr) {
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

      const isProctor = ['PROKTOR', 'KOORDINATOR_UAS', 'GURU_PROKTOR'].includes(roleName);
      const isDualGuruProctor = ['PROKTOR', 'GURU_PROKTOR', 'KOORDINATOR_UAS'].includes(roleName);
      const isKepalaSekolah = roleName === 'KEPALA_SEKOLAH';
      const isSiswa = roleName.includes('SISWA') || roleName.includes('STUDENT');
      const isEducator = isProctor || ['GURU', 'WALI_KELAS', 'WAKA_KURIKULUM', 'PENDIDIK', 'GURU_BK', 'GURU_TATIB', 'KEPALA_SEKOLAH', 'TENDIK', 'TENAGA_KEPENDIDIKAN'].includes(roleName);
      const isPureAdmin = roleName === 'ADMIN';

      // 0. MENU KHUSUS ADMIN / PORTAL KHUSUS SISWA / PORTAL KHUSUS GURU / KONSELING
      if (requestedApp === 'admin' || requestedApp === 'admin_hub' || requestedApp.startsWith('/admin') || requestedApp.startsWith('/superadmin')) {
        if (!isPureAdmin) {
          tokenStorage.clear();
          setError('Menu ini khusus Administrator Sekolah. Siswa dan Guru silakan masuk melalui Portal Khusus Siswa, Portal Khusus Guru, atau kartu layanan.');
          setLoading(false);
          return;
        }
        redirectTo('/superadmin');
        return;
      }

      if (
        requestedApp === 'portal_siswa' ||
        requestedApp === 'siswa' ||
        requestedApp.startsWith('/siswa') ||
        requestedApp === 'portal_guru' ||
        requestedApp === 'guru' ||
        requestedApp.startsWith('/guru')
      ) {
        if (isSiswa) {
          redirectTo('/siswa');
          return;
        }
        if (isKepalaSekolah) {
          redirectTo('/kepsek');
          return;
        }
        if (isEducator) {
          redirectTo('/guru');
          return;
        }
        if (isPureAdmin) {
          redirectTo('/superadmin');
          return;
        }
      }

      if (requestedApp === 'kepsek' || requestedApp === 'kepala_sekolah' || requestedApp.startsWith('/kepsek')) {
        if (!isKepalaSekolah && !isPureAdmin) {
          setError('Dashboard Eksekutif Kepala Sekolah hanya dapat diakses menggunakan akun Kepala Sekolah.');
          setLoading(false);
          return;
        }
        redirectTo('/kepsek');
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
        if (roleName === 'ADMIN') return true;
        if (appKey === 'rapor') {
          return ['GURU', 'WALI_KELAS', 'PROKTOR', 'GURU_PROKTOR', 'KOORDINATOR_UAS', 'KEPALA_SEKOLAH', 'SISWA', 'TENAGA_KEPENDIDIKAN'].includes(roleName);
        }
        if (appKey === 'elearning') {
          return ['PROKTOR', 'GURU_PROKTOR', 'KOORDINATOR_UAS', 'GURU', 'WALI_KELAS', 'SISWA', 'TENAGA_KEPENDIDIKAN'].includes(roleName);
        }
        if (appKey === 'perpus') {
          return ['PUSTAKAWAN', 'GURU', 'WALI_KELAS', 'PROKTOR', 'GURU_PROKTOR', 'KOORDINATOR_UAS', 'KEPALA_SEKOLAH', 'SISWA', 'TENAGA_KEPENDIDIKAN'].includes(roleName);
        }
        return true;
      };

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
          const raporRole = roleName === 'ADMIN'
            ? 'ADMIN'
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

        // B. Spenspra Belajar & Kanal Ujian (UTS, UAS, TKA)
        if (['uh', 'uts', 'uas', 'tka'].includes(requestedApp) || ['elearning', 'belajar', 'lms', 'cbt', 'ujian'].some((k) => requestedApp.includes(k))) {
          if (!canAccessApp('elearning')) {
            setError(`Akun dengan peran ${roleName} tidak memiliki hak akses ke layanan Spenspra Belajar.`);
            setLoading(false);
            return;
          }
          const belajarBaseUrl = getDynamicAppUrl(process.env.NEXT_PUBLIC_ELEARNING_URL || process.env.NEXT_PUBLIC_BELAJAR_URL, 'belajar');
          const belajarRole = isPureAdmin ? 'ADMIN' : (isProctor ? roleName : (isEducator ? 'GURU' : 'SISWA'));
          const bPayload = { ...userPayload, roleName: belajarRole, peran: belajarRole };
          const bEncoded = typeof window !== 'undefined' ? btoa(unescape(encodeURIComponent(JSON.stringify(bPayload)))) : '';
          let examRedirectPath = '';
          if (requestedApp === 'uh') {
            examRedirectPath = isSiswa
              ? '/ujian?channel=BELAJAR'
              : '/guru/ujian?channel=BELAJAR';
          } else if (requestedApp === 'uts') {
            examRedirectPath = isSiswa
              ? '/ujian?channel=UTS'
              : isProctor
                ? '/guru/monitoring?channel=UTS'
                : '/guru/ujian?channel=UTS';
          } else if (requestedApp === 'uas') {
            examRedirectPath = isSiswa
              ? '/ujian?channel=UAS'
              : isProctor
                ? '/guru/monitoring?channel=UAS'
                : '/guru/ujian?channel=UAS';
          } else if (requestedApp === 'tka') {
            examRedirectPath = isSiswa
              ? '/ujian?channel=TKA'
              : isProctor
                ? '/guru/monitoring?channel=TKA'
                : '/guru/ujian?channel=TKA';
          }
          const redirectQuery = examRedirectPath ? `&redirect=${encodeURIComponent(examRedirectPath)}` : '';
          redirectTo(`${belajarBaseUrl}/sso/callback?access_token=${encodeURIComponent(token)}&institution_id=smpn1prambon&sub=${encodeURIComponent(user?.id || '')}&user=${bEncoded}${redirectQuery}`);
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
          const isLibrarian = isPureAdmin || roleName === 'PUSTAKAWAN';
          const destination = isLibrarian ? '/pustakawan' : '/';
          const perpusRole = isPureAdmin ? 'ADMIN' : (isLibrarian ? 'PUSTAKAWAN' : (isKepalaSekolah ? 'KEPALA_SEKOLAH' : (isEducator ? 'GURU' : 'SISWA')));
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

        // D. Presensi Digital QR & JP (dipindahkan ke Kesiswaan)
        if (requestedApp.includes('presensi')) {
          const kesiswaanBaseUrl = getDynamicAppUrl(process.env.NEXT_PUBLIC_KESISWAAN_URL, 'kesiswaan');
          const presensiRole = isPureAdmin ? 'ADMIN' : (isEducator ? 'GURU' : 'SISWA');
          const pPayload = { ...userPayload, roleName: presensiRole, peran: presensiRole };
          const pEncoded = typeof window !== 'undefined' ? btoa(unescape(encodeURIComponent(JSON.stringify(pPayload)))) : '';
          redirectTo(`${kesiswaanBaseUrl}/sso/callback?access_token=${encodeURIComponent(token)}&institution_id=smpn1prambon&sub=${encodeURIComponent(user?.id || '')}&user=${pEncoded}&redirect=${encodeURIComponent('/presensi/jurnal')}`);
          return;
        }

        // D2. Perangkat Pembelajaran & Folder Guru (Kesiswaan / Kurikulum)
        if (['perangkat', 'kurikulum'].some((k) => requestedApp.includes(k))) {
          if (isSiswa) {
            setError('Layanan Perangkat Pembelajaran hanya dapat diakses oleh akun Guru, Wakakur, Kepala Sekolah, atau Administrator.');
            setLoading(false);
            return;
          }
          const kesiswaanBaseUrl = getDynamicAppUrl(process.env.NEXT_PUBLIC_KESISWAAN_URL, 'kesiswaan');
          const perangkatRole = isPureAdmin
            ? 'ADMIN'
            : isKepalaSekolah
              ? 'KEPALA_SEKOLAH'
              : roleName === 'WAKA_KURIKULUM'
                ? 'WAKA_KURIKULUM'
                : 'GURU';
          const pPayload = { ...userPayload, roleName: perangkatRole, peran: perangkatRole };
          const pEncoded = typeof window !== 'undefined' ? btoa(unescape(encodeURIComponent(JSON.stringify(pPayload)))) : '';
          redirectTo(`${kesiswaanBaseUrl}/sso/callback?access_token=${encodeURIComponent(token)}&institution_id=smpn1prambon&sub=${encodeURIComponent(user?.id || '')}&user=${pEncoded}&redirect=${encodeURIComponent('/kurikulum/perangkat')}`);
          return;
        }

        // E. Direct Web URL (misal redirect_uri external)
        if (requestedApp.startsWith('http://') || requestedApp.startsWith('https://')) {
          redirectTo(requestedApp);
          return;
        }
      }

      // Default landing untuk akun civitas jika tidak memilih layanan tertentu.
      if (isSiswa) {
        redirectTo('/siswa');
        return;
      }
      if (isKepalaSekolah) {
        redirectTo('/kepsek');
        return;
      }
      if (isEducator) {
        redirectTo('/guru');
        return;
      }
      if (isPureAdmin) {
        redirectTo('/superadmin');
        return;
      }
      redirectTo('/');
      return;
    } catch (err) {
      setError(err.message || 'Login gagal. Periksa kembali username/NIP dan kata sandi Anda.');
    } finally {
      if (!redirecting) {
        setStatusNote('');
        setLoading(false);
      }
    }
  };

  return (
    <div className="login-card">
      <aside className="login-brand-panel">
        <div className="login-brand-content">
          <div className="login-logo">
            <Image
              src="/image/logo-prambon.png"
              alt="Logo SMPN 1 Prambon"
              width={64}
              height={64}
              className="h-full w-full object-contain"
              priority
            />
          </div>
          <p className="login-brand-eyebrow">Portal Terpadu</p>
          <h1 className="login-brand-title">SMPN 1 PRAMBON</h1>
          <p className="login-brand-description">Portal Masuk Single Sign-On (SSO)</p>
        </div>
        <div className="login-brand-mark" aria-hidden="true">
          <span />
          <span />
          <span />
          <span />
        </div>
      </aside>

      <section className="login-form-panel">
        <div className="login-form-heading">
          <p className="login-form-eyebrow">Akses akun sekolah</p>
          <h2>Masuk ke Akun</h2>
          <p>Gunakan akun SSO sekolah untuk melanjutkan.</p>
        </div>
        {targetAppName && !isLogout && (
          <div className="login-target-app" role="status">
            <span className="login-target-dot" />
            <span>
              Menuju Langsung: <strong className="font-bold">{targetAppName}</strong>
            </span>
          </div>
        )}

        {isLogout && (
          <div className="login-notice login-notice--success">
            <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
            </svg>
            <span>Anda telah berhasil keluar dari akun SSO Spenspra.</span>
          </div>
        )}

        {reason === 'inactivity' && (
          <div className="login-notice login-notice--warning">
            <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
            <span>Sesi berakhir otomatis karena tidak ada aktivitas selama 15 menit. Silakan masuk kembali.</span>
          </div>
        )}

        {reason === 'expired' && (
          <div className="login-notice login-notice--warning">
            <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
            <span>Sesi Anda telah kedaluwarsa. Silakan masuk kembali.</span>
          </div>
        )}

        {reason === 'unauthorized_app' && (
          <div className="login-notice login-notice--error">
            <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
            </svg>
            <span>Akun Anda tidak memiliki hak akses ke aplikasi yang dituju. Silakan masuk menggunakan akun yang sesuai.</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="login-form">
          <div>
            <label htmlFor="sso-username">Username / NIP / NISN</label>
            <input
              id="sso-username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              disabled={loading}
              autoComplete="username"
              placeholder="Masukkan Username, NIP, atau NISN"
              className="login-input"
            />
          </div>

          <div>
            <label htmlFor="sso-password">Kata Sandi (Password)</label>
            <div className="relative">
              <input
                id="sso-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                disabled={loading}
                autoComplete="current-password"
                placeholder="Masukkan kata sandi akun"
                className="login-input login-input--password"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="login-password-toggle"
                aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                title={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
              >
                {showPassword ? (
                  <svg
                    className="w-4 h-4"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49" />
                    <path d="M14.084 14.158a3 3 0 0 1-4.242-4.242" />
                    <path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143" />
                    <path d="m2 2 20 20" />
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

          {error && (
            <div className="login-notice login-notice--error" role="alert">
              <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
              </svg>
              <span>{error}</span>
            </div>
          )}

          <button type="submit" disabled={loading} className="login-submit">
            {loading ? (statusNote || 'Memverifikasi Sesi SSO...') : 'Masuk ke Akun'}
          </button>
        </form>

        <div className="login-footer">
          <a href="/?logout=1" className="inline-flex items-center gap-1.5">
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            <span>Kembali ke Halaman Beranda Portal</span>
          </a>
          <p>Lupa kata sandi atau kendala akun? Hubungi Admin Sekolah / Tim TI.</p>
        </div>
      </section>
      </div>
  );
}

export default function LoginPage() {
  return (
    <main className="page-hero-shell login-page">
      <PageBackgroundDecor />
      <div className="relative z-10 w-full flex justify-center">
        <Suspense fallback={<div className="empty">Memuat halaman login...</div>}>
          <LoginForm />
        </Suspense>
      </div>
    </main>
  );
}
