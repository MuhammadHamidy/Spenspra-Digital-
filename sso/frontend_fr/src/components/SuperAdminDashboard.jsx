'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/features/auth/presentation/useAuth';
import { accountApiAdapter } from '@/lib/features/auth/infrastructure/accountApiAdapter';
import { schoolPeopleApi } from '@/lib/features/schoolPeopleApi';
import { classApiAdapter } from '@/lib/features/classes/infrastructure/classApiAdapter';
import { buildPortalAppUrl } from '@/lib/features/adminAccess/crossAppUrl';

export default function SuperAdminDashboard() {
  const { user } = useAuth();

  const [stats, setStats] = useState({
    teachers: 0,
    students: 0,
    tendik: 0,
    classes: 0,
    barcodes: 0,
    grade7: 0,
    grade8: 0,
    grade9: 0,
    totalAccounts: 0,
    teachersWithAccount: 0,
  });
  const [academicPeriod, setAcademicPeriod] = useState({
    year: '2025/2026',
    semester: 'GENAP',
    kkm: 75,
    status: 'AKTIF',
  });
  const [loadingStats, setLoadingStats] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const getServiceHref = (targetApp, path) =>
    mounted ? buildPortalAppUrl(targetApp, path, user) : '#';

  const services = [
    {
      id: 'belajar',
      name: 'Spenspra Belajar',
      description: 'Buka LMS, materi pembelajaran, penugasan, dan ujian CBT.',
      href: getServiceHref('elearning', '/'),
      dotClass: 'bg-success-500',
    },
    {
      id: 'erapor',
      name: 'e-Rapor Spenspra',
      description: 'Buka pengelolaan pembelajaran, penilaian, dan rapor.',
      href: getServiceHref('rapor', '/'),
      dotClass: 'bg-primary-700',
    },
    {
      id: 'perpus',
      name: 'e-Perpustakaan',
      description: 'Buka katalog, koleksi, dan sirkulasi perpustakaan.',
      href: getServiceHref('perpus', '/pustakawan'),
      dotClass: 'bg-secondary-500',
    },
    {
      id: 'presensi',
      name: 'Presensi',
      description: 'Buka pengelolaan presensi kelas dan jurnal kehadiran.',
      href: getServiceHref('kesiswaan', '/presensi/jurnal'),
      dotClass: 'bg-accent-500',
    },
    {
      id: 'kesiswaan',
      name: 'Kesiswaan & BK',
      description: 'Buka layanan tata tertib, konseling, dan kesiswaan.',
      href: getServiceHref('kesiswaan', '/ketertiban'),
      dotClass: 'bg-primary-500',
    },
  ];

  useEffect(() => {
    // Muat periode akademik aktif dari backend server secara real-time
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

    setLoadingStats(true);
    Promise.all([
      schoolPeopleApi.list().catch(() => []),
      classApiAdapter.getAll().catch(() => []),
      accountApiAdapter.getAll().catch(() => []),
    ])
      .then(([people, classes, accounts]) => {
        const pList = Array.isArray(people) ? people : [];
        const cList = Array.isArray(classes) ? classes : [];
        const aList = Array.isArray(accounts) ? accounts : [];

        const teacherList = pList.filter((p) => p.person_type === 'GURU');
        const studentList = pList.filter((p) => p.person_type === 'SISWA');
        const tendikList = pList.filter((p) => ['TENAGA_KEPENDIDIKAN', 'KEPALA_SEKOLAH'].includes(p.person_type));

        const g7 = studentList.filter((s) => s.class_name?.startsWith('7') || s.class_name?.startsWith('VII')).length;
        const g8 = studentList.filter((s) => s.class_name?.startsWith('8') || s.class_name?.startsWith('VIII')).length;
        const g9 = studentList.filter((s) => s.class_name?.startsWith('9') || s.class_name?.startsWith('IX')).length;

        setStats({
          teachers: teacherList.length,
          students: studentList.length,
          tendik: tendikList.length,
          classes: cList.length,
          barcodes: pList.length,
          grade7: g7,
          grade8: g8,
          grade9: g9,
          totalAccounts: aList.length,
          teachersWithAccount: teacherList.length,
        });
      })
      .catch((err) => console.warn('Gagal memuat statistik SSO:', err))
      .finally(() => setLoadingStats(false));
  }, []);

  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-12">
      {/* Header Admin Sekolah */}
      <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#ECE9FB] px-2.5 py-0.5 text-[10px] font-bold text-[#4F4399] uppercase tracking-wider mb-1">
            Admin Sekolah
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900">
            Pusat Kendali Digital Spenspra
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 max-w-3xl leading-relaxed">
            Satu akun Admin Sekolah untuk mengelola data pusat dan membuka layanan digital SMP Negeri 1 Prambon.
          </p>
        </div>
      </div>

      {/* KPI CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3.5">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs hover:border-blue-300 transition group">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Pendidik & GTK</span>
            <span className="text-base">👨‍🏫</span>
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900">{stats.teachers + stats.tendik}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">{stats.teachers} Guru • {stats.tendik} Staf</p>
          <div className="mt-2 text-[10px] font-semibold text-emerald-600 flex items-center gap-1">
            <span>✓ Akun SSO Aktif</span>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs hover:border-blue-300 transition group">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Total Siswa</span>
            <span className="text-base">🎒</span>
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900">{stats.students}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">Peserta didik terdaftar</p>
          <div className="mt-2 text-[10px] font-semibold text-blue-600">
            Kls 7 ({stats.grade7}) • 8 ({stats.grade8}) • 9 ({stats.grade9})
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs hover:border-blue-300 transition group">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Rombel Aktif</span>
            <span className="text-base">🏫</span>
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900">{stats.classes}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">Rombongan belajar</p>
          <div className="mt-2 text-[10px] font-semibold text-slate-600">
            Tingkat VII, VIII, IX
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs hover:border-blue-300 transition group">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Barcode Terbit</span>
            <span className="text-base">💳</span>
          </div>
          <p className="mt-2 text-2xl font-black text-[#4F4399]">{stats.barcodes}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">Token identitas unik</p>
          <div className="mt-2 text-[10px] font-semibold text-purple-600">
            Format PRAMBON-XXX
          </div>
        </div>

        <div className="sm:col-span-2 md:col-span-1 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs hover:border-blue-300 transition group">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Akun Terdaftar</span>
            <span className="text-base">👥</span>
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900">{stats.totalAccounts}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">Akun pengguna pada sistem SSO</p>
          <div className="mt-2 text-[10px] font-semibold text-slate-600">Data dari registri akun</div>
        </div>
      </div>

      {/* KONTEN MANAJEMEN OPERASIONAL & DATA MASTER */}
      <div className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-4 min-w-0">
            <div className="flex flex-wrap items-start sm:items-center justify-between gap-2.5 border-b border-slate-100 pb-3">
              <div className="min-w-0">
                <h2 className="text-base font-bold text-slate-900">Akses Sistem Sekolah</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pilih layanan untuk membuka sistem yang digunakan.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              {services.map((service) => (
                <a
                  key={service.id}
                  href={service.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-w-0 overflow-hidden rounded-xl border border-neutral-300 bg-white p-4 sm:p-5 flex flex-col justify-between hover:border-primary-500/60 hover:shadow-2xs transition"
                >
                  <div className="space-y-2.5">
                    <span className="font-bold text-neutral-1000 flex items-center gap-2 min-w-0">
                      <span className={`w-2 h-2 rounded-full ${service.dotClass} shrink-0`} />
                      <span className="truncate">{service.name}</span>
                    </span>
                    <p className="text-neutral-700 text-[11px] leading-relaxed">{service.description}</p>
                  </div>
                  <span className="mt-4 pt-3 border-t border-neutral-200 text-xs font-bold text-primary-700 inline-flex items-center justify-between">
                    Buka Sistem <span aria-hidden="true">↗</span>
                  </span>
                </a>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-4 min-w-0">
            <div className="flex flex-wrap items-start sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="min-w-0">
                <h2 className="text-base font-bold text-slate-900">
                  Tahun Ajaran Aktif
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Sinkronisasi waktu akademik & batas KKM.
                </p>
              </div>
              <span className="shrink-0 whitespace-nowrap rounded-full bg-blue-50 border border-blue-200 px-2.5 py-0.5 text-[10px] font-bold text-blue-700">
                Kurikulum Merdeka
              </span>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-slate-500 font-medium">Tahun Ajaran:</span>
                  <span className="font-bold text-slate-900 text-sm">{academicPeriod.year}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-slate-500 font-medium">Semester Berjalan:</span>
                  <span className="font-bold text-blue-700">Semester {academicPeriod.semester}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-slate-500 font-medium">Batas Standar KKM:</span>
                  <span className="font-bold text-emerald-700">{academicPeriod.kkm}</span>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] text-slate-400">Atur periode & KKM di:</span>
                <Link
                  href="/admin/master-data?tab=semester"
                  className="text-xs font-bold text-[#4F4399] hover:underline"
                >
                  Kelola Data Master →
                </Link>
              </div>
            </div>
          </div>
        </div>

        {/* ALUR KERJA OPERASIONAL */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
              Akses Cepat Administrasi Sekolah
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Langkah operasional data master awal semester untuk memastikan seluruh layanan e-Rapor & Perpustakaan siap pakai.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3.5 text-xs">
            {[
              {
                step: '1',
                title: 'Periode Akademik',
                desc: 'Konfirmasi T.A. aktif dan semester berjalan.',
                href: '/admin/master-data?tab=semester',
                icon: '📅',
              },
              {
                step: '2',
                title: 'Rombel & Ruang',
                desc: 'Validasi kelas VII, VIII, IX dan ruang belajar.',
                href: '/admin/master-data?tab=rombel',
                icon: '🏫',
              },
              {
                step: '3',
                title: 'Siswa & Barcode',
                desc: 'Penempatan rombel dan penerbitan barcode siswa.',
                href: '/admin/master-data?tab=siswa',
                icon: '🎒',
              },
              {
                step: '4',
                title: 'Akun Guru & GTK',
                desc: 'Atur password dan bagikan kredensial ke guru.',
                href: '/admin/master-data?tab=guru_staf',
                icon: '🔑',
              },
              {
                step: '5',
                title: 'Supervisi Rapor',
                desc: 'Pemantauan nilai & pengesahan tanda tangan.',
                href: '/docs',
                icon: '🎓',
              },
            ].map((item) => (
              <Link
                key={item.step}
                href={item.href}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-4 hover:bg-blue-50/60 hover:border-blue-300 transition group"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="w-6 h-6 rounded-lg bg-primary-700 text-white flex items-center justify-center font-bold text-[11px] group-hover:bg-[#4F4399]">
                      {item.step}
                    </span>
                    <span className="text-sm">{item.icon}</span>
                  </div>
                  <h4 className="text-xs font-bold text-slate-900 group-hover:text-blue-700 transition">
                    {item.title}
                  </h4>
                  <p className="text-[11px] text-slate-500 leading-snug">{item.desc}</p>
                </div>
                <span className="text-[11px] font-bold text-slate-400 group-hover:text-blue-600 mt-3 block">
                  Akses Modul →
                </span>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
