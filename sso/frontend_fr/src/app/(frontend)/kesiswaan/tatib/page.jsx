'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/features/auth/presentation/useAuth';
import { accountApiAdapter } from '@/lib/features/auth/infrastructure/accountApiAdapter';
import { schoolPeopleApi } from '@/lib/features/schoolPeopleApi';
import { getRole, isStudentRole } from '@/lib/access/portalAccess';
import {
  ACHIEVEMENT_LEVELS,
  VIOLATION_LEVELS,
  kesiswaanApi,
} from '@/lib/features/kesiswaan/kesiswaanApi';

function todayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function TatibDanPrestasiContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading } = useAuth();
  const initialTab = String(searchParams?.get('tab') || 'pelanggaran').toLowerCase();
  const [activeTab, setActiveTab] = useState(
    ['pelanggaran', 'katalog', 'prestasi'].includes(initialTab) ? initialTab : 'pelanggaran'
  );

  const [period, setPeriod] = useState({ year: '2026/2027', semester: 'GANJIL' });
  const [students, setStudents] = useState([]);
  const [categories, setCategories] = useState([]);
  const [violations, setViolations] = useState([]);
  const [achievements, setAchievements] = useState([]);
  const [summary, setSummary] = useState(null);

  const [studentQuery, setStudentQuery] = useState('');
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [classFilter, setClassFilter] = useState('');
  const [loadingData, setLoadingData] = useState(false);
  const [banner, setBanner] = useState(null);

  // Form Input Pelanggaran
  const [violForm, setViolForm] = useState({
    category_id: '',
    points: '',
    incident_date: todayIso(),
    description: '',
    action_taken: '',
  });

  // Form Katalog Pelanggaran
  const [catForm, setCatForm] = useState({
    code: '',
    category_name: '',
    level: 'RINGAN',
    default_points: 5,
    description: '',
  });

  // Form Prestasi Siswa
  const [achForm, setAchForm] = useState({
    title: '',
    level: 'KABUPATEN',
    rank_or_predicate: '',
    achieved_date: todayIso(),
    organizer: '',
    certificate_url: '',
    notes: '',
  });

  const role = getRole(user);
  const isSiswa = isStudentRole(role);
  const canManageDiscipline = [
    'GURU_BK',
    'BK',
    'KONSELOR',
    'GURU_TATIB',
    'TATIB',
    'TIM_TATIB',
    'KESISWAAN',
    'ADMIN_KESISWAAN',
    'WAKA_KESISWAAN',
    'SUPER_ADMIN',
    'ADMIN',
  ].includes(role);

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/login');
    }
  }, [loading, user, router]);

  useEffect(() => {
    if (!user || isSiswa) return;
    accountApiAdapter
      .getAcademicPeriod()
      .then((p) => {
        if (p?.year) setPeriod({ year: p.year, semester: p.semester || 'GANJIL' });
      })
      .catch(() => {});

    schoolPeopleApi
      .list('SISWA')
      .then((list) => {
        setStudents(Array.isArray(list) ? list.filter((s) => s && s.is_active !== false) : []);
      })
      .catch(() => {});
  }, [user, isSiswa]);

  const loadKesiswaanData = useCallback(async () => {
    if (!user || isSiswa) return;
    setLoadingData(true);
    try {
      const [catRes, violRes, achRes, sumRes] = await Promise.all([
        kesiswaanApi.listCategories(false),
        kesiswaanApi.listViolations({ className: classFilter }),
        kesiswaanApi.listAchievements({ className: classFilter }),
        kesiswaanApi.getDisciplineSummary(),
      ]);

      if (catRes?.success && Array.isArray(catRes.data)) {
        setCategories(catRes.data);
        if (catRes.data.length > 0 && !violForm.category_id) {
          setViolForm((p) => ({
            ...p,
            category_id: catRes.data[0].id,
            points: String(catRes.data[0].default_points),
          }));
        }
      }
      if (violRes?.success && Array.isArray(violRes.data)) setViolations(violRes.data);
      if (achRes?.success && Array.isArray(achRes.data)) setAchievements(achRes.data);
      if (sumRes?.success && sumRes.data) setSummary(sumRes.data);
    } finally {
      setLoadingData(false);
    }
  }, [user, isSiswa, classFilter, violForm.category_id]);

  useEffect(() => {
    loadKesiswaanData();
  }, [loadKesiswaanData]);

  const matchedStudents = useMemo(() => {
    const q = studentQuery.toLowerCase().trim();
    if (!q) return students.slice(0, 8);
    return students
      .filter((s) => {
        const name = String(s.full_name || '').toLowerCase();
        const nisn = String(s.nisn || '').toLowerCase();
        const token = String(s.barcode_token || '').toLowerCase();
        const cls = String(s.class_name || '').toLowerCase();
        return name.includes(q) || nisn.includes(q) || token.includes(q) || cls.includes(q);
      })
      .slice(0, 10);
  }, [students, studentQuery]);

  const classOptions = useMemo(
    () => [...new Set(students.map((s) => s.class_name).filter(Boolean))].sort(),
    [students]
  );

  const handleSelectStudent = (st) => {
    setSelectedStudent(st);
    setStudentQuery(`${st.full_name} (${st.class_name || '-'} · ${st.nisn || '-'})`);
  };

  const handleScanLookup = (e) => {
    if (e.key !== 'Enter') return;
    const exact = students.find(
      (s) =>
        String(s.barcode_token || '').toLowerCase() === studentQuery.trim().toLowerCase() ||
        String(s.nisn || '').toLowerCase() === studentQuery.trim().toLowerCase()
    );
    if (exact) {
      e.preventDefault();
      handleSelectStudent(exact);
    }
  };

  const handleRecordViolation = async (e) => {
    e.preventDefault();
    if (!canManageDiscipline || !selectedStudent || !violForm.category_id) return;
    setBanner(null);
    const res = await kesiswaanApi.recordViolation({
      academic_year: period.year,
      semester: period.semester,
      student_sso_id: selectedStudent.id,
      student_nisn: selectedStudent.nisn || '',
      student_name: selectedStudent.full_name,
      class_name: selectedStudent.class_name || '',
      category_id: violForm.category_id,
      points: violForm.points !== '' ? Number(violForm.points) : undefined,
      incident_date: violForm.incident_date,
      description: violForm.description,
      action_taken: violForm.action_taken,
    });
    if (res?.success && res.data) {
      const alert = res.data.threshold_alert;
      setBanner({
        type: alert?.notify_walas ? 'warning' : 'success',
        message: alert?.notify_walas
          ? `Pelanggaran dicatat. PERHATIAN WALI KELAS: Total poin ${selectedStudent.full_name} kini ${alert.total_points} (${alert.alert_title}).`
          : `Pelanggaran untuk ${selectedStudent.full_name} berhasil dicatat (Total poin: ${alert?.total_points || 0}).`,
      });
      setViolForm((p) => ({ ...p, description: '', action_taken: '' }));
      await loadKesiswaanData();
    } else {
      setBanner({
        type: 'error',
        message: res?.error?.message || 'Gagal mencatat pelanggaran siswa.',
      });
    }
  };

  const handleCreateCategory = async (e) => {
    e.preventDefault();
    if (!canManageDiscipline) return;
    setBanner(null);
    const res = await kesiswaanApi.createCategory({
      ...catForm,
      default_points: Number(catForm.default_points || 0),
    });
    if (res?.success) {
      setBanner({ type: 'success', message: `Jenis pelanggaran "${catForm.category_name}" ditambahkan ke katalog.` });
      setCatForm({ code: '', category_name: '', level: 'RINGAN', default_points: 5, description: '' });
      await loadKesiswaanData();
    } else {
      setBanner({ type: 'error', message: res?.error?.message || 'Gagal menyimpan kategori pelanggaran.' });
    }
  };

  const handleRecordAchievement = async (e) => {
    e.preventDefault();
    if (!selectedStudent || !achForm.title.trim()) return;
    setBanner(null);
    const res = await kesiswaanApi.recordAchievement({
      academic_year: period.year,
      semester: period.semester,
      student_sso_id: selectedStudent.id,
      student_nisn: selectedStudent.nisn || '',
      student_name: selectedStudent.full_name,
      class_name: selectedStudent.class_name || '',
      ...achForm,
    });
    if (res?.success) {
      setBanner({
        type: 'success',
        message: `Prestasi "${achForm.title}" untuk ${selectedStudent.full_name} telah diterbitkan ke Portal Siswa.`,
      });
      setAchForm({
        title: '',
        level: 'KABUPATEN',
        rank_or_predicate: '',
        achieved_date: todayIso(),
        organizer: '',
        certificate_url: '',
        notes: '',
      });
      await loadKesiswaanData();
    } else {
      setBanner({ type: 'error', message: res?.error?.message || 'Gagal menyimpan prestasi siswa.' });
    }
  };

  if (loading || !user) {
    return <div className="p-8 text-center text-xs text-[#667085]">Memuat modul Kesiswaan...</div>;
  }

  if (isSiswa) {
    return (
      <div className="max-w-lg mx-auto rounded-[16px] border border-[#E5E7EB] bg-white p-6 text-center space-y-3">
        <h2 className="text-base font-bold text-[#172033]">Akses Khusus Staf &amp; Pembina Kesiswaan</h2>
        <p className="text-xs text-[#667085]">Silakan lihat catatan poin dan prestasimu langsung di Portal Khusus Siswa.</p>
        <Link href="/siswa?tab=pelanggaran" className="inline-block px-4 py-2 rounded-[8px] bg-[#4B3B78] text-xs font-bold text-white">
          Buka Portal Siswa
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <section className="rounded-[16px] border border-[#E5E7EB] bg-white p-5 sm:p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#EDEAF5] text-[#30264F] border border-[#B9B0D2]">
              Layanan Kesiswaan (presdig_kesiswaan)
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#F8F9FC] text-[#667085] border border-[#E5E7EB]">
              T.A {period.year} · Semester {period.semester}
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#172033]">
            Tata Tertib, Katalog Poin BK/Tatib, &amp; Prestasi Siswa
          </h1>
          <p className="text-xs text-[#667085]">
            Guru BK &amp; Tim Tata Tertib mengelola katalog jenis pelanggaran serta mencatat pelanggaran &amp; prestasi via Nama, NISN, atau Scan QR Barcode Siswa.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 shrink-0">
          {[
            { key: 'pelanggaran', label: 'Catat Pelanggaran' },
            { key: 'katalog', label: `Katalog Poin (${categories.length})` },
            { key: 'prestasi', label: `Prestasi Siswa (${achievements.length})` },
          ].map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setActiveTab(t.key)}
              className={`px-3.5 py-2 rounded-[8px] text-xs font-bold cursor-pointer ${
                activeTab === t.key
                  ? 'bg-[#4B3B78] text-white'
                  : 'bg-[#F8F9FC] text-[#667085] border border-[#E5E7EB]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </section>

      {banner && (
        <div
          className={`rounded-[12px] border px-4 py-3 text-xs font-semibold flex items-center justify-between gap-3 ${
            banner.type === 'success'
              ? 'border-[#A9D8BC] bg-[#F7FCF9] text-[#1C5038]'
              : banner.type === 'warning'
              ? 'border-[#F9DD82] bg-[#FFF6D6] text-[#5C4305]'
              : 'border-[#E6B8B3] bg-[#FFF9F8] text-[#C0392B]'
          }`}
        >
          <span>{banner.message}</span>
          <button type="button" onClick={() => setBanner(null)} className="underline text-[11px] font-bold cursor-pointer">
            Tutup
          </button>
        </div>
      )}

      {/* KPI Summary */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-[12px] border border-[#E5E7EB] bg-white p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase text-[#667085]">Kategori Katalog Aktif</p>
          <p className="text-2xl font-bold text-[#172033] mt-1">{summary?.total_categories ?? categories.length}</p>
        </div>
        <div className="rounded-[12px] border border-[#E6B8B3] bg-[#FFF9F8] p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase text-[#C0392B]">Total Pelanggaran</p>
          <p className="text-2xl font-bold text-[#C0392B] mt-1">{summary?.total_violations ?? violations.length}</p>
        </div>
        <div className="rounded-[12px] border border-[#F9DD82] bg-[#FFF6D6] p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase text-[#5C4305]">Akumulasi Poin Sekolah</p>
          <p className="text-2xl font-bold text-[#5C4305] mt-1">{summary?.total_points ?? 0}</p>
        </div>
        <div className="rounded-[12px] border border-[#A9D8BC] bg-[#F7FCF9] p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase text-[#1C5038]">Prestasi Terverifikasi</p>
          <p className="text-2xl font-bold text-[#2E7D5B] mt-1">{summary?.total_achievements ?? achievements.length}</p>
        </div>
      </section>

      {/* Pemilih Siswa Cepat (Nama / NISN / QR Token) untuk Tab Pelanggaran & Prestasi */}
      {(activeTab === 'pelanggaran' || activeTab === 'prestasi') && (
        <section className="rounded-[12px] border border-[#B9B0D2] bg-[#FAF9FD] p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-xs font-bold text-[#30264F]">
                Cari Siswa (Nama / NISN / Scan QR Barcode)
              </h2>
              <p className="text-[11px] text-[#667085]">
                Scan Kartu QR Siswa atau ketik nama/NISN untuk memilih siswa sebelum menyimpan catatan.
              </p>
            </div>
            {selectedStudent && (
              <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-[#4B3B78] text-white">
                Terpilih: {selectedStudent.full_name} ({selectedStudent.class_name || '-'})
              </span>
            )}
          </div>
          <input
            type="text"
            value={studentQuery}
            onChange={(e) => setStudentQuery(e.target.value)}
            onKeyDown={handleScanLookup}
            placeholder="Scan barcode token atau ketik Nama / NISN / Kelas siswa..."
            className="w-full rounded-[8px] border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-semibold"
          />
          {studentQuery.trim() !== '' && (
            <div className="flex flex-wrap gap-1.5">
              {matchedStudents.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => handleSelectStudent(st)}
                  className={`px-2.5 py-1 rounded-[8px] border text-[11px] font-semibold cursor-pointer ${
                    selectedStudent?.id === st.id
                      ? 'border-[#4B3B78] bg-[#4B3B78] text-white'
                      : 'border-[#E5E7EB] bg-white text-[#172033] hover:border-[#4B3B78]'
                  }`}
                >
                  {st.full_name} ({st.class_name || '-'} · {st.nisn || '-'})
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 1: CATAT & RIWAYAT PELANGGARAN */}
      {activeTab === 'pelanggaran' && (
        <div className="space-y-5">
          {canManageDiscipline ? (
            <form onSubmit={handleRecordViolation} className="rounded-[12px] border border-[#E5E7EB] bg-white p-5 shadow-xs space-y-4">
              <h2 className="text-sm font-bold text-[#172033]">Input Pelanggaran Siswa</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="lg:col-span-2">
                  <label className="block text-[11px] font-bold text-[#667085] uppercase mb-1">
                    Jenis Pelanggaran (Dari Katalog BK/Tatib)
                  </label>
                  <select
                    required
                    value={violForm.category_id}
                    onChange={(e) => {
                      const cat = categories.find((c) => c.id === e.target.value);
                      setViolForm((p) => ({
                        ...p,
                        category_id: e.target.value,
                        points: cat ? String(cat.default_points) : p.points,
                      }));
                    }}
                    className="w-full rounded-[8px] border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-semibold"
                  >
                    {categories.length === 0 ? (
                      <option value="">Buat kategori dulu di Tab Katalog Poin</option>
                    ) : (
                      categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          [{c.level}] {c.category_name} ({c.default_points} Poin)
                        </option>
                      ))
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#667085] uppercase mb-1">Poin</label>
                  <input
                    type="number"
                    min="0"
                    value={violForm.points}
                    onChange={(e) => setViolForm((p) => ({ ...p, points: e.target.value }))}
                    className="w-full rounded-[8px] border border-[#E5E7EB] px-3 py-2 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#667085] uppercase mb-1">Tanggal Kejadian</label>
                  <input
                    type="date"
                    value={violForm.incident_date}
                    onChange={(e) => setViolForm((p) => ({ ...p, incident_date: e.target.value }))}
                    className="w-full rounded-[8px] border border-[#E5E7EB] px-3 py-2 text-xs font-semibold"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={violForm.description}
                  onChange={(e) => setViolForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Kronologi singkat kejadian..."
                  className="rounded-[8px] border border-[#E5E7EB] px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  value={violForm.action_taken}
                  onChange={(e) => setViolForm((p) => ({ ...p, action_taken: e.target.value }))}
                  placeholder="Tindak lanjut / pembinaan awal..."
                  className="rounded-[8px] border border-[#E5E7EB] px-3 py-2 text-xs"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={!selectedStudent || !violForm.category_id}
                  className="px-4 py-2 rounded-[8px] bg-[#4B3B78] text-xs font-bold text-white hover:bg-[#3D2E66] disabled:opacity-50 cursor-pointer"
                >
                  Simpan Catatan Pelanggaran
                </button>
              </div>
            </form>
          ) : (
            <div className="rounded-[12px] border border-[#A8CBDD] bg-[#E4F1F8]/60 px-4 py-3 text-xs font-semibold text-[#183A4B]">
              Mode Pantau: Penambahan katalog dan poin pelanggaran hanya dapat dilakukan oleh Guru BK atau Tim Tata Tertib.
            </div>
          )}

          <section className="rounded-[12px] border border-[#E5E7EB] bg-white p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#172033]">Riwayat Pelanggaran Tata Tertib</h2>
              <select
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                className="rounded-[8px] border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-semibold"
              >
                <option value="">Semua Kelas</option>
                {classOptions.map((cls) => (
                  <option key={cls} value={cls}>Kelas {cls}</option>
                ))}
              </select>
            </div>
            <div className="overflow-x-auto rounded-[10px] border border-[#E5E7EB]">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-[#F8F9FC] text-[#667085] border-b border-[#E5E7EB]">
                  <tr>
                    <th className="px-3 py-2.5 font-bold">Tanggal</th>
                    <th className="px-3 py-2.5 font-bold">Siswa &amp; Kelas</th>
                    <th className="px-3 py-2.5 font-bold">Pelanggaran</th>
                    <th className="px-3 py-2.5 font-bold text-center">Poin</th>
                    <th className="px-3 py-2.5 font-bold">Tindak Lanjut &amp; Pencatat</th>
                    {canManageDiscipline && <th className="px-3 py-2.5 font-bold text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {loadingData ? (
                    <tr><td colSpan={6} className="px-4 py-10 text-center text-[#667085]">Memuat data...</td></tr>
                  ) : violations.length === 0 ? (
                    <tr><td colSpan={6} className="px-4 py-10 text-center text-[#667085]">Belum ada catatan pelanggaran siswa.</td></tr>
                  ) : (
                    violations.map((v) => (
                      <tr key={v.id} className="hover:bg-[#FAF9FD]">
                        <td className="px-3 py-2.5 font-mono text-[#667085]">{v.incident_date}</td>
                        <td className="px-3 py-2.5">
                          <div className="font-bold text-[#172033]">{v.student_name}</div>
                          <div className="text-[11px] text-[#667085]">Kelas {v.class_name || '-'} · NISN {v.student_nisn || '-'}</div>
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="font-semibold text-[#172033]">{v.category_name}</span>
                          {v.description && <p className="text-[11px] text-[#667085]">{v.description}</p>}
                        </td>
                        <td className="px-3 py-2.5 text-center font-bold text-[#C0392B]">+{v.points}</td>
                        <td className="px-3 py-2.5 text-[11px] text-[#667085]">
                          {v.action_taken || '-'} · {v.recorded_by_name || 'BK/Tatib'}
                        </td>
                        {canManageDiscipline && (
                          <td className="px-3 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={async () => {
                                await kesiswaanApi.deleteViolation(v.id);
                                await loadKesiswaanData();
                              }}
                              className="text-xs font-bold text-[#C0392B] hover:underline cursor-pointer"
                            >
                              Hapus
                            </button>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: KATALOG JENIS & POIN PELANGGARAN */}
      {activeTab === 'katalog' && (
        <div className="space-y-5">
          {canManageDiscipline && (
            <form onSubmit={handleCreateCategory} className="rounded-[12px] border border-[#E5E7EB] bg-white p-5 shadow-xs space-y-4">
              <h2 className="text-sm font-bold text-[#172033]">Tambah Jenis Pelanggaran ke Katalog (Guru BK / Tatib)</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <input
                  type="text"
                  required
                  value={catForm.code}
                  onChange={(e) => setCatForm((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
                  placeholder="Kode (mis. TELAT_APEL)"
                  className="rounded-[8px] border border-[#E5E7EB] px-3 py-2 text-xs font-mono font-bold"
                />
                <input
                  type="text"
                  required
                  value={catForm.category_name}
                  onChange={(e) => setCatForm((p) => ({ ...p, category_name: e.target.value }))}
                  placeholder="Nama Pelanggaran"
                  className="rounded-[8px] border border-[#E5E7EB] px-3 py-2 text-xs"
                />
                <select
                  value={catForm.level}
                  onChange={(e) => setCatForm((p) => ({ ...p, level: e.target.value }))}
                  className="rounded-[8px] border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-semibold"
                >
                  {VIOLATION_LEVELS.map((lv) => (
                    <option key={lv.code} value={lv.code}>{lv.label}</option>
                  ))}
                </select>
                <input
                  type="number"
                  min="0"
                  required
                  value={catForm.default_points}
                  onChange={(e) => setCatForm((p) => ({ ...p, default_points: e.target.value }))}
                  placeholder="Bobot Poin"
                  className="rounded-[8px] border border-[#E5E7EB] px-3 py-2 text-xs font-bold"
                />
              </div>
              <div className="flex justify-end">
                <button type="submit" className="px-4 py-2 rounded-[8px] bg-[#4B3B78] text-xs font-bold text-white cursor-pointer">
                  Tambahkan ke Katalog
                </button>
              </div>
            </form>
          )}

          <section className="rounded-[12px] border border-[#E5E7EB] bg-white p-5 shadow-xs">
            <div className="overflow-x-auto rounded-[10px] border border-[#E5E7EB]">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-[#F8F9FC] text-[#667085] border-b border-[#E5E7EB]">
                  <tr>
                    <th className="px-3 py-2.5 font-bold">Kode</th>
                    <th className="px-3 py-2.5 font-bold">Jenis Pelanggaran</th>
                    <th className="px-3 py-2.5 font-bold text-center">Kategori</th>
                    <th className="px-3 py-2.5 font-bold text-center">Poin Default</th>
                    <th className="px-3 py-2.5 font-bold">Dikelola Oleh</th>
                    {canManageDiscipline && <th className="px-3 py-2.5 font-bold text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {categories.length === 0 ? (
                    <tr><td colSpan={6} className="px-4 py-10 text-center text-[#667085]">Katalog pelanggaran masih kosong. Guru BK/Tatib dapat mengisi jenis pelanggaran secara mandiri.</td></tr>
                  ) : (
                    categories.map((c) => {
                      const lvMeta = VIOLATION_LEVELS.find((l) => l.code === c.level) || VIOLATION_LEVELS[0];
                      return (
                        <tr key={c.id} className="hover:bg-[#FAF9FD]">
                          <td className="px-3 py-2.5 font-mono font-bold text-[#4B3B78]">{c.code}</td>
                          <td className="px-3 py-2.5 font-semibold text-[#172033]">{c.category_name}</td>
                          <td className="px-3 py-2.5 text-center">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${lvMeta.badgeClass}`}>
                              {c.level}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-center font-bold text-[#C0392B]">{c.default_points}</td>
                          <td className="px-3 py-2.5 text-[#667085]">{c.managed_by_name || 'Guru BK/Tatib'}</td>
                          {canManageDiscipline && (
                            <td className="px-3 py-2.5 text-right">
                              <button
                                type="button"
                                onClick={async () => {
                                  await kesiswaanApi.deleteCategory(c.id);
                                  await loadKesiswaanData();
                                }}
                                className="text-xs font-bold text-[#C0392B] hover:underline cursor-pointer"
                              >
                                Hapus
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: CATATAN PRESTASI SISWA */}
      {activeTab === 'prestasi' && (
        <div className="space-y-5">
          <form onSubmit={handleRecordAchievement} className="rounded-[12px] border border-[#E5E7EB] bg-white p-5 shadow-xs space-y-4">
            <h2 className="text-sm font-bold text-[#172033]">Catat Prestasi Akademik / Non-Akademik Siswa</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <input
                type="text"
                required
                value={achForm.title}
                onChange={(e) => setAchForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="Judul Lomba / Penghargaan"
                className="lg:col-span-2 rounded-[8px] border border-[#E5E7EB] px-3 py-2 text-xs font-semibold"
              />
              <select
                value={achForm.level}
                onChange={(e) => setAchForm((p) => ({ ...p, level: e.target.value }))}
                className="rounded-[8px] border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-semibold"
              >
                {ACHIEVEMENT_LEVELS.map((lv) => (
                  <option key={lv} value={lv}>{lv}</option>
                ))}
              </select>
              <input
                type="text"
                value={achForm.rank_or_predicate}
                onChange={(e) => setAchForm((p) => ({ ...p, rank_or_predicate: e.target.value }))}
                placeholder="Peringkat (mis. Juara 1)"
                className="rounded-[8px] border border-[#E5E7EB] px-3 py-2 text-xs"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="date"
                value={achForm.achieved_date}
                onChange={(e) => setAchForm((p) => ({ ...p, achieved_date: e.target.value }))}
                className="rounded-[8px] border border-[#E5E7EB] px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={achForm.organizer}
                onChange={(e) => setAchForm((p) => ({ ...p, organizer: e.target.value }))}
                placeholder="Penyelenggara"
                className="rounded-[8px] border border-[#E5E7EB] px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={achForm.notes}
                onChange={(e) => setAchForm((p) => ({ ...p, notes: e.target.value }))}
                placeholder="Catatan singkat (opsional)"
                className="rounded-[8px] border border-[#E5E7EB] px-3 py-2 text-xs"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={!selectedStudent || !achForm.title.trim()}
                className="px-4 py-2 rounded-[8px] bg-[#4B3B78] text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
              >
                Simpan Prestasi Siswa
              </button>
            </div>
          </form>

          <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {achievements.length === 0 ? (
              <div className="md:col-span-2 rounded-[12px] border border-dashed border-[#F9DD82] bg-[#FFFDF4] p-8 text-center text-xs text-[#667085]">
                Belum ada catatan prestasi terverifikasi.
              </div>
            ) : (
              achievements.map((a) => (
                <div key={a.id} className="rounded-[12px] border border-[#E5E7EB] bg-white p-4 shadow-xs space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#FFF6D6] text-[#5C4305] border border-[#F9DD82]">
                      {a.level} {a.rank_or_predicate ? `· ${a.rank_or_predicate}` : ''}
                    </span>
                    <span className="text-[11px] font-mono text-[#667085]">{a.achieved_date}</span>
                  </div>
                  <h3 className="text-sm font-bold text-[#172033]">{a.title}</h3>
                  <p className="text-xs font-semibold text-[#4B3B78]">
                    {a.student_name} (Kelas {a.class_name || '-'})
                  </p>
                  <p className="text-[11px] text-[#667085]">
                    Penyelenggara: {a.organizer || '-'} · Verifikator: {a.verified_by_name || 'Guru'}
                  </p>
                </div>
              ))
            )}
          </section>
        </div>
      )}
    </div>
  );
}

export default function TatibDanPrestasiPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs text-[#667085]">Memuat halaman Tata Tertib &amp; Prestasi...</div>}>
      <TatibDanPrestasiContent />
    </Suspense>
  );
}
