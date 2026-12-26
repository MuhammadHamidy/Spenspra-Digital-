'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Books,
  ChatCenteredText,
  CheckCircle,
  ClockCounterClockwise,
  Exam,
  Receipt,
  WarningCircle,
} from '@phosphor-icons/react';
import Navbar from '@/components/perpus/home/Navbar';
import PerpusFooterMain from '@/components/perpus/home/PerpusFooterMain';
import { Badge, Button, PageHeader, Panel, StatCard, Tile } from '@/components/ui';
import { PageBackgroundDecor } from '@/components/MotionPrimitives';
import { loansApi } from '@/lib/features/library/api/loansApi';
import { tokenStorage } from '@/lib/common/tokenStorage';

function formatRupiah(amount) {
  const num = Number(amount || 0);
  return `Rp ${num.toLocaleString('id-ID')}`;
}

function formatDateIndo(dateStr) {
  if (!dateStr) return '-';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return dateStr;
  }
}

function getLoanTimingState(isSelesai, dueDate) {
  if (isSelesai) {
    return { statusTone: 'success', statusLabel: 'Selesai Dipinjam', isOverdue: false };
  }
  if (dueDate) {
    const parsedDue = new Date(dueDate);
    if (!isNaN(parsedDue.getTime())) {
      const diffMs = parsedDue.getTime() - Date.now();
      if (diffMs < 0) {
        return { statusTone: 'danger', statusLabel: 'Terlambat', isOverdue: true };
      }
      if (diffMs <= 2 * 24 * 60 * 60 * 1000) {
        return { statusTone: 'warning', statusLabel: 'Segera Kembali', isOverdue: false };
      }
    }
  }
  return { statusTone: 'info', statusLabel: 'Sedang Dipinjam', isOverdue: false };
}

export default function PeminjamanPage() {
  const [loans, setLoans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [user, setUser] = useState(null);

  useEffect(() => {
    const local = tokenStorage.getUser();
    if (local) {
      setUser({
        id: local.id || 'siswa-1',
        nama: local.nama || local.fullName || local.full_name || local.username || 'Siswa Spenspra',
        peran: local.peran || local.roleName || 'SISWA',
        kelas_atau_jabatan:
          local.kelas_atau_jabatan || local.className || local.kelas || 'Peserta Didik',
        foto: local.photoUrl || local.foto || null,
        identityNumber: local.nimNip || local.nisn || '',
      });
    }
  }, []);

  const fetchLoans = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await loansApi.getLoans();
      let list = Array.isArray(res) ? res : [];

      const currentUser = tokenStorage.getUser();
      if (currentUser && currentUser.id && list.length > 0) {
        const studentLoans = list.filter(
          (l) =>
            String(l.member_id) === String(currentUser.id) ||
            String(l.member_code).toLowerCase() ===
              String(currentUser.nimNip || currentUser.nisn || '').toLowerCase()
        );
        if (studentLoans.length > 0) {
          list = studentLoans;
        }
      }

      setLoans(list);
    } catch (err) {
      console.warn('Gagal memuat riwayat peminjaman:', err);
      setError('Gagal memuat riwayat peminjaman buku. Silakan coba lagi.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchLoans();
  }, [fetchLoans]);

  const returnedCount = loans.filter((loan) => {
    const s = (loan.status || '').toUpperCase();
    return s === 'RETURNED' || s === 'SELESAI' || s === 'SELESAI DI PINJAM';
  }).length;
  const activeCount = loans.length - returnedCount;
  const overdueCount = loans.filter((loan) => {
    const s = (loan.status || '').toUpperCase();
    const isSelesai = s === 'RETURNED' || s === 'SELESAI' || s === 'SELESAI DI PINJAM';
    const due = loan.return_date || loan.due_date;
    return getLoanTimingState(isSelesai, due).isOverdue;
  }).length;
  const totalFine = loans.reduce((sum, loan) => sum + Number(loan.fine_amount || 0), 0);

  return (
    <div className="page-hero-shell flex flex-col justify-between">
      <PageBackgroundDecor />
      <Navbar user={user} />

      <main className="page flex-1">
        <PageHeader
          category="siswa"
          badge="Sirkulasi Siswa"
          title="Peminjaman Buku"
          keyword="Peminjaman"
          subtitle="Riwayat buku yang sedang atau telah Anda pinjam."
          metaBadges={
            overdueCount > 0
              ? [{ label: `${overdueCount} Terlambat`, tone: 'danger' }]
              : []
          }
          actions={
            <Button
              variant="primary"
              href="/bibliografi"
              startIcon={<Books size={16} weight="duotone" aria-hidden="true" />}
            >
              Cari Buku
            </Button>
          }
        />

        <section className="stats-grid" aria-label="Ringkasan peminjaman siswa">
          <StatCard
            label="Total Riwayat"
            value={loans.length}
            loading={loading}
            tone="info"
            hint="Semua transaksi peminjaman"
            icon={<Books size={24} weight="duotone" aria-hidden="true" />}
          />
          <StatCard
            label="Sedang Dipinjam"
            value={activeCount}
            loading={loading}
            tone={overdueCount > 0 ? 'danger' : 'warning'}
            hint={overdueCount > 0 ? `${overdueCount} melewati tenggat` : 'Perlu dikembalikan tepat waktu'}
            icon={<ClockCounterClockwise size={24} weight="duotone" aria-hidden="true" />}
          />
          <StatCard
            label="Selesai Dipinjam"
            value={returnedCount}
            loading={loading}
            tone="success"
            hint="Siap diisi feedback & quiz"
            icon={<CheckCircle size={24} weight="duotone" aria-hidden="true" />}
          />
          <StatCard
            label="Total Denda (Rp)"
            value={totalFine}
            loading={loading}
            tone={totalFine > 0 ? 'danger' : 'info'}
            hint={totalFine > 0 ? 'Segera selesaikan di perpus' : 'Tidak ada denda'}
            icon={<Receipt size={24} weight="duotone" aria-hidden="true" />}
          />
        </section>

        {error ? (
          <Panel
            title="Gagal Memuat Peminjaman"
            icon={<WarningCircle size={20} weight="duotone" aria-hidden="true" />}
          >
            <div className="alert alert-danger" role="alert">
              <WarningCircle size={20} weight="duotone" className="shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
            <div className="actions">
              <Button variant="primary" onClick={fetchLoans}>
                Coba Lagi
              </Button>
            </div>
          </Panel>
        ) : loading ? (
          <Panel
            title="Daftar Peminjaman Buku"
            subtitle="Memuat riwayat peminjaman..."
            icon={<Books size={20} weight="duotone" aria-hidden="true" />}
          >
            <div className="space-y-3">
              {Array.from({ length: 4 }, (_, i) => (
                <div key={i} className="skeleton h-16 w-full" />
              ))}
            </div>
          </Panel>
        ) : loans.length === 0 ? (
          <Panel>
            <Tile category="siswa" className="flex flex-col items-center text-center py-10 space-y-3">
              <span className="tile__icon" aria-hidden="true">
                <Books size={24} weight="duotone" />
              </span>
              <div className="space-y-1 max-w-md">
                <h2 className="card-title m-0">Belum Ada Riwayat Peminjaman</h2>
                <p className="card-subtitle m-0">
                  Anda belum memiliki riwayat peminjaman buku aktif maupun arsip pengembalian di
                  perpustakaan.
                </p>
              </div>
              <Button
                variant="primary"
                href="/bibliografi"
                startIcon={<Books size={16} weight="duotone" aria-hidden="true" />}
              >
                Cari Buku untuk Dipinjam
              </Button>
            </Tile>
          </Panel>
        ) : (
          <Panel
            title="Daftar Peminjaman Buku"
            subtitle="Pantau jadwal pengembalian dan lengkapi feedback serta quiz setelah buku dikembalikan."
            icon={<Books size={20} weight="duotone" aria-hidden="true" />}
            badges={<Badge tone="info">{loans.length} Transaksi</Badge>}
          >
            <div className="overflow-x-auto rounded-[var(--radius-card)] border border-[var(--border)]">
              <table className="table">
                <thead>
                  <tr>
                    <th className="w-24">Cover</th>
                    <th>Judul</th>
                    <th>Kode Eksemplar</th>
                    <th>Penulis</th>
                    <th className="text-right">Denda</th>
                    <th>Status</th>
                    <th>Pengambilan &amp; Pengembalian</th>
                    <th className="text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {loans.map((loan) => {
                    const statusUpper = (loan.status || '').toUpperCase();
                    const isSelesai =
                      statusUpper === 'RETURNED' ||
                      statusUpper === 'SELESAI' ||
                      statusUpper === 'SELESAI DI PINJAM';

                    const coverUrl = loan.cover_url || loan.book_cover_url || '';
                    const title = loan.book_title || loan.title || 'Buku Perpustakaan';
                    const callNumber =
                      loan.call_number ||
                      loan.barcode ||
                      loan.item_barcode ||
                      loan.loan_code ||
                      '0196-PB-24';
                    const author = loan.book_author || loan.author || 'Penulis Spenspra';
                    const fine = loan.fine_amount !== undefined ? loan.fine_amount : 0;
                    const borrowDate = loan.borrow_date || loan.loan_date || loan.created_at;
                    const dueDate = loan.return_date || loan.due_date;
                    const timing = getLoanTimingState(isSelesai, dueDate);

                    return (
                      <tr key={loan.id}>
                        <td>
                          <div className="w-14 h-20 rounded-[var(--radius-sm)] overflow-hidden bg-[var(--bg)] border border-[var(--border)] flex items-center justify-center shrink-0">
                            {coverUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={coverUrl}
                                alt={title}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span className="text-xs font-semibold text-[var(--text-muted)]">
                                COVER
                              </span>
                            )}
                          </div>
                        </td>

                        <td>
                          <span className="list-title">{title}</span>
                        </td>

                        <td>
                          <span className="tabular-nums font-medium text-[var(--text-muted)] whitespace-nowrap">
                            {callNumber}
                          </span>
                        </td>

                        <td>
                          <span className="italic text-[var(--text-muted)]">{author}</span>
                        </td>

                        <td className="text-right whitespace-nowrap font-semibold tabular-nums">
                          {formatRupiah(fine)}
                        </td>

                        <td className="whitespace-nowrap">
                          <Badge tone={timing.statusTone}>{timing.statusLabel}</Badge>
                        </td>

                        <td className="whitespace-nowrap">
                          <div className="flex flex-col items-start gap-1.5">
                            <Badge tone={isSelesai ? 'info' : 'success'}>
                              Pinjam: {formatDateIndo(borrowDate)}
                            </Badge>
                            <Badge
                              tone={
                                isSelesai ? 'info' : timing.isOverdue ? 'danger' : 'warning'
                              }
                            >
                              Kembali: {formatDateIndo(dueDate)}
                            </Badge>
                          </div>
                        </td>

                        <td className="text-right whitespace-nowrap">
                          <div className="flex flex-col items-end gap-1.5">
                            {isSelesai ? (
                              <>
                                <Button
                                  variant="tone"
                                  tone="info"
                                  size="sm"
                                  href={`/peminjaman/${loan.id}/feedback`}
                                  startIcon={
                                    <ChatCenteredText size={14} weight="duotone" aria-hidden="true" />
                                  }
                                >
                                  Feedback
                                </Button>
                                <Button
                                  variant="primary"
                                  size="sm"
                                  href={`/peminjaman/${loan.id}/quiz`}
                                  startIcon={<Exam size={14} weight="duotone" aria-hidden="true" />}
                                >
                                  Quiz
                                </Button>
                              </>
                            ) : (
                              <>
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  disabled
                                  title="Feedback dapat diisi setelah buku selesai dikembalikan"
                                >
                                  Feedback
                                </Button>
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  disabled
                                  title="Quiz dapat diisi setelah buku selesai dikembalikan"
                                >
                                  Quiz
                                </Button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Panel>
        )}
      </main>

      <PerpusFooterMain />
    </div>
  );
}
