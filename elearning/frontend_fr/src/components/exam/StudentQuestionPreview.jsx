'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import AppIcon from '@/components/AppIcon';
import MathText from '@/components/MathText';

export const QUESTION_TYPE_META = {
  MCQ: { label: 'Pilihan Ganda', badge: 'badge-primary' },
  COMPLEX_MCQ: { label: 'PG Kompleks', badge: 'badge-info' },
  TRUE_FALSE: { label: 'Benar / Salah', badge: 'badge-success' },
  MATCHING: { label: 'Menjodohkan', badge: 'badge-primary' },
  ESSAY: { label: 'Esai', badge: 'badge-warning' },
};

export const getTypeMeta = (type) => QUESTION_TYPE_META[type] || QUESTION_TYPE_META.MCQ;

export const getCorrectKeys = (q) => {
  if (!q) return [];
  if (q.type === 'COMPLEX_MCQ') {
    if (Array.isArray(q.correctOptions) && q.correctOptions.length > 0) return q.correctOptions;
    return String(q.correctOption || '').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
  }
  if (q.type === 'MCQ' || !q.type) return q.correctOption ? [String(q.correctOption).toUpperCase()] : [];
  return [];
};

export const isTrueAnswer = (q) => q?.trueFalseAnswer === true || q?.correctOption === 'TRUE' || q?.correctOption === 'BENAR';

/**
 * Deteksi masalah umum pada butir soal agar guru bisa memeriksa sebelum ujian dimulai.
 */
export const getQuestionIssues = (q) => {
  const issues = [];
  if (!q) return issues;
  const text = String(q.questionText || '').trim();
  if (!text && !q.imageUrl) issues.push('Teks pertanyaan kosong');
  const isChoice = q.type === 'MCQ' || q.type === 'COMPLEX_MCQ' || !q.type;
  if (isChoice) {
    const options = (q.options || []).filter((o) => String(o.text || '').trim() || o.imageUrl);
    if (options.length < 2) issues.push('Opsi jawaban kurang dari 2');
    const keys = getCorrectKeys(q);
    if (keys.length === 0) issues.push('Kunci jawaban belum diatur');
    else if (keys.some((k) => !options.some((o) => o.key === k))) issues.push('Kunci menunjuk opsi yang kosong');
    if (/[?.:!…]\s*A[.)]\s+\S/.test(text)) {
      issues.push('Opsi A tampaknya menyatu dengan teks soal');
    }
    if (options.some((o) => /\bSoal\s+\d+\b/i.test(String(o.text || '')))) {
      issues.push('Ada opsi yang memuat teks soal berikutnya');
    }
    if (q.keyDetected === false) issues.push('Kunci tidak ditemukan di file (default A)');
  }
  if (q.type === 'MATCHING') {
    const pairs = Array.isArray(q.matchingPairs)
      ? q.matchingPairs.filter((p) => p.left && (p.right || (Array.isArray(p.rights) && p.rights.length > 0)))
      : [];
    const rightPool = Array.from(
      new Set([
        ...(Array.isArray(q.matchingRightOptions) ? q.matchingRightOptions : []),
        ...pairs.flatMap((p) => (Array.isArray(p.rights) && p.rights.length > 0 ? p.rights : [p.right])),
      ].map((s) => String(s || '').trim()).filter(Boolean))
    );
    if (pairs.length < 1) issues.push('Premis Kolom A belum diisi');
    else if (rightPool.length < 2) issues.push('Pilihan Kolom B minimal 2 opsi');
  }
  return issues;
};

/**
 * Tampilan satu butir soal persis seperti yang dilihat siswa di halaman ujian.
 */
export function StudentQuestionView({ question: q, number, showKey = false }) {
  const [selected, setSelected] = useState(null);
  const [selectedMulti, setSelectedMulti] = useState([]);
  const [matching, setMatching] = useState({});

  useEffect(() => {
    setSelected(null);
    setSelectedMulti([]);
    setMatching({});
  }, [q?.id]);

  const correctKeys = getCorrectKeys(q);
  const rightOptions = useMemo(() => {
    if (q?.type !== 'MATCHING' || !Array.isArray(q.matchingPairs)) return [];
    const items = Array.from(
      new Set([
        ...(Array.isArray(q.matchingRightOptions) ? q.matchingRightOptions : []),
        ...q.matchingPairs.flatMap((p) => (Array.isArray(p.rights) && p.rights.length > 0 ? p.rights : [p.right])),
      ].map((s) => String(s || '').trim()).filter(Boolean))
    );
    return items;
  }, [q]);

  if (!q) return null;

  return (
    <div className="space-y-4">
      {q.stimulusText && (
        <div className="doc-box space-y-2">
          <div className="doc-section-title flex items-center gap-2">
            <AppIcon name="file" color="yellow" size={15} />
            <span>Wacana / Stimulus Kasus</span>
          </div>
          <div className="whitespace-pre-wrap leading-relaxed"><MathText text={q.stimulusText} /></div>
        </div>
      )}

      {q.imageUrl && (
        <div className="doc-box flex flex-col items-center gap-2">
          <img src={q.imageUrl} alt={`Gambar Soal No. ${number}`} className="max-h-72 w-auto max-w-full object-contain" />
          <span className="hint">Gambar Pendukung Soal No. {number}</span>
        </div>
      )}

      <div className="text-sm sm:text-base leading-relaxed whitespace-pre-wrap font-medium">
        <MathText text={q.questionText} />
      </div>

      {(q.type === 'MCQ' || !q.type) && (
        <div className="space-y-2.5">
          {(q.options || []).map((opt) => {
            const isSelected = selected === opt.key;
            const isKey = showKey && correctKeys.includes(opt.key);
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => setSelected(opt.key)}
                className={`choice-card ${isKey ? 'is-complete' : isSelected ? 'is-active' : ''}`}
              >
                <div className="flex items-center gap-3 w-full">
                  <span
                    className={`badge shrink-0 ${
                      isKey ? 'badge-success' : isSelected ? '' : 'badge-primary'
                    }`}
                  >
                    {opt.key}
                  </span>
                  <div className="flex-1 min-w-0">
                    {opt.text && <span className="leading-normal block"><MathText text={opt.text} /></span>}
                    {(opt.imageUrl || opt.image_url) && (
                      <img
                        src={opt.imageUrl || opt.image_url}
                        alt={`Opsi ${opt.key}`}
                        className="mt-1.5 max-h-36 max-w-full object-contain"
                      />
                    )}
                  </div>
                  {isKey && (
                    <span className="badge badge-success shrink-0">
                      {q.keySource === 'WARNA_MERAH' ? '✓ KUNCI (Teks Merah)' : '✓ KUNCI'}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {q.type === 'COMPLEX_MCQ' && (
        <div className="space-y-2.5">
          <div className="alert alert-info">
            <span><strong>Pilihan Ganda Kompleks:</strong> centang semua jawaban yang benar.</span>
          </div>
          {(q.options || []).map((opt) => {
            const isSelected = selectedMulti.includes(opt.key);
            const isKey = showKey && correctKeys.includes(opt.key);
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() =>
                  setSelectedMulti((cur) => (cur.includes(opt.key) ? cur.filter((k) => k !== opt.key) : [...cur, opt.key]))
                }
                className={`choice-card ${isKey ? 'is-complete' : isSelected ? 'is-active' : ''}`}
              >
                <div className="flex items-center gap-3 w-full">
                  <span
                    className={`badge shrink-0 ${
                      isKey ? 'badge-success' : isSelected ? 'badge-primary' : ''
                    }`}
                  >
                    {isSelected || isKey ? '✓' : '·'}
                  </span>
                  <span className="badge shrink-0">{opt.key}</span>
                  <div className="flex-1 min-w-0">
                    {opt.text && <span className="leading-normal block"><MathText text={opt.text} /></span>}
                    {(opt.imageUrl || opt.image_url) && (
                      <img
                        src={opt.imageUrl || opt.image_url}
                        alt={`Opsi ${opt.key}`}
                        className="mt-1.5 max-h-36 max-w-full object-contain"
                      />
                    )}
                  </div>
                  {isKey && (
                    <span className="badge badge-success shrink-0">
                      {q.keySource === 'WARNA_MERAH' ? '✓ KUNCI (Teks Merah)' : '✓ KUNCI'}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {q.type === 'TRUE_FALSE' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {[
            { val: 'TRUE', label: 'BENAR (TRUE)', icon: '✓' },
            { val: 'FALSE', label: 'SALAH (FALSE)', icon: '✕' },
          ].map((b) => {
            const isKey = showKey && (b.val === 'TRUE') === isTrueAnswer(q);
            const isSelected = selected === b.val;
            return (
              <button
                key={b.val}
                type="button"
                onClick={() => setSelected(b.val)}
                className={`choice-card ${isKey ? 'is-complete' : isSelected ? 'is-active' : ''}`}
              >
                <div className="flex items-center justify-center gap-3 w-full font-bold">
                  <span>{b.icon}</span>
                  <span>{b.label}</span>
                  {isKey && <span className="badge badge-success">KUNCI</span>}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {q.type === 'MATCHING' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Kolom A: Daftar Premis / Pernyataan + Pilihan Huruf Pasangan */}
          <div className="lg:col-span-7 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="section-heading">Kolom A — Pernyataan / Kasus</span>
              <span className="badge badge-primary">
                {(q.matchingPairs || []).some((p) => Array.isArray(p.rights) && p.rights.length > 1)
                  ? 'Bisa pilih 1 atau lebih huruf Kolom B'
                  : 'Pilih 1 pasangan huruf Kolom B'}
              </span>
            </div>
            {(q.matchingPairs || []).map((pair, idx) => {
              const expectedList = Array.isArray(pair.rights) && pair.rights.length > 0 ? pair.rights : (pair.right ? [pair.right] : []);
              const isMulti = expectedList.length > 1;
              const pickedList = Array.isArray(matching[idx]) ? matching[idx] : (matching[idx] ? [matching[idx]] : []);
              return (
                <div key={pair.id || idx} className="card space-y-2.5">
                  <div className="flex items-start gap-2.5">
                    <span className="badge badge-primary shrink-0">{idx + 1}</span>
                    <p className="list-title flex-1 leading-snug"><MathText text={pair.left} /></p>
                  </div>
                  <div className="flex items-center flex-wrap gap-1.5 pl-8">
                    <span className="list-meta mr-1">Pasangkan:</span>
                    {rightOptions.map((r, i) => {
                      const letter = String.fromCharCode(65 + i);
                      const isKeyOpt = expectedList.includes(r);
                      const checked = showKey ? isKeyOpt : pickedList.includes(r);
                      return (
                        <button
                          key={i}
                          type="button"
                          onClick={() => {
                            if (showKey) return;
                            setMatching((m) => {
                              if (isMulti) {
                                const cur = Array.isArray(m[idx]) ? m[idx] : [];
                                const next = cur.includes(r) ? cur.filter((x) => x !== r) : [...cur, r];
                                return { ...m, [idx]: next };
                              }
                              return { ...m, [idx]: m[idx] === r ? '' : r };
                            });
                          }}
                          className={`choice-card w-auto py-1 px-3 ${
                            showKey && isKeyOpt
                              ? 'is-complete'
                              : checked
                              ? 'is-active'
                              : ''
                          }`}
                        >
                          <span className="inline-flex items-center gap-1 font-semibold text-xs">
                            {checked && <span>✓</span>}
                            <span>{letter}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Kolom B: Daftar Opsi Jawaban (Tampil 1 Kali Rapi di Samping Kanan) */}
          <div className="lg:col-span-5 card space-y-3">
            <div className="section-heading">
              Kolom B — Pilihan Jawaban ({rightOptions.length} Opsi)
            </div>
            <div className="list">
              {rightOptions.map((r, i) => {
                const letter = String.fromCharCode(65 + i);
                const displayOpt = String(r || '').replace(/^[A-Z]\s*[.)\]:\-]\s+/, '').trim() || r;
                return (
                  <div key={i} className="list-item justify-start items-start gap-2.5">
                    <span className="badge badge-primary shrink-0">{letter}</span>
                    <span className="flex-1 leading-snug"><MathText text={displayOpt} /></span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {q.type === 'ESSAY' && (
        <div className="field">
          <label className="label">Lembar Jawaban Uraian / Esai:</label>
          <textarea rows={5} placeholder="Siswa menuliskan jawaban di sini..." className="textarea" />
          {showKey && q.essayRubric && (
            <div className="alert alert-success whitespace-pre-wrap">
              <span><strong>Rubrik / Kunci:</strong> {q.essayRubric}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Modal simulasi layar ujian siswa (navigasi nomor, sebelumnya/berikutnya, opsi tampilkan kunci).
 */
export function StudentPreviewModal({ isOpen, onClose, questions = [], initialIndex = 0, examTitle = '', subtitle = '', footer = null }) {
  const [mounted, setMounted] = useState(false);
  const [index, setIndex] = useState(initialIndex);
  const [showKey, setShowKey] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (isOpen) setIndex(Math.min(Math.max(initialIndex, 0), Math.max(questions.length - 1, 0)));
  }, [isOpen, initialIndex, questions.length]);

  useEffect(() => {
    if (!isOpen || !mounted) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose?.();
      }
      if (e.key === 'ArrowRight') setIndex((i) => Math.min(i + 1, questions.length - 1));
      if (e.key === 'ArrowLeft') setIndex((i) => Math.max(i - 1, 0));
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey, true);
    };
  }, [isOpen, mounted, onClose, questions.length]);

  if (!isOpen || !mounted) return null;
  const q = questions[index];
  const meta = getTypeMeta(q?.type);
  const issues = getQuestionIssues(q);

  return createPortal(
    <div className="modal-overlay" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        className="modal modal-xl w-full max-w-[1160px] h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <div className="min-w-0">
            <span className="badge badge-primary">Preview Tampilan Siswa</span>
            <h2 className="truncate m-0 mt-1">{examTitle || 'Ujian'}</h2>
            {subtitle && <p className="modal-subtitle truncate">{subtitle}</p>}
          </div>
          <div className="actions shrink-0">
            <label className="check">
              <input type="checkbox" checked={showKey} onChange={(e) => setShowKey(e.target.checked)} />
              <span>Tampilkan Kunci</span>
            </label>
            <button type="button" onClick={onClose} className="btn btn-secondary btn-sm">
              Tutup
            </button>
          </div>
        </div>

        {questions.length === 0 ? (
          <div className="modal-body flex-1 justify-center">
            <div className="empty">Belum ada soal untuk dipreview.</div>
          </div>
        ) : (
          <div className="modal-body flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[1fr_260px] gap-4">
            <div className="card min-h-0 overflow-y-auto space-y-4">
              <div className="card-head">
                <div className="actions">
                  <span className="badge badge-primary">Soal No. {index + 1}</span>
                  <span className={`badge ${meta.badge}`}>{meta.label}</span>
                  <span className="badge">{q?.points || 10} Poin</span>
                </div>
                <span className="list-meta">dari {questions.length} soal</span>
              </div>

              {issues.length > 0 && (
                <div className="alert alert-warning flex-col items-stretch gap-1">
                  <strong>Perlu dicek (tidak terlihat oleh siswa):</strong>
                  <ul className="list-disc pl-5">
                    {issues.map((i) => <li key={i}>{i}</li>)}
                  </ul>
                </div>
              )}

              <StudentQuestionView question={q} number={index + 1} showKey={showKey} />

              <div className="actions justify-between pt-4">
                <button
                  type="button"
                  disabled={index === 0}
                  onClick={() => setIndex((i) => Math.max(i - 1, 0))}
                  className="btn btn-secondary btn-sm"
                >
                  ← Sebelumnya
                </button>
                <button
                  type="button"
                  disabled={index >= questions.length - 1}
                  onClick={() => setIndex((i) => Math.min(i + 1, questions.length - 1))}
                  className="btn btn-primary btn-sm"
                >
                  Berikutnya →
                </button>
              </div>
            </div>

            <div className="card min-h-0 overflow-y-auto space-y-3">
              <p className="card-title m-0">Navigasi Soal</p>
              <div className="grid grid-cols-6 lg:grid-cols-5 gap-1.5">
                {questions.map((item, i) => {
                  const hasIssue = getQuestionIssues(item).length > 0;
                  return (
                    <button
                      key={item.id || i}
                      type="button"
                      onClick={() => setIndex(i)}
                      className={`choice-card relative items-center justify-center p-2 ${
                        i === index ? 'is-active' : ''
                      }`}
                    >
                      <span className="font-semibold text-xs">{i + 1}</span>
                      {hasIssue && <span className="tf-cat-dot tone-accent absolute top-1 right-1" />}
                    </button>
                  );
                })}
              </div>
              <div className="hint space-y-1 pt-2">
                <p className="flex items-center gap-1.5"><span className="tf-cat-dot tone-accent" /> Perlu dicek</p>
                <p>Gunakan tombol panah ← → pada keyboard untuk berpindah soal.</p>
              </div>
              {footer}
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}

export default StudentPreviewModal;
