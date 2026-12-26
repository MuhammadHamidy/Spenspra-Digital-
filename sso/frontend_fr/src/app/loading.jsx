export default function Loading() {
  return (
    <div className="page space-y-4" role="status" aria-live="polite" aria-label="Memuat halaman">
      <div className="fixed top-0 left-0 right-0 z-50 h-0.5 overflow-hidden bg-[var(--primary-soft)]">
        <div className="h-full w-1/3 animate-pulse bg-[var(--primary)]" />
      </div>

      <div className="panel flex items-center gap-3">
        <span
          className="inline-block h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-[var(--primary)] border-t-transparent"
          aria-hidden="true"
        />
        <div className="min-w-0 space-y-1">
          <p className="list-title m-0">Memuat halaman...</p>
          <p className="hint m-0">Menyiapkan komponen dan data layanan.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="panel h-24 animate-pulse bg-[var(--surface)]" />
        <div className="panel h-24 animate-pulse bg-[var(--surface)]" />
        <div className="panel h-24 animate-pulse bg-[var(--surface)]" />
      </div>
    </div>
  );
}
