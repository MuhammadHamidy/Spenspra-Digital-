'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import ConfirmModal from '@/components/ConfirmModal';
import Modal from '@/components/Modal';
import { kesiswaanApi } from '@/lib/kesiswaanApi';
import {
  formatDocStatusLabel,
  formatDocTypeLabel,
  kurikulumApi,
  parseTemplateSchema,
} from '@/lib/kurikulumApi';

const AI_FEATURES_ENABLED = false;

export default function TemplateManagerPanel({
  templates = [],
  kurikulumMeta,
  onTemplatesChanged,
  onBanner,
  onBack,
}) {
  const docTypes = useMemo(() => kurikulumMeta?.doc_types || [], [kurikulumMeta]);
  const docStatuses = useMemo(() => kurikulumMeta?.doc_statuses || [], [kurikulumMeta]);
  const fieldTypes = useMemo(
    () => kurikulumMeta?.template_field_types || [],
    [kurikulumMeta]
  );
  const fieldSources = useMemo(
    () => kurikulumMeta?.template_field_sources || [],
    [kurikulumMeta]
  );
  const defaultMonthly = kurikulumMeta?.quota_defaults?.monthly_points ?? 0;
  const defaultDaily = kurikulumMeta?.quota_defaults?.daily_points ?? 0;

  const [activeTab, setActiveTab] = useState('templates'); // 'templates' | 'cp' | 'quota'

  // CP verification state
  const [cpRows, setCpRows] = useState([]);
  const [cpFilterStatus, setCpFilterStatus] = useState('menunggu_verifikasi');
  const [cpFilterSubject, setCpFilterSubject] = useState('');
  const [loadingCP, setLoadingCP] = useState(false);
  const [verifyingCP, setVerifyingCP] = useState(false);

  // Upload state
  const [uploadFile, setUploadFile] = useState(null);
  const [uploadName, setUploadName] = useState('');
  const [uploadDocType, setUploadDocType] = useState('');
  const [uploadSubjectCode, setUploadSubjectCode] = useState('');
  const [uploadDesc, setUploadDesc] = useState('');
  const [uploadStatus, setUploadStatus] = useState('PUBLISHED');
  const [uploadDefault, setUploadDefault] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [showPlaceholderGuide, setShowPlaceholderGuide] = useState(false);
  const [copiedPlaceholder, setCopiedPlaceholder] = useState('');
  const [replaceTargetId, setReplaceTargetId] = useState('');
  const replaceFileInputRef = React.useRef(null);

  // Schema editor state
  const [editingTpl, setEditingTpl] = useState(null);
  const [editMeta, setEditMeta] = useState({
    name: '',
    doc_type: '',
    description: '',
    status: 'DRAFT',
    is_default: false,
  });
  const [editSchema, setEditSchema] = useState(null);
  const [savingTpl, setSavingTpl] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(null);

  // Quota overrides & teachers state
  const [overrides, setOverrides] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [loadingOverrides, setLoadingOverrides] = useState(false);
  const [ovForm, setOvForm] = useState({
    guru_id: '',
    monthly_points: '',
    daily_points: '',
    expires_at: '',
    reason: '',
  });
  const [savingOv, setSavingOv] = useState(false);

  useEffect(() => {
    if (!uploadDocType && docTypes.length > 0) {
      setUploadDocType(docTypes.find((d) => d.code === 'MODUL_AJAR')?.code || docTypes[0].code);
    }
  }, [uploadDocType, docTypes]);

  useEffect(() => {
    if (kurikulumMeta?.quota_defaults) {
      setOvForm((prev) => ({
        ...prev,
        monthly_points:
          prev.monthly_points !== '' ? prev.monthly_points : String(defaultMonthly * 2),
        daily_points: prev.daily_points !== '' ? prev.daily_points : String(defaultDaily * 2),
      }));
    }
  }, [kurikulumMeta, defaultMonthly, defaultDaily]);

  const loadOverrides = useCallback(async () => {
    setLoadingOverrides(true);
    try {
      const [ovRes, peopleList] = await Promise.all([
        kurikulumApi.listQuotaOverrides(),
        kesiswaanApi.listSchoolPeople('GURU'),
      ]);
      if (ovRes?.success && Array.isArray(ovRes.data)) {
        setOverrides(ovRes.data);
      } else if (ovRes?.error?.message) {
        onBanner?.({ type: 'error', message: ovRes.error.message });
      }
      if (Array.isArray(peopleList)) {
        setTeachers(peopleList);
      }
    } finally {
      setLoadingOverrides(false);
    }
  }, [onBanner]);

  const loadCPReferences = useCallback(
    async (statusOverride, subjectOverride) => {
      const targetStatus = statusOverride !== undefined ? statusOverride : cpFilterStatus;
      const targetSubject = subjectOverride !== undefined ? subjectOverride : cpFilterSubject;
      setLoadingCP(true);
      try {
        const res = await kurikulumApi.listAdminCPReferences({
          verification_status: targetStatus,
          subject_code: targetSubject,
        });
        if (res?.success && Array.isArray(res.data)) {
          setCpRows(res.data);
        } else if (res?.error?.message) {
          onBanner?.({ type: 'error', message: res.error.message });
        }
      } finally {
        setLoadingCP(false);
      }
    },
    [cpFilterStatus, cpFilterSubject, onBanner]
  );

  useEffect(() => {
    if (activeTab === 'quota') {
      loadOverrides();
    } else if (activeTab === 'cp') {
      loadCPReferences(cpFilterStatus, cpFilterSubject);
    }
  }, [activeTab, cpFilterStatus, cpFilterSubject, loadOverrides, loadCPReferences]);

  const handleVerifyCP = async (ids) => {
    const cleanIds = (Array.isArray(ids) ? ids : [ids]).filter(Boolean);
    if (cleanIds.length === 0 || verifyingCP) return;
    setVerifyingCP(true);
    try {
      const res = await kurikulumApi.verifyCPReferences(cleanIds);
      if (res?.success) {
        await loadCPReferences(cpFilterStatus);
        onBanner?.({
          type: 'success',
          message: `${cleanIds.length} baris CP resmi berhasil diverifikasi dan diaktifkan.`,
        });
      } else {
        onBanner?.({
          type: 'error',
          message: res?.error?.message || 'Gagal memverifikasi CP resmi.',
        });
      }
    } finally {
      setVerifyingCP(false);
    }
  };

  const openSchemaEditor = (tpl) => {
    setEditingTpl(tpl);
    setEditMeta({
      name: tpl.name || '',
      doc_type: tpl.doc_type || 'MODUL_AJAR',
      description: tpl.description || '',
      status: tpl.status || 'DRAFT',
      is_default: Boolean(tpl.is_default),
    });
    setEditSchema(
      parseTemplateSchema(tpl.schema_json) || {
        version: 1,
        mode: tpl.template_mode || 'placeholder',
        sections: [],
      }
    );
  };

  const handleUploadTemplate = async (e) => {
    e.preventDefault();
    if (!uploadFile || uploading) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', uploadFile);
      fd.append('name', uploadName.trim());
      fd.append('doc_type', uploadDocType);
      if (uploadSubjectCode.trim()) fd.append('subject_code', uploadSubjectCode.trim().toUpperCase());
      fd.append('description', uploadDesc.trim());
      fd.append('status', uploadStatus);
      fd.append('is_default', uploadDefault ? 'true' : 'false');
      if (!AI_FEATURES_ENABLED) fd.append('skip_ai', 'true');

      const res = await kurikulumApi.uploadTemplate(fd);
      if (res?.success && res.data?.template) {
        setUploadFile(null);
        setUploadName('');
        setUploadSubjectCode('');
        setUploadDesc('');
        await onTemplatesChanged?.();
        openSchemaEditor(res.data.template);
        onBanner?.({
          type: 'success',
          message: AI_FEATURES_ENABLED
            ? `${res.data.notice || 'Template berhasil diunggah'} (0 poin kuota guru).`
            : `${res.data.notice || 'Template berhasil diunggah dan siap diunduh guru.'}`,
        });
      } else {
        onBanner?.({
          type: 'error',
          message: res?.error?.message || 'Gagal mengunggah template sekolah.',
        });
      }
    } finally {
      setUploading(false);
    }
  };

  const handleCopyPlaceholder = async (token) => {
    try {
      await navigator.clipboard.writeText(token);
      setCopiedPlaceholder(token);
      setTimeout(() => setCopiedPlaceholder((cur) => (cur === token ? '' : cur)), 1500);
    } catch {
      onBanner?.({ type: 'info', message: `Salin manual penanda: ${token}` });
    }
  };

  const handleReplaceFileSelected = async (e) => {
    const file = e.target.files?.[0];
    const targetId = replaceTargetId;
    e.target.value = '';
    if (!file || !targetId) return;
    setBusyId(targetId);
    try {
      const res = await kurikulumApi.replaceTemplateFile(targetId, file);
      if (res?.success && res.data?.template) {
        await onTemplatesChanged?.();
        if (editingTpl?.id === targetId) openSchemaEditor(res.data.template);
        onBanner?.({
          type: 'success',
          message: res.data.notice || 'Berkas template berhasil diperbarui.',
        });
      } else {
        onBanner?.({
          type: 'error',
          message: res?.error?.message || 'Gagal mengganti berkas template.',
        });
      }
    } finally {
      setBusyId('');
      setReplaceTargetId('');
    }
  };

  const commonPlaceholders = [
    '{{nama_sekolah}}',
    '{{alamat_sekolah}}',
    '{{mapel}}',
    '{{kelas_romawi}}',
    '{{fase}}',
    '{{semester}}',
    '{{tahun_ajaran}}',
    '{{guru_nama}}',
    '{{guru_nip}}',
    '{{kepsek_nama}}',
    '{{kepsek_nip}}',
    '{{alokasi_waktu_semester}}',
    '{{jp_per_minggu}}',
    '{{total_minggu_efektif}}',
    '{{total_jp_efektif}}',
  ];

  const docSpecificPlaceholders = useMemo(() => {
    switch (String(uploadDocType || '').toUpperCase()) {
      case 'COVER':
        return ['{{judul_dokumen}}', '{{nama_sekolah}}', '{{alamat_sekolah}}', '{{mapel}}', '{{kelas_romawi}}', '{{fase}}', '{{semester}}', '{{tahun_ajaran}}', '{{guru_nama}}', '{{guru_nip}}'];
      case 'KALENDER':
        return ['{{total_minggu}}', '{{total_minggu_tidak_efektif}}', '{{total_minggu_efektif}}', '{{baris_kalender.no}}', '{{baris_kalender.bulan}}', '{{baris_kalender.status}}', '{{baris_kalender.keterangan}}'];
      case 'BEDAH_CP':
        return ['{{cp_sumber_resmi}}', '{{baris_cp_tp.no}}', '{{baris_cp_tp.elemen}}', '{{baris_cp_tp.cp_elemen}}', '{{baris_cp_tp.tp}}', '{{baris_cp_tp.materi_pembelajaran}}'];
      case 'ANALISIS_KOMPETENSI':
        return ['{{baris_kompetensi.no}}', '{{baris_kompetensi.elemen}}', '{{baris_kompetensi.tp}}', '{{baris_kompetensi.semester_ganjil_cek}}', '{{baris_kompetensi.semester_genap_cek}}'];
      case 'ANALISIS_SKL':
        return ['{{baris_skl.no}}', '{{baris_skl.profil_lulusan}}', '{{baris_skl.tp}}', '{{baris_skl.iktp}}', '{{baris_skl.materi_pembelajaran}}', '{{baris_skl.rencana_penilaian}}'];
      case 'RPE':
        return ['{{bulan_kalender.nama_bulan}}', '{{bulan_kalender.jumlah_minggu}}', '{{bulan_kalender.minggu_efektif}}', '{{distribusi_materi.materi}}', '{{distribusi_materi.jp_pembelajaran}}', '{{distribusi_materi.jp_sumatif}}', '{{total_jp_cadangan}}'];
      case 'PROTA':
        return ['{{baris_prota.no}}', '{{baris_prota.semester}}', '{{baris_prota.tp}}', '{{baris_prota.materi_pokok}}', '{{baris_prota.alokasi_jp}}', '{{total_jp_ganjil}}', '{{total_jp_genap}}', '{{total_jp_tahunan}}'];
      case 'PROMES':
        return ['{{baris_promes.no}}', '{{baris_promes.tp}}', '{{baris_promes.materi}}', '{{baris_promes.jenis}}', '{{baris_promes.alokasi_jp}}', '{{h_w1}}..{{h_w26}}', '{{baris_promes.w1}}..{{baris_promes.w26}}'];
      case 'ATP':
        return ['{{baris_atp.no}}', '{{baris_atp.elemen}}', '{{baris_atp.tp}}', '{{baris_atp.iktp}}', '{{baris_atp.materi_pembelajaran}}', '{{baris_atp.profil_lulusan}}', '{{baris_atp.alokasi_jp}}', '{{total_jp_atp}}'];
      case 'MODUL_AJAR':
        return ['{{topik}}', '{{alokasi_jp_modul}}', '{{tp_modul}}', '{{model_pembelajaran}}', '{{pertemuan.nomor}}', '{{pertemuan.pendahuluan}}', '{{pertemuan.inti_memahami}}', '{{pertemuan.inti_mengaplikasi}}', '{{pertemuan.inti_merefleksi}}', '{{pertemuan.penutup}}', '{{lkpd.judul_lkpd}}', '{{lkpd.tugas}}', '{{rubrik.aspek}}'];
      default:
        return [];
    }
  }, [uploadDocType]);

  const handleFieldChange = (secIdx, fieldIdx, key, val) => {
    setEditSchema((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        sections: prev.sections.map((sec, si) =>
          si !== secIdx
            ? sec
            : {
                ...sec,
                fields: (sec.fields || []).map((f, fi) =>
                  fi !== fieldIdx ? f : { ...f, [key]: val }
                ),
              }
        ),
      };
    });
  };

  const handleAddField = (secIdx) => {
    setEditSchema((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        sections: prev.sections.map((sec, si) => {
          if (si !== secIdx) return sec;
          const nextNum = (sec.fields || []).length + 1;
          return {
            ...sec,
            fields: [
              ...(sec.fields || []),
              {
                key: `kolom_baru_${Date.now().toString(36)}_${nextNum}`,
                label: `Kolom Tambahan ${nextNum}`,
                type: 'paragraf',
                required: false,
                source: 'ai',
                ai_hint: '',
                order: nextNum,
              },
            ],
          };
        }),
      };
    });
  };

  const handleRemoveField = (secIdx, fieldIdx) => {
    setEditSchema((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        sections: prev.sections.map((sec, si) =>
          si !== secIdx
            ? sec
            : {
                ...sec,
                fields: (sec.fields || []).filter((_, fi) => fi !== fieldIdx),
              }
        ),
      };
    });
  };

  const handleSaveTemplateEdit = async (e) => {
    e.preventDefault();
    if (!editingTpl || savingTpl) return;
    setSavingTpl(true);
    try {
      const res = await kurikulumApi.updateTemplate(editingTpl.id, {
        ...editMeta,
        schema: editSchema,
      });
      if (res?.success && res.data) {
        setEditingTpl(null);
        await onTemplatesChanged?.();
        onBanner?.({
          type: 'success',
          message: `Template "${res.data.name}" (v${res.data.version}) berhasil diperbarui.`,
        });
      } else {
        onBanner?.({
          type: 'error',
          message: res?.error?.message || 'Gagal menyimpan perubahan skema template.',
        });
      }
    } finally {
      setSavingTpl(false);
    }
  };

  const handleToggleStatus = async (tpl) => {
    setBusyId(tpl.id);
    try {
      const nextStatus = tpl.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED';
      const res = await kurikulumApi.updateTemplate(tpl.id, { status: nextStatus });
      if (res?.success) {
        await onTemplatesChanged?.();
        onBanner?.({
          type: 'success',
          message: `Status template "${tpl.name}" diubah menjadi ${formatDocStatusLabel(nextStatus)}.`,
        });
      }
    } finally {
      setBusyId('');
    }
  };

  const handleDeleteTemplate = async (tpl) => {
    setBusyId(tpl.id);
    try {
      const res = await kurikulumApi.deleteTemplate(tpl.id);
      if (res?.success) {
        if (editingTpl?.id === tpl.id) {
          setEditingTpl(null);
          setEditSchema(null);
        }
        await onTemplatesChanged?.();
        onBanner?.({
          type: 'success',
          message: res?.data?.archived
            ? `Template "${tpl.name}" sudah dipakai guru sehingga diarsipkan dengan aman.`
            : `Template "${tpl.name}" berhasil dihapus.`,
        });
      } else {
        onBanner?.({
          type: 'error',
          message: res?.error?.message || 'Gagal menghapus template.',
        });
      }
    } finally {
      setBusyId('');
    }
  };

  const handleSaveOverride = async (e) => {
    e.preventDefault();
    if (savingOv) return;
    setSavingOv(true);
    try {
      const payload = {
        guru_id: ovForm.guru_id.trim() || null,
        monthly_points: Number(ovForm.monthly_points || defaultMonthly),
        daily_points: Number(ovForm.daily_points || defaultDaily),
        expires_at: ovForm.expires_at ? new Date(ovForm.expires_at).toISOString() : null,
        reason: ovForm.reason.trim(),
      };
      const res = await kurikulumApi.upsertQuotaOverride(payload);
      if (res?.success) {
        await loadOverrides();
        onBanner?.({
          type: 'success',
          message: 'Penyesuaian kuota poin AI berhasil disimpan.',
        });
      } else {
        onBanner?.({
          type: 'error',
          message: res?.error?.message || 'Gagal menyimpan penyesuaian kuota AI.',
        });
      }
    } finally {
      setSavingOv(false);
    }
  };

  const handleDeleteOverride = async (id) => {
    const res = await kurikulumApi.deleteQuotaOverride(id);
    if (res?.success) {
      await loadOverrides();
      onBanner?.({ type: 'success', message: 'Penyesuaian kuota AI dihapus.' });
    }
  };

  const executeConfirmDelete = async () => {
    const target = confirmDelete;
    setConfirmDelete(null);
    if (!target) return;
    if (target.type === 'template' && target.item) {
      await handleDeleteTemplate(target.item);
    } else if (target.type === 'override' && target.id) {
      await handleDeleteOverride(target.id);
    }
  };

  return (
    <div className="space-y-4">
      <ConfirmModal
        open={confirmDelete !== null}
        title={confirmDelete?.type === 'template' ? 'Hapus Template DOCX?' : 'Hapus Penyesuaian Kuota AI?'}
        message={
          confirmDelete?.type === 'template'
            ? `Hapus template "${confirmDelete?.item?.name || ''}"? Template yang sudah digunakan guru akan diarsipkan secara aman.`
            : 'Penyesuaian kuota poin AI yang dihapus akan kembali mengikuti batas standar.'
        }
        onCancel={() => setConfirmDelete(null)}
        onConfirm={executeConfirmDelete}
      />

      <header className="page-header">
        <div>
          <span className="badge badge-primary">Pengaturan Kurikulum &amp; Wakakur</span>
          <h1 className="page-title mt-2">
            {AI_FEATURES_ENABLED
              ? 'Kelola Template DOCX Sekolah & Kuota AI'
              : 'Kelola Template Dokumen Sekolah'}
          </h1>
          <p className="page-subtitle">
            {AI_FEATURES_ENABLED
              ? `Unggah format DOCX resmi sekolah (mendukung placeholder {{kolom}} maupun dokumen contoh terstruktur seperti Bedah CP), atur skema kolomnya, dan kelola jatah poin AI guru.`
              : 'Unggah berkas resmi sekolah (.docx / .xlsx) agar dapat langsung diunduh dan digunakan oleh guru.'}
          </p>
        </div>
        <div className="tabs shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('templates')}
            className={`tab ${activeTab === 'templates' ? 'is-active' : ''}`}
          >
            Template Sekolah ({templates.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('cp')}
            className={`tab ${activeTab === 'cp' ? 'is-active' : ''}`}
          >
            Verifikasi CP Resmi
          </button>
          {AI_FEATURES_ENABLED && (
            <button
              type="button"
              onClick={() => setActiveTab('quota')}
              className={`tab ${activeTab === 'quota' ? 'is-active' : ''}`}
            >
              Penyesuaian Kuota AI
            </button>
          )}
        </div>
      </header>

      {activeTab === 'templates' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-5">
            <form onSubmit={handleUploadTemplate} className="card space-y-4">
              <input
                ref={replaceFileInputRef}
                type="file"
                accept=".docx,.xlsx"
                className="hidden"
                onChange={handleReplaceFileSelected}
              />
              <div className="card-head">
                <div>
                  <h2 className="card-title">
                    {AI_FEATURES_ENABLED
                      ? 'Unggah Template Dokumen Sekolah (0 Poin AI)'
                      : 'Unggah Template Dokumen Sekolah'}
                  </h2>
                  <p className="card-subtitle">
                    Bisa dipakai ulang untuk sekolah mana pun: unggah berkas Word (.docx) atau Excel (.xlsx) agar kop, logo, font, dan tabel asli sekolah tetap utuh saat diunduh guru.
                  </p>
                </div>
              </div>
              <div className="form">
                <div className="field field-full">
                  <label htmlFor="tpl-name" className="label">Nama Template</label>
                  <input
                    id="tpl-name"
                    type="text"
                    value={uploadName}
                    onChange={(e) => setUploadName(e.target.value)}
                    placeholder="Contoh: Format Resmi Modul Ajar Sekolah"
                    className="input"
                  />
                </div>
                <div className="field">
                  <label htmlFor="tpl-doc-type" className="label">Jenis Dokumen</label>
                  <select
                    id="tpl-doc-type"
                    value={uploadDocType}
                    onChange={(e) => setUploadDocType(e.target.value)}
                    className="select"
                  >
                    {docTypes.map((dt) => (
                      <option key={dt.code} value={dt.code}>
                        {dt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="tpl-status" className="label">Status Awal</label>
                  <select
                    id="tpl-status"
                    value={uploadStatus}
                    onChange={(e) => setUploadStatus(e.target.value)}
                    className="select"
                  >
                    <option value="PUBLISHED">Langsung Diterbitkan</option>
                    <option value="DRAFT">Simpan sebagai Draf</option>
                  </select>
                </div>
                <div className="field field-full">
                  <label htmlFor="tpl-subject" className="label">Khusus Mata Pelajaran (Opsional)</label>
                  <select
                    id="tpl-subject"
                    value={uploadSubjectCode}
                    onChange={(e) => setUploadSubjectCode(e.target.value)}
                    className="select"
                  >
                    <option value="">Berlaku untuk Semua Mapel</option>
                    <option value="PAI">PAI &amp; Budi Pekerti (PAI)</option>
                    <option value="PP">Pendidikan Pancasila (PP)</option>
                    <option value="BI">Bahasa Indonesia (BI)</option>
                    <option value="MAT">Matematika (MAT)</option>
                    <option value="BIG">Bahasa Inggris (BIG)</option>
                    <option value="IPA">Ilmu Pengetahuan Alam (IPA)</option>
                    <option value="IPS">Ilmu Pengetahuan Sosial (IPS)</option>
                    <option value="PJOK">PJOK (PJOK)</option>
                    <option value="INF">Informatika (INF)</option>
                    <option value="SBP">Seni Budaya &amp; Prakarya (SBP)</option>
                  </select>
                </div>
                <div className="field field-full">
                  <label htmlFor="tpl-desc" className="label">Deskripsi Singkat (Opsional)</label>
                  <input
                    id="tpl-desc"
                    type="text"
                    value={uploadDesc}
                    onChange={(e) => setUploadDesc(e.target.value)}
                    placeholder="Keterangan peruntukan template untuk guru"
                    className="input"
                  />
                </div>
                <div className="field field-full">
                  <label htmlFor="tpl-file" className="label required">Pilih Berkas .docx / .xlsx (Maks 10 MB)</label>
                  <input
                    id="tpl-file"
                    type="file"
                    required
                    accept=".docx,.xlsx"
                    onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                    className="input"
                  />
                </div>
                <label className="check field-full">
                  <input
                    type="checkbox"
                    checked={uploadDefault}
                    onChange={(e) => setUploadDefault(e.target.checked)}
                  />
                  <span>Jadikan template utama untuk jenis dokumen ini</span>
                </label>
              </div>
              <button
                type="submit"
                disabled={!uploadFile || uploading}
                className="btn btn-primary w-full"
              >
                {uploading
                  ? 'Mengunggah Template...'
                  : AI_FEATURES_ENABLED
                  ? 'Unggah & Deteksi Skema Kolom'
                  : 'Unggah Template Sekolah'}
              </button>

              <div className="p-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] space-y-2">
                <button
                  type="button"
                  onClick={() => setShowPlaceholderGuide((v) => !v)}
                  className="w-full flex items-center justify-between gap-2 text-left text-xs font-semibold text-[var(--primary)] bg-transparent border-0 cursor-pointer p-0"
                >
                  <span>Panduan Penanda Otomatis (Klik untuk Salin ke Word/Excel)</span>
                  <span>{showPlaceholderGuide ? 'Tutup' : 'Buka'}</span>
                </button>
                {showPlaceholderGuide && (
                  <div className="space-y-2 pt-1 text-[11px]">
                    <p className="m-0 text-[var(--text-muted)]">
                      Tempel penanda ini di berkas Word (.docx) atau Excel (.xlsx) sekolah Anda. Saat guru membuat dokumen, penanda diganti otomatis dengan data sekolah, guru, dan isi rancangan.
                    </p>
                    <div>
                      <p className="m-0 mb-1 font-semibold text-[var(--text)]">Identitas Umum Sekolah:</p>
                      <div className="flex flex-wrap gap-1.5">
                        {commonPlaceholders.map((tok) => (
                          <button
                            key={tok}
                            type="button"
                            onClick={() => handleCopyPlaceholder(tok)}
                            className="px-2 py-0.5 rounded bg-white border border-[var(--border)] text-[var(--primary)] cursor-pointer hover:bg-[var(--primary-soft)]"
                          >
                            {copiedPlaceholder === tok ? 'Tersalin!' : tok}
                          </button>
                        ))}
                      </div>
                    </div>
                    {docSpecificPlaceholders.length > 0 && (
                      <div>
                        <p className="m-0 mb-1 font-semibold text-[var(--text)]">
                          Khusus {formatDocTypeLabel(uploadDocType, docTypes)}:
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {docSpecificPlaceholders.map((tok) => (
                            <button
                              key={tok}
                              type="button"
                              onClick={() => handleCopyPlaceholder(tok)}
                              className="px-2 py-0.5 rounded bg-white border border-[var(--border)] text-[var(--text)] cursor-pointer hover:bg-[var(--primary-soft)]"
                            >
                              {copiedPlaceholder === tok ? 'Tersalin!' : tok}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </form>
          </div>

          <div className="lg:col-span-7">
            <section className="card space-y-3">
              <div className="card-head">
                <div>
                  <h2 className="card-title">Daftar Template Tersimpan</h2>
                  <p className="card-subtitle">
                    Klik &ldquo;Unduh Berkas Asli&rdquo; untuk mengedit kop, logo, warna, dan tabel di Word/Excel, lalu unggah kembali lewat &ldquo;Ganti Berkas&rdquo;.
                  </p>
                </div>
              </div>
              {templates.length === 0 ? (
                <div className="empty">Belum ada template dokumen sekolah yang diunggah.</div>
              ) : (
                <div className="space-y-3">
                  {templates.map((tpl) => {
                    const isSelected = editingTpl?.id === tpl.id;
                    const fmtLabel = String(tpl.file_format || (String(tpl.source_file_name || '').toLowerCase().endsWith('.xlsx') ? 'xlsx' : 'docx')).toUpperCase();
                    const modeLabel =
                      tpl.template_mode === 'placeholder'
                        ? 'Format Otomatis (Siap Edit di Word/Excel)'
                        : 'Contoh Dokumen Terstruktur';
                    return (
                      <div
                        key={tpl.id}
                        className={`p-4 rounded-xl bg-white border space-y-2 ${isSelected ? 'border-[var(--primary)]' : 'border-[var(--border)]'}`}
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="badge badge-primary">
                            {formatDocTypeLabel(tpl.doc_type, docTypes)}
                          </span>
                          <span className="badge badge-info">{fmtLabel}</span>
                          <span className={`badge ${tpl.status === 'PUBLISHED' ? 'badge-success' : 'badge-warning'}`}>
                            {formatDocStatusLabel(tpl.status, docStatuses)}
                          </span>
                          {tpl.is_default && <span className="badge badge-info">Utama</span>}
                          {tpl.subject_code && (
                            <span className="badge badge-warning">Khusus: {tpl.subject_code}</span>
                          )}
                        </div>
                        <p className="list-title m-0 truncate">{tpl.name}</p>
                        <p className="list-meta m-0">
                          {modeLabel} · v{tpl.version || 1}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => openSchemaEditor(tpl)}
                            className={`btn btn-sm ${isSelected ? 'btn-primary' : 'btn-secondary'}`}
                          >
                            Atur Kolom &amp; Info
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              kurikulumApi
                                .downloadTemplateSource(tpl.id, tpl.source_file_name || tpl.name)
                                .catch((err) => onBanner?.({ type: 'error', message: err.message }))
                            }
                            className="btn btn-secondary btn-sm"
                          >
                            Unduh Berkas Asli
                          </button>
                          <button
                            type="button"
                            disabled={busyId === tpl.id}
                            onClick={() => {
                              setReplaceTargetId(tpl.id);
                              replaceFileInputRef.current?.click();
                            }}
                            className="btn btn-secondary btn-sm"
                          >
                            {busyId === tpl.id ? 'Mengganti...' : 'Ganti Berkas'}
                          </button>
                          <button
                            type="button"
                            onClick={() => kurikulumApi.previewTemplate(tpl.id, 'html', null, tpl.name)}
                            className="btn btn-secondary btn-sm"
                          >
                            Pratinjau HTML
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              kurikulumApi
                                .previewTemplate(tpl.id, fmtLabel.toLowerCase(), null, tpl.name)
                                .catch((err) => onBanner?.({ type: 'error', message: err.message }))
                            }
                            className="btn btn-secondary btn-sm"
                          >
                            Contoh {fmtLabel}
                          </button>
                          {tpl.status !== 'ARCHIVED' && (
                            <button
                              type="button"
                              disabled={busyId === tpl.id}
                              onClick={() => handleToggleStatus(tpl)}
                              className={`btn btn-sm ${tpl.status === 'PUBLISHED' ? 'btn-secondary' : 'btn-primary'}`}
                            >
                              {tpl.status === 'PUBLISHED' ? 'Jadikan Draf' : 'Terbitkan'}
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busyId === tpl.id}
                            onClick={() => setConfirmDelete({ type: 'template', item: tpl })}
                            className="btn btn-danger btn-sm"
                          >
                            Hapus
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          <Modal
            isOpen={Boolean(editingTpl && editSchema)}
            onClose={() => !savingTpl && setEditingTpl(null)}
            title={editingTpl ? `Atur Kolom & Info: ${editingTpl.name}` : ''}
            subtitle={
              editingTpl
                ? `Berkas: ${editingTpl.source_file_name || '-'} · Versi ${editingTpl.version || 1}`
                : ''
            }
            size="xl"
            footerActions={
              <>
                <button
                  type="button"
                  disabled={savingTpl}
                  onClick={() => setEditingTpl(null)}
                  className="btn btn-secondary"
                >
                  Tutup
                </button>
                <button
                  type="submit"
                  form="tpl-schema-edit-form"
                  disabled={savingTpl}
                  className="btn btn-primary"
                >
                  {savingTpl ? 'Menyimpan...' : 'Simpan Skema & Pengaturan'}
                </button>
              </>
            }
          >
            {editingTpl && editSchema && (
              <form id="tpl-schema-edit-form" onSubmit={handleSaveTemplateEdit} className="space-y-4">
                <div className="form">
                  <div className="field">
                    <label htmlFor="tpl-edit-name" className="label">Nama Template</label>
                    <input
                      id="tpl-edit-name"
                      type="text"
                      value={editMeta.name}
                      placeholder="Nama template sekolah..."
                      onChange={(e) => setEditMeta((p) => ({ ...p, name: e.target.value }))}
                      className="input"
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="tpl-edit-type" className="label">Jenis Dokumen</label>
                    <select
                      id="tpl-edit-type"
                      value={editMeta.doc_type}
                      onChange={(e) => setEditMeta((p) => ({ ...p, doc_type: e.target.value }))}
                      className="select"
                    >
                      {docTypes.map((dt) => (
                        <option key={dt.code} value={dt.code}>
                          {dt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="tpl-edit-status" className="label">Status</label>
                    <select
                      id="tpl-edit-status"
                      value={editMeta.status}
                      onChange={(e) => setEditMeta((p) => ({ ...p, status: e.target.value }))}
                      className="select"
                    >
                      <option value="DRAFT">Draf</option>
                      <option value="PUBLISHED">Diterbitkan</option>
                      <option value="ARCHIVED">Diarsipkan</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-4">
                  {(editSchema.sections || []).map((sec, si) => (
                    <div key={`${sec.key}-${si}`} className="doc-box space-y-3">
                      <div className="toolbar">
                        <input
                          type="text"
                          value={sec.title}
                          placeholder="Judul bagian skema..."
                          aria-label="Judul bagian skema"
                          onChange={(e) =>
                            setEditSchema((prev) => ({
                              ...prev,
                              sections: prev.sections.map((s, idx) =>
                                idx === si ? { ...s, title: e.target.value } : s
                              ),
                            }))
                          }
                          className="input flex-1 min-w-50"
                        />
                        <button
                          type="button"
                          onClick={() => handleAddField(si)}
                          className="btn btn-secondary btn-sm"
                        >
                          + Tambah Kolom
                        </button>
                      </div>

                      <div className="space-y-3">
                        {(sec.fields || []).map((fld, fi) => (
                          <div
                            key={`${fld.key}-${fi}`}
                            className="p-4 rounded-xl bg-white border border-[var(--border)] space-y-2"
                          >
                            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                              <div className="field min-w-0 md:col-span-4">
                                <label className="label">Label Kolom</label>
                                <input
                                  type="text"
                                  value={fld.label}
                                  title={fld.label}
                                  placeholder="Nama label kolom..."
                                  onChange={(e) => handleFieldChange(si, fi, 'label', e.target.value)}
                                  className="input"
                                />
                              </div>
                              <div className="field min-w-0 md:col-span-3">
                                <label className="label">Tipe Isian</label>
                                <select
                                  value={fld.type}
                                  onChange={(e) => handleFieldChange(si, fi, 'type', e.target.value)}
                                  className="select"
                                >
                                  {fieldTypes.map((ft) => (
                                    <option key={ft.value} value={ft.value}>
                                      {ft.label}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div className="field min-w-0 md:col-span-3">
                                <label className="label">Sumber Data</label>
                                <select
                                  value={fld.source}
                                  onChange={(e) => handleFieldChange(si, fi, 'source', e.target.value)}
                                  className="select"
                                >
                                  {fieldSources.map((fs) => (
                                    <option key={fs.value} value={fs.value}>
                                      {fs.label}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div className="md:col-span-2 flex md:justify-end">
                                <button
                                  type="button"
                                  onClick={() => handleRemoveField(si, fi)}
                                  className="btn btn-danger btn-sm w-full md:w-auto"
                                  title="Hapus kolom"
                                >
                                  Hapus
                                </button>
                              </div>
                            </div>
                            <p className="hint m-0 truncate" title={fld.key}>
                              Kode: <code>{fld.key}</code>
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </form>
            )}
          </Modal>
        </div>
      )}

      {activeTab === 'cp' && (
        <section className="card space-y-4">
          <div className="card-head">
            <div>
              <h2 className="card-title">Verifikasi CP Resmi (Hasil Ekstraksi PDF)</h2>
              <p className="card-subtitle">
                Cocokkan teks persis dan nomor halaman dengan PDF resmi di folder <code>docs/cp/</code> sebelum mengaktifkan untuk guru.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {cpFilterStatus === 'menunggu_verifikasi' && cpRows.length > 0 && (
                <button
                  type="button"
                  disabled={verifyingCP}
                  onClick={() => handleVerifyCP(cpRows.map((r) => r.id))}
                  className="btn btn-primary btn-sm"
                >
                  {verifyingCP ? 'Memverifikasi...' : `Verifikasi Semua (${cpRows.length})`}
                </button>
              )}
              <button
                type="button"
                disabled={loadingCP}
                onClick={() => loadCPReferences(cpFilterStatus, cpFilterSubject)}
                className="btn btn-secondary btn-sm"
              >
                Muat Ulang
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {[
                { key: 'menunggu_verifikasi', label: 'Menunggu Verifikasi' },
                { key: 'terverifikasi', label: 'Terverifikasi (Aktif)' },
                { key: 'belum_diverifikasi', label: 'Belum Diverifikasi (Lama)' },
                { key: '', label: 'Semua Status' },
              ].map((opt) => (
                <button
                  key={opt.key || 'all'}
                  type="button"
                  onClick={() => setCpFilterStatus(opt.key)}
                  className={`btn btn-sm ${cpFilterStatus === opt.key ? 'btn-primary' : 'btn-secondary'}`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <select
              value={cpFilterSubject}
              onChange={(e) => setCpFilterSubject(e.target.value)}
              aria-label="Filter Mata Pelajaran CP"
              className="select w-auto min-w-[210px]"
            >
              <option value="">Semua Mata Pelajaran (10 Mapel)</option>
              <option value="PAI">PAI &amp; Budi Pekerti (PAI)</option>
              <option value="PP">Pendidikan Pancasila (PP)</option>
              <option value="BI">Bahasa Indonesia (BI)</option>
              <option value="MAT">Matematika (MAT)</option>
              <option value="BIG">Bahasa Inggris (BIG)</option>
              <option value="IPA">Ilmu Pengetahuan Alam (IPA)</option>
              <option value="IPS">Ilmu Pengetahuan Sosial (IPS)</option>
              <option value="PJOK">PJOK (PJOK)</option>
              <option value="INF">Informatika (INF)</option>
              <option value="SBP">Seni Budaya &amp; Prakarya (SBP)</option>
            </select>
          </div>

          {loadingCP ? (
            <div className="empty">Memuat daftar CP resmi...</div>
          ) : cpRows.length === 0 ? (
            <div className="empty">
              Tidak ada baris CP pada filter status ini.
            </div>
          ) : (
            <div className="space-y-3">
              {cpRows.map((row) => {
                const statusBadge =
                  row.verification_status === 'terverifikasi'
                    ? 'badge-success'
                    : row.verification_status === 'menunggu_verifikasi'
                      ? 'badge-warning'
                      : 'badge-danger';
                const statusLabel =
                  row.verification_status === 'terverifikasi'
                    ? 'Terverifikasi & Aktif'
                    : row.verification_status === 'menunggu_verifikasi'
                      ? 'Menunggu Verifikasi'
                      : 'Belum Diverifikasi (Nonaktif)';
                return (
                  <article
                    key={row.id}
                    className="p-4 rounded-xl border border-[var(--border)] bg-[var(--bg)] space-y-2"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="badge badge-primary">
                            {row.subject_name || row.subject_code} ({row.subject_code})
                          </span>
                          <span className="badge badge-info">Fase {row.fase}</span>
                          <span className={`badge ${statusBadge}`}>{statusLabel}</span>
                          {row.source_page && (
                            <span className="text-xs font-medium text-[var(--text-muted)]">
                              Halaman PDF: hal. {row.source_page}
                            </span>
                          )}
                        </div>
                        <h3 className="text-sm font-semibold text-[var(--text)] m-0">
                          Elemen: {row.elemen}
                        </h3>
                        <p className="text-xs text-[var(--text-muted)] m-0">
                          Sumber: {row.source_ref || '-'}
                        </p>
                      </div>
                      {row.verification_status !== 'terverifikasi' && (
                        <button
                          type="button"
                          disabled={verifyingCP}
                          onClick={() => handleVerifyCP([row.id])}
                          className="btn btn-primary btn-sm shrink-0"
                        >
                          Verifikasi &amp; Aktifkan
                        </button>
                      )}
                    </div>
                    <p className="text-sm leading-relaxed whitespace-pre-wrap text-[var(--text)] bg-white p-3 rounded-lg border border-[var(--border)] m-0">
                      {row.cp_text}
                    </p>
                    {row.verification_status === 'terverifikasi' && row.verified_by_name && (
                      <p className="text-xs text-[var(--text-muted)] m-0">
                        Diverifikasi oleh {row.verified_by_name}
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {AI_FEATURES_ENABLED && activeTab === 'quota' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <form onSubmit={handleSaveOverride} className="lg:col-span-5 card space-y-4">
            <div className="card-head">
              <div>
                <h2 className="card-title">Tambah / Ubah Penyesuaian Kuota Poin AI</h2>
                <p className="card-subtitle">
                  Kosongkan ID Guru untuk mengatur kuota global sementara (misalnya saat musim awal semester).
                </p>
              </div>
            </div>
            <div className="form">
              <div className="field field-full">
                <label htmlFor="ov-guru" className="label">Pilih Guru (Opsional)</label>
                <select
                  id="ov-guru"
                  value={ovForm.guru_id}
                  onChange={(e) => setOvForm((p) => ({ ...p, guru_id: e.target.value }))}
                  className="select"
                >
                  <option value="">Semua Guru (Global)</option>
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.full_name}{t.nip ? ` (${t.nip})` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="ov-monthly" className="label required">Batas Bulanan (Poin)</label>
                <input
                  id="ov-monthly"
                  type="number"
                  min="1"
                  required
                  placeholder="Contoh: 400"
                  value={ovForm.monthly_points}
                  onChange={(e) => setOvForm((p) => ({ ...p, monthly_points: e.target.value }))}
                  className="input"
                />
              </div>
              <div className="field">
                <label htmlFor="ov-daily" className="label required">Batas Harian (Poin)</label>
                <input
                  id="ov-daily"
                  type="number"
                  min="1"
                  required
                  placeholder="Contoh: 100"
                  value={ovForm.daily_points}
                  onChange={(e) => setOvForm((p) => ({ ...p, daily_points: e.target.value }))}
                  className="input"
                />
              </div>
              <div className="field field-full">
                <label htmlFor="ov-exp" className="label">Berlaku Hingga (Opsional)</label>
                <input
                  id="ov-exp"
                  type="date"
                  value={ovForm.expires_at}
                  onChange={(e) => setOvForm((p) => ({ ...p, expires_at: e.target.value }))}
                  className="input"
                />
              </div>
              <div className="field field-full">
                <label htmlFor="ov-reason" className="label">Alasan Penyesuaian</label>
                <input
                  id="ov-reason"
                  type="text"
                  placeholder="Contoh: Tambahan kuota penyusunan modul"
                  value={ovForm.reason}
                  onChange={(e) => setOvForm((p) => ({ ...p, reason: e.target.value }))}
                  className="input"
                />
              </div>
            </div>
            <button type="submit" disabled={savingOv} className="btn btn-primary w-full">
              {savingOv ? 'Menyimpan...' : 'Simpan Penyesuaian Kuota'}
            </button>
          </form>

          <section className="lg:col-span-7 card space-y-3">
            <div className="card-head">
              <h2 className="card-title">Daftar Penyesuaian Kuota Aktif</h2>
            </div>
            {loadingOverrides ? (
              <div className="empty">Memuat penyesuaian kuota...</div>
            ) : overrides.length === 0 ? (
              <div className="empty">
                Belum ada penyesuaian kuota tambahan. Saat ini berlaku batas standar ({defaultMonthly} poin/bulan, {defaultDaily} poin/hari).
              </div>
            ) : (
              <div className="list">
                {overrides.map((ov) => {
                  const matchedTeacher = teachers.find((t) => t.id === ov.guru_id);
                  return (
                    <div key={ov.id} className="list-item">
                      <div>
                        <p className="list-title">
                          {ov.guru_id
                            ? matchedTeacher
                              ? `${matchedTeacher.full_name}${matchedTeacher.nip ? ` (NIP ${matchedTeacher.nip})` : ''}`
                              : `Guru ID: ${ov.guru_id}`
                            : 'Semua Guru (Global)'}
                        </p>
                        <p className="list-meta">
                          Bulanan: <strong>{ov.monthly_points} poin</strong> · Harian: <strong>{ov.daily_points} poin</strong>
                        </p>
                        {ov.reason && <p className="list-meta">{ov.reason}</p>}
                      </div>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete({ type: 'override', id: ov.id })}
                        className="btn btn-danger btn-sm"
                      >
                        Hapus
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
