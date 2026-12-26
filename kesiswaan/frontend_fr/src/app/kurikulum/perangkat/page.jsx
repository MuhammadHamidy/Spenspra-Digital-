'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BellRinging,
  BookOpen,
  CheckCircle,
  Copy,
  DownloadSimple,
  FileText,
  FolderOpen,
  Folders,
  ListChecks,
  MagnifyingGlass,
  PencilSimple,
  Plus,
  Sliders,
  Sparkle,
  Trash,
  UploadSimple,
} from '@phosphor-icons/react';
import AppShell from '@/components/AppShell';
import ConfirmModal from '@/components/ConfirmModal';
import LoadingSkeleton from '@/components/LoadingSkeleton';
import Modal from '@/components/Modal';
import { useRevealOnScroll } from '@/components/MotionPrimitives';
import Toast from '@/components/Toast';
import { Badge, Button, PageHeader, Panel, Tile } from '@/components/ui';
import PerangkatTwoPaneWorkspace from '@/components/kurikulum/PerangkatTwoPaneWorkspace';
import PrincipalApprovalPanel from '@/components/kurikulum/PrincipalApprovalPanel';
import TeacherFoldersExplorer from '@/components/kurikulum/TeacherFoldersExplorer';
import TemplateManagerPanel from '@/components/kurikulum/TemplateManagerPanel';
import { kesiswaanApi } from '@/lib/kesiswaanApi';
import { tokenStorage } from '@/lib/tokenStorage';
import {
  buildSmartDocTitle,
  formatDocStatusLabel,
  formatDocTypeLabel,
  kurikulumApi,
} from '@/lib/kurikulumApi';

const AI_DOC_GENERATOR_ENABLED = false;

const DOC_TYPE_TONES = {
  RPP: 'primary',
  MODUL_AJAR: 'info',
  COVER: 'primary',
  BEDAH_CP: 'primary',
  ANALISIS_KOMPETENSI: 'info',
  ANALISIS_SKL: 'info',
  JURNAL_MENGAJAR: 'warning',
  KKTP: 'success',
  PEMETAAN_PENILAIAN: 'info',
  IPK: 'success',
  LKPD: 'info',
  RPE: 'warning',
  PROTA: 'warning',
  PROMES: 'warning',
  CP: 'success',
  TP: 'success',
  ATP: 'success',
};

function RevealBlock({ index = 0, className = '', children }) {
  const { ref, visible } = useRevealOnScroll(0.05);
  const delayClass = `reveal-d${Math.min(index, 11)}`;
  return (
    <div ref={ref} className={`reveal ${visible ? 'is-visible' : ''} ${delayClass} ${className}`.trim()}>
      {children}
    </div>
  );
}

function PerangkatAjarContent({ onEditorModeChange }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [kurikulumMeta, setKurikulumMeta] = useState(null);
  const [metaLoaded, setMetaLoaded] = useState(false);
  const [academicYear, setAcademicYear] = useState('');
  const [semester, setSemester] = useState('');

  const [subjects, setSubjects] = useState([]);
  const [classes, setClasses] = useState([]);
  const [folders, setFolders] = useState([]);
  const [teacherFoldersData, setTeacherFoldersData] = useState(null);
  const [loadingTeacherFolders, setLoadingTeacherFolders] = useState(false);
  const [documents, setDocuments] = useState([]);
  const [myTasks, setMyTasks] = useState({ assignments: [], reminders: [], unread_count: 0 });
  const [teachingContext, setTeachingContext] = useState(null);
  const [templates, setTemplates] = useState([]);
  const [quota, setQuota] = useState(null);

  // View mode & filter states
  const [viewMode, setViewMode] = useState('list'); // 'list' | 'editor' | 'templates'

  useEffect(() => {
    onEditorModeChange?.(viewMode === 'editor');
  }, [viewMode, onEditorModeChange]);
  const [listSubView, setListSubView] = useState('teacher_folders'); // 'teacher_folders' | 'all_docs' | 'school_templates'
  const [folderCategoryFilter, setFolderCategoryFilter] = useState('');
  const [templateDocFilter, setTemplateDocFilter] = useState('');
  const [templateSearch, setTemplateSearch] = useState('');
  const [scopeFilter, setScopeFilter] = useState('all'); // 'all' | 'mine' | 'shared'
  const [subjectFilter, setSubjectFilter] = useState('');
  const [gradeFilter, setGradeFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);

  // Editor state
  const [editingId, setEditingId] = useState('');
  const [docForm, setDocForm] = useState({
    doc_type: '',
    subject_code: '',
    subject_name: '',
    grade_level: '',
    class_targets: '',
    title: '',
    status: 'DRAFT',
    is_shared_reference: true,
    exported_file_path: '',
    template_id: '',
  });
  const [banner, setBanner] = useState(null);

  // Modals
  const [cloneModalOpen, setCloneModalOpen] = useState(false);
  const [cloneTargetGrade, setCloneTargetGrade] = useState('');
  const [cloneTargetClasses, setCloneTargetClasses] = useState('');
  const [cloneTitle, setCloneTitle] = useState('');

  const [uploadResetKey, setUploadResetKey] = useState(0);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [uploadFile, setUploadFile] = useState(null);
  const [uploadForm, setUploadForm] = useState({
    doc_type: '',
    subject_code: '',
    subject_name: '',
    grade_level: '',
    class_targets: '',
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

  const docTypes = useMemo(() => kurikulumMeta?.doc_types || [], [kurikulumMeta]);
  const docStatuses = useMemo(() => kurikulumMeta?.doc_statuses || [], [kurikulumMeta]);
  const gradeLevels = useMemo(() => kurikulumMeta?.grade_levels || [], [kurikulumMeta]);
  const semesters = useMemo(() => kurikulumMeta?.semesters || [], [kurikulumMeta]);
  const academicYears = useMemo(() => {
    const list = Array.isArray(kurikulumMeta?.academic_years) ? kurikulumMeta.academic_years : [];
    return academicYear && !list.includes(academicYear) ? [academicYear, ...list] : list;
  }, [kurikulumMeta, academicYear]);

  useEffect(() => {
    const user = tokenStorage.getUser();
    setCurrentUser(user);

    Promise.all([
      kurikulumApi.getMeta(),
      kesiswaanApi.listCourses(),
      kesiswaanApi.listClasses(),
      kurikulumApi.getTeachingContext(),
      kurikulumApi.listTemplates(),
      AI_DOC_GENERATOR_ENABLED ? kurikulumApi.getAIQuota() : Promise.resolve(null),
    ])
      .then(([metaRes, crsRes, clsRes, tcRes, tplRes, qRes]) => {
        const meta = metaRes?.success ? metaRes.data : null;
        if (meta) {
          setKurikulumMeta(meta);
        } else if (metaRes?.error?.message) {
          setBanner({ type: 'error', message: metaRes.error.message });
        }

        const resolvedAY =
          meta?.active_period?.academic_year || tcRes?.data?.academic_year || '';
        const resolvedSem =
          meta?.active_period?.semester || tcRes?.data?.semester || '';
        if (resolvedAY) setAcademicYear(resolvedAY);
        if (resolvedSem) setSemester(resolvedSem);
        if (resolvedAY && resolvedSem) {
          tokenStorage.setSession({ academicYear: resolvedAY, semester: resolvedSem });
        }

        const rawCourses =
          crsRes?.success && Array.isArray(crsRes.data) && crsRes.data.length > 0
            ? crsRes.data
            : Array.isArray(tcRes?.data?.all_subjects)
            ? tcRes.data.all_subjects
            : [];
        const courseList = rawCourses.map((c) => ({ code: c.code, name: c.name }));
        setSubjects(courseList);

        const rawClasses =
          clsRes?.success && Array.isArray(clsRes.data) && clsRes.data.length > 0
            ? clsRes.data
            : Array.isArray(tcRes?.data?.all_classes)
            ? tcRes.data.all_classes
            : [];
        const classNames = [
          ...new Set(rawClasses.map((c) => c.class_code || c.name || c.id).filter(Boolean)),
        ];
        setClasses(classNames);

        if (tcRes?.success && tcRes.data) {
          setTeachingContext(tcRes.data);
        }
        if (tplRes?.success && Array.isArray(tplRes.data)) {
          setTemplates(tplRes.data);
        }
        if (qRes?.success && qRes.data) {
          setQuota(qRes.data);
        }

        const firstSchedule = tcRes?.data?.my_teaching?.[0];
        const defaultGrade =
          firstSchedule?.grade_level || meta?.grade_levels?.[0]?.code || '';
        const defaultDocType = meta?.doc_types?.find((d) => d.code === 'MODUL_AJAR')?.code ||
          meta?.doc_types?.[0]?.code ||
          '';
        setDocForm((prev) => ({
          ...prev,
          doc_type: prev.doc_type || defaultDocType,
          grade_level: prev.grade_level || defaultGrade,
          subject_code: prev.subject_code || firstSchedule?.subject_code || courseList[0]?.code || '',
          subject_name: prev.subject_name || firstSchedule?.subject_name || courseList[0]?.name || '',
        }));
      })
      .catch(() => {
        setBanner({ type: 'error', message: 'Gagal terhubung ke server backend Kurikulum.' });
      })
      .finally(() => {
        setMetaLoaded(true);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadWorkspace = useCallback(async () => {
    if (!metaLoaded) return;
    setLoading(true);
    setLoadingTeacherFolders(true);
    try {
      const [fldRes, tfRes, docRes, taskRes] = await Promise.all([
        kurikulumApi.getFolders({ academicYear, semester }),
        kurikulumApi.getTeacherFolders({ academicYear, semester }),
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
      if (tfRes?.success && tfRes.data) {
        setTeacherFoldersData(tfRes.data);
      }
      if (docRes?.success && Array.isArray(docRes.data)) {
        setDocuments(docRes.data);
      } else if (docRes?.error?.message) {
        setBanner({ type: 'error', message: docRes.error.message });
      }
      if (taskRes?.success && taskRes.data) {
        setMyTasks(taskRes.data);
      }
    } finally {
      setLoading(false);
      setLoadingTeacherFolders(false);
    }
  }, [metaLoaded, academicYear, semester, subjectFilter, gradeFilter, scopeFilter]);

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

  const myTeacherFolder = useMemo(() => {
    const foldersList = teacherFoldersData?.folders;
    if (!Array.isArray(foldersList) || !currentUser) return null;
    const uid = String(currentUser.id || '').trim().toLowerCase();
    const uname = String(currentUser.username || '').trim().toLowerCase();
    const fname = String(currentUser.fullName || currentUser.full_name || currentUser.name || '')
      .trim()
      .toLowerCase();
    return (
      foldersList.find((f) => {
        const fid = String(f.teacher_sso_id || '').trim().toLowerCase();
        if (fid && (fid === uid || fid === uname)) return true;
        return Boolean(fname && String(f.teacher_name || '').trim().toLowerCase() === fname);
      }) || null
    );
  }, [teacherFoldersData, currentUser]);

  const publishedTemplates = useMemo(
    () =>
      templates.filter(
        (t) => String(t.status || '').toUpperCase() === 'PUBLISHED'
      ),
    [templates]
  );

  const filteredSchoolTemplates = useMemo(() => {
    const q = templateSearch.trim().toLowerCase();
    return publishedTemplates.filter((t) => {
      if (templateDocFilter && String(t.doc_type || '').toUpperCase() !== templateDocFilter.toUpperCase()) {
        return false;
      }
      if (!q) return true;
      const hay = [
        t.name,
        t.description,
        t.subject_code,
        formatDocTypeLabel(t.doc_type, docTypes),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [publishedTemplates, templateDocFilter, templateSearch, docTypes]);

  const findMatchingTemplate = useCallback(
    (docType, subjectCode = '') => {
      const targetDT = String(docType || '').toUpperCase();
      const targetSC = String(subjectCode || '').trim().toUpperCase();
      const candidates = publishedTemplates.filter(
        (t) => String(t.doc_type || '').toUpperCase() === targetDT
      );
      if (candidates.length === 0) return null;
      const pickBest = (arr) =>
        [...arr].sort((a, b) => {
          if (Boolean(a.is_default) !== Boolean(b.is_default)) {
            return a.is_default ? -1 : 1;
          }
          return (Number(b.version) || 0) - (Number(a.version) || 0);
        })[0] || null;
      if (targetSC && targetSC !== 'UMUM') {
        const specific = candidates.filter(
          (t) => String(t.subject_code || '').trim().toUpperCase() === targetSC
        );
        if (specific.length > 0) return pickBest(specific);
      }
      const general = candidates.filter((t) => !String(t.subject_code || '').trim());
      return pickBest(general.length > 0 ? general : candidates);
    },
    [publishedTemplates]
  );

  const handleDownloadTemplate = async (tpl) => {
    if (!tpl?.id) return;
    try {
      await kurikulumApi.downloadTemplateSource(tpl.id, tpl.source_file_name || tpl.name);
      setBanner({
        type: 'success',
        message: `Template "${tpl.name}" berhasil diunduh. Lengkapi di Word/Excel lalu unggah hasilnya.`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        message: err?.message || 'Gagal mengunduh template sekolah.',
      });
    }
  };

  const handleDownloadDoc = async (doc) => {
    if (!doc?.id) return;
    const hasUploadedFile =
      doc.is_uploaded || String(doc.exported_file_path || '').startsWith('kurikulum/');
    try {
      if (hasUploadedFile) {
        await kurikulumApi.downloadUploadedFile(doc.id, doc.title);
      } else {
        const fmt = ['KKTP', 'PROMES'].includes(String(doc.doc_type || '').toUpperCase())
          ? 'xls'
          : 'docx';
        await kurikulumApi.downloadExport(doc.id, fmt, doc.title);
      }
    } catch (err) {
      setBanner({
        type: 'error',
        message: err?.message || 'Gagal mengunduh berkas dokumen.',
      });
    }
  };

  const handleToggleDocStatus = async (doc) => {
    if (!doc?.id || isReadOnlyRole) return;
    const nextStatus = doc.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED';
    try {
      let existing = doc;
      if (!doc.content_json) {
        const fullRes = await kurikulumApi.getDocument(doc.id);
        if (fullRes?.success && fullRes.data) {
          existing = fullRes.data;
        }
      }
      let parsedContent = {};
      try {
        parsedContent =
          typeof existing.content_json === 'string'
            ? JSON.parse(existing.content_json || '{}')
            : existing.content_json || {};
      } catch {
        parsedContent = {};
      }
      let parsedTemplateValues = {};
      try {
        parsedTemplateValues =
          typeof existing.template_values_json === 'string'
            ? JSON.parse(existing.template_values_json || '{}')
            : existing.template_values_json || {};
      } catch {
        parsedTemplateValues = {};
      }
      const res = await kurikulumApi.updateDocument(doc.id, {
        academic_year: existing.academic_year || academicYear,
        semester: existing.semester || semester,
        subject_code: existing.subject_code || 'UMUM',
        subject_name: existing.subject_name || 'Umum / Lintas Mapel',
        grade_level: existing.grade_level || '',
        class_targets: existing.class_targets || '',
        doc_type: existing.doc_type,
        title: existing.title,
        status: nextStatus,
        is_shared_reference: Boolean(existing.is_shared_reference),
        content: parsedContent,
        template_id: existing.template_id || null,
        template_values: parsedTemplateValues,
      });
      if (res?.success) {
        await loadWorkspace();
        setBanner({
          type: 'success',
          message: `Status "${doc.title}" diubah menjadi ${formatDocStatusLabel(nextStatus, docStatuses)}.`,
        });
      } else {
        setBanner({
          type: 'error',
          message: res?.error?.message || 'Gagal memperbarui status dokumen.',
        });
      }
    } catch (err) {
      setBanner({
        type: 'error',
        message: err?.message || 'Gagal memperbarui status dokumen.',
      });
    }
  };

  const openUploadModal = (presetDocType = '', presetSubjectCode = '') => {
    const firstSchedule = teachingContext?.my_teaching?.[0];
    const firstSubj = subjects[0] || { code: 'UMUM', name: 'Umum / Lintas Mapel' };
    const code =
      presetSubjectCode ||
      subjectFilter ||
      firstSchedule?.subject_code ||
      docForm.subject_code ||
      firstSubj.code;
    const matchedSubj = subjects.find((s) => s.code === code) || {
      code,
      name: firstSchedule?.subject_name || firstSubj.name,
    };
    const grade = gradeFilter || firstSchedule?.grade_level || docForm.grade_level || gradeLevels[0]?.code || '';
    const classTargets = Array.isArray(firstSchedule?.class_names)
      ? firstSchedule.class_names.join(', ')
      : '';
    const resolvedDocType =
      presetDocType ||
      myTeacherFolder?.missing_doc_types?.[0] ||
      docTypes[0]?.code ||
      docForm.doc_type ||
      '';
    setUploadFile(null);
    setUploadForm({
      doc_type: resolvedDocType,
      subject_code: code,
      subject_name: matchedSubj.name || code,
      grade_level: grade,
      class_targets: classTargets,
      title: buildSmartDocTitle({
        docType: resolvedDocType,
        subjectName: matchedSubj.name || code,
        gradeLevel: grade,
        docTypes,
      }),
      status: 'PUBLISHED',
      notes: '',
    });
    setViewMode('list');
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
      fd.append('subject_code', uploadForm.subject_code || 'UMUM');
      fd.append('subject_name', uploadForm.subject_name || 'Umum / Lintas Mapel');
      fd.append('grade_level', uploadForm.grade_level);
      fd.append('class_targets', uploadForm.class_targets || '');
      fd.append('doc_type', uploadForm.doc_type);
      fd.append('title', uploadForm.title);
      fd.append('status', uploadForm.status);
      fd.append('notes', uploadForm.notes);

      const res = await kurikulumApi.uploadDocument(fd);
      if (res?.success && res.data) {
        setUploadModalOpen(false);
        setUploadFile(null);
        setUploadResetKey((k) => k + 1);
        await loadWorkspace();
        setBanner({
          type: 'success',
          message: `Dokumen "${res.data.title}" (Kategori: ${formatDocTypeLabel(
            res.data.doc_type,
            docTypes
          )}) berhasil diunggah ke folder Anda dan terekam di pelacakan admin.`,
        });
      } else {
        setBanner({ type: 'error', message: res?.error?.message || 'Gagal mengunggah file perangkat ajar.' });
      }
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleOpenFolderDoc = async (docItem) => {
    if (!docItem?.id) return;
    if (!AI_DOC_GENERATOR_ENABLED) {
      await handleDownloadDoc(docItem);
      return;
    }
    const res = await kurikulumApi.getDocument(docItem.id);
    if (res?.success && res.data) {
      selectDocumentForEdit(res.data);
    } else {
      setBanner({
        type: 'error',
        message: res?.error?.message || 'Gagal membuka detail dokumen perangkat pembelajaran.',
      });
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
    const firstSubj = subjects[0] || { code: '', name: '' };
    const code = subjectFilter || firstSchedule?.subject_code || firstSubj.code;
    const subjName =
      subjects.find((s) => s.code === code)?.name || firstSchedule?.subject_name || firstSubj.name;
    const grade = gradeFilter || firstSchedule?.grade_level || gradeLevels[0]?.code || '';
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
      title: buildSmartDocTitle({ docType, subjectName: subjName, gradeLevel: grade, docTypes }),
      status: 'DRAFT',
      is_shared_reference: true,
      exported_file_path: '',
      template_id: defaultTpl?.id || '',
    });
    setBanner(null);
    setViewMode('editor');
  };

  const selectDocumentForEdit = (doc) => {
    setEditingId(doc.id);
    setDocForm({
      doc_type: doc.doc_type || '',
      subject_code: doc.subject_code || '',
      subject_name: doc.subject_name || '',
      grade_level: doc.grade_level || '',
      class_targets: doc.class_targets || '',
      title:
        doc.title ||
        buildSmartDocTitle({
          docType: doc.doc_type,
          subjectName: doc.subject_name,
          gradeLevel: doc.grade_level,
          docTypes,
        }),
      status: doc.status || 'DRAFT',
      is_shared_reference: Boolean(doc.is_shared_reference),
      exported_file_path: doc.exported_file_path || '',
      template_id: doc.template_id || '',
    });
    setBanner(null);
    setViewMode('editor');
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

  return (
    <div className={viewMode === 'editor' ? 'w-full' : 'page'}>
      <Toast banner={banner} onClose={setBanner} />

      {/* Navigasi Kembali saat di Kelola Template (Editor dua panel punya header sendiri) */}
      {viewMode === 'templates' && (
        <Panel>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setViewMode('list')}
              startIcon={<ArrowLeft size={16} weight="duotone" aria-hidden="true" />}
            >
              Kembali ke Daftar Perangkat
            </Button>

            {AI_DOC_GENERATOR_ENABLED && quota && (
              <Badge tone="primary">
                <Sparkle size={14} weight="duotone" aria-hidden="true" />
                <span>
                  Kuota AI: {quota.monthly?.remaining_points ?? quota.remaining ?? 0}/
                  {quota.monthly?.limit_points ?? quota.limit ?? kurikulumMeta?.quota_defaults?.monthly_points ?? 0} poin bulan ini
                </span>
              </Badge>
            )}
          </div>
        </Panel>
      )}

      {/* MODE 1: DAFTAR & FOLDER PERANGKAT */}
      {viewMode === 'list' && (
        <>
          {canViewMonitoring && (
            <PrincipalApprovalPanel onApproved={loadWorkspace} onBanner={setBanner} />
          )}
          <PageHeader
            badge="Kurikulum & Administrasi Guru"
            category="kurikulum"
            metaBadges={
              AI_DOC_GENERATOR_ENABLED && quota
                ? [
                    {
                      label: `Kuota AI: ${quota.monthly?.remaining_points ?? quota.remaining ?? 0}/${quota.monthly?.limit_points ?? quota.limit ?? kurikulumMeta?.quota_defaults?.monthly_points ?? 0} poin bulan ini`,
                      tone: 'info',
                    },
                  ]
                : []
            }
            title="Perangkat Pembelajaran Guru"
            keyword="Perangkat Pembelajaran"
            subtitle={
              AI_DOC_GENERATOR_ENABLED
                ? 'Diskusikan rencana ajar bersama AI, isi otomatis mengikuti template resmi sekolah dan jadwal mengajar Anda, lalu ekspor ke DOCX atau HTML.'
                : 'Unduh template resmi sekolah, lengkapi di Word atau Excel, lalu unggah perangkat pembelajaran ke folder Anda agar tercatat otomatis di monitoring.'
            }
            actions={
              <>
                {canManageTemplates && (
                  <Button
                    variant="secondary"
                    onClick={() => {
                      refreshTemplates();
                      setViewMode('templates');
                    }}
                    startIcon={<Sliders size={16} weight="duotone" aria-hidden="true" />}
                  >
                    {AI_DOC_GENERATOR_ENABLED
                      ? 'Kelola Template, CP & Kuota AI'
                      : 'Kelola Template Sekolah'}
                  </Button>
                )}
                {!isReadOnlyRole && (
                  <>
                    <Button
                      variant={AI_DOC_GENERATOR_ENABLED ? 'secondary' : 'primary'}
                      onClick={() => openUploadModal()}
                      startIcon={<UploadSimple size={16} weight="duotone" aria-hidden="true" />}
                    >
                      Unggah Perangkat (DOCX/XLSX/PDF)
                    </Button>
                    {AI_DOC_GENERATOR_ENABLED && (
                      <Button
                        variant="primary"
                        onClick={startNewDocument}
                        startIcon={<Plus size={16} weight="duotone" aria-hidden="true" />}
                      >
                        Susun Perangkat Baru
                      </Button>
                    )}
                  </>
                )}
              </>
            }
          />

          {/* Panel Target Penugasan & Pengingat Guru */}
          {((myTasks?.reminders || []).some((r) => !r.read_at) || (myTasks?.assignments || []).length > 0) && (
            <Panel
              title="Target Penugasan Perangkat Ajar Anda"
              subtitle="Unggah PDF/DOCX atau terbitkan dokumen di editor untuk memperbarui progres."
              icon={<ListChecks size={20} weight="duotone" aria-hidden="true" />}
            >
              {(myTasks?.reminders || [])
                .filter((r) => !r.read_at)
                .slice(0, 3)
                .map((rem) => (
                  <div
                    key={rem.id}
                    className="alert alert-danger flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-3">
                      <BellRinging size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
                      <div className="space-y-1">
                        <div className="actions">
                          <Badge tone="danger">Pengingat Wakakur / Kepala Sekolah</Badge>
                          <span className="list-meta">
                            Dari {rem.sent_by_name || 'Admin'} ·{' '}
                            {(rem.missing_doc_types || []).length > 0
                              ? `Belum lengkap: ${rem.missing_doc_types.join(', ')}`
                              : 'Periksa kelengkapan'}
                          </span>
                        </div>
                        <p className="list-title">{rem.message}</p>
                      </div>
                    </div>
                    <div className="actions min-w-0 max-w-full">
                      {!isReadOnlyRole && (rem.missing_doc_types || [])[0] && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => openUploadModal(rem.missing_doc_types[0])}
                          startIcon={<UploadSimple size={14} weight="duotone" aria-hidden="true" />}
                        >
                          Unggah Sekarang
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleMarkReminderRead(rem.id)}
                      >
                        Tandai Dibaca
                      </Button>
                    </div>
                  </div>
                ))}

              {(myTasks?.assignments || []).length > 0 && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  {myTasks.assignments.map((item, idx) => {
                    const a = item.assignment;
                    const pct = Math.round(item.progress_percent || 0);
                    const tileTone = item.is_complete
                      ? 'success'
                      : item.has_overdue
                      ? 'danger'
                      : 'primary';
                    return (
                      <RevealBlock key={a.id} index={idx}>
                        <Tile tone={tileTone} className="space-y-2.5 h-full">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="list-title">{a.title}</p>
                              <p className="list-meta">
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
                            <Badge tone={tileTone}>
                              {item.completed_count}/{item.required_count} ({pct}%)
                            </Badge>
                          </div>

                          <progress
                            className={`progress ${item.is_complete ? 'progress-success' : ''}`}
                            max={100}
                            value={Math.min(100, pct)}
                          />

                          <div className="actions">
                            {Object.entries(item.cells || {}).map(([dt, cell]) => {
                              const done =
                                cell.status === 'SUBMITTED_ON_TIME' || cell.status === 'SUBMITTED_LATE';
                              const tplMatch = findMatchingTemplate(dt);
                              return done ? (
                                <Badge key={dt} tone="success">
                                  <CheckCircle size={14} weight="duotone" aria-hidden="true" />
                                  <span>{formatDocTypeLabel(dt, docTypes)}</span>
                                </Badge>
                              ) : (
                                <span key={dt} className="inline-flex flex-wrap items-center gap-1.5">
                                  {tplMatch && (
                                    <Button
                                      variant="secondary"
                                      size="sm"
                                      onClick={() => handleDownloadTemplate(tplMatch)}
                                      startIcon={<DownloadSimple size={14} weight="duotone" aria-hidden="true" />}
                                      title={`Unduh template ${tplMatch.name}`}
                                    >
                                      Template {formatDocTypeLabel(dt, docTypes)}
                                    </Button>
                                  )}
                                  <Button
                                    variant="tone"
                                    tone="primary"
                                    size="sm"
                                    disabled={isReadOnlyRole}
                                    onClick={() => openUploadModal(dt)}
                                    startIcon={<Plus size={14} weight="duotone" aria-hidden="true" />}
                                  >
                                    Unggah {formatDocTypeLabel(dt, docTypes)}
                                  </Button>
                                </span>
                              );
                            })}
                          </div>
                        </Tile>
                      </RevealBlock>
                    );
                  })}
                </div>
              )}
            </Panel>
          )}

          {/* Switcher Sub-Tampilan: Folder Per Guru vs Daftar Semua Dokumen */}
          <Panel>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="tabs">
                <button
                  type="button"
                  onClick={() => setListSubView('teacher_folders')}
                  className={`tab ${listSubView === 'teacher_folders' ? 'is-active' : ''}`}
                >
                  <Folders size={16} weight="duotone" aria-hidden="true" />
                  <span>
                    {canViewMonitoring
                      ? `Folder Perangkat Guru (${teacherFoldersData?.folders?.length ?? 0})`
                      : 'Folder Perangkat Saya'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setListSubView('all_docs')}
                  className={`tab ${listSubView === 'all_docs' ? 'is-active' : ''}`}
                >
                  <BookOpen size={16} weight="duotone" aria-hidden="true" />
                  <span>Semua Dokumen &amp; Mapel ({filteredDocuments.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setListSubView('school_templates')}
                  className={`tab ${listSubView === 'school_templates' ? 'is-active' : ''}`}
                >
                  <FileText size={16} weight="duotone" aria-hidden="true" />
                  <span>Template Resmi Sekolah ({publishedTemplates.length})</span>
                </button>
              </div>

              <div className="toolbar">
                {academicYears.length > 0 && (
                  <select
                    value={academicYear}
                    onChange={(e) => setAcademicYear(e.target.value)}
                    aria-label="Pilih Tahun Ajaran"
                    className="select"
                  >
                    {academicYears.map((yr) => (
                      <option key={yr} value={yr}>
                        TA {yr}
                        {yr === kurikulumMeta?.active_period?.academic_year ? ' (Aktif)' : ' (Riwayat)'}
                      </option>
                    ))}
                  </select>
                )}
                <select
                  value={semester}
                  onChange={(e) => setSemester(e.target.value)}
                  aria-label="Pilih Semester"
                  className="select"
                >
                  {semesters.map((sm) => (
                    <option key={sm.code} value={sm.code}>
                      {sm.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </Panel>

          {listSubView === 'teacher_folders' ? (
            <TeacherFoldersExplorer
              teacherFoldersData={teacherFoldersData}
              loading={loadingTeacherFolders}
              currentUser={currentUser}
              isReviewer={canViewMonitoring}
              isReadOnlyRole={isReadOnlyRole}
              kurikulumMeta={kurikulumMeta}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              categoryFilter={folderCategoryFilter}
              onCategoryFilterChange={setFolderCategoryFilter}
              onOpenUploadForCategory={(cat) => openUploadModal(cat)}
              onOpenDocument={handleOpenFolderDoc}
              onDeleteDocument={(docItem) => setDeleteTarget(docItem)}
              onRefresh={loadWorkspace}
              hideEditorAction={!AI_DOC_GENERATOR_ENABLED}
              onToggleDocStatus={handleToggleDocStatus}
            />
          ) : listSubView === 'school_templates' ? (
            <Panel
              title="Template Resmi Sekolah (Siap Unduh & Isi)"
              subtitle="Unduh berkas Word (.docx) atau Excel (.xlsx) resmi sekolah, lengkapi sesuai kebutuhan mengajar Anda, lalu unggah hasilnya ke folder perangkat."
              icon={<FileText size={20} weight="duotone" aria-hidden="true" />}
              badges={<Badge tone="primary">{filteredSchoolTemplates.length} template</Badge>}
            >
              <div className="toolbar">
                <input
                  type="text"
                  value={templateSearch}
                  onChange={(e) => setTemplateSearch(e.target.value)}
                  placeholder="Cari nama template atau mapel..."
                  aria-label="Cari template resmi sekolah"
                  className="input flex-1 min-w-52"
                />
                <select
                  value={templateDocFilter}
                  onChange={(e) => setTemplateDocFilter(e.target.value)}
                  aria-label="Filter kategori template"
                  className="select min-w-44"
                >
                  <option value="">Semua Jenis Dokumen</option>
                  {docTypes.map((dt) => (
                    <option key={dt.code} value={dt.code}>
                      {dt.label}
                    </option>
                  ))}
                </select>
              </div>

              {filteredSchoolTemplates.length === 0 ? (
                <div className="empty">
                  <p className="list-title m-0">Belum Ada Template Resmi yang Diterbitkan</p>
                  <p className="hint mt-1">
                    {canManageTemplates
                      ? 'Klik tombol "Kelola Template Sekolah" di atas untuk mengunggah dan menerbitkan format dokumen sekolah.'
                      : 'Admin/Wakakur belum menerbitkan template resmi untuk filter ini. Anda tetap dapat mengunggah berkas perangkat Anda langsung.'}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filteredSchoolTemplates.map((tpl) => {
                    const fmtLabel = String(
                      tpl.file_format ||
                        (String(tpl.source_file_name || '').toLowerCase().endsWith('.xlsx')
                          ? 'xlsx'
                          : 'docx')
                    ).toUpperCase();
                    const tplTone = DOC_TYPE_TONES[tpl.doc_type] || 'primary';
                    return (
                      <div
                        key={tpl.id}
                        className="p-4 rounded-xl bg-white border border-[var(--border)] flex flex-col justify-between gap-4"
                      >
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge tone={tplTone}>
                              {formatDocTypeLabel(tpl.doc_type, docTypes)}
                            </Badge>
                            <Badge tone="info">{fmtLabel}</Badge>
                            {tpl.is_default && <Badge tone="success">Utama</Badge>}
                            {tpl.subject_code && (
                              <Badge tone="warning">Khusus: {tpl.subject_code}</Badge>
                            )}
                          </div>
                          <div>
                            <h3 className="list-title m-0">{tpl.name}</h3>
                            <p className="list-meta m-0 mt-1">
                              {tpl.description || 'Format resmi sekolah yang dapat diunduh dan diedit langsung.'}
                            </p>
                            <p className="hint m-0 mt-1">
                              Berkas: {tpl.source_file_name || `Template.${fmtLabel.toLowerCase()}`} · v{tpl.version || 1}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => handleDownloadTemplate(tpl)}
                            startIcon={<DownloadSimple size={14} weight="duotone" aria-hidden="true" />}
                          >
                            Unduh Template
                          </Button>
                          {!isReadOnlyRole && (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => openUploadModal(tpl.doc_type, tpl.subject_code || '')}
                              startIcon={<UploadSimple size={14} weight="duotone" aria-hidden="true" />}
                            >
                              Unggah Hasil
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Panel>
          ) : (
            <>
              {/* Folder Mapel Ringkas */}
              {folders.length > 0 && (
                <Panel
                  title="Folder Mata Pelajaran & Tingkat Kelas"
                  icon={<FolderOpen size={20} weight="duotone" aria-hidden="true" />}
                  action={
                    (subjectFilter || gradeFilter) && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setSubjectFilter('');
                          setGradeFilter('');
                        }}
                      >
                        Tampilkan Semua Folder
                      </Button>
                    )
                  }
                >
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                    {folders.map((fld, idx) => {
                      const active =
                        subjectFilter === fld.subject_code && gradeFilter === fld.grade_level;
                      return (
                        <RevealBlock key={`${fld.subject_code}-${fld.grade_level}`} index={idx}>
                          <Tile
                            tone={active ? 'primary' : 'info'}
                            interactive
                            onClick={() => {
                              if (active) {
                                setSubjectFilter('');
                                setGradeFilter('');
                              } else {
                                setSubjectFilter(fld.subject_code);
                                setGradeFilter(fld.grade_level);
                              }
                            }}
                            className={`flex flex-col items-start gap-2 w-full h-full ${
                              active ? 'border-[var(--primary)]' : ''
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 w-full">
                              <Badge tone={active ? 'primary' : 'info'}>
                                Kelas {fld.grade_level}
                              </Badge>
                              {active && <Badge tone="primary">Aktif</Badge>}
                            </div>
                            <p className="list-title truncate w-full">
                              {fld.subject_name || fld.subject_code}
                            </p>
                            <p className="list-meta">
                              {fld.total_docs} dokumen · {fld.published_docs} diterbitkan
                            </p>
                          </Tile>
                        </RevealBlock>
                      );
                    })}
                  </div>
                </Panel>
              )}

              {/* Filter & Pencarian Dokumen */}
              <Panel>
                <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                  <div className="tabs shrink-0">
                    {[
                      { key: 'all', label: 'Semua' },
                      { key: 'mine', label: 'Dokumen Saya' },
                      { key: 'shared', label: 'Referensi Mapel' },
                    ].map((sc) => (
                      <button
                        key={sc.key}
                        type="button"
                        onClick={() => setScopeFilter(sc.key)}
                        className={`tab ${scopeFilter === sc.key ? 'is-active' : ''}`}
                      >
                        {sc.label}
                      </button>
                    ))}
                  </div>

                  <div className="toolbar flex-1 justify-end">
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Cari judul, topik, atau guru..."
                      aria-label="Cari dokumen perangkat"
                      className="input flex-1"
                    />
                    <select
                      value={subjectFilter}
                      onChange={(e) => setSubjectFilter(e.target.value)}
                      aria-label="Filter Mata Pelajaran"
                      className="select"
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
                      aria-label="Filter Tingkat Kelas"
                      className="select"
                    >
                      <option value="">Semua Tingkat</option>
                      {gradeLevels.map((gl) => (
                        <option key={gl.code} value={gl.code}>
                          Kelas {gl.code} ({gl.roman})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </Panel>

              {/* Grid Kartu Dokumen */}
              {loading ? (
                <LoadingSkeleton label="Memuat daftar perangkat pembelajaran..." />
              ) : filteredDocuments.length === 0 ? (
                <Panel>
                  <Tile tone="primary" className="text-center py-8 space-y-3">
                    <div className="flex justify-center">
                      <span className="tile__icon" aria-hidden="true">
                        <MagnifyingGlass size={24} weight="duotone" />
                      </span>
                    </div>
                    <p className="list-title">Belum Ada Perangkat Pembelajaran pada Filter Ini</p>
                    <p className="hint max-w-md mx-auto">
                      Gunakan tombol &ldquo;Susun Perangkat Baru&rdquo; atau &ldquo;Unggah File (PDF/DOCX)&rdquo; pada bagian atas halaman ini untuk mulai menambahkan perangkat ajar.
                    </p>
                    {!isReadOnlyRole && (
                      <div className="actions justify-center pt-1">
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={startNewDocument}
                          startIcon={<Plus size={14} weight="duotone" aria-hidden="true" />}
                        >
                          Susun Perangkat Baru
                        </Button>
                      </div>
                    )}
                  </Tile>
                </Panel>
              ) : (
                <Panel
                  title="Daftar Dokumen Perangkat Pembelajaran"
                  icon={<FileText size={20} weight="duotone" aria-hidden="true" />}
                  badges={<Badge tone="info">{filteredDocuments.length} dokumen</Badge>}
                >
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {filteredDocuments.map((doc, idx) => {
                      const hasUploadedFile = String(doc.exported_file_path || '').startsWith('kurikulum/');
                      const isOwner =
                        !currentUser?.id ||
                        !doc.teacher_sso_id ||
                        String(doc.teacher_sso_id) === String(currentUser.id) ||
                        canViewMonitoring;
                      const docTone = DOC_TYPE_TONES[doc.doc_type] || 'primary';
                      return (
                        <RevealBlock key={doc.id} index={idx}>
                          <Tile
                            tone={docTone}
                            className="flex flex-col justify-between gap-4 h-full"
                          >
                            <div className="space-y-3">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="actions">
                                  <Badge tone={docTone}>
                                    {formatDocTypeLabel(doc.doc_type, docTypes)} · Kelas {doc.grade_level}
                                  </Badge>
                                  {hasUploadedFile && <Badge tone="info">Lampiran File</Badge>}
                                </div>
                                <Badge tone={doc.status === 'PUBLISHED' ? 'success' : 'warning'}>
                                  {formatDocStatusLabel(doc.status, docStatuses)}
                                </Badge>
                              </div>

                              <div className="space-y-1">
                                <h3 className="list-title line-clamp-2">{doc.title}</h3>
                                <p className="list-meta">
                                  {doc.subject_name || doc.subject_code}
                                  {doc.class_targets ? ` · Target: ${doc.class_targets}` : ''}
                                </p>
                                <p className="hint">
                                  {doc.teacher_name || 'Guru Pengampu'} · Versi {doc.version || 1}
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2">
                              {AI_DOC_GENERATOR_ENABLED ? (
                                <Button
                                  variant="tone"
                                  tone={docTone}
                                  size="sm"
                                  onClick={() => selectDocumentForEdit(doc)}
                                  startIcon={<PencilSimple size={14} weight="duotone" aria-hidden="true" />}
                                >
                                  {isReadOnlyRole ? 'Lihat Detail' : 'Buka & Sunting'}
                                </Button>
                              ) : (
                                <Button
                                  variant="primary"
                                  size="sm"
                                  onClick={() => handleDownloadDoc(doc)}
                                  startIcon={<DownloadSimple size={14} weight="duotone" aria-hidden="true" />}
                                >
                                  Unduh Berkas
                                </Button>
                              )}

                              <div className="actions">
                                {AI_DOC_GENERATOR_ENABLED && (
                                  <Button
                                    variant="secondary"
                                    size="sm"
                                    onClick={() => handleDownloadDoc(doc)}
                                    startIcon={<DownloadSimple size={14} weight="duotone" aria-hidden="true" />}
                                    title={
                                      hasUploadedFile
                                        ? 'Unduh file terunggah'
                                        : ['KKTP', 'PROMES'].includes(String(doc.doc_type || '').toUpperCase())
                                        ? 'Unduh Excel (.xls) sesuai template sekolah'
                                        : 'Unduh DOCX sesuai template sekolah'
                                    }
                                  >
                                    Unduh
                                  </Button>
                                )}
                                {!AI_DOC_GENERATOR_ENABLED && !isReadOnlyRole && isOwner && (
                                  <Button
                                    variant="secondary"
                                    size="sm"
                                    onClick={() => handleToggleDocStatus(doc)}
                                  >
                                    {doc.status === 'PUBLISHED' ? 'Jadikan Draf' : 'Terbitkan'}
                                  </Button>
                                )}
                                {!isReadOnlyRole && isOwner && (
                                  <Button
                                    variant="danger"
                                    size="sm"
                                    onClick={() => setDeleteTarget(doc)}
                                    startIcon={<Trash size={14} weight="duotone" aria-hidden="true" />}
                                    title="Hapus dokumen"
                                  >
                                    Hapus
                                  </Button>
                                )}
                              </div>
                            </div>
                          </Tile>
                        </RevealBlock>
                      );
                    })}
                  </div>
                </Panel>
              )}
            </>
          )}
        </>
      )}

      {/* Modal Unggah Dokumen Perangkat Ajar (PDF / DOCX) */}
      <Modal
        isOpen={uploadModalOpen && !isReadOnlyRole}
        onClose={() => !uploadingDoc && setUploadModalOpen(false)}
        title="Unggah Dokumen Perangkat Ajar"
        subtitle="Unduh template resmi jika perlu, lalu unggah berkas perangkat (DOCX/XLSX/PDF) ke folder Anda."
        size="lg"
        footerActions={
          <>
            <Button
              variant="secondary"
              disabled={uploadingDoc}
              onClick={() => setUploadModalOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="upload-perangkat-form"
              variant="primary"
              loading={uploadingDoc}
              disabled={uploadingDoc || !uploadFile}
              startIcon={<UploadSimple size={16} weight="duotone" aria-hidden="true" />}
            >
              {uploadingDoc ? 'Mengunggah...' : 'Unggah & Simpan'}
            </Button>
          </>
        }
      >
        <form id="upload-perangkat-form" onSubmit={handleUploadSubmit} className="space-y-4">
          {(() => {
            const matchedTpl = findMatchingTemplate(uploadForm.doc_type, uploadForm.subject_code);
            if (!matchedTpl) return null;
            return (
              <div className="alert alert-info flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold m-0">Template resmi tersedia: {matchedTpl.name}</p>
                  <p className="text-xs m-0 opacity-90">
                    Unduh format ini terlebih dahulu jika Anda belum memilikinya, lalu unggah berkas yang sudah dilengkapi.
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => handleDownloadTemplate(matchedTpl)}
                  startIcon={<DownloadSimple size={14} weight="duotone" aria-hidden="true" />}
                >
                  Unduh Template
                </Button>
              </div>
            );
          })()}
          {(myTeacherFolder?.missing_doc_types || []).length > 0 && (
            <Tile tone="warning" className="space-y-2">
              <p className="list-title">Kategori Wajib yang Belum Ada di Folder Anda:</p>
              <div className="actions">
                {myTeacherFolder.missing_doc_types.map((dt) => {
                  const activeCat = uploadForm.doc_type === dt;
                  return (
                    <Button
                      key={dt}
                      variant={activeCat ? 'primary' : 'tone'}
                      tone="warning"
                      size="sm"
                      onClick={() =>
                        setUploadForm((p) => ({
                          ...p,
                          doc_type: dt,
                          title: buildSmartDocTitle({
                            docType: dt,
                            subjectName: p.subject_name || p.subject_code,
                            gradeLevel: p.grade_level,
                            docTypes,
                          }),
                        }))
                      }
                    >
                      {formatDocTypeLabel(dt, docTypes)}
                    </Button>
                  );
                })}
              </div>
            </Tile>
          )}

          <div className="form">
            <div className="field">
              <label className="label required">Kategori Perangkat Pembelajaran</label>
              <select
                required
                value={uploadForm.doc_type}
                onChange={(e) => {
                  const nextCat = e.target.value;
                  setUploadForm((p) => ({
                    ...p,
                    doc_type: nextCat,
                    title: buildSmartDocTitle({
                      docType: nextCat,
                      subjectName: p.subject_name || p.subject_code,
                      gradeLevel: p.grade_level,
                      docTypes,
                    }),
                  }));
                }}
                className="select"
              >
                {docTypes.map((dt) => (
                  <option key={dt.code} value={dt.code}>
                    {dt.label}
                  </option>
                ))}
              </select>
              <p className="hint">Kategori ini digunakan untuk melacak kelengkapan folder Anda.</p>
            </div>

            <div className="field">
              <label className="label">Tingkat Kelas</label>
              <select
                value={uploadForm.grade_level}
                onChange={(e) =>
                  setUploadForm((p) => ({ ...p, grade_level: e.target.value }))
                }
                className="select"
              >
                {gradeLevels.map((gl) => (
                  <option key={gl.code} value={gl.code}>
                    Kelas {gl.code} ({gl.roman})
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label className="label">Mata Pelajaran</label>
              <select
                value={uploadForm.subject_code}
                onChange={(e) => {
                  const code = e.target.value;
                  const sObj = subjects.find((s) => s.code === code);
                  setUploadForm((p) => ({
                    ...p,
                    subject_code: code,
                    subject_name:
                      sObj?.name || (code === 'UMUM' ? 'Umum / Lintas Mapel' : code),
                  }));
                }}
                className="select"
              >
                <option value="UMUM">Umum / Lintas Mapel (UMUM)</option>
                {subjects.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.name} ({s.code})
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label className="label">Rombel / Kelas Target (Opsional)</label>
              <input
                type="text"
                value={uploadForm.class_targets}
                onChange={(e) =>
                  setUploadForm((p) => ({ ...p, class_targets: e.target.value }))
                }
                placeholder="Contoh: 7A, 7B, 7C"
                className="input"
              />
            </div>

            <div className="field">
              <label className="label">Status Pengumpulan</label>
              <select
                value={uploadForm.status}
                onChange={(e) => setUploadForm((p) => ({ ...p, status: e.target.value }))}
                className="select"
              >
                <option value="PUBLISHED">Diterbitkan (Siap &amp; Tercatat Tuntas)</option>
                <option value="DRAFT">Draf (Masih Konsep)</option>
              </select>
            </div>

            <div className="field">
              <label className="label required">File Dokumen (Maks 15 MB)</label>
              <input
                key={uploadResetKey}
                type="file"
                required
                accept=".pdf,.docx,.doc,.xlsx,.pptx,.txt,.md"
                onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                className="input"
              />
            </div>

            <div className="field field-full">
              <label className="label required">Judul Dokumen</label>
              <input
                type="text"
                required
                placeholder="Contoh: Modul Ajar Matematika Kelas 7 Bab 1"
                value={uploadForm.title}
                onChange={(e) => setUploadForm((p) => ({ ...p, title: e.target.value }))}
                className="input"
              />
            </div>

            <div className="field field-full">
              <label className="label">Catatan Guru (Opsional)</label>
              <input
                type="text"
                value={uploadForm.notes}
                onChange={(e) => setUploadForm((p) => ({ ...p, notes: e.target.value }))}
                placeholder="Contoh: Modul Ajar Pertemuan 1-4"
                className="input"
              />
            </div>
          </div>
        </form>
      </Modal>

      {/* MODE 2: WORKSPACE DUA PANEL (DITAHAN SEMENTARA) */}
      {AI_DOC_GENERATOR_ENABLED && viewMode === 'editor' && (
        <PerangkatTwoPaneWorkspace
          editingId={editingId}
          currentUser={currentUser}
          teachingContext={teachingContext}
          subjects={subjects}
          classes={classes}
          academicYear={academicYear}
          semester={semester}
          quota={quota}
          docForm={docForm}
          onRefreshQuota={refreshQuota}
          onBack={() => {
            setViewMode('list');
            loadWorkspace();
          }}
        />
      )}

      {/* MODE 3: KELOLA TEMPLATE SEKOLAH & KUOTA AI (ADMIN / WAKAKUR) */}
      {viewMode === 'templates' && canManageTemplates && (
        <TemplateManagerPanel
          templates={templates}
          kurikulumMeta={kurikulumMeta}
          onTemplatesChanged={refreshTemplates}
          onBanner={setBanner}
          onBack={() => setViewMode('list')}
        />
      )}

      {/* Modal Salin Lintas Kelas */}
      <Modal
        isOpen={cloneModalOpen}
        onClose={() => setCloneModalOpen(false)}
        title="Salin Perangkat Ajar Lintas Kelas"
        size="sm"
        footerActions={
          <>
            <Button variant="secondary" onClick={() => setCloneModalOpen(false)}>
              Batal
            </Button>
            <Button
              type="submit"
              form="clone-perangkat-form"
              variant="primary"
              startIcon={<Copy size={16} weight="duotone" aria-hidden="true" />}
            >
              Buat Salinan
            </Button>
          </>
        }
      >
        <form id="clone-perangkat-form" onSubmit={handleExecuteClone} className="space-y-4">
          <div className="field">
            <label className="label required">Judul Salinan</label>
            <input
              type="text"
              required
              placeholder="Contoh: Modul Ajar Matematika Kelas 8 (Salinan)"
              value={cloneTitle}
              onChange={(e) => setCloneTitle(e.target.value)}
              className="input"
            />
          </div>
          <div className="field">
            <label className="label">Tingkat Target</label>
            <select
              value={cloneTargetGrade}
              onChange={(e) => setCloneTargetGrade(e.target.value)}
              className="select"
            >
              {gradeLevels.map((gl) => (
                <option key={gl.code} value={gl.code}>
                  Kelas {gl.code} ({gl.roman})
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label className="label">Kelas Paralel Target</label>
            <input
              type="text"
              value={cloneTargetClasses}
              onChange={(e) => setCloneTargetClasses(e.target.value)}
              placeholder="Contoh: 7C, 7D, 7E"
              className="input"
            />
          </div>
        </form>
      </Modal>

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
  const [isEditorMode, setIsEditorMode] = useState(false);

  return (
    <AppShell hideBackgroundDecor={isEditorMode}>
      <Suspense
        fallback={
          <div className="page">
            <LoadingSkeleton label="Memuat modul perangkat pembelajaran..." />
          </div>
        }
      >
        <PerangkatAjarContent onEditorModeChange={setIsEditorMode} />
      </Suspense>
    </AppShell>
  );
}
