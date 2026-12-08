'use client';

import AppShell from '@/components/AppShell';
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
  SENT: { label: 'Terkirim', cls: 'bg-success-50 text-success-800 border-success-300' },
  QUEUED: { label: 'Antrean', cls: 'bg-secondary-100 text-secondary-1000 border-secondary-300' },
  FAILED: { label: 'Gagal', cls: 'bg-danger-50 text-danger-500 border-[#E6B8B3]' },
  NO_PHONE: { label: 'No. WA Kosong', cls: 'bg-accent-100 text-accent-1000 border-accent-300' },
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
    <div className="w-full min-w-0 space-y-4 pb-8">
      {/* Header */}
      <section className="rounded-xl border border-neutral-300 bg-white p-3 sm:p-4 lg:p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="min-w-0 space-y-1.5">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-primary-100 text-primary-800 border border-primary-300">
            Informasi Kehadiran Harian · WhatsApp
          </span>
          <h1 className="text-lg sm:text-xl font-bold leading-tight text-neutral-1000">
            Rekap Kehadiran Harian Orang Tua
          </h1>
          <p className="max-w-3xl text-xs leading-relaxed text-neutral-700">
            Merangkum kehadiran siswa setiap hari berdasarkan jam pelajaran, termasuk penanda <code>[!] TIDAK HADIR</code> dan catatan guru, untuk diinformasikan kepada orang tua melalui WhatsApp.
          </p>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 lg:w-auto lg:shrink-0">
          {!isReadOnlyRole && (
            <button
              type="button"
              disabled={dispatching}
              onClick={handleDispatch}
              className="w-full min-h-9 rounded-md bg-primary-500 px-3 py-1.5 text-center text-xs font-bold text-white hover:bg-primary-700 disabled:opacity-50 cursor-pointer sm:w-auto sm:whitespace-nowrap"
            >
              {dispatching ? 'Mengantrekan...' : 'Kirim Rekap Hari Ini'}
            </button>
          )}
        </div>
      </section>

      {banner && (
        <div
          className={`flex min-w-0 items-start justify-between gap-3 rounded-lg border px-3 py-2 text-xs font-semibold ${
            banner.type === 'success'
              ? 'border-success-300 bg-success-50 text-success-800'
              : 'border-[#E6B8B3] bg-danger-50 text-danger-500'
          }`}
        >
          <span className="min-w-0 break-words">{banner.message}</span>
          <button type="button" onClick={() => setBanner(null)} className="shrink-0 underline text-[11px] font-bold cursor-pointer">
            Tutup
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <section className="grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-4">
        <div className="rounded-lg border border-success-300 bg-success-50 p-3 shadow-xs">
          <p className="text-[11px] font-bold uppercase text-success-800">Terkirim (SENT)</p>
          <p className="text-xl font-bold text-success-500 mt-0.5">{summary.sent || 0}</p>
        </div>
        <div className="rounded-lg border border-secondary-300 bg-secondary-100 p-3 shadow-xs">
          <p className="text-[10px] sm:text-[11px] font-bold uppercase leading-tight text-secondary-1000">Dalam Antrean (QUEUED)</p>
          <p className="text-xl font-bold text-secondary-500 mt-0.5">{summary.queued || 0}</p>
        </div>
        <div className="rounded-lg border border-[#E6B8B3] bg-danger-50 p-3 shadow-xs">
          <p className="text-[11px] font-bold uppercase text-danger-500">Gagal Kirim (FAILED)</p>
          <p className="text-xl font-bold text-danger-500 mt-0.5">{summary.failed || 0}</p>
        </div>
        <div className="rounded-lg border border-accent-300 bg-accent-100 p-3 shadow-xs">
          <p className="text-[10px] sm:text-[11px] font-bold uppercase leading-tight text-accent-1000">Tanpa No. WA (NO_PHONE)</p>
          <p className="text-xl font-bold text-accent-1000 mt-0.5">{summary.no_phone || 0}</p>
        </div>
      </section>

      {/* Filter & Navigasi Tab */}
      <section className="grid min-w-0 grid-cols-1 gap-3 rounded-lg border border-neutral-300 bg-white p-3 shadow-xs sm:p-4 xl:grid-cols-[minmax(0,1fr)_auto] xl:items-end">
        <div className="grid min-w-0 grid-cols-2 items-end gap-2 sm:grid-cols-3">
          <div className="min-w-0">
            <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">Tanggal</label>
            <input
              type="date"
              value={reportDate}
              onChange={(e) => setReportDate(e.target.value)}
              className="w-full min-w-0 rounded-md border border-neutral-300 px-2 py-1.5 text-xs font-semibold sm:px-2.5"
            />
          </div>
          <div className="min-w-0">
            <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">Filter Kelas</label>
            <select
              value={className}
              onChange={(e) => setClassName(e.target.value)}
              className="w-full min-w-0 rounded-md border border-neutral-300 bg-white px-2 py-1.5 text-xs font-semibold sm:px-2.5"
            >
              <option value="">Semua Kelas</option>
              {classes.map((c) => (
                <option key={c} value={c}>Kelas {c}</option>
              ))}
            </select>
          </div>
          {tab === 'logs' && (
            <div className="min-w-0">
              <label className="block text-[11px] font-bold text-neutral-700 uppercase mb-1">Status</label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full min-w-0 rounded-md border border-neutral-300 bg-white px-2 py-1.5 text-xs font-semibold sm:px-2.5"
              >
                <option value="">Semua Status</option>
                <option value="SENT">Terkirim</option>
                <option value="QUEUED">Antrean</option>
                <option value="FAILED">Gagal</option>
                <option value="NO_PHONE">No. WA Kosong</option>
              </select>
            </div>
          )}
          <label className="col-span-2 inline-flex min-w-0 items-center gap-2 text-xs font-semibold text-neutral-1000 cursor-pointer sm:col-span-3">
            <input
              type="checkbox"
              checked={onlyAlert}
              onChange={(e) => setOnlyAlert(e.target.checked)}
              className="shrink-0"
            />
            <span>Hanya siswa ada catatan [!] saat kirim manual</span>
          </label>
        </div>

        <div className="flex min-w-0 flex-wrap gap-1 xl:justify-end">
          {[
            { key: 'logs', label: `Log Pengiriman (${logs.length})` },
            { key: 'preview', label: `Pratinjau Pesan (${previews.length})` },
            { key: 'schedules', label: 'Jadwal Pengiriman Otomatis' },
          ].map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`min-h-8 flex-1 rounded-md px-2 py-1.5 text-[11px] font-bold leading-tight cursor-pointer sm:flex-none sm:px-2.5 sm:text-xs ${
                tab === t.key
                  ? 'bg-primary-500 text-white'
                  : 'bg-neutral-100 text-neutral-700 border border-neutral-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </section>

      {/* TAB 1: LOG PENGIRIMAN */}
      {tab === 'logs' && (
        <section className="rounded-lg border border-neutral-300 bg-white shadow-xs overflow-hidden">
          <div className="max-w-full overflow-x-auto">
            <table className="w-full min-w-[760px] text-left border-collapse text-xs">
              <thead className="bg-neutral-100 text-neutral-700 border-b border-neutral-300">
                <tr>
                  <th className="px-3 py-2 font-bold">Siswa &amp; Kelas</th>
                  <th className="px-2.5 py-2 font-bold">Orang Tua / No. WA</th>
                  <th className="px-2.5 py-2 font-bold text-center">Peringatan</th>
                  <th className="px-2.5 py-2 font-bold text-center">Status</th>
                  <th className="px-2.5 py-2 font-bold">Keterangan</th>
                  <th className="px-3 py-2 font-bold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-300">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-center text-neutral-700">Memuat log pengiriman WA...</td>
                  </tr>
                ) : logs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-center text-neutral-700">
                      Belum ada rekap terkirim untuk tanggal {reportDate}. Buka tab Pratinjau atau kirim rekap setelah jurnal presensi jam pelajaran diisi.
                    </td>
                  </tr>
                ) : (
                  logs.map((log) => {
                    const badge = STATUS_BADGE[log.status] || { label: log.status, cls: 'bg-neutral-100 text-neutral-700 border-neutral-300' };
                    return (
                      <tr key={log.id} className="hover:bg-primary-50">
                        <td className="px-3 py-2">
                          <div className="font-bold text-neutral-1000">{log.student_name}</div>
                          <div className="text-[11px] text-neutral-700">Kelas {log.class_name} · NISN {log.student_nisn || '-'}</div>
                        </td>
                        <td className="px-2.5 py-2">
                          <div className="font-semibold text-neutral-1000">{log.parent_name || 'Orang Tua/Wali'}</div>
                          <div className="font-mono text-[11px] text-neutral-700">{log.parent_phone || '-'}</div>
                        </td>
                        <td className="px-2.5 py-2 text-center">
                          {log.has_absence_alert ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-danger-50 text-danger-500 border border-[#E6B8B3]">
                              [!] Ada Catatan
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-success-50 text-success-800">
                              Hadir Penuh
                            </span>
                          )}
                        </td>
                        <td className="px-2.5 py-2 text-center">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${badge.cls}`}>
                            {badge.label}
                          </span>
                        </td>
                        <td className="px-2.5 py-2 text-[11px] text-neutral-700 max-w-xs truncate">
                          {log.error_message || (log.sent_at ? `Terkirim (${log.provider})` : 'Menunggu antrean worker')}
                        </td>
                        <td className="px-3 py-2 text-right space-x-2 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setSelectedMessageModal(log)}
                            className="text-xs font-bold text-primary-500 hover:underline cursor-pointer"
                          >
                            Lihat Pesan
                          </button>
                          {!isReadOnlyRole && (log.status === 'FAILED' || log.status === 'QUEUED') && (
                            <button
                              type="button"
                              disabled={retryingId === log.id}
                              onClick={() => handleRetry(log.id)}
                              className="px-2.5 py-1 rounded-sm bg-secondary-500 text-[11px] font-bold text-white cursor-pointer"
                            >
                              {retryingId === log.id ? '...' : 'Kirim Ulang'}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 2: PRATINJAU PESAN HARIAN */}
      {tab === 'preview' && (
        <section className="min-w-0 space-y-2">
          {previews.length === 0 ? (
            <div className="rounded-lg border border-dashed border-neutral-300 bg-white p-8 text-center text-xs text-neutral-700">
              Belum ada data presensi jam pelajaran pada tanggal {reportDate} untuk dirangkum dan diinformasikan kepada orang tua.
            </div>
          ) : (
            <div className="grid min-w-0 grid-cols-1 gap-3 xl:grid-cols-2">
              {previews.map((p) => (
                <div key={p.student_sso_id} className="min-w-0 rounded-lg border border-neutral-300 bg-white p-3 shadow-xs space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-neutral-1000">
                        {p.student_name} <span className="text-xs font-semibold text-primary-500">(Kelas {p.class_name})</span>
                      </h3>
                      <p className="text-[11px] text-neutral-700">
                        WA Ortu: {p.normalized_phone || <span className="text-danger-500 font-bold">Belum terdaftar</span>}
                      </p>
                    </div>
                    {p.has_absence_alert && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-danger-50 text-danger-500 border border-[#E6B8B3]">
                        [!] Ada Catatan
                      </span>
                    )}
                  </div>
                  <pre className="[overflow-wrap:anywhere] rounded-md border border-neutral-300 bg-neutral-100 p-2.5 text-[11px] font-sans whitespace-pre-wrap text-neutral-1000 leading-relaxed">
                    {p.message_text}
                  </pre>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 3: JADWAL JAM PULANG OTOMATIS */}
      {tab === 'schedules' && (
        <form onSubmit={handleSaveSchedules} className="min-w-0 rounded-lg border border-neutral-300 bg-white p-3 shadow-xs space-y-3 sm:p-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-neutral-1000">Jadwal Pengiriman Rekap Otomatis</h2>
              <p className="text-xs text-neutral-700">
                Sistem memeriksa jadwal setiap menit pada zona waktu WIB (UTC+7) dan mengirim rekap satu kali per hari sesuai waktu yang ditentukan.
              </p>
            </div>
          </div>

          <div className="max-w-full overflow-x-auto rounded-[10px] border border-neutral-300">
            <table className="w-full min-w-[520px] text-left border-collapse text-xs">
              <thead className="bg-neutral-100 text-neutral-700 border-b border-neutral-300">
                <tr>
                  <th className="px-3 py-2 font-bold">Hari</th>
                  <th className="px-3 py-2 font-bold">Waktu Pengiriman (WIB)</th>
                  <th className="px-3 py-2 font-bold">Status Aktif</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-300">
                {schedules.map((s) => (
                  <tr key={s.day_of_week} className="hover:bg-primary-50">
                    <td className="px-3 py-2 font-bold text-neutral-1000">{s.day_name || `Hari ${s.day_of_week}`}</td>
                    <td className="px-3 py-2">
                      <input
                        type="time"
                        disabled={isReadOnlyRole}
                        value={s.dismissal_time || '14:30'}
                        onChange={(e) => handleScheduleChange(s.day_of_week, 'dismissal_time', e.target.value)}
                        className="rounded-sm border border-neutral-300 px-2.5 py-1 text-xs font-bold"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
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
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingSchedules || schedules.length === 0}
                className="px-3 py-1.5 rounded-md bg-primary-500 text-xs font-bold text-white hover:bg-primary-700 disabled:opacity-50 cursor-pointer"
              >
                {savingSchedules ? 'Menyimpan...' : 'Simpan Jadwal Pengiriman'}
              </button>
            </div>
          )}
        </form>
      )}

      {/* Modal Detail Pesan WA */}
      {selectedMessageModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-xl border border-neutral-300 bg-white p-5 shadow-xl space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-neutral-1000">
                  Isi Pesan WA — {selectedMessageModal.student_name}
                </h3>
                <p className="text-xs text-neutral-700">
                  Tujuan: {selectedMessageModal.parent_phone || '-'} · Tanggal {selectedMessageModal.report_date}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMessageModal(null)}
                className="text-xs font-bold text-neutral-700 cursor-pointer"
              >
                Tutup ✕
              </button>
            </div>
            <pre className="rounded-[10px] border border-neutral-300 bg-neutral-100 p-3 text-xs font-sans whitespace-pre-wrap text-neutral-1000 leading-relaxed">
              {selectedMessageModal.message_text}
            </pre>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedMessageModal(null)}
                className="px-3 py-1.5 rounded-md bg-primary-500 text-xs font-bold text-white cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ParentWaPage() {
  return (
    <AppShell>
      <Suspense
      fallback={
        <div className="rounded-lg border border-neutral-300 bg-white p-6 text-center text-xs text-neutral-700">
          Memuat rekap kehadiran harian orang tua...
        </div>
      }
    >
      <ParentWaContent />
    </Suspense>
    </AppShell>
  );
}
