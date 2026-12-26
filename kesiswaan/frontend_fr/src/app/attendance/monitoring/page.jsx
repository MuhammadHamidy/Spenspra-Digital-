'use client';

import AppShell from '@/components/AppShell';
import React, { useEffect, useState } from 'react';
import { Badge, Button, PageHeader, Panel, StatCard, Tile } from '@/components/ui';
import {
  ArrowsClockwise,
  Clock,
  Eye,
  QrCode,
  UsersThree,
  WarningCircle,
} from '@phosphor-icons/react';
import { attendanceApi } from '@/lib/attendanceApi';

function AdminMonitoringContent() {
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

  const totalPresent = liveSessions.reduce((acc, s) => acc + (s.total_present || 0), 0);
  const totalLate = liveSessions.reduce((acc, s) => acc + (s.total_late || 0), 0);
  const totalAlpha = liveSessions.reduce((acc, s) => acc + (s.total_alpha || 0), 0);

  return (
    <div className="kesiswaan-page page">
      <PageHeader
        badge="Monitoring Terpusat"
        category="presensi"
        metaBadges={[
          { label: `Update: ${lastRefreshed.toLocaleTimeString('id-ID')}`, tone: 'info' },
        ]}
        title="Monitoring Presensi Kelas"
        keyword="Monitoring"
        subtitle="Pantau seluruh ruang kelas yang sedang membuka sesi presensi secara terpusat."
        actions={
          <Button
            variant="secondary"
            size="sm"
            startIcon={<ArrowsClockwise size={16} weight="duotone" />}
            onClick={fetchLiveMonitoring}
          >
            Perbarui
          </Button>
        }
      />

      <section className="stats-grid">
        <StatCard
          label="Kelas Terbuka"
          value={liveSessions.length}
          category="qr"
          icon={<QrCode size={24} weight="duotone" />}
          loading={isLoading}
        />
        <StatCard
          label="Total Hadir"
          value={totalPresent}
          category="siswa"
          icon={<UsersThree size={24} weight="duotone" />}
          loading={isLoading}
        />
        <StatCard
          label="Terlambat"
          value={totalLate}
          category="presensi"
          icon={<Clock size={24} weight="duotone" />}
          loading={isLoading}
        />
        <StatCard
          label="Alpha"
          value={totalAlpha}
          category="danger"
          icon={<WarningCircle size={24} weight="duotone" />}
          loading={isLoading}
        />
      </section>

      <Panel
        title="Sesi Presensi Sedang Berjalan"
        icon={<QrCode size={20} weight="duotone" />}
        badges={<Badge tone="success">{liveSessions.length} kelas aktif</Badge>}
      >
        {isLoading ? (
          <div className="kv-panel items-center text-center py-8">
            <span className="spinner" aria-hidden="true" />
            <p className="hint m-0">Memuat monitoring kelas...</p>
          </div>
        ) : liveSessions.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {liveSessions.map((ls) => {
              const present = ls.total_present || 0;
              const total = ls.total_students ?? 0;
              const percent = total > 0 ? Math.min(100, Math.round((present / total) * 100)) : 0;

              const now = Date.now();
              const cutoff = ls.late_cutoff_at ? new Date(ls.late_cutoff_at).getTime() : now;
              const diff = cutoff - now;
              const isPast15m = diff <= 0;
              const mins = Math.max(0, Math.floor(diff / 60000));
              const secs = Math.max(0, Math.floor((diff % 60000) / 1000));
              const tileTone = isPast15m ? 'warning' : 'success';

              return (
                <Tile
                  key={ls.id}
                  tone={tileTone}
                  className="flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <Badge tone="primary">
                        Kelas {ls.class_name}
                      </Badge>
                      <Badge
                        tone={isPast15m ? 'danger' : 'success'}
                        className="tabular-nums"
                      >
                        {isPast15m ? 'Lewat Batas Waktu' : `Sisa: ${mins}m ${secs}s`}
                      </Badge>
                    </div>

                    <div>
                      <h3 className="list-title m-0">
                        {ls.topic}
                      </h3>
                      <p className="list-meta mt-0.5 mb-0">
                        Guru: {ls.teacher_name}
                      </p>
                    </div>
                  </div>

                  {/* Statistik Kehadiran */}
                  <div className="kv-panel tabular-nums">
                    <div className="flex justify-between items-center">
                      <span className="stat-label">Kehadiran:</span>
                      <span className="list-title">
                        {present} / {total} ({percent}%)
                      </span>
                    </div>

                    <progress
                      className="progress progress-success"
                      max={100}
                      value={Math.min(100, Math.round(percent || 0))}
                    />

                    <div className="flex justify-between list-meta pt-0.5">
                      <span>Terlambat: {ls.total_late || 0}</span>
                      <span>Alpha: {ls.total_alpha || 0}</span>
                    </div>
                  </div>

                  <Button
                    variant="tone"
                    tone={tileTone}
                    size="sm"
                    href={`/attendance/session/${ls.id}`}
                    className="w-full"
                    startIcon={<Eye size={16} weight="duotone" />}
                  >
                    Pantau Roster Kelas
                  </Button>
                </Tile>
              );
            })}
          </div>
        ) : (
          <Tile tone="warning" className="text-center space-y-1 py-8">
            <h3 className="list-title m-0">
              Tidak Ada Kelas Yang Sedang Terbuka
            </h3>
            <p className="list-meta m-0">
              Saat guru membuka sesi presensi kelas, status real-time akan langsung terpantau di sini.
            </p>
          </Tile>
        )}
      </Panel>
    </div>
  );
  }

export default function AdminMonitoringPage() {
  return (
    <AppShell>
      <AdminMonitoringContent />
    </AppShell>
  );
}
