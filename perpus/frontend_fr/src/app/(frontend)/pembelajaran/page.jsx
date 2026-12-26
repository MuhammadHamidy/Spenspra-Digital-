'use client';

import React from 'react';
import {
  ArrowLeft,
  BookOpen,
  ChalkboardTeacher,
  Exam,
} from '@phosphor-icons/react';
import Navbar from '@/components/perpus/home/Navbar';
import PerpusFooterMain from '@/components/perpus/home/PerpusFooterMain';
import { Button, PageHeader, Panel, ServiceCard } from '@/components/ui';
import { PageBackgroundDecor } from '@/components/MotionPrimitives';
import { useAuth } from '@/lib/features/auth/presentation/useAuth';

export default function PembelajaranPage() {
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
          category="akademik"
          badge="Kegiatan Kelas"
          title="Aktivitas Pembelajaran Kelas"
          keyword="Pembelajaran"
          subtitle="Halaman kerangka kegiatan belajar bersama, diskusi kelompok, dan penugasan kelas di ruang perpustakaan SMPN 1 Prambon."
          actions={
            <Button
              variant="primary"
              href="/tugas-literasi"
              startIcon={<Exam size={16} weight="duotone" aria-hidden="true" />}
            >
              Tugas Literasi
            </Button>
          }
        />

        <Panel
          title="Layanan Pembelajaran Kelas"
          subtitle="Akses modul tugas literasi dan galeri karya tulis siswa."
          icon={<ChalkboardTeacher size={20} weight="duotone" aria-hidden="true" />}
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <ServiceCard
              category="akademik"
              badge="Akademik"
              title="Tugas Literasi Kelas"
              description="Kerjakan ringkasan bacaan dan refleksi nilai dari wali kelas Anda."
              icon={<Exam size={32} weight="duotone" aria-hidden="true" />}
              ctaLabel="Buka Tugas Literasi"
              href="/tugas-literasi"
            />
            <ServiceCard
              category="perpus"
              badge="Literasi"
              title="Galeri Karya Tulis"
              description="Baca karya tulis terkurasi atau unggah cerpen, esai, dan resensi buku."
              icon={<BookOpen size={32} weight="duotone" aria-hidden="true" />}
              ctaLabel="Buka Karya Tulis"
              href="/karya-tulis"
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
