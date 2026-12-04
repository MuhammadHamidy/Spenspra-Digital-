'use client';

import React, { useEffect, useState, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/features/auth/presentation/useAuth';
import { getRole, isStudentRole, getDefaultLandingPath } from '@/lib/access/portalAccess';
import { accountApiAdapter } from '@/lib/features/auth/infrastructure/accountApiAdapter';
import { buildPortalAppUrl } from '@/lib/features/adminAccess/crossAppUrl';
import {
  STUDENT_PORTAL_TABS,
  VALID_STUDENT_TABS,
  fetchMyStudentRecord,
  fetchProtectedBarcodeBlobUrl,
  fetchMyStudentGradeRecap,
  fetchClassLessonSchedules,
} from '@/lib/features/studentPortal/studentPortalConfig';
import { kesiswaanApi } from '@/lib/features/kesiswaan/kesiswaanApi';

const DAYS = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const DAY_NAME_TO_NUM = {
  Senin: 1,
  Selasa: 2,
  Rabu: 3,
  Kamis: 4,
  Jumat: 5,
  Sabtu: 6,
};
const GRADE_FILTERS = ['Semua', 'Tugas', 'Keaktifan', 'UH', 'UTS', 'UAS', 'TKA'];
const GRADE_FILTER_KEY_MAP = {
  Tugas: 'TUGAS',
  Keaktifan: 'KEAKTIFAN',
  UH: 'UH',
  UTS: 'UTS',
  UAS: 'UAS',
  TKA: 'TKA',
};

const DEFAULT_TREND_POINTS = [
  { key: 'TUGAS', label: 'Tugas', score: null, count: 0 },
  { key: 'KEAKTIFAN', label: 'Keaktifan', score: null, count: 0 },
  { key: 'UH', label: 'UH', score: null, count: 0 },
  { key: 'UTS', label: 'UTS', score: null, count: 0 },
  { key: 'UAS', label: 'UAS', score: null, count: 0 },
  { key: 'TKA', label: 'TKA', score: null, count: 0 },
];

function scoreToSvgY(score) {
  const clamped = Math.max(0, Math.min(100, Number(score) || 0));
  return Math.round((152 - (clamped / 100) * 132) * 100) / 100;
}

function PerformanceChartCard({ trend = [], summary = null, kkm = 75, loading = false, onOpenNilai, cbtUrl }) {
  const pointsSource = Array.isArray(trend) && trend.length > 0 ? trend : DEFAULT_TREND_POINTS;
  const effectiveKkm = Number(kkm || 75) || 75;
  const kkmY = scoreToSvgY(effectiveKkm);

  const plotted = pointsSource.map((item, idx) => {
    const cx = 80 + idx * 92;
    const hasScore = item.score !== null && item.score !== undefined && !Number.isNaN(Number(item.score));
    return {
      ...item,
      cx,
      hasScore,
      cy: hasScore ? scoreToSvgY(item.score) : 150,
    };
  });

  const activePoints = plotted.filter((p) => p.hasScore);
  const hasRealScores = activePoints.length > 0;
  const polylinePoints = activePoints.map((p) => `${p.cx},${p.cy}`).join(' ');

  return (
    <div className="rounded-[12px] border border-[#E5E7EB] bg-white p-5 shadow-xs space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-bold text-[#172033]">
            Grafik Performa Belajar (Acuan KKM {effectiveKkm})
          </h3>
          <p className="text-xs text-[#667085]">
            Tren perkembangan rata-rata nilai siswa dari Tugas, Keaktifan, UH, UTS, UAS, hingga TKA.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#F7FCF9] text-[#1C5038] border border-[#A9D8BC] self-start sm:self-center">
          <span className="w-2 h-2 rounded-full bg-[#2E7D5B]" />
          <span>Garis Ketuntasan: {effectiveKkm}</span>
        </span>
      </div>

      {/* SVG Chart Canvas sesuai DESIGN fix.md */}
      <div className="rounded-[10px] border border-[#E5E7EB] bg-[#F8F9FC] p-4 space-y-3">
        <div className="w-full overflow-x-auto">
          <svg viewBox="0 0 600 180" className="w-full min-w-[440px] h-44" role="img" aria-label="Grafik Performa Belajar Siswa">
            {[100, 75, 50, 25].map((tick) => {
              const y = scoreToSvgY(tick);
              return (
                <g key={tick}>
                  <line x1="44" y1={y} x2="576" y2={y} stroke="#E5E7EB" strokeWidth="1" />
                  <text x="8" y={y + 4} fontSize="10" fill="#98A2B3">{tick}</text>
                </g>
              );
            })}

            {/* Garis KKM */}
            <line
              x1="44"
              y1={kkmY}
              x2="576"
              y2={kkmY}
              stroke="#2E7D5B"
              strokeWidth="1.5"
              strokeDasharray="6 4"
            />
            <text x="480" y={kkmY - 6} fontSize="10" fontWeight="bold" fill="#2E7D5B">
              KKM = {effectiveKkm}
            </text>

            {/* Garis Tren Nilai Nyata */}
            {activePoints.length >= 2 && (
              <polyline
                fill="none"
                stroke="#4B3B78"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={polylinePoints}
              />
            )}

            {plotted.map((p) => (
              <g key={p.key || p.label}>
                <circle
                  cx={p.cx}
                  cy={p.cy}
                  r={p.hasScore ? 5 : 4}
                  fill={
                    !p.hasScore
                      ? '#B9B0D2'
                      : Number(p.score) >= effectiveKkm
                      ? '#4B3B78'
                      : '#C0392B'
                  }
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                />
                {p.hasScore && (
                  <text
                    x={p.cx}
                    y={Math.max(14, p.cy - 9)}
                    fontSize="10"
                    fontWeight="bold"
                    textAnchor="middle"
                    fill="#172033"
                  >
                    {p.score}
                  </text>
                )}
                <text x={p.cx} y="168" fontSize="10" textAnchor="middle" fill="#667085">
                  {p.label}
                </text>
              </g>
            ))}
          </svg>
        </div>

        {hasRealScores && summary && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="rounded-[8px] border border-[#E5E7EB] bg-white px-3.5 py-2.5 flex items-center justify-between">
              <span className="text-[11px] font-semibold text-[#667085]">Rata-Rata Nilai Akhir</span>
              <span className="text-sm font-bold text-[#4B3B78]">
                {summary.overall_average !== null && summary.overall_average !== undefined ? summary.overall_average : '-'}
              </span>
            </div>
            <div className="rounded-[8px] border border-[#A9D8BC] bg-[#F7FCF9] px-3.5 py-2.5 flex items-center justify-between">
              <span className="text-[11px] font-semibold text-[#1C5038]">Mapel Tuntas KKM</span>
              <span className="text-sm font-bold text-[#2E7D5B]">
                {summary.passed_count || 0} / {summary.graded_subject_count || summary.subject_count || 0}
              </span>
            </div>
            <div className="rounded-[8px] border border-[#E5E7EB] bg-white px-3.5 py-2.5 flex items-center justify-between">
              <span className="text-[11px] font-semibold text-[#667085]">Nilai Tertinggi</span>
              <span className="text-sm font-bold text-[#172033]">
                {summary.highest_score !== null && summary.highest_score !== undefined ? summary.highest_score : '-'}
              </span>
            </div>
          </div>
        )}

        <div className="rounded-[8px] border border-[#E5E7EB] bg-white p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-[#667085] leading-relaxed">
            {loading
              ? 'Sedang menyinkronkan data nilai terbaru dari server e-Rapor...'
              : hasRealScores
              ? `Data grafik diperbarui langsung dari e-Rapor (${activePoints.map((p) => `${p.label}: ${p.score}`).join(' · ')}).`
              : 'Belum ada data nilai komponen yang disinkronkan oleh guru mapel untuk periode berjalan. Grafik akan terisi otomatis begitu nilai Tugas, UH, UTS, UAS, atau TKA diinputkan.'}
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenNilai}
              className="px-3 py-1.5 rounded-[8px] border border-[#E5E7EB] bg-[#F8F9FC] text-xs font-semibold text-[#172033] hover:border-[#4B3B78] cursor-pointer"
            >
              Lihat Rekap Nilai
            </button>
            <a
              href={cbtUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-[8px] bg-[#4B3B78] text-xs font-semibold text-white hover:bg-[#3D2E66]"
            >
              Buka Spenspra Belajar ↗
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

function StudentPortalContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading } = useAuth();
  const rawTab = String(searchParams?.get('tab') || 'beranda').toLowerCase();
  const [activeTab, setActiveTab] = useState(VALID_STUDENT_TABS.has(rawTab) ? rawTab : 'beranda');
  const [period, setPeriod] = useState(null);
  const [studentRecord, setStudentRecord] = useState(null);
  const [recordLoading, setRecordLoading] = useState(false);
  const [barcodeUrl, setBarcodeUrl] = useState('');
  const [barcodeError, setBarcodeError] = useState('');
  const [isBarcodeZoomOpen, setIsBarcodeZoomOpen] = useState(false);
  const [selectedDay, setSelectedDay] = useState('Senin');
  const [selectedGradeFilter, setSelectedGradeFilter] = useState('Semua');
  const [gradeRecap, setGradeRecap] = useState({ subjects: [], trend: [], summary: null, kkm: 75 });
  const [gradeLoading, setGradeLoading] = useState(false);
  const [classSchedules, setClassSchedules] = useState([]);
  const [schedulesLoading, setSchedulesLoading] = useState(false);
  const [violationRecap, setViolationRecap] = useState({ total_points: 0, total_count: 0, violations: [] });
  const [achievements, setAchievements] = useState([]);
  const [bkPlot, setBkPlot] = useState(null);
  const [bkAppointments, setBkAppointments] = useState([]);
  const [bkRecords, setBkRecords] = useState([]);
  const [kesiswaanLoading, setKesiswaanLoading] = useState(false);

  const role = getRole(user);
  const isSiswa = isStudentRole(role);

  useEffect(() => {
    setActiveTab(VALID_STUDENT_TABS.has(rawTab) ? rawTab : 'beranda');
  }, [rawTab]);

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/login?app=portal_siswa');
    }
  }, [loading, user, router]);

  useEffect(() => {
    if (!user) return;
    accountApiAdapter
      .getAcademicPeriod()
      .then((p) => {
        if (p) setPeriod(p);
      })
      .catch(() => {});
  }, [user]);

  useEffect(() => {
    if (!user || !isSiswa) return;
    let active = true;
    let currentBlobUrl = '';
    setRecordLoading(true);
    setBarcodeError('');

    fetchMyStudentRecord(user)
      .then(async (rec) => {
        if (!active) return;
        setStudentRecord(rec);
        if (rec?.id) {
          try {
            const objUrl = await fetchProtectedBarcodeBlobUrl(rec.id, 320);
            if (!active) {
              if (objUrl) URL.revokeObjectURL(objUrl);
              return;
            }
            currentBlobUrl = objUrl || '';
            setBarcodeUrl(currentBlobUrl);
          } catch (err) {
            if (active) setBarcodeError(err?.message || 'Barcode digital belum tersedia.');
          }
        }
      })
      .catch(() => {
        if (active) setBarcodeError('Gagal memuat profil kartu barcode siswa.');
      })
      .finally(() => {
        if (active) setRecordLoading(false);
      });

    return () => {
      active = false;
      if (currentBlobUrl) URL.revokeObjectURL(currentBlobUrl);
    };
  }, [user, isSiswa]);

  useEffect(() => {
    if (!user || !isSiswa) return;
    let active = true;
    setGradeLoading(true);
    const nisn = studentRecord?.nisn || user?.nisn || user?.nimNip || '';
    const cls = studentRecord?.class_name || user?.className || user?.class_name || '';

    fetchMyStudentGradeRecap({
      academicYear: period?.year || '',
      semester: period?.semester || '',
      nisn,
      className: cls,
      kkm: Number(period?.kkm || 75),
    })
      .then((recap) => {
        if (!active) return;
        setGradeRecap(recap);
      })
      .finally(() => {
        if (active) setGradeLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user, isSiswa, studentRecord, period]);

  useEffect(() => {
    if (!user || !isSiswa) return;
    const cls = studentRecord?.class_name || user?.className || user?.class_name || user?.kelas || '';
    if (!cls || cls === '-') return;
    let active = true;
    setSchedulesLoading(true);

    fetchClassLessonSchedules({
      className: cls,
      academicYear: period?.year || '',
      semester: period?.semester || '',
    })
      .then((res) => {
        if (active) setClassSchedules(Array.isArray(res?.schedules) ? res.schedules : []);
      })
      .finally(() => {
        if (active) setSchedulesLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user, isSiswa, studentRecord, period]);

  useEffect(() => {
    if (!user || !isSiswa) return;
    let active = true;
    setKesiswaanLoading(true);
    const nisn = studentRecord?.nisn || user?.nisn || user?.nimNip || '';
    const cls = studentRecord?.class_name || user?.className || user?.class_name || user?.kelas || '';
    Promise.all([
      kesiswaanApi.getMyViolations({
        nisn,
        academicYear: period?.year || '',
        semester: period?.semester || '',
      }),
      kesiswaanApi.getMyAchievements({ nisn }),
      cls && cls !== '-'
        ? kesiswaanApi.findMyClassPlot({
            className: cls,
            academicYear: period?.year || '',
            semester: period?.semester || '',
          })
        : Promise.resolve(null),
      kesiswaanApi.listMyAppointments(),
      kesiswaanApi.listMyPublicRecords({ nisn }),
    ])
      .then(([vRes, aRes, plotRes, apptRes, recRes]) => {
        if (!active) return;
        if (vRes?.success && vRes.data) {
          setViolationRecap(vRes.data);
        }
        if (aRes?.success && Array.isArray(aRes.data)) {
          setAchievements(aRes.data);
        }
        if (plotRes?.success) {
          setBkPlot(plotRes.data || null);
        }
        if (apptRes?.success) {
          setBkAppointments(apptRes.data?.items || []);
        }
        if (recRes?.success) {
          setBkRecords(recRes.data?.items || []);
        }
      })
      .finally(() => {
        if (active) setKesiswaanLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user, isSiswa, studentRecord, period]);

  const handleSelectTab = (tabKey) => {
    setActiveTab(tabKey);
    router.replace(tabKey === 'beranda' ? '/siswa' : `/siswa?tab=${tabKey}`, { scroll: false });
  };

  if (loading || !user) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-3 border-[#4B3B78] border-t-transparent" />
          <p className="text-xs font-semibold text-[#667085]">Memuat Portal Khusus Siswa...</p>
        </div>
      </div>
    );
  }

  if (!isSiswa) {
    const fallbackHref = getDefaultLandingPath(user);
    return (
      <div className="max-w-xl mx-auto rounded-[16px] border border-[#E5E7EB] bg-white p-8 text-center shadow-sm space-y-4">
        <span className="inline-flex px-3 py-1 rounded-full text-xs font-bold bg-[#FFF6D6] text-[#5C4305] border border-[#F9DD82]">
          Akses Terbatas Portal Siswa
        </span>
        <h2 className="text-lg font-bold text-[#172033]">
          Halaman ini khusus untuk Peserta Didik (NISN)
        </h2>
        <p className="text-xs text-[#667085] leading-relaxed">
          Anda sedang masuk dengan peran <strong>{role || 'Staf/Guru'}</strong>. Silakan kembali ke ruang kerja sesuai peran Anda.
        </p>
        <div className="flex justify-center gap-3 pt-2">
          <Link
            href={fallbackHref || '/'}
            className="px-4 py-2 rounded-[8px] bg-[#4B3B78] text-xs font-bold text-white hover:bg-[#3D2E66]"
          >
            Buka Portal Saya
          </Link>
        </div>
      </div>
    );
  }

  const displayName = studentRecord?.full_name || user?.fullName || user?.full_name || user?.username || 'Peserta Didik';
  const displayNisn = studentRecord?.nisn || user?.nisn || user?.nimNip || user?.nip || '-';
  const displayClass = studentRecord?.class_name || user?.className || user?.class_name || user?.kelas || '-';
  const barcodeToken = studentRecord?.barcode_token || '';
  const activeTabMeta = STUDENT_PORTAL_TABS.find((t) => t.key === activeTab) || STUDENT_PORTAL_TABS[0];

  const cbtBelajarUrl = buildPortalAppUrl('elearning', '/ujian?channel=BELAJAR', user);
  const cbtUtsUrl = buildPortalAppUrl('elearning', '/ujian?channel=UTS', user);
  const cbtUasUrl = buildPortalAppUrl('elearning', '/ujian?channel=UAS', user);
  const cbtTkaUrl = buildPortalAppUrl('elearning', '/ujian?channel=TKA', user);
  const perpusUrl = buildPortalAppUrl('perpus', '/', user);
  const raporUrl = buildPortalAppUrl('rapor', '/', user);

  return (
    <div className="space-y-6">
      {/* Header Identitas Siswa */}
      <section className="rounded-[16px] border border-[#E5E7EB] bg-white p-5 sm:p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#EDEAF5] text-[#30264F] border border-[#B9B0D2]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#4B3B78]" />
              <span>Portal Khusus Siswa</span>
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#E4F1F8] text-[#183A4B] border border-[#A8CBDD]">
              Kelas {displayClass}
            </span>
            {period?.year && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#F8F9FC] text-[#667085] border border-[#E5E7EB]">
                T.A {period.year} · Semester {period.semester || 'AKTIF'}
              </span>
            )}
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#172033] tracking-tight">
            {displayName}
          </h1>
          <p className="text-xs text-[#667085]">
            NISN: <span className="font-mono font-semibold text-[#172033]">{displayNisn}</span> · {activeTabMeta.description}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => handleSelectTab('barcode')}
            className="px-3.5 py-2 rounded-[8px] border border-[#B9B0D2] bg-[#FAF9FD] text-xs font-bold text-[#4B3B78] hover:bg-[#EDEAF5] cursor-pointer"
          >
            Kartu Barcode QR
          </button>
          <a
            href={cbtBelajarUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2 rounded-[8px] bg-[#4B3B78] text-xs font-bold text-white hover:bg-[#3D2E66]"
          >
            Spenspra Belajar ↗
          </a>
        </div>
      </section>

      {/* Mobile Horizontal Tabs */}
      <div className="lg:hidden overflow-x-auto pb-1">
        <div className="inline-flex items-center gap-1.5 bg-white p-1.5 rounded-[12px] border border-[#E5E7EB] min-w-max">
          {STUDENT_PORTAL_TABS.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => handleSelectTab(tab.key)}
                className={`px-3 py-2 rounded-[8px] text-xs font-bold whitespace-nowrap cursor-pointer transition ${
                  active
                    ? 'bg-[#4B3B78] text-white'
                    : 'text-[#667085] hover:bg-[#F8F9FC] hover:text-[#172033]'
                }`}
              >
                {tab.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Desktop Sidebar Tabs (7 Menus) */}
        <aside className="hidden lg:block lg:col-span-3 rounded-[12px] border border-[#E5E7EB] bg-white p-3 shadow-xs space-y-1 sticky top-24">
          <p className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[#98A2B3]">
            7 Menu Portal Siswa
          </p>
          {STUDENT_PORTAL_TABS.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => handleSelectTab(tab.key)}
                className={`w-full text-left px-3 py-2.5 rounded-[8px] text-xs font-semibold transition flex items-center justify-between gap-2 cursor-pointer ${
                  active
                    ? 'bg-[#4B3B78] text-white shadow-xs'
                    : 'text-[#667085] hover:bg-[#FAF9FD] hover:text-[#30264F]'
                }`}
              >
                <span className="truncate">{tab.label}</span>
                {tab.key === 'prestasi' && !active && (
                  <span className="w-2 h-2 rounded-full bg-[#F2C94C] shrink-0" />
                )}
              </button>
            );
          })}
        </aside>

        {/* Tab Content Panel */}
        <div className="lg:col-span-9 space-y-5">
          {/* TAB 1: BERANDA & GRAFIK PERFORMA */}
          {activeTab === 'beranda' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                {[
                  { title: 'Spenspra Belajar (UH)', badge: 'Materi & UH', href: cbtBelajarUrl, cls: 'bg-[#EDEAF5] text-[#30264F] border-[#B9B0D2]' },
                  { title: 'Ujian UTS (ASTS)', badge: 'Tengah Semester', href: cbtUtsUrl, cls: 'bg-[#E4F1F8] text-[#183A4B] border-[#A8CBDD]' },
                  { title: 'Ujian UAS (ASAS)', badge: 'Proktor', href: cbtUasUrl, cls: 'bg-[#EDEAF5] text-[#30264F] border-[#4B3B78]/40' },
                  { title: 'Ujian TKA', badge: 'Proktor', href: cbtTkaUrl, cls: 'bg-[#F7FCF9] text-[#1C5038] border-[#A9D8BC]' },
                ].map((cbt) => (
                  <a
                    key={cbt.title}
                    href={cbt.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-[12px] border border-[#E5E7EB] bg-white p-4 shadow-xs hover:border-[#4B3B78] transition flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${cbt.cls}`}>
                        {cbt.badge}
                      </span>
                      <h3 className="text-sm font-bold text-[#172033]">{cbt.title}</h3>
                    </div>
                    <span className="text-xs font-bold text-[#4B3B78]">Buka Kanal ↗</span>
                  </a>
                ))}
              </div>

              <PerformanceChartCard
                trend={gradeRecap?.trend}
                summary={gradeRecap?.summary}
                kkm={gradeRecap?.kkm || period?.kkm || 75}
                loading={gradeLoading}
                onOpenNilai={() => handleSelectTab('nilai')}
                cbtUrl={cbtBelajarUrl}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-[12px] border border-[#E5E7EB] bg-white p-5 shadow-xs flex flex-col justify-between gap-3">
                  <div className="space-y-1">
                    <span className="text-[11px] font-bold text-[#2E7D5B] uppercase tracking-wider">Literasi</span>
                    <h3 className="text-base font-bold text-[#172033]">e-Perpustakaan &amp; Karya Tulis</h3>
                    <p className="text-xs text-[#667085]">Pinjam koleksi buku atau kirim karya tulis untuk dikurasi pustakawan.</p>
                  </div>
                  <a
                    href={perpusUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-bold text-[#4B3B78] hover:underline"
                  >
                    Buka e-Perpustakaan ↗
                  </a>
                </div>

                <div className="rounded-[12px] border border-[#E5E7EB] bg-white p-5 shadow-xs flex flex-col justify-between gap-3">
                  <div className="space-y-1">
                    <span className="text-[11px] font-bold text-[#4F8FBB] uppercase tracking-wider">Konseling</span>
                    <h3 className="text-base font-bold text-[#172033]">Bimbingan Konseling (BK)</h3>
                    <p className="text-xs text-[#667085]">Akses konsultasi Bot AI, jadwalkan temu Guru BK rombelmu, &amp; lihat feedback resmi.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSelectTab('bk')}
                    className="text-left text-xs font-bold text-[#4B3B78] hover:underline cursor-pointer"
                  >
                    Buka Menu Konseling BK →
                  </button>
                </div>
              </div>
            </>
          )}

          {/* TAB 2: JADWAL PELAJARAN */}
          {activeTab === 'jadwal' && (
            <div className="rounded-[12px] border border-[#E5E7EB] bg-white p-6 shadow-xs space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-[#172033]">
                    Jadwal Pelajaran — Kelas {displayClass}
                  </h2>
                  <p className="text-xs text-[#667085]">
                    Jadwal jam pelajaran per hari beserta guru mapel pengampu rombel Anda.
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {DAYS.map((day) => (
                    <button
                      key={day}
                      type="button"
                      onClick={() => setSelectedDay(day)}
                      className={`px-3 py-1.5 rounded-[8px] text-xs font-bold cursor-pointer transition ${
                        selectedDay === day
                          ? 'bg-[#4B3B78] text-white'
                          : 'bg-[#F8F9FC] text-[#667085] border border-[#E5E7EB] hover:bg-white'
                      }`}
                    >
                      {day}
                    </button>
                  ))}
                </div>
              </div>

              {(() => {
                const selectedDayNum = DAY_NAME_TO_NUM[selectedDay] || 1;
                const daySchedules = (classSchedules || []).filter(
                  (s) => Number(s.day_of_week) === selectedDayNum
                );
                if (schedulesLoading) {
                  return (
                    <div className="rounded-[10px] border border-[#E5E7EB] bg-[#F8F9FC] p-8 text-center text-xs text-[#667085]">
                      Memuat jadwal pelajaran Kelas {displayClass}...
                    </div>
                  );
                }
                if (daySchedules.length === 0) {
                  return (
                    <div className="rounded-[10px] border border-dashed border-[#B9B0D2] bg-[#FAF9FD] p-8 text-center space-y-2">
                      <p className="text-sm font-bold text-[#172033]">
                        Jadwal Hari {selectedDay} Belum Diterbitkan
                      </p>
                      <p className="text-xs text-[#667085] max-w-lg mx-auto leading-relaxed">
                        Jadwal pelajaran resmi untuk Kelas <strong>{displayClass}</strong> pada hari {selectedDay} akan tampil otomatis begitu Kurikulum mem-plotting jam pelajaran.
                      </p>
                    </div>
                  );
                }
                return (
                  <div className="overflow-x-auto rounded-[10px] border border-[#E5E7EB]">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-[#F8F9FC] text-[#667085] border-b border-[#E5E7EB]">
                        <tr>
                          <th className="px-4 py-3 font-bold">Jam Ke</th>
                          <th className="px-4 py-3 font-bold">Waktu</th>
                          <th className="px-4 py-3 font-bold">Mata Pelajaran</th>
                          <th className="px-4 py-3 font-bold">Guru Pengampu</th>
                          <th className="px-4 py-3 font-bold">Ruang</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5E7EB]">
                        {daySchedules.map((sch) => (
                          <tr key={sch.id} className="hover:bg-[#FAF9FD]">
                            <td className="px-4 py-3 font-bold text-[#4B3B78]">JP {sch.period_number}</td>
                            <td className="px-4 py-3 font-mono text-[#667085]">
                              {sch.start_time} - {sch.end_time}
                            </td>
                            <td className="px-4 py-3 font-bold text-[#172033]">
                              {sch.subject_name || sch.subject_code}
                            </td>
                            <td className="px-4 py-3 text-[#172033]">
                              {sch.teacher_name || sch.teacher_sso_id || '-'}
                            </td>
                            <td className="px-4 py-3 text-[#667085]">{sch.room_name || '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                );
              })()}
            </div>
          )}

          {/* TAB 3: KARTU BARCODE DIGITAL SISWA */}
          {activeTab === 'barcode' && (
            <div className="rounded-[12px] border border-[#E5E7EB] bg-white p-6 shadow-xs space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-[#172033]">Kartu Barcode Digital Siswa</h2>
                  <p className="text-xs text-[#667085]">
                    Tunjukkan QR Code ini saat presensi harian atau peminjaman buku di e-Perpustakaan.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {barcodeUrl && (
                    <>
                      <button
                        type="button"
                        onClick={() => setIsBarcodeZoomOpen(true)}
                        className="px-3.5 py-2 rounded-[8px] border border-[#E5E7EB] bg-[#F8F9FC] text-xs font-bold text-[#172033] hover:border-[#4B3B78] cursor-pointer"
                      >
                        Mode Layar Penuh
                      </button>
                      <a
                        href={barcodeUrl}
                        download={`Barcode_${displayNisn}_${displayClass}.png`}
                        className="px-3.5 py-2 rounded-[8px] bg-[#4B3B78] text-xs font-bold text-white hover:bg-[#3D2E66]"
                      >
                        Unduh QR PNG
                      </a>
                    </>
                  )}
                </div>
              </div>

              <div className="max-w-md mx-auto rounded-[16px] border-2 border-[#4B3B78] bg-white overflow-hidden shadow-sm">
                <div className="bg-[#4B3B78] px-5 py-3.5 text-white flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold tracking-wide">SMP NEGERI 1 PRAMBON</p>
                    <p className="text-[10px] text-white/80">Kartu Identitas Digital Peserta Didik</p>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#F2C94C] text-[#172033]">
                    {studentRecord?.barcode_status || 'ACTIVE'}
                  </span>
                </div>

                <div className="p-6 flex flex-col items-center text-center space-y-4">
                  <div className="w-52 h-52 rounded-[12px] border border-[#E5E7EB] bg-[#F8F9FC] flex items-center justify-center p-3">
                    {recordLoading ? (
                      <span className="text-xs text-[#667085]">Memuat QR Code...</span>
                    ) : barcodeUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={barcodeUrl} alt={`QR Barcode ${displayName}`} className="w-full h-full object-contain" />
                    ) : (
                      <span className="text-xs text-[#C0392B] px-3">
                        {barcodeError || 'QR Barcode belum diterbitkan oleh Admin SSO.'}
                      </span>
                    )}
                  </div>

                  <div className="space-y-1">
                    <h3 className="text-base font-bold text-[#172033]">{displayName}</h3>
                    <p className="text-xs font-semibold text-[#4B3B78]">Rombel: Kelas {displayClass}</p>
                    <p className="text-xs font-mono text-[#667085]">NISN: {displayNisn}</p>
                    {barcodeToken && (
                      <p className="text-[11px] font-mono bg-[#F8F9FC] px-2.5 py-1 rounded-[6px] border border-[#E5E7EB] text-[#172033] inline-block mt-1">
                        Token: {barcodeToken}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: REKAP NILAI LENGKAP */}
          {activeTab === 'nilai' && (
            <div className="rounded-[12px] border border-[#E5E7EB] bg-white p-6 shadow-xs space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-[#172033]">
                    Rekap Nilai Akademik Lengkap
                  </h2>
                  <p className="text-xs text-[#667085]">
                    Tugas, Keaktifan, Ulangan Harian, UTS, UAS, hingga TKA sesuai input guru mapel masing-masing.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={raporUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-2 rounded-[8px] bg-[#4B3B78] text-xs font-bold text-white hover:bg-[#3D2E66]"
                  >
                    Buka e-Rapor ↗
                  </a>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {GRADE_FILTERS.map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setSelectedGradeFilter(f)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition ${
                      selectedGradeFilter === f
                        ? 'bg-[#4B3B78] text-white'
                        : 'bg-[#F8F9FC] text-[#667085] border border-[#E5E7EB] hover:bg-white'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>

              <div className="overflow-x-auto rounded-[10px] border border-[#E5E7EB]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-[#F8F9FC] text-[#667085] border-b border-[#E5E7EB]">
                    <tr>
                      <th className="px-4 py-3 font-bold">Mata Pelajaran</th>
                      {selectedGradeFilter === 'Semua' ? (
                        <>
                          <th className="px-3 py-3 font-bold text-center">Tugas</th>
                          <th className="px-3 py-3 font-bold text-center">Keaktifan</th>
                          <th className="px-3 py-3 font-bold text-center">UH</th>
                          <th className="px-3 py-3 font-bold text-center">UTS</th>
                          <th className="px-3 py-3 font-bold text-center">UAS</th>
                          <th className="px-3 py-3 font-bold text-center">TKA</th>
                        </>
                      ) : (
                        <th className="px-3 py-3 font-bold text-center text-[#4B3B78]">
                          Nilai {selectedGradeFilter}
                        </th>
                      )}
                      <th className="px-3 py-3 font-bold text-center">Nilai Akhir</th>
                      <th className="px-3 py-3 font-bold text-center">Predikat</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB]">
                    {gradeLoading ? (
                      <tr>
                        <td colSpan={selectedGradeFilter === 'Semua' ? 9 : 4} className="px-4 py-10 text-center text-[#667085]">
                          Memuat rincian nilai komponen dari e-Rapor...
                        </td>
                      </tr>
                    ) : !gradeRecap?.subjects || gradeRecap.subjects.length === 0 ? (
                      <tr>
                        <td colSpan={selectedGradeFilter === 'Semua' ? 9 : 4} className="px-4 py-10 text-center text-[#667085]">
                          Belum ada rincian nilai komponen ({selectedGradeFilter}) yang disinkronkan oleh guru pengampu pada semester ini.
                        </td>
                      </tr>
                    ) : (
                      gradeRecap.subjects.map((subj) => {
                        const comps = subj.components || {};
                        const activeKey = GRADE_FILTER_KEY_MAP[selectedGradeFilter];
                        const renderScore = (val) =>
                          val !== null && val !== undefined ? (
                            <span className="font-semibold text-[#172033]">{val}</span>
                          ) : (
                            <span className="text-[#98A2B3]">-</span>
                          );
                        return (
                          <tr key={`${subj.subject_code}-${subj.academic_year}-${subj.semester}`} className="hover:bg-[#FAF9FD]">
                            <td className="px-4 py-3">
                              <div className="font-bold text-[#172033]">{subj.subject_name || subj.subject_code}</div>
                              <div className="text-[10px] font-mono text-[#667085]">{subj.subject_code}</div>
                            </td>
                            {selectedGradeFilter === 'Semua' ? (
                              <>
                                <td className="px-3 py-3 text-center">{renderScore(comps.TUGAS)}</td>
                                <td className="px-3 py-3 text-center">{renderScore(comps.KEAKTIFAN)}</td>
                                <td className="px-3 py-3 text-center">{renderScore(comps.UH)}</td>
                                <td className="px-3 py-3 text-center">{renderScore(comps.UTS)}</td>
                                <td className="px-3 py-3 text-center">{renderScore(comps.UAS)}</td>
                                <td className="px-3 py-3 text-center">{renderScore(comps.TKA)}</td>
                              </>
                            ) : (
                              <td className="px-3 py-3 text-center font-bold text-[#4B3B78]">
                                {renderScore(activeKey ? comps[activeKey] : null)}
                              </td>
                            )}
                            <td className="px-3 py-3 text-center font-bold text-[#172033]">
                              {subj.final_score !== null && subj.final_score !== undefined ? subj.final_score : '-'}
                            </td>
                            <td className="px-3 py-3 text-center">
                              <span
                                className={`inline-flex items-center justify-center px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                                  subj.final_score === null || subj.final_score === undefined
                                    ? 'bg-[#F8F9FC] text-[#667085] border-[#E5E7EB]'
                                    : subj.is_passed
                                    ? 'bg-[#F7FCF9] text-[#1C5038] border-[#A9D8BC]'
                                    : 'bg-[#FFF9F8] text-[#C0392B] border-[#E6B8B3]'
                                }`}
                              >
                                {subj.predicate || '-'}
                              </span>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 5: POIN PELANGGARAN & KEDISIPLINAN */}
          {activeTab === 'pelanggaran' && (
            <div className="rounded-[12px] border border-[#E5E7EB] bg-white p-6 shadow-xs space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold text-[#172033]">
                    Poin Pelanggaran &amp; Kedisiplinan
                  </h2>
                  <p className="text-xs text-[#667085]">
                    Transparansi catatan pelanggaran tata tertib dan bobot poin yang diinputkan Guru BK / Tim Tata Tertib.
                  </p>
                </div>
                <div
                  className={`rounded-[10px] border px-4 py-2.5 text-right shrink-0 ${
                    (violationRecap?.total_points || 0) >= 25
                      ? 'border-[#E6B8B3] bg-[#FFF9F8]'
                      : 'border-[#A9D8BC] bg-[#F7FCF9]'
                  }`}
                >
                  <p
                    className={`text-[10px] font-bold uppercase ${
                      (violationRecap?.total_points || 0) >= 25 ? 'text-[#C0392B]' : 'text-[#1C5038]'
                    }`}
                  >
                    Akumulasi Poin
                  </p>
                  <p
                    className={`text-xl font-bold ${
                      (violationRecap?.total_points || 0) >= 25 ? 'text-[#C0392B]' : 'text-[#2E7D5B]'
                    }`}
                  >
                    {violationRecap?.total_points || 0} Poin
                  </p>
                </div>
              </div>

              {kesiswaanLoading ? (
                <div className="rounded-[10px] border border-[#E5E7EB] bg-[#F8F9FC] p-6 text-center text-xs text-[#667085]">
                  Memuat catatan kedisiplinan siswa...
                </div>
              ) : !violationRecap?.violations || violationRecap.violations.length === 0 ? (
                <div className="rounded-[10px] border border-dashed border-[#E5E7EB] bg-[#F8F9FC] p-8 text-center space-y-2">
                  <p className="text-sm font-bold text-[#172033]">Tidak Ada Catatan Pelanggaran</p>
                  <p className="text-xs text-[#667085] max-w-md mx-auto">
                    Pertahankan kedisiplinan dan etika belajar. Setiap input pelanggaran dari Guru BK / Tim Tata Tertib akan tampil otomatis di sini.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-[10px] border border-[#E5E7EB]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-[#F8F9FC] text-[#667085] border-b border-[#E5E7EB]">
                      <tr>
                        <th className="px-4 py-3 font-bold">Tanggal</th>
                        <th className="px-3 py-3 font-bold">Jenis Pelanggaran</th>
                        <th className="px-3 py-3 font-bold text-center">Kategori</th>
                        <th className="px-3 py-3 font-bold text-center">Poin</th>
                        <th className="px-4 py-3 font-bold">Tindak Lanjut</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E7EB]">
                      {violationRecap.violations.map((v) => (
                        <tr key={v.id} className="hover:bg-[#FAF9FD]">
                          <td className="px-4 py-3 font-mono text-[#667085]">{v.incident_date}</td>
                          <td className="px-3 py-3">
                            <div className="font-bold text-[#172033]">{v.category_name}</div>
                            {v.description && <p className="text-[11px] text-[#667085]">{v.description}</p>}
                          </td>
                          <td className="px-3 py-3 text-center">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FFF6D6] text-[#5C4305] border border-[#F9DD82]">
                              {v.level}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-center font-bold text-[#C0392B]">+{v.points}</td>
                          <td className="px-4 py-3 text-[#667085]">{v.action_taken || '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 6: CATATAN PRESTASI */}
          {activeTab === 'prestasi' && (
            <div className="rounded-[12px] border border-[#E5E7EB] bg-white p-6 shadow-xs space-y-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-[#172033]">Catatan Prestasi Siswa</h2>
                  <p className="text-xs text-[#667085]">
                    Penghargaan lomba akademik, non-akademik, serta kejuaraan yang terverifikasi sekolah.
                  </p>
                </div>
                <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-[#FFF6D6] text-[#5C4305] border border-[#F9DD82]">
                  {achievements.length} Prestasi
                </span>
              </div>

              {kesiswaanLoading ? (
                <div className="rounded-[10px] border border-[#E5E7EB] bg-[#F8F9FC] p-6 text-center text-xs text-[#667085]">
                  Memuat portofolio prestasi siswa...
                </div>
              ) : achievements.length === 0 ? (
                <div className="rounded-[10px] border border-dashed border-[#F9DD82] bg-[#FFFDF4] p-8 text-center space-y-2">
                  <p className="text-sm font-bold text-[#172033]">Belum Ada Catatan Prestasi Terdaftar</p>
                  <p className="text-xs text-[#667085] max-w-md mx-auto">
                    Prestasi yang diverifikasi oleh Guru / Kesiswaan akan otomatis masuk ke portofolio ini.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {achievements.map((a) => (
                    <div key={a.id} className="rounded-[10px] border border-[#E5E7EB] bg-[#F8F9FC] p-4 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#FFF6D6] text-[#5C4305] border border-[#F9DD82]">
                          {a.level} {a.rank_or_predicate ? `· ${a.rank_or_predicate}` : ''}
                        </span>
                        <span className="text-[11px] font-mono text-[#667085]">{a.achieved_date}</span>
                      </div>
                      <h3 className="text-sm font-bold text-[#172033]">{a.title}</h3>
                      <p className="text-[11px] text-[#667085]">
                        Penyelenggara: {a.organizer || '-'} · Diverifikasi oleh {a.verified_by_name || 'Guru'}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 7: BIMBINGAN KONSELING (BK) */}
          {activeTab === 'bk' && (
            <div className="rounded-[12px] border border-[#E5E7EB] bg-white p-6 shadow-xs space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-[#172033]">
                    Bimbingan Konseling (BK) — Kelas {displayClass}
                  </h2>
                  <p className="text-xs text-[#667085]">
                    Guru BK Pembina Kelas:{' '}
                    <strong className="text-[#4B3B78]">
                      {bkPlot?.counselor_name || 'Tim Guru BK Sekolah'}
                    </strong>
                    {' '}· Jadwal booking &amp; Resume resmi konseling Anda.
                  </p>
                </div>
                <a
                  href={buildPortalAppUrl('kesiswaan', '/bk/konseling', user)}
                  className="px-4 py-2 rounded-[8px] bg-[#4B3B78] text-xs font-bold text-white hover:bg-[#3D2E66] shrink-0"
                >
                  Konsultasi Bot AI &amp; Booking BK →
                </a>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-[10px] border border-[#E5E7EB] bg-[#F8F9FC] p-5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold text-[#172033]">Jadwal Booking Aktif</p>
                    <span className="text-[11px] font-semibold text-[#4B3B78]">{bkAppointments.length} pengajuan</span>
                  </div>
                  {bkAppointments.length === 0 ? (
                    <p className="text-xs text-[#667085] leading-relaxed">
                      Belum ada jadwal konseling aktif saat ini. Gunakan asisten Bot AI BK terlebih dahulu jika membutuhkan arahan awal atau booking tatap muka bersama Guru BK rombelmu.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {bkAppointments.slice(0, 3).map((appt) => (
                        <div key={appt.id} className="rounded-[8px] border border-[#E5E7EB] bg-white p-3 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[#172033] truncate">{appt.topic}</span>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#EDEAF5] text-[#30264F]">
                              {appt.status}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#667085]">
                            {appt.scheduled_date || appt.preferred_date} ({appt.scheduled_time || appt.preferred_time || '-'}) · {appt.counselor_name || 'Guru BK'}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-[10px] border border-[#A8CBDD] bg-[#E4F1F8]/50 p-5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold text-[#183A4B]">Resume &amp; Feedback Resmi Guru BK</p>
                    <span className="text-[11px] font-semibold text-[#183A4B]">{bkRecords.length} catatan</span>
                  </div>
                  {bkRecords.length === 0 ? (
                    <p className="text-xs text-[#183A4B]/80 leading-relaxed">
                      Setelah sesi tatap muka bersama Guru BK selesai, rangkuman resmi dan langkah tindak lanjut akan diterbitkan di bagian ini (catatan internal BK tetap terjaga kerahasiaannya).
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {bkRecords.slice(0, 3).map((rec) => (
                        <div key={rec.id} className="rounded-[8px] border border-[#A8CBDD] bg-white p-3 space-y-1">
                          <div className="flex items-center justify-between text-[11px] text-[#667085]">
                            <span className="font-bold text-[#2E7D5B]">{rec.category}</span>
                            <span>{rec.session_date}</span>
                          </div>
                          <p className="text-xs text-[#172033]">{rec.student_resume || '-'}</p>
                          {rec.student_feedback && (
                            <p className="text-[11px] text-[#4B3B78]">Feedback: {rec.student_feedback}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Modal Layar Penuh Barcode QR */}
      {isBarcodeZoomOpen && barcodeUrl && (
        <div
          className="fixed inset-0 z-50 bg-[#172033]/75 flex items-center justify-center p-4"
          onClick={() => setIsBarcodeZoomOpen(false)}
        >
          <div
            className="bg-white rounded-[16px] p-6 max-w-sm w-full text-center space-y-4 shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-bold text-[#172033]">{displayName}</h3>
            <p className="text-xs text-[#667085]">Kelas {displayClass} · NISN {displayNisn}</p>
            <div className="p-4 rounded-[12px] border border-[#E5E7EB] bg-white inline-block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={barcodeUrl} alt="QR Fullscreen" className="w-64 h-64 object-contain" />
            </div>
            <div>
              <button
                type="button"
                onClick={() => setIsBarcodeZoomOpen(false)}
                className="w-full py-2.5 rounded-[8px] bg-[#4B3B78] text-xs font-bold text-white cursor-pointer"
              >
                Tutup Mode Scan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function StudentPortalPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-[#667085]">Memuat Portal Khusus Siswa...</div>}>
      <StudentPortalContent />
    </Suspense>
  );
}
