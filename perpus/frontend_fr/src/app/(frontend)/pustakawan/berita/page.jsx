'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  CalendarBlank,
  CheckCircle,
  Eye,
  EyeSlash,
  ImageSquare,
  Newspaper,
  PencilSimple,
  Plus,
  Star,
  Trash,
  UploadSimple,
} from '@phosphor-icons/react';
import { Badge, Button, PageHeader, Panel, StatCard, Tile } from '@/components/ui';
import ConfirmModal from '@/components/ConfirmModal';
import {
  BANNER_CATEGORIES,
  bannersApi,
  formatBannerDate,
  getBannerCategoryMeta,
  resolveBannerImageUrl,
} from '@/lib/features/library/api/bannersApi';

const INITIAL_FORM = {
  title: '',
  category: 'INFORMASI',
  event_date: '',
  sort_order: 0,
  subtitle: '',
  content: '',
  image_url: '',
  is_highlighted: true,
  is_active: true,
};

export default function KelolaBeritaSliderPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [editingId, setEditingId] = useState('');
  const [deletingItem, setDeletingItem] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [notice, setNotice] = useState(null);

  const loadItems = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await bannersApi.listManage();
      setItems(Array.isArray(rows) ? rows : []);
    } catch (err) {
      setNotice({
        type: 'error',
        message: err?.message || 'Gagal memuat daftar berita dan slide.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  const resetForm = () => {
    setEditingId('');
    setForm(INITIAL_FORM);
  };

  const handleUploadFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setNotice(null);
    setUploading(true);
    try {
      const uploadedUrl = await bannersApi.uploadImage(file);
      setForm((prev) => ({ ...prev, image_url: uploadedUrl }));
      setNotice({
        type: 'success',
        message: 'Gambar berhasil diunggah. Jangan lupa simpan perubahan.',
      });
    } catch (err) {
      setNotice({
        type: 'error',
        message: err?.message || 'Gagal mengunggah gambar.',
      });
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) {
      setNotice({ type: 'error', message: 'Judul berita atau slide wajib diisi.' });
      return;
    }

    setSaving(true);
    setNotice(null);
    const payload = {
      title: form.title.trim(),
      category: form.category,
      event_date: form.event_date,
      sort_order: Number(form.sort_order) || 0,
      subtitle: form.subtitle.trim(),
      content: form.content.trim(),
      image_url: form.image_url.trim(),
      is_highlighted: Boolean(form.is_highlighted),
      is_active: Boolean(form.is_active),
    };

    try {
      if (editingId) {
        await bannersApi.update(editingId, payload);
        setNotice({ type: 'success', message: 'Berita / slide banner berhasil diperbarui.' });
      } else {
        await bannersApi.create(payload);
        setNotice({ type: 'success', message: 'Berita / slide banner baru berhasil ditambahkan.' });
      }
      resetForm();
      await loadItems();
    } catch (err) {
      setNotice({
        type: 'error',
        message: err?.message || 'Gagal menyimpan berita / slide banner.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (item) => {
    setEditingId(item.id);
    setForm({
      title: item.title || '',
      category: item.category || 'INFORMASI',
      event_date: item.event_date || '',
      sort_order: Number(item.sort_order) || 0,
      subtitle: item.subtitle || '',
      content: item.content || '',
      image_url: item.image_url || '',
      is_highlighted: Boolean(item.is_highlighted),
      is_active: Boolean(item.is_active),
    });
    setNotice(null);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleToggleHighlight = async (item) => {
    try {
      await bannersApi.update(item.id, {
        title: item.title,
        category: item.category,
        event_date: item.event_date || '',
        sort_order: Number(item.sort_order) || 0,
        subtitle: item.subtitle || '',
        content: item.content || '',
        image_url: item.image_url || '',
        is_highlighted: !item.is_highlighted,
        is_active: Boolean(item.is_active),
      });
      await loadItems();
    } catch (err) {
      setNotice({ type: 'error', message: err?.message || 'Gagal mengubah status highlight.' });
    }
  };

  const handleToggleActive = async (item) => {
    try {
      await bannersApi.update(item.id, {
        title: item.title,
        category: item.category,
        event_date: item.event_date || '',
        sort_order: Number(item.sort_order) || 0,
        subtitle: item.subtitle || '',
        content: item.content || '',
        image_url: item.image_url || '',
        is_highlighted: Boolean(item.is_highlighted),
        is_active: !item.is_active,
      });
      await loadItems();
    } catch (err) {
      setNotice({ type: 'error', message: err?.message || 'Gagal mengubah status publikasi.' });
    }
  };

  const confirmDelete = async () => {
    if (!deletingItem) return;
    try {
      await bannersApi.remove(deletingItem.id);
      setNotice({ type: 'success', message: `Konten "${deletingItem.title}" berhasil dihapus.` });
      if (editingId === deletingItem.id) resetForm();
      setDeletingItem(null);
      await loadItems();
    } catch (err) {
      setNotice({ type: 'error', message: err?.message || 'Gagal menghapus konten.' });
      setDeletingItem(null);
    }
  };

  const highlightedCount = items.filter((i) => i.is_highlighted && i.is_active).length;
  const activeCount = items.filter((i) => i.is_active).length;
  const newsEventCount = items.filter((i) => ['BERITA', 'KEGIATAN'].includes(i.category)).length;
  const previewImgUrl = resolveBannerImageUrl(form.image_url);

  return (
    <div className="page space-y-6">
      <PageHeader
        badge="Manajemen Konten Beranda"
        category="akademik"
        title="Kelola Berita, Kegiatan & Slide Banner"
        keyword="Berita, Kegiatan"
        subtitle="Atur slide informasi utama di halaman beranda perpustakaan serta sorot berita atau kegiatan literasi terbaru."
        actions={
          <Button variant="secondary" size="sm" href="/" startIcon={<Eye size={16} weight="duotone" />}>
            Lihat Beranda
          </Button>
        }
      />

      {notice && (
        <div
          role="alert"
          className={`alert ${notice.type === 'error' ? 'alert-danger' : 'alert-success'}`}
        >
          <span>{notice.message}</span>
        </div>
      )}

      <section className="stats-grid" aria-label="Statistik konten beranda">
        <StatCard
          label="Total Konten"
          value={items.length}
          category="akademik"
          icon={<Newspaper size={24} weight="duotone" aria-hidden="true" />}
          hint="Semua berita & slide"
        />
        <StatCard
          label="Highlight di Slider"
          value={highlightedCount}
          category="warning"
          icon={<Star size={24} weight="duotone" aria-hidden="true" />}
          hint="Aktif di carousel beranda"
        />
        <StatCard
          label="Status Aktif"
          value={activeCount}
          category="perpus"
          icon={<CheckCircle size={24} weight="duotone" aria-hidden="true" />}
          hint="Tampil di halaman publik"
        />
        <StatCard
          label="Berita & Kegiatan"
          value={newsEventCount}
          category="info"
          icon={<CalendarBlank size={24} weight="duotone" aria-hidden="true" />}
          hint="Kategori Berita / Kegiatan"
        />
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Form Tambah / Edit */}
        <Panel
          className="lg:col-span-5"
          title={editingId ? 'Edit Berita / Slide' : 'Tambah Berita / Slide Baru'}
          subtitle="Konten yang dicentang Highlight akan otomatis tampil di slider beranda."
          icon={<Plus size={20} weight="duotone" aria-hidden="true" />}
        >
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="field">
              <label className="label required" htmlFor="banner-title">
                Judul Berita / Slide
              </label>
              <input
                id="banner-title"
                type="text"
                required
                placeholder="contoh: Pekan Literasi & Bedah Buku 2026"
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                className="input"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="field sm:col-span-1">
                <label className="label" htmlFor="banner-category">
                  Kategori
                </label>
                <select
                  id="banner-category"
                  value={form.category}
                  onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                  className="select"
                >
                  {BANNER_CATEGORIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field sm:col-span-1">
                <label className="label" htmlFor="banner-date">
                  Tanggal
                </label>
                <input
                  id="banner-date"
                  type="date"
                  value={form.event_date}
                  onChange={(e) => setForm((p) => ({ ...p, event_date: e.target.value }))}
                  className="input"
                />
              </div>
              <div className="field sm:col-span-1">
                <label className="label" htmlFor="banner-order">
                  Urutan
                </label>
                <input
                  id="banner-order"
                  type="number"
                  min={0}
                  value={form.sort_order}
                  onChange={(e) => setForm((p) => ({ ...p, sort_order: e.target.value }))}
                  className="input"
                />
              </div>
            </div>

            <div className="field">
              <label className="label" htmlFor="banner-subtitle">
                Ringkasan / Teks Slider
              </label>
              <input
                id="banner-subtitle"
                type="text"
                placeholder="Kalimat singkat yang tampil di slider & kartu berita"
                value={form.subtitle}
                onChange={(e) => setForm((p) => ({ ...p, subtitle: e.target.value }))}
                className="input"
              />
            </div>

            <div className="field">
              <label className="label" htmlFor="banner-content">
                Isi Lengkap Berita / Kegiatan
              </label>
              <textarea
                id="banner-content"
                rows={4}
                placeholder="Tuliskan rincian lengkap kegiatan, jadwal, tempat, atau pengumuman..."
                value={form.content}
                onChange={(e) => setForm((p) => ({ ...p, content: e.target.value }))}
                className="textarea"
              />
            </div>

            <div className="field">
              <label className="label" htmlFor="banner-file">
                Gambar Banner (JPG/PNG/WebP, maks. 5 MB)
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  id="banner-file"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleUploadFile}
                  disabled={uploading}
                  className="input py-1.5 text-xs flex-1"
                />
                {uploading && (
                  <span className="hint inline-flex items-center gap-1 m-0">
                    <UploadSimple size={14} weight="duotone" /> Mengunggah...
                  </span>
                )}
              </div>
              <input
                type="text"
                placeholder="Atau tempel tautan gambar (opsional)"
                value={form.image_url}
                onChange={(e) => setForm((p) => ({ ...p, image_url: e.target.value }))}
                className="input mt-2"
              />
              {previewImgUrl ? (
                <div className="mt-2 relative aspect-[16/9] w-full rounded-[var(--radius-sm)] overflow-hidden border border-[var(--border)] bg-[var(--bg)]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewImgUrl}
                    alt="Preview gambar banner"
                    className="w-full h-full object-cover"
                  />
                </div>
              ) : (
                <div className="mt-2 p-4 rounded-[var(--radius-sm)] border border-dashed border-[var(--border-strong)] bg-[var(--bg)] text-center text-[var(--text-muted)] text-xs flex flex-col items-center gap-1">
                  <ImageSquare size={24} weight="duotone" aria-hidden="true" />
                  <span>Belum ada gambar dipilih (opsional)</span>
                </div>
              )}
            </div>

            <div className="space-y-2 pt-1">
              <label className="check">
                <input
                  type="checkbox"
                  checked={form.is_highlighted}
                  onChange={(e) => setForm((p) => ({ ...p, is_highlighted: e.target.checked }))}
                />
                <span>Tampilkan di Highlight Slider Beranda</span>
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(e) => setForm((p) => ({ ...p, is_active: e.target.checked }))}
                />
                <span>Aktif / Publikasikan di Beranda</span>
              </label>
            </div>

            <div className="actions pt-2">
              <Button type="submit" variant="primary" disabled={saving || uploading}>
                {saving ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Publikasikan Konten'}
              </Button>
              {editingId && (
                <Button type="button" variant="secondary" onClick={resetForm}>
                  Batal Edit
                </Button>
              )}
            </div>
          </form>
        </Panel>

        {/* Daftar Konten */}
        <Panel
          className="lg:col-span-7"
          title="Daftar Berita, Kegiatan & Slide"
          subtitle="Diurutkan berdasarkan nomor urutan terkecil lalu terbaru."
          icon={<Newspaper size={20} weight="duotone" aria-hidden="true" />}
        >
          {loading ? (
            <div className="space-y-3">
              {[...Array(3)].map((_, i) => (
                <div key={i} className="skeleton h-24 w-full" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <Tile category="akademik" className="text-center py-8 space-y-2">
              <p className="list-title m-0">Belum ada berita atau slide kustom.</p>
              <p className="list-meta m-0">
                Saat kosong, slider beranda menampilkan 3 slide default perpustakaan.
              </p>
            </Tile>
          ) : (
            <div className="space-y-3">
              {items.map((item) => {
                const catMeta = getBannerCategoryMeta(item.category);
                const imgUrl = resolveBannerImageUrl(item.image_url);
                const formattedDate = formatBannerDate(item.event_date);

                return (
                  <Tile
                    key={item.id}
                    category={item.is_active ? 'akademik' : undefined}
                    className="flex flex-col sm:flex-row gap-4 items-start"
                  >
                    <div className="w-full sm:w-36 aspect-[16/10] shrink-0 rounded-[var(--radius-sm)] overflow-hidden border border-[var(--border)] bg-[var(--bg)]">
                      {imgUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={imgUrl}
                          alt={item.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[var(--text-muted)]">
                          <ImageSquare size={24} weight="duotone" aria-hidden="true" />
                        </div>
                      )}
                    </div>

                    <div className="flex-1 min-w-0 space-y-2 w-full">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone={catMeta.tone}>{catMeta.label}</Badge>
                        {item.is_highlighted && (
                          <Badge tone="warning" className="inline-flex items-center gap-1">
                            <Star size={11} weight="fill" aria-hidden="true" />
                            <span>Slider</span>
                          </Badge>
                        )}
                        <Badge tone={item.is_active ? 'success' : 'danger'}>
                          {item.is_active ? 'Aktif' : 'Nonaktif'}
                        </Badge>
                        <span className="hint m-0">Urutan #{item.sort_order ?? 0}</span>
                      </div>

                      <div>
                        <h3 className="list-title m-0">{item.title}</h3>
                        {formattedDate && (
                          <p className="hint m-0">{formattedDate}</p>
                        )}
                        {item.subtitle && (
                          <p className="list-meta m-0 mt-0.5 line-clamp-2">{item.subtitle}</p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => handleToggleHighlight(item)}
                          startIcon={<Star size={14} weight={item.is_highlighted ? 'fill' : 'duotone'} />}
                        >
                          {item.is_highlighted ? 'Lepas Slider' : 'Highlight Slider'}
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => handleToggleActive(item)}
                          startIcon={
                            item.is_active ? (
                              <EyeSlash size={14} weight="duotone" />
                            ) : (
                              <Eye size={14} weight="duotone" />
                            )
                          }
                        >
                          {item.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleEdit(item)}
                          startIcon={<PencilSimple size={14} weight="duotone" />}
                        >
                          Edit
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => setDeletingItem(item)}
                          startIcon={<Trash size={14} weight="duotone" />}
                        >
                          Hapus
                        </Button>
                      </div>
                    </div>
                  </Tile>
                );
              })}
            </div>
          )}
        </Panel>
      </div>

      <ConfirmModal
        isOpen={Boolean(deletingItem)}
        title="Hapus Berita / Slide"
        message={`Apakah Anda yakin ingin menghapus "${deletingItem?.title || ''}"?`}
        confirmText="Ya, Hapus"
        cancelText="Batal"
        isDanger
        onConfirm={confirmDelete}
        onCancel={() => setDeletingItem(null)}
      />
    </div>
  );
}
