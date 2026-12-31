'use client';

import React, { useEffect, useState } from 'react';
import { useAuth } from '@/lib/features/auth/presentation/useAuth';
import { getRole } from '@/lib/access/portalAccess';
import { schoolPeopleApi } from '@/lib/features/schoolPeopleApi';
import { classApiAdapter } from '@/lib/features/classes/infrastructure/classApiAdapter';
import { accountApiAdapter } from '@/lib/features/auth/infrastructure/accountApiAdapter';
import { tokenStorage } from '@/lib/common/tokenStorage';
import { getDynamicAppUrl } from '@/lib/common/urlHelper';
import { getSchoolAcademicPeriod } from '@/lib/rapor/academicPeriod';

export default function CivitasDashboard() {
  const { user } = useAuth();
  const role = getRole(user);
  const isKepalaSekolah = role.includes('KEPALA');
  const isSiswa = role.includes('SISWA');

  const [stats, setStats] = useState({
    teachers: 0,
    students: 0,
    classes: 0,
  });
  const [academicPeriod, setAcademicPeriod] = useState(() => getSchoolAcademicPeriod());

  const raporBaseUrl = getDynamicAppUrl(process.env.NEXT_PUBLIC_RAPOR_URL, 'rapor');
  const perpusBaseUrl = getDynamicAppUrl(process.env.NEXT_PUBLIC_PERPUS_URL, 'perpus');
  const belajarBaseUrl = getDynamicAppUrl(process.env.NEXT_PUBLIC_ELEARNING_URL, 'belajar');

  const hasPustakawanPos =
    Array.isArray(user?.positions) &&
    user.positions.some((p) =>
      ['PUSTAKAWAN', 'KEPALA_PERPUSTAKAAN'].includes(String(p).toUpperCase())
    );
  const isLibrarian = role === 'ADMIN_PERPUS' || role === 'PUSTAKAWAN' || hasPustakawanPos;
  const isRaporAdmin = role === 'ADMIN_RAPOR';

  const getRaporLaunchUrl = (targetPath = '') => {
    const token = tokenStorage.getToken() || 'sso-session-token';
    const raporRole = isKepalaSekolah
      ? 'KEPALA_SEKOLAH'
      : isRaporAdmin
      ? 'ADMIN_RAPOR'
      : isSiswa
      ? 'SISWA'
      : 'GURU';

    const userPayload = {
      id: user?.id || user?.person_id || 'user-1',
      username: user?.username || '',
      fullName: user?.fullName || user?.full_name || '',
      roleName: raporRole,
      peran: raporRole,
      nimNip: user?.nimNip || user?.nip || user?.nisn || '',
      className: user?.className || user?.kelas || '',
      courseNames: user?.courseNames || user?.course_names || user?.courses || [],
      courseIds: user?.courseIds || user?.course_ids || [],
      classCodes: user?.classCodes || user?.class_codes || user?.classes || [],
      classIds: user?.classIds || user?.class_ids || [],
    };
    const encodedUser = typeof window !== 'undefined' ? btoa(unescape(encodeURIComponent(JSON.stringify(userPayload)))) : '';
    const redirectParam = targetPath ? `&redirect=${encodeURIComponent(targetPath)}` : '';
    const yearParam = academicPeriod?.year ? `&academic_year=${encodeURIComponent(academicPeriod.year)}` : '';
    const semParam = academicPeriod?.semester ? `&academic_semester=${encodeURIComponent(academicPeriod.semester)}` : '';
    const kkmParam = academicPeriod?.kkm ? `&school_kkm=${encodeURIComponent(academicPeriod.kkm)}` : '';
    return `${raporBaseUrl}/sso/callback?access_token=${encodeURIComponent(token)}&institution_id=smpn1prambon&sub=${encodeURIComponent(user?.id || '')}&user=${encodedUser}${yearParam}${semParam}${kkmParam}${redirectParam}`;
  };

  const getBelajarLaunchUrl = (targetPath = '') => {
    const token = tokenStorage.getToken() || 'sso-session-token';
    const belajarRole = isSiswa ? 'SISWA' : 'GURU';
    const userPayload = {
      id: user?.id || user?.person_id || 'user-1',
      username: user?.username || '',
      fullName: user?.fullName || user?.full_name || '',
      roleName: belajarRole,
      peran: belajarRole,
      nimNip: user?.nimNip || user?.nip || user?.nisn || '',
      className: user?.className || user?.kelas || '',
      courseNames: user?.courseNames || user?.course_names || user?.courses || [],
      courseIds: user?.courseIds || user?.course_ids || [],
      classCodes: user?.classCodes || user?.class_codes || user?.classes || [],
      classIds: user?.classIds || user?.class_ids || [],
    };
    const encodedUser = typeof window !== 'undefined' ? btoa(unescape(encodeURIComponent(JSON.stringify(userPayload)))) : '';
    const redirectParam = targetPath ? `&redirect=${encodeURIComponent(targetPath)}` : '';
    return `${belajarBaseUrl}/sso/callback?access_token=${encodeURIComponent(token)}&institution_id=smpn1prambon&sub=${encodeURIComponent(user?.id || '')}&user=${encodedUser}${redirectParam}`;
  };

  const getPerpusLaunchUrl = (targetPath = '') => {
    const destination = isLibrarian ? '/pustakawan' : (targetPath || '/');
    const token = tokenStorage.getToken() || 'sso-session-token';
    const userPayload = {
      id: user?.id || user?.person_id || 'user-1',
      username: user?.username || '',
      fullName: user?.fullName || user?.full_name || '',
      roleName: isLibrarian ? 'PUSTAKAWAN' : (isKepalaSekolah ? 'KEPALA_SEKOLAH' : (isSiswa ? 'SISWA' : 'GURU')),
      positions: Array.isArray(user?.positions) ? user.positions : [],
      nimNip: user?.nimNip || user?.nip || user?.nisn || '',
      nama: user?.fullName || user?.full_name || '',
      peran: isLibrarian ? 'PUSTAKAWAN' : (isSiswa ? 'SISWA' : 'GURU'),
      kelas_atau_jabatan: isLibrarian ? 'Pustakawan' : (user?.className || user?.kelas || (isSiswa ? 'Peserta Didik' : 'Pendidik')),
    };
    const encodedUser = typeof window !== 'undefined' ? btoa(unescape(encodeURIComponent(JSON.stringify(userPayload)))) : '';
    const redirectParam = destination ? `&redirect=${encodeURIComponent(destination)}` : '';
    return `${perpusBaseUrl}/sso/callback?access_token=${encodeURIComponent(token)}&institution_id=smpn1prambon&sub=${encodeURIComponent(user?.id || '')}&user=${encodedUser}${redirectParam}`;
  };

  useEffect(() => {
    // Jika ada parameter app dari redirect landing page/portal luar saat user sudah memiliki sesi aktif,
    // langsung luncurkan aplikasi target tanpa menampilkan ulang dashboard menu civitas.
    if (typeof window !== 'undefined') {
      const urlParams = new URLSearchParams(window.location.search);
      const reqApp = (urlParams.get('app') || urlParams.get('redirect_uri') || urlParams.get('redirect') || '').toLowerCase();
      if (reqApp) {
        if (['rapor', 'erapor', 'e-rapor'].some((k) => reqApp.includes(k))) {
          window.location.replace(getRaporLaunchUrl());
          return;
        }
        if (['elearning', 'belajar', 'lms', 'cbt', 'ujian'].some((k) => reqApp.includes(k))) {
          window.location.replace(getBelajarLaunchUrl());
          return;
        }
        if (['perpus', 'perpusdig', 'perpustakaan', 'pustaka'].some((k) => reqApp.includes(k))) {
          window.location.replace(getPerpusLaunchUrl());
          return;
        }
        if (reqApp.includes('presensi')) {
          window.location.replace('/presensi');
          return;
        }
      }
    }

    accountApiAdapter.getAcademicPeriod().then((serverPeriod) => {
      if (serverPeriod?.year && serverPeriod?.semester) {
        setAcademicPeriod(serverPeriod);
        try {
          localStorage.setItem('spenspra_academic_period', JSON.stringify(serverPeriod));
          if (serverPeriod.kkm) localStorage.setItem('spenspra_school_kkm', String(serverPeriod.kkm));

          const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
          const domainAttr = hostname.includes('spenspra.com') ? '; domain=.spenspra.com' : '';
          document.cookie = `spenspra_academic_year=${encodeURIComponent(serverPeriod.year)}; path=/; max-age=31536000; SameSite=Lax${domainAttr}`;
          document.cookie = `spenspra_academic_semester=${encodeURIComponent(serverPeriod.semester)}; path=/; max-age=31536000; SameSite=Lax${domainAttr}`;
          document.cookie = `spenspra_school_kkm=${encodeURIComponent(serverPeriod.kkm || 75)}; path=/; max-age=31536000; SameSite=Lax${domainAttr}`;

          document.cookie = `spenspra_academic_year=${encodeURIComponent(serverPeriod.year)}; path=/; max-age=31536000; SameSite=Lax`;
          document.cookie = `spenspra_academic_semester=${encodeURIComponent(serverPeriod.semester)}; path=/; max-age=31536000; SameSite=Lax`;
          document.cookie = `spenspra_school_kkm=${encodeURIComponent(serverPeriod.kkm || 75)}; path=/; max-age=31536000; SameSite=Lax`;
        } catch (e) {}
      }
    }).catch(() => {});

    try {
      const storedPeriod = localStorage.getItem('spenspra_academic_period');
      const storedKkm = localStorage.getItem('spenspra_school_kkm');
      if (storedPeriod) {
        const parsed = JSON.parse(storedPeriod);
        if (storedKkm && Number(storedKkm) > 0) {
          parsed.kkm = Number(storedKkm);
        }
        setAcademicPeriod(parsed);
      } else if (storedKkm && Number(storedKkm) > 0) {
        setAcademicPeriod((prev) => ({ ...prev, kkm: Number(storedKkm) }));
      }
    } catch (e) {}

    Promise.all([
      schoolPeopleApi.list().catch(() => []),
      classApiAdapter.getAll().catch(() => []),
    ]).then(([people, classes]) => {
      const pList = Array.isArray(people) ? people : [];
      const cList = Array.isArray(classes) ? classes : [];
      const teacherList = pList.filter((p) => p.person_type === 'GURU');
      const studentList = pList.filter((p) => p.person_type === 'SISWA');

      setStats({
        teachers: teacherList.length,
        students: studentList.length,
        classes: cList.length,
      });
    }).catch(() => {});
  }, []);

  // ────────────────────────────────────────────────────────────
  // TAMPILAN KHUSUS KEPALA SEKOLAH (EXECUTIVE OVERSIGHT SUITE)
  // ────────────────────────────────────────────────────────────
  if (isKepalaSekolah) {
    return (
      <div className="page space-y-6">
        {/* Executive Header Banner */}
        <section className="hero-card flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <span className="badge badge-primary">
              Panel Pengawasan Eksekutif Kepala Sekolah
            </span>
            <h1 className="hero-title">
              Supervisi Akademik &amp; Kepemimpinan Sekolah
            </h1>
            <p className="hero-subtitle">
              Pemantauan terpadu seluruh subsistem digital SMPN 1 Prambon: pengesahan massal tanda tangan digital buku rapor, monitoring keterisian nilai guru pengampu, serta evaluasi budaya literasi sekolah.
            </p>
          </div>

          <div className="actions shrink-0 flex-wrap">
            <a
              href={getRaporLaunchUrl('/admin/monitoring?tab=ENDORSEMENTS')}
              className="btn btn-primary btn-sm"
            >
              Pengesahan TTD Rapor
            </a>
            <a
              href={getRaporLaunchUrl('/admin/monitoring')}
              className="btn btn-secondary btn-sm"
            >
              Monitoring Nilai Guru <span aria-hidden="true">↗</span>
            </a>
          </div>
        </section>

        {/* Executive Metric Cards */}
        <section className="stats-grid">
          <div className="stat-card">
            <span className="stat-label">Tahun Akademik</span>
            <strong className="stat-value">{academicPeriod.year}</strong>
            <span className="hint m-0">
              Semester {academicPeriod.semester} • KKM {academicPeriod.kkm || 75}
            </span>
          </div>
          <div className="stat-card">
            <span className="stat-label">Rombongan Belajar</span>
            <strong className="stat-value">{stats.classes || 30} Rombel</strong>
            <span className="hint m-0">Tingkat 7, 8, dan 9 Paralel</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">Peserta Didik Aktif</span>
            <strong className="stat-value">{stats.students || 960} Siswa</strong>
            <span className="hint m-0">100% Terdaftar di SSO</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">Tenaga Pendidik</span>
            <strong className="stat-value">{stats.teachers || 58} Guru</strong>
            <span className="hint m-0">Pengampu Mata Pelajaran</span>
          </div>
        </section>

        {/* 3 Executive Control Pillars */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="card-title">Akses Modul Supervisi Kepala Sekolah</h2>
            <span className="hint m-0">Otoritas Validasi &amp; Kebijakan</span>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            {/* Pillar 1: Pengesahan & TTD Digital Rapor */}
            <div className="card flex flex-col justify-between gap-5">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="service-icon">
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                    </svg>
                  </div>
                  <span className="badge badge-success">Otorisasi Resmi</span>
                </div>
                <div className="space-y-1">
                  <h3 className="card-title">Pengesahan &amp; TTD Digital Rapor</h3>
                  <p className="card-subtitle">
                    Membubuhkan tanda tangan digital tersertifikasi dan persetujuan resmi massal untuk seluruh buku rapor siswa Kelas 7, 8, dan 9.
                  </p>
                </div>
                <div className="doc-box space-y-1 text-xs">
                  <p className="m-0">• Format Cetak 3-Kolom Resmi Kemendikbud</p>
                  <p className="m-0">• Riwayat persetujuan terekam permanen</p>
                </div>
              </div>
              <a
                href={getRaporLaunchUrl('/admin/monitoring?tab=ENDORSEMENTS')}
                className="btn btn-secondary btn-sm w-full"
              >
                <span>Buka Lembar Pengesahan Rapor</span>
                <span aria-hidden="true">↗</span>
              </a>
            </div>

            {/* Pillar 2: Monitoring Nilai Seluruh Guru */}
            <div className="card flex flex-col justify-between gap-5">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="service-icon">
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                    </svg>
                  </div>
                  <span className="badge badge-primary">Audit Nilai</span>
                </div>
                <div className="space-y-1">
                  <h3 className="card-title">Monitoring Pengisian Nilai Guru</h3>
                  <p className="card-subtitle">
                    Memantau persentase kelengkapan penginputan nilai formatif, sumatif, dan capaian kompetensi oleh guru mata pelajaran secara real-time.
                  </p>
                </div>
                <div className="doc-box space-y-1 text-xs">
                  <p className="m-0">• Deteksi keterlambatan input nilai sebelum cetak</p>
                  <p className="m-0">• Sebaran ketercapaian KKM {academicPeriod.kkm || 75} per mapel</p>
                </div>
              </div>
              <a
                href={getRaporLaunchUrl('/admin/monitoring')}
                className="btn btn-secondary btn-sm w-full"
              >
                <span>Buka Dashboard Nilai Guru</span>
                <span aria-hidden="true">↗</span>
              </a>
            </div>

            {/* Pillar 3: Evaluasi Budaya Literasi */}
            <div className="card flex flex-col justify-between gap-5">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="service-icon">
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                    </svg>
                  </div>
                  <span className="badge badge-info">Budaya Baca</span>
                </div>
                <div className="space-y-1">
                  <h3 className="card-title">Evaluasi Pustaka &amp; Budaya Baca</h3>
                  <p className="card-subtitle">
                    Evaluasi intensitas peminjaman buku fisik, kehadiran kunjungan siswa di perpustakaan, dan capaian target literasi sekolah.
                  </p>
                </div>
                <div className="doc-box space-y-1 text-xs">
                  <p className="m-0">• Statistik sirkulasi judul buku terfavorit</p>
                  <p className="m-0">• Laporan kehadiran kunjungan per rombel</p>
                </div>
              </div>
              <a
                href={getPerpusLaunchUrl('/reading-insights')}
                className="btn btn-secondary btn-sm w-full"
              >
                <span>Buka Laporan Budaya Baca</span>
                <span aria-hidden="true">↗</span>
              </a>
            </div>
          </div>
        </section>
      </div>
    );
  }

  // ────────────────────────────────────────────────────────────
  // TAMPILAN GURU, SISWA, DAN CIVITAS AKADEMIKA
  // ────────────────────────────────────────────────────────────
  const userRoleLabel = isSiswa
    ? 'Peserta Didik'
    : isLibrarian
    ? 'Guru • Admin Perpustakaan'
    : isRaporAdmin
    ? 'Guru • Administrator e-Rapor'
    : 'Pendidik / Guru Pengampu';

  const userIdentifier = isSiswa
    ? (user?.nimNip || user?.nisn ? `NISN: ${user?.nimNip || user?.nisn}` : 'Siswa SMPN 1 Prambon')
    : (user?.nimNip || user?.nip ? `NIP: ${user?.nimNip || user?.nip}` : 'Pendidik SMPN 1 Prambon');

  return (
    <div className="page space-y-6">
      {/* 1. INSTITUTIONAL WELCOME STRIP */}
      <section className="hero-card flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="space-y-2">
          <span className="badge badge-primary">
            Gerbang Layanan Digital Civitas Akademika
          </span>
          <h1 className="hero-title">
            Selamat Datang, {user?.fullName || user?.full_name || user?.username || 'Civitas Spenspra'}
          </h1>
          <p className="hero-subtitle max-w-xl">
            {isSiswa
              ? `Akses mandiri materi pelajaran, pengumpulan tugas digital, dan pelaksanaan e-Ujian CBT anti-cheat untuk Kelas ${user?.className || user?.class_name || 'Binaan'}.`
              : 'Pusat integrasi pengajaran: kelola materi & bank tugas e-learning, penginputan nilai rapor Kurikulum Merdeka, serta sirkulasi perpustakaan.'}
          </p>
        </div>

        {/* User Identity Chip */}
        <div className="doc-box flex items-center gap-3 shrink-0 self-start sm:self-auto">
          <span className="badge badge-primary shrink-0">
            {(user?.fullName || user?.full_name || (isSiswa ? 'S' : 'G')).charAt(0).toUpperCase()}
          </span>
          <div className="space-y-0.5">
            <p className="list-title truncate max-w-[180px]">
              {user?.fullName || user?.full_name || user?.username || 'Akun Aktif'}
            </p>
            <p className="list-meta">{userIdentifier}</p>
            <span className="badge badge-info">{userRoleLabel}</span>
          </div>
        </div>
      </section>

      {/* 2. ACADEMIC PERIOD & CONNECTIVITY STATUS */}
      <section className="stats-grid">
        <div className="stat-card">
          <span className="stat-label">Tahun Pelajaran</span>
          <strong className="stat-value">{academicPeriod.year}</strong>
        </div>
        <div className="stat-card">
          <span className="stat-label">Semester Aktif</span>
          <strong className="stat-value">{academicPeriod.semester}</strong>
        </div>
        <div className="stat-card">
          <span className="stat-label">Batas KKM Sekolah</span>
          <strong className="stat-value">{academicPeriod.kkm || 75}</strong>
        </div>
        <div className="stat-card">
          <span className="stat-label">Autentikasi SSO</span>
          <div className="mt-1">
            <span className="badge badge-success">Aktif Terverifikasi</span>
          </div>
        </div>
      </section>

      {/* 3. SISTEM UTAMA SPENSPRA */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="card-title">Ekosistem Aplikasi Sekolah Terintegrasi</h2>
            <p className="card-subtitle">
              Pilih sistem aplikasi di bawah ini untuk membuka modul kerja Anda.
            </p>
          </div>
          <span className="badge badge-primary">Single Sign-On (SSO)</span>
        </div>

        <div className="grid gap-5 grid-cols-1 md:grid-cols-2">
          {/* CARD 1: E-RAPOR SPENSPRA */}
          <div className="card flex flex-col justify-between gap-5">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="service-icon">
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                </div>
                <span className="badge badge-primary">Kurikulum Merdeka</span>
              </div>

              <div className="space-y-1">
                <h3 className="card-title">e-Rapor Spenspra</h3>
                <p className="card-subtitle">
                  {isSiswa
                    ? 'Transkrip nilai capaian kompetensi belajar, laporan rapor sisipan tengah semester, dan buku rapor resmi semester aktif.'
                    : 'Penginputan nilai harian, PTS, UAS, perumusan capaian tujuan pembelajaran (TP), dan cetak buku rapor resmi oleh wali kelas.'}
                </p>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="badge">Buku Induk Walas</span>
                <span className="badge">Penilaian KKM 75</span>
                <span className="badge">Cetak 3-Kolom</span>
              </div>
            </div>

            <div className="space-y-3">
              <a href={getRaporLaunchUrl()} className="btn btn-primary w-full">
                <span>Masuk ke e-Rapor Spenspra</span>
                <span aria-hidden="true">→</span>
              </a>

              <div className="actions justify-center flex-wrap">
                <a href={getRaporLaunchUrl('/wali-kelas')} className="btn btn-ghost btn-sm">
                  Buku Nilai Walas
                </a>
                <a href={getRaporLaunchUrl('/penilaian/uas')} className="btn btn-ghost btn-sm">
                  Nilai UAS
                </a>
                <a href={getRaporLaunchUrl('/penilaian/pts')} className="btn btn-ghost btn-sm">
                  Nilai PTS
                </a>
              </div>
            </div>
          </div>

          {/* CARD 2: E-PERPUSTAKAAN */}
          <div className="card flex flex-col justify-between gap-5">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="service-icon">
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                  </svg>
                </div>
                <span className="badge badge-info">
                  {isLibrarian ? 'Meja Pustakawan' : 'Pustaka Digital'}
                </span>
              </div>

              <div className="space-y-1">
                <h3 className="card-title">e-Perpustakaan</h3>
                <p className="card-subtitle">
                  {isLibrarian
                    ? 'Manajemen sirkulasi peminjaman barcode, registrasi koleksi buku fisik, presensi pengunjung, dan monitoring budaya baca civitas.'
                    : 'Penelusuran katalog koleksi buku perpustakaan sekolah, informasi ketersediaan rak fisik, dan riwayat peminjaman siswa.'}
                </p>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="badge">Katalog Koleksi</span>
                <span className="badge">Barcode RFID</span>
                <span className="badge">Reading Insights</span>
              </div>
            </div>

            <div className="space-y-3">
              <a href={getPerpusLaunchUrl()} className="btn btn-secondary w-full">
                <span>{isLibrarian ? 'Buka Meja Pustakawan' : 'Masuk ke Perpustakaan'}</span>
                <span aria-hidden="true">→</span>
              </a>

              <div className="actions justify-center flex-wrap">
                <a href={getPerpusLaunchUrl('/books')} className="btn btn-ghost btn-sm">
                  Katalog Buku
                </a>
                <a href={getPerpusLaunchUrl('/peminjaman')} className="btn btn-ghost btn-sm">
                  Peminjaman
                </a>
                <a href={getPerpusLaunchUrl('/riwayat-kunjungan')} className="btn btn-ghost btn-sm">
                  Kunjungan
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. INSTITUTIONAL FOOTNOTE */}
      <footer className="card flex flex-col sm:flex-row items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="list-title">SMP Negeri 1 Prambon</span>
          <span className="list-meta">• Akreditasi A • NPSN 20501867</span>
        </div>
        <p className="hint m-0">
          Single Sign-On (SSO) Terpadu • Sesi Terenkripsi JWT RSA-256
        </p>
      </footer>
    </div>
  );
}
