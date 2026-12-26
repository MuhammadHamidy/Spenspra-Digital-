'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Modal from '@/components/Modal';
import {
  computeClientUASConversion,
  gradeComponentsApi,
} from '@/lib/features/gradeComponents/gradeComponentsApi';

export default function UasConversionModal({
  isOpen,
  onClose,
  academicYear,
  semester,
  subjectCode,
  subjectName,
  className,
  kkm = 75,
  currentUser = null,
  initialRawRows = null,
  onApplied,
}) {
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState('');
  const [isActiveConfig, setIsActiveConfig] = useState(false);
  const [nhMin, setNhMin] = useState('65');
  const [nhMax, setNhMax] = useState('90');
  const [rawRows, setRawRows] = useState([]);

  useEffect(() => {
    if (!isOpen || !subjectCode || !className) return;
    let cancelled = false;
    setLoading(true);
    setError('');

    gradeComponentsApi
      .getUasConversion({
        academicYear,
        semester,
        subjectCode,
        subjectName,
        className,
      })
      .then((res) => {
        if (cancelled) return;
        if (!res?.success || !res.data) {
          setError(res?.error?.message || 'Gagal memuat data konversi nilai UAS.');
          setRawRows([]);
          return;
        }
        const data = res.data;
        const cfg = data.config;
        setIsActiveConfig(Boolean(cfg?.is_active));
        if (cfg) {
          setNhMin(String(cfg.nh_min ?? 65));
          setNhMax(String(cfg.nh_max ?? 90));
        } else {
          setNhMin('65');
          setNhMax('90');
        }

        const serverRows = Array.isArray(data.rows) ? data.rows : [];
        if (Array.isArray(initialRawRows) && initialRawRows.length > 0) {
          const byId = new Map();
          const byNisn = new Map();
          initialRawRows.forEach((ir) => {
            if (ir.student_id) byId.set(String(ir.student_id).trim(), ir);
            if (ir.nisn && ir.nisn !== '-') byNisn.set(String(ir.nisn).trim(), ir);
          });

          const merged = serverRows.map((sr) => {
            const match =
              byId.get(String(sr.student_id || '').trim()) ||
              (sr.nisn ? byNisn.get(String(sr.nisn).trim()) : undefined);
            const rawInput = match && match.raw_score !== '' && match.raw_score !== null && match.raw_score !== undefined
              ? String(match.raw_score)
              : sr.raw_score !== null && sr.raw_score !== undefined
              ? String(sr.raw_score)
              : '';
            return {
              student_id: sr.student_id,
              nisn: sr.nisn || '-',
              student_name: sr.student_name || 'Siswa',
              raw_score: rawInput,
            };
          });
          setRawRows(merged);
        } else {
          setRawRows(
            serverRows.map((sr) => ({
              student_id: sr.student_id,
              nisn: sr.nisn || '-',
              student_name: sr.student_name || 'Siswa',
              raw_score:
                sr.raw_score !== null && sr.raw_score !== undefined ? String(sr.raw_score) : '',
            }))
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, academicYear, semester, subjectCode, subjectName, className, initialRawRows]);

  const preview = useMemo(() => {
    return computeClientUASConversion(rawRows, nhMin, nhMax);
  }, [rawRows, nhMin, nhMax]);

  const handleRawScoreChange = (studentId, val) => {
    let cleaned = val;
    if (cleaned !== '') {
      const n = Number(cleaned);
      if (!Number.isNaN(n)) {
        if (n > 100) cleaned = '100';
        if (n < 0) cleaned = '0';
      }
    }
    setRawRows((prev) =>
      prev.map((r) => (r.student_id === studentId ? { ...r, raw_score: cleaned } : r))
    );
  };

  const handleApply = async () => {
    if (!preview.validRange) {
      setError('Nilai Harapan tidak valid: pastikan 0 <= NH Terendah < NH Tertinggi <= 100.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const payload = {
        academic_year: academicYear,
        semester,
        subject_code: subjectCode,
        subject_name: subjectName || subjectCode,
        class_name: className,
        teacher_id: currentUser?.id || '',
        teacher_name: currentUser?.fullName || currentUser?.full_name || '',
        kkm: Number(kkm) || 75,
        nh_min: Number(nhMin),
        nh_max: Number(nhMax),
        component_code: 'UAS',
        items: rawRows.map((r) => ({
          student_id: r.student_id,
          student_nisn: r.nisn === '-' ? '' : r.nisn,
          student_name: r.student_name,
          raw_score:
            r.raw_score === '' || r.raw_score === null || r.raw_score === undefined
              ? null
              : Number(r.raw_score),
          source_ref_id: 'UAS_CONVERSION',
        })),
      };

      const res = await gradeComponentsApi.applyUasConversion(payload);
      if (!res?.success || !res.data) {
        setError(res?.error?.message || 'Gagal menerapkan konversi nilai UAS.');
        return;
      }
      onApplied?.(res.data, 'apply');
      onClose?.();
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = async () => {
    if (
      typeof window !== 'undefined' &&
      !window.confirm('Batalkan konversi nilai UAS dan kembalikan ke nilai asli?')
    ) {
      return;
    }
    setResetting(true);
    setError('');
    try {
      const res = await gradeComponentsApi.resetUasConversion({
        academic_year: academicYear,
        semester,
        subject_code: subjectCode,
        subject_name: subjectName || subjectCode,
        class_name: className,
        teacher_id: currentUser?.id || '',
        teacher_name: currentUser?.fullName || currentUser?.full_name || '',
        kkm: Number(kkm) || 75,
        component_code: 'UAS',
      });
      if (!res?.success || !res.data) {
        setError(res?.error?.message || 'Gagal membatalkan konversi nilai UAS.');
        return;
      }
      onApplied?.(res.data, 'reset');
      onClose?.();
    } finally {
      setResetting(false);
    }
  };

  const footerActions = (
    <div className="w-full flex flex-wrap items-center justify-between gap-2">
      <div>
        {isActiveConfig && (
          <button
            type="button"
            disabled={loading || submitting || resetting}
            onClick={handleReset}
            className="btn btn-danger btn-sm"
          >
            {resetting ? 'Mengembalikan...' : 'Batalkan Konversi (Pakai Nilai Asli)'}
          </button>
        )}
      </div>
      <div className="actions">
        <button
          type="button"
          onClick={onClose}
          disabled={submitting || resetting}
          className="btn btn-secondary"
        >
          Tutup
        </button>
        <button
          type="button"
          onClick={handleApply}
          disabled={loading || submitting || resetting || !preview.validRange || rawRows.length === 0}
          className="btn btn-primary"
        >
          {submitting ? 'Menyimpan & Menghitung...' : 'Simpan & Kirim ke Komponen UAS Rapor'}
        </button>
      </div>
    </div>
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="xl"
      title={`Konversi Nilai UAS — ${subjectName || subjectCode} (${className})`}
      subtitle={`T.A ${academicYear} · Semester ${semester} · Hasil desimal masuk ke komponen UAS & Nilai Akhir Rapor`}
      footerActions={footerActions}
    >
      <div className="space-y-4">
        {error && <div className="alert alert-danger">{error}</div>}

        {/* Rumus & Aturan */}
        <div className="alert alert-info flex-col items-stretch gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="list-title">
              Rumus: NK = NH_min + ((NC_x − NC_min) / (NC_max − NC_min)) × (NH_max − NH_min)
            </span>
            {isActiveConfig && <span className="badge badge-success">Konversi Aktif</span>}
          </div>
          <p className="hint">
            Nilai <strong>0</strong> (tidak ikut ujian) tetap <strong>0</strong> dan tidak menarik nilai terendah. Jika siswa mengikuti <strong>susulan</strong> lalu diisi nilai &gt; 0, konversi kelas akan otomatis menghitung ulang. Siswa hanya melihat nilai terkonversi; Nilai Asli hanya terlihat oleh Guru &amp; Admin.
          </p>
        </div>

        {/* Ringkasan Nilai Asli (Otomatis) & Pengaturan Nilai Harapan */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="doc-box space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="section-heading">Nilai Asli (Otomatis)</span>
              <span className="hint">
                {preview.participantCount} ikut ujian · {preview.zeroCount} nilai 0
              </span>
            </div>
            <div className="stats-grid">
              <div className="stat-card">
                <span className="stat-label">Tertinggi (NC_max)</span>
                <span className="stat-value">{preview.ncMax !== null ? preview.ncMax : '-'}</span>
              </div>
              <div className="stat-card">
                <span className="stat-label">Terendah (NC_min &gt; 0)</span>
                <span className="stat-value">{preview.ncMin !== null ? preview.ncMin : '-'}</span>
              </div>
            </div>
          </div>

          <div className="doc-box space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="section-heading">Nilai Harapan (Target)</span>
              <span className="badge badge-success">2 angka desimal</span>
            </div>
            <div className="form">
              <div className="field">
                <label className="label">Tertinggi (NH_max)</label>
                <input
                  type="number"
                  min="1"
                  max="100"
                  step="0.01"
                  value={nhMax}
                  onChange={(e) => setNhMax(e.target.value)}
                  className="input"
                />
              </div>
              <div className="field">
                <label className="label">Terendah (NH_min)</label>
                <input
                  type="number"
                  min="0"
                  max="99"
                  step="0.01"
                  value={nhMin}
                  onChange={(e) => setNhMin(e.target.value)}
                  className="input"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Tabel Nilai Asli vs Pratinjau Nilai Konversi */}
        <div className="table-wrap max-h-[38vh] overflow-y-auto">
          <table className="table">
            <thead>
              <tr>
                <th className="w-10">No</th>
                <th className="w-28">NISN</th>
                <th>Nama Siswa</th>
                <th className="w-36">Nilai Asli UAS</th>
                <th className="w-36">Nilai Konversi (NK)</th>
                <th className="w-36">Keterangan</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6}>
                    <div className="empty">Memuat daftar nilai UAS kelas {className}...</div>
                  </td>
                </tr>
              ) : preview.rows.length === 0 ? (
                <tr>
                  <td colSpan={6}>
                    <div className="empty">Belum ada daftar siswa di kelas {className}.</div>
                  </td>
                </tr>
              ) : (
                preview.rows.map((row, idx) => (
                  <tr key={row.student_id || idx} className="is-hover">
                    <td>{idx + 1}</td>
                    <td>
                      <span className="list-meta">{row.nisn || '-'}</span>
                    </td>
                    <td>
                      <span className="list-title">{row.student_name}</span>
                    </td>
                    <td>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="0.01"
                        placeholder="-"
                        value={rawRows[idx]?.raw_score ?? ''}
                        onChange={(e) => handleRawScoreChange(row.student_id, e.target.value)}
                        className="input w-24 text-center"
                      />
                    </td>
                    <td>
                      <span className="list-title">
                        {row.converted_score !== null && row.converted_score !== undefined
                          ? row.converted_score
                          : '-'}
                      </span>
                    </td>
                    <td>
                      {row.excluded_reason === 'TIDAK_UJIAN' ? (
                        <span className="badge">Tidak Ujian (0)</span>
                      ) : row.excluded_reason === 'BELUM_ADA_NILAI' ? (
                        <span className="badge">Kosong</span>
                      ) : row.is_converted ? (
                        <span className="badge badge-success">Terkonversi</span>
                      ) : (
                        <span className="badge badge-primary">1 Nilai Tetap</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </Modal>
  );
}
