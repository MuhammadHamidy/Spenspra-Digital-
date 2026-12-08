'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  DOC_TYPES,
  buildSmartDocTitle,
  formatDocStatusLabel,
  kurikulumApi,
  parseTemplateSchema,
} from '@/lib/kurikulumApi';

const linesToArray = (text) =>
  String(text || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

const arrayToLines = (arr) => (Array.isArray(arr) ? arr.join('\n') : '');

function buildInitialGreeting(docForm, teachingContext) {
  const subj = docForm.subject_name || docForm.subject_code || 'Mata Pelajaran';
  const scheduleHint = (teachingContext?.my_teaching || []).find(
    (mt) => mt.subject_code === docForm.subject_code && mt.grade_level === docForm.grade_level
  );
  const jpText = scheduleHint ? ` (${scheduleHint.alokasi_waktu_label})` : '';
  return {
    id: 'welcome',
    role: 'assistant',
    content: `Halo Bapak/Ibu Guru! Kita siap merancang perangkat ${subj} Kelas ${docForm.grade_level || '7'}${jpText}. Ceritakan topik yang akan dibahas atau pilih salah satu model belajar yang diinginkan agar saya ajukan saran dan pertanyaan klarifikasi terlebih dahulu.`,
    questions: [
      'Materi pokok atau sub-bab apa yang akan diajarkan pada pertemuan ini?',
      'Apakah ada kondisi kelas khusus atau produk karya siswa yang ingin ditonjolkan?',
    ],
    options: [
      {
        id: 'pbl',
        label: 'Problem-Based Learning (PBL)',
        reason: 'Melatih siswa memecahkan studi kasus kontekstual secara kolaboratif.',
      },
      {
        id: 'pjbl',
        label: 'Project-Based Learning (PjBL)',
        reason: 'Cocok jika target pertemuan menghasilkan karya, poster, atau proyek nyata.',
      },
      {
        id: 'discovery',
        label: 'Discovery / Inkuiri Terbimbing',
        reason: 'Membantu siswa menemukan konsep inti secara bertahap lewat LKPD.',
      },
    ],
  };
}

export default function AiFirstWorkspace({
  editingId,
  docForm,
  setDocForm,
  content,
  setContent,
  templateValues,
  setTemplateValues,
  teachingContext,
  templates = [],
  subjects = [],
  classes = [],
  academicYear,
  semester,
  quota,
  onRefreshQuota,
  isReadOnlyRole,
  saving,
  syncingWeights,
  isWeightValid,
  totalWeight,
  isUploadedDoc,
  onSave,
  onSyncWeights,
  onOpenClone,
  onBanner,
}) {
  const publishedTemplates = useMemo(
    () => templates.filter((t) => String(t.status || '').toUpperCase() === 'PUBLISHED'),
    [templates]
  );

  const selectedTemplate = useMemo(
    () => templates.find((t) => t.id === docForm.template_id) || null,
    [templates, docForm.template_id]
  );
  const activeSchema = useMemo(
    () => (selectedTemplate ? parseTemplateSchema(selectedTemplate.schema_json) : null),
    [selectedTemplate]
  );

  const outlineItems = useMemo(() => {
    if (activeSchema?.sections?.length) {
      return [
        ...activeSchema.sections.map((s) => ({ key: s.key, title: s.title, isWeights: false })),
        { key: '__bobot__', title: 'Bobot Nilai e-Rapor', isWeights: true },
      ];
    }
    const items = [
      { key: 'legacy_cp', title: 'CP, TP & ATP', isWeights: false },
      { key: 'legacy_langkah', title: 'Langkah & Asesmen', isWeights: false },
    ];
    if (['RPE', 'PROTA', 'PROMES'].includes(String(docForm.doc_type || '').toUpperCase())) {
      items.push({ key: 'legacy_tahunan', title: 'RPE / Prota / Promes', isWeights: false });
    }
    items.push({ key: '__bobot__', title: 'Bobot Nilai e-Rapor', isWeights: true });
    return items;
  }, [activeSchema, docForm.doc_type]);

  const [activeOutlineKey, setActiveOutlineKey] = useState(outlineItems[0]?.key || '__bobot__');
  useEffect(() => {
    if (!outlineItems.some((it) => it.key === activeOutlineKey)) {
      setActiveOutlineKey(outlineItems[0]?.key || '__bobot__');
    }
  }, [outlineItems, activeOutlineKey]);

  // Consultative AI Session state
  const [sessionId, setSessionId] = useState('');
  const [sessionStage, setSessionStage] = useState('brainstorm');
  const [decisions, setDecisions] = useState({});
  const [chatMessages, setChatMessages] = useState(() => [
    buildInitialGreeting(docForm, teachingContext),
  ]);
  const [chatInput, setChatInput] = useState('');
  const [chatSending, setChatSending] = useState(false);
  const [fillingTemplate, setFillingTemplate] = useState(false);
  const [checkingConsistency, setCheckingConsistency] = useState(false);
  const [consistencyReport, setConsistencyReport] = useState(null);
  const [quotaWarning, setQuotaWarning] = useState('');

  // Per-field revision state
  const [revisingFieldKey, setRevisingFieldKey] = useState('');
  const [reviseInstruction, setReviseInstruction] = useState('');
  const [reviseBusy, setReviseBusy] = useState(false);

  const chatEndRef = useRef(null);
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, chatSending]);

  // Reset consultative session when switching between documents
  useEffect(() => {
    setSessionId('');
    setSessionStage('brainstorm');
    setDecisions({});
    setConsistencyReport(null);
    setQuotaWarning('');
    setChatMessages([buildInitialGreeting(docForm, teachingContext)]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingId]);

  const masterResolvedValues = useMemo(() => {
    const base = { ...(teachingContext?.master_defaults || {}) };
    base['master:sekolah'] = base['master:sekolah'] || 'SMP Negeri 1 Prambon';
    base['master:tahun_ajaran'] = academicYear || base['master:tahun_ajaran'] || '2026/2027';
    base['master:semester'] = semester || base['master:semester'] || 'GANJIL';
    if (docForm.subject_name || docForm.subject_code) {
      base['master:mapel'] = docForm.subject_name || docForm.subject_code;
    }
    if (docForm.grade_level) {
      base['master:tingkat'] = `Kelas ${docForm.grade_level} (Fase D)`;
    }
    if (docForm.class_targets) {
      base['master:kelas'] = docForm.class_targets;
    }
    if (content?.identitas?.alokasi_waktu) {
      base['master:alokasi_jp'] = content.identitas.alokasi_waktu;
    }
    return base;
  }, [teachingContext, academicYear, semester, docForm, content?.identitas?.alokasi_waktu]);

  // Auto-fill master:* keys into templateValues when template is active and key empty
  useEffect(() => {
    if (!activeSchema?.sections) return;
    setTemplateValues((prev) => {
      let changed = false;
      const next = { ...(prev || {}) };
      for (const sec of activeSchema.sections) {
        for (const f of sec.fields || []) {
          if (String(f.source || '').startsWith('master:')) {
            const mv = masterResolvedValues[f.source];
            if (mv && !String(next[f.key] || '').trim()) {
              next[f.key] = mv;
              changed = true;
            }
          }
        }
      }
      return changed ? next : prev;
    });
  }, [activeSchema, masterResolvedValues, setTemplateValues]);

  const matchingGradeClasses = useMemo(
    () => classes.filter((c) => String(c).toUpperCase().startsWith(String(docForm.grade_level || ''))),
    [classes, docForm.grade_level]
  );

  const applySchedulePreset = (mt) => {
    const classStr = Array.isArray(mt.class_names) ? mt.class_names.join(', ') : '';
    const defaultTpl = publishedTemplates.find((t) => t.doc_type === docForm.doc_type && t.is_default);
    setDocForm((prev) => ({
      ...prev,
      subject_code: mt.subject_code,
      subject_name: mt.subject_name || mt.subject_code,
      grade_level: mt.grade_level || prev.grade_level,
      class_targets: classStr,
      template_id: prev.template_id || defaultTpl?.id || '',
      title:
        prev.title.trim() ||
        buildSmartDocTitle({
          docType: prev.doc_type,
          subjectName: mt.subject_name || mt.subject_code,
          gradeLevel: mt.grade_level,
          topic: content?.identitas?.materi_pokok,
        }),
    }));
    if (mt.alokasi_waktu_label) {
      setContent((prev) => ({
        ...prev,
        identitas: { ...(prev.identitas || {}), alokasi_waktu: mt.alokasi_waktu_label },
      }));
    }
  };

  const toggleClassTargetChip = (clsName) => {
    const current = String(docForm.class_targets || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const exists = current.includes(clsName);
    const next = exists ? current.filter((c) => c !== clsName) : [...current, clsName];
    setDocForm((p) => ({ ...p, class_targets: next.join(', ') }));
  };

  const ensureSession = async () => {
    if (sessionId) return sessionId;
    const res = await kurikulumApi.createAISession({
      document_id: editingId || null,
      template_id: docForm.template_id || null,
      doc_type: docForm.doc_type,
      academic_year: academicYear,
      semester,
      subject_code: docForm.subject_code,
      subject_name: docForm.subject_name,
      grade_level: docForm.grade_level,
      class_targets: docForm.class_targets,
      topic: content?.identitas?.materi_pokok || '',
    });
    if (res?.success && res.data?.id) {
      setSessionId(res.data.id);
      return res.data.id;
    }
    throw new Error(res?.error?.message || 'Gagal memulai sesi konsultasi AI.');
  };

  const handleApiErrorNotice = (res, fallbackMsg) => {
    const err = res?.error;
    if (err?.code === 'AI_QUOTA_EXCEEDED') {
      const msg = err.message || 'Poin kuota AI Anda telah habis. Silakan sunting kolom secara manual.';
      setQuotaWarning(msg);
      onBanner?.({ type: 'error', message: msg });
      return msg;
    }
    const msg = err?.message || fallbackMsg;
    onBanner?.({ type: 'error', message: msg });
    return msg;
  };

  const handleSendChat = async ({ messageText = '', selectedOption = null } = {}) => {
    const text = (messageText || chatInput).trim();
    if ((!text && !selectedOption) || chatSending || isReadOnlyRole) return;

    const displayUserText = selectedOption
      ? text
        ? `[Memilih: ${selectedOption.label}] ${text}`
        : `Memilih pendekatan: ${selectedOption.label}`
      : text;

    setChatMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: 'user', content: displayUserText },
    ]);
    if (!messageText) setChatInput('');
    setChatSending(true);
    setQuotaWarning('');

    try {
      const sid = await ensureSession();
      const res = await kurikulumApi.sendSessionMessage(sid, {
        message: text,
        selected_option_id: selectedOption?.id || '',
        selected_option_label: selectedOption?.label || '',
      });
      onRefreshQuota?.();

      if (!res?.success || !res.data) {
        const errMsg = handleApiErrorNotice(res, 'Asisten sedang tidak dapat merespons.');
        setChatMessages((prev) => [
          ...prev,
          { id: `a-${Date.now()}`, role: 'assistant', content: errMsg },
        ]);
        return;
      }

      const data = res.data;
      if (data.decisions) setDecisions(data.decisions);
      if (data.session?.stage) setSessionStage(data.session.stage);
      const am = data.assistant_message || {};
      setChatMessages((prev) => [
        ...prev,
        {
          id: am.id || `a-${Date.now()}`,
          role: 'assistant',
          content: am.content || 'Baik, mari kita lanjutkan.',
          questions: am.questions || [],
          options: am.options || [],
          notice: data.notice || '',
        },
      ]);
    } catch (err) {
      onBanner?.({ type: 'error', message: err.message });
    } finally {
      setChatSending(false);
    }
  };

  const handleFillTemplate = async () => {
    if (fillingTemplate || isReadOnlyRole) return;
    setFillingTemplate(true);
    setQuotaWarning('');
    try {
      const sid = await ensureSession();
      const res = await kurikulumApi.fillTemplateFromSession(sid, {
        template_id: docForm.template_id || null,
        apply_to_document: Boolean(editingId),
      });
      onRefreshQuota?.();

      if (!res?.success || !res.data) {
        handleApiErrorNotice(res, 'Gagal menyusun isian template.');
        return;
      }

      const vals = res.data.values || {};
      if (activeSchema) {
        setTemplateValues((prev) => ({ ...(prev || {}), ...vals }));
      } else {
        setContent((prev) => ({
          ...prev,
          capaian_pembelajaran: vals.capaian_pembelajaran || prev.capaian_pembelajaran,
          tujuan_pembelajaran: Array.isArray(vals.tujuan_pembelajaran)
            ? vals.tujuan_pembelajaran
            : prev.tujuan_pembelajaran,
          alur_tujuan: Array.isArray(vals.alur_tujuan) ? vals.alur_tujuan : prev.alur_tujuan,
          kegiatan_inti: Array.isArray(vals.kegiatan_inti)
            ? vals.kegiatan_inti
            : prev.kegiatan_inti,
          asesmen_formatif: vals.asesmen || prev.asesmen_formatif,
        }));
      }

      if (!docForm.title.trim()) {
        setDocForm((p) => ({
          ...p,
          title: buildSmartDocTitle({
            docType: p.doc_type,
            subjectName: p.subject_name || p.subject_code,
            gradeLevel: p.grade_level,
            topic: decisions.topik_utama || content?.identitas?.materi_pokok,
          }),
        }));
      }

      setSessionStage('tersusun');
      setChatMessages((prev) => [
        ...prev,
        {
          id: `fill-${Date.now()}`,
          role: 'assistant',
          content: `Seluruh ${(res.data.filled_keys || []).length} kolom berhasil disusun ke dokumen di sebelah kanan. Silakan tinjau tiap kolom atau klik "Revisi AI" pada bagian yang ingin disesuaikan.`,
          notice: res.data.notice || '',
        },
      ]);
      onBanner?.({
        type: 'success',
        message: 'Isi dokumen berhasil disusun ke template. Silakan tinjau sebelum disimpan/diterbitkan.',
      });
    } catch (err) {
      onBanner?.({ type: 'error', message: err.message });
    } finally {
      setFillingTemplate(false);
    }
  };

  const handleReviseFieldSubmit = async (fieldKey) => {
    if (!reviseInstruction.trim() || reviseBusy || isReadOnlyRole) return;
    setReviseBusy(true);
    setQuotaWarning('');
    try {
      const sid = await ensureSession();
      const res = await kurikulumApi.reviseSessionField(sid, {
        field_key: fieldKey,
        instruction: reviseInstruction.trim(),
        current_values: activeSchema ? templateValues : content,
        apply_to_document: Boolean(editingId),
      });
      onRefreshQuota?.();

      if (!res?.success || !res.data) {
        handleApiErrorNotice(res, 'Gagal merevisi kolom ini.');
        return;
      }

      if (activeSchema) {
        setTemplateValues((prev) => ({ ...(prev || {}), [fieldKey]: res.data.new_value }));
      } else {
        setContent((prev) => ({ ...prev, [fieldKey]: res.data.new_value }));
      }
      setRevisingFieldKey('');
      setReviseInstruction('');
      onBanner?.({
        type: 'success',
        message: res.data.explanation || `Kolom ${fieldKey} berhasil direvisi.`,
      });
    } catch (err) {
      onBanner?.({ type: 'error', message: err.message });
    } finally {
      setReviseBusy(false);
    }
  };

  const handleCheckConsistency = async () => {
    if (checkingConsistency || isReadOnlyRole) return;
    setCheckingConsistency(true);
    setQuotaWarning('');
    try {
      const sid = await ensureSession();
      const currentVals = activeSchema
        ? templateValues
        : {
            capaian_pembelajaran: content.capaian_pembelajaran,
            tujuan_pembelajaran: content.tujuan_pembelajaran,
            alur_tujuan: content.alur_tujuan,
            kegiatan_inti: content.kegiatan_inti,
            asesmen: content.asesmen_formatif,
          };
      const res = await kurikulumApi.checkSessionConsistency(sid, { values: currentVals });
      onRefreshQuota?.();
      if (!res?.success || !res.data?.report) {
        handleApiErrorNotice(res, 'Gagal memeriksa konsistensi perangkat ajar.');
        return;
      }
      setConsistencyReport(res.data.report);
      onBanner?.({
        type: 'success',
        message: `Pemeriksaan konsistensi selesai: skor ${res.data.report.score}/100.`,
      });
    } catch (err) {
      onBanner?.({ type: 'error', message: err.message });
    } finally {
      setCheckingConsistency(false);
    }
  };

  const handleUpdateWeightRow = (idx, field, val) => {
    setContent((prev) => ({
      ...prev,
      bobot_penilaian: (prev.bobot_penilaian || []).map((w, i) =>
        i === idx ? { ...w, [field]: field === 'weight_pct' ? Number(val || 0) : val } : w
      ),
    }));
  };

  const handleTableCellChange = (fieldKey, rowIdx, colKey, val) => {
    setTemplateValues((prev) => {
      const rows = Array.isArray(prev?.[fieldKey]) ? [...prev[fieldKey]] : [];
      const row = { ...(rows[rowIdx] || {}), [colKey]: val };
      rows[rowIdx] = row;
      return { ...(prev || {}), [fieldKey]: rows };
    });
  };

  const handleAddTableRow = (field) => {
    const emptyRow = {};
    for (const c of field.columns || []) emptyRow[c.key] = '';
    setTemplateValues((prev) => ({
      ...(prev || {}),
      [field.key]: [...(Array.isArray(prev?.[field.key]) ? prev[field.key] : []), emptyRow],
    }));
  };

  const handleRemoveTableRow = (fieldKey, rowIdx) => {
    setTemplateValues((prev) => ({
      ...(prev || {}),
      [fieldKey]: (Array.isArray(prev?.[fieldKey]) ? prev[fieldKey] : []).filter((_, i) => i !== rowIdx),
    }));
  };

  const smartPreviewTitle =
    docForm.title.trim() ||
    buildSmartDocTitle({
      docType: docForm.doc_type,
      subjectName: docForm.subject_name || docForm.subject_code,
      gradeLevel: docForm.grade_level,
      topic: content?.identitas?.materi_pokok,
    });

  const activeSection = activeSchema?.sections?.find((s) => s.key === activeOutlineKey) || null;

  return (
    <div className="space-y-5">
      {/* Header Aksi Tunggal + Identitas Ringkas */}
      <section className="rounded-2xl border border-primary-300/80 bg-primary-100/60 p-5 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-neutral-50 text-primary-700 border border-primary-300">
                {editingId ? `Menyunting ${docForm.doc_type}` : 'Penyusunan Berbasis AI'}
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                  docForm.status === 'PUBLISHED'
                    ? 'bg-success-50 text-success-800 border-success-300'
                    : 'bg-accent-100 text-accent-1000 border-accent-300'
                }`}
              >
                {formatDocStatusLabel(docForm.status)}
              </span>
              {selectedTemplate && (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-secondary-50 text-secondary-900 border border-secondary-300">
                  Template: {selectedTemplate.name}
                </span>
              )}
            </div>
            <h1 className="text-lg sm:text-xl font-bold text-neutral-1000 truncate">
              {smartPreviewTitle}
            </h1>
          </div>

          {/* Satu Baris Tombol Aksi Utama (Tanpa Duplikasi) */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!isReadOnlyRole && (
              <>
                <button
                  type="button"
                  disabled={saving || !isWeightValid}
                  onClick={() => onSave('DRAFT', smartPreviewTitle)}
                  className="px-3.5 py-2 rounded-lg border border-primary-300 bg-neutral-50 text-xs font-bold text-primary-700 hover:bg-primary-50 disabled:opacity-50 cursor-pointer"
                >
                  Simpan Draf
                </button>
                <button
                  type="button"
                  disabled={saving || !isWeightValid}
                  onClick={() => onSave('PUBLISHED', smartPreviewTitle)}
                  className="px-4 py-2 rounded-lg bg-primary-500 text-xs font-bold text-neutral-50 hover:bg-primary-700 disabled:opacity-50 cursor-pointer shadow-xs"
                >
                  {saving ? 'Menyimpan...' : 'Terbitkan'}
                </button>
              </>
            )}

            {editingId && (
              <>
                {isUploadedDoc && (
                  <button
                    type="button"
                    onClick={() => kurikulumApi.downloadUploadedFile(editingId, smartPreviewTitle)}
                    className="px-3 py-2 rounded-lg border border-primary-300 bg-neutral-50 text-xs font-bold text-primary-700 hover:bg-primary-50 cursor-pointer"
                  >
                    Unduh Lampiran
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => kurikulumApi.downloadExport(editingId, 'docx', smartPreviewTitle)}
                  className="px-3 py-2 rounded-lg border border-neutral-300 bg-neutral-50 text-xs font-bold text-neutral-1000 hover:border-primary-300 cursor-pointer"
                >
                  Unduh DOCX
                </button>
                <button
                  type="button"
                  onClick={() => kurikulumApi.downloadExport(editingId, 'html', smartPreviewTitle)}
                  className="px-3 py-2 rounded-lg border border-neutral-300 bg-neutral-50 text-xs font-bold text-neutral-1000 hover:border-primary-300 cursor-pointer"
                >
                  Pratinjau HTML
                </button>
                {!isReadOnlyRole && (
                  <button
                    type="button"
                    onClick={onOpenClone}
                    className="px-3 py-2 rounded-lg border border-secondary-300 bg-secondary-50 text-xs font-bold text-secondary-900 hover:bg-secondary-100 cursor-pointer"
                  >
                    Salin Kelas
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {/* Kartu Konteks Jadwal Guru Otomatis (Master Data Single Source of Truth) */}
        <div className="rounded-xl border border-neutral-300 bg-neutral-50 p-4 space-y-3">
          {(teachingContext?.my_teaching || []).length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pb-2 border-b border-neutral-300">
              <span className="text-[11px] font-bold text-neutral-700 uppercase">
                Jadwal Mengajar Anda (Isi Otomatis):
              </span>
              {teachingContext.my_teaching.map((mt, idx) => {
                const active =
                  mt.subject_code === docForm.subject_code && mt.grade_level === docForm.grade_level;
                return (
                  <button
                    key={`${mt.subject_code}-${mt.grade_level}-${idx}`}
                    type="button"
                    disabled={isReadOnlyRole}
                    onClick={() => applySchedulePreset(mt)}
                    className={`px-3 py-1 rounded-full text-[11px] font-bold border transition cursor-pointer ${
                      active
                        ? 'bg-primary-500 text-neutral-50 border-primary-500'
                        : 'bg-primary-50 text-primary-800 border-primary-300 hover:bg-primary-100'
                    }`}
                  >
                    {mt.subject_name || mt.subject_code} · Kls {mt.grade_level} ({mt.weekly_jp} JP/pekan)
                  </button>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                Template Sekolah
              </label>
              <select
                disabled={isReadOnlyRole}
                value={docForm.template_id || ''}
                onChange={(e) => {
                  const tid = e.target.value;
                  const tpl = templates.find((t) => t.id === tid);
                  setDocForm((p) => ({
                    ...p,
                    template_id: tid,
                    doc_type: tpl?.doc_type || p.doc_type,
                  }));
                }}
                className="w-full rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs font-semibold text-neutral-1000"
              >
                <option value="">Format Standar Kurikulum Merdeka</option>
                {publishedTemplates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.doc_type}){t.is_default ? ' — Utama' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                Jenis Dokumen
              </label>
              <select
                disabled={isReadOnlyRole}
                value={docForm.doc_type}
                onChange={(e) => setDocForm((p) => ({ ...p, doc_type: e.target.value }))}
                className="w-full rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs font-semibold text-neutral-1000"
              >
                {DOC_TYPES.map((dt) => (
                  <option key={dt.code} value={dt.code}>
                    {dt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                Mata Pelajaran
              </label>
              <select
                disabled={isReadOnlyRole}
                value={docForm.subject_code}
                onChange={(e) => {
                  const code = e.target.value;
                  const sObj = subjects.find((s) => s.code === code);
                  setDocForm((p) => ({
                    ...p,
                    subject_code: code,
                    subject_name: sObj?.name || code,
                  }));
                }}
                className="w-full rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs font-semibold text-neutral-1000"
              >
                {subjects.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.name} ({s.code})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                Tingkat Kelas
              </label>
              <select
                disabled={isReadOnlyRole}
                value={docForm.grade_level}
                onChange={(e) => setDocForm((p) => ({ ...p, grade_level: e.target.value }))}
                className="w-full rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs font-semibold text-neutral-1000"
              >
                <option value="7">Kelas 7 (Fase D)</option>
                <option value="8">Kelas 8 (Fase D)</option>
                <option value="9">Kelas 9 (Fase D)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
            <div className="md:col-span-5">
              <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                Judul Dokumen
              </label>
              <input
                type="text"
                disabled={isReadOnlyRole}
                value={docForm.title}
                onChange={(e) => setDocForm((p) => ({ ...p, title: e.target.value }))}
                placeholder={smartPreviewTitle}
                className="w-full rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs font-semibold text-neutral-1000"
              />
            </div>
            <div className="md:col-span-3">
              <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                Materi Pokok / Topik
              </label>
              <input
                type="text"
                disabled={isReadOnlyRole}
                value={content.identitas?.materi_pokok || ''}
                onChange={(e) =>
                  setContent((p) => ({
                    ...p,
                    identitas: { ...(p.identitas || {}), materi_pokok: e.target.value },
                  }))
                }
                placeholder="Mis. Berpikir Komputasional"
                className="w-full rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-1000"
              />
            </div>
            <div className="md:col-span-4">
              <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                Kelas / Rombel Target (e-Rapor)
              </label>
              <input
                type="text"
                disabled={isReadOnlyRole}
                value={docForm.class_targets}
                onChange={(e) => setDocForm((p) => ({ ...p, class_targets: e.target.value }))}
                placeholder={matchingGradeClasses.slice(0, 3).join(', ') || '7A, 7B'}
                className="w-full rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs font-semibold text-neutral-1000"
              />
              {matchingGradeClasses.length > 0 && !isReadOnlyRole && (
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {matchingGradeClasses.slice(0, 8).map((cls) => {
                    const selected = String(docForm.class_targets || '')
                      .split(',')
                      .map((s) => s.trim())
                      .includes(cls);
                    return (
                      <button
                        key={cls}
                        type="button"
                        onClick={() => toggleClassTargetChip(cls)}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border cursor-pointer ${
                          selected
                            ? 'bg-primary-500 text-neutral-50 border-primary-500'
                            : 'bg-neutral-100 text-neutral-700 border-neutral-300'
                        }`}
                      >
                        {cls}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* SPLIT-PANE AI-FIRST WORKSPACE */}
      <div className={!isReadOnlyRole ? 'grid grid-cols-1 xl:grid-cols-12 gap-5 items-start' : ''}>
        {/* PANEL KIRI: PERCAKAPAN KONSULTATIF AI (SELALU TERBUKA UNTUK GURU) */}
        {!isReadOnlyRole && (
          <aside className="xl:col-span-5 xl:sticky xl:top-20 rounded-2xl border border-primary-300/80 bg-neutral-50 shadow-sm overflow-hidden flex flex-col h-[620px] xl:h-[calc(100vh-11rem)] min-h-[500px] max-h-[760px]">
            <div className="shrink-0 bg-primary-100/75 border-b border-primary-300/70 px-4 py-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="text-xs sm:text-sm font-bold text-neutral-1000 truncate">
                    Diskusi Konsultatif AI
                  </h2>
                  <p className="text-[11px] text-neutral-700 truncate">
                    Tahap:{' '}
                    {sessionStage === 'tersusun'
                      ? 'Dokumen Tersusun (Siap Tinjau)'
                      : sessionStage === 'revisi'
                      ? 'Revisi Per Kolom'
                      : sessionStage === 'siap_susun'
                      ? 'Siap Susun ke Template'
                      : 'Brainstorming Topik & Strategi'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSessionId('');
                    setSessionStage('brainstorm');
                    setDecisions({});
                    setChatMessages([buildInitialGreeting(docForm, teachingContext)]);
                  }}
                  className="px-2.5 py-1 rounded-full border border-primary-300 bg-neutral-50 text-[11px] font-semibold text-primary-700 hover:bg-primary-50 cursor-pointer shrink-0"
                >
                  Sesi Baru
                </button>
              </div>

              {quota && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-semibold text-neutral-800 bg-neutral-50/90 rounded-lg px-2.5 py-1.5 border border-primary-300/60">
                  <span>
                    Sisa Kuota AI: <strong>{quota.monthly?.remaining_points ?? quota.remaining ?? 0}</strong>/
                    {quota.monthly?.limit_points ?? quota.limit ?? 400} poin bulan ini
                  </span>
                  <span>
                    Harian: <strong>{quota.daily?.remaining_points ?? 0}</strong>/
                    {quota.daily?.limit_points ?? 100}
                  </span>
                </div>
              )}
              {quotaWarning && (
                <div className="rounded-lg bg-danger-50 border border-danger-300 px-2.5 py-1.5 text-[11px] font-semibold text-danger-500">
                  {quotaWarning}
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-neutral-100/60">
              {chatMessages.map((msg) => {
                const isUser = msg.role === 'user';
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                        isUser
                          ? 'bg-primary-500 text-neutral-50 rounded-br-sm whitespace-pre-wrap'
                          : 'bg-neutral-50 border border-neutral-300 text-neutral-1000 rounded-bl-sm space-y-2.5'
                      }`}
                    >
                      <p className="whitespace-pre-wrap">{msg.content}</p>

                      {!isUser && Array.isArray(msg.questions) && msg.questions.length > 0 && (
                        <div className="rounded-lg bg-neutral-100 p-2.5 space-y-1">
                          <p className="text-[10px] font-bold uppercase text-primary-700">
                            Pertanyaan Klarifikasi:
                          </p>
                          <ul className="list-disc list-inside space-y-0.5 text-[11px] text-neutral-800">
                            {msg.questions.map((q, qi) => (
                              <li key={qi}>{q}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {!isUser && Array.isArray(msg.options) && msg.options.length > 0 && (
                        <div className="space-y-1.5">
                          <p className="text-[10px] font-bold uppercase text-primary-700">
                            Pilih Opsi Cepat (1 Poin):
                          </p>
                          {msg.options.map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              disabled={chatSending}
                              onClick={() => handleSendChat({ selectedOption: opt })}
                              className="w-full text-left rounded-xl border border-primary-300 bg-primary-50/70 hover:bg-primary-100 p-2.5 transition cursor-pointer disabled:opacity-50"
                            >
                              <p className="text-[11px] font-bold text-primary-800">{opt.label}</p>
                              <p className="text-[10px] text-neutral-700 mt-0.5">{opt.reason}</p>
                            </button>
                          ))}
                        </div>
                      )}

                      {!isUser && msg.notice && (
                        <p className="text-[10px] text-neutral-700 italic">{msg.notice}</p>
                      )}
                    </div>
                  </div>
                );
              })}

              {chatSending && (
                <div className="flex items-start">
                  <div className="rounded-2xl rounded-bl-sm bg-neutral-50 border border-neutral-300 px-3.5 py-2.5 text-xs text-neutral-700">
                    Sedang memikirkan saran &amp; opsi pembelajaran...
                  </div>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Aksi Susun Template & Cek Konsistensi + Input Chat */}
            <div className="shrink-0 p-3 border-t border-neutral-300 bg-neutral-50 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={fillingTemplate}
                  onClick={handleFillTemplate}
                  className="flex-1 py-2 px-3 rounded-lg bg-secondary-500 text-xs font-bold text-neutral-50 hover:bg-secondary-700 disabled:opacity-50 cursor-pointer"
                >
                  {fillingTemplate ? 'Menyusun Template...' : 'Susun ke Template (8 Poin)'}
                </button>
                <button
                  type="button"
                  disabled={checkingConsistency}
                  onClick={handleCheckConsistency}
                  className="py-2 px-3 rounded-lg border border-primary-300 bg-primary-50 text-xs font-bold text-primary-700 hover:bg-primary-100 disabled:opacity-50 cursor-pointer"
                >
                  {checkingConsistency ? 'Memeriksa...' : 'Cek Konsistensi (3 Poin)'}
                </button>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendChat();
                }}
                className="flex items-end gap-2"
              >
                <textarea
                  rows={2}
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSendChat();
                    }
                  }}
                  placeholder="Diskusikan topik, metode belajar, atau kebutuhan siswa..."
                  className="flex-1 resize-none rounded-xl border border-neutral-300 bg-neutral-100 px-3 py-2 text-xs text-neutral-1000 focus:outline-none focus:bg-neutral-50 focus:border-primary-500"
                />
                <button
                  type="submit"
                  disabled={chatSending || !chatInput.trim()}
                  className="px-4 py-2 rounded-full bg-primary-500 text-xs font-bold text-neutral-50 hover:bg-primary-700 disabled:opacity-50 cursor-pointer shrink-0"
                >
                  Kirim (1)
                </button>
              </form>
            </div>
          </aside>
        )}

        {/* PANEL KANAN: OUTLINE SKEMA TEMPLATE + PENINJAUAN & REVISI PER KOLOM */}
        <section
          className={`${
            !isReadOnlyRole ? 'xl:col-span-7' : ''
          } rounded-2xl border border-neutral-300 bg-neutral-50 p-5 sm:p-6 shadow-xs space-y-5`}
        >
          {/* Outline Navigation Pills */}
          <div className="flex flex-wrap gap-2 border-b border-neutral-300 pb-3">
            {outlineItems.map((it) => {
              const active = activeOutlineKey === it.key;
              return (
                <button
                  key={it.key}
                  type="button"
                  onClick={() => setActiveOutlineKey(it.key)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                    active
                      ? 'bg-primary-500 text-neutral-50 shadow-xs'
                      : 'bg-neutral-100 text-neutral-700 border border-neutral-300 hover:text-neutral-1000'
                  }`}
                >
                  {it.title}
                </button>
              );
            })}
          </div>

          {/* Laporan Cek Konsistensi */}
          {consistencyReport && (
            <div className="rounded-xl border border-primary-300 bg-primary-50/70 p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-neutral-1000">
                  Hasil Audit Konsistensi Perangkat
                </p>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-primary-500 text-neutral-50">
                    Skor: {consistencyReport.score}/100
                  </span>
                  <button
                    type="button"
                    onClick={() => setConsistencyReport(null)}
                    className="text-[11px] font-semibold text-neutral-700 underline cursor-pointer"
                  >
                    Tutup
                  </button>
                </div>
              </div>
              <p className="text-xs text-neutral-800">{consistencyReport.summary}</p>
              {Array.isArray(consistencyReport.issues) && consistencyReport.issues.length > 0 && (
                <ul className="space-y-1.5 pt-1">
                  {consistencyReport.issues.map((iss, idx) => (
                    <li
                      key={idx}
                      className="text-[11px] rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-2"
                    >
                      <span className="font-bold text-primary-700">
                        [{String(iss.severity || 'saran').toUpperCase()}] {iss.field_label || iss.field_key}:{' '}
                      </span>
                      <span>{iss.message}</span>
                      {iss.suggestion && (
                        <span className="block text-neutral-700 mt-0.5">Saran: {iss.suggestion}</span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* MODE TEMPLATE SEKOLAH */}
          {activeSchema && activeSection && activeOutlineKey !== '__bobot__' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-sm font-bold text-neutral-1000">{activeSection.title}</h2>
                {activeSection.description && (
                  <p className="text-xs text-neutral-700 mt-0.5">{activeSection.description}</p>
                )}
              </div>

              {(activeSection.fields || []).map((field) => {
                const val = templateValues?.[field.key];
                const isMaster = String(field.source || '').startsWith('master:');
                const isRevising = revisingFieldKey === field.key;

                return (
                  <div
                    key={field.key}
                    className="rounded-xl border border-neutral-300 bg-neutral-100/60 p-4 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="text-xs font-bold text-neutral-1000">
                          {field.label}
                          {field.required && <span className="text-danger-500 ml-0.5">*</span>}
                        </label>
                        {isMaster && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-success-50 text-success-800 border border-success-300">
                            Otomatis Data Master
                          </span>
                        )}
                      </div>

                      {!isReadOnlyRole && !isMaster && (
                        <button
                          type="button"
                          onClick={() => {
                            setRevisingFieldKey(isRevising ? '' : field.key);
                            setReviseInstruction('');
                          }}
                          className="px-2.5 py-1 rounded-full border border-primary-300 bg-neutral-50 text-[10px] font-bold text-primary-700 hover:bg-primary-50 cursor-pointer"
                        >
                          {isRevising ? 'Batal Revisi' : 'Revisi AI (3 Poin)'}
                        </button>
                      )}
                    </div>

                    {isRevising && (
                      <div className="flex items-center gap-2 bg-primary-50 border border-primary-300 rounded-lg p-2">
                        <input
                          type="text"
                          value={reviseInstruction}
                          onChange={(e) => setReviseInstruction(e.target.value)}
                          placeholder={`Arahan revisi untuk ${field.label}...`}
                          className="flex-1 rounded-md border border-neutral-300 bg-neutral-50 px-2.5 py-1.5 text-xs text-neutral-1000"
                        />
                        <button
                          type="button"
                          disabled={reviseBusy || !reviseInstruction.trim()}
                          onClick={() => handleReviseFieldSubmit(field.key)}
                          className="px-3 py-1.5 rounded-md bg-primary-500 text-xs font-bold text-neutral-50 disabled:opacity-50 cursor-pointer"
                        >
                          {reviseBusy ? 'Merevisi...' : 'Terapkan'}
                        </button>
                      </div>
                    )}

                    {field.type === 'teks' && (
                      <input
                        type="text"
                        disabled={isReadOnlyRole}
                        value={typeof val === 'string' ? val : val ?? ''}
                        onChange={(e) =>
                          setTemplateValues((p) => ({ ...(p || {}), [field.key]: e.target.value }))
                        }
                        className="w-full rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-1000"
                      />
                    )}

                    {field.type === 'paragraf' && (
                      <textarea
                        rows={4}
                        disabled={isReadOnlyRole}
                        value={typeof val === 'string' ? val : val ?? ''}
                        onChange={(e) =>
                          setTemplateValues((p) => ({ ...(p || {}), [field.key]: e.target.value }))
                        }
                        className="w-full rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-1000"
                      />
                    )}

                    {field.type === 'daftar' && (
                      <textarea
                        rows={4}
                        disabled={isReadOnlyRole}
                        value={Array.isArray(val) ? arrayToLines(val) : String(val || '')}
                        onChange={(e) =>
                          setTemplateValues((p) => ({
                            ...(p || {}),
                            [field.key]: linesToArray(e.target.value),
                          }))
                        }
                        placeholder="1 baris per butir..."
                        className="w-full rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-1000"
                      />
                    )}

                    {field.type === 'tabel' && (
                      <div className="space-y-2">
                        <div className="overflow-x-auto rounded-lg border border-neutral-300 bg-neutral-50">
                          <table className="w-full text-xs border-collapse">
                            <thead>
                              <tr className="bg-primary-100/60 border-b border-neutral-300">
                                {(field.columns || []).map((col) => (
                                  <th
                                    key={col.key}
                                    className="px-2.5 py-2 text-left text-[11px] font-bold text-neutral-1000"
                                  >
                                    {col.label}
                                  </th>
                                ))}
                                {!isReadOnlyRole && <th className="w-16 px-2 py-2" />}
                              </tr>
                            </thead>
                            <tbody>
                              {(Array.isArray(val) ? val : []).map((row, rIdx) => (
                                <tr key={rIdx} className="border-b border-neutral-300 last:border-0">
                                  {(field.columns || []).map((col) => (
                                    <td key={col.key} className="p-1.5 align-top">
                                      <textarea
                                        rows={2}
                                        disabled={isReadOnlyRole}
                                        value={row?.[col.key] || ''}
                                        onChange={(e) =>
                                          handleTableCellChange(
                                            field.key,
                                            rIdx,
                                            col.key,
                                            e.target.value
                                          )
                                        }
                                        className="w-full min-w-[120px] rounded border border-neutral-300 bg-neutral-50 px-2 py-1 text-xs text-neutral-1000"
                                      />
                                    </td>
                                  ))}
                                  {!isReadOnlyRole && (
                                    <td className="p-1.5 text-center align-middle">
                                      <button
                                        type="button"
                                        onClick={() => handleRemoveTableRow(field.key, rIdx)}
                                        className="text-[11px] font-bold text-danger-500 hover:underline cursor-pointer"
                                      >
                                        Hapus
                                      </button>
                                    </td>
                                  )}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                        {!isReadOnlyRole && (
                          <button
                            type="button"
                            onClick={() => handleAddTableRow(field)}
                            className="px-3 py-1 rounded-full border border-primary-300 bg-primary-50 text-[11px] font-bold text-primary-700 cursor-pointer"
                          >
                            + Tambah Baris Tabel
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* MODE STANDAR KURIKULUM MERDEKA (KOMPATIBEL DOKUMEN LAMA) */}
          {!activeSchema && activeOutlineKey === 'legacy_cp' && (
            <div className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                  Capaian Pembelajaran (CP)
                </label>
                <textarea
                  rows={3}
                  disabled={isReadOnlyRole}
                  value={content.capaian_pembelajaran || ''}
                  onChange={(e) =>
                    setContent((p) => ({ ...p, capaian_pembelajaran: e.target.value }))
                  }
                  className="w-full rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-1000"
                />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                    Tujuan Pembelajaran (1 baris per poin)
                  </label>
                  <textarea
                    rows={5}
                    disabled={isReadOnlyRole}
                    value={arrayToLines(content.tujuan_pembelajaran)}
                    onChange={(e) =>
                      setContent((p) => ({ ...p, tujuan_pembelajaran: linesToArray(e.target.value) }))
                    }
                    className="w-full rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-1000"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                    Alur Tujuan Pembelajaran (1 baris per pertemuan)
                  </label>
                  <textarea
                    rows={5}
                    disabled={isReadOnlyRole}
                    value={arrayToLines(content.alur_tujuan)}
                    onChange={(e) =>
                      setContent((p) => ({ ...p, alur_tujuan: linesToArray(e.target.value) }))
                    }
                    className="w-full rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-1000"
                  />
                </div>
              </div>
            </div>
          )}

          {!activeSchema && activeOutlineKey === 'legacy_langkah' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                    Pendahuluan
                  </label>
                  <textarea
                    rows={5}
                    disabled={isReadOnlyRole}
                    value={arrayToLines(content.kegiatan_awal)}
                    onChange={(e) =>
                      setContent((p) => ({ ...p, kegiatan_awal: linesToArray(e.target.value) }))
                    }
                    className="w-full rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-1000"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                    Kegiatan Inti
                  </label>
                  <textarea
                    rows={5}
                    disabled={isReadOnlyRole}
                    value={arrayToLines(content.kegiatan_inti)}
                    onChange={(e) =>
                      setContent((p) => ({ ...p, kegiatan_inti: linesToArray(e.target.value) }))
                    }
                    className="w-full rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-1000"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                    Penutup
                  </label>
                  <textarea
                    rows={5}
                    disabled={isReadOnlyRole}
                    value={arrayToLines(content.kegiatan_penutup)}
                    onChange={(e) =>
                      setContent((p) => ({ ...p, kegiatan_penutup: linesToArray(e.target.value) }))
                    }
                    className="w-full rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-1000"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                    Asesmen Formatif
                  </label>
                  <textarea
                    rows={3}
                    disabled={isReadOnlyRole}
                    value={content.asesmen_formatif || ''}
                    onChange={(e) => setContent((p) => ({ ...p, asesmen_formatif: e.target.value }))}
                    className="w-full rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-1000"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                    Asesmen Sumatif
                  </label>
                  <textarea
                    rows={3}
                    disabled={isReadOnlyRole}
                    value={content.asesmen_sumatif || ''}
                    onChange={(e) => setContent((p) => ({ ...p, asesmen_sumatif: e.target.value }))}
                    className="w-full rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-1000"
                  />
                </div>
              </div>
            </div>
          )}

          {!activeSchema && activeOutlineKey === 'legacy_tahunan' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                  Ringkasan RPE
                </label>
                <textarea
                  rows={4}
                  disabled={isReadOnlyRole}
                  value={content.rpe_ringkasan || ''}
                  onChange={(e) => setContent((p) => ({ ...p, rpe_ringkasan: e.target.value }))}
                  className="w-full rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-1000"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                  Ringkasan Prota
                </label>
                <textarea
                  rows={4}
                  disabled={isReadOnlyRole}
                  value={content.prota_ringkasan || ''}
                  onChange={(e) => setContent((p) => ({ ...p, prota_ringkasan: e.target.value }))}
                  className="w-full rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-1000"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                  Ringkasan Promes
                </label>
                <textarea
                  rows={4}
                  disabled={isReadOnlyRole}
                  value={content.promes_ringkasan || ''}
                  onChange={(e) => setContent((p) => ({ ...p, promes_ringkasan: e.target.value }))}
                  className="w-full rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-1000"
                />
              </div>
            </div>
          )}

          {/* BOBOT PENILAIAN E-RAPOR (SELALU TERSEDIA) */}
          {activeOutlineKey === '__bobot__' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-300 pb-2.5">
                <div className="flex items-center gap-2.5">
                  <h2 className="text-sm font-bold text-neutral-1000">
                    Skema Bobot Penilaian (Terhubung e-Rapor)
                  </h2>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                      isWeightValid
                        ? 'bg-success-50 text-success-800 border-success-300'
                        : 'bg-danger-50 text-danger-500 border-danger-300'
                    }`}
                  >
                    Total: {totalWeight}%
                  </span>
                </div>
                {editingId && !isReadOnlyRole && (
                  <button
                    type="button"
                    disabled={!isWeightValid || syncingWeights}
                    onClick={onSyncWeights}
                    className="px-3.5 py-1.5 rounded-lg bg-secondary-500 text-xs font-bold text-neutral-50 hover:bg-secondary-700 disabled:opacity-50 cursor-pointer"
                  >
                    {syncingWeights ? 'Menyinkronkan...' : 'Terapkan Bobot ke e-Rapor'}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                {(content.bobot_penilaian || []).map((w, idx) => (
                  <div
                    key={`${w.component_code}-${idx}`}
                    className="rounded-xl border border-neutral-300 bg-neutral-100 p-3.5 space-y-1.5"
                  >
                    <div className="text-[11px] font-mono font-bold text-primary-500">
                      {w.component_code}
                    </div>
                    <div className="text-xs font-semibold text-neutral-1000 truncate">
                      {w.component_label}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min="0"
                        max="100"
                        disabled={isReadOnlyRole}
                        value={w.weight_pct}
                        onChange={(e) => handleUpdateWeightRow(idx, 'weight_pct', e.target.value)}
                        className="w-full rounded-md border border-neutral-300 bg-neutral-50 px-2.5 py-1.5 text-xs font-bold text-neutral-1000"
                      />
                      <span className="text-xs font-bold text-neutral-700">%</span>
                    </div>
                  </div>
                ))}
              </div>

              {!isReadOnlyRole && (
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-neutral-1000 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={Boolean(docForm.is_shared_reference)}
                    onChange={(e) =>
                      setDocForm((p) => ({ ...p, is_shared_reference: e.target.checked }))
                    }
                  />
                  <span>Bagikan sebagai referensi guru mapel serumpun</span>
                </label>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
