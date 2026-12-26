'use client';

import React, { useEffect, useState } from 'react';
import { ArrowRight, Books, ClipboardText } from '@phosphor-icons/react';
import {
  Badge,
  Button,
  PageHeader,
  Panel,
  StatCard,
  Tile,
} from '@/components/ui';
import { tokenStorage } from '@/lib/common/tokenStorage';
import { elearningApi } from '@/lib/elearningApi';

export default function LMSDashboardPage() {
  const [user, setUser] = useState(null);
  const [materials, setMaterials] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const currentUser = tokenStorage.getUser();
    setUser(currentUser);

    const loadData = async () => {
      setLoading(true);
      try {
        const [mats, tasks] = await Promise.all([
          elearningApi.getMaterials(),
          elearningApi.getAssignments(),
        ]);
        setMaterials(mats || []);
        setAssignments(tasks || []);
      } catch (e) {
        console.error('Failed to load LMS data:', e);
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, []);

  const role = String(user?.roleName || user?.role || user?.role_name || '').toUpperCase();
  const isSiswa = role.includes('SISWA') || role.includes('STUDENT');

  const displayUserName = user?.fullName || user?.full_name || (isSiswa ? 'Siswa' : 'Bapak/Ibu Guru');

  return (
    <div className="page">
      {/* Hero Banner */}
      <PageHeader
        badge="e-Learning · Materi & Tugas"
        category="belajar"
        title={isSiswa ? `Halo, ${displayUserName}!` : `Selamat Datang, ${displayUserName}!`}
        keyword={displayUserName}
        subtitle={
          isSiswa
            ? `Kelas ${user?.className || user?.class_name || '-'} • Akses materi pelajaran dan kumpulkan tugas dari guru mata pelajaran.`
            : 'Kelola materi ajar dan penugasan kelas untuk siswa.'
        }
        actions={
          <>
            <Button variant="primary" href={isSiswa ? '/materi' : '/guru/materi'}>
              {isSiswa ? 'Buka Materi' : 'Kelola Materi'}
            </Button>
            <Button variant="secondary" href={isSiswa ? '/tugas' : '/guru/tugas'}>
              {isSiswa ? 'Buka Tugas' : 'Kelola Tugas'}
            </Button>
          </>
        }
      />

      {/* Ringkasan Angka */}
      <section className="stats-grid" aria-label="Ringkasan statistik pembelajaran">
        <StatCard
          label="Materi Pelajaran"
          value={materials.length}
          hint="Modul ajar tersedia"
          tone="success"
          loading={loading}
          icon={<Books size={24} weight="duotone" aria-hidden="true" />}
        />
        <StatCard
          label="Tugas & PR"
          value={assignments.length}
          hint={isSiswa ? 'Tugas kelas aktif' : 'Tugas mandiri aktif'}
          tone="info"
          loading={loading}
          icon={<ClipboardText size={24} weight="duotone" aria-hidden="true" />}
        />
      </section>

      {/* Ringkasan Materi & Tugas Terbaru */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Materi Pelajaran Terbaru */}
        <Panel
          title="Materi Pelajaran Terbaru"
          icon={<Books size={20} weight="duotone" aria-hidden="true" />}
          action={
            <Button
              variant="ghost"
              size="sm"
              href={isSiswa ? '/materi' : '/guru/materi'}
              endIcon={<ArrowRight size={14} weight="bold" aria-hidden="true" />}
            >
              Lihat Semua
            </Button>
          }
        >
          {loading ? (
            <Tile tone="success">
              <p className="list-meta m-0">Memuat daftar materi...</p>
            </Tile>
          ) : materials.length === 0 ? (
            <Tile tone="success">
              <p className="list-meta m-0">
                Belum ada materi pelajaran yang tersedia saat ini.
              </p>
            </Tile>
          ) : (
            <div className="list">
              {materials.slice(0, 4).map((item) => (
                <Tile key={item.id} tone="success" className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Badge tone="success">{item.subject || 'Umum'}</Badge>
                    {item.className && <Badge tone="info">Kelas {item.className}</Badge>}
                  </div>
                  <h3 className="list-title m-0">{item.title}</h3>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="list-meta">
                      {item.createdAt
                        ? new Date(item.createdAt).toLocaleDateString('id-ID', {
                            day: 'numeric',
                            month: 'short',
                          })
                        : '-'}
                    </span>
                    <Button
                      variant="tone"
                      tone="success"
                      size="sm"
                      href={isSiswa ? '/materi' : '/guru/materi'}
                      endIcon={<ArrowRight size={14} weight="bold" aria-hidden="true" />}
                    >
                      {isSiswa ? 'Buka Materi' : 'Kelola'}
                    </Button>
                  </div>
                </Tile>
              ))}
            </div>
          )}
        </Panel>

        {/* Tugas Terbaru */}
        <Panel
          title={isSiswa ? 'Tugas Kelas Aktif' : 'Tugas Mandiri Terbaru'}
          icon={<ClipboardText size={20} weight="duotone" aria-hidden="true" />}
          action={
            <Button
              variant="ghost"
              size="sm"
              href={isSiswa ? '/tugas' : '/guru/tugas'}
              endIcon={<ArrowRight size={14} weight="bold" aria-hidden="true" />}
            >
              Lihat Semua
            </Button>
          }
        >
          {loading ? (
            <Tile tone="info">
              <p className="list-meta m-0">Memuat daftar tugas...</p>
            </Tile>
          ) : assignments.length === 0 ? (
            <Tile tone="info">
              <p className="list-meta m-0">
                Belum ada tugas yang perlu dikumpulkan.
              </p>
            </Tile>
          ) : (
            <div className="list">
              {assignments.slice(0, 4).map((item) => (
                <Tile key={item.id} tone="info" className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Badge tone="info">{item.subject || 'Umum'}</Badge>
                    <Badge tone="success">Aktif</Badge>
                  </div>
                  <h3 className="list-title m-0">{item.title}</h3>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="list-meta">
                      Tenggat:{' '}
                      {item.dueDate
                        ? new Date(item.dueDate).toLocaleDateString('id-ID', {
                            day: 'numeric',
                            month: 'short',
                          })
                        : '-'}
                    </span>
                    <Button
                      variant="tone"
                      tone="info"
                      size="sm"
                      href={isSiswa ? '/tugas' : '/guru/tugas'}
                      endIcon={<ArrowRight size={14} weight="bold" aria-hidden="true" />}
                    >
                      {isSiswa ? 'Kumpulkan' : 'Kelola'}
                    </Button>
                  </div>
                </Tile>
              ))}
            </div>
          )}
        </Panel>
      </section>
    </div>
  );
}
