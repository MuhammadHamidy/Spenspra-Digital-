'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowClockwise,
  CheckCircle,
  DownloadSimple,
  MagnifyingGlass,
  NotePencil,
  Plus,
  Trash,
  Users,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import AppShell, { useKesiswaanAuth } from '@/components/AppShell';
import ConfirmModal from '@/components/ConfirmModal';
import { Badge, Button, PageHeader, Panel, StatCard } from '@/components/ui';
import {
  ATTITUDE_ASPECTS,
  ATTITUDE_PREDICATES,
  ATTITUDE_TIME_PRESETS,
  ATTITUDE_TRAITS_BY_ASPECT,
  kesiswaanApi,
} from '@/lib/kesiswaanApi';
import { isStudentRole } from '@/lib/tokenStorage';

function getTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getPredicateMeta(predicate) {
  const key = String(predicate || '').toUpperCase();
  if (key === 'SANGAT_BAIK') {
    return { code: 'SANGAT_BAIK', label: 'Perilaku Sangat Baik', tone: 'success' };
  }
  if (key === 'PERLU_BIMBINGAN' || key === 'TIDAK_BAIK') {
    return { code: 'PERLU_BIMBINGAN', label: 'Perilaku Tidak Baik', tone: 'danger' };
  }
  if (key === 'BAIK') {
    return { code: 'BAIK', label: 'Baik', tone: 'primary' };
  }
  return { code: key || 'SANGAT_BAIK', label: key || 'Perilaku Sangat Baik', tone: 'primary' };
}

function getAspectLabel(aspect) {
  const key = String(aspect || '').toUpperCase();
  return ATTITUDE_ASPECTS.find((a) => a.code === key)?.label || 'Sikap Sosial';
}

function canManageDisciplineRole(role) {
  const r = String(role || '').toUpperCase();
  return [
    'GURU_BK',
    'BK',
    'KONSELOR',
    'GURU_TATIB',
    'TATIB',
    'TIM_TATIB',
    'TIM_KETERTIBAN',
    'KETERTIBAN',
    'GURU_KETERTIBAN',
    'KESISWAAN',
    'WAKA_KESISWAAN',
    'ADMIN',
    'SUPER_ADMIN',
  ].includes(r);
}

function buildEmptyForm(defaultPeriod) {
  return {
    journal_date: getTodayIso(),
    lesson_time: 'JP 1',
    lesson_journal_id: '',
    academic_year: defaultPeriod?.academicYear || defaultPeriod?.year || '',
    semester: defaultPeriod?.semester || 'GANJIL',
    student_sso_id: '',
    student_nisn: '',
    student_name: '',
    class_name: '',
    subject_code: '',
    subject_name: 'Umum / Pembiasaan',
    aspect: 'SOSIAL',
    attitude_trait: 'Disiplin',
    predicate: 'SANGAT_BAIK',
    behavior_note: '',
    follow_up: '',
  };
}

function AttitudeJournalContent() {
  const { user, role, period, loading: authLoading } = useKesiswaanAuth();
  const isSiswa = isStudentRole(role);
  const canOverride = canManageDisciplineRole(role);

  const [mounted, setMounted] = useState(false);
  const [entries, setEntries] = useState([]);
  const [summary, setSummary] = useState({
    total: 0,
    sangat_baik: 0,
    baik: 0,
    perlu_bimbingan: 0,
    spiritual: 0,
    sosial: 0,
  });
  const [loading, setLoading] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [notice, setNotice] = useState(null);

  const [students, setStudents] = useState([]);
  const [courses, setCourses] = useState([]);
  const [classes, setClasses] = useState([]);

  // Filters
  const [classFilter, setClassFilter] = useState('');
  const [aspectFilter, setAspectFilter] = useState('');
  const [predicateFilter, setPredicateFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Modal state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState(null);
  const [modalClassFilter, setModalClassFilter] = useState('');
  const [form, setForm] = useState(() => buildEmptyForm(period));
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  // Delete confirm
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const loadEntries = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = isSiswa
        ? await kesiswaanApi.getMyAttitudeJournals({
            nisn: user?.nisn || '',
            aspect: aspectFilter,
            predicate: predicateFilter,
          })
        : await kesiswaanApi.listAttitudeJournals({
            className: classFilter,
            aspect: aspectFilter,
            predicate: predicateFilter,
            dateFrom,
            dateTo,
            q: searchQuery.trim(),
          });
      if (res?.success && res.data) {
        setEntries(Array.isArray(res.data.entries) ? res.data.entries : []);
        setSummary(
          res.data.summary || {
            total: 0,
            sangat_baik: 0,
            baik: 0,
            perlu_bimbingan: 0,
            spiritual: 0,
            sosial: 0,
          }
        );
      } else {
        setNotice({
          type: 'danger',
          text: res?.error?.message || 'Gagal memuat jurnal catatan sikap.',
        });
      }
    } catch (err) {
      setNotice({
        type: 'danger',
        text: err?.message || 'Terjadi kesalahan saat memuat jurnal catatan sikap.',
      });
    } finally {
      setLoading(false);
    }
  }, [user, isSiswa, classFilter, aspectFilter, predicateFilter, dateFrom, dateTo, searchQuery]);

  useEffect(() => {
    if (!authLoading && user) {
      loadEntries();
    }
  }, [authLoading, user, loadEntries]);

  useEffect(() => {
    if (authLoading || !user || isSiswa) return;
    let active = true;
    Promise.all([
      kesiswaanApi.listSchoolPeople('SISWA').catch(() => []),
      kesiswaanApi.listCourses().catch(() => ({ data: [] })),
      kesiswaanApi.listClasses().catch(() => ({ data: [] })),
    ]).then(([stuList, courseRes, classRes]) => {
      if (!active) return;
      setStudents(Array.isArray(stuList) ? stuList : []);
      const cRows = Array.isArray(courseRes?.data)
        ? courseRes.data
        : Array.isArray(courseRes)
          ? courseRes
          : [];
      setCourses(cRows);
      const clsRows = Array.isArray(classRes?.data)
        ? classRes.data
        : Array.isArray(classRes)
          ? classRes
          : [];
      setClasses(clsRows);
    });
    return () => {
      active = false;
    };
  }, [authLoading, user, isSiswa]);

  useEffect(() => {
    if (!isFormOpen || !mounted) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !saving) setIsFormOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isFormOpen, mounted, saving]);

  const classOptions = useMemo(() => {
    const set = new Set();
    classes.forEach((c) => {
      const name = String(c?.class_name || c?.name || c?.code || '').trim();
      if (name) set.add(name);
    });
    students.forEach((s) => {
      const name = String(s?.class_name || '').trim();
      if (name) set.add(name);
    });
    entries.forEach((e) => {
      const name = String(e?.class_name || '').trim();
      if (name) set.add(name);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [classes, students, entries]);

  const filteredModalStudents = useMemo(() => {
    if (!modalClassFilter) return students;
    return students.filter(
      (s) => String(s?.class_name || '').toLowerCase() === modalClassFilter.toLowerCase()
    );
  }, [students, modalClassFilter]);

  const courseOptions = useMemo(() => {
    const map = new Map();
    map.set('Umum / Pembiasaan', { code: '', name: 'Umum / Pembiasaan' });
    courses.forEach((c) => {
      const name = String(c?.name || c?.course_name || c?.title || '').trim();
      const code = String(c?.code || c?.course_code || '').trim();
      if (name && !map.has(name)) {
        map.set(name, { code, name });
      }
    });
    return Array.from(map.values());
  }, [courses]);

  const openCreateModal = () => {
    setEditingEntry(null);
    setFormError('');
    setModalClassFilter(classFilter || '');
    setForm(buildEmptyForm(period));
    setIsFormOpen(true);
  };

  const openEditModal = (entry) => {
    setEditingEntry(entry);
    setFormError('');
    setModalClassFilter(entry?.class_name || '');
    setForm({
      journal_date: entry?.journal_date || getTodayIso(),
      lesson_time: entry?.lesson_time || '',
      lesson_journal_id: entry?.lesson_journal_id || '',
      academic_year: entry?.academic_year || period?.academicYear || period?.year || '',
      semester: entry?.semester || period?.semester || 'GANJIL',
      student_sso_id: entry?.student_sso_id || '',
      student_nisn: entry?.student_nisn || '',
      student_name: entry?.student_name || '',
      class_name: entry?.class_name || '',
      subject_code: entry?.subject_code || '',
      subject_name: entry?.subject_name || 'Umum / Pembiasaan',
      aspect: entry?.aspect || 'SOSIAL',
      attitude_trait: entry?.attitude_trait || '',
      predicate: entry?.predicate || 'SANGAT_BAIK',
      behavior_note: entry?.behavior_note || '',
      follow_up: entry?.follow_up || '',
    });
    setIsFormOpen(true);
  };

  const handleSelectStudent = (studentId) => {
    const stu = students.find((s) => String(s?.id || '') === String(studentId));
    if (!stu) {
      setForm((prev) => ({
        ...prev,
        student_sso_id: '',
        student_nisn: '',
        student_name: '',
        class_name: modalClassFilter || prev.class_name,
      }));
      return;
    }
    setForm((prev) => ({
      ...prev,
      student_sso_id: String(stu.id || ''),
      student_nisn: String(stu.nisn || ''),
      student_name: String(stu.full_name || stu.name || ''),
      class_name: String(stu.class_name || ''),
    }));
  };

  const handleSubmitForm = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!form.student_name.trim()) {
      setFormError('Pilih siswa terlebih dahulu.');
      return;
    }
    if (!form.attitude_trait.trim()) {
      setFormError('Butir sikap wajib diisi.');
      return;
    }
    if (!form.behavior_note.trim()) {
      setFormError('Catatan perilaku atau observasi wajib diisi.');
      return;
    }

    setSaving(true);
    try {
      const res = editingEntry
        ? await kesiswaanApi.updateAttitudeJournal(editingEntry.id, form)
        : await kesiswaanApi.createAttitudeJournal(form);
      if (res?.success) {
        setNotice({
          type: 'success',
          text: editingEntry
            ? 'Catatan jurnal sikap berhasil diperbarui dan langsung terlihat oleh siswa.'
            : 'Catatan jurnal sikap berhasil disimpan dan langsung terlihat oleh siswa di Portal Siswa.',
        });
        setIsFormOpen(false);
        await loadEntries();
      } else {
        setFormError(res?.error?.message || 'Gagal menyimpan catatan jurnal sikap.');
      }
    } catch (err) {
      setFormError(err?.message || 'Terjadi kesalahan saat menyimpan catatan.');
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadPdf = async () => {
    setDownloadingPdf(true);
    setNotice(null);
    try {
      const res = await kesiswaanApi.downloadAttitudeJournalPDF({
        academicYear: period?.academicYear || period?.year || '',
        semester: period?.semester || '',
        className: classFilter,
        aspect: aspectFilter,
        predicate: predicateFilter,
        dateFrom,
        dateTo,
        q: searchQuery.trim(),
      });
      if (!res?.success) {
        setNotice({
          type: 'danger',
          text: res?.error?.message || 'Gagal mengunduh PDF jurnal penilaian sikap.',
        });
      }
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await kesiswaanApi.deleteAttitudeJournal(deleteTarget.id);
      if (res?.success) {
        setNotice({ type: 'success', text: 'Catatan jurnal sikap berhasil dihapus.' });
        setDeleteTarget(null);
        await loadEntries();
      } else {
        setNotice({
          type: 'danger',
          text: res?.error?.message || 'Gagal menghapus catatan jurnal sikap.',
        });
      }
    } catch (err) {
      setNotice({
        type: 'danger',
        text: err?.message || 'Terjadi kesalahan saat menghapus catatan.',
      });
    } finally {
      setDeleting(false);
    }
  };

  const canModify = (entry) => {
    if (isSiswa) return false;
    const myId = String(user?.id || user?.sso_id || '').trim();
    if (myId && String(entry?.recorded_by_sso_id || '').trim() === myId) return true;
    return canOverride;
  };

  const traitSuggestions = ATTITUDE_TRAITS_BY_ASPECT[form.aspect] || ATTITUDE_TRAITS_BY_ASPECT.SOSIAL;

  return (
    <div className="page space-y-6">
      <PageHeader
        badge="Kesiswaan · Administrasi Catatan Sikap"
        title="Jurnal Penilaian Sikap"
        description={
          isSiswa
            ? 'Pantau catatan perilaku sangat baik atau perilaku yang perlu diperbaiki dari guru sesuai waktu pembelajaran.'
            : 'Jurnal catatan perilaku menonjol (Sangat Baik atau Tidak Baik) sesuai waktu pembelajaran. Dapat diunduh sebagai PDF administrasi dan langsung tampil di Portal Siswa.'
        }
        actions={
          <div className="actions">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={loadEntries}
              loading={loading}
              startIcon={<ArrowClockwise size={15} weight="bold" aria-hidden="true" />}
            >
              Muat Ulang
            </Button>
            {!isSiswa && (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handleDownloadPdf}
                  loading={downloadingPdf}
                  startIcon={<DownloadSimple size={15} weight="bold" aria-hidden="true" />}
                >
                  Unduh PDF
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={openCreateModal}
                  startIcon={<Plus size={15} weight="bold" aria-hidden="true" />}
                >
                  Catat Sikap Siswa
                </Button>
              </>
            )}
          </div>
        }
      />

      {notice && (
        <div
          className={`alert ${notice.type === 'success' ? 'alert-success' : 'alert-danger'} justify-between`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="btn btn-ghost btn-sm btn-icon shrink-0"
            aria-label="Tutup pemberitahuan"
          >
            <X size={16} weight="bold" aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="stats-grid">
        <StatCard
          label="Total Catatan"
          value={summary.total || 0}
          hint={`${summary.spiritual || 0} Spiritual · ${summary.sosial || 0} Sosial`}
          category="akademik"
          icon={<Users size={24} weight="duotone" />}
        />
        <StatCard
          label="Perilaku Sangat Baik"
          value={summary.sangat_baik || 0}
          hint="Catatan apresiasi / teladan"
          category="prestasi"
          icon={<CheckCircle size={24} weight="duotone" />}
        />
        <StatCard
          label="Perilaku Tidak Baik"
          value={summary.perlu_bimbingan || 0}
          hint="Catatan pembinaan / teguran"
          category="pelanggaran"
          icon={<WarningCircle size={24} weight="duotone" />}
        />
      </div>

      <Panel
        title={isSiswa ? 'Riwayat Catatan Sikap Saya' : 'Daftar Jurnal Catatan Sikap Siswa'}
        subtitle="Gunakan filter di bawah untuk menyaring data sekaligus mengatur isi dokumen PDF saat diunduh."
        icon={<CheckCircle size={20} weight="duotone" />}
      >
        <div className="toolbar mb-4">
          {!isSiswa && (
            <select
              className="select"
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              aria-label="Filter kelas"
            >
              <option value="">Semua Kelas</option>
              {classOptions.map((cls) => (
                <option key={cls} value={cls}>
                  Kelas {cls}
                </option>
              ))}
            </select>
          )}
          <select
            className="select"
            value={aspectFilter}
            onChange={(e) => setAspectFilter(e.target.value)}
            aria-label="Filter aspek sikap"
          >
            <option value="">Semua Aspek</option>
            {ATTITUDE_ASPECTS.map((a) => (
              <option key={a.code} value={a.code}>
                {a.label}
              </option>
            ))}
          </select>
          <select
            className="select"
            value={predicateFilter}
            onChange={(e) => setPredicateFilter(e.target.value)}
            aria-label="Filter kategori perilaku"
          >
            <option value="">Semua Perilaku</option>
            {ATTITUDE_PREDICATES.map((p) => (
              <option key={p.code} value={p.code}>
                {p.label}
              </option>
            ))}
          </select>
          {!isSiswa && (
            <>
              <input
                type="date"
                className="input w-auto"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                aria-label="Dari tanggal"
                title="Dari tanggal"
              />
              <input
                type="date"
                className="input w-auto"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                aria-label="Sampai tanggal"
                title="Sampai tanggal"
              />
              <div className="relative flex-1 min-w-[200px]">
                <MagnifyingGlass
                  size={16}
                  weight="bold"
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama siswa, NISN, butir sikap, atau catatan..."
                  className="input pl-9"
                />
              </div>
            </>
          )}
        </div>

        {loading ? (
          <div className="empty">Memuat catatan jurnal penilaian sikap...</div>
        ) : entries.length === 0 ? (
          <div className="empty space-y-2">
            <p className="list-title">Belum Ada Catatan Jurnal Sikap</p>
            <p className="list-meta max-w-md mx-auto">
              {isSiswa
                ? 'Saat guru mencatat perilaku sangat baik atau perilaku tidak baik pada waktu pembelajaran, catatan akan langsung tampil di sini.'
                : 'Klik tombol "Catat Sikap Siswa" atau gunakan tombol "Catat Sikap" langsung di halaman Presensi & Jurnal Mengajar JP.'}
            </p>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Tanggal &amp; Waktu</th>
                  {!isSiswa && <th>Siswa &amp; Kelas</th>}
                  <th>Aspek &amp; Butir Sikap</th>
                  <th>Mata Pelajaran</th>
                  <th>Catatan Perilaku &amp; Tindak Lanjut</th>
                  <th className="text-center">Kategori</th>
                  <th>Guru Pencatat</th>
                  {!isSiswa && <th className="text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => {
                  const pred = getPredicateMeta(entry.predicate);
                  return (
                    <tr key={entry.id} className="is-hover">
                      <td className="whitespace-nowrap">
                        <div className="list-title">{entry.journal_date || '-'}</div>
                        <div className="list-meta">{entry.lesson_time || 'Jam belum dicatat'}</div>
                      </td>
                      {!isSiswa && (
                        <td>
                          <div className="list-title">{entry.student_name}</div>
                          <div className="list-meta">
                            Kelas {entry.class_name || '-'}
                            {entry.student_nisn ? ` · ${entry.student_nisn}` : ''}
                          </div>
                        </td>
                      )}
                      <td>
                        <div className="list-title">{entry.attitude_trait}</div>
                        <div className="list-meta">{getAspectLabel(entry.aspect)}</div>
                      </td>
                      <td>{entry.subject_name || 'Umum / Pembiasaan'}</td>
                      <td className="min-w-[220px]">
                        <p className="m-0">{entry.behavior_note}</p>
                        {entry.follow_up && (
                          <p className="hint mt-1 mb-0">
                            <strong>Tindak Lanjut / Apresiasi:</strong> {entry.follow_up}
                          </p>
                        )}
                      </td>
                      <td className="text-center">
                        <Badge tone={pred.tone}>{pred.label}</Badge>
                      </td>
                      <td>
                        <div className="list-title">{entry.recorded_by_name || '-'}</div>
                        <div className="list-meta">{entry.semester || '-'} {entry.academic_year || ''}</div>
                      </td>
                      {!isSiswa && (
                        <td className="text-right whitespace-nowrap">
                          {canModify(entry) ? (
                            <div className="inline-flex items-center gap-1.5">
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                className="btn-icon"
                                aria-label="Edit catatan sikap"
                                title="Edit"
                                onClick={() => openEditModal(entry)}
                              >
                                <NotePencil size={15} weight="duotone" aria-hidden="true" />
                              </Button>
                              <Button
                                type="button"
                                variant="danger"
                                size="sm"
                                className="btn-icon"
                                aria-label="Hapus catatan sikap"
                                title="Hapus"
                                onClick={() => setDeleteTarget(entry)}
                              >
                                <Trash size={15} weight="duotone" aria-hidden="true" />
                              </Button>
                            </div>
                          ) : (
                            <span className="hint">-</span>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {isFormOpen &&
        mounted &&
        createPortal(
          <div
            className="modal-overlay"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget && !saving) setIsFormOpen(false);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="sikap-modal-title"
              className="modal modal-lg"
            >
              <div className="modal-head">
                <div className="min-w-0">
                  <div id="sikap-modal-title">
                    {editingEntry ? 'Edit Catatan Jurnal Sikap' : 'Catat Jurnal Sikap Siswa'}
                  </div>
                  <p className="modal-subtitle">
                    Catat perilaku sangat baik atau perilaku tidak baik sesuai waktu pembelajaran.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => !saving && setIsFormOpen(false)}
                  className="btn btn-ghost btn-sm btn-icon shrink-0"
                  aria-label="Tutup modal"
                >
                  <X size={18} weight="bold" aria-hidden="true" />
                </button>
              </div>

              <form onSubmit={handleSubmitForm} className="flex flex-col flex-1 min-h-0">
                <div className="modal-body space-y-4">
                  <div className="alert alert-info">
                    <span>
                      Jurnal ini hanya mencatat perilaku menonjol siswa sesuai waktu pembelajaran, dapat diunduh sebagai PDF administrasi, dan langsung terlihat di Portal Siswa.
                    </span>
                  </div>

                  {formError && (
                    <div className="alert alert-danger">
                      <span>{formError}</span>
                    </div>
                  )}

                  <div className="form">
                    <div className="field field-full">
                      <label className="label required">Kategori Perilaku</label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {ATTITUDE_PREDICATES.map((p) => {
                          const active = form.predicate === p.code;
                          return (
                            <button
                              key={p.code}
                              type="button"
                              onClick={() => setForm((prev) => ({ ...prev, predicate: p.code }))}
                              className={`btn ${
                                active
                                  ? p.code === 'SANGAT_BAIK'
                                    ? 'btn-primary'
                                    : 'btn-danger'
                                  : 'btn-secondary'
                              }`}
                            >
                              {p.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="field">
                      <label className="label">Filter Kelas (Cepat)</label>
                      <select
                        className="select"
                        value={modalClassFilter}
                        onChange={(e) => setModalClassFilter(e.target.value)}
                      >
                        <option value="">Semua Kelas</option>
                        {classOptions.map((cls) => (
                          <option key={cls} value={cls}>
                            Kelas {cls}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="field">
                      <label className="label required">Pilih Siswa</label>
                      <select
                        className="select"
                        value={form.student_sso_id}
                        onChange={(e) => handleSelectStudent(e.target.value)}
                        required={!form.student_name}
                      >
                        <option value="">
                          {editingEntry ? `${form.student_name} (Kelas ${form.class_name || '-'})` : '-- Pilih Siswa --'}
                        </option>
                        {filteredModalStudents.map((stu) => (
                          <option key={stu.id} value={stu.id}>
                            {stu.full_name || stu.name} — Kelas {stu.class_name || '-'} ({stu.nisn || '-'})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="field">
                      <label className="label required">Tanggal Kejadian</label>
                      <input
                        type="date"
                        required
                        className="input"
                        value={form.journal_date}
                        onChange={(e) => setForm((prev) => ({ ...prev, journal_date: e.target.value }))}
                      />
                    </div>

                    <div className="field">
                      <label className="label">Mata Pelajaran / Kegiatan</label>
                      <select
                        className="select"
                        value={form.subject_name}
                        onChange={(e) => {
                          const found = courseOptions.find((c) => c.name === e.target.value);
                          setForm((prev) => ({
                            ...prev,
                            subject_name: e.target.value,
                            subject_code: found?.code || '',
                          }));
                        }}
                      >
                        {courseOptions.map((c) => (
                          <option key={c.name} value={c.name}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="field field-full">
                      <label className="label">Waktu Pembelajaran / Jam Ke-</label>
                      <div className="flex flex-wrap gap-1.5 mb-2">
                        {ATTITUDE_TIME_PRESETS.map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setForm((prev) => ({ ...prev, lesson_time: preset }))}
                            className={`btn btn-sm ${
                              form.lesson_time === preset ? 'btn-primary' : 'btn-secondary'
                            }`}
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                      <input
                        type="text"
                        className="input"
                        placeholder="Contoh: JP 1-2 (07.00-08.20) atau Istirahat"
                        value={form.lesson_time}
                        onChange={(e) => setForm((prev) => ({ ...prev, lesson_time: e.target.value }))}
                      />
                    </div>

                    <div className="field">
                      <label className="label required">Aspek Sikap</label>
                      <select
                        className="select"
                        value={form.aspect}
                        onChange={(e) => {
                          const nextAspect = e.target.value;
                          const defaults = ATTITUDE_TRAITS_BY_ASPECT[nextAspect] || [];
                          setForm((prev) => ({
                            ...prev,
                            aspect: nextAspect,
                            attitude_trait: defaults.includes(prev.attitude_trait)
                              ? prev.attitude_trait
                              : defaults[0] || '',
                          }));
                        }}
                      >
                        {ATTITUDE_ASPECTS.map((a) => (
                          <option key={a.code} value={a.code}>
                            {a.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="field">
                      <label className="label required">Butir Sikap</label>
                      <input
                        type="text"
                        required
                        className="input"
                        placeholder="Contoh: Jujur, Disiplin, Santun..."
                        value={form.attitude_trait}
                        onChange={(e) => setForm((prev) => ({ ...prev, attitude_trait: e.target.value }))}
                      />
                    </div>

                    <div className="field field-full">
                      <div className="flex flex-wrap gap-1.5">
                        {traitSuggestions.map((trait) => (
                          <button
                            key={trait}
                            type="button"
                            onClick={() => setForm((prev) => ({ ...prev, attitude_trait: trait }))}
                            className={`btn btn-sm ${
                              form.attitude_trait === trait ? 'btn-primary' : 'btn-secondary'
                            }`}
                          >
                            {trait}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="field field-full">
                      <label className="label required">Catatan Perilaku</label>
                      <textarea
                        rows={3}
                        required
                        className="textarea"
                        placeholder="Tuliskan perilaku nyata siswa yang diamati pada waktu pembelajaran..."
                        value={form.behavior_note}
                        onChange={(e) => setForm((prev) => ({ ...prev, behavior_note: e.target.value }))}
                      />
                    </div>

                    <div className="field field-full">
                      <label className="label">Tindak Lanjut / Apresiasi (Opsional)</label>
                      <input
                        type="text"
                        className="input"
                        placeholder="Contoh: Apresiasi lisan / Teguran & pembinaan"
                        value={form.follow_up}
                        onChange={(e) => setForm((prev) => ({ ...prev, follow_up: e.target.value }))}
                      />
                    </div>
                  </div>
                </div>

                <div className="modal-foot">
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={saving}
                    onClick={() => setIsFormOpen(false)}
                  >
                    Batal
                  </Button>
                  <Button type="submit" variant="primary" loading={saving}>
                    {editingEntry ? 'Simpan Perubahan' : 'Simpan Jurnal Sikap'}
                  </Button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        title="Hapus Catatan Jurnal Sikap?"
        message={
          deleteTarget
            ? `Catatan sikap "${deleteTarget.attitude_trait}" milik ${deleteTarget.student_name} pada tanggal ${deleteTarget.journal_date} akan dihapus.`
            : ''
        }
        confirmText="Ya, Hapus"
        cancelText="Batal"
        isDanger={true}
        isLoading={deleting}
        onCancel={() => !deleting && setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}

export default function SikapJournalPage() {
  return (
    <AppShell>
      <AttitudeJournalContent />
    </AppShell>
  );
}
