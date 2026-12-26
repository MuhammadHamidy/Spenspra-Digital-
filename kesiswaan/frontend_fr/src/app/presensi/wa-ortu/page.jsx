'use client';

import AppShell from '@/components/AppShell';
import Modal from '@/components/Modal';
import Toast from '@/components/Toast';
import { Badge, Button, PageHeader, Panel, StatCard, Tile } from '@/components/ui';
import {
  ArrowsClockwise,
  CalendarBlank,
  CheckCircle,
  Clock,
  Eye,
  PaperPlaneTilt,
  WarningCircle,
  WhatsappLogo,
} from '@phosphor-icons/react';
import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { attendanceApi } from '@/lib/attendanceApi';
import { tokenStorage } from '@/lib/tokenStorage';
import { parentWaApi } from '@/lib/parentWaApi';

function todayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const STATUS_BADGE = {
  SENT: { label: 'Terkirim', tone: 'success' },
  QUEUED: { label: 'Antrean', tone: 'info' },
  FAILED: { label: 'Gagal', tone: 'danger' },
  NO_PHONE: { label: 'No. WA Kosong', tone: 'warning' },
};

function ParentWaContent() {
  const [currentUser, setCurrentUser] = useState(null);
  const [tab, setTab] = useState('logs'); // 'logs' | 'preview' | 'schedules'

  const [reportDate, setReportDate] = useState(todayIso);
  const [className, setClassName] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [onlyAlert, setOnlyAlert] = useState(false);

  const [classes, setClasses] = useState([]);
  const [logs, setLogs] = useState([]);
  const [summary, setSummary] = useState({ total: 0, sent: 0, queued: 0, failed: 0, no_phone: 0 });
  const [previews, setPreviews] = useState([]);
  const [schedules, setSchedules] = useState([]);

  const [loading, setLoading] = useState(false);
  const [dispatching, setDispatching] = useState(false);
  const [savingSchedules, setSavingSchedules] = useState(false);
  const [retryingId, setRetryingId] = useState('');
  const [selectedMessageModal, setSelectedMessageModal] = useState(null);
  const [banner, setBanner] = useState(null);

  const roleStr = String(currentUser?.role || currentUser?.roleName || '').toUpperCase();
  const isReadOnlyRole = roleStr.includes('KEPALA');

  useEffect(() => {
    setCurrentUser(tokenStorage.getUser());
    attendanceApi
      .getClasses()
      .then((res) => {
        if (res?.success && Array.isArray(res.data)) {
          const names = [...new Set(res.data.map((c) => c.class_code || c.name || c.id).filter(Boolean))];
          setClasses(names);
        }
      })
      .catch(() => {});
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [logRes, prevRes, schedRes] = await Promise.all([
        parentWaApi.getLogs({ reportDate, className, status: statusFilter }),
        parentWaApi.getPreview({ reportDate, className }),
        parentWaApi.getSchedules(),
      ]);
      if (logRes?.success && logRes.data) {
        setLogs(Array.isArray(logRes.data.logs) ? logRes.data.logs : []);
        setSummary(logRes.data.summary || { total: 0, sent: 0, queued: 0, failed: 0, no_phone: 0 });
      }
      if (prevRes?.success && Array.isArray(prevRes.data)) {
        setPreviews(prevRes.data);
      }
      if (schedRes?.success && Array.isArray(schedRes.data)) {
        setSchedules(schedRes.data);
      }
    } finally {
      setLoading(false);
    }
  }, [reportDate, className, statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleDispatch = async () => {
    if (isReadOnlyRole) return;
    setDispatching(true);
    setBanner(null);
    try {
      const res = await parentWaApi.dispatch({ reportDate, className, onlyAlert });
      if (res?.success && res.data) {
        setBanner({
          type: 'success',
          message: `Berhasil memproses ${res.data.total_count} rekap kehadiran (Antrean: ${res.data.queued_count}, Terkirim langsung: ${res.data.sent_count}, Tanpa No. WA: ${res.data.no_phone_count}).`,
        });
        await loadData();
        setTab('logs');
      } else {
        setBanner({
          type: 'error',
          message: res?.error?.message || 'Gagal mengirim rekap kehadiran kepada orang tua.',
        });
      }
    } finally {
      setDispatching(false);
    }
  };

  const handleRetry = async (id) => {
    if (isReadOnlyRole || !id) return;
    setRetryingId(id);
    setBanner(null);
    try {
      const res = await parentWaApi.retryLog(id);
      if (res?.success) {
        setBanner({ type: 'success', message: 'Pesan WA berhasil dimasukkan ulang ke antrean pengiriman.' });
        await loadData();
      } else {
        setBanner({ type: 'error', message: res?.error?.message || 'Gagal mengirim ulang pesan WA.' });
      }
    } finally {
      setRetryingId('');
    }
  };

  const handleScheduleChange = (dayOfWeek, field, val) => {
    setSchedules((prev) =>
      prev.map((s) => (s.day_of_week === dayOfWeek ? { ...s, [field]: val } : s))
    );
  };

  const handleSaveSchedules = async (e) => {
    e.preventDefault();
    if (isReadOnlyRole) return;
    setSavingSchedules(true);
    setBanner(null);
    try {
      const res = await parentWaApi.saveSchedules(
        schedules.map((s) => ({
          day_of_week: Number(s.day_of_week),
          dismissal_time: s.dismissal_time,
          is_enabled: Boolean(s.is_enabled),
        }))
      );
      if (res?.success) {
        setBanner({ type: 'success', message: 'Jadwal pengiriman rekap harian (WIB) berhasil disimpan.' });
        await loadData();
      } else {
        setBanner({ type: 'error', message: res?.error?.message || 'Gagal menyimpan jadwal pengiriman rekap.' });
      }
    } finally {
      setSavingSchedules(false);
    }
  };

  return (
    <div className="kesiswaan-page page">
      <PageHeader
        badge="Notifikasi Orang Tua"
        category="presensi"
        title="Rekap Kehadiran Harian Orang Tua"
        keyword="Kehadiran"
        subtitle="Merangkum kehadiran siswa setiap hari berdasarkan jam pelajaran, termasuk tanda ketidakhadiran dan catatan guru, untuk diinformasikan kepada orang tua melalui WhatsApp."
        actions={
          !isReadOnlyRole && (
            <Button
              variant="primary"
              loading={dispatching}
              startIcon={<PaperPlaneTilt size={16} weight="duotone" />}
              onClick={handleDispatch}
            >
              {dispatching ? 'Mengantrekan...' : 'Kirim Rekap Hari Ini'}
            </Button>
          )
        }
      />

      <Toast banner={banner} onClose={() => setBanner(null)} />

      <section className="stats-grid">
        <StatCard
          label="Terkirim"
          value={summary.sent || 0}
          category="aktif"
          icon={<CheckCircle size={24} weight="duotone" />}
          loading={loading}
        />
        <StatCard
          label="Dalam Antrean"
          value={summary.queued || 0}
          category="siswa"
          icon={<Clock size={24} weight="duotone" />}
          loading={loading}
        />
        <StatCard
          label="Gagal Kirim"
          value={summary.failed || 0}
          category="danger"
          icon={<WarningCircle size={24} weight="duotone" />}
          loading={loading}
        />
        <StatCard
          label="Tanpa No. WA"
          value={summary.no_phone || 0}
          category="presensi"
          icon={<WhatsappLogo size={24} weight="duotone" />}
          loading={loading}
        />
      </section>

      <Panel
        title="Filter & Tampilan Rekap"
        icon={<CalendarBlank size={20} weight="duotone" />}
      >
        <div className="form">
          <div className="field">
            <label htmlFor="wa-date" className="label">Tanggal</label>
            <input
              id="wa-date"
              type="date"
              value={reportDate}
              onChange={(e) => setReportDate(e.target.value)}
              className="input"
            />
          </div>
          <div className="field">
            <label htmlFor="wa-kelas" className="label">Filter Kelas</label>
            <select
              id="wa-kelas"
              value={className}
              onChange={(e) => setClassName(e.target.value)}
              className="select"
            >
              <option value="">Semua Kelas</option>
              {classes.map((c) => (
                <option key={c} value={c}>Kelas {c}</option>
              ))}
            </select>
          </div>
          {tab === 'logs' && (
            <div className="field">
              <label htmlFor="wa-status" className="label">Status</label>
              <select
                id="wa-status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="select"
              >
                <option value="">Semua Status</option>
                <option value="SENT">Terkirim</option>
                <option value="QUEUED">Antrean</option>
                <option value="FAILED">Gagal</option>
                <option value="NO_PHONE">No. WA Kosong</option>
              </select>
            </div>
          )}
          <label className="check field-full">
            <input
              type="checkbox"
              checked={onlyAlert}
              onChange={(e) => setOnlyAlert(e.target.checked)}
            />
            <span>Hanya siswa ada catatan [!] saat kirim manual</span>
          </label>
        </div>

        <div className="tabs">
          {[
            { key: 'logs', label: `Log Pengiriman (${logs.length})` },
            { key: 'preview', label: `Pratinjau Pesan (${previews.length})` },
            { key: 'schedules', label: 'Jadwal Pengiriman Otomatis' },
          ].map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`tab ${tab === t.key ? 'is-active' : ''}`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </Panel>

      {tab === 'logs' && (
        <Panel
          title="Log Pengiriman WhatsApp"
          icon={<WhatsappLogo size={20} weight="duotone" />}
        >
          {loading ? (
            <div className="kv-panel items-center text-center py-8">
              <span className="spinner" aria-hidden="true" />
              <p className="hint m-0">Memuat log pengiriman WA...</p>
            </div>
          ) : logs.length === 0 ? (
            <Tile tone="warning" className="text-center">
              <p className="list-meta m-0">
                Belum ada rekap terkirim untuk tanggal {reportDate}. Buka tab Pratinjau atau kirim rekap setelah jurnal presensi jam pelajaran diisi.
              </p>
            </Tile>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Siswa &amp; Kelas</th>
                    <th>Orang Tua / No. WA</th>
                    <th>Peringatan</th>
                    <th>Status</th>
                    <th>Keterangan</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((log) => {
                    const badge = STATUS_BADGE[log.status] || { label: log.status, tone: 'primary' };
                    return (
                      <tr key={log.id} className="is-hover">
                        <td>
                          <div className="list-title">{log.student_name}</div>
                          <div className="list-meta tabular-nums">Kelas {log.class_name} · NISN {log.student_nisn || '-'}</div>
                        </td>
                        <td>
                          <div className="list-title">{log.parent_name || 'Orang Tua/Wali'}</div>
                          <div className="list-meta tabular-nums">{log.parent_phone || '-'}</div>
                        </td>
                        <td>
                          {log.has_absence_alert ? (
                            <Badge tone="danger">
                              <WarningCircle size={14} weight="duotone" aria-hidden="true" />
                              [!] Ada Catatan
                            </Badge>
                          ) : (
                            <Badge tone="success">
                              <CheckCircle size={14} weight="duotone" aria-hidden="true" />
                              Hadir Penuh
                            </Badge>
                          )}
                        </td>
                        <td>
                          <Badge tone={badge.tone}>{badge.label}</Badge>
                        </td>
                        <td>
                          <span className="list-meta">
                            {log.error_message || (log.sent_at ? `Terkirim (${log.provider})` : 'Menunggu antrean worker')}
                          </span>
                        </td>
                        <td>
                          <div className="actions whitespace-nowrap">
                            <Button
                              variant="ghost"
                              size="sm"
                              startIcon={<Eye size={14} weight="duotone" />}
                              onClick={() => setSelectedMessageModal(log)}
                            >
                              Lihat Pesan
                            </Button>
                            {!isReadOnlyRole && (log.status === 'FAILED' || log.status === 'QUEUED') && (
                              <Button
                                variant="secondary"
                                size="sm"
                                loading={retryingId === log.id}
                                startIcon={<ArrowsClockwise size={14} weight="duotone" />}
                                onClick={() => handleRetry(log.id)}
                              >
                                {retryingId === log.id ? 'Mengirim...' : 'Kirim Ulang'}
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
        </Panel>
      )}

      {tab === 'preview' && (
        <section className="space-y-3">
          {previews.length === 0 ? (
            <Panel>
              <Tile tone="info" className="text-center">
                <p className="list-meta m-0">
                  Belum ada data presensi jam pelajaran pada tanggal {reportDate} untuk dirangkum dan diinformasikan kepada orang tua.
                </p>
              </Tile>
            </Panel>
          ) : (
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              {previews.map((p) => (
                <Panel
                  key={p.student_sso_id}
                  title={p.student_name}
                  subtitle={`Kelas ${p.class_name} · WA Ortu: ${p.normalized_phone || 'Belum terdaftar'}`}
                  icon={<WhatsappLogo size={20} weight="duotone" />}
                  badges={
                    p.has_absence_alert && (
                      <Badge tone="danger">
                        <WarningCircle size={14} weight="duotone" aria-hidden="true" />
                        [!] Ada Catatan
                      </Badge>
                    )
                  }
                >
                  <div className="kv-panel">
                    <pre className="whitespace-pre-wrap break-words font-sans list-meta m-0">
                      {p.message_text}
                    </pre>
                  </div>
                </Panel>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'schedules' && (
        <Panel
          as="form"
          onSubmit={handleSaveSchedules}
          title="Jadwal Pengiriman Rekap Otomatis"
          subtitle="Sistem memeriksa jadwal setiap menit pada zona waktu WIB (UTC+7) dan mengirim rekap satu kali per hari sesuai waktu yang ditentukan."
          icon={<CalendarBlank size={20} weight="duotone" />}
        >
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Hari</th>
                  <th>Waktu Pengiriman (WIB)</th>
                  <th>Status Aktif</th>
                </tr>
              </thead>
              <tbody>
                {schedules.map((s) => (
                  <tr key={s.day_of_week} className="is-hover">
                    <td><span className="list-title">{s.day_name || `Hari ${s.day_of_week}`}</span></td>
                    <td>
                      <input
                        type="time"
                        disabled={isReadOnlyRole}
                        value={s.dismissal_time || '14:30'}
                        onChange={(e) => handleScheduleChange(s.day_of_week, 'dismissal_time', e.target.value)}
                        className="input"
                      />
                    </td>
                    <td>
                      <label className="check">
                        <input
                          type="checkbox"
                          disabled={isReadOnlyRole}
                          checked={Boolean(s.is_enabled)}
                          onChange={(e) => handleScheduleChange(s.day_of_week, 'is_enabled', e.target.checked)}
                        />
                        <span>{s.is_enabled ? 'Otomatis Aktif' : 'Nonaktif'}</span>
                      </label>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {!isReadOnlyRole && (
            <div className="actions justify-end">
              <Button
                type="submit"
                variant="primary"
                disabled={schedules.length === 0}
                loading={savingSchedules}
              >
                {savingSchedules ? 'Menyimpan...' : 'Simpan Jadwal Pengiriman'}
              </Button>
            </div>
          )}
        </Panel>
      )}

      <Modal
        isOpen={Boolean(selectedMessageModal)}
        onClose={() => setSelectedMessageModal(null)}
        title={selectedMessageModal ? `Isi Pesan WA — ${selectedMessageModal.student_name}` : ''}
        subtitle={
          selectedMessageModal
            ? `Tujuan: ${selectedMessageModal.parent_phone || '-'} · Tanggal ${selectedMessageModal.report_date}`
            : ''
        }
        size="md"
        footerActions={
          <Button variant="secondary" size="sm" onClick={() => setSelectedMessageModal(null)}>
            Tutup
          </Button>
        }
      >
        {selectedMessageModal && (
          <div className="kv-panel">
            <pre className="whitespace-pre-wrap break-words font-sans m-0">
              {selectedMessageModal.message_text}
            </pre>
          </div>
        )}
      </Modal>
    </div>
  );
}

export default function ParentWaPage() {
  return (
    <AppShell>
      <Suspense
        fallback={
          <div className="page">
            <div className="empty">Memuat rekap kehadiran harian orang tua...</div>
          </div>
        }
      >
        <ParentWaContent />
      </Suspense>
    </AppShell>
  );
}
