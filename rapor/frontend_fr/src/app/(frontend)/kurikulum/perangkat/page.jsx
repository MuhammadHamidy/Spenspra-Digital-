'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { attendanceApi } from '@/lib/attendanceApi';
import { tokenStorage } from '@/lib/common/tokenStorage';
import { getSchoolAcademicPeriod } from '@/lib/academicPeriod';
import ConfirmModal from '@/components/ConfirmModal';
import {
  DOC_TYPES,
  EMPTY_TEACHING_CONTENT,
  kurikulumApi,
  parseDocumentContent,
} from '@/lib/features/kurikulum/kurikulumApi';

const COMPOSER_STEPS = [
  { id: 1, label: '1. Identitas & Mapel' },
  { id: 2, label: '2. Capaian & Tujuan' },
  { id: 3, label: '3. Langkah & Asesmen' },
  { id: 4, label: '4. Bobot Nilai e-Rapor' },
];

const PATCH_FIELD_META = {
  identitas: { label: 'Identitas', step: 1 },
  capaian_pembelajaran: { label: 'CP', step: 2 },
  tujuan_pembelajaran: { label: 'TP', step: 2 },
  alur_tujuan: { label: 'ATP', step: 2 },
  rpe_ringkasan: { label: 'RPE', step: 2 },
  prota_ringkasan: { label: 'Prota', step: 2 },
  promes_ringkasan: { label: 'Promes', step: 2 },
  kegiatan_awal: { label: 'Pendahuluan', step: 3 },
  kegiatan_inti: { label: 'Kegiatan Inti', step: 3 },
  kegiatan_penutup: { label: 'Penutup', step: 3 },
  asesmen_formatif: { label: 'Asesmen Formatif', step: 3 },
  asesmen_sumatif: { label: 'Asesmen Sumatif', step: 3 },
  rubrik: { label: 'Rubrik', step: 3 },
  bobot_penilaian: { label: 'Bobot Nilai', step: 4 },
  catatan_guru: { label: 'Catatan Guru', step: 4 },
};

const DOC_TYPE_BAND_CLASSES = {
  RPP: 'bg-primary-100',
  MODUL_AJAR: 'bg-secondary-100',
  RPE: 'bg-accent-100',
  PROTA: 'bg-accent-100',
  PROMES: 'bg-accent-100',
  CP: 'bg-success-300/35',
  TP: 'bg-success-300/35',
  ATP: 'bg-success-300/35',
};

const INITIAL_CHAT_MESSAGE = {
  id: 'welcome',
  role: 'assistant',
  content:
    'Halo Bapak/Ibu Guru! Mari diskusikan perangkat ajar yang sedang disusun. Sebutkan materi pokok, kelas/pertemuan, atau bagian yang ingin dilengkapi — saya akan membantu merumuskan dan mengisikannya langsung ke kolom formulir.',
  updatedFields: [],
};

const linesToArray = (text) =>
  String(text || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

const arrayToLines = (arr) => (Array.isArray(arr) ? arr.join('\n') : '');

function resolveSsoBase() {
  if (typeof window !== 'undefined') {
    const host = window.location.hostname || '';
    if (host.includes('spenspra.com')) return 'https://sso.spenspra.com';
    if (host.includes('spenspra.sch.id')) return 'https://sso.spenspra.sch.id';
  }
  return process.env.NEXT_PUBLIC_SSO_LOGIN_URL
    ? process.env.NEXT_PUBLIC_SSO_LOGIN_URL.replace(/\/login.*$/, '')
    : 'http://sso.localhost';
}

function PerangkatAjarContent() {
  const [currentUser, setCurrentUser] = useState(null);
  const [ssoBase, setSsoBase] = useState('http://sso.localhost');
  const initialPeriod = getSchoolAcademicPeriod();
  const [academicYear, setAcademicYear] = useState(initialPeriod.year || '2026/2027');
  const [semester, setSemester] = useState(initialPeriod.semester || 'GANJIL');

  const [subjects, setSubjects] = useState([]);
  const [classes, setClasses] = useState([]);
  const [folders, setFolders] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [myTasks, setMyTasks] = useState({ assignments: [], reminders: [], unread_count: 0 });

  // View mode & filter states
  const [viewMode, setViewMode] = useState('list'); // 'list' | 'editor'
  const [composerStep, setComposerStep] = useState(1);
  const [scopeFilter, setScopeFilter] = useState('all'); // 'all' | 'mine' | 'shared'
  const [subjectFilter, setSubjectFilter] = useState('');
  const [gradeFilter, setGradeFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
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
    exported_file_path: '',
  });
  const [content, setContent] = useState(EMPTY_TEACHING_CONTENT);

  const [saving, setSaving] = useState(false);
  const [syncingWeights, setSyncingWeights] = useState(false);
  const [banner, setBanner] = useState(null);

  // Modals
  const [cloneModalOpen, setCloneModalOpen] = useState(false);
  const [cloneTargetGrade, setCloneTargetGrade] = useState('7');
  const [cloneTargetClasses, setCloneTargetClasses] = useState('');
  const [cloneTitle, setCloneTitle] = useState('');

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

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deletingDoc, setDeletingDoc] = useState(false);

  // Asisten Obrolan Dua Arah
  const [chatOpen, setChatOpen] = useState(true);
  const [chatInput, setChatInput] = useState('');
  const [chatSending, setChatSending] = useState(false);
  const [chatMessages, setChatMessages] = useState([INITIAL_CHAT_MESSAGE]);
  const [aiMeta, setAiMeta] = useState({ generated: false, provider: '', tokensUsed: 0 });
  const chatEndRef = useRef(null);

  const roleStr = String(currentUser?.roleName || currentUser?.role || '').toUpperCase();
  const isReadOnlyRole = roleStr.includes('KEPALA');
  const canViewMonitoring = useMemo(
    () => ['ADMIN', 'ADMIN_RAPOR', 'SUPER_ADMIN', 'KEPALA_SEKOLAH'].includes(roleStr),
    [roleStr]
  );

  useEffect(() => {
    setSsoBase(resolveSsoBase());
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

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const [fldRes, docRes, taskRes] = await Promise.all([
        kurikulumApi.getFolders({ academicYear, semester }),
        kurikulumApi.listDocuments({
          academicYear,
          semester,
          subjectCode: subjectFilter,
          gradeLevel: gradeFilter,
          scope: scopeFilter,
        }),
        kurikulumApi.getMyTasks(),
      ]);

      if (fldRes?.success && Array.isArray(fldRes.data)) {
        setFolders(fldRes.data);
      }
      if (docRes?.success && Array.isArray(docRes.data)) {
        setDocuments(docRes.data);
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

  useEffect(() => {
    if (viewMode === 'editor' && chatOpen) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatMessages, viewMode, chatOpen]);

  const filteredDocuments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return documents;
    return documents.filter((doc) => {
      const title = String(doc.title || '').toLowerCase();
      const subj = String(doc.subject_name || doc.subject_code || '').toLowerCase();
      const type = String(doc.doc_type || '').toLowerCase();
      const teacher = String(doc.teacher_name || '').toLowerCase();
      return title.includes(q) || subj.includes(q) || type.includes(q) || teacher.includes(q);
    });
  }, [documents, searchQuery]);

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

  const resetChatSession = () => {
    setChatMessages([INITIAL_CHAT_MESSAGE]);
    setChatInput('');
  };

  const startNewDocument = () => {
    const firstSubj = subjects[0] || { code: 'MAT', name: 'Matematika' };
    const code = subjectFilter || firstSubj.code;
    setEditingId('');
    setDocForm({
      doc_type: 'RPP',
      subject_code: code,
      subject_name: subjects.find((s) => s.code === code)?.name || firstSubj.name,
      grade_level: gradeFilter || '7',
      class_targets: '',
      title: '',
      status: 'DRAFT',
      is_shared_reference: true,
      exported_file_path: '',
    });
    setContent(EMPTY_TEACHING_CONTENT);
    setAiMeta({ generated: false, provider: '', tokensUsed: 0 });
    resetChatSession();
    setComposerStep(1);
    setBanner(null);
    setViewMode('editor');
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
      exported_file_path: doc.exported_file_path || '',
    });
    setContent(parsed);
    setAiMeta({
      generated: Boolean(doc.ai_generated),
      provider: doc.ai_provider || '',
      tokensUsed: Number(doc.ai_tokens_used || 0),
    });
    resetChatSession();
    setComposerStep(1);
    setBanner(null);
    setViewMode('editor');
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

  const handleSaveDocument = async (publishStatus = null) => {
    if (isReadOnlyRole) return;
    if (!docForm.title.trim()) {
      setBanner({ type: 'error', message: 'Judul dokumen perangkat ajar wajib diisi.' });
      setComposerStep(1);
      return;
    }
    if (!isWeightValid) {
      setBanner({
        type: 'error',
        message: `Total bobot penilaian harus 100% (saat ini ${totalWeight}%).`,
      });
      setComposerStep(4);
      return;
    }

    setSaving(true);
    setBanner(null);
    try {
      const payload = {
        ...docForm,
        ai_generated: aiMeta.generated,
        ai_provider: aiMeta.provider || '',
        ai_tokens_used: aiMeta.tokensUsed || 0,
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
        message: 'Isi field "Kelas Target" pada Langkah 1 (contoh: 7A, 7B) sebelum menyinkronkan bobot ke e-Rapor.',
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
        message: 'Dokumen berhasil disalin untuk kelas target.',
      });
    } else {
      setBanner({ type: 'error', message: res?.error?.message || 'Gagal menyalin dokumen.' });
    }
  };

  const handleDeleteConfirmed = async () => {
    if (!deleteTarget || deletingDoc) return;
    setDeletingDoc(true);
    setBanner(null);
    try {
      const res = await kurikulumApi.deleteDocument(deleteTarget.id);
      if (res?.success) {
        setDeleteTarget(null);
        if (editingId === deleteTarget.id) {
          setEditingId('');
          setViewMode('list');
        }
        await loadWorkspace();
        setBanner({ type: 'success', message: `Dokumen "${deleteTarget.title}" berhasil dihapus.` });
      } else {
        setBanner({ type: 'error', message: res?.error?.message || 'Gagal menghapus dokumen.' });
      }
    } finally {
      setDeletingDoc(false);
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

  const applyAssistantPatch = (patch, suggestedTitle) => {
    if (!patch || typeof patch !== 'object') return [];
    const appliedKeys = [];

    setContent((prev) => {
      const next = { ...prev };
      for (const key of Object.keys(patch)) {
        if (!PATCH_FIELD_META[key]) continue;
        const val = patch[key];
        if (val === undefined || val === null) continue;
        if (key === 'identitas' && typeof val === 'object' && !Array.isArray(val)) {
          next.identitas = { ...(prev.identitas || {}), ...val };
          appliedKeys.push(key);
        } else if (
          ['tujuan_pembelajaran', 'alur_tujuan', 'kegiatan_awal', 'kegiatan_inti', 'kegiatan_penutup', 'rubrik', 'bobot_penilaian'].includes(key) &&
          Array.isArray(val)
        ) {
          next[key] = val;
          appliedKeys.push(key);
        } else if (typeof val === 'string') {
          next[key] = val;
          appliedKeys.push(key);
        }
      }
      return next;
    });

    if (suggestedTitle && !docForm.title.trim()) {
      setDocForm((prev) => ({ ...prev, title: prev.title.trim() ? prev.title : suggestedTitle }));
    }

    return appliedKeys;
  };

  const handleUndoPatch = (msgId) => {
    const target = chatMessages.find((m) => m.id === msgId);
    if (!target?.snapshot) return;
    setContent(target.snapshot.content);
    setDocForm((prev) => ({ ...prev, title: target.snapshot.title }));
    setChatMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, reverted: true } : m))
    );
  };

  const handleSendChat = async (e) => {
    if (e) e.preventDefault();
    const text = chatInput.trim();
    if (!text || chatSending || isReadOnlyRole) return;

    const userMsg = { id: `u-${Date.now()}`, role: 'user', content: text };
    const nextHistory = [...chatMessages, userMsg];
    setChatMessages(nextHistory);
    setChatInput('');
    setChatSending(true);

    try {
      const res = await kurikulumApi.chatAssist({
        doc_type: docForm.doc_type,
        subject_code: docForm.subject_code,
        subject_name: docForm.subject_name,
        grade_level: docForm.grade_level,
        semester,
        current_title: docForm.title,
        current_content: content,
        messages: nextHistory
          .filter((m) => m.id !== 'welcome')
          .slice(-12)
          .map((m) => ({ role: m.role, content: m.content })),
      });

      if (!res?.success || !res.data) {
        setChatMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            content: res?.error?.message || 'Maaf, asisten sedang tidak dapat merespons. Silakan coba lagi.',
            updatedFields: [],
          },
        ]);
        return;
      }

      const data = res.data;
      const patch = data.patch && typeof data.patch === 'object' ? data.patch : {};
      const patchKeys = Object.keys(patch).filter((k) => Boolean(PATCH_FIELD_META[k]));
      const snapshot = patchKeys.length > 0 ? { title: docForm.title, content: JSON.parse(JSON.stringify(content)) } : null;

      if (patchKeys.length > 0) {
        applyAssistantPatch(patch, data.suggested_title || '');
        setAiMeta((prev) => ({
          generated: prev.generated || Boolean(data.from_ai),
          provider: data.provider || prev.provider || '',
          tokensUsed: (prev.tokensUsed || 0) + Number(data.tokens_used || 0),
        }));
      }

      setChatMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: data.reply || 'Formulir telah diperbarui.',
          updatedFields: patchKeys,
          notice: data.notice || '',
          snapshot,
          reverted: false,
        },
      ]);
    } finally {
      setChatSending(false);
    }
  };

  const matchingGradeClasses = useMemo(
    () => classes.filter((c) => String(c).toUpperCase().startsWith(String(docForm.grade_level || ''))),
    [classes, docForm.grade_level]
  );

  const isUploadedDoc = String(docForm.exported_file_path || '').startsWith('kurikulum/');
  const showAnnualSummaryFields = ['RPE', 'PROTA', 'PROMES'].includes(String(docForm.doc_type || '').toUpperCase());

  return (
    <div className="space-y-6 pb-12">
      {/* Top Breadcrumb / Back Action */}
      <div className="flex items-center justify-between gap-3">
        {viewMode === 'editor' ? (
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md border border-neutral-300 bg-neutral-50 text-xs font-semibold text-neutral-800 hover:border-primary-300 hover:text-primary-700 transition cursor-pointer"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" />
            </svg>
            <span>Kembali ke Daftar Perangkat</span>
          </button>
        ) : (
          !canViewMonitoring && (
            <a
              href={`${ssoBase}/guru`}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md border border-neutral-300 bg-neutral-50 text-xs font-semibold text-neutral-800 hover:border-primary-300 hover:text-primary-700 transition"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" />
              </svg>
              <span>Kembali ke Portal Guru</span>
            </a>
          )
        )}

        <div className="flex items-center gap-2 ml-auto text-xs font-semibold text-neutral-700">
          <span className="px-2.5 py-1 rounded-full bg-neutral-50 border border-neutral-300">
            TA {academicYear} · {semester}
          </span>
        </div>
      </div>

      {/* Feedback Banner */}
      {banner && (
        <div
          className={`rounded-lg border px-4 py-3 text-xs font-semibold flex items-center justify-between gap-3 ${
            banner.type === 'success'
              ? 'border-success-300 bg-success-50 text-success-800'
              : 'border-danger-300 bg-danger-50 text-danger-500'
          }`}
        >
          <span>{banner.message}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="underline text-[11px] font-bold cursor-pointer shrink-0"
          >
            Tutup
          </button>
        </div>
      )}

      {/* MODE 1: LIST & FOLDER OVERVIEW */}
      {viewMode === 'list' && (
        <>
          {/* Header Card */}
          <section className="rounded-2xl border border-primary-300/80 bg-primary-100/65 p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <span className="inline-flex items-center px-3 py-0.5 rounded-full text-[11px] font-bold bg-neutral-50 text-primary-700 border border-primary-300/80">
                Kurikulum &amp; Administrasi Guru
              </span>
              <h1 className="text-xl sm:text-2xl font-bold text-neutral-1000">
                Perangkat Pembelajaran Guru
              </h1>
              <p className="text-xs sm:text-sm text-neutral-700 max-w-2xl">
                Susun RPP, Modul Ajar, RPE, CP/TP/ATP secara terstruktur, unggah file PDF/DOCX yang sudah siap, dan sinkronkan bobot nilai ke e-Rapor.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {canViewMonitoring && (
                <Link
                  href="/kurikulum/monitoring"
                  className="px-4 py-2 rounded-lg border border-secondary-300 bg-secondary-50 text-xs font-bold text-secondary-900 hover:bg-secondary-100 transition"
                >
                  Monitoring Checklist
                </Link>
              )}
              {!isReadOnlyRole && (
                <>
                  <button
                    type="button"
                    onClick={() => openUploadModal('RPP')}
                    className="px-4 py-2 rounded-lg border border-primary-300 bg-primary-50 text-xs font-bold text-primary-700 hover:bg-primary-100 transition cursor-pointer"
                  >
                    Unggah File (PDF/DOCX)
                  </button>
                  <button
                    type="button"
                    onClick={startNewDocument}
                    className="px-4 py-2 rounded-lg bg-primary-500 text-xs font-bold text-neutral-50 hover:bg-primary-700 transition cursor-pointer shadow-xs"
                  >
                    + Susun Perangkat Baru
                  </button>
                </>
              )}
            </div>
          </section>

          {/* Panel Target Penugasan & Pengingat Guru */}
          {((myTasks?.reminders || []).some((r) => !r.read_at) || (myTasks?.assignments || []).length > 0) && (
            <section className="rounded-xl border border-neutral-300 bg-neutral-50 p-5 shadow-xs space-y-4">
              {(myTasks?.reminders || [])
                .filter((r) => !r.read_at)
                .slice(0, 3)
                .map((rem) => (
                  <div
                    key={rem.id}
                    className="rounded-lg border border-danger-300 bg-danger-50 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-danger-500 text-neutral-50">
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
                          className="px-3 py-1.5 rounded-md bg-primary-500 text-[11px] font-bold text-neutral-50 hover:bg-primary-700 cursor-pointer"
                        >
                          Unggah Sekarang
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleMarkReminderRead(rem.id)}
                        className="px-3 py-1.5 rounded-md border border-neutral-300 bg-neutral-50 text-[11px] font-bold text-neutral-1000 hover:bg-neutral-100 cursor-pointer"
                      >
                        Tandai Dibaca
                      </button>
                    </div>
                  </div>
                ))}

              {(myTasks?.assignments || []).length > 0 && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-xs font-bold uppercase tracking-wide text-neutral-700">
                      Target Penugasan Perangkat Ajar Anda
                    </h2>
                    <span className="text-[11px] text-neutral-700">
                      Unggah PDF/DOCX atau terbitkan dokumen di editor untuk memperbarui progres.
                    </span>
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                    {myTasks.assignments.map((item) => {
                      const a = item.assignment;
                      const pct = Math.round(item.progress_percent || 0);
                      return (
                        <div
                          key={a.id}
                          className="rounded-lg border border-neutral-300 p-3.5 space-y-2.5 bg-neutral-100"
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
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                item.is_complete
                                  ? 'bg-success-50 text-success-800 border-success-300'
                                  : item.has_overdue
                                  ? 'bg-danger-50 text-danger-500 border-danger-300'
                                  : 'bg-primary-50 text-primary-700 border-primary-300'
                              }`}
                            >
                              {item.completed_count}/{item.required_count} ({pct}%)
                            </span>
                          </div>

                          <div className="h-1.5 w-full rounded-full bg-neutral-50 border border-neutral-300 overflow-hidden">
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
                                  className="px-2 py-0.5 rounded-md bg-neutral-50 text-danger-500 border border-danger-300 hover:bg-danger-50 text-[10px] font-bold cursor-pointer disabled:opacity-60"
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
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wide text-neutral-700">
                  Folder Mapel &amp; Tingkat Kelas
                </h2>
                {(subjectFilter || gradeFilter) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSubjectFilter('');
                      setGradeFilter('');
                    }}
                    className="text-xs font-semibold text-primary-500 hover:underline cursor-pointer"
                  >
                    Tampilkan Semua Folder
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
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
                      className={`text-left rounded-xl border p-3.5 transition cursor-pointer ${
                        active
                          ? 'border-primary-500 bg-primary-50 shadow-xs'
                          : 'border-neutral-300 bg-neutral-50 hover:border-primary-300'
                      }`}
                    >
                      <span className="inline-block px-2 py-0.5 rounded-md text-[10px] font-bold bg-primary-100 text-primary-800">
                        Kelas {fld.grade_level}
                      </span>
                      <p className="text-xs font-bold text-neutral-1000 mt-1.5 truncate">
                        {fld.subject_name || fld.subject_code}
                      </p>
                      <p className="text-[11px] text-neutral-700 mt-0.5">
                        {fld.total_docs} dok · {fld.published_docs} terbit
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Filter & Pencarian Dokumen */}
          <section className="rounded-xl border border-neutral-300 bg-neutral-50 p-4 shadow-xs space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { key: 'all', label: 'Semua' },
                  { key: 'mine', label: 'Dokumen Saya' },
                  { key: 'shared', label: 'Referensi Mapel' },
                ].map((sc) => (
                  <button
                    key={sc.key}
                    type="button"
                    onClick={() => setScopeFilter(sc.key)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                      scopeFilter === sc.key
                        ? 'bg-primary-500 text-neutral-50'
                        : 'bg-neutral-100 text-neutral-700 border border-neutral-300 hover:text-neutral-1000'
                    }`}
                  >
                    {sc.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 flex-1 lg:max-w-3xl">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari judul atau mapel..."
                  className="rounded-md border border-neutral-300 bg-neutral-50 px-3 py-1.5 text-xs text-neutral-1000 focus:outline-none focus:border-primary-500"
                />
                <select
                  value={subjectFilter}
                  onChange={(e) => setSubjectFilter(e.target.value)}
                  className="rounded-md border border-neutral-300 bg-neutral-50 px-3 py-1.5 text-xs font-semibold text-neutral-1000 focus:outline-none focus:border-primary-500"
                >
                  <option value="">Semua Mata Pelajaran</option>
                  {subjects.map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.name} ({s.code})
                    </option>
                  ))}
                </select>
                <select
                  value={gradeFilter}
                  onChange={(e) => setGradeFilter(e.target.value)}
                  className="rounded-md border border-neutral-300 bg-neutral-50 px-3 py-1.5 text-xs font-semibold text-neutral-1000 focus:outline-none focus:border-primary-500"
                >
                  <option value="">Semua Tingkat</option>
                  <option value="7">Kelas 7 (VII)</option>
                  <option value="8">Kelas 8 (VIII)</option>
                  <option value="9">Kelas 9 (IX)</option>
                </select>
                <select
                  value={semester}
                  onChange={(e) => setSemester(e.target.value)}
                  className="rounded-md border border-neutral-300 bg-neutral-50 px-3 py-1.5 text-xs font-semibold text-neutral-1000 focus:outline-none focus:border-primary-500"
                >
                  <option value="GANJIL">Semester Ganjil</option>
                  <option value="GENAP">Semester Genap</option>
                </select>
              </div>
            </div>
          </section>

          {/* Grid Kartu Dokumen (3 Kolom) */}
          <section>
            {loading ? (
              <div className="rounded-xl border border-neutral-300 bg-neutral-50 p-10 text-center text-xs text-neutral-700">
                Memuat daftar perangkat pembelajaran...
              </div>
            ) : filteredDocuments.length === 0 ? (
              <div className="rounded-xl border border-dashed border-neutral-300 bg-neutral-50 p-10 text-center space-y-3">
                <p className="text-sm font-bold text-neutral-1000">
                  Belum Ada Perangkat Pembelajaran pada Filter Ini
                </p>
                <p className="text-xs text-neutral-700 max-w-md mx-auto">
                  Susun perangkat pembelajaran secara bertahap atau unggah dokumen PDF/DOCX Anda untuk disimpan di arsip kurikulum sekolah.
                </p>
                {!isReadOnlyRole && (
                  <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => openUploadModal('RPP')}
                      className="px-4 py-2 rounded-lg border border-primary-300 bg-primary-50 text-xs font-bold text-primary-700 hover:bg-primary-100 cursor-pointer"
                    >
                      Unggah File (PDF/DOCX)
                    </button>
                    <button
                      type="button"
                      onClick={startNewDocument}
                      className="px-4 py-2 rounded-lg bg-primary-500 text-xs font-bold text-neutral-50 hover:bg-primary-700 cursor-pointer"
                    >
                      + Susun Perangkat Baru
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredDocuments.map((doc) => {
                  const hasUploadedFile = String(doc.exported_file_path || '').startsWith('kurikulum/');
                  const isOwner =
                    !currentUser?.id ||
                    !doc.teacher_id ||
                    String(doc.teacher_id) === String(currentUser.id) ||
                    canViewMonitoring;
                  const bandClass = DOC_TYPE_BAND_CLASSES[doc.doc_type] || 'bg-primary-100';
                  return (
                    <article
                      key={doc.id}
                      className="rounded-2xl border border-neutral-300 bg-neutral-50 shadow-xs hover:border-primary-300 hover:shadow-md transition overflow-hidden flex flex-col justify-between"
                    >
                      <div className={`px-5 pt-3.5 pb-6 flex flex-wrap items-center justify-between gap-2 ${bandClass}`}>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-neutral-50 text-primary-800 border border-primary-300/70">
                            {doc.doc_type} · Kelas {doc.grade_level}
                          </span>
                          {hasUploadedFile && (
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-neutral-50 text-secondary-900 border border-secondary-300">
                              Lampiran File
                            </span>
                          )}
                        </div>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                            doc.status === 'PUBLISHED'
                              ? 'bg-neutral-50 text-success-800 border-success-300'
                              : 'bg-neutral-50 text-accent-1000 border-accent-300'
                          }`}
                        >
                          {doc.status}
                        </span>
                      </div>

                      <div className="relative -mt-3 rounded-t-2xl bg-neutral-50 p-5 flex-1 flex flex-col justify-between gap-4">
                        <div className="space-y-2">
                          <h3 className="text-sm font-bold text-neutral-1000 line-clamp-2 leading-snug">
                            {doc.title}
                          </h3>

                          <div className="text-[11px] text-neutral-700 space-y-0.5">
                            <p className="font-semibold text-neutral-800">
                              {doc.subject_name || doc.subject_code}
                              {doc.class_targets ? ` · Target: ${doc.class_targets}` : ''}
                            </p>
                            <p>
                              {doc.teacher_name || 'Guru Pengampu'} · v{doc.version || 1}
                            </p>
                          </div>
                        </div>

                        <div className="pt-3 border-t border-neutral-300 flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => selectDocumentForEdit(doc)}
                            className="px-3.5 py-1.5 rounded-full bg-primary-500 text-xs font-bold text-neutral-50 hover:bg-primary-700 transition cursor-pointer"
                          >
                            {isReadOnlyRole ? 'Lihat Detail' : 'Buka / Sunting'}
                          </button>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                hasUploadedFile
                                  ? kurikulumApi.downloadUploadedFile(doc.id, doc.title)
                                  : kurikulumApi.downloadExport(doc.id, 'docx', doc.title)
                              }
                              className="px-3 py-1.5 rounded-full border border-neutral-300 bg-neutral-50 text-[11px] font-semibold text-neutral-800 hover:border-primary-300 hover:text-primary-700 transition cursor-pointer"
                              title={hasUploadedFile ? 'Unduh file terunggah' : 'Unduh DOCX berkop sekolah'}
                            >
                              Unduh
                            </button>
                            {!isReadOnlyRole && isOwner && (
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(doc)}
                                className="px-3 py-1.5 rounded-full border border-danger-300 bg-danger-50 text-[11px] font-semibold text-danger-500 hover:bg-danger-300/30 transition cursor-pointer"
                                title="Hapus dokumen"
                              >
                                Hapus
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}

      {/* MODE 2: FOCUSED 4-STEP COMPOSER + ASISTEN OBROLAN DUA ARAH */}
      {viewMode === 'editor' && (
        <div className="space-y-5">
          {/* Header Editor + Export Actions */}
          <section className="rounded-2xl border border-primary-300/80 bg-primary-100/60 p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-neutral-50 text-primary-700 border border-primary-300">
                    {editingId ? `Menyunting ${docForm.doc_type}` : 'Penyusunan Perangkat Baru'}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                      docForm.status === 'PUBLISHED'
                        ? 'bg-success-50 text-success-800 border-success-300'
                        : 'bg-accent-100 text-accent-1000 border-accent-300'
                    }`}
                  >
                    {docForm.status}
                  </span>
                </div>
                <h1 className="text-lg sm:text-xl font-bold text-neutral-1000">
                  {docForm.title || 'Perangkat Pembelajaran Tanpa Judul'}
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!isReadOnlyRole && (
                  <button
                    type="button"
                    onClick={() => setChatOpen((prev) => !prev)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer ${
                      chatOpen
                        ? 'bg-primary-500 text-neutral-50 border-primary-500'
                        : 'bg-neutral-50 text-primary-700 border-primary-300 hover:bg-primary-50'
                    }`}
                  >
                    {chatOpen ? 'Tutup Asisten Obrolan' : 'Buka Asisten Obrolan'}
                  </button>
                )}

                {editingId && (
                  <>
                    {!isReadOnlyRole && (
                      <button
                        type="button"
                        onClick={() => {
                          setCloneTargetGrade(docForm.grade_level);
                          setCloneTargetClasses('');
                          setCloneTitle(`${docForm.title} (Salinan)`);
                          setCloneModalOpen(true);
                        }}
                        className="px-3 py-1.5 rounded-full border border-secondary-300 bg-neutral-50 text-xs font-bold text-secondary-900 hover:bg-secondary-100 cursor-pointer"
                      >
                        Salin Lintas Kelas
                      </button>
                    )}
                    {isUploadedDoc && (
                      <button
                        type="button"
                        onClick={() => kurikulumApi.downloadUploadedFile(editingId, docForm.title)}
                        className="px-3 py-1.5 rounded-full border border-primary-300 bg-neutral-50 text-xs font-bold text-primary-700 hover:bg-primary-50 cursor-pointer"
                      >
                        Unduh File Terunggah
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => kurikulumApi.downloadExport(editingId, 'docx', docForm.title)}
                      className="px-3 py-1.5 rounded-full border border-neutral-300 bg-neutral-50 text-xs font-bold text-neutral-1000 hover:border-primary-300 cursor-pointer"
                    >
                      Unduh DOCX Kop Sekolah
                    </button>
                    <button
                      type="button"
                      onClick={() => kurikulumApi.downloadExport(editingId, 'html', docForm.title)}
                      className="px-3 py-1.5 rounded-full border border-neutral-300 bg-neutral-50 text-xs font-bold text-neutral-1000 hover:border-primary-300 cursor-pointer"
                    >
                      Cetak PDF
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* 4-Step Stepper Navigation */}
            <div className="pt-3 border-t border-primary-300/60">
              <div className="flex flex-wrap gap-2">
                {COMPOSER_STEPS.map((st) => {
                  const active = composerStep === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setComposerStep(st.id)}
                      className={`px-4 py-2 rounded-full text-xs font-bold transition cursor-pointer ${
                        active
                          ? 'bg-primary-500 text-neutral-50 shadow-xs'
                          : 'bg-neutral-50 text-neutral-700 border border-neutral-300 hover:text-neutral-1000'
                      }`}
                    >
                      {st.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          <div className={!isReadOnlyRole && chatOpen ? 'grid grid-cols-1 xl:grid-cols-12 gap-5 items-start' : ''}>
          {/* Step Form Container */}
          <section className={`${!isReadOnlyRole && chatOpen ? 'xl:col-span-7' : ''} rounded-2xl border border-neutral-300 bg-neutral-50 p-5 sm:p-6 shadow-xs space-y-5`}>
            {/* STEP 1: IDENTITAS & MAPEL */}
            {composerStep === 1 && (
              <div className="space-y-4">
                <h2 className="text-sm font-bold text-neutral-1000 border-b border-neutral-300 pb-2.5">
                  Langkah 1: Identitas Dokumen &amp; Mata Pelajaran
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  <div>
                    <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                      Jenis Dokumen
                    </label>
                    <select
                      disabled={isReadOnlyRole}
                      value={docForm.doc_type}
                      onChange={(e) => setDocForm((p) => ({ ...p, doc_type: e.target.value }))}
                      className="w-full rounded-md border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs font-semibold text-neutral-1000"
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
                      className="w-full rounded-md border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs font-semibold text-neutral-1000"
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
                      className="w-full rounded-md border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs font-semibold text-neutral-1000"
                    >
                      <option value="7">Kelas 7 (VII)</option>
                      <option value="8">Kelas 8 (VIII)</option>
                      <option value="9">Kelas 9 (IX)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                      Kelas Target (e-Rapor)
                    </label>
                    <input
                      type="text"
                      disabled={isReadOnlyRole}
                      value={docForm.class_targets}
                      onChange={(e) => setDocForm((p) => ({ ...p, class_targets: e.target.value }))}
                      placeholder={matchingGradeClasses.slice(0, 3).join(', ') || '7A, 7B'}
                      className="w-full rounded-md border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs font-semibold text-neutral-1000"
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
                    className="w-full rounded-md border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs font-bold text-neutral-1000"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div>
                    <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                      Alokasi Waktu
                    </label>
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
                      placeholder="Contoh: 2 x 40 Menit"
                      className="w-full rounded-md border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-1000"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                      Materi Pokok / Topik Utama
                    </label>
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
                      placeholder="Contoh: Teks Prosedur / Persamaan Linear"
                      className="w-full rounded-md border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-1000"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* STEP 2: CAPAIAN & TUJUAN */}
            {composerStep === 2 && (
              <div className="space-y-4">
                <h2 className="text-sm font-bold text-neutral-1000 border-b border-neutral-300 pb-2.5">
                  Langkah 2: Capaian Pembelajaran (CP), TP, dan ATP
                </h2>

                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                    Capaian Pembelajaran (CP)
                  </label>
                  <textarea
                    rows={3}
                    disabled={isReadOnlyRole}
                    value={content.capaian_pembelajaran || ''}
                    onChange={(e) => setContent((p) => ({ ...p, capaian_pembelajaran: e.target.value }))}
                    placeholder="Tuliskan deskripsi Capaian Pembelajaran fase D..."
                    className="w-full rounded-md border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-1000"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                      Tujuan Pembelajaran (TP — 1 baris per poin)
                    </label>
                    <textarea
                      rows={5}
                      disabled={isReadOnlyRole}
                      value={arrayToLines(content.tujuan_pembelajaran)}
                      onChange={(e) =>
                        setContent((p) => ({ ...p, tujuan_pembelajaran: linesToArray(e.target.value) }))
                      }
                      placeholder="Peserta didik mampu menjelaskan konsep dasar..."
                      className="w-full rounded-md border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-1000"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                      Alur Tujuan Pembelajaran (ATP — 1 baris per pertemuan)
                    </label>
                    <textarea
                      rows={5}
                      disabled={isReadOnlyRole}
                      value={arrayToLines(content.alur_tujuan)}
                      onChange={(e) =>
                        setContent((p) => ({ ...p, alur_tujuan: linesToArray(e.target.value) }))
                      }
                      placeholder="Pertemuan 1: Pengenalan konsep..."
                      className="w-full rounded-md border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-1000"
                    />
                  </div>
                </div>

                {showAnnualSummaryFields && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-neutral-300">
                    <div>
                      <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                        Ringkasan RPE
                      </label>
                      <textarea
                        rows={3}
                        disabled={isReadOnlyRole}
                        value={content.rpe_ringkasan || ''}
                        onChange={(e) => setContent((p) => ({ ...p, rpe_ringkasan: e.target.value }))}
                        className="w-full rounded-md border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-1000"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                        Ringkasan Prota
                      </label>
                      <textarea
                        rows={3}
                        disabled={isReadOnlyRole}
                        value={content.prota_ringkasan || ''}
                        onChange={(e) => setContent((p) => ({ ...p, prota_ringkasan: e.target.value }))}
                        className="w-full rounded-md border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-1000"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                        Ringkasan Promes
                      </label>
                      <textarea
                        rows={3}
                        disabled={isReadOnlyRole}
                        value={content.promes_ringkasan || ''}
                        onChange={(e) => setContent((p) => ({ ...p, promes_ringkasan: e.target.value }))}
                        className="w-full rounded-md border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-1000"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* STEP 3: LANGKAH & ASESMEN */}
            {composerStep === 3 && (
              <div className="space-y-4">
                <h2 className="text-sm font-bold text-neutral-1000 border-b border-neutral-300 pb-2.5">
                  Langkah 3: Langkah Pembelajaran &amp; Asesmen
                </h2>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                      Pendahuluan (1 baris per langkah)
                    </label>
                    <textarea
                      rows={5}
                      disabled={isReadOnlyRole}
                      value={arrayToLines(content.kegiatan_awal)}
                      onChange={(e) =>
                        setContent((p) => ({ ...p, kegiatan_awal: linesToArray(e.target.value) }))
                      }
                      className="w-full rounded-md border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-1000"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                      Kegiatan Inti (1 baris per langkah)
                    </label>
                    <textarea
                      rows={5}
                      disabled={isReadOnlyRole}
                      value={arrayToLines(content.kegiatan_inti)}
                      onChange={(e) =>
                        setContent((p) => ({ ...p, kegiatan_inti: linesToArray(e.target.value) }))
                      }
                      className="w-full rounded-md border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-1000"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                      Penutup (1 baris per langkah)
                    </label>
                    <textarea
                      rows={5}
                      disabled={isReadOnlyRole}
                      value={arrayToLines(content.kegiatan_penutup)}
                      onChange={(e) =>
                        setContent((p) => ({ ...p, kegiatan_penutup: linesToArray(e.target.value) }))
                      }
                      className="w-full rounded-md border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-1000"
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
                      className="w-full rounded-md border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-1000"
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
                      className="w-full rounded-md border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-1000"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* STEP 4: BOBOT NILAI E-RAPOR */}
            {composerStep === 4 && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-300 pb-2.5">
                  <div className="flex items-center gap-2.5">
                    <h2 className="text-sm font-bold text-neutral-1000">
                      Langkah 4: Skema Bobot Penilaian (Terhubung e-Rapor)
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
                      onClick={handleSyncWeights}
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

            {/* Composer Footer Navigation & Save */}
            <div className="pt-4 border-t border-neutral-300 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={composerStep === 1}
                  onClick={() => setComposerStep((s) => Math.max(1, s - 1))}
                  className="px-4 py-2 rounded-full border border-neutral-300 bg-neutral-50 text-xs font-bold text-neutral-800 hover:bg-neutral-100 disabled:opacity-40 cursor-pointer"
                >
                  Sebelumnya
                </button>
                <button
                  type="button"
                  disabled={composerStep === 4}
                  onClick={() => setComposerStep((s) => Math.min(4, s + 1))}
                  className="px-4 py-2 rounded-full border border-neutral-300 bg-neutral-50 text-xs font-bold text-neutral-800 hover:bg-neutral-100 disabled:opacity-40 cursor-pointer"
                >
                  Berikutnya
                </button>
              </div>

              {!isReadOnlyRole && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={saving || !isWeightValid}
                    onClick={() => handleSaveDocument('DRAFT')}
                    className="px-4 py-2 rounded-lg border border-primary-300 bg-primary-50 text-xs font-bold text-primary-700 hover:bg-primary-100 disabled:opacity-50 cursor-pointer"
                  >
                    Simpan Draf
                  </button>
                  <button
                    type="button"
                    disabled={saving || !isWeightValid}
                    onClick={() => handleSaveDocument('PUBLISHED')}
                    className="px-4 py-2 rounded-lg bg-primary-500 text-xs font-bold text-neutral-50 hover:bg-primary-700 disabled:opacity-50 cursor-pointer shadow-xs"
                  >
                    {saving ? 'Menyimpan...' : 'Terbitkan (PUBLISHED)'}
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* Panel Obrolan Dua Arah Asisten Perangkat Ajar */}
          {!isReadOnlyRole && chatOpen && (
            <aside className="xl:col-span-5 xl:sticky xl:top-20 rounded-2xl border border-primary-300/80 bg-neutral-50 shadow-sm overflow-hidden flex flex-col h-[540px] xl:h-[calc(100vh-12rem)] min-h-[440px] max-h-[680px]">
              <div className="shrink-0 bg-primary-100/75 border-b border-primary-300/70 px-4 py-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="text-xs sm:text-sm font-bold text-neutral-1000 truncate">
                    Obrolan Penyusunan Perangkat
                  </h2>
                  <p className="text-[11px] text-neutral-700 truncate">
                    Diskusikan materi — hasil otomatis mengisi kolom formulir
                  </p>
                </div>
                <button
                  type="button"
                  onClick={resetChatSession}
                  className="px-2.5 py-1 rounded-full border border-primary-300 bg-neutral-50 text-[11px] font-semibold text-primary-700 hover:bg-primary-50 cursor-pointer shrink-0"
                >
                  Reset
                </button>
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
                        className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                          isUser
                            ? 'bg-primary-500 text-neutral-50 rounded-br-sm'
                            : 'bg-neutral-50 border border-neutral-300 text-neutral-1000 rounded-bl-sm space-y-2'
                        }`}
                      >
                        <p>{msg.content}</p>

                        {!isUser && Array.isArray(msg.updatedFields) && msg.updatedFields.length > 0 && (
                          <div className="pt-2 border-t border-neutral-300/80 space-y-1.5">
                            <p className="text-[10px] font-bold uppercase tracking-wide text-success-800">
                              {msg.reverted ? 'Pengisian dibatalkan' : 'Terisi ke formulir:'}
                            </p>
                            {!msg.reverted && (
                              <div className="flex flex-wrap gap-1.5">
                                {msg.updatedFields.map((fk) => {
                                  const meta = PATCH_FIELD_META[fk];
                                  if (!meta) return null;
                                  return (
                                    <button
                                      key={fk}
                                      type="button"
                                      onClick={() => setComposerStep(meta.step)}
                                      className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary-100 text-primary-800 border border-primary-300 hover:bg-primary-500 hover:text-neutral-50 transition cursor-pointer"
                                      title={`Lihat di Langkah ${meta.step}`}
                                    >
                                      {meta.label}
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                            {msg.snapshot && !msg.reverted && (
                              <div>
                                <button
                                  type="button"
                                  onClick={() => handleUndoPatch(msg.id)}
                                  className="text-[10px] font-semibold text-neutral-700 hover:text-danger-500 underline cursor-pointer"
                                >
                                  Urungkan pengisian ini
                                </button>
                              </div>
                            )}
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
                      Menyusun jawaban dan mengisi kolom terkait...
                    </div>
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>

              <form onSubmit={handleSendChat} className="shrink-0 p-3 border-t border-neutral-300 bg-neutral-50 flex items-end gap-2">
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
                  placeholder="Tulis materi, kelas, atau revisi yang diinginkan..."
                  className="flex-1 resize-none rounded-xl border border-neutral-300 bg-neutral-100 px-3 py-2 text-xs text-neutral-1000 focus:outline-none focus:bg-neutral-50 focus:border-primary-500"
                />
                <button
                  type="submit"
                  disabled={chatSending || !chatInput.trim()}
                  className="px-4 py-2 rounded-full bg-primary-500 text-xs font-bold text-neutral-50 hover:bg-primary-700 disabled:opacity-50 transition cursor-pointer shrink-0"
                >
                  Kirim
                </button>
              </form>
            </aside>
          )}
          </div>
        </div>
      )}

      {/* Modal Salin Lintas Kelas */}
      {cloneModalOpen && (
        <div className="fixed inset-0 z-50 bg-neutral-1000/45 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden rounded-2xl border border-neutral-300 bg-neutral-50 shadow-xl my-auto">
            <div className="shrink-0 px-5 py-4 border-b border-neutral-300 bg-primary-100/55 flex items-center justify-between">
              <h3 className="text-base font-bold text-neutral-1000">
                Salin Perangkat Ajar Lintas Kelas
              </h3>
              <button
                type="button"
                onClick={() => setCloneModalOpen(false)}
                className="text-xs font-bold text-neutral-700 hover:text-neutral-1000 cursor-pointer p-1"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleExecuteClone} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                    Judul Salinan
                  </label>
                  <input
                    type="text"
                    required
                    value={cloneTitle}
                    onChange={(e) => setCloneTitle(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-1000"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                    Tingkat Target
                  </label>
                  <select
                    value={cloneTargetGrade}
                    onChange={(e) => setCloneTargetGrade(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-1000"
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
                    className="w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-1000"
                  />
                </div>
              </div>
              <div className="shrink-0 px-5 py-3.5 flex justify-end gap-2 border-t border-neutral-300 bg-neutral-100">
                <button
                  type="button"
                  onClick={() => setCloneModalOpen(false)}
                  className="px-4 py-2 rounded-full border border-neutral-300 bg-neutral-50 text-xs font-bold text-neutral-700 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-full bg-primary-500 text-xs font-bold text-neutral-50 hover:bg-primary-700 cursor-pointer"
                >
                  Buat Salinan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Upload Dokumen Jadi */}
      {uploadModalOpen && (
        <div className="fixed inset-0 z-50 bg-neutral-1000/45 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden rounded-2xl border border-neutral-300 bg-neutral-50 shadow-xl my-auto">
            <div className="shrink-0 px-5 py-4 flex items-center justify-between border-b border-neutral-300 bg-primary-100/55">
              <h3 className="text-base font-bold text-neutral-1000">
                Unggah Dokumen Perangkat Ajar (PDF / DOCX)
              </h3>
              <button
                type="button"
                onClick={() => setUploadModalOpen(false)}
                className="text-xs font-bold text-neutral-700 hover:text-neutral-1000 cursor-pointer p-1"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleUploadSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="flex-1 overflow-y-auto px-5 py-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                    Jenis Dokumen
                  </label>
                  <select
                    value={uploadForm.doc_type}
                    onChange={(e) => setUploadForm((p) => ({ ...p, doc_type: e.target.value }))}
                    className="w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs font-semibold text-neutral-1000"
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
                    className="w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs font-semibold text-neutral-1000"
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
                    className="w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs font-semibold text-neutral-1000"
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
                    className="w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-1000"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                    Status Pengumpulan
                  </label>
                  <select
                    value={uploadForm.status}
                    onChange={(e) => setUploadForm((p) => ({ ...p, status: e.target.value }))}
                    className="w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs font-semibold text-neutral-1000"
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
                    className="w-full rounded-xl border border-neutral-300 bg-neutral-50 px-2.5 py-1.5 text-xs"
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
                    className="w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-1000"
                  />
                </div>
              </div>

              <div className="shrink-0 px-5 py-3.5 flex justify-end gap-2 border-t border-neutral-300 bg-neutral-100">
                <button
                  type="button"
                  onClick={() => setUploadModalOpen(false)}
                  className="px-4 py-2 rounded-full border border-neutral-300 bg-neutral-50 text-xs font-bold text-neutral-700 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={uploadingDoc || !uploadFile}
                  className="px-4 py-2 rounded-full bg-primary-500 text-xs font-bold text-neutral-50 hover:bg-primary-700 disabled:opacity-60 cursor-pointer"
                >
                  {uploadingDoc ? 'Mengunggah...' : 'Unggah & Rekam'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus */}
      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        type="danger"
        isDanger={true}
        isLoading={deletingDoc}
        title="Hapus Perangkat Pembelajaran"
        message={`Apakah Anda yakin ingin menghapus "${deleteTarget?.title || ''}"? Tindakan ini tidak dapat dibatalkan.`}
        confirmText={deletingDoc ? 'Menghapus...' : 'Ya, Hapus'}
        cancelText="Batal"
        onConfirm={handleDeleteConfirmed}
        onCancel={() => !deletingDoc && setDeleteTarget(null)}
      />
    </div>
  );
}

export default function PerangkatAjarPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-xl border border-neutral-300 bg-neutral-50 p-8 text-center text-xs text-neutral-700">
          Memuat modul perangkat pembelajaran...
        </div>
      }
    >
      <PerangkatAjarContent />
    </Suspense>
  );
}
