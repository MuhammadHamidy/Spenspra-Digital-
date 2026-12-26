'use client';

import React from 'react';
import {
  ArrowRight,
  BookOpen,
  Books,
  Calendar,
  CheckCircle,
  Clock,
  Receipt,
  User,
} from '@phosphor-icons/react';
import { Badge, Button, Panel, Tile } from '@/components/ui';

export default function PerpusReceiptScreen({
  lastTransaction,
  countdown,
  handleFullResetToAttendance,
}) {
  return (
    <div className="w-full max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-center py-4">
      {/* Left Column: Gratitude Summary Panel */}
      <Panel className="lg:col-span-6 flex flex-col items-center text-center space-y-4 py-8">
        <Tile category="perpus" className="w-full flex flex-col items-center text-center space-y-4 py-8">
          <div className="relative flex items-center justify-center">
            <span className="tile__icon w-20 h-20" aria-hidden="true">
              <BookOpen size={40} weight="duotone" />
            </span>
          </div>

          <Badge category="perpus">
            <CheckCircle size={14} weight="duotone" aria-hidden="true" />
            <span>TRANSAKSI BERHASIL</span>
          </Badge>

          <div className="space-y-1.5">
            <h2 className="page-title m-0">Terima Kasih!</h2>
            <p className="card-subtitle max-w-sm mx-auto m-0">
              Proses {lastTransaction.type === 'PINJAM' ? 'peminjaman' : 'pengembalian'} buku Anda
              telah berhasil dicatat ke dalam sistem perpustakaan.
            </p>
          </div>
        </Tile>
      </Panel>

      {/* Right Column: Ringkasan Transaksi Card */}
      <Panel
        className="lg:col-span-6 space-y-5"
        title="Ringkasan Transaksi"
        icon={<Receipt size={20} weight="duotone" aria-hidden="true" />}
        badges={
          <Badge category="perpus">
            <CheckCircle size={14} weight="duotone" aria-hidden="true" />
            <span>Selesai</span>
          </Badge>
        }
      >
        {/* 2x2 Grid Info Boxes */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* Box 1: Nama Siswa */}
          <Tile category="siswa" className="p-4 flex items-start gap-3">
            <span className="tile__icon shrink-0" aria-hidden="true">
              <User size={20} weight="duotone" />
            </span>
            <div className="min-w-0">
              <p className="hint uppercase tracking-wider font-semibold m-0">NAMA SISWA</p>
              <p className="list-title truncate mt-0.5 m-0">{lastTransaction.studentName}</p>
            </div>
          </Tile>

          {/* Box 2: Judul Buku */}
          <Tile category="akademik" className="p-4 flex items-start gap-3">
            <span className="tile__icon shrink-0" aria-hidden="true">
              <Books size={20} weight="duotone" />
            </span>
            <div className="min-w-0">
              <p className="hint uppercase tracking-wider font-semibold m-0">JUDUL BUKU</p>
              <p className="list-title line-clamp-2 mt-0.5 leading-snug m-0">
                {lastTransaction.bookTitle}
              </p>
            </div>
          </Tile>

          {/* Box 3: Tanggal Pinjam */}
          <Tile category="perpus" className="p-4 flex items-start gap-3">
            <span className="tile__icon shrink-0" aria-hidden="true">
              <Calendar size={20} weight="duotone" />
            </span>
            <div className="min-w-0">
              <p className="hint uppercase tracking-wider font-semibold m-0">TANGGAL PINJAM</p>
              <p className="list-title tabular-nums mt-0.5 m-0">{lastTransaction.borrowDate}</p>
            </div>
          </Tile>

          {/* Box 4: Tenggat Pengembalian */}
          <Tile category="presensi" className="p-4 flex items-start gap-3">
            <span className="tile__icon shrink-0" aria-hidden="true">
              <Clock size={20} weight="duotone" />
            </span>
            <div className="min-w-0">
              <p className="hint uppercase tracking-wider font-semibold m-0">
                TENGGAT PENGEMBALIAN
              </p>
              <p className="list-title text-[var(--warning)] tabular-nums mt-0.5 m-0">
                {lastTransaction.dueDate}
              </p>
            </div>
          </Tile>
        </div>

        {/* Transaction ID Bar */}
        <div className="kv-panel py-2.5 px-4 text-center">
          <span className="hint font-semibold tracking-wider tabular-nums m-0">
            ID TRANSAKSI: {lastTransaction.transactionId}
          </span>
        </div>

        {/* Action Button: SELESAI & KEMBALI KE AWAL */}
        <div className="space-y-2 pt-1">
          <Button
            variant="primary"
            size="lg"
            onClick={handleFullResetToAttendance}
            endIcon={<ArrowRight size={16} weight="duotone" aria-hidden="true" />}
            className="w-full"
          >
            SELESAI &amp; KEMBALI KE AWAL
          </Button>

          <p className="hint text-center m-0">Tekan tombol di atas jika sudah selesai</p>
        </div>
      </Panel>
    </div>
  );
}
