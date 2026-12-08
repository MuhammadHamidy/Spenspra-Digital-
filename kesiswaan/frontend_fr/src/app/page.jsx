'use client';

import React from 'react';
import Link from 'next/link';
import AppShell, { useKesiswaanAuth } from '@/components/AppShell';
import {
  buildSsoLoginUrl,
  canManagePlotting,
  isPrincipalRole,
  isStudentRole,
} from '@/lib/tokenStorage';

export default function KesiswaanHomePage() {
  const { user, role, loading } = useKesiswaanAuth();
  const isSiswa = isStudentRole(role);
  const isKepsek = isPrincipalRole(role);
  const canBKPanel = canManagePlotting(role) && !isKepsek;

  return (
    <AppShell>
      <div className="kesiswaan-page space-y-6">
        <section className="rounded-2xl border border-[#E5E7EB] bg-white p-6 sm:p-8 shadow-xs space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#EDEAF5] text-[#30264F] border border-[#B9B0D2] text-[11px] font-bold">
            <span className="w-2 h-2 rounded-full bg-[#4B3B78]" />
            <span>Microservice Standalone · kesiswaan.spenspra.com</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold text-[#172033] tracking-tight">
            Sistem Layanan Kesiswaan, Perangkat Ajar, Presensi &amp; BK
          </h1>
          <p className="text-xs sm:text-sm text-[#667085] max-w-3xl leading-relaxed">
            Ruang kerja terpadu SMP Negeri 1 Prambon untuk manajemen Ketertiban &amp; Prestasi, Bimbingan Konseling, Perangkat Pembelajaran (RPP, Modul Ajar, CP/TP/ATP), serta Presensi Digital (Jurnal JP, Guru Piket, QR Kelas, dan Rekap WA Orang Tua).
          </p>

          {!loading && !user && (
            <div className="pt-2">
              <a
                href={buildSsoLoginUrl('/')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#4B3B78] text-xs font-bold text-white hover:bg-[#3D2E66]"
              >
                Masuk dengan Akun SSO Spenspra →
              </a>
            </div>
          )}
        </section>

        {isKepsek && (
          <section className="rounded-xl border border-[#F9DD82] bg-[#FFF6D6] p-4 text-xs text-[#5C4305]">
            <p className="font-bold mb-1">Kebijakan Privasi Konseling BK Aktif</p>
            <p>
              Sebagai Kepala Sekolah, Anda memiliki akses penuh memantau katalog &amp; rekapitulasi Ketertiban serta Prestasi siswa. Demi menjaga kerahasiaan kode etik Bimbingan Konseling, percakapan AI siswa, jadwal booking, dan catatan konseling individu dibatasi khusus untuk Guru BK pembina dan siswa bersangkutan.
            </p>
          </section>
        )}

        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-[14px] border border-[#E5E7EB] bg-white p-5 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#FFF6D6] text-[#5C4305] border border-[#F9DD82]">
                Ketertiban &amp; Prestasi
              </span>
              <h2 className="text-base font-bold text-[#172033]">Katalog Poin, Pelanggaran &amp; Prestasi</h2>
              <p className="text-xs text-[#667085] leading-relaxed">
                Kelola bobot pelanggaran resmi, rekam pelanggaran &amp; peringatan otomatis Wali Kelas, serta verifikasi sertifikat prestasi siswa.
              </p>
            </div>
            {user ? (
              <Link
                href="/ketertiban"
                className="inline-flex justify-center px-4 py-2 rounded-lg bg-[#4B3B78] text-xs font-bold text-white hover:bg-[#3D2E66]"
              >
                Buka Ketertiban &amp; Prestasi →
              </Link>
            ) : (
              <a
                href={buildSsoLoginUrl('/ketertiban')}
                className="inline-flex justify-center px-4 py-2 rounded-lg border border-[#E5E7EB] text-xs font-semibold text-[#172033] hover:bg-[#F8F9FC]"
              >
                Masuk untuk Mengakses
              </a>
            )}
          </div>

          {!isKepsek && (
            <div className="rounded-[14px] border border-[#E5E7EB] bg-white p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#E4F1F8] text-[#183A4B] border border-[#A8CBDD]">
                  Asisten Bot AI &amp; Booking BK
                </span>
                <h2 className="text-base font-bold text-[#172033]">Ruang Konseling Siswa</h2>
                <p className="text-xs text-[#667085] leading-relaxed">
                  Konsultasi awal aman dengan Bot AI BK (dilengkapi Crisis Filter 0-token), jadwalkan pertemuan tatap muka dengan Guru BK kelasmu, dan baca Resume resmi.
                </p>
              </div>
              {user ? (
                <Link
                  href="/bk/konseling"
                  className="inline-flex justify-center px-4 py-2 rounded-lg bg-[#4F8FBB] text-xs font-bold text-white hover:bg-[#3A759E]"
                >
                  {isSiswa ? 'Mulai Konseling Sekarang →' : 'Buka Ruang Konseling →'}
                </Link>
              ) : (
                <a
                  href={buildSsoLoginUrl('/bk/konseling')}
                  className="inline-flex justify-center px-4 py-2 rounded-lg border border-[#E5E7EB] text-xs font-semibold text-[#172033] hover:bg-[#F8F9FC]"
                >
                  Masuk sebagai Siswa / Guru BK
                </a>
              )}
            </div>
          )}

          {(!user || canBKPanel) && (
            <div className="rounded-[14px] border border-[#E5E7EB] bg-white p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#F7FCF9] text-[#2E7D5B] border border-[#B8DEC9]">
                  Guru BK &amp; Admin Kesiswaan
                </span>
                <h2 className="text-base font-bold text-[#172033]">Panel Guru BK &amp; Plotting Rombel</h2>
                <p className="text-xs text-[#667085] leading-relaxed">
                  Atur 1-to-1 pembina Guru BK per rombel, tangani antrian booking &amp; alert darurat siswa, serta tulis catatan privat konselor vs resume siswa.
                </p>
              </div>
              {user ? (
                <Link
                  href="/bk/panel"
                  className="inline-flex justify-center px-4 py-2 rounded-lg bg-[#2E7D5B] text-xs font-bold text-white hover:bg-[#236348]"
                >
                  Buka Panel Guru BK →
                </Link>
              ) : (
                <a
                  href={buildSsoLoginUrl('/bk/panel')}
                  className="inline-flex justify-center px-4 py-2 rounded-lg border border-[#E5E7EB] text-xs font-semibold text-[#172033] hover:bg-[#F8F9FC]"
                >
                  Masuk sebagai Guru BK / Admin
                </a>
              )}
            </div>
          )}

          {(!user || !isSiswa) && (
            <>
              <div className="rounded-[14px] border border-[#E5E7EB] bg-white p-5 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#EDEAF5] text-[#30264F] border border-[#B9B0D2]">
                    Kurikulum &amp; RPP
                  </span>
                  <h2 className="text-base font-bold text-[#172033]">Perangkat Pembelajaran &amp; Monitoring</h2>
                  <p className="text-xs text-[#667085] leading-relaxed">
                    Susun RPP, Modul Ajar, CP/TP/ATP, RPE/Prota/Promes dengan asisten AI, ekspor DOCX, dan checklist monitoring guru.
                  </p>
                </div>
                {user ? (
                  <div className="flex flex-wrap gap-2">
                    <Link
                      href="/kurikulum/perangkat"
                      className="inline-flex justify-center px-4 py-2 rounded-lg bg-[#4B3B78] text-xs font-bold text-white hover:bg-[#3D2E66]"
                    >
                      Buka Perangkat Ajar →
                    </Link>
                    <Link
                      href="/kurikulum/monitoring"
                      className="inline-flex justify-center px-3 py-2 rounded-lg border border-[#E5E7EB] text-xs font-semibold text-[#172033] hover:bg-[#F8F9FC]"
                    >
                      Monitoring
                    </Link>
                  </div>
                ) : (
                  <a
                    href={buildSsoLoginUrl('/kurikulum/perangkat')}
                    className="inline-flex justify-center px-4 py-2 rounded-lg border border-[#E5E7EB] text-xs font-semibold text-[#172033] hover:bg-[#F8F9FC]"
                  >
                    Masuk sebagai Pendidik
                  </a>
                )}
              </div>

              <div className="rounded-[14px] border border-[#E5E7EB] bg-white p-5 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#E4F1F8] text-[#183A4B] border border-[#A8CBDD]">
                    Presensi &amp; Jurnal JP
                  </span>
                  <h2 className="text-base font-bold text-[#172033]">Presensi Mengajar &amp; Jadwal Piket</h2>
                  <p className="text-xs text-[#667085] leading-relaxed">
                    Catat presensi siswa per jam pelajaran, isi jurnal mengajar terhubung modul ajar, dan aktifkan mode Guru Piket harian.
                  </p>
                </div>
                {user ? (
                  <div className="flex flex-wrap gap-2">
                    <Link
                      href="/presensi/jurnal"
                      className="inline-flex justify-center px-4 py-2 rounded-lg bg-[#4F8FBB] text-xs font-bold text-white hover:bg-[#3A759E]"
                    >
                      Buka Jurnal JP →
                    </Link>
                    <Link
                      href="/presensi/jadwal-piket"
                      className="inline-flex justify-center px-3 py-2 rounded-lg border border-[#E5E7EB] text-xs font-semibold text-[#172033] hover:bg-[#F8F9FC]"
                    >
                      Jadwal &amp; Piket
                    </Link>
                  </div>
                ) : (
                  <a
                    href={buildSsoLoginUrl('/presensi/jurnal')}
                    className="inline-flex justify-center px-4 py-2 rounded-lg border border-[#E5E7EB] text-xs font-semibold text-[#172033] hover:bg-[#F8F9FC]"
                  >
                    Masuk untuk Mengakses
                  </a>
                )}
              </div>

              <div className="rounded-[14px] border border-[#E5E7EB] bg-white p-5 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#F7FCF9] text-[#2E7D5B] border border-[#B8DEC9]">
                    QR Kelas &amp; WA Orang Tua
                  </span>
                  <h2 className="text-base font-bold text-[#172033]">Presensi QR &amp; Rekap WA Ortu</h2>
                  <p className="text-xs text-[#667085] leading-relaxed">
                    Jalankan pemindaian kartu QR siswa per sesi kelas serta kirim ringkasan kehadiran harian ke WhatsApp orang tua.
                  </p>
                </div>
                {user ? (
                  <div className="flex flex-wrap gap-2">
                    <Link
                      href="/attendance"
                      className="inline-flex justify-center px-4 py-2 rounded-lg bg-[#2E7D5B] text-xs font-bold text-white hover:bg-[#236348]"
                    >
                      Presensi QR →
                    </Link>
                    <Link
                      href="/presensi/wa-ortu"
                      className="inline-flex justify-center px-3 py-2 rounded-lg border border-[#E5E7EB] text-xs font-semibold text-[#172033] hover:bg-[#F8F9FC]"
                    >
                      Rekap WA Ortu
                    </Link>
                  </div>
                ) : (
                  <a
                    href={buildSsoLoginUrl('/attendance')}
                    className="inline-flex justify-center px-4 py-2 rounded-lg border border-[#E5E7EB] text-xs font-semibold text-[#172033] hover:bg-[#F8F9FC]"
                  >
                    Masuk untuk Mengakses
                  </a>
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </AppShell>
  );
}
