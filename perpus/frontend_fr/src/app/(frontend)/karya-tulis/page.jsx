'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  ArrowSquareOut,
  BookOpenText,
  Books,
  CheckCircle,
  Clock,
  Eye,
  FileText,
  ListChecks,
  MagnifyingGlass,
  PenNib,
  PencilSimple,
  Trash,
  WarningCircle,
} from '@phosphor-icons/react';
import Navbar from '@/components/perpus/home/Navbar';
import PerpusFooterMain from '@/components/perpus/home/PerpusFooterMain';
import Modal from '@/components/Modal';
import ConfirmModal from '@/components/ConfirmModal';
import { Badge, Button, PageHeader, Panel, StatCard, Tile } from '@/components/ui';
import { useRevealOnScroll } from '@/components/MotionPrimitives';
import { tokenStorage } from '@/lib/common/tokenStorage';
import { redirectToSsoLogin } from '@/lib/features/beranda/ssoHelper';
import {
  CURATION_STATUS_META,
  LITERARY_CATEGORIES,
  literaryWorksApi,
} from '@/lib/features/library/api/literaryWorksApi';

const STATUS_TONE_MAP = {
  DRAFT: 'info',
  PENDING_CURATION: 'warning',
  NEED_REVISION: 'info',
  PUBLISHED: 'success',
  REJECTED: 'danger',
};

function statusBadge(status) {
  const key = String(status || '').toUpperCase();
  const meta = CURATION_STATUS_META[key];
  return {
    label: meta?.label || status || 'Draft',
    tone: STATUS_TONE_MAP[key] || 'primary',
  };
}

export default function KaryaTulisPage() {
  const [user, setUser] = useState(null);
  const [role, setRole] = useState('');
  const [activeTab, setActiveTab] = useState('galeri');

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
  const [deletingWorkId, setDeletingWorkId] = useState('');

  const [editingId, setEditingId] = useState('');
  const [workForm, setWorkForm] = useState({
    title: '',
    category: 'CERPEN',
    synopsis: '',
    content_text: '',
    file_url: '',
    author_name: '',
    author_role: 'SISWA',
    author_class: '',
    save_as_draft: false,
    publish_now: false,
  });

  const statsReveal = useRevealOnScroll(0.05);
  const contentReveal = useRevealOnScroll(0.05);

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
      setWorkForm((p) => ({
        ...p,
        title: '',
        synopsis: '',
        content_text: '',
        file_url: '',
        author_name: '',
        save_as_draft: false,
        publish_now: false,
      }));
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

  const confirmDeleteWork = async () => {
    if (!deletingWorkId) return;
    const res = await literaryWorksApi.remove(deletingWorkId);
    setDeletingWorkId('');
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
    <div className="min-h-screen flex flex-col justify-between bg-[var(--bg)] text-[var(--text)]">
      <div>
        <Navbar user={user} />

        <main className="page">
          <PageHeader
            badge="Literasi Sekolah · e-Perpus Spenspra"
            category="akademik"
            title="Galeri Karya Tulis & Panel Kurasi Guru / Pustakawan"
            keyword="Karya Tulis"
            subtitle="Setiap cerpen, esai, artikel, resensi buku, dan karya ilmiah siswa maupun guru wajib melewati pemeriksaan kurator sebelum terbit ke katalog e-Perpus dan Dashboard Kepala Sekolah."
            actions={
              user && !isKepalaSekolah ? (
                <Button
                  variant="primary"
                  onClick={() => setActiveTab('karya-saya')}
                  startIcon={<PenNib size={16} weight="duotone" />}
                >
                  Unggah Karya
                </Button>
              ) : null
            }
          />

          {summary && (
            <section
              ref={statsReveal.ref}
              className={`stats-grid reveal ${statsReveal.visible ? 'is-visible' : ''}`}
            >
              <StatCard
                label="Karya Terbit"
                value={summary.total_published || 0}
                hint="Sudah melewati kurasi"
                category="perpus"
                icon={<CheckCircle size={24} weight="duotone" />}
              />
              <StatCard
                label="Antrean Kurasi"
                value={summary.total_pending || 0}
                hint="Menunggu pemeriksaan"
                category="presensi"
                icon={<Clock size={24} weight="duotone" />}
              />
              <StatCard
                label="Total Dibaca"
                value={summary.total_reads || 0}
                hint="Pembacaan di e-Perpus"
                category="akademik"
                icon={<BookOpenText size={24} weight="duotone" />}
              />
            </section>
          )}

          {banner && (
            <div className={`alert ${banner.type === 'error' ? 'alert-danger' : 'alert-success'}`}>
              {banner.type === 'error' ? (
                <WarningCircle size={20} weight="duotone" className="shrink-0 mt-0.5" />
              ) : (
                <CheckCircle size={20} weight="duotone" className="shrink-0 mt-0.5" />
              )}
              <span>{banner.message}</span>
            </div>
          )}

          <div
            ref={contentReveal.ref}
            className={`space-y-6 reveal reveal-d1 ${contentReveal.visible ? 'is-visible' : ''}`}
          >
            <Panel
              title="Navigasi & Pencarian Karya"
              icon={<Books size={20} weight="duotone" />}
              action={
                <div className="toolbar">
                  <select
                    aria-label="Filter kategori karya"
                    value={catFilter}
                    onChange={(e) => setCatFilter(e.target.value)}
                    className="select"
                  >
                    <option value="">Semua Kategori</option>
                    {LITERARY_CATEGORIES.map((c) => (
                      <option key={c.code} value={c.code}>{c.label}</option>
                    ))}
                  </select>
                  <div className="relative">
                    <MagnifyingGlass
                      size={16}
                      weight="duotone"
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none"
                    />
                    <input
                      type="text"
                      aria-label="Cari judul atau penulis"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Cari judul / penulis..."
                      className="input pl-9"
                    />
                  </div>
                </div>
              }
            >
              <div className="tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'galeri'}
                  onClick={() => setActiveTab('galeri')}
                  className={`tab ${activeTab === 'galeri' ? 'is-active' : ''}`}
                >
                  <Books size={16} weight="duotone" />
                  <span>Galeri Terkurasi ({publishedWorks.length})</span>
                </button>
                {user && !isKepalaSekolah && (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'karya-saya'}
                    onClick={() => setActiveTab('karya-saya')}
                    className={`tab ${activeTab === 'karya-saya' ? 'is-active' : ''}`}
                  >
                    <PenNib size={16} weight="duotone" />
                    <span>Karya Saya &amp; Unggah ({myWorks.length})</span>
                  </button>
                )}
                {canCurate && (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'kurasi'}
                    onClick={() => setActiveTab('kurasi')}
                    className={`tab ${activeTab === 'kurasi' ? 'is-active' : ''}`}
                  >
                    <ListChecks size={16} weight="duotone" />
                    <span>Panel Kurasi Wajib ({curationQueue.length})</span>
                  </button>
                )}
              </div>
            </Panel>

            {activeTab === 'galeri' && (
              <Panel
                title="Galeri Karya Tulis Terkurasi"
                subtitle="Karya tulis siswa dan guru yang sudah disetujui untuk publikasi."
                icon={<BookOpenText size={20} weight="duotone" />}
                badges={<Badge category="akademik">{publishedWorks.length} karya</Badge>}
              >
                {loading ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {[...Array(3)].map((_, i) => (
                      <div key={i} className="kv-panel">
                        <div className="skeleton h-5 w-24" />
                        <div className="skeleton h-6 w-3/4" />
                        <div className="skeleton h-16 w-full" />
                      </div>
                    ))}
                  </div>
                ) : publishedWorks.length === 0 ? (
                  <Tile category="akademik" className="text-center py-8 space-y-2">
                    <div className="flex justify-center">
                      <span className="tile__icon">
                        <Books size={24} weight="duotone" />
                      </span>
                    </div>
                    <h3 className="list-title m-0">Belum Ada Karya Terpublikasi</h3>
                    <p className="list-meta m-0">
                      Belum ada karya tulis berstatus PUBLISHED yang sesuai filter.
                    </p>
                  </Tile>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {publishedWorks.map((w) => (
                      <Tile
                        key={w.id}
                        category="akademik"
                        className="flex flex-col justify-between gap-4"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <Badge category="akademik" useToneVar>{w.category}</Badge>
                            <span className="hint inline-flex items-center gap-1 m-0">
                              <Eye size={14} weight="duotone" />
                              <span>{w.read_count || 0}x dibaca</span>
                            </span>
                          </div>
                          <h3 className="list-title m-0">{w.title}</h3>
                          <p className="hint m-0 font-medium text-[var(--primary)]">
                            Oleh {w.author_name || 'Penulis'} {w.author_class ? `(${w.author_class})` : ''}
                          </p>
                          <p className="list-meta m-0 line-clamp-3">
                            {w.synopsis || w.content_text}
                          </p>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-3 border-t border-[var(--border)]">
                          <Badge category="perpus">
                            Kurator: {w.curator_name || 'Tim Literasi'}
                          </Badge>
                          <Button
                            variant="tone"
                            category="akademik"
                            size="sm"
                            onClick={() => handleOpenReader(w)}
                            endIcon={<ArrowRight size={14} weight="duotone" />}
                          >
                            Baca Karya
                          </Button>
                        </div>
                      </Tile>
                    ))}
                  </div>
                )}
              </Panel>
            )}

            {activeTab === 'karya-saya' && user && !isKepalaSekolah && (
              <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
                <Panel
                  className="lg:col-span-2 h-fit"
                  title={editingId ? 'Revisi & Kirim Ulang Karya' : 'Unggah Karya Tulis Baru'}
                  icon={<PenNib size={20} weight="duotone" />}
                >
                  <form onSubmit={handleSubmitWork} className="space-y-4">
                    <div className="field">
                      <label className="label required" htmlFor="work-title">Judul Karya Tulis</label>
                      <input
                        id="work-title"
                        type="text"
                        required
                        placeholder="contoh: Senja di Halaman Sekolah"
                        value={workForm.title}
                        onChange={(e) => setWorkForm((p) => ({ ...p, title: e.target.value }))}
                        className="input"
                      />
                    </div>

                    {canCurate && !editingId && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="field">
                          <label className="label" htmlFor="work-author-name">Nama Pembuat Karya</label>
                          <input
                            id="work-author-name"
                            type="text"
                            placeholder="Kosongkan jika karya sendiri"
                            value={workForm.author_name}
                            onChange={(e) => setWorkForm((p) => ({ ...p, author_name: e.target.value }))}
                            className="input"
                          />
                        </div>
                        <div className="field">
                          <label className="label" htmlFor="work-author-role">Peran Pembuat</label>
                          <select
                            id="work-author-role"
                            value={workForm.author_role}
                            onChange={(e) => setWorkForm((p) => ({ ...p, author_role: e.target.value }))}
                            className="select"
                          >
                            <option value="SISWA">Siswa</option>
                            <option value="GURU">Guru</option>
                          </select>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="field">
                        <label className="label" htmlFor="work-category">Kategori</label>
                        <select
                          id="work-category"
                          value={workForm.category}
                          onChange={(e) => setWorkForm((p) => ({ ...p, category: e.target.value }))}
                          className="select"
                        >
                          {LITERARY_CATEGORIES.map((c) => (
                            <option key={c.code} value={c.code}>{c.label}</option>
                          ))}
                        </select>
                      </div>
                      <div className="field">
                        <label className="label" htmlFor="work-class">Kelas / Jabatan</label>
                        <input
                          id="work-class"
                          type="text"
                          placeholder="contoh: 8A atau Guru IPA"
                          value={workForm.author_class}
                          onChange={(e) => setWorkForm((p) => ({ ...p, author_class: e.target.value }))}
                          className="input"
                        />
                      </div>
                    </div>

                    <div className="field">
                      <label className="label" htmlFor="work-synopsis">Sinopsis / Ringkasan singkat</label>
                      <input
                        id="work-synopsis"
                        type="text"
                        placeholder="Ringkasan singkat isi karya"
                        value={workForm.synopsis}
                        onChange={(e) => setWorkForm((p) => ({ ...p, synopsis: e.target.value }))}
                        className="input"
                      />
                    </div>

                    <div className="field">
                      <label className="label required" htmlFor="work-content">Naskah Karya Tulis</label>
                      <textarea
                        id="work-content"
                        rows={7}
                        placeholder="Tuliskan naskah karya tulismu di sini..."
                        value={workForm.content_text}
                        onChange={(e) => setWorkForm((p) => ({ ...p, content_text: e.target.value }))}
                        className="textarea"
                      />
                    </div>

                    <div className="field">
                      <label className="label" htmlFor="work-file-url">Tautan PDF / Google Doc (opsional)</label>
                      <input
                        id="work-file-url"
                        type="url"
                        placeholder="https://..."
                        value={workForm.file_url}
                        onChange={(e) => setWorkForm((p) => ({ ...p, file_url: e.target.value }))}
                        className="input"
                      />
                    </div>

                    {canCurate && !editingId && !workForm.save_as_draft && (
                      <label className="check">
                        <input
                          type="checkbox"
                          checked={workForm.publish_now}
                          onChange={(e) => setWorkForm((p) => ({ ...p, publish_now: e.target.checked }))}
                        />
                        <span>Langsung terbitkan ke Galeri Publik</span>
                      </label>
                    )}

                    <label className="check">
                      <input
                        type="checkbox"
                        checked={workForm.save_as_draft}
                        onChange={(e) => setWorkForm((p) => ({ ...p, save_as_draft: e.target.checked, publish_now: false }))}
                      />
                      <span>Simpan sebagai Draft dulu (belum diajukan kurasi)</span>
                    </label>

                    <div className="actions justify-end pt-2">
                      {editingId && (
                        <Button
                          variant="secondary"
                          onClick={() => {
                            setEditingId('');
                            setWorkForm((p) => ({ ...p, title: '', synopsis: '', content_text: '', file_url: '' }));
                          }}
                        >
                          Batal
                        </Button>
                      )}
                      <Button type="submit" variant="primary">
                        {editingId ? 'Simpan Revisi' : workForm.save_as_draft ? 'Simpan Draft' : 'Kirim untuk Kurasi'}
                      </Button>
                    </div>
                  </form>
                </Panel>

                <Panel
                  className="lg:col-span-3"
                  title="Riwayat Karya Tulis Saya"
                  subtitle="Pantau status kurasi dan catatan revisi dari kurator."
                  icon={<FileText size={20} weight="duotone" />}
                  badges={<Badge category="akademik">{myWorks.length} karya</Badge>}
                >
                  {myWorks.length === 0 ? (
                    <Tile category="akademik" className="text-center py-8 space-y-2">
                      <p className="list-title m-0">Belum Ada Karya Tulis</p>
                      <p className="list-meta m-0">Kamu belum mengunggah karya tulis.</p>
                    </Tile>
                  ) : (
                    <div className="space-y-3">
                      {myWorks.map((w) => {
                        const meta = statusBadge(w.curation_status);
                        return (
                          <Tile key={w.id} tone={meta.tone} className="space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="list-title">{w.title}</span>
                              <Badge tone={meta.tone}>{meta.label}</Badge>
                            </div>
                            <p className="list-meta m-0">{w.category} · {w.synopsis || '-'}</p>
                            {w.curator_note && (
                              <div className="kv-panel">
                                <span className="hint m-0 font-semibold text-[var(--text)]">
                                  Catatan Kurator ({w.curator_name || 'Guru/Pustakawan'}):
                                </span>
                                <p className="list-meta m-0">{w.curator_note}</p>
                              </div>
                            )}
                            <div className="actions pt-1">
                              {(w.curation_status === 'DRAFT' || w.curation_status === 'NEED_REVISION') && (
                                <Button
                                  variant="tone"
                                  tone={meta.tone}
                                  size="sm"
                                  onClick={() => handleEditRevision(w)}
                                  startIcon={<PencilSimple size={14} weight="duotone" />}
                                >
                                  Edit &amp; Kirim Ulang
                                </Button>
                              )}
                              <Button
                                variant="danger"
                                size="sm"
                                onClick={() => setDeletingWorkId(w.id)}
                                startIcon={<Trash size={14} weight="duotone" />}
                              >
                                Hapus
                              </Button>
                            </div>
                          </Tile>
                        );
                      })}
                    </div>
                  )}
                </Panel>
              </div>
            )}

            {activeTab === 'kurasi' && canCurate && (
              <Panel
                title="Antrean Pemeriksaan & Kurasi Karya Tulis"
                subtitle="Periksa kelayakan naskah sebelum diterbitkan ke katalog e-Perpus."
                icon={<ListChecks size={20} weight="duotone" />}
                action={
                  <select
                    aria-label="Filter status kurasi"
                    value={curationStatusFilter}
                    onChange={(e) => setCurationStatusFilter(e.target.value)}
                    className="select"
                  >
                    <option value="PENDING_CURATION">Menunggu Kurasi (PENDING_CURATION)</option>
                    <option value="NEED_REVISION">Perlu Revisi</option>
                    <option value="PUBLISHED">Sudah Terbit</option>
                    <option value="REJECTED">Ditolak</option>
                    <option value="ALL">Semua Status</option>
                  </select>
                }
              >
                {curationQueue.length === 0 ? (
                  <Tile category="akademik" className="text-center py-8 space-y-2">
                    <p className="list-title m-0">Antrean Kosong</p>
                    <p className="list-meta m-0">Tidak ada naskah karya tulis pada status ini.</p>
                  </Tile>
                ) : (
                  <div className="space-y-3">
                    {curationQueue.map((w) => {
                      const meta = statusBadge(w.curation_status);
                      return (
                        <Tile
                          key={w.id}
                          tone={meta.tone}
                          className="flex flex-col md:flex-row justify-between gap-4"
                        >
                          <div className="space-y-1.5 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <strong className="list-title">{w.title}</strong>
                              <Badge tone={meta.tone}>{meta.label}</Badge>
                              <Badge category="akademik">{w.category}</Badge>
                            </div>
                            <p className="hint m-0">
                              Penulis: {w.author_name || '-'} ({w.author_role} {w.author_class ? `· ${w.author_class}` : ''})
                            </p>
                            <p className="list-meta m-0 line-clamp-2">{w.synopsis || w.content_text}</p>
                          </div>
                          <div className="actions shrink-0 items-start">
                            <Button
                              variant="tone"
                              tone={meta.tone}
                              size="sm"
                              onClick={() => setReadingWork(w)}
                              startIcon={<BookOpenText size={14} weight="duotone" />}
                            >
                              Baca Naskah
                            </Button>
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => {
                                setCuratingWork(w);
                                setCurationForm({ status: 'PUBLISHED', curator_note: w.curator_note || '' });
                              }}
                              endIcon={<ArrowRight size={14} weight="duotone" />}
                            >
                              Putuskan Kurasi
                            </Button>
                          </div>
                        </Tile>
                      );
                    })}
                  </div>
                )}
              </Panel>
            )}
          </div>
        </main>
      </div>

      <Modal
        isOpen={Boolean(readingWork)}
        onClose={() => setReadingWork(null)}
        title={readingWork?.title}
        subtitle={
          readingWork
            ? `Oleh ${readingWork.author_name || 'Penulis'}${readingWork.author_class ? ` (${readingWork.author_class})` : ''}`
            : ''
        }
        size="lg"
        footerActions={
          <Button variant="secondary" onClick={() => setReadingWork(null)}>
            Tutup
          </Button>
        }
      >
        {readingWork && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge category="akademik">{readingWork.category}</Badge>
              {readingWork.curator_name && (
                <Badge category="perpus">Kurator: {readingWork.curator_name}</Badge>
              )}
            </div>

            {readingWork.synopsis && (
              <Tile category="akademik">
                <p className="list-meta m-0 italic">{readingWork.synopsis}</p>
              </Tile>
            )}

            <div className="kv-panel">
              <div className="whitespace-pre-line leading-relaxed text-[var(--text)]">
                {readingWork.content_text}
              </div>
            </div>

            {readingWork.file_url && (
              <div>
                <Button
                  variant="tone"
                  category="akademik"
                  href={readingWork.file_url}
                  external
                  endIcon={<ArrowSquareOut size={16} weight="duotone" />}
                >
                  Buka Lampiran Naskah
                </Button>
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal
        isOpen={Boolean(curatingWork)}
        onClose={() => setCuratingWork(null)}
        title={curatingWork ? `Keputusan Kurasi: ${curatingWork.title}` : 'Keputusan Kurasi'}
        size="sm"
      >
        <form onSubmit={handleSaveCuration} className="space-y-4">
          <div className="field">
            <label className="label" htmlFor="curation-status">Status Hasil Kurasi</label>
            <select
              id="curation-status"
              value={curationForm.status}
              onChange={(e) => setCurationForm((p) => ({ ...p, status: e.target.value }))}
              className="select"
            >
              <option value="PUBLISHED">Terbitkan (PUBLISHED)</option>
              <option value="NEED_REVISION">Minta Revisi (NEED_REVISION)</option>
              <option value="REJECTED">Tolak (REJECTED)</option>
            </select>
          </div>

          <div className="field">
            <label
              className={`label ${curationForm.status !== 'PUBLISHED' ? 'required' : ''}`}
              htmlFor="curation-note"
            >
              Catatan Kurator
            </label>
            <textarea
              id="curation-note"
              rows={3}
              required={curationForm.status !== 'PUBLISHED'}
              value={curationForm.curator_note}
              onChange={(e) => setCurationForm((p) => ({ ...p, curator_note: e.target.value }))}
              placeholder="Saran perbaikan / apresiasi untuk penulis..."
              className="textarea"
            />
          </div>

          <div className="actions justify-end pt-2">
            <Button variant="secondary" onClick={() => setCuratingWork(null)}>
              Batal
            </Button>
            <Button type="submit" variant="primary">
              Simpan Keputusan
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deletingWorkId)}
        title="Hapus karya tulis?"
        message="Karya tulis yang dihapus tidak dapat dikembalikan."
        confirmText="Hapus Karya"
        cancelText="Batal"
        isDanger
        onCancel={() => setDeletingWorkId('')}
        onConfirm={confirmDeleteWork}
      />

      <PerpusFooterMain />
    </div>
  );
}
