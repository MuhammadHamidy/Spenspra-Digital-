'use client';

import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  Barcode as BarcodeIcon,
  CheckSquare,
  Printer,
  QrCode,
} from '@phosphor-icons/react';
import { Badge, Button, PageHeader, Panel, Tile } from '@/components/ui';
import { booksApi } from '@/lib/features/library/api/booksApi';
import { Barcode } from '@/lib/common/barcodeGenerator';
import { QRCodeSVG } from '@/lib/common/qrCodeGenerator';

export default function BarcodeLabelPrintPage() {
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedBarcodes, setSelectedBarcodes] = useState([]);
  const [labelsData, setLabelsData] = useState([]);
  const [labelFormat, setLabelFormat] = useState('sheet_a4'); // 'sheet_a4' or 'thermal_50x30'
  const [codeType, setCodeType] = useState('qr_code'); // 'qr_code' (default for kiosk camera) or 'barcode'
  const [searchQuery, setSearchQuery] = useState('');
  const [loadingLabels, setLoadingLabels] = useState(false);

  useEffect(() => {
    loadBooksWithItems();
  }, []);

  const loadBooksWithItems = async () => {
    setLoading(true);
    try {
      const data = await booksApi.getBooks();
      const detailed = await Promise.all(
        data.map(async (b) => {
          try {
            return await booksApi.getBook(b.id);
          } catch {
            return b;
          }
        })
      );
      setBooks(detailed);

      const allBarcodes = [];
      detailed.forEach((b) => {
        if (b.items) {
          b.items.forEach((it) => allBarcodes.push(it.barcode));
        }
      });
      setSelectedBarcodes(allBarcodes);
      fetchLabelsPreview(allBarcodes);
    } catch (err) {
      console.error('Failed to load books:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchLabelsPreview = async (barcodes) => {
    if (!barcodes || barcodes.length === 0) {
      setLabelsData([]);
      return;
    }
    setLoadingLabels(true);
    try {
      const labels = await booksApi.getLabelsForPrinting(barcodes);
      setLabelsData(labels);
    } catch (err) {
      console.error('Failed to fetch labels preview:', err);
    } finally {
      setLoadingLabels(false);
    }
  };

  const toggleBarcodeSelection = (barcode) => {
    let updated;
    if (selectedBarcodes.includes(barcode)) {
      updated = selectedBarcodes.filter((b) => b !== barcode);
    } else {
      updated = [...selectedBarcodes, barcode];
    }
    setSelectedBarcodes(updated);
    fetchLabelsPreview(updated);
  };

  const toggleSelectAll = () => {
    if (selectedBarcodes.length > 0) {
      setSelectedBarcodes([]);
      setLabelsData([]);
    } else {
      const all = [];
      books.forEach((b) => {
        if (b.items) {
          b.items.forEach((it) => all.push(it.barcode));
        }
      });
      setSelectedBarcodes(all);
      fetchLabelsPreview(all);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const filteredBooks = books.filter((b) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    const matchTitle = b.title?.toLowerCase().includes(q);
    const matchAuthor = b.author?.toLowerCase().includes(q);
    const matchBarcode = b.items?.some((it) => it.barcode?.toLowerCase().includes(q));
    return matchTitle || matchAuthor || matchBarcode;
  });

  return (
    <div className="page space-y-6">
      {/* Screen Control Header (hidden on print) */}
      <PageHeader
        className="print:hidden"
        badge="Mendukung QR Code Mandiri"
        category="barcode"
        backAction={
          <Button
            href="/books"
            variant="ghost"
            size="sm"
            startIcon={<ArrowLeft size={16} weight="duotone" aria-hidden="true" />}
          >
            Kembali ke Katalog
          </Button>
        }
        title="Pencetakan Label Buku Perpustakaan"
        keyword="Label Buku"
        subtitle="Format label dengan QR Code otomatis terbaca cepat oleh scanner peminjaman di Layanan Mandiri."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {/* Code Type Switcher */}
            <div
              className="flex flex-wrap items-center gap-1 bg-[var(--bg)] p-1 rounded-[var(--radius-sm)] border border-[var(--border)]"
              role="group"
              aria-label="Jenis kode label"
            >
              <Button
                variant={codeType === 'qr_code' ? 'tone' : 'ghost'}
                category="barcode"
                size="sm"
                onClick={() => setCodeType('qr_code')}
                startIcon={<QrCode size={16} weight="duotone" aria-hidden="true" />}
              >
                QR Code (Layanan Mandiri)
              </Button>
              <Button
                variant={codeType === 'barcode' ? 'tone' : 'ghost'}
                category="akademik"
                size="sm"
                onClick={() => setCodeType('barcode')}
                startIcon={<BarcodeIcon size={16} weight="duotone" aria-hidden="true" />}
              >
                Barcode 1D (Code 128)
              </Button>
            </div>

            {/* Paper Format Switcher */}
            <div
              className="flex flex-wrap items-center gap-1 bg-[var(--bg)] p-1 rounded-[var(--radius-sm)] border border-[var(--border)]"
              role="group"
              aria-label="Format kertas label"
            >
              <Button
                variant={labelFormat === 'sheet_a4' ? 'tone' : 'ghost'}
                category="akademik"
                size="sm"
                onClick={() => setLabelFormat('sheet_a4')}
              >
                Sheet A4 (Grid 3x10)
              </Button>
              <Button
                variant={labelFormat === 'thermal_50x30' ? 'tone' : 'ghost'}
                category="akademik"
                size="sm"
                onClick={() => setLabelFormat('thermal_50x30')}
              >
                Thermal Roll (50x30mm)
              </Button>
            </div>

            <Button
              variant="primary"
              size="sm"
              onClick={handlePrint}
              disabled={labelsData.length === 0}
              startIcon={<Printer size={16} weight="duotone" aria-hidden="true" />}
            >
              Cetak ({labelsData.length} Label)
            </Button>
          </div>
        }
      />

      {/* Main Split Layout: Selection (Screen Only) vs Print Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
        {/* Left Column: Book Selection Checklist (hidden on print) */}
        <Panel
          className="print:hidden lg:col-span-1 max-h-[780px] flex flex-col"
          title="Pilih Eksemplar"
          subtitle={`${selectedBarcodes.length} barcode dipilih`}
          icon={<CheckSquare size={20} weight="duotone" aria-hidden="true" />}
          action={
            <Button variant="ghost" size="sm" onClick={toggleSelectAll}>
              {selectedBarcodes.length > 0 ? 'Batalkan Semua' : 'Pilih Semua'}
            </Button>
          }
        >
          {/* Search Box */}
          <div className="field">
            <label htmlFor="label-search-input" className="sr-only">
              Cari judul, penulis, atau barcode
            </label>
            <input
              id="label-search-input"
              type="text"
              placeholder="Cari judul, penulis, barcode..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="input"
            />
          </div>

          {/* Checklist Area */}
          <div className="space-y-3 overflow-y-auto flex-1 pr-1">
            {loading ? (
              <div className="py-8 flex justify-center">
                <span className="spinner text-[var(--primary)]" aria-hidden="true" />
              </div>
            ) : filteredBooks.length === 0 ? (
              <p className="list-meta text-center py-6 m-0">
                Tidak ada buku yang sesuai pencarian.
              </p>
            ) : (
              filteredBooks.map((b) => (
                <div key={b.id} className="kv-panel gap-2">
                  <div>
                    <div className="list-title line-clamp-1">{b.title}</div>
                    <div className="hint">{b.author || 'Tanpa Penulis'}</div>
                  </div>
                  <div className="space-y-1.5">
                    {b.items && b.items.length > 0 ? (
                      b.items.map((it) => (
                        <label key={it.barcode} className="check text-xs">
                          <input
                            type="checkbox"
                            checked={selectedBarcodes.includes(it.barcode)}
                            onChange={() => toggleBarcodeSelection(it.barcode)}
                          />
                          <span className="truncate">
                            Eks #{it.copy_number} ({it.barcode})
                          </span>
                        </label>
                      ))
                    ) : (
                      <span className="hint italic">Tidak ada eksemplar</span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </Panel>

        {/* Right Column: Print Preview Canvas */}
        <div className="lg:col-span-3 space-y-4">
          <div className="print:hidden flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 px-1">
            <span className="list-title">
              Pratinjau Hasil Cetak ({labelsData.length} label &bull; Format{' '}
              {codeType === 'qr_code' ? 'QR Code' : 'Barcode 1D'})
            </span>
            <Badge tone="warning">
              Tips: Pilih Margins: None &amp; centang Background Graphics saat cetak.
            </Badge>
          </div>

          {/* Printable Container */}
          <Panel className="print-sheet-panel print:p-0 print:border-0 print:shadow-none">
            <div
              id="printable-label-area"
              className={`bg-[var(--bg)] p-4 rounded-[var(--radius-card)] border border-[var(--border)] print:bg-transparent print:p-0 print:border-0 ${
                labelFormat === 'thermal_50x30'
                  ? 'flex flex-col items-center gap-4 print:gap-0'
                  : 'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5 print:grid-cols-3 print:gap-2'
              }`}
            >
              {loadingLabels ? (
                <div className="col-span-full py-16 flex flex-col items-center justify-center gap-2">
                  <span className="spinner text-[var(--primary)]" aria-hidden="true" />
                  <p className="list-meta m-0">Menyiapkan pratinjau label...</p>
                </div>
              ) : labelsData.length === 0 ? (
                <div className="col-span-full py-10">
                  <Tile category="data" className="text-center">
                    <p className="list-meta m-0">
                      Belum ada eksemplar yang dipilih untuk dicetak.
                    </p>
                  </Tile>
                </div>
              ) : (
                labelsData.map((label, idx) => (
                  <div
                    key={idx}
                    className={`label-card break-inside-avoid bg-[var(--surface)] border border-[var(--text)] text-[var(--text)] rounded-[var(--radius-sm)] select-none overflow-hidden flex flex-col justify-between ${
                      labelFormat === 'thermal_50x30'
                        ? 'w-[300px] h-[180px] p-2.5 print:w-[50mm] print:h-[30mm] print:p-1'
                        : 'w-full h-[165px] p-2.5 print:h-[34mm] print:p-1.5'
                    }`}
                  >
                    {/* Top Library Title Header */}
                    <div className="w-full border-b border-[var(--text)] pb-1 flex items-center justify-between">
                      <span className="text-[8px] print:text-[7px] font-bold uppercase tracking-wider text-[var(--text)] truncate">
                        PERPUSTAKAAN SMPN 1 PRAMBON
                      </span>
                      <span className="text-[7.5px] print:text-[6.5px] font-bold text-[var(--text-muted)] shrink-0">
                        Eks #{label.copy_number}
                      </span>
                    </div>

                    {/* Body Content: Dependent on Code Type */}
                    {codeType === 'qr_code' ? (
                      /* QR CODE SIDE-BY-SIDE LAYOUT */
                      <div className="flex-1 flex items-center justify-between gap-2 py-1 min-h-0">
                        {/* Left: Book Meta & Call Number */}
                        <div className="flex-1 min-w-0 flex flex-col justify-between h-full pr-1">
                          <div>
                            <div className="text-[11px] print:text-[9.5px] font-bold text-[var(--text)] leading-tight line-clamp-2">
                              {label.title}
                            </div>
                            {label.author && (
                              <div className="text-[8.5px] print:text-[7.5px] text-[var(--text-muted)] truncate mt-0.5 font-medium">
                                {label.author}
                              </div>
                            )}
                          </div>

                          <div className="mt-1 space-y-1">
                            <div className="inline-block bg-[var(--bg)] print:bg-[var(--surface)] border border-[var(--border-strong)] rounded px-1.5 py-0.5 text-[9.5px] print:text-[8px] font-bold text-[var(--text)]">
                              {label.call_number || '000'}
                            </div>
                            <div className="text-[8px] print:text-[7px] font-bold text-[var(--text)] tracking-tight truncate">
                              {label.barcode}
                            </div>
                          </div>
                        </div>

                        {/* Right: Crisp Vector QR Code */}
                        <div className="shrink-0 flex flex-col items-center justify-center pl-2 border-l border-dashed border-[var(--border-strong)] print:border-[var(--text)]">
                          <QRCodeSVG
                            value={label.barcode}
                            size={labelFormat === 'thermal_50x30' ? 62 : 68}
                          />
                          <span className="text-[6.5px] print:text-[5.5px] font-bold text-[var(--text)] uppercase tracking-tight mt-0.5">
                            PINJAM MANDIRI
                          </span>
                        </div>
                      </div>
                    ) : (
                      /* 1D LINEAR BARCODE LAYOUT */
                      <div className="flex-1 flex flex-col justify-between py-1 min-h-0 text-center">
                        <div>
                          <div className="text-[11px] print:text-[9.5px] font-bold text-[var(--text)] leading-tight line-clamp-1">
                            {label.title}
                          </div>
                          <div className="flex items-center justify-between text-[8.5px] print:text-[7.5px] font-bold text-[var(--text-muted)] px-1 mt-0.5">
                            <span>{label.call_number || '000'}</span>
                            <span>{label.author ? label.author.slice(0, 20) : ''}</span>
                          </div>
                        </div>

                        <div className="flex flex-col items-center justify-center my-0.5">
                          <Barcode
                            value={label.barcode}
                            width={labelFormat === 'thermal_50x30' ? 220 : 210}
                            height={labelFormat === 'thermal_50x30' ? 36 : 42}
                            showText={false}
                          />
                          <div className="text-[9px] print:text-[7.5px] font-bold text-[var(--text)] tracking-wider mt-0.5">
                            {label.barcode}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Micro Footer Notice */}
                    <div className="w-full border-t border-[var(--border)] print:border-[var(--border-strong)] pt-0.5 flex items-center justify-between text-[6.5px] print:text-[5.5px] text-[var(--text-muted)]">
                      <span>Milik Perpustakaan SMPN 1 Prambon</span>
                      <span>Layanan Mandiri</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </Panel>
        </div>
      </div>

      {/* Print-specific Styles */}
      <style jsx global>{`
        .label-card {
          page-break-inside: avoid;
          break-inside: avoid;
        }
        @media print {
          @page {
            ${
              labelFormat === 'thermal_50x30'
                ? 'size: 50mm 30mm; margin: 0;'
                : 'size: A4 portrait; margin: 8mm 6mm;'
            }
          }
          body {
            background: white !important;
            color: black !important;
            margin: 0 !important;
            padding: 0 !important;
          }
          nav, aside, header, footer, .print\\:hidden {
            display: none !important;
          }
          .page {
            max-width: none !important;
            padding: 0 !important;
            margin: 0 !important;
          }
          .print-sheet-panel {
            padding: 0 !important;
            border: 0 !important;
            box-shadow: none !important;
            background: transparent !important;
          }
          #printable-label-area {
            ${
              labelFormat === 'thermal_50x30'
                ? `
                  display: block !important;
                  width: 50mm !important;
                  margin: 0 auto !important;
                  padding: 0 !important;
                  background: transparent !important;
                `
                : `
                  display: grid !important;
                  grid-template-columns: repeat(3, 1fr) !important;
                  gap: 3mm !important;
                  width: 100% !important;
                  padding: 0 !important;
                  background: transparent !important;
                `
            }
          }
          .label-card {
            ${
              labelFormat === 'thermal_50x30'
                ? `
                  width: 50mm !important;
                  height: 30mm !important;
                  page-break-after: always !important;
                  break-after: page !important;
                  border: 1px solid black !important;
                  box-sizing: border-box !important;
                  margin: 0 !important;
                `
                : `
                  width: 100% !important;
                  height: 34mm !important;
                  page-break-inside: avoid !important;
                  break-inside: avoid !important;
                  border: 1px solid black !important;
                  box-sizing: border-box !important;
                `
            }
          }
        }
      `}</style>
    </div>
  );
}
