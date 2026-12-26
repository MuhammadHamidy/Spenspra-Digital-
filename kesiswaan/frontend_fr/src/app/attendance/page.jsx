'use client';

import AppShell from '@/components/AppShell';
import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Modal from '@/components/Modal';
import { Badge, Button, PageHeader, Panel, StatCard, Tile } from '@/components/ui';
import {
  ArrowRight,
  Clock,
  Plus,
  QrCode,
  UsersThree,
} from '@phosphor-icons/react';
import { attendanceApi } from '@/lib/attendanceApi';

function AttendanceDashboardContent() {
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
    <div className="kesiswaan-page page">
      <PageHeader
        badge="Presensi Kelas QR"
        category="presensi"
        title="Dashboard Presensi & Jadwal Kelas"
        keyword="Presensi"
        subtitle="Portal guru untuk mengelola sesi presensi harian di ruang kelas."
        actions={
          <Button
            variant="primary"
            size="md"
            startIcon={<Plus size={16} weight="duotone" />}
            onClick={() => setIsOpenModalActive(true)}
          >
            Buka Sesi Baru
          </Button>
        }
      />

      <section className="stats-grid">
        <StatCard
          label="Sesi Terbuka"
          value={activeSessions.length}
          category="qr"
          icon={<QrCode size={24} weight="duotone" />}
          loading={isLoading}
        />
        <StatCard
          label="Riwayat Sesi"
          value={closedSessions.length}
          category="presensi"
          icon={<Clock size={24} weight="duotone" />}
          loading={isLoading}
        />
        <StatCard
          label="Total Rombel"
          value={classList.length}
          category="siswa"
          icon={<UsersThree size={24} weight="duotone" />}
          loading={isLoading}
        />
      </section>

      {/* Section: Sesi Sedang Berlangsung */}
      {activeSessions.length > 0 && (
        <Panel
          title={`Sesi Kelas Sedang Terbuka (${activeSessions.length})`}
          icon={<QrCode size={20} weight="duotone" />}
          badges={<Badge tone="success">Aktif</Badge>}
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {activeSessions.map((s) => (
              <Tile
                key={s.id}
                tone="success"
                className="flex flex-col justify-between gap-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Badge tone="success" useToneVar>
                      Sesi Terbuka
                    </Badge>
                    <h3 className="list-title mt-2 mb-0">
                      Kelas {s.class_name} — Sesi #{s.session_number}
                    </h3>
                    <p className="list-meta mt-0.5 mb-0">{s.topic}</p>
                  </div>

                  <span className="list-meta tabular-nums shrink-0">
                    {s.start_time || '07:30'} WIB
                  </span>
                </div>

                {/* Ringkasan Kehadiran */}
                <div className="kv-panel tabular-nums">
                  <div className="flex justify-between items-center">
                    <span className="stat-label">Kehadiran Terkini:</span>
                    <Badge tone="success">
                      {s.total_present ?? 0} / {s.total_students ?? 0} Hadir
                    </Badge>
                  </div>
                  <progress
                    className="progress progress-success"
                    max={100}
                    value={
                      s.total_students
                        ? Math.min(100, Math.round(((s.total_present ?? 0) / s.total_students) * 100))
                        : 0
                    }
                  />
                </div>

                <Button
                  variant="tone"
                  tone="success"
                  size="md"
                  className="w-full"
                  endIcon={<ArrowRight size={16} weight="duotone" />}
                  onClick={() => router.push(`/attendance/session/${s.id}`)}
                >
                  Masuk ke Layar Pemindai
                </Button>
              </Tile>
            ))}
          </div>
        </Panel>
      )}

      {/* Section: Riwayat Sesi Kelas Lampau */}
      <Panel
        title="Riwayat Sesi Kelas Sebelumnya"
        icon={<Clock size={20} weight="duotone" />}
        badges={<Badge tone="primary">{closedSessions.length} sesi</Badge>}
      >
        {isLoading ? (
          <div className="kv-panel items-center text-center py-8">
            <span className="spinner" aria-hidden="true" />
            <p className="hint m-0">Memuat riwayat sesi...</p>
          </div>
        ) : closedSessions.length > 0 ? (
          <div className="list">
            {closedSessions.map((cs) => (
              <Tile
                key={cs.id}
                tone="primary"
                className="flex flex-wrap items-center justify-between gap-3 py-3 px-4"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge tone="primary">
                      Kelas {cs.class_name}
                    </Badge>
                    <h4 className="list-title truncate m-0">
                      {cs.topic}
                    </h4>
                  </div>
                  <p className="list-meta tabular-nums m-0">
                    Tanggal: {cs.date} | Sesi #{cs.session_number}
                  </p>
                </div>

                <div className="actions">
                  <div className="hidden sm:flex items-center gap-2 tabular-nums">
                    <Badge tone="success">
                      Hadir: {cs.total_present || 0} Siswa
                    </Badge>
                    <Badge tone="danger">
                      Alpha: {cs.total_alpha || 0} Siswa
                    </Badge>
                  </div>

                  <Button
                    variant="tone"
                    tone="primary"
                    size="sm"
                    onClick={() => router.push(`/attendance/session/${cs.id}`)}
                  >
                    Lihat Roster
                  </Button>
                </div>
              </Tile>
            ))}
          </div>
        ) : (
          <Tile tone="warning" className="text-center">
            <p className="list-meta m-0">Belum ada riwayat sesi yang ditutup.</p>
          </Tile>
        )}
      </Panel>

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
            <label className="label">
              Pilih Rombel / Kelas
            </label>
            <select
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
            <label className="label required">
              Nomor Pertemuan (Sesi)
            </label>
            <input
              type="number"
              min="1"
              max="36"
              placeholder="Contoh: 1"
              value={sessionNumber}
              onChange={(e) => setSessionNumber(e.target.value)}
              className="input tabular-nums"
              required
            />
          </div>

          <div className="field field-full">
            <label className="label required">
              Topik Materi Pembelajaran
            </label>
            <input
              type="text"
              placeholder="Contoh: Operasi Bilangan Pecahan"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="input"
              required
            />
          </div>

          <div className="alert alert-info field-full">
            Toleransi waktu hadir tepat waktu adalah 15 menit dari sesi dibuka. Siswa yang memindai kartu setelah 15 menit akan ditandai sebagai Terlambat.
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default function AttendanceDashboardPage() {
  return (
    <AppShell>
      <AttendanceDashboardContent />
    </AppShell>
  );
}
