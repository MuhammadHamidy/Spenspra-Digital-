'use client';

import React, { useRef, useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  BookOpen,
  BookOpenText,
  Books,
  CheckCircle,
  Clock,
  Compass,
  House,
  SignOut,
  SquaresFour,
  User,
} from '@phosphor-icons/react';
import { Badge } from '@/components/ui';
import { redirectToSsoLogout } from '@/lib/features/beranda/ssoHelper';
import {
  triggerOpenRoleGuide,
  triggerRestartTour,
} from '@/components/OnboardingTour';

export default function ProfileMenu({ user, isOpen, onClose }) {
  const menuRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(event) {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        onClose();
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen, onClose]);

  if (!isOpen || !user) return null;

  const userRole = (user.peran || user.roleName || '').toUpperCase();
  const isStaff =
    userRole === 'PUSTAKAWAN' ||
    userRole === 'ADMIN_PERPUS' ||
    userRole === 'SUPER_ADMIN' ||
    userRole === 'KEPALA_SEKOLAH';
  const isTeacher = userRole === 'GURU' || userRole === 'WALI_KELAS';

  const ssoUrl =
    typeof window !== 'undefined' && window.location.hostname.includes('spenspra.com')
      ? 'https://sso.spenspra.com/dashboard'
      : typeof window !== 'undefined' && window.location.hostname.includes('spenspra.sch.id')
        ? 'https://sso.spenspra.sch.id/dashboard'
        : 'http://sso.localhost/dashboard';

  return (
    <div ref={menuRef} className="shell-dropdown w-72">
      <div className="shell-dropdown-head">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-full overflow-hidden bg-[var(--surface)] border border-[var(--border-strong)] shrink-0 flex items-center justify-center">
            {user.foto ? (
              <Image
                src={user.foto}
                alt={user.nama}
                width={44}
                height={44}
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-base font-bold text-[var(--primary)]">
                {user.nama?.charAt(0) || 'U'}
              </span>
            )}
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-sm font-semibold text-[var(--text)] truncate m-0">{user.nama}</p>
            <Badge category="akademik">{user.peran || 'ANGGOTA'}</Badge>
            {user.kelas_atau_jabatan && (
              <p className="text-xs text-[var(--text-muted)] truncate m-0">
                {user.kelas_atau_jabatan}
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="py-1.5">
        <a href={ssoUrl} className="shell-dropdown-item">
          <House size={18} weight="duotone" className="text-[var(--primary)] shrink-0" aria-hidden="true" />
          <span>Portal Layanan SSO</span>
        </a>

        <button
          type="button"
          onClick={() => {
            onClose();
            triggerRestartTour();
          }}
          className="shell-dropdown-item"
        >
          <Compass size={18} weight="duotone" className="text-[var(--primary)] shrink-0" aria-hidden="true" />
          <span>Ulangi Tur Halaman</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onClose();
            triggerOpenRoleGuide();
          }}
          className="shell-dropdown-item"
        >
          <BookOpenText size={18} weight="duotone" className="text-[var(--primary)] shrink-0" aria-hidden="true" />
          <span>Panduan Peran</span>
        </button>

        {isStaff ? (
          <>
            <Link href="/pustakawan" onClick={onClose} className="shell-dropdown-item">
              <SquaresFour
                size={18}
                weight="duotone"
                className="text-[var(--primary)] shrink-0"
                aria-hidden="true"
              />
              <span>Dashboard Admin Pustakawan</span>
            </Link>

            <Link href="/pustakawan/akun" onClick={onClose} className="shell-dropdown-item">
              <User
                size={18}
                weight="duotone"
                className="text-[var(--primary)] shrink-0"
                aria-hidden="true"
              />
              <span>Profil / Akun Pustakawan</span>
            </Link>
          </>
        ) : (
          <>
            {isTeacher && (
              <Link href="/reading-insights" onClick={onClose} className="shell-dropdown-item">
                <CheckCircle
                  size={18}
                  weight="duotone"
                  className="text-[var(--primary)] shrink-0"
                  aria-hidden="true"
                />
                <span>Koreksi Literasi &amp; Kuis Siswa</span>
              </Link>
            )}

            <Link href="/tugas-literasi" onClick={onClose} className="shell-dropdown-item">
              <BookOpen
                size={18}
                weight="duotone"
                className="text-[var(--primary)] shrink-0"
                aria-hidden="true"
              />
              <span>Tugas Literasi Saya</span>
            </Link>

            <Link href="/pinjam" onClick={onClose} className="shell-dropdown-item">
              <Books
                size={18}
                weight="duotone"
                className="text-[var(--primary)] shrink-0"
                aria-hidden="true"
              />
              <span>Riwayat Peminjaman Buku</span>
            </Link>

            <Link href="/absensi" onClick={onClose} className="shell-dropdown-item">
              <Clock
                size={18}
                weight="duotone"
                className="text-[var(--primary)] shrink-0"
                aria-hidden="true"
              />
              <span>Presensi Kunjungan Perpus</span>
            </Link>

            <Link href="/akun" onClick={onClose} className="shell-dropdown-item">
              <User
                size={18}
                weight="duotone"
                className="text-[var(--primary)] shrink-0"
                aria-hidden="true"
              />
              <span>Profil / Akun Saya</span>
            </Link>
          </>
        )}

        <div className="border-t border-[var(--border)] my-1.5" />

        <button
          type="button"
          onClick={() => {
            onClose();
            redirectToSsoLogout();
          }}
          className="shell-dropdown-item is-danger"
        >
          <SignOut size={18} weight="duotone" className="shrink-0" aria-hidden="true" />
          <span>Keluar dari Akun</span>
        </button>
      </div>
    </div>
  );
}
