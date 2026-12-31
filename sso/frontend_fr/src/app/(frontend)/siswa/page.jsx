'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Bell,
  CalendarBlank,
  ChartBar,
  ChartLineUp,
  ChatsCircle,
  CheckCircle,
  ClipboardText,
  GraduationCap,
  QrCode,
  ShieldCheck,
  Star,
  Trophy,
  UserCircle,
  UsersThree,
  WarningCircle,
} from '@phosphor-icons/react';
import { Badge, Button, Panel, StatCard, Tile } from '@/components/ui';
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
  fetchMyStudentSemesterHistory,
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

function getLocalTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatLocalIsoDate(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function computeDateRangeForMode(mode) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (mode === 'TODAY') {
    const iso = formatLocalIsoDate(today);
    return { dateFrom: iso, dateTo: iso };
  }
  if (mode === 'THIS_WEEK') {
    const wd = today.getDay();
    const diffToMon = wd === 0 ? -6 : 1 - wd;
    const mon = new Date(today);
    mon.setDate(today.getDate() + diffToMon);
    const sun = new Date(mon);
    sun.setDate(mon.getDate() + 6);
    return { dateFrom: formatLocalIsoDate(mon), dateTo: formatLocalIsoDate(sun) };
  }
  if (mode === 'LAST_WEEK') {
    const wd = today.getDay();
    const diffToMon = (wd === 0 ? -6 : 1 - wd) - 7;
    const mon = new Date(today);
    mon.setDate(today.getDate() + diffToMon);
    const sun = new Date(mon);
    sun.setDate(mon.getDate() + 6);
    return { dateFrom: formatLocalIsoDate(mon), dateTo: formatLocalIsoDate(sun) };
  }
  if (mode === 'THIS_MONTH') {
    const start = new Date(today.getFullYear(), today.getMonth(), 1);
    const end = new Date(today.getFullYear(), today.getMonth() + 1, 0);
    return { dateFrom: formatLocalIsoDate(start), dateTo: formatLocalIsoDate(end) };
  }
  if (mode === 'LAST_MONTH') {
    const start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const end = new Date(today.getFullYear(), today.getMonth(), 0);
    return { dateFrom: formatLocalIsoDate(start), dateTo: formatLocalIsoDate(end) };
  }
  return { dateFrom: '', dateTo: '' };
}

function parseStudentTeachingPhotos(raw) {
  if (!raw || typeof raw !== 'string') return [];
  const trimmed = raw.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed
          .map((item) => {
            if (typeof item === 'string') return item.trim();
            if (item && typeof item === 'object' && typeof item.data === 'string') {
              return item.data.trim();
            }
            return '';
          })
          .filter((url) => url.startsWith('data:image/'));
      }
    } catch {
      return [];
    }
    return [];
  }
  return trimmed.startsWith('data:image/') ? [trimmed] : [];
}

function diffDaysFromToday(dateStr, todayIso) {
  const p1 = String(todayIso || '').split('-').map(Number);
  const p2 = String(dateStr || '').split('-').map(Number);
  if (p1.length !== 3 || p2.length !== 3 || p1.some(Number.isNaN) || p2.some(Number.isNaN)) return 999;
  const d1 = new Date(p1[0], p1[1] - 1, p1[2]);
  const d2 = new Date(p2[0], p2[1] - 1, p2[2]);
  return Math.round((d2.getTime() - d1.getTime()) / (24 * 3600 * 1000));
}

function toEkskulCalendarCardEvent(ev) {
  const isCancelled = Boolean(ev.is_cancelled);
  const badge = isCancelled
    ? 'Diliburkan'
    : ev.is_enrolled
      ? 'Ekskul Saya'
      : 'Info Ekskul';
  const rawTitle = String(ev.title || `Latihan ${ev.extracurricular_name || 'Ekskul'}`);
  const title = isCancelled && !rawTitle.toLowerCase().includes('diliburkan')
    ? `[Diliburkan] ${rawTitle}`
    : rawTitle;
  return {
    id: ev.id,
    title,
    description: ev.description || '',
    category: 'EKSKUL',
    startDate: String(ev.start_date || '').slice(0, 10),
    endDate: String(ev.end_date || ev.start_date || '').slice(0, 10),
    startTime: ev.start_time || '',
    endTime: ev.end_time || '',
    isAllDay: false,
    isNonEffective: false,
    location: ev.location || '',
    badge,
    raw: {
      ...ev,
      category: 'EKSKUL',
      audience: ev.is_enrolled ? 'Ekskul Saya' : 'SISWA',
      is_ekskul_session: true,
    },
  };
}

function scoreToSvgY(score) {
  const clamped = Math.max(0, Math.min(100, Number(score) || 0));
  return Math.round((152 - (clamped / 100) * 132) * 100) / 100;
}

function PerformanceChartCard({ trend = [], summary = null, kkm = 75, loading = false, onOpenNilai }) {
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
    <Panel
      title={`Grafik Performa Belajar (Acuan KKM ${effectiveKkm})`}
      subtitle="Tren perkembangan rata-rata nilai siswa dari Tugas, Keaktifan, UH, UTS, UAS, hingga TKA."
      icon={<ChartLineUp size={20} weight="duotone" />}
      badges={
        <Badge category="ekskul" className="shrink-0">
          Garis Ketuntasan: {effectiveKkm}
        </Badge>
      }
    >
      <div className="kv-panel space-y-3">
        <div className="w-full overflow-x-auto">
          <svg viewBox="0 0 600 180" className="w-full min-w-110 h-44" role="img" aria-label="Grafik Performa Belajar Siswa">
            {[100, 75, 50, 25].map((tick) => {
              const y = scoreToSvgY(tick);
              return (
                <g key={tick}>
                  <line x1="44" y1={y} x2="576" y2={y} stroke="var(--border)" strokeWidth="1" />
                  <text x="8" y={y + 4} fontSize="10" fill="var(--text-muted)">{tick}</text>
                </g>
              );
            })}

            {/* Garis KKM */}
            <line
              x1="44"
              y1={kkmY}
              x2="576"
              y2={kkmY}
              stroke="var(--success)"
              strokeWidth="1.5"
              strokeDasharray="6 4"
            />
            <text x="480" y={kkmY - 6} fontSize="10" fontWeight="600" fill="var(--success)">
              KKM = {effectiveKkm}
            </text>

            {/* Garis Tren Nilai Nyata */}
            {activePoints.length >= 2 && (
              <polyline
                fill="none"
                stroke="var(--primary)"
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
                      ? 'var(--text-muted)'
                      : Number(p.score) >= effectiveKkm
                      ? 'var(--primary)'
                      : 'var(--danger)'
                  }
                  stroke="var(--surface)"
                  strokeWidth="1.5"
                />
                {p.hasScore && (
                  <text
                    x={p.cx}
                    y={Math.max(14, p.cy - 9)}
                    fontSize="10"
                    fontWeight="600"
                    textAnchor="middle"
                    fill="var(--text)"
                  >
                    {p.score}
                  </text>
                )}
                <text x={p.cx} y="168" fontSize="10" textAnchor="middle" fill="var(--text-muted)">
                  {p.label}
                </text>
              </g>
            ))}
          </svg>
        </div>

        {hasRealScores && summary && (
          <div className="stats-grid">
            <StatCard
              label="Rata-Rata Nilai Akhir"
              value={summary.overall_average !== null && summary.overall_average !== undefined ? summary.overall_average : 0}
              hint={summary.overall_average === null || summary.overall_average === undefined ? 'Belum tersedia' : undefined}
              category="nilai"
              icon={<ChartBar size={24} weight="duotone" />}
            />
            <StatCard
              label="Mapel Tuntas KKM"
              value={summary.passed_count || 0}
              hint={`dari ${summary.graded_subject_count || summary.subject_count || 0} mapel`}
              category="prestasi"
              icon={<CheckCircle size={24} weight="duotone" />}
            />
            <StatCard
              label="Nilai Tertinggi"
              value={summary.highest_score !== null && summary.highest_score !== undefined ? summary.highest_score : 0}
              hint={summary.highest_score === null || summary.highest_score === undefined ? 'Belum tersedia' : undefined}
              category="akademik"
              icon={<Trophy size={24} weight="duotone" />}
            />
          </div>
        )}

        <div className="list-item">
          <p className="list-meta">
            {loading
              ? 'Sedang menyinkronkan data nilai terbaru dari server e-Rapor...'
              : hasRealScores
              ? `Data grafik diperbarui langsung dari e-Rapor (${activePoints.map((p) => `${p.label}: ${p.score}`).join(' · ')}).`
              : 'Belum ada data nilai komponen yang disinkronkan oleh guru mapel untuk periode berjalan. Grafik akan terisi otomatis begitu nilai Tugas, UH, UTS, UAS, atau TKA diinputkan.'}
          </p>
          <div className="actions shrink-0">
            <Button
              variant="primary"
              size="sm"
              onClick={onOpenNilai}
            >
              Lihat Rekap Nilai
            </Button>
          </div>
        </div>
      </div>
    </Panel>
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
  const [semesterHistory, setSemesterHistory] = useState({ semesters: [], cumulative_average: null, total_semesters: 0, kkm: 75 });
  const [historyLoading, setHistoryLoading] = useState(false);
  const [selectedHistoryIdx, setSelectedHistoryIdx] = useState(0);
  const [classSchedules, setClassSchedules] = useState([]);
  const [schedulesLoading, setSchedulesLoading] = useState(false);
  const [learningLog, setLearningLog] = useState({ summary: null, logs: [] });
  const [learningLogLoading, setLearningLogLoading] = useState(false);
  const [learningDateMode, setLearningDateMode] = useState('ALL');
  const [learningDateFrom, setLearningDateFrom] = useState('');
  const [learningDateTo, setLearningDateTo] = useState('');
  const [learningDateError, setLearningDateError] = useState('');
  const [learningSubjectFilter, setLearningSubjectFilter] = useState('ALL');
  const [violationRecap, setViolationRecap] = useState({ total_points: 0, total_count: 0, violations: [] });
  const [dailyGradesRecap, setDailyGradesRecap] = useState({ total: 0, average: null, items: [] });
  const [dailyGradesLoading, setDailyGradesLoading] = useState(false);
  const [dailyGradeSubjectFilter, setDailyGradeSubjectFilter] = useState('ALL');
  const [attitudeRecap, setAttitudeRecap] = useState({
    entries: [],
    summary: { total: 0, sangat_baik: 0, baik: 0, perlu_bimbingan: 0, spiritual: 0, sosial: 0 },
  });
  const [attitudeLoading, setAttitudeLoading] = useState(false);
  const [attitudeAspectFilter, setAttitudeAspectFilter] = useState('ALL');
  const [attitudePredicateFilter, setAttitudePredicateFilter] = useState('ALL');
  const [achievements, setAchievements] = useState([]);
  const [isAchFormOpen, setIsAchFormOpen] = useState(false);
  const [achForm, setAchForm] = useState({
    title: '',
    level: 'KABUPATEN',
    rank_or_predicate: '',
    achieved_date: '',
    organizer: '',
    certificate_url: '',
    notes: '',
    category_type: 'AKADEMIK',
    target_key: '',
  });
  const [certFile, setCertFile] = useState(null);
  const [submittingAch, setSubmittingAch] = useState(false);
  const [achNotice, setAchNotice] = useState(null);
  const [extracurriculars, setExtracurriculars] = useState([]);
  const achSubjectOptions = (() => {
    const map = new Map();
    (classSchedules || []).forEach((s) => {
      const key = `${s.subject_code || s.subject_name}|${s.teacher_sso_id || ''}`;
      if ((s.subject_code || s.subject_name) && !map.has(key)) map.set(key, { ...s, key });
    });
    return Array.from(map.values());
  })();
  const [myEkskulEnrollments, setMyEkskulEnrollments] = useState([]);
  const [ekskulActionLoading, setEkskulActionLoading] = useState(false);
  const [ekskulNotice, setEkskulNotice] = useState(null);
  const [bkPlot, setBkPlot] = useState(null);
  const [bkAppointments, setBkAppointments] = useState([]);
  const [bkRecords, setBkRecords] = useState([]);
  const [kesiswaanLoading, setKesiswaanLoading] = useState(false);
  const [calendarEvents, setCalendarEvents] = useState([]);
  const [calendarLoading, setCalendarLoading] = useState(false);
  const [ekskulCalendarEvents, setEkskulCalendarEvents] = useState([]);
  const [showAllEkskulCalendar, setShowAllEkskulCalendar] = useState(false);
  const [dismissedEkskulNotifs, setDismissedEkskulNotifs] = useState([]);
  const [selectedCalendarEvent, setSelectedCalendarEvent] = useState(null);

  const role = getRole(user);
  const isSiswa = isStudentRole(role);

  useEffect(() => {
    setActiveTab(VALID_STUDENT_TABS.has(rawTab) ? rawTab : null);
  }, [rawTab]);

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/login?app=portal_siswa');
      return;
    }
    if (!loading && user && !isSiswa) {
      router.replace(getDefaultLandingPath(user));
    }
  }, [loading, user, isSiswa, router]);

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

    setHistoryLoading(true);
    fetchMyStudentSemesterHistory({
      nisn,
      className: cls,
      kkm: Number(period?.kkm || 75),
    })
      .then((hist) => {
        if (!active || !hist) return;
        setSemesterHistory(hist);
        const sems = Array.isArray(hist.semesters) ? hist.semesters : [];
        if (sems.length > 0) setSelectedHistoryIdx(sems.length - 1);
      })
      .finally(() => {
        if (active) setHistoryLoading(false);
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
    const cls = studentRecord?.class_name || user?.className || user?.class_name || user?.kelas || '';
    if (!cls || cls === '-') return;
    let active = true;
    setLearningLogLoading(true);
    const nisn = studentRecord?.nisn || user?.nisn || user?.nimNip || '';
    let dateFrom = '';
    let dateTo = '';
    if (learningDateMode === 'RANGE') {
      dateFrom = learningDateFrom;
      dateTo = learningDateTo;
    } else if (['TODAY', 'THIS_WEEK', 'LAST_WEEK', 'THIS_MONTH', 'LAST_MONTH'].includes(learningDateMode)) {
      const range = computeDateRangeForMode(learningDateMode);
      dateFrom = range.dateFrom;
      dateTo = range.dateTo;
    }
    if (dateFrom && dateTo && dateFrom > dateTo) {
      dateTo = dateFrom;
    }

    kesiswaanApi
      .getStudentLearningLog({
        className: cls,
        nisn,
        academicYear: period?.year || '',
        semester: period?.semester || '',
        sessionDate: '',
        dateFrom,
        dateTo,
        limit: 120,
      })
      .then((res) => {
        if (active && res?.success && res.data) {
          setLearningLog({
            summary: res.data.summary || null,
            logs: Array.isArray(res.data.logs) ? res.data.logs : [],
          });
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLearningLogLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user, isSiswa, studentRecord, period, learningDateMode, learningDateFrom, learningDateTo]);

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
      kesiswaanApi.listExtracurriculars(true),
      kesiswaanApi.listMyEkskulEnrollments({ nisn }),
      kesiswaanApi.listEkskulCalendar({ nisn }).catch(() => ({ success: false, data: [] })),
      kesiswaanApi
        .getMyAttitudeJournals({
          nisn,
          academicYear: period?.year || '',
          semester: period?.semester || '',
        })
        .catch(() => ({ success: false, data: null })),
      kesiswaanApi
        .getMyDailyGrades({
          nisn,
          academicYear: period?.year || '',
          semester: period?.semester || '',
        })
        .catch(() => ({ success: false, data: null })),
    ])
      .then(([vRes, aRes, plotRes, apptRes, recRes, ekRes, myEkRes, ekCalRes, attRes, dgRes]) => {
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
        if (ekRes?.success && Array.isArray(ekRes.data)) {
          setExtracurriculars(ekRes.data);
        }
        if (myEkRes?.success && Array.isArray(myEkRes.data)) {
          setMyEkskulEnrollments(myEkRes.data);
        }
        if (ekCalRes?.success && Array.isArray(ekCalRes.data)) {
          setEkskulCalendarEvents(ekCalRes.data);
        }
        if (attRes?.success && attRes.data) {
          setAttitudeRecap({
            entries: Array.isArray(attRes.data.entries) ? attRes.data.entries : [],
            summary: attRes.data.summary || {
              total: 0,
              sangat_baik: 0,
              baik: 0,
              perlu_bimbingan: 0,
              spiritual: 0,
              sosial: 0,
            },
          });
        }
        if (dgRes?.success && dgRes.data) {
          setDailyGradesRecap({
            total: Number(dgRes.data.total || 0),
            average: dgRes.data.average ?? null,
            items: Array.isArray(dgRes.data.items) ? dgRes.data.items : [],
          });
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

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const storageKey = `spenspra_ekskul_notif_dismissed_${getLocalTodayIso()}`;
      const raw = window.localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setDismissedEkskulNotifs(parsed);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const dismissEkskulReminder = (eventId) => {
    setDismissedEkskulNotifs((prev) => {
      const next = prev.includes(eventId) ? prev : [...prev, eventId];
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(
            `spenspra_ekskul_notif_dismissed_${getLocalTodayIso()}`,
            JSON.stringify(next)
          );
        } catch {
          // ignore
        }
      }
      return next;
    });
  };

  const handleSelectTab = (tabKey) => {
    setActiveTab(tabKey || null);
    router.push(tabKey ? `/siswa?tab=${tabKey}` : '/siswa');
  };

  if (loading || !user || !isSiswa) {
    return (
      <div className="page flex min-h-[50vh] items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="spinner" />
          <p className="list-meta">Memuat Portal Khusus Siswa...</p>
        </div>
      </div>
    );
  }

  const displayName = studentRecord?.full_name || user?.fullName || user?.full_name || user?.username || 'Peserta Didik';
  const displayNisn = studentRecord?.nisn || user?.nisn || user?.nimNip || user?.nip || '-';
  const displayClass = studentRecord?.class_name || user?.className || user?.class_name || user?.kelas || '-';
  const barcodeToken = studentRecord?.barcode_token || '';
  const activeTabMeta = STUDENT_PORTAL_TABS.find((t) => t.key === activeTab) || STUDENT_PORTAL_TABS[0];

  const raporUrl = buildPortalAppUrl('rapor', '/', user);
  const perpusUrl = buildPortalAppUrl('perpus', '/', user);
  const elearningUrl = buildPortalAppUrl('elearning', '/', user);
  const uhUrl = buildPortalAppUrl('elearning', '/ujian?channel=BELAJAR', user);
  const utsUrl = buildPortalAppUrl('elearning', '/ujian?channel=UTS', user);
  const uasUrl = buildPortalAppUrl('elearning', '/ujian?channel=UAS', user);
  const kebiasaanUrl = buildPortalAppUrl('kesiswaan', '/kebiasaan', user);

  const todayIsoLocal = getLocalTodayIso();
  const hasEnrolledEkskul = myEkskulEnrollments.some((e) => e.status === 'APPROVED' || e.status === 'PENDING');
  const visibleEkskulCalendarEvents = (
    hasEnrolledEkskul && !showAllEkskulCalendar
      ? ekskulCalendarEvents.filter((ev) => ev.is_enrolled)
      : ekskulCalendarEvents
  ).map(toEkskulCalendarCardEvent);
  const mergedCalendarEvents = [...calendarEvents.map(toCalendarCardEvent), ...visibleEkskulCalendarEvents];

  const upcomingEkskulReminders = ekskulCalendarEvents
    .filter((ev) => {
      const diff = diffDaysFromToday(ev.start_date, todayIsoLocal);
      if (diff < 0 || diff > 7) return false;
      if (hasEnrolledEkskul) return Boolean(ev.is_enrolled);
      return true;
    })
    .filter((ev) => !dismissedEkskulNotifs.includes(ev.id))
    .slice(0, hasEnrolledEkskul ? 5 : 3);

  const urgentEkskulReminder = hasEnrolledEkskul
    ? upcomingEkskulReminders.find((ev) => {
        if (ev.is_cancelled) return false;
        const diff = diffDaysFromToday(ev.start_date, todayIsoLocal);
        return diff === 0 || diff === 1;
      })
    : null;
  const ekskulLauncherBadge = urgentEkskulReminder
    ? diffDaysFromToday(urgentEkskulReminder.start_date, todayIsoLocal) === 0
      ? 'Latihan Hari Ini'
      : 'Latihan Besok'
    : myEkskulEnrollments.filter((e) => e.status === 'APPROVED').length > 0
      ? `${myEkskulEnrollments.filter((e) => e.status === 'APPROVED').length} Aktif`
      : '';

  const studentLauncherCards = [
    {
      key: 'beranda',
      category: 'beranda',
      title: 'Beranda & Performa',
      description: 'Ringkasan profil belajar serta grafik tren perkembangan nilai terhadap KKM.',
      icon: 'dashboard',
      ctaLabel: 'Lihat Performa',
      onClick: () => handleSelectTab('beranda'),
    },
    {
      key: 'profil',
      category: 'profil',
      title: 'Informasi Pribadi',
      description: 'Data diri lengkap siswa serta dashboard perkembangan nilai akhir tiap semester selama sekolah.',
      icon: 'user',
      badge: semesterHistory?.total_semesters > 0 ? `${semesterHistory.total_semesters} Semester` : '',
      ctaLabel: 'Buka Informasi Pribadi',
      onClick: () => handleSelectTab('profil'),
    },
    {
      key: 'elearning',
      category: 'belajar',
      title: 'e-Learning (Materi & Tugas)',
      description: 'Dapatkan materi pelajaran dari guru dan kumpulkan tugas kelas.',
      icon: 'library',
      ctaLabel: 'Buka Materi & Tugas',
      href: elearningUrl,
    },
    {
      key: 'uh',
      category: 'belajar',
      title: 'Ulangan Harian (UH)',
      description: 'Kerjakan soal Ulangan Harian (UH) sesuai jadwal guru mata pelajaran.',
      icon: 'clipboard',
      ctaLabel: 'Buka Ulangan Harian',
      href: uhUrl,
    },
    {
      key: 'uts',
      category: 'jadwal',
      title: 'Ujian UTS (ASTS)',
      description: 'Asesmen Sumatif Tengah Semester berbasis CBT.',
      icon: 'calendar',
      ctaLabel: 'Buka Ujian UTS',
      href: utsUrl,
    },
    {
      key: 'uas',
      category: 'belajar',
      title: 'Ujian UAS (ASAS)',
      description: 'Asesmen Sumatif Akhir Semester berbasis CBT.',
      icon: 'shield',
      ctaLabel: 'Buka Ujian UAS',
      href: uasUrl,
    },
    {
      key: 'jadwal',
      category: 'jadwal',
      title: 'Jadwal Pelajaran',
      description: 'Jadwal pelajaran Senin–Sabtu sesuai rombel kelas aktif beserta guru mapel.',
      icon: 'calendar',
      ctaLabel: 'Lihat Jadwal',
      onClick: () => handleSelectTab('jadwal'),
    },
    {
      key: 'jurnal',
      category: 'belajar',
      title: 'Jurnal Pembelajaran',
      description: 'Lihat catatan pembelajaran guru & status kehadiran per tanggal, minggu, atau bulan sebelumnya.',
      icon: 'clipboard',
      badge: learningLog?.logs?.length > 0 ? `${learningLog.logs.length} Pertemuan` : '',
      ctaLabel: 'Buka Jurnal Pembelajaran',
      onClick: () => handleSelectTab('jurnal'),
    },
    {
      key: 'barcode',
      category: 'kartu_qr',
      title: 'Kartu Barcode QR',
      description: 'Kartu identitas QR digital resmi untuk presensi harian & e-Perpustakaan.',
      icon: 'qr',
      ctaLabel: 'Tampilkan QR',
      onClick: () => handleSelectTab('barcode'),
    },
    {
      key: 'nilai',
      category: 'nilai',
      title: 'Rekap Nilai Lengkap',
      description: 'Pantau nilai Tugas, Keaktifan, UH, UTS, UAS, dan TKA setiap mata pelajaran.',
      icon: 'chart',
      ctaLabel: 'Lihat Nilai',
      onClick: () => handleSelectTab('nilai'),
    },
    {
      key: 'sikap',
      category: 'prestasi',
      title: 'Jurnal Penilaian Sikap',
      description: 'Pantau catatan sikap spiritual & sosial, apresiasi, serta bimbingan dari guru.',
      icon: 'check',
      badge: attitudeRecap?.summary?.total > 0 ? `${attitudeRecap.summary.total} Catatan` : '',
      ctaLabel: 'Lihat Jurnal Sikap',
      onClick: () => handleSelectTab('sikap'),
    },
    {
      key: 'kebiasaan',
      category: 'belajar',
      title: 'Jurnal 7 Kebiasaan',
      description: 'Isi ceklis harian 7 Kebiasaan Anak Indonesia Hebat, refleksi mingguan, serta TTD wali murid & wali kelas.',
      icon: 'clipboard',
      ctaLabel: 'Isi Jurnal',
      href: kebiasaanUrl,
    },
    {
      key: 'pelanggaran',
      category: 'pelanggaran',
      title: 'Poin Pelanggaran',
      description: 'Catatan kedisiplinan tata tertib sekolah dan akumulasi poin pembinaan.',
      icon: 'shield',
      badge: violationRecap.total_points > 0 ? `${violationRecap.total_points} Poin` : '',
      ctaLabel: 'Cek Catatan',
      onClick: () => handleSelectTab('pelanggaran'),
    },
    {
      key: 'prestasi',
      category: 'prestasi',
      title: 'Prestasi & Pendaftaran',
      description: 'Ajukan prestasi baru atau lihat daftar kejuaraan akademik/non-akademik yang terverifikasi.',
      icon: 'trophy',
      badge: achievements.length > 0 ? `${achievements.length} Prestasi` : '',
      ctaLabel: 'Lihat & Ajukan',
      onClick: () => handleSelectTab('prestasi'),
    },
    {
      key: 'ekskul',
      category: 'ekskul',
      title: 'Ekstrakurikuler',
      description: 'Lihat info pembina & guru ekskul, daftar ekskul pilihan, dan cek status keanggotaan.',
      icon: 'ekskul',
      badge: ekskulLauncherBadge,
      ctaLabel: 'Pilih Ekskul',
      onClick: () => handleSelectTab('ekskul'),
    },
    {
      key: 'bk',
      category: 'bk',
      title: 'Bimbingan Konseling',
      description: 'Booking sesi konseling Guru BK rombelmu serta lihat resume & feedback resmi.',
      icon: 'chat',
      ctaLabel: 'Buka Konseling',
      onClick: () => handleSelectTab('bk'),
    },
    {
      key: 'perpus',
      category: 'perpus',
      title: 'e-Perpustakaan',
      description: 'Jelajahi koleksi buku digital dan kirim karya tulis ke kurator sekolah.',
      icon: 'library',
      ctaLabel: 'Buka Perpus',
      href: perpusUrl,
    },
  ];

  const studentMetaBadges = [
    {
      label: `Kelas ${displayClass}`,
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
        <>
          <PortalLauncherGrid
            greetingName={displayName}
            roleLabel="Portal Khusus Siswa"
            metaBadges={studentMetaBadges}
            cards={studentLauncherCards}
          />
          {hasEnrolledEkskul && upcomingEkskulReminders.length > 0 && (
            <section className="page pt-0 pb-0">
              <Panel
                title="Pengingat Latihan Ekstrakurikuler"
                subtitle="Jadwal latihan terdekat (7 hari ke depan) untuk ekstrakurikuler yang kamu ikuti."
                icon={<Bell size={20} weight="duotone" />}
                badges={<Badge tone="success">{upcomingEkskulReminders.length} Jadwal</Badge>}
              >
                <div className="space-y-2.5">
                  {upcomingEkskulReminders.map((ev) => {
                    const diff = diffDaysFromToday(ev.start_date, todayIsoLocal);
                    const timeBadge = ev.is_cancelled
                      ? 'Diliburkan'
                      : diff === 0
                        ? 'Hari Ini!'
                        : diff === 1
                          ? 'Besok'
                          : `${diff} hari lagi`;
                    return (
                      <Tile
                        key={ev.id}
                        tone={ev.is_cancelled ? 'danger' : diff <= 1 ? 'warning' : 'success'}
                        className="flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge tone={ev.is_cancelled ? 'danger' : diff <= 1 ? 'warning' : 'success'}>
                              {timeBadge}
                            </Badge>
                            <span className="list-meta">{ev.start_date}</span>
                          </div>
                          <p className="list-title m-0">{ev.is_cancelled ? `[Diliburkan] ${ev.title}` : ev.title}</p>
                          <p className="list-meta m-0">
                            {ev.start_time || '-'}–{ev.end_time || '-'} WIB
                            {ev.location ? ` · ${ev.location}` : ''}
                            {ev.coach_name ? ` · Pelatih: ${ev.coach_name}` : ''}
                          </p>
                        </div>
                        <div className="actions shrink-0">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setSelectedCalendarEvent({
                              ...ev,
                              category: 'EKSKUL',
                              audience: ev.is_enrolled ? 'Ekskul Saya' : 'SISWA',
                              is_ekskul_session: true,
                            })}
                          >
                            Detail
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => dismissEkskulReminder(ev.id)}
                          >
                            Tandai Dibaca
                          </Button>
                        </div>
                      </Tile>
                    );
                  })}
                </div>
              </Panel>
            </section>
          )}
          <section id="kalender" className="page pt-0 space-y-3">
            {hasEnrolledEkskul && (
              <div className="flex flex-wrap items-center justify-end gap-2">
                <Button
                  variant={!showAllEkskulCalendar ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={() => setShowAllEkskulCalendar(false)}
                >
                  Hanya Ekskul Saya
                </Button>
                <Button
                  variant={showAllEkskulCalendar ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={() => setShowAllEkskulCalendar(true)}
                >
                  Semua Ekskul Sekolah
                </Button>
              </div>
            )}
            <TimeFrameCalendar
              title="Kalender Pendidikan & Ekstrakurikuler"
              subtitle="Agenda kegiatan sekolah, jadwal ujian, hari libur, serta jadwal latihan ekstrakurikuler SMPN 1 Prambon."
              events={mergedCalendarEvents}
              categories={CALENDAR_CATEGORIES}
              initialView="weekly"
              canCreate={false}
              loading={calendarLoading}
              onSelectEvent={(card) => setSelectedCalendarEvent(card.raw)}
              emptyMessage="Belum ada kegiatan yang dijadwalkan oleh sekolah pada tanggal ini."
            />
          </section>
        </>
      ) : (
        <div className="page space-y-6">
          <PortalSubpageHeader
            backLabel="Kembali ke Menu Portal Siswa"
            onBack={() => handleSelectTab(null)}
            badgeLabel={`Portal Siswa · Kelas ${displayClass} · NISN ${displayNisn}`}
            title={activeTabMeta.label}
            description={activeTabMeta.description}
          />

          <div className="space-y-6">
            {/* TAB 1: BERANDA & GRAFIK PERFORMA */}
            {activeTab === 'beranda' && (
              <PerformanceChartCard
                trend={gradeRecap?.trend}
                summary={gradeRecap?.summary}
                kkm={gradeRecap?.kkm || period?.kkm || 75}
                loading={gradeLoading}
                onOpenNilai={() => handleSelectTab('nilai')}
              />
            )}

            {/* TAB INFORMASI PRIBADI & PERKEMBANGAN SELAMA SEKOLAH */}
            {activeTab === 'profil' && (() => {
              const semesters = Array.isArray(semesterHistory?.semesters) ? semesterHistory.semesters : [];
              const activeSem = semesters[selectedHistoryIdx] || semesters[semesters.length - 1] || null;
              const kkmVal = Number(semesterHistory?.kkm || period?.kkm || 75);
              const approvedAchCount = achievements.filter((a) => String(a.approval_status || 'APPROVED').toUpperCase() === 'APPROVED').length;
              const activeEkskulCount = myEkskulEnrollments.filter((e) => String(e.status || '').toUpperCase() === 'APPROVED').length;
              const avgDisplay = semesterHistory?.cumulative_average ?? gradeRecap?.summary?.overall_average;

              return (
                <div className="space-y-6">
                  {/* 1. Data Diri Lengkap Siswa */}
                  <Panel
                    title="Data Diri Lengkap Siswa"
                    subtitle="Identitas resmi peserta didik tersinkron dari database SSO Sekolah."
                    icon={<UserCircle size={20} weight="duotone" />}
                    badges={
                      <Badge category="aktif">
                        Status: {studentRecord?.student_status || (studentRecord?.is_active === false ? 'Non-Aktif' : 'Siswa Aktif')}
                      </Badge>
                    }
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {[
                        { label: 'Nama Lengkap', val: displayName },
                        { label: 'NISN', val: displayNisn },
                        { label: 'Rombel / Kelas Aktif', val: `Kelas ${displayClass}` },
                        { label: 'Tahun Ajaran & Semester', val: period?.year ? `${period.year} · ${period.semester || 'GANJIL'}` : '-' },
                        { label: 'Email / Akun SSO', val: studentRecord?.email || user?.email || user?.username || '-' },
                        { label: 'No. HP Siswa', val: studentRecord?.phone || '-' },
                        { label: 'Nama Orang Tua / Wali', val: studentRecord?.parent_name || '-' },
                        { label: 'No. HP Orang Tua / Wali', val: studentRecord?.parent_phone || '-' },
                        { label: 'Kartu Identitas QR', val: barcodeToken ? `Aktif (${studentRecord?.barcode_status || 'ACTIVE'})` : '-' },
                      ].map((field) => (
                        <div key={field.label} className="kv-panel">
                          <p className="stat-label">{field.label}</p>
                          <p className="list-title mt-1">{field.val}</p>
                        </div>
                      ))}
                    </div>
                  </Panel>

                  {/* 2. Dashboard Perkembangan Nilai Akhir Setiap Semester */}
                  <Panel
                    title="Dashboard Perkembangan Selama Sekolah"
                    subtitle="Perhitungan rata-rata nilai akhir setiap semester, keaktifan, prestasi, dan ekstrakurikuler dari e-Rapor & Kesiswaan."
                    icon={<GraduationCap size={20} weight="duotone" />}
                    className="space-y-5"
                  >
                    <div className="kv-panel">
                      <div className="stats-grid">
                        <StatCard
                          label="Rata-Rata Kumulatif"
                          value={avgDisplay !== null && avgDisplay !== undefined ? avgDisplay : 0}
                          hint={avgDisplay !== null && avgDisplay !== undefined ? `KKM acuan: ${kkmVal}` : `Belum ada nilai · KKM acuan: ${kkmVal}`}
                          category="nilai"
                          icon={<ChartBar size={24} weight="duotone" />}
                        />
                        <StatCard
                          label="Semester Tercatat"
                          value={semesters.length}
                          hint="Riwayat penilaian e-Rapor"
                          category="rapor"
                          icon={<ClipboardText size={24} weight="duotone" />}
                        />
                        <StatCard
                          label="Prestasi Disetujui"
                          value={approvedAchCount}
                          hint={`Ekskul aktif: ${activeEkskulCount}`}
                          category="prestasi"
                          icon={<Trophy size={24} weight="duotone" />}
                        />
                        <StatCard
                          label="Kedisiplinan & Hadir"
                          value={violationRecap?.total_points || 0}
                          hint={`pt · Hadir kelas: ${learningLog?.summary?.HADIR || 0} pertemuan`}
                          category="pelanggaran"
                          icon={<ShieldCheck size={24} weight="duotone" />}
                        />
                      </div>
                    </div>

                    {historyLoading ? (
                      <div className="empty">
                        Menghitung riwayat nilai akhir tiap semester dari e-Rapor...
                      </div>
                    ) : semesters.length === 0 ? (
                      <div className="empty">
                        Belum ada riwayat nilai akhir antar-semester yang tersimpan di e-Rapor.
                      </div>
                    ) : (
                      <>
                        {/* Grafik Batang Rata-Rata Nilai Akhir Tiap Semester */}
                        <div className="kv-panel space-y-3">
                          <p className="list-title">
                            Grafik Rata-Rata Nilai Akhir Per Semester
                          </p>
                          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3 items-end">
                            {semesters.map((sem, idx) => {
                              const avg = sem.average_score ?? 0;
                              const heightPct = Math.max(12, Math.min(100, Math.round(avg)));
                              const passed = avg >= kkmVal;
                              const isSelected = (semesters[selectedHistoryIdx]?.academic_year === sem.academic_year && semesters[selectedHistoryIdx]?.semester === sem.semester);
                              return (
                                <button
                                  key={`${sem.academic_year}-${sem.semester}`}
                                  type="button"
                                  onClick={() => setSelectedHistoryIdx(idx)}
                                  className={`choice-card items-center text-center ${isSelected ? 'is-active' : ''}`}
                                >
                                  <Badge tone={passed ? 'success' : 'danger'}>
                                    {sem.average_score ?? '-'}
                                  </Badge>
                                  <svg viewBox="0 0 60 100" className="w-full h-24" aria-hidden="true">
                                    <rect x="0" y="0" width="60" height="100" rx="6" fill="var(--surface)" />
                                    <rect
                                      x="6"
                                      y={100 - heightPct}
                                      width="48"
                                      height={heightPct}
                                      rx="4"
                                      fill={passed ? 'var(--primary)' : 'var(--danger)'}
                                    />
                                  </svg>
                                  <span className="list-title">
                                    {sem.academic_year}
                                  </span>
                                  <span className="list-meta">
                                    {sem.semester} {sem.class_name ? `(${sem.class_name})` : ''}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Tabel Rincian Nilai Akhir Semester Terpilih */}
                        {activeSem && (
                          <div className="space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <h3 className="card-title m-0">
                                Rincian Nilai Akhir — T.A {activeSem.academic_year} Semester {activeSem.semester} ({activeSem.class_name || displayClass})
                              </h3>
                              <span className="list-meta">
                                Tuntas KKM: <strong>{activeSem.passed_count}</strong> / {activeSem.graded_subject_count} mapel · Tertinggi: <strong>{activeSem.highest_score ?? '-'}</strong>
                              </span>
                            </div>
                            <div className="table-wrap">
                              <table className="table">
                                <thead>
                                  <tr>
                                    <th>Mata Pelajaran</th>
                                    <th className="text-center">Nilai Akhir</th>
                                    <th className="text-center">Predikat</th>
                                    <th className="text-center">Keterangan</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {(activeSem.subjects || []).map((subj) => (
                                    <tr key={`${subj.subject_code}-${activeSem.academic_year}-${activeSem.semester}`} className="is-hover">
                                      <td>
                                        <strong>{subj.subject_name || subj.subject_code}</strong>
                                      </td>
                                      <td className="text-center">
                                        <strong>{subj.final_score ?? '-'}</strong>
                                      </td>
                                      <td className="text-center">
                                        <strong>{subj.predicate || '-'}</strong>
                                      </td>
                                      <td className="text-center">
                                        <Badge
                                          tone={
                                            subj.final_score === null || subj.final_score === undefined
                                              ? 'primary'
                                              : subj.is_passed
                                                ? 'success'
                                                : 'danger'
                                          }
                                        >
                                          {subj.final_score === null || subj.final_score === undefined
                                            ? 'Belum Dinilai'
                                            : subj.is_passed
                                              ? 'Tuntas KKM'
                                              : 'Perlu Remedial'}
                                        </Badge>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </Panel>
                </div>
              );
            })()}

            {/* TAB 2: JADWAL PELAJARAN */}
            {activeTab === 'jadwal' && (
              <Panel
                title={`Jadwal Pelajaran — Kelas ${displayClass}`}
                subtitle="Jadwal jam pelajaran per hari beserta guru mapel pengampu rombel Anda."
                icon={<CalendarBlank size={20} weight="duotone" />}
                className="space-y-5"
                action={
                  <div className="tabs" role="tablist" aria-label="Pilih hari pelajaran">
                    {DAYS.map((day) => (
                      <button
                        key={day}
                        type="button"
                        onClick={() => setSelectedDay(day)}
                        className={`tab ${selectedDay === day ? 'is-active' : ''}`}
                      >
                        {day}
                      </button>
                    ))}
                  </div>
                }
              >
                {(() => {
                  const selectedDayNum = DAY_NAME_TO_NUM[selectedDay] || 1;
                  const daySchedules = (classSchedules || []).filter(
                    (s) => Number(s.day_of_week) === selectedDayNum
                  );
                  if (schedulesLoading) {
                    return (
                      <div className="empty">
                        Memuat jadwal pelajaran Kelas {displayClass}...
                      </div>
                    );
                  }
                  if (daySchedules.length === 0) {
                    return (
                      <div className="empty space-y-2">
                        <p className="list-title">
                          Jadwal Hari {selectedDay} Belum Diterbitkan
                        </p>
                        <p className="list-meta max-w-lg mx-auto">
                          Jadwal pelajaran resmi untuk Kelas <strong>{displayClass}</strong> pada hari {selectedDay} akan tampil otomatis begitu Kurikulum mem-plotting jam pelajaran.
                        </p>
                      </div>
                    );
                  }
                  return (
                    <div className="table-wrap">
                      <table className="table">
                        <thead>
                          <tr>
                            <th>Jam Ke</th>
                            <th>Waktu</th>
                            <th>Mata Pelajaran</th>
                            <th>Guru Pengampu</th>
                            <th>Ruang</th>
                          </tr>
                        </thead>
                        <tbody>
                          {daySchedules.map((sch) => (
                            <tr key={sch.id} className="is-hover">
                              <td><strong>JP {sch.period_number}</strong></td>
                              <td className="whitespace-nowrap">
                                {sch.start_time} - {sch.end_time}
                              </td>
                              <td>
                                <strong>{sch.subject_name || sch.subject_code}</strong>
                              </td>
                              <td>
                                {sch.teacher_name || sch.teacher_sso_id || '-'}
                              </td>
                              <td>{sch.room_name || '-'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  );
                })()}
              </Panel>
            )}

            {/* TAB: JURNAL PEMBELAJARAN (TERPISAH DARI JADWAL) */}
            {activeTab === 'jurnal' && (() => {
              const allLogs = Array.isArray(learningLog?.logs) ? learningLog.logs : [];
              const subjectOptions = Array.from(
                new Set(allLogs.map((it) => it.subject_name || it.subject_code).filter(Boolean))
              ).sort((a, b) => a.localeCompare(b, 'id'));
              const filteredLogs =
                learningSubjectFilter === 'ALL'
                  ? allLogs
                  : allLogs.filter((it) => (it.subject_name || it.subject_code) === learningSubjectFilter);

              const activeRangeInfo = (() => {
                if (learningDateMode === 'RANGE') {
                  if (learningDateFrom && learningDateTo) return `Periode: ${learningDateFrom} s/d ${learningDateTo}`;
                  if (learningDateFrom) return `Sejak: ${learningDateFrom}`;
                  if (learningDateTo) return `Hingga: ${learningDateTo}`;
                }
                if (['TODAY', 'THIS_WEEK', 'LAST_WEEK', 'THIS_MONTH', 'LAST_MONTH'].includes(learningDateMode)) {
                  const r = computeDateRangeForMode(learningDateMode);
                  return r.dateFrom === r.dateTo ? `Tanggal: ${r.dateFrom}` : `Periode: ${r.dateFrom} s/d ${r.dateTo}`;
                }
                return 'Semua tanggal semester ini';
              })();

              const refreshLearningLog = () => {
                const cls = studentRecord?.class_name || user?.className || user?.class_name || user?.kelas || '';
                if (!cls || cls === '-') return;
                const nisnVal = studentRecord?.nisn || user?.nisn || user?.nimNip || '';
                let dateFrom = '';
                let dateTo = '';
                if (learningDateMode === 'RANGE') {
                  dateFrom = learningDateFrom;
                  dateTo = learningDateTo;
                } else if (['TODAY', 'THIS_WEEK', 'LAST_WEEK', 'THIS_MONTH', 'LAST_MONTH'].includes(learningDateMode)) {
                  const range = computeDateRangeForMode(learningDateMode);
                  dateFrom = range.dateFrom;
                  dateTo = range.dateTo;
                }
                if (dateFrom && dateTo && dateFrom > dateTo) {
                  dateTo = dateFrom;
                }
                setLearningLogLoading(true);
                kesiswaanApi
                  .getStudentLearningLog({
                    className: cls,
                    nisn: nisnVal,
                    academicYear: period?.year || '',
                    semester: period?.semester || '',
                    sessionDate: '',
                    dateFrom,
                    dateTo,
                    limit: 120,
                  })
                  .then((res) => {
                    if (res?.success && res.data) {
                      setLearningLog({
                        summary: res.data.summary || null,
                        logs: Array.isArray(res.data.logs) ? res.data.logs : [],
                      });
                    }
                  })
                  .catch(() => {})
                  .finally(() => setLearningLogLoading(false));
              };

              return (
                <Panel
                  title={`Jurnal Pembelajaran & Kehadiran — Kelas ${displayClass}`}
                  subtitle="Pilih rentang tanggal (Dari Tanggal s/d Sampai Tanggal) atau periode cepat untuk melihat catatan pembelajaran yang ditulis guru dan status kehadiran Anda."
                  icon={<ClipboardText size={20} weight="duotone" />}
                  className="space-y-5"
                  action={
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      loading={learningLogLoading}
                      onClick={refreshLearningLog}
                    >
                      Muat Ulang
                    </Button>
                  }
                >
                  {/* Filter Cepat Periode */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { code: 'ALL', label: 'Semua' },
                      { code: 'TODAY', label: 'Hari Ini' },
                      { code: 'THIS_WEEK', label: 'Minggu Ini' },
                      { code: 'LAST_WEEK', label: 'Minggu Lalu' },
                      { code: 'THIS_MONTH', label: 'Bulan Ini' },
                      { code: 'LAST_MONTH', label: 'Bulan Lalu' },
                    ].map((preset) => (
                      <Button
                        key={preset.code}
                        type="button"
                        size="sm"
                        variant={learningDateMode === preset.code ? 'primary' : 'secondary'}
                        onClick={() => {
                          setLearningDateError('');
                          if (preset.code === 'ALL') {
                            setLearningDateMode('ALL');
                            setLearningDateFrom('');
                            setLearningDateTo('');
                          } else {
                            const r = computeDateRangeForMode(preset.code);
                            setLearningDateMode(preset.code);
                            setLearningDateFrom(r.dateFrom);
                            setLearningDateTo(r.dateTo);
                          }
                        }}
                      >
                        {preset.label}
                      </Button>
                    ))}
                  </div>

                  {/* Filter Rentang Tanggal & Mapel */}
                  <div className="space-y-2">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="field">
                        <label htmlFor="stu-jurnal-from" className="label">Dari Tanggal</label>
                        <input
                          id="stu-jurnal-from"
                          type="date"
                          className="input"
                          value={learningDateFrom}
                          onChange={(e) => {
                            setLearningDateError('');
                            const val = e.target.value;
                            setLearningDateFrom(val);
                            const nextTo = val && learningDateTo && val > learningDateTo ? val : learningDateTo;
                            if (nextTo !== learningDateTo) {
                              setLearningDateTo(nextTo);
                            }
                            setLearningDateMode(val || nextTo ? 'RANGE' : 'ALL');
                          }}
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="stu-jurnal-to" className="label">Sampai Tanggal</label>
                        <input
                          id="stu-jurnal-to"
                          type="date"
                          className="input"
                          min={learningDateFrom || undefined}
                          value={learningDateTo}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val && learningDateFrom && val < learningDateFrom) {
                              setLearningDateError('Sampai Tanggal tidak boleh lebih awal dari Dari Tanggal.');
                              setLearningDateTo(learningDateFrom);
                              setLearningDateMode('RANGE');
                              return;
                            }
                            setLearningDateError('');
                            setLearningDateTo(val);
                            setLearningDateMode(val || learningDateFrom ? 'RANGE' : 'ALL');
                          }}
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="stu-jurnal-mapel" className="label">Filter Mata Pelajaran</label>
                        <select
                          id="stu-jurnal-mapel"
                          className="select"
                          value={learningSubjectFilter}
                          onChange={(e) => setLearningSubjectFilter(e.target.value)}
                        >
                          <option value="ALL">Semua Mata Pelajaran</option>
                          {subjectOptions.map((nm) => (
                            <option key={nm} value={nm}>{nm}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                    {learningDateError && (
                      <p className="text-xs font-medium text-[#B42318] m-0" role="alert">
                        {learningDateError}
                      </p>
                    )}
                  </div>

                  {/* Ringkasan Kehadiran + Info Periode */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="hint">{activeRangeInfo} · Menampilkan {filteredLogs.length} pertemuan</span>
                    {learningLog?.summary && (
                      <div className="actions shrink-0">
                        {[
                          { key: 'HADIR', label: 'Hadir', tone: 'success' },
                          { key: 'SAKIT', label: 'Sakit', tone: 'info' },
                          { key: 'IZIN', label: 'Izin', tone: 'primary' },
                          { key: 'ALPHA', label: 'Alpha', tone: 'danger' },
                          { key: 'TERLAMBAT', label: 'Terlambat', tone: 'warning' },
                        ].map((b) => (
                          <Badge key={b.key} tone={b.tone}>
                            {b.label}: {learningLog.summary[b.key] || 0}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>

                  {learningLogLoading ? (
                    <div className="empty">
                      Memuat catatan pembelajaran &amp; presensi pertemuan...
                    </div>
                  ) : filteredLogs.length === 0 ? (
                    <div className="empty space-y-2">
                      <p className="list-title">Tidak Ada Catatan Pembelajaran</p>
                      <p className="list-meta max-w-md mx-auto">
                        Belum ada jurnal pembelajaran yang ditulis guru untuk Kelas {displayClass} pada filter tanggal yang dipilih.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {filteredLogs.map((item) => {
                        const st = String(item.attendance_status || '').toUpperCase();
                        const badgeTone =
                          st === 'HADIR'
                            ? 'success'
                            : st === 'SAKIT' || st === 'IZIN' || st === 'DISPENSASI'
                            ? 'info'
                            : st === 'ALPHA' || st === 'BOLOS'
                            ? 'danger'
                            : st === 'TERLAMBAT'
                            ? 'warning'
                            : 'primary';
                        return (
                          <div
                            key={item.journal_id}
                            className="kv-panel space-y-2"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="list-meta">
                                {item.session_date} · {Number(item.end_period_number) > Number(item.period_number) ? `JP ${item.period_number}–${item.end_period_number}` : `JP ${item.period_number}`}
                              </span>
                              <Badge tone={badgeTone}>
                                {st || 'TERJADWAL'}
                              </Badge>
                            </div>
                            <div>
                              <h4 className="list-title">
                                {item.subject_name || item.subject_code}
                              </h4>
                              <p className="list-meta">
                                Pengampu: {item.teacher_name || '-'}
                              </p>
                            </div>
                            {item.cp_tp_ref && (
                              <div className="alert alert-info">
                                <span><strong>Topik / Materi:</strong> {item.cp_tp_ref}</span>
                              </div>
                            )}
                            {item.topic_summary && (
                              <p className="list-meta">
                                <strong>Catatan Pembelajaran:</strong> {item.topic_summary}
                              </p>
                            )}
                            {(() => {
                              const photos = parseStudentTeachingPhotos(item.teaching_photo_data);
                              if (photos.length === 0) return null;
                              return (
                                <div className="pt-1">
                                  <p className="hint mb-1">
                                    {photos.length > 1
                                      ? `Dokumentasi Mengajar (${photos.length} Foto):`
                                      : 'Dokumentasi Mengajar:'}
                                  </p>
                                  <div className="flex flex-wrap gap-2">
                                    {photos.map((src, pIdx) => (
                                      <img
                                        key={`${item.journal_id || 'j'}-p-${pIdx}`}
                                        src={src}
                                        alt={`Dokumentasi mengajar ${item.subject_name || item.subject_code} (${pIdx + 1})`}
                                        loading="lazy"
                                        decoding="async"
                                        className="max-h-40 w-auto rounded-[10px] border border-[var(--border)] object-cover"
                                      />
                                    ))}
                                  </div>
                                </div>
                              );
                            })()}
                            {item.reason_note && (
                              <p className="hint">
                                Catatan Presensi: {item.reason_note}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </Panel>
              );
            })()}

            {/* TAB 3: KARTU BARCODE DIGITAL SISWA */}
            {activeTab === 'barcode' && (
              <Panel
                title="Kartu Barcode Digital Siswa"
                subtitle="Tunjukkan QR Code ini saat presensi harian atau peminjaman buku di e-Perpustakaan."
                icon={<QrCode size={20} weight="duotone" />}
                className="space-y-6"
                action={
                  barcodeUrl && (
                    <>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setIsBarcodeZoomOpen(true)}
                      >
                        Mode Layar Penuh
                      </Button>
                      <a
                        href={barcodeUrl}
                        download={`Barcode_${displayNisn}_${displayClass}.png`}
                        className="btn btn-primary btn-sm"
                      >
                        Unduh QR PNG
                      </a>
                    </>
                  )
                }
              >
                <Tile category="barcode" className="max-w-md mx-auto space-y-4">
                  <div className="hero-card">
                    <div>
                      <p className="hero-title m-0">SMP NEGERI 1 PRAMBON</p>
                      <p className="hero-subtitle">Kartu Identitas Digital Peserta Didik</p>
                    </div>
                    <Badge category="presensi">
                      {studentRecord?.barcode_status || 'ACTIVE'}
                    </Badge>
                  </div>

                  <div className="flex flex-col items-center text-center space-y-4">
                    <div className="kv-panel w-52 h-52 flex items-center justify-center">
                      {recordLoading ? (
                        <span className="list-meta">Memuat QR Code...</span>
                      ) : barcodeUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={barcodeUrl} alt={`QR Barcode ${displayName}`} className="w-full h-full object-contain" />
                      ) : (
                        <span className="error px-3">
                          {barcodeError || 'QR Barcode belum diterbitkan oleh Admin SSO.'}
                        </span>
                      )}
                    </div>

                    <div className="space-y-1">
                      <h3 className="card-title m-0">{displayName}</h3>
                      <p className="list-meta">Rombel: Kelas {displayClass}</p>
                      <p className="list-meta">NISN: {displayNisn}</p>
                      {barcodeToken && (
                        <Badge category="akademik" className="mt-1">
                          Token: {barcodeToken}
                        </Badge>
                      )}
                    </div>
                  </div>
                </Tile>
              </Panel>
            )}

            {/* TAB 4: REKAP NILAI LENGKAP */}
            {activeTab === 'nilai' && (() => {
              const dailyItems = Array.isArray(dailyGradesRecap?.items) ? dailyGradesRecap.items : [];
              const subjectNames = Array.from(new Set(dailyItems.map((i) => i.subject_name || i.subject_code).filter(Boolean)));
              const filteredDaily = dailyGradeSubjectFilter === 'ALL'
                ? dailyItems
                : dailyItems.filter((i) => (i.subject_name || i.subject_code) === dailyGradeSubjectFilter);
              const refreshDailyGrades = () => {
                const nisnVal = studentRecord?.nisn || user?.nisn || user?.nimNip || '';
                setDailyGradesLoading(true);
                kesiswaanApi
                  .getMyDailyGrades({
                    nisn: nisnVal,
                    academicYear: period?.year || '',
                    semester: period?.semester || '',
                  })
                  .then((res) => {
                    if (res?.success && res.data) {
                      setDailyGradesRecap({
                        total: Number(res.data.total || 0),
                        average: res.data.average ?? null,
                        items: Array.isArray(res.data.items) ? res.data.items : [],
                      });
                    }
                  })
                  .catch(() => {})
                  .finally(() => setDailyGradesLoading(false));
              };
              return (
              <div className="space-y-6">
                <Panel
                  title="Jurnal Nilai Harian & Praktik (Tugas, Praktik, Kuis)"
                  subtitle="Nilai harian komponen custom yang diinput guru langsung tampil di sini setelah disimpan."
                  icon={<ClipboardText size={20} weight="duotone" />}
                  className="space-y-4"
                  action={
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      loading={dailyGradesLoading}
                      onClick={refreshDailyGrades}
                    >
                      Muat Ulang
                    </Button>
                  }
                >
                  <div className="stats-grid">
                    <StatCard
                      label="Total Penilaian Harian"
                      value={dailyGradesRecap?.total || 0}
                      hint="Tugas, praktik, kuis, proyek"
                      category="akademik"
                      icon={<ClipboardText size={24} weight="duotone" />}
                    />
                    <StatCard
                      label="Rata-Rata Nilai Harian"
                      value={dailyGradesRecap?.average !== null && dailyGradesRecap?.average !== undefined ? dailyGradesRecap.average : '-'}
                      hint={dailyGradesRecap?.average === null || dailyGradesRecap?.average === undefined ? 'Belum ada nilai masuk' : 'Akumulasi seluruh mapel'}
                      category="prestasi"
                      icon={<ChartLineUp size={24} weight="duotone" />}
                    />
                  </div>

                  {subjectNames.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant={dailyGradeSubjectFilter === 'ALL' ? 'primary' : 'secondary'}
                        onClick={() => setDailyGradeSubjectFilter('ALL')}
                      >
                        Semua Mapel
                      </Button>
                      {subjectNames.map((nm) => (
                        <Button
                          key={nm}
                          type="button"
                          size="sm"
                          variant={dailyGradeSubjectFilter === nm ? 'primary' : 'ghost'}
                          onClick={() => setDailyGradeSubjectFilter(nm)}
                        >
                          {nm}
                        </Button>
                      ))}
                    </div>
                  )}

                  {kesiswaanLoading || dailyGradesLoading ? (
                    <div className="empty">Memuat jurnal nilai harian &amp; praktik...</div>
                  ) : filteredDaily.length === 0 ? (
                    <div className="empty space-y-1">
                      <p className="list-title">Belum Ada Nilai Harian / Praktik</p>
                      <p className="list-meta">Nilai tugas, praktik, kuis, atau proyek dari guru akan langsung tampil di sini.</p>
                    </div>
                  ) : (
                    <div className="table-wrap">
                      <table className="table">
                        <thead>
                          <tr>
                            <th>Tanggal</th>
                            <th>Mata Pelajaran</th>
                            <th>Nama Penilaian &amp; Kategori</th>
                            <th className="text-center">Nilai</th>
                            <th>Catatan &amp; Guru</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredDaily.map((item) => (
                            <tr key={item.entry_id} className="is-hover">
                              <td className="whitespace-nowrap">{item.assessment_date || '-'}</td>
                              <td>
                                <div className="list-title">{item.subject_name || item.subject_code}</div>
                              </td>
                              <td>
                                <div className="list-title">{item.title}</div>
                                <Badge tone="primary">{item.category || 'TUGAS'}</Badge>
                              </td>
                              <td className="text-center">
                                <strong>{item.score !== null && item.score !== undefined ? item.score : '-'}</strong>
                                {item.max_score && Number(item.max_score) !== 100 && (
                                  <span className="hint"> / {item.max_score}</span>
                                )}
                              </td>
                              <td>
                                <div>{item.note || '-'}</div>
                                <div className="list-meta">Guru: {item.teacher_name || '-'}</div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </Panel>

                <Panel
                  title="Rekap Nilai Lengkap e-Rapor"
                  subtitle="Rekap resmi seluruh komponen penilaian (Tugas/Jurnal, Keaktifan, UH, UTS, UAS, TKA) dan Nilai Akhir semester yang tersinkronisasi otomatis ke e-Rapor."
                  icon={<ChartBar size={20} weight="duotone" />}
                  className="space-y-5"
                  action={
                    <Button
                      href={raporUrl}
                      variant="primary"
                      size="sm"
                    >
                      Buka e-Rapor
                    </Button>
                  }
                >
                <div className="tabs" role="tablist" aria-label="Filter komponen nilai">
                  {GRADE_FILTERS.map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setSelectedGradeFilter(f)}
                      className={`tab ${selectedGradeFilter === f ? 'is-active' : ''}`}
                    >
                      {f}
                    </button>
                  ))}
                </div>

                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Mata Pelajaran</th>
                        {selectedGradeFilter === 'Semua' ? (
                          <>
                            <th className="text-center">Tugas</th>
                            <th className="text-center">Keaktifan</th>
                            <th className="text-center">UH</th>
                            <th className="text-center">UTS</th>
                            <th className="text-center">UAS</th>
                            <th className="text-center">TKA</th>
                          </>
                        ) : (
                          <th className="text-center">
                            Nilai {selectedGradeFilter}
                          </th>
                        )}
                        <th className="text-center">Nilai Akhir</th>
                        <th className="text-center">Predikat</th>
                      </tr>
                    </thead>
                    <tbody>
                      {gradeLoading ? (
                        <tr>
                          <td colSpan={selectedGradeFilter === 'Semua' ? 9 : 4} className="text-center py-8">
                            <span className="list-meta">Memuat rincian nilai komponen dari e-Rapor...</span>
                          </td>
                        </tr>
                      ) : !gradeRecap?.subjects || gradeRecap.subjects.length === 0 ? (
                        <tr>
                          <td colSpan={selectedGradeFilter === 'Semua' ? 9 : 4} className="text-center py-8">
                            <span className="list-meta">
                              Belum ada rincian nilai komponen ({selectedGradeFilter}) yang disinkronkan oleh guru pengampu pada semester ini.
                            </span>
                          </td>
                        </tr>
                      ) : (
                        gradeRecap.subjects.map((subj) => {
                          const comps = subj.components || {};
                          const activeKey = GRADE_FILTER_KEY_MAP[selectedGradeFilter];
                          const renderScore = (val) =>
                            val !== null && val !== undefined ? (
                              <strong>{val}</strong>
                            ) : (
                              <span className="hint">-</span>
                            );
                          return (
                            <tr key={`${subj.subject_code}-${subj.academic_year}-${subj.semester}`} className="is-hover">
                              <td>
                                <div className="list-title">{subj.subject_name || subj.subject_code}</div>
                                <div className="list-meta">{subj.subject_code}</div>
                              </td>
                              {selectedGradeFilter === 'Semua' ? (
                                <>
                                  <td className="text-center">{renderScore(comps.TUGAS)}</td>
                                  <td className="text-center">{renderScore(comps.KEAKTIFAN)}</td>
                                  <td className="text-center">{renderScore(comps.UH)}</td>
                                  <td className="text-center">{renderScore(comps.UTS)}</td>
                                  <td className="text-center">{renderScore(comps.UAS)}</td>
                                  <td className="text-center">{renderScore(comps.TKA)}</td>
                                </>
                              ) : (
                                <td className="text-center">
                                  {renderScore(activeKey ? comps[activeKey] : null)}
                                </td>
                              )}
                              <td className="text-center">
                                <strong>{subj.final_score !== null && subj.final_score !== undefined ? subj.final_score : '-'}</strong>
                              </td>
                              <td className="text-center">
                                <Badge
                                  tone={
                                    subj.final_score === null || subj.final_score === undefined
                                      ? 'primary'
                                      : subj.is_passed
                                      ? 'success'
                                      : 'danger'
                                  }
                                >
                                  {subj.predicate || '-'}
                                </Badge>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </Panel>
              </div>
              );
            })()}

            {/* TAB: JURNAL PENILAIAN SIKAP */}
            {activeTab === 'sikap' && (() => {
              const allAttitude = Array.isArray(attitudeRecap?.entries) ? attitudeRecap.entries : [];
              const attSummary = attitudeRecap?.summary || {
                total: allAttitude.length,
                sangat_baik: 0,
                baik: 0,
                perlu_bimbingan: 0,
                spiritual: 0,
                sosial: 0,
              };
              const filteredAttitude = allAttitude.filter((item) => {
                if (attitudeAspectFilter !== 'ALL' && String(item.aspect || '').toUpperCase() !== attitudeAspectFilter) {
                  return false;
                }
                if (attitudePredicateFilter !== 'ALL' && String(item.predicate || '').toUpperCase() !== attitudePredicateFilter) {
                  return false;
                }
                return true;
              });

              const refreshAttitude = () => {
                const nisnVal = studentRecord?.nisn || user?.nisn || user?.nimNip || '';
                setAttitudeLoading(true);
                kesiswaanApi
                  .getMyAttitudeJournals({
                    nisn: nisnVal,
                    academicYear: period?.year || '',
                    semester: period?.semester || '',
                  })
                  .then((res) => {
                    if (res?.success && res.data) {
                      setAttitudeRecap({
                        entries: Array.isArray(res.data.entries) ? res.data.entries : [],
                        summary: res.data.summary || {
                          total: 0,
                          sangat_baik: 0,
                          baik: 0,
                          perlu_bimbingan: 0,
                          spiritual: 0,
                          sosial: 0,
                        },
                      });
                    }
                  })
                  .catch(() => {})
                  .finally(() => setAttitudeLoading(false));
              };

              return (
                <div className="space-y-5">
                  <div className="stats-grid">
                    <StatCard
                      label="Total Catatan"
                      value={attSummary.total || 0}
                      hint={`${attSummary.spiritual || 0} Spiritual · ${attSummary.sosial || 0} Sosial`}
                      category="akademik"
                      icon={<ClipboardText size={24} weight="duotone" />}
                    />
                    <StatCard
                      label="Perilaku Sangat Baik"
                      value={attSummary.sangat_baik || 0}
                      hint="Catatan apresiasi / teladan"
                      category="prestasi"
                      icon={<CheckCircle size={24} weight="duotone" />}
                    />
                    <StatCard
                      label="Perilaku Tidak Baik"
                      value={attSummary.perlu_bimbingan || 0}
                      hint="Catatan pembinaan / evaluasi"
                      category="pelanggaran"
                      icon={<WarningCircle size={24} weight="duotone" />}
                    />
                  </div>

                  <Panel
                    title="Jurnal Penilaian Sikap"
                    subtitle="Catatan perilaku sangat baik atau tidak baik dari guru sesuai waktu pembelajaran tampil langsung setelah disimpan."
                    icon={<CheckCircle size={20} weight="duotone" />}
                    action={
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={refreshAttitude}
                        loading={attitudeLoading}
                      >
                        Muat Ulang
                      </Button>
                    }
                    className="space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {[
                          { code: 'ALL', label: 'Semua Aspek' },
                          { code: 'SPIRITUAL', label: 'Sikap Spiritual' },
                          { code: 'SOSIAL', label: 'Sikap Sosial' },
                        ].map((opt) => (
                          <Button
                            key={opt.code}
                            type="button"
                            size="sm"
                            variant={attitudeAspectFilter === opt.code ? 'primary' : 'secondary'}
                            onClick={() => setAttitudeAspectFilter(opt.code)}
                          >
                            {opt.label}
                          </Button>
                        ))}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {[
                          { code: 'ALL', label: 'Semua Perilaku' },
                          { code: 'SANGAT_BAIK', label: 'Perilaku Sangat Baik' },
                          { code: 'PERLU_BIMBINGAN', label: 'Perilaku Tidak Baik' },
                        ].map((opt) => (
                          <Button
                            key={opt.code}
                            type="button"
                            size="sm"
                            variant={attitudePredicateFilter === opt.code ? 'primary' : 'ghost'}
                            onClick={() => setAttitudePredicateFilter(opt.code)}
                          >
                            {opt.label}
                          </Button>
                        ))}
                      </div>
                    </div>

                    {kesiswaanLoading || attitudeLoading ? (
                      <div className="empty">Memuat catatan jurnal penilaian sikap...</div>
                    ) : filteredAttitude.length === 0 ? (
                      <div className="empty space-y-2">
                        <p className="list-title">Belum Ada Catatan Jurnal Sikap</p>
                        <p className="list-meta max-w-md mx-auto">
                          Setiap catatan observasi sikap spiritual atau sosial yang disimpan guru akan langsung tampil di halaman ini.
                        </p>
                      </div>
                    ) : (
                      <div className="table-wrap">
                        <table className="table">
                          <thead>
                            <tr>
                              <th>Tanggal &amp; Waktu</th>
                              <th>Aspek &amp; Butir Sikap</th>
                              <th>Mata Pelajaran</th>
                              <th>Catatan Perilaku &amp; Tindak Lanjut</th>
                              <th className="text-center">Kategori</th>
                              <th>Guru Pencatat</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredAttitude.map((item) => {
                              const predKey = String(item.predicate || '').toUpperCase();
                              const predTone =
                                predKey === 'SANGAT_BAIK'
                                  ? 'success'
                                  : predKey === 'PERLU_BIMBINGAN' || predKey === 'TIDAK_BAIK'
                                  ? 'danger'
                                  : 'primary';
                              const predLabel =
                                predKey === 'SANGAT_BAIK'
                                  ? 'Perilaku Sangat Baik'
                                  : predKey === 'PERLU_BIMBINGAN' || predKey === 'TIDAK_BAIK'
                                  ? 'Perilaku Tidak Baik'
                                  : 'Baik';
                              const aspectLabel =
                                String(item.aspect || '').toUpperCase() === 'SPIRITUAL'
                                  ? 'Sikap Spiritual'
                                  : 'Sikap Sosial';
                              return (
                                <tr key={item.id} className="is-hover">
                                  <td className="whitespace-nowrap">
                                    <div className="list-title">{item.journal_date || '-'}</div>
                                    <div className="list-meta">{item.lesson_time || 'Jam belum dicatat'}</div>
                                  </td>
                                  <td>
                                    <div className="list-title">{item.attitude_trait}</div>
                                    <div className="list-meta">{aspectLabel}</div>
                                  </td>
                                  <td>{item.subject_name || 'Umum / Pembiasaan'}</td>
                                  <td className="min-w-[220px]">
                                    <p className="m-0">{item.behavior_note}</p>
                                    {item.follow_up && (
                                      <p className="hint mt-1 mb-0">
                                        <strong>Tindak Lanjut / Apresiasi:</strong> {item.follow_up}
                                      </p>
                                    )}
                                  </td>
                                  <td className="text-center">
                                    <Badge tone={predTone}>{predLabel}</Badge>
                                  </td>
                                  <td>{item.recorded_by_name || '-'}</td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </Panel>
                </div>
              );
            })()}

            {/* TAB 5: POIN PELANGGARAN & KEDISIPLINAN */}
            {activeTab === 'pelanggaran' && (() => {
              const totalPts = violationRecap?.total_points || 0;
              const redLimit = violationRecap?.threshold_alert?.red_threshold || 100;
              const warnLimit = violationRecap?.threshold_alert?.warning_threshold || 50;
              const isRed = Boolean(violationRecap?.threshold_alert?.is_red_status || totalPts >= redLimit);
              const isWarn = !isRed && totalPts >= warnLimit;
              const pct = Math.min(100, Math.round((totalPts / Math.max(1, redLimit)) * 100));

              return (
                <div className="space-y-5">
                  <div className="stats-grid">
                    <StatCard
                      label={isRed ? 'STATUS MERAH' : isWarn ? 'Peringatan Ketertiban' : 'Akumulasi Poin'}
                      value={totalPts}
                      hint={`dari ${redLimit} Poin · ${isRed ? 'Melewati Batas' : isWarn ? 'Perlu Perhatian' : 'Aman'}`}
                      category={isRed ? 'danger' : 'pelanggaran'}
                      icon={<WarningCircle size={24} weight="duotone" />}
                    />
                  </div>

                  <Panel
                    title="Poin Pelanggaran & Kedisiplinan"
                    subtitle={`Transparansi catatan pelanggaran tata tertib, keterangan, hukuman, dan guru pelapor (batas status merah: ${redLimit} poin).`}
                    icon={<ShieldCheck size={20} weight="duotone" />}
                    badges={
                      <Badge tone={isRed ? 'danger' : isWarn ? 'warning' : 'success'}>
                        {isRed ? 'Melewati Batas' : isWarn ? 'Perlu Perhatian' : 'Aman'}
                      </Badge>
                    }
                    className="space-y-5"
                  >
                    <div className="space-y-3">
                      <progress
                        className={`progress ${!isRed && !isWarn ? 'progress-success' : ''}`}
                        value={pct}
                        max={100}
                        aria-label="Persentase poin pelanggaran terhadap batas merah"
                      />
                      {isRed && (
                        <div className="alert alert-danger">
                          <span>
                            <strong>PERINGATAN STATUS MERAH:</strong> Total poin pelanggaran Anda ({totalPts} poin) telah mencapai atau melewati batas toleransi sekolah ({redLimit} poin). Silakan segera berkoordinasi dengan Guru Ketertiban, Guru BK, dan Wali Kelas.
                          </span>
                        </div>
                      )}
                    </div>

                    {kesiswaanLoading ? (
                      <div className="empty">
                        Memuat catatan kedisiplinan siswa...
                      </div>
                    ) : !violationRecap?.violations || violationRecap.violations.length === 0 ? (
                      <div className="empty space-y-2">
                        <p className="list-title">Tidak Ada Catatan Pelanggaran</p>
                        <p className="list-meta max-w-md mx-auto">
                          Pertahankan kedisiplinan dan etika belajar. Setiap input pelanggaran dari Guru / Tim Ketertiban akan tampil otomatis di sini.
                        </p>
                      </div>
                    ) : (
                      <div className="table-wrap">
                        <table className="table">
                          <thead>
                            <tr>
                              <th>Tanggal</th>
                              <th>Pelanggaran &amp; Keterangan</th>
                              <th>Catatan Hukuman</th>
                              <th>Guru Pelapor</th>
                              <th className="text-center">Kategori</th>
                              <th className="text-right">Poin</th>
                            </tr>
                          </thead>
                          <tbody>
                            {violationRecap.violations.map((v) => (
                              <tr key={v.id} className="is-hover">
                                <td className="whitespace-nowrap">{v.incident_date}</td>
                                <td>
                                  <div className="list-title">{v.category_name}</div>
                                  {v.description && <p className="list-meta">{v.description}</p>}
                                </td>
                                <td>{v.action_taken || '-'}</td>
                                <td>{v.recorded_by_name || '-'}</td>
                                <td className="text-center">
                                  <Badge category="pelanggaran">
                                    {v.level}
                                  </Badge>
                                </td>
                                <td className="text-right">
                                  <Badge tone="danger">+{v.points}</Badge>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </Panel>
                </div>
              );
            })()}

            {/* TAB 6: CATATAN & PENDAFTARAN PRESTASI */}
            {activeTab === 'prestasi' && (
              <Panel
                title="Catatan & Pendaftaran Prestasi Siswa"
                subtitle="Ajukan prestasi untuk disetujui Kesiswaan/Guru, atau lihat prestasi yang langsung didaftarkan Guru/Pembina."
                icon={<Trophy size={20} weight="duotone" />}
                badges={
                  <Badge category="prestasi">
                    {achievements.length} Prestasi
                  </Badge>
                }
                action={
                  <Button
                    variant={isAchFormOpen ? 'secondary' : 'primary'}
                    size="sm"
                    onClick={() => setIsAchFormOpen((v) => !v)}
                  >
                    {isAchFormOpen ? 'Tutup Form' : '+ Ajukan Prestasi'}
                  </Button>
                }
                className="space-y-5"
              >
                {achNotice && (
                  <div
                    className={`alert ${
                      achNotice.type === 'error' ? 'alert-danger' : 'alert-success'
                    }`}
                  >
                    {achNotice.message}
                  </div>
                )}

                {isAchFormOpen && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!achForm.title.trim()) return;
                      if (!achForm.target_key) {
                        setAchNotice({ type: 'error', message: 'Pilih mata pelajaran atau ekstrakurikuler terlebih dahulu.' });
                        return;
                      }
                      setSubmittingAch(true);
                      setAchNotice(null);
                      try {
                        const { target_key, ...baseForm } = achForm;
                        const target = {};
                        if (achForm.category_type === 'AKADEMIK') {
                          const sub = achSubjectOptions.find((s) => s.key === target_key);
                          target.subject_code = sub?.subject_code || '';
                          target.subject_name = sub?.subject_name || '';
                          target.target_approver_sso_id = sub?.teacher_sso_id || '';
                          target.target_approver_name = sub?.teacher_name || '';
                        } else {
                          const ex = extracurriculars.find((x) => String(x.id) === String(target_key));
                          target.extracurricular_id = ex?.id || '';
                          target.extracurricular_name = ex?.name || '';
                          target.target_approver_sso_id = ex?.advisor_sso_id || ex?.coach_sso_id || '';
                          target.target_approver_name = ex?.advisor_name || ex?.coach_name || '';
                        }
                        let cert = {};
                        if (certFile) {
                          const up = await kesiswaanApi.uploadAchievementCertificate(certFile);
                          if (!up?.success) {
                            setAchNotice({ type: 'error', message: up?.error?.message || up?.message || 'Gagal mengunggah sertifikat.' });
                            return;
                          }
                          cert = {
                            certificate_url: up.data.certificate_url,
                            certificate_file_name: up.data.certificate_file_name,
                            certificate_mime_type: up.data.certificate_mime_type,
                          };
                        }
                        const res = await kesiswaanApi.submitStudentAchievement({
                          academic_year: period?.year || '',
                          semester: period?.semester || '',
                          student_nisn: displayNisn !== '-' ? displayNisn : '',
                          student_name: displayName,
                          class_name: displayClass !== '-' ? displayClass : '',
                          ...baseForm,
                          ...target,
                          ...cert,
                        });
                        if (res?.success && res.data) {
                          setAchievements((prev) => [res.data, ...prev]);
                          setAchNotice({
                            type: 'success',
                            message: 'Pengajuan prestasi terkirim dan berstatus Menunggu Persetujuan Guru / Kesiswaan.',
                          });
                          setAchForm({
                            title: '',
                            level: 'KABUPATEN',
                            rank_or_predicate: '',
                            achieved_date: '',
                            organizer: '',
                            certificate_url: '',
                            notes: '',
                            category_type: 'AKADEMIK',
                            target_key: '',
                          });
                          setCertFile(null);
                          setIsAchFormOpen(false);
                        } else {
                          setAchNotice({
                            type: 'error',
                            message: res?.error?.message || 'Gagal mengajukan prestasi.',
                          });
                        }
                      } finally {
                        setSubmittingAch(false);
                      }
                    }}
                    className="kv-panel space-y-4"
                  >
                    <h3 className="section-heading">
                      Formulir Pendaftaran Prestasi (Memerlukan Persetujuan Guru / Kesiswaan)
                    </h3>
                    <div className="form">
                      <div className="field">
                        <label className="label required" htmlFor="ach-title">Nama Kejuaraan / Lomba</label>
                        <input
                          id="ach-title"
                          type="text"
                          required
                          placeholder="Nama Kejuaraan / Lomba *"
                          value={achForm.title}
                          onChange={(e) => setAchForm((p) => ({ ...p, title: e.target.value }))}
                          className="input"
                        />
                      </div>
                      <div className="field">
                        <label className="label" htmlFor="ach-level">Tingkat</label>
                        <select
                          id="ach-level"
                          value={achForm.level}
                          onChange={(e) => setAchForm((p) => ({ ...p, level: e.target.value }))}
                          className="select"
                        >
                          {['SEKOLAH', 'KECAMATAN', 'KABUPATEN', 'PROVINSI', 'NASIONAL'].map((lv) => (
                            <option key={lv} value={lv}>{lv}</option>
                          ))}
                        </select>
                      </div>
                      <div className="field">
                        <label className="label" htmlFor="ach-rank">Peringkat / Predikat</label>
                        <input
                          id="ach-rank"
                          type="text"
                          placeholder="Peringkat (cth: Juara 1 / Harapan 2)"
                          value={achForm.rank_or_predicate}
                          onChange={(e) => setAchForm((p) => ({ ...p, rank_or_predicate: e.target.value }))}
                          className="input"
                        />
                      </div>
                      <div className="field">
                        <label className="label" htmlFor="ach-date">Tanggal Pelaksanaan</label>
                        <input
                          id="ach-date"
                          type="date"
                          value={achForm.achieved_date}
                          onChange={(e) => setAchForm((p) => ({ ...p, achieved_date: e.target.value }))}
                          className="input"
                        />
                      </div>
                      <div className="field">
                        <label className="label" htmlFor="ach-organizer">Penyelenggara Lomba</label>
                        <input
                          id="ach-organizer"
                          type="text"
                          placeholder="Penyelenggara Lomba"
                          value={achForm.organizer}
                          onChange={(e) => setAchForm((p) => ({ ...p, organizer: e.target.value }))}
                          className="input"
                        />
                      </div>
                      <div className="field">
                        <label className="label" htmlFor="ach-cert">Bukti Sertifikat</label>
                        <input
                          id="ach-cert"
                          type="file"
                          accept="image/jpeg,image/png,image/webp,application/pdf"
                          onChange={(e) => setCertFile(e.target.files?.[0] || null)}
                          title="Bukti sertifikat (JPG/PNG/WEBP/PDF, maks 5MB)"
                          className="input"
                        />
                      </div>
                      <div className="field">
                        <label className="label" htmlFor="ach-category">Kategori Prestasi</label>
                        <select
                          id="ach-category"
                          value={achForm.category_type}
                          onChange={(e) => setAchForm((p) => ({ ...p, category_type: e.target.value, target_key: '' }))}
                          className="select"
                        >
                          <option value="AKADEMIK">Akademik (Mata Pelajaran)</option>
                          <option value="NON_AKADEMIK">Non-Akademik (Ekstrakurikuler)</option>
                        </select>
                      </div>
                      <div className="field">
                        <label className="label required" htmlFor="ach-target">
                          {achForm.category_type === 'AKADEMIK' ? 'Mapel / Guru Pengampu' : 'Ekstrakurikuler / Pembina'}
                        </label>
                        <select
                          id="ach-target"
                          required
                          value={achForm.target_key}
                          onChange={(e) => setAchForm((p) => ({ ...p, target_key: e.target.value }))}
                          className="select"
                        >
                          {achForm.category_type === 'AKADEMIK' ? (
                            <>
                              <option value="">— Pilih Mapel / Guru Pengampu —</option>
                              {achSubjectOptions.map((s) => (
                                <option key={s.key} value={s.key}>{s.subject_name} — {s.teacher_name}</option>
                              ))}
                            </>
                          ) : (
                            <>
                              <option value="">— Pilih Ekstrakurikuler / Pembina —</option>
                              {extracurriculars.map((x) => (
                                <option key={x.id} value={x.id}>{x.name} — {x.advisor_name || x.coach_name || 'Belum ada pembina'}</option>
                              ))}
                            </>
                          )}
                        </select>
                      </div>
                    </div>
                    <div className="actions justify-end">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setIsAchFormOpen(false)}
                      >
                        Batal
                      </Button>
                      <Button
                        type="submit"
                        variant="primary"
                        size="sm"
                        loading={submittingAch}
                        disabled={submittingAch}
                      >
                        {submittingAch ? 'Mengirim...' : 'Kirim untuk Persetujuan'}
                      </Button>
                    </div>
                  </form>
                )}

                {kesiswaanLoading ? (
                  <div className="empty">
                    Memuat daftar prestasi siswa...
                  </div>
                ) : achievements.length === 0 ? (
                  <div className="empty space-y-2">
                    <p className="list-title">Belum Ada Catatan Prestasi Terdaftar</p>
                    <p className="list-meta max-w-md mx-auto">
                      Klik <strong>+ Ajukan Prestasi</strong> untuk mendaftarkan prestasimu atau tunggu input langsung dari Guru Pembina.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {achievements.map((a) => {
                      const st = String(a.approval_status || 'APPROVED').toUpperCase();
                      const isPending = st === 'PENDING';
                      const isRejected = st === 'REJECTED';
                      const stTone = isPending
                        ? 'warning'
                        : isRejected
                          ? 'danger'
                          : 'success';
                      return (
                        <Tile key={a.id} category={isRejected ? 'danger' : isPending ? 'warning' : 'prestasi'} className="space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <Badge category="prestasi">
                              {a.level} {a.rank_or_predicate ? `· ${a.rank_or_predicate}` : ''}
                            </Badge>
                            <Badge tone={stTone}>
                              {isPending ? 'Menunggu Persetujuan' : isRejected ? 'Ditolak' : 'Disetujui'}
                            </Badge>
                          </div>
                          <h3 className="list-title">{a.title}</h3>
                          <p className="list-meta">
                            {a.achieved_date} · Penyelenggara: {a.organizer || '-'}
                            {a.verified_by_name ? ` · Diverifikasi ${a.verified_by_name}` : ''}
                          </p>
                          <p className="list-meta">
                            {a.category_type === 'AKADEMIK' ? `Akademik: ${a.subject_name || '-'}` : `Non-Akademik: ${a.extracurricular_name || '-'}`}
                            {a.target_approver_name ? ` · Penyetuju: ${a.target_approver_name}` : ''}
                          </p>
                          {a.certificate_url && (
                            <Button
                              href={kesiswaanApi.resolveCertificateUrl(a.certificate_url)}
                              external
                              variant="ghost"
                              size="sm"
                            >
                              Lihat Sertifikat
                            </Button>
                          )}
                          {a.rejection_reason && (
                            <p className="error">Alasan: {a.rejection_reason}</p>
                          )}
                        </Tile>
                      );
                    })}
                  </div>
                )}
              </Panel>
            )}

            {/* TAB EKSTRAKURIKULER */}
            {activeTab === 'ekskul' && (
              <div className="space-y-5">
                {ekskulNotice && (
                  <div
                    className={`alert ${
                      ekskulNotice.type === 'error' ? 'alert-danger' : 'alert-success'
                    }`}
                  >
                    {ekskulNotice.message}
                  </div>
                )}

                {upcomingEkskulReminders.length > 0 && (
                  <Panel
                    title={hasEnrolledEkskul ? 'Pengingat Latihan Terdekat (7 Hari)' : 'Jadwal Latihan Ekskul Terdekat'}
                    subtitle="Terhubung otomatis dengan kalender sekolah kamu."
                    icon={<Bell size={20} weight="duotone" />}
                    action={
                      <Button variant="secondary" size="sm" onClick={() => handleSelectTab('kalender')}>
                        Buka Kalender
                      </Button>
                    }
                  >
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                      {upcomingEkskulReminders.map((ev) => {
                        const diff = diffDaysFromToday(ev.start_date, todayIsoLocal);
                        const timeBadge = ev.is_cancelled
                          ? 'Diliburkan'
                          : diff === 0
                            ? 'Hari Ini!'
                            : diff === 1
                              ? 'Besok'
                              : `${diff} hari lagi`;
                        return (
                          <Tile
                            key={ev.id}
                            tone={ev.is_cancelled ? 'danger' : diff <= 1 ? 'warning' : 'success'}
                            className="space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <Badge tone={ev.is_cancelled ? 'danger' : diff <= 1 ? 'warning' : 'success'}>
                                {timeBadge}
                              </Badge>
                              <span className="list-meta">{ev.start_date}</span>
                            </div>
                            <p className="list-title m-0">{ev.is_cancelled ? `[Diliburkan] ${ev.title}` : ev.title}</p>
                            <p className="list-meta m-0">
                              {ev.start_time || '-'}–{ev.end_time || '-'} WIB
                              {ev.location ? ` · ${ev.location}` : ''}
                            </p>
                          </Tile>
                        );
                      })}
                    </div>
                  </Panel>
                )}

                {/* Keanggotaan Saya */}
                <Panel
                  title="Ekstrakurikuler yang Saya Ikuti"
                  subtitle="Status keanggotaan hasil pendaftaran mandiri maupun pendaftaran langsung oleh Guru/Pembina."
                  icon={<Star size={20} weight="duotone" />}
                  badges={
                    <Badge category="ekskul">
                      {myEkskulEnrollments.length} Terdaftar
                    </Badge>
                  }
                >
                  {myEkskulEnrollments.length === 0 ? (
                    <div className="empty">
                      Anda belum terdaftar di ekstrakurikuler mana pun. Pilih dari daftar ekstrakurikuler sekolah di bawah.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {myEkskulEnrollments.map((en) => {
                        const isApp = en.status === 'APPROVED';
                        const isRej = en.status === 'REJECTED';
                        return (
                          <Tile
                            key={en.id}
                            category={isRej ? 'danger' : isApp ? 'ekskul' : 'warning'}
                            className="flex items-center justify-between gap-3 flex-wrap"
                          >
                            <div className="space-y-1">
                              <h3 className="list-title">{en.extracurricular_name}</h3>
                              <p className="list-meta">
                                {en.enrolled_by_role === 'GURU' ? `Didaftarkan oleh ${en.enrolled_by_name || 'Guru/Pembina'}` : 'Pendaftaran Mandiri'}
                              </p>
                              <Badge
                                tone={
                                  isApp
                                    ? 'success'
                                    : isRej
                                      ? 'danger'
                                      : 'warning'
                                }
                              >
                                {isApp ? 'Aktif / Disetujui' : isRej ? 'Ditolak' : 'Menunggu Persetujuan Pembina'}
                              </Badge>
                            </div>
                            {en.status === 'PENDING' && (
                              <Button
                                variant="danger"
                                size="sm"
                                disabled={ekskulActionLoading}
                                onClick={async () => {
                                  if (!window.confirm(`Batalkan pendaftaran ekstrakurikuler ${en.extracurricular_name}?`)) return;
                                  setEkskulActionLoading(true);
                                  try {
                                    const res = await kesiswaanApi.removeEkskulEnrollment(en.id);
                                    if (res?.success) {
                                      setMyEkskulEnrollments((prev) => prev.filter((item) => item.id !== en.id));
                                      setEkskulNotice({ type: 'success', message: 'Pendaftaran dibatalkan.' });
                                    }
                                  } finally {
                                    setEkskulActionLoading(false);
                                  }
                                }}
                              >
                                Batalkan
                              </Button>
                            )}
                          </Tile>
                        );
                      })}
                    </div>
                  )}
                </Panel>

                {/* Katalog Ekstrakurikuler Sekolah */}
                <Panel
                  title="Daftar Ekstrakurikuler Sekolah"
                  subtitle="Informasi lengkap pembina, guru/pelatih ekstrakurikuler, jadwal latihan, serta pendaftaran anggota."
                  icon={<UsersThree size={20} weight="duotone" />}
                >
                  {extracurriculars.length === 0 ? (
                    <div className="empty">
                      Daftar ekstrakurikuler belum ditambahkan oleh Kesiswaan/Pembina.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {extracurriculars.map((ek) => {
                        const existing = myEkskulEnrollments.find((m) => m.extracurricular_id === ek.id);
                        const isFull = ek.quota > 0 && (ek.member_count || 0) >= ek.quota;
                        return (
                          <Tile key={ek.id} category="ekskul" className="flex flex-col justify-between gap-3">
                            <div className="space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <Badge category="ekskul" useToneVar>
                                  {ek.category || 'Ekskul'}
                                </Badge>
                                <span className="list-meta">
                                  {ek.member_count || 0}{ek.quota > 0 ? `/${ek.quota}` : ''} anggota
                                </span>
                              </div>
                              <h3 className="list-title">{ek.name}</h3>
                              {ek.description && <p className="list-meta">{ek.description}</p>}
                              <div className="list-meta space-y-0.5 pt-1">
                                <p><strong>Pembina:</strong> {ek.advisor_name || '-'}</p>
                                <p>
                                  <strong>Pelatih:</strong> {ek.coach_name || '-'}
                                  {ek.coach_name && !ek.coach_sso_id ? ' (Pelatih Luar)' : ''}
                                </p>
                                <p><strong>Jadwal:</strong> {ek.schedule_info || '-'} {ek.location ? `· ${ek.location}` : ''}</p>
                              </div>
                            </div>

                            <div className="pt-2">
                              {existing ? (
                                <Badge
                                  className="w-full justify-center"
                                  tone={
                                    existing.status === 'APPROVED'
                                      ? 'success'
                                      : existing.status === 'PENDING'
                                        ? 'warning'
                                        : 'danger'
                                  }
                                >
                                  {existing.status === 'APPROVED' ? 'Sudah Bergabung (Aktif)' : existing.status === 'PENDING' ? 'Menunggu Persetujuan' : 'Pendaftaran Ditolak'}
                                </Badge>
                              ) : (
                                <Button
                                  variant="tone"
                                  category="ekskul"
                                  size="sm"
                                  className="w-full"
                                  disabled={ekskulActionLoading || isFull}
                                  onClick={async () => {
                                    setEkskulActionLoading(true);
                                    setEkskulNotice(null);
                                    try {
                                      const res = await kesiswaanApi.enrollEkskulSelf({
                                        extracurricular_id: ek.id,
                                        academic_year: period?.year || '',
                                        semester: period?.semester || '',
                                        student_nisn: displayNisn !== '-' ? displayNisn : '',
                                        student_name: displayName,
                                        class_name: displayClass !== '-' ? displayClass : '',
                                      });
                                      if (res?.success && res.data) {
                                        setMyEkskulEnrollments((prev) => [res.data, ...prev]);
                                        setEkskulNotice({
                                          type: 'success',
                                          message: `Berhasil mendaftar ekstrakurikuler ${ek.name} (menunggu persetujuan pembina).`,
                                        });
                                      } else {
                                        setEkskulNotice({
                                          type: 'error',
                                          message: res?.error?.message || 'Gagal mendaftar ekstrakurikuler.',
                                        });
                                      }
                                    } finally {
                                      setEkskulActionLoading(false);
                                    }
                                  }}
                                >
                                  {isFull ? 'Kuota Penuh' : 'Daftar Ekstrakurikuler'}
                                </Button>
                              )}
                            </div>
                          </Tile>
                        );
                      })}
                    </div>
                  )}
                </Panel>
              </div>
            )}

            {/* TAB 7: BIMBINGAN KONSELING (BK) */}
            {activeTab === 'bk' && (
              <Panel
                title={`Bimbingan Konseling (BK) — Kelas ${displayClass}`}
                subtitle={
                  <>
                    Guru BK Pembina Kelas:{' '}
                    <strong>{bkPlot?.counselor_name || 'Tim Guru BK Sekolah'}</strong>
                    {' '}· Pilih layanan konsultasi atau Tanya AI BK terlebih dahulu jika masih ragu bertemu langsung.
                  </>
                }
                icon={<ChatsCircle size={20} weight="duotone" />}
                className="space-y-5"
                action={
                  <>
                    <Button
                      href={buildPortalAppUrl('kesiswaan', '/bk/konseling?mode=ai', user)}
                      variant="primary"
                      size="sm"
                    >
                      Tanya AI BK
                    </Button>
                    <Button
                      href={buildPortalAppUrl('kesiswaan', '/bk/konseling?mode=booking', user)}
                      variant="secondary"
                      size="sm"
                    >
                      Booking Guru BK
                    </Button>
                  </>
                }
              >
                {/* Kartu Layanan BK Ala Halodoc */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {[
                    {
                      id: 'akademik',
                      title: 'Konsultasi Akademik & Belajar',
                      desc: 'Manajemen waktu, kesulitan pelajaran, nilai, serta persiapan ujian.',
                      badge: 'Belajar',
                      tone: 'primary',
                    },
                    {
                      id: 'bullying',
                      title: 'Perundungan / Bullying',
                      desc: 'Laporan atau curhat aman bila mengalami maupun melihat perundungan.',
                      badge: 'Prioritas & Rahasia',
                      tone: 'danger',
                    },
                    {
                      id: 'keluarga',
                      title: 'Keluarga & Pertemanan',
                      desc: 'Masalah pertemanan, penyesuaian kelas, dan komunikasi keluarga.',
                      badge: 'Sosial & Keluarga',
                      tone: 'info',
                    },
                    {
                      id: 'stres',
                      title: 'Manajemen Stres & Emosi',
                      desc: 'Cemas, lelah belajar, atau butuh ruang tenang untuk menenangkan diri.',
                      badge: 'Kesehatan Mental',
                      tone: 'success',
                    },
                    {
                      id: 'karir',
                      title: 'Minat Bakat & Masa Depan',
                      desc: 'Memilih ekskul, mengenali bakat, serta rencana sekolah lanjutan.',
                      badge: 'Masa Depan',
                      tone: 'warning',
                    },
                  ].map((svc) => (
                    <Tile
                      key={svc.id}
                      tone={svc.tone}
                      className="flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1.5">
                        <Badge tone={svc.tone}>
                          {svc.badge}
                        </Badge>
                        <h3 className="list-title">{svc.title}</h3>
                        <p className="list-meta">{svc.desc}</p>
                      </div>
                      <div className="actions pt-2">
                        <Button
                          href={buildPortalAppUrl('kesiswaan', `/bk/konseling?topic=${svc.id}&mode=ai`, user)}
                          variant="tone"
                          tone={svc.tone}
                          size="sm"
                          className="flex-1"
                        >
                          Tanya AI
                        </Button>
                        <Button
                          href={buildPortalAppUrl('kesiswaan', `/bk/konseling?topic=${svc.id}&mode=booking`, user)}
                          variant="ghost"
                          size="sm"
                          className="flex-1"
                        >
                          Booking BK
                        </Button>
                      </div>
                    </Tile>
                  ))}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="kv-panel space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="list-title">Jadwal Booking Aktif</p>
                      <Badge category="bk">{bkAppointments.length} pengajuan</Badge>
                    </div>
                    {bkAppointments.length === 0 ? (
                      <p className="list-meta">
                        Belum ada jadwal konseling aktif saat ini. Gunakan asisten Bot AI BK terlebih dahulu jika membutuhkan arahan awal atau booking tatap muka bersama Guru BK rombelmu.
                      </p>
                    ) : (
                      <div className="list">
                        {bkAppointments.slice(0, 3).map((appt) => (
                          <div key={appt.id} className="list-item">
                            <div className="min-w-0 space-y-1">
                              <div className="list-title truncate">{appt.topic}</div>
                              <p className="list-meta">
                                {appt.scheduled_date || appt.preferred_date} ({appt.scheduled_time || appt.preferred_time || '-'}) · {appt.counselor_name || 'Guru BK'}
                              </p>
                            </div>
                            <Badge category="bk">
                              {appt.status}
                            </Badge>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="kv-panel space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="list-title">Resume &amp; Feedback Resmi Guru BK</p>
                      <Badge category="bk">{bkRecords.length} catatan</Badge>
                    </div>
                    {bkRecords.length === 0 ? (
                      <p className="list-meta">
                        Setelah sesi tatap muka bersama Guru BK selesai, rangkuman resmi dan langkah tindak lanjut akan diterbitkan di bagian ini (catatan internal BK tetap terjaga kerahasiaannya).
                      </p>
                    ) : (
                      <div className="list">
                        {bkRecords.slice(0, 3).map((rec) => (
                          <div key={rec.id} className="list-item flex-col items-start">
                            <div className="flex w-full items-center justify-between gap-2">
                              <Badge category="aktif">{rec.category}</Badge>
                              <span className="list-meta">{rec.session_date}</span>
                            </div>
                            <p className="list-title">{rec.student_resume || '-'}</p>
                            {rec.student_feedback && (
                              <p className="list-meta">Feedback: {rec.student_feedback}</p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </Panel>
            )}

            {/* TAB KALENDER PENDIDIKAN */}
            {activeTab === 'kalender' && (
              <div className="space-y-3">
                {hasEnrolledEkskul && (
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <Button
                      variant={!showAllEkskulCalendar ? 'primary' : 'secondary'}
                      size="sm"
                      onClick={() => setShowAllEkskulCalendar(false)}
                    >
                      Hanya Ekskul Saya
                    </Button>
                    <Button
                      variant={showAllEkskulCalendar ? 'primary' : 'secondary'}
                      size="sm"
                      onClick={() => setShowAllEkskulCalendar(true)}
                    >
                      Semua Ekskul Sekolah
                    </Button>
                  </div>
                )}
                <TimeFrameCalendar
                  title="Kalender Pendidikan & Ekstrakurikuler"
                  subtitle="Agenda kegiatan sekolah, jadwal ujian, hari libur, serta jadwal latihan ekstrakurikuler SMPN 1 Prambon."
                  events={mergedCalendarEvents}
                  categories={CALENDAR_CATEGORIES}
                  initialView="weekly"
                  canCreate={false}
                  loading={calendarLoading}
                  onSelectEvent={(card) => setSelectedCalendarEvent(card.raw)}
                  emptyMessage="Belum ada kegiatan yang dijadwalkan oleh sekolah pada tanggal ini."
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Detail Agenda Kalender Pendidikan */}
      {selectedCalendarEvent && (
        <div
          className="modal-overlay"
          onClick={() => setSelectedCalendarEvent(null)}
        >
          <div
            className="modal modal-sm"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-head">
              <div className="space-y-1">
                <div className="flex flex-wrap gap-1.5">
                  <Badge category="akademik">
                    {CATEGORY_LABEL_MAP[selectedCalendarEvent.category] || selectedCalendarEvent.category}
                  </Badge>
                  <Badge category="siswa">
                    {AUDIENCE_LABEL_MAP[selectedCalendarEvent.audience] || selectedCalendarEvent.audience}
                  </Badge>
                </div>
                <h3 className="m-0">{selectedCalendarEvent.title}</h3>
              </div>
              <Button
                variant="ghost"
                size="sm"
                className="shrink-0"
                onClick={() => setSelectedCalendarEvent(null)}
              >
                Tutup
              </Button>
            </div>
            <div className="modal-body space-y-2">
              <p className="list-meta">
                Tanggal:{' '}
                <strong>
                  {selectedCalendarEvent.start_date}
                  {selectedCalendarEvent.end_date &&
                  selectedCalendarEvent.end_date !== selectedCalendarEvent.start_date
                    ? ` s.d. ${selectedCalendarEvent.end_date}`
                    : ''}
                </strong>
              </p>
              <p className="list-meta">
                Waktu:{' '}
                <strong>
                  {selectedCalendarEvent.is_all_day
                    ? 'Sepanjang Hari'
                    : `${selectedCalendarEvent.start_time || '07:00'} – ${selectedCalendarEvent.end_time || 'Selesai'} WIB`}
                </strong>
              </p>
              {selectedCalendarEvent.location && (
                <p className="list-meta">
                  Lokasi: <strong>{selectedCalendarEvent.location}</strong>
                </p>
              )}
              {selectedCalendarEvent.is_ekskul_session && (
                <div className="kv-panel space-y-1.5 list-meta">
                  <p className="m-0">
                    Jenis Jadwal:{' '}
                    <strong>
                      {selectedCalendarEvent.is_cancelled
                        ? 'Diliburkan'
                        : selectedCalendarEvent.source_type === 'KHUSUS'
                          ? 'Jadwal Khusus / Tambahan'
                          : 'Rutin Mingguan'}
                    </strong>
                  </p>
                  {selectedCalendarEvent.advisor_name && (
                    <p className="m-0">Pembina: <strong>{selectedCalendarEvent.advisor_name}</strong></p>
                  )}
                  {selectedCalendarEvent.coach_name && (
                    <p className="m-0">
                      Pelatih:{' '}
                      <strong>
                        {selectedCalendarEvent.coach_name}
                        {selectedCalendarEvent.coach_type === 'MANUAL' ? ' (Pelatih Luar)' : ''}
                      </strong>
                    </p>
                  )}
                  <p className="m-0">
                    Status Keanggotaan:{' '}
                    <strong>
                      {selectedCalendarEvent.is_enrolled
                        ? selectedCalendarEvent.enrollment_status === 'APPROVED'
                          ? 'Anggota Aktif'
                          : 'Menunggu Persetujuan'
                        : 'Belum Terdaftar'}
                    </strong>
                  </p>
                </div>
              )}
              {selectedCalendarEvent.description && (
                <div className="kv-panel whitespace-pre-wrap">
                  {selectedCalendarEvent.description}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Layar Penuh Barcode QR */}
      {isBarcodeZoomOpen && barcodeUrl && (
        <div
          className="modal-overlay"
          onClick={() => setIsBarcodeZoomOpen(false)}
        >
          <div
            className="modal modal-sm text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-head">
              <div className="text-left">
                <h3 className="m-0">{displayName}</h3>
                <p className="modal-subtitle">Kelas {displayClass} · NISN {displayNisn}</p>
              </div>
            </div>
            <div className="modal-body items-center justify-center">
              <div className="kv-panel inline-block">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={barcodeUrl} alt="QR Fullscreen" className="w-56 h-56 sm:w-64 sm:h-64 object-contain" />
              </div>
            </div>
            <div className="modal-foot">
              <Button
                variant="primary"
                className="w-full"
                onClick={() => setIsBarcodeZoomOpen(false)}
              >
                Tutup Mode Scan
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function StudentPortalPage() {
  return (
    <Suspense fallback={<div className="page"><div className="card list-meta">Memuat Portal Khusus Siswa...</div></div>}>
      <StudentPortalContent />
    </Suspense>
  );
}
