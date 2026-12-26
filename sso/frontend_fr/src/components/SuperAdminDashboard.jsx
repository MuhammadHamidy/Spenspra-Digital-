'use client';

import React, { useEffect, useState } from 'react';
import {
  CalendarCheck,
  ChartBar,
  GraduationCap,
  IdentificationCard,
  ListChecks,
  QrCode,
  ShieldCheck,
  SquaresFour,
  Student,
  UsersThree,
} from '@phosphor-icons/react';
import { useAuth } from '@/lib/features/auth/presentation/useAuth';
import { accountApiAdapter } from '@/lib/features/auth/infrastructure/accountApiAdapter';
import { schoolPeopleApi } from '@/lib/features/schoolPeopleApi';
import { classApiAdapter } from '@/lib/features/classes/infrastructure/classApiAdapter';
import { buildPortalAppUrl } from '@/lib/features/adminAccess/crossAppUrl';
import { computeCurrentAcademicPeriod } from '@/lib/rapor/academicPeriod';
import {
  Badge,
  Button,
  PageHeader,
  Panel,
  ServiceCard,
  StatCard,
  StepCard,
} from '@/components/ui';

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
  const [academicPeriod, setAcademicPeriod] = useState(() => computeCurrentAcademicPeriod());
  const [loadingStats, setLoadingStats] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const getServiceHref = (targetApp, path) =>
    mounted ? buildPortalAppUrl(targetApp, path, user) : '#';

  const services = [
    {
      id: 'erapor',
      category: 'erapor',
      name: 'e-Rapor Spenspra',
      description: 'Buka pengelolaan pembelajaran, penilaian, dan rapor.',
      href: getServiceHref('rapor', '/'),
      icon: <ChartBar size={24} weight="duotone" />,
    },
    {
      id: 'presensi',
      category: 'presensi',
      name: 'Presensi',
      description: 'Buka pengelolaan presensi kelas dan jurnal kehadiran.',
      href: getServiceHref('kesiswaan', '/presensi/jurnal'),
      icon: <CalendarCheck size={24} weight="duotone" />,
    },
    {
      id: 'kesiswaan',
      category: 'kesiswaan',
      name: 'Kesiswaan & BK',
      description: 'Buka layanan tata tertib, konseling, dan kesiswaan.',
      href: getServiceHref('kesiswaan', '/ketertiban'),
      icon: <ShieldCheck size={24} weight="duotone" />,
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

  const quickSteps = [
    {
      step: '1',
      title: 'Periode Akademik',
      desc: 'Konfirmasi T.A. aktif dan semester berjalan.',
      href: '/admin/master-data?tab=semester',
    },
    {
      step: '2',
      title: 'Rombel & Ruang',
      desc: 'Validasi kelas VII, VIII, IX dan ruang belajar.',
      href: '/admin/master-data?tab=rombel',
    },
    {
      step: '3',
      title: 'Siswa & Barcode',
      desc: 'Penempatan rombel dan penerbitan barcode siswa.',
      href: '/admin/master-data?tab=siswa',
    },
    {
      step: '4',
      title: 'Akun Guru & GTK',
      desc: 'Atur password dan bagikan kredensial ke guru.',
      href: '/admin/master-data?tab=guru_staf',
    },
    {
      step: '5',
      title: 'Supervisi Rapor',
      desc: 'Pemantauan nilai & pengesahan tanda tangan.',
      href: '/docs',
    },
  ];

  return (
    <div className="page space-y-6">
      <PageHeader
        badge="Admin Sekolah"
        category="admin"
        title="Pusat Kendali Digital Spenspra"
        keyword="Spenspra"
        subtitle="Satu akun Admin Sekolah untuk mengelola data pusat dan membuka layanan digital SMP Negeri 1 Prambon."
      />

      {/* KPI CARDS */}
      <div className="stats-grid">
        <StatCard
          label="Pendidik & GTK"
          value={stats.teachers + stats.tendik}
          loading={loadingStats}
          category="guru"
          icon={<UsersThree size={24} weight="duotone" />}
          hint={`${stats.teachers} Guru • ${stats.tendik} Staf • Akun SSO Aktif`}
        />
        <StatCard
          label="Total Siswa"
          value={stats.students}
          loading={loadingStats}
          category="siswa"
          icon={<Student size={24} weight="duotone" />}
          hint={`Kls 7 (${stats.grade7}) • 8 (${stats.grade8}) • 9 (${stats.grade9})`}
        />
        <StatCard
          label="Rombel Aktif"
          value={stats.classes}
          loading={loadingStats}
          category="rombel"
          icon={<GraduationCap size={24} weight="duotone" />}
          hint="Tingkat VII, VIII, IX"
        />
        <StatCard
          label="Barcode Terbit"
          value={stats.barcodes}
          loading={loadingStats}
          category="barcode"
          icon={<QrCode size={24} weight="duotone" />}
          hint="Format PRAMBON-XXX"
        />
        <StatCard
          label="Akun Terdaftar"
          value={stats.totalAccounts}
          loading={loadingStats}
          category="sso"
          icon={<IdentificationCard size={24} weight="duotone" />}
          hint="Akun pengguna pada sistem SSO"
        />
      </div>

      {/* KONTEN MANAJEMEN OPERASIONAL & DATA MASTER */}
      <div className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Panel
            className="lg:col-span-2"
            title="Akses Sistem Sekolah"
            subtitle="Pilih layanan untuk membuka sistem yang digunakan."
            icon={<SquaresFour size={20} weight="duotone" />}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {services.map((service) => (
                <ServiceCard
                  key={service.id}
                  title={service.name}
                  description={service.description}
                  category={service.category}
                  badge="Layanan"
                  icon={service.icon}
                  ctaLabel="Buka Sistem"
                  href={service.href}
                  external
                />
              ))}
            </div>
          </Panel>

          <Panel
            title="Tahun Ajaran Aktif"
            subtitle="Sinkronisasi waktu akademik & batas KKM."
            icon={<CalendarCheck size={20} weight="duotone" />}
            badges={<Badge category="data">Kurikulum Merdeka</Badge>}
          >
            <div className="space-y-4">
              <div className="kv-panel">
                <div className="kv-row">
                  <span className="list-meta">Tahun Ajaran:</span>
                  <span className="list-title">{academicPeriod.year}</span>
                </div>
                <div className="kv-row">
                  <span className="list-meta">Semester Berjalan:</span>
                  <Badge category="akademik">Semester {academicPeriod.semester}</Badge>
                </div>
                <div className="kv-row">
                  <span className="list-meta">Batas Standar KKM:</span>
                  <Badge category="aktif">{academicPeriod.kkm}</Badge>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="hint m-0">Atur periode &amp; KKM di:</span>
                <Button
                  variant="primary"
                  size="sm"
                  href="/admin/master-data?tab=semester"
                >
                  Kelola Data Master →
                </Button>
              </div>
            </div>
          </Panel>
        </div>

        {/* ALUR KERJA OPERASIONAL */}
        <Panel
          title="Akses Cepat Administrasi Sekolah"
          subtitle="Langkah operasional data master awal semester untuk memastikan seluruh layanan e-Rapor & Perpustakaan siap pakai."
          icon={<ListChecks size={20} weight="duotone" />}
        >
          <div className="step-grid">
            {quickSteps.map((item) => (
              <StepCard
                key={item.step}
                step={item.step}
                title={item.title}
                description={item.desc}
                href={item.href}
              />
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}
