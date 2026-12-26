'use client';

export default function LoadingSkeleton({ label }) {
  return (
    <div className="card" role="status" aria-live="polite" aria-busy="true">
      <p className="card-subtitle">{label || 'Memuat data...'}</p>
      <div aria-hidden="true" className="mt-4 flex flex-col gap-3">
        <div className="skeleton h-8 w-2/5" />
        <div className="stats-grid">
          <div className="skeleton h-20" />
          <div className="skeleton h-20" />
          <div className="skeleton h-20" />
        </div>
        <div className="skeleton h-32" />
      </div>
    </div>
  );
}
