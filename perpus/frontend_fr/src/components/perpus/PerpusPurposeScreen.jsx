'use client';

import React from 'react';
import {
  ArrowRight,
  ArrowsClockwise,
  BookBookmark,
  BookOpenText,
  ChalkboardTeacher,
  Compass,
  UserCheck,
} from '@phosphor-icons/react';
import { Badge, Button, PageHeader, Panel, Tile } from '@/components/ui';
import { useRevealOnScroll } from '@/components/MotionPrimitives';

const PURPOSE_OPTIONS = [
  {
    key: 'PINJAM',
    category: 'siswa',
    badge: 'Sirkulasi',
    title: 'Peminjaman Buku',
    description: 'Meminjam buku koleksi perpustakaan untuk dibawa pulang secara mandiri.',
    ctaLabel: 'Pindai QR Siswa/Guru',
    subHint: 'Kenali akun, lalu lanjut pindai buku',
    Icon: BookBookmark,
  },
  {
    key: 'KEMBALI',
    category: 'presensi',
    badge: 'Pengembalian',
    title: 'Pengembalian Buku',
    description: 'Mengembalikan buku pinjaman yang sudah selesai dibaca ke perpustakaan.',
    ctaLabel: 'Pindai QR Siswa/Guru',
    subHint: 'Cek daftar buku pinjaman, lalu kembalikan',
    Icon: ArrowsClockwise,
  },
  {
    key: 'MEMBACA',
    category: 'akademik',
    badge: 'Ruang Baca',
    title: 'Membaca di Tempat',
    description: 'Membaca buku, referensi, majalah, atau ensiklopedia di ruang baca perpustakaan.',
    ctaLabel: 'Presensi Kehadiran',
    subHint: 'Cukup pindai barcode kartu pelajar',
    Icon: BookOpenText,
  },
  {
    key: 'PEMBELAJARAN',
    category: 'perpus',
    badge: 'Literasi',
    title: 'Belajar di Kelas / Literasi',
    description: 'Untuk jam literasi rombel, riset tugas mandiri, atau diskusi kelompok belajar.',
    ctaLabel: 'Presensi Rombel',
    subHint: 'Cukup pindai barcode kartu pelajar',
    Icon: ChalkboardTeacher,
  },
];

export default function PerpusPurposeScreen({ handleSelectPurpose }) {
  const panelReveal = useRevealOnScroll(0.05);

  return (
    <div className="w-full max-w-[1200px] mx-auto space-y-6 py-2 sm:py-4">
      <div className="reveal-hero">
        <PageHeader
          category="perpus"
          badge="Layanan Mandiri Perpustakaan SMPN 1 Prambon"
          title="Ada keperluan apa hari ini?"
          keyword="keperluan"
          subtitle="Sentuh salah satu pilihan di bawah untuk memulai presensi atau sirkulasi buku menggunakan barcode kartu pelajar."
          actions={
            <Button
              variant="secondary"
              onClick={() => handleSelectPurpose('TAMU')}
              startIcon={<UserCheck size={16} weight="duotone" aria-hidden="true" />}
              endIcon={<ArrowRight size={16} weight="duotone" aria-hidden="true" />}
            >
              Kunjungan Tamu Umum
            </Button>
          }
        />
      </div>

      <div
        ref={panelReveal.ref}
        className={`reveal reveal-d1 ${panelReveal.visible ? 'is-visible' : ''}`}
      >
        <Panel
          title="Pilih Layanan Kunjungan"
          subtitle="Sentuh salah satu kartu layanan untuk melanjutkan ke proses presensi atau sirkulasi buku."
          icon={<Compass size={20} weight="duotone" aria-hidden="true" />}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {PURPOSE_OPTIONS.map((item) => {
              const IconComp = item.Icon;
              return (
                <Tile
                  key={item.key}
                  category={item.category}
                  onClick={() => handleSelectPurpose(item.key)}
                  className="flex flex-col justify-between gap-4 rounded-[var(--radius-card)]! h-full"
                >
                  <div className="space-y-3 w-full">
                    <div className="flex items-start justify-between gap-2">
                      <span className="tile__icon" aria-hidden="true">
                        <IconComp size={28} weight="duotone" />
                      </span>
                      <Badge category={item.category} useToneVar className="shrink-0">
                        {item.badge}
                      </Badge>
                    </div>
                    <div className="space-y-1">
                      <h3 className="list-title m-0">{item.title}</h3>
                      <p className="card-subtitle m-0">{item.description}</p>
                    </div>
                  </div>

                  <div className="w-full pt-3 border-t border-[var(--border)] space-y-1.5">
                    <span className="btn btn-sm btn--tone w-fit inline-flex items-center gap-1.5">
                      <span>{item.ctaLabel}</span>
                      <ArrowRight size={14} weight="duotone" aria-hidden="true" />
                    </span>
                    <span className="hint m-0 block">{item.subHint}</span>
                  </div>
                </Tile>
              );
            })}
          </div>

          <div className="pt-2 flex justify-center">
            <Button
              variant="secondary"
              onClick={() => handleSelectPurpose('TAMU')}
              startIcon={<UserCheck size={16} weight="duotone" aria-hidden="true" />}
              endIcon={<ArrowRight size={16} weight="duotone" aria-hidden="true" />}
            >
              Kunjungan Tamu Dinas / Wali Murid / Alumni Umum
            </Button>
          </div>
        </Panel>
      </div>
    </div>
  );
}
