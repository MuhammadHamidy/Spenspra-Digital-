'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  CaretRight,
  FileText,
  FolderOpen,
} from '@phosphor-icons/react';
import { useAuth } from '@/lib/features/auth/presentation/useAuth';
import { DOC_TYPES, kurikulumApi } from '@/lib/rapor/kurikulumApi';
import {
  Badge,
  Button,
  Panel,
  Tile,
  getCategoryTone,
} from '@/components/ui';

const STEP_BADGE_TONES = ['primary', 'info', 'success', 'warning'];

const DOC_TONE_THEMES = {
  RPP: 'primary',
  MODUL_AJAR: 'info',
  RPE: 'success',
  CP: 'primary',
  TP: 'info',
  ATP: 'warning',
  PROTA: 'success',
  PROMES: 'primary',
  LKPD: 'danger',
};

function getInitials(name) {
  const parts = String(name || 'G').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'G';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
}

function formatShortDate(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function TeacherFolderCard({
  folder,
  tone,
  selected,
  activeCategoryCode,
  activeCategoryLabel,
  onClick,
}) {
  const shownCount = activeCategoryCode
    ? Number(folder?.category_counts?.[activeCategoryCode] || 0)
    : Number(folder?.total_docs || 0);
  const subjects = Array.isArray(folder?.course_names) ? folder.course_names.filter(Boolean) : [];
  const initials = getInitials(folder?.teacher_name);

  return (
    <Tile
      tone={tone}
      onClick={onClick}
      aria-pressed={selected}
      className="w-full flex flex-col justify-between gap-3"
    >
      <div className="flex items-start justify-between gap-2 w-full">
        <div className="min-w-0 space-y-1">
          <h3 className="card-title line-clamp-2">{folder.teacher_name}</h3>
          {subjects.length > 0 && (
            <p className="card-subtitle truncate">
              {subjects.slice(0, 2).join(' · ')}
            </p>
          )}
          <div>
            <Badge tone="primary">
              Kategori: {activeCategoryLabel || 'Semua Kategori'}
            </Badge>
          </div>
        </div>

        {selected ? (
          <Badge tone="primary" className="shrink-0">Dibuka</Badge>
        ) : (
          <span className="tile__icon shrink-0" aria-hidden="true">
            <FolderOpen size={20} weight="duotone" />
          </span>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 w-full pt-1">
        <div className="flex items-center gap-2 min-w-0">
          <Badge tone={tone} className="shrink-0">{initials}</Badge>
          <Badge tone="data" className="shrink-0">{shownCount} file</Badge>
        </div>
        <span className="list-title inline-flex items-center gap-1 shrink-0">
          <span>{selected ? 'Tutup folder' : 'Buka folder'}</span>
          {!selected && <CaretRight size={14} weight="bold" aria-hidden="true" />}
        </span>
      </div>
    </Tile>
  );
}

function DocumentShelfCard({
  doc,
  teacherName,
  categoryLabel,
  docTone,
  teacherTone,
  busy,
  onPreview,
  onDownload,
}) {
  const initials = getInitials(teacherName);

  return (
    <Tile as="article" tone={docTone} className="flex flex-col justify-between gap-4">
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <Badge tone={docTone}>{categoryLabel}</Badge>
          <span className="list-meta">{formatShortDate(doc.updated_at)}</span>
        </div>

        <div className="space-y-1">
          <h3 className="card-title line-clamp-2">{doc.title}</h3>
          <p className="card-subtitle truncate">
            {doc.subject_name || doc.subject_code || 'Umum'}
            {doc.grade_level ? ` · Kelas ${doc.grade_level}` : ''}
          </p>
        </div>
      </div>

      <div className="kv-panel flex-row items-center justify-between gap-2 p-3">
        <div className="flex items-center gap-2 min-w-0">
          <Badge tone={teacherTone} className="shrink-0">{initials}</Badge>
          <span className="list-title truncate">{teacherName}</span>
        </div>

        <div className="actions shrink-0">
          {!doc.is_uploaded && (
            <Button
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={onPreview}
            >
              Pratinjau
            </Button>
          )}
          <Button
            variant="tone"
            tone={docTone}
            size="sm"
            disabled={busy}
            onClick={onDownload}
          >
            {busy ? 'Memuat...' : 'Unduh'}
          </Button>
        </div>
      </div>
    </Tile>
  );
}

function PublicPerangkatContent() {
  const { user } = useAuth();

  const [meta, setMeta] = useState(null);
  const [metaLoaded, setMetaLoaded] = useState(false);
  const [academicYear, setAcademicYear] = useState('');
  const [semester, setSemester] = useState('');
  const [foldersData, setFoldersData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [categoryFilter, setCategoryFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTeacherKey, setSelectedTeacherKey] = useState('');
  const [busyDocId, setBusyDocId] = useState('');

  useEffect(() => {
    kurikulumApi
      .getPublicMeta()
      .then((res) => {
        if (res?.success && res.data) {
          setMeta(res.data);
          if (res.data.active_period?.academic_year) {
            setAcademicYear(res.data.active_period.academic_year);
          }
          if (res.data.active_period?.semester) {
            setSemester(res.data.active_period.semester);
          }
        } else if (res?.error?.message) {
          setErrorMsg(res.error.message);
        }
      })
      .catch(() => {
        setErrorMsg('Direktori folder perangkat pembelajaran belum dapat dijangkau.');
      })
      .finally(() => {
        setMetaLoaded(true);
      });
  }, []);

  const loadFolders = useCallback(async () => {
    if (!metaLoaded) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await kurikulumApi.getPublicTeacherFolders({
        academicYear,
        semester,
      });
      if (res?.success && res.data) {
        setFoldersData(res.data);
      } else {
        setErrorMsg(res?.error?.message || 'Gagal memuat folder perangkat pembelajaran.');
      }
    } finally {
      setLoading(false);
    }
  }, [metaLoaded, academicYear, semester]);

  useEffect(() => {
    loadFolders();
  }, [loadFolders]);

  const docTypes = useMemo(() => (meta?.doc_types?.length ? meta.doc_types : DOC_TYPES), [meta]);
  const docLabelMap = useMemo(
    () => Object.fromEntries(docTypes.map((d) => [d.code, d.label])),
    [docTypes]
  );
  const activeCategoryLabel = useMemo(
    () => (categoryFilter ? docLabelMap[categoryFilter] || categoryFilter : 'Semua Kategori'),
    [categoryFilter, docLabelMap]
  );
  const semesters = useMemo(() => meta?.semesters || [], [meta]);
  const academicYears = useMemo(() => {
    const list = Array.isArray(meta?.academic_years) ? meta.academic_years : [];
    return academicYear && !list.includes(academicYear) ? [academicYear, ...list] : list;
  }, [meta, academicYear]);

  const allFolders = useMemo(
    () => (Array.isArray(foldersData?.folders) ? foldersData.folders : []),
    [foldersData]
  );

  const filteredFolders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allFolders.filter((fld) => {
      if (!q) return true;
      const hay = [
        fld.teacher_name,
        ...(fld.course_names || []),
        ...(fld.documents || []).map((d) => `${d.title} ${d.subject_name} ${d.doc_type}`),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [allFolders, searchQuery]);

  const activeFolder = useMemo(() => {
    if (!selectedTeacherKey) return null;
    return (
      allFolders.find(
        (f) => String(f.teacher_sso_id || f.teacher_name) === selectedTeacherKey
      ) || null
    );
  }, [allFolders, selectedTeacherKey]);

  // Documents shown in bottom section: either from selected folder or flattened across filteredFolders
  const visibleDocuments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    if (activeFolder) {
      const docs = Array.isArray(activeFolder.documents) ? activeFolder.documents : [];
      const idx = allFolders.findIndex(
        (f) => String(f.teacher_sso_id || f.teacher_name) === selectedTeacherKey
      );
      const teacherTone = STEP_BADGE_TONES[(idx >= 0 ? idx : 0) % STEP_BADGE_TONES.length];
      return docs
        .filter((d) => !categoryFilter || String(d.doc_type || '').toUpperCase() === categoryFilter.toUpperCase())
        .map((d) => ({
          doc: d,
          teacherName: activeFolder.teacher_name,
          teacherTone,
        }));
    }

    const combined = [];
    filteredFolders.forEach((fld, idx) => {
      const teacherTone = STEP_BADGE_TONES[idx % STEP_BADGE_TONES.length];
      const docs = Array.isArray(fld.documents) ? fld.documents : [];
      docs.forEach((d) => {
        if (categoryFilter && String(d.doc_type || '').toUpperCase() !== categoryFilter.toUpperCase()) return;
        if (q) {
          const hay = `${fld.teacher_name} ${d.title} ${d.subject_name || ''} ${d.doc_type || ''}`.toLowerCase();
          if (!hay.includes(q)) return;
        }
        combined.push({
          doc: d,
          teacherName: fld.teacher_name,
          teacherTone,
        });
      });
    });

    return combined.sort((a, b) => {
      const ta = new Date(a.doc?.updated_at || 0).getTime() || 0;
      const tb = new Date(b.doc?.updated_at || 0).getTime() || 0;
      return tb - ta;
    });
  }, [
    activeFolder,
    allFolders,
    selectedTeacherKey,
    filteredFolders,
    categoryFilter,
    searchQuery,
  ]);

  const handlePreviewOrDownload = async (doc, mode) => {
    if (!doc?.id || busyDocId) return;
    setBusyDocId(doc.id);
    setErrorMsg('');
    try {
      if (doc.is_uploaded) {
        await kurikulumApi.downloadPublicUploadedFile(doc.id, doc.title);
      } else {
        await kurikulumApi.downloadPublicExport(doc.id, mode, doc.title);
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Gagal membuka berkas perangkat pembelajaran.');
    } finally {
      setBusyDocId('');
    }
  };

  return (
    <div className={!user ? 'min-h-screen flex flex-col' : 'space-y-6'}>
      {!user && (
        <header className="shell-header">
          <div className="shell-header-inner">
            <Link href="/" className="flex items-center gap-3 min-w-0 shrink-0">
              <img
                src="/image/new_logo_prambon.png"
                alt="Logo Sekolah"
                className="shell-brand-logo shrink-0"
              />
              <div className="min-w-0">
                <p className="list-title truncate">
                  {meta?.school_profile?.name || 'SMP NEGERI 1 PRAMBON'}
                </p>
                <p className="list-meta truncate">
                  Folder Perangkat Pembelajaran Guru
                </p>
              </div>
            </Link>

            <Button
              variant="secondary"
              size="sm"
              href="/"
              startIcon={<ArrowLeft size={14} weight="bold" aria-hidden="true" />}
              className="shrink-0"
            >
              Beranda
            </Button>
          </div>
        </header>
      )}

      <div className="page space-y-6">
        {/* Pencarian & Periode Kompak */}
        <Panel>
          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari folder guru, mata pelajaran, atau judul perangkat..."
              className="input min-w-52 flex-1"
            />
            {docTypes.length > 0 && (
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="input w-auto"
              >
                <option value="">Semua Kategori</option>
                {docTypes.map((dt) => (
                  <option key={dt.code} value={dt.code}>
                    {dt.label}
                  </option>
                ))}
              </select>
            )}
            {academicYears.length > 0 && (
              <select
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                className="input w-auto"
              >
                {academicYears.map((yr) => (
                  <option key={yr} value={yr}>
                    TA {yr}{yr === meta?.active_period?.academic_year ? ' (Aktif)' : ' (Riwayat)'}
                  </option>
                ))}
              </select>
            )}
            {semesters.length > 0 && (
              <select
                value={semester}
                onChange={(e) => setSemester(e.target.value)}
                className="input w-auto"
              >
                {semesters.map((sm) => (
                  <option key={sm.code} value={sm.code}>
                    {sm.label}
                  </option>
                ))}
              </select>
            )}
          </div>
        </Panel>

        {errorMsg && (
          <div className="alert alert-danger">
            <span>{errorMsg}</span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setErrorMsg('')}
              className="shrink-0"
            >
              Tutup
            </Button>
          </div>
        )}

        {/* Section 1: Rak Folder Guru */}
        <Panel
          aria-label="Folder Guru"
          title="Folder Guru"
          icon={<FolderOpen size={20} weight="duotone" />}
          badges={<Badge category="kurikulum">{filteredFolders.length}</Badge>}
        >
          {loading ? (
            <div className="empty">Memuat folder guru...</div>
          ) : filteredFolders.length === 0 ? (
            <div className="empty space-y-1">
              <p className="list-title">
                {!searchQuery.trim() && !categoryFilter
                  ? 'Belum ada perangkat pembelajaran'
                  : 'Folder guru tidak ditemukan'}
              </p>
              <p className="list-meta">
                {!searchQuery.trim() && !categoryFilter
                  ? 'Folder perangkat guru belum tersedia pada periode ini.'
                  : 'Coba ubah kata kunci pencarian atau pilih periode lainnya.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {filteredFolders.map((fld, idx) => {
                const key = String(fld.teacher_sso_id || fld.teacher_name);
                const teacherTone = STEP_BADGE_TONES[idx % STEP_BADGE_TONES.length];
                const isSelected = selectedTeacherKey === key;
                return (
                  <TeacherFolderCard
                    key={key}
                    folder={fld}
                    tone={teacherTone}
                    selected={isSelected}
                    activeCategoryCode={categoryFilter}
                    activeCategoryLabel={activeCategoryLabel}
                    onClick={() => {
                      setSelectedTeacherKey((prev) => (prev === key ? '' : key));
                    }}
                  />
                );
              })}
            </div>
          )}
        </Panel>

        {/* Section 2: Daftar Dokumen Perangkat */}
        <Panel
          aria-label="Dokumen Perangkat"
          title={`${activeFolder ? `Folder: ${activeFolder.teacher_name}` : 'Dokumen Perangkat'}${categoryFilter ? ` · ${activeCategoryLabel}` : ''}`}
          icon={<FileText size={20} weight="duotone" />}
          badges={<Badge category="akademik">{visibleDocuments.length}</Badge>}
          action={
            activeFolder ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setSelectedTeacherKey('');
                }}
                startIcon={<ArrowLeft size={14} weight="bold" aria-hidden="true" />}
              >
                Semua Folder Guru
              </Button>
            ) : null
          }
        >
          {activeFolder && (
            <div className="space-y-2">
              <p className="label">Sub-folder Kategori Perangkat</p>
              <div className="tabs">
                <button
                  type="button"
                  onClick={() => setCategoryFilter('')}
                  className={`tab ${!categoryFilter ? 'is-active' : ''}`}
                >
                  <span>Semua Kategori</span>
                  <Badge category="data">{Number(activeFolder.total_docs || 0)}</Badge>
                </button>
                {docTypes.map((dt) => {
                  const cnt = Number(activeFolder?.category_counts?.[dt.code] || 0);
                  const isActive = categoryFilter === dt.code;
                  return (
                    <button
                      key={dt.code}
                      type="button"
                      onClick={() => setCategoryFilter((prev) => (prev === dt.code ? '' : dt.code))}
                      className={`tab ${isActive ? 'is-active' : ''}`}
                    >
                      <span>{dt.label}</span>
                      <Badge category="data">{cnt}</Badge>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {loading ? (
            <div className="empty">Memuat dokumen perangkat pembelajaran...</div>
          ) : visibleDocuments.length === 0 ? (
            <div className="empty space-y-1.5">
              <p className="list-title">Belum ada perangkat</p>
              <p className="list-meta">
                {activeFolder && categoryFilter
                  ? `Folder ${activeFolder.teacher_name} pada kategori ${activeCategoryLabel} saat ini memiliki 0 file perangkat pembelajaran.`
                  : activeFolder
                    ? `Folder ${activeFolder.teacher_name} saat ini memiliki 0 file perangkat pembelajaran.`
                    : categoryFilter
                      ? `Belum ada perangkat pembelajaran kategori ${activeCategoryLabel} yang dibagikan pada periode ini (0 file).`
                      : searchQuery.trim()
                        ? 'Tidak ada perangkat pembelajaran yang cocok dengan pencarian yang dipilih.'
                        : 'Saat ini belum ada perangkat pembelajaran yang dibagikan pada periode ini (0 file).'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {visibleDocuments.map(({ doc, teacherName, teacherTone }) => {
                const code = String(doc.doc_type || '').toUpperCase();
                const categoryLabel = docLabelMap[code] || code || 'Dokumen';
                const docTone = DOC_TONE_THEMES[code] || getCategoryTone('kurikulum');
                return (
                  <DocumentShelfCard
                    key={doc.id}
                    doc={doc}
                    teacherName={teacherName}
                    categoryLabel={categoryLabel}
                    docTone={docTone}
                    teacherTone={teacherTone}
                    busy={busyDocId === doc.id}
                    onPreview={() => handlePreviewOrDownload(doc, 'html')}
                    onDownload={() => handlePreviewOrDownload(doc, 'docx')}
                  />
                );
              })}
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}

export default function PublicPerangkatPage() {
  return (
    <Suspense
      fallback={
        <div className="page">
          <div className="empty">Memuat folder perangkat pembelajaran...</div>
        </div>
      }
    >
      <PublicPerangkatContent />
    </Suspense>
  );
}
