function normRole(role, user) {
  if (!user) return 'GUEST';
  const r = String(role || user?.peran || user?.roleName || user?.role || '').toUpperCase();
  if (!r || r === 'GUEST') return 'GUEST';
  if (r.includes('PUSTAKAWAN') || r.includes('ADMIN')) return 'PUSTAKAWAN';
  if (r.includes('GURU') || r.includes('WALI') || r.includes('KEPALA')) return 'GURU';
  return 'SISWA';
}

const ROLE_GUIDES = {
  GUEST: {
    roleLabel: 'Pengunjung Umum',
    title: 'Panduan Pengunjung e-Perpustakaan',
    summary:
      'Anda dapat menjelajahi katalog buku (Bibliografi), informasi kegiatan sekolah, serta karya siswa & guru tanpa perlu login.',
    workflows: [
      {
        title: 'Jelajahi Katalog Buku',
        text: 'Gunakan menu Bibliografi atau kolom pencarian untuk menemukan buku berdasarkan judul, penulis, atau kategori.',
      },
      {
        title: 'Lihat Karya Siswa & Guru',
        text: 'Buka menu Karya Siswa untuk membaca poster, buku digital, maupun publikasi literasi sekolah.',
      },
      {
        title: 'Masuk dengan Akun SSO',
        text: 'Siswa, guru, atau pustakawan dapat menekan tombol Masuk untuk memakai fitur Bookmark, Peminjaman, dan Tugas Literasi.',
      },
    ],
    tips: [
      'Fitur Bookmark, Peminjaman Buku, dan Tugas Literasi hanya tersedia setelah masuk dengan akun SSO sekolah.',
    ],
  },
  SISWA: {
    roleLabel: 'Peserta Didik',
    title: 'Panduan Peran Siswa di e-Perpustakaan',
    summary:
      'Temukan buku favorit, simpan bookmark, pinjam buku, kerjakan tugas literasi, dan baca karya tulis teman-teman di sekolah.',
    workflows: [
      {
        title: 'Cari & Simpan Buku (Bookmark)',
        text: 'Jelajahi Bibliografi lalu tandai buku pilihan agar mudah ditemukan kembali di menu Bookmark.',
      },
      {
        title: 'Peminjaman & Tugas Literasi',
        text: 'Pantau riwayat pinjaman beserta tenggat pengembalian, lalu selesaikan ringkasan atau kuis literasi.',
      },
      {
        title: 'Karya Siswa',
        text: 'Baca publikasi karya literasi sekolah atau ajukan karya terbaik Anda melalui guru pembimbing/pustakawan.',
      },
    ],
    tips: [
      'Bawa Kartu Barcode QR dari Portal Siswa saat melakukan kunjungan atau peminjaman mandiri di perpustakaan.',
    ],
  },
  GURU: {
    roleLabel: 'Guru & Pembimbing',
    title: 'Panduan Peran Guru di e-Perpustakaan',
    summary:
      'Pantau presensi kunjungan, simpan referensi ajar di bookmark, kurasi karya siswa, dan koreksi tugas literasi serta kuis baca.',
    workflows: [
      {
        title: 'Koreksi Literasi & Kuis',
        text: 'Buka menu Koreksi Literasi & Kuis untuk meninjau hasil baca dan tugas literasi siswa.',
      },
      {
        title: 'Presensi Kunjungan & Karya',
        text: 'Cek riwayat kunjungan perpustakaan dan tinjau karya siswa & guru yang diterbitkan.',
      },
    ],
    tips: [
      'Gunakan menu profil kanan atas untuk memutar ulang tur halaman kapan saja.',
    ],
  },
  PUSTAKAWAN: {
    roleLabel: 'Pustakawan',
    title: 'Panduan Peran Pustakawan',
    summary:
      'Kelola koleksi buku, anggota, sirkulasi peminjaman, presensi kunjungan, highlight berita slider, serta publikasi karya siswa & guru.',
    workflows: [
      {
        title: 'Panel Pustakawan & Sirkulasi',
        text: 'Layani peminjaman dan pengembalian buku serta pantau stok eksemplar dan keterlambatan.',
      },
      {
        title: 'Berita Slider & Karya',
        text: 'Perbarui slide informasi kegiatan di halaman utama serta input karya poster, buku, atau tulisan siswa dan guru.',
      },
      {
        title: 'Presensi Kunjungan & Laporan',
        text: 'Pantau statistik kunjungan harian/bulanan untuk pelaporan kepada Kepala Sekolah.',
      },
    ],
    tips: [
      'Gunakan sidebar kiri di area Pustakawan untuk berpindah cepat antar modul administrasi.',
    ],
  },
};

export function resolveRoleGuide({ role, user }) {
  const key = normRole(role, user);
  return ROLE_GUIDES[key] || ROLE_GUIDES.GUEST;
}

export function resolveTour({ pathname = '/', role = '', user = null }) {
  const r = normRole(role, user);
  const path = String(pathname || '/').split('?')[0];

  if (
    path === '/login' ||
    path.startsWith('/sso/callback') ||
    path.startsWith('/kiosk') ||
    path.startsWith('/layanan-mandiri')
  ) {
    return null;
  }

  // Area Administrasi Pustakawan (menggunakan Sidebar Admin)
  if (
    path.startsWith('/pustakawan') ||
    path.startsWith('/books') ||
    path.startsWith('/members') ||
    path.startsWith('/visitors') ||
    path.startsWith('/loans')
  ) {
    return {
      pageKey: `perpus-admin-${path}`,
      roleLabel: 'Pustakawan',
      steps: [
        {
          title: 'Navigasi Pustakawan',
          selectors: ['.admin-sidebar', '.app-sidebar', 'aside'],
          description: 'Gunakan sidebar kiri untuk mengakses pengelolaan buku, peminjaman, presensi kunjungan, berita slider, dan akun.',
        },
        {
          title: 'Area Pengelolaan Data',
          selectors: ['.page-header', '.stats-grid', '.card'],
          description: 'Pantau ringkasan perpustakaan, cari data koleksi/anggota, atau tambahkan entri baru dari area ini.',
        },
        {
          title: 'Menu Profil & Ulangi Tur',
          selectors: ['.navbar-trigger'],
          description: 'Klik profil kanan atas untuk membuka Panduan Peran atau mengulang tur halaman ini kapan saja.',
        },
      ],
    };
  }

  // Beranda Publik / Siswa / Guru
  if (path === '/' || path === '/perpus') {
    return {
      pageKey: `perpus-home-${r}`,
      roleLabel: resolveRoleGuide({ role: r, user }).roleLabel,
      steps: [
        {
          title: 'Navigasi e-Perpustakaan',
          selectors: ['#portal-navigation', '.portal-topbar'],
          items: r === 'GUEST'
            ? [
                { label: 'Beranda', text: 'Sorotan berita kegiatan & rekomendasi buku.' },
                { label: 'Bibliografi', text: 'Telusuri katalog koleksi perpustakaan.' },
                { label: 'Karya Siswa', text: 'Baca poster, buku, dan karya literasi sekolah.' },
              ]
            : [
                { label: 'Bibliografi & Bookmark', text: 'Cari koleksi buku dan simpan favorit Anda.' },
                { label: 'Layanan Peran', text: 'Menu menyesuaikan peran Anda (Siswa, Guru, atau Pustakawan).' },
              ],
        },
        {
          title: 'Informasi & Highlight Kegiatan',
          selectors: ['main section', '.hero-banner', '.card'],
          description: 'Slide utama menampilkan pengumuman, berita literasi, serta pencarian cepat koleksi buku.',
        },
        {
          title: r === 'GUEST' ? 'Masuk Akun SSO' : 'Menu Profil & Panduan',
          selectors: ['.portal-topbar button[aria-label="Menu Akun Siswa"]', '.portal-topbar .btn-primary'],
          description: r === 'GUEST'
            ? 'Klik Masuk bila Anda siswa, guru, atau pustakawan untuk membuka fitur Bookmark, Peminjaman, dan Tugas Literasi.'
            : 'Klik ikon profil kanan atas untuk membuka riwayat, Panduan Peran, atau mengulang tur halaman.',
        },
      ],
    };
  }

  return {
    pageKey: `perpus-${path}-${r}`,
    roleLabel: resolveRoleGuide({ role: r, user }).roleLabel,
    steps: [
      {
        title: 'Halaman e-Perpustakaan',
        selectors: ['.page-header', 'h1', 'main section'],
        description: 'Gunakan kolom pencarian, filter, atau tombol aksi di halaman ini untuk menelusuri maupun mengelola data literasi.',
      },
      {
        title: 'Navigasi Utama',
        selectors: ['#portal-navigation', '.portal-topbar'],
        description: 'Kembali ke Beranda, Bibliografi, atau Karya Siswa kapan saja melalui menu navigasi di atas.',
      },
    ],
  };
}
