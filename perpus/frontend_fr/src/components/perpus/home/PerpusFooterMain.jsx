'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { InstagramLogo, MagnifyingGlass, YoutubeLogo } from '@phosphor-icons/react';
import { Button } from '@/components/ui';
import { tokenStorage } from '@/lib/common/tokenStorage';

export default function PerpusFooterMain({ onSearchSubmit }) {
  const router = useRouter();
  const [keyword, setKeyword] = useState('');
  const [userRole, setUserRole] = useState('');

  useEffect(() => {
    const token = tokenStorage.getToken();
    const u = token ? tokenStorage.getUser() : null;
    setUserRole((u?.peran || u?.roleName || u?.role || '').toUpperCase());
  }, []);

  const isGuest = !userRole;
  const isStudent = userRole === 'SISWA';
  const isTeacherOrStaff = [
    'GURU',
    'WALI_KELAS',
    'PUSTAKAWAN',
    'ADMIN_PERPUS',
    'ADMIN',
    'SUPER_ADMIN',
  ].includes(userRole);

  const footerLinks = [
    { label: 'Beranda', href: '/' },
    { label: 'Bibliografi', href: '/bibliografi' },
    { label: isTeacherOrStaff ? 'Karya Siswa & Guru' : 'Karya Siswa', href: '/karya-tulis' },
    ...(!isGuest
      ? [
          { label: 'Bookmark', href: '/bookmark' },
          ...(isTeacherOrStaff ? [{ label: 'Presensi Kunjungan', href: '/absensi' }] : []),
          { label: 'Peminjaman Buku', href: '/peminjaman' },
          ...(isStudent || isTeacherOrStaff
            ? [{ label: 'Tugas Literasi', href: '/tugas-literasi' }]
            : []),
        ]
      : []),
  ];

  const handleSearch = (e) => {
    e.preventDefault();
    if (!keyword.trim()) return;
    if (onSearchSubmit) {
      onSearchSubmit(keyword.trim());
    } else {
      router.push(`/bibliografi?q=${encodeURIComponent(keyword.trim())}`);
    }
  };

  return (
    <footer className="w-full bg-[var(--surface)] border-t border-[var(--border)] pt-10 pb-8 text-[var(--text)]">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
        {/* Top Search Bar Section */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-6 pb-10 border-b border-[var(--border)]">
          <div className="w-12 h-12 relative shrink-0">
            <Image
              src="/image/new_logo_prambon.png"
              alt="Logo SMPN 1 Prambon"
              width={48}
              height={48}
              className="w-full h-full object-contain"
            />
          </div>

          <form onSubmit={handleSearch} className="flex w-full sm:w-auto max-w-md items-center gap-2">
            <div className="relative flex-1 sm:w-80">
              <span
                className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[var(--text-muted)]"
                aria-hidden="true"
              >
                <MagnifyingGlass size={16} weight="duotone" />
              </span>
              <input
                type="text"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="Masukkan Judul/Penulis...."
                aria-label="Cari judul atau penulis buku"
                className="input"
                style={{ paddingLeft: '2.5rem' }}
              />
            </div>
            <Button type="submit" variant="primary" size="md">
              Search
            </Button>
          </form>
        </div>

        {/* Middle Columns */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 py-10">
          {/* Fitur Utama */}
          <div className="md:col-span-4">
            <h4 className="section-heading mb-4">FITUR UTAMA</h4>
            <ul className="space-y-2.5 text-xs text-[var(--text-muted)]">
              {footerLinks.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} className="hover:text-[var(--primary)] transition-colors">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Tentang Kami */}
          <div className="md:col-span-5">
            <h4 className="section-heading mb-4">TENTANG KAMI</h4>
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              Perpustakaan SMPN 1 Prambon Sidoarjo merupakan ruang belajar yang menyediakan berbagai
              sumber pengetahuan untuk mendukung kegiatan belajar dan meningkatkan minat baca siswa.
              Kami hadir untuk membantu setiap siswa menemukan informasi, inspirasi, dan cerita baru
              melalui pengalaman membaca yang menyenangkan.
            </p>
          </div>

          {/* Join Us */}
          <div className="md:col-span-3">
            <h4 className="section-heading mb-4">Join Us</h4>
            <div className="flex items-center gap-3">
              <a
                href="https://youtube.com"
                target="_blank"
                rel="noreferrer"
                className="w-9 h-9 rounded-full bg-[var(--primary-soft)] text-[var(--primary)] hover:bg-[var(--primary)] hover:text-[var(--surface)] flex items-center justify-center transition-colors"
                title="YouTube"
                aria-label="YouTube"
              >
                <YoutubeLogo size={18} weight="duotone" aria-hidden="true" />
              </a>
              <a
                href="https://instagram.com"
                target="_blank"
                rel="noreferrer"
                className="w-9 h-9 rounded-full bg-[var(--primary-soft)] text-[var(--primary)] hover:bg-[var(--primary)] hover:text-[var(--surface)] flex items-center justify-center transition-colors"
                title="Instagram"
                aria-label="Instagram"
              >
                <InstagramLogo size={18} weight="duotone" aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>

        {/* Bottom Copyright */}
        <div className="pt-6 border-t border-[var(--border)] text-xs text-[var(--text-muted)]">
          <p>© 2026 Perpustakaan SMPN 1 PRAMBON SIDOARJO</p>
        </div>
      </div>
    </footer>
  );
}
