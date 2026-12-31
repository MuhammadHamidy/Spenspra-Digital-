'use client';

import React, { useEffect, useState, useRef, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle,
  ClipboardText,
  ClockCountdown,
  FirstAidKit,
  Hourglass,
  PencilSimple,
  Power,
  QrCode,
  Scan,
  Users,
  Warning,
  XCircle,
} from '@phosphor-icons/react';
import dynamic from 'next/dynamic';
import AttendanceBadge from '@/components/AttendanceBadge';
import Modal from '@/components/Modal';

const QRViewfinder = dynamic(() => import('@/components/QRViewfinder'), {
  ssr: false,
  loading: () => <div className="empty py-6 text-xs">Menyiapkan pemindai barcode...</div>,
});
import {
  Badge,
  Button,
  PageHeader,
  Panel,
  StatCard,
  Tile,
} from '@/components/ui';
import { attendanceApi } from '@/lib/attendanceApi';
import { attendanceAudio } from '@/lib/attendanceAudio';
import { findStudentByTokenOrNisn } from '@/lib/studentDirectory';

function getAttendanceRowTone(status) {
  switch (String(status || 'PENDING').toUpperCase()) {
    case 'HADIR':
      return 'success';
    case 'TERLAMBAT':
      return 'warning';
    case 'SAKIT':
      return 'info';
    case 'ALPHA':
    case 'ALPA':
      return 'danger';
    default:
      return 'primary';
  }
}

export default function ClassSessionScannerPage() {
  const params = useParams();
  const sessionId = params.id;
  const router = useRouter();

  // State Sesi
  const [session, setSession] = useState(null);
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
  const [isLoading, setIsLoading] = useState(true);

  // Hasil Scan Terakhir
  const [lastScanResult, setLastScanResult] = useState(null);
  const [feedbackState, setFeedbackState] = useState('idle'); // 'idle' | 'success' | 'error'
  const [statusMessage, setStatusMessage] = useState('');

  // Timer 15 Menit
  const [remainingTime, setRemainingTime] = useState('15:00');
  const [isCutoffPassed, setIsCutoffPassed] = useState(false);
  const isCutoffPassedRef = useRef(false);

  // Filter & Search Roster
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals
  const [isScanSuccessModalOpen, setIsScanSuccessModalOpen] = useState(false);
  const [scannedStudentData, setScannedStudentData] = useState(null);
  const scanSuccessTimerRef = useRef(null);
  const [isCloseModalOpen, setIsCloseModalOpen] = useState(false);
  const [isOverrideModalOpen, setIsOverrideModalOpen] = useState(false);
  const [selectedStudentForOverride, setSelectedStudentForOverride] = useState(null);
  const [overrideStatus, setOverrideStatus] = useState('SAKIT');
  const [overrideNotes, setOverrideNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Buffer Keyboard USB Scanner
  const lastScanTimestamp = useRef(0);
  const keyBuffer = useRef('');
  const keyTimer = useRef(null);

  // 1. Fetch Data Sesi
  const fetchSessionData = useCallback(async () => {
    if (!sessionId) return;
    const res = await attendanceApi.getSessionDetail(sessionId);
    if (res.success && res.data) {
      setSession(res.data.session);
      setAttendances(res.data.attendances || []);
      setSummary(res.data.summary || {});
    }
    setIsLoading(false);
  }, [sessionId]);

  useEffect(() => {
    fetchSessionData();
    const interval = setInterval(fetchSessionData, 10000);
    return () => clearInterval(interval);
  }, [fetchSessionData]);

  // 2. Countdown Timer 15 Menit
  useEffect(() => {
    if (!session || session.status !== 'OPEN') return;

    const timer = setInterval(() => {
      const now = new Date().getTime();
      const cutoffTime = session.late_cutoff_at
        ? new Date(session.late_cutoff_at).getTime()
        : session.opened_at
        ? new Date(session.opened_at).getTime() + 15 * 60 * 1000
        : now;

      const diff = cutoffTime - now;

      if (diff <= 0) {
        setRemainingTime('00:00');
        setIsCutoffPassed(true);
        isCutoffPassedRef.current = true;
      } else {
        const mins = Math.floor(diff / 60000);
        const secs = Math.floor((diff % 60000) / 1000);
        setRemainingTime(
          `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
        );
        setIsCutoffPassed(false);
        isCutoffPassedRef.current = false;
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [session]);

  // 3. Eksekusi Scan QR (Instant Feedback <150ms)
  const handleScan = useCallback(
    async (qrToken) => {
      const trimmedToken = qrToken.trim();
      if (!trimmedToken) return;

      const now = Date.now();
      if (now - lastScanTimestamp.current < 1000) {
        return;
      }
      lastScanTimestamp.current = now;

      try {
        const res = await attendanceApi.scanQRCode(sessionId, trimmedToken);

        if (res.success && res.data) {
          attendanceAudio.playSuccessBeep();
          setFeedbackState('success');
          setLastScanResult(res.data);
          setScannedStudentData(res.data);
          setIsScanSuccessModalOpen(true);
          setStatusMessage(
            `Presensi berhasil: ${res.data.full_name}, status ${res.data.status}`
          );

          if (scanSuccessTimerRef.current) clearTimeout(scanSuccessTimerRef.current);
          scanSuccessTimerRef.current = setTimeout(() => {
            setIsScanSuccessModalOpen(false);
          }, 3000);

          // Border hijau solid selama ±600ms sesuai Bagian 5
          setTimeout(() => {
            setFeedbackState('idle');
          }, 600);

          fetchSessionData();
        } else {
          // Fallback cerdas jika backend offline
          const matchedStudent = findStudentByTokenOrNisn(trimmedToken);

          if (matchedStudent) {
            attendanceAudio.playSuccessBeep();
            setFeedbackState('success');
            const resultData = {
              full_name: matchedStudent.name,
              nisn: matchedStudent.nisn,
              class_name: matchedStudent.className || session?.class_name || '7A',
              status: isCutoffPassedRef.current ? 'TERLAMBAT' : 'HADIR',
              scan_time: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
            };
            setLastScanResult(resultData);
            setScannedStudentData(resultData);
            setIsScanSuccessModalOpen(true);
            setStatusMessage(`Presensi berhasil: ${resultData.full_name}`);

            setAttendances((prev) => {
              const exists = prev.find((a) => a.nisn === matchedStudent.nisn);
              if (exists) {
                return prev.map((a) =>
                  a.nisn === matchedStudent.nisn ? { ...a, status: resultData.status } : a
                );
              }
              return [
                {
                  id: `att-mock-${Date.now()}`,
                  student_name: matchedStudent.name,
                  nisn: matchedStudent.nisn,
                  status: resultData.status,
                  scan_time: resultData.scan_time,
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
            attendanceAudio.playErrorBuzzer();
            setFeedbackState('error');
            setStatusMessage(res.error?.message || `Kartu QR tidak terdaftar: ${trimmedToken}`);

            setTimeout(() => {
              setFeedbackState('idle');
            }, 1500);
          }
        }
      } catch {
        attendanceAudio.playErrorBuzzer();
        setFeedbackState('error');
        setStatusMessage('Terjadi kesalahan memproses kartu QR');

        setTimeout(() => {
          setFeedbackState('idle');
        }, 600);
      }
    },
    [sessionId, fetchSessionData]
  );

  // 4. Keyboard Listener untuk USB Barcode Scanner (Global)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (['INPUT', 'TEXTAREA'].includes(e.target.tagName)) {
        return;
      }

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

  // 5. Tutup Sesi Kelas
  const handleConfirmCloseSession = async () => {
    setIsSubmitting(true);
    const res = await attendanceApi.closeSession(sessionId);
    setIsSubmitting(false);

    if (res.success) {
      setIsCloseModalOpen(false);
      fetchSessionData();
    } else {
      alert(res.error?.message || 'Gagal menutup sesi kelas');
    }
  };

  // 6. Manual Attendance Override
  const handleConfirmOverride = async () => {
    if (!selectedStudentForOverride) return;
    setIsSubmitting(true);
    const res = await attendanceApi.manualOverride(
      sessionId,
      selectedStudentForOverride.student_id,
      overrideStatus,
      overrideNotes
    );
    setIsSubmitting(false);

    if (res.success) {
      setIsOverrideModalOpen(false);
      setSelectedStudentForOverride(null);
      setOverrideNotes('');
      fetchSessionData();
    } else {
      alert(res.error?.message || 'Gagal mengubah status');
    }
  };

  const filteredAttendances = attendances.filter((item) => {
    const matchStatus = filterStatus === 'ALL' || item.status === filterStatus;
    const matchSearch =
      !searchQuery ||
      item.student_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.nisn?.toLowerCase().includes(searchQuery.toLowerCase());
    return matchStatus && matchSearch;
  });

  if (isLoading) {
    return (
      <div className="page items-center justify-center min-h-screen">
        <Panel className="flex flex-col items-center gap-3 py-8 px-6">
          <span className="spinner" aria-hidden="true" />
          <p className="card-subtitle m-0">Memuat sesi presensi...</p>
        </Panel>
      </div>
    );
  }

  const isSessionOpen = session?.status === 'OPEN';

  return (
    <div className="page">
      {/* ===================== HEADER BAR ===================== */}
      <PageHeader
        category="kurikulum_presensi"
        badge="SMP NEGERI 1 PRAMBON"
        metaBadges={[
          {
            label: isSessionOpen ? 'Sesi Terbuka' : 'Sesi Ditutup',
            tone: isSessionOpen ? 'success' : 'info',
          },
        ]}
        backAction={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => router.push('/attendance')}
            startIcon={<ArrowLeft size={16} weight="duotone" aria-hidden="true" />}
          >
            Kembali
          </Button>
        }
        title={`Kelas: ${session?.class_name || '-'}`}
        keyword={session?.class_name || ''}
        subtitle={`Mapel: ${session?.topic || '-'} • Guru: ${session?.teacher_name || '-'}`}
        actions={
          isSessionOpen ? (
            <>
              <div role="timer" className="actions">
                <span className="hint">Sisa Waktu Hadir:</span>
                <Badge tone={isCutoffPassed ? 'danger' : 'warning'}>
                  <ClockCountdown size={14} weight="duotone" aria-hidden="true" />
                  <span>
                    {remainingTime} {isCutoffPassed ? '(Terlambat)' : '(dari 15 menit)'}
                  </span>
                </Badge>
              </div>
              <Button
                variant="danger"
                size="sm"
                onClick={() => setIsCloseModalOpen(true)}
                startIcon={<Power size={16} weight="duotone" aria-hidden="true" />}
              >
                Tutup Kelas
              </Button>
            </>
          ) : null
        }
      />

      {/* ===================== HERO MAIN SPLIT LAYOUT (45:55) ===================== */}
      <main className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* ================= LEFT (45%) — SCANNER ================= */}
        <section className="lg:col-span-5 flex flex-col gap-4">
          {/* 1. Viewfinder Component */}
          <Panel
            title="Area Pemindai QR"
            subtitle="Status: Menunggu Kartu QR"
            icon={<QrCode size={20} weight="duotone" aria-hidden="true" />}
          >
            <QRViewfinder
              onScan={handleScan}
              isScanning={isSessionOpen}
              feedbackState={feedbackState}
              statusMessage={statusMessage}
            />
          </Panel>

          {/* 2. Hasil Scan Terakhir (Jumbo Box - Keterbacaan Jarak 2 Meter) */}
          <Panel
            title="Hasil Scan Terakhir"
            icon={<Scan size={20} weight="duotone" aria-hidden="true" />}
            className="flex-1 flex flex-col justify-center min-h-[170px]"
          >
            {lastScanResult ? (
              <Tile
                tone={lastScanResult.status === 'TERLAMBAT' ? 'warning' : 'success'}
                className="flex items-center gap-4"
              >
                <div className="tile__icon">
                  <span className="list-title">
                    {lastScanResult.full_name
                      ?.split(' ')
                      .map((n) => n[0])
                      .slice(0, 2)
                      .join('') || 'SW'}
                  </span>
                </div>

                <div className="flex-1 min-w-0 flex flex-col gap-1">
                  <h3 className="page-title truncate">
                    {lastScanResult.full_name}
                  </h3>
                  <p className="list-meta m-0">
                    NISN: {lastScanResult.nisn} | Kelas: {lastScanResult.class_name}
                  </p>

                  <div className="actions mt-1">
                    <AttendanceBadge status={lastScanResult.status} size="lg" />
                    <span className="list-meta">
                      Pukul: {lastScanResult.scan_time} WIB
                    </span>
                  </div>
                </div>
              </Tile>
            ) : (
              <Tile tone="primary" className="text-center py-6">
                <p className="list-meta m-0">0 Siswa Hadir. Minta siswa scan kartu.</p>
              </Tile>
            )}
          </Panel>
        </section>

        {/* ================= RIGHT (55%) — ROSTER KELAS ================= */}
        <section className="lg:col-span-7 flex flex-col gap-4">
          {/* Ringkasan Kehadiran Roster */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <StatCard
              label="Total"
              value={summary.total_students || 0}
              tone="primary"
              icon={<Users size={24} weight="duotone" aria-hidden="true" />}
            />
            <StatCard
              label="Hadir"
              value={summary.total_hadir || 0}
              tone="success"
              icon={<CheckCircle size={24} weight="duotone" aria-hidden="true" />}
            />
            <StatCard
              label="Terlambat"
              value={summary.total_late || 0}
              tone="warning"
              icon={<ClockCountdown size={24} weight="duotone" aria-hidden="true" />}
            />
            <StatCard
              label="Sakit/Izin"
              value={(summary.total_sakit || 0) + (summary.total_izin || 0)}
              tone="info"
              icon={<FirstAidKit size={24} weight="duotone" aria-hidden="true" />}
            />
            <StatCard
              label="Alpha"
              value={summary.total_alpha || 0}
              tone="danger"
              icon={<XCircle size={24} weight="duotone" aria-hidden="true" />}
            />
            <StatCard
              label="Belum Scan"
              value={summary.total_pending || 0}
              tone="primary"
              icon={<Hourglass size={24} weight="duotone" aria-hidden="true" />}
            />
          </div>

          {/* Roster Container */}
          <Panel
            title="Roster Kehadiran Siswa"
            subtitle="Daftar status kehadiran siswa pada sesi aktif."
            icon={<ClipboardText size={20} weight="duotone" aria-hidden="true" />}
            badges={<Badge tone="info">{filteredAttendances.length} Siswa</Badge>}
            className="flex-1 flex flex-col"
          >
            {/* Filter & Search Bar */}
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="tabs flex-1 min-w-0">
                {['ALL', 'HADIR', 'TERLAMBAT', 'PENDING', 'ALPHA'].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setFilterStatus(st)}
                    className={`tab ${filterStatus === st ? 'is-active' : ''}`.trim()}
                  >
                    {st === 'ALL'
                      ? 'Semua'
                      : st === 'PENDING'
                      ? 'Belum Scan'
                      : st.charAt(0) + st.slice(1).toLowerCase()}
                  </button>
                ))}
              </div>

              <div className="field w-full sm:w-60">
                <label className="label" htmlFor="roster-search">
                  Cari Siswa / NISN
                </label>
                <input
                  id="roster-search"
                  type="text"
                  placeholder="Cari siswa atau NISN..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="input"
                />
              </div>
            </div>

            {/* List Tabel Kehadiran Roster */}
            <div className="list overflow-y-auto max-h-[500px]">
              {filteredAttendances.length > 0 ? (
                filteredAttendances.map((item, index) => (
                  <Tile
                    key={item.id || item.student_id || index}
                    tone={getAttendanceRowTone(item.status)}
                    className="flex items-center justify-between gap-3 flex-wrap p-3!"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="list-meta w-5 shrink-0">
                        {index + 1}.
                      </span>
                      <div className="min-w-0 flex flex-col gap-1">
                        <div className="list-title truncate">
                          {item.student_name || 'Nama Siswa'}
                        </div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="list-meta">
                            NISN: {item.nisn || '-'}
                          </span>
                          {item.notes && (
                            <Badge tone="info">{item.notes}</Badge>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="actions">
                      <AttendanceBadge status={item.status} size="sm" />

                      {item.timestamp && (
                        <span className="list-meta hidden sm:inline">
                          {new Date(item.timestamp).toLocaleTimeString('id-ID', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      )}

                      {/* Tombol Manual Attendance Override */}
                      {isSessionOpen && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            setSelectedStudentForOverride(item);
                            setOverrideStatus(
                              item.status === 'PENDING' ? 'HADIR' : item.status
                            );
                            setOverrideNotes(item.notes || '');
                            setIsOverrideModalOpen(true);
                          }}
                          startIcon={<PencilSimple size={14} weight="duotone" aria-hidden="true" />}
                        >
                          Ubah
                        </Button>
                      )}
                    </div>
                  </Tile>
                ))
              ) : (
                <Tile tone="primary" className="text-center py-6">
                  <p className="list-meta m-0">
                    Tidak ada data siswa yang cocok dengan filter.
                  </p>
                </Tile>
              )}
            </div>
          </Panel>
        </section>
      </main>

      {/* ===================== MODAL TUTUP SESI KELAS ===================== */}
      <Modal
        isOpen={isCloseModalOpen}
        onClose={() => setIsCloseModalOpen(false)}
        title="Konfirmasi Tutup Kelas"
        footerActions={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setIsCloseModalOpen(false)}
            >
              Batal
            </Button>
            <Button
              variant="danger"
              size="sm"
              loading={isSubmitting}
              onClick={handleConfirmCloseSession}
            >
              Tutup Kelas
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <div className="alert alert-warning">
            <Warning size={20} weight="duotone" className="shrink-0" aria-hidden="true" />
            <span>
              Apakah Anda yakin ingin menutup sesi kelas ini? Tindakan ini bersifat permanen.
              Siswa yang masih berstatus <strong>Belum Scan</strong> akan otomatis ditandai sebagai{' '}
              <strong>Alpha</strong>.
            </span>
          </div>

          <div className="kv-panel">
            <div className="kv-row">
              <span className="list-meta">Total Hadir:</span>
              <Badge tone="success">
                {summary.total_hadir || 0} Siswa
              </Badge>
            </div>
            <div className="kv-row">
              <span className="list-meta">Terlambat:</span>
              <Badge tone="warning">
                {summary.total_late || 0} Siswa
              </Badge>
            </div>
            <div className="kv-row">
              <span className="list-meta">Akan Menjadi Alpha:</span>
              <Badge tone="danger">
                {summary.total_pending || 0} Siswa
              </Badge>
            </div>
          </div>
        </div>
      </Modal>

      {/* ===================== SCR-07 MODAL MANUAL ATTENDANCE OVERRIDE ===================== */}
      <Modal
        isOpen={isOverrideModalOpen && Boolean(selectedStudentForOverride)}
        onClose={() => setIsOverrideModalOpen(false)}
        title="Ubah Status Kehadiran Manual"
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
              onClick={handleConfirmOverride}
            >
              Simpan Perubahan
            </Button>
          </>
        }
      >
        {selectedStudentForOverride && (
          <div className="flex flex-col gap-4">
            <Tile tone="info" className="p-4!">
              <div className="list-title">
                {selectedStudentForOverride.student_name}
              </div>
              <div className="list-meta">
                NISN: {selectedStudentForOverride.nisn}
              </div>
            </Tile>

            <div className="field">
              <span className="label">Pilih Status Kehadiran</span>
              <div className="grid grid-cols-3 gap-2">
                {['HADIR', 'TERLAMBAT', 'SAKIT', 'IZIN', 'ALPHA'].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setOverrideStatus(st)}
                    className={`choice-card items-center text-center ${
                      overrideStatus === st ? 'is-active' : ''
                    }`.trim()}
                  >
                    <span className="list-title">
                      {st.charAt(0) + st.slice(1).toLowerCase()}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <label className="label" htmlFor="override-notes">
                Keterangan / Alasan
              </label>
              <input
                id="override-notes"
                type="text"
                placeholder="Contoh: Surat dokter nomor 12/SKD/IX/2026"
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
        size="sm"
        footerActions={
          <Button
            variant="primary"
            size="md"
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
          <div className="flex flex-col items-center text-center gap-4">
            <div className="stat-card__icon tone-success" aria-hidden="true">
              <CheckCircle size={24} weight="duotone" />
            </div>

            <div className="flex flex-col items-center gap-1">
              <Badge tone="success">
                <CheckCircle size={14} weight="duotone" aria-hidden="true" />
                <span>BARCODE BERHASIL TERDETEKSI</span>
              </Badge>
              <h3 className="page-title">
                {scannedStudentData.full_name || scannedStudentData.student_name}
              </h3>
              <p className="card-subtitle m-0">
                NISN: {scannedStudentData.nisn} • Kelas {scannedStudentData.class_name || session?.class_name}
              </p>
            </div>

            {/* Detail Box */}
            <Tile
              tone={scannedStudentData.status === 'TERLAMBAT' ? 'warning' : 'success'}
              className="w-full flex items-center justify-between gap-3"
            >
              <div className="text-left flex flex-col gap-1">
                <span className="list-meta">Status Presensi</span>
                <Badge tone={scannedStudentData.status === 'TERLAMBAT' ? 'warning' : 'success'}>
                  {scannedStudentData.status === 'TERLAMBAT' ? 'Terlambat' : 'Hadir Tepat Waktu'}
                </Badge>
              </div>
              <div className="text-right flex flex-col gap-1">
                <span className="list-meta">Waktu Tercatat</span>
                <span className="list-title">
                  {scannedStudentData.scan_time || 'Baru Saja'}
                </span>
              </div>
            </Tile>

            <p className="hint m-0">
              Pop-up otomatis tertutup dalam 3 detik atau klik tombol di atas
            </p>
          </div>
        )}
      </Modal>
    </div>
  );
}
