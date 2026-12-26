'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import {
  ArrowRight,
  Books,
  ChalkboardTeacher,
  Gear,
  GraduationCap,
  QrCode,
  Question,
} from '@phosphor-icons/react';
import { Badge, Button, PageHeader, Panel, Tile } from '@/components/ui';

export default function DocsPage() {
  const [activeSection, setActiveSection] = useState('alur');

  const sections = [
    { id: 'alur', title: '1. Alur Sistem SSO', icon: '🔄' },
    { id: 'guru', title: '2. Panduan Guru & GTK', icon: '👨‍🏫' },
    { id: 'siswa', title: '3. Siswa & Kartu Barcode', icon: '💳' },
    { id: 'admin', title: '4. Panduan Admin Sekolah', icon: '⚙️' },
    { id: 'kepsek', title: '5. Panduan Kepala Sekolah', icon: '🎓' },
    { id: 'faq', title: '6. Kendala & Tanya Jawab', icon: '❓' },
  ];

  return (
    <div className="page space-y-6">
      {/* ──────────────────────────────────────────────────────── */}
      {/* HEADER UTAMA */}
      {/* ──────────────────────────────────────────────────────── */}
      <PageHeader
        badge="📖 Buku Panduan Pengguna (User Manual)"
        category="akademik"
        title="Panduan Operasional & Alur Sistem SSO"
        keyword="Single Sign-On (SSO)"
        subtitle="Petunjuk komprehensif cara pakai ekosistem Single Sign-On (SSO) SMP Negeri 1 Prambon, mencakup autentikasi akun terpadu, integrasi e-Rapor, perpustakaan digital, serta kartu barcode civitas sekolah."
        actions={
          <div className="kv-panel flex sm:flex-col items-center justify-center gap-2 shrink-0">
            <Image
              src="/image/new_logo_prambon.png"
              alt="Logo SMPN 1 Prambon"
              width={56}
              height={56}
              className="shell-brand-logo shrink-0"
              priority
            />
            <div className="text-center">
              <span className="list-title block">SMPN 1 PRAMBON</span>
              <span className="list-meta block">Digital Ecosystem</span>
            </div>
          </div>
        }
      />

      {/* TAB NAVIGASI CEPAT */}
      <div className="tabs">
        {sections.map((sec) => (
          <button
            key={sec.id}
            type="button"
            onClick={() => setActiveSection(sec.id)}
            className={`tab ${activeSection === sec.id ? 'is-active' : ''}`}
          >
            <span>{sec.icon}</span>
            <span>{sec.title}</span>
          </button>
        ))}
      </div>

      {/* ──────────────────────────────────────────────────────── */}
      {/* SECTION 1: ALUR SISTEM TERPADU SSO */}
      {/* ──────────────────────────────────────────────────────── */}
      {activeSection === 'alur' && (
        <Panel
          title="🔄 Alur Kerja Ekosistem Single Sign-On (SSO)"
          subtitle="Prinsip kerja autentikasi terpusat: 1 akun dan 1 kali login untuk semua aplikasi sekolah."
          icon={<ArrowRight size={20} weight="duotone" />}
          className="space-y-6"
        >
          {/* FLOW STEPS VISUAL */}
          <div className="grid gap-4 md:grid-cols-4">
            <div className="kv-panel space-y-2">
              <Badge tone="primary" className="self-start">Langkah 1</Badge>
              <h3 className="list-title">Masuk Portal SSO</h3>
              <p className="list-meta">
                Pengguna (Guru / Admin / Siswa) membuka portal utama SSO dan memasukkan Username serta Password akun.
              </p>
            </div>

            <div className="kv-panel space-y-2">
              <Badge tone="info" className="self-start">Langkah 2</Badge>
              <h3 className="list-title">Validasi & Token Sesi</h3>
              <p className="list-meta">
                Server SSO memvalidasi kredensial dan menerbitkan cookie sesi terenkripsi yang berlaku di semua subdomain sekolah.
              </p>
            </div>

            <div className="kv-panel space-y-2">
              <Badge tone="success" className="self-start">Langkah 3</Badge>
              <h3 className="list-title">Akses Multi-Aplikasi</h3>
              <p className="list-meta">
                Pengguna bebas membuka aplikasi e-Rapor, Perpustakaan, atau Absensi tanpa perlu memasukkan password lagi.
              </p>
            </div>

            <div className="kv-panel space-y-2">
              <Badge tone="warning" className="self-start">Langkah 4</Badge>
              <h3 className="list-title">Sinkronisasi Data</h3>
              <p className="list-meta">
                Perubahan profil, kata sandi, atau rombel di Data Master otomatis tersinkron ke semua subsistem terkait.
              </p>
            </div>
          </div>

          {/* DIAGRAM LAYANAN */}
          <div className="kv-panel space-y-4">
            <h3 className="list-title">
              Peta Aplikasi dalam Ekosistem Spenspra:
            </h3>
            <div className="grid gap-3 sm:grid-cols-3">
              <Tile category="sso" className="space-y-2">
                <Badge category="sso">🔐 Portal Utama SSO</Badge>
                <p className="list-meta">Pusat autentikasi, manajemen data civitas, dan kartu identitas barcode.</p>
                <Badge category="sso" useToneVar>Port :3000 / sso.domain</Badge>
              </Tile>

              <Tile category="rapor" className="space-y-2">
                <Badge category="rapor">📊 Sistem e-Rapor</Badge>
                <p className="list-meta">Pengelolaan nilai rapor, capaian kompetensi, rombel, dan cetak lembar rapor.</p>
                <Badge category="rapor" useToneVar>Port :3001 / rapor.domain</Badge>
              </Tile>

              <Tile category="perpus" className="space-y-2">
                <Badge category="perpus">📚 Perpustakaan Digital</Badge>
                <p className="list-meta">Katalog buku, transaksi sirkulasi peminjaman, dan scan barcode kartu siswa.</p>
                <Badge category="perpus" useToneVar>Port :3002 / perpus.domain</Badge>
              </Tile>
            </div>
          </div>
        </Panel>
      )}

      {/* ──────────────────────────────────────────────────────── */}
      {/* SECTION 2: PANDUAN GURU & GTK */}
      {/* ──────────────────────────────────────────────────────── */}
      {activeSection === 'guru' && (
        <Panel
          title="👨‍🏫 Panduan Penggunaan untuk Guru & Tenaga Kependidikan"
          subtitle="Langkah-langkah login, mengelola akun, dan mengakses portal e-Rapor."
          icon={<ChalkboardTeacher size={20} weight="duotone" />}
          className="space-y-6"
        >
          <div className="space-y-4">
            <div className="kv-panel space-y-2">
              <h3 className="list-title">1. Cara Mendapatkan Akun Login</h3>
              <p className="list-meta">
                Data master guru secara otomatis menjadi akun login SSO Anda. Kredensial akun terdiri dari:
              </p>
              <ul className="list-disc pl-5 space-y-1 list-meta">
                <li><strong>Username:</strong> Nomor Induk Pegawai (NIP) Anda. Jika tidak memiliki NIP, username dibuat dari nama Anda (contoh: <Badge category="akademik">etik_masrufah</Badge>).</li>
                <li><strong>Password:</strong> Ditentukan langsung oleh Admin Sekolah atau default sesuai NIP/Username Anda.</li>
                <li>Admin dapat mengirimkan kredensial resmi melalui WhatsApp atau Email Anda.</li>
              </ul>
            </div>

            <div className="kv-panel space-y-2">
              <h3 className="list-title">2. Masuk ke Sistem (Login)</h3>
              <ol className="list-decimal pl-5 space-y-1 list-meta">
                <li>Buka halaman login SSO SMPN 1 Prambon.</li>
                <li>Ketikkan Username dan Password Anda pada form yang tersedia.</li>
                <li>Gunakan tombol icon mata (👁️) jika ingin memastikan ketikan kata sandi sudah benar.</li>
                <li>Klik tombol <strong>Masuk Portal</strong>.</li>
              </ol>
            </div>

            <div className="kv-panel space-y-2">
              <h3 className="list-title">3. Mengakses e-Rapor</h3>
              <p className="list-meta">
                Setelah berhasil login di SSO, Anda dapat langsung mengklik menu atau kartu <strong>e-Rapor SMPN 1 Prambon</strong>. Sistem akan langsung mengenali identitas Anda tanpa memerlukan login ulang.
              </p>
            </div>

            <div className="kv-panel space-y-2">
              <h3 className="list-title">4. Mengubah Password & Profil Mandiri</h3>
              <p className="list-meta">
                Untuk keamanan akun, Anda disarankan mengubah kata sandi berkala:
              </p>
              <ol className="list-decimal pl-5 space-y-1 list-meta">
                <li>Klik menu <strong>Profil Pengguna</strong> di sidebar kiri atau avatar di pojok kanan atas.</li>
                <li>Pada tab <strong>Ubah Kata Sandi</strong>, masukkan kata sandi baru yang mudah Anda ingat.</li>
                <li>Klik <strong>Simpan Perubahan</strong>. Kata sandi baru akan langsung aktif di seluruh aplikasi.</li>
              </ol>
            </div>
          </div>
        </Panel>
      )}

      {/* ──────────────────────────────────────────────────────── */}
      {/* SECTION 3: PANDUAN SISWA & BARCODE */}
      {/* ──────────────────────────────────────────────────────── */}
      {activeSection === 'siswa' && (
        <Panel
          title="💳 Panduan Identitas Siswa & Kartu Barcode Terpadu"
          subtitle="Pemanfaatan kartu barcode siswa untuk presensi dan layanan perpustakaan digital sekolah."
          icon={<QrCode size={20} weight="duotone" />}
          className="space-y-6"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="kv-panel space-y-3">
              <h3 className="list-title">🏷️ Format Barcode Token Sekolah</h3>
              <p className="list-meta">
                Setiap siswa SMPN 1 Prambon memiliki Barcode Token unik berformat:
              </p>
              <Tile category="barcode" className="text-center font-bold">
                PRAMBON-[HASH-IDENTITAS-32-CHAR]
              </Tile>
              <p className="hint">
                Token ini diterbitkan otomatis saat siswa terdaftar di data master dan tidak akan tertukar antar siswa.
              </p>
            </div>

            <div className="kv-panel space-y-3">
              <h3 className="list-title">⚡ Fungsi & Pemanfaatan Barcode</h3>
              <ul className="list-disc pl-4 space-y-1.5 list-meta">
                <li><strong>Presensi Harian / Kelas:</strong> Cukup dekatkan kartu ke scanner barcode USB atau kamera scanner.</li>
                <li><strong>Peminjaman Buku Perpustakaan:</strong> Petugas perpustakaan men-scan barcode siswa untuk mencatat peminjaman tanpa mengetik manual.</li>
                <li><strong>Login Kiosk Siswa:</strong> Akses mandiri informasi akademik dan riwayat bacaan.</li>
              </ul>
            </div>
          </div>

          <div className="alert alert-info space-y-1">
            <h3 className="list-title">🖨️ Cara Cetak Kartu Barcode Siswa (Untuk Admin):</h3>
            <p className="list-meta">
              Buka menu <strong>Kartu QR / Barcode</strong> di sidebar. Anda dapat mencetak kartu siswa per kelas atau seluruh sekolah. Tersedia opsi ukuran kertas cetak standar seperti <strong>A4</strong> dan <strong>F4</strong> dengan format tata letak rapi, logo resmi sekolah, dan barcode beresolusi tinggi.
            </p>
          </div>
        </Panel>
      )}

      {/* ──────────────────────────────────────────────────────── */}
      {/* SECTION 4: PANDUAN ADMIN SEKOLAH */}
      {/* ──────────────────────────────────────────────────────── */}
      {activeSection === 'admin' && (
        <Panel
          title="⚙️ Panduan Operasional Admin Sekolah"
          subtitle="Pengelolaan penuh data master, akun guru, kata sandi, dan periode akademik."
          icon={<Gear size={20} weight="duotone" />}
          className="space-y-6"
        >
          <div className="space-y-4">
            {/* Item 1 */}
            <div className="kv-panel space-y-2">
              <h3 className="list-title">1. Manajemen Data Master Guru & Akun Login Terpadu</h3>
              <p className="list-meta">
                Data guru di Data Master secara langsung menjadi akun login SSO:
              </p>
              <ul className="list-disc pl-5 space-y-1 list-meta">
                <li><strong>Melihat Kata Sandi:</strong> Pada tabel guru, klik tombol mata (👁️) di kolom <em>Akun Login SSO</em> untuk melihat password guru secara langsung.</li>
                <li><strong>Mengatur Kata Sandi:</strong> Klik tombol <strong>🔑 Atur Sandi</strong> pada baris guru untuk mengganti kata sandi secara instan tanpa perlu masuk ke database.</li>
                <li><strong>Membagikan Akun:</strong> Klik tombol <strong>✉️ Kirim Akun</strong> untuk mengirimkan detail username & password kepada guru via WhatsApp, Email, atau menyalin teks format siap kirim.</li>
                <li><strong>Guru Tanpa NIP:</strong> Guru tanpa NIP tetap dapat dibuatkan akun dengan aman; sistem akan otomatis menghasilkan username dari nama guru.</li>
              </ul>
            </div>

            {/* Item 2 */}
            <div className="kv-panel space-y-2">
              <h3 className="list-title">2. Pengaturan Periode Akademik (T.A & Semester)</h3>
              <p className="list-meta">
                Pada tab <strong>T.A & Semester</strong> di Data Master:
              </p>
              <ul className="list-disc pl-5 space-y-1 list-meta">
                <li>Admin dapat mengganti status periode aktif antara <strong>Semester Ganjil</strong> atau <strong>Semester Genap</strong>.</li>
                <li>Dapat mengatur Standar KKM Sekolah (misal: 75) dan rentang tanggal mulai/selesai semester.</li>
                <li>Penggantian periode di SSO otomatis memperbarui acuan nilai e-Rapor dan absensi di seluruh sistem secara real-time.</li>
              </ul>
            </div>

            {/* Item 3 */}
            <div className="kv-panel space-y-2">
              <h3 className="list-title">3. Import Data Massal dari Excel</h3>
              <p className="list-meta">
                Gunakan menu <strong>Import Excel</strong> di sidebar untuk mengunggah ratusan data siswa atau guru sekaligus melalui file template <Badge category="akademik">.xlsx</Badge>. Sistem akan otomatis memvalidasi kolom dan menyinkronkan token barcode.
              </p>
            </div>

            {/* Item 4 */}
            <div className="kv-panel space-y-2">
              <h3 className="list-title">4. Pemantauan Jejak Audit (Audit Log)</h3>
              <p className="list-meta">
                Setiap aktivitas krusial seperti login pengguna, perubahan kata sandi, pergantian semester, dan modifikasi data tercatat rapi di menu <strong>Audit Log</strong> untuk transparansi dan audit keamanan IT sekolah.
              </p>
            </div>
          </div>
        </Panel>
      )}

      {/* ──────────────────────────────────────────────────────── */}
      {/* SECTION 5: PANDUAN KEPALA SEKOLAH (SUPERVISI EKSEKUTIF) */}
      {/* ──────────────────────────────────────────────────────── */}
      {activeSection === 'kepsek' && (
        <Panel
          title="🎓 Panduan Fitur & Supervisi Kepala Sekolah"
          subtitle="Wewenang dan alur penggunaan sistem bagi Kepala Sekolah SMP Negeri 1 Prambon."
          icon={<GraduationCap size={20} weight="duotone" />}
          className="space-y-6"
        >
          <div className="space-y-4">
            <div className="kv-panel space-y-2">
              <h3 className="list-title">1. Peran & Wewenang Kepala Sekolah dalam Sistem</h3>
              <p className="list-meta">
                Kepala Sekolah memegang peran <strong>Supervisi Eksekutif</strong> (Executive Oversight).
                Kepala Sekolah tidak dibebani input data teknis harian, melainkan fokus pada:
              </p>
              <ul className="list-disc pl-5 space-y-1 list-meta">
                <li>Pengawasan capaian mutu akademik seluruh rombongan belajar (Kelas VII, VIII, IX).</li>
                <li>Monitoring ketepatan waktu penginputan nilai rapor oleh seluruh guru mapel dan wali kelas.</li>
                <li>Pengesahan rapor secara resmi dengan <strong>Tanda Tangan Digital</strong> sebelum cetak massal.</li>
                <li>Evaluasi sirkulasi literasi perpustakaan dan kehadiran siswa.</li>
              </ul>
            </div>

            <div className="kv-panel space-y-2">
              <h3 className="list-title">2. Alur Pengesahan Rapor (Tanda Tangan Digital Resmi)</h3>
              <ol className="list-decimal pl-5 space-y-1 list-meta">
                <li>Masuk ke Portal SSO menggunakan akun Kepala Sekolah, lalu klik <strong>e-Rapor Spenspra</strong>.</li>
                <li>Pilih menu <strong>Supervisi & Pengesahan Rapor</strong> di sidebar e-Rapor.</li>
                <li>Periksa rekapitulasi nilai seluruh kelas apakah sudah berstatus 100% lengkap.</li>
                <li>Klik tombol <strong>Bubuhi Tanda Tangan Digital</strong>, masukkan catatan/pesan pimpinan, dan konfirmasi.</li>
                <li>Sistem secara otomatis menyematkan tanda tangan dan NIP Kepala Sekolah ke seluruh lembar rapor siswa dalam format 3 kolom pengesahan resmi.</li>
              </ol>
            </div>

            <div className="kv-panel space-y-2">
              <h3 className="list-title">3. Monitoring Nilai Guru Secara Real-Time</h3>
              <p className="list-meta">
                Melalui dashboard monitoring e-Rapor, Kepala Sekolah dapat melihat matriks progres penginputan nilai per mata pelajaran.
                Jika terdapat guru yang belum menyelesaikan penilaian menjelang batas waktu, sistem menyediakan ringkasan nama guru dan kelas yang bersangkutan untuk tindak lanjut cepat.
              </p>
            </div>
          </div>
        </Panel>
      )}

      {/* ──────────────────────────────────────────────────────── */}
      {/* SECTION 6: KENDALA & FAQ */}
      {/* ──────────────────────────────────────────────────────── */}
      {activeSection === 'faq' && (
        <Panel
          title="❓ Solusi Kendala & Pertanyaan Umum (FAQ)"
          subtitle="Panduan penanganan cepat bila terjadi kendala saat menggunakan sistem SSO."
          icon={<Question size={20} weight="duotone" />}
          className="space-y-6"
        >
          <div className="space-y-4">
            <div className="kv-panel space-y-1.5">
              <h4 className="list-title">
                Q: Guru lupa kata sandi login, bagaimana cara mengatasinya?
              </h4>
              <p className="list-meta">
                <strong>Jawab:</strong> Hubungi Admin Sekolah. Admin dapat membuka menu <strong>Data Master &gt; Guru & GTK</strong>, mencari nama guru yang bersangkutan, lalu mengklik tombol <strong>🔑 Atur Sandi</strong> untuk mengatur ulang kata sandi.
              </p>
            </div>

            <div className="kv-panel space-y-1.5">
              <h4 className="list-title">
                Q: Saat membuka e-Rapor atau Perpustakaan, mengapa diminta login kembali?
              </h4>
              <p className="list-meta">
                <strong>Jawab:</strong> Hal ini biasanya terjadi jika cookie sesi kedaluwarsa atau peramban (browser) memblokir third-party cookies. Solusinya: buka portal utama SSO terlebih dahulu, pastikan Anda dalam status login, lalu klik tautan aplikasi tujuan.
              </p>
            </div>

            <div className="kv-panel space-y-1.5">
              <h4 className="list-title">
                Q: Scanner barcode tidak merespons saat memindai kartu siswa?
              </h4>
              <p className="list-meta">
                <strong>Jawab:</strong> Pastikan kabel scanner USB terhubung dengan baik atau lensa kamera bersih. Pastikan pula kartu barcode dicetak dengan jelas (tidak buram/terpotong). Jika token rusak, admin dapat mencetak ulang kartu dari menu <em>Kartu QR / Barcode</em>.
              </p>
            </div>

            <div className="kv-panel space-y-1.5">
              <h4 className="list-title">
                Q: Bagaimana jika seorang guru belum memiliki NIP resmi?
              </h4>
              <p className="list-meta">
                <strong>Jawab:</strong> Field NIP bersifat opsional. Admin dapat mengosongkan NIP saat menambah atau mengedit guru. Sistem secara otomatis membuatkan username unik dari nama guru (misal: <em>ahmad_subandi</em>).
              </p>
            </div>
          </div>
        </Panel>
      )}

      {/* FOOTER BANTUAN */}
      <Panel
        title="Butuh bantuan teknis lebih lanjut?"
        subtitle="Tim IT SMP Negeri 1 Prambon siap membantu pengelolaan ekosistem digital sekolah."
        icon={<Books size={20} weight="duotone" />}
        action={
          <>
            <Button href="/admin/master-data" variant="primary" size="sm">
              Buka Data Master
            </Button>
            <Button href="/" variant="secondary" size="sm">
              Kembali ke Dashboard
            </Button>
          </>
        }
      />
    </div>
  );
}
