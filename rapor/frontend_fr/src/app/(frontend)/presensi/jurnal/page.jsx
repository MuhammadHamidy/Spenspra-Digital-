'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { attendanceApi } from '@/lib/attendanceApi';
import { tokenStorage } from '@/lib/common/tokenStorage';
import { getSchoolAcademicPeriod } from '@/lib/academicPeriod';
import {
  ATTENDANCE_STATUSES,
  SCHOOL_DAYS,
  dayNameFromNumber,
  lessonPresensiApi,
} from '@/lib/features/lessonPresensi/lessonPresensiApi';
import { kurikulumApi, parseDocumentContent } from '@/lib/features/kurikulum/kurikulumApi';

function todayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isoDateToDayOfWeek(dateStr) {
  if (!dateStr) return 1;
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return 1;
  const wd = d.getDay();
  return wd === 0 ? 7 : wd;
}

function PresensiJurnalContent() {
  const [currentUser, setCurrentUser] = useState(null);
  const initialPeriod = getSchoolAcademicPeriod();
  const [academicYear, setAcademicYear] = useState(initialPeriod.year || '2026/2027');
  const [semester, setSemester] = useState(initialPeriod.semester || 'GANJIL');

  const [activeTab, setActiveTab] = useState('jurnal'); // 'jurnal' | 'walas'
  const [sessionDate, setSessionDate] = useState(todayIso);
  const [piketMode, setPiketMode] = useState(false);

  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);

  const [dutyStatus, setDutyStatus] = useState(null);
  const [schedules, setSchedules] = useState([]);
  const [journals, setJournals] = useState([]);
  const [loadingList, setLoadingList] = useState(false);

  const [activeDetail, setActiveDetail] = useState(null);
  const [topicSummary, setTopicSummary] = useState('');
  const [cpTpRef, setCpTpRef] = useState('');
  const [publishedModules, setPublishedModules] = useState([]);
  const [attendanceRows, setAttendanceRows] = useState([]);
  const [qrInput, setQrInput] = useState('');
  const [isSavingJournal, setIsSavingJournal] = useState(false);
  const [isOpeningJournal, setIsOpeningJournal] = useState(false);

  // Modal / Form Buka Pertemuan Manual atau Guru Pengganti
  const [isOpenFormVisible, setIsOpenFormVisible] = useState(false);
  const [manualClass, setManualClass] = useState('');
  const [manualSubject, setManualSubject] = useState('');
  const [manualPeriod, setManualPeriod] = useState(1);
  const [manualSubstitute, setManualSubstitute] = useState(false);
  const [manualSubReason, setManualSubReason] = useState('');

  // Tab Walas Recap
  const [walasClass, setWalasClass] = useState('');
  const [walasRecap, setWalasRecap] = useState([]);
  const [loadingWalas, setLoadingWalas] = useState(false);
  const [syncingWalas, setSyncingWalas] = useState(false);

  const [banner, setBanner] = useState(null);

  const roleStr = String(currentUser?.role || currentUser?.roleName || '').toUpperCase();
  const isReadOnlyRole = roleStr.includes('KEPALA');
  const isAdminRole = roleStr.includes('ADMIN') || roleStr === 'SUPER_ADMIN';
  const dayOfWeek = useMemo(() => isoDateToDayOfWeek(sessionDate), [sessionDate]);

  useEffect(() => {
    const user = tokenStorage.getUser();
    setCurrentUser(user);
    const period = getSchoolAcademicPeriod();
    if (period?.year) setAcademicYear(period.year);
    if (period?.semester) setSemester(period.semester);

    Promise.all([attendanceApi.getClasses(), attendanceApi.getCourses()])
      .then(([clsRes, crsRes]) => {
        if (clsRes?.success && Array.isArray(clsRes.data)) {
          const names = [...new Set(clsRes.data.map((c) => c.class_code || c.name || c.id).filter(Boolean))];
          setClasses(names);
          if (names.length > 0) {
            setManualClass((prev) => prev || names[0]);
            setWalasClass((prev) => prev || user?.className || user?.class_name || names[0]);
          }
        }
        if (crsRes?.success && Array.isArray(crsRes.data)) {
          const list = crsRes.data.map((c) => ({ code: c.code, name: c.name }));
          setSubjects(list);
          if (list.length > 0) {
            setManualSubject((prev) => prev || list[0].code);
          }
        }
      })
      .catch(() => {});
  }, []);

  const loadDailyBoard = useCallback(async () => {
    setLoadingList(true);
    try {
      const user = tokenStorage.getUser();
      const teacherFilter = !piketMode && !isAdminRole && !isReadOnlyRole ? user?.id || '' : '';

      const [dutyRes, schedRes, journalRes] = await Promise.all([
        lessonPresensiApi.getTodayDutyStatus({ sessionDate, academicYear, semester }),
        lessonPresensiApi.getSchedules({
          academicYear,
          semester,
          dayOfWeek: dayOfWeek <= 6 ? dayOfWeek : 0,
          teacherId: teacherFilter,
        }),
        lessonPresensiApi.getJournals({
          sessionDate,
          academicYear,
          semester,
          teacherId: teacherFilter,
        }),
      ]);

      if (dutyRes?.success) {
        setDutyStatus(dutyRes.data);
      }
      if (schedRes?.success && Array.isArray(schedRes.data)) {
        setSchedules(schedRes.data);
      } else {
        setSchedules([]);
      }
      if (journalRes?.success && Array.isArray(journalRes.data)) {
        setJournals(journalRes.data);
      } else {
        setJournals([]);
      }
    } finally {
      setLoadingList(false);
    }
  }, [sessionDate, academicYear, semester, dayOfWeek, piketMode, isAdminRole, isReadOnlyRole]);

  useEffect(() => {
    loadDailyBoard();
  }, [loadDailyBoard]);

  const applyJournalDetail = (detail) => {
    if (!detail?.journal) return;
    setActiveDetail(detail);
    setTopicSummary(detail.journal.topic_summary || '');
    setCpTpRef(detail.journal.cp_tp_ref || '');
    setAttendanceRows(Array.isArray(detail.attendances) ? detail.attendances : []);
    if (detail.journal.subject_code) {
      kurikulumApi
        .listDocuments({
          academicYear: detail.journal.academic_year || academicYear,
          semester: detail.journal.semester || semester,
          subjectCode: detail.journal.subject_code,
          status: 'PUBLISHED',
          scope: 'all',
        })
        .then((res) => {
          setPublishedModules(res?.success && Array.isArray(res.data) ? res.data : []);
        })
        .catch(() => setPublishedModules([]));
    } else {
      setPublishedModules([]);
    }
  };

  const handleOpenScheduleJournal = async (sched) => {
    if (isReadOnlyRole) return;
    setIsOpeningJournal(true);
    setBanner(null);
    try {
      const isOtherTeacher =
        sched.teacher_sso_id && currentUser?.id && sched.teacher_sso_id !== currentUser.id;
      const res = await lessonPresensiApi.openJournal({
        schedule_id: sched.id,
        academic_year: academicYear,
        semester,
        session_date: sessionDate,
        day_of_week: sched.day_of_week,
        period_number: sched.period_number,
        start_time: sched.start_time,
        end_time: sched.end_time,
        class_name: sched.class_name,
        subject_code: sched.subject_code,
        subject_name: sched.subject_name,
        is_substitute: Boolean(isOtherTeacher && (piketMode || dutyStatus?.is_duty_today)),
        substitute_reason:
          isOtherTeacher && dutyStatus?.is_duty_today ? 'Dibuka oleh Guru Piket Harian' : '',
      });
      if (res?.success && res.data) {
        applyJournalDetail(res.data);
        await loadDailyBoard();
        setBanner({
          type: 'success',
          message: `Pertemuan ${sched.subject_name || sched.subject_code} — Kelas ${sched.class_name} siap dicatat.`,
        });
      } else {
        setBanner({
          type: 'error',
          message: res?.error?.message || 'Gagal membuka pertemuan kelas.',
        });
      }
    } finally {
      setIsOpeningJournal(false);
    }
  };

  const handleOpenManualJournal = async (e) => {
    e.preventDefault();
    if (isReadOnlyRole || !manualClass || !manualSubject) return;
    setIsOpeningJournal(true);
    setBanner(null);
    try {
      const subjObj = subjects.find((s) => s.code === manualSubject);
      const res = await lessonPresensiApi.openJournal({
        academic_year: academicYear,
        semester,
        session_date: sessionDate,
        day_of_week: dayOfWeek <= 6 ? dayOfWeek : 1,
        period_number: Number(manualPeriod) || 1,
        class_name: manualClass,
        subject_code: manualSubject,
        subject_name: subjObj?.name || manualSubject,
        is_substitute: manualSubstitute || piketMode,
        substitute_reason: manualSubReason,
      });
      if (res?.success && res.data) {
        applyJournalDetail(res.data);
        setIsOpenFormVisible(false);
        setManualSubReason('');
        await loadDailyBoard();
        setBanner({
          type: 'success',
          message: `Pertemuan manual Kelas ${manualClass} (${subjObj?.name || manualSubject}) berhasil dibuka.`,
        });
      } else {
        setBanner({
          type: 'error',
          message: res?.error?.message || 'Gagal membuka pertemuan manual.',
        });
      }
    } finally {
      setIsOpeningJournal(false);
    }
  };

  const handleSelectJournal = async (journalId) => {
    const res = await lessonPresensiApi.getJournalDetail(journalId);
    if (res?.success && res.data) {
      applyJournalDetail(res.data);
    }
  };

  const handleUpdateStudentStatus = (studentSsoID, field, value) => {
    setAttendanceRows((prev) =>
      prev.map((row) => (row.student_sso_id === studentSsoID ? { ...row, [field]: value } : row))
    );
  };

  const handleMarkAllHadir = () => {
    setAttendanceRows((prev) => prev.map((row) => ({ ...row, status: 'HADIR' })));
  };

  const handleSaveAttendances = async () => {
    if (!activeDetail?.journal?.id || isReadOnlyRole) return;
    setIsSavingJournal(true);
    setBanner(null);
    try {
      const res = await lessonPresensiApi.saveJournalAttendances(activeDetail.journal.id, {
        topic_summary: topicSummary,
        cp_tp_ref: cpTpRef,
        attendances: attendanceRows.map((r) => ({
          student_sso_id: r.student_sso_id,
          student_nisn: r.student_nisn,
          student_name: r.student_name,
          status: r.status,
          reason_note: r.reason_note || '',
        })),
      });
      if (res?.success && res.data) {
        applyJournalDetail(res.data);
        await loadDailyBoard();
        setBanner({
          type: 'success',
          message: 'Jurnal mengajar & status kehadiran siswa berhasil disimpan.',
        });
      } else {
        setBanner({
          type: 'error',
          message: res?.error?.message || 'Gagal menyimpan jurnal presensi.',
        });
      }
    } finally {
      setIsSavingJournal(false);
    }
  };

  const handleScanQR = async (e) => {
    e.preventDefault();
    if (!activeDetail?.journal?.id || !qrInput.trim() || isReadOnlyRole) return;
    const res = await lessonPresensiApi.scanStudentQR(activeDetail.journal.id, qrInput.trim());
    if (res?.success && res.data) {
      applyJournalDetail(res.data);
      setQrInput('');
      setBanner({ type: 'success', message: 'Scan QR / NISN siswa berhasil ditandai HADIR.' });
    } else {
      setBanner({ type: 'error', message: res?.error?.message || 'Token QR atau NISN tidak ditemukan.' });
    }
  };

  const handleCloseJournal = async () => {
    if (!activeDetail?.journal?.id || isReadOnlyRole) return;
    const res = await lessonPresensiApi.closeJournal(activeDetail.journal.id);
    if (res?.success && res.data) {
      applyJournalDetail(res.data);
      await loadDailyBoard();
      setBanner({ type: 'success', message: 'Pertemuan telah ditandai selesai (CLOSED).' });
    }
  };

  const loadWalasRecap = useCallback(async () => {
    if (!walasClass) return;
    setLoadingWalas(true);
    try {
      const res = await lessonPresensiApi.getWalasRecap({
        className: walasClass,
        academicYear,
        semester,
      });
      if (res?.success && res.data) {
        setWalasRecap(Array.isArray(res.data.suggestions) ? res.data.suggestions : []);
      } else {
        setWalasRecap([]);
      }
    } finally {
      setLoadingWalas(false);
    }
  }, [walasClass, academicYear, semester]);

  useEffect(() => {
    if (activeTab === 'walas') {
      loadWalasRecap();
    }
  }, [activeTab, loadWalasRecap]);

  const handleSyncWalas = async () => {
    if (!walasClass || isReadOnlyRole) return;
    setSyncingWalas(true);
    setBanner(null);
    try {
      const res = await lessonPresensiApi.syncWalasRecap({
        className: walasClass,
        academicYear,
        semester,
      });
      if (res?.success) {
        setBanner({
          type: 'success',
          message: `Usulan S/I/A kelas ${walasClass} berhasil disinkronkan ke Rekap Kehadiran Wali Kelas e-Rapor.`,
        });
      } else {
        setBanner({
          type: 'error',
          message: res?.error?.message || 'Gagal menyinkronkan rekap kehadiran ke buku Wali Kelas.',
        });
      }
    } finally {
      setSyncingWalas(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header Utama */}
      <section className="rounded-xl border border-neutral-300 bg-white p-5 sm:p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-primary-100 text-primary-800 border border-primary-300">
              <span className="w-1.5 h-1.5 rounded-full bg-primary-500" />
              <span>Presensi Mapel &amp; Jurnal Mengajar</span>
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-neutral-100 text-neutral-700 border border-neutral-300">
              {dayNameFromNumber(dayOfWeek)} · T.A {academicYear} ({semester})
            </span>
            {dutyStatus?.is_duty_today && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-secondary-100 text-secondary-1000 border border-secondary-300">
                Anda Bertugas sebagai Guru Piket Hari Ini
              </span>
            )}
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-neutral-1000 tracking-tight">
            Presensi Per Jam Pelajaran &amp; Mode Guru Piket
          </h1>
          <p className="text-xs text-neutral-700">
            Buka pertemuan kelas, scan QR atau catat 7 status kehadiran, isi jurnal CP/TP, serta bantu guru lain saat bertugas piket.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('jurnal')}
            className={`px-3.5 py-2 rounded-md text-xs font-bold cursor-pointer ${
              activeTab === 'jurnal'
                ? 'bg-primary-500 text-white'
                : 'bg-neutral-100 text-neutral-700 border border-neutral-300'
            }`}
          >
            Pertemuan &amp; Jurnal JP
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('walas')}
            className={`px-3.5 py-2 rounded-md text-xs font-bold cursor-pointer ${
              activeTab === 'walas'
                ? 'bg-primary-500 text-white'
                : 'bg-neutral-100 text-neutral-700 border border-neutral-300'
            }`}
          >
            Usulan S/I/A Wali Kelas
          </button>
        </div>
      </section>

      {banner && (
        <div
          className={`rounded-lg border px-4 py-3 text-xs font-semibold flex items-center justify-between gap-3 ${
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

      {activeTab === 'jurnal' && (
        <>
          {/* Kontrol Tanggal & Mode Piket */}
          <section className="rounded-lg border border-neutral-300 bg-white p-4 sm:p-5 shadow-xs flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                  Tanggal Pertemuan
                </label>
                <input
                  type="date"
                  value={sessionDate}
                  onChange={(e) => setSessionDate(e.target.value)}
                  className="rounded-md border border-neutral-300 px-3 py-2 text-xs font-semibold text-neutral-1000"
                />
              </div>

              {(dutyStatus?.is_duty_today || isAdminRole) && (
                <button
                  type="button"
                  onClick={() => setPiketMode((v) => !v)}
                  className={`px-3.5 py-2 rounded-md border text-xs font-bold cursor-pointer ${
                    piketMode
                      ? 'border-secondary-500 bg-secondary-100 text-secondary-1000'
                      : 'border-neutral-300 bg-neutral-100 text-neutral-700'
                  }`}
                >
                  {piketMode ? 'Mode Guru Piket Aktif (Semua Kelas) ✓' : 'Aktifkan Mode Guru Piket / Pengganti'}
                </button>
              )}
            </div>

            {!isReadOnlyRole && (
              <button
                type="button"
                onClick={() => setIsOpenFormVisible((v) => !v)}
                className="px-4 py-2 rounded-md bg-primary-500 text-xs font-bold text-white hover:bg-primary-700 cursor-pointer self-start md:self-auto"
              >
                {isOpenFormVisible ? 'Tutup Form Manual' : '+ Buka Pertemuan / Pengganti Manual'}
              </button>
            )}
          </section>

          {/* Form Buka Pertemuan Manual */}
          {isOpenFormVisible && !isReadOnlyRole && (
            <form
              onSubmit={handleOpenManualJournal}
              className="rounded-lg border border-primary-300 bg-primary-50 p-5 space-y-4"
            >
              <h3 className="text-sm font-bold text-neutral-1000">Buka Pertemuan Kelas / Pengganti Manual</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">Kelas</label>
                  <select
                    value={manualClass}
                    onChange={(e) => setManualClass(e.target.value)}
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
                    value={manualSubject}
                    onChange={(e) => setManualSubject(e.target.value)}
                    className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold"
                  >
                    {subjects.map((s) => (
                      <option key={s.code} value={s.code}>{s.name} ({s.code})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">Jam Pelajaran Ke-</label>
                  <input
                    type="number"
                    min="1"
                    max="12"
                    value={manualPeriod}
                    onChange={(e) => setManualPeriod(e.target.value)}
                    className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold"
                  />
                </div>
                <div className="flex items-center pt-5">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-neutral-1000 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={manualSubstitute || piketMode}
                      onChange={(e) => setManualSubstitute(e.target.checked)}
                    />
                    <span>Sebagai Guru Pengganti / Piket</span>
                  </label>
                </div>
              </div>

              {(manualSubstitute || piketMode) && (
                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                    Alasan Penggantian / Catatan Piket
                  </label>
                  <input
                    type="text"
                    value={manualSubReason}
                    onChange={(e) => setManualSubReason(e.target.value)}
                    placeholder="Contoh: Menggantikan guru mapel berhalangan hadir / tugas luar"
                    className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-xs"
                  />
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={isOpeningJournal}
                  className="px-4 py-2 rounded-md bg-primary-500 text-xs font-bold text-white hover:bg-primary-700 disabled:opacity-50 cursor-pointer"
                >
                  {isOpeningJournal ? 'Membuka Pertemuan...' : 'Buka & Mulai Presensi'}
                </button>
              </div>
            </form>
          )}

          {/* Grid 2 Kolom: Jadwal & Riwayat Jurnal vs Detail Jurnal Aktif */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Kiri: Jadwal Hari Ini & Jurnal Terbuka */}
            <div className="lg:col-span-5 space-y-4">
              <div className="rounded-lg border border-neutral-300 bg-white p-4 shadow-xs space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-neutral-1000">
                    Jadwal Hari {dayNameFromNumber(dayOfWeek)}
                  </h2>
                  <span className="text-[11px] text-neutral-700">{schedules.length} jam</span>
                </div>

                {loadingList ? (
                  <p className="text-xs text-neutral-700 py-4">Memuat jadwal mengajar...</p>
                ) : schedules.length === 0 ? (
                  <p className="text-xs text-neutral-700 py-4">
                    Belum ada jadwal pelajaran yang di-plot untuk hari {dayNameFromNumber(dayOfWeek)}. Gunakan tombol Buka Pertemuan Manual atau atur jadwal di menu Jadwal &amp; Guru Piket.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {schedules.map((sched) => {
                      const existing = journals.find((j) => j.schedule_id === sched.id);
                      return (
                        <div
                          key={sched.id}
                          className="rounded-[10px] border border-neutral-300 bg-neutral-100 p-3 flex items-center justify-between gap-3"
                        >
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="px-2 py-0.5 rounded-sm text-[10px] font-bold bg-primary-100 text-primary-800">
                                JP {sched.period_number} ({sched.start_time}-{sched.end_time})
                              </span>
                              <span className="text-xs font-bold text-neutral-1000">Kelas {sched.class_name}</span>
                            </div>
                            <p className="text-xs font-semibold text-neutral-1000 truncate">
                              {sched.subject_name || sched.subject_code}
                            </p>
                            <p className="text-[11px] text-neutral-700 truncate">
                              Pengampu: {sched.teacher_name || sched.teacher_sso_id}
                            </p>
                          </div>

                          <button
                            type="button"
                            disabled={isOpeningJournal || (isReadOnlyRole && !existing)}
                            onClick={() =>
                              existing ? handleSelectJournal(existing.id) : handleOpenScheduleJournal(sched)
                            }
                            className={`px-3 py-1.5 rounded-md text-[11px] font-bold shrink-0 cursor-pointer ${
                              existing
                                ? 'bg-secondary-100 text-secondary-1000 border border-secondary-300'
                                : 'bg-primary-500 text-white hover:bg-primary-700'
                            }`}
                          >
                            {existing ? 'Lanjutkan' : 'Buka Pertemuan'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="rounded-lg border border-neutral-300 bg-white p-4 shadow-xs space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-neutral-1000">Jurnal Pertemuan Tanggal Ini</h2>
                  <span className="text-[11px] text-neutral-700">{journals.length} sesi</span>
                </div>

                {journals.length === 0 ? (
                  <p className="text-xs text-neutral-700 py-3">Belum ada pertemuan dibuka pada {sessionDate}.</p>
                ) : (
                  <div className="space-y-2">
                    {journals.map((j) => {
                      const isSelected = activeDetail?.journal?.id === j.id;
                      return (
                        <button
                          key={j.id}
                          type="button"
                          onClick={() => handleSelectJournal(j.id)}
                          className={`w-full text-left rounded-[10px] border p-3 transition cursor-pointer ${
                            isSelected
                              ? 'border-primary-500 bg-primary-100/40'
                              : 'border-neutral-300 bg-white hover:bg-primary-50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-neutral-1000">
                              Kelas {j.class_name} · {j.subject_name || j.subject_code} (JP {j.period_number})
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                j.status === 'CLOSED'
                                  ? 'bg-success-50 text-success-800'
                                  : 'bg-accent-100 text-accent-1000'
                              }`}
                            >
                              {j.status}
                            </span>
                          </div>
                          {j.is_substitute && (
                            <p className="text-[10px] font-semibold text-secondary-500 mt-1">
                              Mode Guru Piket / Pengganti: {j.recorded_by_teacher_name || j.recorded_by_teacher_id}
                            </p>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Kanan: Detail Jurnal & Presensi 7 Status */}
            <div className="lg:col-span-7">
              {!activeDetail?.journal ? (
                <div className="rounded-lg border border-dashed border-neutral-300 bg-white p-10 text-center space-y-2">
                  <p className="text-sm font-bold text-neutral-1000">Pilih atau Buka Pertemuan Terlebih Dahulu</p>
                  <p className="text-xs text-neutral-700 max-w-md mx-auto">
                    Klik <strong>Buka Pertemuan</strong> pada jadwal hari ini atau pilih salah satu jurnal pertemuan untuk mengisi materi pokok CP/TP dan status kehadiran siswa.
                  </p>
                </div>
              ) : (
                <div className="rounded-lg border border-neutral-300 bg-white p-5 shadow-xs space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-neutral-300">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary-100 text-primary-800">
                          Kelas {activeDetail.journal.class_name} · JP {activeDetail.journal.period_number}
                        </span>
                        {activeDetail.journal.is_substitute && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-secondary-100 text-secondary-1000">
                            Guru Piket / Pengganti
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-bold text-neutral-1000 mt-1">
                        {activeDetail.journal.subject_name || activeDetail.journal.subject_code}
                      </h3>
                      <p className="text-[11px] text-neutral-700">
                        Tanggal: {activeDetail.journal.session_date} · Pencatat: {activeDetail.journal.recorded_by_teacher_name || activeDetail.journal.recorded_by_teacher_id}
                      </p>
                    </div>

                    {!isReadOnlyRole && activeDetail.journal.status !== 'CLOSED' && (
                      <button
                        type="button"
                        onClick={handleCloseJournal}
                        className="px-3 py-1.5 rounded-md border border-success-300 bg-success-50 text-xs font-bold text-success-800 hover:bg-[#ebf8f0] cursor-pointer self-start"
                      >
                        Tutup Pertemuan (Selesai)
                      </button>
                    )}
                  </div>

                  {/* Selektor Modul Ajar / RPP Terbit (FR-02 -> FR-03) */}
                  {!isReadOnlyRole && publishedModules.length > 0 && (
                    <div className="rounded-[10px] border border-primary-300 bg-primary-50 p-3 space-y-1.5">
                      <label className="block text-[11px] font-bold text-primary-800 uppercase">
                        Tautkan Modul Ajar / CP-TP Terbit (Opsional)
                      </label>
                      <select
                        defaultValue=""
                        onChange={(e) => {
                          const doc = publishedModules.find((d) => d.id === e.target.value);
                          if (!doc) return;
                          const parsed = parseDocumentContent(doc.content_json);
                          const tpText =
                            Array.isArray(parsed.tujuan_pembelajaran) && parsed.tujuan_pembelajaran.length > 0
                              ? parsed.tujuan_pembelajaran[0]
                              : parsed.capaian_pembelajaran || '';
                          setCpTpRef(`${doc.doc_type}: ${doc.title}`);
                          if (!topicSummary.trim() && (parsed.identitas?.materi_pokok || tpText)) {
                            setTopicSummary(parsed.identitas?.materi_pokok || tpText);
                          }
                        }}
                        className="w-full rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-1000"
                      >
                        <option value="">-- Pilih Modul Ajar / RPP / CP-TP PUBLISHED --</option>
                        {publishedModules.map((doc) => (
                          <option key={doc.id} value={doc.id}>
                            [{doc.doc_type} Kls {doc.grade_level}] {doc.title} ({doc.teacher_name || 'Guru'})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* Jurnal Materi & CP/TP */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                        Materi Pokok / Ringkasan Kegiatan
                      </label>
                      <input
                        type="text"
                        disabled={isReadOnlyRole}
                        value={topicSummary}
                        onChange={(e) => setTopicSummary(e.target.value)}
                        placeholder="Ringkasan materi yang diajarkan hari ini..."
                        className="w-full rounded-md border border-neutral-300 px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">
                        Referensi CP / TP / Modul Ajar
                      </label>
                      <input
                        type="text"
                        disabled={isReadOnlyRole}
                        value={cpTpRef}
                        onChange={(e) => setCpTpRef(e.target.value)}
                        placeholder="Kode TP atau tautan modul ajar..."
                        className="w-full rounded-md border border-neutral-300 px-3 py-2 text-xs"
                      />
                    </div>
                  </div>

                  {/* Quick Scan QR & Batch Hadir */}
                  {!isReadOnlyRole && (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-neutral-100 p-3 rounded-[10px] border border-neutral-300">
                      <form onSubmit={handleScanQR} className="flex items-center gap-2 flex-1">
                        <input
                          type="text"
                          value={qrInput}
                          onChange={(e) => setQrInput(e.target.value)}
                          placeholder="Scan QR Token atau ketik NISN siswa..."
                          className="flex-1 rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs"
                        />
                        <button
                          type="submit"
                          className="px-3 py-1.5 rounded-md bg-secondary-500 text-xs font-bold text-white cursor-pointer"
                        >
                          Scan Hadir
                        </button>
                      </form>
                      <button
                        type="button"
                        onClick={handleMarkAllHadir}
                        className="px-3 py-1.5 rounded-md border border-success-300 bg-success-50 text-xs font-bold text-success-800 cursor-pointer"
                      >
                        Tandai Semua Hadir
                      </button>
                    </div>
                  )}

                  {/* Tabel Presensi 7 Status */}
                  <div className="overflow-x-auto rounded-[10px] border border-neutral-300">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-neutral-100 text-neutral-700 border-b border-neutral-300">
                        <tr>
                          <th className="px-3 py-2.5 font-bold w-10 text-center">No</th>
                          <th className="px-3 py-2.5 font-bold">Nama Siswa &amp; NISN</th>
                          <th className="px-3 py-2.5 font-bold w-40">Status Kehadiran</th>
                          <th className="px-3 py-2.5 font-bold">Catatan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-300">
                        {attendanceRows.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="px-4 py-8 text-center text-neutral-700">
                              Belum ada daftar siswa aktif untuk kelas ini.
                            </td>
                          </tr>
                        ) : (
                          attendanceRows.map((row, idx) => (
                            <tr key={row.student_sso_id} className="hover:bg-primary-50">
                              <td className="px-3 py-2 text-center font-semibold text-neutral-700">{idx + 1}</td>
                              <td className="px-3 py-2">
                                <div className="font-bold text-neutral-1000">{row.student_name}</div>
                                <div className="text-[10px] font-mono text-neutral-700">NISN: {row.student_nisn || '-'}</div>
                              </td>
                              <td className="px-3 py-2">
                                <select
                                  disabled={isReadOnlyRole}
                                  value={row.status}
                                  onChange={(e) =>
                                    handleUpdateStudentStatus(row.student_sso_id, 'status', e.target.value)
                                  }
                                  className="w-full rounded-sm border border-neutral-300 bg-white px-2 py-1.5 text-xs font-bold text-neutral-1000"
                                >
                                  {ATTENDANCE_STATUSES.map((st) => (
                                    <option key={st.code} value={st.code}>
                                      {st.label}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="px-3 py-2">
                                <input
                                  type="text"
                                  disabled={isReadOnlyRole}
                                  value={row.reason_note || ''}
                                  onChange={(e) =>
                                    handleUpdateStudentStatus(row.student_sso_id, 'reason_note', e.target.value)
                                  }
                                  placeholder="Keterangan opsional..."
                                  className="w-full rounded-sm border border-neutral-300 px-2.5 py-1.5 text-xs"
                                />
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>

                  {!isReadOnlyRole && (
                    <div className="flex items-center justify-end">
                      <button
                        type="button"
                        disabled={isSavingJournal}
                        onClick={handleSaveAttendances}
                        className="px-5 py-2 rounded-md bg-primary-500 text-xs font-bold text-white hover:bg-primary-700 disabled:opacity-50 cursor-pointer"
                      >
                        {isSavingJournal ? 'Menyimpan...' : 'Simpan Presensi & Jurnal'}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {activeTab === 'walas' && (
        <section className="rounded-lg border border-neutral-300 bg-white p-5 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-neutral-1000">
                Usulan Agregat Harian S/I/A untuk Wali Kelas
              </h2>
              <p className="text-xs text-neutral-700">
                Presensi per jam pelajaran dideduplikasi per hari tanggal pertemuan (Alpha 3 JP dalam 1 hari = 1 hari Alfa).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={walasClass}
                onChange={(e) => setWalasClass(e.target.value)}
                className="rounded-md border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold"
              >
                {classes.map((c) => (
                  <option key={c} value={c}>Kelas {c}</option>
                ))}
              </select>
              {!isReadOnlyRole && (
                <button
                  type="button"
                  disabled={syncingWalas || walasRecap.length === 0}
                  onClick={handleSyncWalas}
                  className="px-4 py-2 rounded-md bg-primary-500 text-xs font-bold text-white hover:bg-primary-700 disabled:opacity-50 cursor-pointer"
                >
                  {syncingWalas ? 'Menyinkronkan...' : 'Sinkronkan ke Rekap Rapor Wali Kelas'}
                </button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto rounded-[10px] border border-neutral-300">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-neutral-100 text-neutral-700 border-b border-neutral-300">
                <tr>
                  <th className="px-3 py-3 font-bold">Siswa</th>
                  <th className="px-3 py-3 font-bold text-center">Hadir (Hari)</th>
                  <th className="px-3 py-3 font-bold text-center">Sakit (Hari)</th>
                  <th className="px-3 py-3 font-bold text-center">Izin (Hari)</th>
                  <th className="px-3 py-3 font-bold text-center">Alfa (Hari)</th>
                  <th className="px-3 py-3 font-bold text-center">Terlambat (JP)</th>
                  <th className="px-3 py-3 font-bold text-center">Bolos (JP)</th>
                  <th className="px-3 py-3 font-bold text-center">Total JP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-300">
                {loadingWalas ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-neutral-700">
                      Menghitung agregasi harian dari jurnal presensi JP...
                    </td>
                  </tr>
                ) : walasRecap.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-neutral-700">
                      Belum ada catatan jurnal presensi pada kelas {walasClass || '-'} semester ini.
                    </td>
                  </tr>
                ) : (
                  walasRecap.map((row) => (
                    <tr key={row.student_id} className="hover:bg-primary-50">
                      <td className="px-3 py-2.5">
                        <div className="font-bold text-neutral-1000">{row.student_name}</div>
                        <div className="text-[10px] font-mono text-neutral-700">NISN: {row.nisn || '-'}</div>
                      </td>
                      <td className="px-3 py-2.5 text-center font-bold text-success-500">{row.hadir}</td>
                      <td className="px-3 py-2.5 text-center font-semibold text-secondary-500">{row.sakit}</td>
                      <td className="px-3 py-2.5 text-center font-semibold text-primary-500">{row.izin}</td>
                      <td className="px-3 py-2.5 text-center font-bold text-danger-500">{row.alfa}</td>
                      <td className="px-3 py-2.5 text-center">{row.terlambat_jp}</td>
                      <td className="px-3 py-2.5 text-center font-semibold text-danger-500">{row.bolos_jp}</td>
                      <td className="px-3 py-2.5 text-center text-neutral-700">{row.total_jp}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

export default function PresensiJurnalPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-lg border border-neutral-300 bg-white p-8 text-center text-xs text-neutral-700">
          Memuat halaman presensi &amp; jurnal mengajar...
        </div>
      }
    >
      <PresensiJurnalContent />
    </Suspense>
  );
}
