'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  DOC_TYPES,
  formatDocStatusLabel,
  formatDocTypeLabel,
  kurikulumApi,
  parseTemplateSchema,
} from '@/lib/kurikulumApi';

const FIELD_TYPES = [
  { value: 'teks', label: 'Teks Singkat' },
  { value: 'paragraf', label: 'Paragraf / Uraian' },
  { value: 'daftar', label: 'Daftar Poin' },
  { value: 'tabel', label: 'Tabel Terstruktur' },
];

const FIELD_SOURCES = [
  { value: 'ai', label: 'Disusun AI & Guru' },
  { value: 'manual', label: 'Isi Manual Guru' },
  { value: 'master:sekolah', label: 'Master: Nama Sekolah' },
  { value: 'master:mapel', label: 'Master: Mata Pelajaran' },
  { value: 'master:guru', label: 'Master: Nama Guru' },
  { value: 'master:kelas', label: 'Master: Kelas / Rombel' },
  { value: 'master:tingkat', label: 'Master: Tingkat / Fase' },
  { value: 'master:tahun_ajaran', label: 'Master: Tahun Ajaran' },
  { value: 'master:semester', label: 'Master: Semester' },
  { value: 'master:alokasi_jp', label: 'Master: Alokasi JP' },
];

export default function TemplateManagerPanel({
  templates = [],
  onTemplatesChanged,
  onBanner,
  onBack,
}) {
  const [activeTab, setActiveTab] = useState('templates'); // 'templates' | 'quota'

  // Upload state
  const [uploadFile, setUploadFile] = useState(null);
  const [uploadName, setUploadName] = useState('');
  const [uploadDocType, setUploadDocType] = useState('MODUL_AJAR');
  const [uploadDesc, setUploadDesc] = useState('');
  const [uploadStatus, setUploadStatus] = useState('PUBLISHED');
  const [uploadDefault, setUploadDefault] = useState(true);
  const [uploading, setUploading] = useState(false);

  // Schema editor state
  const [editingTpl, setEditingTpl] = useState(null);
  const [editMeta, setEditMeta] = useState({
    name: '',
    doc_type: 'MODUL_AJAR',
    description: '',
    status: 'DRAFT',
    is_default: false,
  });
  const [editSchema, setEditSchema] = useState(null);
  const [savingTpl, setSavingTpl] = useState(false);
  const [busyId, setBusyId] = useState('');

  // Quota overrides state
  const [overrides, setOverrides] = useState([]);
  const [loadingOverrides, setLoadingOverrides] = useState(false);
  const [ovForm, setOvForm] = useState({
    guru_id: '',
    monthly_points: 800,
    daily_points: 200,
    expires_at: '',
    reason: 'Musim awal semester penyusunan perangkat',
  });
  const [savingOv, setSavingOv] = useState(false);

  const loadOverrides = useCallback(async () => {
    setLoadingOverrides(true);
    try {
      const res = await kurikulumApi.listQuotaOverrides();
      if (res?.success && Array.isArray(res.data)) {
        setOverrides(res.data);
      }
    } finally {
      setLoadingOverrides(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'quota') {
      loadOverrides();
    }
  }, [activeTab, loadOverrides]);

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
      fd.append('description', uploadDesc.trim());
      fd.append('status', uploadStatus);
      fd.append('is_default', uploadDefault ? 'true' : 'false');

      const res = await kurikulumApi.uploadTemplate(fd);
      if (res?.success && res.data?.template) {
        setUploadFile(null);
        setUploadName('');
        setUploadDesc('');
        await onTemplatesChanged?.();
        openSchemaEditor(res.data.template);
        onBanner?.({
          type: 'success',
          message: `${res.data.notice || 'Template berhasil diunggah'} (0 poin kuota guru).`,
        });
      } else {
        onBanner?.({
          type: 'error',
          message: res?.error?.message || 'Gagal mengunggah template DOCX sekolah.',
        });
      }
    } finally {
      setUploading(false);
    }
  };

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
        setEditingTpl(res.data);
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
        monthly_points: Number(ovForm.monthly_points || 400),
        daily_points: Number(ovForm.daily_points || 100),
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

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-primary-300/80 bg-primary-100/60 p-5 sm:p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <span className="inline-flex items-center px-3 py-0.5 rounded-full text-[11px] font-bold bg-neutral-50 text-primary-700 border border-primary-300/80">
            Pengaturan Kurikulum &amp; Wakakur
          </span>
          <h1 className="text-xl font-bold text-neutral-1000">
            Kelola Template DOCX Sekolah &amp; Kuota AI
          </h1>
          <p className="text-xs text-neutral-700 max-w-2xl">
            Unggah format DOCX resmi sekolah (mendukung placeholder {'{{kolom}}'} maupun dokumen contoh terstruktur seperti Bedah CP), atur skema kolomnya, dan kelola jatah poin AI guru.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('templates')}
            className={`px-4 py-2 rounded-full text-xs font-bold border transition cursor-pointer ${
              activeTab === 'templates'
                ? 'bg-primary-500 text-neutral-50 border-primary-500'
                : 'bg-neutral-50 text-neutral-800 border-neutral-300 hover:border-primary-300'
            }`}
          >
            Template DOCX Sekolah ({templates.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('quota')}
            className={`px-4 py-2 rounded-full text-xs font-bold border transition cursor-pointer ${
              activeTab === 'quota'
                ? 'bg-primary-500 text-neutral-50 border-primary-500'
                : 'bg-neutral-50 text-neutral-800 border-neutral-300 hover:border-primary-300'
            }`}
          >
            Penyesuaian Kuota AI
          </button>
          <button
            type="button"
            onClick={onBack}
            className="px-4 py-2 rounded-full border border-neutral-300 bg-neutral-50 text-xs font-bold text-neutral-800 hover:border-primary-300 cursor-pointer"
          >
            Kembali ke Daftar
          </button>
        </div>
      </section>

      {activeTab === 'templates' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Kolom Kiri: Unggah & Daftar Template */}
          <div className="xl:col-span-5 space-y-5">
            <form
              onSubmit={handleUploadTemplate}
              className="rounded-2xl border border-neutral-300 bg-neutral-50 p-5 shadow-xs space-y-3.5"
            >
              <h2 className="text-sm font-bold text-neutral-1000 border-b border-neutral-300 pb-2">
                Unggah Template DOCX Baru (0 Poin AI)
              </h2>
              <div>
                <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                  Nama Template
                </label>
                <input
                  type="text"
                  value={uploadName}
                  onChange={(e) => setUploadName(e.target.value)}
                  placeholder="Contoh: Format Resmi Modul Ajar Spenspra"
                  className="w-full rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-1000"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                    Jenis Dokumen
                  </label>
                  <select
                    value={uploadDocType}
                    onChange={(e) => setUploadDocType(e.target.value)}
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
                    Status Awal
                  </label>
                  <select
                    value={uploadStatus}
                    onChange={(e) => setUploadStatus(e.target.value)}
                    className="w-full rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs font-semibold text-neutral-1000"
                  >
                    <option value="PUBLISHED">Langsung Diterbitkan</option>
                    <option value="DRAFT">Simpan sebagai Draf</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                  Deskripsi Singkat (Opsional)
                </label>
                <input
                  type="text"
                  value={uploadDesc}
                  onChange={(e) => setUploadDesc(e.target.value)}
                  placeholder="Keterangan peruntukan template untuk guru"
                  className="w-full rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-1000"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                  Pilih Berkas .docx (Maks 10 MB)
                </label>
                <input
                  type="file"
                  required
                  accept=".docx"
                  onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                  className="w-full rounded-lg border border-neutral-300 bg-neutral-100 px-3 py-2 text-xs"
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-neutral-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={uploadDefault}
                  onChange={(e) => setUploadDefault(e.target.checked)}
                />
                <span>Jadikan template utama untuk jenis dokumen ini</span>
              </label>
              <button
                type="submit"
                disabled={!uploadFile || uploading}
                className="w-full py-2.5 rounded-lg bg-primary-500 text-xs font-bold text-neutral-50 hover:bg-primary-700 disabled:opacity-50 cursor-pointer"
              >
                {uploading ? 'Mengunggah & Mendeteksi Skema...' : 'Unggah & Deteksi Skema Kolom'}
              </button>
            </form>

            <section className="rounded-2xl border border-neutral-300 bg-neutral-50 p-5 shadow-xs space-y-3">
              <h2 className="text-sm font-bold text-neutral-1000 border-b border-neutral-300 pb-2">
                Daftar Template Tersimpan
              </h2>
              {templates.length === 0 ? (
                <p className="text-xs text-neutral-700 py-4 text-center">
                  Belum ada template DOCX sekolah yang diunggah.
                </p>
              ) : (
                <div className="space-y-3">
                  {templates.map((tpl) => {
                    const isSelected = editingTpl?.id === tpl.id;
                    return (
                      <div
                        key={tpl.id}
                        className={`rounded-xl border p-3.5 space-y-2.5 ${
                          isSelected
                            ? 'border-primary-500 bg-primary-50/70'
                            : 'border-neutral-300 bg-neutral-100/70'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 mb-1">
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary-100 text-primary-800">
                                {formatDocTypeLabel(tpl.doc_type)}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                  tpl.status === 'PUBLISHED'
                                    ? 'bg-success-50 text-success-800 border-success-300'
                                    : 'bg-accent-100 text-accent-1000 border-accent-300'
                                }`}
                              >
                                {formatDocStatusLabel(tpl.status)}
                              </span>
                              {tpl.is_default && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-secondary-100 text-secondary-900">
                                  Utama
                                </span>
                              )}
                            </div>
                            <p className="text-xs font-bold text-neutral-1000 truncate">{tpl.name}</p>
                            <p className="text-[11px] text-neutral-700">
                              Mode:{' '}
                              {tpl.template_mode === 'placeholder'
                                ? 'Placeholder {{...}}'
                                : 'Contoh Terstruktur'}{' '}
                              · v{tpl.version || 1}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={() => openSchemaEditor(tpl)}
                            className="px-3 py-1 rounded-full bg-primary-500 text-[11px] font-bold text-neutral-50 hover:bg-primary-700 cursor-pointer"
                          >
                            Sunting Skema
                          </button>
                          <button
                            type="button"
                            onClick={() => kurikulumApi.previewTemplate(tpl.id, 'html', null, tpl.name)}
                            className="px-3 py-1 rounded-full border border-neutral-300 bg-neutral-50 text-[11px] font-semibold text-neutral-800 hover:border-primary-300 cursor-pointer"
                          >
                            Pratinjau HTML
                          </button>
                          <button
                            type="button"
                            onClick={() => kurikulumApi.previewTemplate(tpl.id, 'docx', null, tpl.name)}
                            className="px-3 py-1 rounded-full border border-neutral-300 bg-neutral-50 text-[11px] font-semibold text-neutral-800 hover:border-primary-300 cursor-pointer"
                          >
                            Contoh DOCX
                          </button>
                          {tpl.status !== 'ARCHIVED' && (
                            <button
                              type="button"
                              disabled={busyId === tpl.id}
                              onClick={() => handleToggleStatus(tpl)}
                              className="px-3 py-1 rounded-full border border-secondary-300 bg-secondary-50 text-[11px] font-semibold text-secondary-900 cursor-pointer"
                            >
                              {tpl.status === 'PUBLISHED' ? 'Jadikan Draf' : 'Terbitkan'}
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busyId === tpl.id}
                            onClick={() => handleDeleteTemplate(tpl)}
                            className="px-3 py-1 rounded-full border border-danger-300 bg-danger-50 text-[11px] font-semibold text-danger-500 cursor-pointer"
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

          {/* Kolom Kanan: Editor Skema Kolom Template */}
          <div className="xl:col-span-7">
            {!editingTpl || !editSchema ? (
              <div className="rounded-2xl border border-dashed border-neutral-300 bg-neutral-50 p-10 text-center space-y-2">
                <p className="text-sm font-bold text-neutral-1000">
                  Pilih Template untuk Mengatur Skema Kolom
                </p>
                <p className="text-xs text-neutral-700 max-w-md mx-auto">
                  Klik &ldquo;Sunting Skema&rdquo; pada daftar template di samping, atau unggah berkas .docx baru untuk memeriksa dan menyesuaikan kolom otomatis.
                </p>
              </div>
            ) : (
              <form
                onSubmit={handleSaveTemplateEdit}
                className="rounded-2xl border border-neutral-300 bg-neutral-50 p-5 sm:p-6 shadow-xs space-y-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-300 pb-3">
                  <div>
                    <h2 className="text-sm font-bold text-neutral-1000">
                      Skema Kolom: {editingTpl.name}
                    </h2>
                    <p className="text-[11px] text-neutral-700">
                      Berkas: {editingTpl.source_file_name} · Versi {editingTpl.version}
                    </p>
                  </div>
                  <button
                    type="submit"
                    disabled={savingTpl}
                    className="px-4 py-2 rounded-lg bg-primary-500 text-xs font-bold text-neutral-50 hover:bg-primary-700 disabled:opacity-50 cursor-pointer"
                  >
                    {savingTpl ? 'Menyimpan...' : 'Simpan Skema & Pengaturan'}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                      Nama Template
                    </label>
                    <input
                      type="text"
                      value={editMeta.name}
                      onChange={(e) => setEditMeta((p) => ({ ...p, name: e.target.value }))}
                      className="w-full rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs font-semibold text-neutral-1000"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                      Jenis Dokumen
                    </label>
                    <select
                      value={editMeta.doc_type}
                      onChange={(e) => setEditMeta((p) => ({ ...p, doc_type: e.target.value }))}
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
                      Status
                    </label>
                    <select
                      value={editMeta.status}
                      onChange={(e) => setEditMeta((p) => ({ ...p, status: e.target.value }))}
                      className="w-full rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs font-semibold text-neutral-1000"
                    >
                      <option value="DRAFT">Draf</option>
                      <option value="PUBLISHED">Diterbitkan</option>
                      <option value="ARCHIVED">Diarsipkan</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-4">
                  {(editSchema.sections || []).map((sec, si) => (
                    <div
                      key={`${sec.key}-${si}`}
                      className="rounded-xl border border-neutral-300 bg-neutral-100/70 p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <input
                          type="text"
                          value={sec.title}
                          onChange={(e) =>
                            setEditSchema((prev) => ({
                              ...prev,
                              sections: prev.sections.map((s, idx) =>
                                idx === si ? { ...s, title: e.target.value } : s
                              ),
                            }))
                          }
                          className="font-bold text-xs text-neutral-1000 bg-neutral-50 border border-neutral-300 rounded-md px-2.5 py-1.5 flex-1 min-w-[200px]"
                        />
                        <button
                          type="button"
                          onClick={() => handleAddField(si)}
                          className="px-3 py-1.5 rounded-full border border-primary-300 bg-primary-50 text-[11px] font-bold text-primary-700 cursor-pointer"
                        >
                          + Tambah Kolom
                        </button>
                      </div>

                      <div className="space-y-2.5">
                        {(sec.fields || []).map((fld, fi) => (
                          <div
                            key={`${fld.key}-${fi}`}
                            className="rounded-lg border border-neutral-300 bg-neutral-50 p-3 grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center"
                          >
                            <div className="md:col-span-4">
                              <label className="block text-[10px] font-bold text-neutral-700 mb-0.5">
                                Label Kolom ({fld.key})
                              </label>
                              <input
                                type="text"
                                value={fld.label}
                                onChange={(e) => handleFieldChange(si, fi, 'label', e.target.value)}
                                className="w-full rounded-md border border-neutral-300 px-2.5 py-1.5 text-xs font-semibold text-neutral-1000"
                              />
                            </div>
                            <div className="md:col-span-3">
                              <label className="block text-[10px] font-bold text-neutral-700 mb-0.5">
                                Tipe Isian
                              </label>
                              <select
                                value={fld.type}
                                onChange={(e) => handleFieldChange(si, fi, 'type', e.target.value)}
                                className="w-full rounded-md border border-neutral-300 px-2 py-1.5 text-xs font-semibold text-neutral-1000"
                              >
                                {FIELD_TYPES.map((ft) => (
                                  <option key={ft.value} value={ft.value}>
                                    {ft.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div className="md:col-span-4">
                              <label className="block text-[10px] font-bold text-neutral-700 mb-0.5">
                                Sumber Data
                              </label>
                              <select
                                value={fld.source}
                                onChange={(e) => handleFieldChange(si, fi, 'source', e.target.value)}
                                className="w-full rounded-md border border-neutral-300 px-2 py-1.5 text-xs font-semibold text-neutral-1000"
                              >
                                {FIELD_SOURCES.map((fs) => (
                                  <option key={fs.value} value={fs.value}>
                                    {fs.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div className="md:col-span-1 flex justify-end">
                              <button
                                type="button"
                                onClick={() => handleRemoveField(si, fi)}
                                className="text-[11px] font-bold text-danger-500 hover:underline cursor-pointer"
                                title="Hapus kolom"
                              >
                                Hapus
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {activeTab === 'quota' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <form
            onSubmit={handleSaveOverride}
            className="lg:col-span-5 rounded-2xl border border-neutral-300 bg-neutral-50 p-5 shadow-xs space-y-3.5"
          >
            <h2 className="text-sm font-bold text-neutral-1000 border-b border-neutral-300 pb-2">
              Tambah / Ubah Penyesuaian Kuota Poin AI
            </h2>
            <p className="text-[11px] text-neutral-700">
              Kosongkan ID Guru untuk mengatur kuota global sementara (misalnya saat musim awal semester).
            </p>
            <div>
              <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                ID Guru SSO (Opsional)
              </label>
              <input
                type="text"
                value={ovForm.guru_id}
                onChange={(e) => setOvForm((p) => ({ ...p, guru_id: e.target.value }))}
                placeholder="Kosongkan untuk semua guru"
                className="w-full rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-1000"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                  Batas Bulanan (Poin)
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={ovForm.monthly_points}
                  onChange={(e) => setOvForm((p) => ({ ...p, monthly_points: e.target.value }))}
                  className="w-full rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs font-bold text-neutral-1000"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                  Batas Harian (Poin)
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={ovForm.daily_points}
                  onChange={(e) => setOvForm((p) => ({ ...p, daily_points: e.target.value }))}
                  className="w-full rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs font-bold text-neutral-1000"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                Berlaku Hingga (Opsional)
              </label>
              <input
                type="date"
                value={ovForm.expires_at}
                onChange={(e) => setOvForm((p) => ({ ...p, expires_at: e.target.value }))}
                className="w-full rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-1000"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                Alasan Penyesuaian
              </label>
              <input
                type="text"
                value={ovForm.reason}
                onChange={(e) => setOvForm((p) => ({ ...p, reason: e.target.value }))}
                className="w-full rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-1000"
              />
            </div>
            <button
              type="submit"
              disabled={savingOv}
              className="w-full py-2.5 rounded-lg bg-primary-500 text-xs font-bold text-neutral-50 hover:bg-primary-700 disabled:opacity-50 cursor-pointer"
            >
              {savingOv ? 'Menyimpan...' : 'Simpan Penyesuaian Kuota'}
            </button>
          </form>

          <section className="lg:col-span-7 rounded-2xl border border-neutral-300 bg-neutral-50 p-5 shadow-xs space-y-3">
            <h2 className="text-sm font-bold text-neutral-1000 border-b border-neutral-300 pb-2">
              Daftar Penyesuaian Kuota Aktif
            </h2>
            {loadingOverrides ? (
              <p className="text-xs text-neutral-700 py-4 text-center">Memuat penyesuaian kuota...</p>
            ) : overrides.length === 0 ? (
              <p className="text-xs text-neutral-700 py-4 text-center">
                Belum ada penyesuaian kuota tambahan. Saat ini berlaku batas standar (400 poin/bulan, 100 poin/hari).
              </p>
            ) : (
              <div className="space-y-2.5">
                {overrides.map((ov) => (
                  <div
                    key={ov.id}
                    className="rounded-xl border border-neutral-300 bg-neutral-100 p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="text-xs space-y-0.5">
                      <p className="font-bold text-neutral-1000">
                        {ov.guru_id ? `Guru ID: ${ov.guru_id}` : 'Semua Guru (Global)'}
                      </p>
                      <p className="text-neutral-800">
                        Bulanan: <strong>{ov.monthly_points} poin</strong> · Harian:{' '}
                        <strong>{ov.daily_points} poin</strong>
                      </p>
                      {ov.reason && <p className="text-[11px] text-neutral-700">{ov.reason}</p>}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteOverride(ov.id)}
                      className="px-3 py-1 rounded-full border border-danger-300 bg-danger-50 text-[11px] font-semibold text-danger-500 cursor-pointer"
                    >
                      Hapus
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
