'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/features/auth/presentation/useAuth';
import { getRole } from '@/lib/access/portalAccess';
import { accountApiAdapter } from '@/lib/features/auth/infrastructure/accountApiAdapter';
import TimeFrameCalendar, { toDateStr } from '@/components/TimeFrameCalendar';
import {
  AUDIENCE_LABEL_MAP,
  CALENDAR_AUDIENCES,
  CALENDAR_CATEGORIES,
  CATEGORY_LABEL_MAP,
  calendarApi,
  toCalendarCardEvent,
} from '@/lib/features/calendar/calendarApi';

const ALLOWED_ROLES = new Set([
  'SUPER_ADMIN',
  'ADMIN',
  'ADMIN_RAPOR',
  'ADMIN_ABSENSI',
  'ADMIN_PROKTOR',
  'ADMIN_PERPUS',
  'KEPALA_SEKOLAH',
]);

export default function AdminKalenderPendidikanPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const role = getRole(user);
  const canManage = ALLOWED_ROLES.has(role);

  const [period, setPeriod] = useState(null);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);

  // Create / Edit modal state
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState('');
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    title: '',
    category: 'KEGIATAN',
    audience: 'ALL',
    start_date: '2026-12-05',
    end_date: '2026-12-05',
    is_all_day: true,
    start_time: '07:30',
    end_time: '11:30',
    location: '',
    description: '',
  });

  // Detail modal state
  const [detailEvent, setDetailEvent] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadCalendar = useCallback(async () => {
    setLoading(true);
    try {
      const [evList, periodInfo] = await Promise.all([
        calendarApi.listEvents(),
        accountApiAdapter.getAcademicPeriod().catch(() => null),
      ]);
      setEvents(evList);
      if (periodInfo) setPeriod(periodInfo);
    } catch (err) {
      setBanner({ type: 'error', message: err?.message || 'Gagal memuat kalender pendidikan.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace('/login?app=admin');
      return;
    }
    if (!authLoading && user && canManage) {
      loadCalendar();
    } else if (!authLoading && user) {
      setLoading(false);
    }
  }, [authLoading, user, canManage, router, loadCalendar]);

  const calendarCards = useMemo(() => events.map(toCalendarCardEvent), [events]);

  const openCreateModal = (presetDate) => {
    const today = presetDate || toDateStr(new Date());
    setEditingId('');
    setForm({
      title: '',
      category: 'KEGIATAN',
      audience: 'ALL',
      start_date: today,
      end_date: today,
      is_all_day: true,
      start_time: '07:30',
      end_time: '11:30',
      location: '',
      description: '',
    });
    setFormOpen(true);
  };

  const openEditModal = (ev) => {
    const raw = ev?.raw || ev;
    setDetailEvent(null);
    setEditingId(raw.id);
    setForm({
      title: raw.title || '',
      category: raw.category || 'KEGIATAN',
      audience: raw.audience || 'ALL',
      start_date: raw.start_date || toDateStr(new Date()),
      end_date: raw.end_date || raw.start_date || toDateStr(new Date()),
      is_all_day: Boolean(raw.is_all_day),
      start_time: raw.start_time || '07:30',
      end_time: raw.end_time || '11:30',
      location: raw.location || '',
      description: raw.description || '',
    });
    setFormOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setBanner(null);
    try {
      const payload = {
        ...form,
        end_date: form.end_date || form.start_date,
        academic_year: period?.year || '',
        semester: period?.semester || '',
      };
      if (editingId) {
        await calendarApi.updateEvent(editingId, payload);
        setBanner({ type: 'success', message: 'Agenda kalender pendidikan berhasil diperbarui.' });
      } else {
        await calendarApi.createEvent(payload);
        setBanner({
          type: 'success',
          message: 'Kegiatan baru berhasil ditambahkan ke Kalender Pendidikan dan langsung terlihat oleh Guru/Siswa sesuai sasaran.',
        });
      }
      setFormOpen(false);
      await loadCalendar();
    } catch (err) {
      setBanner({ type: 'error', message: err?.message || 'Gagal menyimpan kegiatan.' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (raw) => {
    if (!raw?.id || deleting) return;
    if (!window.confirm(`Hapus agenda "${raw.title}" dari Kalender Pendidikan?`)) return;
    setDeleting(true);
    setBanner(null);
    try {
      await calendarApi.deleteEvent(raw.id);
      setDetailEvent(null);
      setBanner({ type: 'success', message: 'Agenda berhasil dihapus.' });
      await loadCalendar();
    } catch (err) {
      setBanner({ type: 'error', message: err?.message || 'Gagal menghapus agenda.' });
    } finally {
      setDeleting(false);
    }
  };

  if (authLoading || (!user && loading)) {
    return (
      <div className="rounded-lg border border-neutral-300 bg-neutral-50 p-10 text-center text-xs text-neutral-700">
        Memuat Manajemen Kalender Pendidikan...
      </div>
    );
  }

  if (!canManage) {
    return (
      <div className="rounded-lg border border-neutral-300 bg-neutral-50 p-8 text-center space-y-3">
        <h1 className="text-lg font-bold text-neutral-1000">Akses Khusus Admin &amp; Kepala Sekolah</h1>
        <p className="text-xs text-neutral-700">
          Silakan lihat Kalender Pendidikan melalui Portal Siswa atau Portal Guru Anda.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-12 font-sans">
      {banner && (
        <div
          className={`rounded-lg border px-4 py-3 text-xs font-semibold flex items-center justify-between gap-3 ${
            banner.type === 'success'
              ? 'border-success-300 bg-success-50 text-success-800'
              : 'border-danger-300 bg-danger-50 text-danger-500'
          }`}
        >
          <span>{banner.message}</span>
          <button type="button" onClick={() => setBanner(null)} className="underline text-[11px] font-bold cursor-pointer">
            Tutup
          </button>
        </div>
      )}

      <TimeFrameCalendar
        title="Kalender Pendidikan Sekolah"
        subtitle="Kelola agenda kegiatan, jadwal ujian, hari libur, rapat guru & kegiatan siswa SMPN 1 Prambon."
        events={calendarCards}
        categories={CALENDAR_CATEGORIES}
        initialView="weekly"
        canCreate={true}
        createLabel="Tambah Kegiatan"
        onCreateClick={openCreateModal}
        onSelectEvent={(card) => setDetailEvent(card.raw)}
        loading={loading}
        emptyMessage="Belum ada agenda pada tanggal ini. Klik '+ Tambah Kegiatan' untuk menambahkan jadwal baru."
      />

      {/* Modal Tambah / Edit Kegiatan */}
      {formOpen && (
        <div className="fixed inset-0 z-50 bg-neutral-1000/50 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSave}
            className="w-full max-w-xl rounded-xl border border-neutral-300 bg-neutral-50 p-6 space-y-4 shadow-lg my-8"
          >
            <div className="flex items-center justify-between border-b border-neutral-300 pb-3">
              <h3 className="text-[20px] font-bold text-neutral-1000">
                {editingId ? 'Sunting Agenda Kalender' : 'Tambah Agenda Kalender Pendidikan'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="text-xs font-semibold text-neutral-700 hover:text-neutral-1000 cursor-pointer"
              >
                Tutup
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-neutral-800 mb-1">Judul Kegiatan</label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="Contoh: Penilaian Sumatif Akhir Semester Ganjil"
                  className="w-full rounded-sm border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-1000 focus:outline-none focus:border-primary-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-800 mb-1">Kategori</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                  className="w-full rounded-sm border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs font-semibold text-neutral-1000"
                >
                  {CALENDAR_CATEGORIES.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-800 mb-1">Sasaran Tampil</label>
                <select
                  value={form.audience}
                  onChange={(e) => setForm((p) => ({ ...p, audience: e.target.value }))}
                  className="w-full rounded-sm border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs font-semibold text-neutral-1000"
                >
                  {CALENDAR_AUDIENCES.map((a) => (
                    <option key={a.key} value={a.key}>
                      {a.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-800 mb-1">Tanggal Mulai</label>
                <input
                  type="date"
                  required
                  value={form.start_date}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      start_date: e.target.value,
                      end_date: p.end_date < e.target.value ? e.target.value : p.end_date,
                    }))
                  }
                  className="w-full rounded-sm border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-1000"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-800 mb-1">Tanggal Selesai</label>
                <input
                  type="date"
                  required
                  min={form.start_date}
                  value={form.end_date}
                  onChange={(e) => setForm((p) => ({ ...p, end_date: e.target.value }))}
                  className="w-full rounded-sm border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-1000"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-neutral-1000 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.is_all_day}
                    onChange={(e) => setForm((p) => ({ ...p, is_all_day: e.target.checked }))}
                  />
                  <span>Kegiatan sepanjang hari (tanpa jam spesifik)</span>
                </label>
              </div>

              {!form.is_all_day && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-neutral-800 mb-1">Jam Mulai (WIB)</label>
                    <input
                      type="time"
                      required
                      value={form.start_time}
                      onChange={(e) => setForm((p) => ({ ...p, start_time: e.target.value }))}
                      className="w-full rounded-sm border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-1000"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-neutral-800 mb-1">Jam Selesai (WIB)</label>
                    <input
                      type="time"
                      required
                      value={form.end_time}
                      onChange={(e) => setForm((p) => ({ ...p, end_time: e.target.value }))}
                      className="w-full rounded-sm border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-1000"
                    />
                  </div>
                </>
              )}

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-neutral-800 mb-1">Lokasi / Keterangan Singkat</label>
                <input
                  type="text"
                  value={form.location}
                  onChange={(e) => setForm((p) => ({ ...p, location: e.target.value }))}
                  placeholder="Contoh: Aula Sekolah / Semua Ruang Kelas"
                  className="w-full rounded-sm border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-1000"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-neutral-800 mb-1">Deskripsi Kegiatan</label>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Rincian agenda, perlengkapan siswa/guru, atau catatan penting..."
                  className="w-full rounded-sm border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-1000"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-neutral-300">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="px-4 py-2 rounded-md border border-neutral-300 bg-neutral-50 text-xs font-semibold text-neutral-1000 hover:bg-neutral-100 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-md bg-primary-500 hover:bg-primary-700 text-xs font-semibold text-neutral-50 shadow-sm disabled:opacity-60 cursor-pointer"
              >
                {saving ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Terbitkan ke Kalender'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Detail Agenda */}
      {detailEvent && (
        <div
          className="fixed inset-0 z-50 bg-neutral-1000/50 flex items-center justify-center p-4"
          onClick={() => setDetailEvent(null)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-neutral-300 bg-neutral-50 p-6 space-y-4 shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 border-b border-neutral-300 pb-3">
              <div className="space-y-1">
                <div className="flex flex-wrap gap-1.5">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-primary-100 text-primary-800 border border-primary-300">
                    {CATEGORY_LABEL_MAP[detailEvent.category] || detailEvent.category}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-secondary-100 text-secondary-1000 border border-secondary-300">
                    {AUDIENCE_LABEL_MAP[detailEvent.audience] || detailEvent.audience}
                  </span>
                </div>
                <h3 className="text-lg font-bold text-neutral-1000">{detailEvent.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setDetailEvent(null)}
                className="text-xs font-semibold text-neutral-700 cursor-pointer"
              >
                Tutup
              </button>
            </div>

            <div className="space-y-2 text-xs text-neutral-700">
              <p>
                Tanggal:{' '}
                <strong className="text-neutral-1000">
                  {detailEvent.start_date}
                  {detailEvent.end_date && detailEvent.end_date !== detailEvent.start_date
                    ? ` s.d. ${detailEvent.end_date}`
                    : ''}
                </strong>
              </p>
              <p>
                Waktu:{' '}
                <strong className="text-neutral-1000">
                  {detailEvent.is_all_day
                    ? 'Sepanjang Hari'
                    : `${detailEvent.start_time || '07:00'} – ${detailEvent.end_time || 'Selesai'} WIB`}
                </strong>
              </p>
              {detailEvent.location && (
                <p>
                  Lokasi: <strong className="text-neutral-1000">{detailEvent.location}</strong>
                </p>
              )}
              {detailEvent.description && (
                <p className="rounded-md border border-neutral-300 bg-neutral-100 p-3 text-neutral-1000 whitespace-pre-wrap leading-relaxed">
                  {detailEvent.description}
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-neutral-300">
              <button
                type="button"
                disabled={deleting}
                onClick={() => handleDelete(detailEvent)}
                className="px-3.5 py-2 rounded-md border border-danger-300 bg-danger-50 text-xs font-semibold text-danger-500 hover:bg-danger-300/30 cursor-pointer"
              >
                {deleting ? 'Menghapus...' : 'Hapus'}
              </button>
              <button
                type="button"
                onClick={() => openEditModal(detailEvent)}
                className="px-4 py-2 rounded-md bg-primary-500 hover:bg-primary-700 text-xs font-semibold text-neutral-50 shadow-sm cursor-pointer"
              >
                Sunting Agenda
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
