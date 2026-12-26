'use client';

import AppShell from '@/components/AppShell';
import ConfirmModal from '@/components/ConfirmModal';
import Toast from '@/components/Toast';
import { Badge, Button, PageHeader, Panel, Tile } from '@/components/ui';
import {
  CalendarBlank,
  Clock,
  DownloadSimple,
  Plus,
  ShieldCheck,
  Trash,
  UploadSimple,
} from '@phosphor-icons/react';
import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { attendanceApi } from '@/lib/attendanceApi';
import { tokenStorage } from '@/lib/tokenStorage';
import {
  SCHOOL_DAYS,
  dayNameFromNumber,
  lessonPresensiApi,
} from '@/lib/lessonPresensiApi';

function JadwalPiketContent() {
  const [currentUser, setCurrentUser] = useState(null);
  const initialPeriod = tokenStorage.getActivePeriod();
  const [academicYear, setAcademicYear] = useState(initialPeriod.academicYear);
  const [semester, setSemester] = useState(initialPeriod.semester);
  const [tab, setTab] = useState('schedules'); // 'schedules' | 'duty'

  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [teachers, setTeachers] = useState([]);

  const [filterDay, setFilterDay] = useState(0);
  const [filterClass, setFilterClass] = useState('');
  const [schedules, setSchedules] = useState([]);
  const [dutyList, setDutyList] = useState([]);
  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState(null);
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Import Template Jadwal Excel / CSV
  const [importFile, setImportFile] = useState(null);
  const [importPreview, setImportPreview] = useState(null);
  const [isImporting, setIsImporting] = useState(false);

  // Form Jadwal Pelajaran
  const [schedForm, setSchedForm] = useState({
    day_of_week: 1,
    period_number: 1,
    start_time: '07:00',
    end_time: '07:40',
    class_name: '',
    subject_code: '',
    teacher_sso_id: '',
    room_name: '',
  });

  // Form Guru Piket
  const [dutyForm, setDutyForm] = useState({
    day_of_week: 1,
    teacher_sso_id: '',
    notes: '',
  });

  const roleStr = String(currentUser?.role || currentUser?.roleName || '').toUpperCase();
  const isReadOnlyRole = roleStr.includes('KEPALA');

  useEffect(() => {
    setCurrentUser(tokenStorage.getUser());
    const period = tokenStorage.getActivePeriod();
    if (period?.academicYear) setAcademicYear(period.academicYear);
    if (period?.semester) setSemester(period.semester);

    Promise.all([
      attendanceApi.getClasses(),
      attendanceApi.getCourses(),
      attendanceApi.getTeachers(),
    ]).then(([clsRes, crsRes, tchRes]) => {
      if (clsRes?.success && Array.isArray(clsRes.data)) {
        const names = [...new Set(clsRes.data.map((c) => c.class_code || c.name || c.id).filter(Boolean))];
        setClasses(names);
        if (names.length > 0) {
          setSchedForm((p) => ({ ...p, class_name: p.class_name || names[0] }));
        }
      }
      if (crsRes?.success && Array.isArray(crsRes.data)) {
        const list = crsRes.data.map((c) => ({ code: c.code, name: c.name }));
        setSubjects(list);
        if (list.length > 0) {
          setSchedForm((p) => ({ ...p, subject_code: p.subject_code || list[0].code }));
        }
      }
      if (tchRes?.success && Array.isArray(tchRes.data)) {
        const list = tchRes.data;
        setTeachers(list);
        if (list.length > 0) {
          const firstId = list[0].id || list[0].teacher_id || '';
          setSchedForm((p) => ({ ...p, teacher_sso_id: p.teacher_sso_id || firstId }));
          setDutyForm((p) => ({ ...p, teacher_sso_id: p.teacher_sso_id || firstId }));
        }
      }
    });
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, dRes] = await Promise.all([
        lessonPresensiApi.getSchedules({
          academicYear,
          semester,
          dayOfWeek: filterDay,
          className: filterClass,
        }),
        lessonPresensiApi.getDutySchedules({ academicYear, semester }),
      ]);
      if (sRes?.success && Array.isArray(sRes.data)) setSchedules(sRes.data);
      if (dRes?.success && Array.isArray(dRes.data)) setDutyList(dRes.data);
    } finally {
      setLoading(false);
    }
  }, [academicYear, semester, filterDay, filterClass]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSaveSchedule = async (e) => {
    e.preventDefault();
    if (isReadOnlyRole) return;
    setBanner(null);
    const subj = subjects.find((s) => s.code === schedForm.subject_code);
    const tch = teachers.find((t) => (t.id || t.teacher_id) === schedForm.teacher_sso_id);
    const res = await lessonPresensiApi.saveSchedule({
      ...schedForm,
      academic_year: academicYear,
      semester,
      day_of_week: Number(schedForm.day_of_week),
      period_number: Number(schedForm.period_number),
      subject_name: subj?.name || schedForm.subject_code,
      teacher_name: tch?.full_name || tch?.name || tch?.teacher_name || '',
    });
    if (res?.success) {
      setBanner({ type: 'success', message: 'Jadwal pelajaran berhasil disimpan.' });
      await loadAll();
    } else {
      setBanner({ type: 'error', message: res?.error?.message || 'Gagal menyimpan jadwal pelajaran.' });
    }
  };

  const handleDownloadTemplate = async () => {
    setBanner(null);
    const res = await lessonPresensiApi.downloadScheduleTemplate();
    if (res?.success) {
      setBanner({ type: 'success', message: 'Template jadwal (.csv siap Excel) berhasil diunduh.' });
    } else {
      setBanner({ type: 'error', message: res?.error?.message || 'Gagal mengunduh template jadwal.' });
    }
  };

  const handleImportSchedules = async (dryRun) => {
    if (!importFile || isReadOnlyRole) return;
    setIsImporting(true);
    setBanner(null);
    try {
      const res = await lessonPresensiApi.importSchedulesFile(importFile, {
        academicYear,
        semester,
        dryRun,
      });
      if (res?.success && res.data) {
        setImportPreview(res.data);
        if (!dryRun) {
          setBanner({
            type: res.data.error_count > 0 ? 'warning' : 'success',
            message: `${res.data.imported_count || 0} slot jadwal berhasil diimpor (${res.data.error_count || 0} baris gagal).`,
          });
          await loadAll();
        }
      } else {
        setBanner({ type: 'error', message: res?.error?.message || 'Gagal memproses file jadwal.' });
      }
    } finally {
      setIsImporting(false);
    }
  };

  const handleDeleteSchedule = (id) => {
    if (isReadOnlyRole) return;
    setConfirmTarget({ type: 'schedule', id, label: 'slot jadwal pelajaran ini' });
  };

  const handleSaveDuty = async (e) => {
    e.preventDefault();
    if (isReadOnlyRole) return;
    setBanner(null);
    const tch = teachers.find((t) => (t.id || t.teacher_id) === dutyForm.teacher_sso_id);
    const res = await lessonPresensiApi.saveDutySchedule({
      ...dutyForm,
      academic_year: academicYear,
      semester,
      day_of_week: Number(dutyForm.day_of_week),
      teacher_name: tch?.full_name || tch?.name || tch?.teacher_name || '',
    });
    if (res?.success) {
      setBanner({ type: 'success', message: 'Jadwal guru piket harian berhasil ditambahkan.' });
      setDutyForm((p) => ({ ...p, notes: '' }));
      await loadAll();
    } else {
      setBanner({ type: 'error', message: res?.error?.message || 'Gagal menyimpan jadwal guru piket.' });
    }
  };

  const handleDeleteDuty = (id) => {
    if (isReadOnlyRole) return;
    setConfirmTarget({ type: 'duty', id, label: 'penugasan guru piket ini' });
  };

  const executeConfirmDelete = async () => {
    if (!confirmTarget || isReadOnlyRole) return;
    setIsDeleting(true);
    try {
      const res =
        confirmTarget.type === 'schedule'
          ? await lessonPresensiApi.deleteSchedule(confirmTarget.id)
          : await lessonPresensiApi.deleteDutySchedule(confirmTarget.id);
      if (res?.success) {
        setBanner({ type: 'success', message: 'Data jadwal berhasil dihapus.' });
        await loadAll();
      } else {
        setBanner({ type: 'error', message: res?.message || 'Gagal menghapus jadwal.' });
      }
    } finally {
      setIsDeleting(false);
      setConfirmTarget(null);
    }
  };

  return (
    <div className="kesiswaan-page page">
      <PageHeader
        badge="Jadwal & Guru Piket"
        category="presensi"
        metaBadges={[{ label: `T.A ${academicYear} (${semester})`, tone: 'primary' }]}
        title="Jadwal Pelajaran Per Jam & Guru Piket Harian"
        keyword="Jadwal"
        subtitle="Plotting jadwal mengajar Senin–Sabtu (sinkron dengan Portal Siswa & Guru) serta daftar Guru Piket pengganti harian."
        actions={
          <div className="tabs shrink-0">
            <button
              type="button"
              onClick={() => setTab('schedules')}
              className={`tab ${tab === 'schedules' ? 'is-active' : ''}`}
            >
              Jadwal Mapel ({schedules.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('duty')}
              className={`tab ${tab === 'duty' ? 'is-active' : ''}`}
            >
              Jadwal Guru Piket ({dutyList.length})
            </button>
          </div>
        }
      />

      <Toast banner={banner} onClose={() => setBanner(null)} />

      {tab === 'schedules' && (
        <div className="space-y-4">
          {!isReadOnlyRole && (
            <Panel
              title="Upload Jadwal Pelajaran (Excel / CSV)"
              subtitle="Unduh template jadwal, isi kolom Hari, JP, Waktu, Kelas, Mapel, & Nama/NIP Guru SSO, lalu pratinjau sebelum menyimpan massal."
              icon={<UploadSimple size={20} weight="duotone" />}
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  startIcon={<DownloadSimple size={16} weight="duotone" />}
                  onClick={handleDownloadTemplate}
                >
                  Unduh Template Jadwal
                </Button>
              }
            >
              <div className="toolbar">
                <input
                  type="file"
                  accept=".xlsx,.csv"
                  onChange={(e) => {
                    const file = e.target.files?.[0] || null;
                    setImportFile(file);
                    setImportPreview(null);
                  }}
                  className="input flex-1"
                  aria-label="Pilih file jadwal Excel atau CSV"
                />
                <Button
                  variant="secondary"
                  disabled={!importFile}
                  loading={isImporting}
                  onClick={() => handleImportSchedules(true)}
                >
                  {isImporting ? 'Memproses...' : 'Pratinjau & Validasi'}
                </Button>
                {importPreview && importPreview.valid_count > 0 && (
                  <Button
                    variant="primary"
                    disabled={isImporting}
                    onClick={() => handleImportSchedules(false)}
                  >
                    Import {importPreview.valid_count} Jadwal Valid
                  </Button>
                )}
              </div>

              {importPreview && (
                <div className="space-y-3">
                  <div className="actions">
                    <Badge tone="primary">Total: {importPreview.total_rows} baris</Badge>
                    <Badge tone="success">Valid: {importPreview.valid_count}</Badge>
                    <Badge tone="danger">Bermasalah: {importPreview.error_count}</Badge>
                    {!importPreview.dry_run && (
                      <Badge tone="primary">Tersimpan: {importPreview.imported_count}</Badge>
                    )}
                  </div>

                  {Array.isArray(importPreview.results) && importPreview.results.length > 0 && (
                    <div className="table-wrap max-h-60 overflow-auto">
                      <table className="table">
                        <thead>
                          <tr>
                            <th>Baris</th>
                            <th>Status</th>
                            <th>Keterangan / Validasi</th>
                          </tr>
                        </thead>
                        <tbody>
                          {importPreview.results.map((r) => (
                            <tr key={`${r.row_number}-${r.message}`}>
                              <td className="tabular-nums">#{r.row_number}</td>
                              <td>
                                <Badge tone={r.valid ? 'success' : 'danger'}>
                                  {r.status}
                                </Badge>
                              </td>
                              <td>{r.message}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </Panel>
          )}

          {!isReadOnlyRole && (
            <Panel
              as="form"
              onSubmit={handleSaveSchedule}
              title="Tambah / Perbarui Slot Jadwal Pelajaran"
              icon={<Clock size={20} weight="duotone" />}
            >
              <div className="form">
                <div className="field">
                  <label htmlFor="jp-hari" className="label">Hari</label>
                  <select
                    id="jp-hari"
                    value={schedForm.day_of_week}
                    onChange={(e) => setSchedForm((p) => ({ ...p, day_of_week: Number(e.target.value) }))}
                    className="select"
                  >
                    {SCHOOL_DAYS.map((d) => (
                      <option key={d.value} value={d.value}>{d.label}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="jp-ke" className="label">Jam Ke-</label>
                  <input
                    id="jp-ke"
                    type="number"
                    min="1"
                    max="12"
                    placeholder="Contoh: 1"
                    value={schedForm.period_number}
                    onChange={(e) => setSchedForm((p) => ({ ...p, period_number: Number(e.target.value) }))}
                    className="input"
                  />
                </div>
                <div className="field">
                  <label htmlFor="jp-mulai" className="label">Waktu Mulai</label>
                  <input
                    id="jp-mulai"
                    type="time"
                    value={schedForm.start_time}
                    onChange={(e) => setSchedForm((p) => ({ ...p, start_time: e.target.value }))}
                    className="input"
                  />
                </div>
                <div className="field">
                  <label htmlFor="jp-selesai" className="label">Waktu Selesai</label>
                  <input
                    id="jp-selesai"
                    type="time"
                    value={schedForm.end_time}
                    onChange={(e) => setSchedForm((p) => ({ ...p, end_time: e.target.value }))}
                    className="input"
                  />
                </div>
                <div className="field">
                  <label htmlFor="jp-kelas" className="label">Kelas</label>
                  <select
                    id="jp-kelas"
                    value={schedForm.class_name}
                    onChange={(e) => setSchedForm((p) => ({ ...p, class_name: e.target.value }))}
                    className="select"
                  >
                    {classes.map((c) => (
                      <option key={c} value={c}>Kelas {c}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="jp-mapel" className="label">Mata Pelajaran</label>
                  <select
                    id="jp-mapel"
                    value={schedForm.subject_code}
                    onChange={(e) => setSchedForm((p) => ({ ...p, subject_code: e.target.value }))}
                    className="select"
                  >
                    {subjects.map((s) => (
                      <option key={s.code} value={s.code}>{s.name} ({s.code})</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="jp-guru" className="label">Guru Pengampu</label>
                  <select
                    id="jp-guru"
                    value={schedForm.teacher_sso_id}
                    onChange={(e) => setSchedForm((p) => ({ ...p, teacher_sso_id: e.target.value }))}
                    className="select"
                  >
                    {teachers.map((t) => {
                      const id = t.id || t.teacher_id;
                      return (
                        <option key={id} value={id}>
                          {t.full_name || t.name || t.teacher_name || id}
                        </option>
                      );
                    })}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="jp-ruang" className="label">Ruang (Opsional)</label>
                  <input
                    id="jp-ruang"
                    type="text"
                    value={schedForm.room_name}
                    onChange={(e) => setSchedForm((p) => ({ ...p, room_name: e.target.value }))}
                    placeholder="Contoh: R.7A / Lab IPA"
                    className="input"
                  />
                </div>
              </div>
              <div className="actions justify-end">
                <Button
                  type="submit"
                  variant="primary"
                  startIcon={<Plus size={16} weight="duotone" />}
                >
                  Simpan Jadwal
                </Button>
              </div>
            </Panel>
          )}

          <Panel
            title="Daftar Jadwal Pelajaran"
            icon={<CalendarBlank size={20} weight="duotone" />}
            action={
              <div className="toolbar">
                <select
                  value={filterDay}
                  onChange={(e) => setFilterDay(Number(e.target.value))}
                  className="select"
                  aria-label="Filter Hari"
                >
                  <option value={0}>Semua Hari</option>
                  {SCHOOL_DAYS.map((d) => (
                    <option key={d.value} value={d.value}>{d.label}</option>
                  ))}
                </select>
                <select
                  value={filterClass}
                  onChange={(e) => setFilterClass(e.target.value)}
                  className="select"
                  aria-label="Filter Kelas"
                >
                  <option value="">Semua Kelas</option>
                  {classes.map((c) => (
                    <option key={c} value={c}>Kelas {c}</option>
                  ))}
                </select>
              </div>
            }
          >
            {loading ? (
              <div className="kv-panel items-center text-center py-8">
                <span className="spinner" aria-hidden="true" />
                <p className="hint m-0">Memuat jadwal...</p>
              </div>
            ) : schedules.length === 0 ? (
              <Tile tone="warning" className="text-center">
                <p className="list-meta m-0">Belum ada jadwal tersimpan untuk filter ini.</p>
              </Tile>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Hari &amp; Jam</th>
                      <th>Kelas</th>
                      <th>Mata Pelajaran</th>
                      <th>Guru Pengampu</th>
                      <th>Ruang</th>
                      {!isReadOnlyRole && <th>Aksi</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {schedules.map((s) => (
                      <tr key={s.id} className="is-hover">
                        <td>
                          <span className="list-title">
                            {dayNameFromNumber(s.day_of_week)} · JP {s.period_number} ({s.start_time}-{s.end_time})
                          </span>
                        </td>
                        <td><Badge tone="primary">{s.class_name}</Badge></td>
                        <td>{s.subject_name || s.subject_code}</td>
                        <td>{s.teacher_name || s.teacher_sso_id}</td>
                        <td><span className="list-meta">{s.room_name || '-'}</span></td>
                        {!isReadOnlyRole && (
                          <td>
                            <Button
                              variant="danger"
                              size="sm"
                              startIcon={<Trash size={14} weight="duotone" />}
                              onClick={() => handleDeleteSchedule(s.id)}
                            >
                              Hapus
                            </Button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      )}

      {tab === 'duty' && (
        <div className="space-y-4">
          {!isReadOnlyRole && (
            <Panel
              as="form"
              onSubmit={handleSaveDuty}
              title="Plot Guru Piket Harian"
              icon={<ShieldCheck size={20} weight="duotone" />}
            >
              <div className="form">
                <div className="field">
                  <label htmlFor="piket-hari" className="label">Hari Piket</label>
                  <select
                    id="piket-hari"
                    value={dutyForm.day_of_week}
                    onChange={(e) => setDutyForm((p) => ({ ...p, day_of_week: Number(e.target.value) }))}
                    className="select"
                  >
                    {SCHOOL_DAYS.map((d) => (
                      <option key={d.value} value={d.value}>{d.label}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="piket-guru" className="label">Guru Piket</label>
                  <select
                    id="piket-guru"
                    value={dutyForm.teacher_sso_id}
                    onChange={(e) => setDutyForm((p) => ({ ...p, teacher_sso_id: e.target.value }))}
                    className="select"
                  >
                    {teachers.map((t) => {
                      const id = t.id || t.teacher_id;
                      return (
                        <option key={id} value={id}>
                          {t.full_name || t.name || t.teacher_name || id}
                        </option>
                      );
                    })}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="piket-catatan" className="label">Catatan Shift / Tugas</label>
                  <input
                    id="piket-catatan"
                    type="text"
                    value={dutyForm.notes}
                    onChange={(e) => setDutyForm((p) => ({ ...p, notes: e.target.value }))}
                    placeholder="Contoh: Koordinator Piket Pagi"
                    className="input"
                  />
                </div>
              </div>
              <div className="actions justify-end">
                <Button
                  type="submit"
                  variant="primary"
                  startIcon={<Plus size={16} weight="duotone" />}
                >
                  Tambahkan Guru Piket
                </Button>
              </div>
            </Panel>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {SCHOOL_DAYS.map((day) => {
              const items = dutyList.filter((d) => d.day_of_week === day.value);
              return (
                <Panel
                  key={day.value}
                  title={day.label}
                  icon={<CalendarBlank size={20} weight="duotone" />}
                  badges={<Badge tone="info">{items.length} petugas</Badge>}
                >
                  {items.length === 0 ? (
                    <Tile tone="warning" className="text-center">
                      <p className="list-meta m-0">Belum ada guru piket di-plot.</p>
                    </Tile>
                  ) : (
                    <div className="list">
                      {items.map((item) => (
                        <Tile
                          key={item.id}
                          tone="primary"
                          className="flex items-center justify-between gap-3 py-3 px-4"
                        >
                          <div className="min-w-0">
                            <p className="list-title truncate m-0">
                              {item.teacher_name || item.teacher_sso_id}
                            </p>
                            {item.notes && (
                              <p className="list-meta truncate m-0">{item.notes}</p>
                            )}
                          </div>
                          {!isReadOnlyRole && (
                            <Button
                              variant="danger"
                              size="sm"
                              startIcon={<Trash size={14} weight="duotone" />}
                              onClick={() => handleDeleteDuty(item.id)}
                              className="shrink-0"
                            >
                              Hapus
                            </Button>
                          )}
                        </Tile>
                      ))}
                    </div>
                  )}
                </Panel>
              );
            })}
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(confirmTarget)}
        title="Hapus Jadwal?"
        message={`Anda yakin ingin menghapus ${confirmTarget?.label || 'data ini'}? Tindakan ini tidak dapat dibatalkan.`}
        confirmText="Ya, Hapus"
        cancelText="Batal"
        isDanger
        isLoading={isDeleting}
        onCancel={() => !isDeleting && setConfirmTarget(null)}
        onConfirm={executeConfirmDelete}
      />
    </div>
  );
}

export default function JadwalPiketPage() {
  return (
    <AppShell>
      <Suspense
        fallback={
          <div className="page">
            <div className="empty">Memuat halaman jadwal pelajaran &amp; guru piket...</div>
          </div>
        }
      >
        <JadwalPiketContent />
      </Suspense>
    </AppShell>
  );
}
