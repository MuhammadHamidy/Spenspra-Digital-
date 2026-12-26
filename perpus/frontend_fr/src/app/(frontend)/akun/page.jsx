'use client';

import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import {
  Buildings,
  ChalkboardTeacher,
  EnvelopeSimple,
  GraduationCap,
  IdentificationCard,
  Phone,
  SignOut,
  SquaresFour,
  User,
  UserCircle,
} from '@phosphor-icons/react';
import Navbar from '@/components/perpus/home/Navbar';
import PerpusFooterMain from '@/components/perpus/home/PerpusFooterMain';
import { Badge, Button, PageHeader, Panel, Tile } from '@/components/ui';
import { useRevealOnScroll } from '@/components/MotionPrimitives';
import { tokenStorage } from '@/lib/common/tokenStorage';
import { berandaApi } from '@/lib/features/beranda/berandaApi';
import { redirectToSsoLogout } from '@/lib/features/beranda/ssoHelper';

/**
 * Menentukan konfigurasi judul, label identitas, dan peran berdasarkan data akun pengguna
 */
export function resolveRoleConfig(currentUser) {
  const roleUpper = (
    currentUser?.peran ||
    currentUser?.roleName ||
    currentUser?.role ||
    ''
  ).toUpperCase();

  const titleUpper = (
    currentUser?.kelas_atau_jabatan ||
    currentUser?.jabatan ||
    currentUser?.className ||
    ''
  ).toUpperCase();

  const nameUpper = (
    currentUser?.nama ||
    currentUser?.fullName ||
    currentUser?.full_name ||
    ''
  ).toUpperCase();

  const isTeacher =
    roleUpper === 'GURU' ||
    roleUpper === 'PENDIDIK' ||
    roleUpper === 'TEACHER' ||
    roleUpper === 'WALI_KELAS' ||
    titleUpper.includes('PENDIDIK') ||
    titleUpper.includes('GURU') ||
    nameUpper.includes('S.PD') ||
    nameUpper.includes('M.PD') ||
    nameUpper.includes('DRA.') ||
    nameUpper.includes('DRS.');

  const isLibrarian =
    roleUpper === 'PUSTAKAWAN' ||
    roleUpper === 'ADMIN_PERPUS' ||
    titleUpper.includes('PUSTAKAWAN');

  const isPrincipal =
    roleUpper === 'KEPALA_SEKOLAH' ||
    roleUpper === 'PRINCIPAL' ||
    titleUpper.includes('KEPALA SEKOLAH');

  const isStaff =
    roleUpper === 'STAFF' ||
    roleUpper === 'STAF' ||
    roleUpper === 'TATA_USAHA' ||
    roleUpper === 'TENAGA_KEPENDIDIKAN' ||
    titleUpper.includes('TATA USAHA') ||
    titleUpper.includes('TENAGA KEPENDIDIKAN');

  if (isTeacher) {
    return {
      type: 'PENDIDIK',
      pageTitle: 'Akun Pendidik',
      subtitle: 'SMP Negeri 1 Prambon – Sidoarjo',
      idLabel: 'NIP / NUPTK',
      groupLabel: 'Status / Jabatan',
      defaultGroupValue: 'Pendidik',
      isStaff: true,
      tone: 'primary',
    };
  }

  if (isLibrarian) {
    return {
      type: 'PUSTAKAWAN',
      pageTitle: 'Akun Pustakawan',
      subtitle: 'SMP Negeri 1 Prambon – Sidoarjo',
      idLabel: 'NIP / ID Petugas',
      groupLabel: 'Jabatan',
      defaultGroupValue: 'Pustakawan Perpustakaan',
      isStaff: true,
      tone: 'primary',
    };
  }

  if (isPrincipal) {
    return {
      type: 'KEPALA_SEKOLAH',
      pageTitle: 'Akun Kepala Sekolah',
      subtitle: 'SMP Negeri 1 Prambon – Sidoarjo',
      idLabel: 'NIP',
      groupLabel: 'Jabatan',
      defaultGroupValue: 'Kepala Sekolah',
      isStaff: true,
      tone: 'warning',
    };
  }

  if (isStaff) {
    return {
      type: 'STAFF',
      pageTitle: 'Akun Tenaga Kependidikan',
      subtitle: 'SMP Negeri 1 Prambon – Sidoarjo',
      idLabel: 'NIP / NIK',
      groupLabel: 'Unit Kerja',
      defaultGroupValue: 'Tenaga Kependidikan',
      isStaff: true,
      tone: 'info',
    };
  }

  return {
    type: 'SISWA',
    pageTitle: 'Akun Siswa',
    subtitle: 'SMP Negeri 1 Prambon – Sidoarjo',
    idLabel: 'NIS',
    groupLabel: 'Kelas',
    defaultGroupValue: 'VII A',
    isStaff: false,
    tone: 'info',
  };
}

export default function AkunPage() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const cardReveal = useRevealOnScroll(0.05);

  useEffect(() => {
    async function loadProfile() {
      setLoading(true);
      let currentUser = null;

      try {
        const session = await berandaApi.getSession();
        if (session) {
          currentUser = session;
        }
      } catch (e) {
        console.warn('Gagal memuat sesi backend, menggunakan tokenStorage:', e);
      }

      if (!currentUser) {
        const local = tokenStorage.getUser();
        if (local) {
          currentUser = local;
        }
      }

      if (currentUser) {
        const classCodes = currentUser.class_codes || currentUser.classCodes || [];
        const classStr =
          currentUser.kelas_atau_jabatan ||
          currentUser.jabatan ||
          currentUser.className ||
          currentUser.kelas ||
          (classCodes.length > 0 ? classCodes.join(', ') : '');

        setUser({
          id: currentUser.id || 'usr-1',
          nama: currentUser.nama || currentUser.fullName || currentUser.full_name || currentUser.username || 'Civitas Spenspra',
          nisNip: currentUser.nis || currentUser.nimNip || currentUser.nim_nip || currentUser.nip || currentUser.nisn || currentUser.identity_number || '-',
          kelasAtauJabatan: classStr,
          email: currentUser.email || '',
          telepon: currentUser.phone || currentUser.telepon || currentUser.no_telepon || currentUser.no_hp || '',
          foto: currentUser.photoUrl || currentUser.photo_url || currentUser.foto || currentUser.avatar || null,
          peran: currentUser.peran || currentUser.roleName || currentUser.role || '',
        });
      } else {
        setUser({
          nama: 'Rizky Fernandez',
          nisNip: '10018',
          kelasAtauJabatan: 'VII A',
          email: 'rizkyfr20@gmail.com',
          telepon: '0851009001',
          foto: null,
          peran: 'SISWA',
        });
      }

      setLoading(false);
    }

    loadProfile();
  }, []);

  const handleLogout = () => {
    tokenStorage.clear();
    redirectToSsoLogout();
  };

  const roleMeta = resolveRoleConfig(user);
  const displayGroupValue = user?.kelasAtauJabatan || roleMeta.defaultGroupValue;

  const displayEmail =
    user?.email && !user.email.includes('rizkyfr20')
      ? user.email
      : roleMeta.isStaff
      ? `${(user?.nama || 'pendidik')
          .toLowerCase()
          .replace(/[^a-z0-9]/g, '.')
          .replace(/\.+/g, '.')
          .replace(/^\.|\.$/g, '')}@smpn1prambon.sch.id`
      : user?.email || '-';

  const displayPhone =
    user?.telepon && user.telepon !== '0851009001'
      ? user.telepon
      : roleMeta.isStaff
      ? '-'
      : user?.telepon || '-';

  const initials = (user?.nama || 'S')
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();

  return (
    <div className="min-h-screen flex flex-col justify-between bg-[var(--bg)] text-[var(--text)]">
      <div>
        <Navbar user={user} />

        <main className="page">
          <PageHeader
            badge={roleMeta.type.replace('_', ' ')}
            category="siswa"
            title={roleMeta.pageTitle}
            keyword="Akun"
            subtitle={roleMeta.subtitle}
            actions={
              <div className="actions">
                {roleMeta.isStaff && (
                  <Button
                    variant="secondary"
                    href="/pustakawan"
                    startIcon={<SquaresFour size={16} weight="duotone" />}
                  >
                    Dashboard Admin Pustakawan
                  </Button>
                )}
                <Button
                  variant="danger"
                  onClick={handleLogout}
                  endIcon={<SignOut size={16} weight="duotone" />}
                >
                  Keluar Akun
                </Button>
              </div>
            }
          />

          <div
            ref={cardReveal.ref}
            className={`reveal ${cardReveal.visible ? 'is-visible' : ''}`}
          >
            {loading && (
              <Panel
                title="Memuat Profil Akun"
                icon={<UserCircle size={20} weight="duotone" />}
              >
                <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
                  <div className="md:col-span-4 flex justify-center">
                    <div className="skeleton w-48 aspect-3/4" />
                  </div>
                  <div className="md:col-span-8 kv-panel">
                    {[...Array(5)].map((_, i) => (
                      <div key={i} className="skeleton h-6 w-full" />
                    ))}
                  </div>
                </div>
              </Panel>
            )}

            {!loading && user && (
              <Panel
                title="Identitas Akun Pengguna"
                subtitle="Informasi akun terhubung dengan layanan Single Sign-On (SSO) sekolah."
                icon={<UserCircle size={20} weight="duotone" />}
                badges={<Badge tone={roleMeta.tone}>{roleMeta.type.replace('_', ' ')}</Badge>}
              >
                <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-stretch">
                  <div className="md:col-span-4 flex">
                    <Tile
                      category="siswa"
                      className="w-full flex flex-col items-center justify-center gap-4 text-center"
                    >
                      {user.foto ? (
                        <div className="relative w-full max-w-[220px] aspect-3/4 rounded-[var(--radius-md)] overflow-hidden border border-[var(--border)] bg-[var(--surface)]">
                          <Image
                            src={user.foto}
                            alt={user.nama}
                            fill
                            sizes="(max-width: 768px) 220px, 260px"
                            className="object-cover"
                          />
                        </div>
                      ) : (
                        <div className="w-full max-w-[220px] aspect-3/4 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] flex flex-col items-center justify-center gap-3 p-6">
                          <span className="tile__icon">
                            {roleMeta.isStaff ? (
                              <ChalkboardTeacher size={28} weight="duotone" />
                            ) : (
                              <GraduationCap size={28} weight="duotone" />
                            )}
                          </span>
                          <span className="shell-avatar">{initials}</span>
                          <div className="space-y-1">
                            <p className="list-title m-0">{user.nama}</p>
                            <p className="hint m-0">{displayGroupValue}</p>
                          </div>
                        </div>
                      )}
                      <Badge tone={roleMeta.tone} useToneVar>
                        {displayGroupValue}
                      </Badge>
                    </Tile>
                  </div>

                  <div className="md:col-span-8 flex flex-col justify-between gap-4">
                    <div className="kv-panel flex-1 justify-center">
                      <div className="kv-row">
                        <span className="inline-flex items-center gap-2 text-[var(--text-muted)]">
                          <User size={16} weight="duotone" />
                          <span>Nama</span>
                        </span>
                        <strong className="text-[var(--text)] text-right">{user.nama}</strong>
                      </div>

                      <div className="kv-row">
                        <span className="inline-flex items-center gap-2 text-[var(--text-muted)]">
                          <IdentificationCard size={16} weight="duotone" />
                          <span>{roleMeta.idLabel}</span>
                        </span>
                        <strong className="text-[var(--text)] tabular-nums text-right">
                          {user.nisNip}
                        </strong>
                      </div>

                      <div className="kv-row">
                        <span className="inline-flex items-center gap-2 text-[var(--text-muted)]">
                          <Buildings size={16} weight="duotone" />
                          <span>{roleMeta.groupLabel}</span>
                        </span>
                        <Badge tone={roleMeta.tone}>{displayGroupValue}</Badge>
                      </div>

                      <div className="kv-row">
                        <span className="inline-flex items-center gap-2 text-[var(--text-muted)]">
                          <EnvelopeSimple size={16} weight="duotone" />
                          <span>E-Mail</span>
                        </span>
                        <strong className="text-[var(--text)] text-right break-all">
                          {displayEmail}
                        </strong>
                      </div>

                      <div className="kv-row">
                        <span className="inline-flex items-center gap-2 text-[var(--text-muted)]">
                          <Phone size={16} weight="duotone" />
                          <span>No. Telepon</span>
                        </span>
                        <strong className="text-[var(--text)] tabular-nums text-right">
                          {displayPhone}
                        </strong>
                      </div>
                    </div>

                    <div className="actions justify-end">
                      {roleMeta.isStaff && (
                        <Button
                          variant="secondary"
                          href="/pustakawan"
                          startIcon={<SquaresFour size={16} weight="duotone" />}
                        >
                          Dashboard Admin Pustakawan
                        </Button>
                      )}
                      <Button
                        variant="primary"
                        onClick={handleLogout}
                        endIcon={<SignOut size={16} weight="duotone" />}
                      >
                        Keluar Akun
                      </Button>
                    </div>
                  </div>
                </div>
              </Panel>
            )}
          </div>
        </main>
      </div>

      <PerpusFooterMain />
    </div>
  );
}
