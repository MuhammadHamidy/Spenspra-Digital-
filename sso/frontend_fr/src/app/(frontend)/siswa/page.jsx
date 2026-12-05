'use client';

import React, { useEffect, useState, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/features/auth/presentation/useAuth';
import { getRole, isStudentRole, getDefaultLandingPath } from '@/lib/access/portalAccess';
import { accountApiAdapter } from '@/lib/features/auth/infrastructure/accountApiAdapter';
import { buildPortalAppUrl } from '@/lib/features/adminAccess/crossAppUrl';
import { PortalLauncherGrid, PortalSubpageHeader } from '@/components/PortalLauncherGrid';
import TimeFrameCalendar from '@/components/TimeFrameCalendar';
import {
  AUDIENCE_LABEL_MAP,
  CALENDAR_CATEGORIES,
  CATEGORY_LABEL_MAP,
  calendarApi,
  toCalendarCardEvent,
} from '@/lib/features/calendar/calendarApi';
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
    <div className="rounded-lg border border-neutral-300 bg-white p-5 shadow-xs space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-bold text-neutral-1000">
            Grafik Performa Belajar (Acuan KKM {effectiveKkm})
          </h3>
          <p className="text-xs text-neutral-700">
            Tren perkembangan rata-rata nilai siswa dari Tugas, Keaktifan, UH, UTS, UAS, hingga TKA.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-success-50 text-success-800 border border-success-300 self-start sm:self-center">
          <span className="w-2 h-2 rounded-full bg-success-500" />
          <span>Garis Ketuntasan: {effectiveKkm}</span>
        </span>
      </div>

      {/* SVG Chart Canvas sesuai DESIGN fix.md */}
      <div className="rounded-[10px] border border-neutral-300 bg-neutral-100 p-4 space-y-3">
        <div className="w-full overflow-x-auto">
          <svg viewBox="0 0 600 180" className="w-full min-w-110 h-44" role="img" aria-label="Grafik Performa Belajar Siswa">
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
            <div className="rounded-md border border-neutral-300 bg-white px-3.5 py-2.5 flex items-center justify-between">
              <span className="text-[11px] font-semibold text-neutral-700">Rata-Rata Nilai Akhir</span>
              <span className="text-sm font-bold text-primary-500">
                {summary.overall_average !== null && summary.overall_average !== undefined ? summary.overall_average : '-'}
              </span>
            </div>
            <div className="rounded-md border border-success-300 bg-success-50 px-3.5 py-2.5 flex items-center justify-between">
              <span className="text-[11px] font-semibold text-success-800">Mapel Tuntas KKM</span>
              <span className="text-sm font-bold text-success-500">
                {summary.passed_count || 0} / {summary.graded_subject_count || summary.subject_count || 0}
              </span>
            </div>
            <div className="rounded-md border border-neutral-300 bg-white px-3.5 py-2.5 flex items-center justify-between">
              <span className="text-[11px] font-semibold text-neutral-700">Nilai Tertinggi</span>
              <span className="text-sm font-bold text-neutral-1000">
                {summary.highest_score !== null && summary.highest_score !== undefined ? summary.highest_score : '-'}
              </span>
            </div>
          </div>
        )}

        <div className="rounded-md border border-neutral-300 bg-white p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-neutral-700 leading-relaxed">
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
              className="px-3 py-1.5 rounded-md border border-neutral-300 bg-neutral-100 text-xs font-semibold text-neutral-1000 hover:border-primary-500 cursor-pointer"
            >
              Lihat Rekap Nilai
            </button>
            <a
              href={cbtUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-md bg-primary-500 text-xs font-semibold text-white hover:bg-primary-700"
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
  const rawTab = String(searchParams?.get('tab') || '').toLowerCase();
  const [activeTab, setActiveTab] = useState(VALID_STUDENT_TABS.has(rawTab) ? rawTab : null);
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
  const [calendarEvents, setCalendarEvents] = useState([]);
  const [calendarLoading, setCalendarLoading] = useState(false);
  const [selectedCalendarEvent, setSelectedCalendarEvent] = useState(null);

  const role = getRole(user);
  const isSiswa = isStudentRole(role);

  useEffect(() => {
    setActiveTab(VALID_STUDENT_TABS.has(rawTab) ? rawTab : null);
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

  useEffect(() => {
    if (!user || !isSiswa) return;
    let active = true;
    setCalendarLoading(true);
    calendarApi
      .listEvents()
      .then((rows) => {
        if (active) setCalendarEvents(Array.isArray(rows) ? rows : []);
      })
      .catch(() => {
        if (active) setCalendarEvents([]);
      })
      .finally(() => {
        if (active) setCalendarLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user, isSiswa]);

  const handleSelectTab = (tabKey) => {
    setActiveTab(tabKey || null);
    router.push(tabKey ? `/siswa?tab=${tabKey}` : '/siswa');
  };

  if (loading || !user) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-3 border-primary-500 border-t-transparent" />
          <p className="text-xs font-semibold text-neutral-700">Memuat Portal Khusus Siswa...</p>
        </div>
      </div>
    );
  }

  if (!isSiswa) {
    const fallbackHref = getDefaultLandingPath(user);
    return (
      <div className="max-w-xl mx-auto rounded-xl border border-neutral-300 bg-white p-8 text-center shadow-sm space-y-4">
        <span className="inline-flex px-3 py-1 rounded-full text-xs font-bold bg-accent-100 text-accent-1000 border border-accent-300">
          Akses Terbatas Portal Siswa
        </span>
        <h2 className="text-lg font-bold text-neutral-1000">
          Halaman ini khusus untuk Peserta Didik (NISN)
        </h2>
        <p className="text-xs text-neutral-700 leading-relaxed">
          Anda sedang masuk dengan peran <strong>{role || 'Staf/Guru'}</strong>. Silakan kembali ke ruang kerja sesuai peran Anda.
        </p>
        <div className="flex justify-center gap-3 pt-2">
          <Link
            href={fallbackHref || '/'}
            className="px-4 py-2 rounded-md bg-primary-500 text-xs font-bold text-white hover:bg-primary-700"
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

  const studentLauncherCards = [
    {
      key: 'beranda',
      title: 'Beranda & Performa',
      description: 'Ringkasan profil belajar, akses ujian CBT, serta grafik tren nilai terhadap KKM.',
      icon: 'dashboard',
      tone: 'primary',
      featured: true,
      onClick: () => handleSelectTab('beranda'),
    },
    {
      key: 'jadwal',
      title: 'Jadwal Pelajaran',
      description: 'Jadwal pelajaran Senin–Sabtu sesuai rombel kelas aktif beserta guru mapel.',
      icon: 'calendar',
      tone: 'secondary',
      onClick: () => handleSelectTab('jadwal'),
    },
    {
      key: 'kalender',
      title: 'Kalender Pendidikan',
      description: 'Agenda resmi kegiatan sekolah, jadwal ujian semester, hari libur & ekstrakurikuler.',
      icon: 'calendar',
      tone: 'accent',
      badge: calendarEvents.length > 0 ? `${calendarEvents.length} Agenda` : '',
      onClick: () => handleSelectTab('kalender'),
    },
    {
      key: 'barcode',
      title: 'Kartu Barcode QR',
      description: 'Kartu identitas QR digital resmi untuk presensi harian & e-Perpustakaan.',
      icon: 'qr',
      tone: 'accent',
      onClick: () => handleSelectTab('barcode'),
    },
    {
      key: 'nilai',
      title: 'Rekap Nilai Lengkap',
      description: 'Pantau nilai Tugas, Keaktifan, UH, UTS, UAS, dan TKA setiap mata pelajaran.',
      icon: 'chart',
      tone: 'success',
      onClick: () => handleSelectTab('nilai'),
    },
    {
      key: 'pelanggaran',
      title: 'Poin Pelanggaran',
      description: 'Catatan kedisiplinan tata tertib sekolah dan akumulasi poin pembinaan.',
      icon: 'shield',
      tone: 'danger',
      badge: violationRecap.total_points > 0 ? `${violationRecap.total_points} Poin` : '',
      onClick: () => handleSelectTab('pelanggaran'),
    },
    {
      key: 'prestasi',
      title: 'Catatan Prestasi',
      description: 'Daftar kejuaraan, penghargaan akademik/non-akademik, dan sertifikat terverifikasi.',
      icon: 'trophy',
      tone: 'accent',
      badge: achievements.length > 0 ? `${achievements.length} Prestasi` : '',
      onClick: () => handleSelectTab('prestasi'),
    },
    {
      key: 'bk',
      title: 'Bimbingan Konseling',
      description: 'Booking sesi konseling Guru BK rombelmu serta lihat resume & feedback resmi.',
      icon: 'chat',
      tone: 'primary',
      onClick: () => handleSelectTab('bk'),
    },
    {
      key: 'cbt',
      title: 'Spenspra Belajar (CBT)',
      description: 'Masuk ke pusat materi ajar, tugas mandiri, Ulangan Harian, UTS, UAS & TKA.',
      icon: 'academic',
      tone: 'secondary',
      href: cbtBelajarUrl,
      external: true,
    },
    {
      key: 'perpus',
      title: 'e-Perpustakaan',
      description: 'Jelajahi koleksi buku digital dan kirim karya tulis ke kurator sekolah.',
      icon: 'library',
      tone: 'success',
      href: perpusUrl,
      external: true,
    },
  ];

  const studentMetaBadges = [
    {
      label: `Kelas ${displayClass}`,
      className: 'bg-secondary-100 text-secondary-1000 border border-secondary-300',
    },
    {
      label: `NISN ${displayNisn}`,
    },
    ...(period?.year
      ? [{ label: `T.A ${period.year} · Semester ${period.semester || 'AKTIF'}` }]
      : []),
  ];

  return (
    <div className="space-y-6">
      {!activeTab ? (
        <PortalLauncherGrid
          greetingName={displayName}
          roleLabel="Portal Khusus Siswa"
          metaBadges={studentMetaBadges}
          cards={studentLauncherCards}
        />
      ) : (
        <>
          <PortalSubpageHeader
            backLabel="Kembali ke Menu Portal Siswa"
            onBack={() => handleSelectTab(null)}
            badgeLabel={`Portal Siswa · Kelas ${displayClass} · NISN ${displayNisn}`}
            title={activeTabMeta.label}
            description={activeTabMeta.description}
            actions={
              <>
                {activeTab !== 'barcode' && (
                  <button
                    type="button"
                    onClick={() => handleSelectTab('barcode')}
                    className="px-3.5 py-2 rounded-md border border-primary-300 bg-primary-50 text-xs font-semibold text-primary-500 hover:bg-primary-100 cursor-pointer"
                  >
                    Kartu Barcode QR
                  </button>
                )}
                <a
                  href={cbtBelajarUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 rounded-md bg-primary-500 text-xs font-semibold text-neutral-50 hover:bg-primary-700"
                >
                  Spenspra Belajar ↗
                </a>
              </>
            }
          />

          <div className="space-y-6">
          {/* TAB 1: BERANDA & GRAFIK PERFORMA */}
          {activeTab === 'beranda' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                {[
                  { title: 'Spenspra Belajar (UH)', badge: 'Materi & UH', href: cbtBelajarUrl, cls: 'bg-primary-100 text-primary-800 border-primary-300' },
                  { title: 'Ujian UTS (ASTS)', badge: 'Tengah Semester', href: cbtUtsUrl, cls: 'bg-secondary-100 text-secondary-1000 border-secondary-300' },
                  { title: 'Ujian UAS (ASAS)', badge: 'Proktor', href: cbtUasUrl, cls: 'bg-primary-100 text-primary-800 border-primary-500/40' },
                  { title: 'Ujian TKA', badge: 'Proktor', href: cbtTkaUrl, cls: 'bg-success-50 text-success-800 border-success-300' },
                ].map((cbt) => (
                  <a
                    key={cbt.title}
                    href={cbt.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-lg border border-neutral-300 bg-white p-4 shadow-xs hover:border-primary-500 transition flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${cbt.cls}`}>
                        {cbt.badge}
                      </span>
                      <h3 className="text-sm font-bold text-neutral-1000">{cbt.title}</h3>
                    </div>
                    <span className="text-xs font-bold text-primary-500">Buka Kanal ↗</span>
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
                <div className="rounded-lg border border-neutral-300 bg-white p-5 shadow-xs flex flex-col justify-between gap-3">
                  <div className="space-y-1">
                    <span className="text-[11px] font-bold text-success-500 uppercase tracking-wider">Literasi</span>
                    <h3 className="text-base font-bold text-neutral-1000">e-Perpustakaan &amp; Karya Tulis</h3>
                    <p className="text-xs text-neutral-700">Pinjam koleksi buku atau kirim karya tulis untuk dikurasi pustakawan.</p>
                  </div>
                  <a
                    href={perpusUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-bold text-primary-500 hover:underline"
                  >
                    Buka e-Perpustakaan ↗
                  </a>
                </div>

                <div className="rounded-lg border border-neutral-300 bg-white p-5 shadow-xs flex flex-col justify-between gap-3">
                  <div className="space-y-1">
                    <span className="text-[11px] font-bold text-secondary-500 uppercase tracking-wider">Konseling</span>
                    <h3 className="text-base font-bold text-neutral-1000">Bimbingan Konseling (BK)</h3>
                    <p className="text-xs text-neutral-700">Akses konsultasi Bot AI, jadwalkan temu Guru BK rombelmu, &amp; lihat feedback resmi.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSelectTab('bk')}
                    className="text-left text-xs font-bold text-primary-500 hover:underline cursor-pointer"
                  >
                    Buka Menu Konseling BK →
                  </button>
                </div>
              </div>
            </>
          )}

          {/* TAB 2: JADWAL PELAJARAN */}
          {activeTab === 'jadwal' && (
            <div className="rounded-lg border border-neutral-300 bg-white p-6 shadow-xs space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-neutral-1000">
                    Jadwal Pelajaran — Kelas {displayClass}
                  </h2>
                  <p className="text-xs text-neutral-700">
                    Jadwal jam pelajaran per hari beserta guru mapel pengampu rombel Anda.
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {DAYS.map((day) => (
                    <button
                      key={day}
                      type="button"
                      onClick={() => setSelectedDay(day)}
                      className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer transition ${
                        selectedDay === day
                          ? 'bg-primary-500 text-white'
                          : 'bg-neutral-100 text-neutral-700 border border-neutral-300 hover:bg-white'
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
                    <div className="rounded-[10px] border border-neutral-300 bg-neutral-100 p-8 text-center text-xs text-neutral-700">
                      Memuat jadwal pelajaran Kelas {displayClass}...
                    </div>
                  );
                }
                if (daySchedules.length === 0) {
                  return (
                    <div className="rounded-[10px] border border-dashed border-primary-300 bg-primary-50 p-8 text-center space-y-2">
                      <p className="text-sm font-bold text-neutral-1000">
                        Jadwal Hari {selectedDay} Belum Diterbitkan
                      </p>
                      <p className="text-xs text-neutral-700 max-w-lg mx-auto leading-relaxed">
                        Jadwal pelajaran resmi untuk Kelas <strong>{displayClass}</strong> pada hari {selectedDay} akan tampil otomatis begitu Kurikulum mem-plotting jam pelajaran.
                      </p>
                    </div>
                  );
                }
                return (
                  <div className="overflow-x-auto rounded-[10px] border border-neutral-300">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-neutral-100 text-neutral-700 border-b border-neutral-300">
                        <tr>
                          <th className="px-4 py-3 font-bold">Jam Ke</th>
                          <th className="px-4 py-3 font-bold">Waktu</th>
                          <th className="px-4 py-3 font-bold">Mata Pelajaran</th>
                          <th className="px-4 py-3 font-bold">Guru Pengampu</th>
                          <th className="px-4 py-3 font-bold">Ruang</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-300">
                        {daySchedules.map((sch) => (
                          <tr key={sch.id} className="hover:bg-primary-50">
                            <td className="px-4 py-3 font-bold text-primary-500">JP {sch.period_number}</td>
                            <td className="px-4 py-3 font-mono text-neutral-700">
                              {sch.start_time} - {sch.end_time}
                            </td>
                            <td className="px-4 py-3 font-bold text-neutral-1000">
                              {sch.subject_name || sch.subject_code}
                            </td>
                            <td className="px-4 py-3 text-neutral-1000">
                              {sch.teacher_name || sch.teacher_sso_id || '-'}
                            </td>
                            <td className="px-4 py-3 text-neutral-700">{sch.room_name || '-'}</td>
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
            <div className="rounded-lg border border-neutral-300 bg-white p-6 shadow-xs space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-neutral-1000">Kartu Barcode Digital Siswa</h2>
                  <p className="text-xs text-neutral-700">
                    Tunjukkan QR Code ini saat presensi harian atau peminjaman buku di e-Perpustakaan.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {barcodeUrl && (
                    <>
                      <button
                        type="button"
                        onClick={() => setIsBarcodeZoomOpen(true)}
                        className="px-3.5 py-2 rounded-md border border-neutral-300 bg-neutral-100 text-xs font-bold text-neutral-1000 hover:border-primary-500 cursor-pointer"
                      >
                        Mode Layar Penuh
                      </button>
                      <a
                        href={barcodeUrl}
                        download={`Barcode_${displayNisn}_${displayClass}.png`}
                        className="px-3.5 py-2 rounded-md bg-primary-500 text-xs font-bold text-white hover:bg-primary-700"
                      >
                        Unduh QR PNG
                      </a>
                    </>
                  )}
                </div>
              </div>

              <div className="max-w-md mx-auto rounded-xl border-2 border-primary-500 bg-white overflow-hidden shadow-sm">
                <div className="bg-primary-500 px-5 py-3.5 text-white flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold tracking-wide">SMP NEGERI 1 PRAMBON</p>
                    <p className="text-[10px] text-white/80">Kartu Identitas Digital Peserta Didik</p>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-accent-500 text-neutral-1000">
                    {studentRecord?.barcode_status || 'ACTIVE'}
                  </span>
                </div>

                <div className="p-6 flex flex-col items-center text-center space-y-4">
                  <div className="w-52 h-52 rounded-lg border border-neutral-300 bg-neutral-100 flex items-center justify-center p-3">
                    {recordLoading ? (
                      <span className="text-xs text-neutral-700">Memuat QR Code...</span>
                    ) : barcodeUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={barcodeUrl} alt={`QR Barcode ${displayName}`} className="w-full h-full object-contain" />
                    ) : (
                      <span className="text-xs text-danger-500 px-3">
                        {barcodeError || 'QR Barcode belum diterbitkan oleh Admin SSO.'}
                      </span>
                    )}
                  </div>

                  <div className="space-y-1">
                    <h3 className="text-base font-bold text-neutral-1000">{displayName}</h3>
                    <p className="text-xs font-semibold text-primary-500">Rombel: Kelas {displayClass}</p>
                    <p className="text-xs font-mono text-neutral-700">NISN: {displayNisn}</p>
                    {barcodeToken && (
                      <p className="text-[11px] font-mono bg-neutral-100 px-2.5 py-1 rounded-sm border border-neutral-300 text-neutral-1000 inline-block mt-1">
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
            <div className="rounded-lg border border-neutral-300 bg-white p-6 shadow-xs space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-neutral-1000">
                    Rekap Nilai Akademik Lengkap
                  </h2>
                  <p className="text-xs text-neutral-700">
                    Tugas, Keaktifan, Ulangan Harian, UTS, UAS, hingga TKA sesuai input guru mapel masing-masing.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={raporUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-2 rounded-md bg-primary-500 text-xs font-bold text-white hover:bg-primary-700"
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
                        ? 'bg-primary-500 text-white'
                        : 'bg-neutral-100 text-neutral-700 border border-neutral-300 hover:bg-white'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>

              <div className="overflow-x-auto rounded-[10px] border border-neutral-300">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-neutral-100 text-neutral-700 border-b border-neutral-300">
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
                        <th className="px-3 py-3 font-bold text-center text-primary-500">
                          Nilai {selectedGradeFilter}
                        </th>
                      )}
                      <th className="px-3 py-3 font-bold text-center">Nilai Akhir</th>
                      <th className="px-3 py-3 font-bold text-center">Predikat</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-300">
                    {gradeLoading ? (
                      <tr>
                        <td colSpan={selectedGradeFilter === 'Semua' ? 9 : 4} className="px-4 py-10 text-center text-neutral-700">
                          Memuat rincian nilai komponen dari e-Rapor...
                        </td>
                      </tr>
                    ) : !gradeRecap?.subjects || gradeRecap.subjects.length === 0 ? (
                      <tr>
                        <td colSpan={selectedGradeFilter === 'Semua' ? 9 : 4} className="px-4 py-10 text-center text-neutral-700">
                          Belum ada rincian nilai komponen ({selectedGradeFilter}) yang disinkronkan oleh guru pengampu pada semester ini.
                        </td>
                      </tr>
                    ) : (
                      gradeRecap.subjects.map((subj) => {
                        const comps = subj.components || {};
                        const activeKey = GRADE_FILTER_KEY_MAP[selectedGradeFilter];
                        const renderScore = (val) =>
                          val !== null && val !== undefined ? (
                            <span className="font-semibold text-neutral-1000">{val}</span>
                          ) : (
                            <span className="text-neutral-500">-</span>
                          );
                        return (
                          <tr key={`${subj.subject_code}-${subj.academic_year}-${subj.semester}`} className="hover:bg-primary-50">
                            <td className="px-4 py-3">
                              <div className="font-bold text-neutral-1000">{subj.subject_name || subj.subject_code}</div>
                              <div className="text-[10px] font-mono text-neutral-700">{subj.subject_code}</div>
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
                              <td className="px-3 py-3 text-center font-bold text-primary-500">
                                {renderScore(activeKey ? comps[activeKey] : null)}
                              </td>
                            )}
                            <td className="px-3 py-3 text-center font-bold text-neutral-1000">
                              {subj.final_score !== null && subj.final_score !== undefined ? subj.final_score : '-'}
                            </td>
                            <td className="px-3 py-3 text-center">
                              <span
                                className={`inline-flex items-center justify-center px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                                  subj.final_score === null || subj.final_score === undefined
                                    ? 'bg-neutral-100 text-neutral-700 border-neutral-300'
                                    : subj.is_passed
                                    ? 'bg-success-50 text-success-800 border-success-300'
                                    : 'bg-danger-50 text-danger-500 border-[#E6B8B3]'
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
            <div className="rounded-lg border border-neutral-300 bg-white p-6 shadow-xs space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold text-neutral-1000">
                    Poin Pelanggaran &amp; Kedisiplinan
                  </h2>
                  <p className="text-xs text-neutral-700">
                    Transparansi catatan pelanggaran tata tertib dan bobot poin yang diinputkan Guru BK / Tim Tata Tertib.
                  </p>
                </div>
                <div
                  className={`rounded-[10px] border px-4 py-2.5 text-right shrink-0 ${
                    (violationRecap?.total_points || 0) >= 25
                      ? 'border-[#E6B8B3] bg-danger-50'
                      : 'border-success-300 bg-success-50'
                  }`}
                >
                  <p
                    className={`text-[10px] font-bold uppercase ${
                      (violationRecap?.total_points || 0) >= 25 ? 'text-danger-500' : 'text-success-800'
                    }`}
                  >
                    Akumulasi Poin
                  </p>
                  <p
                    className={`text-xl font-bold ${
                      (violationRecap?.total_points || 0) >= 25 ? 'text-danger-500' : 'text-success-500'
                    }`}
                  >
                    {violationRecap?.total_points || 0} Poin
                  </p>
                </div>
              </div>

              {kesiswaanLoading ? (
                <div className="rounded-[10px] border border-neutral-300 bg-neutral-100 p-6 text-center text-xs text-neutral-700">
                  Memuat catatan kedisiplinan siswa...
                </div>
              ) : !violationRecap?.violations || violationRecap.violations.length === 0 ? (
                <div className="rounded-[10px] border border-dashed border-neutral-300 bg-neutral-100 p-8 text-center space-y-2">
                  <p className="text-sm font-bold text-neutral-1000">Tidak Ada Catatan Pelanggaran</p>
                  <p className="text-xs text-neutral-700 max-w-md mx-auto">
                    Pertahankan kedisiplinan dan etika belajar. Setiap input pelanggaran dari Guru BK / Tim Tata Tertib akan tampil otomatis di sini.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-[10px] border border-neutral-300">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-neutral-100 text-neutral-700 border-b border-neutral-300">
                      <tr>
                        <th className="px-4 py-3 font-bold">Tanggal</th>
                        <th className="px-3 py-3 font-bold">Jenis Pelanggaran</th>
                        <th className="px-3 py-3 font-bold text-center">Kategori</th>
                        <th className="px-3 py-3 font-bold text-center">Poin</th>
                        <th className="px-4 py-3 font-bold">Tindak Lanjut</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-300">
                      {violationRecap.violations.map((v) => (
                        <tr key={v.id} className="hover:bg-primary-50">
                          <td className="px-4 py-3 font-mono text-neutral-700">{v.incident_date}</td>
                          <td className="px-3 py-3">
                            <div className="font-bold text-neutral-1000">{v.category_name}</div>
                            {v.description && <p className="text-[11px] text-neutral-700">{v.description}</p>}
                          </td>
                          <td className="px-3 py-3 text-center">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-accent-100 text-accent-1000 border border-accent-300">
                              {v.level}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-center font-bold text-danger-500">+{v.points}</td>
                          <td className="px-4 py-3 text-neutral-700">{v.action_taken || '-'}</td>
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
            <div className="rounded-lg border border-neutral-300 bg-white p-6 shadow-xs space-y-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-neutral-1000">Catatan Prestasi Siswa</h2>
                  <p className="text-xs text-neutral-700">
                    Penghargaan lomba akademik, non-akademik, serta kejuaraan yang terverifikasi sekolah.
                  </p>
                </div>
                <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-accent-100 text-accent-1000 border border-accent-300">
                  {achievements.length} Prestasi
                </span>
              </div>

              {kesiswaanLoading ? (
                <div className="rounded-[10px] border border-neutral-300 bg-neutral-100 p-6 text-center text-xs text-neutral-700">
                  Memuat portofolio prestasi siswa...
                </div>
              ) : achievements.length === 0 ? (
                <div className="rounded-[10px] border border-dashed border-accent-300 bg-[#FFFDF4] p-8 text-center space-y-2">
                  <p className="text-sm font-bold text-neutral-1000">Belum Ada Catatan Prestasi Terdaftar</p>
                  <p className="text-xs text-neutral-700 max-w-md mx-auto">
                    Prestasi yang diverifikasi oleh Guru / Kesiswaan akan otomatis masuk ke portofolio ini.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {achievements.map((a) => (
                    <div key={a.id} className="rounded-[10px] border border-neutral-300 bg-neutral-100 p-4 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-accent-100 text-accent-1000 border border-accent-300">
                          {a.level} {a.rank_or_predicate ? `· ${a.rank_or_predicate}` : ''}
                        </span>
                        <span className="text-[11px] font-mono text-neutral-700">{a.achieved_date}</span>
                      </div>
                      <h3 className="text-sm font-bold text-neutral-1000">{a.title}</h3>
                      <p className="text-[11px] text-neutral-700">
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
            <div className="rounded-lg border border-neutral-300 bg-white p-6 shadow-xs space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-neutral-1000">
                    Bimbingan Konseling (BK) — Kelas {displayClass}
                  </h2>
                  <p className="text-xs text-neutral-700">
                    Guru BK Pembina Kelas:{' '}
                    <strong className="text-primary-500">
                      {bkPlot?.counselor_name || 'Tim Guru BK Sekolah'}
                    </strong>
                    {' '}· Jadwal booking &amp; Resume resmi konseling Anda.
                  </p>
                </div>
                <a
                  href={buildPortalAppUrl('kesiswaan', '/bk/konseling', user)}
                  className="px-4 py-2 rounded-md bg-primary-500 text-xs font-bold text-white hover:bg-primary-700 shrink-0"
                >
                  Konsultasi Bot AI &amp; Booking BK →
                </a>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-[10px] border border-neutral-300 bg-neutral-100 p-5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold text-neutral-1000">Jadwal Booking Aktif</p>
                    <span className="text-[11px] font-semibold text-primary-500">{bkAppointments.length} pengajuan</span>
                  </div>
                  {bkAppointments.length === 0 ? (
                    <p className="text-xs text-neutral-700 leading-relaxed">
                      Belum ada jadwal konseling aktif saat ini. Gunakan asisten Bot AI BK terlebih dahulu jika membutuhkan arahan awal atau booking tatap muka bersama Guru BK rombelmu.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {bkAppointments.slice(0, 3).map((appt) => (
                        <div key={appt.id} className="rounded-md border border-neutral-300 bg-white p-3 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-neutral-1000 truncate">{appt.topic}</span>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary-100 text-primary-800">
                              {appt.status}
                            </span>
                          </div>
                          <p className="text-[11px] text-neutral-700">
                            {appt.scheduled_date || appt.preferred_date} ({appt.scheduled_time || appt.preferred_time || '-'}) · {appt.counselor_name || 'Guru BK'}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-[10px] border border-secondary-300 bg-secondary-100/50 p-5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold text-secondary-1000">Resume &amp; Feedback Resmi Guru BK</p>
                    <span className="text-[11px] font-semibold text-secondary-1000">{bkRecords.length} catatan</span>
                  </div>
                  {bkRecords.length === 0 ? (
                    <p className="text-xs text-secondary-1000/80 leading-relaxed">
                      Setelah sesi tatap muka bersama Guru BK selesai, rangkuman resmi dan langkah tindak lanjut akan diterbitkan di bagian ini (catatan internal BK tetap terjaga kerahasiaannya).
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {bkRecords.slice(0, 3).map((rec) => (
                        <div key={rec.id} className="rounded-md border border-secondary-300 bg-white p-3 space-y-1">
                          <div className="flex items-center justify-between text-[11px] text-neutral-700">
                            <span className="font-bold text-success-500">{rec.category}</span>
                            <span>{rec.session_date}</span>
                          </div>
                          <p className="text-xs text-neutral-1000">{rec.student_resume || '-'}</p>
                          {rec.student_feedback && (
                            <p className="text-[11px] text-primary-500">Feedback: {rec.student_feedback}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB KALENDER PENDIDIKAN */}
          {activeTab === 'kalender' && (
            <TimeFrameCalendar
              title="Kalender Pendidikan Sekolah"
              subtitle="Agenda kegiatan sekolah, jadwal ujian, hari libur, dan kegiatan siswa SMPN 1 Prambon."
              events={calendarEvents.map(toCalendarCardEvent)}
              categories={CALENDAR_CATEGORIES}
              initialView="weekly"
              canCreate={false}
              loading={calendarLoading}
              onSelectEvent={(card) => setSelectedCalendarEvent(card.raw)}
              emptyMessage="Belum ada kegiatan yang dijadwalkan oleh sekolah pada tanggal ini."
            />
          )}
          </div>
        </>
      )}

      {/* Modal Detail Agenda Kalender Pendidikan */}
      {selectedCalendarEvent && (
        <div
          className="fixed inset-0 z-50 bg-neutral-1000/50 flex items-center justify-center p-4"
          onClick={() => setSelectedCalendarEvent(null)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-neutral-300 bg-neutral-50 p-6 space-y-4 shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 border-b border-neutral-300 pb-3">
              <div className="space-y-1">
                <div className="flex flex-wrap gap-1.5">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-primary-100 text-primary-800 border border-primary-300">
                    {CATEGORY_LABEL_MAP[selectedCalendarEvent.category] || selectedCalendarEvent.category}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-secondary-100 text-secondary-1000 border border-secondary-300">
                    {AUDIENCE_LABEL_MAP[selectedCalendarEvent.audience] || selectedCalendarEvent.audience}
                  </span>
                </div>
                <h3 className="text-lg font-bold text-neutral-1000">{selectedCalendarEvent.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCalendarEvent(null)}
                className="text-xs font-semibold text-neutral-700 cursor-pointer"
              >
                Tutup
              </button>
            </div>
            <div className="space-y-2 text-xs text-neutral-700">
              <p>
                Tanggal:{' '}
                <strong className="text-neutral-1000">
                  {selectedCalendarEvent.start_date}
                  {selectedCalendarEvent.end_date &&
                  selectedCalendarEvent.end_date !== selectedCalendarEvent.start_date
                    ? ` s.d. ${selectedCalendarEvent.end_date}`
                    : ''}
                </strong>
              </p>
              <p>
                Waktu:{' '}
                <strong className="text-neutral-1000">
                  {selectedCalendarEvent.is_all_day
                    ? 'Sepanjang Hari'
                    : `${selectedCalendarEvent.start_time || '07:00'} – ${selectedCalendarEvent.end_time || 'Selesai'} WIB`}
                </strong>
              </p>
              {selectedCalendarEvent.location && (
                <p>
                  Lokasi: <strong className="text-neutral-1000">{selectedCalendarEvent.location}</strong>
                </p>
              )}
              {selectedCalendarEvent.description && (
                <p className="rounded-md border border-neutral-300 bg-neutral-100 p-3 text-neutral-1000 whitespace-pre-wrap leading-relaxed">
                  {selectedCalendarEvent.description}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Layar Penuh Barcode QR */}
      {isBarcodeZoomOpen && barcodeUrl && (
        <div
          className="fixed inset-0 z-50 bg-neutral-1000/75 flex items-center justify-center p-4"
          onClick={() => setIsBarcodeZoomOpen(false)}
        >
          <div
            className="bg-white rounded-xl p-6 max-w-sm w-full text-center space-y-4 shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-bold text-neutral-1000">{displayName}</h3>
            <p className="text-xs text-neutral-700">Kelas {displayClass} · NISN {displayNisn}</p>
            <div className="p-4 rounded-lg border border-neutral-300 bg-white inline-block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={barcodeUrl} alt="QR Fullscreen" className="w-64 h-64 object-contain" />
            </div>
            <div>
              <button
                type="button"
                onClick={() => setIsBarcodeZoomOpen(false)}
                className="w-full py-2.5 rounded-md bg-primary-500 text-xs font-bold text-white cursor-pointer"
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
    <Suspense fallback={<div className="p-6 text-xs text-neutral-700">Memuat Portal Khusus Siswa...</div>}>
      <StudentPortalContent />
    </Suspense>
  );
}
