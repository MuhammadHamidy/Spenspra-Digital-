'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { attendanceApi } from '@/lib/attendanceApi';
import { tokenStorage } from '@/lib/common/tokenStorage';
import { parentWaApi } from '@/lib/features/parentWa/parentWaApi';

function todayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const STATUS_BADGE = {
  SENT: { label: 'Terkirim', cls: 'bg-[#F7FCF9] text-[#1C5038] border-[#A9D8BC]' },
  QUEUED: { label: 'Antrean', cls: 'bg-[#E4F1F8] text-[#183A4B] border-[#A8CBDD]' },
  FAILED: { label: 'Gagal', cls: 'bg-[#FFF9F8] text-[#C0392B] border-[#E6B8B3]' },
  NO_PHONE: { label: 'No. WA Kosong', cls: 'bg-[#FFF6D6] text-[#5C4305] border-[#F9DD82]' },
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
          message: `Berhasil memproses ${res.data.total_count} laporan WA (Antrean: ${res.data.queued_count}, Terkirim langsung: ${res.data.sent_count}, Tanpa No. WA: ${res.data.no_phone_count}).`,
        });
        await loadData();
        setTab('logs');
      } else {
        setBanner({
          type: 'error',
          message: res?.error?.message || 'Gagal menjadwalkan pengiriman WA orang tua.',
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
        setBanner({ type: 'success', message: 'Jadwal otomatis jam pulang sekolah (WIB) berhasil disimpan.' });
        await loadData();
      } else {
        setBanner({ type: 'error', message: res?.error?.message || 'Gagal menyimpan jadwal jam pulang.' });
      }
    } finally {
      setSavingSchedules(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <section className="rounded-[16px] border border-[#E5E7EB] bg-white p-5 sm:p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#EDEAF5] text-[#30264F] border border-[#B9B0D2]">
            Notifikasi Kehadiran Jam Pulang (WIB)
          </span>
          <h1 className="text-xl sm:text-2xl font-bold text-[#172033]">
            Laporan WhatsApp Orang Tua
          </h1>
          <p className="text-xs text-[#667085]">
            Merangkum kehadiran siswa per jam pelajaran (Jam ke-1 hingga terakhir), memberi penanda <code>[!] TIDAK HADIR</code> beserta catatan guru, dan mengirim otomatis via antrean Redis berjeda aman.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!isReadOnlyRole && (
            <button
              type="button"
              disabled={dispatching}
              onClick={handleDispatch}
              className="px-4 py-2 rounded-[8px] bg-[#4B3B78] text-xs font-bold text-white hover:bg-[#3D2E66] disabled:opacity-50 cursor-pointer"
            >
              {dispatching ? 'Mengantrekan...' : 'Kirim Laporan WA Hari Ini'}
            </button>
          )}
        </div>
      </section>

      {banner && (
        <div
          className={`rounded-[12px] border px-4 py-3 text-xs font-semibold flex items-center justify-between ${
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

      {/* KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-[12px] border border-[#A9D8BC] bg-[#F7FCF9] p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase text-[#1C5038]">Terkirim (SENT)</p>
          <p className="text-2xl font-bold text-[#2E7D5B] mt-1">{summary.sent || 0}</p>
        </div>
        <div className="rounded-[12px] border border-[#A8CBDD] bg-[#E4F1F8] p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase text-[#183A4B]">Dalam Antrean (QUEUED)</p>
          <p className="text-2xl font-bold text-[#4F8FBB] mt-1">{summary.queued || 0}</p>
        </div>
        <div className="rounded-[12px] border border-[#E6B8B3] bg-[#FFF9F8] p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase text-[#C0392B]">Gagal Kirim (FAILED)</p>
          <p className="text-2xl font-bold text-[#C0392B] mt-1">{summary.failed || 0}</p>
        </div>
        <div className="rounded-[12px] border border-[#F9DD82] bg-[#FFF6D6] p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase text-[#5C4305]">Tanpa No. WA (NO_PHONE)</p>
          <p className="text-2xl font-bold text-[#5C4305] mt-1">{summary.no_phone || 0}</p>
        </div>
      </section>

      {/* Filter & Navigasi Tab */}
      <section className="rounded-[12px] border border-[#E5E7EB] bg-white p-4 sm:p-5 shadow-xs flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-[11px] font-bold text-[#667085] uppercase mb-1">Tanggal</label>
            <input
              type="date"
              value={reportDate}
              onChange={(e) => setReportDate(e.target.value)}
              className="rounded-[8px] border border-[#E5E7EB] px-3 py-2 text-xs font-semibold"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#667085] uppercase mb-1">Filter Kelas</label>
            <select
              value={className}
              onChange={(e) => setClassName(e.target.value)}
              className="rounded-[8px] border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-semibold"
            >
              <option value="">Semua Kelas</option>
              {classes.map((c) => (
                <option key={c} value={c}>Kelas {c}</option>
              ))}
            </select>
          </div>
          {tab === 'logs' && (
            <div>
              <label className="block text-[11px] font-bold text-[#667085] uppercase mb-1">Status</label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-[8px] border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-semibold"
              >
                <option value="">Semua Status</option>
                <option value="SENT">Terkirim</option>
                <option value="QUEUED">Antrean</option>
                <option value="FAILED">Gagal</option>
                <option value="NO_PHONE">No. WA Kosong</option>
              </select>
            </div>
          )}
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#172033] pb-2 cursor-pointer">
            <input
              type="checkbox"
              checked={onlyAlert}
              onChange={(e) => setOnlyAlert(e.target.checked)}
            />
            <span>Hanya siswa ada catatan [!] saat kirim manual</span>
          </label>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            { key: 'logs', label: `Log Pengiriman (${logs.length})` },
            { key: 'preview', label: `Pratinjau Pesan (${previews.length})` },
            { key: 'schedules', label: 'Jadwal Jam Pulang (WIB)' },
          ].map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`px-3 py-2 rounded-[8px] text-xs font-bold cursor-pointer ${
                tab === t.key
                  ? 'bg-[#4B3B78] text-white'
                  : 'bg-[#F8F9FC] text-[#667085] border border-[#E5E7EB]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </section>

      {/* TAB 1: LOG PENGIRIMAN */}
      {tab === 'logs' && (
        <section className="rounded-[12px] border border-[#E5E7EB] bg-white shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#F8F9FC] text-[#667085] border-b border-[#E5E7EB]">
                <tr>
                  <th className="px-4 py-3 font-bold">Siswa &amp; Kelas</th>
                  <th className="px-3 py-3 font-bold">Orang Tua / No. WA</th>
                  <th className="px-3 py-3 font-bold text-center">Peringatan</th>
                  <th className="px-3 py-3 font-bold text-center">Status</th>
                  <th className="px-3 py-3 font-bold">Keterangan</th>
                  <th className="px-4 py-3 font-bold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-[#667085]">Memuat log pengiriman WA...</td>
                  </tr>
                ) : logs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-[#667085]">
                      Belum ada log pengiriman WA untuk tanggal {reportDate}. Buka Tab Pratinjau atau klik Kirim Laporan WA Hari Ini setelah jurnal presensi JP diisi.
                    </td>
                  </tr>
                ) : (
                  logs.map((log) => {
                    const badge = STATUS_BADGE[log.status] || { label: log.status, cls: 'bg-[#F8F9FC] text-[#667085] border-[#E5E7EB]' };
                    return (
                      <tr key={log.id} className="hover:bg-[#FAF9FD]">
                        <td className="px-4 py-3">
                          <div className="font-bold text-[#172033]">{log.student_name}</div>
                          <div className="text-[11px] text-[#667085]">Kelas {log.class_name} · NISN {log.student_nisn || '-'}</div>
                        </td>
                        <td className="px-3 py-3">
                          <div className="font-semibold text-[#172033]">{log.parent_name || 'Orang Tua/Wali'}</div>
                          <div className="font-mono text-[11px] text-[#667085]">{log.parent_phone || '-'}</div>
                        </td>
                        <td className="px-3 py-3 text-center">
                          {log.has_absence_alert ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FFF9F8] text-[#C0392B] border border-[#E6B8B3]">
                              [!] Ada Catatan
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#F7FCF9] text-[#1C5038]">
                              Hadir Penuh
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-center">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${badge.cls}`}>
                            {badge.label}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-[11px] text-[#667085] max-w-xs truncate">
                          {log.error_message || (log.sent_at ? `Terkirim (${log.provider})` : 'Menunggu antrean worker')}
                        </td>
                        <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setSelectedMessageModal(log)}
                            className="text-xs font-bold text-[#4B3B78] hover:underline cursor-pointer"
                          >
                            Lihat Pesan
                          </button>
                          {!isReadOnlyRole && (log.status === 'FAILED' || log.status === 'QUEUED') && (
                            <button
                              type="button"
                              disabled={retryingId === log.id}
                              onClick={() => handleRetry(log.id)}
                              className="px-2.5 py-1 rounded-[6px] bg-[#4F8FBB] text-[11px] font-bold text-white cursor-pointer"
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
        <section className="space-y-3">
          {previews.length === 0 ? (
            <div className="rounded-[12px] border border-dashed border-[#E5E7EB] bg-white p-10 text-center text-xs text-[#667085]">
              Belum ada data presensi jam pelajaran pada tanggal {reportDate} untuk dirangkum ke WA orang tua.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {previews.map((p) => (
                <div key={p.student_sso_id} className="rounded-[12px] border border-[#E5E7EB] bg-white p-4 shadow-xs space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-[#172033]">
                        {p.student_name} <span className="text-xs font-semibold text-[#4B3B78]">(Kelas {p.class_name})</span>
                      </h3>
                      <p className="text-[11px] text-[#667085]">
                        WA Ortu: {p.normalized_phone || <span className="text-[#C0392B] font-bold">Belum terdaftar</span>}
                      </p>
                    </div>
                    {p.has_absence_alert && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FFF9F8] text-[#C0392B] border border-[#E6B8B3]">
                        [!] Ada Catatan
                      </span>
                    )}
                  </div>
                  <pre className="rounded-[8px] border border-[#E5E7EB] bg-[#F8F9FC] p-3 text-[11px] font-sans whitespace-pre-wrap text-[#172033] leading-relaxed">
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
        <form onSubmit={handleSaveSchedules} className="rounded-[12px] border border-[#E5E7EB] bg-white p-5 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#172033]">Konfigurasi Jadwal Pengiriman Otomatis Jam Pulang Sekolah (WIB)</h2>
              <p className="text-xs text-[#667085]">
                Cron worker backend memeriksa tabel ini setiap menit pada zona waktu WIB (UTC+7) dan mengeksekusi pengiriman 1 kali per hari secara otomatis.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto rounded-[10px] border border-[#E5E7EB]">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#F8F9FC] text-[#667085] border-b border-[#E5E7EB]">
                <tr>
                  <th className="px-4 py-3 font-bold">Hari</th>
                  <th className="px-4 py-3 font-bold">Jam Pulang (WIB)</th>
                  <th className="px-4 py-3 font-bold">Status Aktif</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {schedules.map((s) => (
                  <tr key={s.day_of_week} className="hover:bg-[#FAF9FD]">
                    <td className="px-4 py-2.5 font-bold text-[#172033]">{s.day_name || `Hari ${s.day_of_week}`}</td>
                    <td className="px-4 py-2.5">
                      <input
                        type="time"
                        disabled={isReadOnlyRole}
                        value={s.dismissal_time || '14:30'}
                        onChange={(e) => handleScheduleChange(s.day_of_week, 'dismissal_time', e.target.value)}
                        className="rounded-[6px] border border-[#E5E7EB] px-3 py-1.5 text-xs font-bold"
                      />
                    </td>
                    <td className="px-4 py-2.5">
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
                className="px-4 py-2 rounded-[8px] bg-[#4B3B78] text-xs font-bold text-white hover:bg-[#3D2E66] disabled:opacity-50 cursor-pointer"
              >
                {savingSchedules ? 'Menyimpan...' : 'Simpan Jadwal Jam Pulang'}
              </button>
            </div>
          )}
        </form>
      )}

      {/* Modal Detail Pesan WA */}
      {selectedMessageModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-[16px] border border-[#E5E7EB] bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-[#172033]">
                  Isi Pesan WA — {selectedMessageModal.student_name}
                </h3>
                <p className="text-xs text-[#667085]">
                  Tujuan: {selectedMessageModal.parent_phone || '-'} · Tanggal {selectedMessageModal.report_date}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMessageModal(null)}
                className="text-xs font-bold text-[#667085] cursor-pointer"
              >
                Tutup ✕
              </button>
            </div>
            <pre className="rounded-[10px] border border-[#E5E7EB] bg-[#F8F9FC] p-4 text-xs font-sans whitespace-pre-wrap text-[#172033] leading-relaxed">
              {selectedMessageModal.message_text}
            </pre>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedMessageModal(null)}
                className="px-4 py-2 rounded-[8px] bg-[#4B3B78] text-xs font-bold text-white cursor-pointer"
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
    <Suspense
      fallback={
        <div className="rounded-[12px] border border-[#E5E7EB] bg-white p-8 text-center text-xs text-[#667085]">
          Memuat modul laporan WA orang tua...
        </div>
      }
    >
      <ParentWaContent />
    </Suspense>
  );
}
