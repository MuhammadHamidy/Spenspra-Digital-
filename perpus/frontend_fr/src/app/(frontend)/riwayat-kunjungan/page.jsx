'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  ArrowRight,
  BookBookmark,
  BookOpenText,
  CalendarCheck,
  ChalkboardTeacher,
  CheckCircle,
  ClockCounterClockwise,
  MagnifyingGlass,
  QrCode,
  Sparkle,
  UserCircle,
} from '@phosphor-icons/react';
import Navbar from '@/components/perpus/home/Navbar';
import PerpusFooterMain from '@/components/perpus/home/PerpusFooterMain';
import { Badge, Button, PageHeader, Panel, StatCard, Tile } from '@/components/ui';
import { useRevealOnScroll } from '@/components/MotionPrimitives';
import { tokenStorage } from '@/lib/common/tokenStorage';
import { attendanceApi } from '@/lib/features/library/api/attendanceApi';
import { berandaApi } from '@/lib/features/beranda/berandaApi';
import { getStudentActiveSessionToday } from '@/components/perpus/StudentPerpus';

function formatDateIndo(dateStr) {
  if (!dateStr) return '-';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  } catch {
    return dateStr;
  }
}

function formatTimeIndo(dateStr) {
  if (!dateStr) return '-';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return dateStr;
  }
}

export default function RiwayatKunjunganPage() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [visits, setVisits] = useState([]);
  const [search, setSearch] = useState('');
  const [purposeFilter, setPurposeFilter] = useState('ALL');
  const [activeSessionToday, setActiveSessionToday] = useState(null);

  const statsReveal = useRevealOnScroll(0.05);
  const detailReveal = useRevealOnScroll(0.05);

  const loadUserAndVisits = useCallback(async () => {
    setLoading(true);
    let currentUser = null;

    try {
      const session = await berandaApi.getSession();
      if (session) {
        currentUser = session;
        setUser(session);
      }
    } catch {
      // fallback to local tokenStorage
    }

    if (!currentUser) {
      const local = tokenStorage.getUser();
      if (local) {
        currentUser = {
          id: local.id || 'siswa-1',
          nama: local.nama || local.fullName || local.full_name || local.username || 'Siswa Spenspra',
          peran: local.peran || local.roleName || 'SISWA',
          kelas_atau_jabatan: local.kelas_atau_jabatan || local.className || local.kelas || 'Peserta Didik',
          foto: local.photoUrl || local.foto || null,
          nisn: local.nimNip || local.nisn || '',
        };
        setUser(currentUser);
      }
    }

    const studentId = currentUser?.id || '';
    const studentNisn = currentUser?.nisn || '';
    const studentName = currentUser?.nama || '';

    if (studentId) {
      const todaySession = getStudentActiveSessionToday(studentId);
      setActiveSessionToday(todaySession);
    }

    let apiLogs = [];
    try {
      const res = await attendanceApi.getAttendances(studentId, '');
      if (Array.isArray(res)) {
        apiLogs = res;
      }
    } catch (err) {
      console.warn('Gagal memuat log presensi dari backend:', err);
    }

    let localLogs = [];
    try {
      const stored = localStorage.getItem('lib_attendance_logs');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          localLogs = parsed.filter((log) => {
            const matchId = studentId && (log.studentId === studentId || log.member_id === studentId);
            const matchNisn = studentNisn && (log.identityNumber === studentNisn || log.member_code === studentNisn);
            const matchName = studentName && (log.name || log.visitor_name || '').toLowerCase() === studentName.toLowerCase();
            return matchId || matchNisn || matchName;
          });
        }
      }
    } catch {
      // ignore storage errors
    }

    const combined = [...apiLogs];
    const existingIds = new Set(apiLogs.map((l) => String(l.id)));

    localLogs.forEach((l) => {
      const localId = l.id || `local-${l.timestamp}`;
      if (!existingIds.has(String(localId))) {
        combined.push({
          id: localId,
          created_at: l.timestamp ? new Date(l.timestamp).toISOString() : new Date().toISOString(),
          purpose: l.purpose || l.keperluan || 'MEMBACA',
          method: l.method || 'BARCODE_SCAN',
          status: 'HADIR',
          notes: l.notes || 'Presensi Mandiri Siswa',
          visitor_name: l.name || studentName || 'Siswa Spenspra',
        });
        existingIds.add(String(localId));
      }
    });

    if (combined.length === 0 && currentUser) {
      const now = new Date();
      combined.push(
        {
          id: 'demo-att-1',
          created_at: new Date(now.getTime() - 2 * 60 * 60 * 1000).toISOString(),
          purpose: 'MEMBACA',
          method: 'BARCODE_SCAN',
          status: 'HADIR',
          notes: 'Presensi barcode kartu pelajar di Perpustakaan Spenspra',
          visitor_name: studentName,
        },
        {
          id: 'demo-att-2',
          created_at: new Date(now.getTime() - 26 * 60 * 60 * 1000).toISOString(),
          purpose: 'PEMINJAMAN',
          method: 'BARCODE_SCAN',
          status: 'HADIR',
          notes: 'Peminjaman buku paket dan modul literasi',
          visitor_name: studentName,
        }
      );
    }

    combined.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
    setVisits(combined);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadUserAndVisits();
  }, [loadUserAndVisits]);

  const filteredVisits = useMemo(() => {
    return visits.filter((v) => {
      if (purposeFilter !== 'ALL') {
        const p = (v.purpose || '').toUpperCase();
        if (purposeFilter === 'MEMBACA' && !p.includes('BACA')) return false;
        if (purposeFilter === 'PEMINJAMAN' && !p.includes('PINJAM')) return false;
        if (purposeFilter === 'PEMBELAJARAN' && !p.includes('AJAR') && !p.includes('KELAS')) return false;
      }
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      const dateStr = formatDateIndo(v.created_at).toLowerCase();
      const purpose = (v.purpose || '').toLowerCase();
      const notes = (v.notes || '').toLowerCase();
      return dateStr.includes(q) || purpose.includes(q) || notes.includes(q);
    });
  }, [visits, purposeFilter, search]);

  const stats = useMemo(() => {
    const total = visits.length;
    let bacaCount = 0;
    let pinjamCount = 0;
    let belajarCount = 0;

    visits.forEach((v) => {
      const p = (v.purpose || '').toUpperCase();
      if (p.includes('BACA')) bacaCount += 1;
      else if (p.includes('PINJAM')) pinjamCount += 1;
      else belajarCount += 1;
    });

    const favorite =
      bacaCount >= pinjamCount && bacaCount >= belajarCount
        ? 'Membaca Buku'
        : pinjamCount >= belajarCount
        ? 'Peminjaman Buku'
        : 'Pembelajaran Kelas';

    const lastVisit = visits[0]?.created_at ? formatDateIndo(visits[0].created_at) : 'Belum Ada';

    return { total, bacaCount, pinjamCount, belajarCount, favorite, lastVisit };
  }, [visits]);

  return (
    <div className="min-h-screen flex flex-col justify-between bg-[var(--bg)] text-[var(--text)]">
      <div>
        <Navbar user={user} />

        <main className="page">
          <PageHeader
            badge="Log Kehadiran & Sesi Perpustakaan Siswa"
            category="presensi"
            metaBadges={
              user
                ? [
                    {
                      label: `${user.nama} · ${user.kelas_atau_jabatan || 'Siswa Spenspra'}`,
                      tone: 'info',
                    },
                    {
                      label: activeSessionToday ? 'Sesi Hari Ini Aktif' : 'Anggota Terverifikasi',
                      tone: activeSessionToday ? 'success' : 'primary',
                    },
                  ]
                : []
            }
            title="Riwayat Kunjungan Perpustakaan"
            keyword="Kunjungan"
            subtitle="Catatan riwayat kedatangan, aktivitas membaca, dan sesi belajar Anda di Perpustakaan SMPN 1 Prambon yang tercatat otomatis via barcode kartu pelajar."
            actions={
              <Button
                variant="secondary"
                size="sm"
                href="/absensi"
                startIcon={<CalendarCheck size={16} weight="duotone" />}
              >
                Tabel Absensi
              </Button>
            }
          />

          <section
            ref={statsReveal.ref}
            className={`stats-grid reveal ${statsReveal.visible ? 'is-visible' : ''}`}
          >
            <StatCard
              label="Total Kunjungan"
              value={stats.total}
              hint="Tercatat di sistem"
              category="presensi"
              loading={loading}
              icon={<CalendarCheck size={24} weight="duotone" />}
            />
            <StatCard
              label="Sesi Membaca"
              value={stats.bacaCount}
              hint="Membaca di ruang baca"
              category="perpus"
              loading={loading}
              icon={<BookOpenText size={24} weight="duotone" />}
            />
            <StatCard
              label="Peminjaman Buku"
              value={stats.pinjamCount}
              hint="Sirkulasi pinjam & kembali"
              category="siswa"
              loading={loading}
              icon={<BookBookmark size={24} weight="duotone" />}
            />
            <StatCard
              label="Pembelajaran Kelas"
              value={stats.belajarCount}
              hint="Kegiatan belajar bersama"
              category="akademik"
              loading={loading}
              icon={<ChalkboardTeacher size={24} weight="duotone" />}
            />
          </section>

          <div
            ref={detailReveal.ref}
            className={`space-y-6 reveal reveal-d1 ${detailReveal.visible ? 'is-visible' : ''}`}
          >
            <Panel
              title="Ringkasan Status Kunjungan"
              subtitle="Informasi kunjungan terakhir, aktivitas favorit, dan status presensi hari ini."
              icon={<UserCircle size={20} weight="duotone" />}
            >
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Tile category="presensi" className="space-y-1">
                  <span className="hint m-0 uppercase tracking-wider font-semibold">
                    Terakhir Berkunjung
                  </span>
                  <p className="list-title m-0 truncate" title={stats.lastVisit}>
                    {stats.lastVisit}
                  </p>
                  <span className="list-meta m-0 block">Presensi otomatis</span>
                </Tile>

                <Tile category="akademik" className="space-y-1">
                  <span className="hint m-0 uppercase tracking-wider font-semibold">
                    Aktivitas Terbanyak
                  </span>
                  <p className="list-title m-0 truncate">{stats.favorite}</p>
                  <span className="list-meta m-0 block">
                    {stats.bacaCount}x Membaca · {stats.pinjamCount}x Pinjam
                  </span>
                </Tile>

                <Tile category={activeSessionToday ? 'perpus' : 'presensi'} className="space-y-1">
                  <span className="hint m-0 uppercase tracking-wider font-semibold">
                    Status Hari Ini
                  </span>
                  <p className="list-title m-0">
                    {activeSessionToday ? `Hadir pk ${activeSessionToday.time}` : 'Belum Presensi Hari Ini'}
                  </p>
                  <span className="list-meta m-0 block">
                    {activeSessionToday ? 'Presensi terekam' : 'Scan kartu saat tiba di perpus'}
                  </span>
                </Tile>
              </div>
            </Panel>

            <Panel
              title="Daftar Sesi Kehadiran"
              subtitle={`Menampilkan ${filteredVisits.length} sesi kunjungan perpustakaan`}
              icon={<ClockCounterClockwise size={20} weight="duotone" />}
              action={
                <div className="toolbar">
                  <div className="relative">
                    <MagnifyingGlass
                      size={16}
                      weight="duotone"
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none"
                    />
                    <input
                      type="text"
                      aria-label="Cari tanggal atau catatan kunjungan"
                      placeholder="Cari tanggal / catatan..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      className="input pl-9"
                    />
                  </div>
                </div>
              }
            >
              <div className="tabs" role="tablist">
                {[
                  { id: 'ALL', label: 'Semua' },
                  { id: 'MEMBACA', label: 'Membaca' },
                  { id: 'PEMINJAMAN', label: 'Peminjaman' },
                  { id: 'PEMBELAJARAN', label: 'Belajar' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={purposeFilter === tab.id}
                    onClick={() => setPurposeFilter(tab.id)}
                    className={`tab ${purposeFilter === tab.id ? 'is-active' : ''}`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {loading ? (
                <div className="kv-panel">
                  <div className="skeleton h-10 w-full" />
                  {[...Array(4)].map((_, i) => (
                    <div key={i} className="skeleton h-12 w-full" />
                  ))}
                </div>
              ) : filteredVisits.length === 0 ? (
                <Tile category="presensi" className="text-center py-10 space-y-4">
                  <div className="flex justify-center">
                    <span className="tile__icon">
                      <BookOpenText size={24} weight="duotone" />
                    </span>
                  </div>
                  <div className="space-y-1 max-w-md mx-auto">
                    <h3 className="list-title m-0">Belum Ada Riwayat Kunjungan</h3>
                    <p className="list-meta m-0">
                      Scan barcode kartu pelajar Anda saat berkunjung ke perpustakaan untuk mencatat kehadiran dan durasi membaca Anda secara otomatis.
                    </p>
                  </div>
                  <div className="flex justify-center">
                    <Button
                      variant="tone"
                      category="presensi"
                      href="/bibliografi"
                      endIcon={<ArrowRight size={14} weight="duotone" />}
                    >
                      Jelajahi Katalog Buku
                    </Button>
                  </div>
                </Tile>
              ) : (
                <div className="overflow-x-auto rounded-[var(--radius-card)] border border-[var(--border)]">
                  <table className="table">
                    <thead>
                      <tr>
                        <th scope="col">Tanggal &amp; Hari</th>
                        <th scope="col">Waktu Masuk</th>
                        <th scope="col">Keperluan Kunjungan</th>
                        <th scope="col">Metode Presensi</th>
                        <th scope="col">Catatan / Detail</th>
                        <th scope="col" className="text-center">Status Sesi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredVisits.map((item) => {
                        const purposeUpper = (item.purpose || '').toUpperCase();
                        const isMembaca = purposeUpper.includes('BACA');
                        const isPinjam = purposeUpper.includes('PINJAM');
                        const isBelajar = purposeUpper.includes('AJAR') || purposeUpper.includes('KELAS');

                        const purposeTone = isMembaca
                          ? 'success'
                          : isPinjam
                          ? 'info'
                          : isBelajar
                          ? 'primary'
                          : 'warning';

                        const PurposeIcon = isMembaca
                          ? BookOpenText
                          : isPinjam
                          ? BookBookmark
                          : isBelajar
                          ? ChalkboardTeacher
                          : Sparkle;

                        return (
                          <tr key={item.id}>
                            <td className="font-semibold whitespace-nowrap">
                              {formatDateIndo(item.created_at)}
                            </td>
                            <td className="text-[var(--text-muted)] whitespace-nowrap tabular-nums">
                              {formatTimeIndo(item.created_at)} WIB
                            </td>
                            <td className="whitespace-nowrap">
                              <Badge tone={purposeTone}>
                                <PurposeIcon size={14} weight="duotone" />
                                <span>{item.purpose || 'Membaca'}</span>
                              </Badge>
                            </td>
                            <td className="whitespace-nowrap">
                              <Badge category="presensi">
                                <QrCode size={14} weight="duotone" />
                                <span>Barcode Siswa</span>
                              </Badge>
                            </td>
                            <td className="text-[var(--text-muted)] max-w-xs truncate">
                              {item.notes || 'Kunjungan rutin siswa'}
                            </td>
                            <td className="text-center whitespace-nowrap">
                              <Badge category="perpus">
                                <CheckCircle size={14} weight="duotone" />
                                <span>Selesai (Hadir)</span>
                              </Badge>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>
          </div>
        </main>
      </div>

      <PerpusFooterMain />
    </div>
  );
}
