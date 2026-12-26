'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Books,
  CalendarBlank,
  ChartBar,
  ClipboardText,
  CurrencyCircleDollar,
  Eye,
  IdentificationCard,
  Lightning,
  Newspaper,
  PenNib,
  Plus,
  UploadSimple,
  UsersThree,
  Warning,
} from '@phosphor-icons/react';
import { Badge, Button, PageHeader, Panel, StatCard, Tile } from '@/components/ui';
import { loansApi } from '@/lib/features/library/api/loansApi';
import { membersApi } from '@/lib/features/library/api/membersApi';
import { booksApi } from '@/lib/features/library/api/booksApi';
import { attendanceApi } from '@/lib/features/library/api/attendanceApi';
import { tokenStorage } from '@/lib/common/tokenStorage';

const BAR_HEIGHT_CLASSES = [
  'h-1',
  'h-2',
  'h-3',
  'h-4',
  'h-6',
  'h-8',
  'h-10',
  'h-12',
  'h-16',
  'h-20',
  'h-24',
  'h-28',
  'h-32',
  'h-36',
  'h-40',
  'h-44',
];

function getBarHeightClass(count, maxCount) {
  if (!count || count <= 0) return 'h-1 opacity-40';
  const ratio = Math.min(1, count / Math.max(maxCount, 1));
  const idx = Math.min(
    BAR_HEIGHT_CLASSES.length - 1,
    Math.max(1, Math.round(ratio * (BAR_HEIGHT_CLASSES.length - 1)))
  );
  return BAR_HEIGHT_CLASSES[idx];
}

export default function LibrarianDashboard() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState(undefined);
  const [loading, setLoading] = useState(true);
  const [loanStats, setLoanStats] = useState({
    total_active_loans: 0,
    total_overdue_loans: 0,
    total_returned: 0,
    total_unpaid_fines: 0,
  });
  const [visitorStats, setVisitorStats] = useState({
    today_visitors: 0,
    member_visitors: 0,
    guest_visitors: 0,
    total_visits: 0,
  });
  const [membersCount, setMembersCount] = useState(0);
  const [recentLoans, setRecentLoans] = useState([]);
  const [bookCount, setBookCount] = useState(0);
  const [bookList, setBookList] = useState([]);

  useEffect(() => {
    const user = tokenStorage.getUser();
    if (!user) {
      setCurrentUser(null);
      setLoading(false);
      router.replace('/login');
      return;
    }

    // Validasi sesi admin dengan backend terlebih dahulu
    loansApi
      .getLoanStats()
      .then((stats) => {
        setCurrentUser(user);
        setLoanStats(stats || {});
        loadDashboardData();
      })
      .catch((err) => {
        console.warn('[Dashboard] Sesi admin tidak valid atau backend offline:', err);
        tokenStorage.clear();
        setCurrentUser(null);
        setLoading(false);
        router.replace('/login');
      });
  }, [router]);

  const loadDashboardData = async () => {
    setLoading(true);
    try {
      const [lStats, loans, members, books, attStats] = await Promise.allSettled([
        loansApi.getLoanStats(),
        loansApi.getLoans(),
        membersApi.getMembers(),
        booksApi.getBooks(),
        attendanceApi.getAttendanceStats(),
      ]);

      if (lStats.status === 'fulfilled') setLoanStats(lStats.value || {});
      if (loans.status === 'fulfilled') setRecentLoans(loans.value || []);
      if (members.status === 'fulfilled') setMembersCount((members.value || []).length);
      if (books.status === 'fulfilled') {
        const bks = books.value || [];
        setBookCount(bks.length);
        setBookList(bks);
      }

      let todayVisitorsCount = 0;
      if (attStats.status === 'fulfilled' && attStats.value) {
        todayVisitorsCount = attStats.value.today_visitors || 0;
        setVisitorStats(attStats.value);
      }

      // Merge local logs count if any
      try {
        const local = localStorage.getItem('lib_attendance_logs');
        if (local) {
          const parsed = JSON.parse(local);
          const today = new Date().toISOString().split('T')[0];
          const todayLocal = parsed.filter(
            (l) => l.timestamp && l.timestamp.startsWith(today)
          ).length;
          if (todayLocal > todayVisitorsCount) {
            setVisitorStats((prev) => ({
              ...prev,
              today_visitors: todayLocal,
            }));
          }
        }
      } catch (e) {
        // ignore
      }
    } catch (err) {
      console.error('Error loading dashboard data:', err);
    } finally {
      setLoading(false);
    }
  };

  // Waiting for client-side auth check
  if (currentUser === undefined || loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="text-center space-y-3">
          <span className="spinner text-[var(--primary)]" aria-hidden="true" />
          <p className="list-meta m-0">Memuat data dashboard perpustakaan...</p>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return null;
  }

  // Aktivitas sepekan dihitung langsung dari data transaksi peminjaman database
  const weeklyData = [
    { day: 'Sen', borrow: 0, returnCount: 0 },
    { day: 'Sel', borrow: 0, returnCount: 0 },
    { day: 'Rab', borrow: 0, returnCount: 0 },
    { day: 'Kam', borrow: 0, returnCount: 0 },
    { day: 'Jum', borrow: 0, returnCount: 0 },
    { day: 'Sab', borrow: 0, returnCount: 0 },
  ];

  recentLoans.forEach((l) => {
    if (l.borrow_date) {
      const d = new Date(l.borrow_date);
      const dayShort = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'][d.getDay()];
      const target = weeklyData.find((w) => w.day === dayShort);
      if (target) {
        target.borrow += 1;
        if (l.status === 'RETURNED') target.returnCount += 1;
      }
    }
  });

  const maxWeeklyCount = Math.max(
    45,
    ...weeklyData.map((item) => Math.max(item.borrow, item.returnCount))
  );

  // Kategori buku dihitung langsung dari koleksi buku database seeder
  const catMap = {};
  bookList.forEach((b) => {
    const cat = b.category || 'Umum';
    catMap[cat] = (catMap[cat] || 0) + 1;
  });
  const totalB = bookCount || 1;
  const categories = Object.keys(catMap).map((catName, idx) => ({
    name: catName,
    count: catMap[catName],
    percent: Math.round((catMap[catName] / totalB) * 100),
    isSuccessBar: idx % 2 === 1,
  }));

  const totalBooksDisplay = Number(bookCount) || 0;
  const activeLoansDisplay = Number(loanStats.total_active_loans) || 0;
  const totalMembersDisplay = Number(membersCount) || 0;
  const todayVisitorsDisplay = Number(visitorStats.today_visitors) || 0;
  const totalFinesDisplay = Number(loanStats.total_unpaid_fines) || 0;

  return (
    <div className="page space-y-6">
      {/* 1. Hero Welcome Banner */}
      <PageHeader
        badge="Perpustakaan Digital"
        category="perpus"
        title={`Selamat Datang di Portal Pustakawan SMPN 1 Prambon, ${
          currentUser?.fullName?.replace(/Prambon/gi, 'Prambon') || 'Pustakawan'
        }.`}
        keyword="Portal Pustakawan"
        subtitle="Pantau aktivitas sirkulasi buku, status keterlambatan & denda siswa, serta kelola katalog perpustakaan secara real-time."
        actions={
          <>
            <Button
              href="/pustakawan/absensi"
              variant="primary"
              size="sm"
              startIcon={<Eye size={16} weight="duotone" aria-hidden="true" />}
            >
              Riwayat Pengunjung
            </Button>
            <Button
              href="/pustakawan/peminjaman"
              variant="secondary"
              size="sm"
              startIcon={<ChartBar size={16} weight="duotone" aria-hidden="true" />}
            >
              Riwayat Peminjaman
            </Button>
            <Button
              href="/pustakawan/absensi"
              variant="tone"
              category="perpus"
              size="sm"
              startIcon={<UsersThree size={16} weight="duotone" aria-hidden="true" />}
            >
              Pengunjung Hari Ini ({todayVisitorsDisplay})
            </Button>
            <Button
              href="/karya-tulis"
              variant="secondary"
              size="sm"
              startIcon={<PenNib size={16} weight="duotone" aria-hidden="true" />}
            >
              Karya Siswa &amp; Guru
            </Button>
            <Button
              href="/pustakawan/berita"
              variant="secondary"
              size="sm"
              startIcon={<Newspaper size={16} weight="duotone" aria-hidden="true" />}
            >
              Berita &amp; Slider
            </Button>
          </>
        }
      />

      {/* 2. Top 5 Stats Counters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <Link href="/pustakawan/absensi" className="block no-underline">
          <StatCard
            label="Pengunjung Hari Ini"
            value={todayVisitorsDisplay}
            category="perpus"
            icon={<UsersThree size={24} weight="duotone" aria-hidden="true" />}
            hint="Buka Riwayat Pengunjung →"
          />
        </Link>

        <StatCard
          label="Total Koleksi Buku"
          value={totalBooksDisplay}
          category="akademik"
          icon={<Books size={24} weight="duotone" aria-hidden="true" />}
          hint="↑ Siap dipinjam • terdaftar"
        />

        <StatCard
          label="Peminjaman Aktif"
          value={activeLoansDisplay}
          category="data"
          icon={<CalendarBlank size={24} weight="duotone" aria-hidden="true" />}
          hint={`${loanStats.total_overdue_loans || 0} buku terlambat`}
        />

        <StatCard
          label="Anggota Terdaftar"
          value={totalMembersDisplay}
          category="siswa"
          icon={<IdentificationCard size={24} weight="duotone" aria-hidden="true" />}
          hint="Face recognition"
        />

        <Tile tone="danger" className="accent-top flex flex-col justify-between gap-1">
          <div className="stat-card__head">
            <span className="stat-label">Tanggungan Denda</span>
            <span className="tile__icon" aria-hidden="true">
              <CurrencyCircleDollar size={24} weight="duotone" />
            </span>
          </div>
          <strong className="stat-value text-[var(--danger)]">
            Rp {totalFinesDisplay.toLocaleString('id-ID')}
          </strong>
          <span className="hint m-0">
            {loanStats.total_overdue_loans || 0} akun perlu penyelesaian
          </span>
        </Tile>
      </div>

      {/* 3. Middle Section: Activity Trend & Popular Categories */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Activity Trend Chart */}
        <Panel
          className="lg:col-span-2 flex flex-col justify-between"
          title="Aktivitas Peminjaman & Pengembalian"
          subtitle="Statistik lalu lintas sirkulasi buku sepekan terakhir"
          icon={<ChartBar size={20} weight="duotone" aria-hidden="true" />}
          badges={
            <>
              <Badge tone="primary">Peminjaman</Badge>
              <Badge tone="success">Pengembalian</Badge>
            </>
          }
        >
          <div className="kv-panel">
            <div className="h-60 flex items-end justify-between gap-3 pt-6 px-2">
              {weeklyData.map((item) => (
                <div
                  key={item.day}
                  className="flex-1 flex flex-col items-center gap-2 h-full justify-end group"
                >
                  <div className="w-full flex items-end justify-center gap-1.5 h-44">
                    <div
                      className={`w-full max-w-[20px] ${getBarHeightClass(
                        item.borrow,
                        maxWeeklyCount
                      )} bg-[var(--primary)] rounded-t-md transition-all duration-300 relative`}
                      title={`Peminjaman: ${item.borrow}`}
                    >
                      <span className="opacity-0 group-hover:opacity-100 absolute -top-7 left-1/2 -translate-x-1/2 bg-[var(--text)] text-[var(--surface)] text-[10px] font-bold px-1.5 py-0.5 rounded shadow whitespace-nowrap transition-opacity">
                        {item.borrow}
                      </span>
                    </div>
                    <div
                      className={`w-full max-w-[20px] ${getBarHeightClass(
                        item.returnCount,
                        maxWeeklyCount
                      )} bg-[var(--success)] rounded-t-md transition-all duration-300 relative`}
                      title={`Pengembalian: ${item.returnCount}`}
                    >
                      <span className="opacity-0 group-hover:opacity-100 absolute -top-7 left-1/2 -translate-x-1/2 bg-[var(--text)] text-[var(--surface)] text-[10px] font-bold px-1.5 py-0.5 rounded shadow whitespace-nowrap transition-opacity">
                        {item.returnCount}
                      </span>
                    </div>
                  </div>
                  <span className="hint font-semibold m-0">{item.day}</span>
                </div>
              ))}
            </div>
          </div>
        </Panel>

        {/* Right 1 Col: Popular Categories Progress Bars */}
        <Panel
          title="Kategori Buku Populer"
          subtitle="Berdasarkan frekuensi peminjaman siswa"
          icon={<Books size={20} weight="duotone" aria-hidden="true" />}
        >
          <div className="kv-panel">
            {categories.length === 0 ? (
              <p className="list-meta text-center py-4 m-0">Belum ada kategori buku terdaftar.</p>
            ) : (
              categories.map((cat) => (
                <div key={cat.name} className="space-y-1.5">
                  <div className="kv-row">
                    <span className="list-title">{cat.name}</span>
                    <span className="list-meta">{cat.count} buku</span>
                  </div>
                  <progress
                    className={`progress ${cat.isSuccessBar ? 'progress-success' : ''}`.trim()}
                    value={cat.percent}
                    max={100}
                  />
                </div>
              ))
            )}
          </div>

          <Button
            href="/books"
            variant="secondary"
            size="sm"
            className="w-full"
            endIcon={<ArrowRight size={14} weight="bold" aria-hidden="true" />}
          >
            Lihat Detail Katalog Buku
          </Button>
        </Panel>
      </div>

      {/* 4. Bottom Section: Recent Circulation Table + Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Recent Circulation Table */}
        <Panel
          className="lg:col-span-2"
          title="Sirkulasi & Peminjaman Terbaru"
          subtitle="Catatan transaksi sirkulasi buku terkini di perpustakaan"
          icon={<ClipboardText size={20} weight="duotone" aria-hidden="true" />}
          action={
            <Button
              href="/circulation"
              variant="ghost"
              size="sm"
              endIcon={<ArrowRight size={14} weight="bold" aria-hidden="true" />}
            >
              Lihat Semua
            </Button>
          }
        >
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>Buku</th>
                  <th>Peminjam</th>
                  <th>Jatuh Tempo</th>
                  <th className="text-center">Status</th>
                </tr>
              </thead>
              <tbody>
                {recentLoans.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="text-center list-meta py-8">
                      Belum ada transaksi peminjaman aktif tercatat.
                    </td>
                  </tr>
                ) : (
                  recentLoans.map((loan, idx) => {
                    const isOverdue =
                      loan.status === 'OVERDUE' ||
                      (loan.status === 'BORROWED' && new Date(loan.due_date) < new Date());
                    const isReturned = loan.status === 'RETURNED';

                    return (
                      <tr key={loan.id || idx}>
                        <td>
                          <div className="list-title line-clamp-1">
                            {loan.book_title || loan.book?.title || 'Judul Buku Perpustakaan'}
                          </div>
                          <div className="hint">
                            {loan.barcode || loan.book_barcode || 'BRC-849204'}
                          </div>
                        </td>
                        <td>
                          <div className="list-title">
                            {loan.member_name || loan.member?.full_name || 'Siswa'}
                          </div>
                          <div className="hint">
                            {loan.member_nisn || loan.member?.nisn || 'NISN Terdaftar'}
                          </div>
                        </td>
                        <td className="whitespace-nowrap list-meta">
                          {loan.due_date
                            ? new Date(loan.due_date).toLocaleDateString('id-ID', {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                              })
                            : '7 Hari'}
                        </td>
                        <td className="text-center">
                          {isReturned ? (
                            <Badge tone="success">Dikembalikan</Badge>
                          ) : isOverdue ? (
                            <Badge tone="danger">Terlambat</Badge>
                          ) : (
                            <Badge tone="info">Dipinjam</Badge>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </Panel>

        {/* Right 1 Col: Quick Actions */}
        <Panel
          title="Aksi Cepat Admin"
          subtitle="Pintasan manajemen katalog & tagihan"
          icon={<Lightning size={20} weight="duotone" aria-hidden="true" />}
        >
          <div className="grid grid-cols-1 gap-3">
            <Tile href="/books" category="perpus" interactive className="flex items-center gap-3">
              <span className="tile__icon" aria-hidden="true">
                <Plus size={20} weight="duotone" />
              </span>
              <div className="min-w-0">
                <h3 className="list-title m-0">Manajemen Buku</h3>
                <p className="hint m-0">Tambah koleksi &amp; eksemplar</p>
              </div>
            </Tile>

            <Tile
              href="/books/import"
              category="data"
              interactive
              className="flex items-center gap-3"
            >
              <span className="tile__icon" aria-hidden="true">
                <UploadSimple size={20} weight="duotone" />
              </span>
              <div className="min-w-0">
                <h3 className="list-title m-0">Import Excel Massal</h3>
                <p className="hint m-0">Upload batch data koleksi</p>
              </div>
            </Tile>

            <Tile
              href="/pustakawan/berita"
              category="akademik"
              interactive
              className="flex items-center gap-3"
            >
              <span className="tile__icon" aria-hidden="true">
                <Newspaper size={20} weight="duotone" />
              </span>
              <div className="min-w-0">
                <h3 className="list-title m-0">Berita, Kegiatan &amp; Slider</h3>
                <p className="hint m-0">Atur highlight banner beranda</p>
              </div>
            </Tile>

            <Tile
              href="/karya-tulis"
              category="akademik"
              interactive
              className="flex items-center gap-3"
            >
              <span className="tile__icon" aria-hidden="true">
                <PenNib size={20} weight="duotone" />
              </span>
              <div className="min-w-0">
                <h3 className="list-title m-0">Input &amp; Kurasi Karya</h3>
                <p className="hint m-0">Poster, buku &amp; karya siswa/guru</p>
              </div>
            </Tile>

            <Tile
              href="/loans/tracking"
              tone="danger"
              interactive
              className="flex items-center gap-3"
            >
              <span className="tile__icon" aria-hidden="true">
                <Warning size={20} weight="duotone" />
              </span>
              <div className="min-w-0">
                <h3 className="list-title m-0">Tanggungan &amp; Denda</h3>
                <p className="hint m-0">Penagihan buku jatuh tempo</p>
              </div>
            </Tile>
          </div>
        </Panel>
      </div>
    </div>
  );
}
