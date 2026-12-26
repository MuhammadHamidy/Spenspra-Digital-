'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  ArrowClockwise,
  BookOpenText,
  Books,
  CaretLeft,
  CaretRight,
  ChartBar,
  Check,
  CheckCircle,
  Clock,
  Funnel,
  Plus,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import Modal from '@/components/Modal';
import { Badge, Button, PageHeader, Panel, StatCard, Tile } from '@/components/ui';
import { useRevealOnScroll } from '@/components/MotionPrimitives';
import { loansApi } from '@/lib/features/library/api/loansApi';

function formatDate(dateStr) {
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

function renderStatusBadge(status, dueDate) {
  const s = (status || '').toUpperCase();
  const isOverdue =
    s === 'OVERDUE' || (dueDate && new Date(dueDate) < new Date() && s !== 'RETURNED');

  if (s === 'RETURNED' || s === 'KEMBALI' || s === 'DIKEMBALIKAN') {
    return (
      <Badge tone="success">
        <CheckCircle size={14} weight="duotone" aria-hidden="true" />
        <span>Selesai Kembali</span>
      </Badge>
    );
  }

  if (isOverdue) {
    return (
      <Badge tone="danger">
        <WarningCircle size={14} weight="duotone" aria-hidden="true" />
        <span>Terlambat</span>
      </Badge>
    );
  }

  return (
    <Badge tone="info">
      <Clock size={14} weight="duotone" aria-hidden="true" />
      <span>Aktif Dipinjam</span>
    </Badge>
  );
}

export default function PustakawanPeminjamanPage() {
  const [loans, setLoans] = useState([]);
  const [stats, setStats] = useState({
    total_active_loans: 0,
    total_overdue_loans: 0,
    total_returned: 0,
    total_unpaid_fines: 0,
  });
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 15;

  const [isBorrowModalOpen, setIsBorrowModalOpen] = useState(false);
  const [isReturnModalOpen, setIsReturnModalOpen] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState({ type: '', text: '' });

  const [borrowForm, setBorrowForm] = useState({
    member_barcode: '',
    book_barcode: '',
    duration_days: 7,
  });
  const [returnBarcode, setReturnBarcode] = useState('');

  const statsReveal = useRevealOnScroll(0.05);
  const tableReveal = useRevealOnScroll(0.05);

  const loadLoansData = useCallback(async () => {
    setLoading(true);
    try {
      const [listRes, statsRes] = await Promise.allSettled([
        loansApi.getLoans(),
        loansApi.getLoanStats(),
      ]);

      const dataList =
        listRes.status === 'fulfilled' && Array.isArray(listRes.value)
          ? [...listRes.value]
          : [];

      dataList.sort((a, b) => {
        const dateA = new Date(a.borrow_date || a.loan_date || a.created_at || 0).getTime();
        const dateB = new Date(b.borrow_date || b.loan_date || b.created_at || 0).getTime();
        return dateB - dateA;
      });

      setLoans(dataList);

      if (statsRes.status === 'fulfilled' && statsRes.value) {
        setStats(statsRes.value);
      }
    } catch (err) {
      console.warn('Gagal memuat data peminjaman:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLoansData();
  }, [loadLoansData]);

  const filteredLoans = useMemo(() => {
    let result = loans;

    if (statusFilter !== 'ALL') {
      result = result.filter((l) => {
        const s = (l.status || '').toUpperCase();
        if (statusFilter === 'ACTIVE')
          return s === 'BORROWED' || s === 'ACTIVE' || s === 'DIPINJAM';
        if (statusFilter === 'OVERDUE') return s === 'OVERDUE' || s === 'TERLAMBAT';
        if (statusFilter === 'RETURNED')
          return s === 'RETURNED' || s === 'KEMBALI' || s === 'DIKEMBALIKAN';
        return true;
      });
    }

    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter((l) => {
        const bookTitle = (l.book_title || l.title || l.book?.title || '').toLowerCase();
        const bookBarcode = (
          l.item_barcode ||
          l.book_barcode ||
          l.barcode ||
          ''
        ).toLowerCase();
        const memberName = (
          l.member_name ||
          l.name ||
          l.member?.name ||
          l.borrower_name ||
          ''
        ).toLowerCase();
        const memberCode = (
          l.member_code ||
          l.member_barcode ||
          l.member?.identity_number ||
          ''
        ).toLowerCase();
        return (
          bookTitle.includes(q) ||
          bookBarcode.includes(q) ||
          memberName.includes(q) ||
          memberCode.includes(q)
        );
      });
    }

    return result;
  }, [loans, statusFilter, search]);

  const totalItems = filteredLoans.length;
  const totalPages = Math.ceil(totalItems / pageSize) || 1;
  const paginatedLoans = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredLoans.slice(start, start + pageSize);
  }, [filteredLoans, currentPage, pageSize]);

  const handleDirectReturn = async (itemBarcode) => {
    if (!itemBarcode) return;
    const confirmReturn = window.confirm(
      `Proses pengembalian buku dengan barcode [${itemBarcode}]?`
    );
    if (!confirmReturn) return;

    setActionLoading(true);
    setFeedbackMsg({ type: '', text: '' });
    try {
      await loansApi.returnBook({ item_barcode: itemBarcode });
      setFeedbackMsg({
        type: 'success',
        text: `Buku [${itemBarcode}] berhasil dikembalikan ke rak perpustakaan!`,
      });
      await loadLoansData();
    } catch (err) {
      setFeedbackMsg({
        type: 'error',
        text: err?.message || 'Gagal memproses pengembalian buku.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  const handleBorrowSubmit = async (e) => {
    e.preventDefault();
    if (!borrowForm.member_barcode || !borrowForm.book_barcode) {
      setFeedbackMsg({
        type: 'error',
        text: 'Barcode Anggota dan Barcode Buku wajib diisi.',
      });
      return;
    }

    setActionLoading(true);
    setFeedbackMsg({ type: '', text: '' });
    try {
      await loansApi.borrowBook(borrowForm);
      setFeedbackMsg({
        type: 'success',
        text: 'Transaksi peminjaman buku berhasil dicatat!',
      });
      setIsBorrowModalOpen(false);
      setBorrowForm({ member_barcode: '', book_barcode: '', duration_days: 7 });
      await loadLoansData();
    } catch (err) {
      setFeedbackMsg({
        type: 'error',
        text: err?.message || 'Gagal mencatat peminjaman buku.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  const handleQuickReturnSubmit = async (e) => {
    e.preventDefault();
    if (!returnBarcode.trim()) {
      setFeedbackMsg({ type: 'error', text: 'Barcode Buku wajib diisi.' });
      return;
    }

    setActionLoading(true);
    setFeedbackMsg({ type: '', text: '' });
    try {
      await loansApi.returnBook({ item_barcode: returnBarcode.trim() });
      setFeedbackMsg({
        type: 'success',
        text: `Buku [${returnBarcode}] berhasil dikembalikan!`,
      });
      setIsReturnModalOpen(false);
      setReturnBarcode('');
      await loadLoansData();
    } catch (err) {
      setFeedbackMsg({
        type: 'error',
        text: err?.message || 'Gagal memproses pengembalian buku.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="page space-y-6">
      <PageHeader
        category="peminjaman"
        badge="Sirkulasi Koleksi"
        title="Riwayat & Informasi Peminjaman Buku"
        keyword="Peminjaman"
        subtitle="Data riwayat transaksi peminjaman, status sirkulasi buku, serta pengembalian buku siswa dan guru."
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={loadLoansData}
              loading={loading}
              startIcon={<ArrowClockwise size={16} weight="duotone" aria-hidden="true" />}
            >
              Segarkan
            </Button>
            <Button
              variant="tone"
              category="perpus"
              size="sm"
              onClick={() => setIsReturnModalOpen(true)}
              startIcon={<CheckCircle size={16} weight="duotone" aria-hidden="true" />}
            >
              Kembalikan Buku
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => setIsBorrowModalOpen(true)}
              startIcon={<Plus size={16} weight="duotone" aria-hidden="true" />}
            >
              Catat Peminjaman Baru
            </Button>
          </>
        }
      />

      {feedbackMsg.text && (
        <div
          role="status"
          className={`alert ${
            feedbackMsg.type === 'success' ? 'alert-success' : 'alert-danger'
          } items-center justify-between`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {feedbackMsg.type === 'success' ? (
              <CheckCircle size={20} weight="duotone" className="shrink-0" aria-hidden="true" />
            ) : (
              <WarningCircle size={20} weight="duotone" className="shrink-0" aria-hidden="true" />
            )}
            <span className="font-semibold">{feedbackMsg.text}</span>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setFeedbackMsg({ type: '', text: '' })}
            aria-label="Tutup notifikasi"
            className="btn-icon"
          >
            <X size={16} weight="duotone" aria-hidden="true" />
          </Button>
        </div>
      )}

      <section
        ref={statsReveal.ref}
        className={`stats-grid reveal ${statsReveal.visible ? 'is-visible' : ''}`}
        aria-label="Ringkasan sirkulasi buku"
      >
        <StatCard
          label="Total Transaksi"
          value={loans.length}
          category="akademik"
          loading={loading}
          hint="Keseluruhan sirkulasi buku"
          icon={<ChartBar size={24} weight="duotone" aria-hidden="true" />}
        />
        <StatCard
          label="Aktif Dipinjam"
          value={Number(stats.total_active_loans) || 0}
          category="peminjaman"
          loading={loading}
          hint="Sedang dibawa peminjam"
          icon={<BookOpenText size={24} weight="duotone" aria-hidden="true" />}
        />
        <StatCard
          label="Terlambat (Overdue)"
          value={Number(stats.total_overdue_loans) || 0}
          tone="danger"
          loading={loading}
          hint="Melewati batas kembali"
          icon={<Clock size={24} weight="duotone" aria-hidden="true" />}
        />
        <StatCard
          label="Selesai Kembali"
          value={Number(stats.total_returned) || 0}
          category="perpus"
          loading={loading}
          hint="Sudah tersimpan di rak"
          icon={<CheckCircle size={24} weight="duotone" aria-hidden="true" />}
        />
      </section>

      <Panel
        title="Pencarian & Filter Sirkulasi"
        subtitle="Cari judul buku, barcode eksemplar, atau nama peminjam."
        icon={<Funnel size={20} weight="duotone" aria-hidden="true" />}
      >
        <div className="kv-panel">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-8 field">
              <label htmlFor="loans-search" className="label">
                Kata kunci sirkulasi
              </label>
              <input
                id="loans-search"
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Cari berdasarkan judul buku, barcode buku, atau nama peminjam..."
                className="input"
              />
            </div>

            <div className="sm:col-span-4 field">
              <label htmlFor="loans-status" className="label">
                Status peminjaman
              </label>
              <select
                id="loans-status"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="select"
              >
                <option value="ALL">Semua Status Peminjaman</option>
                <option value="ACTIVE">Sedang Dipinjam (Aktif)</option>
                <option value="OVERDUE">Terlambat (Jatuh Tempo)</option>
                <option value="RETURNED">Sudah Dikembalikan (Selesai)</option>
              </select>
            </div>
          </div>
        </div>
      </Panel>

      <div
        ref={tableReveal.ref}
        className={`reveal reveal-d1 ${tableReveal.visible ? 'is-visible' : ''}`}
      >
        <Panel
          title="Daftar Transaksi Peminjaman"
          subtitle="Kelola pencatatan peminjaman baru dan proses pengembalian cepat."
          icon={<Books size={20} weight="duotone" aria-hidden="true" />}
          badges={<Badge category="peminjaman">{totalItems} transaksi</Badge>}
        >
          {loading ? (
            <div className="kv-panel">
              <div className="skeleton h-10 w-full" />
              {[...Array(5)].map((_, i) => (
                <div key={i} className="skeleton h-12 w-full" />
              ))}
            </div>
          ) : paginatedLoans.length === 0 ? (
            <Tile category="peminjaman" className="text-center space-y-4 py-10">
              <div className="flex justify-center">
                <span className="tile__icon" aria-hidden="true">
                  <Books size={24} weight="duotone" />
                </span>
              </div>
              <div className="space-y-1 max-w-md mx-auto">
                <h3 className="list-title m-0">Tidak ada transaksi peminjaman</h3>
                <p className="list-meta m-0">
                  Belum ada data sirkulasi yang sesuai dengan kriteria filter saat ini.
                </p>
              </div>
              <div className="flex justify-center">
                <Button
                  variant="tone"
                  category="peminjaman"
                  onClick={() => {
                    setSearch('');
                    setStatusFilter('ALL');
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
                      <th scope="col" className="w-12 text-center">No</th>
                      <th scope="col">Informasi Buku</th>
                      <th scope="col">Peminjam</th>
                      <th scope="col">Tgl Pinjam &amp; Jatuh Tempo</th>
                      <th scope="col">Status</th>
                      <th scope="col">Denda</th>
                      <th scope="col" className="text-center">Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedLoans.map((loan, index) => {
                      const bookTitle =
                        loan.book_title ||
                        loan.title ||
                        loan.book?.title ||
                        'Judul Buku Tidak Tercatat';
                      const bookBarcode =
                        loan.item_barcode || loan.book_barcode || loan.barcode || '-';
                      const memberName =
                        loan.member_name ||
                        loan.name ||
                        loan.member?.name ||
                        loan.borrower_name ||
                        'Civitas Sekolah';
                      const memberCode =
                        loan.member_code ||
                        loan.member_barcode ||
                        loan.member?.identity_number ||
                        '-';
                      const className =
                        loan.class_name ||
                        loan.className ||
                        loan.member?.class_name ||
                        'Anggota';
                      const borrowDate =
                        loan.borrow_date || loan.loan_date || loan.created_at;
                      const dueDate = loan.due_date;
                      const returnDate = loan.return_date;
                      const fine = Number(loan.fine_amount || loan.fine || 0);
                      const isReturned =
                        (loan.status || '').toUpperCase() === 'RETURNED' ||
                        Boolean(returnDate);
                      const rowNumber = (currentPage - 1) * pageSize + index + 1;
                      const isLate =
                        !isReturned && dueDate && new Date(dueDate) < new Date();

                      return (
                        <tr key={loan.id || index}>
                          <td className="text-center text-[var(--text-muted)] tabular-nums">
                            {rowNumber}
                          </td>
                          <td>
                            <div className="space-y-1">
                              <p className="list-title m-0">{bookTitle}</p>
                              <Badge tone="primary" className="tabular-nums">
                                {bookBarcode}
                              </Badge>
                            </div>
                          </td>
                          <td>
                            <div>
                              <p className="list-title m-0">{memberName}</p>
                              <p className="hint m-0 tabular-nums">
                                {className} • ID: {memberCode}
                              </p>
                            </div>
                          </td>
                          <td className="whitespace-nowrap">
                            <div className="space-y-0.5 text-xs">
                              <p className="m-0 text-[var(--text-muted)]">
                                Pinjam: {formatDate(borrowDate)}
                              </p>
                              <p
                                className={`m-0 font-semibold ${
                                  isLate ? 'text-[var(--danger)]' : 'text-[var(--text)]'
                                }`}
                              >
                                Tempo: {formatDate(dueDate)}
                              </p>
                              {isReturned && (
                                <p className="m-0 text-[var(--success)] font-semibold">
                                  Kembali: {formatDate(returnDate)}
                                </p>
                              )}
                            </div>
                          </td>
                          <td className="whitespace-nowrap">
                            {renderStatusBadge(loan.status, dueDate)}
                          </td>
                          <td className="whitespace-nowrap">
                            {fine > 0 ? (
                              <span className="font-bold text-[var(--danger)] tabular-nums">
                                Rp {fine.toLocaleString('id-ID')}
                              </span>
                            ) : (
                              <span className="list-meta">-</span>
                            )}
                          </td>
                          <td className="text-center whitespace-nowrap">
                            {!isReturned ? (
                              <Button
                                variant="tone"
                                category="perpus"
                                size="sm"
                                onClick={() => handleDirectReturn(bookBarcode)}
                                disabled={actionLoading}
                                title="Proses Pengembalian Buku"
                                startIcon={<Check size={14} weight="duotone" aria-hidden="true" />}
                              >
                                Kembalikan
                              </Button>
                            ) : (
                              <span className="hint">Selesai</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {filteredLoans.length > pageSize && (
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
                  <span className="list-meta">
                    Menampilkan {paginatedLoans.length} dari {totalItems} transaksi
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
                    <Badge tone="info">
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

      <Modal
        isOpen={isBorrowModalOpen}
        onClose={() => setIsBorrowModalOpen(false)}
        title="Catat Peminjaman Buku Baru"
        subtitle="Registrasi transaksi peminjaman buku anggota"
      >
        <form onSubmit={handleBorrowSubmit} className="space-y-4">
          <div className="field">
            <label htmlFor="borrow-member-barcode" className="label required">
              Nomor Barcode / NISN / NIP Anggota
            </label>
            <input
              id="borrow-member-barcode"
              type="text"
              required
              value={borrowForm.member_barcode}
              onChange={(e) =>
                setBorrowForm({ ...borrowForm, member_barcode: e.target.value })
              }
              placeholder="Contoh: SISWA-2026-0001 atau NISN"
              className="input"
            />
          </div>

          <div className="field">
            <label htmlFor="borrow-book-barcode" className="label required">
              Nomor Barcode Eksemplar Buku
            </label>
            <input
              id="borrow-book-barcode"
              type="text"
              required
              value={borrowForm.book_barcode}
              onChange={(e) =>
                setBorrowForm({ ...borrowForm, book_barcode: e.target.value })
              }
              placeholder="Contoh: LIB-BK-2026-0001-C01 atau PERPUS-001"
              className="input"
            />
          </div>

          <div className="field">
            <label htmlFor="borrow-duration" className="label required">
              Durasi Peminjaman (Hari)
            </label>
            <input
              id="borrow-duration"
              type="number"
              min="1"
              max="30"
              required
              value={borrowForm.duration_days}
              onChange={(e) =>
                setBorrowForm({ ...borrowForm, duration_days: Number(e.target.value) })
              }
              className="input"
            />
            <span className="hint">Standar peminjaman buku perpustakaan adalah 7 hari.</span>
          </div>

          <div className="pt-4 border-t border-[var(--border)] flex items-center justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => setIsBorrowModalOpen(false)}
            >
              Batal
            </Button>
            <Button type="submit" variant="primary" loading={actionLoading}>
              {actionLoading ? 'Menyimpan...' : 'Simpan Transaksi'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={isReturnModalOpen}
        onClose={() => setIsReturnModalOpen(false)}
        title="Pengembalian Buku Cepat"
        subtitle="Scan atau ketik barcode buku yang dikembalikan"
        size="sm"
      >
        <form onSubmit={handleQuickReturnSubmit} className="space-y-4">
          <div className="field">
            <label htmlFor="quick-return-barcode" className="label required">
              Nomor Barcode Buku
            </label>
            <input
              id="quick-return-barcode"
              type="text"
              required
              autoFocus
              value={returnBarcode}
              onChange={(e) => setReturnBarcode(e.target.value)}
              placeholder="Contoh: LIB-BK-2026-0001-C01"
              className="input"
            />
          </div>

          <div className="pt-4 border-t border-[var(--border)] flex items-center justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => setIsReturnModalOpen(false)}
            >
              Batal
            </Button>
            <Button type="submit" variant="primary" loading={actionLoading}>
              {actionLoading ? 'Memproses...' : 'Proses Pengembalian'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
