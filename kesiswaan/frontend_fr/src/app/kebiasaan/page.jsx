'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CaretLeft,
  CaretRight,
  Check,
  CheckCircle,
  ClipboardText,
  Eye,
  FloppyDisk,
  Heart,
  Heartbeat,
  Info,
  MagnifyingGlass,
  Moon,
  PenNib,
  Printer,
  SignIn,
  Sparkle,
  Sun,
  UsersThree,
  Warning,
  X,
} from '@phosphor-icons/react';
import AppShell, { useKesiswaanAuth } from '@/components/AppShell';
import dynamic from 'next/dynamic';
import LoadingSkeleton from '@/components/LoadingSkeleton';
import Toast from '@/components/Toast';

const SignaturePad = dynamic(() => import('@/components/SignaturePad'), {
  ssr: false,
  loading: () => <div className="empty py-4 text-xs">Menyiapkan papan tanda tangan...</div>,
});
import { Badge, Button, PageHeader, Panel, StatCard, Tile } from '@/components/ui';
import { HABIT_DAYS, SEVEN_HABITS, kesiswaanApi } from '@/lib/kesiswaanApi';
import { buildSsoLoginUrl, isStudentRole } from '@/lib/tokenStorage';

const HABIT_ICONS = {
  bangun_pagi: Sun,
  beribadah: Heart,
  berolahraga: Heartbeat,
  makan_sehat: Sparkle,
  gemar_belajar: BookOpen,
  bermasyarakat: UsersThree,
  tidur_cepat: Moon,
};

const MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function toIsoDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getMondayIso(isoStr) {
  const base = isoStr ? new Date(`${isoStr}T00:00:00`) : new Date();
  if (Number.isNaN(base.getTime())) {
    const now = new Date();
    const offset = (now.getDay() + 6) % 7;
    now.setDate(now.getDate() - offset);
    return toIsoDate(now);
  }
  const offset = (base.getDay() + 6) % 7;
  base.setDate(base.getDate() - offset);
  return toIsoDate(base);
}

function shiftWeekIso(weekStartIso, deltaWeeks) {
  const d = new Date(`${weekStartIso}T00:00:00`);
  d.setDate(d.getDate() + deltaWeeks * 7);
  return getMondayIso(toIsoDate(d));
}

function addDaysIso(isoStr, days) {
  const d = new Date(`${isoStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return toIsoDate(new Date());
  d.setDate(d.getDate() + days);
  return toIsoDate(d);
}

function formatRangeHeading(dateFrom, dateTo, weekOfMonth) {
  if (!dateFrom && !dateTo) return '-';
  const s = new Date(`${dateFrom}T00:00:00`);
  const e = new Date(`${(dateTo || dateFrom)}T00:00:00`);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return `${dateFrom} – ${dateTo}`;
  const diffDays = Math.round((e - s) / 864e5);
  if (diffDays === 6 && s.getDay() === 1) {
    return formatWeekLabel(dateFrom, dateTo, weekOfMonth);
  }
  return `Rentang ${s.getDate()} ${SHORT_MONTHS[s.getMonth()]} ${s.getFullYear()} – ${e.getDate()} ${SHORT_MONTHS[e.getMonth()]} ${e.getFullYear()}`;
}

function formatWeekLabel(weekStartIso, weekEndIso, weekOfMonth) {
  if (!weekStartIso) return '-';
  const s = new Date(`${weekStartIso}T00:00:00`);
  const e = weekEndIso ? new Date(`${weekEndIso}T00:00:00`) : new Date(s.getTime() + 6 * 864e5);
  const wom = weekOfMonth || Math.floor((s.getDate() - 1) / 7) + 1;
  return `${MONTH_NAMES[s.getMonth()]} ${s.getFullYear()} · Minggu ke-${wom} (${s.getDate()} ${SHORT_MONTHS[s.getMonth()]} – ${e.getDate()} ${SHORT_MONTHS[e.getMonth()]} ${e.getFullYear()})`;
}

function formatDateTimeId(val) {
  if (!val) return '-';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return `${d.getDate()} ${SHORT_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

function emptyHabits() {
  const out = {};
  for (const h of SEVEN_HABITS) {
    const days = {};
    for (const day of HABIT_DAYS) days[day.key] = false;
    out[h.key] = { days, note: '' };
  }
  return out;
}

function normalizeHabits(raw) {
  const out = emptyHabits();
  if (!raw || typeof raw !== 'object') return out;
  for (const h of SEVEN_HABITS) {
    const entry = raw[h.key];
    if (!entry) continue;
    out[h.key].note = String(entry.note || '');
    for (const day of HABIT_DAYS) {
      out[h.key].days[day.key] = Boolean(entry.days?.[day.key]);
    }
  }
  return out;
}

function countHabits(habits) {
  let checked = 0;
  for (const h of SEVEN_HABITS) {
    for (const day of HABIT_DAYS) {
      if (habits?.[h.key]?.days?.[day.key]) checked++;
    }
  }
  const possible = SEVEN_HABITS.length * HABIT_DAYS.length;
  return {
    checked,
    possible,
    pct: possible > 0 ? Math.round((checked * 100) / possible) : 0,
  };
}

function statusMeta(status) {
  const s = String(status || '').toUpperCase();
  if (s === 'TERVALIDASI') return { label: 'Tervalidasi Wali Kelas', tone: 'success' };
  if (s === 'MENUNGGU_VALIDASI') return { label: 'Menunggu Validasi', tone: 'info' };
  if (s === 'BELUM_MENGISI') return { label: 'Belum Mengisi', tone: 'warning' };
  return { label: 'Draft', tone: 'primary' };
}

function evaluateAchievementTier(checked, possible = 49) {
  const safePossible = Number(possible) > 0 ? Number(possible) : 49;
  const safeChecked = Math.max(0, Number(checked) || 0);
  const score49 = Math.round((safeChecked * 49) / safePossible);
  const pct = Math.round((safeChecked * 100) / safePossible);
  if (score49 >= 42) {
    return {
      code: 'SANGAT_BAIK',
      label: 'Sangat Baik',
      subtitle: 'Pertahankan konsistensi karakter hebat setiap minggu!',
      tone: 'success',
      accent: '#12714A',
      softBg: '#E4F4EC',
      borderColor: '#A8D9BD',
      isRed: false,
      score49,
      pct,
    };
  }
  if (score49 >= 32) {
    return {
      code: 'BAIK',
      label: 'Baik',
      subtitle: 'Kebiasaan sudah berjalan baik, terus tingkatkan konsistensi.',
      tone: 'info',
      accent: '#2F5D8C',
      softBg: '#E4EFFA',
      borderColor: '#B8D2E8',
      isRed: false,
      score49,
      pct,
    };
  }
  if (score49 >= 21) {
    return {
      code: 'CUKUP',
      label: 'Cukup',
      subtitle: 'Perlu penguatan pada beberapa kebiasaan yang masih terlewat.',
      tone: 'warning',
      accent: '#8F5300',
      softBg: '#FCF3D6',
      borderColor: '#F0D78D',
      isRed: false,
      score49,
      pct,
    };
  }
  return {
    code: 'PERLU_PENDAMPINGAN',
    label: 'Perlu Pendampingan',
    subtitle: 'Diskusi dengan Orang Tua & Wali Kelas',
    tone: 'danger',
    accent: '#C4161C',
    softBg: '#FFF5F6',
    borderColor: '#E5AAB6',
    isRed: true,
    score49,
    pct,
  };
}

function getWeakHabits(journal) {
  if (!journal?.habits) return [];
  const weak = [];
  for (const h of SEVEN_HABITS) {
    const entry = journal.habits[h.key];
    let done = 0;
    for (const d of HABIT_DAYS) {
      if (entry?.days?.[d.key]) done++;
    }
    if (done < 3) weak.push(h.title);
  }
  return weak.slice(0, 4);
}

function AchievementBannerCard({ title = 'PENCAPAIAN MINGGU INI', checked = 0, possible = 49, action = null }) {
  const safePossible = Number(possible) > 0 ? Number(possible) : 49;
  const safeChecked = Math.max(0, Math.round(Number(checked) || 0));
  const tier = evaluateAchievementTier(safeChecked, safePossible);

  return (
    <div className="rounded-[12px] border border-[var(--border)] bg-white p-5 shadow-[var(--shadow-card)]">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="flex items-center gap-4 min-w-0">
          <div
            className="flex h-[74px] w-[74px] shrink-0 flex-col items-center justify-center rounded-[14px] border"
            style={{
              backgroundColor: tier.softBg,
              borderColor: tier.borderColor,
              color: tier.accent,
            }}
          >
            <span className="text-2xl font-extrabold leading-none tabular-nums">{safeChecked}</span>
            <span className="mt-1 text-xs font-semibold opacity-80 tabular-nums">/ {safePossible}</span>
          </div>
          <div className="min-w-0 space-y-0.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] truncate">
              {title}
            </div>
            <div className="text-xl sm:text-2xl font-bold leading-tight" style={{ color: tier.accent }}>
              {tier.label}
            </div>
            <p className="text-xs sm:text-sm text-[var(--text-body)] m-0">{tier.subtitle}</p>
          </div>
        </div>

        <div className="w-full lg:w-[44%] space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs sm:text-sm font-semibold">
            <span className="text-[var(--text-strong)]">Progres Centang Harian (✓)</span>
            <span className="tabular-nums" style={{ color: tier.accent }}>{tier.pct}%</span>
          </div>
          <div className="h-3 w-full overflow-hidden rounded-full bg-[var(--primary-100)]">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${Math.min(100, tier.pct)}%`,
                backgroundColor: tier.accent,
              }}
            />
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[var(--text-body)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#12714A]" />
              42–49 Sangat Baik
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#2F5D8C]" />
              32–41 Baik
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#8F5300]" />
              21–31 Cukup
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#C4161C]" />
              &lt;21 Pendampingan
            </span>
          </div>
          {action && <div className="pt-1 flex justify-end">{action}</div>}
        </div>
      </div>
    </div>
  );
}

function KebiasaanPrintSheet({ journal, academicYear, semester }) {
  if (!journal) return null;
  const habits = normalizeHabits(journal.habits);
  const stats = countHabits(habits);
  const weekLabel = formatWeekLabel(journal.week_start, journal.week_end, journal.week_of_month);

  return (
    <div className="print-sheet">
      <div style={{ borderBottom: '2px solid #5B4BA8', paddingBottom: 10, marginBottom: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <div style={{ fontSize: 10, letterSpacing: 1, textTransform: 'uppercase', color: '#5B4BA8', fontWeight: 600 }}>
            SMP Negeri 1 Prambon · Jurnal Pembiasaan Karakter
          </div>
          <div style={{ fontSize: 17, fontWeight: 700, color: '#1E1B3A', marginTop: 2 }}>
            7 Kebiasaan Anak Indonesia Hebat
          </div>
          <div style={{ fontSize: 10, color: '#5F5B78', marginTop: 2 }}>
            Tahun Pelajaran {journal.academic_year || academicYear} ({journal.semester || semester}) · {weekLabel}
          </div>
        </div>
        <div style={{ textAlign: 'right', border: '1px solid #C9C2E8', background: '#F5F3FF', borderRadius: 8, padding: '6px 12px' }}>
          <div style={{ fontSize: 9, color: '#5F5B78' }}>Konsistensi Mingguan</div>
          <div style={{ fontSize: 16, fontWeight: 700, color: '#5B4BA8' }}>{stats.pct}%</div>
          <div style={{ fontSize: 9, color: '#5F5B78' }}>{stats.checked} / {stats.possible} ceklis</div>
        </div>
      </div>

      <table style={{ marginBottom: 14, fontSize: 10.5 }}>
        <tbody>
          <tr>
            <td style={{ width: '18%', fontWeight: 600, background: '#F5F3FF' }}>Nama Lengkap</td>
            <td style={{ width: '32%' }}>{journal.student_name || '-'}</td>
            <td style={{ width: '18%', fontWeight: 600, background: '#F5F3FF' }}>Kelas / No. Absen</td>
            <td style={{ width: '32%' }}>{journal.class_name || '-'} {journal.absen_number ? `/ ${journal.absen_number}` : ''}</td>
          </tr>
          <tr>
            <td style={{ fontWeight: 600, background: '#F5F3FF' }}>NISN</td>
            <td>{journal.student_nisn || '-'}</td>
            <td style={{ fontWeight: 600, background: '#F5F3FF' }}>Status Jurnal</td>
            <td>{statusMeta(journal.status).label}</td>
          </tr>
          <tr>
            <td style={{ fontWeight: 600, background: '#F5F3FF' }}>Orang Tua / Wali</td>
            <td>{journal.parent_name || '-'}</td>
            <td style={{ fontWeight: 600, background: '#F5F3FF' }}>Wali Kelas</td>
            <td>{journal.homeroom_teacher_name || journal.teacher_signed_by_name || '-'}</td>
          </tr>
        </tbody>
      </table>

      <div style={{ fontWeight: 700, fontSize: 11.5, marginBottom: 6, color: '#1E1B3A' }}>
        A. Pemantauan Harian 7 Kebiasaan
      </div>
      <table style={{ marginBottom: 14, fontSize: 10 }}>
        <thead>
          <tr>
            <th style={{ width: 26, textAlign: 'center' }}>No</th>
            <th style={{ width: 150, textAlign: 'left' }}>Kebiasaan</th>
            {HABIT_DAYS.map((d) => (
              <th key={d.key} style={{ width: 34, textAlign: 'center' }}>{d.short}</th>
            ))}
            <th style={{ width: 42, textAlign: 'center' }}>Jml</th>
            <th style={{ textAlign: 'left' }}>Catatan Kegiatan</th>
          </tr>
        </thead>
        <tbody>
          {SEVEN_HABITS.map((h) => {
            const entry = habits[h.key] || { days: {}, note: '' };
            const rowCount = HABIT_DAYS.filter((d) => entry.days?.[d.key]).length;
            return (
              <tr key={h.key}>
                <td style={{ textAlign: 'center', fontWeight: 600 }}>{h.number}</td>
                <td style={{ fontWeight: 600 }}>{h.title}</td>
                {HABIT_DAYS.map((d) => (
                  <td key={d.key} style={{ textAlign: 'center', fontWeight: 700, color: entry.days?.[d.key] ? '#12714A' : '#9CA3AF' }}>
                    {entry.days?.[d.key] ? '✓' : '·'}
                  </td>
                ))}
                <td style={{ textAlign: 'center', fontWeight: 600 }}>{rowCount}/7</td>
                <td>{entry.note || '-'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <div className="print-avoid-break" style={{ marginBottom: 14 }}>
        <div style={{ fontWeight: 700, fontSize: 11.5, marginBottom: 6, color: '#1E1B3A' }}>
          B. Refleksi Mingguan Peserta Didik
        </div>
        <table style={{ fontSize: 10 }}>
          <tbody>
            <tr>
              <td style={{ width: '38%', fontWeight: 600, background: '#F5F3FF' }}>1. Kebiasaan paling mudah dilakukan</td>
              <td>{journal.reflection_best || '-'}</td>
            </tr>
            <tr>
              <td style={{ fontWeight: 600, background: '#F5F3FF' }}>2. Tantangan &amp; penyebabnya</td>
              <td>{journal.reflection_challenge || '-'}</td>
            </tr>
            <tr>
              <td style={{ fontWeight: 600, background: '#F5F3FF' }}>3. Rencana perbaikan minggu depan</td>
              <td>{journal.reflection_improve || '-'}</td>
            </tr>
            <tr>
              <td style={{ fontWeight: 600, background: '#F5F3FF' }}>4. Satu hal baik yang paling disyukuri</td>
              <td>{journal.reflection_feeling || '-'}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="print-avoid-break" style={{ marginBottom: 18 }}>
        <div style={{ fontWeight: 700, fontSize: 11.5, marginBottom: 6, color: '#1E1B3A' }}>
          C. Catatan &amp; Tanda Tangan Validasi
        </div>
        <table style={{ fontSize: 10 }}>
          <tbody>
            <tr>
              <td style={{ width: '50%', verticalAlign: 'top' }}>
                <div style={{ fontWeight: 600, marginBottom: 4 }}>Catatan Orang Tua / Wali Murid:</div>
                <div style={{ minHeight: 34, color: '#374151' }}>{journal.parent_note || '-'}</div>
              </td>
              <td style={{ width: '50%', verticalAlign: 'top' }}>
                <div style={{ fontWeight: 600, marginBottom: 4 }}>Catatan Pembinaan Wali Kelas:</div>
                <div style={{ minHeight: 34, color: '#374151' }}>{journal.teacher_note || '-'}</div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="print-avoid-break" style={{ display: 'flex', justifyContent: 'space-between', gap: 36, marginTop: 18, padding: '0 24px' }}>
        <div style={{ flex: 1, textAlign: 'center' }}>
          <div style={{ fontSize: 10.5 }}>Mengetahui,</div>
          <div style={{ fontSize: 10.5, fontWeight: 600 }}>Orang Tua / Wali Murid</div>
          <div style={{ height: 76, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '6px 0' }}>
            {journal.parent_signature_data ? (
              <img src={journal.parent_signature_data} alt="TTD Orang Tua / Wali Murid" style={{ maxHeight: 70, maxWidth: 180, objectFit: 'contain' }} />
            ) : null}
          </div>
          <div style={{ borderTop: '1px solid #111827', paddingTop: 4, fontWeight: 600, fontSize: 10.5 }}>
            {journal.parent_name || '(......................................)'}
          </div>
          {journal.parent_signed_at && (
            <div style={{ fontSize: 9, color: '#5F5B78', marginTop: 2 }}>
              Ditandatangani: {formatDateTimeId(journal.parent_signed_at)}
            </div>
          )}
        </div>

        <div style={{ flex: 1, textAlign: 'center' }}>
          <div style={{ fontSize: 10.5 }}>Prambon, {formatDateTimeId(journal.teacher_signed_at || new Date())}</div>
          <div style={{ fontSize: 10.5, fontWeight: 600 }}>Wali Kelas</div>
          <div style={{ height: 76, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '6px 0' }}>
            {journal.teacher_signature_data ? (
              <img src={journal.teacher_signature_data} alt="TTD Wali Kelas" style={{ maxHeight: 70, maxWidth: 180, objectFit: 'contain' }} />
            ) : null}
          </div>
          <div style={{ borderTop: '1px solid #111827', paddingTop: 4, fontWeight: 600, fontSize: 10.5 }}>
            {journal.homeroom_teacher_name || journal.teacher_signed_by_name || '(......................................)'}
          </div>
          {journal.teacher_signed_at && (
            <div style={{ fontSize: 9, color: '#5F5B78', marginTop: 2 }}>
              Divalidasi: {formatDateTimeId(journal.teacher_signed_at)}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function StudentHabitView({ user, period }) {
  const [weekStart, setWeekStart] = useState(() => getMondayIso());
  const [activeSection, setActiveSection] = useState('harian');
  const [loadingJournal, setLoadingJournal] = useState(true);
  const [saveState, setSaveState] = useState('idle'); // idle | dirty | saving | saved | error
  const [banner, setBanner] = useState(null);
  const [clearParentSig, setClearParentSig] = useState(false);

  const [journal, setJournal] = useState(() => ({
    academic_year: period.academicYear,
    semester: period.semester,
    week_start: getMondayIso(),
    week_end: '',
    week_of_month: 1,
    student_name: user?.name || user?.full_name || '',
    student_nisn: user?.nisn || '',
    class_name: user?.class_name || '',
    absen_number: '',
    homeroom_teacher_name: '',
    parent_name: '',
    habits: emptyHabits(),
    reflection_best: '',
    reflection_challenge: '',
    reflection_improve: '',
    reflection_feeling: '',
    parent_note: '',
    parent_signature_data: '',
    parent_signed_at: null,
    is_parent_signed: false,
    teacher_note: '',
    teacher_signature_data: '',
    teacher_signed_by_name: '',
    teacher_signed_at: null,
    is_teacher_signed: false,
    status: 'DRAFT',
  }));

  const hydratedRef = useRef(false);
  const autosaveTimerRef = useRef(null);
  const dailyRef = useRef(null);
  const reflectionRef = useRef(null);
  const validationRef = useRef(null);
  const guideRef = useRef(null);

  const loadJournal = useCallback(async (ws) => {
    setLoadingJournal(true);
    hydratedRef.current = false;
    try {
      const res = await kesiswaanApi.getMyHabitJournal(ws);
      if (res?.success && res.data) {
        const d = res.data;
        setJournal({
          ...d,
          academic_year: d.academic_year || period.academicYear,
          semester: d.semester || period.semester,
          student_name: d.student_name || user?.name || user?.full_name || '',
          student_nisn: d.student_nisn || user?.nisn || '',
          class_name: d.class_name || user?.class_name || '',
          habits: normalizeHabits(d.habits),
        });
        setClearParentSig(false);
        setSaveState('saved');
      }
    } finally {
      setLoadingJournal(false);
      setTimeout(() => {
        hydratedRef.current = true;
      }, 150);
    }
  }, [period.academicYear, period.semester, user]);

  useEffect(() => {
    loadJournal(weekStart);
  }, [weekStart, loadJournal]);

  const persistJournal = useCallback(async (current, shouldClearSig = false, showToast = false) => {
    setSaveState('saving');
    try {
      const res = await kesiswaanApi.saveMyHabitJournal({
        academic_year: current.academic_year || period.academicYear,
        semester: current.semester || period.semester,
        week_start: current.week_start || weekStart,
        student_name: current.student_name || '',
        student_nisn: current.student_nisn || '',
        class_name: current.class_name || '',
        absen_number: current.absen_number || '',
        homeroom_teacher_name: current.homeroom_teacher_name || '',
        parent_name: current.parent_name || '',
        habits: current.habits,
        reflection_best: current.reflection_best || '',
        reflection_challenge: current.reflection_challenge || '',
        reflection_improve: current.reflection_improve || '',
        reflection_feeling: current.reflection_feeling || '',
        parent_note: current.parent_note || '',
        parent_signature_data: shouldClearSig ? '' : current.parent_signature_data || '',
        clear_parent_signature: shouldClearSig,
      });
      if (res?.success && res.data) {
        setJournal((prev) => ({
          ...prev,
          ...res.data,
          habits: normalizeHabits(res.data.habits),
        }));
        setClearParentSig(false);
        setSaveState('saved');
        if (showToast) {
          setBanner({ type: 'success', message: 'Jurnal 7 Kebiasaan berhasil disimpan.' });
        }
      } else {
        setSaveState('error');
        if (showToast) {
          setBanner({ type: 'error', message: res?.error?.message || 'Gagal menyimpan jurnal.' });
        }
      }
    } catch {
      setSaveState('error');
      if (showToast) {
        setBanner({ type: 'error', message: 'Gagal menghubungi server untuk menyimpan jurnal.' });
      }
    }
  }, [period.academicYear, period.semester, weekStart]);

  const updateField = (patch) => {
    setJournal((prev) => {
      const next = { ...prev, ...patch };
      if (hydratedRef.current) {
        setSaveState('dirty');
      }
      return next;
    });
  };

  useEffect(() => {
    if (!hydratedRef.current || saveState !== 'dirty') return undefined;
    if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
    autosaveTimerRef.current = setTimeout(() => {
      persistJournal(journal, clearParentSig, false);
    }, 1200);
    return () => {
      if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
    };
  }, [journal, clearParentSig, saveState, persistJournal]);

  const toggleDay = (habitKey, dayKey) => {
    setJournal((prev) => {
      const habits = normalizeHabits(prev.habits);
      habits[habitKey] = {
        ...habits[habitKey],
        days: {
          ...habits[habitKey].days,
          [dayKey]: !habits[habitKey].days[dayKey],
        },
      };
      return { ...prev, habits };
    });
    if (hydratedRef.current) setSaveState('dirty');
  };

  const updateHabitNote = (habitKey, note) => {
    setJournal((prev) => {
      const habits = normalizeHabits(prev.habits);
      habits[habitKey] = { ...habits[habitKey], note };
      return { ...prev, habits };
    });
    if (hydratedRef.current) setSaveState('dirty');
  };

  const stats = useMemo(() => countHabits(journal.habits), [journal.habits]);
  const sMeta = statusMeta(journal.status);

  const jumpTo = (sec, ref) => {
    setActiveSection(sec);
    ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <>
      <div className="page no-print">
        <Toast banner={banner} onClose={() => setBanner(null)} />

        <PageHeader
          badge="Jurnal Pembiasaan Karakter"
          category="kebiasaan"
          metaBadges={[
            { label: `T.A ${journal.academic_year || period.academicYear} (${journal.semester || period.semester})`, tone: 'info' },
            { label: journal.class_name ? `Kelas ${journal.class_name}` : 'Peserta Didik', tone: 'primary' },
            { label: sMeta.label, tone: sMeta.tone },
          ]}
          title="7 Kebiasaan Anak Indonesia Hebat"
          keyword="7 Kebiasaan"
          subtitle="Kebiasaan kecil yang dilakukan dengan konsisten setiap hari akan membentuk karakter hebat di masa depan."
          actions={
            <div className="actions">
              <Button
                variant="secondary"
                onClick={() => window.print()}
                startIcon={<Printer size={16} weight="duotone" />}
              >
                Cetak PDF
              </Button>
              <Button
                variant="primary"
                loading={saveState === 'saving'}
                onClick={() => persistJournal(journal, clearParentSig, true)}
                startIcon={<FloppyDisk size={16} weight="duotone" />}
              >
                {saveState === 'saving' ? 'Menyimpan...' : 'Simpan Jurnal'}
              </Button>
            </div>
          }
        />

        {/* Week Navigation + Quick Jump Tabs */}
        <Panel>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setWeekStart((ws) => shiftWeekIso(ws, -1))}
                startIcon={<CaretLeft size={14} weight="bold" />}
              >
                Minggu Lalu
              </Button>
              <span className="rounded-[10px] border border-[var(--border)] bg-[var(--primary-50)] px-3 py-2 text-sm font-semibold text-[var(--primary-900)]">
                {formatWeekLabel(journal.week_start || weekStart, journal.week_end, journal.week_of_month)}
              </span>
              <input
                type="date"
                className="input h-9 w-auto text-sm"
                value={journal.week_start || weekStart}
                onChange={(e) => {
                  if (e.target.value) setWeekStart(getMondayIso(e.target.value));
                }}
                aria-label="Lompat ke minggu dari tanggal"
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setWeekStart((ws) => shiftWeekIso(ws, 1))}
                endIcon={<CaretRight size={14} weight="bold" />}
              >
                Minggu Depan
              </Button>
            </div>

            <div className="tabs">
              {[
                { key: 'harian', label: 'Pemantauan Harian', ref: dailyRef },
                { key: 'refleksi', label: 'Refleksi Mingguan', ref: reflectionRef },
                { key: 'validasi', label: 'Validasi & TTD', ref: validationRef },
                { key: 'petunjuk', label: 'Petunjuk', ref: guideRef },
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => jumpTo(t.key, t.ref)}
                  className={`tab ${activeSection === t.key ? 'is-active' : ''}`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        </Panel>

        {/* Identitas Peserta Didik */}
        <Panel
          title="Identitas Peserta Didik"
          icon={<ClipboardText size={20} weight="duotone" />}
          badges={
            <Badge
              tone={
                saveState === 'error'
                  ? 'danger'
                  : saveState === 'saving' || saveState === 'dirty'
                    ? 'warning'
                    : 'success'
              }
            >
              {saveState === 'saving'
                ? 'Menyimpan...'
                : saveState === 'dirty'
                  ? 'Belum Disimpan'
                  : saveState === 'error'
                    ? 'Gagal Menyimpan'
                    : 'Tersimpan Otomatis'}
            </Badge>
          }
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="field">
              <label className="label" htmlFor="kb-nama">Nama Lengkap</label>
              <input
                id="kb-nama"
                className="input bg-[var(--bg-page)] text-[var(--text-body)] cursor-not-allowed"
                value={journal.student_name || '-'}
                readOnly
                disabled
              />
              <span className="hint">Otomatis dari data Admin (tidak dapat diubah).</span>
            </div>
            <div className="field">
              <label className="label" htmlFor="kb-kelas">Kelas</label>
              <input
                id="kb-kelas"
                className="input bg-[var(--bg-page)] text-[var(--text-body)] cursor-not-allowed"
                value={journal.class_name || '-'}
                readOnly
                disabled
              />
              <span className="hint">Otomatis dari data Admin (tidak dapat diubah).</span>
            </div>
            <div className="field">
              <label className="label" htmlFor="kb-absen">No. Absen</label>
              <input
                id="kb-absen"
                className="input"
                placeholder="Contoh: 12"
                value={journal.absen_number || ''}
                onChange={(e) => updateField({ absen_number: e.target.value })}
              />
            </div>
            <div className="field">
              <label className="label" htmlFor="kb-nisn">NISN</label>
              <input
                id="kb-nisn"
                className="input bg-[var(--bg-page)] text-[var(--text-body)] cursor-not-allowed"
                value={journal.student_nisn || '-'}
                readOnly
                disabled
              />
              <span className="hint">Otomatis dari data Admin (tidak dapat diubah).</span>
            </div>
            <div className="field">
              <label className="label" htmlFor="kb-walas">Nama Wali Kelas</label>
              <input
                id="kb-walas"
                className="input bg-[var(--bg-page)] text-[var(--text-body)] cursor-not-allowed"
                value={journal.homeroom_teacher_name || 'Belum ditetapkan oleh Admin'}
                readOnly
                disabled
              />
              <span className="hint">Otomatis dari penetapan Wali Kelas oleh Admin.</span>
            </div>
            <div className="field">
              <label className="label" htmlFor="kb-ortu">Nama Orang Tua / Wali</label>
              <input
                id="kb-ortu"
                className="input"
                placeholder="Contoh: Bapak / Ibu ..."
                value={journal.parent_name || ''}
                onChange={(e) => updateField({ parent_name: e.target.value })}
              />
            </div>
          </div>
        </Panel>

        <div className="stats-grid">
          <StatCard
            label="Progres ceklis mingguan"
            value={stats.checked}
            hint={`dari ${stats.possible} ceklis`}
            tone="primary"
            loading={loadingJournal}
            icon={<CheckCircle size={24} weight="duotone" />}
          />
          <StatCard
            label="Konsistensi minggu ini"
            value={stats.pct}
            hint="persen (%)"
            tone={stats.pct >= 80 ? 'success' : stats.pct >= 50 ? 'info' : 'warning'}
            loading={loadingJournal}
            icon={<Sparkle size={24} weight="duotone" />}
          />
          <StatCard
            label="Status tanda tangan"
            value={(journal.is_parent_signed ? 1 : 0) + (journal.is_teacher_signed ? 1 : 0)}
            hint={`dari 2 TTD · ${sMeta.label}`}
            tone={sMeta.tone}
            loading={loadingJournal}
            icon={<PenNib size={24} weight="duotone" />}
          />
        </div>

        <AchievementBannerCard
          title="PENCAPAIAN MINGGU INI"
          checked={stats.checked}
          possible={stats.possible}
        />

        {/* Pemantauan Harian */}
        <div ref={dailyRef}>
          <Panel
            title="Pemantauan Harian 7 Kebiasaan"
            icon={<Sparkle size={20} weight="duotone" />}
            badges={<Badge tone="primary">{stats.checked} / {stats.possible} tercentang</Badge>}
          >
            <div className="overflow-x-auto rounded-[12px] border border-[var(--border)]">
              <table className="table">
                <thead>
                  <tr>
                    <th className="min-w-[220px]">Kebiasaan</th>
                    {HABIT_DAYS.map((day) => (
                      <th key={day.key} className="text-center w-14">{day.short}</th>
                    ))}
                    <th className="text-center w-16">Total</th>
                    <th className="min-w-[210px]">Catatan Kegiatan</th>
                  </tr>
                </thead>
                <tbody>
                  {SEVEN_HABITS.map((habit) => {
                    const IconComp = HABIT_ICONS[habit.key] || Sparkle;
                    const entry = journal.habits?.[habit.key] || { days: {}, note: '' };
                    const doneCount = HABIT_DAYS.filter((d) => entry.days?.[d.key]).length;
                    return (
                      <tr key={habit.key}>
                        <td>
                          <div className="flex items-start gap-2.5">
                            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--primary-100)] text-[var(--primary-700)]">
                              <IconComp size={18} weight="duotone" />
                            </span>
                            <div className="min-w-0">
                              <div className="list-title">{habit.number}. {habit.title}</div>
                              <div className="list-meta text-xs">{habit.subtitle}</div>
                            </div>
                          </div>
                        </td>
                        {HABIT_DAYS.map((day) => {
                          const checked = Boolean(entry.days?.[day.key]);
                          return (
                            <td key={day.key} className="text-center">
                              <button
                                type="button"
                                onClick={() => toggleDay(habit.key, day.key)}
                                aria-label={`${habit.title} - ${day.label}: ${checked ? 'Sudah dilakukan' : 'Belum dilakukan'}`}
                                aria-pressed={checked}
                                className={`inline-flex h-9 w-9 items-center justify-center rounded-[10px] border transition ${
                                  checked
                                    ? 'border-[#5B4BA8] bg-[#5B4BA8] text-white shadow-sm'
                                    : 'border-[var(--border)] bg-white text-transparent hover:border-[#9F96DC] hover:bg-[#F5F3FF]'
                                }`}
                              >
                                <Check size={16} weight="bold" />
                              </button>
                            </td>
                          );
                        })}
                        <td className="text-center">
                          <Badge tone={doneCount === 7 ? 'success' : doneCount >= 4 ? 'info' : 'warning'}>
                            {doneCount}/7
                          </Badge>
                        </td>
                        <td>
                          <input
                            type="text"
                            className="input"
                            placeholder={habit.placeholderNote}
                            value={entry.note || ''}
                            onChange={(e) => updateHabitNote(habit.key, e.target.value)}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>

        {/* Refleksi Mingguan & Karakter */}
        <div ref={reflectionRef}>
          <Panel
            title="Refleksi Mingguan & Karakter"
            subtitle="Diisi setiap hari Minggu malam untuk mengevaluasi perkembangan dirimu."
            icon={<BookOpen size={20} weight="duotone" />}
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-[12px] border border-[var(--border)] bg-[var(--bg-page)] p-4 field">
                <label className="label text-[var(--text-strong)]" htmlFor="kb-ref-best">
                  1. Kebiasaan mana yang paling mudah saya lakukan minggu ini?
                </label>
                <textarea
                  id="kb-ref-best"
                  rows={3}
                  className="textarea bg-white"
                  placeholder="Tuliskan kebiasaan dan alasannya..."
                  value={journal.reflection_best || ''}
                  onChange={(e) => updateField({ reflection_best: e.target.value })}
                />
              </div>
              <div className="rounded-[12px] border border-[var(--border)] bg-[var(--bg-page)] p-4 field">
                <label className="label text-[var(--text-strong)]" htmlFor="kb-ref-challenge">
                  2. Kebiasaan mana yang masih menjadi tantangan dan apa penyebabnya?
                </label>
                <textarea
                  id="kb-ref-challenge"
                  rows={3}
                  className="textarea bg-white"
                  placeholder="Ceritakan tantangan yang kamu hadapi..."
                  value={journal.reflection_challenge || ''}
                  onChange={(e) => updateField({ reflection_challenge: e.target.value })}
                />
              </div>
              <div className="rounded-[12px] border border-[var(--border)] bg-[var(--bg-page)] p-4 field">
                <label className="label text-[var(--text-strong)]" htmlFor="kb-ref-imp">
                  3. Apa rencana perbaikan saya untuk minggu depan agar lebih baik?
                </label>
                <textarea
                  id="kb-ref-imp"
                  rows={3}
                  className="textarea bg-white"
                  placeholder="Contoh: Menyetel alarm lebih awal, mengurangi main HP malam..."
                  value={journal.reflection_improve || ''}
                  onChange={(e) => updateField({ reflection_improve: e.target.value })}
                />
              </div>
              <div className="rounded-[12px] border border-[var(--border)] bg-[var(--bg-page)] p-4 field">
                <label className="label text-[var(--text-strong)]" htmlFor="kb-ref-feel">
                  4. Satu hal baik yang paling saya syukuri minggu ini:
                </label>
                <textarea
                  id="kb-ref-feel"
                  rows={3}
                  className="textarea bg-white"
                  placeholder="Tuliskan satu hal yang membuatmu bersyukur..."
                  value={journal.reflection_feeling || ''}
                  onChange={(e) => updateField({ reflection_feeling: e.target.value })}
                />
              </div>
            </div>
          </Panel>
        </div>

        {/* Validasi & TTD Wali Murid + Wali Kelas */}
        <div ref={validationRef}>
          <Panel
            title="Validasi & Tanda Tangan (TTD)"
            icon={<PenNib size={20} weight="duotone" />}
            badges={<Badge tone={sMeta.tone}>{sMeta.label}</Badge>}
          >
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Tile tone="info" className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="list-title">Orang Tua / Wali Murid</div>
                    <div className="list-meta">Berikan catatan dan tanda tangan validasi mingguan.</div>
                  </div>
                  <Badge tone={journal.is_parent_signed ? 'success' : 'warning'}>
                    {journal.is_parent_signed ? 'Sudah TTD' : 'Belum TTD'}
                  </Badge>
                </div>

                <div className="field">
                  <label className="label" htmlFor="kb-parent-note">Catatan Orang Tua / Wali Murid</label>
                  <textarea
                    id="kb-parent-note"
                    className="textarea"
                    placeholder="Contoh: Ananda sudah mulai disiplin bangun pagi dan membantu pekerjaan rumah..."
                    value={journal.parent_note || ''}
                    onChange={(e) => updateField({ parent_note: e.target.value })}
                  />
                </div>

                <div className="field">
                  <span className="label">Tanda Tangan Digital Wali Murid</span>
                  <SignaturePad
                    value={clearParentSig ? '' : journal.parent_signature_data || ''}
                    onChange={(sig) => {
                      if (!sig) {
                        setClearParentSig(true);
                        updateField({ parent_signature_data: '', is_parent_signed: false });
                      } else {
                        setClearParentSig(false);
                        updateField({ parent_signature_data: sig, is_parent_signed: true });
                      }
                    }}
                    label="Tanda Tangan Orang Tua / Wali Murid"
                  />
                  {journal.parent_signed_at && !clearParentSig && (
                    <span className="hint">Terakhir ditandatangani: {formatDateTimeId(journal.parent_signed_at)}</span>
                  )}
                </div>
              </Tile>

              <Tile tone={journal.is_teacher_signed ? 'success' : 'primary'} className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="list-title">Wali Kelas</div>
                    <div className="list-meta">Validasi &amp; catatan pembinaan dari Wali Kelas.</div>
                  </div>
                  <Badge tone={journal.is_teacher_signed ? 'success' : 'warning'}>
                    {journal.is_teacher_signed ? 'Tervalidasi' : 'Menunggu'}
                  </Badge>
                </div>

                <div className="field">
                  <span className="label">Nama Wali Kelas</span>
                  <div className="rounded-[10px] border border-[var(--border)] bg-white px-3 py-2 text-sm text-[var(--text-strong)]">
                    {journal.teacher_signed_by_name || journal.homeroom_teacher_name || 'Akan terisi otomatis oleh Wali Kelas'}
                  </div>
                </div>

                <div className="field">
                  <span className="label">Catatan Pembinaan Wali Kelas</span>
                  <div className="min-h-[84px] rounded-[10px] border border-[var(--border)] bg-white px-3 py-2 text-sm text-[var(--text-body)] whitespace-pre-wrap">
                    {journal.teacher_note || 'Belum ada catatan pembinaan dari Wali Kelas untuk minggu ini.'}
                  </div>
                </div>

                <div className="field">
                  <span className="label">Tanda Tangan Wali Kelas</span>
                  <SignaturePad
                    value={journal.teacher_signature_data || ''}
                    disabled={true}
                    label="Tanda Tangan Wali Kelas"
                  />
                  {journal.teacher_signed_at && (
                    <span className="hint">Divalidasi tanggal: {formatDateTimeId(journal.teacher_signed_at)}</span>
                  )}
                </div>
              </Tile>
            </div>
          </Panel>
        </div>

        {/* Petunjuk Pengisian */}
        <div ref={guideRef}>
          <Panel title="Petunjuk Pengisian" icon={<Info size={20} weight="duotone" />}>
            <ol className="list-decimal pl-5 space-y-2 text-sm text-[var(--text-body)]">
              <li>Pastikan identitas peserta didik dan rentang minggu yang dipilih sudah sesuai.</li>
              <li>Setiap hari (Senin–Minggu), klik kotak ceklis pada 7 kebiasaan yang telah dilakukan secara jujur dan tambahkan catatan singkat/jam bila perlu.</li>
              <li>Lengkapi bagian <strong>Refleksi Mingguan</strong> setiap akhir pekan untuk mengevaluasi perkembangan diri.</li>
              <li>Minta <strong>Orang Tua / Wali Murid</strong> menuliskan catatan dan menandatangani di kolom TTD Wali Murid. Setelah itu Wali Kelas akan memonitor, memberi catatan pembinaan, dan memvalidasi dengan TTD Wali Kelas.</li>
              <li>Gunakan tombol <strong>Cetak / Simpan PDF</strong> kapan saja untuk mengunduh lembar A4 resmi lengkap dengan kedua tanda tangan.</li>
            </ol>
          </Panel>
        </div>
      </div>

      <KebiasaanPrintSheet
        journal={journal}
        academicYear={period.academicYear}
        semester={period.semester}
      />
    </>
  );
}

function StaffMonitoringView({ user, role, period }) {
  const initialMon = getMondayIso();
  const [dateFrom, setDateFrom] = useState(initialMon);
  const [dateTo, setDateTo] = useState(() => addDaysIso(initialMon, 6));
  const [className, setClassName] = useState('');
  const [walasClasses, setWalasClasses] = useState([]);
  const [checkingAccess, setCheckingAccess] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [query, setQuery] = useState('');
  const [selectedStudentFilter, setSelectedStudentFilter] = useState('');
  const [loadingMon, setLoadingMon] = useState(false);
  const [banner, setBanner] = useState(null);
  const [monitoring, setMonitoring] = useState({
    week_start: getMondayIso(),
    week_end: '',
    week_of_month: 1,
    summary: {
      total_students: 0,
      filled_count: 0,
      not_filled_count: 0,
      parent_signed_count: 0,
      teacher_validated_count: 0,
      avg_completion_pct: 0,
    },
    rows: [],
  });

  const [selectedRow, setSelectedRow] = useState(null);
  const [valForm, setValForm] = useState({
    homeroom_teacher_name: user?.name || user?.full_name || '',
    teacher_note: '',
    teacher_signature_data: '',
    clear_teacher_signature: false,
  });
  const [savingVal, setSavingVal] = useState(false);
  const [savedTeacherSig, setSavedTeacherSig] = useState('');
  const [printJournal, setPrintJournal] = useState(null);

  const presetKey = user?.id ? `spenspra_walas_sig_${user.id}` : 'spenspra_walas_sig_default';

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const saved = localStorage.getItem(presetKey);
    if (saved) setSavedTeacherSig(saved);
  }, [presetKey]);

  useEffect(() => {
    let active = true;
    setCheckingAccess(true);
    kesiswaanApi
      .getMyPositions()
      .catch(() => null)
      .then((posRes) => {
        if (!active) return;
        const positions = Array.isArray(posRes?.data) ? posRes.data : [];
        const scopes = [
          ...new Set(
            positions
              .filter((p) => String(p?.position_code || '').toUpperCase() === 'WALI_KELAS')
              .map((p) => String(p?.scope_label || p?.scope || '').trim())
              .filter(Boolean)
          ),
        ];
        if (scopes.length === 0 && String(role || '').toUpperCase() === 'WALI_KELAS' && user?.class_name) {
          scopes.push(String(user.class_name).trim());
        }
        setWalasClasses(scopes);
        setClassName(scopes[0] || '');
      })
      .finally(() => {
        if (active) setCheckingAccess(false);
      });
    return () => {
      active = false;
    };
  }, [role, user]);

  const walasScope = walasClasses[0] || '';

  const loadMonitoring = useCallback(async () => {
    if (!className || walasClasses.length === 0) return;
    setLoadingMon(true);
    try {
      const res = await kesiswaanApi.getHabitMonitoring({
        academicYear: period.academicYear,
        semester: period.semester,
        className,
        weekStart: dateFrom,
        dateFrom,
        dateTo,
        status: statusFilter,
        query,
      });
      if (res?.success && res.data) {
        setMonitoring(res.data);
      } else if (res?.error?.message) {
        setBanner({ type: 'error', message: res.error.message });
      }
    } finally {
      setLoadingMon(false);
    }
  }, [period.academicYear, period.semester, className, walasClasses.length, dateFrom, dateTo, statusFilter, query]);

  useEffect(() => {
    loadMonitoring();
  }, [loadMonitoring]);

  const openDetailModal = (row) => {
    setSelectedRow(row);
    const j = row.journal;
    setValForm({
      homeroom_teacher_name: j?.homeroom_teacher_name || j?.teacher_signed_by_name || user?.name || user?.full_name || '',
      teacher_note: j?.teacher_note || '',
      teacher_signature_data: j?.teacher_signature_data || savedTeacherSig || '',
      clear_teacher_signature: false,
    });
  };

  const handleSavePreset = (sigData) => {
    if (typeof window !== 'undefined' && sigData) {
      localStorage.setItem(presetKey, sigData);
      setSavedTeacherSig(sigData);
      setBanner({ type: 'success', message: 'Tanda tangan Wali Kelas tersimpan di perangkat ini untuk dipakai ulang.' });
    }
  };

  const handleValidateSubmit = async (e) => {
    e.preventDefault();
    if (!selectedRow?.journal?.id) return;
    setSavingVal(true);
    setBanner(null);
    try {
      const res = await kesiswaanApi.validateHabitJournal(selectedRow.journal.id, {
        homeroom_teacher_name: valForm.homeroom_teacher_name,
        teacher_note: valForm.teacher_note,
        teacher_signature_data: valForm.clear_teacher_signature ? '' : valForm.teacher_signature_data,
        clear_teacher_signature: valForm.clear_teacher_signature,
        validated: true,
      });
      if (res?.success && res.data) {
        setBanner({ type: 'success', message: `Jurnal ${selectedRow.student_name} berhasil divalidasi.` });
        setSelectedRow((prev) => (prev ? { ...prev, status: res.data.status, is_teacher_signed: res.data.is_teacher_signed, journal: res.data } : prev));
        await loadMonitoring();
      } else {
        setBanner({ type: 'error', message: res?.error?.message || 'Gagal menyimpan validasi wali kelas.' });
      }
    } finally {
      setSavingVal(false);
    }
  };

  const handlePrintStudent = (journal) => {
    setPrintJournal(journal);
    setTimeout(() => {
      window.print();
    }, 100);
  };

  const sum = monitoring.summary || {};

  const dashboardStats = useMemo(() => {
    const rows = Array.isArray(monitoring.rows) ? monitoring.rows : [];
    const tierCounts = { SANGAT_BAIK: 0, BAIK: 0, CUKUP: 0, PERLU_PENDAMPINGAN: 0 };
    let totalCheckedSum = 0;
    let totalPossibleSum = 0;
    for (const r of rows) {
      const p = Number(r.total_possible) > 0 ? Number(r.total_possible) : 49;
      const c = Math.max(0, Number(r.total_checked) || 0);
      totalCheckedSum += c;
      totalPossibleSum += p;
      const tier = evaluateAchievementTier(c, p);
      tierCounts[tier.code] = (tierCounts[tier.code] || 0) + 1;
    }
    const avgChecked49 =
      totalPossibleSum > 0 ? Math.round((totalCheckedSum * 49) / totalPossibleSum) : 0;
    const selectedRowObj = selectedStudentFilter
      ? rows.find(
          (r) =>
            (r.student_sso_id && r.student_sso_id === selectedStudentFilter) ||
            (r.student_nisn && r.student_nisn === selectedStudentFilter)
        ) || null
      : null;
    const targetRows = selectedRowObj ? [selectedRowObj] : rows;
    const redAttentionRows = targetRows.filter((r) => {
      const p = Number(r.total_possible) > 0 ? Number(r.total_possible) : 49;
      const c = Math.max(0, Number(r.total_checked) || 0);
      return evaluateAchievementTier(c, p).isRed;
    });
    return { rows, tierCounts, avgChecked49, selectedRowObj, redAttentionRows };
  }, [monitoring.rows, selectedStudentFilter]);

  if (checkingAccess) {
    return <LoadingSkeleton label="Memeriksa akses Wali Kelas..." />;
  }

  if (walasClasses.length === 0) {
    return (
      <div className="page no-print">
        <PageHeader
          badge="Jurnal KAIH"
          category="kebiasaan"
          title="Monitoring Jurnal 7 Kebiasaan (KAIH)"
          keyword="7 Kebiasaan"
          subtitle="Akses monitoring Jurnal 7 Kebiasaan Anak Indonesia Hebat dikhususkan bagi Wali Kelas sesuai kelas perwaliannya."
        />
        <Panel title="Akses Khusus Wali Kelas" icon={<Warning size={20} weight="duotone" />}>
          <Tile tone="warning" className="space-y-2">
            <p className="list-title m-0">Akun ini belum ditetapkan sebagai Wali Kelas.</p>
            <p className="list-meta m-0">
              Menu monitoring Jurnal 7 Kebiasaan (KAIH) hanya muncul dan dapat diakses oleh guru atau admin yang memiliki jabatan aktif sebagai <strong>Wali Kelas</strong>, dan datanya hanya menampilkan siswa di kelas perwaliannya.
            </p>
          </Tile>
        </Panel>
      </div>
    );
  }

  return (
    <>
      <div className="page no-print">
        <Toast banner={banner} onClose={() => setBanner(null)} />

        <PageHeader
          badge="Monitoring 7 Kebiasaan"
          category="kebiasaan"
          metaBadges={[
            { label: `T.A ${period.academicYear} (${period.semester})`, tone: 'info' },
            ...(walasScope ? [{ label: `Wali Kelas ${walasScope}`, tone: 'success' }] : []),
          ]}
          title="Monitoring Jurnal 7 Kebiasaan Siswa"
          keyword="7 Kebiasaan"
          subtitle="Pantau pengisian pembiasaan mingguan setiap siswa, baca refleksi & tanda tangan orang tua, lalu beri catatan dan TTD validasi Wali Kelas."
        />

        <div className="stats-grid">
          <StatCard
            label="Total siswa"
            value={Number(sum.total_students || 0)}
            hint={className || 'Semua kelas'}
            tone="primary"
            loading={loadingMon}
            icon={<UsersThree size={24} weight="duotone" />}
          />
          <StatCard
            label="Sudah mengisi"
            value={Number(sum.filled_count || 0)}
            hint={`dari ${Number(sum.total_students || 0)} siswa · Rata-rata ${Number(sum.avg_completion_pct || 0)}%`}
            tone="info"
            loading={loadingMon}
            icon={<ClipboardText size={24} weight="duotone" />}
          />
          <StatCard
            label="Sudah TTD Wali Murid"
            value={Number(sum.parent_signed_count || 0)}
            hint="siswa"
            tone="warning"
            loading={loadingMon}
            icon={<PenNib size={24} weight="duotone" />}
          />
          <StatCard
            label="Tervalidasi Wali Kelas"
            value={Number(sum.teacher_validated_count || 0)}
            hint="siswa"
            tone="success"
            loading={loadingMon}
            icon={<CheckCircle size={24} weight="duotone" />}
          />
        </div>

        {/* DASHBOARD 1: PENCAPAIAN MINGGUAN & FILTER NAMA SISWA */}
        <Panel
          title="Dashboard Pencapaian Mingguan Siswa"
          icon={<Sparkle size={20} weight="duotone" />}
          action={
            <select
              className="select w-full sm:w-auto min-w-[230px]"
              value={selectedStudentFilter}
              onChange={(e) => setSelectedStudentFilter(e.target.value)}
              aria-label="Filter nama siswa untuk pencapaian"
            >
              <option value="">Semua Siswa (Rata-rata Kelas)</option>
              {dashboardStats.rows.map((r) => {
                const key = r.student_sso_id || r.student_nisn;
                return (
                  <option key={key} value={key}>
                    {r.student_name}
                  </option>
                );
              })}
            </select>
          }
        >
          {dashboardStats.selectedRowObj ? (
            <AchievementBannerCard
              title={`PENCAPAIAN MINGGU INI — ${dashboardStats.selectedRowObj.student_name}`}
              checked={dashboardStats.selectedRowObj.total_checked || 0}
              possible={dashboardStats.selectedRowObj.total_possible || 49}
              action={
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => openDetailModal(dashboardStats.selectedRowObj)}
                  startIcon={<Eye size={14} weight="duotone" />}
                >
                  {dashboardStats.selectedRowObj.journal ? 'Lihat & Validasi Jurnal' : 'Detail Siswa'}
                </Button>
              }
            />
          ) : (
            <div className="space-y-3">
              <AchievementBannerCard
                title={`PENCAPAIAN RATA-RATA KELAS ${className}`}
                checked={dashboardStats.avgChecked49}
                possible={49}
              />
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="success">Sangat Baik: {dashboardStats.tierCounts.SANGAT_BAIK}</Badge>
                <Badge tone="info">Baik: {dashboardStats.tierCounts.BAIK}</Badge>
                <Badge tone="warning">Cukup: {dashboardStats.tierCounts.CUKUP}</Badge>
                <Badge tone="danger">Perlu Pendampingan: {dashboardStats.tierCounts.PERLU_PENDAMPINGAN}</Badge>
              </div>
            </div>
          )}

          {dashboardStats.redAttentionRows.length > 0 && (
            <div className="rounded-[12px] border border-[#E5AAB6] bg-[#FFF5F6] p-4 space-y-3">
              <div className="flex items-start gap-2.5">
                <Warning size={20} weight="fill" className="shrink-0 mt-0.5 text-[#C4161C]" />
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[#C4161C]">
                    Perlu Perhatian &amp; Pendampingan ({dashboardStats.redAttentionRows.length} siswa berstatus merah)
                  </div>
                  <p className="text-xs text-[#9B3547] m-0">
                    Siswa di bawah ini memiliki pencapaian &lt; 21/49 (Perlu Pendampingan) dan disarankan untuk didiskusikan bersama Orang Tua &amp; Wali Kelas.
                  </p>
                </div>
              </div>

              <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
                {dashboardStats.redAttentionRows.map((row, i) => {
                  const weak = getWeakHabits(row.journal);
                  const desc = !row.journal
                    ? 'Belum mengisi jurnal 7 kebiasaan pada periode ini.'
                    : weak.length > 0
                      ? `Perlu pendampingan pada: ${weak.join(', ')}.`
                      : 'Konsistensi harian masih di bawah target (< 21/49).';
                  return (
                    <div
                      key={row.student_sso_id || row.student_nisn || i}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#E5AAB6] bg-white px-3.5 py-2.5"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-[#1E1B3A]">{row.student_name}</span>
                          <Badge tone="danger">
                            {row.total_checked || 0}/{row.total_possible || 49} ({row.completion_pct || 0}%)
                          </Badge>
                          <Badge tone={!row.journal ? 'warning' : 'danger'}>
                            {!row.journal ? 'Belum Mengisi' : 'Perlu Pendampingan'}
                          </Badge>
                        </div>
                        <p className="text-xs text-[#5F5B78] m-0">{desc}</p>
                      </div>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => openDetailModal(row)}
                        startIcon={<Eye size={14} weight="duotone" />}
                      >
                        {row.journal ? 'Lihat & Validasi' : 'Detail'}
                      </Button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </Panel>

        <Panel
          title={`Daftar Siswa — ${formatRangeHeading(dateFrom, dateTo, monitoring.week_of_month)}`}
          icon={<Sparkle size={20} weight="duotone" />}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  const prevMon = shiftWeekIso(dateFrom, -1);
                  setDateFrom(prevMon);
                  setDateTo(addDaysIso(prevMon, 6));
                }}
                startIcon={<CaretLeft size={14} weight="bold" />}
              >
                Minggu Lalu
              </Button>
              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
                <span>Dari</span>
                <input
                  type="date"
                  className="input w-auto h-10 text-sm"
                  value={dateFrom}
                  onChange={(e) => {
                    const nextFrom = e.target.value;
                    if (!nextFrom) return;
                    setDateFrom(nextFrom);
                    if (dateTo && nextFrom > dateTo) setDateTo(nextFrom);
                  }}
                  aria-label="Tanggal mulai"
                />
              </label>
              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
                <span>s/d</span>
                <input
                  type="date"
                  className="input w-auto h-10 text-sm"
                  value={dateTo}
                  min={dateFrom || undefined}
                  onChange={(e) => {
                    const nextTo = e.target.value;
                    if (!nextTo) return;
                    setDateTo(nextTo);
                    if (dateFrom && nextTo < dateFrom) setDateFrom(nextTo);
                  }}
                  aria-label="Tanggal akhir"
                />
              </label>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  const nextMon = shiftWeekIso(dateFrom, 1);
                  setDateFrom(nextMon);
                  setDateTo(addDaysIso(nextMon, 6));
                }}
                endIcon={<CaretRight size={14} weight="bold" />}
              >
                Minggu Depan
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {walasClasses.length === 1 ? (
                <Badge tone="success">Kelas {walasClasses[0]}</Badge>
              ) : (
                <select
                  className="select w-auto min-w-[150px]"
                  value={className}
                  onChange={(e) => setClassName(e.target.value)}
                  aria-label="Pilih kelas perwalian"
                >
                  {walasClasses.map((c) => (
                    <option key={c} value={c}>Kelas {c}</option>
                  ))}
                </select>
              )}
              <select
                className="select w-auto min-w-[170px]"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter status"
              >
                <option value="">Semua Status</option>
                <option value="TERVALIDASI">Tervalidasi Wali Kelas</option>
                <option value="MENUNGGU_VALIDASI">Menunggu Validasi</option>
                <option value="DRAFT">Draft</option>
                <option value="BELUM_MENGISI">Belum Mengisi</option>
              </select>
              <div className="relative">
                <input
                  type="text"
                  className="input pl-9 w-52"
                  placeholder="Cari nama / NISN..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                <MagnifyingGlass size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
              </div>
            </div>
          </div>

          {monitoring.rows.length === 0 ? (
            <Tile tone="warning" className="text-center py-8">
              <p className="list-meta m-0">Tidak ada data siswa yang cocok dengan filter kelas/status saat ini.</p>
            </Tile>
          ) : (
            <div className="overflow-x-auto rounded-[12px] border border-[var(--border)]">
              <table className="table">
                <thead>
                  <tr>
                    <th className="w-12 text-center">No</th>
                    <th>Siswa &amp; NISN</th>
                    <th className="min-w-[180px]">Progres 7 Kebiasaan</th>
                    <th>TTD Wali Murid</th>
                    <th>Validasi Wali Kelas</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {monitoring.rows.map((row, idx) => {
                    const meta = statusMeta(row.status);
                    return (
                      <tr key={row.student_sso_id || row.student_nisn || idx}>
                        <td className="text-center">{idx + 1}</td>
                        <td>
                          <div className="list-title">{row.student_name}</div>
                          <div className="list-meta">
                            Kelas {row.class_name || '-'} · NISN {row.student_nisn || '-'}
                          </div>
                        </td>
                        <td>
                          {(() => {
                            const tier = evaluateAchievementTier(row.total_checked || 0, row.total_possible || 49);
                            return (
                              <div className="space-y-1.5">
                                <div className="flex items-center justify-between gap-2 text-xs">
                                  <span className="font-semibold text-[var(--text-strong)] tabular-nums">
                                    {row.total_checked || 0} / {row.total_possible || 49}
                                  </span>
                                  <span className="font-semibold tabular-nums" style={{ color: tier.accent }}>
                                    {tier.pct}%
                                  </span>
                                </div>
                                <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--primary-100)]">
                                  <div
                                    className="h-full rounded-full transition-all"
                                    style={{
                                      width: `${Math.min(100, tier.pct)}%`,
                                      backgroundColor: tier.accent,
                                    }}
                                  />
                                </div>
                                <Badge tone={tier.tone}>{tier.label}</Badge>
                              </div>
                            );
                          })()}
                        </td>
                        <td>
                          <Badge tone={row.is_parent_signed ? 'success' : 'warning'}>
                            {row.is_parent_signed ? 'Sudah TTD' : 'Belum TTD'}
                          </Badge>
                        </td>
                        <td>
                          <Badge tone={meta.tone}>{meta.label}</Badge>
                        </td>
                        <td>
                          <div className="actions">
                            <Button
                              type="button"
                              variant={row.journal ? 'primary' : 'secondary'}
                              size="sm"
                              onClick={() => openDetailModal(row)}
                              startIcon={<Eye size={14} weight="duotone" />}
                            >
                              {row.journal ? 'Lihat & Validasi' : 'Detail'}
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

        {selectedRow && (
          <div
            className="modal-overlay"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setSelectedRow(null);
            }}
          >
            <div className="modal modal-lg" role="dialog" aria-modal="true" aria-labelledby="kb-detail-title">
              <div className="modal-head" id="kb-detail-title">
                <span>Detail Jurnal 7 Kebiasaan — {selectedRow.student_name}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="btn-icon"
                  aria-label="Tutup"
                  onClick={() => setSelectedRow(null)}
                >
                  <X size={16} weight="duotone" />
                </Button>
              </div>
              <div className="modal-body space-y-5">
                {!selectedRow.journal ? (
                  <Tile tone="warning">
                    <div className="flex items-start gap-3">
                      <Warning size={20} weight="duotone" className="shrink-0 mt-0.5" />
                      <span>
                        Siswa <strong>{selectedRow.student_name}</strong> belum mengisi jurnal 7 kebiasaan pada minggu ini ({formatWeekLabel(monitoring.week_start, monitoring.week_end, monitoring.week_of_month)}).
                      </span>
                    </div>
                  </Tile>
                ) : (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                      <div className="rounded-[10px] border border-[var(--border)] bg-[var(--bg-page)] px-3 py-2">
                        <div className="text-xs text-[var(--text-muted)]">Kelas / NISN</div>
                        <div className="font-semibold text-[var(--text-strong)]">
                          {selectedRow.journal.class_name || '-'} · {selectedRow.journal.student_nisn || '-'}
                        </div>
                      </div>
                      <div className="rounded-[10px] border border-[var(--border)] bg-[var(--bg-page)] px-3 py-2">
                        <div className="text-xs text-[var(--text-muted)]">Konsistensi Mingguan</div>
                        <div className="font-semibold text-[var(--primary-700)]">
                          {selectedRow.journal.total_checked} / {selectedRow.journal.total_possible} ({selectedRow.journal.completion_pct}%)
                        </div>
                      </div>
                      <div className="rounded-[10px] border border-[var(--border)] bg-[var(--bg-page)] px-3 py-2">
                        <div className="text-xs text-[var(--text-muted)]">Orang Tua / Wali</div>
                        <div className="font-semibold text-[var(--text-strong)]">
                          {selectedRow.journal.parent_name || '-'}
                        </div>
                      </div>
                    </div>

                    <div className="overflow-x-auto rounded-[10px] border border-[var(--border)]">
                      <table className="table">
                        <thead>
                          <tr>
                            <th>Kebiasaan</th>
                            {HABIT_DAYS.map((d) => (
                              <th key={d.key} className="text-center w-10">{d.short}</th>
                            ))}
                            <th>Catatan Kegiatan</th>
                          </tr>
                        </thead>
                        <tbody>
                          {SEVEN_HABITS.map((h) => {
                            const entry = selectedRow.journal.habits?.[h.key] || { days: {}, note: '' };
                            return (
                              <tr key={h.key}>
                                <td className="font-medium text-sm">{h.number}. {h.title}</td>
                                {HABIT_DAYS.map((d) => (
                                  <td key={d.key} className="text-center">
                                    {entry.days?.[d.key] ? (
                                      <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[#5B4BA8] text-white">
                                        <Check size={12} weight="bold" />
                                      </span>
                                    ) : (
                                      <span className="text-xs text-[var(--text-muted)]">·</span>
                                    )}
                                  </td>
                                ))}
                                <td className="text-xs text-[var(--text-body)]">{entry.note || '-'}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <Tile tone="primary" className="space-y-2 text-sm">
                        <div className="list-title">Refleksi Mingguan &amp; Karakter</div>
                        <div><strong>1. Paling mudah dilakukan:</strong> {selectedRow.journal.reflection_best || '-'}</div>
                        <div><strong>2. Tantangan &amp; penyebab:</strong> {selectedRow.journal.reflection_challenge || '-'}</div>
                        <div><strong>3. Rencana perbaikan:</strong> {selectedRow.journal.reflection_improve || '-'}</div>
                        <div><strong>4. Hal yang disyukuri:</strong> {selectedRow.journal.reflection_feeling || '-'}</div>
                      </Tile>
                      <Tile tone="info" className="space-y-2 text-sm">
                        <div className="flex items-center justify-between gap-2">
                          <span className="list-title">TTD Orang Tua / Wali Murid</span>
                          <Badge tone={selectedRow.journal.is_parent_signed ? 'success' : 'warning'}>
                            {selectedRow.journal.is_parent_signed ? 'Sudah TTD' : 'Belum TTD'}
                          </Badge>
                        </div>
                        <div className="text-xs text-[var(--text-body)]">
                          <strong>Catatan:</strong> {selectedRow.journal.parent_note || '-'}
                        </div>
                        <SignaturePad
                          value={selectedRow.journal.parent_signature_data || ''}
                          disabled={true}
                          height={100}
                          label="TTD Orang Tua / Wali Murid"
                        />
                      </Tile>
                    </div>

                    <form onSubmit={handleValidateSubmit} className="space-y-4 rounded-[12px] border border-[var(--border)] bg-[var(--bg-page)] p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="list-title">Validasi &amp; Tanda Tangan Wali Kelas</div>
                        <Badge tone={statusMeta(selectedRow.journal.status).tone}>
                          {statusMeta(selectedRow.journal.status).label}
                        </Badge>
                      </div>
                      <div className="field">
                        <label className="label" htmlFor="kb-val-guru">Nama Wali Kelas</label>
                        <input
                          id="kb-val-guru"
                          className="input"
                          value={valForm.homeroom_teacher_name}
                          onChange={(e) => setValForm((p) => ({ ...p, homeroom_teacher_name: e.target.value }))}
                          placeholder="Nama lengkap & gelar Wali Kelas"
                        />
                      </div>
                      <div className="field">
                        <label className="label" htmlFor="kb-val-note">Catatan Pembinaan Wali Kelas</label>
                        <textarea
                          id="kb-val-note"
                          className="textarea"
                          placeholder="Berikan apresiasi atau saran pembiasaan untuk siswa & orang tua..."
                          value={valForm.teacher_note}
                          onChange={(e) => setValForm((p) => ({ ...p, teacher_note: e.target.value }))}
                        />
                      </div>
                      <div className="field">
                        <span className="label">Tanda Tangan Digital Wali Kelas</span>
                        <SignaturePad
                          value={valForm.clear_teacher_signature ? '' : valForm.teacher_signature_data}
                          savedPreset={savedTeacherSig}
                          onSavePreset={handleSavePreset}
                          onChange={(sig) => {
                            if (!sig) {
                              setValForm((p) => ({ ...p, teacher_signature_data: '', clear_teacher_signature: true }));
                            } else {
                              setValForm((p) => ({ ...p, teacher_signature_data: sig, clear_teacher_signature: false }));
                            }
                          }}
                          label="TTD Wali Kelas"
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() => handlePrintStudent(selectedRow.journal)}
                          startIcon={<Printer size={16} weight="duotone" />}
                        >
                          Cetak PDF
                        </Button>
                        <Button
                          type="submit"
                          variant="primary"
                          loading={savingVal}
                          startIcon={<CheckCircle size={16} weight="duotone" />}
                        >
                          {savingVal ? 'Menyimpan...' : 'Simpan & Validasi Jurnal'}
                        </Button>
                      </div>
                    </form>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      <KebiasaanPrintSheet
        journal={printJournal || selectedRow?.journal}
        academicYear={period.academicYear}
        semester={period.semester}
      />
    </>
  );
}

function KebiasaanContent() {
  const { user, role, period, loading } = useKesiswaanAuth();
  const isSiswa = isStudentRole(role);

  if (loading) {
    return (
      <AppShell>
        <LoadingSkeleton label="Memuat Jurnal 7 Kebiasaan Anak Indonesia Hebat..." />
      </AppShell>
    );
  }

  if (!user) {
    return (
      <AppShell>
        <div className="page">
          <PageHeader
            badge="Jurnal Pembiasaan Karakter"
            category="kebiasaan"
            title="7 Kebiasaan Anak Indonesia Hebat"
            keyword="7 Kebiasaan"
            subtitle="Masuk melalui SSO Spenspra untuk mengisi jurnal atau memonitor pengisian kelas."
          />
          <Panel title="Autentikasi Diperlukan" icon={<SignIn size={20} weight="duotone" />}>
            <Tile tone="warning" className="flex flex-wrap items-center justify-between gap-4">
              <p className="list-meta m-0">Masuk melalui akun SSO Spenspra untuk melanjutkan.</p>
              <Button
                variant="primary"
                href={buildSsoLoginUrl('/kebiasaan')}
                startIcon={<SignIn size={16} weight="duotone" />}
              >
                Masuk dengan Akun SSO
              </Button>
            </Tile>
          </Panel>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      {isSiswa ? (
        <StudentHabitView user={user} period={period} />
      ) : (
        <StaffMonitoringView user={user} role={role} period={period} />
      )}
    </AppShell>
  );
}

export default function KebiasaanPage() {
  return <KebiasaanContent />;
}
