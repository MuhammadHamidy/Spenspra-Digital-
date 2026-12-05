'use client';

import React, { useEffect, useMemo, useState } from 'react';

const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];
const WEEKDAY_SHORT = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const HOUR_SLOTS = [
  '07:00', '08:00', '09:00', '10:00',
  '11:00', '12:00', '13:00', '14:00', '15:00', '16:00',
];

const EVENT_TONE_CLASSES = {
  primary: {
    block: 'bg-primary-500 text-neutral-50 border border-primary-700 hover:bg-primary-700',
    pill: 'bg-primary-100 text-primary-800 border border-primary-300',
    dot: 'bg-primary-500',
  },
  secondary: {
    block: 'bg-secondary-100 text-secondary-1000 border border-secondary-300 hover:bg-secondary-300/60',
    pill: 'bg-secondary-100 text-secondary-1000 border border-secondary-300',
    dot: 'bg-secondary-500',
  },
  accent: {
    block: 'bg-accent-100 text-accent-1000 border border-accent-300 hover:bg-accent-300/70',
    pill: 'bg-accent-100 text-accent-1000 border border-accent-300',
    dot: 'bg-accent-500',
  },
  success: {
    block: 'bg-success-50 text-success-800 border border-success-300 hover:bg-success-300/40',
    pill: 'bg-success-50 text-success-800 border border-success-300',
    dot: 'bg-success-500',
  },
  danger: {
    block: 'bg-danger-50 text-danger-800 border border-danger-300 hover:bg-danger-300/40',
    pill: 'bg-danger-50 text-danger-500 border border-danger-300',
    dot: 'bg-danger-500',
  },
};

function pad2(n) {
  return String(n).padStart(2, '0');
}

export function toDateStr(d) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function parseDateStr(str) {
  const parts = String(str || '').split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    return new Date();
  }
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

function addDays(dateStr, delta) {
  const d = parseDateStr(dateStr);
  d.setDate(d.getDate() + delta);
  return toDateStr(d);
}

function getMondayOfWeek(dateStr) {
  const d = parseDateStr(dateStr);
  const day = d.getDay(); // 0 Sun .. 6 Sat
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return toDateStr(d);
}

function getMonthGrid(year, monthIdx) {
  const firstOfMonth = new Date(year, monthIdx, 1);
  const firstWeekday = firstOfMonth.getDay(); // 0 Sun..6 Sat
  const offset = firstWeekday === 0 ? 6 : firstWeekday - 1; // Mon = 0
  const start = new Date(year, monthIdx, 1 - offset);
  const cells = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    cells.push({
      dateStr: toDateStr(d),
      dayNum: d.getDate(),
      inMonth: d.getMonth() === monthIdx,
    });
  }
  // Drop trailing 6th row if completely outside month
  if (cells.slice(35).every((c) => !c.inMonth)) {
    return cells.slice(0, 35);
  }
  return cells;
}

function eventOverlapsDate(ev, dateStr) {
  const start = String(ev.startDate || '').slice(0, 10);
  const end = String(ev.endDate || ev.startDate || '').slice(0, 10);
  if (!start) return false;
  return start <= dateStr && dateStr <= end;
}

function parseHourBucket(timeStr) {
  const m = String(timeStr || '').match(/^(\d{2}):/);
  if (!m) return null;
  const h = Number(m[1]);
  if (h >= 7 && h <= 16) return `${pad2(h)}:00`;
  return 'OTHER';
}

function formatDateReadable(dateStr) {
  const d = parseDateStr(dateStr);
  return `${d.getDate()} ${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`;
}

export default function TimeFrameCalendar({
  title = 'Kalender Pendidikan',
  subtitle = 'Jadwal agenda & kegiatan sekolah terpadu',
  events = [],
  categories = [],
  initialView = 'weekly',
  canCreate = false,
  createLabel = 'Tambah Kegiatan',
  onCreateClick,
  onSelectEvent,
  loading = false,
  emptyMessage = 'Belum ada jadwal pada rentang waktu ini.',
}) {
  const [view, setView] = useState(initialView); // 'daily' | 'weekly' | 'monthly'
  const [todayStr, setTodayStr] = useState('2026-12-05');
  const [selectedDate, setSelectedDate] = useState('2026-12-05');
  const [cursorMonth, setCursorMonth] = useState({ year: 2026, month: 11 });
  const [enabledCats, setEnabledCats] = useState(() => new Set());

  useEffect(() => {
    const now = new Date();
    const today = toDateStr(now);
    setTodayStr(today);
    setSelectedDate(today);
    setCursorMonth({ year: now.getFullYear(), month: now.getMonth() });
  }, []);

  const catMetaMap = useMemo(() => {
    const map = {};
    for (const c of categories) {
      map[String(c.key).toUpperCase()] = c;
    }
    return map;
  }, [categories]);

  const filteredEvents = useMemo(() => {
    const hasFilter = enabledCats.size > 0;
    return (events || []).filter((ev) => {
      if (!hasFilter) return true;
      return enabledCats.has(String(ev.category || '').toUpperCase());
    });
  }, [events, enabledCats]);

  const eventDatesSet = useMemo(() => {
    const set = new Set();
    const cells = getMonthGrid(cursorMonth.year, cursorMonth.month);
    for (const c of cells) {
      if (filteredEvents.some((ev) => eventOverlapsDate(ev, c.dateStr))) {
        set.add(c.dateStr);
      }
    }
    return set;
  }, [filteredEvents, cursorMonth]);

  const miniGrid = useMemo(
    () => getMonthGrid(cursorMonth.year, cursorMonth.month),
    [cursorMonth]
  );

  const weekDates = useMemo(() => {
    const mon = getMondayOfWeek(selectedDate);
    return Array.from({ length: 7 }, (_, i) => {
      const ds = addDays(mon, i);
      const d = parseDateStr(ds);
      return {
        dateStr: ds,
        dayNum: pad2(d.getDate()),
        weekdayLabel: WEEKDAY_SHORT[i],
      };
    });
  }, [selectedDate]);

  const monthPrefix = `${cursorMonth.year}-${pad2(cursorMonth.month + 1)}`;
  const monthEventCount = useMemo(
    () =>
      filteredEvents.filter((ev) => {
        const start = String(ev.startDate || '').slice(0, 7);
        const end = String(ev.endDate || ev.startDate || '').slice(0, 7);
        return start <= monthPrefix && monthPrefix <= end;
      }).length,
    [filteredEvents, monthPrefix]
  );

  const upcomingEvents = useMemo(() => {
    const future = filteredEvents
      .filter((ev) => String(ev.endDate || ev.startDate || '') >= todayStr)
      .sort((a, b) =>
        `${a.startDate}${a.startTime || ''}`.localeCompare(`${b.startDate}${b.startTime || ''}`)
      );
    if (future.length > 0) return future.slice(0, 5);
    return [...filteredEvents]
      .sort((a, b) =>
        `${b.startDate}${b.startTime || ''}`.localeCompare(`${a.startDate}${a.startTime || ''}`)
      )
      .slice(0, 5);
  }, [filteredEvents, todayStr]);

  const selectedDayEvents = useMemo(
    () =>
      filteredEvents
        .filter((ev) => eventOverlapsDate(ev, selectedDate))
        .sort((a, b) => {
          if (Boolean(a.isAllDay) !== Boolean(b.isAllDay)) return a.isAllDay ? -1 : 1;
          return String(a.startTime || '').localeCompare(String(b.startTime || ''));
        }),
    [filteredEvents, selectedDate]
  );

  const weeklyAllDayMap = useMemo(() => {
    const map = {};
    for (const wd of weekDates) {
      map[wd.dateStr] = filteredEvents.filter(
        (ev) =>
          eventOverlapsDate(ev, wd.dateStr) &&
          (ev.isAllDay || !ev.startTime || String(ev.endDate || ev.startDate) > String(ev.startDate))
      );
    }
    return map;
  }, [filteredEvents, weekDates]);

  const hasWeeklyAllDay = useMemo(
    () => Object.values(weeklyAllDayMap).some((list) => list.length > 0),
    [weeklyAllDayMap]
  );

  const hasOtherHourEvents = useMemo(
    () =>
      weekDates.some((wd) =>
        filteredEvents.some(
          (ev) =>
            eventOverlapsDate(ev, wd.dateStr) &&
            !ev.isAllDay &&
            parseHourBucket(ev.startTime) === 'OTHER'
        )
      ),
    [filteredEvents, weekDates]
  );

  const shiftMiniMonth = (delta) => {
    setCursorMonth((prev) => {
      const d = new Date(prev.year, prev.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  };

  const selectDayAndSyncMonth = (dateStr) => {
    setSelectedDate(dateStr);
    const d = parseDateStr(dateStr);
    setCursorMonth({ year: d.getFullYear(), month: d.getMonth() });
  };

  const shiftMainRange = (delta) => {
    if (view === 'daily') {
      selectDayAndSyncMonth(addDays(selectedDate, delta));
    } else if (view === 'weekly') {
      selectDayAndSyncMonth(addDays(selectedDate, delta * 7));
    } else {
      const d = new Date(cursorMonth.year, cursorMonth.month + delta, 1);
      setCursorMonth({ year: d.getFullYear(), month: d.getMonth() });
      setSelectedDate(toDateStr(d));
    }
  };

  const toggleCategory = (catKey) => {
    const norm = String(catKey).toUpperCase();
    setEnabledCats((prev) => {
      const next = new Set(prev);
      if (next.has(norm)) next.delete(norm);
      else next.add(norm);
      return next;
    });
  };

  const mainRangeTitle = useMemo(() => {
    if (view === 'daily') return formatDateReadable(selectedDate);
    if (view === 'monthly') return `${MONTH_NAMES[cursorMonth.month]} ${cursorMonth.year}`;
    const first = weekDates[0]?.dateStr;
    const last = weekDates[6]?.dateStr;
    return `${formatDateReadable(first)} – ${formatDateReadable(last)}`;
  }, [view, selectedDate, cursorMonth, weekDates]);

  const getToneStyle = (catKey) => {
    const meta = catMetaMap[String(catKey || '').toUpperCase()];
    const tone = meta?.tone || 'primary';
    return EVENT_TONE_CLASSES[tone] || EVENT_TONE_CLASSES.primary;
  };

  return (
    <div className="rounded-xl bg-primary-100 border border-primary-300 p-4 sm:p-6 space-y-5 shadow-md font-sans">
      {/* Top Bar sesuai TimeFrame Layout + Token DESIGN fix.md */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-0.5">
          <h2 className="text-[22px] sm:text-[26px] font-bold leading-[1.25] text-primary-1000 tracking-tight">
            {title}
          </h2>
          <p className="text-xs text-primary-800">{subtitle}</p>
        </div>

        {/* Center Pill Switcher: Harian | Mingguan | Bulanan */}
        <div className="inline-flex items-center gap-1 rounded-full bg-neutral-50 border border-primary-300 p-1 self-start lg:self-auto shadow-sm">
          {[
            { key: 'daily', label: 'Harian' },
            { key: 'weekly', label: 'Mingguan' },
            { key: 'monthly', label: 'Bulanan' },
          ].map((tab) => {
            const active = view === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setView(tab.key)}
                className={`px-4 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-primary-500 text-neutral-50 shadow-sm'
                    : 'text-neutral-700 hover:bg-primary-50 hover:text-primary-800'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Right KPI Counters + Optional Create CTA */}
        <div className="flex flex-wrap items-center gap-4 sm:gap-5">
          <div className="flex items-center gap-5">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-primary-800">
                Agenda Bulan Ini
              </p>
              <p className="text-xl font-bold text-primary-1000 leading-tight">
                {monthEventCount}{' '}
                <span className="text-xs font-normal text-primary-800">agenda</span>
              </p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-primary-800">
                Agenda Hari Ini
              </p>
              <p className="text-xl font-bold text-primary-1000 leading-tight">
                {filteredEvents.filter((ev) => eventOverlapsDate(ev, todayStr)).length}{' '}
                <span className="text-xs font-normal text-primary-800">kegiatan</span>
              </p>
            </div>
          </div>

          {canCreate && onCreateClick && (
            <button
              type="button"
              onClick={() => onCreateClick(selectedDate)}
              className="inline-flex items-center gap-1.5 rounded-full bg-primary-800 hover:bg-primary-700 text-neutral-50 px-4 py-2.5 text-xs font-semibold shadow-sm transition cursor-pointer"
            >
              <span>+</span>
              <span>{createLabel}</span>
            </button>
          )}
        </div>
      </div>

      {/* 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Sidebar: Mini Month + Category Checklist + Upcoming Agenda */}
        <div className="lg:col-span-4 space-y-4">
          {/* 1. Mini Monthly Calendar (Primary Purple Solid Card) */}
          <div className="rounded-lg bg-primary-500 text-neutral-50 p-4 shadow-md space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-bold">
                {MONTH_NAMES[cursorMonth.month]} {cursorMonth.year}
              </p>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => shiftMiniMonth(-1)}
                  className="w-7 h-7 rounded-full bg-primary-700 hover:bg-primary-800 flex items-center justify-center text-xs font-bold cursor-pointer"
                  aria-label="Bulan sebelumnya"
                >
                  ‹
                </button>
                <button
                  type="button"
                  onClick={() => shiftMiniMonth(1)}
                  className="w-7 h-7 rounded-full bg-primary-700 hover:bg-primary-800 flex items-center justify-center text-xs font-bold cursor-pointer"
                  aria-label="Bulan berikutnya"
                >
                  ›
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 text-center text-[10px] font-semibold text-primary-100">
              {WEEKDAY_SHORT.map((d) => (
                <span key={d} className="py-1">
                  {d}
                </span>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-y-1 text-center text-xs">
              {miniGrid.map((cell) => {
                const isSelected = cell.dateStr === selectedDate;
                const isToday = cell.dateStr === todayStr;
                const hasEv = eventDatesSet.has(cell.dateStr);
                return (
                  <button
                    key={cell.dateStr}
                    type="button"
                    onClick={() => selectDayAndSyncMonth(cell.dateStr)}
                    className={`relative mx-auto w-8 h-8 rounded-full flex flex-col items-center justify-center font-semibold transition cursor-pointer ${
                      isSelected
                        ? 'bg-accent-500 text-neutral-1000 font-bold shadow-sm'
                        : isToday
                        ? 'border border-accent-300 text-neutral-50'
                        : cell.inMonth
                        ? 'text-neutral-50 hover:bg-primary-700'
                        : 'text-primary-300'
                    }`}
                  >
                    <span>{cell.dayNum}</span>
                    {hasEv && (
                      <span
                        className={`w-1 h-1 rounded-full absolute bottom-1 ${
                          isSelected ? 'bg-neutral-1000' : 'bg-accent-300'
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Filter Kategori */}
          {categories.length > 0 && (
            <div className="rounded-lg bg-neutral-50 border border-neutral-300 p-4 shadow-md space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-neutral-1000">Kategori Agenda</h3>
                {enabledCats.size > 0 && (
                  <button
                    type="button"
                    onClick={() => setEnabledCats(new Set())}
                    className="text-[11px] font-semibold text-primary-500 hover:underline cursor-pointer"
                  >
                    Tampilkan Semua
                  </button>
                )}
              </div>

              <div className="space-y-1.5">
                {categories.map((cat) => {
                  const keyUpper = String(cat.key).toUpperCase();
                  const isActive = enabledCats.size === 0 || enabledCats.has(keyUpper);
                  const style = EVENT_TONE_CLASSES[cat.tone] || EVENT_TONE_CLASSES.primary;
                  const count = (events || []).filter(
                    (e) => String(e.category || '').toUpperCase() === keyUpper
                  ).length;

                  return (
                    <button
                      key={cat.key}
                      type="button"
                      onClick={() => toggleCategory(keyUpper)}
                      className={`w-full flex items-center justify-between rounded-md px-3 py-2 text-xs font-semibold border transition cursor-pointer ${
                        isActive
                          ? 'border-neutral-300 bg-neutral-100 text-neutral-1000'
                          : 'border-transparent bg-neutral-50 text-neutral-500'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 truncate">
                        <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${style.dot}`} />
                        <span className="truncate">{cat.label}</span>
                      </span>
                      <span className="text-[11px] font-bold text-neutral-700">{count}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 3. Agenda Terdekat */}
          <div className="rounded-lg bg-neutral-50 border border-neutral-300 p-4 shadow-md space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-neutral-1000">Agenda Terdekat</h3>
              <span className="text-[11px] font-semibold text-neutral-700">
                {upcomingEvents.length} item
              </span>
            </div>

            {upcomingEvents.length === 0 ? (
              <p className="text-xs text-neutral-700 py-2">Belum ada agenda terjadwal.</p>
            ) : (
              <div className="space-y-2">
                {upcomingEvents.map((ev) => {
                  const style = getToneStyle(ev.category);
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => onSelectEvent && onSelectEvent(ev)}
                      className="w-full text-left rounded-md border border-neutral-300 bg-neutral-100 hover:border-primary-300 hover:bg-primary-50 px-3 py-2.5 transition cursor-pointer space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${style.pill}`}>
                          {catMetaMap[String(ev.category || '').toUpperCase()]?.label || ev.category}
                        </span>
                        <span className="text-[10px] font-semibold text-neutral-700 shrink-0">
                          {formatDateReadable(ev.startDate)}
                        </span>
                      </div>
                      <p className="text-xs font-bold text-neutral-1000 line-clamp-1">{ev.title}</p>
                      <p className="text-[10px] text-neutral-700 truncate">
                        {ev.isAllDay ? 'Sepanjang hari' : `${ev.startTime || '07:00'}–${ev.endTime || '09:00'} WIB`}
                        {ev.location ? ` · ${ev.location}` : ''}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Main Schedule Panel */}
        <div className="lg:col-span-8 rounded-lg bg-neutral-50 border border-neutral-300 shadow-md overflow-hidden">
          {/* Panel Header Bar */}
          <div className="bg-primary-500 text-neutral-50 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm sm:text-base font-bold">{mainRangeTitle}</h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => selectDayAndSyncMonth(todayStr)}
                className="px-3 py-1 rounded-full bg-primary-700 hover:bg-primary-800 text-xs font-semibold text-neutral-50 cursor-pointer"
              >
                Hari Ini
              </button>
              <button
                type="button"
                onClick={() => shiftMainRange(-1)}
                className="w-7 h-7 rounded-full bg-primary-700 hover:bg-primary-800 flex items-center justify-center text-xs font-bold cursor-pointer"
                aria-label="Rentang sebelumnya"
              >
                ‹
              </button>
              <button
                type="button"
                onClick={() => shiftMainRange(1)}
                className="w-7 h-7 rounded-full bg-primary-700 hover:bg-primary-800 flex items-center justify-center text-xs font-bold cursor-pointer"
                aria-label="Rentang berikutnya"
              >
                ›
              </button>
            </div>
          </div>

          {loading ? (
            <div className="p-10 text-center text-xs text-neutral-700">Memuat jadwal kalender...</div>
          ) : view === 'weekly' ? (
            <div className="overflow-x-auto">
              <div className="min-w-[700px]">
                {/* Weekday Header Strip */}
                <div className="grid grid-cols-8 border-b border-neutral-300 bg-neutral-100">
                  <div className="p-2.5 text-[10px] font-bold text-neutral-700 flex items-center justify-center border-r border-neutral-300">
                    WIB
                  </div>
                  {weekDates.map((wd) => {
                    const isSelected = wd.dateStr === selectedDate;
                    return (
                      <button
                        key={wd.dateStr}
                        type="button"
                        onClick={() => selectDayAndSyncMonth(wd.dateStr)}
                        className="py-2.5 px-1 text-center hover:bg-primary-50 transition cursor-pointer border-r last:border-r-0 border-neutral-300"
                      >
                        <p
                          className={`mx-auto w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${
                            isSelected ? 'bg-primary-500 text-neutral-50' : 'text-neutral-1000'
                          }`}
                        >
                          {wd.dayNum}
                        </p>
                        <p className="text-[10px] font-semibold text-neutral-700 mt-0.5">
                          {wd.weekdayLabel}
                        </p>
                      </button>
                    );
                  })}
                </div>

                {/* All-Day / Multi-Day Row */}
                {hasWeeklyAllDay && (
                  <div className="grid grid-cols-8 border-b border-neutral-300 bg-primary-50">
                    <div className="p-2 text-[10px] font-semibold text-primary-800 flex items-center justify-center border-r border-neutral-300">
                      Harian
                    </div>
                    {weekDates.map((wd) => (
                      <div key={wd.dateStr} className="p-1 space-y-1 border-r last:border-r-0 border-neutral-300">
                        {(weeklyAllDayMap[wd.dateStr] || []).map((ev) => {
                          const style = getToneStyle(ev.category);
                          return (
                            <button
                              key={`${wd.dateStr}-${ev.id}`}
                              type="button"
                              onClick={() => onSelectEvent && onSelectEvent(ev)}
                              className={`w-full text-left rounded-md px-2 py-1 text-[10px] font-semibold transition cursor-pointer ${style.block}`}
                            >
                              <p className="truncate">{ev.title}</p>
                            </button>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                )}

                {/* Hourly Rows */}
                {HOUR_SLOTS.map((hour) => (
                  <div key={hour} className="grid grid-cols-8 border-b last:border-b-0 border-neutral-300 min-h-[68px]">
                    <div className="p-2 text-[10px] font-semibold text-neutral-700 flex items-start justify-center border-r border-neutral-300">
                      {hour}
                    </div>
                    {weekDates.map((wd) => {
                      const slotEvents = filteredEvents.filter(
                        (ev) =>
                          eventOverlapsDate(ev, wd.dateStr) &&
                          !ev.isAllDay &&
                          parseHourBucket(ev.startTime) === hour
                      );
                      return (
                        <div
                          key={`${hour}-${wd.dateStr}`}
                          className="p-1 space-y-1 border-r last:border-r-0 border-neutral-300 bg-neutral-50"
                        >
                          {slotEvents.map((ev) => {
                            const style = getToneStyle(ev.category);
                            return (
                              <button
                                key={`${wd.dateStr}-${ev.id}`}
                                type="button"
                                onClick={() => onSelectEvent && onSelectEvent(ev)}
                                className={`w-full text-left rounded-lg p-2 shadow-sm transition cursor-pointer space-y-0.5 ${style.block}`}
                              >
                                <p className="text-[11px] font-bold leading-snug line-clamp-2">
                                  {ev.title}
                                </p>
                                <p className="text-[10px] opacity-85">
                                  {ev.startTime}–{ev.endTime || 'Selesai'}
                                </p>
                                {(ev.badge || ev.location) && (
                                  <p className="text-[9px] font-semibold opacity-90 truncate">
                                    {ev.badge || ev.location}
                                  </p>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                ))}

                {/* Overflow Row for Times Outside 07:00-16:00 */}
                {hasOtherHourEvents && (
                  <div className="grid grid-cols-8 border-t border-neutral-300 bg-neutral-100 min-h-[60px]">
                    <div className="p-2 text-[10px] font-semibold text-neutral-700 flex items-center justify-center border-r border-neutral-300">
                      Lainnya
                    </div>
                    {weekDates.map((wd) => {
                      const slotEvents = filteredEvents.filter(
                        (ev) =>
                          eventOverlapsDate(ev, wd.dateStr) &&
                          !ev.isAllDay &&
                          parseHourBucket(ev.startTime) === 'OTHER'
                      );
                      return (
                        <div key={`other-${wd.dateStr}`} className="p-1 space-y-1 border-r last:border-r-0 border-neutral-300">
                          {slotEvents.map((ev) => {
                            const style = getToneStyle(ev.category);
                            return (
                              <button
                                key={`${wd.dateStr}-${ev.id}`}
                                type="button"
                                onClick={() => onSelectEvent && onSelectEvent(ev)}
                                className={`w-full text-left rounded-md p-1.5 text-[10px] font-semibold cursor-pointer ${style.block}`}
                              >
                                <p className="truncate">{ev.title}</p>
                                <p className="text-[9px] opacity-85">{ev.startTime}</p>
                              </button>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ) : view === 'monthly' ? (
            <div className="p-3 sm:p-4">
              <div className="grid grid-cols-7 text-center text-xs font-bold text-neutral-700 border-b border-neutral-300 pb-2 mb-2">
                {WEEKDAY_SHORT.map((d) => (
                  <span key={d}>{d}</span>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {miniGrid.map((cell) => {
                  const dayEvents = filteredEvents.filter((ev) => eventOverlapsDate(ev, cell.dateStr));
                  const isSelected = cell.dateStr === selectedDate;
                  return (
                    <div
                      key={cell.dateStr}
                      onClick={() => selectDayAndSyncMonth(cell.dateStr)}
                      className={`min-h-[92px] rounded-md border p-1.5 space-y-1 cursor-pointer transition ${
                        isSelected
                          ? 'border-primary-500 bg-primary-50'
                          : cell.inMonth
                          ? 'border-neutral-300 bg-neutral-50 hover:border-primary-300'
                          : 'border-neutral-300 bg-neutral-100 opacity-60'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold ${
                            isSelected ? 'bg-primary-500 text-neutral-50' : 'text-neutral-1000'
                          }`}
                        >
                          {cell.dayNum}
                        </span>
                      </div>
                      <div className="space-y-1">
                        {dayEvents.slice(0, 3).map((ev) => {
                          const style = getToneStyle(ev.category);
                          return (
                            <button
                              key={`${cell.dateStr}-${ev.id}`}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectEvent && onSelectEvent(ev);
                              }}
                              className={`w-full text-left rounded px-1.5 py-0.5 text-[10px] font-semibold truncate cursor-pointer ${style.block}`}
                            >
                              {ev.title}
                            </button>
                          );
                        })}
                        {dayEvents.length > 3 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              selectDayAndSyncMonth(cell.dateStr);
                              setView('daily');
                            }}
                            className="text-[10px] font-bold text-primary-500 hover:underline px-1 cursor-pointer"
                          >
                            +{dayEvents.length - 3} lainnya
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            /* Daily View */
            <div className="p-5 space-y-3">
              {selectedDayEvents.length === 0 ? (
                <div className="rounded-lg border border-dashed border-neutral-300 bg-neutral-100 p-8 text-center space-y-2">
                  <p className="text-sm font-bold text-neutral-1000">Tidak Ada Agenda pada Tanggal Ini</p>
                  <p className="text-xs text-neutral-700">{emptyMessage}</p>
                </div>
              ) : (
                selectedDayEvents.map((ev) => {
                  const style = getToneStyle(ev.category);
                  const catLabel =
                    catMetaMap[String(ev.category || '').toUpperCase()]?.label || ev.category;
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => onSelectEvent && onSelectEvent(ev)}
                      className="w-full text-left rounded-lg border border-neutral-300 bg-neutral-50 hover:border-primary-500 p-4 shadow-sm transition cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${style.pill}`}>
                            {catLabel}
                          </span>
                          {ev.badge && (
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-neutral-100 text-neutral-800 border border-neutral-300">
                              {ev.badge}
                            </span>
                          )}
                          <span className="text-xs font-semibold text-neutral-700">
                            {ev.isAllDay
                              ? 'Sepanjang Hari'
                              : `${ev.startTime || '07:00'} – ${ev.endTime || 'Selesai'} WIB`}
                          </span>
                        </div>
                        <h4 className="text-base font-bold text-neutral-1000">{ev.title}</h4>
                        {ev.description && (
                          <p className="text-xs text-neutral-700 line-clamp-2">{ev.description}</p>
                        )}
                        {ev.location && (
                          <p className="text-[11px] font-semibold text-primary-500">
                            Lokasi / Kelas: {ev.location}
                          </p>
                        )}
                      </div>
                      <span className="text-xs font-bold text-primary-500 shrink-0">Detail →</span>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
