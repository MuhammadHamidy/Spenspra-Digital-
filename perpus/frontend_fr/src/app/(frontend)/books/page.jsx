'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Barcode as BarcodeIcon,
  Books,
  CalendarBlank,
  Check,
  CheckCircle,
  Eye,
  GearSix,
  Image as ImageIcon,
  Lightbulb,
  Lightning,
  MagnifyingGlass,
  MapPin,
  PencilSimple,
  Plus,
  Printer,
  Trash,
  UploadSimple,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import { Badge, Button, PageHeader, Panel, StatCard, Tile } from '@/components/ui';
import Modal from '@/components/Modal';
import ConfirmModal from '@/components/ConfirmModal';
import { ToastContainer, useToast } from '@/components/Toast';
import { booksApi } from '@/lib/features/library/api/booksApi';
import { Barcode } from '@/lib/common/barcodeGenerator';
import { getCategoryFromDDC, generateCallNumber } from '@/lib/common/excelHelper';

const FALLBACK_COVER = 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=400';

const CATEGORIES = [
  'ALL',
  'Karya Umum & Komputer',
  'Filsafat & Psikologi',
  'Agama',
  'Ilmu Sosial & Pendidikan',
  'Bahasa & Linguistik',
  'Sains & Matematika',
  'Teknologi & Terapan',
  'Kesenian & Olahraga',
  'Kesusastraan & Novel',
  'Sejarah & Geografi',
  'Buku Paket Pelajaran',
  'Pengembangan Diri',
  'Teknologi & Komputer',
  'Umum',
];

export default function BooksInventoryPage() {
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selectedBook, setSelectedBook] = useState(null);
  const [openDetailModal, setOpenDetailModal] = useState(false);
  const [openAddModal, setOpenAddModal] = useState(false);
  const [openEditModal, setOpenEditModal] = useState(false);
  const [openBatchBarcodeModal, setOpenBatchBarcodeModal] = useState(false);
  const [addingCopies, setAddingCopies] = useState(false);
  const [copiesToAdd, setCopiesToAdd] = useState(1);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deletingBook, setDeletingBook] = useState(false);

  const { toasts, addToast, removeToast } = useToast();

  // Batch Sequential Barcode Generator Configuration
  const [barcodeConfig, setBarcodeConfig] = useState({
    prefix: 'PERPUS-',
    includeYear: true,
    startNumber: 1,
    padLength: 4, // 0001, 0002...
    copyStyle: 'SUFFIX', // 'SUFFIX' (PERPUS-2026-0001-C01) | 'CONTINUOUS' (PERPUS-2026-00001, 00002...)
  });
  const [isApplyingBatch, setIsApplyingBatch] = useState(false);
  const [batchFeedback, setBatchFeedback] = useState(null);

  // Single Item Barcode Inline Edit State in Detail Modal
  const [editingItemId, setEditingItemId] = useState(null);
  const [editBarcodeValue, setEditBarcodeValue] = useState('');
  const [savingSingleBarcode, setSavingSingleBarcode] = useState(false);

  // Form State for Add Book (Synchronized with Excel Import Standard)
  const [formData, setFormData] = useState({
    title: '',
    author: '',
    isbn: '',
    publisher: '',
    city: 'Jakarta',
    publish_year: 2024,
    category: 'Teknologi & Terapan',
    ddc: '004',
    shelf_location: 'Rak A-01',
    description: '',
    cover_url: '',
    total_copies: 2,
    customPrefix: 'PERPUS-',
    useCustomBarcode: false,
  });

  // Form State for Edit Book
  const [editFormData, setEditFormData] = useState({
    id: '',
    title: '',
    author: '',
    isbn: '',
    publisher: '',
    city: '',
    publish_year: 2024,
    category: 'Umum',
    ddc: '000',
    shelf_location: 'Rak A-01',
    description: '',
    cover_url: '',
  });

  useEffect(() => {
    loadBooks();
    try {
      const saved = localStorage.getItem('lib_barcode_config');
      if (saved) {
        setBarcodeConfig((prev) => ({ ...prev, ...JSON.parse(saved) }));
      }
    } catch {
      // ignore localStorage read errors
    }
  }, [category]);

  const loadBooks = async () => {
    setLoading(true);
    try {
      const data = await booksApi.getBooks(search, category === 'ALL' ? '' : category);
      setBooks(data || []);
    } catch (err) {
      console.error('Failed to load books:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    loadBooks();
  };

  // Helper: Menghitung penomoran barcode berurutan secara otomatis
  const computeSequentialBarcodes = (bookList, config) => {
    const currentYear = new Date().getFullYear();
    const yearPrefix = config.includeYear ? `${currentYear}-` : '';
    let currentBookSeq = parseInt(config.startNumber, 10) || 1;
    let continuousSeq = parseInt(config.startNumber, 10) || 1;

    const itemsToUpdate = [];
    const previewList = [];

    bookList.forEach((book) => {
      const items =
        book.items && book.items.length > 0
          ? book.items
          : Array.from({ length: book.total_copies || 1 }, (_, i) => ({
              id: `item-${book.id}-${i + 1}`,
              copy_number: i + 1,
              barcode: `LIB-BK-${book.id?.slice?.(0, 4) || 'BK'}-C0${i + 1}`,
              status: 'AVAILABLE',
            }));

      const bookItemsPreview = [];

      items.forEach((item, cIdx) => {
        let newBarcode = '';
        if (config.copyStyle === 'CONTINUOUS') {
          const numStr = String(continuousSeq).padStart(config.padLength, '0');
          newBarcode = `${config.prefix.trim()}${yearPrefix}${numStr}`;
          continuousSeq++;
        } else {
          const numStr = String(currentBookSeq).padStart(config.padLength, '0');
          const copyNum = item.copy_number || cIdx + 1;
          const copyStr = String(copyNum).padStart(2, '0');
          newBarcode = `${config.prefix.trim()}${yearPrefix}${numStr}-C${copyStr}`;
        }

        itemsToUpdate.push({
          item_id: item.id,
          book_id: book.id,
          book_title: book.title,
          book_author: book.author,
          isbn: book.isbn,
          category: book.category,
          publisher: book.publisher,
          publish_year: book.publish_year,
          call_number: book.call_number,
          cover_url: book.cover_url,
          description: book.description,
          old_barcode: item.barcode,
          barcode: newBarcode,
        });

        bookItemsPreview.push({
          id: item.id,
          copy_number: item.copy_number || cIdx + 1,
          old_barcode: item.barcode,
          new_barcode: newBarcode,
        });
      });

      if (config.copyStyle !== 'CONTINUOUS') {
        currentBookSeq++;
      }

      previewList.push({
        bookId: book.id,
        title: book.title,
        author: book.author,
        callNumber: book.call_number,
        items: bookItemsPreview,
      });
    });

    return { itemsToUpdate, previewList, totalCount: itemsToUpdate.length };
  };

  // Handler: Terapkan penomoran barcode massal berurutan ke semua buku
  const handleApplyBatchBarcodes = async () => {
    setIsApplyingBatch(true);
    setBatchFeedback(null);

    try {
      const { itemsToUpdate } = computeSequentialBarcodes(books, barcodeConfig);
      if (itemsToUpdate.length === 0) {
        addToast('Tidak ada eksemplar buku untuk diperbarui.', 'warning');
        setIsApplyingBatch(false);
        return;
      }

      await booksApi.batchRenumberBarcodes(
        itemsToUpdate.map((it) => ({
          item_id: it.item_id,
          barcode: it.barcode,
        }))
      );

      try {
        const localMap = JSON.parse(localStorage.getItem('lib_custom_item_barcodes') || '{}');
        itemsToUpdate.forEach((it) => {
          localMap[it.barcode] = {
            id: it.item_id,
            barcode: it.barcode,
            book_id: it.book_id,
            title: it.book_title,
            book_title: it.book_title,
            author: it.book_author,
            book_author: it.book_author,
            isbn: it.isbn,
            category: it.category,
            publisher: it.publisher,
            publish_year: it.publish_year,
            call_number: it.call_number,
            cover_url: it.cover_url,
            description: it.description,
            status: 'AVAILABLE',
            condition: 'GOOD',
          };
        });
        localStorage.setItem('lib_custom_item_barcodes', JSON.stringify(localMap));
      } catch {
        // ignore
      }

      setBooks((prevBooks) =>
        prevBooks.map((b) => {
          const updatedItems = (b.items || []).map((it) => {
            const match = itemsToUpdate.find((m) => m.item_id === it.id);
            return match ? { ...it, barcode: match.barcode } : it;
          });
          return { ...b, items: updatedItems };
        })
      );

      try {
        localStorage.setItem('lib_barcode_config', JSON.stringify(barcodeConfig));
      } catch {
        // ignore
      }

      setBatchFeedback({
        type: 'success',
        message: `Berhasil menomori ulang ${itemsToUpdate.length} eksemplar buku fisik secara berurutan!`,
      });

      setTimeout(() => {
        setOpenBatchBarcodeModal(false);
        setBatchFeedback(null);
        loadBooks();
      }, 1500);
    } catch (err) {
      setBatchFeedback({
        type: 'error',
        message: err.message || 'Gagal menerapkan penomoran barcode.',
      });
    } finally {
      setIsApplyingBatch(false);
    }
  };

  // Handler: Edit barcode tunggal per eksemplar
  const handleSaveSingleBarcode = async (itemId) => {
    if (!editBarcodeValue.trim()) {
      addToast('Kode barcode tidak boleh kosong.', 'warning');
      return;
    }
    setSavingSingleBarcode(true);
    try {
      const cleanCode = editBarcodeValue.trim();
      await booksApi.updateItemBarcode(itemId, cleanCode);

      if (selectedBook && selectedBook.items) {
        const updatedItems = selectedBook.items.map((it) =>
          it.id === itemId ? { ...it, barcode: cleanCode } : it
        );
        setSelectedBook({ ...selectedBook, items: updatedItems });
      }

      setBooks((prev) =>
        prev.map((b) => {
          if (b.items) {
            return {
              ...b,
              items: b.items.map((it) => (it.id === itemId ? { ...it, barcode: cleanCode } : it)),
            };
          }
          return b;
        })
      );

      try {
        const localMap = JSON.parse(localStorage.getItem('lib_custom_item_barcodes') || '{}');
        localMap[cleanCode] = {
          id: itemId,
          barcode: cleanCode,
          book_id: selectedBook?.id,
          title: selectedBook?.title,
          book_title: selectedBook?.title,
          author: selectedBook?.author,
          book_author: selectedBook?.author,
          isbn: selectedBook?.isbn,
          publisher: selectedBook?.publisher,
          publish_year: selectedBook?.publish_year,
          category: selectedBook?.category,
          call_number: selectedBook?.call_number,
          cover_url: selectedBook?.cover_url,
          description: selectedBook?.description,
          status: 'AVAILABLE',
          condition: 'GOOD',
        };
        localStorage.setItem('lib_custom_item_barcodes', JSON.stringify(localMap));
      } catch {
        // ignore
      }

      setEditingItemId(null);
      setEditBarcodeValue('');
      addToast('Kode barcode eksemplar berhasil diperbarui.', 'success');
    } catch (err) {
      addToast(err.message || 'Gagal menyimpan barcode baru.', 'danger');
    } finally {
      setSavingSingleBarcode(false);
    }
  };

  const handleOpenDetail = async (book) => {
    try {
      const fullBook = await booksApi.getBook(book.id);
      setSelectedBook(fullBook || book);
      setOpenDetailModal(true);
    } catch {
      setSelectedBook(book);
      setOpenDetailModal(true);
    }
  };

  const handleAddCopies = async () => {
    if (!selectedBook) return;
    setAddingCopies(true);
    try {
      await booksApi.addCopies(selectedBook.id, copiesToAdd);
      const updated = await booksApi.getBook(selectedBook.id);
      setSelectedBook(updated);
      loadBooks();
      addToast(`Berhasil menambahkan ${copiesToAdd} eksemplar fisik barcode!`, 'success');
    } catch (err) {
      addToast(err.message || 'Gagal menambahkan eksemplar.', 'danger');
    } finally {
      setAddingCopies(false);
    }
  };

  // Handle upload cover image from local computer/device
  const handleCoverUpload = (e, isEdit = false) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 3 * 1024 * 1024) {
      addToast('Ukuran file foto cover maksimal 3 MB.', 'warning');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result;
      if (isEdit) {
        setEditFormData((prev) => ({ ...prev, cover_url: dataUrl }));
      } else {
        setFormData((prev) => ({ ...prev, cover_url: dataUrl }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCreateBook = async (e) => {
    e.preventDefault();
    try {
      const fullPublisher = formData.city
        ? `${formData.city} : ${formData.publisher}`
        : formData.publisher;
      const baseCallNumber = generateCallNumber(formData.ddc, formData.author, formData.title);
      const callNumber = formData.shelf_location
        ? `${baseCallNumber} [${formData.shelf_location}]`
        : baseCallNumber;

      await booksApi.createBook({
        title: formData.title,
        author: formData.author,
        isbn: formData.isbn,
        publisher: fullPublisher,
        publish_year: parseInt(formData.publish_year, 10) || new Date().getFullYear(),
        category: formData.category,
        call_number: callNumber,
        description: formData.description,
        cover_url: formData.cover_url || FALLBACK_COVER,
        total_copies: parseInt(formData.total_copies, 10) || 1,
      });

      setOpenAddModal(false);
      setFormData({
        title: '',
        author: '',
        isbn: '',
        publisher: '',
        city: 'Jakarta',
        publish_year: 2024,
        category: 'Karya Umum & Komputer',
        ddc: '004',
        shelf_location: 'Rak A-01',
        description: '',
        cover_url: '',
        total_copies: 2,
        customPrefix: 'PERPUS-',
        useCustomBarcode: false,
      });
      loadBooks();
      addToast('Buku dan eksemplar barcode berhasil didaftarkan ke katalog!', 'success');
    } catch (err) {
      addToast(err.message || 'Gagal menambahkan buku.', 'danger');
    }
  };

  const handleOpenEdit = (b) => {
    let publisher = b.publisher || '';
    let city = '';
    if (publisher.includes(' : ')) {
      const parts = publisher.split(' : ');
      city = parts[0]?.trim() || '';
      publisher = parts.slice(1).join(' : ')?.trim() || '';
    }

    let ddc = '000';
    let shelf = 'Rak A-01';
    if (b.call_number) {
      const ddcMatch = b.call_number.match(/^([0-9]{3}(\.[0-9]+)?)/);
      if (ddcMatch) ddc = ddcMatch[1];
      const shelfMatch = b.call_number.match(/\[(.*?)\]/);
      if (shelfMatch) {
        shelf = shelfMatch[1];
      } else if (b.call_number.toLowerCase().includes('rak')) {
        shelf = b.call_number;
      }
    }

    setEditFormData({
      id: b.id,
      title: b.title || '',
      author: b.author || '',
      isbn: b.isbn || '',
      publisher,
      city,
      publish_year: b.publish_year || 2024,
      category: b.category || 'Umum',
      ddc,
      shelf_location: shelf,
      description: b.description || '',
      cover_url: b.cover_url || '',
    });
    setOpenEditModal(true);
  };

  const handleUpdateBook = async (e) => {
    e.preventDefault();
    try {
      const fullPublisher = editFormData.city
        ? `${editFormData.city} : ${editFormData.publisher}`
        : editFormData.publisher;
      const baseCallNumber = generateCallNumber(
        editFormData.ddc,
        editFormData.author,
        editFormData.title
      );
      const callNumber = editFormData.shelf_location
        ? `${baseCallNumber} [${editFormData.shelf_location}]`
        : baseCallNumber;

      await booksApi.updateBook(editFormData.id, {
        title: editFormData.title,
        author: editFormData.author,
        isbn: editFormData.isbn,
        publisher: fullPublisher,
        publish_year: parseInt(editFormData.publish_year, 10) || new Date().getFullYear(),
        category: editFormData.category,
        call_number: callNumber,
        description: editFormData.description,
        cover_url: editFormData.cover_url,
      });

      setOpenEditModal(false);
      loadBooks();
      addToast('Perubahan data buku dan foto cover berhasil disimpan!', 'success');
    } catch (err) {
      addToast(err.message || 'Gagal memperbarui data buku.', 'danger');
    }
  };

  const confirmDeleteBook = async () => {
    if (!deleteTarget) return;
    setDeletingBook(true);
    try {
      await booksApi.deleteBook(deleteTarget.id);
      setDeleteTarget(null);
      loadBooks();
      addToast(`Buku "${deleteTarget.title}" berhasil dihapus dari katalog.`, 'success');
    } catch (err) {
      addToast(err.message || 'Gagal menghapus buku.', 'danger');
    } finally {
      setDeletingBook(false);
    }
  };

  // Filter by status if selected
  const filteredBooks = books.filter((b) => {
    if (statusFilter === 'ALL') return true;
    const avail = b.available_copies ?? b.total_copies ?? 1;
    if (statusFilter === 'AVAILABLE') return avail > 0;
    if (statusFilter === 'BORROWED') return avail < (b.total_copies ?? 1);
    if (statusFilter === 'EMPTY') return avail === 0;
    return true;
  });

  // Calculate stats
  const totalTitles = books.length;
  const totalCopies = books.reduce((acc, b) => acc + (b.total_copies || 1), 0);
  const totalAvailable = books.reduce(
    (acc, b) => acc + (b.available_copies !== undefined ? b.available_copies : b.total_copies || 1),
    0
  );
  const totalInLoans = Math.max(0, totalCopies - totalAvailable);

  return (
    <div className="page space-y-6">
      <ToastContainer toasts={toasts} onRemove={removeToast} />

      {/* 1. Page Header */}
      <PageHeader
        badge="Katalog Perpustakaan"
        category="perpus"
        title="Daftar Koleksi Buku"
        keyword="Koleksi Buku"
        subtitle="Perpustakaan SMPN 1 Prambon • Kelola katalog buku, entri manual, dan import data eksemplar."
        actions={
          <>
            <Button
              href="/books/import"
              variant="secondary"
              size="sm"
              startIcon={<UploadSimple size={16} weight="duotone" aria-hidden="true" />}
            >
              Import Excel
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => setOpenAddModal(true)}
              startIcon={<Plus size={16} weight="duotone" aria-hidden="true" />}
            >
              Tambah Buku Manual
            </Button>
          </>
        }
      />

      {/* 2. Top 3 Summary Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Total Koleksi Judul"
          value={totalTitles}
          category="akademik"
          loading={loading}
          icon={<Books size={24} weight="duotone" aria-hidden="true" />}
          hint="Judul terdaftar di katalog sistem"
        />

        <StatCard
          label="Buku Tersedia di Rak"
          value={totalAvailable}
          category="perpus"
          loading={loading}
          icon={<CheckCircle size={24} weight="duotone" aria-hidden="true" />}
          hint="Eksemplar siap dipinjam siswa"
        />

        <StatCard
          label="Dalam Peminjaman"
          value={totalInLoans}
          category="data"
          loading={loading}
          icon={<CalendarBlank size={24} weight="duotone" aria-hidden="true" />}
          hint="Buku beredar pada anggota siswa"
        />
      </div>

      {/* 3. Dedicated Barcode Utilities */}
      <Panel>
        <Tile
          category="barcode"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="tile__icon" aria-hidden="true">
              <BarcodeIcon size={20} weight="duotone" />
            </span>
            <div className="min-w-0">
              <h2 className="list-title m-0">Manajemen &amp; Cetak Barcode Koleksi</h2>
              <p className="card-subtitle m-0">
                Konfigurasi penomoran barcode fisik dan pencetakan stiker barcode buku.
              </p>
            </div>
          </div>

          <div className="actions shrink-0">
            <Button
              variant="tone"
              category="akademik"
              size="sm"
              onClick={() => {
                setBatchFeedback(null);
                setOpenBatchBarcodeModal(true);
              }}
              title="Atur format barcode kustom dan generate penomoran berurutan"
              startIcon={<GearSix size={16} weight="duotone" aria-hidden="true" />}
            >
              Atur Format Barcode
            </Button>
            <Button
              href="/books/print-labels"
              variant="secondary"
              size="sm"
              startIcon={<Printer size={16} weight="duotone" aria-hidden="true" />}
            >
              Cetak Label Barcode
            </Button>
          </div>
        </Tile>
      </Panel>

      {/* 4. Filter and Search Bar */}
      <Panel>
        <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
          <form onSubmit={handleSearchSubmit} className="flex-1 flex items-center gap-2 min-w-0">
            <div className="relative flex-1 min-w-0">
              <label htmlFor="books-search-input" className="sr-only">
                Cari judul buku, pengarang, ISBN, atau nomor rak
              </label>
              <MagnifyingGlass
                size={16}
                weight="duotone"
                className="text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="books-search-input"
                type="text"
                placeholder="Cari judul buku, pengarang, ISBN, atau nomor rak..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="input pl-9"
              />
            </div>
            <Button type="submit" variant="primary" size="md">
              Cari
            </Button>
          </form>

          <div className="toolbar">
            <select
              aria-label="Filter kategori buku"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="select"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat === 'ALL' ? 'Semua Kategori' : cat}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter status ketersediaan"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="select"
            >
              <option value="ALL">Semua Status</option>
              <option value="AVAILABLE">Tersedia</option>
              <option value="BORROWED">Dalam Peminjaman</option>
              <option value="EMPTY">Stok Habis</option>
            </select>
          </div>
        </div>
      </Panel>

      {/* 5. Main Data Table */}
      <Panel
        title="Katalog Koleksi Buku"
        subtitle={`Menampilkan ${filteredBooks.length} dari ${books.length} judul terdaftar`}
        icon={<Books size={20} weight="duotone" aria-hidden="true" />}
      >
        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-3">
            <span className="spinner text-[var(--primary)]" aria-hidden="true" />
            <span className="list-meta">Memuat katalog koleksi buku...</span>
          </div>
        ) : filteredBooks.length === 0 ? (
          <div className="empty space-y-3">
            <Books
              size={36}
              weight="duotone"
              className="mx-auto text-[var(--primary)]"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <p className="list-title m-0">Tidak ada koleksi buku ditemukan</p>
              <p className="card-subtitle m-0">
                Coba sesuaikan kata kunci pencarian atau filter kategori Anda.
              </p>
            </div>
            <div className="pt-1">
              <Button
                variant="primary"
                size="sm"
                onClick={() => setOpenAddModal(true)}
                startIcon={<Plus size={16} weight="duotone" aria-hidden="true" />}
              >
                Tambah Buku Manual
              </Button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>Buku &amp; Detail</th>
                  <th>Kategori</th>
                  <th>Lokasi Rak</th>
                  <th className="text-center">Eksemplar</th>
                  <th className="text-center">Status</th>
                  <th className="text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filteredBooks.map((b) => {
                  const avail = b.available_copies ?? b.total_copies ?? 1;
                  const total = b.total_copies ?? 1;
                  const isPartiallyBorrowed = avail < total && avail > 0;

                  return (
                    <tr key={b.id}>
                      {/* Book & Detail */}
                      <td>
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-14 rounded-[var(--radius-sm)] bg-[var(--bg)] overflow-hidden shrink-0 border border-[var(--border)]">
                            <img
                              src={b.cover_url || FALLBACK_COVER}
                              alt={b.title}
                              className="w-full h-full object-cover"
                              onError={(e) => {
                                e.target.src = FALLBACK_COVER;
                              }}
                            />
                          </div>
                          <div className="min-w-0">
                            <Link
                              href={`/books/${b.id || 'BK-2024-089'}`}
                              className="list-title hover:text-[var(--primary)] transition-colors line-clamp-1 no-underline"
                            >
                              {b.title}
                            </Link>
                            <p className="list-meta line-clamp-1 m-0">
                              {b.author} &bull; {b.publisher || 'Penerbit'} ({b.publish_year || 2024})
                            </p>
                            <p className="hint m-0">ISBN: {b.isbn || '978-602-0000-0'}</p>
                          </div>
                        </div>
                      </td>

                      {/* Category */}
                      <td className="whitespace-nowrap">
                        <Badge tone="primary">{b.category || 'Umum'}</Badge>
                      </td>

                      {/* Shelf / Location */}
                      <td className="whitespace-nowrap">
                        <div className="flex items-center gap-1.5 list-title">
                          <MapPin
                            size={16}
                            weight="duotone"
                            className="text-[var(--primary)] shrink-0"
                            aria-hidden="true"
                          />
                          <span>{b.call_number || 'Rak A-01'}</span>
                        </div>
                      </td>

                      {/* Copies & Stock */}
                      <td className="text-center whitespace-nowrap">
                        <div className="inline-flex flex-col items-center">
                          <span className="list-title">
                            {avail} / {total}
                          </span>
                          <span className="hint m-0">tersedia</span>
                        </div>
                      </td>

                      {/* Status */}
                      <td className="text-center whitespace-nowrap">
                        {avail === 0 ? (
                          <Badge tone="warning">Dipinjam Penuh</Badge>
                        ) : isPartiallyBorrowed ? (
                          <Badge tone="info">Sebagian Dipinjam</Badge>
                        ) : (
                          <Badge tone="success">Tersedia</Badge>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="btn-icon"
                            onClick={() => handleOpenDetail(b)}
                            title="Lihat Detail & Barcode"
                            aria-label={`Lihat detail dan barcode ${b.title}`}
                          >
                            <Eye size={16} weight="duotone" aria-hidden="true" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="btn-icon"
                            onClick={() => handleOpenEdit(b)}
                            title="Edit Informasi & Foto Buku"
                            aria-label={`Edit ${b.title}`}
                          >
                            <PencilSimple size={16} weight="duotone" aria-hidden="true" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="btn-icon text-[var(--danger)]"
                            onClick={() => setDeleteTarget({ id: b.id, title: b.title })}
                            title="Hapus Buku"
                            aria-label={`Hapus ${b.title}`}
                          >
                            <Trash size={16} weight="duotone" aria-hidden="true" />
                          </Button>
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

      {/* Modal Detail & Barcode */}
      <Modal
        open={openDetailModal}
        onClose={() => setOpenDetailModal(false)}
        size="lg"
        title="Detail Koleksi & Eksemplar Barcode"
        footerActions={
          <Button variant="secondary" size="sm" onClick={() => setOpenDetailModal(false)}>
            Tutup
          </Button>
        }
      >
        {selectedBook && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="kv-panel">
              <div className="h-52 rounded-[var(--radius-sm)] bg-[var(--surface)] overflow-hidden border border-[var(--border)]">
                <img
                  src={selectedBook.cover_url || FALLBACK_COVER}
                  alt={selectedBook.title}
                  className="w-full h-full object-cover"
                />
              </div>
              <div>
                <h4 className="list-title m-0">{selectedBook.title}</h4>
                <p className="list-meta m-0">{selectedBook.author}</p>
              </div>
              <div className="space-y-1.5 pt-2 border-t border-[var(--border)] text-xs">
                <div className="kv-row">
                  <span className="list-meta">ISBN</span>
                  <span className="list-title">{selectedBook.isbn || '-'}</span>
                </div>
                <div className="kv-row">
                  <span className="list-meta">Penerbit</span>
                  <span className="list-title text-right">
                    {selectedBook.publisher || '-'} ({selectedBook.publish_year || '-'})
                  </span>
                </div>
                <div className="kv-row">
                  <span className="list-meta">Kategori</span>
                  <Badge tone="primary">{selectedBook.category || 'Umum'}</Badge>
                </div>
                <div className="kv-row">
                  <span className="list-meta">Lokasi Rak</span>
                  <span className="list-title">{selectedBook.call_number || '-'}</span>
                </div>
              </div>
            </div>

            <div className="md:col-span-2 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="list-title m-0">
                  Eksemplar Fisik ({selectedBook.items?.length || selectedBook.total_copies || 0} Unit)
                </h4>
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Jumlah eksemplar baru"
                    value={copiesToAdd}
                    onChange={(e) => setCopiesToAdd(parseInt(e.target.value, 10))}
                    className="select w-auto"
                  >
                    <option value={1}>+1 Eksemplar</option>
                    <option value={2}>+2 Eksemplar</option>
                    <option value={5}>+5 Eksemplar</option>
                  </select>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={handleAddCopies}
                    loading={addingCopies}
                  >
                    {addingCopies ? 'Menambah...' : 'Tambah Eksemplar'}
                  </Button>
                </div>
              </div>

              <div className="max-h-72 overflow-y-auto space-y-3 pr-1">
                {selectedBook.items && selectedBook.items.length > 0 ? (
                  selectedBook.items.map((it) => {
                    const isEditing = editingItemId === it.id;
                    return (
                      <Tile
                        key={it.id}
                        category={it.status === 'AVAILABLE' ? 'perpus' : 'data'}
                        className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex-1 min-w-0">
                          {isEditing ? (
                            <div className="space-y-2">
                              <label className="label block">
                                Edit Kode Barcode Eksemplar #{it.copy_number}
                              </label>
                              <div className="flex flex-wrap items-center gap-2">
                                <input
                                  type="text"
                                  value={editBarcodeValue}
                                  onChange={(e) => setEditBarcodeValue(e.target.value)}
                                  className="input max-w-[200px]"
                                  autoFocus
                                />
                                <Button
                                  variant="primary"
                                  size="sm"
                                  onClick={() => handleSaveSingleBarcode(it.id)}
                                  loading={savingSingleBarcode}
                                  startIcon={<Check size={14} weight="duotone" aria-hidden="true" />}
                                >
                                  Simpan
                                </Button>
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  className="btn-icon"
                                  onClick={() => {
                                    setEditingItemId(null);
                                    setEditBarcodeValue('');
                                  }}
                                  aria-label="Batal edit barcode"
                                >
                                  <X size={14} weight="duotone" aria-hidden="true" />
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <Badge tone="primary">{it.barcode}</Badge>
                                <Button
                                  variant="tone"
                                  category="data"
                                  size="sm"
                                  onClick={() => {
                                    setEditingItemId(it.id);
                                    setEditBarcodeValue(it.barcode);
                                  }}
                                  startIcon={
                                    <PencilSimple size={14} weight="duotone" aria-hidden="true" />
                                  }
                                >
                                  Edit
                                </Button>
                              </div>
                              <div className="hint flex flex-wrap items-center gap-1.5">
                                <span>
                                  Eksemplar #{it.copy_number} &bull; Kondisi: {it.condition || 'Baik'}
                                </span>
                                <Badge tone={it.status === 'AVAILABLE' ? 'success' : 'info'}>
                                  {it.status === 'AVAILABLE' ? 'Tersedia di Rak' : 'Dipinjam'}
                                </Badge>
                              </div>
                            </div>
                          )}
                        </div>
                        <div className="bg-[var(--surface)] p-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] self-start sm:self-auto shrink-0">
                          <Barcode value={it.barcode} width={150} height={36} showText={false} />
                        </div>
                      </Tile>
                    );
                  })
                ) : (
                  <p className="list-meta py-4 text-center m-0">
                    Belum ada eksemplar fisik terdaftar.
                  </p>
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal Tambah Buku Baru */}
      <Modal
        open={openAddModal}
        onClose={() => setOpenAddModal(false)}
        size="lg"
        title="Tambah Koleksi Buku Baru"
        subtitle="Formulir pendaftaran judul dan eksemplar buku baru (sinkron dengan kolom standar impor Excel)."
      >
        <form onSubmit={handleCreateBook} className="space-y-5">
          {/* Foto / Cover Buku Upload & Preview Section */}
          <Tile category="akademik" className="flex flex-col sm:flex-row gap-4 items-center p-4">
            <div className="w-20 h-28 rounded-[var(--radius-sm)] bg-[var(--surface)] border border-dashed border-[var(--border-strong)] flex items-center justify-center overflow-hidden shrink-0">
              {formData.cover_url ? (
                <img
                  src={formData.cover_url}
                  alt="Cover Buku"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="text-center p-2 text-[var(--text-muted)]">
                  <ImageIcon size={22} weight="duotone" className="mx-auto mb-1" aria-hidden="true" />
                  <span className="hint block m-0">Foto Sampul</span>
                </div>
              )}
            </div>

            <div className="flex-1 space-y-2 w-full">
              <label className="label block">Foto Sampul / Cover Buku</label>
              <div className="flex flex-wrap items-center gap-2">
                <label className="btn btn-primary btn-sm cursor-pointer">
                  <UploadSimple size={14} weight="duotone" aria-hidden="true" />
                  <span>Pilih Foto dari Komputer / HP</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleCoverUpload(e, false)}
                    className="hidden"
                  />
                </label>
                {formData.cover_url && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-[var(--danger)]"
                    onClick={() => setFormData({ ...formData, cover_url: '' })}
                  >
                    Hapus Foto
                  </Button>
                )}
              </div>
              <input
                type="url"
                placeholder="Atau tempel URL gambar sampul di sini (opsional)..."
                value={formData.cover_url}
                onChange={(e) => setFormData({ ...formData, cover_url: e.target.value })}
                className="input"
              />
            </div>
          </Tile>

          <div className="form">
            <div className="field">
              <label className="label required">Judul Buku</label>
              <input
                type="text"
                required
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                placeholder="Contoh: Bumi Manusia"
                className="input"
              />
            </div>

            <div className="field">
              <label className="label required">Pengarang / Penulis</label>
              <input
                type="text"
                required
                value={formData.author}
                onChange={(e) => setFormData({ ...formData, author: e.target.value })}
                placeholder="Nama Penulis"
                className="input"
              />
            </div>

            <div className="field">
              <label className="label required">Penerbit</label>
              <input
                type="text"
                required
                value={formData.publisher}
                onChange={(e) => setFormData({ ...formData, publisher: e.target.value })}
                placeholder="Contoh: Gramedia / Lentera Dipantara"
                className="input"
              />
            </div>

            <div className="field">
              <label className="label required">Kota Terbit</label>
              <input
                type="text"
                required
                value={formData.city}
                onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                placeholder="Contoh: Jakarta / Surabaya"
                className="input"
              />
            </div>

            <div className="field">
              <label className="label required">Tahun Terbit</label>
              <input
                type="number"
                required
                value={formData.publish_year}
                onChange={(e) => setFormData({ ...formData, publish_year: e.target.value })}
                className="input"
              />
            </div>

            <div className="field">
              <label className="label required">ISBN</label>
              <input
                type="text"
                required
                value={formData.isbn}
                onChange={(e) => setFormData({ ...formData, isbn: e.target.value })}
                placeholder="978-602-xxxx-xx"
                className="input"
              />
            </div>

            <div className="field">
              <label className="label required">Klasifikasi DDC</label>
              <input
                type="text"
                required
                value={formData.ddc}
                onChange={(e) => {
                  const newDDC = e.target.value;
                  const autoCat = getCategoryFromDDC(newDDC);
                  setFormData({ ...formData, ddc: newDDC, category: autoCat });
                }}
                placeholder="Contoh: 813 / 510 / 004"
                className="input"
              />
              <span className="hint">
                Otomatis memetakan kategori perpustakaan dan nomor panggil buku.
              </span>
            </div>

            <div className="field">
              <label className="label required">Nomor Rak / Lokasi Rak</label>
              <input
                type="text"
                required
                value={formData.shelf_location}
                onChange={(e) => setFormData({ ...formData, shelf_location: e.target.value })}
                placeholder="Contoh: Rak Sastra 01, Rak A-02"
                className="input"
              />
              <span className="hint">
                Posisi rak fisik agar siswa mudah menemukan buku di ruangan.
              </span>
            </div>

            <div className="field">
              <label className="label">Kategori Buku</label>
              <select
                value={formData.category}
                onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                className="select"
              >
                {CATEGORIES.filter((c) => c !== 'ALL').map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label className="label required">Jumlah Eksemplar Fisik Awal</label>
              <input
                type="number"
                min="1"
                max="100"
                required
                value={formData.total_copies}
                onChange={(e) => setFormData({ ...formData, total_copies: e.target.value })}
                className="input"
              />
              <span className="hint">
                Sistem otomatis mencetak barcode / QR Code unik untuk setiap eksemplar.
              </span>
            </div>

            <div className="field field-full">
              <label className="label">Deskripsi / Sinopsis (Opsional)</label>
              <textarea
                rows={3}
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="Tuliskan ringkasan singkat atau sinopsis buku..."
                className="textarea"
              />
            </div>
          </div>

          <div className="actions justify-end pt-3 border-t border-[var(--border)]">
            <Button variant="secondary" onClick={() => setOpenAddModal(false)}>
              Batal
            </Button>
            <Button type="submit" variant="primary">
              Simpan &amp; Generate Barcode
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Edit Informasi & Foto Buku */}
      <Modal
        open={openEditModal}
        onClose={() => setOpenEditModal(false)}
        size="lg"
        title="Edit Informasi & Foto Buku"
        subtitle="Perbarui judul, pengarang, nomor rak, nomor DDC, sinopsis, atau ganti foto sampul buku."
      >
        <form onSubmit={handleUpdateBook} className="space-y-5">
          <Tile category="peringatan" className="flex flex-col sm:flex-row gap-4 items-center p-4">
            <div className="w-20 h-28 rounded-[var(--radius-sm)] bg-[var(--surface)] border border-dashed border-[var(--border-strong)] flex items-center justify-center overflow-hidden shrink-0">
              {editFormData.cover_url ? (
                <img
                  src={editFormData.cover_url}
                  alt="Cover Buku"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="text-center p-2 text-[var(--text-muted)]">
                  <ImageIcon size={22} weight="duotone" className="mx-auto mb-1" aria-hidden="true" />
                  <span className="hint block m-0">Foto Sampul</span>
                </div>
              )}
            </div>

            <div className="flex-1 space-y-2 w-full">
              <label className="label block">Ganti Foto Sampul / Cover Buku</label>
              <div className="flex flex-wrap items-center gap-2">
                <label className="btn btn-secondary btn-sm cursor-pointer">
                  <UploadSimple size={14} weight="duotone" aria-hidden="true" />
                  <span>Pilih Foto Baru dari Komputer / HP</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleCoverUpload(e, true)}
                    className="hidden"
                  />
                </label>
                {editFormData.cover_url && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-[var(--danger)]"
                    onClick={() => setEditFormData({ ...editFormData, cover_url: '' })}
                  >
                    Hapus Foto
                  </Button>
                )}
              </div>
              <input
                type="url"
                placeholder="Atau tempel URL gambar sampul di sini (opsional)..."
                value={editFormData.cover_url}
                onChange={(e) => setEditFormData({ ...editFormData, cover_url: e.target.value })}
                className="input"
              />
            </div>
          </Tile>

          <div className="form">
            <div className="field">
              <label className="label required">Judul Buku</label>
              <input
                type="text"
                required
                value={editFormData.title}
                onChange={(e) => setEditFormData({ ...editFormData, title: e.target.value })}
                className="input"
              />
            </div>

            <div className="field">
              <label className="label required">Pengarang / Penulis</label>
              <input
                type="text"
                required
                value={editFormData.author}
                onChange={(e) => setEditFormData({ ...editFormData, author: e.target.value })}
                className="input"
              />
            </div>

            <div className="field">
              <label className="label required">Penerbit</label>
              <input
                type="text"
                required
                value={editFormData.publisher}
                onChange={(e) => setEditFormData({ ...editFormData, publisher: e.target.value })}
                className="input"
              />
            </div>

            <div className="field">
              <label className="label">Kota Terbit</label>
              <input
                type="text"
                value={editFormData.city}
                onChange={(e) => setEditFormData({ ...editFormData, city: e.target.value })}
                placeholder="Contoh: Jakarta"
                className="input"
              />
            </div>

            <div className="field">
              <label className="label">Tahun Terbit</label>
              <input
                type="number"
                value={editFormData.publish_year}
                onChange={(e) =>
                  setEditFormData({ ...editFormData, publish_year: e.target.value })
                }
                className="input"
              />
            </div>

            <div className="field">
              <label className="label">ISBN</label>
              <input
                type="text"
                value={editFormData.isbn}
                onChange={(e) => setEditFormData({ ...editFormData, isbn: e.target.value })}
                className="input"
              />
            </div>

            <div className="field">
              <label className="label">Klasifikasi DDC</label>
              <input
                type="text"
                value={editFormData.ddc}
                onChange={(e) => {
                  const newDDC = e.target.value;
                  const autoCat = getCategoryFromDDC(newDDC);
                  setEditFormData({ ...editFormData, ddc: newDDC, category: autoCat });
                }}
                className="input"
              />
            </div>

            <div className="field">
              <label className="label">Nomor Rak / Lokasi Rak</label>
              <input
                type="text"
                value={editFormData.shelf_location}
                onChange={(e) =>
                  setEditFormData({ ...editFormData, shelf_location: e.target.value })
                }
                className="input"
              />
            </div>

            <div className="field field-full">
              <label className="label">Kategori Buku</label>
              <select
                value={editFormData.category}
                onChange={(e) => setEditFormData({ ...editFormData, category: e.target.value })}
                className="select"
              >
                {CATEGORIES.filter((c) => c !== 'ALL').map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="field field-full">
              <label className="label">Deskripsi / Sinopsis</label>
              <textarea
                rows={3}
                value={editFormData.description}
                onChange={(e) => setEditFormData({ ...editFormData, description: e.target.value })}
                placeholder="Tuliskan ringkasan singkat atau sinopsis buku..."
                className="textarea"
              />
            </div>
          </div>

          <div className="actions justify-end pt-3 border-t border-[var(--border)]">
            <Button variant="secondary" onClick={() => setOpenEditModal(false)}>
              Batal
            </Button>
            <Button type="submit" variant="primary">
              Simpan Perubahan
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Generator Barcode Kustom & Penomoran Berurutan Massal */}
      <Modal
        open={openBatchBarcodeModal}
        onClose={() => setOpenBatchBarcodeModal(false)}
        size="xl"
        title="Generator Barcode Kustom & Penomoran Berurutan"
        subtitle="Terapkan format barcode kustom ke seluruh koleksi buku secara berurutan tanpa input manual satu per satu."
        footerActions={
          <>
            <Button variant="secondary" onClick={() => setOpenBatchBarcodeModal(false)}>
              Batal
            </Button>
            <Button
              variant="primary"
              onClick={handleApplyBatchBarcodes}
              loading={isApplyingBatch}
              startIcon={<Lightning size={16} weight="duotone" aria-hidden="true" />}
            >
              {isApplyingBatch ? 'Menerapkan Penomoran...' : 'Terapkan Penomoran ke Seluruh Buku'}
            </Button>
          </>
        }
      >
        <div className="space-y-5">
          {batchFeedback && (
            <div
              className={`alert ${
                batchFeedback.type === 'success' ? 'alert-success' : 'alert-danger'
              }`}
              role="alert"
            >
              {batchFeedback.type === 'success' ? (
                <CheckCircle size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
              ) : (
                <WarningCircle size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
              )}
              <span>{batchFeedback.message}</span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column: Config Controls (5 cols) */}
            <div className="lg:col-span-5 kv-panel space-y-4">
              <h4 className="section-heading">Pengaturan Format Barcode</h4>

              <div className="field">
                <label className="label">Awalan (Prefix) Barcode</label>
                <input
                  type="text"
                  value={barcodeConfig.prefix}
                  onChange={(e) =>
                    setBarcodeConfig({ ...barcodeConfig, prefix: e.target.value.toUpperCase() })
                  }
                  placeholder="Contoh: PERPUS-, SMKN1-, LIB-BK-"
                  className="input uppercase"
                />
                <span className="hint">
                  Bisa disesuaikan dengan kode sekolah atau perpustakaan Anda.
                </span>
              </div>

              <label className="check">
                <input
                  type="checkbox"
                  id="includeYearCheck"
                  checked={barcodeConfig.includeYear}
                  onChange={(e) =>
                    setBarcodeConfig({ ...barcodeConfig, includeYear: e.target.checked })
                  }
                />
                <span>Sertakan Tahun Berjalan ({new Date().getFullYear()}-)</span>
              </label>

              <div className="grid grid-cols-2 gap-3">
                <div className="field">
                  <label className="label">Nomor Mulai</label>
                  <input
                    type="number"
                    min="1"
                    value={barcodeConfig.startNumber}
                    onChange={(e) =>
                      setBarcodeConfig({
                        ...barcodeConfig,
                        startNumber: Math.max(1, parseInt(e.target.value, 10) || 1),
                      })
                    }
                    className="input"
                  />
                </div>

                <div className="field">
                  <label className="label">Digit Penomoran</label>
                  <select
                    value={barcodeConfig.padLength}
                    onChange={(e) =>
                      setBarcodeConfig({
                        ...barcodeConfig,
                        padLength: parseInt(e.target.value, 10),
                      })
                    }
                    className="select"
                  >
                    <option value={3}>3 Digit (001)</option>
                    <option value={4}>4 Digit (0001)</option>
                    <option value={5}>5 Digit (00001)</option>
                    <option value={6}>6 Digit (000001)</option>
                  </select>
                </div>
              </div>

              <div className="field">
                <label className="label">Gaya Penomoran Eksemplar</label>
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => setBarcodeConfig({ ...barcodeConfig, copyStyle: 'SUFFIX' })}
                    className={`choice-card ${
                      barcodeConfig.copyStyle === 'SUFFIX' ? 'is-active' : ''
                    }`.trim()}
                  >
                    <span className="list-title">Per Judul + Suffix Eksemplar (-C01)</span>
                    <span className="hint">
                      {barcodeConfig.prefix}
                      {barcodeConfig.includeYear ? `${new Date().getFullYear()}-` : ''}0001-C01,
                      ...-C02
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setBarcodeConfig({ ...barcodeConfig, copyStyle: 'CONTINUOUS' })}
                    className={`choice-card ${
                      barcodeConfig.copyStyle === 'CONTINUOUS' ? 'is-active' : ''
                    }`.trim()}
                  >
                    <span className="list-title">Nomor Seri Fisik Berkelanjutan</span>
                    <span className="hint">
                      {barcodeConfig.prefix}
                      {barcodeConfig.includeYear ? `${new Date().getFullYear()}-` : ''}00001,
                      ...00002
                    </span>
                  </button>
                </div>
              </div>

              <Tile category="akademik" className="p-3 flex items-start gap-2.5">
                <Lightbulb
                  size={18}
                  weight="duotone"
                  className="text-[var(--primary)] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <p className="card-subtitle m-0">
                  <strong>Otomatis &amp; Rapi:</strong> Seluruh buku fisik di perpustakaan akan
                  diurutkan dan diberikan stiker barcode baru secara sistematis. Scanner di Layanan
                  Mandiri akan langsung membaca kode baru ini.
                </p>
              </Tile>
            </div>

            {/* Right Column: Interactive Live Preview Table (7 cols) */}
            <div className="lg:col-span-7 space-y-3">
              {(() => {
                const { previewList, totalCount } = computeSequentialBarcodes(books, barcodeConfig);
                return (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="section-heading">
                        Pratinjau Hasil Penomoran ({totalCount} Eksemplar)
                      </h4>
                      <Badge tone="primary">{books.length} Judul Buku Terpilih</Badge>
                    </div>

                    <div className="border border-[var(--border)] rounded-[var(--radius-card)] overflow-hidden bg-[var(--surface)]">
                      <div className="max-h-96 overflow-y-auto">
                        <table className="table">
                          <thead>
                            <tr>
                              <th>Buku &amp; Eksemplar</th>
                              <th>Barcode Lama</th>
                              <th>Barcode Baru (Otomatis)</th>
                            </tr>
                          </thead>
                          <tbody>
                            {previewList.map((b) =>
                              b.items.map((item) => (
                                <tr key={`${b.bookId}-${item.copy_number}`}>
                                  <td>
                                    <span
                                      className="list-title block truncate max-w-[200px]"
                                      title={b.title}
                                    >
                                      {b.title}
                                    </span>
                                    <span className="hint">
                                      Eksemplar #{item.copy_number}{' '}
                                      {b.callNumber ? `• ${b.callNumber}` : ''}
                                    </span>
                                  </td>
                                  <td className="list-meta line-through">
                                    {item.old_barcode || '-'}
                                  </td>
                                  <td>
                                    <Badge tone="primary">{item.new_barcode}</Badge>
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </>
                );
              })()}
            </div>
          </div>
        </div>
      </Modal>

      {/* Confirm Delete Modal */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Hapus Koleksi Buku?"
        message={`Hapus buku "${deleteTarget?.title || ''}" dan seluruh eksemplarnya dari katalog? Data tidak bisa dikembalikan.`}
        confirmText="Hapus Buku"
        cancelText="Batal"
        isDanger
        isLoading={deletingBook}
        onConfirm={confirmDeleteBook}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
