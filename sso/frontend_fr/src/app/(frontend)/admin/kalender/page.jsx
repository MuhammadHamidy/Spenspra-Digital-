'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CalendarCheck, Plus } from '@phosphor-icons/react';
import { useAuth } from '@/lib/features/auth/presentation/useAuth';
import { getRole } from '@/lib/access/portalAccess';
import { accountApiAdapter } from '@/lib/features/auth/infrastructure/accountApiAdapter';
import TimeFrameCalendar, { toDateStr } from '@/components/TimeFrameCalendar';
import { Badge, Button, PageHeader, Panel } from '@/components/ui';
import {
  AUDIENCE_LABEL_MAP,
  CALENDAR_AUDIENCES,
  CALENDAR_CATEGORIES,
  CATEGORY_LABEL_MAP,
  calendarApi,
  defaultIsNonEffective,
  toCalendarCardEvent,
} from '@/lib/features/calendar/calendarApi';

const ALLOWED_ROLES = new Set(['ADMIN']);

export default function AdminKalenderPendidikanPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const role = getRole(user);
  const canManage = ALLOWED_ROLES.has(role);

  const [period, setPeriod] = useState(null);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);

  // Semester & Effective Weeks verification state
  const [semStart, setSemStart] = useState('');
  const [semEnd, setSemEnd] = useState('');
  const [schoolDaysPerWeek, setSchoolDaysPerWeek] = useState(5);
  const [weekOverrides, setWeekOverrides] = useState({});
  const [weekOverrideReasons, setWeekOverrideReasons] = useState({});
  const [ewInfo, setEwInfo] = useState(null);
  const [loadingEw, setLoadingEw] = useState(false);
  const [verifyingCal, setVerifyingCal] = useState(false);
  const [showWeeksTable, setShowWeeksTable] = useState(true);
  const [ewError, setEwError] = useState('');

  // Create / Edit modal state
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState('');
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(() => {
    const today = toDateStr(new Date());
    return {
      title: '',
      category: 'KEGIATAN',
      audience: 'ALL',
      start_date: today,
      end_date: today,
      is_all_day: true,
      is_non_effective: false,
      start_time: '07:30',
      end_time: '11:30',
      location: '',
      description: '',
    };
  });

  // Detail modal state
  const [detailEvent, setDetailEvent] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const buildCalendarEventsPayload = useCallback(
    (evList) =>
      (Array.isArray(evList) ? evList : []).map((ev) => {
        const cat = String(ev.category || 'KEGIATAN').toUpperCase();
        const isNonEff =
          typeof ev.is_non_effective === 'boolean'
            ? ev.is_non_effective
            : defaultIsNonEffective(cat);
        return {
          title: ev.title || '',
          category: cat,
          start_date: String(ev.start_date || '').slice(0, 10),
          end_date: String(ev.end_date || ev.start_date || '').slice(0, 10),
          is_non_effective: isNonEff,
        };
      }),
    []
  );

  const runPreviewEffectiveWeeks = useCallback(
    async ({ startDate, endDate, schoolDays, evList, overrides, overrideReasons, ay, sem }) => {
      if (!startDate || !endDate || endDate < startDate) {
        return;
      }
      setLoadingEw(true);
      setEwError('');
      try {
        const data = await calendarApi.previewEffectiveWeeks({
          academic_year: ay || '',
          semester: sem || '',
          start_date: startDate,
          end_date: endDate,
          school_days_per_week: Number(schoolDays) || 5,
          events: buildCalendarEventsPayload(evList),
          week_overrides: overrides || {},
          week_override_reasons: overrideReasons || {},
        });
        if (data) {
          setEwInfo((prev) => ({
            ...data,
            calendar_verified: prev?.calendar_verified || false,
            verified_by_name: prev?.verified_by_name || '',
            verified_at: prev?.verified_at || null,
          }));
        }
      } catch (err) {
        setEwError(err?.message || 'Gagal menghitung rincian minggu efektif.');
      } finally {
        setLoadingEw(false);
      }
    },
    [buildCalendarEventsPayload]
  );

  const loadCalendar = useCallback(async () => {
    setLoading(true);
    try {
      const [evList, periodInfo] = await Promise.all([
        calendarApi.listEvents(),
        accountApiAdapter.getAcademicPeriod().catch(() => null),
      ]);
      setEvents(evList);
      if (periodInfo) setPeriod(periodInfo);

      const ay = periodInfo?.year || '';
      const sem = periodInfo?.semester || '';
      const fallbackStart = String(periodInfo?.startDate || periodInfo?.start_date || '').slice(0, 10);
      const fallbackEnd = String(periodInfo?.endDate || periodInfo?.end_date || '').slice(0, 10);

      try {
        const ew = await calendarApi.getEffectiveWeeks({ academicYear: ay, semester: sem });
        if (ew) {
          setEwInfo(ew);
          const initStart = String(ew.result?.start_date || fallbackStart || '').slice(0, 10);
          const initEnd = String(ew.result?.end_date || fallbackEnd || '').slice(0, 10);
          const initDays = Number(ew.result?.school_days_per_week) || 5;
          setSemStart(initStart);
          setSemEnd(initEnd);
          setSchoolDaysPerWeek(initDays);
          setWeekOverrides(ew.week_overrides || {});
          setWeekOverrideReasons(ew.week_override_reasons || {});
        }
      } catch {
        setSemStart(fallbackStart);
        setSemEnd(fallbackEnd);
      }
    } catch (err) {
      setBanner({ type: 'error', message: err?.message || 'Gagal memuat kalender pendidikan.' });
    } finally {
      setLoading(false);
    }
  }, []);

  const handleToggleWeekOverride = (week, targetEffective) => {
    const key = week.start_date;
    const nextOverrides = { ...weekOverrides, [key]: targetEffective };
    const nextReasons = { ...weekOverrideReasons };
    if (!targetEffective && !nextReasons[key]) {
      nextReasons[key] = week.reasons?.[0] || 'Diatur tidak efektif oleh admin';
    }
    setWeekOverrides(nextOverrides);
    setWeekOverrideReasons(nextReasons);
    runPreviewEffectiveWeeks({
      startDate: semStart,
      endDate: semEnd,
      schoolDays: schoolDaysPerWeek,
      evList: events,
      overrides: nextOverrides,
      overrideReasons: nextReasons,
      ay: period?.year,
      sem: period?.semester,
    });
  };

  const handleResetWeekOverride = (week) => {
    const key = week.start_date;
    const nextOverrides = { ...weekOverrides };
    const nextReasons = { ...weekOverrideReasons };
    delete nextOverrides[key];
    delete nextReasons[key];
    setWeekOverrides(nextOverrides);
    setWeekOverrideReasons(nextReasons);
    runPreviewEffectiveWeeks({
      startDate: semStart,
      endDate: semEnd,
      schoolDays: schoolDaysPerWeek,
      evList: events,
      overrides: nextOverrides,
      overrideReasons: nextReasons,
      ay: period?.year,
      sem: period?.semester,
    });
  };

  const handleSaveCalendarReview = async (status = 'VERIFIED') => {
    if (!semStart || !semEnd) {
      setBanner({ type: 'error', message: 'Tanggal awal dan tanggal akhir semester wajib diisi.' });
      return;
    }
    if (semEnd < semStart) {
      setBanner({ type: 'error', message: 'Tanggal akhir semester tidak boleh sebelum tanggal awal.' });
      return;
    }
    setVerifyingCal(true);
    setBanner(null);
    setEwError('');
    try {
      const saved = await calendarApi.saveAndVerifyCalendar({
        academic_year: period?.year || '2026/2027',
        semester: period?.semester || 'GANJIL',
        start_date: semStart,
        end_date: semEnd,
        school_days_per_week: Number(schoolDaysPerWeek) || 5,
        status,
        events: buildCalendarEventsPayload(events),
        week_overrides: weekOverrides,
        week_override_reasons: weekOverrideReasons,
      });
      if (saved) {
        setEwInfo(saved);
        setWeekOverrides(saved.week_overrides || weekOverrides);
        setWeekOverrideReasons(saved.week_override_reasons || weekOverrideReasons);
      }
      setBanner({
        type: 'success',
        message:
          status === 'VERIFIED'
            ? `Kalender pendidikan diverifikasi (${saved?.result?.effective_weeks || 0} minggu efektif). Perangkat Ajar kini memakai angka ini.`
            : 'Draf pengaturan kalender semester berhasil disimpan.',
      });
    } catch (err) {
      setEwError(err?.message || 'Gagal menyimpan & memverifikasi kalender.');
      setBanner({ type: 'error', message: err?.message || 'Gagal menyimpan & memverifikasi kalender.' });
    } finally {
      setVerifyingCal(false);
    }
  };

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace('/login?app=admin');
      return;
    }
    if (!authLoading && user && canManage) {
      loadCalendar();
    } else if (!authLoading && user) {
      setLoading(false);
    }
  }, [authLoading, user, canManage, router, loadCalendar]);

  const calendarCards = useMemo(() => events.map(toCalendarCardEvent), [events]);

  const openCreateModal = (presetDate) => {
    const today = presetDate || toDateStr(new Date());
    setEditingId('');
    setForm({
      title: '',
      category: 'KEGIATAN',
      audience: 'ALL',
      start_date: today,
      end_date: today,
      is_all_day: true,
      is_non_effective: false,
      start_time: '07:30',
      end_time: '11:30',
      location: '',
      description: '',
    });
    setFormOpen(true);
  };

  const openEditModal = (ev) => {
    const raw = ev?.raw || ev;
    const cat = String(raw.category || 'KEGIATAN').toUpperCase();
    const isNonEff =
      typeof raw.is_non_effective === 'boolean'
        ? raw.is_non_effective
        : defaultIsNonEffective(cat);
    setDetailEvent(null);
    setEditingId(raw.id);
    setForm({
      title: raw.title || '',
      category: cat,
      audience: raw.audience || 'ALL',
      start_date: raw.start_date || toDateStr(new Date()),
      end_date: raw.end_date || raw.start_date || toDateStr(new Date()),
      is_all_day: Boolean(raw.is_all_day),
      is_non_effective: isNonEff,
      start_time: raw.start_time || '07:30',
      end_time: raw.end_time || '11:30',
      location: raw.location || '',
      description: raw.description || '',
    });
    setFormOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setBanner(null);
    try {
      const payload = {
        ...form,
        end_date: form.end_date || form.start_date,
        academic_year: period?.year || '',
        semester: period?.semester || '',
      };
      if (editingId) {
        await calendarApi.updateEvent(editingId, payload);
        setBanner({ type: 'success', message: 'Agenda kalender pendidikan berhasil diperbarui.' });
      } else {
        await calendarApi.createEvent(payload);
        setBanner({
          type: 'success',
          message: 'Kegiatan baru berhasil ditambahkan ke Kalender Pendidikan dan langsung terlihat oleh Guru/Siswa sesuai sasaran.',
        });
      }
      setFormOpen(false);
      await loadCalendar();
    } catch (err) {
      setBanner({ type: 'error', message: err?.message || 'Gagal menyimpan kegiatan.' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (raw) => {
    if (!raw?.id || deleting) return;
    if (!window.confirm(`Hapus agenda "${raw.title}" dari Kalender Pendidikan?`)) return;
    setDeleting(true);
    setBanner(null);
    try {
      await calendarApi.deleteEvent(raw.id);
      setDetailEvent(null);
      setBanner({ type: 'success', message: 'Agenda berhasil dihapus.' });
      await loadCalendar();
    } catch (err) {
      setBanner({ type: 'error', message: err?.message || 'Gagal menghapus agenda.' });
    } finally {
      setDeleting(false);
    }
  };

  if (authLoading || (!user && loading)) {
    return (
      <div className="page">
        <div className="empty">Memuat Manajemen Kalender Pendidikan...</div>
      </div>
    );
  }

  if (!canManage) {
    return (
      <div className="page">
        <Panel
          title="Akses Khusus Admin & Kepala Sekolah"
          subtitle="Silakan lihat Kalender Pendidikan melalui Portal Siswa atau Portal Guru Anda."
          icon={<CalendarCheck size={20} weight="duotone" />}
          className="max-w-lg mx-auto"
        />
      </div>
    );
  }

  return (
    <div className="page space-y-6">
      <PageHeader
        badge="Kalender Pendidikan"
        category="kalender"
        metaBadges={
          period?.year
            ? [{ label: `T.A ${period.year}${period.semester ? ` · ${period.semester}` : ''}`, category: 'data' }]
            : []
        }
        title="Kalender Pendidikan Sekolah"
        keyword="Kalender Pendidikan"
        subtitle="Kelola agenda kegiatan, jadwal ujian, hari libur, rapat guru & kegiatan siswa SMPN 1 Prambon."
        actions={
          <Button
            variant="primary"
            size="sm"
            onClick={() => openCreateModal()}
            startIcon={<Plus size={16} weight="bold" aria-hidden="true" />}
          >
            Tambah Kegiatan
          </Button>
        }
      />

      {banner && (
        <div
          className={`alert ${banner.type === 'success' ? 'alert-success' : 'alert-danger'} flex items-center justify-between gap-3`}
        >
          <span>{banner.message}</span>
          <Button variant="ghost" size="sm" onClick={() => setBanner(null)} className="shrink-0">
            Tutup
          </Button>
        </div>
      )}

      <Panel
        title="Pengaturan Semester & Verifikasi Minggu Efektif"
        subtitle="Atur tanggal awal dan akhir semester, periksa rincian per bulan (default: >= 3 hari tidak efektif dari 5 hari sekolah = 1 minggu tidak efektif; bisa diubah per minggu oleh admin), lalu klik Verifikasi Kalender."
        icon={<CalendarCheck size={20} weight="duotone" />}
        actions={
          <Badge tone={ewInfo?.calendar_verified ? 'success' : 'warning'}>
            {ewInfo?.calendar_verified ? 'Terverifikasi' : 'Belum Diverifikasi'}
          </Badge>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <div className="field">
              <label className="label required">Tanggal Awal Semester</label>
              <input
                type="date"
                className="input"
                value={semStart}
                onChange={(e) => {
                  const next = e.target.value;
                  setSemStart(next);
                  runPreviewEffectiveWeeks({
                    startDate: next,
                    endDate: semEnd,
                    schoolDays: schoolDaysPerWeek,
                    evList: events,
                    overrides: weekOverrides,
                    overrideReasons: weekOverrideReasons,
                    ay: period?.year,
                    sem: period?.semester,
                  });
                }}
              />
            </div>

            <div className="field">
              <label className="label required">Tanggal Akhir Semester</label>
              <input
                type="date"
                className="input"
                min={semStart || undefined}
                value={semEnd}
                onChange={(e) => {
                  const next = e.target.value;
                  setSemEnd(next);
                  runPreviewEffectiveWeeks({
                    startDate: semStart,
                    endDate: next,
                    schoolDays: schoolDaysPerWeek,
                    evList: events,
                    overrides: weekOverrides,
                    overrideReasons: weekOverrideReasons,
                    ay: period?.year,
                    sem: period?.semester,
                  });
                }}
              />
            </div>

            <div className="field">
              <label className="label">Hari Sekolah / Minggu</label>
              <select
                className="select"
                value={schoolDaysPerWeek}
                onChange={(e) => {
                  const next = Number(e.target.value) || 5;
                  setSchoolDaysPerWeek(next);
                  runPreviewEffectiveWeeks({
                    startDate: semStart,
                    endDate: semEnd,
                    schoolDays: next,
                    evList: events,
                    overrides: weekOverrides,
                    overrideReasons: weekOverrideReasons,
                    ay: period?.year,
                    sem: period?.semester,
                  });
                }}
              >
                <option value={5}>5 Hari (Senin – Jumat)</option>
                <option value={6}>6 Hari (Senin – Sabtu)</option>
              </select>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={loadingEw || verifyingCal || !semStart || !semEnd}
                onClick={() =>
                  runPreviewEffectiveWeeks({
                    startDate: semStart,
                    endDate: semEnd,
                    schoolDays: schoolDaysPerWeek,
                    evList: events,
                    overrides: weekOverrides,
                    overrideReasons: weekOverrideReasons,
                    ay: period?.year,
                    sem: period?.semester,
                  })
                }
              >
                {loadingEw ? 'Menghitung...' : 'Hitung Ulang'}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={verifyingCal || !semStart || !semEnd}
                onClick={() => handleSaveCalendarReview('DRAFT')}
              >
                Simpan Draf
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={verifyingCal || !semStart || !semEnd}
                loading={verifyingCal}
                onClick={() => handleSaveCalendarReview('VERIFIED')}
              >
                Verifikasi Kalender
              </Button>
            </div>
          </div>

          {ewError && <div className="alert alert-danger text-xs">{ewError}</div>}

          {ewInfo?.calendar_verified && ewInfo?.verified_by_name && (
            <p className="list-meta m-0">
              Terakhir diverifikasi oleh <strong>{ewInfo.verified_by_name}</strong>
              {ewInfo.verified_at ? ` pada ${String(ewInfo.verified_at).slice(0, 10)}` : ''}.
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="kv-panel">
              <span className="list-meta block">Total Minggu Kalender</span>
              <strong className="text-xl">{ewInfo?.result?.total_weeks ?? 0} minggu</strong>
            </div>
            <div className="kv-panel">
              <span className="list-meta block">Minggu Tidak Efektif</span>
              <strong className="text-xl text-[var(--warning)]">
                {ewInfo?.result?.non_effective_weeks ?? 0} minggu
              </strong>
            </div>
            <div className="kv-panel">
              <span className="list-meta block">Minggu Efektif</span>
              <strong className="text-xl text-[var(--success)]">
                {ewInfo?.result?.effective_weeks ?? 0} minggu
              </strong>
            </div>
          </div>

          {/* Rincian per Bulan */}
          {Array.isArray(ewInfo?.result?.monthly) && ewInfo.result.monthly.length > 0 ? (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Bulan</th>
                    <th className="text-center">Jumlah Minggu</th>
                    <th>Minggu Tidak Efektif &amp; Alasannya</th>
                    <th className="text-center">Minggu Efektif</th>
                  </tr>
                </thead>
                <tbody>
                  {ewInfo.result.monthly.map((m) => (
                    <tr key={`${m.year}-${m.month}`}>
                      <td className="font-medium">
                        {m.month_name} {m.year}
                      </td>
                      <td className="text-center">{m.total_weeks}</td>
                      <td>
                        <span className="font-semibold">{m.non_effective_weeks}</span>
                        {Array.isArray(m.non_effective_reasons) && m.non_effective_reasons.length > 0 ? (
                          <span className="list-meta ml-2">
                            ({m.non_effective_reasons.join('; ')})
                          </span>
                        ) : m.non_effective_weeks === 0 ? (
                          <span className="list-meta ml-2">(Tidak ada)</span>
                        ) : null}
                      </td>
                      <td className="text-center font-semibold text-[var(--success)]">
                        {m.effective_weeks}
                      </td>
                    </tr>
                  ))}
                  <tr>
                    <td className="font-bold">Total Semester</td>
                    <td className="text-center font-bold">{ewInfo.result.total_weeks}</td>
                    <td className="font-bold">{ewInfo.result.non_effective_weeks}</td>
                    <td className="text-center font-bold text-[var(--success)]">
                      {ewInfo.result.effective_weeks}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty">
              Isi tanggal awal dan akhir semester lalu klik <strong>Hitung Ulang</strong> untuk melihat rincian per bulan.
            </div>
          )}

          {/* Daftar Override per Minggu */}
          {Array.isArray(ewInfo?.result?.weeks) && ewInfo.result.weeks.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="list-title m-0">
                  Pengaturan Manual per Minggu (Override Admin)
                </p>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowWeeksTable((v) => !v)}
                >
                  {showWeeksTable ? 'Sembunyikan Daftar Minggu' : 'Tampilkan Daftar Minggu'}
                </Button>
              </div>
              {showWeeksTable && (
                <div className="table-wrap">
                  <table className="table text-xs">
                    <thead>
                      <tr>
                        <th>Pekan</th>
                        <th>Bulan</th>
                        <th>Rentang Tanggal</th>
                        <th className="text-center">Hari Libur / Sekolah</th>
                        <th>Status &amp; Alasan</th>
                        <th className="text-right">Aksi Admin</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ewInfo.result.weeks.map((wk) => {
                        const isPartial = wk.non_effective_days > 0 && wk.non_effective_days < 3;
                        const hasOverride = Object.prototype.hasOwnProperty.call(
                          weekOverrides,
                          wk.start_date
                        );
                        return (
                          <tr key={wk.start_date}>
                            <td>Ke-{wk.week_index}</td>
                            <td>
                              {wk.month_name} (M{wk.week_of_month})
                            </td>
                            <td>
                              {wk.start_date} s.d. {wk.end_date}
                            </td>
                            <td className="text-center">
                              {wk.non_effective_days}/{wk.school_days} hari
                              {isPartial && (
                                <span className="ml-1.5 text-[10px] font-semibold text-[var(--warning)]">
                                  (sebagian)
                                </span>
                              )}
                            </td>
                            <td>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <Badge tone={wk.is_effective ? 'success' : 'warning'}>
                                  {wk.is_effective ? 'Efektif' : 'Tidak Efektif'}
                                </Badge>
                                {hasOverride && (
                                  <Badge tone="primary">Override Admin</Badge>
                                )}
                                {!wk.is_effective && wk.primary_reason && (
                                  <span className="list-meta">{wk.primary_reason}</span>
                                )}
                                {wk.is_effective && wk.reasons?.length > 0 && (
                                  <span className="list-meta">
                                    Catatan: {wk.reasons.join(', ')}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="text-right">
                              <div className="inline-flex flex-wrap justify-end gap-1">
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => handleToggleWeekOverride(wk, !wk.is_effective)}
                                >
                                  {wk.is_effective ? 'Jadikan Tidak Efektif' : 'Jadikan Efektif'}
                                </Button>
                                {hasOverride && (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => handleResetWeekOverride(wk)}
                                  >
                                    Reset
                                  </Button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </Panel>

      <TimeFrameCalendar
        title=""
        subtitle=""
        events={calendarCards}
        categories={CALENDAR_CATEGORIES}
        initialView="weekly"
        canCreate={false}
        onSelectEvent={(card) => setDetailEvent(card.raw)}
        loading={loading}
        emptyMessage="Belum ada agenda pada tanggal ini. Klik '+ Tambah Kegiatan' untuk menambahkan jadwal baru."
      />

      {/* Modal Tambah / Edit Kegiatan */}
      {formOpen && (
        <div className="modal-overlay">
          <form onSubmit={handleSave} className="modal modal-lg">
            <div className="modal-head">
              <h3 className="modal-title">
                {editingId ? 'Sunting Agenda Kalender' : 'Tambah Agenda Kalender Pendidikan'}
              </h3>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setFormOpen(false)}
              >
                Tutup
              </Button>
            </div>

            <div className="modal-body">
              <div className="form">
                <div className="field field-full">
                  <label className="label required">Judul Kegiatan</label>
                  <input
                    type="text"
                    required
                    value={form.title}
                    onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                    placeholder="Contoh: Penilaian Sumatif Akhir Semester Ganjil"
                    className="input"
                  />
                </div>

                <div className="field">
                  <label className="label required">Kategori</label>
                  <select
                    value={form.category}
                    onChange={(e) => {
                      const nextCat = e.target.value;
                      setForm((p) => ({
                        ...p,
                        category: nextCat,
                        is_non_effective: defaultIsNonEffective(nextCat),
                      }));
                    }}
                    className="select"
                  >
                    {CALENDAR_CATEGORIES.map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label className="label required">Sasaran Tampil</label>
                  <select
                    value={form.audience}
                    onChange={(e) => setForm((p) => ({ ...p, audience: e.target.value }))}
                    className="select"
                  >
                    {CALENDAR_AUDIENCES.map((a) => (
                      <option key={a.key} value={a.key}>
                        {a.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label className="label required">Tanggal Mulai</label>
                  <input
                    type="date"
                    required
                    value={form.start_date}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        start_date: e.target.value,
                        end_date: p.end_date < e.target.value ? e.target.value : p.end_date,
                      }))
                    }
                    className="input"
                  />
                </div>

                <div className="field">
                  <label className="label required">Tanggal Selesai</label>
                  <input
                    type="date"
                    required
                    min={form.start_date}
                    value={form.end_date}
                    onChange={(e) => setForm((p) => ({ ...p, end_date: e.target.value }))}
                    className="input"
                  />
                </div>

                <div className="field field-full">
                  <label className="label">Mengurangi hari efektif?</label>
                  <div className="flex flex-wrap items-center gap-4 pt-1">
                    <label className="check">
                      <input
                        type="radio"
                        name="is_non_effective"
                        checked={form.is_non_effective === true}
                        onChange={() => setForm((p) => ({ ...p, is_non_effective: true }))}
                      />
                      <span>Ya (mengurangi hari efektif pembelajaran)</span>
                    </label>
                    <label className="check">
                      <input
                        type="radio"
                        name="is_non_effective"
                        checked={form.is_non_effective === false}
                        onChange={() => setForm((p) => ({ ...p, is_non_effective: false }))}
                      />
                      <span>Tidak (pembelajaran tetap berjalan)</span>
                    </label>
                  </div>
                  <p className="hint m-0">
                    Default: <strong>Ya</strong> untuk Hari Libur &amp; Cuti, <strong>Tidak</strong> untuk kategori lain. Admin dapat mengubahnya.
                  </p>
                </div>

                <div className="field field-full">
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={form.is_all_day}
                      onChange={(e) => setForm((p) => ({ ...p, is_all_day: e.target.checked }))}
                    />
                    <span>Kegiatan sepanjang hari (tanpa jam spesifik)</span>
                  </label>
                </div>

                {!form.is_all_day && (
                  <>
                    <div className="field">
                      <label className="label required">Jam Mulai (WIB)</label>
                      <input
                        type="time"
                        required
                        value={form.start_time}
                        onChange={(e) => setForm((p) => ({ ...p, start_time: e.target.value }))}
                        className="input"
                      />
                    </div>
                    <div className="field">
                      <label className="label required">Jam Selesai (WIB)</label>
                      <input
                        type="time"
                        required
                        value={form.end_time}
                        onChange={(e) => setForm((p) => ({ ...p, end_time: e.target.value }))}
                        className="input"
                      />
                    </div>
                  </>
                )}

                <div className="field field-full">
                  <label className="label">Lokasi / Keterangan Singkat</label>
                  <input
                    type="text"
                    value={form.location}
                    onChange={(e) => setForm((p) => ({ ...p, location: e.target.value }))}
                    placeholder="Contoh: Aula Sekolah / Semua Ruang Kelas"
                    className="input"
                  />
                </div>

                <div className="field field-full">
                  <label className="label">Deskripsi Kegiatan</label>
                  <textarea
                    rows={3}
                    value={form.description}
                    onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                    placeholder="Rincian agenda, perlengkapan siswa/guru, atau catatan penting..."
                    className="textarea"
                  />
                </div>
              </div>
            </div>

            <div className="modal-foot">
              <Button
                variant="secondary"
                onClick={() => setFormOpen(false)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={saving}
                loading={saving}
              >
                {saving ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Terbitkan ke Kalender'}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Detail Agenda */}
      {detailEvent && (
        <div
          className="modal-overlay"
          onClick={() => setDetailEvent(null)}
        >
          <div
            className="modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-head">
              <div className="space-y-1">
                <div className="flex flex-wrap gap-1.5">
                  <Badge category="kalender">
                    {CATEGORY_LABEL_MAP[detailEvent.category] || detailEvent.category}
                  </Badge>
                  <Badge category="data">
                    {AUDIENCE_LABEL_MAP[detailEvent.audience] || detailEvent.audience}
                  </Badge>
                  <Badge tone={detailEvent.is_non_effective ? 'warning' : 'success'}>
                    {detailEvent.is_non_effective ? 'Mengurangi hari efektif' : 'Tidak mengurangi hari efektif'}
                  </Badge>
                </div>
                <h3 className="modal-title">{detailEvent.title}</h3>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setDetailEvent(null)}
                className="shrink-0"
              >
                Tutup
              </Button>
            </div>

            <div className="modal-body space-y-2">
              <p className="list-meta">
                Tanggal:{' '}
                <strong>
                  {detailEvent.start_date}
                  {detailEvent.end_date && detailEvent.end_date !== detailEvent.start_date
                    ? ` s.d. ${detailEvent.end_date}`
                    : ''}
                </strong>
              </p>
              <p className="list-meta">
                Waktu:{' '}
                <strong>
                  {detailEvent.is_all_day
                    ? 'Sepanjang Hari'
                    : `${detailEvent.start_time || '07:00'} – ${detailEvent.end_time || 'Selesai'} WIB`}
                </strong>
              </p>
              {detailEvent.location && (
                <p className="list-meta">
                  Lokasi: <strong>{detailEvent.location}</strong>
                </p>
              )}
              {detailEvent.description && (
                <div className="kv-panel whitespace-pre-wrap">
                  {detailEvent.description}
                </div>
              )}
            </div>

            <div className="modal-foot">
              <Button
                variant="danger"
                disabled={deleting}
                loading={deleting}
                onClick={() => handleDelete(detailEvent)}
              >
                {deleting ? 'Menghapus...' : 'Hapus'}
              </Button>
              <Button
                variant="primary"
                onClick={() => openEditModal(detailEvent)}
              >
                Sunting Agenda
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
