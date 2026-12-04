'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { attendanceApi } from '@/lib/attendanceApi';
import { tokenStorage } from '@/lib/common/tokenStorage';
import { getSchoolAcademicPeriod } from '@/lib/academicPeriod';
import {
  SCHOOL_DAYS,
  dayNameFromNumber,
  lessonPresensiApi,
} from '@/lib/features/lessonPresensi/lessonPresensiApi';

function JadwalPiketContent() {
  const [currentUser, setCurrentUser] = useState(null);
  const initialPeriod = getSchoolAcademicPeriod();
  const [academicYear, setAcademicYear] = useState(initialPeriod.year || '2026/2027');
  const [semester, setSemester] = useState(initialPeriod.semester || 'GANJIL');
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
    const period = getSchoolAcademicPeriod();
    if (period?.year) setAcademicYear(period.year);
    if (period?.semester) setSemester(period.semester);

    const token = tokenStorage.getToken();
    const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080/api';

    Promise.all([
      attendanceApi.getClasses(),
      attendanceApi.getCourses(),
      fetch(`${apiBase}/school/teachers`, {
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      })
        .then((r) => r.json())
        .catch(() => ({ success: false })),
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

  const handleDeleteSchedule = async (id) => {
    if (isReadOnlyRole) return;
    const res = await lessonPresensiApi.deleteSchedule(id);
    if (res?.success) {
      await loadAll();
    }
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

  const handleDeleteDuty = async (id) => {
    if (isReadOnlyRole) return;
    const res = await lessonPresensiApi.deleteDutySchedule(id);
    if (res?.success) {
      await loadAll();
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <section className="rounded-xl border border-neutral-300 bg-white p-5 sm:p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-primary-100 text-primary-800 border border-primary-300">
            Pengaturan Kurikulum &amp; Piket
          </span>
          <h1 className="text-xl sm:text-2xl font-bold text-neutral-1000">
            Jadwal Pelajaran Per Jam &amp; Guru Piket Harian
          </h1>
          <p className="text-xs text-neutral-700">
            Plotting jadwal mengajar Senin–Sabtu (sinkron dengan Portal Siswa &amp; Guru) serta daftar Guru Piket pengganti harian.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setTab('schedules')}
            className={`px-3.5 py-2 rounded-md text-xs font-bold cursor-pointer ${
              tab === 'schedules'
                ? 'bg-primary-500 text-white'
                : 'bg-neutral-100 text-neutral-700 border border-neutral-300'
            }`}
          >
            Jadwal Mapel ({schedules.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('duty')}
            className={`px-3.5 py-2 rounded-md text-xs font-bold cursor-pointer ${
              tab === 'duty'
                ? 'bg-primary-500 text-white'
                : 'bg-neutral-100 text-neutral-700 border border-neutral-300'
            }`}
          >
            Jadwal Guru Piket ({dutyList.length})
          </button>
        </div>
      </section>

      {banner && (
        <div
          className={`rounded-lg border px-4 py-3 text-xs font-semibold flex items-center justify-between ${
            banner.type === 'success'
              ? 'border-success-300 bg-success-50 text-success-800'
              : 'border-[#E6B8B3] bg-danger-50 text-danger-500'
          }`}
        >
          <span>{banner.message}</span>
          <button type="button" onClick={() => setBanner(null)} className="underline text-[11px] font-bold cursor-pointer">
            Tutup
          </button>
        </div>
      )}

      {tab === 'schedules' && (
        <div className="space-y-5">
          {!isReadOnlyRole && (
            <form onSubmit={handleSaveSchedule} className="rounded-lg border border-neutral-300 bg-white p-5 shadow-xs space-y-4">
              <h2 className="text-sm font-bold text-neutral-1000">Tambah / Perbarui Slot Jadwal Pelajaran</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">Hari</label>
                  <select
                    value={schedForm.day_of_week}
                    onChange={(e) => setSchedForm((p) => ({ ...p, day_of_week: Number(e.target.value) }))}
                    className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold"
                  >
                    {SCHOOL_DAYS.map((d) => (
                      <option key={d.value} value={d.value}>{d.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">Jam Ke-</label>
                  <input
                    type="number"
                    min="1"
                    max="12"
                    value={schedForm.period_number}
                    onChange={(e) => setSchedForm((p) => ({ ...p, period_number: Number(e.target.value) }))}
                    className="w-full rounded-md border border-neutral-300 px-3 py-2 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">Waktu Mulai</label>
                  <input
                    type="time"
                    value={schedForm.start_time}
                    onChange={(e) => setSchedForm((p) => ({ ...p, start_time: e.target.value }))}
                    className="w-full rounded-md border border-neutral-300 px-3 py-2 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">Waktu Selesai</label>
                  <input
                    type="time"
                    value={schedForm.end_time}
                    onChange={(e) => setSchedForm((p) => ({ ...p, end_time: e.target.value }))}
                    className="w-full rounded-md border border-neutral-300 px-3 py-2 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">Kelas</label>
                  <select
                    value={schedForm.class_name}
                    onChange={(e) => setSchedForm((p) => ({ ...p, class_name: e.target.value }))}
                    className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold"
                  >
                    {classes.map((c) => (
                      <option key={c} value={c}>Kelas {c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">Mata Pelajaran</label>
                  <select
                    value={schedForm.subject_code}
                    onChange={(e) => setSchedForm((p) => ({ ...p, subject_code: e.target.value }))}
                    className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold"
                  >
                    {subjects.map((s) => (
                      <option key={s.code} value={s.code}>{s.name} ({s.code})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">Guru Pengampu</label>
                  <select
                    value={schedForm.teacher_sso_id}
                    onChange={(e) => setSchedForm((p) => ({ ...p, teacher_sso_id: e.target.value }))}
                    className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold"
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
                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">Ruang (Opsional)</label>
                  <input
                    type="text"
                    value={schedForm.room_name}
                    onChange={(e) => setSchedForm((p) => ({ ...p, room_name: e.target.value }))}
                    placeholder="Contoh: R.7A / Lab IPA"
                    className="w-full rounded-md border border-neutral-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <button type="submit" className="px-4 py-2 rounded-md bg-primary-500 text-xs font-bold text-white hover:bg-primary-700 cursor-pointer">
                  Simpan Jadwal
                </button>
              </div>
            </form>
          )}

          <section className="rounded-lg border border-neutral-300 bg-white p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-bold text-neutral-1000">Daftar Jadwal Pelajaran</h2>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={filterDay}
                  onChange={(e) => setFilterDay(Number(e.target.value))}
                  className="rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold"
                >
                  <option value={0}>Semua Hari</option>
                  {SCHOOL_DAYS.map((d) => (
                    <option key={d.value} value={d.value}>{d.label}</option>
                  ))}
                </select>
                <select
                  value={filterClass}
                  onChange={(e) => setFilterClass(e.target.value)}
                  className="rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold"
                >
                  <option value="">Semua Kelas</option>
                  {classes.map((c) => (
                    <option key={c} value={c}>Kelas {c}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="overflow-x-auto rounded-[10px] border border-neutral-300">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-neutral-100 text-neutral-700 border-b border-neutral-300">
                  <tr>
                    <th className="px-3 py-2.5 font-bold">Hari &amp; Jam</th>
                    <th className="px-3 py-2.5 font-bold">Kelas</th>
                    <th className="px-3 py-2.5 font-bold">Mata Pelajaran</th>
                    <th className="px-3 py-2.5 font-bold">Guru Pengampu</th>
                    <th className="px-3 py-2.5 font-bold">Ruang</th>
                    {!isReadOnlyRole && <th className="px-3 py-2.5 font-bold text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-300">
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-neutral-700">Memuat jadwal...</td>
                    </tr>
                  ) : schedules.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-neutral-700">Belum ada jadwal tersimpan untuk filter ini.</td>
                    </tr>
                  ) : (
                    schedules.map((s) => (
                      <tr key={s.id} className="hover:bg-primary-50">
                        <td className="px-3 py-2.5 font-semibold text-neutral-1000">
                          {dayNameFromNumber(s.day_of_week)} · JP {s.period_number} ({s.start_time}-{s.end_time})
                        </td>
                        <td className="px-3 py-2.5 font-bold text-primary-500">{s.class_name}</td>
                        <td className="px-3 py-2.5">{s.subject_name || s.subject_code}</td>
                        <td className="px-3 py-2.5">{s.teacher_name || s.teacher_sso_id}</td>
                        <td className="px-3 py-2.5 text-neutral-700">{s.room_name || '-'}</td>
                        {!isReadOnlyRole && (
                          <td className="px-3 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => handleDeleteSchedule(s.id)}
                              className="text-xs font-bold text-danger-500 hover:underline cursor-pointer"
                            >
                              Hapus
                            </button>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {tab === 'duty' && (
        <div className="space-y-5">
          {!isReadOnlyRole && (
            <form onSubmit={handleSaveDuty} className="rounded-lg border border-neutral-300 bg-white p-5 shadow-xs space-y-4">
              <h2 className="text-sm font-bold text-neutral-1000">Plot Guru Piket Harian</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">Hari Piket</label>
                  <select
                    value={dutyForm.day_of_week}
                    onChange={(e) => setDutyForm((p) => ({ ...p, day_of_week: Number(e.target.value) }))}
                    className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold"
                  >
                    {SCHOOL_DAYS.map((d) => (
                      <option key={d.value} value={d.value}>{d.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">Guru Piket</label>
                  <select
                    value={dutyForm.teacher_sso_id}
                    onChange={(e) => setDutyForm((p) => ({ ...p, teacher_sso_id: e.target.value }))}
                    className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold"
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
                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">Catatan Shift / Tugas</label>
                  <input
                    type="text"
                    value={dutyForm.notes}
                    onChange={(e) => setDutyForm((p) => ({ ...p, notes: e.target.value }))}
                    placeholder="Contoh: Koordinator Piket Pagi"
                    className="w-full rounded-md border border-neutral-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <button type="submit" className="px-4 py-2 rounded-md bg-primary-500 text-xs font-bold text-white hover:bg-primary-700 cursor-pointer">
                  Tambahkan Guru Piket
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {SCHOOL_DAYS.map((day) => {
              const items = dutyList.filter((d) => d.day_of_week === day.value);
              return (
                <div key={day.value} className="rounded-lg border border-neutral-300 bg-white p-4 shadow-xs space-y-3">
                  <div className="flex items-center justify-between border-b border-neutral-300 pb-2">
                    <h3 className="text-sm font-bold text-neutral-1000">{day.label}</h3>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-secondary-100 text-secondary-1000">
                      {items.length} petugas
                    </span>
                  </div>
                  {items.length === 0 ? (
                    <p className="text-xs text-neutral-700 py-2">Belum ada guru piket di-plot.</p>
                  ) : (
                    <div className="space-y-2">
                      {items.map((item) => (
                        <div
                          key={item.id}
                          className="rounded-md border border-neutral-300 bg-neutral-100 p-2.5 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-neutral-1000 truncate">
                              {item.teacher_name || item.teacher_sso_id}
                            </p>
                            {item.notes && (
                              <p className="text-[11px] text-neutral-700 truncate">{item.notes}</p>
                            )}
                          </div>
                          {!isReadOnlyRole && (
                            <button
                              type="button"
                              onClick={() => handleDeleteDuty(item.id)}
                              className="text-[11px] font-bold text-danger-500 hover:underline shrink-0 cursor-pointer"
                            >
                              Hapus
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export default function JadwalPiketPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-lg border border-neutral-300 bg-white p-8 text-center text-xs text-neutral-700">
          Memuat halaman jadwal pelajaran &amp; guru piket...
        </div>
      }
    >
      <JadwalPiketContent />
    </Suspense>
  );
}
