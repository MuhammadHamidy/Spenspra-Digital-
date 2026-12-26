'use client';

import React, { useEffect, useMemo, useState, useCallback } from 'react';
import Image from 'next/image';
import {
  ChalkboardTeacher,
  CheckCircle,
  DownloadSimple,
  IdentificationCard,
  MagnifyingGlass,
  Printer,
  QrCode,
  Student,
  Warning,
  X,
} from '@phosphor-icons/react';
import { schoolPeopleApi } from '@/lib/features/schoolPeopleApi';
import { useAuth } from '@/lib/features/auth/presentation/useAuth';
import { getRole } from '@/lib/access/portalAccess';
import Pagination from '@/components/Pagination';
import { Badge, Button, PageHeader, Panel, StatCard, Tile } from '@/components/ui';

const TYPE_CONFIG = {
  SISWA: {
    label: 'Peserta Didik (Siswa)',
    shortLabel: 'Siswa',
    tone: 'info',
    category: 'siswa',
    functions: ['Presensi Harian', 'Peminjaman Buku Perpus', 'Akses e-Rapor Siswa'],
  },
  GURU: {
    label: 'Tenaga Pendidik (Guru)',
    shortLabel: 'Guru',
    tone: 'success',
    category: 'aktif',
    functions: ['Presensi Masuk & Jam Mengajar', 'Layanan Perpustakaan', 'Akses SSO Guru & e-Rapor'],
  },
  TENAGA_KEPENDIDIKAN: {
    label: 'Tenaga Kependidikan (Tendik / Staff)',
    shortLabel: 'Tendik / TU',
    tone: 'primary',
    category: 'admin',
    functions: ['Presensi Pegawai / TU', 'Administrasi Sekolah', 'Layanan Perpustakaan'],
  },
  KEPALA_SEKOLAH: {
    label: 'Kepala Sekolah',
    shortLabel: 'Kepsek',
    tone: 'warning',
    category: 'perhatian',
    functions: ['Verifikasi Kehadiran Eksekutif', 'Validasi Dokumen Digital', 'Akses Penuh SSO'],
  },
};

export default function BarcodeMultifungsiPage() {
  const [people, setPeople] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [classFilter, setClassFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [selectedCardForModal, setSelectedCardForModal] = useState(null);

  // Print & Export Configuration State
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [printScope, setPrintScope] = useState('ALL_STUDENTS'); // 'ALL_STUDENTS' | 'BY_CLASS' | 'FILTERED' | 'CURRENT_PAGE'
  const [selectedPrintClass, setSelectedPrintClass] = useState('ALL');
  const [separatePagePerClass, setSeparatePagePerClass] = useState(true);
  const [isPreparingPrint, setIsPreparingPrint] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);

  // Pagination State
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);

  // Scanner State
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [scanInputToken, setScanInputToken] = useState('');
  const [scanResult, setScanResult] = useState(null);
  const [scanLoading, setScanLoading] = useState(false);
  const [scanError, setScanError] = useState('');

  const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080/api';

  const getBarcodeImageUrl = (personId, size = 256) =>
    `${apiBase}/master/people/${encodeURIComponent(personId)}/barcode?size=${size}`;

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      // 1. Ambil data master people (sumber utama barcode)
      const peopleList = await schoolPeopleApi.list();
      setPeople(Array.isArray(peopleList) ? peopleList : []);
    } catch (err) {
      console.warn('Gagal memuat master people:', err.message);
      setError('Gagal memuat data barcode civitas dari server backend.');
      setPeople([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Daftar opsi rombel kelas
  const classOptions = useMemo(() => {
    const set = new Set();
    people.forEach((p) => {
      if (p.class_name && p.class_name.trim()) set.add(p.class_name.trim());
    });
    return ['ALL', ...Array.from(set).sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }))];
  }, [people]);

  // Daftar rombel khusus siswa
  const studentClasses = useMemo(() => {
    const set = new Set();
    people.forEach((p) => {
      if (p.person_type === 'SISWA' && p.class_name && p.class_name.trim()) {
        set.add(p.class_name.trim());
      }
    });
    return Array.from(set).sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
    );
  }, [people]);

  // Seluruh siswa terurut rapi: Rombel Kelas ASC lalu Nama Siswa ASC
  const sortedStudents = useMemo(() => {
    const list = people.filter((p) => p.person_type === 'SISWA');
    return [...list].sort((a, b) => {
      const classA = a.class_name || '';
      const classB = b.class_name || '';
      const classComp = classA.localeCompare(classB, undefined, { numeric: true, sensitivity: 'base' });
      if (classComp !== 0) return classComp;
      return (a.full_name || '').localeCompare(b.full_name || '', 'id', { sensitivity: 'base' });
    });
  }, [people]);

  // Sinkronisasi kelas pilihan cetak
  useEffect(() => {
    if (classFilter !== 'ALL' && studentClasses.includes(classFilter)) {
      setSelectedPrintClass(classFilter);
    } else if (studentClasses.length > 0 && (!selectedPrintClass || selectedPrintClass === 'ALL')) {
      setSelectedPrintClass(studentClasses[0]);
    }
  }, [classFilter, studentClasses, selectedPrintClass]);

  const { user } = useAuth();
  const role = getRole(user);
  const isSiswa = role === 'SISWA' || role === 'ROLE-SISWA';

  // Filter civitas
  const filteredPeople = useMemo(() => {
    if (isSiswa && user) {
      const studentNisn = String(user.nisn || user.username?.replace('siswa_', '') || user.nimNip?.replace('NISN. ', '') || '').trim().toLowerCase();
      const studentId = String(user.id || user.person_id || '').trim();
      const studentName = String(user.fullName || user.full_name || '').trim().toLowerCase();

      const matched = people.filter((p) => {
        const pNisn = String(p.nisn || '').trim().toLowerCase();
        const pId = String(p.id || '').trim();
        const pName = String(p.full_name || '').trim().toLowerCase();
        return (studentNisn && pNisn === studentNisn) || (studentId && pId === studentId) || (studentName && pName === studentName);
      });

      return matched;
    }

    return people.filter((p) => {
      if (roleFilter !== 'ALL' && p.person_type !== roleFilter) return false;
      if (classFilter !== 'ALL' && p.class_name !== classFilter) return false;
      if (!search.trim()) return true;

      const q = search.toLowerCase();
      const name = (p.full_name || '').toLowerCase();
      const nisn = (p.nisn || '').toLowerCase();
      const nip = (p.nip || '').toLowerCase();
      const token = (p.barcode_token || '').toLowerCase();
      const cls = (p.class_name || '').toLowerCase();
      return name.includes(q) || nisn.includes(q) || nip.includes(q) || token.includes(q) || cls.includes(q);
    });
  }, [people, roleFilter, classFilter, search, isSiswa, user]);

  // Reset nomor halaman ke 1 saat filter atau pencarian berubah
  useEffect(() => {
    setCurrentPage(1);
  }, [roleFilter, classFilter, search]);

  // Data terpaginasi untuk tampilan halaman aktif di layar
  const paginatedPeople = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredPeople.slice(start, start + pageSize);
  }, [filteredPeople, currentPage, pageSize]);

  // Helper pemotong lembar A4 (3x4 = 12 kartu per lembar)
  const chunkIntoSheets = (items, chunkSize = 12) => {
    const sheets = [];
    for (let i = 0; i < items.length; i += chunkSize) {
      sheets.push(items.slice(i, i + chunkSize));
    }
    return sheets;
  };

  // Kalkulasi lembar cetak aktif untuk PDF / Printer (Bebas Terpotong)
  const activePrintSheets = useMemo(() => {
    if (isSiswa) {
      return chunkIntoSheets(filteredPeople.length > 0 ? [filteredPeople[0]] : []);
    }

    if (printScope === 'ALL_STUDENTS') {
      if (separatePagePerClass) {
        // Kelompokkan per rombel kelas, setiap kelas mulai halaman baru
        const sheets = [];
        const classMap = new Map();
        sortedStudents.forEach((student) => {
          const cls = student.class_name?.trim() || 'Lainnya';
          if (!classMap.has(cls)) classMap.set(cls, []);
          classMap.get(cls).push(student);
        });

        classMap.forEach((studentsInClass) => {
          const classSheets = chunkIntoSheets(studentsInClass, 12);
          sheets.push(...classSheets);
        });
        return sheets.length > 0 ? sheets : [[]];
      } else {
        // Mode hemat kertas: bersambung 12 per halaman
        const sheets = chunkIntoSheets(sortedStudents, 12);
        return sheets.length > 0 ? sheets : [[]];
      }
    }

    if (printScope === 'BY_CLASS') {
      const target = selectedPrintClass || studentClasses[0] || '';
      const classStudents = sortedStudents.filter(
        (s) => (s.class_name || '').trim() === (target || '').trim()
      );
      const sheets = chunkIntoSheets(classStudents, 12);
      return sheets.length > 0 ? sheets : [[]];
    }

    if (printScope === 'FILTERED') {
      const sheets = chunkIntoSheets(filteredPeople, 12);
      return sheets.length > 0 ? sheets : [[]];
    }

    if (printScope === 'CURRENT_PAGE') {
      const sheets = chunkIntoSheets(paginatedPeople, 12);
      return sheets.length > 0 ? sheets : [[]];
    }

    return chunkIntoSheets(paginatedPeople, 12);
  }, [
    isSiswa,
    filteredPeople,
    printScope,
    separatePagePerClass,
    sortedStudents,
    selectedPrintClass,
    studentClasses,
    paginatedPeople,
  ]);

  // Ringkasan preview cetak
  const printSummary = useMemo(() => {
    let count = 0;
    if (printScope === 'ALL_STUDENTS') {
      count = sortedStudents.length;
    } else if (printScope === 'BY_CLASS') {
      count = sortedStudents.filter(
        (s) => (s.class_name || '').trim() === (selectedPrintClass || studentClasses[0] || '').trim()
      ).length;
    } else if (printScope === 'FILTERED') {
      count = filteredPeople.length;
    } else {
      count = paginatedPeople.length;
    }
    const totalSheets = activePrintSheets.length;
    return { count, totalSheets };
  }, [printScope, sortedStudents, selectedPrintClass, studentClasses, filteredPeople, paginatedPeople, activePrintSheets]);

  // Eksekusi Cetak / Simpan PDF
  const handleExecutePrint = () => {
    setIsPreparingPrint(true);
    setIsPrintModalOpen(false);
    setTimeout(() => {
      setIsPreparingPrint(false);
      window.print();
    }, 150);
  };

  // Eksekusi Download Excel (.xlsx) dengan QR Code tertanam di dalam sel
  const handleDownloadExcel = async (overrideScope = null) => {
    const activeScope = overrideScope || printScope;
    setIsExportingExcel(true);
    try {
      const opts = {
        personType: '',
        className: '',
        search: '',
        separateSheets: separatePagePerClass,
      };
      if (activeScope === 'ALL_STUDENTS') {
        opts.personType = 'SISWA';
      } else if (activeScope === 'BY_CLASS') {
        opts.personType = 'SISWA';
        opts.className = selectedPrintClass || studentClasses[0] || '';
        opts.separateSheets = false;
      } else if (activeScope === 'FILTERED') {
        opts.personType = roleFilter !== 'ALL' ? roleFilter : '';
        opts.className = classFilter !== 'ALL' ? classFilter : '';
        opts.search = search || '';
      } else {
        opts.personType = 'SISWA';
      }

      const downloadUrl = schoolPeopleApi.getExportBarcodesExcelUrl(opts);
      const token =
        typeof window !== 'undefined'
          ? localStorage.getItem('spenspra_access_token') ||
            localStorage.getItem('sso_token') ||
            localStorage.getItem('token') ||
            ''
          : '';
      const headers = {};
      if (token) headers.Authorization = `Bearer ${token}`;

      const res = await fetch(downloadUrl, {
        method: 'GET',
        headers,
        credentials: 'include',
      });
      if (!res.ok) {
        let errMsg = `Gagal mengunduh file Excel (HTTP ${res.status})`;
        try {
          const j = await res.json();
          if (j?.message) errMsg = j.message;
        } catch (_) {}
        throw new Error(errMsg);
      }

      const blob = await res.blob();
      const cd = res.headers.get('content-disposition') || '';
      const match = cd.match(/filename="?([^";]+)"?/i);
      const filename =
        match?.[1] ||
        `Barcode_${opts.className ? `Kelas_${opts.className}` : 'Siswa_Spenspra'}.xlsx`;

      const blobUrl = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(blobUrl);
    } catch (err) {
      alert(err?.message || 'Gagal mengunduh file Excel barcode.');
    } finally {
      setIsExportingExcel(false);
    }
  };

  // Handle Verify / Resolve Barcode Real-time via API
  const handleResolveBarcode = async (e) => {
    e?.preventDefault();
    if (!scanInputToken.trim()) return;

    setScanLoading(true);
    setScanError('');
    setScanResult(null);

    try {
      const result = await schoolPeopleApi.resolveBarcode(scanInputToken.trim());
      setScanResult(result);
    } catch (err) {
      setScanError(err.message || 'Token barcode tidak valid atau sudah dicabut.');
    } finally {
      setScanLoading(false);
    }
  };

  // Statistik
  const stats = useMemo(() => {
    const total = people.length;
    const active = people.filter((p) => p.barcode_status === 'ACTIVE' && p.is_active).length;
    const siswa = people.filter((p) => p.person_type === 'SISWA').length;
    const guru = people.filter((p) => p.person_type === 'GURU').length;
    const tendik = people.filter((p) => p.person_type === 'TENAGA_KEPENDIDIKAN' || p.person_type === 'KEPALA_SEKOLAH').length;
    return { total, active, siswa, guru, tendik };
  }, [people]);

  return (
    <div className="students-print-page">
      {/* Tampilan Layar Interaktif (Disembunyikan saat Mencetak/Print) */}
      <div className="print-screen-view page space-y-6">
        {/* Header Utama */}
        <PageHeader
          className="print:hidden"
          backAction={
            isSiswa ? (
              <Button variant="secondary" size="sm" href="/dashboard">
                ← Kembali ke Menu
              </Button>
            ) : null
          }
          badge={isSiswa ? 'Peserta Didik' : 'Siswa • Guru • Tendik'}
          category="barcode"
          title={isSiswa ? 'Kartu Barcode Saya' : 'Kartu Barcode Multifungsi Civitas'}
          keyword="Barcode"
          subtitle={
            isSiswa
              ? 'Tunjukkan barcode ini kepada petugas sekolah atau pustakawan.'
              : 'Master token barcode resmi SMP Negeri 1 Prambon untuk Presensi Digital, Perpustakaan, dan Akses Layanan SSO.'
          }
          actions={
            <>
              {!isSiswa && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setIsScannerOpen(true);
                    setScanResult(null);
                    setScanError('');
                    setScanInputToken('');
                  }}
                  startIcon={<MagnifyingGlass size={16} weight="duotone" aria-hidden="true" />}
                >
                  Uji / Validasi Token Barcode
                </Button>
              )}

              {isSiswa ? (
                <Button
                  variant="primary"
                  size="sm"
                  disabled={isPreparingPrint}
                  loading={isPreparingPrint}
                  onClick={() => {
                    setPrintScope('CURRENT_PAGE');
                    handleExecutePrint();
                  }}
                  startIcon={<Printer size={16} weight="duotone" aria-hidden="true" />}
                >
                  {isPreparingPrint ? 'Menyiapkan Cetak…' : 'Cetak Kartu Saya'}
                </Button>
              ) : (
                <>
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={isPreparingPrint}
                    loading={isPreparingPrint}
                    onClick={() => {
                      setPrintScope('ALL_STUDENTS');
                      setIsPrintModalOpen(true);
                    }}
                    title="Cetak barcode siswa semua rombel atau rombel pilihan ke dalam 1 file PDF / Excel"
                    startIcon={<Printer size={16} weight="duotone" aria-hidden="true" />}
                  >
                    Cetak / Ekspor Barcode
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={isExportingExcel}
                    loading={isExportingExcel}
                    onClick={() => handleDownloadExcel('ALL_STUDENTS')}
                    title="Download seluruh barcode siswa dalam format Excel (.xlsx) lengkap dengan gambar QR Code"
                    startIcon={<DownloadSimple size={16} weight="duotone" aria-hidden="true" />}
                  >
                    {isExportingExcel ? 'Menyusun Excel...' : 'Download Excel (.xlsx)'}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={isPreparingPrint}
                    loading={isPreparingPrint}
                    onClick={() => {
                      setPrintScope('CURRENT_PAGE');
                      handleExecutePrint();
                    }}
                    title={`Cetak kartu pada halaman aktif saja (${paginatedPeople.length} kartu)`}
                  >
                    Halaman Ini ({paginatedPeople.length})
                  </Button>
                </>
              )}
            </>
          }
        />

        {/* Ringkasan Statistik (Hanya untuk Admin / Guru) */}
        {!isSiswa && (
          <div className="stats-grid print:hidden">
            <StatCard
              label="Total Barcode"
              value={stats.total}
              loading={loading}
              category="barcode"
              icon={<QrCode size={24} weight="duotone" />}
            />
            <StatCard
              label="Status Aktif"
              value={stats.active}
              loading={loading}
              category="aktif"
              icon={<CheckCircle size={24} weight="duotone" />}
            />
            <StatCard
              label="Siswa (Pelajar)"
              value={stats.siswa}
              loading={loading}
              category="siswa"
              icon={<Student size={24} weight="duotone" />}
            />
            <StatCard
              label="Guru (Pendidik)"
              value={stats.guru}
              loading={loading}
              category="guru"
              icon={<ChalkboardTeacher size={24} weight="duotone" />}
            />
            <StatCard
              label="Tendik & TU"
              value={stats.tendik}
              loading={loading}
              category="perhatian"
              icon={<IdentificationCard size={24} weight="duotone" />}
            />
          </div>
        )}

        {/* Error Banner jika ada */}
        {error && (
          <div className="alert alert-danger print:hidden" role="alert">
            {error}
          </div>
        )}

        {/* Toolbar Filter & Pencarian (Hanya untuk Admin / Guru) */}
        {!isSiswa && (
          <Panel className="space-y-3 print:hidden">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Filter Peran Civitas */}
              <div className="tabs">
                <span className="label">Kategori:</span>
                {[
                  { id: 'ALL', label: 'Semua Civitas' },
                  { id: 'SISWA', label: 'Siswa' },
                  { id: 'GURU', label: 'Guru' },
                  { id: 'TENAGA_KEPENDIDIKAN', label: 'Tendik / TU' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setRoleFilter(tab.id)}
                    className={`tab ${roleFilter === tab.id ? 'is-active' : ''}`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Search Box */}
              <div className="w-full sm:w-72">
                <input
                  type="text"
                  aria-label="Cari nama, NISN, NIP, atau token barcode"
                  placeholder="Cari nama, NISN, NIP, token..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="input"
                />
              </div>
            </div>

            {/* Filter Rombel Siswa jika filter SISWA atau ALL dipilih */}
            {(roleFilter === 'SISWA' || roleFilter === 'ALL') && classOptions.length > 1 && (
              <div className="toolbar">
                <span className="label">Rombel Siswa:</span>
                {classOptions.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setClassFilter(c)}
                    className={`tab ${classFilter === c ? 'is-active' : ''}`}
                  >
                    {c === 'ALL' ? 'Semua Kelas' : c}
                  </button>
                ))}
              </div>
            )}
          </Panel>
        )}

        {/* Grid Kartu Barcode Multifungsi */}
        {loading ? (
          <Panel className="flex flex-col items-center justify-center gap-3 py-12 text-center">
            <span className="spinner" aria-hidden="true" />
            <span className="hint">Memuat data barcode resmi civitas sekolah…</span>
          </Panel>
        ) : filteredPeople.length === 0 ? (
          <div className="empty">
            {isSiswa
              ? 'Belum ada kartu barcode yang ditautkan ke akun Anda. Silakan hubungi admin sekolah untuk menerbitkan barcode.'
              : search || roleFilter !== 'ALL' || classFilter !== 'ALL'
              ? 'Tidak ada data civitas yang cocok dengan filter atau pencarian saat ini.'
              : 'Belum ada data identitas civitas dengan barcode. Tambahkan civitas baru di menu Master Data.'}
          </div>
        ) : (
          <div className="space-y-4">
            <div className={isSiswa ? 'max-w-md mx-auto' : 'barcode-cards-grid grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4'}>
              {paginatedPeople.map((person) => {
                const config = TYPE_CONFIG[person.person_type] || TYPE_CONFIG.SISWA;
                const isActive = person.barcode_status === 'ACTIVE' && person.is_active;
                const identifier = person.nisn ? `NISN: ${person.nisn}` : person.nip ? `NIP: ${person.nip}` : '';

                return (
                  <article
                    key={person.id}
                    id={`barcode-card-${person.id}`}
                    className="student-qr-card card card-interactive flex flex-col justify-between gap-3"
                  >
                    {/* Nama Khusus Mode Cetak (Sesuai Permintaan: Hanya Barcode dan Nama saat Cetak) */}
                    <div className="hidden print-only-name">
                      {person.full_name}
                    </div>

                    {/* Header Kartu Resmi (Hanya Tampil di Layar, Sembunyikan saat Cetak) */}
                    <div className="print-card-header card-head print:hidden">
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="student-card-logo shell-brand-logo">
                          <Image
                            src="/image/logo-prambon.png"
                            alt="Logo SMPN 1 Prambon"
                            width={32}
                            height={32}
                            className="object-contain"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <span className="student-card-school section-heading block truncate">
                            SMP NEGERI 1 PRAMBON
                          </span>
                          <h2
                            className="card-title truncate"
                            title={person.full_name}
                          >
                            {person.full_name}
                          </h2>
                          {identifier && (
                            <p className="student-card-nisn list-meta">
                              {identifier}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <Badge tone={config.tone}>
                          {person.class_name ? `Rombel ${person.class_name}` : config.shortLabel}
                        </Badge>
                        <Badge tone={isActive ? 'success' : 'danger'}>
                          {isActive ? 'Aktif' : person.barcode_status}
                        </Badge>
                      </div>
                    </div>

                    {/* Area Barcode / QR Code Resmi dari Backend SSO */}
                    <div className="qr-image-wrapper kv-panel flex flex-col items-center justify-center">
                      <div className="w-32 h-32 flex items-center justify-center">
                        <img
                          src={getBarcodeImageUrl(person.id, 256)}
                          alt={`QR barcode ${person.full_name}`}
                          width={256}
                          height={256}
                          className="w-full h-full object-contain"
                        />
                      </div>
                      <div className="mt-2 text-center w-full print:hidden">
                        <span className="hint block truncate select-all">
                          {person.barcode_token}
                        </span>
                      </div>
                    </div>

                    {/* Tag Fungsi & Keterangan (Hanya Layar) */}
                    {isSiswa ? (
                      <div className="alert alert-info flex-col items-center text-center print:hidden">
                        <p className="list-title">
                          Absensi Harian &amp; Perpustakaan
                        </p>
                        <p className="hint">
                          Tingkatkan kecerahan layar HP saat discan oleh petugas
                        </p>
                      </div>
                    ) : (
                      <>
                        <Tile category={config.category} className="print:hidden">
                          <p className="section-heading mb-2">
                            Cakupan Layanan Terintegrasi:
                          </p>
                          <div className="actions">
                            {config.functions.map((fn, idx) => (
                              <Badge key={idx} tone={config.tone}>
                                ✓ {fn}
                              </Badge>
                            ))}
                          </div>
                        </Tile>

                        <div className="flex items-center justify-between gap-2 print:hidden">
                          <span className="list-meta">{config.label}</span>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setSelectedCardForModal(person)}
                          >
                            Detail Token →
                          </Button>
                        </div>
                      </>
                    )}
                  </article>
                );
              })}
            </div>

            {/* Kontrol Navigasi Pagination */}
            <Pagination
              currentPage={currentPage}
              totalItems={filteredPeople.length}
              pageSize={pageSize}
              onPageChange={setCurrentPage}
              onPageSizeChange={(newSize) => {
                setPageSize(newSize);
                setCurrentPage(1);
              }}
              pageSizeOptions={[12, 24, 36, 48, 96]}
              itemLabel="kartu civitas"
            />
          </div>
        )}

        {/* Modal Detail Kartu */}
        {selectedCardForModal && (
          <div className="modal-overlay print:hidden">
            <div className="modal modal-sm" role="dialog" aria-modal="true" aria-labelledby="detail-modal-head">
              <div className="modal-head">
                <span id="detail-modal-head">Detail Token Barcode Resmi</span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setSelectedCardForModal(null)}
                  className="btn-icon"
                  aria-label="Tutup modal"
                >
                  <X size={16} weight="bold" aria-hidden="true" />
                </Button>
              </div>

              <div className="modal-body">
                <div className="kv-panel">
                  <div className="kv-row">
                    <span className="list-meta">Nama Lengkap:</span>
                    <span className="list-title">{selectedCardForModal.full_name}</span>
                  </div>
                  <div className="kv-row">
                    <span className="list-meta">Tipe Civitas:</span>
                    <span className="list-title">{selectedCardForModal.person_type}</span>
                  </div>
                  {(selectedCardForModal.nisn || selectedCardForModal.nip) && (
                    <div className="kv-row">
                      <span className="list-meta">{selectedCardForModal.nisn ? 'NISN:' : 'NIP:'}</span>
                      <span className="list-title">
                        {selectedCardForModal.nisn || selectedCardForModal.nip}
                      </span>
                    </div>
                  )}
                  {selectedCardForModal.class_name && (
                    <div className="kv-row">
                      <span className="list-meta">Rombel Kelas:</span>
                      <Badge category="data">{selectedCardForModal.class_name}</Badge>
                    </div>
                  )}
                  <div className="kv-row">
                    <span className="list-meta">Status Token:</span>
                    <Badge tone={selectedCardForModal.barcode_status === 'ACTIVE' ? 'success' : 'danger'}>
                      {selectedCardForModal.barcode_status}
                    </Badge>
                  </div>
                </div>

                <div className="field">
                  <span className="label">Token Barcode String (SSO Secret):</span>
                  <div className="kv-panel break-all select-all">
                    {selectedCardForModal.barcode_token}
                  </div>
                </div>
              </div>

              <div className="modal-foot">
                <Button
                  variant="secondary"
                  onClick={() => setSelectedCardForModal(null)}
                >
                  Tutup
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Modal Scanner / Verifikasi Barcode Real-Time via API */}
        {isScannerOpen && (
          <div className="modal-overlay print:hidden">
            <div className="modal" role="dialog" aria-modal="true" aria-labelledby="scanner-modal-head">
              <div className="modal-head">
                <div>
                  <div id="scanner-modal-head">Verifikasi Barcode Real-Time</div>
                  <div className="modal-subtitle">
                    Validasi token barcode langsung ke server SSO (<code>/api/barcode/resolve</code>).
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setIsScannerOpen(false)}
                  className="btn-icon"
                  aria-label="Tutup modal"
                >
                  <X size={16} weight="bold" aria-hidden="true" />
                </Button>
              </div>

              <div className="modal-body">
                <form onSubmit={handleResolveBarcode} className="space-y-4">
                  <div className="field">
                    <label className="label required" htmlFor="scan-token-input">
                      Masukkan / Tempel Token Barcode:
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="scan-token-input"
                        type="text"
                        required
                        placeholder="Contoh: PRAMBON-88E2F9..."
                        value={scanInputToken}
                        onChange={(e) => setScanInputToken(e.target.value)}
                        className="input flex-1"
                      />
                      <Button
                        type="submit"
                        variant="primary"
                        disabled={scanLoading}
                        loading={scanLoading}
                      >
                        {scanLoading ? 'Memeriksa…' : 'Validasi'}
                      </Button>
                    </div>
                  </div>

                  {scanError && (
                    <div className="alert alert-danger" role="alert">
                      <Warning size={16} weight="duotone" className="shrink-0" aria-hidden="true" />
                      <span>{scanError}</span>
                    </div>
                  )}

                  {scanResult && (
                    <div className="alert alert-success flex-col items-start gap-2">
                      <div className="flex items-center gap-2">
                        <CheckCircle size={16} weight="duotone" className="shrink-0" aria-hidden="true" />
                        <span className="list-title">Barcode Valid &amp; Terverifikasi</span>
                      </div>
                      <div className="space-y-1">
                        <p><strong>Nama:</strong> {scanResult.full_name}</p>
                        <p><strong>Tipe:</strong> {scanResult.person_type}</p>
                        {scanResult.nisn && <p><strong>NISN:</strong> {scanResult.nisn}</p>}
                        {scanResult.nip && <p><strong>NIP:</strong> {scanResult.nip}</p>}
                        {scanResult.class_name && <p><strong>Kelas / Rombel:</strong> {scanResult.class_name}</p>}
                        <p>
                          <strong>Status Barcode:</strong>{' '}
                          <Badge tone="success">{scanResult.barcode_status}</Badge>
                        </p>
                      </div>
                    </div>
                  )}
                </form>
              </div>

              <div className="modal-foot">
                <Button
                  variant="secondary"
                  onClick={() => setIsScannerOpen(false)}
                >
                  Tutup
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* ===================== MODAL CETAK & EKSPOR BARCODE SUPERADMIN ===================== */}
        {isPrintModalOpen && (
          <div className="modal-overlay print:hidden">
            <div className="modal modal-lg" role="dialog" aria-modal="true" aria-labelledby="print-modal-head">
              {/* Header Modal */}
              <div className="modal-head">
                <div className="flex items-center gap-3">
                  <div className="panel-head__icon" aria-hidden="true">
                    <Printer size={20} weight="duotone" />
                  </div>
                  <div>
                    <div id="print-modal-head">Cetak &amp; Ekspor Barcode Siswa (PDF)</div>
                    <div className="modal-subtitle">
                      Format Presisi A4 Portrait • 12 Kartu/Halaman • Bebas Terpotong
                    </div>
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setIsPrintModalOpen(false)}
                  className="btn-icon"
                  aria-label="Tutup modal"
                >
                  <X size={16} weight="bold" aria-hidden="true" />
                </Button>
              </div>

              {/* Konten Pilihan Cetak */}
              <div className="modal-body">
                <div className="field">
                  <span className="section-heading">
                    Pilih Data yang Akan Dicetak:
                  </span>
                  <div className="space-y-2 mt-1">
                    {/* Opsi 1: Seluruh Siswa di Semua Kelas */}
                    <div
                      onClick={() => setPrintScope('ALL_STUDENTS')}
                      className={`choice-card ${printScope === 'ALL_STUDENTS' ? 'is-active' : ''}`}
                    >
                      <div className="flex items-start gap-3 w-full">
                        <input
                          type="radio"
                          name="print_scope"
                          checked={printScope === 'ALL_STUDENTS'}
                          onChange={() => setPrintScope('ALL_STUDENTS')}
                          className="mt-1 cursor-pointer"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="list-title">
                              Seluruh Siswa (Semua Kelas dalam 1 File)
                            </span>
                            <Badge category="data">
                              {sortedStudents.length} Siswa
                            </Badge>
                          </div>
                          <p className="list-meta mt-1">
                            Mencetak barcode seluruh peserta didik dari kelas 7, 8, dan 9 ke dalam satu dokumen PDF siap cetak.
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Opsi 2: Per Rombel / Kelas Tertentu */}
                    <div
                      onClick={() => setPrintScope('BY_CLASS')}
                      className={`choice-card ${printScope === 'BY_CLASS' ? 'is-active' : ''}`}
                    >
                      <div className="flex items-start gap-3 w-full">
                        <input
                          type="radio"
                          name="print_scope"
                          checked={printScope === 'BY_CLASS'}
                          onChange={() => setPrintScope('BY_CLASS')}
                          className="mt-1 cursor-pointer"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="list-title">
                              Berdasarkan Rombel / Kelas Tertentu
                            </span>
                            {studentClasses.length > 0 && (
                              <Badge category="data">
                                {sortedStudents.filter((s) => (s.class_name || '').trim() === selectedPrintClass).length} Siswa
                              </Badge>
                            )}
                          </div>
                          <p className="list-meta mt-1">
                            Hanya mencetak barcode siswa pada rombel kelas tertentu.
                          </p>

                          {printScope === 'BY_CLASS' && (
                            <div className="mt-3 flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                              <span className="hint whitespace-nowrap">Pilih Kelas:</span>
                              <select
                                value={selectedPrintClass}
                                aria-label="Pilih kelas untuk dicetak"
                                onChange={(e) => setSelectedPrintClass(e.target.value)}
                                className="select w-auto"
                              >
                                {studentClasses.map((cls) => (
                                  <option key={cls} value={cls}>
                                    Kelas {cls} ({sortedStudents.filter((s) => (s.class_name || '').trim() === cls).length} Siswa)
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Opsi 3: Sesuai Filter / Pencarian Aktif */}
                    <div
                      onClick={() => setPrintScope('FILTERED')}
                      className={`choice-card ${printScope === 'FILTERED' ? 'is-active' : ''}`}
                    >
                      <div className="flex items-start gap-3 w-full">
                        <input
                          type="radio"
                          name="print_scope"
                          checked={printScope === 'FILTERED'}
                          onChange={() => setPrintScope('FILTERED')}
                          className="mt-1 cursor-pointer"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="list-title">
                              Sesuai Filter &amp; Pencarian Aktif di Layar
                            </span>
                            <Badge category="data">
                              {filteredPeople.length} Civitas
                            </Badge>
                          </div>
                          <p className="list-meta mt-1">
                            Mencetak data yang sedang aktif terfilter (Kategori: {roleFilter}, Rombel: {classFilter}{search ? `, Kata kunci: "${search}"` : ''}).
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Opsi Tata Letak & Pemisahan Lembar */}
                {printScope === 'ALL_STUDENTS' && (
                  <div className="kv-panel">
                    <label className="check items-start">
                      <input
                        type="checkbox"
                        checked={separatePagePerClass}
                        onChange={(e) => setSeparatePagePerClass(e.target.checked)}
                        className="mt-1"
                      />
                      <div>
                        <span className="list-title block">
                          Pisahkan Halaman Baru untuk Setiap Kelas
                        </span>
                        <p className="hint mt-1">
                          {separatePagePerClass
                            ? 'Aktif: Setiap rombel kelas selalu mulai di lembar baru sehingga sangat mudah dibagikan per wali kelas.'
                            : 'Non-aktif (Hemat Kertas): Kartu dicetak bersambung 12 kartu per lembar tanpa jeda halaman kosong per kelas.'}
                        </p>
                      </div>
                    </label>
                  </div>
                )}

                {/* Ringkasan & Spesifikasi Lembar Cetak */}
                <div className="alert alert-info flex-col items-stretch gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span>Total Data Akan Dicetak:</span>
                    <strong>{printSummary.count} Kartu Barcode</strong>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span>Estimasi Lembar Kertas A4:</span>
                    <strong>{printSummary.totalSheets} Halaman</strong>
                  </div>
                  <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                    <span className="hint">Layout: A4 Portrait • 3 Kolom × 4 Baris (12 Kartu/Halaman)</span>
                    <Badge tone="success">✓ 100% Anti-Terpotong</Badge>
                  </div>
                </div>
              </div>

              {/* Footer Modal */}
              <div className="modal-foot">
                <Button
                  variant="secondary"
                  onClick={() => setIsPrintModalOpen(false)}
                >
                  Batal
                </Button>
                <Button
                  variant="secondary"
                  disabled={isExportingExcel}
                  loading={isExportingExcel}
                  onClick={() => handleDownloadExcel()}
                  startIcon={<DownloadSimple size={16} weight="duotone" aria-hidden="true" />}
                >
                  {isExportingExcel ? 'Menyusun Excel...' : 'Download Excel (.xlsx)'}
                </Button>
                <Button
                  variant="primary"
                  disabled={isPreparingPrint}
                  loading={isPreparingPrint}
                  onClick={handleExecutePrint}
                  startIcon={<Printer size={16} weight="duotone" aria-hidden="true" />}
                >
                  Cetak Sekarang / Simpan PDF
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ===================== DEDICATED PRINT CONTAINER (ANTI-TERPOTONG & 1 FILE MULTI-KELAS) ===================== */}
      <div className="barcode-print-document">
        {activePrintSheets.map((sheetItems, sheetIdx) => (
          <div key={sheetIdx} className="barcode-print-sheet">
            <div className="barcode-print-grid">
              {sheetItems.map((person) => {
                const identifier = person.nisn ? `NISN: ${person.nisn}` : person.nip ? `NIP: ${person.nip}` : '';
                const metaLabel = person.class_name
                  ? `KELAS ${person.class_name.toUpperCase()}`
                  : person.person_type === 'GURU'
                  ? 'GURU PENGAMPU'
                  : person.person_type === 'TENAGA_KEPENDIDIKAN'
                  ? 'TENDIK / TU'
                  : 'SMPN 1 PRAMBON';

                return (
                  <div key={person.id} className="barcode-print-card">
                    <div className="print-card-name" title={person.full_name}>
                      {person.full_name}
                    </div>
                    <div className="print-card-meta">
                      {metaLabel}
                      {identifier ? ` • ${identifier}` : ''}
                    </div>
                    <div className="print-card-qr">
                      <img
                        src={getBarcodeImageUrl(person.id, 512)}
                        alt={`QR barcode ${person.full_name}`}
                        width={512}
                        height={512}
                        className="w-full h-full object-contain"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
