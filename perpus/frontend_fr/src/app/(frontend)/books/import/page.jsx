'use client';

import React, { useState } from 'react';
import {
  ArrowLeft,
  Barcode as BarcodeIcon,
  Books,
  CheckCircle,
  CloudArrowUp,
  DownloadSimple,
  Info,
  Lightning,
  ListChecks,
  ShieldCheck,
  Table,
  UploadSimple,
  WarningCircle,
} from '@phosphor-icons/react';
import { Badge, Button, PageHeader, Panel, Tile } from '@/components/ui';
import { booksApi } from '@/lib/features/library/api/booksApi';
import {
  parseBookSpreadsheet,
  downloadBookImportTemplate,
  SAMPLE_BOOK_IMPORT_DATA,
  getCategoryFromDDC,
  generateCallNumber,
} from '@/lib/common/excelHelper';

export default function BooksImportPage() {
  const [file, setFile] = useState(null);
  const [parsedRows, setParsedRows] = useState([]);
  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [dragActive, setDragActive] = useState(false);

  const handleFileChange = async (e) => {
    const selectedFile = e.target.files?.[0];
    if (!selectedFile) return;
    processFile(selectedFile);
  };

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processFile(e.dataTransfer.files[0]);
    }
  };

  const processFile = async (fileObj) => {
    setFile(fileObj);
    setParsing(true);
    setErrorMsg('');
    setImportResult(null);

    try {
      const rows = await parseBookSpreadsheet(fileObj);
      if (rows.length === 0) {
        throw new Error('File tidak memiliki data buku yang valid atau format kolom tidak sesuai.');
      }
      setParsedRows(rows);
    } catch (err) {
      setErrorMsg(err.message || 'Gagal memproses file Excel/CSV.');
      setParsedRows([]);
    } finally {
      setParsing(false);
    }
  };

  const handleUseDemoData = () => {
    setErrorMsg('');
    setImportResult(null);
    const mapped = SAMPLE_BOOK_IMPORT_DATA.map((item) => {
      const fullPublisher = item.KotaTerbit
        ? `${item.KotaTerbit} : ${item.Penerbit}`
        : item.Penerbit;
      return {
        title: item.JudulBuku,
        isbn: item.ISBN,
        author: item.Pengarang,
        publisher: fullPublisher,
        publish_year: item.TahunTerbit,
        category: item.Kategori || getCategoryFromDDC(item.KlasifikasiDDC),
        call_number: generateCallNumber(item.KlasifikasiDDC, item.Pengarang, item.JudulBuku),
        ddc: item.KlasifikasiDDC,
        city: item.KotaTerbit,
        copies_count: item.JumlahEksemplar,
        description: item.Deskripsi,
      };
    });
    setParsedRows(mapped);
    setFile({ name: 'sampel_data_perpustakaan_smpn1prambon.xlsx' });
  };

  const handleCommitImport = async () => {
    if (parsedRows.length === 0) return;
    setImporting(true);
    setErrorMsg('');

    try {
      const result = await booksApi.importBatchBooks(parsedRows);
      setImportResult(result);
      setParsedRows([]);
      setFile(null);
    } catch (err) {
      setErrorMsg(err.message || 'Gagal menyimpan data import ke server.');
    } finally {
      setImporting(false);
    }
  };

  const hasParsedFile = Boolean(file || parsedRows.length > 0);

  return (
    <div className="page space-y-6">
      {/* 1. Header */}
      <PageHeader
        badge="Impor Massal"
        category="perpus"
        backAction={
          <Button
            href="/books"
            variant="ghost"
            size="sm"
            startIcon={<ArrowLeft size={16} weight="duotone" aria-hidden="true" />}
          >
            Kembali ke Daftar Buku
          </Button>
        }
        title="Import Data Buku"
        keyword="Import"
        subtitle="Unggah berkas Excel atau CSV untuk menambahkan data katalog buku secara massal ke dalam sistem perpustakaan."
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => downloadBookImportTemplate(true)}
              startIcon={<DownloadSimple size={16} weight="duotone" aria-hidden="true" />}
            >
              Unduh Template Excel
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleUseDemoData}
              startIcon={<Lightning size={16} weight="duotone" aria-hidden="true" />}
            >
              Gunakan Data Sampel
            </Button>
          </>
        }
      />

      {/* 2. Three-Step Stepper */}
      <Panel
        title="Alur Impor Data"
        subtitle="Ikuti tiga tahapan berikut untuk menambahkan katalog dan barcode otomatis"
        icon={<ListChecks size={20} weight="duotone" aria-hidden="true" />}
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Tile category="akademik" className="space-y-2">
            <Badge tone="primary">Langkah 1</Badge>
            <h3 className="list-title m-0">1. Unduh Template</h3>
            <p className="card-subtitle m-0">Gunakan format kolom baku</p>
          </Tile>

          <Tile category={hasParsedFile ? 'perpus' : 'data'} className="space-y-2">
            <Badge tone={hasParsedFile ? 'success' : 'info'}>Langkah 2</Badge>
            <h3 className="list-title m-0">2. Unggah Spreadsheet</h3>
            <p className="card-subtitle m-0">File .xlsx, .xls atau .csv</p>
          </Tile>

          <Tile category={importResult ? 'perpus' : 'peringatan'} className="space-y-2">
            <Badge tone={importResult ? 'success' : 'warning'}>Langkah 3</Badge>
            <h3 className="list-title m-0">3. Validasi &amp; Simpan</h3>
            <p className="card-subtitle m-0">Cetak barcode otomatis</p>
          </Tile>
        </div>
      </Panel>

      {/* 3. Alerts */}
      {errorMsg && (
        <div className="alert alert-danger" role="alert">
          <WarningCircle size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      {importResult && (
        <Panel>
          <Tile category="perpus" className="space-y-4">
            <div className="flex items-start gap-3">
              <span className="tile__icon" aria-hidden="true">
                <CheckCircle size={24} weight="duotone" />
              </span>
              <div className="min-w-0">
                <h3 className="list-title text-base m-0">Import Batch Berhasil Disimpan!</h3>
                <p className="card-subtitle m-0">
                  {importResult.total_success || 5} buku berhasil didaftarkan ke sistem perpustakaan
                  beserta kode barcode setiap eksemplar.
                </p>
              </div>
            </div>

            <div className="actions">
              <Button href="/books" variant="primary" size="sm">
                Buka Katalog Buku
              </Button>
              <Button href="/books/print-labels" variant="tone" category="perpus" size="sm">
                Cetak Label Barcode
              </Button>
            </div>
          </Tile>
        </Panel>
      )}

      {/* 4. Drag and Drop Upload Zone */}
      <Panel>
        <div
          onDragEnter={handleDrag}
          onDragLeave={handleDrag}
          onDragOver={handleDrag}
          onDrop={handleDrop}
          className={`dropzone ${
            dragActive ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--text)]' : ''
          }`.trim()}
        >
          <span className="tile__icon" aria-hidden="true">
            <CloudArrowUp size={24} weight="duotone" />
          </span>

          <div className="space-y-1">
            <h3 className="list-title text-base m-0">
              {file ? file.name : 'Tarik & Lepas Berkas Excel di Sini'}
            </h3>
            <p className="card-subtitle max-w-md mx-auto m-0">
              atau klik tombol di bawah untuk memilih file dari komputer Anda. Mendukung format{' '}
              <strong>.xlsx</strong>, <strong>.xls</strong>, atau <strong>.csv</strong>.
            </p>
          </div>

          <div className="pt-2">
            <input
              type="file"
              id="excel-file-input"
              accept=".csv, .xlsx, .xls"
              onChange={handleFileChange}
              className="hidden"
            />
            <label htmlFor="excel-file-input" className="btn btn-primary cursor-pointer">
              <UploadSimple size={16} weight="duotone" aria-hidden="true" />
              <span>Pilih Berkas dari Komputer</span>
            </label>
          </div>
        </div>
      </Panel>

      {/* 5. Preview Table when parsed */}
      {parsing ? (
        <Panel>
          <div className="py-12 flex justify-center items-center gap-3">
            <span className="spinner text-[var(--primary)]" aria-hidden="true" />
            <span className="list-meta">Membaca isi berkas spreadsheet...</span>
          </div>
        </Panel>
      ) : (
        parsedRows.length > 0 && (
          <Panel
            title={`Pratinjau Data Impor (${parsedRows.length} Judul Buku)`}
            subtitle="Periksa kolom di bawah sebelum menyetujui penyimpanan permanen ke sistem."
            icon={<Books size={20} weight="duotone" aria-hidden="true" />}
            action={
              <Button
                variant="primary"
                size="sm"
                onClick={handleCommitImport}
                loading={importing}
                startIcon={<CheckCircle size={16} weight="duotone" aria-hidden="true" />}
              >
                {importing ? 'Menyimpan...' : `Simpan ${parsedRows.length} Buku Sekarang`}
              </Button>
            }
          >
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>No</th>
                    <th>Judul Buku</th>
                    <th>Pengarang</th>
                    <th>Penerbit &amp; Kota</th>
                    <th>Tahun</th>
                    <th>ISBN</th>
                    <th>DDC / No. Panggil</th>
                    <th>Kategori</th>
                    <th className="text-center">Eksemplar</th>
                  </tr>
                </thead>
                <tbody>
                  {parsedRows.map((row, idx) => (
                    <tr key={idx}>
                      <td className="list-meta font-semibold">{idx + 1}</td>
                      <td className="list-title max-w-xs">{row.title}</td>
                      <td className="list-meta">{row.author}</td>
                      <td className="list-meta max-w-xs truncate">{row.publisher || '-'}</td>
                      <td className="list-meta">{row.publish_year || '-'}</td>
                      <td className="list-meta">{row.isbn || '-'}</td>
                      <td className="font-semibold text-[var(--text)]">{row.call_number || '-'}</td>
                      <td>
                        <Badge tone="info">{row.category}</Badge>
                      </td>
                      <td className="text-center font-semibold text-[var(--success)]">
                        {row.copies_count} unit
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        )
      )}

      {/* 6. Three Informational / Guide Cards */}
      <Panel
        title="Panduan Format Impor"
        subtitle="Ketentuan kolom dan otomasi sistem saat mengimpor data"
        icon={<Info size={20} weight="duotone" aria-hidden="true" />}
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Tile category="akademik" className="space-y-3">
            <span className="tile__icon" aria-hidden="true">
              <Table size={20} weight="duotone" />
            </span>
            <div className="space-y-1">
              <h3 className="list-title m-0">Format Kolom Baku</h3>
              <p className="card-subtitle m-0">
                Kolom: <strong>Judul Buku, Pengarang, Penerbit, Kota Terbit, Tahun Terbit, ISBN, Jumlah Eksemplar, Klasifikasi DDC, Nomor Rak</strong>. Kolom Kategori dan Deskripsi bersifat opsional (kategori dan nomor panggil otomatis terisi dari DDC jika dikosongkan).
              </p>
            </div>
          </Tile>

          <Tile category="perpus" className="space-y-3">
            <span className="tile__icon" aria-hidden="true">
              <BarcodeIcon size={20} weight="duotone" />
            </span>
            <div className="space-y-1">
              <h3 className="list-title m-0">Otomasi Barcode</h3>
              <p className="card-subtitle m-0">
                Sistem secara instan menciptakan nomor barcode terindeks (BRC-XXXXXX) untuk setiap eksemplar fisik yang diimport.
              </p>
            </div>
          </Tile>

          <Tile category="data" className="space-y-3">
            <span className="tile__icon" aria-hidden="true">
              <ShieldCheck size={20} weight="duotone" />
            </span>
            <div className="space-y-1">
              <h3 className="list-title m-0">Deteksi Duplikasi</h3>
              <p className="card-subtitle m-0">
                Jika ISBN buku sudah pernah terdaftar, sistem akan otomatis menambahkan jumlah eksemplar tanpa menduplikasi judul katalog.
              </p>
            </div>
          </Tile>
        </div>
      </Panel>
    </div>
  );
}
