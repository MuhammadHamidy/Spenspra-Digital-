'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/features/auth/presentation/useAuth';
import { getRole, isPrincipalRole } from '@/lib/access/portalAccess';
import { buildPortalAppUrl } from '@/lib/features/adminAccess/crossAppUrl';
import { executiveApi } from '@/lib/features/kepsek/executiveApi';

function KepsekDashboardContent() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const role = getRole(user);
  const allowed = isPrincipalRole(role) || role === 'SUPER_ADMIN';

  const [activePillar, setActivePillar] = useState('all'); // all | p1 | p2 | p3 | p4 | p5
  const [data, setData] = useState(null);
  const [fetching, setFetching] = useState(true);
  const [previewItem, setPreviewItem] = useState(null); // { kind, title, subtitle, body }

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/login?app=kepsek');
    }
  }, [loading, user, router]);

  const loadAll = useCallback(async () => {
    if (!user || !allowed) return;
    setFetching(true);
    try {
      const res = await executiveApi.fetchAllFivePillars();
      setData(res);
    } finally {
      setFetching(false);
    }
  }, [user, allowed]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  if (loading || !user) {
    return <div className="p-8 text-center text-xs text-neutral-700">Memuat Dashboard Eksekutif Kepala Sekolah...</div>;
  }

  if (!allowed) {
    return (
      <div className="max-w-lg mx-auto rounded-xl border border-[#E6B8B3] bg-danger-50 p-6 text-center space-y-3">
        <h1 className="text-base font-bold text-danger-500">Akses Eksekutif Kepala Sekolah</h1>
        <p className="text-xs text-neutral-700">
          Halaman pemantauan terpadu 5 pilar ini dikhususkan untuk akun Kepala Sekolah atau Super Admin.
        </p>
        <Link href="/" className="inline-block px-4 py-2 rounded-md bg-primary-500 text-xs font-bold text-white">
          Kembali ke Beranda
        </Link>
      </div>
    );
  }

  const p1 = data?.pilar1Kurikulum || { documents: [], folders: [] };
  const p2 = data?.pilar2Presensi || { journals: [], dutySchedules: [], waLogs: [] };
  const p3 = data?.pilar3Perpus || {};
  const p4 = data?.pilar4CbtKesiswaan || { exams: [], tatibSummary: {}, achievements: [] };
  const p5 = data?.pilar5KaryaTulis || { summary: {}, published: [] };

  const publishedDocsCount = p1.documents.filter((d) => String(d.status || '').toUpperCase() === 'PUBLISHED').length;
  const waSentCount = p2.waLogs.filter((l) => String(l.status || '').toUpperCase() === 'SENT').length;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6 pb-12">
      {/* Header */}
      <section className="rounded-xl border border-neutral-300 bg-white p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-primary-100 text-primary-800 border border-primary-300">
              <span className="w-1.5 h-1.5 rounded-full bg-primary-500" />
              <span>Dashboard Eksekutif Kepala Sekolah · Read-Only 5 Pilar</span>
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-success-50 text-success-500 border border-[#B8DEC9]">
              Privasi BK Terjaga (Non-Individual)
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-neutral-1000">
            Selamat Bertugas, {user.fullName || user.full_name || user.name || 'Kepala Sekolah'}
          </h1>
          <p className="text-xs text-neutral-700">
            Pemantauan terpadu Perangkat Ajar Guru, Jurnal &amp; Guru Piket, Kunjungan e-Perpus, Evaluasi CBT &amp; Tatib, serta Karya Tulis Terkurasi SMP Negeri 1 Prambon.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={loadAll}
            disabled={fetching}
            className="px-3.5 py-2 rounded-md border border-neutral-300 bg-white text-xs font-bold text-neutral-1000 hover:bg-neutral-100"
          >
            {fetching ? 'Menyegarkan...' : '↻ Segarkan 5 Pilar'}
          </button>
          <a
            href={buildPortalAppUrl('kesiswaan', '/tatib', user)}
            className="px-3.5 py-2 rounded-md bg-primary-500 text-xs font-bold text-white hover:bg-primary-700"
          >
            Pantau Tatib &amp; Prestasi ↗
          </a>
        </div>
      </section>

      {/* Top 5 KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        <div className="rounded-lg border border-neutral-300 bg-white p-4 space-y-1">
          <p className="text-[11px] font-semibold text-neutral-700">1. Perangkat Ajar Guru</p>
          <p className="text-2xl font-bold text-primary-500">{p1.documents.length}</p>
          <p className="text-[11px] text-success-500">{publishedDocsCount} Terpublikasi</p>
        </div>
        <div className="rounded-lg border border-neutral-300 bg-white p-4 space-y-1">
          <p className="text-[11px] font-semibold text-neutral-700">2. Jurnal &amp; WA Pulang</p>
          <p className="text-2xl font-bold text-neutral-1000">{p2.journals.length}</p>
          <p className="text-[11px] text-neutral-700">{p2.dutySchedules.length} Piket · {waSentCount} WA terkirim</p>
        </div>
        <div className="rounded-lg border border-neutral-300 bg-white p-4 space-y-1">
          <p className="text-[11px] font-semibold text-neutral-700">3. Literasi e-Perpus</p>
          <p className="text-2xl font-bold text-secondary-500">{p3.total_all_visits || 0}</p>
          <p className="text-[11px] text-neutral-700">Hari ini: {p3.today_visitors || 0} · Pinjam: {p3.total_active_loans || 0}</p>
        </div>
        <div className="rounded-lg border border-neutral-300 bg-white p-4 space-y-1">
          <p className="text-[11px] font-semibold text-neutral-700">4. CBT &amp; Kesiswaan</p>
          <p className="text-2xl font-bold text-accent-1000">{p4.exams.length}</p>
          <p className="text-[11px] text-neutral-700">
            Prestasi: {p4.tatibSummary?.total_achievements || 0} · Kasus: {p4.tatibSummary?.total_violations || 0}
          </p>
        </div>
        <div className="rounded-lg border border-[#B8DEC9] bg-success-50 p-4 space-y-1">
          <p className="text-[11px] font-semibold text-success-500">5. Karya Tulis Terkurasi</p>
          <p className="text-2xl font-bold text-success-500">{p5.published.length}</p>
          <p className="text-[11px] text-success-500">Lolos Kurasi · {p5.summary?.total_reads || 0}x dibaca</p>
        </div>
      </section>

      {/* Pillar Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'all', label: 'Ringkasan 5 Pilar' },
          { id: 'p1', label: '1. Perangkat Ajar' },
          { id: 'p2', label: '2. Jurnal, Piket & WA' },
          { id: 'p3', label: '3. Kunjungan e-Perpus' },
          { id: 'p4', label: '4. CBT & Tatib/Prestasi' },
          { id: 'p5', label: '5. Karya Tulis Lolos Kurasi' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActivePillar(tab.id)}
            className={`px-3.5 py-2 rounded-md text-xs font-bold transition-colors ${
              activePillar === tab.id
                ? 'bg-primary-500 text-white'
                : 'bg-white border border-neutral-300 text-neutral-1000 hover:bg-primary-100'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* PILAR 1: PERANGKAT AJAR */}
      {(activePillar === 'all' || activePillar === 'p1') && (
        <section className="rounded-[14px] border border-neutral-300 bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-neutral-1000">
                Pilar 1 — Perangkat Ajar Guru (RPP, RPE, Modul Ajar, CP/TP)
              </h2>
              {p1.checklist?.assignment && (
                <p className="text-[11px] text-neutral-700 mt-0.5">
                  Penugasan aktif: <strong>{p1.checklist.assignment.title}</strong> · Tenggat:{' '}
                  {new Date(p1.checklist.assignment.due_date).toLocaleDateString('id-ID', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  })}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] text-neutral-700">{p1.folders.length} Folder Mapel</span>
              <a
                href={`${(process.env.NEXT_PUBLIC_RAPOR_URL || 'https://rapor.spenspra.com').replace(/\/$/, '')}/kurikulum/monitoring`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-md bg-primary-500 text-[11px] font-bold text-white hover:bg-primary-700"
              >
                Kelola Checklist &amp; Kirim Pengingat →
              </a>
            </div>
          </div>

          {p1.checklist?.assignment && (
            <div className="rounded-[10px] border border-neutral-300 bg-neutral-50 p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="rounded-lg bg-white border border-neutral-300 p-3">
                  <p className="text-[10px] font-bold text-neutral-700 uppercase">Kepatuhan Penugasan</p>
                  <p className="mt-1 text-lg font-extrabold text-primary-500">
                    {Math.round(p1.checklist.summary?.overall_percent || 0)}%
                  </p>
                  <p className="text-[11px] text-neutral-700">
                    {p1.checklist.summary?.complete_teachers || 0} / {p1.checklist.summary?.total_teachers || 0} guru tuntas
                  </p>
                </div>
                <div className="rounded-lg bg-white border border-neutral-300 p-3">
                  <p className="text-[10px] font-bold text-neutral-700 uppercase">Guru Melewati Tenggat</p>
                  <p className="mt-1 text-lg font-extrabold text-danger-500">
                    {p1.checklist.summary?.overdue_teachers || 0}
                  </p>
                  <p className="text-[11px] text-neutral-700">
                    Dari {p1.checklist.summary?.incomplete_teachers || 0} guru yang belum lengkap
                  </p>
                </div>
                <div className="rounded-lg bg-white border border-neutral-300 p-3">
                  <p className="text-[10px] font-bold text-neutral-700 uppercase">Pengingat Terkirim</p>
                  <p className="mt-1 text-lg font-extrabold text-neutral-1000">
                    {p1.checklist.summary?.reminders_sent_count || 0}
                  </p>
                  <p className="text-[11px] text-neutral-700">Notifikasi &amp; WhatsApp ke guru</p>
                </div>
              </div>

              {(p1.checklist.rows || []).some((r) => !r.is_complete) && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold text-neutral-700 uppercase">
                    Daftar Prioritas Guru Belum Lengkap
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {(p1.checklist.rows || [])
                      .filter((r) => !r.is_complete)
                      .slice(0, activePillar === 'all' ? 4 : 12)
                      .map((r) => (
                        <div
                          key={r.teacher_sso_id || r.teacher_name}
                          className="rounded-lg bg-white border border-neutral-300 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-neutral-1000 truncate">{r.teacher_name}</p>
                            <p className="text-[11px] text-danger-500 truncate">
                              Kurang: {(r.missing_doc_types || []).join(', ')}
                            </p>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                              r.has_overdue
                                ? 'bg-danger-50 text-danger-500 border border-[#E6B8B3]'
                                : 'bg-accent-100 text-accent-1000'
                            }`}
                          >
                            {r.completed_count}/{r.required_count} ({Math.round(r.progress_percent || 0)}%)
                          </span>
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </div>
          )}
          {p1.documents.length === 0 ? (
            <p className="text-xs text-neutral-700">Belum ada dokumen perangkat ajar terdata.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="border-b border-neutral-300 text-neutral-700">
                  <tr>
                    <th className="py-2 pr-3">Judul Dokumen</th>
                    <th className="py-2 pr-3">Jenis</th>
                    <th className="py-2 pr-3">Mapel / Tingkat</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2">Pratinjau</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-300">
                  {p1.documents.slice(0, activePillar === 'all' ? 5 : 30).map((doc) => (
                    <tr key={doc.id}>
                      <td className="py-2.5 pr-3 font-semibold text-neutral-1000">{doc.title}</td>
                      <td className="py-2.5 pr-3">{doc.doc_type}</td>
                      <td className="py-2.5 pr-3">{doc.subject_name || doc.subject_code} · Kelas {doc.grade_level}</td>
                      <td className="py-2.5 pr-3">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary-100 text-primary-800">
                          {doc.status}
                        </span>
                      </td>
                      <td className="py-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewItem({
                              kind: doc.doc_type,
                              title: doc.title,
                              subtitle: `${doc.subject_name || doc.subject_code} · Kelas ${doc.grade_level}`,
                              body: JSON.stringify(doc.content_json || {}, null, 2),
                            })
                          }
                          className="text-[11px] font-bold text-primary-500 hover:underline"
                        >
                          Baca Ringkas
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* PILAR 2: JURNAL MENGAJAR, PIKET, & WA ORANG TUA */}
      {(activePillar === 'all' || activePillar === 'p2') && (
        <section className="rounded-[14px] border border-neutral-300 bg-white p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-neutral-1000">Pilar 2 — Jurnal Mengajar, Guru Piket &amp; Pengiriman WA Jam Pulang</h2>
            <span className="text-[11px] text-neutral-700">{waSentCount} / {p2.waLogs.length} WA Terkirim</span>
          </div>
          {p2.journals.length === 0 ? (
            <p className="text-xs text-neutral-700">Belum ada jurnal presensi mengajar pada periode ini.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {p2.journals.slice(0, activePillar === 'all' ? 4 : 20).map((j) => (
                <div key={j.id} className="rounded-[10px] border border-neutral-300 p-3.5 space-y-1 text-xs">
                  <div className="flex justify-between">
                    <strong>{j.class_name} · {j.subject_code}</strong>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-secondary-100 text-secondary-1000">
                      {j.is_substitute ? 'Guru Piket/Pengganti' : 'Sesuai Jadwal'}
                    </span>
                  </div>
                  <p className="text-[11px] text-neutral-700">{j.session_date} · Materi: {j.topic_summary || '-'}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* PILAR 3: KUNJUNGAN & LITERASI PERPUS */}
      {(activePillar === 'all' || activePillar === 'p3') && (
        <section className="rounded-[14px] border border-neutral-300 bg-white p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-neutral-1000">Pilar 3 — Kunjungan Barcode &amp; Peminjaman e-Perpustakaan</h2>
            <a
              href={buildPortalAppUrl('perpus', '/', user)}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[11px] font-bold text-primary-500 hover:underline"
            >
              Buka e-Perpus ↗
            </a>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="rounded-md bg-neutral-100 p-3">
              <p className="text-neutral-700">Koleksi Buku</p>
              <p className="text-lg font-bold text-neutral-1000">{p3.total_books || 0}</p>
            </div>
            <div className="rounded-md bg-neutral-100 p-3">
              <p className="text-neutral-700">Anggota Terdaftar</p>
              <p className="text-lg font-bold text-neutral-1000">{p3.total_members || 0}</p>
            </div>
            <div className="rounded-md bg-neutral-100 p-3">
              <p className="text-neutral-700">Pinjaman Aktif</p>
              <p className="text-lg font-bold text-secondary-500">{p3.total_active_loans || 0}</p>
            </div>
            <div className="rounded-md bg-danger-50 p-3">
              <p className="text-danger-500">Pinjaman Terlambat</p>
              <p className="text-lg font-bold text-danger-500">{p3.total_overdue_loans || 0}</p>
            </div>
          </div>
          {Array.isArray(p3.top_borrowed_books) && p3.top_borrowed_books.length > 0 && (
            <div className="pt-2 space-y-1.5">
              <p className="text-[11px] font-bold text-neutral-700">Buku Paling Sering Dipinjam:</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {p3.top_borrowed_books.slice(0, 4).map((b, idx) => (
                  <div key={idx} className="rounded-md border border-neutral-300 px-3 py-2 text-xs flex justify-between">
                    <span className="truncate">{b.title}</span>
                    <strong className="text-primary-500 shrink-0">{b.count}x</strong>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* PILAR 4: CBT & KESISWAAN */}
      {(activePillar === 'all' || activePillar === 'p4') && (
        <section className="rounded-[14px] border border-neutral-300 bg-white p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-neutral-1000">Pilar 4 — Evaluasi CBT (UH, UTS, UAS, TKA) &amp; Rekap Tatib/Prestasi</h2>
            <a
              href={buildPortalAppUrl('elearning', '/guru/ujian', user)}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[11px] font-bold text-primary-500 hover:underline"
            >
              Pantau Kanal CBT ↗
            </a>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <p className="text-[11px] font-bold text-neutral-700">Daftar Ujian CBT Aktif ({p4.exams.length})</p>
              {p4.exams.length === 0 ? (
                <p className="text-xs text-neutral-700">Belum ada jadwal ujian CBT.</p>
              ) : (
                p4.exams.slice(0, activePillar === 'all' ? 4 : 15).map((ex) => (
                  <div key={ex.id} className="rounded-md border border-neutral-300 p-3 text-xs flex justify-between gap-2">
                    <div>
                      <p className="font-bold text-neutral-1000">{ex.title}</p>
                      <p className="text-[11px] text-neutral-700">{ex.channel || 'UH'} · {ex.subject_code || '-'}</p>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-accent-100 text-accent-1000 h-fit">
                      {ex.status || 'PUBLISHED'}
                    </span>
                  </div>
                ))
              )}
            </div>
            <div className="space-y-2">
              <p className="text-[11px] font-bold text-neutral-700">Prestasi Terbaru &amp; Ambang Kedisiplinan</p>
              <div className="rounded-md bg-accent-100 border border-accent-300 p-3 text-xs text-accent-1000">
                Siswa Poin Pelanggaran &gt;= 25: <strong>{p4.tatibSummary?.warning_students_count || 0} siswa</strong> (Total kasus: {p4.tatibSummary?.total_violations || 0})
              </div>
              {p4.achievements.slice(0, 3).map((a) => (
                <div key={a.id} className="rounded-md border border-[#B8DEC9] bg-success-50 p-3 text-xs">
                  <strong className="text-success-500">[{a.level}] {a.title}</strong>
                  <p className="text-[11px] text-neutral-700">{a.student_name} ({a.class_name || '-'})</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* PILAR 5: KARYA TULIS LOLOS KURASI */}
      {(activePillar === 'all' || activePillar === 'p5') && (
        <section className="rounded-[14px] border border-[#B8DEC9] bg-white p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-neutral-1000">Pilar 5 — Karya Tulis Siswa &amp; Guru Lolos Kurasi (PUBLISHED Only)</h2>
            <a
              href={buildPortalAppUrl('perpus', '/karya-tulis', user)}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[11px] font-bold text-success-500 hover:underline"
            >
              Buka Galeri e-Perpus ↗
            </a>
          </div>
          {p5.published.length === 0 ? (
            <p className="text-xs text-neutral-700">Belum ada karya tulis yang lolos kurasi oleh Guru/Pustakawan.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {p5.published.slice(0, activePillar === 'all' ? 6 : 30).map((w) => (
                <div key={w.id} className="rounded-[10px] border border-[#B8DEC9] bg-success-50 p-4 flex flex-col justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex justify-between items-center">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white text-success-500 border border-[#B8DEC9]">
                        {w.category}
                      </span>
                      <span className="text-[10px] text-neutral-700">{w.read_count || 0}x dibaca</span>
                    </div>
                    <p className="text-xs font-bold text-neutral-1000">{w.title}</p>
                    <p className="text-[11px] text-neutral-700">
                      {w.author_name} {w.author_class ? `(${w.author_class})` : ''} · Kurator: {w.curator_name || 'Guru/Pustakawan'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setPreviewItem({
                        kind: `Karya Terkurasi · ${w.category}`,
                        title: w.title,
                        subtitle: `Penulis: ${w.author_name} (${w.author_class || '-'}) · Kurator: ${w.curator_name || '-'}`,
                        body: w.content_text || w.synopsis || '',
                      })
                    }
                    className="text-left text-[11px] font-bold text-primary-500 hover:underline"
                  >
                    Baca Naskah →
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Read-Only Preview Modal */}
      {previewItem && (
        <div
          className="fixed inset-0 z-50 bg-neutral-1000/60 flex items-center justify-center p-4"
          onClick={() => setPreviewItem(null)}
        >
          <div
            className="bg-white rounded-xl max-w-2xl w-full max-h-[85vh] overflow-y-auto p-6 space-y-3 shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-start gap-3">
              <div>
                <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary-100 text-primary-800">
                  {previewItem.kind}
                </span>
                <h3 className="text-base font-bold text-neutral-1000 mt-1">{previewItem.title}</h3>
                <p className="text-xs text-neutral-700">{previewItem.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="px-3 py-1 rounded-md border border-neutral-300 text-xs font-semibold"
              >
                Tutup
              </button>
            </div>
            <pre className="text-xs text-neutral-1000 whitespace-pre-wrap font-sans leading-relaxed bg-neutral-100 p-4 rounded-[10px] border border-neutral-300">
              {previewItem.body}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}

export default function KepsekDashboardPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs text-neutral-700">Memuat Dashboard Eksekutif...</div>}>
      <KepsekDashboardContent />
    </Suspense>
  );
}
