'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  ArrowClockwise,
  BookBookmark,
  BookOpenText,
  CalendarCheck,
  CaretLeft,
  CaretRight,
  ChalkboardTeacher,
  ClockCounterClockwise,
  QrCode,
  Smiley,
  WarningCircle,
} from '@phosphor-icons/react';
import Navbar from '@/components/perpus/home/Navbar';
import PerpusFooterMain from '@/components/perpus/home/PerpusFooterMain';
import { Badge, Button, PageHeader, Panel, StatCard, Tile } from '@/components/ui';
import { useRevealOnScroll } from '@/components/MotionPrimitives';
import { tokenStorage } from '@/lib/common/tokenStorage';
import { attendanceApi } from '@/lib/features/library/api/attendanceApi';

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

function getPurposeMeta(purpose) {
  const p = (purpose || '').toUpperCase();
  if (p.includes('BACA') || p.includes('MEMBACA')) {
    return {
      label: 'Membaca Buku',
      tone: 'success',
      Icon: BookOpenText,
    };
  }
  if (p.includes('PINJAM') || p.includes('MEMINJAM')) {
    return {
      label: 'Peminjaman / Pengembalian',
      tone: 'info',
      Icon: BookBookmark,
    };
  }
  if (p.includes('AJAR') || p.includes('PEMBELAJARAN') || p.includes('TUGAS')) {
    return {
      label: 'Pembelajaran / Tugas',
      tone: 'primary',
      Icon: ChalkboardTeacher,
    };
  }
  return {
    label: purpose || 'Kunjungan Umum',
    tone: 'warning',
    Icon: CalendarCheck,
  };
}

export default function AbsensiPage() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [attendances, setAttendances] = useState([]);
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  const statsReveal = useRevealOnScroll(0.05);
  const tableReveal = useRevealOnScroll(0.05);

  useEffect(() => {
    const local = tokenStorage.getUser();
    if (local) {
      setUser({
        id: local.id || 'siswa-1',
        nama: local.nama || local.fullName || local.full_name || local.username || 'Siswa Spenspra',
        peran: local.peran || local.roleName || 'SISWA',
        kelas_atau_jabatan: local.kelas_atau_jabatan || local.className || local.kelas || 'Peserta Didik',
        foto: local.photoUrl || local.foto || null,
        nisn: local.nimNip || local.nisn || '',
      });
    }
  }, []);

  const loadAttendances = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const local = tokenStorage.getUser();
      const studentId = local?.id || '';
      const studentName = local?.nama || local?.fullName || '';

      const res = await attendanceApi.getAttendances(studentId || studentName, '');
      const list = Array.isArray(res) ? res : res?.data || [];

      const userList = list.filter((item) => {
        if (!studentId && !studentName) return true;
        const matchesId = item.member_id && String(item.member_id) === String(studentId);
        const matchesName = item.visitor_name && item.visitor_name.toLowerCase().includes(studentName.toLowerCase());
        const matchesCode = item.member_code && (item.member_code === local?.nimNip || item.member_code === local?.nisn);
        return matchesId || matchesName || matchesCode;
      });

      userList.sort((a, b) => new Date(b.created_at || b.timestamp) - new Date(a.created_at || a.timestamp));
      setAttendances(userList);
    } catch (err) {
      console.error('Gagal memuat log absensi perpustakaan:', err);
      try {
        const stored = localStorage.getItem('perpusdig_visitor_logs');
        if (stored) {
          const parsed = JSON.parse(stored);
          setAttendances(Array.isArray(parsed) ? parsed : []);
        } else {
          setError('Gagal memuat riwayat absensi. Silakan periksa koneksi Anda.');
        }
      } catch {
        setError('Gagal memuat riwayat absensi. Silakan periksa koneksi Anda.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAttendances();
  }, [loadAttendances]);

  const summary = useMemo(() => {
    let readingCount = 0;
    let loanCount = 0;
    attendances.forEach((item) => {
      const p = (item.purpose || item.keperluan || '').toUpperCase();
      if (p.includes('PINJAM') || p.includes('MEMINJAM')) {
        loanCount += 1;
      } else {
        readingCount += 1;
      }
    });
    return {
      total: attendances.length,
      readingCount,
      loanCount,
    };
  }, [attendances]);

  const totalItems = attendances.length;
  const totalPages = Math.ceil(totalItems / pageSize) || 1;
  const paginatedList = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return attendances.slice(start, start + pageSize);
  }, [attendances, currentPage, pageSize]);

  return (
    <div className="min-h-screen flex flex-col justify-between bg-[var(--bg)] text-[var(--text)]">
      <div>
        <Navbar user={user} />

        <main className="page">
          <PageHeader
            badge="Presensi Perpustakaan"
            category="presensi"
            title="Absensi Perpustakaan"
            keyword="Absensi"
            subtitle="Riwayat kunjungan Anda ke perpustakaan SMP Negeri 1 Prambon."
            actions={
              <Button
                variant="secondary"
                size="sm"
                href="/riwayat-kunjungan"
                startIcon={<ClockCounterClockwise size={16} weight="duotone" />}
              >
                Ringkasan Kunjungan
              </Button>
            }
          />

          <section
            ref={statsReveal.ref}
            className={`stats-grid reveal ${statsReveal.visible ? 'is-visible' : ''}`}
          >
            <StatCard
              label="Total Kunjungan"
              value={summary.total}
              hint="Catatan presensi terekam"
              category="presensi"
              loading={loading}
              icon={<CalendarCheck size={24} weight="duotone" />}
            />
            <StatCard
              label="Kunjungan Membaca & Belajar"
              value={summary.readingCount}
              hint="Aktivitas literasi ruang baca"
              category="perpus"
              loading={loading}
              icon={<BookOpenText size={24} weight="duotone" />}
            />
            <StatCard
              label="Peminjaman / Pengembalian"
              value={summary.loanCount}
              hint="Layanan sirkulasi buku"
              category="siswa"
              loading={loading}
              icon={<BookBookmark size={24} weight="duotone" />}
            />
          </section>

          <div
            ref={tableReveal.ref}
            className={`reveal reveal-d1 ${tableReveal.visible ? 'is-visible' : ''}`}
          >
            <Panel
              title="Daftar Presensi Perpustakaan"
              subtitle="Data kehadiran tercatat melalui barcode kartu atau pemindaian wajah."
              icon={<ClockCounterClockwise size={20} weight="duotone" />}
              badges={
                !loading && !error ? (
                  <Badge category="presensi">{totalItems} kunjungan</Badge>
                ) : null
              }
            >
              {loading && (
                <div className="kv-panel">
                  <div className="skeleton h-10 w-full" />
                  {[...Array(5)].map((_, i) => (
                    <div key={i} className="skeleton h-12 w-full" />
                  ))}
                </div>
              )}

              {!loading && error && (
                <Tile tone="danger" className="text-center space-y-4 py-8">
                  <div className="flex justify-center">
                    <span className="tile__icon">
                      <WarningCircle size={24} weight="duotone" />
                    </span>
                  </div>
                  <div className="space-y-1 max-w-md mx-auto">
                    <h3 className="list-title m-0">Gagal Memuat Data</h3>
                    <p className="list-meta m-0">{error}</p>
                  </div>
                  <div className="flex justify-center">
                    <Button
                      variant="primary"
                      onClick={loadAttendances}
                      startIcon={<ArrowClockwise size={16} weight="duotone" />}
                    >
                      Coba Lagi
                    </Button>
                  </div>
                </Tile>
              )}

              {!loading && !error && attendances.length === 0 && (
                <Tile category="presensi" className="text-center space-y-4 py-10">
                  <div className="flex justify-center">
                    <span className="tile__icon">
                      <CalendarCheck size={24} weight="duotone" />
                    </span>
                  </div>
                  <div className="space-y-1 max-w-md mx-auto">
                    <h3 className="list-title m-0">Belum Ada Riwayat Kunjungan</h3>
                    <p className="list-meta m-0">
                      Anda belum memiliki catatan presensi di perpustakaan. Kunjungi perpustakaan dan lakukan presensi di layanan presensi mandiri.
                    </p>
                  </div>
                  <div className="flex justify-center">
                    <Button variant="tone" category="presensi" href="/bibliografi">
                      Jelajahi Katalog Buku
                    </Button>
                  </div>
                </Tile>
              )}

              {!loading && !error && attendances.length > 0 && (
                <div className="space-y-4">
                  <div className="overflow-x-auto rounded-[var(--radius-card)] border border-[var(--border)]">
                    <table className="table">
                      <thead>
                        <tr>
                          <th scope="col" className="w-16 text-center">No</th>
                          <th scope="col">Tanggal</th>
                          <th scope="col" className="text-center">Jam Kunjungan</th>
                          <th scope="col">Keperluan</th>
                          <th scope="col" className="text-center">Metode Presensi</th>
                        </tr>
                      </thead>
                      <tbody>
                        {paginatedList.map((item, index) => {
                          const rowNum = (currentPage - 1) * pageSize + index + 1;
                          const dateRaw = item.created_at || item.timestamp || item.date || item.visit_date;
                          const purposeInfo = getPurposeMeta(item.purpose || item.keperluan);
                          const PurposeIcon = purposeInfo.Icon;
                          const method = (item.method || item.attendance_method || 'BARCODE_SCAN').toUpperCase();
                          const isFace = method.includes('FACE');

                          return (
                            <tr key={item.id || index}>
                              <td className="text-center font-medium text-[var(--text-muted)]">
                                {rowNum}
                              </td>
                              <td className="font-semibold whitespace-nowrap">
                                {formatDateIndo(dateRaw)}
                              </td>
                              <td className="text-center text-[var(--text-muted)] whitespace-nowrap tabular-nums">
                                {formatTimeIndo(dateRaw)} WIB
                              </td>
                              <td>
                                <Badge tone={purposeInfo.tone}>
                                  <PurposeIcon size={14} weight="duotone" />
                                  <span>{purposeInfo.label}</span>
                                </Badge>
                              </td>
                              <td className="text-center whitespace-nowrap">
                                <Badge tone={isFace ? 'primary' : 'warning'}>
                                  {isFace ? (
                                    <>
                                      <Smiley size={14} weight="duotone" />
                                      <span>Scan Wajah</span>
                                    </>
                                  ) : (
                                    <>
                                      <QrCode size={14} weight="duotone" />
                                      <span>Barcode Kartu</span>
                                    </>
                                  )}
                                </Badge>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {totalPages > 1 && (
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                      <p className="hint m-0">
                        Menampilkan <strong>{(currentPage - 1) * pageSize + 1}</strong> -{' '}
                        <strong>{Math.min(currentPage * pageSize, totalItems)}</strong> dari{' '}
                        <strong>{totalItems}</strong> kunjungan
                      </p>
                      <div className="pagination pt-0">
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={currentPage === 1}
                          onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                          aria-label="Halaman sebelumnya"
                          startIcon={<CaretLeft size={14} weight="duotone" />}
                        >
                          Sebelumnya
                        </Button>
                        {(() => {
                          const pages = [];
                          if (totalPages <= 7) {
                            for (let i = 1; i <= totalPages; i += 1) pages.push(i);
                          } else {
                            pages.push(1);
                            let start = Math.max(2, currentPage - 1);
                            let end = Math.min(totalPages - 1, currentPage + 1);
                            if (currentPage <= 3) end = Math.min(totalPages - 1, 4);
                            else if (currentPage >= totalPages - 2) start = Math.max(2, totalPages - 3);
                            if (start > 2) pages.push('...');
                            for (let i = start; i <= end; i += 1) pages.push(i);
                            if (end < totalPages - 1) pages.push('...');
                            pages.push(totalPages);
                          }
                          return pages.map((pageNum, idx) =>
                            pageNum === '...' ? (
                              <span
                                key={`dots-${idx}`}
                                className="pagination-ellipsis"
                                aria-hidden="true"
                              >
                                …
                              </span>
                            ) : (
                              <Button
                                key={pageNum}
                                variant={pageNum === currentPage ? 'primary' : 'secondary'}
                                size="sm"
                                onClick={() => setCurrentPage(pageNum)}
                                aria-current={pageNum === currentPage ? 'page' : undefined}
                                className="pagination-page"
                              >
                                {pageNum}
                              </Button>
                            )
                          );
                        })()}
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={currentPage === totalPages}
                          onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                          aria-label="Halaman berikutnya"
                          endIcon={<CaretRight size={14} weight="duotone" />}
                        >
                          Berikutnya
                        </Button>
                      </div>
                    </div>
                  )}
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
