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
  GraduationCap,
  ListChecks,
  MagnifyingGlass,
  PenNib,
  PencilSimple,
  SignIn,
  Trash,
  UploadSimple,
  UserCircle,
  WarningCircle,
  X,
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
  getCategoryLabel,
  literaryWorksApi,
} from '@/lib/features/library/api/literaryWorksApi';

const STATUS_TONE_MAP = {
  DRAFT: 'info',
  PENDING_CURATION: 'warning',
  NEED_REVISION: 'info',
  PUBLISHED: 'success',
  REJECTED: 'danger',
};

const MAX_POSTER_FILE_BYTES = 5 * 1024 * 1024;
const MAX_POSTER_DIMENSION = 1080;

function statusBadge(status) {
  const key = String(status || '').toUpperCase();
  const meta = CURATION_STATUS_META[key];
  return {
    label: meta?.label || status || 'Draft',
    tone: STATUS_TONE_MAP[key] || 'primary',
  };
}

function isImageSource(url) {
  const val = String(url || '').trim();
  if (!val) return false;
  if (/^data:image\/(png|jpe?g|webp|gif|avif);base64,/i.test(val)) return true;
  const cleaned = val.split('#')[0].split('?')[0].toLowerCase();
  return /\.(png|jpe?g|webp|gif|avif)$/.test(cleaned);
}

function isSafeExternalUrl(url) {
  const val = String(url || '').trim();
  if (!val) return false;
  return /^https?:\/\//i.test(val) || (val.startsWith('/') && !val.startsWith('//'));
}

function compressPosterImage(file) {
  return new Promise((resolve, reject) => {
    if (!file || !String(file.type || '').startsWith('image/')) {
      reject(new Error('Pilih file gambar berformat JPG, PNG, atau WebP.'));
      return;
    }
    if (file.size > MAX_POSTER_FILE_BYTES) {
      reject(new Error('Ukuran gambar poster maksimal 5 MB.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const img = new window.Image();
      img.onerror = () => reject(new Error('File gambar tidak valid.'));
      img.onload = () => {
        const scale = Math.min(1, MAX_POSTER_DIMENSION / Math.max(img.width, img.height, 1));
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Browser tidak mendukung pemrosesan gambar.'));
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);
        let dataUrl = canvas.toDataURL('image/jpeg', 0.78);
        if (dataUrl.length > 450000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.6);
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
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
  const [posterUploading, setPosterUploading] = useState(false);
  const [workForm, setWorkForm] = useState({
    title: '',
    category: 'PUISI',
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

  const handlePosterFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBanner(null);
    setPosterUploading(true);
    try {
      const dataUrl = await compressPosterImage(file);
      setWorkForm((p) => ({ ...p, file_url: dataUrl }));
    } catch (err) {
      setBanner({ type: 'error', message: err?.message || 'Gagal memproses gambar poster.' });
    } finally {
      setPosterUploading(false);
    }
  };

  const handleSubmitWork = async (e) => {
    e.preventDefault();
    if (!user) {
      redirectToSsoLogin();
      return;
    }
    setBanner(null);

    if (!String(workForm.content_text || '').trim() && !String(workForm.file_url || '').trim()) {
      setBanner({
        type: 'error',
        message: 'Isi karya atau unggah poster/tautan dokumen wajib diisi minimal salah satu.',
      });
      return;
    }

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
        setBanner({ type: 'success', message: 'Karya diperbarui dan dikirim ke antrean kurasi.' });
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
          : workForm.publish_now && canCurate
            ? 'Karya berhasil diterbitkan ke Galeri Karya Siswa.'
            : 'Karya berhasil diunggah dan menunggu kurasi.',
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
      setBanner({ type: 'error', message: res?.error?.message || res?.message || 'Gagal menyimpan karya.' });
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
            badge="Galeri Literasi · e-Perpus Spenspra"
            category="akademik"
            title="Galeri Karya Siswa"
            keyword="Karya Siswa"
            subtitle="Kumpulan karya siswa SMPN 1 Prambon mulai dari puisi, pantun, cerpen, tulisan, hingga poster lengkap dengan nama pembuat, kelas, dan deskripsi karyanya."
            actions={
              user && !isKepalaSekolah ? (
                <Button
                  variant="primary"
                  onClick={() => setActiveTab('karya-saya')}
                  startIcon={<PenNib size={16} weight="duotone" />}
                >
                  Unggah Karya
                </Button>
              ) : !user ? (
                <Button
                  variant="secondary"
                  onClick={() => redirectToSsoLogin()}
                  startIcon={<SignIn size={16} weight="duotone" />}
                >
                  Masuk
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
              title="Kategori & Pencarian Karya"
              icon={<Books size={20} weight="duotone" />}
              action={
                <div className="toolbar">
                  <div className="relative">
                    <MagnifyingGlass
                      size={16}
                      weight="duotone"
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none"
                    />
                    <input
                      type="text"
                      aria-label="Cari judul, pembuat, atau kelas"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Cari judul atau pembuat..."
                      className="input pl-9"
                    />
                  </div>
                </div>
              }
            >
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter kategori karya">
                  <button
                    type="button"
                    onClick={() => setCatFilter('')}
                    aria-pressed={catFilter === ''}
                    className={`btn btn-sm ${catFilter === '' ? 'btn-primary' : 'btn-secondary'}`}
                  >
                    Semua
                  </button>
                  {LITERARY_CATEGORIES.map((c) => {
                    const active = catFilter === c.code;
                    return (
                      <button
                        key={c.code}
                        type="button"
                        onClick={() => setCatFilter(c.code)}
                        aria-pressed={active}
                        className={`btn btn-sm ${active ? 'btn-primary' : 'btn-secondary'}`}
                      >
                        {c.label}
                      </button>
                    );
                  })}
                </div>

                {(user && !isKepalaSekolah) || canCurate ? (
                  <div className="tabs" role="tablist">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeTab === 'galeri'}
                      onClick={() => setActiveTab('galeri')}
                      className={`tab ${activeTab === 'galeri' ? 'is-active' : ''}`}
                    >
                      <Books size={16} weight="duotone" />
                      <span>Galeri Karya ({publishedWorks.length})</span>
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
                        <span>Karya Saya ({myWorks.length})</span>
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
                        <span>Kurasi Karya ({curationQueue.length})</span>
                      </button>
                    )}
                  </div>
                ) : null}
              </div>
            </Panel>

            {activeTab === 'galeri' && (
              <Panel
                title="Kumpulan Karya Siswa"
                subtitle="Puisi, pantun, cerpen, poster, dan tulisan terbaik yang telah dikurasi dan siap diapresiasi."
                icon={<BookOpenText size={20} weight="duotone" />}
                badges={<Badge category="akademik">{publishedWorks.length} karya</Badge>}
              >
                {loading ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {[...Array(3)].map((_, i) => (
                      <div key={i} className="kv-panel">
                        <div className="skeleton h-40 w-full" />
                        <div className="skeleton h-5 w-24" />
                        <div className="skeleton h-6 w-3/4" />
                        <div className="skeleton h-14 w-full" />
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
                      {catFilter
                        ? `Belum ada karya pada kategori ${getCategoryLabel(catFilter)}.`
                        : 'Belum ada karya siswa yang diterbitkan sesuai filter saat ini.'}
                    </p>
                  </Tile>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {publishedWorks.map((w) => {
                      const hasPoster = isImageSource(w.file_url);
                      const description = w.synopsis || w.content_text || 'Belum ada deskripsi karya.';
                      return (
                        <Tile
                          key={w.id}
                          category="akademik"
                          className="flex flex-col justify-between gap-4 overflow-hidden"
                        >
                          <div className="space-y-3">
                            {hasPoster && (
                              <button
                                type="button"
                                onClick={() => handleOpenReader(w)}
                                className="block w-full aspect-[4/3] rounded-[var(--radius-sm)] overflow-hidden bg-[var(--bg)] border border-[var(--border)] cursor-pointer p-0"
                                aria-label={`Lihat poster ${w.title}`}
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={w.file_url}
                                  alt={`Poster ${w.title}`}
                                  loading="lazy"
                                  decoding="async"
                                  className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                                />
                              </button>
                            )}

                            <div className="flex items-center justify-between gap-2">
                              <Badge category="akademik" useToneVar>
                                {getCategoryLabel(w.category)}
                              </Badge>
                              <span className="hint inline-flex items-center gap-1 m-0">
                                <Eye size={14} weight="duotone" />
                                <span>{w.read_count || 0}x dilihat</span>
                              </span>
                            </div>

                            <h3 className="list-title m-0 line-clamp-2">{w.title}</h3>

                            <div className="rounded-[var(--radius-sm)] bg-[var(--bg)] border border-[var(--border)] px-3 py-2 space-y-1 text-xs">
                              <div className="flex items-center gap-1.5 text-[var(--text)]">
                                <UserCircle size={15} weight="duotone" className="text-[var(--primary)] shrink-0" />
                                <span className="text-[var(--text-muted)]">Pembuat:</span>
                                <span className="font-semibold truncate">{w.author_name || 'Siswa Spenspra'}</span>
                              </div>
                              <div className="flex items-center gap-1.5 text-[var(--text)]">
                                <GraduationCap size={15} weight="duotone" className="text-[var(--primary)] shrink-0" />
                                <span className="text-[var(--text-muted)]">Kelas:</span>
                                <span className="font-medium truncate">{w.author_class || '-'}</span>
                              </div>
                            </div>

                            <div className="space-y-1">
                              <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                                Deskripsi Karya
                              </span>
                              <p className="list-meta m-0 line-clamp-3 whitespace-pre-line">
                                {description}
                              </p>
                            </div>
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
                              Lihat Karya
                            </Button>
                          </div>
                        </Tile>
                      );
                    })}
                  </div>
                )}
              </Panel>
            )}

            {activeTab === 'karya-saya' && user && !isKepalaSekolah && (
              <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
                <Panel
                  className="lg:col-span-2 h-fit"
                  title={editingId ? 'Revisi Karya' : 'Unggah Karya Baru'}
                  icon={<PenNib size={20} weight="duotone" />}
                >
                  <form onSubmit={handleSubmitWork} className="space-y-4">
                    <div className="field">
                      <label className="label required" htmlFor="work-title">Judul Karya</label>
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
                          <label className="label" htmlFor="work-author-name">Nama Pembuat</label>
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
                        <label className="label" htmlFor="work-category">Kategori Karya</label>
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
                        <label className="label" htmlFor="work-class">Kelas</label>
                        <input
                          id="work-class"
                          type="text"
                          placeholder="contoh: 8A atau 9B"
                          value={workForm.author_class}
                          onChange={(e) => setWorkForm((p) => ({ ...p, author_class: e.target.value }))}
                          className="input"
                        />
                      </div>
                    </div>

                    <div className="field">
                      <label className="label" htmlFor="work-synopsis">Deskripsi Karya</label>
                      <input
                        id="work-synopsis"
                        type="text"
                        placeholder="Jelaskan secara singkat isi atau pesan karya"
                        value={workForm.synopsis}
                        onChange={(e) => setWorkForm((p) => ({ ...p, synopsis: e.target.value }))}
                        className="input"
                      />
                    </div>

                    <div className="field">
                      <label className="label" htmlFor="work-content">Isi Karya (Puisi, Pantun, atau Tulisan)</label>
                      <textarea
                        id="work-content"
                        rows={6}
                        placeholder="Tuliskan puisi, pantun, cerpen, atau isi karyamu di sini (opsional jika mengunggah poster)."
                        value={workForm.content_text}
                        onChange={(e) => setWorkForm((p) => ({ ...p, content_text: e.target.value }))}
                        className="textarea"
                      />
                    </div>

                    <div className="field">
                      <label className="label" htmlFor="work-poster-file">Unggah Gambar Poster (opsional)</label>
                      <div className="flex flex-wrap items-center gap-2">
                        <label
                          htmlFor="work-poster-file"
                          className={`btn btn-secondary btn-sm cursor-pointer ${posterUploading ? 'opacity-60 pointer-events-none' : ''}`}
                        >
                          <UploadSimple size={15} weight="duotone" />
                          <span>{posterUploading ? 'Memproses...' : 'Pilih Gambar'}</span>
                        </label>
                        <input
                          id="work-poster-file"
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={handlePosterFileChange}
                          className="sr-only"
                        />
                        {isImageSource(workForm.file_url) && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setWorkForm((p) => ({ ...p, file_url: '' }))}
                            startIcon={<X size={14} weight="bold" />}
                          >
                            Hapus Gambar
                          </Button>
                        )}
                      </div>
                      {isImageSource(workForm.file_url) && (
                        <div className="mt-2 rounded-[var(--radius-sm)] overflow-hidden border border-[var(--border)] bg-[var(--bg)] max-h-52">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={workForm.file_url}
                            alt="Pratinjau poster karya"
                            className="w-full max-h-52 object-contain"
                          />
                        </div>
                      )}
                    </div>

                    <div className="field">
                      <label className="label" htmlFor="work-file-url">Tautan Poster atau Dokumen (opsional)</label>
                      <input
                        id="work-file-url"
                        type="url"
                        placeholder="https://..."
                        value={/^data:/i.test(workForm.file_url) ? '' : workForm.file_url}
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
                      <span>Simpan sebagai Draft dulu</span>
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
                      <Button type="submit" variant="primary" disabled={posterUploading}>
                        {editingId ? 'Simpan' : workForm.save_as_draft ? 'Simpan Draft' : workForm.publish_now && canCurate ? 'Terbitkan' : 'Kirim Kurasi'}
                      </Button>
                    </div>
                  </form>
                </Panel>

                <Panel
                  className="lg:col-span-3"
                  title="Riwayat Karya Saya"
                  subtitle="Pantau status kurasi dan catatan revisi dari kurator."
                  icon={<FileText size={20} weight="duotone" />}
                  badges={<Badge category="akademik">{myWorks.length} karya</Badge>}
                >
                  {myWorks.length === 0 ? (
                    <Tile category="akademik" className="text-center py-8 space-y-2">
                      <p className="list-title m-0">Belum Ada Karya</p>
                      <p className="list-meta m-0">Kamu belum mengunggah karya siswa.</p>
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
                            <p className="list-meta m-0">
                              {getCategoryLabel(w.category)}
                              {w.author_class ? ` · Kelas ${w.author_class}` : ''}
                              {w.synopsis ? ` · ${w.synopsis}` : ''}
                            </p>
                            {w.curator_note && (
                              <div className="kv-panel">
                                <span className="hint m-0 font-semibold text-[var(--text)]">
                                  Catatan Kurator ({w.curator_name || 'Kurator'}):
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
                                  Revisi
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
                              <Badge category="akademik">{getCategoryLabel(w.category)}</Badge>
                            </div>
                            <p className="hint m-0">
                              Pembuat: {w.author_name || '-'}{w.author_class ? ` · Kelas ${w.author_class}` : ''}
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
                              Lihat Karya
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
                              Kurasi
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
            ? `Pembuat: ${readingWork.author_name || 'Siswa Spenspra'}${readingWork.author_class ? ` · Kelas ${readingWork.author_class}` : ''}`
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
              <Badge category="akademik">{getCategoryLabel(readingWork.category)}</Badge>
              <Badge tone="info">Pembuat: {readingWork.author_name || 'Siswa Spenspra'}</Badge>
              {readingWork.author_class && (
                <Badge tone="info">Kelas: {readingWork.author_class}</Badge>
              )}
              {readingWork.curator_name && (
                <Badge category="perpus">Kurator: {readingWork.curator_name}</Badge>
              )}
            </div>

            {isImageSource(readingWork.file_url) && (
              <div className="rounded-[var(--radius-sm)] overflow-hidden border border-[var(--border)] bg-[var(--bg)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={readingWork.file_url}
                  alt={`Poster ${readingWork.title}`}
                  className="w-full max-h-[65vh] object-contain mx-auto"
                />
              </div>
            )}

            {readingWork.synopsis && (
              <Tile category="akademik" className="space-y-1">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Deskripsi Karya
                </span>
                <p className="list-meta m-0 whitespace-pre-line">{readingWork.synopsis}</p>
              </Tile>
            )}

            {String(readingWork.content_text || '').trim() && (
              <div className="kv-panel">
                <div className="whitespace-pre-line leading-relaxed text-[var(--text)]">
                  {readingWork.content_text}
                </div>
              </div>
            )}

            {readingWork.file_url && !isImageSource(readingWork.file_url) && isSafeExternalUrl(readingWork.file_url) && (
              <div>
                <Button
                  variant="tone"
                  category="akademik"
                  href={readingWork.file_url}
                  external
                  endIcon={<ArrowSquareOut size={16} weight="duotone" />}
                >
                  Buka Lampiran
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
