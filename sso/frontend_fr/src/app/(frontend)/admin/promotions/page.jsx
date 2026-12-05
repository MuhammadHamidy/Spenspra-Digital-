'use client';

import React, { useEffect, useMemo, useRef, useState, Suspense } from 'react';
import { accountApiAdapter } from '@/lib/features/auth/infrastructure/accountApiAdapter';
import { classApiAdapter } from '@/lib/features/classes/infrastructure/classApiAdapter';
import { promotionApi } from '@/lib/features/promotions/promotionApi';
import ConfirmModal from '@/components/ConfirmModal';
import Button from '@/components/Button';

const ACTION_OPTIONS = [
  { value: 'PROMOTED', label: 'Naik Kelas (PROMOTED)' },
  { value: 'RETAINED', label: 'Tinggal Kelas (RETAINED)' },
  { value: 'GRADUATED', label: 'Lulus / Alumni (GRADUATED)' },
  { value: 'TRANSFERRED_OUT', label: 'Mutasi Keluar (TRANSFERRED_OUT)' },
];

const ACTION_BADGE = {
  PROMOTED: 'bg-primary-100 text-primary-800 border-primary-300',
  RETAINED: 'bg-accent-100 text-accent-1000 border-accent-300',
  GRADUATED: 'bg-success-50 text-success-800 border-success-300',
  TRANSFERRED_OUT: 'bg-danger-50 text-danger-500 border-danger-300',
};

function computeNextAcademicYear(fromYear) {
  const parts = String(fromYear || '').split('/');
  if (parts.length === 2) {
    const a = parseInt(parts[0], 10);
    const b = parseInt(parts[1], 10);
    if (!Number.isNaN(a) && !Number.isNaN(b)) {
      return `${a + 1}/${b + 1}`;
    }
  }
  const y = new Date().getFullYear();
  return `${y}/${y + 1}`;
}

function ClassPromotionsContent() {
  const [activeTab, setActiveTab] = useState('mapping'); // 'mapping' | 'history'
  const [fromAcademicYear, setFromAcademicYear] = useState('2025/2026');
  const [toAcademicYear, setToAcademicYear] = useState('2026/2027');
  const [notes, setNotes] = useState('');

  const [classes, setClasses] = useState([]);
  const [items, setItems] = useState([]);
  const [sourceClassFilter, setSourceClassFilter] = useState('ALL');
  const [search, setSearch] = useState('');

  const [dryRunResult, setDryRunResult] = useState(null);
  const [batches, setBatches] = useState([]);
  const [selectedBatchDetail, setSelectedBatchDetail] = useState(null);

  const [loadingMap, setLoadingMap] = useState(false);
  const [loadingDryRun, setLoadingDryRun] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [loadingBatches, setLoadingBatches] = useState(false);
  const [notice, setNotice] = useState(null);
  const fileInputRef = useRef(null);

  const [confirmState, setConfirmState] = useState({
    isOpen: false,
    title: '',
    message: '',
    confirmText: 'Ya, Lanjutkan',
    isDanger: false,
    onConfirm: null,
  });

  const showNotice = (text, tone = 'success') => {
    setNotice({ text, tone });
    setTimeout(() => setNotice(null), 5000);
  };

  useEffect(() => {
    accountApiAdapter
      .getAcademicPeriod()
      .then((p) => {
        if (p?.year) {
          setFromAcademicYear(p.year);
          setToAcademicYear(computeNextAcademicYear(p.year));
        }
      })
      .catch(() => {});

    classApiAdapter
      .getAll()
      .then((list) => setClasses(Array.isArray(list) ? list : []))
      .catch(() => setClasses([]));
  }, []);

  const loadAutoMap = async () => {
    setLoadingMap(true);
    setDryRunResult(null);
    try {
      const mapped = await promotionApi.autoMap({
        from_academic_year: fromAcademicYear,
        to_academic_year: toAcademicYear,
        source_class: sourceClassFilter === 'ALL' ? '' : sourceClassFilter,
      });
      setItems(mapped);
      showNotice(`Berhasil menyusun pemetaan otomatis untuk ${mapped.length} siswa aktif.`);
    } catch (err) {
      showNotice(err?.message || 'Gagal memuat daftar siswa auto-map.', 'error');
    } finally {
      setLoadingMap(false);
    }
  };

  const loadBatches = async () => {
    setLoadingBatches(true);
    try {
      const list = await promotionApi.listBatches();
      setBatches(list);
    } catch (err) {
      showNotice(err?.message || 'Gagal memuat riwayat batch.', 'error');
    } finally {
      setLoadingBatches(false);
    }
  };

  useEffect(() => {
    loadAutoMap();
    loadBatches();
  }, []);

  const sourceClassOptions = useMemo(() => {
    const set = new Set();
    items.forEach((it) => {
      if (it.from_class_name) set.add(it.from_class_name);
    });
    return ['ALL', ...Array.from(set).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))];
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((it) => {
      if (sourceClassFilter !== 'ALL' && it.from_class_name !== sourceClassFilter) return false;
      if (!q) return true;
      return (
        String(it.student_name || '').toLowerCase().includes(q) ||
        String(it.student_nisn || '').toLowerCase().includes(q) ||
        String(it.from_class_name || '').toLowerCase().includes(q) ||
        String(it.to_class_name || '').toLowerCase().includes(q)
      );
    });
  }, [items, sourceClassFilter, search]);

  const updateItemRow = (studentId, patch) => {
    setDryRunResult(null);
    setItems((prev) =>
      prev.map((row) => {
        if (row.student_sso_id !== studentId) return row;
        const next = { ...row, ...patch };
        if (patch.action === 'GRADUATED' || patch.action === 'TRANSFERRED_OUT') {
          next.to_class_name = '';
        } else if (patch.action === 'RETAINED' && !next.to_class_name) {
          next.to_class_name = row.from_class_name;
        }
        return next;
      })
    );
  };

  const handleDownloadTemplate = async () => {
    try {
      await promotionApi.downloadTemplateExcel(fromAcademicYear, toAcademicYear);
      showNotice('Template Excel pemetaan kenaikan kelas berhasil diunduh.');
    } catch (err) {
      showNotice(err?.message || 'Gagal mengunduh template Excel.', 'error');
    }
  };

  const handleUploadExcel = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoadingMap(true);
    setDryRunResult(null);
    try {
      const parsed = await promotionApi.uploadMappingExcel(file);
      const uploadedItems = Array.isArray(parsed?.items) ? parsed.items : [];
      if (uploadedItems.length === 0) {
        showNotice('Tidak ada baris siswa valid di file Excel.', 'error');
        return;
      }
      const byId = new Map(uploadedItems.map((u) => [u.student_sso_id, u]));
      setItems((prev) => {
        if (prev.length === 0) return uploadedItems;
        const merged = prev.map((row) => byId.get(row.student_sso_id) || row);
        const existingIds = new Set(prev.map((r) => r.student_sso_id));
        uploadedItems.forEach((u) => {
          if (!existingIds.has(u.student_sso_id)) merged.push(u);
        });
        return merged;
      });
      const warnNote = parsed?.warnings?.length ? ` (${parsed.warnings.length} peringatan NISN)` : '';
      showNotice(`Berhasil memuat ${uploadedItems.length} pemetaan siswa dari Excel${warnNote}.`);
    } catch (err) {
      showNotice(err?.message || 'Gagal membaca file Excel pemetaan.', 'error');
    } finally {
      setLoadingMap(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDryRun = async () => {
    if (items.length === 0) {
      showNotice('Muat pemetaan siswa terlebih dahulu.', 'error');
      return;
    }
    setLoadingDryRun(true);
    try {
      const preview = await promotionApi.dryRun({
        from_academic_year: fromAcademicYear,
        to_academic_year: toAcademicYear,
        notes,
        items,
      });
      setDryRunResult(preview);
      showNotice(
        preview?.can_execute
          ? 'Pratinjau (dry-run) valid dan siap diterapkan.'
          : 'Terdapat kesalahan pemetaan pada pratinjau. Periksa daftar error.',
        preview?.can_execute ? 'success' : 'error'
      );
    } catch (err) {
      showNotice(err?.message || 'Gagal menjalankan dry-run kenaikan kelas.', 'error');
    } finally {
      setLoadingDryRun(false);
    }
  };

  const handleConfirmExecute = () => {
    if (!dryRunResult?.can_execute) {
      showNotice('Jalankan Pratinjau (Dry-Run) dan pastikan bebas error terlebih dahulu.', 'error');
      return;
    }
    setConfirmState({
      isOpen: true,
      title: 'Terapkan Kenaikan Kelas & Kode Kelas Baru?',
      message: `Proses ini memetakan ${dryRunResult.total_promoted} siswa naik kelas, ${dryRunResult.total_retained} tinggal kelas, ${dryRunResult.total_graduated} lulus alumni, dan ${dryRunResult.total_mutated} mutasi dari T.A ${fromAcademicYear} ke ${toAcademicYear}. QR Barcode & NISN tetap sama.`,
      confirmText: 'Ya, Terapkan Sekarang',
      isDanger: false,
      onConfirm: async () => {
        setConfirmState((prev) => ({ ...prev, isOpen: false }));
        setExecuting(true);
        try {
          await promotionApi.execute({
            from_academic_year: fromAcademicYear,
            to_academic_year: toAcademicYear,
            notes,
            items,
          });
          setDryRunResult(null);
          showNotice('Kenaikan kelas & penyesuaian kode kelas berhasil diterapkan ke seluruh ekosistem!');
          await Promise.all([loadAutoMap(), loadBatches()]);
          setActiveTab('history');
        } catch (err) {
          showNotice(err?.message || 'Gagal mengeksekusi kenaikan kelas.', 'error');
        } finally {
          setExecuting(false);
        }
      },
    });
  };

  const handleOpenBatchDetail = async (batchId) => {
    try {
      const detail = await promotionApi.getBatchDetail(batchId);
      setSelectedBatchDetail(detail);
    } catch (err) {
      showNotice(err?.message || 'Gagal memuat detail batch.', 'error');
    }
  };

  const handleRollbackBatch = (batch) => {
    setConfirmState({
      isOpen: true,
      title: 'Rollback Batch Kenaikan Kelas?',
      message: `Yakin mengembalikan seluruh siswa pada batch T.A ${batch.from_academic_year} → ${batch.to_academic_year} ke kode kelas & status sebelumnya?`,
      confirmText: 'Ya, Rollback Batch',
      isDanger: true,
      onConfirm: async () => {
        setConfirmState((prev) => ({ ...prev, isOpen: false }));
        try {
          await promotionApi.rollback(batch.id);
          showNotice('Batch kenaikan kelas berhasil di-rollback ke kondisi semula.');
          await Promise.all([loadBatches(), loadAutoMap()]);
        } catch (err) {
          showNotice(err?.message || 'Gagal melakukan rollback batch.', 'error');
        }
      },
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-lg border border-neutral-300 bg-white p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-primary-100 text-primary-800 border border-primary-300">
              Identitas &amp; SSO · FR-12
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-success-50 text-success-800 border border-success-300">
              QR Barcode &amp; Arsip Nilai Tetap Utuh
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-neutral-1000">
            Manajemen Kenaikan Kelas &amp; Penyesuaian Kode Kelas
          </h1>
          <p className="text-xs sm:text-sm text-neutral-700">
            Kelola perpindahan tingkat (Auto-Map), perombakan rombel acak via UI/Excel, tinggal kelas, kelulusan alumni, pratinjau dry-run, dan rollback batch.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('mapping')}
            className={`px-3.5 py-2 rounded-md text-xs font-bold cursor-pointer transition ${
              activeTab === 'mapping'
                ? 'bg-primary-500 text-white'
                : 'bg-neutral-100 text-neutral-700 border border-neutral-300'
            }`}
          >
            Pemetaan Kenaikan
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('history');
              loadBatches();
            }}
            className={`px-3.5 py-2 rounded-md text-xs font-bold cursor-pointer transition ${
              activeTab === 'history'
                ? 'bg-primary-500 text-white'
                : 'bg-neutral-100 text-neutral-700 border border-neutral-300'
            }`}
          >
            Riwayat Batch ({batches.length})
          </button>
        </div>
      </div>

      {notice && (
        <div
          className={`rounded-[10px] border p-3.5 text-xs font-semibold ${
            notice.tone === 'error'
              ? 'border-danger-300 bg-danger-50 text-danger-500'
              : 'border-success-300 bg-success-50 text-success-800'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* TAB 1: PEMETAAN & DRY-RUN */}
      {activeTab === 'mapping' && (
        <>
          {/* Konfigurasi Periode & Aksi Massal */}
          <div className="rounded-lg border border-neutral-300 bg-white p-5 shadow-xs space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-neutral-1000 mb-1">Tahun Ajaran Asal</label>
                <input
                  type="text"
                  value={fromAcademicYear}
                  onChange={(e) => setFromAcademicYear(e.target.value)}
                  className="w-full rounded-md border border-neutral-300 px-3 py-2 text-xs text-neutral-1000 font-semibold"
                  placeholder="2025/2026"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-neutral-1000 mb-1">Tahun Ajaran Tujuan</label>
                <input
                  type="text"
                  value={toAcademicYear}
                  onChange={(e) => setToAcademicYear(e.target.value)}
                  className="w-full rounded-md border border-neutral-300 px-3 py-2 text-xs text-neutral-1000 font-semibold"
                  placeholder="2026/2027"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-neutral-1000 mb-1">Catatan Batch (Opsional)</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-md border border-neutral-300 px-3 py-2 text-xs text-neutral-1000"
                  placeholder="Misal: Kenaikan & Rombak Rombel T.A 2026/2027"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-neutral-300 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="primary" size="sm" onClick={loadAutoMap} disabled={loadingMap}>
                  {loadingMap ? 'Memuat...' : 'Auto-Map Massal'}
                </Button>
                <Button variant="outline" size="sm" onClick={handleDownloadTemplate}>
                  Unduh Template Excel
                </Button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls"
                  onChange={handleUploadExcel}
                  className="hidden"
                />
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={loadingMap}
                >
                  Upload Excel Rombak Rombel
                </Button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button variant="secondary" size="sm" onClick={handleDryRun} disabled={loadingDryRun || items.length === 0}>
                  {loadingDryRun ? 'Memeriksa...' : '1. Pratinjau (Dry-Run)'}
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleConfirmExecute}
                  disabled={executing || !dryRunResult?.can_execute}
                >
                  {executing ? 'Menerapkan...' : '2. Terapkan Kenaikan Kelas'}
                </Button>
              </div>
            </div>
          </div>

          {/* Panel Pratinjau Dry-Run */}
          {dryRunResult && (
            <div className="rounded-lg border border-primary-300 bg-primary-50 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-neutral-1000">
                  Hasil Pratinjau (Dry-Run) — {dryRunResult.from_academic_year} → {dryRunResult.to_academic_year}
                </h2>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-bold border ${
                    dryRunResult.can_execute
                      ? 'bg-success-50 text-success-800 border-success-300'
                      : 'bg-danger-50 text-danger-500 border-danger-300'
                  }`}
                >
                  {dryRunResult.can_execute ? 'Siap Diterapkan' : `${dryRunResult.errors?.length || 0} Error Ditemukan`}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-md border border-neutral-300 bg-white p-3">
                  <p className="text-[11px] text-neutral-700">Naik Kelas</p>
                  <p className="text-xl font-bold text-primary-500">{dryRunResult.total_promoted}</p>
                </div>
                <div className="rounded-md border border-neutral-300 bg-white p-3">
                  <p className="text-[11px] text-neutral-700">Tinggal Kelas</p>
                  <p className="text-xl font-bold text-accent-1000">{dryRunResult.total_retained}</p>
                </div>
                <div className="rounded-md border border-neutral-300 bg-white p-3">
                  <p className="text-[11px] text-neutral-700">Lulus / Alumni</p>
                  <p className="text-xl font-bold text-success-500">{dryRunResult.total_graduated}</p>
                </div>
                <div className="rounded-md border border-neutral-300 bg-white p-3">
                  <p className="text-[11px] text-neutral-700">Mutasi Keluar</p>
                  <p className="text-xl font-bold text-danger-500">{dryRunResult.total_mutated}</p>
                </div>
              </div>

              {Object.keys(dryRunResult.target_class_counts || {}).length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-bold text-neutral-1000">Distribusi Siswa per Kode Kelas Tujuan:</p>
                  <div className="flex flex-wrap gap-1.5">
                    {Object.entries(dryRunResult.target_class_counts)
                      .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
                      .map(([cls, cnt]) => (
                        <span
                          key={cls}
                          className="px-2.5 py-1 rounded-sm text-xs font-semibold bg-white border border-neutral-300 text-neutral-1000"
                        >
                          {cls}: <strong>{cnt}</strong>
                        </span>
                      ))}
                  </div>
                </div>
              )}

              {Array.isArray(dryRunResult.warnings) && dryRunResult.warnings.length > 0 && (
                <div className="rounded-md border border-accent-300 bg-accent-100 p-3 text-xs text-accent-1000 space-y-1">
                  {dryRunResult.warnings.map((w, i) => (
                    <p key={i}>• {w}</p>
                  ))}
                </div>
              )}

              {Array.isArray(dryRunResult.errors) && dryRunResult.errors.length > 0 && (
                <div className="rounded-md border border-danger-300 bg-danger-50 p-3 text-xs text-danger-500 space-y-1">
                  {dryRunResult.errors.slice(0, 10).map((err, i) => (
                    <p key={i}>• {err}</p>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Filter & Tabel Pemetaan */}
          <div className="rounded-lg border border-neutral-300 bg-white shadow-xs overflow-hidden">
            <div className="p-4 border-b border-neutral-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-neutral-100">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={sourceClassFilter}
                  onChange={(e) => setSourceClassFilter(e.target.value)}
                  className="rounded-md border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold text-neutral-1000"
                >
                  {sourceClassOptions.map((c) => (
                    <option key={c} value={c}>
                      {c === 'ALL' ? `Semua Rombel (${items.length} Siswa)` : `Kelas ${c}`}
                    </option>
                  ))}
                </select>
                <span className="text-xs text-neutral-700">
                  Menampilkan <strong>{filteredItems.length}</strong> siswa
                </span>
              </div>
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama, NISN, atau kelas..."
                className="w-full sm:w-64 rounded-md border border-neutral-300 bg-white px-3 py-2 text-xs text-neutral-1000"
              />
            </div>

            <div className="overflow-x-auto max-h-135">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-neutral-100 text-neutral-700 border-b border-neutral-300 sticky top-0 z-10">
                  <tr>
                    <th className="px-4 py-3 font-bold">NISN</th>
                    <th className="px-4 py-3 font-bold">Nama Siswa</th>
                    <th className="px-3 py-3 font-bold">Kelas Asal</th>
                    <th className="px-3 py-3 font-bold">Status Pemetaan</th>
                    <th className="px-4 py-3 font-bold">Kode Kelas Baru</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-300">
                  {filteredItems.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-10 text-center text-neutral-700">
                        Tidak ada siswa aktif yang cocok dengan filter saat ini.
                      </td>
                    </tr>
                  ) : (
                    filteredItems.map((row) => (
                      <tr key={row.student_sso_id} className="hover:bg-primary-50">
                        <td className="px-4 py-2.5 font-mono text-neutral-700">{row.student_nisn || '-'}</td>
                        <td className="px-4 py-2.5 font-semibold text-neutral-1000">{row.student_name}</td>
                        <td className="px-3 py-2.5">
                          <span className="px-2 py-0.5 rounded-sm bg-neutral-100 border border-neutral-300 font-semibold">
                            {row.from_class_name || '-'}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <select
                            value={row.action}
                            onChange={(e) => updateItemRow(row.student_sso_id, { action: e.target.value })}
                            className="rounded-sm border border-neutral-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-neutral-1000"
                          >
                            {ACTION_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-4 py-2.5">
                          {row.action === 'GRADUATED' || row.action === 'TRANSFERRED_OUT' ? (
                            <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${ACTION_BADGE[row.action]}`}>
                              {row.action === 'GRADUATED' ? 'Alumni (Non-Rombel)' : 'Mutasi Keluar'}
                            </span>
                          ) : (
                            <input
                              type="text"
                              list="known-classes-list"
                              value={row.to_class_name}
                              onChange={(e) => updateItemRow(row.student_sso_id, { to_class_name: e.target.value })}
                              placeholder="Contoh: VIII-C"
                              className="w-36 rounded-sm border border-neutral-300 px-2.5 py-1.5 text-xs font-bold text-neutral-1000"
                            />
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
              <datalist id="known-classes-list">
                {classes.map((c) => (
                  <option key={c.id || c.class_code} value={c.class_code} />
                ))}
              </datalist>
            </div>
          </div>
        </>
      )}

      {/* TAB 2: RIWAYAT BATCH & ROLLBACK */}
      {activeTab === 'history' && (
        <div className="rounded-lg border border-neutral-300 bg-white shadow-xs overflow-hidden">
          <div className="p-4 border-b border-neutral-300 flex items-center justify-between bg-neutral-100">
            <h2 className="text-sm font-bold text-neutral-1000">Riwayat Batch Kenaikan Kelas</h2>
            <Button variant="outline" size="xs" onClick={loadBatches} disabled={loadingBatches}>
              {loadingBatches ? 'Memuat...' : 'Segarkan'}
            </Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-neutral-100 text-neutral-700 border-b border-neutral-300">
                <tr>
                  <th className="px-4 py-3 font-bold">Periode Tahun Ajaran</th>
                  <th className="px-4 py-3 font-bold">Ringkasan Siswa</th>
                  <th className="px-4 py-3 font-bold">Pelaksana</th>
                  <th className="px-4 py-3 font-bold">Status</th>
                  <th className="px-4 py-3 font-bold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-300">
                {batches.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-neutral-700">
                      Belum ada riwayat batch kenaikan kelas yang pernah diterapkan.
                    </td>
                  </tr>
                ) : (
                  batches.map((b) => (
                    <tr key={b.id} className="hover:bg-primary-50">
                      <td className="px-4 py-3 font-bold text-neutral-1000">
                        {b.from_academic_year} → {b.to_academic_year}
                        {b.notes && <p className="text-[11px] font-normal text-neutral-700">{b.notes}</p>}
                      </td>
                      <td className="px-4 py-3 text-neutral-1000">
                        Naik: <strong>{b.total_promoted}</strong> · Tinggal: <strong>{b.total_retained}</strong> · Lulus: <strong>{b.total_graduated}</strong> · Mutasi: <strong>{b.total_mutated}</strong>
                      </td>
                      <td className="px-4 py-3 text-neutral-700">{b.executed_by_name || b.executed_by_sso_id}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                            b.status === 'APPLIED'
                              ? 'bg-success-50 text-success-800 border-success-300'
                              : 'bg-neutral-100 text-neutral-700 border-neutral-300'
                          }`}
                        >
                          {b.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right space-x-2">
                        <Button variant="outline" size="xs" onClick={() => handleOpenBatchDetail(b.id)}>
                          Detail
                        </Button>
                        {b.status === 'APPLIED' && (
                          <Button variant="danger" size="xs" onClick={() => handleRollbackBatch(b)}>
                            Rollback
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Detail Batch */}
      {selectedBatchDetail && (
        <div
          className="fixed inset-0 z-50 bg-neutral-1000/60 flex items-center justify-center p-4"
          onClick={() => setSelectedBatchDetail(null)}
        >
          <div
            className="bg-white rounded-xl border border-neutral-300 max-w-3xl w-full max-h-[82vh] flex flex-col overflow-hidden shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-neutral-300 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-neutral-1000">
                  Detail Siswa Batch {selectedBatchDetail.batch?.from_academic_year} → {selectedBatchDetail.batch?.to_academic_year}
                </h3>
                <p className="text-xs text-neutral-700">
                  Total catatan: {selectedBatchDetail.history?.length || 0} siswa
                </p>
              </div>
              <Button variant="outline" size="xs" onClick={() => setSelectedBatchDetail(null)}>
                Tutup
              </Button>
            </div>
            <div className="overflow-y-auto flex-1">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-neutral-100 text-neutral-700 border-b border-neutral-300">
                  <tr>
                    <th className="px-4 py-2.5 font-bold">NISN</th>
                    <th className="px-4 py-2.5 font-bold">Nama</th>
                    <th className="px-3 py-2.5 font-bold">Kelas Asal</th>
                    <th className="px-3 py-2.5 font-bold">Kelas Tujuan</th>
                    <th className="px-3 py-2.5 font-bold">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-300">
                  {(selectedBatchDetail.history || []).map((h) => (
                    <tr key={h.id}>
                      <td className="px-4 py-2 font-mono text-neutral-700">{h.student_nisn}</td>
                      <td className="px-4 py-2 font-semibold text-neutral-1000">{h.student_name}</td>
                      <td className="px-3 py-2">{h.from_class_name || '-'}</td>
                      <td className="px-3 py-2 font-bold text-primary-500">{h.to_class_name || '-'}</td>
                      <td className="px-3 py-2">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${ACTION_BADGE[h.action] || ''}`}>
                          {h.action}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        {...confirmState}
        onCancel={() => setConfirmState((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
}

export default function ClassPromotionsPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-neutral-700">Memuat manajemen kenaikan kelas...</div>}>
      <ClassPromotionsContent />
    </Suspense>
  );
}
