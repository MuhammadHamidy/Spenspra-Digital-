'use client';

import React, { useEffect, useState } from 'react';
import {
  ArrowsClockwise,
  Broadcast,
  ChalkboardTeacher,
  ClockCountdown,
  Eye,
  Users,
  WarningCircle,
  XCircle,
} from '@phosphor-icons/react';
import {
  Badge,
  Button,
  PageHeader,
  Panel,
  StatCard,
  Tile,
} from '@/components/ui';
import { attendanceApi } from '@/lib/attendanceApi';

export default function AdminMonitoringPage() {
  const [liveSessions, setLiveSessions] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [lastRefreshed, setLastRefreshed] = useState(new Date());

  const fetchLiveMonitoring = async () => {
    const res = await attendanceApi.getLiveMonitoring();
    if (res.success && res.data) {
      setLiveSessions(res.data);
    } else {
      setLiveSessions([]);
    }
    setLastRefreshed(new Date());
    setIsLoading(false);
  };

  useEffect(() => {
    fetchLiveMonitoring();
    const interval = setInterval(fetchLiveMonitoring, 10000);
    return () => clearInterval(interval);
  }, []);

  const totalPresent = liveSessions.reduce((sum, ls) => sum + (Number(ls.total_present) || 0), 0);
  const totalLate = liveSessions.reduce((sum, ls) => sum + (Number(ls.total_late) || 0), 0);
  const totalAlpha = liveSessions.reduce((sum, ls) => sum + (Number(ls.total_alpha) || 0), 0);

  return (
    <div className="page">
      {/* Header */}
      <PageHeader
        category="presensi"
        badge="Monitoring Langsung"
        title="Monitoring Presensi Kelas"
        keyword="Presensi"
        subtitle="Pantau seluruh ruang kelas yang sedang membuka sesi presensi secara terpusat."
        metaBadges={[
          { label: `Update: ${lastRefreshed.toLocaleTimeString('id-ID')}`, tone: 'info' },
        ]}
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={fetchLiveMonitoring}
            startIcon={<ArrowsClockwise size={16} weight="duotone" aria-hidden="true" />}
          >
            Perbarui
          </Button>
        }
      />

      {/* Ringkasan Statistik Langsung */}
      <div className="stats-grid">
        <StatCard
          label="Sesi Aktif"
          value={liveSessions.length}
          hint="Ruang kelas terbuka"
          tone="primary"
          loading={isLoading}
          icon={<Broadcast size={24} weight="duotone" aria-hidden="true" />}
        />
        <StatCard
          label="Total Hadir"
          value={totalPresent}
          hint="Siswa tercatat hadir"
          tone="success"
          loading={isLoading}
          icon={<Users size={24} weight="duotone" aria-hidden="true" />}
        />
        <StatCard
          label="Terlambat"
          value={totalLate}
          hint="Lewat batas 15 menit"
          tone="warning"
          loading={isLoading}
          icon={<ClockCountdown size={24} weight="duotone" aria-hidden="true" />}
        />
        <StatCard
          label="Alpha"
          value={totalAlpha}
          hint="Belum ada keterangan"
          tone="danger"
          loading={isLoading}
          icon={<XCircle size={24} weight="duotone" aria-hidden="true" />}
        />
      </div>

      {/* Sesi Presensi yang Sedang Berjalan */}
      <Panel
        title="Sesi Kelas Sedang Berjalan"
        subtitle="Pembaruan otomatis setiap 10 detik untuk seluruh kelas aktif."
        icon={<Broadcast size={20} weight="duotone" aria-hidden="true" />}
        badges={
          <Badge tone={liveSessions.length > 0 ? 'success' : 'primary'}>
            {liveSessions.length} Kelas Aktif
          </Badge>
        }
      >
        {isLoading ? (
          <Tile tone="primary" className="flex flex-col items-center justify-center gap-2 py-12">
            <span className="spinner" aria-hidden="true" />
            <p className="card-subtitle m-0">Memuat monitoring presensi...</p>
          </Tile>
        ) : liveSessions.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {liveSessions.map((ls) => {
              const present = ls.total_present || 0;
              const total = ls.total_students ?? 0;
              const percent =
                total > 0 ? Math.min(100, Math.round((present / total) * 100)) : 0;

              const now = Date.now();
              const cutoff = ls.late_cutoff_at ? new Date(ls.late_cutoff_at).getTime() : now;
              const diff = cutoff - now;
              const isPast15m = diff <= 0;
              const mins = Math.max(0, Math.floor(diff / 60000));
              const secs = Math.max(0, Math.floor((diff % 60000) / 1000));
              const cardTone = isPast15m ? 'warning' : 'success';

              return (
                <Tile
                  key={ls.id}
                  tone={cardTone}
                  className="flex flex-col justify-between gap-4"
                >
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <Badge tone="primary">Kelas {ls.class_name}</Badge>
                      <Badge tone={isPast15m ? 'danger' : 'success'}>
                        {isPast15m ? (
                          <WarningCircle size={14} weight="duotone" aria-hidden="true" />
                        ) : (
                          <ClockCountdown size={14} weight="duotone" aria-hidden="true" />
                        )}
                        <span>{isPast15m ? 'Lewat Batas Waktu' : `Sisa: ${mins}m ${secs}s`}</span>
                      </Badge>
                    </div>

                    <div>
                      <h3 className="list-title m-0">{ls.topic}</h3>
                      <p className="card-subtitle m-0 inline-flex items-center gap-1.5">
                        <ChalkboardTeacher size={15} weight="duotone" aria-hidden="true" />
                        <span>Guru: {ls.teacher_name}</span>
                      </p>
                    </div>
                  </div>

                  {/* Statistik Kehadiran */}
                  <div className="kv-panel">
                    <div className="kv-row">
                      <span className="list-meta">Kehadiran:</span>
                      <span className="list-title">
                        {present} / {total} ({percent}%)
                      </span>
                    </div>

                    <progress
                      className="progress progress-success"
                      value={percent}
                      max={100}
                    />

                    <div className="kv-row">
                      <span className="list-meta">Terlambat: {ls.total_late || 0}</span>
                      <span className="list-meta">Alpha: {ls.total_alpha || 0}</span>
                    </div>
                  </div>

                  <Button
                    href={`/attendance/session/${ls.id}`}
                    variant="tone"
                    tone={cardTone}
                    size="sm"
                    className="w-full"
                    startIcon={<Eye size={16} weight="duotone" aria-hidden="true" />}
                  >
                    Pantau Roster Kelas
                  </Button>
                </Tile>
              );
            })}
          </div>
        ) : (
          <Tile tone="primary" className="flex flex-col items-center text-center gap-2 py-10">
            <span className="tile__icon" aria-hidden="true">
              <Broadcast size={24} weight="duotone" />
            </span>
            <div className="list-title">Tidak Ada Kelas Yang Sedang Terbuka</div>
            <p className="list-meta m-0 max-w-md">
              Saat guru membuka sesi presensi kelas, status real-time akan langsung terpantau di sini.
            </p>
          </Tile>
        )}
      </Panel>
    </div>
  );
}
