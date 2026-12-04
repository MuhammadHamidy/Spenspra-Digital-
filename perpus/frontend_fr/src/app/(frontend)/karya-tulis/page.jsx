'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Navbar from '@/components/perpus/home/Navbar';
import PerpusFooterMain from '@/components/perpus/home/PerpusFooterMain';
import { tokenStorage } from '@/lib/common/tokenStorage';
import { redirectToSsoLogin } from '@/lib/features/beranda/ssoHelper';
import {
  CURATION_STATUS_META,
  LITERARY_CATEGORIES,
  literaryWorksApi,
} from '@/lib/features/library/api/literaryWorksApi';

function statusBadge(status) {
  return (
    CURATION_STATUS_META[String(status || '').toUpperCase()] || {
      label: status || 'Draft',
      badgeClass: 'bg-neutral-100 text-neutral-700 border-neutral-300',
    }
  );
}

export default function KaryaTulisPage() {
  const [user, setUser] = useState(null);
  const [role, setRole] = useState('');
  const [activeTab, setActiveTab] = useState('galeri'); // galeri | karya-saya | kurasi

  const [publishedWorks, setPublishedWorks] = useState([]);
  const [myWorks, setMyWorks] = useState([]);
  const [curationQueue, setCurationQueue] = useState([]);
  const [summary, setSummary] = useState(null);

  const [catFilter, setCatFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [curationStatusFilter, setCurationStatusFilter] = useState('PENDING_CURATION');
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);

  const [readingWork, setReadingWork] = useState(null);
  const [curatingWork, setCuratingWork] = useState(null);
  const [curationForm, setCurationForm] = useState({ status: 'PUBLISHED', curator_note: '' });

  const [editingId, setEditingId] = useState('');
  const [workForm, setWorkForm] = useState({
    title: '',
    category: 'CERPEN',
    synopsis: '',
    content_text: '',
    file_url: '',
    author_class: '',
    save_as_draft: false,
  });

  useEffect(() => {
    const localUser = tokenStorage.getUser();
    if (localUser) {
      const r = String(localUser.peran || localUser.roleName || localUser.role || '').toUpperCase();
      setUser(localUser);
      setRole(r);
      setWorkForm((p) => ({
        ...p,
        author_class: localUser.className || localUser.class_name || localUser.kelas_atau_jabatan || '',
      }));
    }
    setLoading(false);
  }, []);

  const canCurate = ['GURU', 'WALI_KELAS', 'PUSTAKAWAN', 'ADMIN_PERPUS', 'ADMIN', 'SUPER_ADMIN'].includes(role);
  const isKepalaSekolah = role === 'KEPALA_SEKOLAH' || role.includes('KEPALA');

  const loadData = useCallback(async () => {
    const [pubList, sumData] = await Promise.all([
      literaryWorksApi.listPublished({ category: catFilter, search: searchQuery }).catch(() => []),
      literaryWorksApi.getSummary().catch(() => null),
    ]);
    setPublishedWorks(pubList);
    if (sumData) setSummary(sumData);

    if (user && !isKepalaSekolah) {
      const mine = await literaryWorksApi.listMine().catch(() => []);
      setMyWorks(mine);
    }

    if (user && canCurate) {
      const queue = await literaryWorksApi
        .listForCuration({
          status: curationStatusFilter,
          category: catFilter,
          search: searchQuery,
        })
        .catch(() => []);
      setCurationQueue(queue);
    }
  }, [user, isKepalaSekolah, canCurate, catFilter, searchQuery, curationStatusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleOpenReader = async (work) => {
    setReadingWork(work);
    const updated = await literaryWorksApi.recordRead(work.id).catch(() => null);
    if (updated?.read_count !== undefined) {
      setPublishedWorks((prev) =>
        prev.map((item) => (item.id === work.id ? { ...item, read_count: updated.read_count } : item))
      );
    }
  };

  const handleSubmitWork = async (e) => {
    e.preventDefault();
    if (!user) {
      redirectToSsoLogin();
      return;
    }
    setBanner(null);

    if (editingId) {
      const res = await literaryWorksApi.update(editingId, {
        title: workForm.title,
        category: workForm.category,
        synopsis: workForm.synopsis,
        content_text: workForm.content_text,
        file_url: workForm.file_url,
        submit: !workForm.save_as_draft,
      });
      if (res?.success) {
        setBanner({ type: 'success', message: 'Karya tulis diperbarui dan dikirim ke antrean kurasi Guru/Pustakawan.' });
        setEditingId('');
        setWorkForm((p) => ({ ...p, title: '', synopsis: '', content_text: '', file_url: '', save_as_draft: false }));
        await loadData();
      } else {
        setBanner({ type: 'error', message: res?.error?.message || res?.message || 'Gagal memperbarui karya.' });
      }
      return;
    }

    const res = await literaryWorksApi.create(workForm);
    if (res?.success) {
      setBanner({
        type: 'success',
        message: workForm.save_as_draft
          ? 'Draft karya disimpan.'
          : 'Karya tulis berhasil diunggah! Status saat ini Menunggu Kurasi (PENDING_CURATION).',
      });
      setWorkForm((p) => ({ ...p, title: '', synopsis: '', content_text: '', file_url: '', save_as_draft: false }));
      await loadData();
    } else {
      setBanner({ type: 'error', message: res?.error?.message || res?.message || 'Gagal menyimpan karya tulis.' });
    }
  };

  const handleEditRevision = (w) => {
    setEditingId(w.id);
    setWorkForm({
      title: w.title,
      category: w.category,
      synopsis: w.synopsis || '',
      content_text: w.content_text || '',
      file_url: w.file_url || '',
      author_class: w.author_class || '',
      save_as_draft: false,
    });
    setActiveTab('karya-saya');
  };

  const handleDeleteWork = async (id) => {
    const res = await literaryWorksApi.remove(id);
    if (res?.success) {
      setBanner({ type: 'success', message: 'Karya tulis dihapus.' });
      await loadData();
    }
  };

  const handleSaveCuration = async (e) => {
    e.preventDefault();
    if (!curatingWork) return;
    setBanner(null);
    const res = await literaryWorksApi.curate(curatingWork.id, curationForm);
    if (res?.success) {
      setBanner({
        type: 'success',
        message: `Keputusan kurasi (${curationForm.status}) untuk "${curatingWork.title}" disimpan.`,
      });
      setCuratingWork(null);
      setCurationForm({ status: 'PUBLISHED', curator_note: '' });
      await loadData();
    } else {
      setBanner({ type: 'error', message: res?.error?.message || res?.message || 'Gagal menyimpan keputusan kurasi.' });
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-neutral-100 text-neutral-1000">
      <Navbar />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        <section className="rounded-xl border border-neutral-300 bg-white p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-success-50 text-success-500 border border-[#B8DEC9]">
              Literasi Sekolah · e-Perpus Spenspra
            </span>
            <h1 className="text-xl sm:text-2xl font-bold text-neutral-1000">
              Galeri Karya Tulis &amp; Panel Kurasi Guru / Pustakawan
            </h1>
            <p className="text-xs text-neutral-700 max-w-2xl">
              Setiap cerpen, esai, artikel, resensi buku, dan karya ilmiah siswa maupun guru wajib melewati pemeriksaan kurator sebelum terbit ke katalog e-Perpus dan Dashboard Kepala Sekolah.
            </p>
          </div>

          {summary && (
            <div className="flex flex-wrap gap-2">
              <div className="px-3.5 py-2 rounded-[10px] bg-success-50 border border-[#B8DEC9] text-xs">
                <span className="text-success-500">Terbit: </span>
                <strong className="text-success-500">{summary.total_published || 0}</strong>
              </div>
              <div className="px-3.5 py-2 rounded-[10px] bg-accent-100 border border-accent-300 text-xs">
                <span className="text-accent-1000">Antrean Kurasi: </span>
                <strong className="text-accent-1000">{summary.total_pending || 0}</strong>
              </div>
              <div className="px-3.5 py-2 rounded-[10px] bg-primary-100 border border-primary-300 text-xs">
                <span className="text-primary-800">Total Dibaca: </span>
                <strong className="text-primary-800">{summary.total_reads || 0}x</strong>
              </div>
            </div>
          )}
        </section>

        {banner && (
          <div
            className={`rounded-[10px] border p-3.5 text-xs font-medium ${
              banner.type === 'error'
                ? 'bg-danger-50 border-[#E6B8B3] text-danger-500'
                : 'bg-success-50 border-[#B8DEC9] text-success-500'
            }`}
          >
            {banner.message}
          </div>
        )}

        {/* Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('galeri')}
              className={`px-4 py-2 rounded-md text-xs font-bold ${
                activeTab === 'galeri' ? 'bg-primary-500 text-white' : 'bg-white border border-neutral-300'
              }`}
            >
              Galeri Terkurasi ({publishedWorks.length})
            </button>
            {user && !isKepalaSekolah && (
              <button
                type="button"
                onClick={() => setActiveTab('karya-saya')}
                className={`px-4 py-2 rounded-md text-xs font-bold ${
                  activeTab === 'karya-saya' ? 'bg-primary-500 text-white' : 'bg-white border border-neutral-300'
                }`}
              >
                Karya Saya &amp; Unggah ({myWorks.length})
              </button>
            )}
            {canCurate && (
              <button
                type="button"
                onClick={() => setActiveTab('kurasi')}
                className={`px-4 py-2 rounded-md text-xs font-bold ${
                  activeTab === 'kurasi' ? 'bg-success-500 text-white' : 'bg-white border border-neutral-300'
                }`}
              >
                Panel Kurasi Wajib ({curationQueue.length})
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              className="px-3 py-2 rounded-md border border-neutral-300 bg-white text-xs"
            >
              <option value="">Semua Kategori</option>
              {LITERARY_CATEGORIES.map((c) => (
                <option key={c.code} value={c.code}>{c.label}</option>
              ))}
            </select>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari judul / penulis..."
              className="px-3 py-2 rounded-md border border-neutral-300 bg-white text-xs"
            />
          </div>
        </div>

        {/* TAB 1: GALERI TERKURASI */}
        {activeTab === 'galeri' && (
          <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {loading ? (
              <p className="text-xs text-neutral-700">Memuat galeri karya tulis...</p>
            ) : publishedWorks.length === 0 ? (
              <div className="md:col-span-3 rounded-[14px] border border-neutral-300 bg-white p-6 text-center text-xs text-neutral-700">
                Belum ada karya tulis berstatus PUBLISHED yang sesuai filter.
              </div>
            ) : (
              publishedWorks.map((w) => (
                <article
                  key={w.id}
                  className="rounded-[14px] border border-neutral-300 bg-white p-5 flex flex-col justify-between gap-4 hover:border-primary-300 transition-colors"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-primary-100 text-primary-800">
                        {w.category}
                      </span>
                      <span className="text-[11px] text-neutral-700">{w.read_count || 0}x dibaca</span>
                    </div>
                    <h2 className="text-sm font-bold text-neutral-1000">{w.title}</h2>
                    <p className="text-[11px] font-semibold text-primary-500">
                      Oleh {w.author_name || 'Penulis'} {w.author_class ? `(${w.author_class})` : ''}
                    </p>
                    <p className="text-xs text-neutral-700 line-clamp-3">
                      {w.synopsis || w.content_text}
                    </p>
                  </div>
                  <div className="flex items-center justify-between border-t border-neutral-300 pt-3">
                    <span className="text-[10px] text-success-500 font-semibold">
                      Kurator: {w.curator_name || 'Tim Literasi'}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleOpenReader(w)}
                      className="px-3 py-1.5 rounded-md bg-primary-500 text-[11px] font-bold text-white hover:bg-primary-700"
                    >
                      Baca Karya →
                    </button>
                  </div>
                </article>
              ))
            )}
          </section>
        )}

        {/* TAB 2: KARYA SAYA & UNGGAH */}
        {activeTab === 'karya-saya' && user && !isKepalaSekolah && (
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
            <form onSubmit={handleSubmitWork} className="lg:col-span-2 rounded-[14px] border border-neutral-300 bg-white p-5 space-y-3 h-fit">
              <h2 className="text-sm font-bold text-neutral-1000">
                {editingId ? 'Revisi & Kirim Ulang Karya' : 'Unggah Karya Tulis Baru'}
              </h2>
              <input
                type="text"
                required
                placeholder="Judul Karya Tulis *"
                value={workForm.title}
                onChange={(e) => setWorkForm((p) => ({ ...p, title: e.target.value }))}
                className="w-full px-3 py-2 rounded-md border border-neutral-300 text-xs"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={workForm.category}
                  onChange={(e) => setWorkForm((p) => ({ ...p, category: e.target.value }))}
                  className="px-3 py-2 rounded-md border border-neutral-300 text-xs"
                >
                  {LITERARY_CATEGORIES.map((c) => (
                    <option key={c.code} value={c.code}>{c.label}</option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="Kelas / Jabatan (cth: 8A)"
                  value={workForm.author_class}
                  onChange={(e) => setWorkForm((p) => ({ ...p, author_class: e.target.value }))}
                  className="px-3 py-2 rounded-md border border-neutral-300 text-xs"
                />
              </div>
              <input
                type="text"
                placeholder="Sinopsis / Ringkasan singkat"
                value={workForm.synopsis}
                onChange={(e) => setWorkForm((p) => ({ ...p, synopsis: e.target.value }))}
                className="w-full px-3 py-2 rounded-md border border-neutral-300 text-xs"
              />
              <textarea
                rows={7}
                placeholder="Tuliskan naskah karya tulismu di sini *"
                value={workForm.content_text}
                onChange={(e) => setWorkForm((p) => ({ ...p, content_text: e.target.value }))}
                className="w-full px-3 py-2 rounded-md border border-neutral-300 text-xs"
              />
              <input
                type="url"
                placeholder="Tautan PDF / Google Doc (opsional)"
                value={workForm.file_url}
                onChange={(e) => setWorkForm((p) => ({ ...p, file_url: e.target.value }))}
                className="w-full px-3 py-2 rounded-md border border-neutral-300 text-xs"
              />
              <label className="flex items-center gap-2 text-xs text-neutral-700">
                <input
                  type="checkbox"
                  checked={workForm.save_as_draft}
                  onChange={(e) => setWorkForm((p) => ({ ...p, save_as_draft: e.target.checked }))}
                />
                <span>Simpan sebagai Draft dulu (belum diajukan kurasi)</span>
              </label>
              <div className="flex gap-2">
                <button type="submit" className="px-4 py-2 rounded-md bg-primary-500 text-xs font-bold text-white hover:bg-primary-700">
                  {editingId ? 'Simpan Revisi' : workForm.save_as_draft ? 'Simpan Draft' : 'Kirim untuk Kurasi'}
                </button>
                {editingId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId('');
                      setWorkForm((p) => ({ ...p, title: '', synopsis: '', content_text: '', file_url: '' }));
                    }}
                    className="px-3 py-2 rounded-md border border-neutral-300 text-xs font-semibold"
                  >
                    Batal
                  </button>
                )}
              </div>
            </form>

            <section className="lg:col-span-3 rounded-[14px] border border-neutral-300 bg-white p-5 space-y-3">
              <h2 className="text-sm font-bold text-neutral-1000">Riwayat Karya Tulis Saya</h2>
              {myWorks.length === 0 ? (
                <p className="text-xs text-neutral-700">Kamu belum mengunggah karya tulis.</p>
              ) : (
                <div className="space-y-3">
                  {myWorks.map((w) => {
                    const meta = statusBadge(w.curation_status);
                    return (
                      <div key={w.id} className="rounded-[10px] border border-neutral-300 p-4 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-neutral-1000">{w.title}</span>
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${meta.badgeClass}`}>
                            {meta.label}
                          </span>
                        </div>
                        <p className="text-[11px] text-neutral-700">{w.category} · {w.synopsis || '-'}</p>
                        {w.curator_note && (
                          <div className="rounded-md bg-secondary-100 border border-secondary-300 p-2.5 text-[11px] text-secondary-1000">
                            Catatan Kurator ({w.curator_name || 'Guru/Pustakawan'}): {w.curator_note}
                          </div>
                        )}
                        <div className="flex gap-3 pt-1">
                          {(w.curation_status === 'DRAFT' || w.curation_status === 'NEED_REVISION') && (
                            <button
                              type="button"
                              onClick={() => handleEditRevision(w)}
                              className="text-[11px] font-bold text-primary-500 hover:underline"
                            >
                              Edit &amp; Kirim Ulang
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteWork(w.id)}
                            className="text-[11px] font-semibold text-danger-500 hover:underline"
                          >
                            Hapus
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 3: PANEL KURASI WAJIB */}
        {activeTab === 'kurasi' && canCurate && (
          <section className="rounded-[14px] border border-neutral-300 bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-bold text-neutral-1000">Antrean Pemeriksaan &amp; Kurasi Karya Tulis</h2>
              <select
                value={curationStatusFilter}
                onChange={(e) => setCurationStatusFilter(e.target.value)}
                className="px-3 py-1.5 rounded-md border border-neutral-300 text-xs"
              >
                <option value="PENDING_CURATION">Menunggu Kurasi (PENDING_CURATION)</option>
                <option value="NEED_REVISION">Perlu Revisi</option>
                <option value="PUBLISHED">Sudah Terbit</option>
                <option value="REJECTED">Ditolak</option>
                <option value="ALL">Semua Status</option>
              </select>
            </div>

            {curationQueue.length === 0 ? (
              <p className="text-xs text-neutral-700">Tidak ada naskah karya tulis pada status ini.</p>
            ) : (
              <div className="space-y-3">
                {curationQueue.map((w) => {
                  const meta = statusBadge(w.curation_status);
                  return (
                    <div key={w.id} className="rounded-[10px] border border-neutral-300 p-4 flex flex-col md:flex-row justify-between gap-4">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <strong className="text-xs text-neutral-1000">{w.title}</strong>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${meta.badgeClass}`}>
                            {meta.label}
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-primary-100 text-primary-800">
                            {w.category}
                          </span>
                        </div>
                        <p className="text-[11px] text-neutral-700">
                          Penulis: {w.author_name || '-'} ({w.author_role} {w.author_class ? `· ${w.author_class}` : ''})
                        </p>
                        <p className="text-xs text-neutral-1000 line-clamp-2">{w.synopsis || w.content_text}</p>
                      </div>
                      <div className="flex flex-wrap items-start gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setReadingWork(w)}
                          className="px-3 py-1.5 rounded-md border border-neutral-300 text-[11px] font-semibold"
                        >
                          Baca Naskah
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCuratingWork(w);
                            setCurationForm({ status: 'PUBLISHED', curator_note: w.curator_note || '' });
                          }}
                          className="px-3 py-1.5 rounded-md bg-success-500 text-[11px] font-bold text-white"
                        >
                          Putuskan Kurasi →
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </main>

      {/* Modal Baca Karya */}
      {readingWork && (
        <div
          className="fixed inset-0 z-50 bg-neutral-1000/60 flex items-center justify-center p-4"
          onClick={() => setReadingWork(null)}
        >
          <div
            className="bg-white rounded-xl max-w-2xl w-full max-h-[85vh] overflow-y-auto p-6 space-y-4 shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-start gap-3">
              <div>
                <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-primary-100 text-primary-800 mb-1">
                  {readingWork.category}
                </span>
                <h3 className="text-lg font-bold text-neutral-1000">{readingWork.title}</h3>
                <p className="text-xs text-neutral-700">
                  Oleh {readingWork.author_name} {readingWork.author_class ? `(${readingWork.author_class})` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReadingWork(null)}
                className="px-3 py-1 rounded-md border border-neutral-300 text-xs font-semibold"
              >
                Tutup
              </button>
            </div>
            {readingWork.synopsis && (
              <p className="text-xs italic text-neutral-700 border-l-2 border-primary-500 pl-3">
                {readingWork.synopsis}
              </p>
            )}
            <div className="text-xs text-neutral-1000 whitespace-pre-line leading-relaxed">
              {readingWork.content_text}
            </div>
            {readingWork.file_url && (
              <a
                href={readingWork.file_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block px-3.5 py-2 rounded-md bg-secondary-100 text-xs font-bold text-secondary-1000"
              >
                Buka Lampiran Naskah ↗
              </a>
            )}
          </div>
        </div>
      )}

      {/* Modal Keputusan Kurasi */}
      {curatingWork && (
        <div
          className="fixed inset-0 z-50 bg-neutral-1000/60 flex items-center justify-center p-4"
          onClick={() => setCuratingWork(null)}
        >
          <form
            onSubmit={handleSaveCuration}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-xl max-w-md w-full p-6 space-y-4 shadow-lg"
          >
            <h3 className="text-base font-bold text-neutral-1000">Keputusan Kurasi: {curatingWork.title}</h3>
            <div>
              <label className="block text-[11px] font-semibold text-neutral-700 mb-1">Status Hasil Kurasi</label>
              <select
                value={curationForm.status}
                onChange={(e) => setCurationForm((p) => ({ ...p, status: e.target.value }))}
                className="w-full px-3 py-2 rounded-md border border-neutral-300 text-xs"
              >
                <option value="PUBLISHED">Terbitkan (PUBLISHED)</option>
                <option value="NEED_REVISION">Minta Revisi (NEED_REVISION)</option>
                <option value="REJECTED">Tolak (REJECTED)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
                Catatan Kurator {curationForm.status !== 'PUBLISHED' && '* (Wajib diisi)'}
              </label>
              <textarea
                rows={3}
                required={curationForm.status !== 'PUBLISHED'}
                value={curationForm.curator_note}
                onChange={(e) => setCurationForm((p) => ({ ...p, curator_note: e.target.value }))}
                placeholder="Saran perbaikan / apresiasi untuk penulis..."
                className="w-full px-3 py-2 rounded-md border border-neutral-300 text-xs"
              />
            </div>
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setCuratingWork(null)}
                className="px-3.5 py-2 rounded-md border border-neutral-300 text-xs font-semibold"
              >
                Batal
              </button>
              <button type="submit" className="px-4 py-2 rounded-md bg-success-500 text-xs font-bold text-white">
                Simpan Keputusan
              </button>
            </div>
          </form>
        </div>
      )}

      <PerpusFooterMain />
    </div>
  );
}
