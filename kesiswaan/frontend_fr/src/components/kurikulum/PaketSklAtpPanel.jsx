'use client';

import React, { useMemo } from 'react';
import { Plus, Trash, WarningCircle, CheckCircle, DownloadSimple, FolderOpen } from '@phosphor-icons/react';

const T = {
  primary: '#5B4BA8',
  hover: '#4A3C8F',
  soft: '#EDEAF9',
  bg: '#F3F2FC',
  surface: '#FFFFFF',
  border: '#E3E1F0',
  text: '#1E1B3A',
  muted: '#5F5B78',
  success: '#12714A',
  successSoft: '#E4F4EC',
  warning: '#8F5300',
  warningSoft: '#FFF1DB',
  danger: '#C4161C',
  dangerSoft: '#FCE8E9',
};

const CARD_STYLE = {
  background: T.surface,
  border: `1px solid ${T.border}`,
  borderRadius: '12px',
  boxShadow: '0 1px 3px rgba(30, 27, 58, 0.06)',
};

export const PROFIL_LULUSAN_8 = [
  'Keimanan dan ketakwaan terhadap Tuhan YME',
  'Kewargaan',
  'Penalaran kritis',
  'Kreativitas',
  'Kolaborasi',
  'Kemandirian',
  'Kesehatan',
  'Komunikasi',
];

export function computeLocalAllocation(draft) {
  const effWeeks = Number(draft?.effective_weeks) || 0;
  const jpPerWeek = Number(draft?.jp_per_week) || 0;
  const reserveJP = Math.max(0, Number(draft?.reserve_jp) || 0);
  const atpRows = Array.isArray(draft?.atp_rows) ? draft.atp_rows : [];

  const totalEffectiveJP = effWeeks > 0 && jpPerWeek > 0 ? effWeeks * jpPerWeek : 0;
  let totalMaterialJP = 0;
  let totalSummativeJP = 0;
  let totalLearningJP = 0;
  const errors = [];

  if (effWeeks <= 0) {
    errors.push('Kalender pendidikan belum diatur oleh admin (minggu efektif = 0).');
  }
  if (jpPerWeek <= 0) {
    errors.push('JP per minggu belum ditemukan dari master mata pelajaran.');
  }

  atpRows.forEach((r, idx) => {
    const tjp = Number(r.total_jp) || 0;
    const sjp = Number(r.summative_jp) || 0;
    if (tjp <= 0) errors.push(`Baris ATP ${idx + 1}: total JP harus lebih dari 0.`);
    if (sjp < 0 || sjp > tjp) {
      errors.push(`Baris ATP ${idx + 1}: JP sumatif harus berada di dalam alokasi materi.`);
    }
    totalMaterialJP += tjp;
    totalSummativeJP += sjp;
    totalLearningJP += Math.max(0, tjp - sjp);
  });

  const totalAllocatedJP = totalMaterialJP + reserveJP;
  const deltaJP = totalAllocatedJP - totalEffectiveJP;
  if (totalEffectiveJP > 0 && deltaJP !== 0) {
    errors.push(
      deltaJP < 0
        ? `Alokasi JP kurang ${-deltaJP} JP dari JP efektif semester (${totalEffectiveJP} JP).`
        : `Alokasi JP lebih ${deltaJP} JP dari JP efektif semester (${totalEffectiveJP} JP).`
    );
  }
  const isBalanced = totalEffectiveJP > 0 && deltaJP === 0 && atpRows.length > 0 && errors.length === 0;
  return {
    effWeeks,
    jpPerWeek,
    reserveJP,
    totalEffectiveJP,
    totalMaterialJP,
    totalLearningJP,
    totalSummativeJP,
    totalAllocatedJP,
    deltaJP,
    isBalanced,
    errors,
  };
}

/**
 * Kartu Paket 9 Dokumen dengan urutan wajib PRD:
 * ATP -> Analisis SKL -> Ringkasan JP -> Paket 9 Dokumen Tersimpan
 * (dirender tepat di bawah kartu Identitas dan CP & TP).
 */
export default function PaketSklAtpPanel({
  draft,
  stage = '',
  isLocked,
  onMutateDraft,
  packages = [],
  downloadingKey = '',
  onDownloadPackageFile,
  onCreateModulFromATP,
}) {
  const canCreateModul = (stage === 'disetujui' || stage === 'dibuat') && !draft?.cp_needs_review && draft?.cp?.status === 'found';
  const sklRows = Array.isArray(draft?.skl_rows) ? draft.skl_rows : [];
  const atpRows = Array.isArray(draft?.atp_rows) ? draft.atp_rows : [];
  const alloc = useMemo(() => computeLocalAllocation(draft), [draft]);
  const needsReview = Boolean(
    draft?.skl_needs_review || draft?.atp_needs_review || draft?.derivatives_need_rebuild
  );

  const toggleDimension = (list, dim) => {
    const cur = Array.isArray(list) ? list : [];
    return cur.includes(dim) ? cur.filter((x) => x !== dim) : [...cur, dim];
  };

  const addSklRow = () => {
    onMutateDraft((prev) => {
      const next = Array.isArray(prev.skl_rows) ? [...prev.skl_rows] : [];
      next.push({
        id: `skl-${Date.now()}`,
        elemen: '',
        profil_lulusan: [],
        tp: '',
        iktp: '',
        materi: '',
        penilaian: '',
      });
      return { ...prev, skl_rows: next };
    });
  };

  const syncSklFromAtp = () => {
    onMutateDraft((prev) => {
      const source = Array.isArray(prev.atp_rows) ? prev.atp_rows : [];
      if (source.length === 0) return prev;
      const derived = source.map((r, i) => ({
        id: `skl-${Date.now()}-${i + 1}`,
        elemen: String(r.elemen || '').trim(),
        materi: String(r.materi || '').trim(),
        tp: String(r.tp || '').trim(),
        iktp: String(r.iktp || '').trim(),
        penilaian: String(r.penilaian || '').trim(),
        profil_lulusan:
          Array.isArray(r.profil_lulusan) && r.profil_lulusan.length > 0
            ? [...r.profil_lulusan]
            : ['Penalaran kritis', 'Komunikasi'],
      }));
      return { ...prev, skl_rows: derived };
    });
  };

  const updateSklRow = (idx, field, val) => {
    onMutateDraft((prev) => {
      const next = (prev.skl_rows || []).map((r, i) => (i === idx ? { ...r, [field]: val } : r));
      return { ...prev, skl_rows: next };
    });
  };

  const removeSklRow = (idx) => {
    onMutateDraft((prev) => ({
      ...prev,
      skl_rows: (prev.skl_rows || []).filter((_, i) => i !== idx),
    }));
  };

  const addAtpRow = () => {
    onMutateDraft((prev) => {
      const next = Array.isArray(prev.atp_rows) ? [...prev.atp_rows] : [];
      next.push({
        id: `atp-${Date.now()}`,
        urutan: next.length + 1,
        elemen: '',
        tp: '',
        iktp: '',
        materi: '',
        profil_lulusan: [],
        penilaian: '',
        total_jp: 0,
        summative_jp: 0,
        semester: prev.identitas?.semester || 'Ganjil',
      });
      return { ...prev, atp_rows: next };
    });
  };

  const updateAtpRow = (idx, field, val) => {
    onMutateDraft((prev) => {
      const next = (prev.atp_rows || []).map((r, i) => (i === idx ? { ...r, [field]: val } : r));
      return { ...prev, atp_rows: next };
    });
  };

  const removeAtpRow = (idx) => {
    onMutateDraft((prev) => ({
      ...prev,
      atp_rows: (prev.atp_rows || [])
        .filter((_, i) => i !== idx)
        .map((r, i) => ({ ...r, urutan: i + 1 })),
    }));
  };

  const clearReviewFlag = () => {
    onMutateDraft((prev) => ({
      ...prev,
      skl_needs_review: false,
      atp_needs_review: false,
      derivatives_need_rebuild: false,
      review_note: '',
    }));
  };

  return (
    <div className="space-y-4">
      {needsReview && !draft?.cp_needs_review && (
        <div
          className="p-3.5 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs"
          style={{ background: T.warningSoft, color: T.warning, border: '1px solid #F1D5A5' }}
        >
          <div className="flex items-start gap-2">
            <WarningCircle size={18} weight="duotone" className="shrink-0 mt-0.5" />
            <span>
              {draft.review_note ||
                'TP atau materi berubah. Periksa kembali ATP, Analisis SKL, dan dokumen turunannya sebelum membuat ulang paket.'}
            </span>
          </div>
          {!isLocked && (
            <button
              type="button"
              onClick={clearReviewFlag}
              className="btn btn-secondary btn-sm"
            >
              Tandai sudah diperiksa
            </button>
          )}
        </div>
      )}

      {/* 3. ATP (Kartu Tersendiri) */}
      <section className="p-4 sm:p-5 space-y-3" style={CARD_STYLE}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-[15px] font-semibold m-0" style={{ color: T.text }}>
              ATP (Alur Tujuan Pembelajaran) ({atpRows.length})
            </h3>
            <p className="text-xs m-0 mt-0.5" style={{ color: T.muted }}>
              Disimpan terpisah dari Analisis SKL. Mengubah TP atau materi akan menandai dokumen turunan perlu diperiksa.
            </p>
          </div>
          {!isLocked && (
            <button
              type="button"
              onClick={addAtpRow}
              className="btn btn-secondary btn-sm shrink-0"
            >
              <Plus size={14} weight="bold" />
              <span>Tambah Baris ATP</span>
            </button>
          )}
        </div>

        {atpRows.length === 0 ? (
          <div className="p-4 rounded-lg text-xs text-center" style={{ background: T.bg, color: T.muted }}>
            Belum ada baris ATP. Diskusikan lewat obrolan atau klik Tambah Baris ATP.
          </div>
        ) : (
          <div className="space-y-3">
            {atpRows.map((row, idx) => {
              const tjp = Number(row.total_jp) || 0;
              const sjp = Number(row.summative_jp) || 0;
              return (
                <div
                  key={`atp-${row.id || 'row'}-${idx}`}
                  className="p-3.5 rounded-lg space-y-2.5 text-xs"
                  style={{ background: T.bg, border: `1px solid ${T.border}` }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <strong style={{ color: T.primary }}>Baris ATP #{row.urutan || idx + 1}</strong>
                    <div className="flex items-center gap-2">
                      {canCreateModul && onCreateModulFromATP && (
                        <button
                          type="button"
                          onClick={() => onCreateModulFromATP(row)}
                          className="btn btn-primary btn-sm"
                        >
                          Buat Modul Ajar
                        </button>
                      )}
                      {!isLocked && (
                        <button
                          type="button"
                          onClick={() => removeAtpRow(idx)}
                          className="btn btn-danger btn-sm"
                        >
                          <Trash size={13} /> Hapus
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      disabled={isLocked}
                      value={row.elemen || ''}
                      onChange={(e) => updateAtpRow(idx, 'elemen', e.target.value)}
                      placeholder="Elemen CP"
                      className="input text-xs"
                    />
                    <input
                      type="text"
                      disabled={isLocked}
                      value={row.materi || ''}
                      onChange={(e) => updateAtpRow(idx, 'materi', e.target.value)}
                      placeholder="Materi pembelajaran"
                      className="input text-xs"
                    />
                  </div>

                  <textarea
                    rows={2}
                    disabled={isLocked}
                    value={row.tp || ''}
                    onChange={(e) => updateAtpRow(idx, 'tp', e.target.value)}
                    placeholder="Tujuan Pembelajaran (TP)"
                    className="textarea text-xs"
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      disabled={isLocked}
                      value={row.iktp || ''}
                      onChange={(e) => updateAtpRow(idx, 'iktp', e.target.value)}
                      placeholder="IKTP"
                      className="input text-xs"
                    />
                    <input
                      type="text"
                      disabled={isLocked}
                      value={row.penilaian || ''}
                      onChange={(e) => updateAtpRow(idx, 'penilaian', e.target.value)}
                      placeholder="Rencana penilaian"
                      className="input text-xs"
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    <label className="space-y-0.5">
                      <span className="text-[11px]" style={{ color: T.muted }}>Total JP Materi</span>
                      <input
                        type="number"
                        min="0"
                        disabled={isLocked}
                        placeholder="0"
                        value={row.total_jp ?? 0}
                        onChange={(e) => updateAtpRow(idx, 'total_jp', Math.max(0, Number(e.target.value) || 0))}
                        className="input text-xs font-semibold"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[11px]" style={{ color: T.muted }}>Sumatif (dlm materi)</span>
                      <input
                        type="number"
                        min="0"
                        disabled={isLocked}
                        placeholder="0"
                        value={row.summative_jp ?? 0}
                        onChange={(e) => updateAtpRow(idx, 'summative_jp', Math.max(0, Number(e.target.value) || 0))}
                        className="input text-xs font-semibold"
                      />
                    </label>
                    <div className="space-y-0.5">
                      <span className="text-[11px] block" style={{ color: T.muted }}>Belajar Inti</span>
                      <div
                        className="h-9 px-2.5 rounded-lg flex items-center font-semibold"
                        style={{
                          background: T.surface,
                          border: `1px solid ${T.border}`,
                          color: sjp > tjp ? T.danger : T.success,
                        }}
                      >
                        {Math.max(0, tjp - sjp)} JP
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 4. Analisis SKL (Kartu Tersendiri) */}
      <section className="p-4 sm:p-5 space-y-3" style={CARD_STYLE}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-[15px] font-semibold m-0" style={{ color: T.text }}>
              Analisis SKL ({sklRows.length})
            </h3>
            <p className="text-xs m-0 mt-0.5" style={{ color: T.muted }}>
              Profil Lulusan memakai 8 dimensi Permendikdasmen 10/2025. Disimpan terpisah dari ATP.
            </p>
          </div>
          {!isLocked && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {atpRows.length > 0 && (
                <button
                  type="button"
                  onClick={syncSklFromAtp}
                  className="btn btn-secondary btn-sm shrink-0"
                >
                  Salin dari ATP
                </button>
              )}
              <button
                type="button"
                onClick={addSklRow}
                className="btn btn-secondary btn-sm shrink-0"
              >
                <Plus size={14} weight="bold" />
                <span>Tambah Baris SKL</span>
              </button>
            </div>
          )}
        </div>

        {sklRows.length === 0 ? (
          <div className="p-4 rounded-lg text-xs text-center" style={{ background: T.bg, color: T.muted }}>
            Belum ada baris Analisis SKL. Diskusikan lewat obrolan atau klik Tambah Baris SKL.
          </div>
        ) : (
          <div className="space-y-3">
            {sklRows.map((row, idx) => (
              <div
                key={`skl-${row.id || 'row'}-${idx}`}
                className="p-3.5 rounded-lg space-y-2.5 text-xs"
                style={{ background: T.bg, border: `1px solid ${T.border}` }}
              >
                <div className="flex items-center justify-between gap-2">
                  <strong style={{ color: T.primary }}>Baris SKL #{idx + 1}</strong>
                  {!isLocked && (
                    <button
                      type="button"
                      onClick={() => removeSklRow(idx)}
                      className="btn btn-danger btn-sm"
                    >
                      <Trash size={13} /> Hapus
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    disabled={isLocked}
                    value={row.elemen || ''}
                    onChange={(e) => updateSklRow(idx, 'elemen', e.target.value)}
                    placeholder="Elemen CP"
                    className="input text-xs"
                  />
                  <input
                    type="text"
                    disabled={isLocked}
                    value={row.materi || ''}
                    onChange={(e) => updateSklRow(idx, 'materi', e.target.value)}
                    placeholder="Materi pembelajaran"
                    className="input text-xs"
                  />
                </div>

                <textarea
                  rows={2}
                  disabled={isLocked}
                  value={row.tp || ''}
                  onChange={(e) => updateSklRow(idx, 'tp', e.target.value)}
                  placeholder="Tujuan Pembelajaran (TP)"
                  className="textarea text-xs"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    disabled={isLocked}
                    value={row.iktp || ''}
                    onChange={(e) => updateSklRow(idx, 'iktp', e.target.value)}
                    placeholder="IKTP"
                    className="input text-xs"
                  />
                  <input
                    type="text"
                    disabled={isLocked}
                    value={row.penilaian || ''}
                    onChange={(e) => updateSklRow(idx, 'penilaian', e.target.value)}
                    placeholder="Rencana penilaian"
                    className="input text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <span className="text-[11px] font-medium block" style={{ color: T.muted }}>
                    Profil Lulusan (8 Dimensi Permendikdasmen 10/2025)
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {PROFIL_LULUSAN_8.map((dim) => {
                      const selected = (row.profil_lulusan || []).includes(dim);
                      return (
                        <button
                          key={dim}
                          type="button"
                          disabled={isLocked}
                          onClick={() =>
                            updateSklRow(idx, 'profil_lulusan', toggleDimension(row.profil_lulusan, dim))
                          }
                          className="px-2 py-1 rounded-full text-[10px] font-medium cursor-pointer"
                          style={{
                            background: selected ? T.primary : T.surface,
                            color: selected ? '#FFFFFF' : T.muted,
                            border: `1px solid ${selected ? T.primary : T.border}`,
                          }}
                        >
                          {dim}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 5. Ringkasan JP (Otomatis Sistem) */}
      <section className="p-4 sm:p-5 space-y-3" style={CARD_STYLE}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-[15px] font-semibold m-0" style={{ color: T.text }}>
              Ringkasan JP
            </h3>
            <p className="text-xs m-0 mt-0.5" style={{ color: T.muted }}>
              Dihitung otomatis oleh sistem. JP sumatif sudah berada di dalam alokasi tiap materi.
            </p>
          </div>
          <span
            className="inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-medium rounded-full shrink-0"
            style={{
              background: alloc.effWeeks <= 0 ? T.dangerSoft : alloc.isBalanced ? T.successSoft : T.warningSoft,
              color: alloc.effWeeks <= 0 ? T.danger : alloc.isBalanced ? T.success : T.warning,
            }}
          >
            {alloc.isBalanced ? <CheckCircle size={13} weight="fill" /> : <WarningCircle size={13} weight="fill" />}
            {alloc.effWeeks <= 0 ? 'Kalender Belum Diatur' : alloc.isBalanced ? 'JP Cocok' : 'Belum Cocok'}
          </span>
        </div>

        {alloc.effWeeks <= 0 && (
          <div
            role="alert"
            className="p-3 rounded-lg text-xs flex items-start gap-2"
            style={{ background: T.dangerSoft, color: T.danger, border: '1px solid #F3C4C6' }}
          >
            <WarningCircle size={16} weight="duotone" className="shrink-0 mt-0.5" />
            <span>
              <strong>Kalender pendidikan belum diatur oleh admin (minggu efektif = 0).</strong> Hubungi admin sekolah untuk memverifikasi kalender semester. Pembuatan dokumen dinonaktifkan sementara.
            </span>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
          <div className="p-2.5 rounded-lg" style={{ background: T.bg }}>
            <span className="block" style={{ color: T.muted }}>Target Efektif</span>
            <strong style={{ color: alloc.effWeeks <= 0 ? T.danger : T.text }}>
              {alloc.effWeeks} mgg × {alloc.jpPerWeek} JP = {alloc.totalEffectiveJP} JP
            </strong>
          </div>
          <div className="p-2.5 rounded-lg" style={{ background: T.bg }}>
            <span className="block" style={{ color: T.muted }}>Pembelajaran + Sumatif</span>
            <strong style={{ color: T.text }}>
              {alloc.totalLearningJP} + {alloc.totalSummativeJP} = {alloc.totalMaterialJP} JP
            </strong>
          </div>
          <label className="p-2.5 rounded-lg block" style={{ background: T.bg }}>
            <span className="block" style={{ color: T.muted }}>JP Cadangan</span>
            <input
              type="number"
              min="0"
              disabled={isLocked}
              placeholder="0"
              value={draft?.reserve_jp ?? 0}
              onChange={(e) =>
                onMutateDraft((p) => ({
                  ...p,
                  reserve_jp: Math.max(0, Number(e.target.value) || 0),
                }))
              }
              className="input w-24 mt-0.5 text-xs font-semibold"
            />
          </label>
          <div className="p-2.5 rounded-lg" style={{ background: T.bg }}>
            <span className="block" style={{ color: T.muted }}>Total Teralokasi</span>
            <strong style={{ color: alloc.isBalanced ? T.success : T.danger }}>
              {alloc.totalAllocatedJP} JP
            </strong>
          </div>
        </div>

        {alloc.errors.length > 0 && (
          <ul className="m-0 pl-4 space-y-0.5 text-[11px]" style={{ color: alloc.effWeeks <= 0 ? T.danger : T.warning }}>
            {alloc.errors.map((err, i) => (
              <li key={i}>{err}</li>
            ))}
          </ul>
        )}
      </section>

      {/* Riwayat Paket 9 Dokumen Berversi */}
      {Array.isArray(packages) && packages.length > 0 && (
        <section className="p-4 sm:p-5 space-y-3" style={CARD_STYLE}>
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-[15px] font-semibold m-0" style={{ color: T.text }}>
                Paket 9 Dokumen Tersimpan
              </h3>
              <p className="text-xs m-0 mt-0.5" style={{ color: T.muted }}>
                Versi lama tetap tersimpan aman saat Anda membuat ulang paket versi baru.
              </p>
            </div>
            <FolderOpen size={20} weight="duotone" style={{ color: T.primary }} />
          </div>

          <div className="space-y-3">
            {packages.map((pkg) => {
              const isRebuild = pkg.status === 'perlu_dibuat_ulang';
              const zipKey = `pkg-${pkg.id}-ZIP`;
              return (
                <div
                  key={pkg.id}
                  className="p-3.5 rounded-lg space-y-2.5 text-xs"
                  style={{ background: T.bg, border: `1px solid ${T.border}` }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <strong style={{ color: T.text }}>Versi v{pkg.version}</strong>
                        <span
                          className="px-2 py-0.5 rounded-full text-[10px] font-medium"
                          style={{
                            background: isRebuild ? T.warningSoft : T.successSoft,
                            color: isRebuild ? T.warning : T.success,
                          }}
                        >
                          {isRebuild ? 'Perlu dibuat ulang' : 'Dibuat'}
                        </span>
                      </div>
                      <div className="text-[11px] mt-0.5 truncate" style={{ color: T.muted }}>
                        {pkg.folder_path}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={downloadingKey === zipKey}
                      onClick={() =>
                        onDownloadPackageFile?.(pkg.id, 'ZIP', `Paket_v${pkg.version}.zip`)
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border-0 cursor-pointer disabled:opacity-50"
                      style={{ background: T.primary, color: '#FFFFFF' }}
                    >
                      <DownloadSimple size={14} weight="bold" />
                      <span>{downloadingKey === zipKey ? 'Mengunduh...' : 'Unduh Semua (ZIP)'}</span>
                    </button>
                  </div>

                  {Array.isArray(pkg.files) && pkg.files.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5">
                      {pkg.files.map((f) => {
                        const fKey = `pkg-${pkg.id}-${f.doc_type}`;
                        return (
                          <button
                            key={f.doc_type}
                            type="button"
                            disabled={downloadingKey === fKey}
                            onClick={() => onDownloadPackageFile?.(pkg.id, f.doc_type, f.file_name)}
                            className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md text-[11px] text-left cursor-pointer disabled:opacity-50"
                            style={{ background: T.surface, border: `1px solid ${T.border}`, color: T.text }}
                          >
                            <span className="truncate">{f.label}</span>
                            <span className="uppercase font-semibold shrink-0" style={{ color: T.primary }}>
                              {f.file_format}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
