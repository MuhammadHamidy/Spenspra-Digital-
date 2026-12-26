'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowUpRight,
  BookOpen,
  Buildings,
  CheckCircle,
  Compass,
  Eye,
  IdentificationCard,
  WarningCircle,
} from '@phosphor-icons/react';
import { Panel, Tile } from '@/components/ui';
import { useRevealOnScroll } from '@/components/MotionPrimitives';
import { redirectToSsoLogin } from '@/lib/features/beranda/ssoHelper';
import { berandaApi } from '@/lib/features/beranda/berandaApi';

export default function KeperluanCards({ user, onOpenGuestModal, onVisitRecorded }) {
  const router = useRouter();
  const [loadingAction, setLoadingAction] = useState(null);
  const [toastState, setToastState] = useState(null);
  const { ref: gridRef, visible: gridVisible } = useRevealOnScroll(0.05);

  const handleCardClick = async (actionKey) => {
    if (actionKey === 'tamu') {
      onOpenGuestModal();
      return;
    }

    // Jika belum login, jalankan alur SSO redirect
    if (!user) {
      redirectToSsoLogin(actionKey);
      return;
    }

    // Jika sudah login
    if (actionKey === 'meminjam') {
      router.push('/pinjam');
      return;
    }

    if (actionKey === 'pembelajaran') {
      router.push('/pembelajaran');
      return;
    }

    if (actionKey === 'membaca') {
      try {
        setLoadingAction('membaca');
        await berandaApi.catatKunjungan({ keperluan: 'MEMBACA' });
        setToastState({
          type: 'success',
          message: 'Presensi membaca Anda berhasil dicatat hari ini!',
        });
        if (onVisitRecorded) onVisitRecorded();
        setTimeout(() => setToastState(null), 4000);
      } catch (err) {
        setToastState({
          type: 'danger',
          message: err.message || 'Gagal mencatat presensi membaca',
        });
        setTimeout(() => setToastState(null), 4000);
      } finally {
        setLoadingAction(null);
      }
    }
  };

  const CARDS = [
    {
      key: 'meminjam',
      title: 'Meminjam',
      desc: 'Peminjaman buku fisik perpustakaan mandiri',
      tone: 'primary',
      icon: <BookOpen size={24} weight="duotone" aria-hidden="true" />,
    },
    {
      key: 'membaca',
      title: 'Membaca',
      desc: 'Presensi aktivitas membaca di ruang baca',
      tone: 'info',
      icon: <Eye size={24} weight="duotone" aria-hidden="true" />,
    },
    {
      key: 'pembelajaran',
      title: 'Pembelajaran',
      desc: 'Kegiatan tugas kelompok & jam mata pelajaran',
      tone: 'warning',
      icon: <Buildings size={24} weight="duotone" aria-hidden="true" />,
    },
    {
      key: 'tamu',
      title: 'Tamu',
      desc: 'Buku tamu untuk pengunjung luar sekolah',
      tone: 'success',
      icon: <IdentificationCard size={24} weight="duotone" aria-hidden="true" />,
    },
  ];

  return (
    <section className="max-w-[1200px] mx-auto px-4 sm:px-6 mt-10">
      <Panel
        title="Keperluan Kunjungan"
        subtitle="Pilih salah satu untuk memulai"
        icon={<Compass size={20} weight="duotone" />}
      >
        {toastState && (
          <div
            className={`alert ${toastState.type === 'danger' ? 'alert-danger' : 'alert-success'}`}
            role="status"
          >
            {toastState.type === 'danger' ? (
              <WarningCircle
                size={18}
                weight="duotone"
                className="shrink-0 mt-0.5"
                aria-hidden="true"
              />
            ) : (
              <CheckCircle
                size={18}
                weight="duotone"
                className="shrink-0 mt-0.5"
                aria-hidden="true"
              />
            )}
            <span>{toastState.message}</span>
          </div>
        )}

        <div ref={gridRef} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {CARDS.map((card, idx) => (
            <Tile
              key={card.key}
              tone={card.tone}
              onClick={() => handleCardClick(card.key)}
              disabled={loadingAction === card.key}
              className={`flex flex-col justify-between gap-4 reveal ${
                gridVisible ? 'is-visible' : ''
              } reveal-d${Math.min(idx, 11)}`}
            >
              <div className="flex items-start justify-between gap-2 w-full">
                <span className="tile__icon" aria-hidden="true">
                  {card.icon}
                </span>
                <ArrowUpRight
                  size={16}
                  weight="duotone"
                  className="text-[var(--text-muted)] shrink-0"
                  aria-hidden="true"
                />
              </div>
              <div className="space-y-1">
                <h3 className="list-title m-0">{card.title}</h3>
                <p className="card-subtitle m-0">{card.desc}</p>
              </div>
            </Tile>
          ))}
        </div>
      </Panel>
    </section>
  );
}
