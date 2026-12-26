'use client';

import React from 'react';
import {
  ArrowLeft,
  BookOpen,
  Books,
  ClockCounterClockwise,
  Eye,
} from '@phosphor-icons/react';
import Navbar from '@/components/perpus/home/Navbar';
import PerpusFooterMain from '@/components/perpus/home/PerpusFooterMain';
import { Button, PageHeader, Panel, ServiceCard } from '@/components/ui';
import { PageBackgroundDecor } from '@/components/MotionPrimitives';
import { useAuth } from '@/lib/features/auth/presentation/useAuth';

export default function BacaPage() {
  const { user } = useAuth();

  return (
    <div className="page-hero-shell flex flex-col justify-between">
      <PageBackgroundDecor />
      <Navbar user={user} />

      <main className="page flex-1">
        <PageHeader
          backAction={
            <Button
              variant="ghost"
              size="sm"
              href="/"
              startIcon={<ArrowLeft size={16} weight="duotone" aria-hidden="true" />}
            >
              Kembali ke Beranda
            </Button>
          }
          category="perpus"
          badge="Presensi Mandiri"
          title="Ruang Baca & Presensi Mandiri"
          keyword="Ruang Baca"
          subtitle="Halaman kerangka presensi membaca buku di tempat. Aktivitas membaca Anda tercatat secara otomatis ke log literasi harian perpustakaan."
          actions={
            <Button
              variant="primary"
              href="/bibliografi"
              startIcon={<Books size={16} weight="duotone" aria-hidden="true" />}
            >
              Jelajahi Bibliografi
            </Button>
          }
        />

        <Panel
          title="Layanan Ruang Baca"
          subtitle="Pilih aktivitas literasi dan pantau catatan kunjungan perpustakaan."
          icon={<Eye size={20} weight="duotone" aria-hidden="true" />}
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <ServiceCard
              category="perpus"
              badge="Katalog"
              title="Bibliografi Koleksi"
              description="Cari dan temukan buku bacaan yang tersedia di rak perpustakaan."
              icon={<BookOpen size={32} weight="duotone" aria-hidden="true" />}
              ctaLabel="Buka Bibliografi"
              href="/bibliografi"
            />
            <ServiceCard
              category="siswa"
              badge="Tercatat"
              title="Presensi Kunjungan"
              description="Lihat riwayat kunjungan dan log literasi harian Anda di perpustakaan."
              icon={<ClockCounterClockwise size={32} weight="duotone" aria-hidden="true" />}
              ctaLabel="Lihat Presensi"
              href="/absensi"
            />
          </div>

          <div className="actions pt-2">
            <Button
              variant="secondary"
              href="/"
              startIcon={<ArrowLeft size={16} weight="duotone" aria-hidden="true" />}
            >
              Kembali ke Beranda
            </Button>
          </div>
        </Panel>
      </main>

      <PerpusFooterMain />
    </div>
  );
}
