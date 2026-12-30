'use client';

import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  CalendarBlank,
  ChatsCircle,
  CheckCircle,
  ClipboardText,
  FolderOpen,
  PaperPlaneTilt,
  QrCode,
  ShieldCheck,
  Trophy,
  UsersThree,
  WarningCircle,
} from '@phosphor-icons/react';
import AppShell, { useKesiswaanAuth } from '@/components/AppShell';
import { useRevealOnScroll } from '@/components/MotionPrimitives';
import { Button, PageHeader, Panel, ServiceCard } from '@/components/ui';
import { kesiswaanApi } from '@/lib/kesiswaanApi';
import {
  buildSsoLoginUrl,
  canManagePlotting,
  isPrincipalRole,
  isStudentRole,
} from '@/lib/tokenStorage';

const TONE_MAP = {
  lavender: 'primary',
  blue: 'info',
  mint: 'success',
  yellow: 'warning',
  rose: 'warning',
};

const MODULE_ICONS = {
  shield: ShieldCheck,
  trophy: Trophy,
  chat: ChatsCircle,
  users: UsersThree,
  folder: FolderOpen,
  check: CheckCircle,
  clipboard: ClipboardText,
  calendar: CalendarBlank,
  qr: QrCode,
  send: PaperPlaneTilt,
};

function ModuleIcon({ name }) {
  const IconComp = MODULE_ICONS[name] || PaperPlaneTilt;
  return <IconComp size={24} weight="duotone" aria-hidden="true" />;
}

function ServiceSection({ title, icon, cards, isAuthenticated }) {
  const { ref, visible } = useRevealOnScroll(0.08);
  return (
    <div ref={ref}>
      <Panel title={title} icon={icon}>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {cards.map((item, idx) => (
            <ServiceCard
              key={item.key}
              title={item.title}
              description={item.description}
              icon={<ModuleIcon name={item.icon} />}
              badge={item.badge}
              tone={TONE_MAP[item.tone] || 'primary'}
              ctaLabel={isAuthenticated ? item.ctaLabel : item.guestLabel}
              href={isAuthenticated ? item.href : buildSsoLoginUrl(item.href)}
              className={`reveal ${visible ? 'is-visible' : ''} reveal-d${Math.min(idx, 11)}`}
            />
          ))}
        </div>
      </Panel>
    </div>
  );
}

export default function KesiswaanHomePage() {
  const { user, role, loading } = useKesiswaanAuth();
  const isSiswa = isStudentRole(role);
  const isKepsek = isPrincipalRole(role);
  const canBKPanel = canManagePlotting(role) && !isKepsek;
  const [hasWaliKelasPosition, setHasWaliKelasPosition] = useState(false);

  useEffect(() => {
    if (!user || isSiswa) {
      setHasWaliKelasPosition(false);
      return;
    }
    let active = true;
    kesiswaanApi
      .getMyPositions()
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res?.data) ? res.data : [];
        const isWalas = list.some(
          (p) =>
            String(p?.position_code || '').toUpperCase() === 'WALI_KELAS' &&
            String(p?.scope_label || p?.scope || '').trim() !== ''
        );
        setHasWaliKelasPosition(isWalas);
      })
      .catch(() => {
        if (active) setHasWaliKelasPosition(false);
      });
    return () => {
      active = false;
    };
  }, [user, isSiswa]);

  const isWaliKelas = String(role || '').toUpperCase() === 'WALI_KELAS' || hasWaliKelasPosition;
  const canMonitorKurikulum = [
    'ADMIN',
    'WAKA_KURIKULUM',
    'ADMIN_RAPOR',
    'ADMIN_KESISWAAN',
    'WAKA_KESISWAAN',
    'KESISWAAN',
    'SUPER_ADMIN',
    'KEPALA_SEKOLAH',
  ].includes(String(role || '').toUpperCase());

  const kesiswaanCards = [
    ...(isSiswa || isWaliKelas
      ? [
          {
            key: 'kebiasaan',
            badge: 'Pembiasaan Karakter',
            title: 'Jurnal 7 Kebiasaan',
            description: 'Isi dan pantau pembiasaan 7 Kebiasaan Anak Indonesia Hebat lengkap dengan refleksi mingguan, TTD wali murid & validasi wali kelas.',
            icon: 'clipboard',
            tone: 'lavender',
            href: '/kebiasaan',
            ctaLabel: isSiswa ? 'Isi Jurnal Saya' : 'Monitoring Kelas',
            guestLabel: 'Masuk untuk Mengakses',
          },
        ]
      : []),
    {
      key: 'sikap',
      badge: 'Jurnal Sikap',
      title: 'Jurnal Penilaian Sikap',
      description: 'Catat observasi sikap spiritual & sosial siswa beserta apresiasi atau tindak lanjut yang langsung tampil di Portal Siswa.',
      icon: 'check',
      tone: 'mint',
      href: '/sikap',
      ctaLabel: 'Buka Jurnal Sikap',
      guestLabel: 'Masuk untuk Mengakses',
    },
    {
      key: 'ketertiban',
      badge: 'Ketertiban',
      title: 'Katalog Poin & Pelanggaran',
      description: 'Atur batas toleransi, kelola bobot pelanggaran, catat poin pelanggaran serta peringatan Wali Kelas.',
      icon: 'shield',
      tone: 'yellow',
      href: '/ketertiban',
      ctaLabel: 'Buka Ketertiban',
      guestLabel: 'Masuk untuk Mengakses',
    },
    {
      key: 'prestasi',
      badge: 'Prestasi',
      title: 'Prestasi Siswa',
      description: 'Catat dan verifikasi prestasi akademik (mapel) dan non-akademik (ekskul) lengkap dengan sertifikat.',
      icon: 'trophy',
      tone: 'yellow',
      href: '/prestasi',
      ctaLabel: 'Buka Prestasi Siswa',
      guestLabel: 'Masuk untuk Mengakses',
    },
    ...(!isKepsek
      ? [
          {
            key: 'konseling',
            badge: 'Asisten AI & Booking BK',
            title: 'Ruang Konseling Siswa',
            description: 'Konsultasi awal bersama Bot AI BK yang aman, jadwalkan pertemuan Guru BK kelas, dan baca resume resmi.',
            icon: 'chat',
            tone: 'blue',
            href: '/bk/konseling',
            ctaLabel: isSiswa ? 'Mulai Konseling' : 'Buka Ruang Konseling',
            guestLabel: 'Masuk sebagai Siswa / BK',
          },
        ]
      : []),
    ...(!user || canBKPanel
      ? [
          {
            key: 'bk-panel',
            badge: 'Guru BK & Admin',
            title: 'Panel Guru BK & Plotting Rombel',
            description: 'Atur pembina Guru BK per rombel, tanggapi antrian booking serta alert darurat, dan catat sesi konseling.',
            icon: 'users',
            tone: 'mint',
            href: '/bk/panel',
            ctaLabel: 'Buka Panel Guru BK',
            guestLabel: 'Masuk sebagai Guru BK',
          },
        ]
      : []),
  ];

  const kurikulumCards =
    !user || !isSiswa
      ? [
          {
            key: 'perangkat',
            badge: 'Kurikulum & RPP',
            title: 'Perangkat Pembelajaran Guru',
            description: 'Susun Modul Ajar, RPP, CP/TP/ATP, Prota & Promes bersama asisten AI atau unggah file PDF/DOCX.',
            icon: 'folder',
            tone: 'lavender',
            href: '/kurikulum/perangkat',
            ctaLabel: 'Buka Perangkat Ajar',
            guestLabel: 'Masuk sebagai Pendidik',
          },
          ...(!user || canMonitorKurikulum
            ? [
                {
                  key: 'monitoring-perangkat',
                  badge: 'Supervisi Kurikulum',
                  title: 'Monitoring Kelengkapan Perangkat',
                  description: 'Pantau matriks progres perangkat ajar tiap guru, tetapkan tenggat penugasan, dan kirim pengingat.',
                  icon: 'check',
                  tone: 'rose',
                  href: '/kurikulum/monitoring',
                  ctaLabel: 'Buka Monitoring Perangkat',
                  guestLabel: 'Masuk untuk Supervisi',
                },
              ]
            : []),
        ]
      : [];

  const presensiCards =
    !user || !isSiswa
      ? [
          {
            key: 'jurnal',
            badge: 'Presensi Mapel',
            title: 'Presensi & Jurnal Mengajar JP',
            description: 'Buka pertemuan per jam pelajaran, catat status kehadiran, isi jurnal materi, dan mode Guru Piket.',
            icon: 'clipboard',
            tone: 'blue',
            href: '/presensi/jurnal',
            ctaLabel: 'Buka Jurnal JP',
            guestLabel: 'Masuk untuk Mengakses',
          },
          {
            key: 'jadwal-piket',
            badge: 'Jadwal Sekolah',
            title: 'Jadwal Pelajaran & Guru Piket',
            description: 'Kelola jadwal mengajar Senin-Sabtu serta daftar Guru Piket pengganti harian.',
            icon: 'calendar',
            tone: 'lavender',
            href: '/presensi/jadwal-piket',
            ctaLabel: 'Atur Jadwal & Piket',
            guestLabel: 'Masuk untuk Mengakses',
          },
          {
            key: 'attendance-qr',
            badge: 'QR Kelas',
            title: 'Presensi QR Kelas',
            description: 'Jalankan pemindaian kartu QR/barcode siswa per sesi pertemuan kelas secara langsung.',
            icon: 'qr',
            tone: 'mint',
            href: '/attendance',
            ctaLabel: 'Buka Presensi QR',
            guestLabel: 'Masuk untuk Mengakses',
          },
          {
            key: 'wa-ortu',
            badge: 'WhatsApp Orang Tua',
            title: 'Rekap Kehadiran WA Ortu',
            description: 'Pratinjau pesan harian, atur jam pengiriman otomatis, dan kirim ringkasan absensi ke orang tua.',
            icon: 'send',
            tone: 'yellow',
            href: '/presensi/wa-ortu',
            ctaLabel: 'Buka Rekap WA Ortu',
            guestLabel: 'Masuk untuk Mengakses',
          },
        ]
      : [];

  return (
    <AppShell>
      <div className="page">
          <PageHeader
            badge="SMP Negeri 1 Prambon"
            category="kesiswaan"
            tone="info"
            title="Layanan Kesiswaan, Kurikulum & Presensi Digital"
            keyword="Kesiswaan"
            subtitle="Pilih layanan di bawah ini untuk mengelola ketertiban & prestasi siswa, Bimbingan Konseling, perangkat pembelajaran, maupun presensi harian kelas."
            actions={
              !loading && !user ? (
                <Button href={buildSsoLoginUrl('/')} variant="primary">
                  Masuk Akun
                </Button>
              ) : null
            }
          />

          {isKepsek && (
            <section className="alert alert-warning">
              <WarningCircle size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <strong>Kebijakan Privasi Konseling BK Aktif:</strong> Sebagai Kepala Sekolah, Anda memiliki akses penuh memantau katalog dan rekapitulasi Ketertiban serta Prestasi siswa. Demi menjaga kerahasiaan kode etik Bimbingan Konseling, percakapan AI siswa, jadwal booking, dan catatan konseling individu dibatasi khusus untuk Guru BK pembina dan siswa bersangkutan.
              </div>
            </section>
          )}

          <ServiceSection
            title="Kesiswaan & Konseling"
            icon={<ShieldCheck size={20} weight="duotone" aria-hidden="true" />}
            cards={kesiswaanCards}
            isAuthenticated={Boolean(user)}
          />

          {kurikulumCards.length > 0 && (
            <ServiceSection
              title="Kurikulum & Perangkat"
              icon={<BookOpen size={20} weight="duotone" aria-hidden="true" />}
              cards={kurikulumCards}
              isAuthenticated={Boolean(user)}
            />
          )}

          {presensiCards.length > 0 && (
            <ServiceSection
              title="Presensi & Kehadiran"
              icon={<ClipboardText size={20} weight="duotone" aria-hidden="true" />}
              cards={presensiCards}
              isAuthenticated={Boolean(user)}
            />
          )}
        </div>
    </AppShell>
  );
}
