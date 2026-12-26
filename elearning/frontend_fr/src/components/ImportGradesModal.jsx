'use client';

import React, { useState } from 'react';
import { createPortal } from 'react-dom';

/**
 * Parser file teks / CSV / TSV / Excel XML
 */
function parseDelimitedText(text) {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) return [];

  // Deteksi separator baris pertama: Tab (\t), Semicolon (;), atau Comma (,)
  const firstLine = lines[0];
  let separator = '\t';
  if (firstLine.includes('\t')) {
    separator = '\t';
  } else if (firstLine.includes(';')) {
    separator = ';';
  } else if (firstLine.includes(',')) {
    separator = ',';
  }

  const rows = [];
  for (let i = 0; i < lines.length; i++) {
    // Lewati baris header jika ada kata "NISN" atau "NAMA" atau "NILAI"
    const lower = lines[i].toLowerCase();
    if (i === 0 && (lower.includes('nisn') || lower.includes('nama') || lower.includes('nilai'))) {
      continue;
    }

    const parts = lines[i].split(separator).map((p) => p.replace(/^["']|["']$/g, '').trim());
    if (parts.length >= 2) {
      rows.push(parts);
    }
  }

  return rows;
}

export default function ImportGradesModal({
  isOpen,
  onClose,
  currentRows = [],
  className = '',
  subjectName = '',
  subjectCode = '',
  onApplyGrades,
}) {
  const [activeTab, setActiveTab] = useState('PASTE'); // 'PASTE' | 'FILE'
  const [pastedText, setPastedText] = useState('');
  const [fileName, setFileName] = useState('');
  const [parsedPreview, setParsedPreview] = useState([]);
  const [errorMessage, setErrorMessage] = useState('');

  if (!isOpen || typeof document === 'undefined') return null;

  // Analisis teks masukan dan lakukan pencocokan terhadap siswa yang ada
  const handleProcessInput = (rawText) => {
    setErrorMessage('');
    const rawRows = parseDelimitedText(rawText);

    if (rawRows.length === 0) {
      setErrorMessage('Tidak ada data nilai yang terdeteksi dari teks atau berkas.');
      setParsedPreview([]);
      return;
    }

    // Buat lookup map dari currentRows berdasarkan NISN dan Nama
    const nisnMap = new Map();
    const nameMap = new Map();

    currentRows.forEach((r) => {
      if (r.nisn) nisnMap.set(String(r.nisn).trim(), r);
      if (r.name) nameMap.set(r.name.toLowerCase().trim(), r);
    });

    const results = [];

    rawRows.forEach((cols) => {
      // Coba tebak kolom:
      // Pola 1: [No, NISN, Nama, Nilai, ...]
      // Pola 2: [NISN, Nama, Nilai]
      // Pola 3: [Nama, Nilai]
      // Pola 4: [NISN, Nilai]

      let foundStudent = null;
      let matchedBy = '';
      let scoreVal = null;
      let descVal = '';

      // Cari kolom angka yang cocok dengan nilai (0-100)
      for (let c = cols.length - 1; c >= 0; c--) {
        const cleanCol = cols[c].replace(',', '.');
        const num = parseFloat(cleanCol);
        if (!isNaN(num) && num >= 0 && num <= 100 && scoreVal === null) {
          scoreVal = num;
          // Cek apakah ada deskripsi setelah kolom nilai
          if (c + 1 < cols.length && cols[c + 1]) {
            descVal = cols[c + 1];
          }
          break;
        }
      }

      // Cari siswa berdasarkan NISN di tiap kolom
      for (const col of cols) {
        const cleanCol = String(col).trim();
        if (nisnMap.has(cleanCol)) {
          foundStudent = nisnMap.get(cleanCol);
          matchedBy = 'NISN';
          break;
        }
      }

      // Jika belum ketemu via NISN, cari via Nama
      if (!foundStudent) {
        for (const col of cols) {
          const lowerCol = String(col).toLowerCase().trim();
          if (nameMap.has(lowerCol)) {
            foundStudent = nameMap.get(lowerCol);
            matchedBy = 'NAMA';
            break;
          }
          // Cek partial match (nama depan / substring)
          for (const [k, s] of nameMap.entries()) {
            if (lowerCol.length >= 4 && (k.includes(lowerCol) || lowerCol.includes(k))) {
              foundStudent = s;
              matchedBy = 'NAMA (Kemiripan)';
              break;
            }
          }
          if (foundStudent) break;
        }
      }

      results.push({
        rawCols: cols,
        student: foundStudent,
        matchedBy,
        score: scoreVal,
        description: descVal,
        status: foundStudent && scoreVal !== null ? 'MATCHED' : foundStudent ? 'NO_SCORE' : 'NOT_FOUND',
      });
    });

    setParsedPreview(results);
  };

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    const reader = new FileReader();

    reader.onload = (event) => {
      const content = event.target?.result;
      if (typeof content === 'string') {
        // Jika format SpreadsheetML XML (.xls)
        if (content.includes('<?xml') && content.includes('Workbook')) {
          try {
            const parser = new DOMParser();
            const xmlDoc = parser.parseFromString(content, 'text/xml');
            const rowNodes = xmlDoc.getElementsByTagName('Row');
            const textLines = [];

            for (let i = 0; i < rowNodes.length; i++) {
              const cellNodes = rowNodes[i].getElementsByTagName('Cell');
              const cellValues = [];
              for (let j = 0; j < cellNodes.length; j++) {
                const dataNode = cellNodes[j].getElementsByTagName('Data')[0];
                cellValues.push(dataNode ? dataNode.textContent.trim() : '');
              }
              if (cellValues.some(Boolean)) {
                textLines.push(cellValues.join('\t'));
              }
            }
            handleProcessInput(textLines.join('\n'));
            return;
          } catch (err) {
            console.warn('Gagal parse XML Excel:', err);
          }
        }

        // Default: parse sebagai CSV / TSV text
        handleProcessInput(content);
      }
    };

    reader.readAsText(file);
  };

  const matchedCount = parsedPreview.filter((p) => p.status === 'MATCHED').length;
  const notFoundCount = parsedPreview.filter((p) => p.status === 'NOT_FOUND').length;
  const noScoreCount = parsedPreview.filter((p) => p.status === 'NO_SCORE').length;

  const handleApply = () => {
    if (matchedCount === 0) {
      alert('Tidak ada data siswa yang cocok untuk diterapkan.');
      return;
    }

    const updates = parsedPreview
      .filter((p) => p.status === 'MATCHED')
      .map((p) => ({
        studentId: p.student.id,
        nisn: p.student.nisn,
        score: p.score,
        description: p.description,
      }));

    onApplyGrades(updates);
    onClose();
  };

  return createPortal(
    <div className="modal-overlay" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="modal modal-xl"
      >
        {/* Header */}
        <div className="modal-head">
          <div className="min-w-0 space-y-1">
            <div className="actions">
              <span className="badge badge-primary">Import Nilai Offline</span>
              <span className="badge badge-info">
                Kelas {className} • {subjectName} ({subjectCode})
              </span>
            </div>
            <div>
              Impor Nilai dari File Excel atau Salin-Tempel (Copy-Paste)
            </div>
            <p className="modal-subtitle">
              Impor nilai yang telah diolah di Microsoft Excel secara offline langsung ke formulir penilaian e-Rapor.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="btn btn-ghost btn-sm btn-icon shrink-0 self-start"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Tab Selector */}
        <div className="px-5 pt-3 shrink-0">
          <div className="tabs">
            <button
              type="button"
              onClick={() => setActiveTab('PASTE')}
              className={`tab ${activeTab === 'PASTE' ? 'is-active' : ''}`}
            >
              <span>Salin-Tempel dari Excel (Copy-Paste)</span>
              <span className="badge badge-success">Praktis</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('FILE')}
              className={`tab ${activeTab === 'FILE' ? 'is-active' : ''}`}
            >
              <span>Unggah Berkas (.xls, .csv, .txt)</span>
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="modal-body">
          {activeTab === 'PASTE' ? (
            <div className="space-y-3">
              <div className="alert alert-info">
                <div>
                  <div className="list-title">Cara Salin-Tempel dari Excel:</div>
                  <p className="list-meta mt-1 m-0">
                    1. Buka spreadsheet Excel Anda. Blok kolom <strong>NISN</strong>, <strong>Nama Siswa</strong>, dan <strong>Nilai</strong>.<br />
                    2. Tekan <strong>Ctrl + C</strong> (Copy) pada Excel.<br />
                    3. Klik kotak teks di bawah lalu tekan <strong>Ctrl + V</strong> (Paste), kemudian klik tombol <strong>&quot;Analisis Data Nilai&quot;</strong>.
                  </p>
                </div>
              </div>

              <div className="field">
                <textarea
                  rows={6}
                  value={pastedText}
                  onChange={(e) => setPastedText(e.target.value)}
                  placeholder="Contoh format yang dipaste dari Excel:&#10;0081234567	Ahmad Fajar	85&#10;0087654321	Budi Santoso	90&#10;0089988776	Citra Lestari	78"
                  className="textarea"
                />
              </div>

              <div className="actions justify-end">
                <button
                  type="button"
                  onClick={() => handleProcessInput(pastedText)}
                  disabled={!pastedText.trim()}
                  className="btn btn-secondary"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                  </svg>
                  <span>Analisis Data Nilai</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <label htmlFor="excelFileInput" className="dropzone">
                <input
                  type="file"
                  id="excelFileInput"
                  accept=".xls,.csv,.txt,.xml"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <div className="service-icon">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                  </svg>
                </div>
                <span className="list-title">
                  Klik untuk memilih berkas Excel atau CSV
                </span>
                <span className="hint">
                  Format didukung: Berkas Ekspor Template Spenspra (.xls), .csv, atau .txt
                </span>
                {fileName && (
                  <span className="badge badge-success">
                    {fileName}
                  </span>
                )}
              </label>
            </div>
          )}

          {errorMessage && (
            <div className="alert alert-danger">
              {errorMessage}
            </div>
          )}

          {/* Hasil Analisis Preview */}
          {parsedPreview.length > 0 && (
            <div className="space-y-3">
              <div className="list-item">
                <div className="actions">
                  <span className="list-title">Ringkasan Impor:</span>
                  <span className="badge badge-success">
                    {matchedCount} Siswa Cocok
                  </span>
                  {noScoreCount > 0 && (
                    <span className="badge badge-warning">
                      {noScoreCount} Nilai Kosong
                    </span>
                  )}
                  {notFoundCount > 0 && (
                    <span className="badge badge-danger">
                      {notFoundCount} Tidak Dikenal
                    </span>
                  )}
                </div>
                <span className="list-meta">
                  Total {parsedPreview.length} baris diproses
                </span>
              </div>

              <div className="table-wrap max-h-60 overflow-y-auto">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Status</th>
                      <th>Siswa di Sistem</th>
                      <th>NISN</th>
                      <th className="text-right">Nilai Terbaca</th>
                      <th>Kecocokan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {parsedPreview.map((item, idx) => (
                      <tr key={idx} className="is-hover">
                        <td>
                          {item.status === 'MATCHED' ? (
                            <span className="badge badge-success">
                              Cocok
                            </span>
                          ) : item.status === 'NO_SCORE' ? (
                            <span className="badge badge-warning">
                              Nilai Kosong
                            </span>
                          ) : (
                            <span className="badge badge-danger">
                              Tidak Ditemukan
                            </span>
                          )}
                        </td>
                        <td className="list-title">
                          {item.student ? item.student.name : item.rawCols[1] || item.rawCols[0] || '-'}
                        </td>
                        <td className="list-meta">
                          {item.student ? item.student.nisn : item.rawCols[0] || '-'}
                        </td>
                        <td className="text-right list-title">
                          {item.score !== null ? item.score : '-'}
                        </td>
                        <td className="list-meta">
                          {item.matchedBy || 'Baris diabaikan'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="modal-foot justify-between items-center">
          <div className="hint">
            {matchedCount > 0 ? (
              <span>Siap menerapkan nilai untuk <strong>{matchedCount}</strong> siswa ke formulir.</span>
            ) : (
              <span>Pilih berkas atau paste data dari spreadsheet Excel terlebih dahulu.</span>
            )}
          </div>

          <div className="actions">
            <button
              type="button"
              onClick={onClose}
              className="btn btn-secondary"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleApply}
              disabled={matchedCount === 0}
              className="btn btn-primary"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
              </svg>
              <span>Terapkan ke Formulir Nilai</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
