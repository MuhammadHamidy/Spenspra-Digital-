'use client';

import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  BookOpenText,
  Books,
  SignIn,
  WarningCircle,
} from '@phosphor-icons/react';
import { Badge, Button, Panel, Tile } from '@/components/ui';
import { berandaApi } from '@/lib/features/beranda/berandaApi';
import { tokenStorage } from '@/lib/common/tokenStorage';
import { redirectToSsoLogin } from '@/lib/features/beranda/ssoHelper';
import { literacyAssignmentApi } from '@/lib/features/library/api/literacyAssignmentApi';

export default function RingkasanPribadi({ user }) {
  const [data, setData] = useState(null);
  const [activeTasks, setActiveTasks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!user) return;
    const token = tokenStorage.getToken();
    if (!token) return;

    let isMounted = true;

    async function loadData() {
      try {
        setLoading(true);
        setError(null);
        const res = await berandaApi.getBeranda();
        if (isMounted) setData(res || { pinjaman_aktif: [], aktivitas_baca_terakhir: null });
      } catch (err) {
        // Fallback anggun: Jangan tampilkan pesan error teknis 'Unauthorized' yang merusak UI siswa
        console.warn('Kendala memuat /beranda backend:', err?.message);
        if (isMounted) {
          setData({ pinjaman_aktif: [], aktivitas_baca_terakhir: null });
          if (!err?.message?.toLowerCase().includes('unauthorized')) {
            setError(err.message);
          }
        }
      } finally {
        if (isMounted) setLoading(false);
      }

      // Ambil tugas literasi yang relevan untuk kelas siswa dari SSO
      try {
        const allTasks = literacyAssignmentApi.getAssignments();
        const relevant = allTasks.filter((t) =>
          literacyAssignmentApi.isTaskTargetingStudent(t, user?.kelas_atau_jabatan)
        );
        if (isMounted) setActiveTasks(relevant);
      } catch (e) {}
    }

    loadData();
    return () => {
      isMounted = false;
    };
  }, [user]);

  if (!user) {
    return (
      <section className="max-w-[1200px] mx-auto px-4 sm:px-6 mt-10">
        <Panel>
          <Tile
            category="perpustakaan"
            className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6"
          >
            <div className="flex items-start sm:items-center gap-4 min-w-0">
              <span className="tile__icon" aria-hidden="true">
                <BookOpen size={24} weight="duotone" />
              </span>
              <div className="min-w-0 space-y-1">
                <h3 className="card-title text-base sm:text-lg m-0">
                  Akses Layanan Mandiri Penuh dengan Akun Spenspra
                </h3>
                <p className="card-subtitle m-0">
                  Masuk melalui SSO sekolah untuk memantau status peminjaman, bookmark buku, dan
                  riwayat bacaan Anda.
                </p>
              </div>
            </div>
            <Button
              variant="primary"
              onClick={() => redirectToSsoLogin()}
              startIcon={<SignIn size={16} weight="duotone" aria-hidden="true" />}
              className="shrink-0"
            >
              Masuk dengan Akun Sekolah
            </Button>
          </Tile>
        </Panel>
      </section>
    );
  }

  const pinjamanList = data?.pinjaman_aktif || [];
  const aktivitasBaca = data?.aktivitas_baca_terakhir;

  return (
    <section className="max-w-[1200px] mx-auto px-4 sm:px-6 mt-10">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h2 className="section-title">Ringkasan Literasi Anda</h2>
          <p className="card-subtitle mt-1">
            Selamat datang kembali, {user.nama} ({user.kelas_atau_jabatan || user.peran})
          </p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          href="/pinjam"
          endIcon={<ArrowRight size={16} weight="duotone" aria-hidden="true" />}
        >
          Lihat Riwayat Peminjaman
        </Button>
      </div>

      {loading ? (
        <Panel>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="skeleton h-28 w-full" />
            <div className="skeleton h-28 w-full" />
          </div>
          <p className="hint text-center m-0">Memuat ringkasan literasi pribadi Anda...</p>
        </Panel>
      ) : error ? (
        <div className="alert alert-danger" role="alert">
          <WarningCircle size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Kartu Pinjaman Aktif */}
          <Panel
            title="Pinjaman Aktif"
            icon={<Books size={20} weight="duotone" />}
            badges={<Badge category="akademik">{pinjamanList.length} Buku</Badge>}
            className="flex flex-col justify-between"
          >
            {pinjamanList.length === 0 ? (
              <div className="kv-panel text-center py-6">
                <p className="hint m-0">Tidak ada buku yang sedang dipinjam saat ini.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {pinjamanList.map((item) => (
                  <Tile
                    key={item.id}
                    category="presensi"
                    className="p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="list-title truncate m-0">{item.judul_buku}</p>
                      <p className="list-meta truncate m-0">{item.penulis}</p>
                    </div>
                    <div className="text-right shrink-0 space-y-1">
                      <span className="hint block">Tenggat Kembali</span>
                      <Badge category="presensi">
                        {new Date(item.tenggat_kembali).toLocaleDateString('id-ID', {
                          day: 'numeric',
                          month: 'short',
                        })}
                      </Badge>
                    </div>
                  </Tile>
                ))}
              </div>
            )}
          </Panel>

          {/* Kartu Aktivitas Baca Terakhir */}
          <Panel
            title="Aktivitas Membaca Terakhir"
            icon={<BookOpenText size={20} weight="duotone" />}
            badges={
              <Badge category="perpustakaan">{aktivitasBaca ? 'Selesai' : 'Kosong'}</Badge>
            }
            className="flex flex-col justify-between"
          >
            {aktivitasBaca ? (
              <Tile category="perpustakaan" className="p-3.5 flex items-center gap-4">
                <div className="w-12 h-16 bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-sm)] overflow-hidden shrink-0 flex items-center justify-center">
                  {aktivitasBaca.cover_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={aktivitasBaca.cover_url}
                      alt={aktivitasBaca.judul_buku}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <BookOpen
                      size={20}
                      weight="duotone"
                      className="text-[var(--success)]"
                      aria-hidden="true"
                    />
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="list-title truncate m-0">{aktivitasBaca.judul_buku}</p>
                  <p className="list-meta truncate m-0">{aktivitasBaca.penulis}</p>
                  <Badge category="perpustakaan">Selesai Dibaca &amp; Dikembalikan</Badge>
                </div>
              </Tile>
            ) : (
              <div className="kv-panel text-center py-6">
                <p className="hint m-0">Belum ada riwayat buku yang selesai dibaca.</p>
              </div>
            )}
          </Panel>
        </div>
      )}

      {/* Banner Notifikasi Tugas Kegiatan Literasi untuk Kelas Siswa */}
      {activeTasks.length > 0 && (
        <Panel className="mt-6">
          <Tile
            category="akademik"
            className="flex flex-col md:flex-row items-start md:items-center justify-between gap-5"
          >
            <div className="flex items-start sm:items-center gap-4 min-w-0">
              <span className="tile__icon" aria-hidden="true">
                <BookOpen size={22} weight="duotone" />
              </span>
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge category="akademik">Kegiatan Literasi Aktif</Badge>
                  <span className="hint m-0">
                    Untuk {user?.kelas_atau_jabatan || 'Siswa Spenspra'}
                  </span>
                </div>
                <h4 className="list-title m-0">{activeTasks[0].title}</h4>
                <p className="card-subtitle m-0 max-w-xl line-clamp-1">
                  {activeTasks[0].description}
                </p>
              </div>
            </div>

            <Button
              variant="primary"
              href="/tugas-literasi"
              endIcon={<ArrowRight size={16} weight="duotone" aria-hidden="true" />}
              className="w-full md:w-auto shrink-0"
            >
              Kerjakan Tugas Literasi
            </Button>
          </Tile>
        </Panel>
      )}
    </section>
  );
}
