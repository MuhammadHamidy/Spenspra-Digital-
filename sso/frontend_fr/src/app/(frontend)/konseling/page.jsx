'use client';

import React, { Suspense } from 'react';
import Link from 'next/link';
import { ArrowRight, ChatsCircle } from '@phosphor-icons/react';
import { useAuth } from '@/lib/features/auth/presentation/useAuth';
import { getRole, isStudentRole, isTeacherPortalRole } from '@/lib/access/portalAccess';
import { buildPortalAppUrl } from '@/lib/features/adminAccess/crossAppUrl';
import {
  Badge,
  Button,
  PageHeader,
  Panel,
  Tile,
} from '@/components/ui';

function CounselingGatewayContent() {
  const { user, loading } = useAuth();
  const role = getRole(user);
  const isSiswa = isStudentRole(role);
  const isGuru = isTeacherPortalRole(role);

  const actionButton = loading ? (
    <span className="hint m-0">Memeriksa sesi login SSO...</span>
  ) : !user ? (
    <Button
      variant="primary"
      size="sm"
      href="/login?app=konseling"
      endIcon={<ArrowRight size={16} weight="bold" aria-hidden="true" />}
    >
      Masuk Akun SSO untuk Memulai Konseling
    </Button>
  ) : isSiswa ? (
    <Button
      variant="primary"
      size="sm"
      href={buildPortalAppUrl('kesiswaan', '/bk/konseling', user)}
      endIcon={<ArrowRight size={16} weight="bold" aria-hidden="true" />}
    >
      Buka Layanan Bot AI &amp; Booking BK
    </Button>
  ) : isGuru ? (
    <Button
      variant="primary"
      size="sm"
      href={buildPortalAppUrl('kesiswaan', role === 'KEPALA_SEKOLAH' ? '/ketertiban' : '/bk/panel', user)}
      endIcon={<ArrowRight size={16} weight="bold" aria-hidden="true" />}
    >
      Buka Layanan Kesiswaan &amp; Panel BK
    </Button>
  ) : (
    <Button
      variant="primary"
      size="sm"
      href={buildPortalAppUrl('kesiswaan', '/bk/panel', user)}
      endIcon={<ArrowRight size={16} weight="bold" aria-hidden="true" />}
    >
      Kelola Plotting &amp; Panel BK
    </Button>
  );

  const flowSteps = [
    {
      step: '01 · Bot AI Awal',
      tone: 'primary',
      title: 'Pencerahan & Penjaringan Masalah',
      desc: 'Siswa berdiskusi awal dengan Bot AI (Gemini Flash-Lite hemat token) dilengkapi deteksi otomatis topik berisiko tinggi tanpa membuang token.',
    },
    {
      step: '02 · Plotting Per Rombel',
      tone: 'info',
      title: 'Booking Guru BK Pembina Kelas',
      desc: 'Penjadwalan otomatis mengarahkan siswa ke Guru BK yang di-plot khusus untuk rombel kelas siswa tersebut beserta notifikasi ke Guru BK.',
    },
    {
      step: '03 · Privasi Terjamin',
      tone: 'success',
      title: 'Feedback Resmi di Portal Siswa',
      desc: 'Catatan rahasia internal BK tersimpan terisolasi khusus untuk Guru BK pembuat, sementara resume & feedback resmi tampil rapi di Portal Khusus Siswa.',
    },
  ];

  return (
    <div className={!user ? 'min-h-screen flex flex-col' : 'space-y-6'}>
      {!user && (
        <header className="shell-header">
          <div className="shell-header-inner">
            <Link href="/" className="flex items-center gap-3 min-w-0 shrink-0">
              <img
                src="/image/new_logo_prambon.png"
                alt="Logo SMPN 1 Prambon"
                className="shell-brand-logo shrink-0"
              />
              <div className="min-w-0">
                <p className="list-title truncate">SMP NEGERI 1 PRAMBON</p>
                <p className="list-meta truncate">Layanan Bimbingan Konseling (BK)</p>
              </div>
            </Link>

            <nav className="tabs hidden md:flex">
              <Link href="/" className="tab">
                Beranda
              </Link>
              <Link href="/login?app=portal_siswa" className="tab">
                Portal Siswa
              </Link>
              <Link href="/login?app=portal_guru" className="tab">
                Portal Guru
              </Link>
            </nav>

            <Button variant="secondary" size="sm" href="/login?app=konseling" className="shrink-0">
              Masuk Layanan
            </Button>
          </div>
        </header>
      )}

      <div className="page space-y-6">
        <PageHeader
          badge="Zona Umum · Bimbingan Konseling Sekolah"
          category="konseling"
          title="Layanan Konseling Siswa & Asisten Bot AI BK"
          keyword="Konseling"
          subtitle="Siswa dapat berkonsultasi awal bersama Bot AI untuk memperoleh pencerahan dan langkah positif, lalu menjadwalkan pertemuan tatap muka secara otomatis bersama Guru BK pembina rombel masing-masing."
          actions={actionButton}
        />

        <Panel
          title="Alur Layanan Konseling BK"
          subtitle="Pendampingan bertahap mulai dari konsultasi AI hingga catatan resmi di Portal Siswa."
          icon={<ChatsCircle size={20} weight="duotone" />}
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {flowSteps.map((item) => (
              <Tile key={item.step} tone={item.tone} className="space-y-2">
                <Badge tone={item.tone}>{item.step}</Badge>
                <h3 className="card-title m-0">{item.title}</h3>
                <p className="card-subtitle m-0">{item.desc}</p>
              </Tile>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}

export default function CounselingGatewayPage() {
  return (
    <Suspense
      fallback={
        <div className="page">
          <div className="empty">Memuat layanan Konseling BK...</div>
        </div>
      }
    >
      <CounselingGatewayContent />
    </Suspense>
  );
}
