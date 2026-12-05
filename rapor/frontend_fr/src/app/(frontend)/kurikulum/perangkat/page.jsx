'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { attendanceApi } from '@/lib/attendanceApi';
import { tokenStorage } from '@/lib/common/tokenStorage';
import { getSchoolAcademicPeriod } from '@/lib/academicPeriod';
import {
  AI_SECTIONS,
  DOC_TYPES,
  EMPTY_TEACHING_CONTENT,
  kurikulumApi,
  parseDocumentContent,
} from '@/lib/features/kurikulum/kurikulumApi';

const linesToArray = (text) =>
  String(text || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

const arrayToLines = (arr) => (Array.isArray(arr) ? arr.join('\n') : '');

function PerangkatAjarContent() {
  const [currentUser, setCurrentUser] = useState(null);
  const initialPeriod = getSchoolAcademicPeriod();
  const [academicYear, setAcademicYear] = useState(initialPeriod.year || '2026/2027');
  const [semester, setSemester] = useState(initialPeriod.semester || 'GANJIL');

  const [subjects, setSubjects] = useState([]);
  const [classes, setClasses] = useState([]);
  const [folders, setFolders] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [quota, setQuota] = useState(null);

  const [scopeFilter, setScopeFilter] = useState('all'); // 'all' | 'mine' | 'shared'
  const [subjectFilter, setSubjectFilter] = useState('');
  const [gradeFilter, setGradeFilter] = useState('');
  const [loading, setLoading] = useState(false);

  // Editor state
  const [editingId, setEditingId] = useState('');
  const [docForm, setDocForm] = useState({
    doc_type: 'RPP',
    subject_code: '',
    subject_name: '',
    grade_level: '7',
    class_targets: '',
    title: '',
    status: 'DRAFT',
    is_shared_reference: true,
    ai_generated: false,
    ai_provider: '',
    ai_tokens_used: 0,
  });
  const [content, setContent] = useState(EMPTY_TEACHING_CONTENT);
  const [topicPrompt, setTopicPrompt] = useState('');
  const [contextNote, setContextNote] = useState('');

  const [generatingKey, setGeneratingKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [syncingWeights, setSyncingWeights] = useState(false);
  const [banner, setBanner] = useState(null);

  // Clone modal
  const [cloneModalOpen, setCloneModalOpen] = useState(false);
  const [cloneTargetGrade, setCloneTargetGrade] = useState('7');
  const [cloneTargetClasses, setCloneTargetClasses] = useState('');
  const [cloneTitle, setCloneTitle] = useState('');

  const roleStr = String(currentUser?.role || currentUser?.roleName || '').toUpperCase();
  const isReadOnlyRole = roleStr.includes('KEPALA');

  useEffect(() => {
    const user = tokenStorage.getUser();
    setCurrentUser(user);
    const period = getSchoolAcademicPeriod();
    if (period?.year) setAcademicYear(period.year);
    if (period?.semester) setSemester(period.semester);

    Promise.all([attendanceApi.getCourses(), attendanceApi.getClasses()])
      .then(([crsRes, clsRes]) => {
        if (crsRes?.success && Array.isArray(crsRes.data)) {
          const list = crsRes.data.map((c) => ({ code: c.code, name: c.name }));
          setSubjects(list);
          if (list.length > 0) {
            setDocForm((prev) => ({
              ...prev,
              subject_code: prev.subject_code || list[0].code,
              subject_name: prev.subject_name || list[0].name,
            }));
          }
        }
        if (clsRes?.success && Array.isArray(clsRes.data)) {
          const names = [...new Set(clsRes.data.map((c) => c.class_code || c.name || c.id).filter(Boolean))];
          setClasses(names);
        }
      })
      .catch(() => {});
  }, []);

  const [myTasks, setMyTasks] = useState({ assignments: [], reminders: [], unread_count: 0 });
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [uploadFile, setUploadFile] = useState(null);
  const [uploadForm, setUploadForm] = useState({
    doc_type: 'RPP',
    subject_code: 'MAT',
    subject_name: 'Matematika',
    grade_level: '7',
    title: '',
    status: 'PUBLISHED',
    notes: '',
  });

  const canViewMonitoring = useMemo(() => {
    const r = String(currentUser?.roleName || currentUser?.role || '').toUpperCase();
    return ['ADMIN', 'ADMIN_RAPOR', 'SUPER_ADMIN', 'KEPALA_SEKOLAH'].includes(r);
  }, [currentUser]);

  const openUploadModal = (presetDocType = 'RPP') => {
    const firstSubj = subjects[0] || { code: 'MAT', name: 'Matematika' };
    const code = subjectFilter || docForm.subject_code || firstSubj.code;
    const matchedSubj = subjects.find((s) => s.code === code) || firstSubj;
    setUploadFile(null);
    setUploadForm({
      doc_type: presetDocType || 'RPP',
      subject_code: code,
      subject_name: matchedSubj.name || code,
      grade_level: gradeFilter || docForm.grade_level || '7',
      title: `${presetDocType} ${matchedSubj.name || code} Kelas ${gradeFilter || docForm.grade_level || '7'}`,
      status: 'PUBLISHED',
      notes: '',
    });
    setUploadModalOpen(true);
  };

  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    if (uploadingDoc || !uploadFile) return;
    setUploadingDoc(true);
    setBanner(null);
    try {
      const fd = new FormData();
      fd.append('file', uploadFile);
      fd.append('academic_year', academicYear);
      fd.append('semester', semester);
      fd.append('subject_code', uploadForm.subject_code);
      fd.append('subject_name', uploadForm.subject_name);
      fd.append('grade_level', uploadForm.grade_level);
      fd.append('doc_type', uploadForm.doc_type);
      fd.append('title', uploadForm.title);
      fd.append('status', uploadForm.status);
      fd.append('notes', uploadForm.notes);

      const res = await kurikulumApi.uploadDocument(fd);
      if (res?.success && res.data) {
        setUploadModalOpen(false);
        setUploadFile(null);
        await loadWorkspace();
        setBanner({
          type: 'success',
          message: `Dokumen "${res.data.title}" berhasil diunggah dan otomatis terekam di monitoring progres guru.`,
        });
      } else {
        setBanner({ type: 'error', message: res?.error?.message || 'Gagal mengunggah file perangkat ajar.' });
      }
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleMarkReminderRead = async (remId) => {
    const res = await kurikulumApi.markReminderRead(remId);
    if (res?.success) {
      setMyTasks((prev) => ({
        ...prev,
        reminders: (prev.reminders || []).map((r) =>
          r.id === remId ? { ...r, read_at: new Date().toISOString() } : r
        ),
        unread_count: Math.max(0, Number(prev.unread_count || 1) - 1),
      }));
    }
  };

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const [fldRes, docRes, qRes, taskRes] = await Promise.all([
        kurikulumApi.getFolders({ academicYear, semester }),
        kurikulumApi.listDocuments({
          academicYear,
          semester,
          subjectCode: subjectFilter,
          gradeLevel: gradeFilter,
          scope: scopeFilter,
        }),
        kurikulumApi.getAIQuota(),
        kurikulumApi.getMyTasks(),
      ]);

      if (fldRes?.success && Array.isArray(fldRes.data)) {
        setFolders(fldRes.data);
      }
      if (docRes?.success && Array.isArray(docRes.data)) {
        setDocuments(docRes.data);
      }
      if (qRes?.success && qRes.data) {
        setQuota(qRes.data);
      }
      if (taskRes?.success && taskRes.data) {
        setMyTasks(taskRes.data);
      }
    } finally {
      setLoading(false);
    }
  }, [academicYear, semester, subjectFilter, gradeFilter, scopeFilter]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const startNewDocument = () => {
    const firstSubj = subjects[0] || { code: 'MAT', name: 'Matematika' };
    setEditingId('');
    setDocForm({
      doc_type: 'RPP',
      subject_code: subjectFilter || firstSubj.code,
      subject_name:
        subjects.find((s) => s.code === (subjectFilter || firstSubj.code))?.name || firstSubj.name,
      grade_level: gradeFilter || '7',
      class_targets: '',
      title: '',
      status: 'DRAFT',
      is_shared_reference: true,
      ai_generated: false,
      ai_provider: '',
      ai_tokens_used: 0,
    });
    setContent(EMPTY_TEACHING_CONTENT);
    setTopicPrompt('');
    setContextNote('');
  };

  const selectDocumentForEdit = (doc) => {
    const parsed = parseDocumentContent(doc.content_json);
    setEditingId(doc.id);
    setDocForm({
      doc_type: doc.doc_type || 'RPP',
      subject_code: doc.subject_code || '',
      subject_name: doc.subject_name || '',
      grade_level: doc.grade_level || '7',
      class_targets: doc.class_targets || '',
      title: doc.title || '',
      status: doc.status || 'DRAFT',
      is_shared_reference: Boolean(doc.is_shared_reference),
      ai_generated: Boolean(doc.ai_generated),
      ai_provider: doc.ai_provider || '',
      ai_tokens_used: Number(doc.ai_tokens_used || 0),
      exported_file_path: doc.exported_file_path || '',
    });
    setContent(parsed);
    setTopicPrompt(parsed.identitas?.materi_pokok || doc.title || '');
  };

  const totalWeight = useMemo(() => {
    const sum = (content.bobot_penilaian || []).reduce(
      (acc, w) => acc + (Number(w.weight_pct) || 0),
      0
    );
    return Math.round(sum * 100) / 100;
  }, [content.bobot_penilaian]);

  const isWeightValid =
    (content.bobot_penilaian || []).length === 0 || Math.abs(totalWeight - 100) <= 0.01;

  const handleGenerateSection = async (sectionKey) => {
    if (isReadOnlyRole || generatingKey) return;
    setGeneratingKey(sectionKey);
    setBanner(null);
    try {
      const res = await kurikulumApi.generateSection({
        doc_type: docForm.doc_type,
        section: sectionKey,
        subject_code: docForm.subject_code,
        subject_name: docForm.subject_name,
        grade_level: docForm.grade_level,
        semester,
        topic: topicPrompt || content.identitas?.materi_pokok || docForm.title,
        context_note: contextNote,
      });

      if (!res?.success || !res.data) {
        setBanner({
          type: 'error',
          message: res?.error?.message || 'Gagal menyusun bagian perangkat ajar.',
        });
        return;
      }

      const result = res.data;
      if (result.quota) setQuota(result.quota);

      const d = result.data || {};
      setContent((prev) => ({
        ...prev,
        ...(typeof d.capaian_pembelajaran === 'string'
          ? { capaian_pembelajaran: d.capaian_pembelajaran }
          : {}),
        ...(Array.isArray(d.tujuan_pembelajaran)
          ? { tujuan_pembelajaran: d.tujuan_pembelajaran }
          : {}),
        ...(Array.isArray(d.alur_tujuan) ? { alur_tujuan: d.alur_tujuan } : {}),
        ...(Array.isArray(d.kegiatan_awal) ? { kegiatan_awal: d.kegiatan_awal } : {}),
        ...(Array.isArray(d.kegiatan_inti) ? { kegiatan_inti: d.kegiatan_inti } : {}),
        ...(Array.isArray(d.kegiatan_penutup) ? { kegiatan_penutup: d.kegiatan_penutup } : {}),
        ...(typeof d.asesmen_formatif === 'string'
          ? { asesmen_formatif: d.asesmen_formatif }
          : {}),
        ...(typeof d.asesmen_sumatif === 'string'
          ? { asesmen_sumatif: d.asesmen_sumatif }
          : {}),
        ...(Array.isArray(d.rubrik) ? { rubrik: d.rubrik } : {}),
        ...(Array.isArray(d.bobot_penilaian) ? { bobot_penilaian: d.bobot_penilaian } : {}),
        ...(typeof d.rpe_ringkasan === 'string' ? { rpe_ringkasan: d.rpe_ringkasan } : {}),
        ...(typeof d.prota_ringkasan === 'string' ? { prota_ringkasan: d.prota_ringkasan } : {}),
        ...(typeof d.promes_ringkasan === 'string' ? { promes_ringkasan: d.promes_ringkasan } : {}),
      }));

      setDocForm((prev) => ({
        ...prev,
        ai_generated: prev.ai_generated || Boolean(result.from_ai),
        ai_provider: result.provider || prev.ai_provider,
        ai_tokens_used: (Number(prev.ai_tokens_used) || 0) + (Number(result.tokens_used) || 0),
      }));

      setBanner({
        type: 'success',
        message: result.notice
          ? result.notice
          : `Bagian ${sectionKey} selesai dibuat oleh ${result.model} (${result.tokens_used} token).`,
      });
    } finally {
      setGeneratingKey('');
    }
  };

  const handleSaveDocument = async (publishStatus = null) => {
    if (isReadOnlyRole) return;
    if (!docForm.title.trim()) {
      setBanner({ type: 'error', message: 'Judul dokumen perangkat ajar wajib diisi.' });
      return;
    }
    if (!isWeightValid) {
      setBanner({
        type: 'error',
        message: `Total bobot penilaian harus 100% (saat ini ${totalWeight}%).`,
      });
      return;
    }

    setSaving(true);
    setBanner(null);
    try {
      const payload = {
        ...docForm,
        academic_year: academicYear,
        semester,
        status: publishStatus || docForm.status,
        content,
      };
      const res = editingId
        ? await kurikulumApi.updateDocument(editingId, payload)
        : await kurikulumApi.createDocument(payload);

      if (res?.success && res.data) {
        selectDocumentForEdit(res.data);
        await loadWorkspace();
        setBanner({
          type: 'success',
          message: `Perangkat ajar "${res.data.title}" (${res.data.status}) berhasil disimpan.`,
        });
      } else {
        setBanner({
          type: 'error',
          message: res?.error?.message || 'Gagal menyimpan perangkat ajar.',
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSyncWeights = async () => {
    if (!editingId || isReadOnlyRole) return;
    const targets = docForm.class_targets
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (targets.length === 0) {
      setBanner({
        type: 'error',
        message: 'Isi field "Kelas Target" (contoh: 7A, 7B) sebelum menyinkronkan bobot ke e-Rapor.',
      });
      return;
    }
    setSyncingWeights(true);
    setBanner(null);
    try {
      const res = await kurikulumApi.syncWeightsToRapor(editingId, targets);
      if (res?.success) {
        setBanner({
          type: 'success',
          message: `Skema bobot 100% berhasil diterapkan ke e-Rapor untuk kelas: ${targets.join(', ')}.`,
        });
      } else {
        setBanner({
          type: 'error',
          message: res?.error?.message || 'Gagal menyinkronkan bobot RPP ke e-Rapor.',
        });
      }
    } finally {
      setSyncingWeights(false);
    }
  };

  const handleExecuteClone = async (e) => {
    e.preventDefault();
    if (!editingId || isReadOnlyRole) return;
    const res = await kurikulumApi.cloneDocument(editingId, {
      target_grade_level: cloneTargetGrade,
      target_class_targets: cloneTargetClasses,
      target_title: cloneTitle,
      academic_year: academicYear,
      semester,
    });
    if (res?.success && res.data) {
      setCloneModalOpen(false);
      selectDocumentForEdit(res.data);
      await loadWorkspace();
      setBanner({
        type: 'success',
        message: 'Dokumen berhasil dikloning lintas kelas paralel (0 token AI).',
      });
    } else {
      setBanner({ type: 'error', message: res?.error?.message || 'Gagal mengkloning dokumen.' });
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

  const matchingGradeClasses = useMemo(
    () =>
      classes.filter((c) => String(c).toUpperCase().startsWith(String(docForm.grade_level || ''))),
    [classes, docForm.grade_level]
  );

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <section className="rounded-xl border border-neutral-300 bg-white p-5 sm:p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-primary-100 text-primary-800 border border-primary-300">
              Perangkat Ajar &amp; AI Hemat Token
            </span>
            {quota && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-secondary-100 text-secondary-1000 border border-secondary-300">
                Kuota AI Harian: {quota.used}/{quota.limit} ({quota.model})
              </span>
            )}
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-neutral-1000">
            Folder Mapel &amp; Generator RPP / Modul Ajar Modular
          </h1>
          <p className="text-xs text-neutral-700">
            Generate per bagian sesuai kebutuhan (hemat token), atur bobot nilai e-Rapor di dalam RPP, clone lintas kelas paralel (0 token), &amp; ekspor DOCX berkop sekolah.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canViewMonitoring && (
            <Link
              href="/kurikulum/monitoring"
              className="px-3.5 py-2 rounded-md border border-secondary-300 bg-secondary-100 text-xs font-bold text-secondary-1000 hover:bg-secondary-200"
            >
              Monitoring Checklist Guru
            </Link>
          )}
          {!isReadOnlyRole && (
            <>
              <button
                type="button"
                onClick={() => openUploadModal('RPP')}
                className="px-3.5 py-2 rounded-md border border-primary-300 bg-primary-100 text-xs font-bold text-primary-800 hover:bg-primary-200 cursor-pointer"
              >
                Upload Dokumen Jadi (PDF/DOCX)
              </button>
              <button
                type="button"
                onClick={startNewDocument}
                className="px-4 py-2 rounded-md bg-primary-500 text-xs font-bold text-white hover:bg-primary-700 cursor-pointer"
              >
                + Buat Perangkat Baru
              </button>
            </>
          )}
        </div>
      </section>

      {banner && (
        <div
          className={`rounded-lg border px-4 py-3 text-xs font-semibold flex items-center justify-between gap-3 ${
            banner.type === 'success'
              ? 'border-success-300 bg-success-50 text-success-800'
              : 'border-[#E6B8B3] bg-danger-50 text-danger-500'
          }`}
        >
          <span>{banner.message}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="underline text-[11px] font-bold cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Panel Target Penugasan & Pengingat Guru */}
      {((myTasks?.reminders || []).some((r) => !r.read_at) || (myTasks?.assignments || []).length > 0) && (
        <section className="rounded-xl border border-neutral-300 bg-white p-4 sm:p-5 shadow-xs space-y-3">
          {(myTasks?.reminders || [])
            .filter((r) => !r.read_at)
            .slice(0, 3)
            .map((rem) => (
              <div
                key={rem.id}
                className="rounded-lg border border-[#E6B8B3] bg-danger-50 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-danger-500 text-white">
                      Pengingat Admin / Kepsek
                    </span>
                    <span className="text-[11px] font-semibold text-neutral-700">
                      Dari {rem.sent_by_name || 'Admin'} ·{' '}
                      {(rem.missing_doc_types || []).length > 0
                        ? `Belum: ${rem.missing_doc_types.join(', ')}`
                        : 'Cek kelengkapan'}
                    </span>
                  </div>
                  <p className="font-semibold text-neutral-1000">{rem.message}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {!isReadOnlyRole && (rem.missing_doc_types || [])[0] && (
                    <button
                      type="button"
                      onClick={() => openUploadModal(rem.missing_doc_types[0])}
                      className="px-3 py-1.5 rounded-md bg-primary-500 text-[11px] font-bold text-white cursor-pointer"
                    >
                      Unggah Sekarang
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleMarkReminderRead(rem.id)}
                    className="px-3 py-1.5 rounded-md border border-neutral-300 bg-white text-[11px] font-bold text-neutral-1000 cursor-pointer"
                  >
                    Tandai Dibaca
                  </button>
                </div>
              </div>
            ))}

          {(myTasks?.assignments || []).length > 0 && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs font-bold uppercase tracking-wide text-neutral-700">
                  Target Penugasan Perangkat Ajar Anda
                </h2>
                <span className="text-[11px] text-neutral-700">
                  Mengunggah PDF/DOCX atau mem-publish di editor otomatis tercatat pada checklist.
                </span>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {myTasks.assignments.map((item) => {
                  const a = item.assignment;
                  const pct = Math.round(item.progress_percent || 0);
                  return (
                    <div
                      key={a.id}
                      className="rounded-lg border border-neutral-300 p-3.5 space-y-2 bg-neutral-50"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-bold text-neutral-1000">{a.title}</p>
                          <p className="text-[11px] text-neutral-700">
                            Tenggat:{' '}
                            {a.due_date
                              ? new Date(a.due_date).toLocaleDateString('id-ID', {
                                  day: '2-digit',
                                  month: 'short',
                                  year: 'numeric',
                                })
                              : '-'}{' '}
                            · {a.require_published ? 'Wajib PUBLISHED' : 'Draft/Publish diterima'}
                          </p>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            item.is_complete
                              ? 'bg-success-50 text-success-800 border border-success-300'
                              : item.has_overdue
                              ? 'bg-danger-50 text-danger-500 border border-[#E6B8B3]'
                              : 'bg-primary-100 text-primary-800 border border-primary-300'
                          }`}
                        >
                          {item.completed_count}/{item.required_count} ({pct}%)
                        </span>
                      </div>

                      <div className="h-1.5 w-full rounded-full bg-white border border-neutral-300 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            item.is_complete
                              ? 'bg-success-500'
                              : item.has_overdue
                              ? 'bg-danger-500'
                              : 'bg-primary-500'
                          }`}
                          style={{ width: `${Math.min(100, pct)}%` }}
                        />
                      </div>

                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {Object.entries(item.cells || {}).map(([dt, cell]) => {
                          const done =
                            cell.status === 'SUBMITTED_ON_TIME' || cell.status === 'SUBMITTED_LATE';
                          return done ? (
                            <span
                              key={dt}
                              className="px-2 py-0.5 rounded-md bg-success-50 text-success-800 border border-success-300 text-[10px] font-bold"
                            >
                              ✓ {dt}
                            </span>
                          ) : (
                            <button
                              key={dt}
                              type="button"
                              disabled={isReadOnlyRole}
                              onClick={() => openUploadModal(dt)}
                              className="px-2 py-0.5 rounded-md bg-white text-danger-500 border border-[#E6B8B3] hover:bg-danger-50 text-[10px] font-bold cursor-pointer disabled:opacity-60"
                            >
                              + Unggah {dt}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Folder Mapel Ringkas */}
      {folders.length > 0 && (
        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {folders.map((fld) => {
            const active =
              subjectFilter === fld.subject_code && gradeFilter === fld.grade_level;
            return (
              <button
                key={`${fld.subject_code}-${fld.grade_level}`}
                type="button"
                onClick={() => {
                  if (active) {
                    setSubjectFilter('');
                    setGradeFilter('');
                  } else {
                    setSubjectFilter(fld.subject_code);
                    setGradeFilter(fld.grade_level);
                  }
                }}
                className={`text-left rounded-lg border p-3.5 transition cursor-pointer ${
                  active
                    ? 'border-primary-500 bg-primary-100/60'
                    : 'border-neutral-300 bg-white hover:border-primary-300'
                }`}
              >
                <span className="inline-block px-2 py-0.5 rounded-sm text-[10px] font-bold bg-primary-100 text-primary-800">
                  Kelas {fld.grade_level}
                </span>
                <p className="text-xs font-bold text-neutral-1000 mt-1.5 truncate">
                  {fld.subject_name || fld.subject_code}
                </p>
                <p className="text-[11px] text-neutral-700 mt-0.5">
                  {fld.total_docs} dok ({fld.published_docs} terbit)
                </p>
              </button>
            );
          })}
        </section>
      )}

      {/* Workspace 2 Kolom */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Kiri: Daftar Folder & Dokumen */}
        <aside className="lg:col-span-4 rounded-lg border border-neutral-300 bg-white p-4 shadow-xs space-y-4">
          <div className="space-y-2.5">
            <div className="flex flex-wrap gap-1.5">
              {[
                { key: 'all', label: 'Semua' },
                { key: 'mine', label: 'Dokumen Saya' },
                { key: 'shared', label: 'Referensi Mapel' },
              ].map((sc) => (
                <button
                  key={sc.key}
                  type="button"
                  onClick={() => setScopeFilter(sc.key)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer ${
                    scopeFilter === sc.key
                      ? 'bg-primary-500 text-white'
                      : 'bg-neutral-100 text-neutral-700 border border-neutral-300'
                  }`}
                >
                  {sc.label}
                </button>
              ))}
            </div>

            <select
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
              className="w-full rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold"
            >
              <option value="">Semua Mata Pelajaran</option>
              {subjects.map((s) => (
                <option key={s.code} value={s.code}>
                  {s.name} ({s.code})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2 max-h-150 overflow-y-auto pr-1">
            {loading ? (
              <p className="text-xs text-neutral-700 py-6 text-center">Memuat perangkat ajar...</p>
            ) : documents.length === 0 ? (
              <p className="text-xs text-neutral-700 py-6 text-center">
                Belum ada perangkat ajar pada filter ini. Gunakan form di samping untuk membuat &amp; menyimpan perangkat baru.
              </p>
            ) : (
              documents.map((doc) => (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => selectDocumentForEdit(doc)}
                  className={`w-full text-left rounded-[10px] border p-3 transition cursor-pointer space-y-1 ${
                    editingId === doc.id
                      ? 'border-primary-500 bg-primary-100/40'
                      : 'border-neutral-300 bg-neutral-100 hover:bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded-sm text-[10px] font-bold bg-primary-100 text-primary-800">
                      {doc.doc_type} · Kls {doc.grade_level}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        doc.status === 'PUBLISHED'
                          ? 'bg-success-50 text-success-800'
                          : 'bg-accent-100 text-accent-1000'
                      }`}
                    >
                      {doc.status}
                    </span>
                  </div>
                  <p className="text-xs font-bold text-neutral-1000 line-clamp-2">{doc.title}</p>
                  <p className="text-[10px] text-neutral-700">
                    {doc.subject_name || doc.subject_code} · {doc.teacher_name || 'Guru'} · v{doc.version}
                  </p>
                </button>
              ))
            )}
          </div>
        </aside>

        {/* Kanan: Editor Modular & Wizard AI */}
        <div className="lg:col-span-8 space-y-5">
          {/* Metadata Dokumen */}
          <section className="rounded-lg border border-neutral-300 bg-white p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-300 pb-3">
              <h2 className="text-sm font-bold text-neutral-1000">
                {editingId ? 'Sunting Perangkat Pembelajaran' : 'Perangkat Pembelajaran Baru'}
              </h2>
              {editingId && (
                <div className="flex flex-wrap items-center gap-2">
                  {!isReadOnlyRole && (
                    <button
                      type="button"
                      onClick={() => {
                        setCloneTargetGrade(docForm.grade_level);
                        setCloneTargetClasses('');
                        setCloneTitle(`${docForm.title} (Salinan)`);
                        setCloneModalOpen(true);
                      }}
                      className="px-2.5 py-1.5 rounded-md border border-secondary-300 bg-secondary-100 text-[11px] font-bold text-secondary-1000 cursor-pointer"
                    >
                      Clone Lintas Kelas (0 Token)
                    </button>
                  )}
                  {String(docForm.exported_file_path || '').startsWith('kurikulum/') && (
                    <button
                      type="button"
                      onClick={() => kurikulumApi.downloadUploadedFile(editingId, docForm.title)}
                      className="px-2.5 py-1.5 rounded-md border border-primary-300 bg-primary-100 text-[11px] font-bold text-primary-800 cursor-pointer"
                    >
                      Unduh File Terunggah
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => kurikulumApi.downloadExport(editingId, 'docx', docForm.title)}
                    className="px-2.5 py-1.5 rounded-md border border-neutral-300 bg-white text-[11px] font-bold text-neutral-1000 hover:border-primary-500 cursor-pointer"
                  >
                    Unduh DOCX Kop Sekolah
                  </button>
                  <button
                    type="button"
                    onClick={() => kurikulumApi.downloadExport(editingId, 'html', docForm.title)}
                    className="px-2.5 py-1.5 rounded-md border border-neutral-300 bg-white text-[11px] font-bold text-neutral-1000 hover:border-primary-500 cursor-pointer"
                  >
                    Cetak PDF
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">Jenis</label>
                <select
                  disabled={isReadOnlyRole}
                  value={docForm.doc_type}
                  onChange={(e) => setDocForm((p) => ({ ...p, doc_type: e.target.value }))}
                  className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold"
                >
                  {DOC_TYPES.map((dt) => (
                    <option key={dt.code} value={dt.code}>
                      {dt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">Mapel</label>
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
                  className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold"
                >
                  {subjects.map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.name} ({s.code})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">Tingkat</label>
                <select
                  disabled={isReadOnlyRole}
                  value={docForm.grade_level}
                  onChange={(e) => setDocForm((p) => ({ ...p, grade_level: e.target.value }))}
                  className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold"
                >
                  <option value="7">Kelas 7 (VII)</option>
                  <option value="8">Kelas 8 (VIII)</option>
                  <option value="9">Kelas 9 (IX)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                  Kelas Target (Rapor)
                </label>
                <input
                  type="text"
                  disabled={isReadOnlyRole}
                  value={docForm.class_targets}
                  onChange={(e) => setDocForm((p) => ({ ...p, class_targets: e.target.value }))}
                  placeholder={matchingGradeClasses.slice(0, 3).join(', ') || '7A, 7B'}
                  className="w-full rounded-md border border-neutral-300 px-3 py-2 text-xs font-semibold"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                Judul Dokumen Perangkat Pembelajaran
              </label>
              <input
                type="text"
                disabled={isReadOnlyRole}
                value={docForm.title}
                onChange={(e) => setDocForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="Contoh: Modul Ajar Persamaan Linear Satu Variabel Kelas 7"
                className="w-full rounded-md border border-neutral-300 px-3 py-2 text-xs font-bold text-neutral-1000"
              />
            </div>

            {/* Wizard AI Hemat Token */}
            {!isReadOnlyRole && (
              <div className="rounded-[10px] border border-primary-300 bg-primary-50 p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold text-primary-800">
                      Wizard AI Modular Hemat Token (Generate Sesuai Kebutuhan)
                    </h3>
                    <p className="text-[11px] text-neutral-700">
                      Kop surat &amp; format tabel dirakit server (0 token). Pilih tombol bagian yang ingin disusun saja.
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={topicPrompt}
                    onChange={(e) => setTopicPrompt(e.target.value)}
                    placeholder="Topik / Materi Pokok (mis. Teks Prosedur / Bilangan Bulat)"
                    className="rounded-md border border-neutral-300 bg-white px-3 py-2 text-xs"
                  />
                  <input
                    type="text"
                    value={contextNote}
                    onChange={(e) => setContextNote(e.target.value)}
                    placeholder="Catatan kebutuhan spesifik kelas (opsional)"
                    className="rounded-md border border-neutral-300 bg-white px-3 py-2 text-xs"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  {AI_SECTIONS.map((sec) => (
                    <button
                      key={sec.key}
                      type="button"
                      disabled={Boolean(generatingKey)}
                      onClick={() => handleGenerateSection(sec.key)}
                      title={sec.desc}
                      className="px-3 py-1.5 rounded-md border border-primary-300 bg-white text-[11px] font-bold text-primary-500 hover:bg-primary-100 disabled:opacity-50 cursor-pointer"
                    >
                      {generatingKey === sec.key ? 'Menyusun...' : sec.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Isi Perangkat Pembelajaran */}
          <section className="rounded-lg border border-neutral-300 bg-white p-5 shadow-xs space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">Alokasi Waktu</label>
                <input
                  type="text"
                  disabled={isReadOnlyRole}
                  value={content.identitas?.alokasi_waktu || ''}
                  onChange={(e) =>
                    setContent((p) => ({
                      ...p,
                      identitas: { ...p.identitas, alokasi_waktu: e.target.value },
                    }))
                  }
                  className="w-full rounded-md border border-neutral-300 px-3 py-1.5 text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">Materi Pokok</label>
                <input
                  type="text"
                  disabled={isReadOnlyRole}
                  value={content.identitas?.materi_pokok || ''}
                  onChange={(e) =>
                    setContent((p) => ({
                      ...p,
                      identitas: { ...p.identitas, materi_pokok: e.target.value },
                    }))
                  }
                  className="w-full rounded-md border border-neutral-300 px-3 py-1.5 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                Capaian Pembelajaran (CP)
              </label>
              <textarea
                rows={2}
                disabled={isReadOnlyRole}
                value={content.capaian_pembelajaran || ''}
                onChange={(e) => setContent((p) => ({ ...p, capaian_pembelajaran: e.target.value }))}
                className="w-full rounded-md border border-neutral-300 px-3 py-2 text-xs"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                  Tujuan Pembelajaran (TP — 1 baris per poin)
                </label>
                <textarea
                  rows={4}
                  disabled={isReadOnlyRole}
                  value={arrayToLines(content.tujuan_pembelajaran)}
                  onChange={(e) =>
                    setContent((p) => ({ ...p, tujuan_pembelajaran: linesToArray(e.target.value) }))
                  }
                  className="w-full rounded-md border border-neutral-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                  Alur Tujuan Pembelajaran (ATP — 1 baris per pertemuan)
                </label>
                <textarea
                  rows={4}
                  disabled={isReadOnlyRole}
                  value={arrayToLines(content.alur_tujuan)}
                  onChange={(e) =>
                    setContent((p) => ({ ...p, alur_tujuan: linesToArray(e.target.value) }))
                  }
                  className="w-full rounded-md border border-neutral-300 px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">Pendahuluan</label>
                <textarea
                  rows={3}
                  disabled={isReadOnlyRole}
                  value={arrayToLines(content.kegiatan_awal)}
                  onChange={(e) =>
                    setContent((p) => ({ ...p, kegiatan_awal: linesToArray(e.target.value) }))
                  }
                  className="w-full rounded-md border border-neutral-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">Kegiatan Inti</label>
                <textarea
                  rows={3}
                  disabled={isReadOnlyRole}
                  value={arrayToLines(content.kegiatan_inti)}
                  onChange={(e) =>
                    setContent((p) => ({ ...p, kegiatan_inti: linesToArray(e.target.value) }))
                  }
                  className="w-full rounded-md border border-neutral-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">Penutup</label>
                <textarea
                  rows={3}
                  disabled={isReadOnlyRole}
                  value={arrayToLines(content.kegiatan_penutup)}
                  onChange={(e) =>
                    setContent((p) => ({ ...p, kegiatan_penutup: linesToArray(e.target.value) }))
                  }
                  className="w-full rounded-md border border-neutral-300 px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">Asesmen Formatif</label>
                <textarea
                  rows={2}
                  disabled={isReadOnlyRole}
                  value={content.asesmen_formatif || ''}
                  onChange={(e) => setContent((p) => ({ ...p, asesmen_formatif: e.target.value }))}
                  className="w-full rounded-md border border-neutral-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">Asesmen Sumatif</label>
                <textarea
                  rows={2}
                  disabled={isReadOnlyRole}
                  value={content.asesmen_sumatif || ''}
                  onChange={(e) => setContent((p) => ({ ...p, asesmen_sumatif: e.target.value }))}
                  className="w-full rounded-md border border-neutral-300 px-3 py-2 text-xs"
                />
              </div>
            </div>

            {/* Bobot Nilai di dalam RPP */}
            <div className="rounded-[10px] border border-neutral-300 bg-neutral-100 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h3 className="text-xs font-bold text-neutral-1000">
                    Skema Bobot Penilaian RPP (Terhubung e-Rapor)
                  </h3>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                      isWeightValid
                        ? 'bg-success-50 text-success-800 border-success-300'
                        : 'bg-danger-50 text-danger-500 border-[#E6B8B3]'
                    }`}
                  >
                    Total: {totalWeight}%
                  </span>
                </div>
                {editingId && !isReadOnlyRole && (
                  <button
                    type="button"
                    disabled={!isWeightValid || syncingWeights}
                    onClick={handleSyncWeights}
                    className="px-3 py-1.5 rounded-md bg-secondary-500 text-[11px] font-bold text-white disabled:opacity-50 cursor-pointer"
                  >
                    {syncingWeights ? 'Menyinkronkan...' : 'Terapkan Bobot ke e-Rapor'}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                {(content.bobot_penilaian || []).map((w, idx) => (
                  <div key={`${w.component_code}-${idx}`} className="rounded-md border border-neutral-300 bg-white p-2.5 space-y-1">
                    <div className="text-[10px] font-mono font-bold text-primary-500">{w.component_code}</div>
                    <div className="text-[11px] font-semibold text-neutral-1000 truncate">{w.component_label}</div>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      disabled={isReadOnlyRole}
                      value={w.weight_pct}
                      onChange={(e) => handleUpdateWeightRow(idx, 'weight_pct', e.target.value)}
                      className="w-full rounded-sm border border-neutral-300 px-2 py-1 text-xs font-bold"
                    />
                  </div>
                ))}
              </div>
            </div>

            {!isReadOnlyRole && (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-neutral-1000 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(docForm.is_shared_reference)}
                    onChange={(e) =>
                      setDocForm((p) => ({ ...p, is_shared_reference: e.target.checked }))
                    }
                  />
                  <span>Bagikan sebagai referensi guru mapel serumpun</span>
                </label>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={saving || !isWeightValid}
                    onClick={() => handleSaveDocument('DRAFT')}
                    className="px-4 py-2 rounded-md border border-primary-300 bg-primary-50 text-xs font-bold text-primary-500 hover:bg-primary-100 disabled:opacity-50 cursor-pointer"
                  >
                    Simpan Draf
                  </button>
                  <button
                    type="button"
                    disabled={saving || !isWeightValid}
                    onClick={() => handleSaveDocument('PUBLISHED')}
                    className="px-4 py-2 rounded-md bg-primary-500 text-xs font-bold text-white hover:bg-primary-700 disabled:opacity-50 cursor-pointer"
                  >
                    {saving ? 'Menyimpan...' : 'Terbitkan (PUBLISHED)'}
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Modal Clone Lintas Kelas */}
      {cloneModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleExecuteClone}
            className="w-full max-w-md rounded-xl border border-neutral-300 bg-white p-6 shadow-xl space-y-4"
          >
            <h3 className="text-base font-bold text-neutral-1000">
              Clone Perangkat Ajar Lintas Kelas (0 Token AI)
            </h3>
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">Judul Salinan</label>
                <input
                  type="text"
                  required
                  value={cloneTitle}
                  onChange={(e) => setCloneTitle(e.target.value)}
                  className="w-full rounded-md border border-neutral-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">Tingkat Target</label>
                <select
                  value={cloneTargetGrade}
                  onChange={(e) => setCloneTargetGrade(e.target.value)}
                  className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-xs"
                >
                  <option value="7">Kelas 7</option>
                  <option value="8">Kelas 8</option>
                  <option value="9">Kelas 9</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                  Kelas Paralel Target
                </label>
                <input
                  type="text"
                  value={cloneTargetClasses}
                  onChange={(e) => setCloneTargetClasses(e.target.value)}
                  placeholder="Contoh: 7C, 7D, 7E"
                  className="w-full rounded-md border border-neutral-300 px-3 py-2 text-xs"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCloneModalOpen(false)}
                className="px-3.5 py-2 rounded-md border border-neutral-300 text-xs font-bold text-neutral-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-md bg-primary-500 text-xs font-bold text-white cursor-pointer"
              >
                Buat Salinan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Upload Dokumen Jadi */}
      {uploadModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleUploadSubmit}
            className="w-full max-w-lg rounded-xl border border-neutral-300 bg-white p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-neutral-300 pb-3">
              <h3 className="text-base font-bold text-neutral-1000">
                Upload Dokumen Perangkat Ajar (PDF / DOCX)
              </h3>
              <button
                type="button"
                onClick={() => setUploadModalOpen(false)}
                className="text-xs font-bold text-neutral-700 cursor-pointer"
              >
                Tutup
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                  Jenis Dokumen
                </label>
                <select
                  value={uploadForm.doc_type}
                  onChange={(e) => setUploadForm((p) => ({ ...p, doc_type: e.target.value }))}
                  className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold"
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
                  Tingkat Kelas
                </label>
                <select
                  value={uploadForm.grade_level}
                  onChange={(e) => setUploadForm((p) => ({ ...p, grade_level: e.target.value }))}
                  className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold"
                >
                  <option value="7">Kelas 7</option>
                  <option value="8">Kelas 8</option>
                  <option value="9">Kelas 9</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                  Mata Pelajaran
                </label>
                <select
                  value={uploadForm.subject_code}
                  onChange={(e) => {
                    const code = e.target.value;
                    const sObj = subjects.find((s) => s.code === code);
                    setUploadForm((p) => ({
                      ...p,
                      subject_code: code,
                      subject_name: sObj?.name || code,
                    }));
                  }}
                  className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold"
                >
                  {subjects.map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.name} ({s.code})
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                  Judul Dokumen
                </label>
                <input
                  type="text"
                  required
                  value={uploadForm.title}
                  onChange={(e) => setUploadForm((p) => ({ ...p, title: e.target.value }))}
                  className="w-full rounded-md border border-neutral-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                  Status Pengumpulan
                </label>
                <select
                  value={uploadForm.status}
                  onChange={(e) => setUploadForm((p) => ({ ...p, status: e.target.value }))}
                  className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold"
                >
                  <option value="PUBLISHED">PUBLISHED (Siap &amp; Tercatat Tuntas)</option>
                  <option value="DRAFT">DRAFT (Masih Konsep)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                  File Dokumen (Maks 15 MB)
                </label>
                <input
                  type="file"
                  required
                  accept=".pdf,.docx,.doc,.xlsx,.pptx,.txt,.md"
                  onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                  className="w-full rounded-md border border-neutral-300 px-2.5 py-1.5 text-xs bg-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                  Catatan Guru (Opsional)
                </label>
                <input
                  type="text"
                  value={uploadForm.notes}
                  onChange={(e) => setUploadForm((p) => ({ ...p, notes: e.target.value }))}
                  placeholder="Contoh: Modul Ajar Pertemuan 1-4"
                  className="w-full rounded-md border border-neutral-300 px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-neutral-300">
              <button
                type="button"
                onClick={() => setUploadModalOpen(false)}
                className="px-3.5 py-2 rounded-md border border-neutral-300 text-xs font-bold text-neutral-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={uploadingDoc || !uploadFile}
                className="px-4 py-2 rounded-md bg-primary-500 text-xs font-bold text-white hover:bg-primary-700 disabled:opacity-60 cursor-pointer"
              >
                {uploadingDoc ? 'Mengunggah...' : 'Unggah & Rekam'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default function PerangkatAjarPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-lg border border-neutral-300 bg-white p-8 text-center text-xs text-neutral-700">
          Memuat modul perangkat pembelajaran &amp; kurikulum AI...
        </div>
      }
    >
      <PerangkatAjarContent />
    </Suspense>
  );
}
