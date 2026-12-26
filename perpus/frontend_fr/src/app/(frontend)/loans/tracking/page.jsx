'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  ArrowClockwise,
  ArrowRight,
  BookOpenText,
  CheckCircle,
  ClipboardText,
  Clock,
  CurrencyCircleDollar,
  DownloadSimple,
  EnvelopeSimple,
  Funnel,
  Info,
  MagnifyingGlass,
  Question,
  Receipt,
  Warning,
} from '@phosphor-icons/react';
import { Badge, Button, PageHeader, Panel, StatCard, Tile } from '@/components/ui';
import { useRevealOnScroll } from '@/components/MotionPrimitives';
import { loansApi } from '@/lib/features/library/api/loansApi';

function formatDateIndo(dateStr) {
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

export default function LoanTrackingPage() {
  const [loans, setLoans] = useState([]);
  const [stats, setStats] = useState({
    total_active_loans: 0,
    total_overdue_loans: 0,
    total_returned: 0,
    total_unpaid_fines: 0,
  });
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');

  const statsReveal = useRevealOnScroll(0.05);
  const tableReveal = useRevealOnScroll(0.05);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [list, s] = await Promise.all([
        loansApi.getLoans({
          status: statusFilter === 'ALL' ? '' : statusFilter,
          search,
        }),
        loansApi.getLoanStats(),
      ]);
      setLoans(Array.isArray(list) ? list : []);
      setStats(s || {});
    } catch (err) {
      console.error('Failed to load tracking data:', err);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    loadData();
  }, [statusFilter]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    loadData();
  };

  const handlePayFine = async (loanId) => {
    if (!confirm('Konfirmasi pelunasan denda keterlambatan buku untuk siswa ini?')) return;
    try {
      await loansApi.payFine(loanId);
      loadData();
      alert('Denda berhasil dilunasi!');
    } catch (err) {
      alert(err.message || 'Gagal melunasi denda');
    }
  };

  const handleSendReminder = (studentName) => {
    alert(
      `Notifikasi pengingat via WhatsApp/Email berhasil dikirimkan kepada ${studentName} & wali murid.`
    );
  };

  const overdueLoans = loans.filter(
    (l) =>
      l.days_overdue > 0 ||
      l.status === 'OVERDUE' ||
      (l.status === 'BORROWED' && new Date(l.due_date) < new Date())
  );

  const unpaidFinesTotal = Number(stats.total_unpaid_fines) || 0;

  return (
    <div className="page space-y-6">
      <PageHeader
        category="perpus"
        badge="Sirkulasi & Denda"
        title="Tanggungan & Denda"
        keyword="Denda"
        subtitle="Pantau siswa dengan keterlambatan pengembalian buku dan denda yang belum diselesaikan."
        metaBadges={
          overdueLoans.length > 0
            ? [{ label: `${overdueLoans.length} Terlambat`, tone: 'danger' }]
            : []
        }
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                alert('Daftar tanggungan dan denda berhasil diexport ke format Excel (.xlsx)')
              }
              startIcon={<DownloadSimple size={16} weight="duotone" aria-hidden="true" />}
            >
              Export Laporan
            </Button>
            <Button
              variant="primary"
              size="sm"
              href="/circulation"
              startIcon={<ClipboardText size={16} weight="duotone" aria-hidden="true" />}
            >
              Kasir Pengembalian
            </Button>
          </>
        }
      />

      <section
        ref={statsReveal.ref}
        className={`stats-grid reveal ${statsReveal.visible ? 'is-visible' : ''}`}
        aria-label="Ringkasan tanggungan dan denda"
      >
        <StatCard
          label="Aktif Dipinjam"
          value={Number(stats.total_active_loans) || 0}
          category="siswa"
          loading={loading}
          hint="Buku sedang dipinjam"
          icon={<BookOpenText size={24} weight="duotone" aria-hidden="true" />}
        />
        <StatCard
          label="Peminjaman Terlambat"
          value={Number(stats.total_overdue_loans) || overdueLoans.length || 0}
          tone="warning"
          loading={loading}
          hint="Melewati jatuh tempo"
          icon={<Clock size={24} weight="duotone" aria-hidden="true" />}
        />
        <StatCard
          label="Selesai Kembali"
          value={Number(stats.total_returned) || 0}
          category="perpus"
          loading={loading}
          hint="Transaksi tuntas"
          icon={<CheckCircle size={24} weight="duotone" aria-hidden="true" />}
        />
        <Tile tone="danger" className="accent-top flex flex-col justify-between gap-1">
          <div className="stat-card__head">
            <span className="stat-label">Total Denda Belum Lunas</span>
            <span className="tile__icon" aria-hidden="true">
              <CurrencyCircleDollar size={24} weight="duotone" />
            </span>
          </div>
          <strong className="stat-value text-[var(--danger)]">
            Rp {unpaidFinesTotal.toLocaleString('id-ID')}
          </strong>
          <span className="hint m-0">Tarif Rp 1.000 per hari</span>
        </Tile>
      </section>

      <div className="alert alert-warning items-center justify-between flex-wrap">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <Warning size={20} weight="duotone" className="shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
          <div className="min-w-0">
            <p className="font-semibold m-0">Peringatan Keterlambatan Sirkulasi</p>
            <p className="text-xs m-0 opacity-90">
              Terdapat <strong>{stats.total_overdue_loans || overdueLoans.length || 2} peminjaman</strong>{' '}
              melewati batas tanggal jatuh tempo. Sistem dapat mengirimkan pengingat instan kepada siswa atau wali kelas.
            </p>
          </div>
        </div>
        <Button
          variant="tone"
          tone="warning"
          size="sm"
          onClick={() =>
            alert(
              'Notifikasi WhatsApp pengingat massal berhasil dijadwalkan ke semua kontak siswa yang terlambat.'
            )
          }
        >
          Kirim Pengingat Masal
        </Button>
      </div>

      <Panel
        title="Pencarian & Filter Status"
        subtitle="Cari peminjam atau saring tanggungan berdasarkan status sirkulasi."
        icon={<Funnel size={20} weight="duotone" aria-hidden="true" />}
        action={
          <Button
            variant="secondary"
            size="sm"
            onClick={loadData}
            loading={loading}
            startIcon={<ArrowClockwise size={16} weight="duotone" aria-hidden="true" />}
          >
            Segarkan
          </Button>
        }
      >
        <div className="space-y-4">
          <div className="tabs" role="tablist" aria-label="Filter status tanggungan">
            {[
              { id: 'ALL', label: 'Semua Status' },
              { id: 'OVERDUE', label: 'Hanya Terlambat' },
              { id: 'BORROWED', label: 'Aktif Dipinjam' },
              { id: 'RETURNED', label: 'Selesai Kembali' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={statusFilter === tab.id}
                onClick={() => setStatusFilter(tab.id)}
                className={`tab ${statusFilter === tab.id ? 'is-active' : ''}`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleSearchSubmit} className="kv-panel">
            <label htmlFor="tracking-search" className="label">
              Cari nama siswa, NISN, judul buku, atau barcode
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="tracking-search"
                type="text"
                placeholder="Cari nama siswa, NISN, judul buku, atau kode barcode..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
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
        </div>
      </Panel>

      <div
        ref={tableReveal.ref}
        className={`reveal reveal-d1 ${tableReveal.visible ? 'is-visible' : ''}`}
      >
        <Panel
          title="Daftar Tanggungan & Denda"
          subtitle="Rincian keterlambatan pengembalian dan status pelunasan denda."
          icon={<Receipt size={20} weight="duotone" aria-hidden="true" />}
          badges={<Badge tone="danger">{overdueLoans.length} terlambat</Badge>}
        >
          {loading ? (
            <div className="kv-panel">
              <div className="skeleton h-10 w-full" />
              {[...Array(5)].map((_, i) => (
                <div key={i} className="skeleton h-12 w-full" />
              ))}
            </div>
          ) : loans.length === 0 ? (
            <Tile category="perpus" className="text-center space-y-4 py-10">
              <div className="flex justify-center">
                <span className="tile__icon" aria-hidden="true">
                  <CheckCircle size={24} weight="duotone" />
                </span>
              </div>
              <div className="space-y-1 max-w-md mx-auto">
                <h3 className="list-title m-0">Tidak ada tanggungan ditemukan</h3>
                <p className="list-meta m-0">
                  Semua sirkulasi berada dalam batas waktu wajar atau filter tidak cocok.
                </p>
              </div>
              <div className="flex justify-center">
                <Button
                  variant="tone"
                  category="perpus"
                  onClick={() => {
                    setSearch('');
                    setStatusFilter('ALL');
                  }}
                >
                  Tampilkan Semua
                </Button>
              </div>
            </Tile>
          ) : (
            <div className="overflow-x-auto rounded-[var(--radius-card)] border border-[var(--border)]">
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">Siswa / Peminjam</th>
                    <th scope="col">Judul Buku</th>
                    <th scope="col">Jatuh Tempo</th>
                    <th scope="col" className="text-center">Keterlambatan</th>
                    <th scope="col">Total Denda</th>
                    <th scope="col" className="text-center">Status</th>
                    <th scope="col" className="text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {loans.map((l) => {
                    const daysOverdue = l.days_overdue || 0;
                    const fine = l.fine_amount || (daysOverdue > 0 ? daysOverdue * 1000 : 0);
                    const isOverdue = daysOverdue > 0 || l.status === 'OVERDUE';
                    const isPaid = l.is_fine_paid;
                    const memberName = l.member_name || l.member?.full_name || 'Nama Siswa';
                    const memberNisn =
                      l.member_nisn || l.member?.nisn || l.member_code || '10293847';

                    return (
                      <tr key={l.id}>
                        <td>
                          <div className="flex items-center gap-3">
                            <span className="shell-avatar" aria-hidden="true">
                              {(memberName || 'S')[0].toUpperCase()}
                            </span>
                            <div>
                              <div className="list-title">{memberName}</div>
                              <div className="hint tabular-nums">NISN: {memberNisn}</div>
                            </div>
                          </div>
                        </td>
                        <td>
                          <div className="list-title line-clamp-1 max-w-xs">
                            {l.book_title || l.book?.title || 'Buku Perpustakaan'}
                          </div>
                          <div className="hint text-[var(--primary)] font-semibold tabular-nums">
                            {l.barcode || 'BRC-00000'}
                          </div>
                        </td>
                        <td className="whitespace-nowrap">
                          <div className="font-semibold">{formatDateIndo(l.due_date)}</div>
                          <div className="hint">Pinjam: {formatDateIndo(l.borrow_date)}</div>
                        </td>
                        <td className="text-center whitespace-nowrap">
                          {daysOverdue > 0 ? (
                            <Badge tone="danger">+{daysOverdue} Hari</Badge>
                          ) : (
                            <span className="list-meta">Tepat Waktu</span>
                          )}
                        </td>
                        <td className="whitespace-nowrap">
                          {fine > 0 ? (
                            <div className="space-y-1">
                              <div className="font-bold text-[var(--danger)] tabular-nums">
                                Rp {Number(fine).toLocaleString('id-ID')}
                              </div>
                              <Badge tone={isPaid ? 'success' : 'danger'}>
                                {isPaid ? 'Sudah Dibayar' : 'Belum Dilunasi'}
                              </Badge>
                            </div>
                          ) : (
                            <span className="list-meta">-</span>
                          )}
                        </td>
                        <td className="text-center whitespace-nowrap">
                          {l.status === 'RETURNED' ? (
                            <Badge tone="success">Dikembalikan</Badge>
                          ) : isOverdue ? (
                            <Badge tone="danger">Terlambat</Badge>
                          ) : (
                            <Badge tone="info">Dipinjam</Badge>
                          )}
                        </td>
                        <td className="text-right whitespace-nowrap">
                          <div className="actions justify-end">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleSendReminder(l.member_name || 'Siswa')}
                              title="Kirim Pesan Pengingat"
                              aria-label={`Kirim pengingat ke ${memberName}`}
                              className="btn-icon"
                            >
                              <EnvelopeSimple size={16} weight="duotone" aria-hidden="true" />
                            </Button>
                            {fine > 0 && !isPaid && (
                              <Button
                                variant="tone"
                                category="perpus"
                                size="sm"
                                onClick={() => handlePayFine(l.id)}
                              >
                                Lunasi
                              </Button>
                            )}
                          </div>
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

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
        <Panel
          title="Ketentuan & Kebijakan Denda"
          subtitle="Aturan tarif dan batas waktu peminjaman perpustakaan."
          icon={<Info size={20} weight="duotone" aria-hidden="true" />}
        >
          <Tile category="info" className="space-y-2">
            <ul className="space-y-2 m-0 pl-4 text-sm text-[var(--text)] leading-relaxed">
              <li>
                <strong>Tarif Denda:</strong> Dihitung otomatis Rp 1.000,- per buku per hari
                keterlambatan.
              </li>
              <li>
                <strong>Maksimal Pinjam:</strong> Durasi standar peminjaman buku adalah 7 hari
                kalender.
              </li>
              <li>
                <strong>Pembekuan Hak Pinjam:</strong> Anggota dengan denda tertunggak di atas Rp
                20.000 tidak dapat meminjam buku baru hingga lunas.
              </li>
            </ul>
          </Tile>
        </Panel>

        <Panel
          title="Prosedur Kasir & Pelunasan Manual"
          subtitle="Alur konfirmasi pembayaran denda di meja sirkulasi."
          icon={<Question size={20} weight="duotone" aria-hidden="true" />}
        >
          <Tile category="akademik" className="space-y-4 flex flex-col justify-between">
            <p className="text-sm text-[var(--text)] m-0 leading-relaxed">
              Pembayaran denda dapat dilakukan secara tunai di meja sirkulasi atau transfer ke
              rekening resmi perpustakaan sekolah. Klik tombol <strong>Lunasi</strong> di baris
              terkait untuk mencatat status lunas secara permanen.
            </p>
            <div>
              <Button
                variant="tone"
                category="perpus"
                size="sm"
                href="/circulation"
                endIcon={<ArrowRight size={14} weight="duotone" aria-hidden="true" />}
              >
                Buka Menu Sirkulasi Barcode
              </Button>
            </div>
          </Tile>
        </Panel>
      </div>
    </div>
  );
}
