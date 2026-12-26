'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CaretLeft, CaretRight, Plus } from '@phosphor-icons/react';

const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];
const WEEKDAY_SHORT = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const HOUR_SLOTS = [
  '07:00', '08:00', '09:00', '10:00',
  '11:00', '12:00', '13:00', '14:00', '15:00', '16:00',
];

const HOUR_HEIGHT = 68;
const START_MINUTE = 7 * 60;
const END_MINUTE = 17 * 60;
const GRID_TOTAL_HEIGHT = 10 * HOUR_HEIGHT;

const EVENT_TONE_CLASSES = {
  primary: { toneClass: 'tone-primary', badge: 'badge-primary' },
  info: { toneClass: 'tone-info', badge: 'badge-info' },
  secondary: { toneClass: 'tone-info', badge: 'badge-info' },
  warning: { toneClass: 'tone-warning', badge: 'badge-warning' },
  accent: { toneClass: 'tone-warning', badge: 'badge-warning' },
  success: { toneClass: 'tone-success', badge: 'badge-success' },
  danger: { toneClass: 'tone-danger', badge: 'badge-danger' },
};

function getEventTooltip(ev, catLabel) {
  const parts = [ev.title];
  if (catLabel) parts.push(catLabel);
  if (ev.badge) parts.push(ev.badge);
  if (ev.location) parts.push(ev.location);
  return parts.filter(Boolean).join(' · ');
}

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

function parseTimeToMinutes(timeStr) {
  const m = String(timeStr || '').trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const mins = Number(m[2]);
  if (Number.isNaN(h) || Number.isNaN(mins) || h < 0 || h > 23 || mins < 0 || mins > 59) return null;
  return h * 60 + mins;
}

function parseHourBucket(timeStr) {
  const totalMins = parseTimeToMinutes(timeStr);
  if (totalMins === null) return null;
  const h = Math.floor(totalMins / 60);
  if (h >= 7 && h <= 16) return `${pad2(h)}:00`;
  return 'OTHER';
}

function computeTimedLayout(dayEvents) {
  const items = dayEvents
    .map((ev) => {
      const startMin = parseTimeToMinutes(ev.startTime);
      if (startMin === null) return null;
      const h = Math.floor(startMin / 60);
      if (h < 7 || h > 16) return null;
      const rawEnd = parseTimeToMinutes(ev.endTime);
      const endMin = rawEnd !== null && rawEnd > startMin ? rawEnd : startMin + 60;
      const clampedStart = Math.max(START_MINUTE, startMin);
      const clampedEnd = Math.min(END_MINUTE, Math.max(clampedStart + 30, endMin));
      const topPx = Math.round(((clampedStart - START_MINUTE) / 60) * HOUR_HEIGHT);
      const heightPx = Math.max(
        38,
        Math.min(GRID_TOTAL_HEIGHT - topPx, Math.round(((clampedEnd - clampedStart) / 60) * HOUR_HEIGHT))
      );
      return { ev, startMin: clampedStart, endMin: clampedEnd, topPx, heightPx };
    })
    .filter(Boolean)
    .sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin);

  const columnsEnd = [];
  for (const item of items) {
    let col = columnsEnd.findIndex((end) => end <= item.startMin);
    if (col === -1) {
      col = columnsEnd.length;
      columnsEnd.push(item.endMin);
    } else {
      columnsEnd[col] = item.endMin;
    }
    item.col = col;
  }

  for (const item of items) {
    const overlapping = items.filter((other) => other.startMin < item.endMin && item.startMin < other.endMin);
    const maxCol = overlapping.reduce((mx, o) => Math.max(mx, o.col), 0);
    item.totalCols = Math.max(1, maxCol + 1);
  }
  return items;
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
  loadingFallback = null,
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

  const eventToneByDate = useMemo(() => {
    const map = new Map();
    const cells = getMonthGrid(cursorMonth.year, cursorMonth.month);
    for (const c of cells) {
      const matching = filteredEvents.filter((ev) => eventOverlapsDate(ev, c.dateStr));
      if (matching.length > 0) {
        const meta = catMetaMap[String(matching[0].category || '').toUpperCase()];
        map.set(c.dateStr, {
          tone: meta?.tone || 'primary',
          count: matching.length,
        });
      }
    }
    return map;
  }, [filteredEvents, cursorMonth, catMetaMap]);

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

  const weekDateSet = useMemo(
    () => new Set(weekDates.map((wd) => wd.dateStr)),
    [weekDates]
  );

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
        (ev) => eventOverlapsDate(ev, wd.dateStr) && (ev.isAllDay || !ev.startTime)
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
    <div className="card space-y-5">
      {/* Header & Single-Row Toolbar */}
      <div className="space-y-4">
        {(title || subtitle) && (
          <div className="space-y-1">
            {title && <h2 className="section-title m-0">{title}</h2>}
            {subtitle && <p className="page-subtitle m-0">{subtitle}</p>}
          </div>
        )}

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Segmented Control 1 Baris: Harian | Mingguan | Bulanan */}
          <div className="tf-segmented self-start" role="tablist" aria-label="Tampilan Kalender">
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
                  role="tab"
                  aria-selected={active}
                  onClick={() => setView(tab.key)}
                  className={`tf-seg-btn ${active ? 'is-active' : ''}`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Right KPI Badges + Optional Create CTA */}
          <div className="flex flex-wrap items-center gap-2 md:justify-end">
            <span className="badge">Bulan Ini: {monthEventCount} agenda</span>
            <span className="badge badge-primary">
              Hari Ini: {filteredEvents.filter((ev) => eventOverlapsDate(ev, todayStr)).length} kegiatan
            </span>

            {canCreate && onCreateClick && (
              <button
                type="button"
                onClick={() => onCreateClick(selectedDate)}
                className="btn btn-primary btn-sm"
              >
                <Plus size={14} weight="bold" aria-hidden="true" />
                <span>{createLabel}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Sidebar: Mini Month + Category Checklist + Upcoming Agenda */}
        <div className="lg:col-span-4 space-y-4">
          {/* 1. Mini Monthly Calendar (Layer kv-panel --bg) */}
          <div className="kv-panel space-y-3">
            <div className="flex items-center justify-between">
              <p className="list-title m-0">
                {MONTH_NAMES[cursorMonth.month]} {cursorMonth.year}
              </p>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => shiftMiniMonth(-1)}
                  className="btn btn-ghost btn-icon btn-sm"
                  aria-label="Bulan sebelumnya"
                  title="Bulan sebelumnya"
                >
                  <CaretLeft size={16} weight="bold" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => shiftMiniMonth(1)}
                  className="btn btn-ghost btn-icon btn-sm"
                  aria-label="Bulan berikutnya"
                  title="Bulan berikutnya"
                >
                  <CaretRight size={16} weight="bold" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7">
              {WEEKDAY_SHORT.map((d) => (
                <span key={d} className="tf-mini-weekday">
                  {d}
                </span>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1 text-center">
              {miniGrid.map((cell) => {
                const isSelected = cell.dateStr === selectedDate;
                const isToday = cell.dateStr === todayStr;
                const isInWeek = view === 'weekly' && weekDateSet.has(cell.dateStr) && !isSelected;
                const evMeta = eventToneByDate.get(cell.dateStr);
                const toneCfg = evMeta ? (EVENT_TONE_CLASSES[evMeta.tone] || EVENT_TONE_CLASSES.primary) : null;

                const cellClasses = ['tf-mini-cell'];
                if (isInWeek) cellClasses.push('is-in-week');
                if (toneCfg && !isSelected) cellClasses.push(toneCfg.toneClass);
                if (isSelected) cellClasses.push('is-selected');
                else if (isToday) cellClasses.push('is-today');
                else if (!cell.inMonth) cellClasses.push('is-muted');

                return (
                  <button
                    key={cell.dateStr}
                    type="button"
                    onClick={() => selectDayAndSyncMonth(cell.dateStr)}
                    title={evMeta ? `${evMeta.count} agenda terjadwal` : undefined}
                    className={cellClasses.join(' ')}
                  >
                    <span>{cell.dayNum}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Filter Kategori (Layer kv-panel --bg, baris kontrol --surface) */}
          {categories.length > 0 && (
            <div className="kv-panel space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="list-title m-0">Kategori Agenda</h3>
                {enabledCats.size > 0 && (
                  <button
                    type="button"
                    onClick={() => setEnabledCats(new Set())}
                    className="btn btn-ghost btn-sm"
                  >
                    Tampilkan Semua
                  </button>
                )}
              </div>

              <div className="space-y-1.5">
                {categories.map((cat) => {
                  const keyUpper = String(cat.key).toUpperCase();
                  const isActive = enabledCats.size === 0 || enabledCats.has(keyUpper);
                  const toneCfg = EVENT_TONE_CLASSES[cat.tone] || EVENT_TONE_CLASSES.primary;
                  const count = (events || []).filter(
                    (e) => String(e.category || '').toUpperCase() === keyUpper
                  ).length;

                  return (
                    <button
                      key={cat.key}
                      type="button"
                      onClick={() => toggleCategory(keyUpper)}
                      className={`tf-cat-btn ${isActive ? 'is-active' : ''}`}
                    >
                      <span className="flex items-center gap-2.5 truncate">
                        <span className={`tf-cat-dot ${toneCfg.toneClass}`} />
                        <span className="truncate">{cat.label}</span>
                      </span>
                      <span className="badge">{count}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 3. Agenda Terdekat (Layer kv-panel --bg, item pakai tone-soft + border-left 3px) */}
          <div className="kv-panel space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="list-title m-0">Agenda Terdekat</h3>
              <span className="badge">{upcomingEvents.length} item</span>
            </div>

            {upcomingEvents.length === 0 ? (
              <p className="list-meta">Belum ada agenda terjadwal.</p>
            ) : (
              <div className="space-y-2">
                {upcomingEvents.map((ev) => {
                  const toneCfg = getToneStyle(ev.category);
                  const catLabel = catMetaMap[String(ev.category || '').toUpperCase()]?.label || ev.category;
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => onSelectEvent && onSelectEvent(ev)}
                      title={getEventTooltip(ev, catLabel)}
                      className={`tf-event p-3 space-y-1.5 ${toneCfg.toneClass}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={`badge ${toneCfg.badge}`}>
                          {catLabel}
                        </span>
                        <span className="tf-event__meta shrink-0">
                          {formatDateReadable(ev.startDate)}
                        </span>
                      </div>
                      <p className="tf-event__title text-xs m-0">{ev.title}</p>
                      <p className="tf-event__meta truncate m-0">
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
        <div className="lg:col-span-8 tf-panel">
          {/* Panel Header Bar */}
          <div className="tf-panel-bar">
            <h3 className="m-0 font-semibold">{mainRangeTitle}</h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => selectDayAndSyncMonth(todayStr)}
                className="btn btn-ghost btn-sm"
              >
                Hari Ini
              </button>
              <button
                type="button"
                onClick={() => shiftMainRange(-1)}
                className="btn btn-ghost btn-icon btn-sm"
                aria-label="Rentang sebelumnya"
                title="Rentang sebelumnya"
              >
                <CaretLeft size={16} weight="bold" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => shiftMainRange(1)}
                className="btn btn-ghost btn-icon btn-sm"
                aria-label="Rentang berikutnya"
                title="Rentang berikutnya"
              >
                <CaretRight size={16} weight="bold" aria-hidden="true" />
              </button>
            </div>
          </div>

          {loading ? (
            loadingFallback || (
              <div className="empty">Memuat jadwal kalender...</div>
            )
          ) : view === 'weekly' ? (
            <div className="overflow-x-auto">
              <div className="min-w-[700px]">
                {/* Weekday Header Strip */}
                <div className="tf-grid-head">
                  <div className="tf-grid-cell p-2 flex items-center justify-center list-meta font-semibold">
                    WIB
                  </div>
                  {weekDates.map((wd) => {
                    const isSelected = wd.dateStr === selectedDate;
                    return (
                      <button
                        key={wd.dateStr}
                        type="button"
                        onClick={() => selectDayAndSyncMonth(wd.dateStr)}
                        className="tf-day-btn"
                      >
                        <p className={`tf-day-num ${isSelected ? 'is-selected' : ''}`}>
                          {wd.dayNum}
                        </p>
                        <p className="list-meta mt-0.5">{wd.weekdayLabel}</p>
                      </button>
                    );
                  })}
                </div>

                {/* All-Day / Multi-Day Row */}
                {hasWeeklyAllDay && (
                  <div className="tf-allday-row">
                    <div className="tf-grid-cell p-2 flex items-center justify-center list-meta font-semibold">
                      Harian
                    </div>
                    {weekDates.map((wd) => (
                      <div key={wd.dateStr} className="tf-grid-cell p-1 space-y-1">
                        {(weeklyAllDayMap[wd.dateStr] || []).map((ev) => {
                          const toneCfg = getToneStyle(ev.category);
                          const catLabel = catMetaMap[String(ev.category || '').toUpperCase()]?.label || ev.category;
                          return (
                            <button
                              key={`${wd.dateStr}-${ev.id}`}
                              type="button"
                              onClick={() => onSelectEvent && onSelectEvent(ev)}
                              title={getEventTooltip(ev, catLabel)}
                              className={`tf-event ${toneCfg.toneClass}`}
                            >
                              <p className="tf-event__title m-0">{ev.title}</p>
                            </button>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                )}

                {/* Proportional Hourly Grid (07:00 - 17:00 WIB) */}
                <div className="grid grid-cols-8">
                  {/* Left Time Rail */}
                  <div className="tf-grid-cell">
                    {HOUR_SLOTS.map((hour) => (
                      <div
                        key={hour}
                        className="tf-hour-slot px-2 pt-1.5 list-meta font-semibold flex items-start justify-center"
                      >
                        {hour}
                      </div>
                    ))}
                  </div>

                  {/* 7 Weekday Columns with Absolutely Positioned Time Blocks */}
                  {weekDates.map((wd) => {
                    const timedDayEvents = filteredEvents.filter(
                      (ev) =>
                        eventOverlapsDate(ev, wd.dateStr) &&
                        !ev.isAllDay &&
                        Boolean(ev.startTime) &&
                        parseHourBucket(ev.startTime) !== 'OTHER'
                    );
                    const positioned = computeTimedLayout(timedDayEvents);

                    return (
                      <div key={`col-${wd.dateStr}`} className="tf-day-col">
                        {/* Background Hour Lines */}
                        {HOUR_SLOTS.map((hour) => (
                          <div key={`${wd.dateStr}-line-${hour}`} className="tf-hour-slot" />
                        ))}

                        {/* Positioned Event Blocks */}
                        {positioned.map((item) => {
                          const { ev, topPx, heightPx, col, totalCols } = item;
                          const toneCfg = getToneStyle(ev.category);
                          const catLabel = catMetaMap[String(ev.category || '').toUpperCase()]?.label || ev.category;
                          const widthPct = 100 / totalCols;
                          const leftPct = col * widthPct;
                          return (
                            <button
                              key={`${wd.dateStr}-${ev.id}`}
                              type="button"
                              onClick={() => onSelectEvent && onSelectEvent(ev)}
                              title={getEventTooltip(ev, catLabel)}
                              style={{
                                top: `${topPx + 2}px`,
                                height: `${Math.max(44, heightPx - 4)}px`,
                                left: `calc(${leftPct}% + 3px)`,
                                width: `calc(${widthPct}% - 6px)`,
                              }}
                              className={`tf-event tf-event-timed ${toneCfg.toneClass}`}
                            >
                              <p className="tf-event__title m-0">{ev.title}</p>
                              <p className="tf-event__meta whitespace-nowrap m-0">
                                {ev.startTime}–{ev.endTime || 'Selesai'}
                              </p>
                              {(ev.badge || ev.location) && heightPx >= 72 && (
                                <p className="tf-event__meta truncate m-0">{ev.badge || ev.location}</p>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>

                {/* Overflow Row for Times Outside 07:00-16:00 */}
                {hasOtherHourEvents && (
                  <div className="tf-overflow-row">
                    <div className="tf-grid-cell p-2 flex items-center justify-center list-meta font-semibold">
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
                        <div key={`other-${wd.dateStr}`} className="tf-grid-cell p-1 space-y-1">
                          {slotEvents.map((ev) => {
                            const toneCfg = getToneStyle(ev.category);
                            const catLabel = catMetaMap[String(ev.category || '').toUpperCase()]?.label || ev.category;
                            return (
                              <button
                                key={`${wd.dateStr}-${ev.id}`}
                                type="button"
                                onClick={() => onSelectEvent && onSelectEvent(ev)}
                                title={getEventTooltip(ev, catLabel)}
                                className={`tf-event ${toneCfg.toneClass}`}
                              >
                                <p className="tf-event__title m-0">{ev.title}</p>
                                <p className="tf-event__meta m-0">{ev.startTime}</p>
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
              <div className="grid grid-cols-7 text-center pb-2 mb-2">
                {WEEKDAY_SHORT.map((d) => (
                  <span key={d} className="tf-mini-weekday">{d}</span>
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
                      className={`tf-month-cell space-y-1 ${
                        isSelected ? 'is-selected' : !cell.inMonth ? 'is-outside' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className={`tf-day-num ${isSelected ? 'is-selected' : ''}`}>
                          {cell.dayNum}
                        </span>
                      </div>
                      <div className="space-y-1">
                        {dayEvents.slice(0, 3).map((ev) => {
                          const toneCfg = getToneStyle(ev.category);
                          const catLabel = catMetaMap[String(ev.category || '').toUpperCase()]?.label || ev.category;
                          return (
                            <button
                              key={`${cell.dateStr}-${ev.id}`}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectEvent && onSelectEvent(ev);
                              }}
                              title={getEventTooltip(ev, catLabel)}
                              className={`tf-event ${toneCfg.toneClass}`}
                            >
                              <span className="tf-event__title">{ev.title}</span>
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
                            className="btn btn-ghost btn-sm"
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
                <div className="empty space-y-2">
                  <p className="list-title">Tidak Ada Agenda pada Tanggal Ini</p>
                  <p className="list-meta">{emptyMessage}</p>
                </div>
              ) : (
                selectedDayEvents.map((ev) => {
                  const toneCfg = getToneStyle(ev.category);
                  const catLabel =
                    catMetaMap[String(ev.category || '').toUpperCase()]?.label || ev.category;
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => onSelectEvent && onSelectEvent(ev)}
                      title={getEventTooltip(ev, catLabel)}
                      className={`tf-event p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${toneCfg.toneClass}`}
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`badge ${toneCfg.badge}`}>
                            {catLabel}
                          </span>
                          {ev.badge && (
                            <span className="badge">{ev.badge}</span>
                          )}
                          <span className="list-meta font-semibold">
                            {ev.isAllDay
                              ? 'Sepanjang Hari'
                              : `${ev.startTime || '07:00'} – ${ev.endTime || 'Selesai'} WIB`}
                          </span>
                        </div>
                        <h4 className="list-title m-0">{ev.title}</h4>
                        {ev.description && (
                          <p className="list-meta line-clamp-2 m-0">{ev.description}</p>
                        )}
                        {ev.location && (
                          <p className="list-meta font-semibold m-0">
                            Lokasi / Kelas: {ev.location}
                          </p>
                        )}
                      </div>
                      <span className="btn btn-ghost btn-sm shrink-0">
                        <span>Detail</span>
                        <ArrowRight size={14} weight="bold" aria-hidden="true" />
                      </span>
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
