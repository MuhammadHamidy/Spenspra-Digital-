'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Broadcast,
  CalendarCheck,
  Clock,
  ClockCounterClockwise,
  Eye,
  Info,
  Plus,
  QrCode,
} from '@phosphor-icons/react';
import {
  Badge,
  Button,
  PageHeader,
  Panel,
  StatCard,
  Tile,
} from '@/components/ui';
import Modal from '@/components/Modal';
import { attendanceApi } from '@/lib/attendanceApi';

export default function AttendanceDashboardPage() {
  const router = useRouter();
  const [sessions, setSessions] = useState([]);
  const [classList, setClassList] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  // Modal Buka Kelas Baru
  const [isOpenModalActive, setIsOpenModalActive] = useState(false);
  const [selectedClassId, setSelectedClassId] = useState('');
  const [topic, setTopic] = useState('');
  const [sessionNumber, setSessionNumber] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchSessions = async () => {
    setIsLoading(true);
    const res = await attendanceApi.getSessions();
    if (res.success && res.data) {
      setSessions(res.data);
    } else {
      setSessions([]);
    }
    setIsLoading(false);
  };

  const fetchClasses = async () => {
    const res = await attendanceApi.getClasses();
    if (res.success && Array.isArray(res.data) && res.data.length > 0) {
      setClassList(res.data);
      setSelectedClassId(res.data[0].id);
    } else {
      setClassList([]);
    }
  };

  useEffect(() => {
    fetchSessions();
    fetchClasses();
  }, []);

  const handleOpenClass = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);

    const res = await attendanceApi.openSession(selectedClassId, topic, sessionNumber);
    setIsSubmitting(false);

    if (res.success && res.data) {
      setIsOpenModalActive(false);
      router.push(`/attendance/session/${res.data.id || res.data.session_id}`);
    } else {
      setIsSubmitting(false);
    }
  };

  const activeSessions = sessions.filter((s) => s.status === 'OPEN');
  const closedSessions = sessions.filter((s) => s.status === 'CLOSED');

  return (
    <div className="page">
      {/* Header */}
      <PageHeader
        category="kurikulum_presensi"
        badge="Presensi Kelas"
        title="Dashboard Presensi & Jadwal Kelas"
        keyword="Presensi"
        subtitle="Portal guru untuk mengelola sesi presensi harian di ruang kelas."
        actions={
          <Button
            variant="primary"
            size="md"
            onClick={() => setIsOpenModalActive(true)}
            startIcon={<Plus size={16} weight="duotone" aria-hidden="true" />}
          >
            Buka Sesi Baru
          </Button>
        }
      />

      {/* Ringkasan Sesi */}
      <div className="stats-grid">
        <StatCard
          label="Sesi Terbuka"
          value={activeSessions.length}
          hint="Sedang berlangsung"
          tone="success"
          loading={isLoading}
          icon={<Broadcast size={24} weight="duotone" aria-hidden="true" />}
        />
        <StatCard
          label="Riwayat Sesi"
          value={closedSessions.length}
          hint="Sesi telah ditutup"
          tone="primary"
          loading={isLoading}
          icon={<ClockCounterClockwise size={24} weight="duotone" aria-hidden="true" />}
        />
        <StatCard
          label="Total Sesi"
          value={sessions.length}
          hint="Seluruh sesi tercatat"
          tone="info"
          loading={isLoading}
          icon={<CalendarCheck size={24} weight="duotone" aria-hidden="true" />}
        />
      </div>

      {isLoading ? (
        <Panel>
          <Tile tone="primary" className="flex flex-col items-center justify-center gap-2 py-12">
            <span className="spinner" aria-hidden="true" />
            <p className="card-subtitle m-0">Memuat daftar sesi presensi...</p>
          </Tile>
        </Panel>
      ) : (
        <>
          {/* Section: Sesi Sedang Berlangsung */}
          {activeSessions.length > 0 && (
            <Panel
              title={`Sesi Kelas Sedang Terbuka (${activeSessions.length})`}
              icon={<Broadcast size={20} weight="duotone" aria-hidden="true" />}
              badges={<Badge tone="success">Aktif</Badge>}
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {activeSessions.map((s) => {
                  const percent = s.total_students
                    ? Math.min(100, Math.round(((s.total_present ?? 0) / s.total_students) * 100))
                    : 0;

                  return (
                    <Tile
                      key={s.id}
                      tone="success"
                      className="flex flex-col justify-between gap-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <Badge tone="success">Sesi Terbuka</Badge>
                          <h3 className="card-title mt-2 mb-1">
                            Kelas {s.class_name} — Sesi #{s.session_number}
                          </h3>
                          <p className="card-subtitle m-0">{s.topic}</p>
                        </div>

                        <span className="hint shrink-0 inline-flex items-center gap-1">
                          <Clock size={14} weight="duotone" aria-hidden="true" />
                          <span>{s.start_time || '07:30'} WIB</span>
                        </span>
                      </div>

                      {/* Ringkasan Kehadiran */}
                      <div className="kv-panel">
                        <div className="kv-row">
                          <span className="list-meta">Kehadiran Terkini:</span>
                          <span className="list-title">
                            {s.total_present ?? 0} / {s.total_students ?? 0} Hadir
                          </span>
                        </div>
                        <progress
                          className="progress progress-success"
                          value={percent}
                          max={100}
                        />
                      </div>

                      <Button
                        variant="tone"
                        tone="success"
                        size="md"
                        className="w-full"
                        onClick={() => router.push(`/attendance/session/${s.id}`)}
                        startIcon={<QrCode size={16} weight="duotone" aria-hidden="true" />}
                      >
                        Masuk ke Layar Pemindai
                      </Button>
                    </Tile>
                  );
                })}
              </div>
            </Panel>
          )}

          {/* Section: Riwayat Sesi Kelas Lampau */}
          <Panel
            title="Riwayat Sesi Kelas Sebelumnya"
            icon={<ClockCounterClockwise size={20} weight="duotone" aria-hidden="true" />}
            badges={<Badge tone="primary">{closedSessions.length} Sesi</Badge>}
          >
            {closedSessions.length > 0 ? (
              <div className="list">
                {closedSessions.map((cs) => (
                  <Tile
                    key={cs.id}
                    tone="primary"
                    className="flex items-center justify-between gap-3 flex-wrap"
                  >
                    <div className="flex flex-col gap-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge tone="primary">Kelas {cs.class_name}</Badge>
                        <span className="list-title truncate">
                          {cs.topic}
                        </span>
                      </div>
                      <div className="list-meta">
                        Tanggal: {cs.date} | Sesi #{cs.session_number}
                      </div>
                    </div>

                    <div className="actions">
                      <div className="hidden sm:flex items-center gap-2">
                        <Badge tone="success">
                          Hadir: {cs.total_present || 0} Siswa
                        </Badge>
                        <Badge tone="danger">
                          Alpha: {cs.total_alpha || 0} Siswa
                        </Badge>
                      </div>

                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => router.push(`/attendance/session/${cs.id}`)}
                        startIcon={<Eye size={16} weight="duotone" aria-hidden="true" />}
                      >
                        Lihat Roster
                      </Button>
                    </div>
                  </Tile>
                ))}
              </div>
            ) : (
              <Tile tone="primary" className="text-center py-8">
                <p className="list-meta m-0">Belum ada riwayat sesi yang ditutup.</p>
              </Tile>
            )}
          </Panel>
        </>
      )}

      {/* Modal Buka Sesi Baru */}
      <Modal
        isOpen={isOpenModalActive}
        onClose={() => setIsOpenModalActive(false)}
        title="Buka Sesi Presensi Baru"
        footerActions={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setIsOpenModalActive(false)}
            >
              Batal
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={isSubmitting}
              onClick={handleOpenClass}
            >
              Buka Sesi Sekarang
            </Button>
          </>
        }
      >
        <form onSubmit={handleOpenClass} className="form">
          <div className="field field-full">
            <label className="label required" htmlFor="attendance-class-select">
              Pilih Rombel / Kelas
            </label>
            <select
              id="attendance-class-select"
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="select"
            >
              {classList.length > 0 ? (
                classList.map((c) => (
                  <option key={c.id} value={c.id}>
                    Kelas {c.class_code || c.name} — {c.course_name || c.subject || c.course_code || 'Mata Pelajaran'}
                  </option>
                ))
              ) : (
                <option value="">Memuat data kelas dari sistem...</option>
              )}
            </select>
          </div>

          <div className="field field-full">
            <label className="label required" htmlFor="attendance-session-number">
              Nomor Pertemuan (Sesi)
            </label>
            <input
              id="attendance-session-number"
              type="number"
              min="1"
              max="36"
              value={sessionNumber}
              onChange={(e) => setSessionNumber(e.target.value)}
              className="input"
              required
            />
          </div>

          <div className="field field-full">
            <label className="label required" htmlFor="attendance-topic">
              Topik Materi Pembelajaran
            </label>
            <input
              id="attendance-topic"
              type="text"
              placeholder="Contoh: Operasi Bilangan Pecahan"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="input"
              required
            />
          </div>

          <div className="alert alert-info field-full">
            <Info size={20} weight="duotone" className="shrink-0" aria-hidden="true" />
            <span>
              Toleransi waktu hadir tepat waktu adalah 15 menit dari sesi dibuka. Siswa yang memindai kartu setelah 15 menit akan ditandai sebagai Terlambat.
            </span>
          </div>
        </form>
      </Modal>
    </div>
  );
}
