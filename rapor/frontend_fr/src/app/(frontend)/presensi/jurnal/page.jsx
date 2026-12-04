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
      <section className="rounded-[16px] border border-[#E5E7EB] bg-white p-5 sm:p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#EDEAF5] text-[#30264F] border border-[#B9B0D2]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#4B3B78]" />
              <span>Presensi Mapel &amp; Jurnal Mengajar</span>
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#F8F9FC] text-[#667085] border border-[#E5E7EB]">
              {dayNameFromNumber(dayOfWeek)} · T.A {academicYear} ({semester})
            </span>
            {dutyStatus?.is_duty_today && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#E4F1F8] text-[#183A4B] border border-[#A8CBDD]">
                Anda Bertugas sebagai Guru Piket Hari Ini
              </span>
            )}
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#172033] tracking-tight">
            Presensi Per Jam Pelajaran &amp; Mode Guru Piket
          </h1>
          <p className="text-xs text-[#667085]">
            Buka pertemuan kelas, scan QR atau catat 7 status kehadiran, isi jurnal CP/TP, serta bantu guru lain saat bertugas piket.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('jurnal')}
            className={`px-3.5 py-2 rounded-[8px] text-xs font-bold cursor-pointer ${
              activeTab === 'jurnal'
                ? 'bg-[#4B3B78] text-white'
                : 'bg-[#F8F9FC] text-[#667085] border border-[#E5E7EB]'
            }`}
          >
            Pertemuan &amp; Jurnal JP
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('walas')}
            className={`px-3.5 py-2 rounded-[8px] text-xs font-bold cursor-pointer ${
              activeTab === 'walas'
                ? 'bg-[#4B3B78] text-white'
                : 'bg-[#F8F9FC] text-[#667085] border border-[#E5E7EB]'
            }`}
          >
            Usulan S/I/A Wali Kelas
          </button>
        </div>
      </section>

      {banner && (
        <div
          className={`rounded-[12px] border px-4 py-3 text-xs font-semibold flex items-center justify-between gap-3 ${
            banner.type === 'success'
              ? 'border-[#A9D8BC] bg-[#F7FCF9] text-[#1C5038]'
              : 'border-[#E6B8B3] bg-[#FFF9F8] text-[#C0392B]'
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
          <section className="rounded-[12px] border border-[#E5E7EB] bg-white p-4 sm:p-5 shadow-xs flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[#667085] uppercase mb-1">
                  Tanggal Pertemuan
                </label>
                <input
                  type="date"
                  value={sessionDate}
                  onChange={(e) => setSessionDate(e.target.value)}
                  className="rounded-[8px] border border-[#E5E7EB] px-3 py-2 text-xs font-semibold text-[#172033]"
                />
              </div>

              {(dutyStatus?.is_duty_today || isAdminRole) && (
                <button
                  type="button"
                  onClick={() => setPiketMode((v) => !v)}
                  className={`px-3.5 py-2 rounded-[8px] border text-xs font-bold cursor-pointer ${
                    piketMode
                      ? 'border-[#4F8FBB] bg-[#E4F1F8] text-[#183A4B]'
                      : 'border-[#E5E7EB] bg-[#F8F9FC] text-[#667085]'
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
                className="px-4 py-2 rounded-[8px] bg-[#4B3B78] text-xs font-bold text-white hover:bg-[#3D2E66] cursor-pointer self-start md:self-auto"
              >
                {isOpenFormVisible ? 'Tutup Form Manual' : '+ Buka Pertemuan / Pengganti Manual'}
              </button>
            )}
          </section>

          {/* Form Buka Pertemuan Manual */}
          {isOpenFormVisible && !isReadOnlyRole && (
            <form
              onSubmit={handleOpenManualJournal}
              className="rounded-[12px] border border-[#B9B0D2] bg-[#FAF9FD] p-5 space-y-4"
            >
              <h3 className="text-sm font-bold text-[#172033]">Buka Pertemuan Kelas / Pengganti Manual</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-[#667085] uppercase mb-1">Kelas</label>
                  <select
                    value={manualClass}
                    onChange={(e) => setManualClass(e.target.value)}
                    className="w-full rounded-[8px] border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-semibold"
                  >
                    {classes.map((c) => (
                      <option key={c} value={c}>Kelas {c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#667085] uppercase mb-1">Mata Pelajaran</label>
                  <select
                    value={manualSubject}
                    onChange={(e) => setManualSubject(e.target.value)}
                    className="w-full rounded-[8px] border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-semibold"
                  >
                    {subjects.map((s) => (
                      <option key={s.code} value={s.code}>{s.name} ({s.code})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#667085] uppercase mb-1">Jam Pelajaran Ke-</label>
                  <input
                    type="number"
                    min="1"
                    max="12"
                    value={manualPeriod}
                    onChange={(e) => setManualPeriod(e.target.value)}
                    className="w-full rounded-[8px] border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-semibold"
                  />
                </div>
                <div className="flex items-center pt-5">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#172033] cursor-pointer">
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
                  <label className="block text-[11px] font-bold text-[#667085] uppercase mb-1">
                    Alasan Penggantian / Catatan Piket
                  </label>
                  <input
                    type="text"
                    value={manualSubReason}
                    onChange={(e) => setManualSubReason(e.target.value)}
                    placeholder="Contoh: Menggantikan guru mapel berhalangan hadir / tugas luar"
                    className="w-full rounded-[8px] border border-[#E5E7EB] bg-white px-3 py-2 text-xs"
                  />
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={isOpeningJournal}
                  className="px-4 py-2 rounded-[8px] bg-[#4B3B78] text-xs font-bold text-white hover:bg-[#3D2E66] disabled:opacity-50 cursor-pointer"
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
              <div className="rounded-[12px] border border-[#E5E7EB] bg-white p-4 shadow-xs space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[#172033]">
                    Jadwal Hari {dayNameFromNumber(dayOfWeek)}
                  </h2>
                  <span className="text-[11px] text-[#667085]">{schedules.length} jam</span>
                </div>

                {loadingList ? (
                  <p className="text-xs text-[#667085] py-4">Memuat jadwal mengajar...</p>
                ) : schedules.length === 0 ? (
                  <p className="text-xs text-[#667085] py-4">
                    Belum ada jadwal pelajaran yang di-plot untuk hari {dayNameFromNumber(dayOfWeek)}. Gunakan tombol Buka Pertemuan Manual atau atur jadwal di menu Jadwal &amp; Guru Piket.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {schedules.map((sched) => {
                      const existing = journals.find((j) => j.schedule_id === sched.id);
                      return (
                        <div
                          key={sched.id}
                          className="rounded-[10px] border border-[#E5E7EB] bg-[#F8F9FC] p-3 flex items-center justify-between gap-3"
                        >
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="px-2 py-0.5 rounded-[6px] text-[10px] font-bold bg-[#EDEAF5] text-[#30264F]">
                                JP {sched.period_number} ({sched.start_time}-{sched.end_time})
                              </span>
                              <span className="text-xs font-bold text-[#172033]">Kelas {sched.class_name}</span>
                            </div>
                            <p className="text-xs font-semibold text-[#172033] truncate">
                              {sched.subject_name || sched.subject_code}
                            </p>
                            <p className="text-[11px] text-[#667085] truncate">
                              Pengampu: {sched.teacher_name || sched.teacher_sso_id}
                            </p>
                          </div>

                          <button
                            type="button"
                            disabled={isOpeningJournal || (isReadOnlyRole && !existing)}
                            onClick={() =>
                              existing ? handleSelectJournal(existing.id) : handleOpenScheduleJournal(sched)
                            }
                            className={`px-3 py-1.5 rounded-[8px] text-[11px] font-bold shrink-0 cursor-pointer ${
                              existing
                                ? 'bg-[#E4F1F8] text-[#183A4B] border border-[#A8CBDD]'
                                : 'bg-[#4B3B78] text-white hover:bg-[#3D2E66]'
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

              <div className="rounded-[12px] border border-[#E5E7EB] bg-white p-4 shadow-xs space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[#172033]">Jurnal Pertemuan Tanggal Ini</h2>
                  <span className="text-[11px] text-[#667085]">{journals.length} sesi</span>
                </div>

                {journals.length === 0 ? (
                  <p className="text-xs text-[#667085] py-3">Belum ada pertemuan dibuka pada {sessionDate}.</p>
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
                              ? 'border-[#4B3B78] bg-[#EDEAF5]/40'
                              : 'border-[#E5E7EB] bg-white hover:bg-[#FAF9FD]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[#172033]">
                              Kelas {j.class_name} · {j.subject_name || j.subject_code} (JP {j.period_number})
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                j.status === 'CLOSED'
                                  ? 'bg-[#F7FCF9] text-[#1C5038]'
                                  : 'bg-[#FFF6D6] text-[#5C4305]'
                              }`}
                            >
                              {j.status}
                            </span>
                          </div>
                          {j.is_substitute && (
                            <p className="text-[10px] font-semibold text-[#4F8FBB] mt-1">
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
                <div className="rounded-[12px] border border-dashed border-[#E5E7EB] bg-white p-10 text-center space-y-2">
                  <p className="text-sm font-bold text-[#172033]">Pilih atau Buka Pertemuan Terlebih Dahulu</p>
                  <p className="text-xs text-[#667085] max-w-md mx-auto">
                    Klik <strong>Buka Pertemuan</strong> pada jadwal hari ini atau pilih salah satu jurnal pertemuan untuk mengisi materi pokok CP/TP dan status kehadiran siswa.
                  </p>
                </div>
              ) : (
                <div className="rounded-[12px] border border-[#E5E7EB] bg-white p-5 shadow-xs space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E5E7EB]">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#EDEAF5] text-[#30264F]">
                          Kelas {activeDetail.journal.class_name} · JP {activeDetail.journal.period_number}
                        </span>
                        {activeDetail.journal.is_substitute && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#E4F1F8] text-[#183A4B]">
                            Guru Piket / Pengganti
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-bold text-[#172033] mt-1">
                        {activeDetail.journal.subject_name || activeDetail.journal.subject_code}
                      </h3>
                      <p className="text-[11px] text-[#667085]">
                        Tanggal: {activeDetail.journal.session_date} · Pencatat: {activeDetail.journal.recorded_by_teacher_name || activeDetail.journal.recorded_by_teacher_id}
                      </p>
                    </div>

                    {!isReadOnlyRole && activeDetail.journal.status !== 'CLOSED' && (
                      <button
                        type="button"
                        onClick={handleCloseJournal}
                        className="px-3 py-1.5 rounded-[8px] border border-[#A9D8BC] bg-[#F7FCF9] text-xs font-bold text-[#1C5038] hover:bg-[#ebf8f0] cursor-pointer self-start"
                      >
                        Tutup Pertemuan (Selesai)
                      </button>
                    )}
                  </div>

                  {/* Selektor Modul Ajar / RPP Terbit (FR-02 -> FR-03) */}
                  {!isReadOnlyRole && publishedModules.length > 0 && (
                    <div className="rounded-[10px] border border-[#B9B0D2] bg-[#FAF9FD] p-3 space-y-1.5">
                      <label className="block text-[11px] font-bold text-[#30264F] uppercase">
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
                        className="w-full rounded-[8px] border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-semibold text-[#172033]"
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
                      <label className="block text-[11px] font-bold text-[#667085] uppercase mb-1">
                        Materi Pokok / Ringkasan Kegiatan
                      </label>
                      <input
                        type="text"
                        disabled={isReadOnlyRole}
                        value={topicSummary}
                        onChange={(e) => setTopicSummary(e.target.value)}
                        placeholder="Ringkasan materi yang diajarkan hari ini..."
                        className="w-full rounded-[8px] border border-[#E5E7EB] px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-[#667085] uppercase mb-1">
                        Referensi CP / TP / Modul Ajar
                      </label>
                      <input
                        type="text"
                        disabled={isReadOnlyRole}
                        value={cpTpRef}
                        onChange={(e) => setCpTpRef(e.target.value)}
                        placeholder="Kode TP atau tautan modul ajar..."
                        className="w-full rounded-[8px] border border-[#E5E7EB] px-3 py-2 text-xs"
                      />
                    </div>
                  </div>

                  {/* Quick Scan QR & Batch Hadir */}
                  {!isReadOnlyRole && (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-[#F8F9FC] p-3 rounded-[10px] border border-[#E5E7EB]">
                      <form onSubmit={handleScanQR} className="flex items-center gap-2 flex-1">
                        <input
                          type="text"
                          value={qrInput}
                          onChange={(e) => setQrInput(e.target.value)}
                          placeholder="Scan QR Token atau ketik NISN siswa..."
                          className="flex-1 rounded-[8px] border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs"
                        />
                        <button
                          type="submit"
                          className="px-3 py-1.5 rounded-[8px] bg-[#4F8FBB] text-xs font-bold text-white cursor-pointer"
                        >
                          Scan Hadir
                        </button>
                      </form>
                      <button
                        type="button"
                        onClick={handleMarkAllHadir}
                        className="px-3 py-1.5 rounded-[8px] border border-[#A9D8BC] bg-[#F7FCF9] text-xs font-bold text-[#1C5038] cursor-pointer"
                      >
                        Tandai Semua Hadir
                      </button>
                    </div>
                  )}

                  {/* Tabel Presensi 7 Status */}
                  <div className="overflow-x-auto rounded-[10px] border border-[#E5E7EB]">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-[#F8F9FC] text-[#667085] border-b border-[#E5E7EB]">
                        <tr>
                          <th className="px-3 py-2.5 font-bold w-10 text-center">No</th>
                          <th className="px-3 py-2.5 font-bold">Nama Siswa &amp; NISN</th>
                          <th className="px-3 py-2.5 font-bold w-40">Status Kehadiran</th>
                          <th className="px-3 py-2.5 font-bold">Catatan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5E7EB]">
                        {attendanceRows.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="px-4 py-8 text-center text-[#667085]">
                              Belum ada daftar siswa aktif untuk kelas ini.
                            </td>
                          </tr>
                        ) : (
                          attendanceRows.map((row, idx) => (
                            <tr key={row.student_sso_id} className="hover:bg-[#FAF9FD]">
                              <td className="px-3 py-2 text-center font-semibold text-[#667085]">{idx + 1}</td>
                              <td className="px-3 py-2">
                                <div className="font-bold text-[#172033]">{row.student_name}</div>
                                <div className="text-[10px] font-mono text-[#667085]">NISN: {row.student_nisn || '-'}</div>
                              </td>
                              <td className="px-3 py-2">
                                <select
                                  disabled={isReadOnlyRole}
                                  value={row.status}
                                  onChange={(e) =>
                                    handleUpdateStudentStatus(row.student_sso_id, 'status', e.target.value)
                                  }
                                  className="w-full rounded-[6px] border border-[#E5E7EB] bg-white px-2 py-1.5 text-xs font-bold text-[#172033]"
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
                                  className="w-full rounded-[6px] border border-[#E5E7EB] px-2.5 py-1.5 text-xs"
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
                        className="px-5 py-2 rounded-[8px] bg-[#4B3B78] text-xs font-bold text-white hover:bg-[#3D2E66] disabled:opacity-50 cursor-pointer"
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
        <section className="rounded-[12px] border border-[#E5E7EB] bg-white p-5 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#172033]">
                Usulan Agregat Harian S/I/A untuk Wali Kelas
              </h2>
              <p className="text-xs text-[#667085]">
                Presensi per jam pelajaran dideduplikasi per hari tanggal pertemuan (Alpha 3 JP dalam 1 hari = 1 hari Alfa).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={walasClass}
                onChange={(e) => setWalasClass(e.target.value)}
                className="rounded-[8px] border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-semibold"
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
                  className="px-4 py-2 rounded-[8px] bg-[#4B3B78] text-xs font-bold text-white hover:bg-[#3D2E66] disabled:opacity-50 cursor-pointer"
                >
                  {syncingWalas ? 'Menyinkronkan...' : 'Sinkronkan ke Rekap Rapor Wali Kelas'}
                </button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto rounded-[10px] border border-[#E5E7EB]">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#F8F9FC] text-[#667085] border-b border-[#E5E7EB]">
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
              <tbody className="divide-y divide-[#E5E7EB]">
                {loadingWalas ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-[#667085]">
                      Menghitung agregasi harian dari jurnal presensi JP...
                    </td>
                  </tr>
                ) : walasRecap.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-[#667085]">
                      Belum ada catatan jurnal presensi pada kelas {walasClass || '-'} semester ini.
                    </td>
                  </tr>
                ) : (
                  walasRecap.map((row) => (
                    <tr key={row.student_id} className="hover:bg-[#FAF9FD]">
                      <td className="px-3 py-2.5">
                        <div className="font-bold text-[#172033]">{row.student_name}</div>
                        <div className="text-[10px] font-mono text-[#667085]">NISN: {row.nisn || '-'}</div>
                      </td>
                      <td className="px-3 py-2.5 text-center font-bold text-[#2E7D5B]">{row.hadir}</td>
                      <td className="px-3 py-2.5 text-center font-semibold text-[#4F8FBB]">{row.sakit}</td>
                      <td className="px-3 py-2.5 text-center font-semibold text-[#4B3B78]">{row.izin}</td>
                      <td className="px-3 py-2.5 text-center font-bold text-[#C0392B]">{row.alfa}</td>
                      <td className="px-3 py-2.5 text-center">{row.terlambat_jp}</td>
                      <td className="px-3 py-2.5 text-center font-semibold text-[#C0392B]">{row.bolos_jp}</td>
                      <td className="px-3 py-2.5 text-center text-[#667085]">{row.total_jp}</td>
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
        <div className="rounded-[12px] border border-[#E5E7EB] bg-white p-8 text-center text-xs text-[#667085]">
          Memuat halaman presensi &amp; jurnal mengajar...
        </div>
      }
    >
      <PresensiJurnalContent />
    </Suspense>
  );
}
