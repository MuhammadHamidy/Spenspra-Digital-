'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import AppShell from '@/components/AppShell';
import ConfirmModal from '@/components/ConfirmModal';
import AiFirstWorkspace from '@/components/kurikulum/AiFirstWorkspace';
import TemplateManagerPanel from '@/components/kurikulum/TemplateManagerPanel';
import { kesiswaanApi } from '@/lib/kesiswaanApi';
import { getSsoPortalBaseUrl, tokenStorage } from '@/lib/tokenStorage';
import {
  DOC_TYPES,
  EMPTY_TEACHING_CONTENT,
  buildSmartDocTitle,
  formatDocStatusLabel,
  formatDocTypeLabel,
  kurikulumApi,
  parseDocumentContent,
  parseTemplateValues,
} from '@/lib/kurikulumApi';

const DOC_TYPE_BAND_CLASSES = {
  RPP: 'bg-primary-100',
  MODUL_AJAR: 'bg-secondary-100',
  BEDAH_CP: 'bg-primary-100',
  LKPD: 'bg-secondary-100',
  RPE: 'bg-accent-100',
  PROTA: 'bg-accent-100',
  PROMES: 'bg-accent-100',
  CP: 'bg-success-300/35',
  TP: 'bg-success-300/35',
  ATP: 'bg-success-300/35',
};

function resolveSsoBase() {
  return getSsoPortalBaseUrl();
}

function PerangkatAjarContent() {
  const [currentUser, setCurrentUser] = useState(null);
  const [ssoBase, setSsoBase] = useState('http://sso.localhost');
  const initialPeriod = tokenStorage.getActivePeriod();
  const [academicYear, setAcademicYear] = useState(initialPeriod.academicYear || '2026/2027');
  const [semester, setSemester] = useState(initialPeriod.semester || 'GANJIL');

  const [subjects, setSubjects] = useState([]);
  const [classes, setClasses] = useState([]);
  const [folders, setFolders] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [myTasks, setMyTasks] = useState({ assignments: [], reminders: [], unread_count: 0 });
  const [teachingContext, setTeachingContext] = useState(null);
  const [templates, setTemplates] = useState([]);
  const [quota, setQuota] = useState(null);

  // View mode & filter states
  const [viewMode, setViewMode] = useState('list'); // 'list' | 'editor' | 'templates'
  const [scopeFilter, setScopeFilter] = useState('all'); // 'all' | 'mine' | 'shared'
  const [subjectFilter, setSubjectFilter] = useState('');
  const [gradeFilter, setGradeFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);

  // Editor state
  const [editingId, setEditingId] = useState('');
  const [docForm, setDocForm] = useState({
    doc_type: 'MODUL_AJAR',
    subject_code: '',
    subject_name: '',
    grade_level: '7',
    class_targets: '',
    title: '',
    status: 'DRAFT',
    is_shared_reference: true,
    exported_file_path: '',
    template_id: '',
  });
  const [content, setContent] = useState(EMPTY_TEACHING_CONTENT);
  const [templateValues, setTemplateValues] = useState({});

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
    doc_type: 'MODUL_AJAR',
    subject_code: 'MAT',
    subject_name: 'Matematika',
    grade_level: '7',
    title: '',
    status: 'PUBLISHED',
    notes: '',
  });

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deletingDoc, setDeletingDoc] = useState(false);

  const roleStr = String(currentUser?.roleName || currentUser?.role || '').toUpperCase();
  const isReadOnlyRole = roleStr.includes('KEPALA');
  const canManageTemplates = useMemo(
    () => ['ADMIN', 'SUPER_ADMIN', 'WAKA_KURIKULUM'].includes(roleStr),
    [roleStr]
  );
  const canViewMonitoring = useMemo(
    () =>
      [
        'ADMIN',
        'WAKA_KURIKULUM',
        'ADMIN_RAPOR',
        'ADMIN_KESISWAAN',
        'WAKA_KESISWAAN',
        'KESISWAAN',
        'SUPER_ADMIN',
        'KEPALA_SEKOLAH',
      ].includes(roleStr),
    [roleStr]
  );

  const refreshQuota = useCallback(async () => {
    const qRes = await kurikulumApi.getAIQuota();
    if (qRes?.success && qRes.data) {
      setQuota(qRes.data);
    }
  }, []);

  const refreshTemplates = useCallback(async () => {
    const tRes = await kurikulumApi.listTemplates();
    if (tRes?.success && Array.isArray(tRes.data)) {
      setTemplates(tRes.data);
    }
  }, []);

  useEffect(() => {
    setSsoBase(resolveSsoBase());
    const user = tokenStorage.getUser();
    setCurrentUser(user);
    const period = tokenStorage.getActivePeriod();
    if (period?.academicYear) setAcademicYear(period.academicYear);
    if (period?.semester) setSemester(period.semester);

    Promise.all([
      kesiswaanApi.listCourses(),
      kesiswaanApi.listClasses(),
      kurikulumApi.getTeachingContext({
        academicYear: period?.academicYear || '',
        semester: period?.semester || '',
      }),
      kurikulumApi.listTemplates(),
      kurikulumApi.getAIQuota(),
    ])
      .then(([crsRes, clsRes, tcRes, tplRes, qRes]) => {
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
        if (tcRes?.success && tcRes.data) {
          setTeachingContext(tcRes.data);
        }
        if (tplRes?.success && Array.isArray(tplRes.data)) {
          setTemplates(tplRes.data);
        }
        if (qRes?.success && qRes.data) {
          setQuota(qRes.data);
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

  const openUploadModal = (presetDocType = 'MODUL_AJAR') => {
    const firstSchedule = teachingContext?.my_teaching?.[0];
    const firstSubj = subjects[0] || { code: 'MAT', name: 'Matematika' };
    const code = subjectFilter || firstSchedule?.subject_code || docForm.subject_code || firstSubj.code;
    const matchedSubj = subjects.find((s) => s.code === code) || {
      code,
      name: firstSchedule?.subject_name || firstSubj.name,
    };
    const grade = gradeFilter || firstSchedule?.grade_level || docForm.grade_level || '7';
    setUploadFile(null);
    setUploadForm({
      doc_type: presetDocType || 'MODUL_AJAR',
      subject_code: code,
      subject_name: matchedSubj.name || code,
      grade_level: grade,
      title: buildSmartDocTitle({
        docType: presetDocType || 'MODUL_AJAR',
        subjectName: matchedSubj.name || code,
        gradeLevel: grade,
      }),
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

  const startNewDocument = () => {
    const firstSchedule = teachingContext?.my_teaching?.[0];
    const firstSubj = subjects[0] || { code: 'MAT', name: 'Matematika' };
    const code = subjectFilter || firstSchedule?.subject_code || firstSubj.code;
    const subjName =
      subjects.find((s) => s.code === code)?.name || firstSchedule?.subject_name || firstSubj.name;
    const grade = gradeFilter || firstSchedule?.grade_level || '7';
    const classTargets = Array.isArray(firstSchedule?.class_names)
      ? firstSchedule.class_names.join(', ')
      : '';
    const defaultTpl =
      templates.find((t) => t.status === 'PUBLISHED' && t.is_default) ||
      templates.find((t) => t.status === 'PUBLISHED');
    const docType = defaultTpl?.doc_type || 'MODUL_AJAR';

    setEditingId('');
    setDocForm({
      doc_type: docType,
      subject_code: code,
      subject_name: subjName,
      grade_level: grade,
      class_targets: classTargets,
      title: buildSmartDocTitle({ docType, subjectName: subjName, gradeLevel: grade }),
      status: 'DRAFT',
      is_shared_reference: true,
      exported_file_path: '',
      template_id: defaultTpl?.id || '',
    });
    setContent({
      ...EMPTY_TEACHING_CONTENT,
      identitas: {
        ...EMPTY_TEACHING_CONTENT.identitas,
        alokasi_waktu: firstSchedule?.alokasi_waktu_label || EMPTY_TEACHING_CONTENT.identitas.alokasi_waktu,
      },
    });
    setTemplateValues({});
    setBanner(null);
    setViewMode('editor');
  };

  const selectDocumentForEdit = (doc) => {
    const parsed = parseDocumentContent(doc.content_json);
    setEditingId(doc.id);
    setDocForm({
      doc_type: doc.doc_type || 'MODUL_AJAR',
      subject_code: doc.subject_code || '',
      subject_name: doc.subject_name || '',
      grade_level: doc.grade_level || '7',
      class_targets: doc.class_targets || '',
      title: doc.title || buildSmartDocTitle({ docType: doc.doc_type, subjectName: doc.subject_name, gradeLevel: doc.grade_level }),
      status: doc.status || 'DRAFT',
      is_shared_reference: Boolean(doc.is_shared_reference),
      exported_file_path: doc.exported_file_path || '',
      template_id: doc.template_id || '',
    });
    setContent(parsed);
    setTemplateValues(parseTemplateValues(doc.template_values_json));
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

  const handleSaveDocument = async (publishStatus = null, fallbackTitle = '') => {
    if (isReadOnlyRole) return;
    const effectiveTitle = docForm.title.trim() || fallbackTitle.trim();
    if (!effectiveTitle) {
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
        title: effectiveTitle,
        template_id: docForm.template_id || null,
        template_values: templateValues,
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
          message: `Perangkat ajar "${res.data.title}" (${formatDocStatusLabel(res.data.status)}) berhasil disimpan.`,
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
        message: 'Pilih minimal satu Kelas / Rombel Target sebelum menyinkronkan bobot ke e-Rapor.',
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

  const isUploadedDoc = String(docForm.exported_file_path || '').startsWith('kurikulum/');

  return (
    <div className="space-y-6 pb-12">
      {/* Navigasi Atas */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {viewMode !== 'list' ? (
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

        <div className="flex flex-wrap items-center gap-2 ml-auto text-xs font-semibold text-neutral-700">
          {quota && (
            <span className="px-2.5 py-1 rounded-full bg-primary-50 text-primary-800 border border-primary-300">
              Kuota AI: {quota.monthly?.remaining_points ?? quota.remaining ?? 0}/
              {quota.monthly?.limit_points ?? quota.limit ?? 400} poin bulan ini
            </span>
          )}
          <span className="px-2.5 py-1 rounded-full bg-neutral-50 border border-neutral-300">
            TA {academicYear} · Semester {semester === 'GENAP' ? 'Genap' : 'Ganjil'}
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

      {/* MODE 1: DAFTAR & FOLDER PERANGKAT */}
      {viewMode === 'list' && (
        <>
          <section className="rounded-2xl border border-primary-300/80 bg-primary-100/65 p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <span className="inline-flex items-center px-3 py-0.5 rounded-full text-[11px] font-bold bg-neutral-50 text-primary-700 border border-primary-300/80">
                Kurikulum &amp; Administrasi Guru
              </span>
              <h1 className="text-xl sm:text-2xl font-bold text-neutral-1000">
                Perangkat Pembelajaran Guru
              </h1>
              <p className="text-xs sm:text-sm text-neutral-700 max-w-2xl">
                Diskusikan rencana ajar bersama AI, isi otomatis mengikuti template resmi sekolah dan jadwal mengajar Anda, lalu ekspor ke DOCX atau HTML.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {canViewMonitoring && (
                <Link
                  href="/kurikulum/monitoring"
                  className="px-4 py-2 rounded-lg border border-secondary-300 bg-secondary-50 text-xs font-bold text-secondary-900 hover:bg-secondary-100 transition"
                >
                  Monitoring Kelengkapan
                </Link>
              )}
              {canManageTemplates && (
                <button
                  type="button"
                  onClick={() => {
                    refreshTemplates();
                    setViewMode('templates');
                  }}
                  className="px-4 py-2 rounded-lg border border-primary-300 bg-neutral-50 text-xs font-bold text-primary-700 hover:bg-primary-50 transition cursor-pointer"
                >
                  Kelola Template &amp; Kuota AI
                </button>
              )}
              {!isReadOnlyRole && (
                <>
                  <button
                    type="button"
                    onClick={() => openUploadModal('MODUL_AJAR')}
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
                          Pengingat Wakakur / Kepala Sekolah
                        </span>
                        <span className="text-[11px] font-semibold text-neutral-700">
                          Dari {rem.sent_by_name || 'Admin'} ·{' '}
                          {(rem.missing_doc_types || []).length > 0
                            ? `Belum lengkap: ${rem.missing_doc_types.join(', ')}`
                            : 'Periksa kelengkapan'}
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
                                · {a.require_published ? 'Wajib Diterbitkan' : 'Draf atau Terbit diterima'}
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
                                  ✓ {formatDocTypeLabel(dt)}
                                </span>
                              ) : (
                                <button
                                  key={dt}
                                  type="button"
                                  disabled={isReadOnlyRole}
                                  onClick={() => openUploadModal(dt)}
                                  className="px-2 py-0.5 rounded-md bg-neutral-50 text-danger-500 border border-danger-300 hover:bg-danger-50 text-[10px] font-bold cursor-pointer disabled:opacity-60"
                                >
                                  + Unggah {formatDocTypeLabel(dt)}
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
                  Folder Mata Pelajaran &amp; Tingkat Kelas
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
                        {fld.total_docs} dokumen · {fld.published_docs} diterbitkan
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Filter & Pencarian Dokumen (Lebar Cukup, Tidak Terpotong) */}
          <section className="rounded-xl border border-neutral-300 bg-neutral-50 p-4 shadow-xs space-y-3">
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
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

              <div className="flex flex-wrap items-center gap-2.5 flex-1 justify-end">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari judul, topik, atau guru..."
                  className="min-w-[200px] flex-1 rounded-md border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-1000 focus:outline-none focus:border-primary-500"
                />
                <select
                  value={subjectFilter}
                  onChange={(e) => setSubjectFilter(e.target.value)}
                  className="min-w-[195px] rounded-md border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs font-semibold text-neutral-1000 focus:outline-none focus:border-primary-500"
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
                  className="min-w-[165px] rounded-md border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs font-semibold text-neutral-1000 focus:outline-none focus:border-primary-500"
                >
                  <option value="">Semua Tingkat</option>
                  <option value="7">Kelas 7 (VII)</option>
                  <option value="8">Kelas 8 (VIII)</option>
                  <option value="9">Kelas 9 (IX)</option>
                </select>
                <select
                  value={semester}
                  onChange={(e) => setSemester(e.target.value)}
                  className="min-w-[165px] rounded-md border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs font-semibold text-neutral-1000 focus:outline-none focus:border-primary-500"
                >
                  <option value="GANJIL">Semester Ganjil</option>
                  <option value="GENAP">Semester Genap</option>
                </select>
              </div>
            </div>
          </section>

          {/* Grid Kartu Dokumen */}
          <section>
            {loading ? (
              <div className="rounded-xl border border-neutral-300 bg-neutral-50 p-10 text-center text-xs text-neutral-700">
                Memuat daftar perangkat pembelajaran...
              </div>
            ) : filteredDocuments.length === 0 ? (
              <div className="rounded-xl border border-dashed border-neutral-300 bg-neutral-50 p-10 text-center space-y-2">
                <p className="text-sm font-bold text-neutral-1000">
                  Belum Ada Perangkat Pembelajaran pada Filter Ini
                </p>
                <p className="text-xs text-neutral-700 max-w-md mx-auto">
                  Gunakan tombol &ldquo;+ Susun Perangkat Baru&rdquo; atau &ldquo;Unggah File (PDF/DOCX)&rdquo; pada bagian atas halaman ini untuk mulai menambahkan perangkat ajar.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredDocuments.map((doc) => {
                  const hasUploadedFile = String(doc.exported_file_path || '').startsWith('kurikulum/');
                  const isOwner =
                    !currentUser?.id ||
                    !doc.teacher_sso_id ||
                    String(doc.teacher_sso_id) === String(currentUser.id) ||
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
                            {formatDocTypeLabel(doc.doc_type)} · Kelas {doc.grade_level}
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
                          {formatDocStatusLabel(doc.status)}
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
                              {doc.teacher_name || 'Guru Pengampu'} · Versi {doc.version || 1}
                            </p>
                          </div>
                        </div>

                        <div className="pt-3 border-t border-neutral-300 flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => selectDocumentForEdit(doc)}
                            className="px-3.5 py-1.5 rounded-full bg-primary-500 text-xs font-bold text-neutral-50 hover:bg-primary-700 transition cursor-pointer"
                          >
                            {isReadOnlyRole ? 'Lihat Detail' : 'Buka & Sunting'}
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
                              title={hasUploadedFile ? 'Unduh file terunggah' : 'Unduh DOCX sesuai template sekolah'}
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

      {/* MODE 2: WORKSPACE AI-FIRST */}
      {viewMode === 'editor' && (
        <AiFirstWorkspace
          editingId={editingId}
          docForm={docForm}
          setDocForm={setDocForm}
          content={content}
          setContent={setContent}
          templateValues={templateValues}
          setTemplateValues={setTemplateValues}
          teachingContext={teachingContext}
          templates={templates}
          subjects={subjects}
          classes={classes}
          academicYear={academicYear}
          semester={semester}
          quota={quota}
          onRefreshQuota={refreshQuota}
          isReadOnlyRole={isReadOnlyRole}
          saving={saving}
          syncingWeights={syncingWeights}
          isWeightValid={isWeightValid}
          totalWeight={totalWeight}
          isUploadedDoc={isUploadedDoc}
          onSave={handleSaveDocument}
          onSyncWeights={handleSyncWeights}
          onOpenClone={() => {
            setCloneTargetGrade(docForm.grade_level);
            setCloneTargetClasses('');
            setCloneTitle(`${docForm.title || docForm.subject_name} (Salinan)`);
            setCloneModalOpen(true);
          }}
          onBanner={setBanner}
        />
      )}

      {/* MODE 3: KELOLA TEMPLATE SEKOLAH & KUOTA AI (ADMIN / WAKAKUR) */}
      {viewMode === 'templates' && canManageTemplates && (
        <TemplateManagerPanel
          templates={templates}
          onTemplatesChanged={refreshTemplates}
          onBanner={setBanner}
          onBack={() => setViewMode('list')}
        />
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

      {/* Modal Unggah Dokumen Jadi */}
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
                    <option value="PUBLISHED">Diterbitkan (Siap &amp; Tercatat Tuntas)</option>
                    <option value="DRAFT">Draf (Masih Konsep)</option>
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
                  {uploadingDoc ? 'Mengunggah...' : 'Unggah & Simpan'}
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
    <AppShell>
      <Suspense
        fallback={
          <div className="rounded-xl border border-neutral-300 bg-neutral-50 p-8 text-center text-xs text-neutral-700">
            Memuat modul perangkat pembelajaran...
          </div>
        }
      >
        <PerangkatAjarContent />
      </Suspense>
    </AppShell>
  );
}
