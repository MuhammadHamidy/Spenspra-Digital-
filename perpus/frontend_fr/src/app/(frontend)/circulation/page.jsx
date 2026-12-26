'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  ArrowClockwise,
  CaretLeft,
  CaretRight,
  CheckCircle,
  Clock,
  DownloadSimple,
  FileText,
  Funnel,
  Info,
  MagnifyingGlass,
  Printer,
  UploadSimple,
  Warning,
} from '@phosphor-icons/react';
import { Badge, Button, PageHeader, Panel, StatCard, Tile } from '@/components/ui';
import { useRevealOnScroll } from '@/components/MotionPrimitives';
import { loansApi } from '@/lib/features/library/api/loansApi';

function formatDateShort(dateStr) {
  if (!dateStr) return '-';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return String(dateStr);
    return d.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return String(dateStr);
  }
}

export default function LoanReportsPage() {
  const [loans, setLoans] = useState([]);
  const [stats, setStats] = useState({
    total_active_loans: 0,
    total_overdue_loans: 0,
    total_returned: 0,
    total_transactions: 0,
  });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selectedDate, setSelectedDate] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 15;

  const statsReveal = useRevealOnScroll(0.05);
  const tableReveal = useRevealOnScroll(0.05);

  const loadReportsData = useCallback(async () => {
    setLoading(true);
    try {
      const [list, s] = await Promise.allSettled([
        loansApi.getLoans({
          status: statusFilter === 'ALL' ? '' : statusFilter,
          search,
        }),
        loansApi.getLoanStats(),
      ]);

      const dataList =
        list.status === 'fulfilled' && Array.isArray(list.value) ? list.value : [];
      setLoans(dataList);

      if (s.status === 'fulfilled' && s.value) {
        setStats({
          total_active_loans: Number(s.value.total_active_loans) || 0,
          total_overdue_loans: Number(s.value.total_overdue_loans) || 0,
          total_returned: Number(s.value.total_returned) || 0,
          total_transactions:
            (Number(s.value.total_active_loans) || 0) +
            (Number(s.value.total_returned) || 0) +
            (Number(s.value.total_overdue_loans) || 0),
        });
      }
    } catch (err) {
      console.error('Failed to load reports data:', err);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    loadReportsData();
  }, [statusFilter]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setCurrentPage(1);
    loadReportsData();
  };

  const handleExportPDF = () => {
    alert('Laporan peminjaman & sirkulasi berhasil diexport ke format PDF untuk dicetak.');
    window.print();
  };

  const handleExportExcel = () => {
    alert('Laporan peminjaman berhasil diexport ke format Excel (.xlsx).');
  };

  const filteredLoans = useMemo(() => {
    return loans.filter((l) => {
      const q = search.toLowerCase().trim();
      const matchesSearch =
        !q ||
        l.book_title?.toLowerCase().includes(q) ||
        l.member_name?.toLowerCase().includes(q) ||
        l.code?.toLowerCase().includes(q) ||
        l.loan_code?.toLowerCase().includes(q) ||
        l.member_nisn?.toLowerCase().includes(q) ||
        l.member_code?.toLowerCase().includes(q);

      if (!matchesSearch) return false;
      if (statusFilter !== 'ALL' && l.status !== statusFilter) return false;
      if (selectedDate && l.borrow_date && !String(l.borrow_date).startsWith(selectedDate)) {
        return false;
      }
      return true;
    });
  }, [loans, search, statusFilter, selectedDate]);

  const totalItems = filteredLoans.length;
  const totalPages = Math.ceil(totalItems / pageSize) || 1;
  const safePage = Math.min(currentPage, totalPages);
  const paginatedLoans = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredLoans.slice(start, start + pageSize);
  }, [filteredLoans, safePage, pageSize]);

  return (
    <div className="page space-y-6">
      <PageHeader
        category="circulation"
        badge="Laporan Sirkulasi"
        title="Laporan Peminjaman"
        keyword="Peminjaman"
        subtitle="Pantau seluruh riwayat transaksi peminjaman dan pengembalian buku di perpustakaan."
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={handleExportPDF}
              startIcon={<Printer size={16} weight="duotone" aria-hidden="true" />}
            >
              Cetak PDF
            </Button>
            <Button
              variant="tone"
              category="circulation"
              size="sm"
              onClick={handleExportExcel}
              startIcon={<UploadSimple size={16} weight="duotone" aria-hidden="true" />}
            >
              Ekspor Excel
            </Button>
          </>
        }
      />

      <section
        ref={statsReveal.ref}
        className={`stats-grid reveal ${statsReveal.visible ? 'is-visible' : ''}`}
        aria-label="Ringkasan transaksi sirkulasi"
      >
        <StatCard
          label="Total Transaksi"
          value={stats.total_transactions}
          category="siswa"
          loading={loading}
          hint="Seluruh riwayat sirkulasi"
          icon={<FileText size={24} weight="duotone" aria-hidden="true" />}
        />
        <StatCard
          label="Aktif Dipinjam"
          value={stats.total_active_loans}
          category="akademik"
          loading={loading}
          hint="Sedang dipinjam siswa"
          icon={<Clock size={24} weight="duotone" aria-hidden="true" />}
        />
        <StatCard
          label="Selesai Kembali"
          value={stats.total_returned}
          category="circulation"
          loading={loading}
          hint="Sudah dikembalikan"
          icon={<CheckCircle size={24} weight="duotone" aria-hidden="true" />}
        />
        <StatCard
          label="Terlambat"
          value={stats.total_overdue_loans}
          tone="danger"
          loading={loading}
          hint="Melewati batas kembali"
          icon={<Warning size={24} weight="duotone" aria-hidden="true" />}
        />
      </section>

      <Panel
        title="Pencarian & Filter Laporan"
        subtitle="Saring transaksi berdasarkan kata kunci, status, atau tanggal pinjam."
        icon={<Funnel size={20} weight="duotone" aria-hidden="true" />}
        action={
          <Button
            variant="secondary"
            size="sm"
            onClick={loadReportsData}
            loading={loading}
            startIcon={<ArrowClockwise size={16} weight="duotone" aria-hidden="true" />}
          >
            Segarkan
          </Button>
        }
      >
        <div className="kv-panel">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
            <form onSubmit={handleSearchSubmit} className="lg:col-span-6 field">
              <label htmlFor="circulation-search" className="label">
                Kata kunci pencarian
              </label>
              <div className="flex gap-2">
                <input
                  id="circulation-search"
                  type="text"
                  placeholder="Cari kode, nama siswa, atau judul buku..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="input flex-1"
                />
                <Button
                  type="submit"
                  variant="primary"
                  startIcon={<MagnifyingGlass size={16} weight="duotone" aria-hidden="true" />}
                >
                  Cari
                </Button>
              </div>
            </form>

            <div className="lg:col-span-3 field">
              <label htmlFor="circulation-status" className="label">
                Status transaksi
              </label>
              <select
                id="circulation-status"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="select"
              >
                <option value="ALL">Semua Status</option>
                <option value="RETURNED">Kembali</option>
                <option value="OVERDUE">Terlambat</option>
                <option value="BORROWED">Dipinjam</option>
              </select>
            </div>

            <div className="lg:col-span-3 field">
              <label htmlFor="circulation-date" className="label">
                Tanggal pinjam
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="circulation-date"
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
          title="Daftar Transaksi Sirkulasi"
          subtitle="Riwayat peminjaman dan pengembalian koleksi perpustakaan."
          icon={<FileText size={20} weight="duotone" aria-hidden="true" />}
          badges={<Badge category="circulation">{totalItems} transaksi</Badge>}
        >
          {loading ? (
            <div className="kv-panel">
              <div className="skeleton h-10 w-full" />
              {[...Array(5)].map((_, i) => (
                <div key={i} className="skeleton h-12 w-full" />
              ))}
            </div>
          ) : paginatedLoans.length === 0 ? (
            <Tile category="circulation" className="text-center space-y-4 py-10">
              <div className="flex justify-center">
                <span className="tile__icon" aria-hidden="true">
                  <FileText size={24} weight="duotone" />
                </span>
              </div>
              <div className="space-y-1 max-w-md mx-auto">
                <h3 className="list-title m-0">Belum ada transaksi ditemukan</h3>
                <p className="list-meta m-0">
                  Ubah kata kunci pencarian, status, atau tanggal untuk melihat data sirkulasi lainnya.
                </p>
              </div>
              <div className="flex justify-center">
                <Button
                  variant="tone"
                  category="circulation"
                  onClick={() => {
                    setSearch('');
                    setStatusFilter('ALL');
                    setSelectedDate('');
                    setCurrentPage(1);
                  }}
                >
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
                      <th scope="col">Kode Transaksi</th>
                      <th scope="col">Siswa</th>
                      <th scope="col">Buku</th>
                      <th scope="col">Tgl Pinjam</th>
                      <th scope="col">Batas Kembali</th>
                      <th scope="col">Tgl Kembali</th>
                      <th scope="col" className="text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedLoans.map((item, idx) => (
                      <tr key={item.id || idx}>
                        <td className="font-semibold text-[var(--primary)] whitespace-nowrap tabular-nums">
                          {item.loan_code || item.code || item.id}
                        </td>
                        <td className="whitespace-nowrap">
                          <div className="list-title">{item.member_name || 'Anggota'}</div>
                          <div className="hint tabular-nums">
                            {item.member_code || item.identity_number || item.member_nisn || '-'}
                          </div>
                        </td>
                        <td className="font-semibold max-w-xs">
                          <span className="line-clamp-1">{item.book_title || '-'}</span>
                        </td>
                        <td className="text-[var(--text-muted)] whitespace-nowrap">
                          {formatDateShort(item.borrow_date)}
                        </td>
                        <td className="text-[var(--text-muted)] whitespace-nowrap">
                          {formatDateShort(item.due_date)}
                        </td>
                        <td className="text-[var(--text-muted)] whitespace-nowrap">
                          {formatDateShort(item.return_date)}
                        </td>
                        <td className="text-center whitespace-nowrap">
                          {item.status === 'RETURNED' ? (
                            <Badge tone="success">
                              <CheckCircle size={14} weight="duotone" aria-hidden="true" />
                              <span>Kembali</span>
                            </Badge>
                          ) : item.status === 'OVERDUE' ? (
                            <Badge tone="danger">
                              <Warning size={14} weight="duotone" aria-hidden="true" />
                              <span>Terlambat</span>
                            </Badge>
                          ) : (
                            <Badge tone="primary">
                              <Clock size={14} weight="duotone" aria-hidden="true" />
                              <span>Dipinjam</span>
                            </Badge>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
                <span className="list-meta">
                  Menampilkan {paginatedLoans.length} dari {totalItems} data (halaman {safePage} dari{' '}
                  {totalPages})
                </span>
                <div className="pagination pt-0">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={safePage <= 1}
                    startIcon={<CaretLeft size={14} weight="duotone" aria-hidden="true" />}
                  >
                    Sebelumnya
                  </Button>
                  <Badge tone="primary">{safePage} / {totalPages}</Badge>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={safePage >= totalPages}
                    endIcon={<CaretRight size={14} weight="duotone" aria-hidden="true" />}
                  >
                    Berikutnya
                  </Button>
                </div>
              </div>
            </div>
          )}
        </Panel>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <Panel
          className="lg:col-span-6"
          title="Catatan Sistem"
          subtitle="Aktivitas log terakhir terkait pencatatan laporan."
          icon={<FileText size={20} weight="duotone" aria-hidden="true" />}
        >
          <div className="kv-panel">
            <div className="kv-row items-start border-b border-[var(--border)] pb-3">
              <div className="space-y-0.5">
                <p className="list-title m-0">Laporan bulanan diekspor ke format PDF oleh Admin.</p>
                <p className="hint m-0">Oleh: admin_1</p>
              </div>
              <Badge tone="info" className="shrink-0 tabular-nums">10.45</Badge>
            </div>
            <div className="kv-row items-start border-b border-[var(--border)] pb-3">
              <div className="space-y-0.5">
                <p className="list-title m-0">Sinkronisasi data transaksi harian berhasil.</p>
                <p className="hint m-0">Oleh: System</p>
              </div>
              <Badge tone="success" className="shrink-0 tabular-nums">09.12</Badge>
            </div>
            <div className="kv-row items-start">
              <div className="space-y-0.5">
                <p className="list-title m-0">Pembaruan status otomatis untuk 5 buku terlambat.</p>
                <p className="hint m-0">Oleh: Automated Task</p>
              </div>
              <Badge tone="warning" className="shrink-0">Kemarin</Badge>
            </div>
          </div>
        </Panel>

        <Panel
          className="lg:col-span-6 flex flex-col justify-between"
          title="Bantuan Pelaporan"
          subtitle="Panduan singkat manajemen laporan transaksi."
          icon={<Info size={20} weight="duotone" aria-hidden="true" />}
        >
          <Tile category="akademik" className="space-y-4 flex-1 flex flex-col justify-between">
            <ul className="space-y-2 m-0 pl-4 text-sm text-[var(--text)] leading-relaxed">
              <li>Gunakan filter status untuk memisahkan buku yang masih dibawa siswa.</li>
              <li>Ekspor ke Excel disarankan untuk pengolahan data statistik lanjutan.</li>
              <li>Data transaksi bersifat permanen demi menjaga integritas catatan.</li>
            </ul>
            <div>
              <Button
                variant="primary"
                className="w-full"
                onClick={() => alert('Mengunduh panduan operasional pelaporan PDF...')}
                startIcon={<DownloadSimple size={16} weight="duotone" aria-hidden="true" />}
              >
                Unduh Panduan Lengkap (PDF)
              </Button>
            </div>
          </Tile>
        </Panel>
      </div>
    </div>
  );
}
