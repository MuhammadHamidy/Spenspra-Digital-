'use client';

import React from 'react';
import { Sparkle, CheckCircle, WarningCircle } from '@phosphor-icons/react';
import { PROFIL_LULUSAN_8 } from '@/components/kurikulum/PaketSklAtpPanel';

const T = {
  primary: '#5B4BA8',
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
};

const CARD_STYLE = {
  background: T.surface,
  border: `1px solid ${T.border}`,
  borderRadius: '12px',
  boxShadow: '0 1px 3px rgba(30, 27, 58, 0.06)',
};

function SectionButton({ label, busy, disabled, onClick }) {
  return (
    <button
      type="button"
      disabled={disabled || busy}
      onClick={onClick}
      className="btn btn-secondary btn-sm shrink-0"
    >
      <Sparkle size={13} weight="fill" />
      <span>{busy ? 'Menyusun...' : label}</span>
    </button>
  );
}

export default function ModulAjarSectionsPanel({
  draft,
  modulValidation,
  isLocked,
  sectionBusy,
  onGenerateSection,
  onMutateDraft,
}) {
  const atpLink = draft?.atp_link || null;
  const lkpdList = Array.isArray(draft?.lkpd_list) ? draft.lkpd_list : [];
  const rubrikList = Array.isArray(draft?.rubrik_list) ? draft.rubrik_list : [];
  const meetings = Array.isArray(draft?.pertemuan) ? draft.pertemuan : [];
  const komp = draft?.komponen || {};
  const asesmen = draft?.asesmen || {};

  const toggleDim = (dim) => {
    const cur = Array.isArray(komp.profil_lulusan) ? komp.profil_lulusan : [];
    const next = cur.includes(dim) ? cur.filter((x) => x !== dim) : [...cur, dim];
    onMutateDraft((p) => ({ ...p, komponen: { ...(p.komponen || {}), profil_lulusan: next } }));
  };

  return (
    <div className="space-y-4">
      {/* Banner Validasi JP & Menit terhadap Baris ATP */}
      {atpLink && (
        <section className="p-4 space-y-2 text-xs" style={CARD_STYLE}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <strong style={{ color: T.text }}>Terhubung ke Baris ATP: {atpLink.atp_materi}</strong>
              <div className="text-[11px] mt-0.5" style={{ color: T.muted }}>
                JP Modul: <strong>{atpLink.module_jp} JP</strong> · Batas ATP: <strong>{atpLink.atp_max_jp} JP</strong>
                {modulValidation && ` · Total semua modul pada materi ini: ${modulValidation.total_modules_for_tp} JP`}
              </div>
            </div>
            {modulValidation && (
              <span
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium"
                style={{
                  background: modulValidation.valid ? T.successSoft : T.warningSoft,
                  color: modulValidation.valid ? T.success : T.warning,
                }}
              >
                {modulValidation.valid ? <CheckCircle size={13} weight="fill" /> : <WarningCircle size={13} weight="fill" />}
                {modulValidation.valid ? 'JP & Menit Cocok' : 'Perlu Disesuaikan'}
              </span>
            )}
          </div>
          {Array.isArray(modulValidation?.errors) && modulValidation.errors.length > 0 && (
            <ul className="m-0 pl-4 space-y-0.5 text-[11px]" style={{ color: T.warning }}>
              {modulValidation.errors.map((e, i) => (
                <li key={i}>{e}</li>
              ))}
            </ul>
          )}
          {Array.isArray(modulValidation?.warnings) && modulValidation.warnings.length > 0 && (
            <ul className="m-0 pl-4 space-y-0.5 text-[11px]" style={{ color: T.muted }}>
              {modulValidation.warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* 1. Komponen Utama */}
      <section className="p-4 sm:p-5 space-y-3" style={CARD_STYLE}>
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-[15px] font-semibold m-0" style={{ color: T.text }}>
              Komponen Utama Modul Ajar
            </h3>
            <p className="text-xs m-0 mt-0.5" style={{ color: T.muted }}>
              Dihasilkan terpisah agar isi lebih lengkap dan tidak menimpa bagian lain.
            </p>
          </div>
          {!isLocked && (
            <SectionButton
              label="Susun Bagian Ini"
              busy={sectionBusy === 'komponen_utama'}
              disabled={Boolean(sectionBusy)}
              onClick={() => onGenerateSection?.('komponen_utama', 0)}
            />
          )}
        </div>

        <div className="space-y-2.5 text-xs">
          <div className="flex flex-wrap gap-1.5">
            {PROFIL_LULUSAN_8.map((dim) => {
              const selected = (komp.profil_lulusan || []).includes(dim);
              return (
                <button
                  key={dim}
                  type="button"
                  disabled={isLocked}
                  onClick={() => toggleDim(dim)}
                  className="px-2 py-1 rounded-full text-[10px] font-medium cursor-pointer"
                  style={{
                    background: selected ? T.primary : T.bg,
                    color: selected ? '#FFFFFF' : T.muted,
                    border: `1px solid ${selected ? T.primary : T.border}`,
                  }}
                >
                  {dim}
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              disabled={isLocked}
              value={komp.mitra || ''}
              onChange={(e) => onMutateDraft((p) => ({ ...p, komponen: { ...(p.komponen || {}), mitra: e.target.value } }))}
              placeholder="Mitra pembelajaran"
              className="input text-xs"
            />
            <input
              type="text"
              disabled={isLocked}
              value={komp.lingkungan || ''}
              onChange={(e) => onMutateDraft((p) => ({ ...p, komponen: { ...(p.komponen || {}), lingkungan: e.target.value } }))}
              placeholder="Lingkungan pembelajaran"
              className="input text-xs"
            />
            <input
              type="text"
              disabled={isLocked}
              value={komp.sarana || ''}
              onChange={(e) => onMutateDraft((p) => ({ ...p, komponen: { ...(p.komponen || {}), sarana: e.target.value } }))}
              placeholder="Sarana dan prasarana"
              className="input text-xs sm:col-span-2"
            />
          </div>
          <textarea
            rows={2}
            disabled={isLocked}
            value={komp.pertanyaan_pemantik || ''}
            onChange={(e) =>
              onMutateDraft((p) => ({ ...p, komponen: { ...(p.komponen || {}), pertanyaan_pemantik: e.target.value } }))
            }
            placeholder="Pertanyaan pemantik"
            className="textarea text-xs"
          />
        </div>
      </section>

      {/* 2. Langkah Pembelajaran per Pertemuan */}
      {meetings.length > 0 && (
        <section className="p-4 sm:p-5 space-y-3" style={CARD_STYLE}>
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-[15px] font-semibold m-0" style={{ color: T.text }}>
                Langkah Pembelajaran Mendalam per Pertemuan
              </h3>
              <p className="text-xs m-0 mt-0.5" style={{ color: T.muted }}>
                Susun satu pertemuan per langkah agar rincian tidak terpotong.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {meetings.map((m, idx) => {
              const meetingNo = m.nomor || idx + 1;
              return (
              <div
                key={`mtg-${meetingNo}-${idx}`}
                className="p-3.5 rounded-lg space-y-2 text-xs"
                style={{ background: T.bg, border: `1px solid ${T.border}` }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong style={{ color: T.primary }}>
                    Pertemuan {meetingNo} · {m.jp || `${m.jp_num || 2} JP`}
                    {m.menit ? ` (${m.menit} menit)` : ''}
                  </strong>
                  {!isLocked && (
                    <SectionButton
                      label={`Susun Pertemuan ${meetingNo}`}
                      busy={sectionBusy === `langkah_pertemuan-${meetingNo}`}
                      disabled={Boolean(sectionBusy)}
                      onClick={() => onGenerateSection?.('langkah_pertemuan', meetingNo)}
                    />
                  )}
                </div>

                {[
                  ['pendahuluan', 'Pendahuluan'],
                  ['inti_memahami', 'Inti — Memahami'],
                  ['inti_mengaplikasi', 'Inti — Mengaplikasi'],
                  ['inti_merefleksi', 'Inti — Merefleksi'],
                  ['penutup', 'Penutup'],
                ].map(([field, label]) => (
                  <label key={field} className="block space-y-0.5">
                    <span className="text-[11px] font-medium" style={{ color: T.muted }}>{label}</span>
                    <textarea
                      rows={2}
                      disabled={isLocked}
                      placeholder={`Tuliskan kegiatan ${label.toLowerCase()}...`}
                      value={m[field] || ''}
                      onChange={(e) =>
                        onMutateDraft((p) => ({
                          ...p,
                          pertemuan: (p.pertemuan || []).map((row, ri) =>
                            ri === idx ? { ...row, [field]: e.target.value } : row
                          ),
                        }))
                      }
                      className="textarea text-xs"
                    />
                  </label>
                ))}
              </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 3. Penilaian & Refleksi */}
      <section className="p-4 sm:p-5 space-y-3" style={CARD_STYLE}>
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-[15px] font-semibold m-0" style={{ color: T.text }}>
            Penilaian &amp; Refleksi
          </h3>
          {!isLocked && (
            <SectionButton
              label="Susun Bagian Ini"
              busy={sectionBusy === 'penilaian_refleksi'}
              disabled={Boolean(sectionBusy)}
              onClick={() => onGenerateSection?.('penilaian_refleksi', 0)}
            />
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <textarea
            rows={2}
            disabled={isLocked}
            value={asesmen.refleksi_guru || ''}
            onChange={(e) => onMutateDraft((p) => ({ ...p, asesmen: { ...(p.asesmen || {}), refleksi_guru: e.target.value } }))}
            placeholder="Pertanyaan refleksi guru"
            className="textarea text-xs"
          />
          <textarea
            rows={2}
            disabled={isLocked}
            value={asesmen.refleksi_siswa || ''}
            onChange={(e) => onMutateDraft((p) => ({ ...p, asesmen: { ...(p.asesmen || {}), refleksi_siswa: e.target.value } }))}
            placeholder="Pertanyaan refleksi peserta didik"
            className="textarea text-xs"
          />
        </div>
      </section>

      {/* 4. Lampiran LKPD per Pertemuan */}
      <section className="p-4 sm:p-5 space-y-3" style={CARD_STYLE}>
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-[15px] font-semibold m-0" style={{ color: T.text }}>
            Lampiran LKPD per Pertemuan ({lkpdList.length})
          </h3>
          {!isLocked && (
            <SectionButton
              label="Susun LKPD"
              busy={sectionBusy === 'lampiran_lkpd'}
              disabled={Boolean(sectionBusy)}
              onClick={() => onGenerateSection?.('lampiran_lkpd', 0)}
            />
          )}
        </div>
        {lkpdList.length === 0 ? (
          <p className="text-xs m-0" style={{ color: T.muted }}>
            Belum ada LKPD terstruktur. Klik &ldquo;Susun LKPD&rdquo; untuk membuat LKPD per pertemuan.
          </p>
        ) : (
          <div className="space-y-2.5 text-xs">
            {lkpdList.map((item, idx) => (
              <div
                key={idx}
                className="p-3 rounded-lg space-y-1"
                style={{ background: T.bg, border: `1px solid ${T.border}` }}
              >
                <strong style={{ color: T.primary }}>
                  Pertemuan {item.pertemuan_ke}: {item.judul}
                </strong>
                <div style={{ color: T.text }}>{item.petunjuk}</div>
                <div style={{ color: T.muted }}>{item.tugas}</div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 5. Lampiran Rubrik Penilaian */}
      <section className="p-4 sm:p-5 space-y-3" style={CARD_STYLE}>
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-[15px] font-semibold m-0" style={{ color: T.text }}>
            Lampiran Rubrik Penilaian ({rubrikList.length})
          </h3>
          {!isLocked && (
            <SectionButton
              label="Susun Rubrik"
              busy={sectionBusy === 'lampiran_rubrik'}
              disabled={Boolean(sectionBusy)}
              onClick={() => onGenerateSection?.('lampiran_rubrik', 0)}
            />
          )}
        </div>
        {rubrikList.length === 0 ? (
          <p className="text-xs m-0" style={{ color: T.muted }}>
            Belum ada rubrik terstruktur. Klik &ldquo;Susun Rubrik&rdquo; untuk membuat tabel rubrik 4 tingkat.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[11px] border-collapse">
              <thead>
                <tr style={{ background: T.soft, color: T.text }}>
                  <th className="p-2 text-left border" style={{ borderColor: T.border }}>Aspek</th>
                  <th className="p-2 text-left border" style={{ borderColor: T.border }}>Sangat Baik</th>
                  <th className="p-2 text-left border" style={{ borderColor: T.border }}>Baik</th>
                  <th className="p-2 text-left border" style={{ borderColor: T.border }}>Cukup</th>
                  <th className="p-2 text-left border" style={{ borderColor: T.border }}>Perlu Bimbingan</th>
                </tr>
              </thead>
              <tbody>
                {rubrikList.map((r, idx) => (
                  <tr key={idx}>
                    <td className="p-2 border font-medium" style={{ borderColor: T.border }}>{r.aspek}</td>
                    <td className="p-2 border" style={{ borderColor: T.border }}>{r.sangat_baik}</td>
                    <td className="p-2 border" style={{ borderColor: T.border }}>{r.baik}</td>
                    <td className="p-2 border" style={{ borderColor: T.border }}>{r.cukup}</td>
                    <td className="p-2 border" style={{ borderColor: T.border }}>{r.perlu_bimbingan}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
