'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  ArrowClockwise,
  BookOpenText,
  Books,
  ChalkboardTeacher,
  DownloadSimple,
  Funnel,
  MagnifyingGlass,
  NotePencil,
  Printer,
  QrCode,
  Smiley,
  Sparkle,
  Users,
  UsersThree,
} from '@phosphor-icons/react';
import Modal from '@/components/Modal';
import { Badge, Button, PageHeader, Panel, StatCard, Tile } from '@/components/ui';
import { useRevealOnScroll } from '@/components/MotionPrimitives';
import { attendanceApi } from '@/lib/features/library/api/attendanceApi';
import { loansApi } from '@/lib/features/library/api/loansApi';

function formatDateIndo(dateStr) {
  if (!dateStr) return '-';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('id-ID', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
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
      second: '2-digit',
    });
  } catch {
    return dateStr;
  }
}

function PurposeIcon({ type }) {
  if (type === 'TAMU') return <Users size={14} weight="duotone" aria-hidden="true" />;
  if (type === 'MEMBACA') return <BookOpenText size={14} weight="duotone" aria-hidden="true" />;
  if (type === 'PEMINJAM') return <Books size={14} weight="duotone" aria-hidden="true" />;
  return <ChalkboardTeacher size={14} weight="duotone" aria-hidden="true" />;
}

export default function VisitorTrackingPage() {
  const [attendances, setAttendances] = useState([]);
  const [loans, setLoans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState('ALL');
  const [purposeFilter, setPurposeFilter] = useState('ALL');
  const [loanStatusFilter, setLoanStatusFilter] = useState('ALL');
  const [selectedDate, setSelectedDate] = useState(() => {
    const today = new Date();
    return today.toISOString().split('T')[0];
  });
  const [selectedVisitor, setSelectedVisitor] = useState(null);

  const statsReveal = useRevealOnScroll(0.05);
  const tableReveal = useRevealOnScroll(0.05);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [attRes, loanRes] = await Promise.allSettled([
        attendanceApi.getAttendances('', selectedDate),
        loansApi.getLoans(),
      ]);

      const backendAtt =
        attRes.status === 'fulfilled' && Array.isArray(attRes.value) ? attRes.value : [];
      const loanList =
        loanRes.status === 'fulfilled' && Array.isArray(loanRes.value) ? loanRes.value : [];
      setLoans(loanList);

      let localLogs = [];
      try {
        const stored = localStorage.getItem('lib_attendance_logs');
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) {
            localLogs = parsed;
          }
        }
      } catch (e) {
        console.warn('Could not read local attendance logs:', e);
      }

      const formattedLocal = localLogs
        .filter((l) => {
          if (!selectedDate) return true;
          if (l.timestamp) {
            return l.timestamp.startsWith(selectedDate);
          }
          return true;
        })
        .map((l) => ({
          id: l.id || `local-${Math.random()}`,
          member_id: l.studentId || null,
          visitor_name: l.name || 'Pengunjung Layanan Mandiri',
          visitor_type:
            l.visitorType ||
            (l.purpose === 'TAMU' || l.className === 'Tamu Umum' ? 'GUEST' : 'MEMBER'),
          method: l.method || (l.purpose === 'TAMU' ? 'MANUAL' : 'BARCODE_SCAN'),
          purpose: l.purpose || 'PEMBELAJARAN',
          confidence_score: 95.5,
          photo_url: l.photo || null,
          visited_at: l.timestamp || new Date().toISOString(),
          identity_number: l.studentId || '',
          class_name: l.className || 'Siswa',
          is_local_sync: true,
        }));

      const map = new Map();
      backendAtt.forEach((item) => {
        map.set(item.id, item);
      });
      formattedLocal.forEach((item) => {
        if (!map.has(item.id)) {
          const exists = Array.from(map.values()).some(
            (b) =>
              b.visitor_name?.toLowerCase() === item.visitor_name?.toLowerCase() &&
              b.visited_at?.slice(0, 10) === item.visited_at?.slice(0, 10)
          );
          if (!exists) {
            map.set(item.id, item);
          }
        }
      });

      const combined = Array.from(map.values());
      combined.sort((a, b) => new Date(b.visited_at) - new Date(a.visited_at));
      setAttendances(combined);
    } catch (err) {
      console.error('Failed to load tracking data:', err);
    } finally {
      setLoading(false);
    }
  }, [selectedDate]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const enrichedVisitors = useMemo(() => {
    return attendances.map((att) => {
      const matchingLoans = loans.filter((loan) => {
        const matchId =
          (att.member_id && loan.member_id === att.member_id) ||
          (att.identity_number && loan.member_nisn === att.identity_number) ||
          (att.visitor_name &&
            loan.member_name &&
            att.visitor_name.toLowerCase().trim() === loan.member_name.toLowerCase().trim());

        if (!matchId) return false;

        if (selectedDate && loan.borrow_date) {
          return loan.borrow_date.startsWith(selectedDate) || loan.status === 'BORROWED';
        }
        return loan.status === 'BORROWED';
      });

      const isBorrowingBook =
        matchingLoans.length > 0 ||
        att.purpose === 'PINJAM' ||
        att.purpose === 'PINJAM_KEMBALI' ||
        att.purpose === 'PEMINJAM';

      let purposeType = 'PEMBELAJARAN';
      let purposeLabel = 'Belajar di Kelas';
      let purposeTone = 'success';

      const pUpper = (att.purpose || '').toUpperCase();
      if (pUpper === 'TAMU' || att.visitor_type === 'GUEST') {
        purposeType = 'TAMU';
        purposeLabel = 'Tamu / Pengunjung';
        purposeTone = 'info';
      } else if (pUpper === 'MEMBACA' || pUpper === 'BACA') {
        purposeType = 'MEMBACA';
        purposeLabel = 'Membaca di Tempat';
        purposeTone = 'warning';
      } else if (pUpper.includes('PINJAM') || isBorrowingBook) {
        purposeType = 'PEMINJAM';
        purposeLabel = 'Meminjam / Sirkulasi';
        purposeTone = 'primary';
      }

      return {
        ...att,
        matchingLoans,
        isBorrowingBook,
        purposeType,
        purposeLabel,
        purposeTone,
      };
    });
  }, [attendances, loans, selectedDate]);

  const filteredVisitors = useMemo(() => {
    return enrichedVisitors.filter((v) => {
      const q = search.toLowerCase().trim();
      const matchesSearch =
        !q ||
        v.visitor_name?.toLowerCase().includes(q) ||
        v.identity_number?.toLowerCase().includes(q) ||
        v.class_name?.toLowerCase().includes(q) ||
        v.purposeLabel?.toLowerCase().includes(q) ||
        v.matchingLoans?.some((l) => l.book_title?.toLowerCase().includes(q));

      if (!matchesSearch) return false;

      if (activeTab === 'NON_BORROWER' && v.isBorrowingBook) return false;
      if (activeTab === 'BORROWER' && !v.isBorrowingBook) return false;
      if (activeTab === 'PEMBELAJARAN' && v.purposeType !== 'PEMBELAJARAN') return false;
      if (activeTab === 'MEMBACA' && v.purposeType !== 'MEMBACA') return false;
      if (activeTab === 'TAMU' && v.purposeType !== 'TAMU') return false;

      if (purposeFilter !== 'ALL' && v.purposeType !== purposeFilter) return false;

      if (loanStatusFilter === 'BORROWING' && !v.isBorrowingBook) return false;
      if (loanStatusFilter === 'NOT_BORROWING' && v.isBorrowingBook) return false;

      return true;
    });
  }, [enrichedVisitors, search, activeTab, purposeFilter, loanStatusFilter]);

  const stats = useMemo(() => {
    const total = enrichedVisitors.length;
    const borrowers = enrichedVisitors.filter((v) => v.isBorrowingBook).length;
    const nonBorrowers = total - borrowers;
    const learning = enrichedVisitors.filter((v) => v.purposeType === 'PEMBELAJARAN').length;
    const reading = enrichedVisitors.filter((v) => v.purposeType === 'MEMBACA').length;
    const guests = enrichedVisitors.filter((v) => v.purposeType === 'TAMU').length;

    return { total, borrowers, nonBorrowers, learning, reading, guests };
  }, [enrichedVisitors]);

  const handleExportPDF = () => {
    window.print();
  };

  const handleExportCSV = () => {
    if (filteredVisitors.length === 0) {
      alert('Tidak ada data pengunjung untuk diexport.');
      return;
    }

    const headers = [
      'No',
      'Nama Pengunjung',
      'Tipe',
      'NISN / ID',
      'Waktu Hadir',
      'Keperluan',
      'Status Peminjaman',
      'Buku Yang Dipinjam',
      'Metode Presensi',
    ];

    const rows = filteredVisitors.map((v, i) => [
      i + 1,
      `"${(v.visitor_name || '').replace(/"/g, '""')}"`,
      v.visitor_type || 'MEMBER',
      `"${v.identity_number || '-'}"`,
      `"${v.visited_at ? new Date(v.visited_at).toLocaleString('id-ID') : '-'}"`,
      `"${v.purposeLabel}"`,
      v.isBorrowingBook ? 'Meminjam Buku' : 'Hanya Berkunjung (Non-Peminjam)',
      `"${(v.matchingLoans || []).map((l) => l.book_title).join(', ') || '-'}"`,
      v.method || 'FACE_RECOGNITION',
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,\uFEFF' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `tracking_pengunjung_${selectedDate || 'semua'}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const resetAllFilters = () => {
    setSearch('');
    setActiveTab('ALL');
    setPurposeFilter('ALL');
    setLoanStatusFilter('ALL');
    const today = new Date().toISOString().split('T')[0];
    setSelectedDate(today);
  };

  return (
    <div className="page space-y-6">
      <PageHeader
        category="visitors"
        badge="Tracking Pengunjung"
        title="Tracking Pengunjung Perpustakaan"
        keyword="Pengunjung"
        subtitle="Pantau kehadiran pengunjung, pisahkan non-peminjam dan peminjam buku, serta lacak keperluannya."
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={loadData}
              loading={loading}
              startIcon={<ArrowClockwise size={16} weight="duotone" aria-hidden="true" />}
            >
              Refresh
            </Button>
            <Button
              variant="tone"
              category="perpus"
              size="sm"
              onClick={handleExportCSV}
              startIcon={<DownloadSimple size={16} weight="duotone" aria-hidden="true" />}
            >
              Export Excel
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleExportPDF}
              startIcon={<Printer size={16} weight="duotone" aria-hidden="true" />}
            >
              Cetak / PDF
            </Button>
          </>
        }
      />

      <section
        ref={statsReveal.ref}
        className={`stats-grid reveal ${statsReveal.visible ? 'is-visible' : ''}`}
        aria-label="Ringkasan kunjungan"
      >
        <StatCard
          label="Total Pengunjung"
          value={stats.total}
          category="visitors"
          loading={loading}
          hint={`Hadir pada ${selectedDate || 'tanggal terpilih'}`}
          icon={<UsersThree size={24} weight="duotone" aria-hidden="true" />}
        />
        <StatCard
          label="Non-Peminjam"
          value={stats.nonBorrowers}
          category="perpus"
          loading={loading}
          hint={`Belajar (${stats.learning}) • Membaca (${stats.reading})`}
          icon={<Sparkle size={24} weight="duotone" aria-hidden="true" />}
        />
        <StatCard
          label="Meminjam Buku"
          value={stats.borrowers}
          category="akademik"
          loading={loading}
          hint="Ada transaksi peminjaman"
          icon={<Books size={24} weight="duotone" aria-hidden="true" />}
        />
        <StatCard
          label="Tamu Umum"
          value={stats.guests}
          category="siswa"
          loading={loading}
          hint="Wali murid, alumni, tamu dinas"
          icon={<Users size={24} weight="duotone" aria-hidden="true" />}
        />
      </section>

      <Panel
        title="Kategori & Filter Pengunjung"
        subtitle="Pilih tab kategori atau saring berdasarkan tanggal, keperluan, dan status pinjam."
        icon={<Funnel size={20} weight="duotone" aria-hidden="true" />}
      >
        <div className="space-y-4">
          <div className="tabs overflow-x-auto" role="tablist" aria-label="Kategori pengunjung">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'ALL'}
              onClick={() => setActiveTab('ALL')}
              className={`tab ${activeTab === 'ALL' ? 'is-active' : ''}`}
            >
              <span>Semua ({stats.total})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'NON_BORROWER'}
              onClick={() => setActiveTab('NON_BORROWER')}
              className={`tab ${activeTab === 'NON_BORROWER' ? 'is-active' : ''}`}
            >
              <Sparkle size={16} weight="duotone" aria-hidden="true" />
              <span>Non-Peminjam ({stats.nonBorrowers})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'BORROWER'}
              onClick={() => setActiveTab('BORROWER')}
              className={`tab ${activeTab === 'BORROWER' ? 'is-active' : ''}`}
            >
              <Books size={16} weight="duotone" aria-hidden="true" />
              <span>Meminjam Buku ({stats.borrowers})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'PEMBELAJARAN'}
              onClick={() => setActiveTab('PEMBELAJARAN')}
              className={`tab ${activeTab === 'PEMBELAJARAN' ? 'is-active' : ''}`}
            >
              <ChalkboardTeacher size={16} weight="duotone" aria-hidden="true" />
              <span>Belajar di Kelas ({stats.learning})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'MEMBACA'}
              onClick={() => setActiveTab('MEMBACA')}
              className={`tab ${activeTab === 'MEMBACA' ? 'is-active' : ''}`}
            >
              <BookOpenText size={16} weight="duotone" aria-hidden="true" />
              <span>Membaca di Tempat ({stats.reading})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'TAMU'}
              onClick={() => setActiveTab('TAMU')}
              className={`tab ${activeTab === 'TAMU' ? 'is-active' : ''}`}
            >
              <Users size={16} weight="duotone" aria-hidden="true" />
              <span>Tamu Umum ({stats.guests})</span>
            </button>
          </div>

          <div className="kv-panel">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-5 field">
                <label htmlFor="visitors-search" className="label">
                  Pencarian pengunjung
                </label>
                <input
                  id="visitors-search"
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nama siswa/guru, NISN, kelas, atau judul buku..."
                  className="input"
                />
              </div>

              <div className="md:col-span-3 field">
                <label htmlFor="visitors-date" className="label">
                  Tanggal presensi
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="visitors-date"
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    className="input flex-1"
                  />
                  {selectedDate && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        const today = new Date().toISOString().split('T')[0];
                        setSelectedDate(today);
                      }}
                    >
                      Hari Ini
                    </Button>
                  )}
                </div>
              </div>

              <div className="md:col-span-2 field">
                <label htmlFor="visitors-purpose" className="label">
                  Keperluan
                </label>
                <select
                  id="visitors-purpose"
                  value={purposeFilter}
                  onChange={(e) => setPurposeFilter(e.target.value)}
                  className="select"
                >
                  <option value="ALL">Semua Keperluan</option>
                  <option value="PEMBELAJARAN">Belajar di Kelas</option>
                  <option value="MEMBACA">Membaca di Tempat</option>
                  <option value="PEMINJAM">Meminjam Buku</option>
                  <option value="TAMU">Tamu / Pengunjung</option>
                </select>
              </div>

              <div className="md:col-span-2 field">
                <label htmlFor="visitors-loan-status" className="label">
                  Status pinjam
                </label>
                <select
                  id="visitors-loan-status"
                  value={loanStatusFilter}
                  onChange={(e) => setLoanStatusFilter(e.target.value)}
                  className="select"
                >
                  <option value="ALL">Semua Status</option>
                  <option value="NOT_BORROWING">Non-Peminjam</option>
                  <option value="BORROWING">Meminjam Buku</option>
                </select>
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
          title="Daftar Kehadiran Pengunjung"
          subtitle="Rincian pengunjung, keperluan kunjungan, status peminjaman, dan metode presensi."
          icon={<UsersThree size={20} weight="duotone" aria-hidden="true" />}
          badges={
            <>
              <Badge category="perpus">Non-Peminjam: {stats.nonBorrowers}</Badge>
              <Badge category="akademik">Peminjam: {stats.borrowers}</Badge>
            </>
          }
        >
          {loading ? (
            <div className="kv-panel">
              <div className="skeleton h-10 w-full" />
              {[...Array(5)].map((_, i) => (
                <div key={i} className="skeleton h-12 w-full" />
              ))}
            </div>
          ) : filteredVisitors.length === 0 ? (
            <Tile category="visitors" className="text-center space-y-4 py-10">
              <div className="flex justify-center">
                <span className="tile__icon" aria-hidden="true">
                  <MagnifyingGlass size={24} weight="duotone" />
                </span>
              </div>
              <div className="space-y-1 max-w-md mx-auto">
                <h3 className="list-title m-0">Tidak ada data pengunjung ditemukan</h3>
                <p className="list-meta m-0">
                  Belum ada presensi yang sesuai dengan filter atau tanggal yang dipilih. Ubah
                  tanggal atau bersihkan pencarian.
                </p>
              </div>
              <div className="flex justify-center">
                <Button variant="tone" category="visitors" onClick={resetAllFilters}>
                  Reset Filter
                </Button>
              </div>
            </Tile>
          ) : (
            <div className="space-y-4">
              <div className="overflow-x-auto rounded-[var(--radius-card)] border border-[var(--border)]">
                <table className="table">
                  <thead>
                    <tr>
                      <th scope="col">Pengunjung</th>
                      <th scope="col">Identitas / Kelas</th>
                      <th scope="col">Waktu Presensi</th>
                      <th scope="col">Keperluan Kunjungan</th>
                      <th scope="col">Status Peminjaman</th>
                      <th scope="col">Metode</th>
                      <th scope="col" className="text-center">Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredVisitors.map((v, idx) => {
                      const hasLoan = v.isBorrowingBook;
                      const loanCount = v.matchingLoans?.length || 0;

                      return (
                        <tr key={v.id || idx}>
                          <td>
                            <div className="flex items-center gap-3">
                              {v.photo_url ? (
                                <div className="w-10 h-10 rounded-[var(--radius-sm)] overflow-hidden border border-[var(--border)] bg-[var(--bg)] shrink-0">
                                  <img
                                    src={v.photo_url}
                                    alt={v.visitor_name}
                                    className="w-full h-full object-cover"
                                  />
                                </div>
                              ) : (
                                <span className="shell-avatar" aria-hidden="true">
                                  {v.visitor_name ? v.visitor_name.charAt(0).toUpperCase() : 'P'}
                                </span>
                              )}
                              <div>
                                <p className="list-title m-0">
                                  {v.visitor_name || 'Tanpa Nama'}
                                </p>
                                <span className="hint">
                                  {v.visitor_type === 'GUEST' ? 'Tamu / Umum' : 'Anggota Perpus'}
                                </span>
                              </div>
                            </div>
                          </td>
                          <td>
                            <div className="list-title">
                              {v.class_name ||
                                (v.visitor_type === 'GUEST' ? 'Tamu Umum' : 'Siswa')}
                            </div>
                            <div className="hint tabular-nums">
                              {v.identity_number || v.member_code || '-'}
                            </div>
                          </td>
                          <td className="whitespace-nowrap">
                            <div className="font-semibold tabular-nums">
                              {formatTimeIndo(v.visited_at)} WIB
                            </div>
                            <div className="hint">{formatDateIndo(v.visited_at)}</div>
                          </td>
                          <td>
                            <Badge tone={v.purposeTone}>
                              <PurposeIcon type={v.purposeType} />
                              <span>{v.purposeLabel}</span>
                            </Badge>
                          </td>
                          <td className="max-w-xs">
                            {hasLoan ? (
                              <div className="space-y-1">
                                <Badge tone="primary">
                                  <Books size={14} weight="duotone" aria-hidden="true" />
                                  <span>
                                    Meminjam Buku{loanCount > 0 ? ` (${loanCount})` : ''}
                                  </span>
                                </Badge>
                                {v.matchingLoans && v.matchingLoans.length > 0 ? (
                                  <div
                                    className="hint line-clamp-1"
                                    title={v.matchingLoans.map((l) => l.book_title).join(', ')}
                                  >
                                    {v.matchingLoans.map((l) => l.book_title).join(', ')}
                                  </div>
                                ) : (
                                  <p className="hint m-0">Transaksi peminjaman mandiri</p>
                                )}
                              </div>
                            ) : (
                              <Badge tone="success">
                                <Sparkle size={14} weight="duotone" aria-hidden="true" />
                                <span>Hanya Berkunjung</span>
                              </Badge>
                            )}
                          </td>
                          <td>
                            {v.method === 'FACE_RECOGNITION' ? (
                              <Badge tone="primary">
                                <Smiley size={14} weight="duotone" aria-hidden="true" />
                                <span>Wajah</span>
                              </Badge>
                            ) : v.method === 'BARCODE_SCAN' ? (
                              <Badge tone="info">
                                <QrCode size={14} weight="duotone" aria-hidden="true" />
                                <span>Scan Kartu</span>
                              </Badge>
                            ) : v.method === 'MANUAL' ? (
                              <Badge tone="warning">
                                <NotePencil size={14} weight="duotone" aria-hidden="true" />
                                <span>Manual</span>
                              </Badge>
                            ) : (
                              <Badge tone="info">Otomatis</Badge>
                            )}
                          </td>
                          <td className="text-center">
                            <Button
                              variant="tone"
                              category="siswa"
                              size="sm"
                              onClick={() => setSelectedVisitor(v)}
                            >
                              Detail
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="kv-panel sm:flex-row sm:items-center sm:justify-between">
                <span className="list-meta">
                  Menampilkan <strong>{filteredVisitors.length}</strong> dari{' '}
                  <strong>{enrichedVisitors.length}</strong> total pengunjung
                </span>
                <div className="actions">
                  <Badge tone="success">Non-Peminjam: {stats.nonBorrowers}</Badge>
                  <Badge tone="primary">Peminjam Buku: {stats.borrowers}</Badge>
                </div>
              </div>
            </div>
          )}
        </Panel>
      </div>

      <Modal
        isOpen={Boolean(selectedVisitor)}
        onClose={() => setSelectedVisitor(null)}
        title={selectedVisitor?.visitor_name || 'Detail Pengunjung'}
        subtitle={
          selectedVisitor
            ? `ID: ${selectedVisitor.identity_number || selectedVisitor.member_code || '-'}`
            : ''
        }
        footerActions={
          <div className="w-full flex items-center justify-between gap-3">
            <span className="hint">Sesi aktif batas 1 hari (reset harian)</span>
            <Button variant="primary" size="sm" onClick={() => setSelectedVisitor(null)}>
              Tutup
            </Button>
          </div>
        }
      >
        {selectedVisitor && (
          <div className="space-y-4">
            <Tile category="siswa" className="flex items-center gap-4">
              {selectedVisitor.photo_url ? (
                <div className="w-16 h-16 rounded-[var(--radius-md)] overflow-hidden border border-[var(--border)] bg-[var(--surface)] shrink-0">
                  <img
                    src={selectedVisitor.photo_url}
                    alt={selectedVisitor.visitor_name}
                    className="w-full h-full object-cover"
                  />
                </div>
              ) : (
                <span className="tile__icon" aria-hidden="true">
                  <Users size={24} weight="duotone" />
                </span>
              )}
              <div className="min-w-0 space-y-1">
                <Badge tone={selectedVisitor.visitor_type === 'GUEST' ? 'warning' : 'info'}>
                  {selectedVisitor.visitor_type === 'GUEST'
                    ? 'Tamu / Umum'
                    : 'Siswa / Guru Terdaftar'}
                </Badge>
                <p className="list-title m-0">{selectedVisitor.visitor_name}</p>
                <p className="hint m-0 tabular-nums">
                  {selectedVisitor.class_name || 'Civitas'} • ID:{' '}
                  {selectedVisitor.identity_number || selectedVisitor.member_code || '-'}
                </p>
              </div>
            </Tile>

            <div className="kv-panel">
              <div className="kv-row">
                <span className="text-[var(--text-muted)]">Keperluan Kunjungan</span>
                <Badge tone={selectedVisitor.purposeTone}>
                  <PurposeIcon type={selectedVisitor.purposeType} />
                  <span>{selectedVisitor.purposeLabel}</span>
                </Badge>
              </div>
              <div className="kv-row">
                <span className="text-[var(--text-muted)]">Status Peminjaman</span>
                <Badge tone={selectedVisitor.isBorrowingBook ? 'primary' : 'success'}>
                  {selectedVisitor.isBorrowingBook
                    ? 'Meminjam Buku'
                    : 'Hanya Berkunjung (Non-Peminjam)'}
                </Badge>
              </div>
              <div className="kv-row">
                <span className="text-[var(--text-muted)]">Waktu Presensi</span>
                <strong className="text-right tabular-nums">
                  {formatTimeIndo(selectedVisitor.visited_at)} WIB •{' '}
                  {formatDateIndo(selectedVisitor.visited_at)}
                </strong>
              </div>
              <div className="kv-row">
                <span className="text-[var(--text-muted)]">Metode Presensi</span>
                <strong>
                  {selectedVisitor.method === 'FACE_RECOGNITION'
                    ? 'Face Recognition'
                    : selectedVisitor.method === 'BARCODE_SCAN'
                      ? 'Barcode Scan'
                      : 'Manual'}
                </strong>
              </div>
            </div>

            {selectedVisitor.isBorrowingBook ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="list-title m-0">Koleksi Buku Yang Dipinjam</h4>
                  <Badge tone="primary">
                    {selectedVisitor.matchingLoans?.length || 0} buku
                  </Badge>
                </div>
                {selectedVisitor.matchingLoans && selectedVisitor.matchingLoans.length > 0 ? (
                  <div className="space-y-2 max-h-44 overflow-y-auto">
                    {selectedVisitor.matchingLoans.map((l, i) => (
                      <Tile
                        key={l.id || i}
                        category="akademik"
                        className="flex items-center justify-between gap-3 py-3"
                      >
                        <div className="min-w-0">
                          <p className="list-title m-0 truncate">{l.book_title}</p>
                          <p className="hint m-0 tabular-nums">
                            Barcode: {l.code || l.barcode || '-'} • Jatuh Tempo:{' '}
                            {formatDateIndo(l.due_date)}
                          </p>
                        </div>
                        <Badge tone={l.status === 'BORROWED' ? 'warning' : 'success'}>
                          {l.status === 'BORROWED' ? 'Dipinjam' : 'Kembali'}
                        </Badge>
                      </Tile>
                    ))}
                  </div>
                ) : (
                  <div className="kv-panel">
                    <p className="list-meta m-0">
                      Siswa memilih keperluan meminjam buku melalui layanan mandiri.
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <Tile category="perpus" className="flex items-start gap-3">
                <span className="tile__icon" aria-hidden="true">
                  <BookOpenText size={20} weight="duotone" />
                </span>
                <div>
                  <p className="list-title m-0">Pengunjung Tidak Meminjam Buku</p>
                  <p className="list-meta m-0">
                    Pengunjung hadir untuk keperluan {selectedVisitor.purposeLabel.toLowerCase()}{' '}
                    tanpa meminjam koleksi buku ke luar perpustakaan.
                  </p>
                </div>
              </Tile>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
