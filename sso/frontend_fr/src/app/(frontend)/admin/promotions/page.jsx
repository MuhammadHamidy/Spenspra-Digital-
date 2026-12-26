'use client';

import React, { useEffect, useMemo, useRef, useState, Suspense } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowsClockwise,
  CheckCircle,
  ClockCounterClockwise,
  DownloadSimple,
  GraduationCap,
  PauseCircle,
  SignOut,
  TrendUp,
  UploadSimple,
  UsersThree,
} from '@phosphor-icons/react';
import { accountApiAdapter } from '@/lib/features/auth/infrastructure/accountApiAdapter';
import { classApiAdapter } from '@/lib/features/classes/infrastructure/classApiAdapter';
import { promotionApi } from '@/lib/features/promotions/promotionApi';
import { getNextAcademicYear, getSchoolAcademicPeriod } from '@/lib/rapor/academicPeriod';
import ConfirmModal from '@/components/ConfirmModal';
import { Badge, Button, PageHeader, Panel, StatCard, Tile } from '@/components/ui';

const ACTION_OPTIONS = [
  { value: 'PROMOTED', label: 'Naik Kelas' },
  { value: 'RETAINED', label: 'Tinggal Kelas' },
  { value: 'GRADUATED', label: 'Lulus / Alumni' },
  { value: 'TRANSFERRED_OUT', label: 'Mutasi Keluar' },
];

const ACTION_LABEL = {
  PROMOTED: 'Naik Kelas',
  RETAINED: 'Tinggal Kelas',
  GRADUATED: 'Lulus / Alumni',
  TRANSFERRED_OUT: 'Mutasi Keluar',
};

const ACTION_TONE = {
  PROMOTED: 'primary',
  RETAINED: 'warning',
  GRADUATED: 'success',
  TRANSFERRED_OUT: 'danger',
};

function computeNextClassCodeClient(currentClass) {
  const cleaned = String(currentClass || '')
    .trim()
    .replace(/^(kelas|rombel)\s+/i, '')
    .trim();
  if (!cleaned) return '';

  const roman = cleaned.match(/^(IX|VIII|VII)([\s\-_]*)(.*)$/i);
  if (roman) {
    const level = roman[1].toUpperCase();
    const sep = roman[2] || '-';
    const suffix = (roman[3] || '').trim();
    if (level === 'VII') return `VIII${sep}${suffix}`;
    if (level === 'VIII') return `IX${sep}${suffix}`;
    if (level === 'IX') return '';
  }

  const arab = cleaned.match(/^(7|8|9)([\s\-_]*)(.*)$/);
  if (arab) {
    const digit = arab[1];
    const sep = arab[2] || '';
    const suffix = (arab[3] || '').trim();
    if (digit === '7') return `8${sep}${suffix}`;
    if (digit === '8') return `9${sep}${suffix}`;
    if (digit === '9') return '';
  }

  return cleaned;
}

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
  const initialPeriod = getSchoolAcademicPeriod();
  const [fromAcademicYear, setFromAcademicYear] = useState(initialPeriod.year);
  const [toAcademicYear, setToAcademicYear] = useState(() => getNextAcademicYear(initialPeriod.year));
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

  const showNotice = (text, tone = 'success', extra = {}) => {
    setNotice({ text, tone, ...extra });
    setTimeout(() => setNotice(null), extra.showStudentLink ? 9000 : 5000);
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

  const liveSummary = useMemo(() => {
    return items.reduce(
      (acc, row) => {
        if (row.action === 'PROMOTED') acc.promoted += 1;
        else if (row.action === 'RETAINED') acc.retained += 1;
        else if (row.action === 'GRADUATED') acc.graduated += 1;
        else if (row.action === 'TRANSFERRED_OUT') acc.mutated += 1;
        return acc;
      },
      { promoted: 0, retained: 0, graduated: 0, mutated: 0 }
    );
  }, [items]);

  const updateItemRow = (studentId, patch) => {
    setDryRunResult(null);
    setItems((prev) =>
      prev.map((row) => {
        if (row.student_sso_id !== studentId) return row;
        const next = { ...row, ...patch };
        if (patch.action === 'GRADUATED' || patch.action === 'TRANSFERRED_OUT') {
          next.to_class_name = '';
        } else if (patch.action === 'RETAINED') {
          next.to_class_name = row.from_class_name || '';
        } else if (patch.action === 'PROMOTED') {
          if (!next.to_class_name || next.to_class_name === row.from_class_name) {
            next.to_class_name = computeNextClassCodeClient(row.from_class_name);
          }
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

  const handleConfirmExecute = async () => {
    if (items.length === 0) {
      showNotice('Muat daftar pemetaan siswa terlebih dahulu.', 'error');
      return;
    }

    let preview = dryRunResult;
    if (!preview) {
      setLoadingDryRun(true);
      try {
        preview = await promotionApi.dryRun({
          from_academic_year: fromAcademicYear,
          to_academic_year: toAcademicYear,
          notes,
          items,
        });
        setDryRunResult(preview);
      } catch (err) {
        showNotice(err?.message || 'Gagal memvalidasi pemetaan kenaikan kelas.', 'error');
        return;
      } finally {
        setLoadingDryRun(false);
      }
    }

    if (!preview?.can_execute) {
      showNotice('Terdapat kesalahan pemetaan pada pratinjau. Periksa daftar error sebelum menerapkan.', 'error');
      return;
    }

    setConfirmState({
      isOpen: true,
      title: 'Terapkan Kenaikan Kelas & Kode Kelas Baru?',
      message: `Proses ini memetakan ${preview.total_promoted} siswa naik kelas, ${preview.total_retained} tinggal kelas, ${preview.total_graduated} lulus alumni, dan ${preview.total_mutated} mutasi dari T.A ${fromAcademicYear} ke ${toAcademicYear}, serta langsung memperbarui Data Siswa & Akun SSO. QR Barcode & NISN tetap sama.`,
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
          showNotice(
            'Kenaikan kelas & kode kelas baru berhasil diterapkan dan disinkronkan ke Data Siswa.',
            'success',
            { showStudentLink: true }
          );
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
          showNotice(
            'Batch kenaikan kelas berhasil di-rollback dan Data Siswa dikembalikan ke kelas semula.',
            'success',
            { showStudentLink: true }
          );
          await Promise.all([loadBatches(), loadAutoMap()]);
        } catch (err) {
          showNotice(err?.message || 'Gagal melakukan rollback batch.', 'error');
        }
      },
    });
  };

  return (
    <div className="page space-y-6">
      {/* Header */}
      <PageHeader
        badge="Identitas & SSO · FR-12"
        category="sso"
        metaBadges={[
          { label: 'QR Barcode & Arsip Nilai Tetap Utuh', category: 'aktif' },
        ]}
        title="Manajemen Kenaikan Kelas & Penyesuaian Kode Kelas"
        keyword="Kenaikan Kelas"
        subtitle="Kelola perpindahan tingkat (Auto-Map), perombakan rombel acak via UI/Excel, tinggal kelas, kelulusan alumni, pratinjau dry-run, dan rollback batch."
        actions={
          <div className="tabs shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('mapping')}
              className={`tab ${activeTab === 'mapping' ? 'is-active' : ''}`}
            >
              Pemetaan Kenaikan
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('history');
                loadBatches();
              }}
              className={`tab ${activeTab === 'history' ? 'is-active' : ''}`}
            >
              Riwayat Batch ({batches.length})
            </button>
          </div>
        }
      />

      {notice && (
        <div
          className={`alert justify-between flex-wrap gap-3 ${
            notice.tone === 'error' ? 'alert-danger' : 'alert-success'
          }`}
        >
          <span>{notice.text}</span>
          {notice.showStudentLink && (
            <Link
              href="/admin/master-data?tab=siswa"
              className="btn btn-secondary btn-sm shrink-0"
            >
              <span>Lihat di Data Siswa</span>
              <ArrowRight size={14} weight="bold" aria-hidden="true" />
            </Link>
          )}
        </div>
      )}

      {/* TAB 1: PEMETAAN & DRY-RUN */}
      {activeTab === 'mapping' && (
        <>
          <div className="stats-grid">
            <StatCard
              label="Naik Kelas"
              value={dryRunResult ? dryRunResult.total_promoted : liveSummary.promoted}
              category="akademik"
              icon={<TrendUp size={24} weight="duotone" />}
            />
            <StatCard
              label="Tinggal Kelas"
              value={dryRunResult ? dryRunResult.total_retained : liveSummary.retained}
              category="perhatian"
              icon={<PauseCircle size={24} weight="duotone" />}
            />
            <StatCard
              label="Lulus / Alumni"
              value={dryRunResult ? dryRunResult.total_graduated : liveSummary.graduated}
              category="aktif"
              icon={<GraduationCap size={24} weight="duotone" />}
            />
            <StatCard
              label="Mutasi Keluar"
              value={dryRunResult ? dryRunResult.total_mutated : liveSummary.mutated}
              tone="danger"
              icon={<SignOut size={24} weight="duotone" />}
            />
          </div>

          {/* Konfigurasi Periode & Aksi Massal */}
          <Panel
            title="Konfigurasi Periode & Aksi Kenaikan"
            subtitle="Tentukan tahun ajaran, atur pemetaan di tabel bawah, lalu pratinjau atau langsung terapkan."
            icon={<GraduationCap size={20} weight="duotone" />}
          >
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="field">
                <label className="label">Tahun Ajaran Asal</label>
                <input
                  type="text"
                  value={fromAcademicYear}
                  onChange={(e) => setFromAcademicYear(e.target.value)}
                  className="input"
                  placeholder="2025/2026"
                />
              </div>
              <div className="field">
                <label className="label">Tahun Ajaran Tujuan</label>
                <input
                  type="text"
                  value={toAcademicYear}
                  onChange={(e) => setToAcademicYear(e.target.value)}
                  className="input"
                  placeholder="2026/2027"
                />
              </div>
              <div className="field">
                <label className="label">Catatan Batch (Opsional)</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="input"
                  placeholder="Misal: Kenaikan Rombel T.A Baru"
                />
              </div>
            </div>

            <div className="bg-[var(--bg)] border border-[var(--border)] rounded-[var(--radius-md)] p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={loadAutoMap}
                  disabled={loadingMap}
                  loading={loadingMap}
                  startIcon={<ArrowsClockwise size={14} weight="bold" aria-hidden="true" />}
                >
                  {loadingMap ? 'Memuat...' : 'Auto-Map Massal'}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleDownloadTemplate}
                  startIcon={<DownloadSimple size={14} weight="bold" aria-hidden="true" />}
                >
                  Template Excel
                </Button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls"
                  onChange={handleUploadExcel}
                  className="hidden"
                />
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={loadingMap}
                  startIcon={<UploadSimple size={14} weight="bold" aria-hidden="true" />}
                >
                  Import Excel
                </Button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleDryRun}
                  disabled={loadingDryRun || items.length === 0}
                  loading={loadingDryRun}
                >
                  {loadingDryRun ? 'Memeriksa...' : 'Pratinjau (Dry-Run)'}
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleConfirmExecute}
                  disabled={executing || loadingDryRun || items.length === 0}
                  loading={executing}
                  startIcon={<CheckCircle size={15} weight="bold" aria-hidden="true" />}
                >
                  {executing ? 'Menerapkan...' : 'Terapkan Kenaikan Kelas'}
                </Button>
              </div>
            </div>

            <p className="hint m-0">
              Perubahan status &amp; kode kelas di tabel di bawah baru tersimpan ke <strong>Data Siswa</strong> dan <strong>Akun SSO</strong> setelah Anda menekan tombol <strong>Terapkan Kenaikan Kelas</strong>.
            </p>
          </Panel>

          {/* Panel Pratinjau Dry-Run */}
          {dryRunResult && (
            <Panel
              title={`Hasil Pratinjau (Dry-Run) — ${dryRunResult.from_academic_year} → ${dryRunResult.to_academic_year}`}
              icon={<CheckCircle size={20} weight="duotone" />}
              badges={
                <Badge tone={dryRunResult.can_execute ? 'success' : 'danger'}>
                  {dryRunResult.can_execute
                    ? 'Siap Diterapkan'
                    : `${dryRunResult.errors?.length || 0} Error Ditemukan`}
                </Badge>
              }
            >
              {Object.keys(dryRunResult.target_class_counts || {}).length > 0 && (
                <Tile category="data" className="space-y-1.5">
                  <p className="list-title">Distribusi Siswa per Kode Kelas Tujuan:</p>
                  <div className="flex flex-wrap gap-1.5">
                    {Object.entries(dryRunResult.target_class_counts)
                      .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
                      .map(([cls, cnt]) => (
                        <Badge key={cls} category="data">
                          {cls}: <strong>{cnt}</strong>
                        </Badge>
                      ))}
                  </div>
                </Tile>
              )}

              {Array.isArray(dryRunResult.warnings) && dryRunResult.warnings.length > 0 && (
                <div className="alert alert-warning flex-col items-start gap-1">
                  {dryRunResult.warnings.map((w, i) => (
                    <p key={i} className="m-0">• {w}</p>
                  ))}
                </div>
              )}

              {Array.isArray(dryRunResult.errors) && dryRunResult.errors.length > 0 && (
                <div className="alert alert-danger flex-col items-start gap-1">
                  {dryRunResult.errors.slice(0, 10).map((err, i) => (
                    <p key={i} className="m-0">• {err}</p>
                  ))}
                </div>
              )}
            </Panel>
          )}

          {/* Filter & Tabel Pemetaan */}
          <Panel
            title="Daftar Pemetaan Siswa"
            subtitle="Ubah status pemetaan atau kode kelas tujuan per siswa."
            icon={<UsersThree size={20} weight="duotone" />}
            badges={
              <Badge category="siswa">
                {filteredItems.length} / {items.length} Siswa
              </Badge>
            }
          >
            <div className="toolbar justify-between">
              <div className="toolbar">
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nama, NISN, atau kelas..."
                  className="input"
                />
                <select
                  value={sourceClassFilter}
                  onChange={(e) => setSourceClassFilter(e.target.value)}
                  className="select"
                >
                  {sourceClassOptions.map((c) => (
                    <option key={c} value={c}>
                      {c === 'ALL' ? `Semua Rombel (${items.length} Siswa)` : `Kelas ${c}`}
                    </option>
                  ))}
                </select>
              </div>
              <span className="list-meta">
                Menampilkan <strong>{filteredItems.length}</strong> siswa
              </span>
            </div>

            <div className="table-wrap shadow-none border border-[var(--border)] max-h-[540px]">
              <table className="table">
                <thead>
                  <tr>
                    <th>NISN</th>
                    <th>Nama Siswa</th>
                    <th>Kelas Asal</th>
                    <th>Status Pemetaan</th>
                    <th>Kode Kelas Baru</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredItems.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="text-center py-8">
                        <span className="list-meta">
                          Tidak ada siswa aktif yang cocok dengan filter saat ini.
                        </span>
                      </td>
                    </tr>
                  ) : (
                    filteredItems.map((row) => (
                      <tr key={row.student_sso_id}>
                        <td>
                          <span className="list-meta">{row.student_nisn || '-'}</span>
                        </td>
                        <td>
                          <span className="list-title">{row.student_name}</span>
                        </td>
                        <td>
                          <Badge category="data">{row.from_class_name || '-'}</Badge>
                        </td>
                        <td>
                          <div className="min-w-[170px]">
                            <select
                              value={row.action}
                              onChange={(e) => updateItemRow(row.student_sso_id, { action: e.target.value })}
                              className="select"
                            >
                              {ACTION_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        </td>
                        <td>
                          {row.action === 'GRADUATED' || row.action === 'TRANSFERRED_OUT' ? (
                            <Badge tone={ACTION_TONE[row.action]}>
                              {row.action === 'GRADUATED' ? 'Alumni (Non-Rombel)' : 'Mutasi Keluar'}
                            </Badge>
                          ) : (
                            <div className="w-36">
                              <input
                                type="text"
                                list="known-classes-list"
                                value={row.to_class_name}
                                onChange={(e) => updateItemRow(row.student_sso_id, { to_class_name: e.target.value })}
                                placeholder="Contoh: VIII-C"
                                className="input"
                              />
                            </div>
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
          </Panel>
        </>
      )}

      {/* TAB 2: RIWAYAT BATCH & ROLLBACK */}
      {activeTab === 'history' && (
        <Panel
          title="Riwayat Batch Kenaikan Kelas"
          icon={<ClockCounterClockwise size={20} weight="duotone" />}
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={loadBatches}
              disabled={loadingBatches}
              loading={loadingBatches}
            >
              {loadingBatches ? 'Memuat...' : 'Segarkan'}
            </Button>
          }
        >
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Periode Tahun Ajaran</th>
                  <th>Ringkasan Siswa</th>
                  <th>Pelaksana</th>
                  <th>Status</th>
                  <th className="text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {batches.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="text-center py-8">
                      <span className="list-meta">
                        Belum ada riwayat batch kenaikan kelas yang pernah diterapkan.
                      </span>
                    </td>
                  </tr>
                ) : (
                  batches.map((b) => (
                    <tr key={b.id}>
                      <td>
                        <div className="list-title">
                          {b.from_academic_year} → {b.to_academic_year}
                        </div>
                        {b.notes && <p className="list-meta m-0">{b.notes}</p>}
                      </td>
                      <td>
                        Naik: <strong>{b.total_promoted}</strong> · Tinggal: <strong>{b.total_retained}</strong> · Lulus: <strong>{b.total_graduated}</strong> · Mutasi: <strong>{b.total_mutated}</strong>
                      </td>
                      <td>
                        <span className="list-meta">{b.executed_by_name || b.executed_by_sso_id}</span>
                      </td>
                      <td>
                        <Badge tone={b.status === 'APPLIED' ? 'success' : 'warning'}>
                          {b.status === 'APPLIED' ? 'Diterapkan' : b.status === 'ROLLED_BACK' ? 'Di-rollback' : b.status}
                        </Badge>
                      </td>
                      <td className="text-right">
                        <div className="actions justify-end">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => handleOpenBatchDetail(b.id)}
                          >
                            Detail
                          </Button>
                          {b.status === 'APPLIED' && (
                            <Button
                              variant="danger"
                              size="sm"
                              onClick={() => handleRollbackBatch(b)}
                            >
                              Rollback
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {/* Modal Detail Batch */}
      {selectedBatchDetail && (
        <div
          className="modal-overlay"
          onClick={() => setSelectedBatchDetail(null)}
        >
          <div
            className="modal modal-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-head">
              <div>
                <h3 className="card-title">
                  Detail Siswa Batch {selectedBatchDetail.batch?.from_academic_year} → {selectedBatchDetail.batch?.to_academic_year}
                </h3>
                <p className="modal-subtitle">
                  Total catatan: {selectedBatchDetail.history?.length || 0} siswa
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setSelectedBatchDetail(null)}
              >
                Tutup
              </Button>
            </div>
            <div className="modal-body p-0">
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>NISN</th>
                      <th>Nama</th>
                      <th>Kelas Asal</th>
                      <th>Kelas Tujuan</th>
                      <th>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(selectedBatchDetail.history || []).map((h) => (
                      <tr key={h.id}>
                        <td>
                          <span className="list-meta">{h.student_nisn}</span>
                        </td>
                        <td>
                          <span className="list-title">{h.student_name}</span>
                        </td>
                        <td>{h.from_class_name || '-'}</td>
                        <td>
                          <span className="list-title">{h.to_class_name || '-'}</span>
                        </td>
                        <td>
                          <Badge tone={ACTION_TONE[h.action] || 'primary'}>
                            {ACTION_LABEL[h.action] || h.action}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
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
    <Suspense
      fallback={
        <div className="page">
          <div className="empty">Memuat manajemen kenaikan kelas...</div>
        </div>
      }
    >
      <ClassPromotionsContent />
    </Suspense>
  );
}
