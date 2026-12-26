'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  ArrowClockwise,
  BookBookmark,
  BookOpenText,
  CaretLeft,
  CaretRight,
  ChalkboardTeacher,
  ClockCounterClockwise,
  Funnel,
  NotePencil,
  QrCode,
  Smiley,
  UserCheck,
  Users,
  UsersThree,
} from '@phosphor-icons/react';
import { Badge, Button, PageHeader, Panel, StatCard, Tile } from '@/components/ui';
import { useRevealOnScroll } from '@/components/MotionPrimitives';
import { attendanceApi } from '@/lib/features/library/api/attendanceApi';

function getPurposeMeta(purpose) {
  const p = (purpose || 'MEMBACA').toUpperCase();
  if (p.includes('PINJAM') || p.includes('KEMBALI')) {
    return {
      label: 'Meminjam / Kembali',
      tone: 'info',
      Icon: BookBookmark,
    };
  }
  if (p.includes('BELAJAR') || p.includes('PEMBELAJARAN')) {
    return {
      label: 'Belajar Bersama',
      tone: 'primary',
      Icon: ChalkboardTeacher,
    };
  }
  if (p.includes('TAMU') || p.includes('UMUM')) {
    return {
      label: 'Tamu / Umum',
      tone: 'warning',
      Icon: Users,
    };
  }
  return {
    label: 'Membaca Buku',
    tone: 'success',
    Icon: BookOpenText,
  };
}

function formatDateTime(dateStr) {
  if (!dateStr) return '-';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return String(dateStr);
    const datePart = d.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
    const timePart = d.toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
    });
    return `${datePart} • ${timePart} WIB`;
  } catch {
    return String(dateStr);
  }
}

export default function PustakawanAbsensiPage() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedPurpose, setSelectedPurpose] = useState('ALL');
  const [selectedDate, setSelectedDate] = useState(() => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  });

  const [stats, setStats] = useState({
    today_visitors: 0,
    member_visitors: 0,
    guest_visitors: 0,
    total_visits: 0,
  });

  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 15;

  const statsReveal = useRevealOnScroll(0.05);
  const tableReveal = useRevealOnScroll(0.05);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [attRes, statsRes] = await Promise.allSettled([
        attendanceApi.getAttendances(search, selectedDate),
        attendanceApi.getAttendanceStats(),
      ]);

      const logList =
        attRes.status === 'fulfilled' && Array.isArray(attRes.value) ? [...attRes.value] : [];

      logList.sort((a, b) => {
        const timeA = new Date(a.visited_at || a.created_at || a.timestamp || 0).getTime();
        const timeB = new Date(b.visited_at || b.created_at || b.timestamp || 0).getTime();
        return timeB - timeA;
      });

      setLogs(logList);

      if (statsRes.status === 'fulfilled' && statsRes.value) {
        setStats(statsRes.value);
      }
    } catch (err) {
      console.warn('Gagal memuat log pengunjung:', err);
    } finally {
      setLoading(false);
    }
  }, [search, selectedDate]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredLogs = useMemo(() => {
    let result = logs;

    if (selectedPurpose !== 'ALL') {
      result = result.filter((l) => {
        const p = (l.purpose || '').toUpperCase();
        if (selectedPurpose === 'MEMBACA') return p === 'MEMBACA' || p.includes('BACA');
        if (selectedPurpose === 'PINJAM')
          return (
            p === 'PINJAM' ||
            p === 'PEMINJAMAN' ||
            p.includes('PINJAM') ||
            p.includes('KEMBALI')
          );
        if (selectedPurpose === 'BELAJAR')
          return (
            p === 'BELAJAR' ||
            p === 'BELAJAR_BERSAMA' ||
            p.includes('BELAJAR') ||
            p.includes('PEMBELAJARAN')
          );
        if (selectedPurpose === 'TAMU')
          return p === 'TAMU' || p.includes('TAMU') || p.includes('UMUM');
        return true;
      });
    }

    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter((l) => {
        const name = (l.visitor_name || l.name || l.full_name || '').toLowerCase();
        const idNum = (l.identity_number || l.studentId || l.nisn || l.nip || '').toLowerCase();
        const cls = (l.class_name || l.className || '').toLowerCase();
        return name.includes(q) || idNum.includes(q) || cls.includes(q);
      });
    }

    return result;
  }, [logs, selectedPurpose, search]);

  const memberVisitorsCount = useMemo(
    () =>
      filteredLogs.filter((l) => (l.visitor_type || '').toUpperCase() !== 'GUEST').length,
    [filteredLogs]
  );

  const readingVisitorsCount = useMemo(
    () =>
      filteredLogs.filter(
        (l) =>
          (l.purpose || '').toUpperCase().includes('BACA') ||
          (l.purpose || '').toUpperCase() === 'MEMBACA'
      ).length,
    [filteredLogs]
  );

  const guestVisitorsCount = useMemo(
    () =>
      filteredLogs.filter(
        (l) =>
          (l.visitor_type || '').toUpperCase() === 'GUEST' ||
          (l.purpose || '').toUpperCase().includes('TAMU')
      ).length,
    [filteredLogs]
  );

  const totalItems = filteredLogs.length;
  const totalPages = Math.ceil(totalItems / pageSize) || 1;
  const paginatedLogs = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredLogs.slice(start, start + pageSize);
  }, [filteredLogs, currentPage, pageSize]);

  return (
    <div className="page space-y-6">
      <PageHeader
        category="absensi"
        badge="Sirkulasi Kunjungan"
        title="Riwayat Pengunjung Perpustakaan"
        keyword="Pengunjung"
        subtitle="Data kehadiran dan aktivitas kunjungan civitas SMP Negeri 1 Prambon di perpustakaan."
        metaBadges={
          stats.today_visitors > 0
            ? [{ label: `${stats.today_visitors} Hari Ini`, tone: 'warning' }]
            : []
        }
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={loadData}
            loading={loading}
            startIcon={<ArrowClockwise size={16} weight="duotone" aria-hidden="true" />}
          >
            Segarkan Data
          </Button>
        }
      />

      <section
        ref={statsReveal.ref}
        className={`stats-grid reveal ${statsReveal.visible ? 'is-visible' : ''}`}
        aria-label="Ringkasan pengunjung perpustakaan"
      >
        <StatCard
          label="Total Pengunjung"
          value={filteredLogs.length}
          category="absensi"
          loading={loading}
          hint="Sesuai filter tanggal & pencarian"
          icon={<UsersThree size={24} weight="duotone" aria-hidden="true" />}
        />
        <StatCard
          label="Siswa & Anggota"
          value={memberVisitorsCount}
          category="perpus"
          loading={loading}
          hint="Civitas terdaftar"
          icon={<UserCheck size={24} weight="duotone" aria-hidden="true" />}
        />
        <StatCard
          label="Keperluan Membaca"
          value={readingVisitorsCount}
          category="siswa"
          loading={loading}
          hint="Ruang baca & literasi"
          icon={<BookOpenText size={24} weight="duotone" aria-hidden="true" />}
        />
        <StatCard
          label="Tamu & Umum"
          value={guestVisitorsCount}
          category="akademik"
          loading={loading}
          hint="Kunjungan eksternal"
          icon={<Users size={24} weight="duotone" aria-hidden="true" />}
        />
      </section>

      <Panel
        title="Pencarian & Filter Kunjungan"
        subtitle="Cari nama, identitas, atau saring berdasarkan keperluan dan tanggal."
        icon={<Funnel size={20} weight="duotone" aria-hidden="true" />}
      >
        <div className="kv-panel">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-5 field">
              <label htmlFor="absensi-search" className="label">
                Kata kunci pengunjung
              </label>
              <input
                id="absensi-search"
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Cari nama pengunjung, NISN, NIP, atau kelas..."
                className="input"
              />
            </div>

            <div className="sm:col-span-4 field">
              <label htmlFor="absensi-purpose" className="label">
                Keperluan kunjungan
              </label>
              <select
                id="absensi-purpose"
                value={selectedPurpose}
                onChange={(e) => {
                  setSelectedPurpose(e.target.value);
                  setCurrentPage(1);
                }}
                className="select"
              >
                <option value="ALL">Semua Keperluan Kunjungan</option>
                <option value="MEMBACA">Membaca Buku di Perpustakaan</option>
                <option value="PINJAM">Meminjam / Mengembalikan Buku</option>
                <option value="BELAJAR">Belajar Bersama / Kelas</option>
                <option value="TAMU">Tamu / Kunjungan Umum</option>
              </select>
            </div>

            <div className="sm:col-span-3 field">
              <label htmlFor="absensi-date" className="label">
                Tanggal kunjungan
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="absensi-date"
                  type="date"
                  value={selectedDate}
                  onChange={(e) => {
                    setSelectedDate(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="input flex-1"
                />
                {selectedDate && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setSelectedDate('');
                      setCurrentPage(1);
                    }}
                    title="Tampilkan Semua Tanggal"
                  >
                    Reset
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      </Panel>

      <div
        ref={tableReveal.ref}
        className={`reveal reveal-d1 ${tableReveal.visible ? 'is-visible' : ''}`}
      >
        <Panel
          title="Log Kehadiran Pengunjung"
          subtitle="Daftar kunjungan tercatat melalui barcode kartu, pemindaian wajah, atau buku tamu."
          icon={<ClockCounterClockwise size={20} weight="duotone" aria-hidden="true" />}
          badges={<Badge category="absensi">{totalItems} catatan</Badge>}
        >
          {loading ? (
            <div className="kv-panel">
              <div className="skeleton h-10 w-full" />
              {[...Array(5)].map((_, i) => (
                <div key={i} className="skeleton h-12 w-full" />
              ))}
            </div>
          ) : paginatedLogs.length === 0 ? (
            <Tile category="absensi" className="text-center space-y-4 py-10">
              <div className="flex justify-center">
                <span className="tile__icon" aria-hidden="true">
                  <UsersThree size={24} weight="duotone" />
                </span>
              </div>
              <div className="space-y-1 max-w-md mx-auto">
                <h3 className="list-title m-0">Tidak ada kunjungan tercatat</h3>
                <p className="list-meta m-0">
                  {selectedDate
                    ? `Belum ada pengunjung yang terdata pada tanggal ${selectedDate}.`
                    : 'Belum ada data kunjungan yang sesuai dengan kata kunci pencarian.'}
                </p>
              </div>
              <div className="flex justify-center">
                <Button
                  variant="tone"
                  category="absensi"
                  onClick={() => {
                    setSearch('');
                    setSelectedPurpose('ALL');
                    setSelectedDate('');
                    setCurrentPage(1);
                  }}
                >
                  Tampilkan Semua Data
                </Button>
              </div>
            </Tile>
          ) : (
            <div className="space-y-4">
              <div className="overflow-x-auto rounded-[var(--radius-card)] border border-[var(--border)]">
                <table className="table">
                  <thead>
                    <tr>
                      <th scope="col" className="w-12 text-center">No</th>
                      <th scope="col">Nama Pengunjung</th>
                      <th scope="col">Identitas &amp; Kelas</th>
                      <th scope="col">Keperluan Kunjungan</th>
                      <th scope="col">Metode Presensi</th>
                      <th scope="col">Waktu Berkunjung</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedLogs.map((log, index) => {
                      const rawVisitorName =
                        log.visitor_name ||
                        log.name ||
                        log.full_name ||
                        'Pengunjung Perpustakaan';
                      const guestMatch =
                        log.visitor_type === 'GUEST'
                          ? rawVisitorName.match(/^(.*?)\s*\(([^)]+)\)$/)
                          : null;
                      const visitorName = guestMatch ? guestMatch[1].trim() : rawVisitorName;
                      const idNum =
                        log.identity_number || log.studentId || log.nisn || log.nip || '-';
                      const className =
                        log.class_name ||
                        log.className ||
                        (guestMatch
                          ? guestMatch[2].trim()
                          : log.visitor_type === 'GUEST'
                            ? 'Tamu Luar'
                            : 'Siswa');
                      const method = (log.method || 'SCAN').toUpperCase();
                      const rowNumber = (currentPage - 1) * pageSize + index + 1;
                      const purposeMeta = getPurposeMeta(log.purpose);
                      const PurposeIcon = purposeMeta.Icon;

                      return (
                        <tr key={log.id || index}>
                          <td className="text-center text-[var(--text-muted)] tabular-nums">
                            {rowNumber}
                          </td>
                          <td>
                            <div className="flex items-center gap-3">
                              <span className="shell-avatar" aria-hidden="true">
                                {visitorName.charAt(0).toUpperCase()}
                              </span>
                              <div>
                                <p className="list-title m-0">{visitorName}</p>
                                <span className="hint tabular-nums">
                                  {log.visitor_type === 'GUEST'
                                    ? `Jabatan: ${className}`
                                    : `ID: ${idNum}`}
                                </span>
                              </div>
                            </div>
                          </td>
                          <td>
                            <Badge tone="primary">{className}</Badge>
                          </td>
                          <td>
                            <Badge tone={purposeMeta.tone}>
                              <PurposeIcon size={14} weight="duotone" aria-hidden="true" />
                              <span>{purposeMeta.label}</span>
                            </Badge>
                          </td>
                          <td>
                            {method.includes('FACE') ? (
                              <Badge tone="primary">
                                <Smiley size={14} weight="duotone" aria-hidden="true" />
                                <span>Face Scan</span>
                              </Badge>
                            ) : method.includes('MANUAL') || log.visitor_type === 'GUEST' ? (
                              <Badge tone="warning">
                                <NotePencil size={14} weight="duotone" aria-hidden="true" />
                                <span>Buku Tamu</span>
                              </Badge>
                            ) : (
                              <Badge tone="info">
                                <QrCode size={14} weight="duotone" aria-hidden="true" />
                                <span>Barcode Card</span>
                              </Badge>
                            )}
                          </td>
                          <td className="text-[var(--text-muted)] whitespace-nowrap tabular-nums">
                            {formatDateTime(log.visited_at || log.created_at || log.timestamp)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {filteredLogs.length > pageSize && (
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
                  <span className="list-meta">
                    Menampilkan {paginatedLogs.length} dari {totalItems} kunjungan
                  </span>
                  <div className="pagination pt-0">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      disabled={currentPage === 1}
                      startIcon={<CaretLeft size={14} weight="duotone" aria-hidden="true" />}
                    >
                      Sebelumnya
                    </Button>
                    <Badge tone="warning">
                      {currentPage} / {totalPages}
                    </Badge>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      disabled={currentPage === totalPages}
                      endIcon={<CaretRight size={14} weight="duotone" aria-hidden="true" />}
                    >
                      Selanjutnya
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
