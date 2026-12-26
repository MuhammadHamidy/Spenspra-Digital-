'use client';

import React from 'react';

const T = {
  primary: '#5B4BA8',
  info: '#2563A8',
  warning: '#A66300',
  text: '#1E1B3A',
  muted: '#5F5B78',
  border: '#E3E1F0',
  track: '#EFEDF8',
};

function StateMessage({ loading, error, onRetry, emptyText }) {
  if (loading) {
    return (
      <div className="space-y-2.5 py-4" aria-label="Memuat grafik">
        <div className="h-4 w-3/4 rounded-md animate-pulse" style={{ background: T.track }} />
        <div className="h-4 w-full rounded-md animate-pulse" style={{ background: T.track }} />
        <div className="h-4 w-2/3 rounded-md animate-pulse" style={{ background: T.track }} />
      </div>
    );
  }
  if (error) {
    return (
      <div className="py-5 text-center space-y-2">
        <p className="text-xs m-0" style={{ color: '#B42318' }}>{error}</p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer"
            style={{ background: '#FFFFFF', border: `1px solid ${T.border}`, color: T.primary }}
          >
            Coba lagi
          </button>
        )}
      </div>
    );
  }
  return (
    <div className="py-8 text-center">
      <p className="text-xs m-0" style={{ color: T.muted }}>{emptyText || 'Belum ada data'}</p>
    </div>
  );
}

/**
 * Grafik batang vertikal kehadiran siswa 5 hari sekolah terakhir.
 */
export function AttendanceBarChart({ data = [], loading, error, onRetry }) {
  if (loading || error || !Array.isArray(data) || data.length === 0) {
    return <StateMessage loading={loading} error={error} onRetry={onRetry} emptyText="Belum ada data" />;
  }

  return (
    <div className="pt-2">
      <div className="grid gap-3 items-end" style={{ gridTemplateColumns: `repeat(${data.length}, minmax(0, 1fr))`, height: '164px' }}>
        {data.map((d) => {
          const pct = Math.max(0, Math.min(100, Number(d.percent) || 0));
          const barH = Math.max(10, Math.round((pct / 100) * 116));
          return (
            <div key={d.date || d.day_label} className="flex flex-col items-center justify-end h-full gap-1.5 min-w-0">
              <span className="text-[11px] font-semibold tabular-nums" style={{ color: T.text }}>
                {Math.round(pct)}%
              </span>
              <div
                title={`${d.day_label} (${d.date}): ${pct}% (${d.present_count}/${d.total_count})`}
                className="w-full max-w-[78px] rounded-t-md transition-all"
                style={{ height: `${barH}px`, background: T.primary }}
              />
              <span className="text-[11px]" style={{ color: T.muted }}>
                {d.day_label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Grafik batang horizontal untuk kelengkapan perangkat ajar per mapel atau rata-rata CBT per tingkat.
 */
export function HorizontalBarList({
  items = [],
  maxValue = 100,
  unit = '%',
  colorMode = 'curriculum', // 'curriculum' | 'cbt'
  footerText,
  loading,
  error,
  onRetry,
}) {
  if (loading || error || !Array.isArray(items) || items.length === 0) {
    return <StateMessage loading={loading} error={error} onRetry={onRetry} emptyText="Belum ada data" />;
  }

  return (
    <div className="space-y-3 pt-1">
      {items.map((item) => {
        const val = Math.max(0, Math.min(maxValue, Number(item.value) || 0));
        const widthPct = maxValue > 0 ? Math.max(3, (val / maxValue) * 100) : 0;
        const barColor =
          colorMode === 'cbt'
            ? T.info
            : val >= 75
              ? T.primary
              : T.warning;

        return (
          <div key={item.label} className="grid grid-cols-[110px_1fr_44px] sm:grid-cols-[126px_1fr_48px] items-center gap-3">
            <span className="text-xs truncate" style={{ color: T.text }} title={item.label}>
              {item.label}
            </span>
            <div className="h-2.5 rounded-full overflow-hidden" style={{ background: T.track }}>
              <div
                className="h-full rounded-full transition-all"
                style={{ width: `${widthPct}%`, background: barColor }}
              />
            </div>
            <span className="text-xs font-medium text-right tabular-nums" style={{ color: T.text }}>
              {unit === '%' ? `${Math.round(val)}%` : Math.round(val)}
            </span>
          </div>
        );
      })}
      {footerText && (
        <p className="text-[11px] m-0 pt-1" style={{ color: T.muted }}>
          {footerText}
        </p>
      )}
    </div>
  );
}

/**
 * Grafik garis kunjungan perpustakaan per bulan (SVG responsif).
 */
export function MonthlyVisitsLineChart({ data = [], loading, error, onRetry }) {
  const hasAnyVisits = Array.isArray(data) && data.some((d) => Number(d.visits) > 0);
  if (loading || error || !hasAnyVisits) {
    return <StateMessage loading={loading} error={error} onRetry={onRetry} emptyText="Belum ada data" />;
  }

  const width = 460;
  const height = 160;
  const padX = 28;
  const padTop = 26;
  const padBot = 30;
  const maxVal = Math.max(...data.map((d) => Number(d.visits) || 0), 1);
  const stepX = data.length > 1 ? (width - padX * 2) / (data.length - 1) : 0;

  const points = data.map((d, idx) => {
    const val = Number(d.visits) || 0;
    const x = data.length > 1 ? padX + idx * stepX : width / 2;
    const y = padTop + (1 - val / maxVal) * (height - padTop - padBot);
    const shortMonth = String(d.month || '').split(' ')[0].slice(0, 3);
    return { x, y, val, label: shortMonth || '-' };
  });

  const polyline = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  return (
    <div className="w-full pt-1">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto block"
        role="img"
        aria-label="Grafik kunjungan perpustakaan per bulan"
      >
        {[0, 0.5, 1].map((ratio) => {
          const gy = padTop + ratio * (height - padTop - padBot);
          return (
            <line
              key={ratio}
              x1={padX - 8}
              x2={width - padX + 8}
              y1={gy}
              y2={gy}
              stroke="#ECEAF5"
              strokeWidth="1"
            />
          );
        })}
        <polyline
          fill="none"
          stroke={T.primary}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={polyline}
        />
        {points.map((p, i) => (
          <g key={`${p.label}-${i}`}>
            <circle cx={p.x} cy={p.y} r="3.5" fill={T.primary} />
            <text
              x={p.x}
              y={p.y - 9}
              textAnchor="middle"
              fontSize="10.5"
              fontWeight="500"
              fill={T.text}
            >
              {p.val}
            </text>
            <text
              x={p.x}
              y={height - 10}
              textAnchor="middle"
              fontSize="10.5"
              fill={T.muted}
            >
              {p.label}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
