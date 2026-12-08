'use client';

export default function LoadingSkeleton({ label }) {
  return (
    <div
      className="kesiswaan-page mx-auto w-full max-w-5xl rounded-3xl border border-[#E6E3F3] bg-white p-6 shadow-[0_8px_24px_rgba(79,67,153,0.08)] sm:p-8"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <p className="text-sm font-semibold text-[#4A4766]">{label}</p>
      <div aria-hidden="true" className="mt-6 space-y-4">
        <div className="kesiswaan-skeleton h-8 w-2/5 rounded-full" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="kesiswaan-skeleton h-24 rounded-2xl" />
          <div className="kesiswaan-skeleton h-24 rounded-2xl" />
          <div className="kesiswaan-skeleton h-24 rounded-2xl" />
        </div>
        <div className="kesiswaan-skeleton h-36 rounded-2xl" />
      </div>
    </div>
  );
}
