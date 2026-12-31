'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Image from 'next/image';
import {
  ArrowRight,
  CalendarBlank,
  ChalkboardTeacher,
  CheckCircle,
  ClipboardText,
  Clock,
  FirstAidKit,
  House,
  IdentificationCard,
  Info,
  Lock,
  Plus,
  QrCode,
  SignOut,
  Users,
  WarningCircle,
} from '@phosphor-icons/react';
import dynamic from 'next/dynamic';
import AttendanceBadge from '@/components/AttendanceBadge';
import Modal from '@/components/Modal';

const QRViewfinder = dynamic(() => import('@/components/QRViewfinder'), {
  ssr: false,
  loading: () => <div className="empty py-6 text-xs">Menyiapkan pemindai barcode...</div>,
});
import ConfirmModal from '@/components/ConfirmModal';
import { Badge, Button, Panel, StatCard, Tile } from '@/components/ui';
import { attendanceApi } from '@/lib/attendanceApi';
import { attendanceAudio } from '@/lib/attendanceAudio';
import { findStudentByTokenOrNisn } from '@/lib/studentDirectory';
import { classApiAdapter } from '@/lib/features/classes/infrastructure/classApiAdapter';

function classScheduleTime(item) {
  if (item.schedule_start_time || item.schedule_end_time) {
    return [item.schedule_start_time, item.schedule_end_time].filter(Boolean).join(' - ');
  }
  return item.schedule_time || 'Jam belum ditentukan';
}

export default function GuruMobilePortal({ user, onLogout }) {
  // Navigation Tabs: 'beranda' | 'scan' | 'absensi'
  const [activeTab, setActiveTab] = useState('beranda');
  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);

  // Sesi Data
  const [sessions, setSessions] = useState([]);
  const [activeSession, setActiveSession] = useState(null);
  const [selectedSessionId, setSelectedSessionId] = useState(null);
  const [sessionDetail, setSessionDetail] = useState(null);
  const [attendances, setAttendances] = useState([]);
  const [summary, setSummary] = useState({
    total_students: 0,
    total_hadir: 0,
    total_late: 0,
    total_sakit: 0,
    total_izin: 0,
    total_alpha: 0,
    total_pending: 0,
  });

  // Timer 15 Menit
  const [remainingTime, setRemainingTime] = useState('15:00');
  const [isCutoffPassed, setIsCutoffPassed] = useState(false);

  // Scan Feedback
  const [lastScanResult, setLastScanResult] = useState(null);
  const [feedbackState, setFeedbackState] = useState('idle'); // 'idle' | 'success' | 'error'
  const [statusMessage, setStatusMessage] = useState('');
  const lastScanTimestamp = useRef(0);
  const keyBuffer = useRef('');
  const keyTimer = useRef(null);

  // Modals
  const [isScanSuccessModalOpen, setIsScanSuccessModalOpen] = useState(false);
  const [scannedStudentData, setScannedStudentData] = useState(null);
  const scanSuccessTimerRef = useRef(null);
  const [isOpenClassModalOpen, setIsOpenClassModalOpen] = useState(false);
  const [isCloseClassModalOpen, setIsCloseClassModalOpen] = useState(false);
  const [isOverrideModalOpen, setIsOverrideModalOpen] = useState(false);
  const [selectedStudentForOverride, setSelectedStudentForOverride] = useState(null);
  const [overrideStatus, setOverrideStatus] = useState('SAKIT');
  const [overrideNotes, setOverrideNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form Buka Kelas
  const [assignedClasses, setAssignedClasses] = useState([]);
  const [newClassId, setNewClassId] = useState('');
  const [newSessionNumber, setNewSessionNumber] = useState(1);
  const [newTopic, setNewTopic] = useState('');

  // Filter & Search Absensi
  const [searchRoster, setSearchRoster] = useState('');
  const [filterRosterStatus, setFilterRosterStatus] = useState('ALL');

  const fetchAssignedClasses = useCallback(async () => {
    if (!user?.id) return;
    const classList = await classApiAdapter.getAll({ dosenId: user.id });
    setAssignedClasses(classList);
    setNewClassId((current) => current || classList[0]?.id || '');
  }, [user?.id]);

  useEffect(() => {
    fetchAssignedClasses().catch(() => setAssignedClasses([]));
  }, [fetchAssignedClasses]);

  // 1. Fetch Daftar Sesi
  const fetchSessionsList = useCallback(async () => {
    const res = await attendanceApi.getSessions({ teacher_id: user?.id || '' });
    const sessionList = res.success && Array.isArray(res.data) ? res.data : [];

    setSessions(sessionList);

    const openSess = sessionList.find((s) => s.status === 'OPEN');
    if (openSess) {
      setActiveSession(openSess);
      if (!selectedSessionId) {
        setSelectedSessionId(openSess.id);
      }
    } else if (sessionList.length > 0) {
      setActiveSession(null);
      setSelectedSessionId((current) => (
        current && sessionList.some((session) => session.id === current)
          ? current
          : sessionList[0].id
      ));
    } else {
      setActiveSession(null);
      setSelectedSessionId(null);
      setSessionDetail(null);
      setAttendances([]);
      setSummary({
        total_students: 0,
        total_hadir: 0,
        total_late: 0,
        total_sakit: 0,
        total_izin: 0,
        total_alpha: 0,
        total_pending: 0,
      });
    }
  }, [user?.id]);

  useEffect(() => {
    fetchSessionsList();
  }, [fetchSessionsList]);

  // 2. Fetch Detail Sesi Terpilih (Roster & Summary)
  const fetchSelectedSessionDetail = useCallback(async (sessId) => {
    if (!sessId) {
      setSessionDetail(null);
      setAttendances([]);
      return;
    }
    const res = await attendanceApi.getSessionDetail(sessId);
    if (res.success && res.data) {
      setSessionDetail(res.data.session);
      setAttendances(res.data.attendances || []);
      setSummary(res.data.summary || {});
    } else {
      setSessionDetail(null);
      setAttendances([]);
      setSummary({
        total_students: 0,
        total_hadir: 0,
        total_late: 0,
        total_sakit: 0,
        total_izin: 0,
        total_alpha: 0,
        total_pending: 0,
      });
    }
  }, []);

  useEffect(() => {
    if (selectedSessionId) {
      fetchSelectedSessionDetail(selectedSessionId);
    }
  }, [selectedSessionId, fetchSelectedSessionDetail]);

  // 3. Countdown Timer 15 Menit Sesi Aktif
  useEffect(() => {
    if (!activeSession || activeSession.status !== 'OPEN') return;

    const timer = setInterval(() => {
      const now = new Date().getTime();
      const cutoffTime = activeSession.late_cutoff_at
        ? new Date(activeSession.late_cutoff_at).getTime()
        : activeSession.opened_at
        ? new Date(activeSession.opened_at).getTime() + 15 * 60 * 1000
        : now;

      const diff = cutoffTime - now;

      if (diff <= 0) {
        setRemainingTime('00:00');
        setIsCutoffPassed(true);
      } else {
        const mins = Math.floor(diff / 60000);
        const secs = Math.floor((diff % 60000) / 1000);
        setRemainingTime(
          `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
        );
        setIsCutoffPassed(false);
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [activeSession]);

  // 4. Scan Handler
  const handleScan = useCallback(
    async (qrToken) => {
      const trimmedToken = qrToken.trim();
      if (!trimmedToken) return;

      const now = Date.now();
      if (now - lastScanTimestamp.current < 1000) return;
      lastScanTimestamp.current = now;

      const currentSessId = activeSession?.id || selectedSessionId;
      if (!currentSessId) {
        alert('Buka sesi kelas terlebih dahulu sebelum memindai kartu QR!');
        return;
      }

      try {
        const res = await attendanceApi.scanQRCode(currentSessId, trimmedToken);

        if (res.success && res.data) {
          attendanceAudio.playSuccessBeep();
          setFeedbackState('success');
          setLastScanResult(res.data);
          setScannedStudentData(res.data);
          setIsScanSuccessModalOpen(true);
          setStatusMessage(`Hadir: ${res.data.full_name}`);

          if (scanSuccessTimerRef.current) clearTimeout(scanSuccessTimerRef.current);
          scanSuccessTimerRef.current = setTimeout(() => {
            setIsScanSuccessModalOpen(false);
          }, 3000);

          setTimeout(() => setFeedbackState('idle'), 600);
          fetchSelectedSessionDetail(currentSessId);
        } else {
          // Fallback cerdas jika backend offline: Cocokkan token dengan direktori data siswa
          const matchedStudent = findStudentByTokenOrNisn(trimmedToken);

          if (matchedStudent) {
            attendanceAudio.playSuccessBeep();
            setFeedbackState('success');
            const resultData = {
              full_name: matchedStudent.name,
              nisn: matchedStudent.nisn,
              class_name: matchedStudent.className || activeSession?.class_name || '7A',
              status: isCutoffPassed ? 'TERLAMBAT' : 'HADIR',
              scan_time: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
            };
            setLastScanResult(resultData);
            setScannedStudentData(resultData);
            setIsScanSuccessModalOpen(true);
            setStatusMessage(`Presensi berhasil: ${resultData.full_name} (${resultData.status})`);

            // Perbarui daftar kehadiran lokal
            setAttendances((prev) => {
              const exists = prev.find((a) => a.nisn === matchedStudent.nisn);
              if (exists) {
                return prev.map((a) =>
                  a.nisn === matchedStudent.nisn ? { ...a, status: resultData.status, timestamp: new Date().toISOString() } : a
                );
              }
              return [
                {
                  id: `att-mock-${Date.now()}`,
                  student_id: matchedStudent.id,
                  student_name: matchedStudent.name,
                  nisn: matchedStudent.nisn,
                  status: resultData.status,
                  timestamp: new Date().toISOString(),
                },
                ...prev,
              ];
            });

            if (scanSuccessTimerRef.current) clearTimeout(scanSuccessTimerRef.current);
            scanSuccessTimerRef.current = setTimeout(() => {
              setIsScanSuccessModalOpen(false);
            }, 3000);

            setTimeout(() => setFeedbackState('idle'), 600);
          } else {
            // Jika token QR tidak cocok dengan siswa mana pun
            attendanceAudio.playErrorBuzzer();
            setFeedbackState('error');
            setStatusMessage(`Kartu QR tidak terdaftar di sistem: ${trimmedToken}`);
            setTimeout(() => setFeedbackState('idle'), 1500);
          }
        }
      } catch (err) {
        attendanceAudio.playErrorBuzzer();
        setFeedbackState('error');
        setStatusMessage('Gagal membaca kartu QR');
        setTimeout(() => setFeedbackState('idle'), 600);
      }
    },
    [activeSession, selectedSessionId, isCutoffPassed, fetchSelectedSessionDetail]
  );

  // 5. Global Keyboard Listener untuk Scanner USB
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;

      if (e.key === 'Enter') {
        if (keyBuffer.current.length >= 4) {
          handleScan(keyBuffer.current);
        }
        keyBuffer.current = '';
        clearTimeout(keyTimer.current);
        return;
      }

      if (e.key.length === 1) {
        keyBuffer.current += e.key;
        clearTimeout(keyTimer.current);
        keyTimer.current = setTimeout(() => {
          keyBuffer.current = '';
        }, 150);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleScan]);

  // 6. Buka Kelas Baru
  const handleOpenClassSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);

    const cls = assignedClasses.find((c) => c.id === newClassId);
    if (!cls) {
      setIsSubmitting(false);
      return;
    }
    const res = await attendanceApi.openSession(
      newClassId,
      newTopic || cls.course_name || cls.course_code || 'Materi Pembelajaran',
      newSessionNumber,
      user?.id
    );
    setIsSubmitting(false);

    if (res.success && res.data) {
      setIsOpenClassModalOpen(false);
      setSelectedSessionId(res.data.id || res.data.session_id);
      await fetchSessionsList();
      setActiveTab('scan');
    } else {
      setStatusMessage(res.error?.message || res.message || 'Kelas belum dapat dibuka. Silakan coba lagi.');
    }
  };

  // 7. Tutup Kelas
  const handleCloseClassSubmit = async () => {
    if (!activeSession) return;
    setIsSubmitting(true);
    await attendanceApi.closeSession(activeSession.id, user?.id);
    setIsSubmitting(false);

    setIsCloseClassModalOpen(false);
    setActiveSession(null);
    fetchSessionsList();
    if (selectedSessionId) {
      fetchSelectedSessionDetail(selectedSessionId);
    }
  };

  // 8. Edit Kehadiran Manual (Override)
  const handleSaveOverride = async () => {
    if (!selectedStudentForOverride || !selectedSessionId) return;
    setIsSubmitting(true);
    await attendanceApi.manualOverride(
      selectedSessionId,
      selectedStudentForOverride.student_id,
      overrideStatus,
      overrideNotes
    );
    setIsSubmitting(false);

    // Update local roster
    setAttendances((prev) =>
      prev.map((item) =>
        item.id === selectedStudentForOverride.id || item.student_id === selectedStudentForOverride.student_id
          ? { ...item, status: overrideStatus, notes: overrideNotes }
          : item
      )
    );
    setIsOverrideModalOpen(false);
    setSelectedStudentForOverride(null);
  };

  // Filter roster list
  const filteredRoster = attendances.filter((st) => {
    const matchStatus = filterRosterStatus === 'ALL' || st.status === filterRosterStatus;
    const matchSearch =
      !searchRoster ||
      st.student_name?.toLowerCase().includes(searchRoster.toLowerCase()) ||
      st.nisn?.includes(searchRoster);
    return matchStatus && matchSearch;
  });

  return (
    <div className="max-w-md mx-auto min-h-screen flex flex-col relative pb-24 select-none">
      {/* ===================== TOP HEADER MOBILE ===================== */}
      <header className="shell-header px-4 py-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="shell-brand-logo">
            <Image
              src="/image/logo-prambon.png"
              alt="Logo SMPN 1 Prambon"
              width={28}
              height={28}
              className="object-contain"
            />
          </div>
          <div className="min-w-0">
            <span className="hint block uppercase">SMP Negeri 1 Prambon</span>
            <h1 className="list-title truncate max-w-[160px]">
              {user?.fullName || user?.name || 'Guru'}
            </h1>
          </div>
        </div>

        <div className="actions shrink-0">
          {activeSession ? (
            <Badge tone="success">
              Kelas {activeSession.class_name} Buka
            </Badge>
          ) : (
            <Badge tone="primary">
              Belum Ada Kelas
            </Badge>
          )}

          <Button
            variant="danger"
            size="sm"
            onClick={() => setIsLogoutConfirmOpen(true)}
            title="Keluar"
            aria-label="Keluar dari sesi guru"
            className="btn-icon"
          >
            <SignOut size={16} weight="duotone" aria-hidden="true" />
          </Button>
        </div>
      </header>

      {/* ===================== TAB CONTENT AREA ===================== */}
      <main className="flex-1 p-4 space-y-4">
        {/* ================= 1. TAB: BERANDA ================= */}
        {activeTab === 'beranda' && (
          <div className="space-y-4">
            {/* Status Sesi Aktif Banner */}
            {activeSession ? (
              <div className="alert alert-success flex-col items-stretch gap-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Badge tone="success">
                      Sesi Kelas Sedang Terbuka
                    </Badge>
                    <h2 className="card-title mt-2">
                      Kelas {activeSession.class_name} — Sesi #{activeSession.session_number}
                    </h2>
                    <p className="list-meta">{activeSession.topic}</p>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="hint block">Sisa Hadir</span>
                    <Badge tone={isCutoffPassed ? 'danger' : 'warning'} className="tabular-nums">
                      {remainingTime}
                    </Badge>
                  </div>
                </div>

                <div className="flex gap-2">
                  <Button
                    variant="primary"
                    size="sm"
                    className="flex-1"
                    onClick={() => setActiveTab('scan')}
                    startIcon={<QrCode size={16} weight="duotone" aria-hidden="true" />}
                  >
                    Buka Scanner
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    className="flex-1"
                    onClick={() => {
                      setSelectedSessionId(activeSession.id);
                      setActiveTab('absensi');
                    }}
                    startIcon={<ClipboardText size={16} weight="duotone" aria-hidden="true" />}
                  >
                    Kelola Absensi
                  </Button>
                </div>
              </div>
            ) : (
              <Panel
                title="Status Sesi Kelas"
                icon={<ChalkboardTeacher size={20} weight="duotone" aria-hidden="true" />}
              >
                <Tile tone="primary" className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <h2 className="list-title m-0">
                      Belum Ada Kelas Yang Dibuka
                    </h2>
                    <p className="list-meta mt-0.5 m-0">
                      Buka sesi presensi sebelum memulai jam pelajaran.
                    </p>
                  </div>
                  {assignedClasses.length > 0 && (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => setIsOpenClassModalOpen(true)}
                      startIcon={<Plus size={16} weight="duotone" aria-hidden="true" />}
                    >
                      Buka Kelas
                    </Button>
                  )}
                </Tile>
              </Panel>
            )}

            {/* Statistik Presensi Siswa Hari Ini */}
            <section className="space-y-2">
              <h3 className="list-title">
                Ringkasan Kehadiran Hari Ini
              </h3>
              <div className="grid grid-cols-2 gap-3">
                <StatCard
                  label="Hadir"
                  value={activeSession ? Number(summary.total_hadir ?? 0) : 0}
                  tone="success"
                  icon={<CheckCircle size={22} weight="duotone" aria-hidden="true" />}
                />
                <StatCard
                  label="Terlambat"
                  value={activeSession ? Number(summary.total_late ?? 0) : 0}
                  tone="warning"
                  icon={<Clock size={22} weight="duotone" aria-hidden="true" />}
                />
                <StatCard
                  label="Sakit/Izin"
                  value={
                    activeSession
                      ? Number((summary.total_sakit ?? 0) + (summary.total_izin ?? 0))
                      : 0
                  }
                  tone="info"
                  icon={<FirstAidKit size={22} weight="duotone" aria-hidden="true" />}
                />
                <StatCard
                  label="Alpha"
                  value={activeSession ? Number(summary.total_alpha ?? 0) : 0}
                  tone="danger"
                  icon={<WarningCircle size={22} weight="duotone" aria-hidden="true" />}
                />
              </div>
            </section>

            {/* Jadwal Mengajar Guru Hari Ini */}
            <Panel
              title="Jadwal Mengajar Hari Ini"
              subtitle={new Date().toLocaleDateString('id-ID', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              })}
              icon={<CalendarBlank size={20} weight="duotone" aria-hidden="true" />}
            >
              <div className="list">
                {assignedClasses.filter((c) => !c.schedule_day || c.schedule_day === new Date().toLocaleDateString('id-ID', { weekday: 'long' })).map((c) => (
                  <Tile
                    key={c.id}
                    tone="primary"
                    className="flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <span className="list-title block">
                        Kelas {c.class_code} ({c.course_name || c.course_code})
                      </span>
                      <p className="list-meta tabular-nums mt-0.5 m-0">
                        {classScheduleTime(c)} {c.room ? `· Ruang ${c.room}` : ''}
                      </p>
                    </div>

                    <Button
                      variant="tone"
                      tone="primary"
                      size="sm"
                      onClick={() => {
                        setNewClassId(c.id);
                        setNewTopic(`${c.course_name || c.course_code} Pertemuan`);
                        setIsOpenClassModalOpen(true);
                      }}
                    >
                      {activeSession?.class_name === c.code ? 'Sedang Dibuka' : 'Buka'}
                    </Button>
                  </Tile>
                ))}
                {!assignedClasses.length && (
                  <Tile tone="info" className="text-center py-6">
                    <p className="list-meta m-0">
                      Belum ada jadwal kelas yang dipetakan untuk akun guru ini.
                    </p>
                  </Tile>
                )}
                {assignedClasses.length > 0 && !assignedClasses.some((c) => !c.schedule_day || c.schedule_day === new Date().toLocaleDateString('id-ID', { weekday: 'long' })) && (
                  <Tile tone="info" className="text-center py-6">
                    <p className="list-meta m-0">
                      Tidak ada jadwal mengajar untuk hari ini.
                    </p>
                  </Tile>
                )}
              </div>
            </Panel>

            {/* Petunjuk Toleransi 15 Menit */}
            <Panel
              title="Ketentuan Presensi"
              icon={<Info size={20} weight="duotone" aria-hidden="true" />}
            >
              <div className="kv-panel">
                <p className="list-meta m-0">
                  1. Siswa yang memindai QR dalam 15 menit pertama tercatat sebagai <strong>Hadir</strong>.
                </p>
                <p className="list-meta m-0">
                  2. Setelah 15 menit, siswa tercatat sebagai <strong>Terlambat</strong>.
                </p>
                <p className="list-meta m-0">
                  3. Saat kelas ditutup, siswa yang belum memindai otomatis menjadi <strong>Alpha</strong>.
                </p>
              </div>
            </Panel>
          </div>
        )}

        {/* ================= 2. TAB: SCAN ================= */}
        {activeTab === 'scan' && (
          <div className="space-y-4">
            {/* Header Mini Info */}
            <Panel>
              <div className="kv-panel">
                <div className="kv-row">
                  <span className="list-meta">Kelas Aktif</span>
                  <strong className="list-title">
                    {activeSession ? `Kelas ${activeSession.class_name}` : 'Belum Ada Sesi'}
                  </strong>
                </div>
                {activeSession && (
                  <div className="kv-row">
                    <span className="list-meta">Sisa Waktu</span>
                    <Badge tone={isCutoffPassed ? 'danger' : 'warning'} className="tabular-nums">
                      {remainingTime}
                    </Badge>
                  </div>
                )}
              </div>
            </Panel>

            {/* Viewfinder Komponen */}
            <Panel
              title="Pemindai Kartu QR"
              icon={<QrCode size={20} weight="duotone" aria-hidden="true" />}
            >
              <QRViewfinder
                onScan={handleScan}
                isScanning={Boolean(activeSession)}
                feedbackState={feedbackState}
                statusMessage={statusMessage}
              />
            </Panel>

            {/* Kotak Hasil Scan Terakhir */}
            <Panel
              title="Hasil Scan Terakhir"
              icon={<IdentificationCard size={20} weight="duotone" aria-hidden="true" />}
            >
              {lastScanResult ? (
                <Tile tone="success" className="flex items-center gap-3">
                  <div className="shell-avatar w-12 h-12 shrink-0">
                    {lastScanResult.full_name
                      ?.split(' ')
                      .map((n) => n[0])
                      .slice(0, 2)
                      .join('') || 'SW'}
                  </div>

                  <div className="flex-1 min-w-0">
                    <h4 className="list-title truncate m-0">
                      {lastScanResult.full_name}
                    </h4>
                    <p className="list-meta tabular-nums mt-0.5 m-0">
                      NISN: {lastScanResult.nisn} | {lastScanResult.class_name}
                    </p>
                    <div className="mt-2 actions">
                      <AttendanceBadge status={lastScanResult.status} size="sm" />
                      <span className="list-meta tabular-nums">
                        Pukul {lastScanResult.scan_time} WIB
                      </span>
                    </div>
                  </div>
                </Tile>
              ) : (
                <Tile tone="primary" className="text-center py-6">
                  <p className="list-meta m-0">
                    Belum ada siswa memindai pada sesi ini. Arahkan kartu QR siswa ke kamera atau scanner USB.
                  </p>
                </Tile>
              )}
            </Panel>

            {/* Navigasi Cepat ke Kelola Absensi */}
            <Button
              variant="secondary"
              size="md"
              className="w-full"
              onClick={() => setActiveTab('absensi')}
              startIcon={<ClipboardText size={16} weight="duotone" aria-hidden="true" />}
            >
              Lihat &amp; Kelola Daftar Absensi Kelas
            </Button>
          </div>
        )}

        {/* ================= 3. TAB: ABSENSI (BUKA, TUTUP, EDIT KEHADIRAN) ================= */}
        {activeTab === 'absensi' && (
          <div className="space-y-4">
            {/* Header & Aksi Buka Kelas */}
            <Panel
              title="Manajemen Absensi Kelas"
              subtitle="Buka, tutup, dan ubah status kehadiran siswa"
              icon={<ClipboardText size={20} weight="duotone" aria-hidden="true" />}
              action={
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setIsOpenClassModalOpen(true)}
                  startIcon={<Plus size={16} weight="duotone" aria-hidden="true" />}
                >
                  Buka Kelas
                </Button>
              }
            />

            {/* Status Sesi Terbuka & Tombol Tutup Kelas */}
            {activeSession && (
              <div className="alert alert-success flex-col items-stretch gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Badge tone="success">
                      Sesi Aktif Saat Ini
                    </Badge>
                    <h3 className="list-title mt-2">
                      Kelas {activeSession.class_name} — Sesi #{activeSession.session_number}
                    </h3>
                    <p className="list-meta">{activeSession.topic}</p>
                  </div>

                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => setIsCloseClassModalOpen(true)}
                    startIcon={<Lock size={14} weight="duotone" aria-hidden="true" />}
                  >
                    Tutup Kelas
                  </Button>
                </div>

                <div className="flex items-center justify-between gap-2 list-meta">
                  <span className="tabular-nums">
                    Hadir: <strong>{summary.total_hadir ?? 0}</strong> / {summary.total_students ?? 0} Siswa
                  </span>
                  <span className="tabular-nums">
                    Sisa Hadir: <strong>{remainingTime}</strong>
                  </span>
                </div>
              </div>
            )}

            {/* Pemilih Kelas & Sesi */}
            <Panel>
              <div className="field">
                <label className="label">
                  Pilih Sesi Kelas yang Ingin Dikelola:
                </label>
                <select
                  value={selectedSessionId || ''}
                  onChange={(e) => setSelectedSessionId(e.target.value)}
                  className="select"
                >
                  {sessions.length === 0 && (
                    <option value="">Belum ada sesi yang dibuka</option>
                  )}
                  {sessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      Kelas {s.class_name} ({s.date}) — {s.status === 'OPEN' ? '[SEDANG DIBUKA]' : '[DITUTUP]'} — {s.topic}
                    </option>
                  ))}
                </select>
              </div>
            </Panel>

            {/* Roster & Edit Kehadiran Siswa */}
            <Panel
              title="Daftar Kehadiran Siswa"
              icon={<Users size={20} weight="duotone" aria-hidden="true" />}
              badges={
                <Badge tone="info" className="tabular-nums">
                  {filteredRoster.length} Siswa
                </Badge>
              }
            >
              <div className="field">
                <label className="label">Cari Siswa / NISN</label>
                <input
                  type="text"
                  placeholder="Cari siswa atau NISN..."
                  value={searchRoster}
                  onChange={(e) => setSearchRoster(e.target.value)}
                  className="input"
                />
              </div>

              <div className="tabs overflow-x-auto">
                {['ALL', 'HADIR', 'TERLAMBAT', 'SAKIT', 'IZIN', 'ALPHA', 'PENDING'].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setFilterRosterStatus(st)}
                    className={`tab ${filterRosterStatus === st ? 'is-active' : ''}`}
                  >
                    {st === 'ALL' ? 'Semua' : st === 'PENDING' ? 'Belum Scan' : st.charAt(0) + st.slice(1).toLowerCase()}
                  </button>
                ))}
              </div>

              {/* Roster Siswa List */}
              <div className="list max-h-[380px] overflow-y-auto">
                {filteredRoster.length > 0 ? (
                  filteredRoster.map((st, idx) => {
                    const statusTone =
                      st.status === 'HADIR'
                        ? 'success'
                        : st.status === 'TERLAMBAT'
                        ? 'warning'
                        : st.status === 'ALPHA' || st.status === 'ALPA'
                        ? 'danger'
                        : st.status === 'SAKIT'
                        ? 'info'
                        : 'primary';

                    return (
                      <Tile
                        key={st.id || idx}
                        tone={statusTone}
                        className="flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="list-title truncate m-0">
                            {idx + 1}. {st.student_name}
                          </p>
                          <p className="list-meta tabular-nums m-0">
                            NISN: {st.nisn}
                            {st.notes && <span className="ml-1">({st.notes})</span>}
                          </p>
                        </div>

                        <div className="actions shrink-0">
                          <AttendanceBadge status={st.status} size="sm" />
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              setSelectedStudentForOverride(st);
                              setOverrideStatus(st.status === 'PENDING' ? 'HADIR' : st.status);
                              setOverrideNotes(st.notes || '');
                              setIsOverrideModalOpen(true);
                            }}
                          >
                            Ubah
                          </Button>
                        </div>
                      </Tile>
                    );
                  })
                ) : (
                  <Tile tone="primary" className="text-center py-6">
                    <p className="list-meta m-0">
                      Tidak ada siswa pada filter ini.
                    </p>
                  </Tile>
                )}
              </div>
            </Panel>
          </div>
        )}
      </main>

      {/* ===================== FIXED BOTTOM NAVIGATION BAR ===================== */}
      <nav className="topbar fixed bottom-0 left-0 right-0 max-w-md mx-auto z-40 justify-around">
        <button
          type="button"
          onClick={() => setActiveTab('beranda')}
          className={`tab ${activeTab === 'beranda' ? 'is-active' : ''}`}
        >
          <House size={18} weight="duotone" aria-hidden="true" />
          <span>Beranda</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('scan')}
          className={`tab ${activeTab === 'scan' ? 'is-active' : ''}`}
        >
          <QrCode size={18} weight="duotone" aria-hidden="true" />
          <span>Scan</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('absensi')}
          className={`tab ${activeTab === 'absensi' ? 'is-active' : ''}`}
        >
          <ClipboardText size={18} weight="duotone" aria-hidden="true" />
          <span>Absensi</span>
        </button>
      </nav>

      {/* ===================== MODAL BUKA KELAS BARU ===================== */}
      <Modal
        isOpen={isOpenClassModalOpen}
        onClose={() => setIsOpenClassModalOpen(false)}
        title="Buka Sesi Kelas Baru"
        footerActions={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setIsOpenClassModalOpen(false)}
            >
              Batal
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={isSubmitting}
              onClick={handleOpenClassSubmit}
            >
              Mulai Sesi Sekarang
            </Button>
          </>
        }
      >
        <form onSubmit={handleOpenClassSubmit} className="space-y-3">
          <div className="field">
            <label className="label">Pilih Kelas</label>
            <select
              value={newClassId}
              onChange={(e) => setNewClassId(e.target.value)}
              className="select"
            >
              {assignedClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.class_code} — {c.course_name || c.course_code} ({c.schedule_day || 'Hari belum diatur'} {classScheduleTime(c)})
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label className="label">Pertemuan Ke-</label>
            <input
              type="number"
              min="1"
              max="36"
              value={newSessionNumber}
              onChange={(e) => setNewSessionNumber(e.target.value)}
              className="input tabular-nums"
              required
            />
          </div>

          <div className="field">
            <label className="label">Materi Pelajaran</label>
            <input
              type="text"
              placeholder="Contoh: Operasi Bilangan Bulat"
              value={newTopic}
              onChange={(e) => setNewTopic(e.target.value)}
              className="input"
              required
            />
          </div>

          <div className="alert alert-info">
            Batas waktu presensi tepat waktu adalah 15 menit sejak kelas dibuka.
          </div>
        </form>
      </Modal>

      {/* ===================== MODAL TUTUP KELAS ===================== */}
      <Modal
        isOpen={isCloseClassModalOpen}
        onClose={() => setIsCloseClassModalOpen(false)}
        title="Konfirmasi Tutup Kelas"
        footerActions={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setIsCloseClassModalOpen(false)}
            >
              Batal
            </Button>
            <Button
              variant="danger"
              size="sm"
              loading={isSubmitting}
              onClick={handleCloseClassSubmit}
            >
              Tutup Kelas Sekarang
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p>
            Apakah Anda yakin ingin menutup sesi kelas ini? Tindakan ini bersifat permanen.
            Siswa yang masih berstatus <strong>Belum Scan</strong> akan otomatis ditandai sebagai{' '}
            <Badge tone="danger">Alpha</Badge>.
          </p>

          <div className="kv-panel tabular-nums">
            <div className="kv-row">
              <span className="list-meta">Total Hadir:</span>
              <Badge tone="success">
                {summary.total_hadir ?? 0} Siswa
              </Badge>
            </div>
            <div className="kv-row">
              <span className="list-meta">Terlambat:</span>
              <Badge tone="warning">
                {summary.total_late ?? 0} Siswa
              </Badge>
            </div>
            <div className="kv-row">
              <span className="list-meta">Akan Menjadi Alpha:</span>
              <Badge tone="danger">
                {summary.total_pending ?? 0} Siswa
              </Badge>
            </div>
          </div>
        </div>
      </Modal>

      {/* ===================== MODAL EDIT KEHADIRAN MANUAL ===================== */}
      <Modal
        isOpen={isOverrideModalOpen && Boolean(selectedStudentForOverride)}
        onClose={() => setIsOverrideModalOpen(false)}
        title="Ubah Status Kehadiran Siswa"
        footerActions={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setIsOverrideModalOpen(false)}
            >
              Batal
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={isSubmitting}
              onClick={handleSaveOverride}
            >
              Simpan Perubahan
            </Button>
          </>
        }
      >
        {selectedStudentForOverride && (
          <div className="space-y-3">
            <div className="kv-panel">
              <p className="list-title m-0">
                {selectedStudentForOverride.student_name}
              </p>
              <p className="list-meta tabular-nums m-0">
                NISN: {selectedStudentForOverride.nisn}
              </p>
            </div>

            <div className="field">
              <label className="label">Pilih Status Kehadiran</label>
              <div className="grid grid-cols-3 gap-2">
                {['HADIR', 'TERLAMBAT', 'SAKIT', 'IZIN', 'ALPHA'].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setOverrideStatus(st)}
                    className={`tab justify-center ${overrideStatus === st ? 'is-active' : ''}`}
                  >
                    {st.charAt(0) + st.slice(1).toLowerCase()}
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <label className="label">Keterangan / Alasan</label>
              <input
                type="text"
                placeholder="Contoh: Ada surat izin dokter / dispensasi"
                value={overrideNotes}
                onChange={(e) => setOverrideNotes(e.target.value)}
                className="input"
              />
            </div>
          </div>
        )}
      </Modal>

      {/* ===================== POP UP HASIL SCAN BARCODE SISWA ===================== */}
      <Modal
        isOpen={isScanSuccessModalOpen}
        onClose={() => {
          if (scanSuccessTimerRef.current) clearTimeout(scanSuccessTimerRef.current);
          setIsScanSuccessModalOpen(false);
        }}
        title="Hasil Pemindaian Kartu"
        maxWidth="max-w-sm"
        footerActions={
          <Button
            variant="primary"
            className="w-full"
            onClick={() => {
              if (scanSuccessTimerRef.current) clearTimeout(scanSuccessTimerRef.current);
              setIsScanSuccessModalOpen(false);
            }}
            endIcon={<ArrowRight size={16} weight="duotone" aria-hidden="true" />}
          >
            Lanjut Scan Siswa Berikutnya
          </Button>
        }
      >
        {scannedStudentData && (
          <div className="text-center space-y-4">
            <div className="flex justify-center">
              <span className="tile__icon tone-success" aria-hidden="true">
                <CheckCircle size={24} weight="duotone" />
              </span>
            </div>

            <div className="space-y-1">
              <Badge tone="success">
                BARCODE BERHASIL TERDETEKSI
              </Badge>
              <h3 className="card-title mt-2">
                {scannedStudentData.full_name || scannedStudentData.student_name}
              </h3>
              <p className="list-meta tabular-nums">
                NISN: {scannedStudentData.nisn} • Kelas {scannedStudentData.class_name || activeSession?.class_name}
              </p>
            </div>

            <div className="kv-panel text-left">
              <div className="kv-row">
                <span className="hint">Status Presensi</span>
                <Badge tone={scannedStudentData.status === 'TERLAMBAT' ? 'warning' : 'success'}>
                  {scannedStudentData.status === 'TERLAMBAT' ? 'Terlambat' : 'Hadir Tepat Waktu'}
                </Badge>
              </div>
              <div className="kv-row">
                <span className="hint">Waktu Tercatat</span>
                <strong className="list-title tabular-nums">
                  {scannedStudentData.scan_time || 'Baru Saja'}
                </strong>
              </div>
            </div>

            <p className="hint">
              Pop-up otomatis tertutup dalam 3 detik atau klik tombol di bawah
            </p>
          </div>
        )}
      </Modal>

      {/* Logout Confirmation */}
      <ConfirmModal
        isOpen={isLogoutConfirmOpen}
        title="Konfirmasi Keluar Sesi"
        message="Apakah Anda yakin ingin keluar dari sesi guru ini? Sesi presensi aktif akan tetap tersimpan."
        confirmText="Ya, Keluar"
        cancelText="Batal"
        isDanger={true}
        onConfirm={onLogout}
        onCancel={() => setIsLogoutConfirmOpen(false)}
      />
    </div>
  );
}
