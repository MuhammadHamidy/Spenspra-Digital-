'use client';

import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import {
  ArrowLeft,
  ArrowSquareOut,
  Buildings,
  ChalkboardTeacher,
  EnvelopeSimple,
  IdentificationCard,
  Phone,
  ShieldCheck,
  SignOut,
  User,
  UserCircle,
} from '@phosphor-icons/react';
import { Badge, Button, PageHeader, Panel, Tile } from '@/components/ui';
import { useRevealOnScroll } from '@/components/MotionPrimitives';
import { tokenStorage } from '@/lib/common/tokenStorage';
import { berandaApi } from '@/lib/features/beranda/berandaApi';
import { redirectToSsoLogout } from '@/lib/features/beranda/ssoHelper';

export default function PustakawanAkunPage() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const cardReveal = useRevealOnScroll(0.05);

  useEffect(() => {
    async function loadData() {
      setLoading(true);
      let currentUser = null;

      try {
        const session = await berandaApi.getSession();
        if (session) {
          currentUser = session;
        }
      } catch (e) {
        console.warn('Gagal memuat sesi backend:', e);
      }

      if (!currentUser) {
        const local = tokenStorage.getUser();
        if (local) {
          currentUser = local;
        }
      }

      if (currentUser) {
        setUser({
          id: currentUser.id || 'admin-1',
          nama:
            currentUser.nama ||
            currentUser.fullName ||
            currentUser.full_name ||
            currentUser.username ||
            'Romita Erika Narestifuri, S.Pd.',
          nip:
            currentUser.nip ||
            currentUser.nimNip ||
            currentUser.nim_nip ||
            '198503122010122003',
          peran: currentUser.peran || currentUser.roleName || 'PUSTAKAWAN',
          jabatan: currentUser.kelas_atau_jabatan || 'Pustakawan / Pengelola Perpustakaan',
          email: currentUser.email || 'romita.erika@smpn1prambon.sch.id',
          telepon:
            currentUser.phone || currentUser.telepon || currentUser.no_telepon || '081234567890',
          foto:
            currentUser.photoUrl ||
            currentUser.photo_url ||
            currentUser.foto ||
            currentUser.avatar ||
            null,
        });
      } else {
        setUser({
          nama: 'Romita Erika Narestifuri, S.Pd.',
          nip: '198503122010122003',
          peran: 'PUSTAKAWAN',
          jabatan: 'Pustakawan / Pengelola Perpustakaan',
          email: 'romita.erika@smpn1prambon.sch.id',
          telepon: '081234567890',
          foto: null,
        });
      }

      setLoading(false);
    }

    loadData();
  }, []);

  const handleLogout = () => {
    tokenStorage.clear();
    redirectToSsoLogout();
  };

  const initials = (user?.nama || 'P')
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();

  return (
    <div className="page space-y-6">
      <PageHeader
        category="akun"
        badge="Akun Pustakawan"
        title="Profil & Akun Pustakawan"
        keyword="Pustakawan"
        subtitle="Informasi identitas dan data kredensial staf pengelola Perpustakaan SMPN 1 Prambon."
        backAction={
          <Button
            variant="ghost"
            size="sm"
            href="/pustakawan"
            startIcon={<ArrowLeft size={16} weight="duotone" aria-hidden="true" />}
          >
            Dashboard Pustakawan
          </Button>
        }
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              href="/"
              startIcon={<ArrowSquareOut size={16} weight="duotone" aria-hidden="true" />}
            >
              Ke Portal Siswa
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={handleLogout}
              endIcon={<SignOut size={16} weight="duotone" aria-hidden="true" />}
            >
              Keluar Sesi
            </Button>
          </>
        }
      />

      <div
        ref={cardReveal.ref}
        className={`reveal ${cardReveal.visible ? 'is-visible' : ''}`}
      >
        {loading && (
          <Panel
            title="Memuat Profil Pustakawan"
            icon={<UserCircle size={20} weight="duotone" aria-hidden="true" />}
          >
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
              <div className="md:col-span-4 flex justify-center">
                <div className="skeleton w-44 h-44" />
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
            title="Identitas Pengelola Perpustakaan"
            subtitle="SMP Negeri 1 Prambon – Sidoarjo, Jawa Timur"
            icon={<UserCircle size={20} weight="duotone" aria-hidden="true" />}
            badges={<Badge tone="primary">{user.peran}</Badge>}
          >
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-stretch">
              <div className="md:col-span-4 flex">
                <Tile
                  category="akun"
                  className="w-full flex flex-col items-center justify-center gap-4 text-center"
                >
                  {user.foto ? (
                    <div className="relative w-40 h-40 rounded-[var(--radius-md)] overflow-hidden border border-[var(--border)] bg-[var(--surface)]">
                      <Image
                        src={user.foto}
                        alt={user.nama}
                        fill
                        sizes="160px"
                        className="object-cover"
                      />
                    </div>
                  ) : (
                    <div className="w-full max-w-[220px] rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] flex flex-col items-center justify-center gap-3 p-6">
                      <span className="tile__icon" aria-hidden="true">
                        <UserCircle size={28} weight="duotone" />
                      </span>
                      <span className="shell-avatar">{initials}</span>
                      <div className="space-y-1">
                        <p className="list-title m-0">{user.nama}</p>
                        <p className="hint m-0 tabular-nums">NIP: {user.nip}</p>
                      </div>
                    </div>
                  )}

                  <Badge tone="success">Sesi SSO Aktif</Badge>
                </Tile>
              </div>

              <div className="md:col-span-8 flex flex-col justify-between gap-4">
                <div className="kv-panel flex-1 justify-center">
                  <div className="kv-row border-b border-[var(--border)] pb-2.5">
                    <span className="inline-flex items-center gap-2 text-[var(--text-muted)]">
                      <User size={16} weight="duotone" aria-hidden="true" />
                      <span>Nama Lengkap</span>
                    </span>
                    <strong className="text-[var(--text)] text-right">{user.nama}</strong>
                  </div>

                  <div className="kv-row border-b border-[var(--border)] pb-2.5">
                    <span className="inline-flex items-center gap-2 text-[var(--text-muted)]">
                      <IdentificationCard size={16} weight="duotone" aria-hidden="true" />
                      <span>NIP / NUPTK</span>
                    </span>
                    <strong className="text-[var(--text)] text-right tabular-nums">
                      {user.nip}
                    </strong>
                  </div>

                  <div className="kv-row border-b border-[var(--border)] pb-2.5">
                    <span className="inline-flex items-center gap-2 text-[var(--text-muted)]">
                      <ChalkboardTeacher size={16} weight="duotone" aria-hidden="true" />
                      <span>Jabatan &amp; Tugas</span>
                    </span>
                    <strong className="text-[var(--text)] text-right">{user.jabatan}</strong>
                  </div>

                  <div className="kv-row border-b border-[var(--border)] pb-2.5">
                    <span className="inline-flex items-center gap-2 text-[var(--text-muted)]">
                      <EnvelopeSimple size={16} weight="duotone" aria-hidden="true" />
                      <span>E-Mail Dinas</span>
                    </span>
                    <strong className="text-[var(--text)] text-right">{user.email}</strong>
                  </div>

                  <div className="kv-row border-b border-[var(--border)] pb-2.5">
                    <span className="inline-flex items-center gap-2 text-[var(--text-muted)]">
                      <Phone size={16} weight="duotone" aria-hidden="true" />
                      <span>Nomor Telepon / WA</span>
                    </span>
                    <strong className="text-[var(--text)] text-right tabular-nums">
                      {user.telepon}
                    </strong>
                  </div>

                  <div className="kv-row border-b border-[var(--border)] pb-2.5">
                    <span className="inline-flex items-center gap-2 text-[var(--text-muted)]">
                      <Buildings size={16} weight="duotone" aria-hidden="true" />
                      <span>Instansi</span>
                    </span>
                    <strong className="text-[var(--text)] text-right">
                      SMP Negeri 1 Prambon
                    </strong>
                  </div>

                  <div className="kv-row items-start flex-wrap">
                    <span className="inline-flex items-center gap-2 text-[var(--text-muted)]">
                      <ShieldCheck size={16} weight="duotone" aria-hidden="true" />
                      <span>Hak Akses Modul</span>
                    </span>
                    <div className="flex flex-wrap justify-end gap-1.5">
                      <Badge category="peminjaman">Sirkulasi Peminjaman</Badge>
                      <Badge category="akademik">Katalog Buku</Badge>
                      <Badge category="absensi">Presensi Pengunjung</Badge>
                      <Badge category="perpus">Data Anggota</Badge>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </Panel>
        )}
      </div>
    </div>
  );
}
