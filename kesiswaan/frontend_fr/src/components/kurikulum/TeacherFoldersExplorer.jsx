'use client';

import React, { useMemo, useState } from 'react';
import {
  formatDocStatusLabel,
  formatDocTypeLabel,
  kurikulumApi,
} from '@/lib/kurikulumApi';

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

function getFolderKey(folder) {
  return String(folder?.teacher_sso_id || folder?.teacher_name || '');
}

function isSameTeacherFolder(folder, user) {
  if (!folder || !user) return false;
  const uid = String(user.id || '').trim().toLowerCase();
  const uname = String(user.username || '').trim().toLowerCase();
  const fid = String(folder.teacher_sso_id || '').trim().toLowerCase();
  if (fid && (fid === uid || fid === uname)) return true;
  const fullName = String(user.fullName || user.full_name || user.name || '')
    .trim()
    .toLowerCase();
  const fName = String(folder.teacher_name || '').trim().toLowerCase();
  return Boolean(fullName && fName && fullName === fName);
}

export default function TeacherFoldersExplorer({
  teacherFoldersData,
  loading = false,
  currentUser = null,
  isReviewer = false,
  isReadOnlyRole = false,
  kurikulumMeta = null,
  searchQuery = '',
  onSearchChange,
  categoryFilter = '',
  onCategoryFilterChange,
  onOpenUploadForCategory,
  onOpenDocument,
  onDeleteDocument,
  onRefresh,
  hideEditorAction = false,
  onToggleDocStatus,
}) {
  const [selectedFolderKey, setSelectedFolderKey] = useState('');
  const [insideCategoryFilter, setInsideCategoryFilter] = useState('');

  const docTypes = useMemo(() => kurikulumMeta?.doc_types || [], [kurikulumMeta]);
  const docStatuses = useMemo(() => kurikulumMeta?.doc_statuses || [], [kurikulumMeta]);

  const summary = teacherFoldersData?.summary || {
    total_teachers: 0,
    complete_teachers: 0,
    incomplete_teachers: 0,
    overall_percent: 0,
    total_documents: 0,
    required_doc_types: [],
  };
  const rawFolders = useMemo(
    () => (Array.isArray(teacherFoldersData?.folders) ? teacherFoldersData.folders : []),
    [teacherFoldersData]
  );
  const allFolders = useMemo(() => {
    if (isReviewer || !currentUser) return rawFolders;
    return rawFolders.filter((fld) => isSameTeacherFolder(fld, currentUser));
  }, [rawFolders, isReviewer, currentUser]);

  const filteredFolders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = allFolders.filter((fld) => {
      if (categoryFilter && !(fld.category_counts?.[categoryFilter] > 0)) return false;
      if (!q) return true;
      const hay = [
        fld.teacher_name,
        fld.nip,
        ...(fld.course_names || []),
        ...(fld.documents || []).map((d) => `${d.title} ${d.subject_name} ${d.doc_type}`),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });

    // Prioritaskan folder milik pengguna sendiri di posisi teratas agar mudah ditemukan guru
    return [...list].sort((a, b) => {
      const aMine = isSameTeacherFolder(a, currentUser) ? 0 : 1;
      const bMine = isSameTeacherFolder(b, currentUser) ? 0 : 1;
      if (aMine !== bMine) return aMine - bMine;
      return String(a.teacher_name || '').localeCompare(String(b.teacher_name || ''), 'id');
    });
  }, [allFolders, searchQuery, categoryFilter, currentUser]);

  const activeFolder = useMemo(() => {
    if (!selectedFolderKey) return null;
    return allFolders.find((f) => getFolderKey(f) === selectedFolderKey) || null;
  }, [allFolders, selectedFolderKey]);

  const activeFolderDocs = useMemo(() => {
    if (!activeFolder) return [];
    const docs = Array.isArray(activeFolder.documents) ? activeFolder.documents : [];
    const effCat = insideCategoryFilter || categoryFilter;
    if (!effCat) return docs;
    return docs.filter((d) => String(d.doc_type || '').toUpperCase() === effCat.toUpperCase());
  }, [activeFolder, insideCategoryFilter, categoryFilter]);

  const requiredTypes = summary.required_doc_types || [];

  if (activeFolder) {
    const isOwnFolder = isSameTeacherFolder(activeFolder, currentUser);
    const pct = Math.round(activeFolder.progress_percent || 0);
    const catEntries = Object.entries(activeFolder.category_counts || {}).filter(
      ([, cnt]) => cnt > 0
    );

    return (
      <div className="space-y-4">
        <section className="card space-y-4">
          <div className="card-head">
            <div className="actions min-w-0">
              <button
                type="button"
                onClick={() => {
                  setSelectedFolderKey('');
                  setInsideCategoryFilter('');
                }}
                className="btn btn-secondary btn-sm"
              >
                {isReviewer ? '← Semua Folder Guru' : '← Kembali ke Ringkasan Folder'}
              </button>
              <h2 className="card-title truncate">
                Folder {activeFolder.teacher_name}
              </h2>
              {isOwnFolder && (
                <span className="badge badge-primary">Folder Saya</span>
              )}
              <span className={`badge ${activeFolder.is_complete ? 'badge-success' : 'badge-warning'}`}>
                {activeFolder.is_complete
                  ? 'Lengkap'
                  : `Belum Lengkap (${activeFolder.completed_count}/${activeFolder.required_count})`}
              </span>
            </div>

            {!isReadOnlyRole && isOwnFolder && (
              <button
                type="button"
                onClick={() =>
                  onOpenUploadForCategory?.(activeFolder.missing_doc_types?.[0] || '')
                }
                className="btn btn-secondary btn-sm"
              >
                + Unggah ke Folder Saya
              </button>
            )}
          </div>

          <div className="actions">
            <span className="badge">{activeFolder.nip ? `NIP ${activeFolder.nip}` : 'NIP -'}</span>
            <span className="badge">Total Berkas: {activeFolder.total_docs}</span>
            <span className="badge badge-success">Diterbitkan: {activeFolder.published_docs}</span>
            <span className="badge badge-warning">Draf: {activeFolder.draft_docs}</span>
            {(activeFolder.course_names || []).length > 0 && (
              <span className="list-meta">Mapel: {activeFolder.course_names.join(', ')}</span>
            )}
          </div>

          {requiredTypes.length > 0 && (
            <div className="doc-box space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="list-title">
                  Pelacakan Kategori Perangkat Wajib ({pct}%)
                </span>
                <span className="list-meta">
                  {activeFolder.completed_count} dari {activeFolder.required_count} kategori terpenuhi
                </span>
              </div>
              <progress
                className={`progress ${activeFolder.is_complete ? 'progress-success' : ''}`}
                value={Math.min(100, pct)}
                max={100}
              />
              <div className="actions">
                {requiredTypes.map((dt) => {
                  const ok = (activeFolder.completed_doc_types || []).includes(dt);
                  const count = activeFolder.category_counts?.[dt] || 0;
                  const label = formatDocTypeLabel(dt, docTypes);
                  if (ok) {
                    return (
                      <button
                        key={dt}
                        type="button"
                        onClick={() =>
                          setInsideCategoryFilter((prev) => (prev === dt ? '' : dt))
                        }
                        className={`tab ${insideCategoryFilter === dt ? 'is-active' : ''}`}
                      >
                        ✓ {label} ({count})
                      </button>
                    );
                  }
                  return !isReadOnlyRole && isOwnFolder ? (
                    <button
                      key={dt}
                      type="button"
                      onClick={() => onOpenUploadForCategory?.(dt)}
                      className="btn btn-secondary btn-sm"
                    >
                      + Lengkapi {label}
                    </button>
                  ) : (
                    <span key={dt} className="badge badge-danger">
                      ✕ Belum ada {label}
                    </span>
                  );
                })}
              </div>
            </div>
          )}

          <div className="tabs">
            <button
              type="button"
              onClick={() => setInsideCategoryFilter('')}
              className={`tab ${!insideCategoryFilter ? 'is-active' : ''}`}
            >
              Semua Kategori ({activeFolder.total_docs})
            </button>
            {catEntries.map(([catCode, count]) => (
              <button
                key={catCode}
                type="button"
                onClick={() =>
                  setInsideCategoryFilter((prev) => (prev === catCode ? '' : catCode))
                }
                className={`tab ${insideCategoryFilter === catCode ? 'is-active' : ''}`}
              >
                {formatDocTypeLabel(catCode, docTypes)} ({count})
              </button>
            ))}
          </div>
        </section>

        {activeFolderDocs.length === 0 ? (
          <div className="empty">
            <p className="list-title">
              Folder ini belum memiliki dokumen pada kategori terpilih
            </p>
            <p className="hint mt-1">
              {isOwnFolder && !isReadOnlyRole
                ? 'Klik "+ Unggah ke Folder Saya" atau pilih kategori wajib yang belum lengkap untuk mulai mengunggah.'
                : 'Belum ada perangkat pembelajaran yang diunggah pada kategori ini.'}
            </p>
          </div>
        ) : (
          <section className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Kategori</th>
                  <th>Judul Dokumen</th>
                  <th>Mapel / Kelas</th>
                  <th>Status</th>
                  <th>Diperbarui</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {activeFolderDocs.map((doc) => {
                  const canDelete = !isReadOnlyRole && (isOwnFolder || isReviewer);
                  return (
                    <tr key={doc.id} className="is-hover">
                      <td>
                        <span className="badge badge-primary">
                          {formatDocTypeLabel(doc.doc_type, docTypes)}
                        </span>
                      </td>
                      <td>
                        <p className="list-title">{doc.title}</p>
                        <p className="list-meta">
                          {doc.is_uploaded ? 'File Unggahan' : 'Disusun di Editor'} · Versi{' '}
                          {doc.version || 1}
                        </p>
                      </td>
                      <td>
                        {doc.subject_name || doc.subject_code || '-'}
                        {doc.grade_level ? ` · Kelas ${doc.grade_level}` : ''}
                        {doc.class_targets ? ` (${doc.class_targets})` : ''}
                      </td>
                      <td>
                        <span className={`badge ${doc.status === 'PUBLISHED' ? 'badge-success' : 'badge-warning'}`}>
                          {formatDocStatusLabel(doc.status, docStatuses)}
                        </span>
                      </td>
                      <td>
                        <span className="list-meta">{formatShortDate(doc.updated_at)}</span>
                      </td>
                      <td>
                        <div className="actions">
                          {!hideEditorAction && (
                            <button
                              type="button"
                              onClick={() => onOpenDocument?.(doc)}
                              className="btn btn-secondary btn-sm"
                            >
                              {isReadOnlyRole || !isOwnFolder ? 'Buka' : 'Sunting'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              doc.is_uploaded
                                ? kurikulumApi.downloadUploadedFile(doc.id, doc.title)
                                : kurikulumApi.downloadExport(doc.id, 'docx', doc.title)
                            }
                            className={`btn btn-sm ${hideEditorAction ? 'btn-primary' : 'btn-ghost'}`}
                          >
                            Unduh
                          </button>
                          {hideEditorAction && canDelete && onToggleDocStatus && (
                            <button
                              type="button"
                              onClick={() => onToggleDocStatus(doc)}
                              className="btn btn-secondary btn-sm"
                            >
                              {doc.status === 'PUBLISHED' ? 'Jadikan Draf' : 'Terbitkan'}
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => onDeleteDocument?.(doc)}
                              className="btn btn-danger btn-sm"
                            >
                              Hapus
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <section className="card space-y-4">
        <div className="card-head">
          <div>
            <h2 className="card-title">
              {isReviewer
                ? 'Arsip Folder Perangkat Pembelajaran Guru'
                : 'Folder Perangkat Pembelajaran Saya'}
            </h2>
            <p className="card-subtitle">
              {isReviewer
                ? 'Telusuri berkas perangkat pembelajaran per guru berdasarkan kategori atau pencarian.'
                : summary.assignment_title
                ? `Mengacu pada penugasan aktif: ${summary.assignment_title} — ${requiredTypes.map((dt) => formatDocTypeLabel(dt, docTypes)).join(', ')}`
                : `Kategori acuan kelengkapan: ${requiredTypes.map((dt) => formatDocTypeLabel(dt, docTypes)).join(', ')}`}
            </p>
          </div>
          <button type="button" onClick={onRefresh} className="btn btn-secondary btn-sm">
            Segarkan Folder
          </button>
        </div>

        {isReviewer && (
          <div className="toolbar">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange?.(e.target.value)}
              placeholder="Cari nama guru, NIP, mapel, atau judul..."
              className="input min-w-52 flex-1"
              aria-label="Cari folder guru"
            />
            <select
              value={categoryFilter}
              onChange={(e) => onCategoryFilterChange?.(e.target.value)}
              className="select min-w-44"
              aria-label="Filter kategori perangkat"
            >
              <option value="">Semua Kategori Perangkat</option>
              {docTypes.map((dt) => (
                <option key={dt.code} value={dt.code}>
                  Punya {dt.label}
                </option>
              ))}
            </select>
          </div>
        )}
      </section>

      {loading ? (
        <div className="empty">Memuat folder perangkat pembelajaran setiap guru...</div>
      ) : filteredFolders.length === 0 ? (
        <div className="empty">
          <p className="list-title">Tidak ada folder guru yang sesuai dengan filter ini</p>
          <p className="hint mt-1">
            Coba ubah filter status kelengkapan, kategori perangkat, atau kata kunci pencarian.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredFolders.map((fld) => {
            const key = getFolderKey(fld);
            const isMine = isSameTeacherFolder(fld, currentUser);
            const pct = Math.round(fld.progress_percent || 0);
            const catList = Object.entries(fld.category_counts || {}).filter(([, c]) => c > 0);
            return (
              <div
                key={key}
                className="card card-interactive flex flex-col justify-between gap-3"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-3 min-w-0">
                      <span className="service-icon" aria-hidden="true">
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth="1.9"
                            d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z"
                          />
                        </svg>
                      </span>
                      <div className="min-w-0">
                        <div className="actions">
                          <h3 className="list-title truncate">{fld.teacher_name}</h3>
                          {isMine && <span className="badge badge-primary">Folder Saya</span>}
                        </div>
                        <p className="list-meta truncate">
                          {fld.nip ? `NIP ${fld.nip}` : 'Pendidik'} · {fld.total_docs} berkas
                        </p>
                      </div>
                    </div>

                    <span className={`badge shrink-0 ${fld.is_complete ? 'badge-success' : 'badge-warning'}`}>
                      {fld.is_complete ? 'Lengkap ✓' : `${fld.completed_count}/${fld.required_count}`}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between">
                      <span className="list-meta">Kelengkapan Wajib</span>
                      <span className="list-title">{pct}%</span>
                    </div>
                    <progress
                      className={`progress ${fld.is_complete ? 'progress-success' : ''}`}
                      value={Math.min(100, pct)}
                      max={100}
                    />
                  </div>

                  {catList.length > 0 ? (
                    <div className="actions">
                      {catList.map(([code, count]) => (
                        <span key={code} className="badge">
                          {formatDocTypeLabel(code, docTypes)} ({count})
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="hint">Belum ada perangkat diunggah pada periode ini.</p>
                  )}

                  {!fld.is_complete && (fld.missing_doc_types || []).length > 0 && (
                    <p className="error">
                      Kurang:{' '}
                      {fld.missing_doc_types
                        .map((dt) => formatDocTypeLabel(dt, docTypes))
                        .join(', ')}
                    </p>
                  )}
                </div>

                <div className="actions justify-between">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFolderKey(key);
                      setInsideCategoryFilter('');
                    }}
                    className="btn btn-secondary btn-sm"
                  >
                    Buka Folder
                  </button>
                  {!isReadOnlyRole && isMine && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenUploadForCategory?.(fld.missing_doc_types?.[0] || '')
                      }
                      className="btn btn-ghost btn-sm"
                    >
                      + Unggah
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
