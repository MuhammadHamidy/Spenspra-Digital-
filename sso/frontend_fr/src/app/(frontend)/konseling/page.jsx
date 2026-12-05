'use client';

import React, { Suspense } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/features/auth/presentation/useAuth';
import { getRole, isStudentRole, isTeacherPortalRole } from '@/lib/access/portalAccess';
import { buildPortalAppUrl } from '@/lib/features/adminAccess/crossAppUrl';

function CounselingGatewayContent() {
  const { user, loading } = useAuth();
  const role = getRole(user);
  const isSiswa = isStudentRole(role);
  const isGuru = isTeacherPortalRole(role);

  return (
    <div className={!user ? 'min-h-screen bg-neutral-100 text-neutral-1000 font-sans flex flex-col' : 'space-y-6 font-sans'}>
      {!user && (
        <header className="sticky top-0 z-30 bg-neutral-50 border-b border-neutral-300">
          <div className="max-w-6xl mx-auto px-5 sm:px-8 h-[72px] flex items-center justify-between gap-4">
            <Link href="/" className="flex items-center gap-3 min-w-0 shrink-0">
              <div className="h-10 w-10 rounded-md border border-neutral-300 bg-neutral-50 p-1 shadow-sm flex items-center justify-center shrink-0">
                <img src="/image/new_logo_prambon.png" alt="Logo SMPN 1 Prambon" className="h-full w-full object-contain" />
              </div>
              <div className="min-w-0">
                <p className="text-sm sm:text-base font-bold text-primary-500 leading-tight truncate">SMP NEGERI 1 PRAMBON</p>
                <p className="text-xs text-neutral-700 truncate">Layanan Bimbingan Konseling (BK)</p>
              </div>
            </Link>

            <nav className="hidden md:inline-flex items-center gap-1 rounded-full bg-neutral-100 border border-neutral-300 p-1">
              <Link href="/" className="px-3.5 py-1.5 rounded-full text-xs font-semibold text-neutral-700 hover:bg-neutral-50 hover:text-primary-500 transition">
                Beranda
              </Link>
              <Link href="/login?app=portal_siswa" className="px-3.5 py-1.5 rounded-full text-xs font-semibold text-neutral-700 hover:bg-neutral-50 hover:text-primary-500 transition">
                Portal Siswa
              </Link>
              <Link href="/login?app=portal_guru" className="px-3.5 py-1.5 rounded-full text-xs font-semibold text-neutral-700 hover:bg-neutral-50 hover:text-primary-500 transition">
                Portal Guru
              </Link>
            </nav>

            <Link
              href="/login?app=konseling"
              className="rounded-full bg-primary-500 px-5 py-2 text-xs font-semibold text-neutral-50 shadow-sm hover:bg-primary-700 active:bg-primary-800 transition shrink-0"
            >
              Masuk Layanan
            </Link>
          </div>
        </header>
      )}

      <div className={!user ? 'max-w-6xl w-full mx-auto px-5 sm:px-8 py-8 sm:py-10 space-y-6' : 'space-y-6'}>
        <section className="rounded-lg border border-neutral-300 bg-neutral-50 p-6 sm:p-8 shadow-md space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-secondary-100 text-secondary-1000 border border-secondary-300 text-xs font-semibold">
            <span className="w-2 h-2 rounded-full bg-secondary-500" />
            <span>Zona Umum · Bimbingan Konseling Sekolah</span>
          </div>
          <h1 className="text-[24px] sm:text-[28px] font-bold leading-[1.3] text-neutral-1000 tracking-tight">
            Layanan Konseling Siswa &amp; Asisten Bot AI BK
          </h1>
          <p className="text-xs sm:text-sm text-neutral-700 leading-relaxed max-w-3xl">
            Siswa dapat berkonsultasi awal bersama Bot AI untuk memperoleh pencerahan dan langkah positif, lalu menjadwalkan pertemuan tatap muka secara otomatis bersama Guru BK pembina rombel masing-masing.
          </p>

          <div className="pt-2 flex flex-wrap items-center gap-3">
            {loading ? (
              <span className="text-xs text-neutral-700">Memeriksa sesi login SSO...</span>
            ) : !user ? (
              <Link
                href="/login?app=konseling"
                className="px-5 py-2.5 rounded-md bg-primary-500 text-xs font-semibold text-neutral-50 shadow-sm hover:bg-primary-700"
              >
                Masuk Akun SSO untuk Memulai Konseling →
              </Link>
            ) : isSiswa ? (
              <a
                href={buildPortalAppUrl('kesiswaan', '/bk/konseling', user)}
                className="px-5 py-2.5 rounded-md bg-primary-500 text-xs font-semibold text-neutral-50 shadow-sm hover:bg-primary-700"
              >
                Buka Layanan Bot AI &amp; Booking BK →
              </a>
            ) : isGuru ? (
              <a
                href={buildPortalAppUrl('kesiswaan', role === 'KEPALA_SEKOLAH' ? '/tatib' : '/bk/panel', user)}
                className="px-5 py-2.5 rounded-md bg-secondary-500 text-xs font-semibold text-neutral-50 shadow-sm hover:bg-secondary-700"
              >
                Buka Layanan Kesiswaan &amp; Panel BK →
              </a>
            ) : (
              <a
                href={buildPortalAppUrl('kesiswaan', '/bk/panel', user)}
                className="px-5 py-2.5 rounded-md bg-primary-500 text-xs font-semibold text-neutral-50 shadow-sm hover:bg-primary-700"
              >
                Kelola Plotting &amp; Panel BK →
              </a>
            )}
          </div>
        </section>

        <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              step: '01 · Bot AI Awal',
              title: 'Pencerahan & Penjaringan Masalah',
              desc: 'Siswa berdiskusi awal dengan Bot AI (Gemini Flash-Lite hemat token) dilengkapi deteksi otomatis topik berisiko tinggi tanpa membuang token.',
            },
            {
              step: '02 · Plotting Per Rombel',
              title: 'Booking Guru BK Pembina Kelas',
              desc: 'Penjadwalan otomatis mengarahkan siswa ke Guru BK yang di-plot khusus untuk rombel kelas siswa tersebut beserta notifikasi ke Guru BK.',
            },
            {
              step: '03 · Privasi Terjamin',
              title: 'Feedback Resmi di Portal Siswa',
              desc: 'Catatan rahasia internal BK tersimpan terisolasi khusus untuk Guru BK pembuat, sementara resume & feedback resmi tampil rapi di Portal Khusus Siswa.',
            },
          ].map((item) => (
            <div key={item.step} className="rounded-lg border border-neutral-300 bg-neutral-50 p-5 shadow-md space-y-2">
              <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-primary-100 text-primary-800 border border-primary-300">
                {item.step}
              </span>
              <h2 className="text-base font-bold text-neutral-1000">{item.title}</h2>
              <p className="text-xs text-neutral-700 leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}

export default function CounselingGatewayPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-neutral-700">Memuat layanan Konseling BK...</div>}>
      <CounselingGatewayContent />
    </Suspense>
  );
}
