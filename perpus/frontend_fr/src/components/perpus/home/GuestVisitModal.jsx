'use client';

import React, { useState } from 'react';
import { UserPlus, WarningCircle, X } from '@phosphor-icons/react';
import { Button } from '@/components/ui';
import { berandaApi } from '@/lib/features/beranda/berandaApi';

export default function GuestVisitModal({ isOpen, onClose, onSuccess }) {
  const [namaTamu, setNamaTamu] = useState('');
  const [asalTamu, setAsalTamu] = useState('');
  const [keperluan, setKeperluan] = useState('Kunjungan Dinas / Umum');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!namaTamu.trim() || !asalTamu.trim()) {
      setErrorMsg('Nama dan asal instansi wajib diisi');
      return;
    }

    try {
      setLoading(true);
      setErrorMsg(null);
      await berandaApi.catatKunjungan({
        keperluan: 'TAMU',
        nama_tamu: namaTamu.trim(),
        asal_tamu: asalTamu.trim(),
      });
      setNamaTamu('');
      setAsalTamu('');
      onSuccess?.('Buku tamu berhasil diisi. Selamat datang di Perpustakaan SMPN 1 Prambon!');
      onClose();
    } catch (err) {
      setErrorMsg(err.message || 'Gagal menyimpan data tamu');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="modal-overlay"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="guest-visit-modal-title"
    >
      <div className="modal modal-sm" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className="panel-head__icon bg-[var(--success-soft)] text-[var(--success)]"
              aria-hidden="true"
            >
              <UserPlus size={20} weight="duotone" />
            </span>
            <div className="min-w-0">
              <h3 id="guest-visit-modal-title" className="card-title m-0">
                Buku Tamu Kunjungan
              </h3>
              <p className="modal-subtitle m-0">Pengunjung Luar Sekolah</p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={onClose}
            aria-label="Tutup"
            className="btn-icon shrink-0"
          >
            <X size={18} weight="duotone" aria-hidden="true" />
          </Button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            {errorMsg && (
              <div className="alert alert-danger" role="alert">
                <WarningCircle
                  size={18}
                  weight="duotone"
                  className="shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="field">
              <label htmlFor="guest-nama" className="label required">
                Nama Lengkap
              </label>
              <input
                id="guest-nama"
                type="text"
                required
                value={namaTamu}
                onChange={(e) => setNamaTamu(e.target.value)}
                placeholder="Contoh: Bpk. Suryanto, M.Pd"
                className="input"
              />
            </div>

            <div className="field">
              <label htmlFor="guest-asal" className="label required">
                Asal Instansi / Lembaga
              </label>
              <input
                id="guest-asal"
                type="text"
                required
                value={asalTamu}
                onChange={(e) => setAsalTamu(e.target.value)}
                placeholder="Contoh: Dinas Pendidikan / Universitas / Umum"
                className="input"
              />
            </div>

            <div className="field">
              <label htmlFor="guest-keperluan" className="label">
                Tujuan / Keperluan
              </label>
              <select
                id="guest-keperluan"
                value={keperluan}
                onChange={(e) => setKeperluan(e.target.value)}
                className="select"
              >
                <option value="Kunjungan Dinas / Umum">Kunjungan Dinas / Studi Banding</option>
                <option value="Riset / Penelitian">Riset / Penelitian</option>
                <option value="Donasi / Kerjasama Buku">Donasi / Kerjasama Literasi</option>
                <option value="Lainnya">Lainnya</option>
              </select>
            </div>
          </div>

          <div className="modal-foot">
            <Button type="button" variant="secondary" onClick={onClose} disabled={loading}>
              Batal
            </Button>
            <Button type="submit" variant="primary" loading={loading} disabled={loading}>
              {loading ? 'Menyimpan...' : 'Kirim Presensi Tamu'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
