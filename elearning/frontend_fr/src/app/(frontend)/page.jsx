'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { tokenStorage } from '@/lib/common/tokenStorage';
import { elearningApi } from '@/lib/elearningApi';
import { resolveExamChannel } from '@/lib/features/cbtChannels/channelConfig';
import Card from '@/components/Card';
import Button from '@/components/Button';
import StatusBadge from '@/components/StatusBadge';

export default function LMSDashboardPage() {
  const [user, setUser] = useState(null);
  const [materials, setMaterials] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [exams, setExams] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const currentUser = tokenStorage.getUser();
    setUser(currentUser);

    const loadData = async () => {
      setLoading(true);
      try {
        const [mats, tasks, cbtList] = await Promise.all([
          elearningApi.getMaterials(),
          elearningApi.getAssignments(),
          elearningApi.getExams(),
        ]);
        setMaterials(mats || []);
        setAssignments(tasks || []);
        setExams(cbtList || []);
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
  const isAdmin =
    role.includes('ADMIN') ||
    role === 'SUPER_ADMIN' ||
    role === 'PROKTOR' ||
    role === 'KOORDINATOR_UAS' ||
    role === 'GURU_PROKTOR';
  const isGuru = !isAdmin && !isSiswa;

  // Beranda Spenspra Belajar hanya menampilkan Ulangan Harian (kanal BELAJAR),
  // terpisah dari Ujian UTS, UAS, dan TKA yang memiliki gerbang tersendiri.
  const uhExams = useMemo(
    () => (exams || []).filter((ex) => resolveExamChannel(ex) === 'BELAJAR'),
    [exams]
  );

  const featureCards = isSiswa
    ? [
        {
          title: 'Materi Pelajaran',
          count: `${materials.length} Modul`,
          desc: 'Baca bahan ajar dan unduh modul pembelajaran dari guru mapel.',
          href: '/materi',
          cta: 'Buka Materi →',
          badge: 'Langkah 1',
          tone: 'bg-success-50 text-success-800 border-success-300',
        },
        {
          title: 'Tugas & PR',
          count: `${assignments.length} Tugas`,
          desc: 'Lihat daftar penugasan kelas dan kumpulkan sebelum tenggat waktu.',
          href: '/tugas',
          cta: 'Buka Tugas →',
          badge: 'Langkah 2',
          tone: 'bg-secondary-50 text-secondary-900 border-secondary-300',
        },
        {
          title: 'Ulangan Harian (UH)',
          count: `${uhExams.length} Ujian UH`,
          desc: 'Kerjakan kuis dan ulangan harian per mata pelajaran dari guru.',
          href: '/ujian?channel=BELAJAR',
          cta: 'Buka Ulangan Harian →',
          badge: 'Langkah 3',
          tone: 'bg-primary-50 text-primary-700 border-primary-300',
        },
      ]
    : [
        {
          title: 'Materi Pelajaran',
          count: `${materials.length} Modul`,
          desc: 'Bagikan modul ajar, bahan bacaan, dan tautan video untuk siswa.',
          href: '/guru/materi',
          cta: 'Kelola Materi →',
          badge: 'Pengajaran',
          tone: 'bg-success-50 text-success-800 border-success-300',
        },
        {
          title: 'Tugas & PR',
          count: `${assignments.length} Tugas`,
          desc: 'Buat penugasan harian kelas serta periksa kiriman jawaban siswa.',
          href: '/guru/tugas',
          cta: 'Kelola Tugas →',
          badge: 'Penilaian Harian',
          tone: 'bg-secondary-50 text-secondary-900 border-secondary-300',
        },
        {
          title: 'Ulangan Harian (UH)',
          count: `${uhExams.length} Ujian UH`,
          desc: 'Susun soal Ulangan Harian (UH) dan pantau nilai siswa di kelas.',
          href: '/guru/ujian?channel=BELAJAR',
          cta: 'Kelola Ulangan Harian →',
          badge: 'Evaluasi Harian',
          tone: 'bg-primary-50 text-primary-700 border-primary-300',
        },
      ];

  return (
    <div className="space-y-6">
      {/* Hero Banner Sederhana */}
      <section className="rounded-xl bg-primary-500 border border-primary-700 text-neutral-50 p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-neutral-50/15 text-[11px] font-semibold text-neutral-50 border border-neutral-50/25">
              Spenspra Belajar · Pembelajaran Harian
            </span>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-neutral-50">
              {isSiswa
                ? `Halo, ${user?.fullName || user?.full_name || 'Siswa'}!`
                : `Selamat Datang, ${user?.fullName || user?.full_name || 'Bapak/Ibu Guru'}!`}
            </h1>
            <p className="text-neutral-50/90 text-xs sm:text-sm max-w-2xl">
              {isSiswa
                ? `Kelas ${user?.className || user?.class_name || '-'} • Materi pelajaran, tugas kelas, dan Ulangan Harian (UH) untuk pembelajaran harian.`
                : 'Kelola materi ajar, tugas kelas, dan Ulangan Harian (UH) untuk pembelajaran harian siswa.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link href={isSiswa ? '/ujian?channel=BELAJAR' : '/guru/ujian?channel=BELAJAR'}>
              <Button variant="accent" size="md" className="font-bold shadow-xs cursor-pointer">
                {isSiswa ? 'Buka Ulangan Harian (UH)' : 'Kelola Ulangan Harian (UH)'}
              </Button>
            </Link>
            {!isSiswa && (
              <Link href="/guru/monitoring?channel=BELAJAR">
                <Button variant="outline" size="md" className="bg-neutral-50/15 text-neutral-50 border-neutral-50/30 hover:bg-neutral-50/25 cursor-pointer">
                  Nilai UH
                </Button>
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* 3 Kartu Utama: Materi, Tugas, Ulangan Harian */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {featureCards.map((item) => (
          <Link
            key={item.title}
            href={item.href}
            className="group rounded-xl border border-neutral-300 bg-neutral-50 p-5 shadow-xs hover:border-primary-300 hover:shadow-md transition flex flex-col justify-between gap-4"
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${item.tone}`}>
                  {item.badge}
                </span>
                <span className="text-xs font-bold text-neutral-1000">{item.count}</span>
              </div>
              <h2 className="text-base font-bold text-neutral-1000 group-hover:text-primary-500 transition-colors">
                {item.title}
              </h2>
              <p className="text-xs text-neutral-700 leading-relaxed">{item.desc}</p>
            </div>

            <span className="pt-3 border-t border-neutral-300 text-xs font-bold text-primary-500">
              {item.cta}
            </span>
          </Link>
        ))}
      </section>

      {/* Ringkasan Ulangan Harian & Tugas Terbaru */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Ulangan Harian Terbaru */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm sm:text-base font-bold text-neutral-1000">
              Ulangan Harian (UH) Terbaru
            </h2>
            <Link
              href={isSiswa ? '/ujian?channel=BELAJAR' : '/guru/ujian?channel=BELAJAR'}
              className="text-xs font-bold text-primary-500 hover:underline"
            >
              Lihat Semua →
            </Link>
          </div>

          <div className="space-y-3">
            {loading ? (
              <Card noPadding className="p-6 text-center text-xs text-neutral-700">
                Memuat Ulangan Harian...
              </Card>
            ) : uhExams.length === 0 ? (
              <Card noPadding className="p-6 text-center text-xs text-neutral-700">
                Belum ada Ulangan Harian (UH) yang aktif saat ini.
              </Card>
            ) : (
              uhExams.slice(0, 4).map((exam) => (
                <Card key={exam.id} noPadding className="p-4 hover:border-primary-300 transition-colors">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-full bg-primary-50 text-primary-700 border border-primary-300 text-[10px] font-bold">
                          UH · {exam.subject}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-700 text-[10px] font-semibold">
                          Kelas {exam.className || '-'}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-secondary-50 text-secondary-900 border border-secondary-300 text-[10px] font-semibold">
                          {exam.durationMinutes} Menit
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-neutral-1000 truncate">{exam.title}</h3>
                    </div>

                    <Link
                      href={isSiswa ? '/ujian?channel=BELAJAR' : `/guru/monitoring?channel=BELAJAR&examId=${exam.id}`}
                      className="shrink-0"
                    >
                      <Button variant={isSiswa ? 'primary' : 'outline'} size="sm" className="font-bold cursor-pointer">
                        {isSiswa ? 'Buka UH' : 'Pantau Nilai'}
                      </Button>
                    </Link>
                  </div>
                </Card>
              ))
            )}
          </div>
        </div>

        {/* Tugas Terbaru */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm sm:text-base font-bold text-neutral-1000">
              {isSiswa ? 'Tugas Kelas Aktif' : 'Tugas Mandiri Terbaru'}
            </h2>
            <Link
              href={isSiswa ? '/tugas' : '/guru/tugas'}
              className="text-xs font-bold text-primary-500 hover:underline"
            >
              Lihat Semua →
            </Link>
          </div>

          <div className="space-y-3">
            {loading ? (
              <Card noPadding className="p-6 text-center text-xs text-neutral-700">
                Memuat daftar tugas...
              </Card>
            ) : assignments.length === 0 ? (
              <Card noPadding className="p-6 text-center text-xs text-neutral-700">
                Belum ada tugas yang perlu dikumpulkan.
              </Card>
            ) : (
              assignments.slice(0, 4).map((item) => (
                <Card key={item.id} noPadding className="p-4 space-y-2 hover:border-primary-300 transition-colors">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-secondary-700">{item.subject}</span>
                    <StatusBadge status="ACTIVE" label="Aktif" />
                  </div>
                  <h3 className="text-xs sm:text-sm font-semibold text-neutral-1000 leading-snug">
                    {item.title}
                  </h3>
                  <div className="flex items-center justify-between text-[11px] text-neutral-700 pt-1.5 border-t border-neutral-300">
                    <span>
                      Tenggat:{' '}
                      {item.dueDate
                        ? new Date(item.dueDate).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })
                        : '-'}
                    </span>
                    <Link
                      href={isSiswa ? '/tugas' : '/guru/tugas'}
                      className="text-primary-500 font-bold hover:underline"
                    >
                      {isSiswa ? 'Kumpulkan →' : 'Kelola →'}
                    </Link>
                  </div>
                </Card>
              ))
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
