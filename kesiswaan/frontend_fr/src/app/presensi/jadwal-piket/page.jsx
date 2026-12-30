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

const PERIOD_NUMBERS = Array.from({ length: 12 }, (_, i) => i + 1);
const DURATION_PRESETS = [30, 35, 40, 45];

function parseTimeToMinutes(hhmm) {
  if (!hhmm || typeof hhmm !== 'string') return null;
  const parts = hhmm.trim().split(':');
  if (parts.length < 2) return null;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return null;
  }
  return h * 60 + m;
}

function minutesToTimeStr(totalMinutes) {
  const clamped = Math.max(0, Math.min(1439, Math.round(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function addMinutesToTime(hhmm, minutes) {
  const start = parseTimeToMinutes(hhmm);
  if (start === null) return hhmm || '07:00';
  const dur = Math.max(1, Number(minutes) || 40);
  return minutesToTimeStr(start + dur);
}

function diffMinutesBetween(startTime, endTime) {
  const s = parseTimeToMinutes(startTime);
  const e = parseTimeToMinutes(endTime);
  if (s === null || e === null || e <= s) return 0;
  return e - s;
}

function buildPeriodSlots(
  startPeriod,
  endPeriod,
  firstStartTime,
  defaultDuration,
  previousSlots = [],
  preserveCustom = false
) {
  const startP = Math.max(1, Math.min(12, Number(startPeriod) || 1));
  const endP = Math.max(startP, Math.min(12, Number(endPeriod) || startP));
  const fallbackDur = Math.max(5, Math.min(180, Number(defaultDuration) || 40));
  const baseStart = parseTimeToMinutes(firstStartTime) !== null ? firstStartTime : '07:00';

  const prevByPeriod = new Map();
  if (preserveCustom && Array.isArray(previousSlots)) {
    previousSlots.forEach((slot) => {
      prevByPeriod.set(Number(slot.period_number), slot);
    });
  }

  const slots = [];
  let cursor = baseStart;

  for (let p = startP; p <= endP; p += 1) {
    const prev = prevByPeriod.get(p);
    const prevDurNum = Number(prev?.duration_minutes);
    const dur =
      preserveCustom && prev && Number.isFinite(prevDurNum) && prevDurNum >= 5 && prevDurNum <= 180
        ? prevDurNum
        : fallbackDur;

    let slotStart = cursor;
    if (preserveCustom && prev && p > startP) {
      const prevCursorMin = parseTimeToMinutes(cursor);
      const prevSlotStartMin = parseTimeToMinutes(prev.start_time);
      const prevNeighbour = prevByPeriod.get(p - 1);
      const prevNeighbourEndMin = parseTimeToMinutes(prevNeighbour?.end_time);
      if (
        prevCursorMin !== null &&
        prevSlotStartMin !== null &&
        prevNeighbourEndMin !== null &&
        prevSlotStartMin > prevNeighbourEndMin
      ) {
        const gap = prevSlotStartMin - prevNeighbourEndMin;
        slotStart = minutesToTimeStr(prevCursorMin + gap);
      }
    }

    const slotEnd = addMinutesToTime(slotStart, dur);
    slots.push({
      period_number: p,
      duration_minutes: dur,
      start_time: slotStart,
      end_time: slotEnd,
    });
    cursor = slotEnd;
  }

  return slots;
}

function recalculateSlotsFromIndex(slots, changedIndex) {
  const next = slots.map((s) => ({ ...s }));
  for (let j = changedIndex + 1; j < next.length; j += 1) {
    const prevEnd = next[j - 1].end_time;
    if (parseTimeToMinutes(prevEnd) !== null) {
      next[j].start_time = prevEnd;
      const dur = Number(next[j].duration_minutes);
      if (Number.isFinite(dur) && dur >= 5 && dur <= 180) {
        next[j].end_time = addMinutesToTime(prevEnd, dur);
      }
    }
  }
  return next;
}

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

  // Form Jadwal Pelajaran (mendukung rentang JP & durasi per JP)
  const [schedForm, setSchedForm] = useState({
    day_of_week: 1,
    start_period: 1,
    end_period: 1,
    default_duration: 40,
    start_time: '07:00',
    class_name: '',
    subject_code: '',
    teacher_sso_id: '',
    room_name: '',
  });
  const [periodSlots, setPeriodSlots] = useState(() =>
    buildPeriodSlots(1, 1, '07:00', 40)
  );
  const [isSavingSchedule, setIsSavingSchedule] = useState(false);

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

  const handleStartPeriodChange = (rawVal) => {
    const nextStart = Math.max(1, Math.min(12, Number(rawVal) || 1));
    const nextEnd = Math.max(nextStart, Number(schedForm.end_period) || nextStart);
    setSchedForm((p) => ({ ...p, start_period: nextStart, end_period: nextEnd }));
    setPeriodSlots((prev) =>
      buildPeriodSlots(nextStart, nextEnd, schedForm.start_time, schedForm.default_duration, prev, true)
    );
  };

  const handleEndPeriodChange = (rawVal) => {
    const startP = Math.max(1, Number(schedForm.start_period) || 1);
    const nextEnd = Math.max(startP, Math.min(12, Number(rawVal) || startP));
    setSchedForm((p) => ({ ...p, end_period: nextEnd }));
    setPeriodSlots((prev) =>
      buildPeriodSlots(startP, nextEnd, schedForm.start_time, schedForm.default_duration, prev, true)
    );
  };

  const handleFirstStartTimeChange = (val) => {
    setSchedForm((p) => ({ ...p, start_time: val }));
    if (parseTimeToMinutes(val) !== null) {
      setPeriodSlots((prev) =>
        buildPeriodSlots(schedForm.start_period, schedForm.end_period, val, schedForm.default_duration, prev, true)
      );
    }
  };

  const handleDefaultDurationChange = (rawVal) => {
    setSchedForm((p) => ({ ...p, default_duration: rawVal }));
    if (rawVal === '') return;
    const mins = Number(rawVal);
    if (Number.isFinite(mins) && mins >= 5 && mins <= 180) {
      setPeriodSlots(
        buildPeriodSlots(schedForm.start_period, schedForm.end_period, schedForm.start_time, mins, [], false)
      );
    }
  };

  const handleDefaultDurationBlur = () => {
    const mins = Math.max(5, Math.min(180, Number(schedForm.default_duration) || 40));
    if (Number(schedForm.default_duration) !== mins || schedForm.default_duration === '') {
      setSchedForm((p) => ({ ...p, default_duration: mins }));
      setPeriodSlots(
        buildPeriodSlots(schedForm.start_period, schedForm.end_period, schedForm.start_time, mins, [], false)
      );
    }
  };

  const handleApplyDurationPreset = (mins) => {
    setSchedForm((p) => ({ ...p, default_duration: mins }));
    setPeriodSlots(
      buildPeriodSlots(schedForm.start_period, schedForm.end_period, schedForm.start_time, mins, [], false)
    );
  };

  const handleSlotDurationChange = (idx, rawVal) => {
    setPeriodSlots((prev) => {
      const next = prev.map((s) => ({ ...s }));
      if (!next[idx]) return prev;
      next[idx].duration_minutes = rawVal === '' ? '' : rawVal;
      const mins = Number(rawVal);
      if (rawVal !== '' && Number.isFinite(mins) && mins >= 5 && mins <= 180) {
        next[idx].duration_minutes = mins;
        if (parseTimeToMinutes(next[idx].start_time) !== null) {
          next[idx].end_time = addMinutesToTime(next[idx].start_time, mins);
        }
        return recalculateSlotsFromIndex(next, idx);
      }
      return next;
    });
  };

  const handleSlotDurationBlur = (idx) => {
    setPeriodSlots((prev) => {
      const next = prev.map((s) => ({ ...s }));
      if (!next[idx]) return prev;
      const mins = Math.max(5, Math.min(180, Number(next[idx].duration_minutes) || 40));
      next[idx].duration_minutes = mins;
      if (parseTimeToMinutes(next[idx].start_time) !== null) {
        next[idx].end_time = addMinutesToTime(next[idx].start_time, mins);
      }
      return recalculateSlotsFromIndex(next, idx);
    });
  };

  const handleSlotStartTimeChange = (idx, val) => {
    if (idx === 0) {
      setSchedForm((p) => ({ ...p, start_time: val }));
    }
    setPeriodSlots((prev) => {
      const next = prev.map((s) => ({ ...s }));
      if (!next[idx]) return prev;
      next[idx].start_time = val;
      const dur = Number(next[idx].duration_minutes);
      if (parseTimeToMinutes(val) !== null && Number.isFinite(dur) && dur >= 5 && dur <= 180) {
        next[idx].end_time = addMinutesToTime(val, dur);
        return recalculateSlotsFromIndex(next, idx);
      }
      return next;
    });
  };

  const handleSlotEndTimeChange = (idx, val) => {
    setPeriodSlots((prev) => {
      const next = prev.map((s) => ({ ...s }));
      if (!next[idx]) return prev;
      next[idx].end_time = val;
      const diff = diffMinutesBetween(next[idx].start_time, val);
      if (diff > 0) {
        next[idx].duration_minutes = Math.min(180, diff);
        return recalculateSlotsFromIndex(next, idx);
      }
      return next;
    });
  };

  const handleSaveSchedule = async (e) => {
    e.preventDefault();
    if (isReadOnlyRole) return;
    setBanner(null);

    if (!schedForm.class_name || !schedForm.subject_code || !schedForm.teacher_sso_id) {
      setBanner({ type: 'error', message: 'Kelas, Mata Pelajaran, dan Guru Pengampu wajib dipilih.' });
      return;
    }

    for (const slot of periodSlots) {
      const startMin = parseTimeToMinutes(slot.start_time);
      const endMin = parseTimeToMinutes(slot.end_time);
      if (startMin === null || endMin === null || endMin <= startMin) {
        setBanner({
          type: 'error',
          message: `Waktu selesai JP ${slot.period_number} harus lebih besar dari waktu mulai.`,
        });
        return;
      }
    }

    setIsSavingSchedule(true);
    try {
      const subj = subjects.find((s) => s.code === schedForm.subject_code);
      const tch = teachers.find((t) => (t.id || t.teacher_id) === schedForm.teacher_sso_id);
      const subjectName = subj?.name || schedForm.subject_code;
      const teacherName = tch?.full_name || tch?.name || tch?.teacher_name || '';

      let savedCount = 0;
      const failedMsgs = [];

      for (const slot of periodSlots) {
        const res = await lessonPresensiApi.saveSchedule({
          academic_year: academicYear,
          semester,
          day_of_week: Number(schedForm.day_of_week),
          period_number: Number(slot.period_number),
          start_time: slot.start_time,
          end_time: slot.end_time,
          class_name: schedForm.class_name,
          subject_code: schedForm.subject_code,
          subject_name: subjectName,
          teacher_sso_id: schedForm.teacher_sso_id,
          teacher_name: teacherName,
          room_name: schedForm.room_name,
        });
        if (res?.success) {
          savedCount += 1;
        } else {
          failedMsgs.push(`JP ${slot.period_number}: ${res?.error?.message || 'gagal disimpan'}`);
        }
      }

      const firstSlot = periodSlots[0];
      const lastSlot = periodSlots[periodSlots.length - 1];
      const jpRangeText =
        firstSlot.period_number === lastSlot.period_number
          ? `JP ${firstSlot.period_number}`
          : `JP ${firstSlot.period_number}–${lastSlot.period_number}`;
      const timeRangeText = `${firstSlot.start_time}–${lastSlot.end_time}`;

      if (failedMsgs.length === 0) {
        setBanner({
          type: 'success',
          message: `Berhasil menyimpan ${savedCount} slot jadwal (${jpRangeText} · ${timeRangeText}) untuk Kelas ${schedForm.class_name}.`,
        });
      } else if (savedCount > 0) {
        setBanner({
          type: 'warning',
          message: `${savedCount} slot tersimpan, namun sebagian gagal: ${failedMsgs.join('; ')}`,
        });
      } else {
        setBanner({
          type: 'error',
          message: `Gagal menyimpan jadwal pelajaran: ${failedMsgs.join('; ')}`,
        });
      }
      if (savedCount > 0) {
        await loadAll();
      }
    } finally {
      setIsSavingSchedule(false);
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
              title="Atur Slot Jadwal Pelajaran"
              icon={<Clock size={20} weight="duotone" />}
              className="space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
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
                  <label htmlFor="jp-dari" className="label">Dari JP</label>
                  <select
                    id="jp-dari"
                    value={schedForm.start_period}
                    onChange={(e) => handleStartPeriodChange(e.target.value)}
                    className="select"
                  >
                    {PERIOD_NUMBERS.map((n) => (
                      <option key={n} value={n}>JP {n}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="jp-sampai" className="label">Sampai JP</label>
                  <select
                    id="jp-sampai"
                    value={schedForm.end_period}
                    onChange={(e) => handleEndPeriodChange(e.target.value)}
                    className="select"
                  >
                    {PERIOD_NUMBERS.filter((n) => n >= Number(schedForm.start_period)).map((n) => (
                      <option key={n} value={n}>JP {n}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="jp-mulai" className="label">Waktu Mulai</label>
                  <input
                    id="jp-mulai"
                    type="time"
                    value={schedForm.start_time}
                    onChange={(e) => handleFirstStartTimeChange(e.target.value)}
                    className="input"
                  />
                </div>
                <div className="field">
                  <label htmlFor="jp-durasi-default" className="label">Durasi per JP (Menit)</label>
                  <input
                    id="jp-durasi-default"
                    type="number"
                    min="5"
                    max="180"
                    placeholder="Contoh: 40"
                    value={schedForm.default_duration}
                    onChange={(e) => handleDefaultDurationChange(e.target.value)}
                    onBlur={handleDefaultDurationBlur}
                    className="input tabular-nums"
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
                <div className="field sm:col-span-2 lg:col-span-4">
                  <label htmlFor="jp-ruang" className="label">Ruang (Opsional)</label>
                  <input
                    id="jp-ruang"
                    type="text"
                    value={schedForm.room_name}
                    onChange={(e) => setSchedForm((p) => ({ ...p, room_name: e.target.value }))}
                    placeholder="Contoh: R.7A atau Lab IPA"
                    className="input"
                  />
                </div>
              </div>

              {/* Rincian Durasi & Jam per JP */}
              {(() => {
                const totalMinutes = periodSlots.reduce(
                  (acc, s) => acc + (diffMinutesBetween(s.start_time, s.end_time) || Number(s.duration_minutes) || 0),
                  0
                );
                const firstTime = periodSlots[0]?.start_time || schedForm.start_time;
                const lastTime = periodSlots[periodSlots.length - 1]?.end_time || schedForm.start_time;
                return (
                  <div className="rounded-[12px] border border-[#E3E1F0] bg-[#F8F7FD] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold uppercase tracking-wide text-[#5F5B78]">
                          Rincian Durasi &amp; Jam per JP
                        </span>
                        <Badge tone="primary">
                          {periodSlots.length} JP · {firstTime}–{lastTime} · {totalMinutes} menit
                        </Badge>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {DURATION_PRESETS.map((mins) => (
                          <button
                            key={mins}
                            type="button"
                            onClick={() => handleApplyDurationPreset(mins)}
                            className={`btn btn-sm ${
                              Number(schedForm.default_duration) === mins ? 'btn-primary' : 'btn-secondary'
                            }`}
                          >
                            {mins} mnt
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2">
                      {periodSlots.map((slot, idx) => (
                        <div
                          key={slot.period_number}
                          className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end rounded-[10px] border border-[#E3E1F0] bg-white p-3"
                        >
                          <div className="sm:col-span-2 flex items-center h-10">
                            <Badge tone="primary" className="tabular-nums">
                              JP {slot.period_number}
                            </Badge>
                          </div>
                          <div className="field sm:col-span-4">
                            <label htmlFor={`jp-dur-${slot.period_number}`} className="text-xs font-medium text-[#5F5B78]">
                              Durasi (menit)
                            </label>
                            <input
                              id={`jp-dur-${slot.period_number}`}
                              type="number"
                              min="5"
                              max="180"
                              value={slot.duration_minutes}
                              onChange={(e) => handleSlotDurationChange(idx, e.target.value)}
                              onBlur={() => handleSlotDurationBlur(idx)}
                              className="input h-10 text-sm tabular-nums"
                            />
                          </div>
                          <div className="field sm:col-span-3">
                            <label htmlFor={`jp-start-${slot.period_number}`} className="text-xs font-medium text-[#5F5B78]">
                              Waktu Mulai
                            </label>
                            <input
                              id={`jp-start-${slot.period_number}`}
                              type="time"
                              value={slot.start_time}
                              onChange={(e) => handleSlotStartTimeChange(idx, e.target.value)}
                              className="input h-10 text-sm tabular-nums"
                            />
                          </div>
                          <div className="field sm:col-span-3">
                            <label htmlFor={`jp-end-${slot.period_number}`} className="text-xs font-medium text-[#5F5B78]">
                              Waktu Selesai
                            </label>
                            <input
                              id={`jp-end-${slot.period_number}`}
                              type="time"
                              value={slot.end_time}
                              onChange={(e) => handleSlotEndTimeChange(idx, e.target.value)}
                              className="input h-10 text-sm tabular-nums"
                            />
                          </div>
                        </div>
                      ))}
                    </div>

                    <p className="text-xs text-[#5F5B78] m-0">
                      Setiap JP dapat diatur durasi dan waktu mulainya secara terpisah (misalnya jika ada jeda istirahat di antara dua JP).
                    </p>
                  </div>
                );
              })()}

              <div className="actions justify-end">
                <Button
                  type="submit"
                  variant="primary"
                  loading={isSavingSchedule}
                  startIcon={<Plus size={16} weight="duotone" />}
                >
                  {periodSlots.length > 1
                    ? `Simpan ${periodSlots.length} Slot Jadwal`
                    : 'Simpan Jadwal'}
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
                            {dayNameFromNumber(s.day_of_week)} · JP {s.period_number} ({s.start_time}-{s.end_time}
                            {diffMinutesBetween(s.start_time, s.end_time) > 0
                              ? ` · ${diffMinutesBetween(s.start_time, s.end_time)} mnt`
                              : ''}
                            )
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
