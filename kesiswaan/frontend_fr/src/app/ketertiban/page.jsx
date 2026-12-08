'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import AppShell, { useKesiswaanAuth } from '@/components/AppShell';
import ConfirmModal from '@/components/ConfirmModal';
import LoadingSkeleton from '@/components/LoadingSkeleton';
import Toast from '@/components/Toast';
import {
  ACHIEVEMENT_LEVELS,
  VIOLATION_LEVELS,
  kesiswaanApi,
} from '@/lib/kesiswaanApi';
import {
  buildSsoLoginUrl,
  canManageDiscipline,
  canRecordAchievement,
  isStudentRole,
} from '@/lib/tokenStorage';

function todayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function levelBadge(level) {
  const found = VIOLATION_LEVELS.find((l) => l.code === String(level || '').toUpperCase());
  return found ? found.badgeClass : 'bg-[#F8F9FC] text-[#172033] border-[#E5E7EB]';
}

function KetertibanContent() {
  const searchParams = useSearchParams();
  const { user, role, period, loading } = useKesiswaanAuth();
  const initialTab = String(searchParams?.get('tab') || 'pelanggaran').toLowerCase();
  const [activeTab, setActiveTab] = useState(
    ['pelanggaran', 'katalog', 'prestasi'].includes(initialTab) ? initialTab : 'pelanggaran'
  );

  const isSiswa = isStudentRole(role);
  const canManage = canManageDiscipline(role);
  const canAchieve = canRecordAchievement(role);

  const [students, setStudents] = useState([]);
  const [categories, setCategories] = useState([]);
  const [violations, setViolations] = useState([]);
  const [achievements, setAchievements] = useState([]);
  const [summary, setSummary] = useState(null);
  const [myViolations, setMyViolations] = useState({ total_points: 0, threshold_alert: null, violations: [] });
  const [myAchievements, setMyAchievements] = useState([]);

  const [studentQuery, setStudentQuery] = useState('');
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [manualStudent, setManualStudent] = useState({ id: '', nisn: '', name: '', class_name: '' });
  const [classFilter, setClassFilter] = useState('');
  const [loadingData, setLoadingData] = useState(false);
  const [banner, setBanner] = useState(null);
  const [deleteRequest, setDeleteRequest] = useState(null);

  const [violForm, setViolForm] = useState({
    category_id: '',
    points: '',
    incident_date: todayIso(),
    description: '',
    action_taken: '',
  });

  const [catForm, setCatForm] = useState({
    code: '',
    category_name: '',
    level: 'RINGAN',
    default_points: 5,
    description: '',
  });

  const [achForm, setAchForm] = useState({
    title: '',
    level: 'KABUPATEN',
    rank_or_predicate: '',
    achieved_date: todayIso(),
    organizer: '',
    certificate_url: '',
    notes: '',
  });

  useEffect(() => {
    if (!user || isSiswa) return;
    kesiswaanApi
      .listSchoolPeople('SISWA')
      .then((list) => {
        setStudents(Array.isArray(list) ? list.filter((s) => s && s.is_active !== false) : []);
      })
      .catch(() => {});
  }, [user, isSiswa]);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoadingData(true);
    try {
      if (isSiswa) {
        const [vRes, aRes, cRes] = await Promise.all([
          kesiswaanApi.getMyViolations({ nisn: user.nisn || '' }),
          kesiswaanApi.getMyAchievements({ nisn: user.nisn || '' }),
          kesiswaanApi.listCategories(true),
        ]);
        if (vRes?.success && vRes.data) setMyViolations(vRes.data);
        if (aRes?.success && Array.isArray(aRes.data)) setMyAchievements(aRes.data);
        if (cRes?.success && Array.isArray(cRes.data)) setCategories(cRes.data);
        return;
      }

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
    loadData();
  }, [loadData]);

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

  const effectiveStudent = selectedStudent
    ? {
        id: selectedStudent.id,
        nisn: selectedStudent.nisn || '',
        name: selectedStudent.full_name,
        class_name: selectedStudent.class_name || '',
      }
    : manualStudent.name.trim()
      ? manualStudent
      : null;

  const handleSelectStudent = (st) => {
    setSelectedStudent(st);
    setStudentQuery(`${st.full_name} (${st.class_name || '-'} · ${st.nisn || '-'})`);
  };

  const handleRecordViolation = async (e) => {
    e.preventDefault();
    if (!canManage || !effectiveStudent || !violForm.category_id) return;
    setBanner(null);
    const res = await kesiswaanApi.recordViolation({
      academic_year: period.academicYear,
      semester: period.semester,
      student_sso_id: effectiveStudent.id || `nisn:${effectiveStudent.nisn}`,
      student_nisn: effectiveStudent.nisn || '',
      student_name: effectiveStudent.name,
      class_name: effectiveStudent.class_name || '',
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
          ? `Pelanggaran dicatat. PERINGATAN WALI KELAS: Total poin ${effectiveStudent.name} kini ${alert.total_points} (${alert.alert_title}).`
          : `Pelanggaran untuk ${effectiveStudent.name} berhasil dicatat (Total poin: ${alert?.total_points || 0}).`,
      });
      setViolForm((p) => ({ ...p, description: '', action_taken: '' }));
      await loadData();
    } else {
      setBanner({ type: 'error', message: res?.error?.message || 'Gagal mencatat pelanggaran siswa.' });
    }
  };

  const handleDeleteViolation = async (id) => {
    const res = await kesiswaanApi.deleteViolation(id);
    if (res?.success) {
      setBanner({ type: 'success', message: 'Catatan pelanggaran dihapus.' });
      await loadData();
    } else {
      setBanner({ type: 'error', message: res?.error?.message || 'Gagal menghapus pelanggaran.' });
    }
  };

  const handleCreateCategory = async (e) => {
    e.preventDefault();
    if (!canManage) return;
    setBanner(null);
    const res = await kesiswaanApi.createCategory({
      ...catForm,
      default_points: Number(catForm.default_points || 0),
    });
    if (res?.success) {
      setBanner({ type: 'success', message: `Jenis pelanggaran "${catForm.category_name}" ditambahkan ke katalog.` });
      setCatForm({ code: '', category_name: '', level: 'RINGAN', default_points: 5, description: '' });
      await loadData();
    } else {
      setBanner({ type: 'error', message: res?.error?.message || 'Gagal menyimpan kategori.' });
    }
  };

  const handleDeleteCategory = async (id) => {
    const res = await kesiswaanApi.deleteCategory(id);
    if (res?.success) {
      setBanner({ type: 'success', message: 'Kategori katalog dihapus.' });
      await loadData();
    } else {
      setBanner({ type: 'error', message: res?.error?.message || 'Kategori tidak dapat dihapus karena masih digunakan.' });
    }
  };

  const handleRecordAchievement = async (e) => {
    e.preventDefault();
    if (!canAchieve || !effectiveStudent || !achForm.title.trim()) return;
    setBanner(null);
    const res = await kesiswaanApi.recordAchievement({
      academic_year: period.academicYear,
      semester: period.semester,
      student_sso_id: effectiveStudent.id || `nisn:${effectiveStudent.nisn}`,
      student_nisn: effectiveStudent.nisn || '',
      student_name: effectiveStudent.name,
      class_name: effectiveStudent.class_name || '',
      ...achForm,
    });
    if (res?.success) {
      setBanner({ type: 'success', message: `Prestasi "${achForm.title}" untuk ${effectiveStudent.name} berhasil disimpan.` });
      setAchForm({
        title: '',
        level: 'KABUPATEN',
        rank_or_predicate: '',
        achieved_date: todayIso(),
        organizer: '',
        certificate_url: '',
        notes: '',
      });
      await loadData();
    } else {
      setBanner({ type: 'error', message: res?.error?.message || 'Gagal menyimpan prestasi.' });
    }
  };

  const handleDeleteAchievement = async (id) => {
    const res = await kesiswaanApi.deleteAchievement(id);
    if (res?.success) {
      setBanner({ type: 'success', message: 'Catatan prestasi dihapus.' });
      await loadData();
    } else {
      setBanner({ type: 'error', message: res?.error?.message || 'Gagal menghapus prestasi.' });
    }
  };

  const handleConfirmDelete = async () => {
    const request = deleteRequest;
    setDeleteRequest(null);
    if (!request) return;

    if (request.type === 'violation') await handleDeleteViolation(request.id);
    if (request.type === 'category') await handleDeleteCategory(request.id);
    if (request.type === 'achievement') await handleDeleteAchievement(request.id);
  };

  if (loading) {
    return <LoadingSkeleton label="Memuat modul Ketertiban &amp; Prestasi..." />;
  }

  if (!user) {
    return (
      <div className="kesiswaan-page max-w-lg mx-auto rounded-2xl border border-[#E5E7EB] bg-white p-6 text-center space-y-3">
        <h2 className="text-base font-bold text-[#172033]">Autentikasi Diperlukan</h2>
        <p className="text-xs text-[#667085]">Silakan masuk melalui SSO Spenspra untuk mengakses layanan Ketertiban &amp; Prestasi.</p>
        <a
          href={buildSsoLoginUrl('/ketertiban')}
          className="inline-block px-4 py-2 rounded-lg bg-[#4B3B78] text-xs font-bold text-white"
        >
          Masuk dengan Akun SSO →
        </a>
      </div>
    );
  }

  if (isSiswa) {
    const alert = myViolations.threshold_alert;
    return (
      <div className="kesiswaan-page space-y-6">
        <section className="rounded-2xl border border-[#E5E7EB] bg-white p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#EDEAF5] text-[#30264F] border border-[#B9B0D2] mb-1">
                Portal Siswa · Ketertiban &amp; Prestasi
              </span>
              <h1 className="text-xl font-bold text-[#172033]">
                Catatan Kedisiplinan &amp; Prestasi — {user.name || user.username}
              </h1>
              <p className="text-xs text-[#667085]">Kelas {user.class_name || '-'} · NISN {user.nisn || '-'}</p>
            </div>
            <Link
              href="/bk/konseling"
              className="px-4 py-2 rounded-lg bg-[#4F8FBB] text-xs font-bold text-white hover:bg-[#3A759E]"
            >
              Butuh Bimbingan? Chat AI / Booking BK →
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
            <div className="rounded-[10px] border border-[#E5E7EB] bg-[#F8F9FC] p-3.5">
              <p className="text-[11px] text-[#667085]">Akumulasi Poin Pelanggaran</p>
              <p className="text-2xl font-bold text-[#172033]">{myViolations.total_points || 0}</p>
            </div>
            <div className="rounded-[10px] border border-[#E5E7EB] bg-[#F8F9FC] p-3.5">
              <p className="text-[11px] text-[#667085]">Status Ambang Batas</p>
              <p className="text-sm font-bold text-[#4B3B78] mt-1">{alert?.alert_title || 'Aman / Tertib'}</p>
            </div>
            <div className="rounded-[10px] border border-[#E5E7EB] bg-[#F7FCF9] p-3.5">
              <p className="text-[11px] text-[#2E7D5B]">Total Prestasi Tercatat</p>
              <p className="text-2xl font-bold text-[#2E7D5B]">{myAchievements.length}</p>
            </div>
          </div>
        </section>

        <section className="rounded-[14px] border border-[#E5E7EB] bg-white p-5 space-y-3">
          <h2 className="text-sm font-bold text-[#172033]">Riwayat Pelanggaran Saya</h2>
          {(myViolations.violations || []).length === 0 ? (
            <p className="text-xs text-[#2E7D5B] bg-[#F7FCF9] border border-[#B8DEC9] rounded-lg p-3">
              Belum ada catatan pelanggaran pada semester ini. Pertahankan sikap tertibmu!
            </p>
          ) : (
            <div className="space-y-2">
              {(myViolations.violations || []).map((v) => (
                <div key={v.id} className="rounded-[10px] border border-[#E5E7EB] p-3 flex flex-wrap justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-[#172033]">{v.category_name}</p>
                    <p className="text-[11px] text-[#667085]">{v.incident_date} · {v.description || '-'}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${levelBadge(v.level)}`}>{v.level}</span>
                    <span className="text-xs font-bold text-[#C0392B]">+{v.points} poin</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-[14px] border border-[#E5E7EB] bg-white p-5 space-y-3">
          <h2 className="text-sm font-bold text-[#172033]">Daftar Prestasi Saya</h2>
          {myAchievements.length === 0 ? (
            <p className="text-xs text-[#667085]">Belum ada catatan prestasi yang diterbitkan.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {myAchievements.map((a) => (
                <div key={a.id} className="rounded-[10px] border border-[#B8DEC9] bg-[#F7FCF9] p-3.5 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white text-[#2E7D5B] border border-[#B8DEC9]">{a.level}</span>
                    <span className="text-[11px] text-[#667085]">{a.achieved_date}</span>
                  </div>
                  <p className="text-xs font-bold text-[#172033]">{a.title}</p>
                  <p className="text-[11px] text-[#667085]">{a.rank_or_predicate || '-'} · {a.organizer || '-'}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="kesiswaan-page space-y-6 pb-8">
      <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 sm:p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-2xl font-bold text-[#172033]">
            Ketertiban, Katalog Poin, &amp; Prestasi Siswa
          </h1>
          <p className="text-xs text-[#667085]">
            Periode Aktif: T.A {period.year || period.academicYear} ({period.semester}) · Hak kelola: {canManage ? 'Penuh (BK/Ketertiban/Kesiswaan/Admin)' : 'Baca & Input Prestasi'}
          </p>
        </div>
        {summary && (
          <div className="flex flex-wrap gap-2">
            <div className="px-3 py-2 rounded-[10px] bg-[#FFF9F8] border border-[#E6B8B3] text-xs">
              <span className="text-[#667085]">Total Kasus: </span>
              <strong className="text-[#C0392B]">{summary.total_violations || 0}</strong>
            </div>
            <div className="px-3 py-2 rounded-[10px] bg-[#FFF6D6] border border-[#F9DD82] text-xs">
              <span className="text-[#5C4305]">Siswa Poin &gt;= 25: </span>
              <strong className="text-[#5C4305]">{summary.warning_students_count || 0}</strong>
            </div>
            <div className="px-3 py-2 rounded-[10px] bg-[#F7FCF9] border border-[#B8DEC9] text-xs">
              <span className="text-[#2E7D5B]">Total Prestasi: </span>
              <strong className="text-[#2E7D5B]">{summary.total_achievements || 0}</strong>
            </div>
          </div>
        )}
      </section>

      <Toast banner={banner} onClose={setBanner} />
      <ConfirmModal
        open={deleteRequest !== null}
        onCancel={() => setDeleteRequest(null)}
        onConfirm={handleConfirmDelete}
      />

      {/* Tabs & Filter Rombel */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'pelanggaran', label: 'Catat & Riwayat Pelanggaran' },
            { id: 'prestasi', label: 'Catatan Prestasi Siswa' },
            { id: 'katalog', label: 'Katalog Jenis Pelanggaran' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors ${
                activeTab === tab.id
                  ? 'bg-[#4B3B78] text-white'
                  : 'bg-white border border-[#E5E7EB] text-[#172033] hover:bg-[#EDEAF5]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <select
          value={classFilter}
          onChange={(e) => setClassFilter(e.target.value)}
          className="px-3 py-2 rounded-lg border border-[#E5E7EB] bg-white text-xs text-[#172033]"
        >
          <option value="">Semua Kelas / Rombel</option>
          {classOptions.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </div>

      {/* Student Selector Card (for Pelanggaran & Prestasi forms) */}
      {(activeTab === 'pelanggaran' || activeTab === 'prestasi') && (canManage || canAchieve) && (
        <section className="rounded-[14px] border border-[#E5E7EB] bg-white p-5 space-y-3">
          <h2 className="text-sm font-bold text-[#172033]">1. Pilih Siswa (Cari dari SSO atau Input Manual NISN)</h2>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="block text-[11px] font-semibold text-[#667085]">Cari Nama / NISN / Barcode / Kelas</label>
              <input
                type="text"
                value={studentQuery}
                onChange={(e) => {
                  setStudentQuery(e.target.value);
                  setSelectedStudent(null);
                }}
                placeholder="Ketik nama siswa atau NISN..."
                className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] text-xs"
              />
              {matchedStudents.length > 0 && !selectedStudent && (
                <div className="max-h-40 overflow-y-auto rounded-lg border border-[#E5E7EB] divide-y divide-[#E5E7EB]">
                  {matchedStudents.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => handleSelectStudent(st)}
                      className="w-full text-left px-3 py-2 text-xs hover:bg-[#EDEAF5] flex justify-between items-center"
                    >
                      <span className="font-semibold text-[#172033]">{st.full_name}</span>
                      <span className="text-[11px] text-[#667085]">{st.class_name || '-'} · NISN {st.nisn || '-'}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-[#667085] mb-1">Nama Manual</label>
                <input
                  type="text"
                  disabled={!!selectedStudent}
                  value={selectedStudent ? selectedStudent.full_name : manualStudent.name}
                  onChange={(e) => setManualStudent((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Nama siswa"
                  className="w-full px-2.5 py-2 rounded-lg border border-[#E5E7EB] text-xs disabled:bg-[#F8F9FC]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#667085] mb-1">NISN</label>
                <input
                  type="text"
                  disabled={!!selectedStudent}
                  value={selectedStudent ? selectedStudent.nisn || '' : manualStudent.nisn}
                  onChange={(e) => setManualStudent((p) => ({ ...p, nisn: e.target.value }))}
                  placeholder="NISN"
                  className="w-full px-2.5 py-2 rounded-lg border border-[#E5E7EB] text-xs disabled:bg-[#F8F9FC]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#667085] mb-1">Kelas</label>
                <input
                  type="text"
                  disabled={!!selectedStudent}
                  value={selectedStudent ? selectedStudent.class_name || '' : manualStudent.class_name}
                  onChange={(e) => setManualStudent((p) => ({ ...p, class_name: e.target.value }))}
                  placeholder="cth: 7A"
                  className="w-full px-2.5 py-2 rounded-lg border border-[#E5E7EB] text-xs disabled:bg-[#F8F9FC]"
                />
              </div>
            </div>
          </div>
        </section>
      )}

      {/* TAB 1: PELANGGARAN */}
      {activeTab === 'pelanggaran' && (
        <div className="space-y-5">
          {canManage && (
            <form onSubmit={handleRecordViolation} className="rounded-[14px] border border-[#E5E7EB] bg-white p-5 space-y-4">
              <h2 className="text-sm font-bold text-[#172033]">2. Catat Pelanggaran Siswa</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#667085] mb-1">Jenis Pelanggaran</label>
                  <select
                    value={violForm.category_id}
                    onChange={(e) => {
                      const found = categories.find((c) => c.id === e.target.value);
                      setViolForm((p) => ({
                        ...p,
                        category_id: e.target.value,
                        points: found ? String(found.default_points) : p.points,
                      }));
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] text-xs"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        [{c.level}] {c.category_name} ({c.default_points} pt)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#667085] mb-1">Bobot Poin</label>
                  <input
                    type="number"
                    min="0"
                    value={violForm.points}
                    onChange={(e) => setViolForm((p) => ({ ...p, points: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#667085] mb-1">Tanggal Kejadian</label>
                  <input
                    type="date"
                    value={violForm.incident_date}
                    onChange={(e) => setViolForm((p) => ({ ...p, incident_date: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Kronologi / Keterangan singkat..."
                  value={violForm.description}
                  onChange={(e) => setViolForm((p) => ({ ...p, description: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] text-xs"
                />
                <input
                  type="text"
                  placeholder="Tindakan pembinaan awal..."
                  value={violForm.action_taken}
                  onChange={(e) => setViolForm((p) => ({ ...p, action_taken: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={!effectiveStudent || !violForm.category_id}
                className="px-4 py-2 rounded-lg bg-[#4B3B78] text-xs font-bold text-white hover:bg-[#3D2E66] disabled:opacity-50"
              >
                Simpan Catatan Pelanggaran
              </button>
            </form>
          )}

          <section className="rounded-[14px] border border-[#E5E7EB] bg-white p-5 space-y-3">
            <h2 className="text-sm font-bold text-[#172033]">Riwayat Pelanggaran Tercatat {loadingData && '(memuat...)'}</h2>
            {violations.length === 0 ? (
              <p className="text-xs text-[#667085]">Belum ada data pelanggaran sesuai filter saat ini.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="border-b border-[#E5E7EB] text-[#667085]">
                    <tr>
                      <th className="py-2 pr-3">Tanggal</th>
                      <th className="py-2 pr-3">Siswa &amp; Kelas</th>
                      <th className="py-2 pr-3">Jenis Pelanggaran</th>
                      <th className="py-2 pr-3">Poin</th>
                      <th className="py-2 pr-3">Pembinaan</th>
                      {canManage && <th className="py-2">Aksi</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB]">
                    {violations.map((v) => (
                      <tr key={v.id}>
                        <td className="py-2.5 pr-3 whitespace-nowrap">{v.incident_date}</td>
                        <td className="py-2.5 pr-3">
                          <div className="font-semibold text-[#172033]">{v.student_name}</div>
                          <div className="text-[11px] text-[#667085]">{v.class_name || '-'} · {v.student_nisn || '-'}</div>
                        </td>
                        <td className="py-2.5 pr-3">
                          <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border mr-1.5 ${levelBadge(v.level)}`}>{v.level}</span>
                          {v.category_name}
                        </td>
                        <td className="py-2.5 pr-3 font-bold text-[#C0392B]">+{v.points}</td>
                        <td className="py-2.5 pr-3 text-[#667085]">{v.action_taken || v.description || '-'}</td>
                        {canManage && (
                          <td className="py-2.5">
                            <button
                              type="button"
                              onClick={() => setDeleteRequest({ type: 'violation', id: v.id })}
                              className="text-[11px] font-semibold text-[#C0392B] hover:underline"
                            >
                              Hapus
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: PRESTASI */}
      {activeTab === 'prestasi' && (
        <div className="space-y-5">
          {canAchieve && (
            <form onSubmit={handleRecordAchievement} className="rounded-[14px] border border-[#E5E7EB] bg-white p-5 space-y-4">
              <h2 className="text-sm font-bold text-[#172033]">2. Catat Prestasi Siswa</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  placeholder="Nama Lomba / Prestasi *"
                  value={achForm.title}
                  onChange={(e) => setAchForm((p) => ({ ...p, title: e.target.value }))}
                  className="px-3 py-2 rounded-lg border border-[#E5E7EB] text-xs"
                />
                <select
                  value={achForm.level}
                  onChange={(e) => setAchForm((p) => ({ ...p, level: e.target.value }))}
                  className="px-3 py-2 rounded-lg border border-[#E5E7EB] text-xs"
                >
                  {ACHIEVEMENT_LEVELS.map((lv) => (
                    <option key={lv} value={lv}>{lv}</option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="Peringkat / Predikat (cth: Juara 1)"
                  value={achForm.rank_or_predicate}
                  onChange={(e) => setAchForm((p) => ({ ...p, rank_or_predicate: e.target.value }))}
                  className="px-3 py-2 rounded-lg border border-[#E5E7EB] text-xs"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="date"
                  value={achForm.achieved_date}
                  onChange={(e) => setAchForm((p) => ({ ...p, achieved_date: e.target.value }))}
                  className="px-3 py-2 rounded-lg border border-[#E5E7EB] text-xs"
                />
                <input
                  type="text"
                  placeholder="Penyelenggara (cth: Dinas Pendidikan)"
                  value={achForm.organizer}
                  onChange={(e) => setAchForm((p) => ({ ...p, organizer: e.target.value }))}
                  className="px-3 py-2 rounded-lg border border-[#E5E7EB] text-xs"
                />
                <input
                  type="text"
                  placeholder="Catatan tambahan"
                  value={achForm.notes}
                  onChange={(e) => setAchForm((p) => ({ ...p, notes: e.target.value }))}
                  className="px-3 py-2 rounded-lg border border-[#E5E7EB] text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={!effectiveStudent}
                className="px-4 py-2 rounded-lg bg-[#2E7D5B] text-xs font-bold text-white hover:bg-[#236348] disabled:opacity-50"
              >
                Terbitkan Prestasi Siswa
              </button>
            </form>
          )}

          <section className="rounded-[14px] border border-[#E5E7EB] bg-white p-5 space-y-3">
            <h2 className="text-sm font-bold text-[#172033]">Daftar Prestasi Siswa</h2>
            {achievements.length === 0 ? (
              <p className="text-xs text-[#667085]">Belum ada prestasi tercatat.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {achievements.map((a) => (
                  <div key={a.id} className="rounded-[10px] border border-[#B8DEC9] bg-[#F7FCF9] p-4 flex justify-between gap-3">
                    <div className="space-y-1">
                      <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-white text-[#2E7D5B] border border-[#B8DEC9]">
                        {a.level} · {a.rank_or_predicate || 'Peserta'}
                      </span>
                      <p className="text-xs font-bold text-[#172033]">{a.title}</p>
                      <p className="text-[11px] text-[#667085]">
                        {a.student_name} ({a.class_name || '-'}) · {a.achieved_date}
                      </p>
                    </div>
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => setDeleteRequest({ type: 'achievement', id: a.id })}
                        className="text-[11px] font-semibold text-[#C0392B] hover:underline self-start"
                      >
                        Hapus
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: KATALOG */}
      {activeTab === 'katalog' && (
        <div className="space-y-5">
          {canManage && (
            <form onSubmit={handleCreateCategory} className="rounded-[14px] border border-[#E5E7EB] bg-white p-5 space-y-3">
              <h2 className="text-sm font-bold text-[#172033]">Tambah Jenis Pelanggaran ke Katalog</h2>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <input
                  type="text"
                  required
                  placeholder="Kode (cth: TTB-09)"
                  value={catForm.code}
                  onChange={(e) => setCatForm((p) => ({ ...p, code: e.target.value }))}
                  className="px-3 py-2 rounded-lg border border-[#E5E7EB] text-xs"
                />
                <input
                  type="text"
                  required
                  placeholder="Nama Pelanggaran"
                  value={catForm.category_name}
                  onChange={(e) => setCatForm((p) => ({ ...p, category_name: e.target.value }))}
                  className="px-3 py-2 rounded-lg border border-[#E5E7EB] text-xs"
                />
                <select
                  value={catForm.level}
                  onChange={(e) => setCatForm((p) => ({ ...p, level: e.target.value }))}
                  className="px-3 py-2 rounded-lg border border-[#E5E7EB] text-xs"
                >
                  {VIOLATION_LEVELS.map((l) => (
                    <option key={l.code} value={l.code}>{l.label}</option>
                  ))}
                </select>
                <input
                  type="number"
                  min="1"
                  required
                  value={catForm.default_points}
                  onChange={(e) => setCatForm((p) => ({ ...p, default_points: e.target.value }))}
                  className="px-3 py-2 rounded-lg border border-[#E5E7EB] text-xs"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#4B3B78] text-xs font-bold text-white hover:bg-[#3D2E66]"
              >
                Simpan Katalog Baru
              </button>
            </form>
          )}

          <section className="rounded-[14px] border border-[#E5E7EB] bg-white p-5 space-y-3">
            <h2 className="text-sm font-bold text-[#172033]">Katalog Poin Pelanggaran Resmi</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {categories.map((cat) => (
                <div key={cat.id} className="rounded-[10px] border border-[#E5E7EB] p-3.5 flex justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-bold text-[#4B3B78]">{cat.code}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${levelBadge(cat.level)}`}>{cat.level}</span>
                    </div>
                    <p className="text-xs font-bold text-[#172033] mt-1">{cat.category_name}</p>
                    {cat.description && <p className="text-[11px] text-[#667085]">{cat.description}</p>}
                  </div>
                  <div className="text-right shrink-0 space-y-1">
                    <p className="text-sm font-bold text-[#C0392B]">+{cat.default_points} pt</p>
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => setDeleteRequest({ type: 'category', id: cat.id })}
                        className="text-[11px] text-[#C0392B] hover:underline"
                      >
                        Hapus
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

export default function KetertibanPage() {
  return (
    <AppShell>
      <Suspense fallback={<div className="p-8 text-center text-xs text-[#667085]">Memuat Ketertiban...</div>}>
        <KetertibanContent />
      </Suspense>
    </AppShell>
  );
}
