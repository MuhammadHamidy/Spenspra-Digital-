'use client';

export default function ConfirmModal({
  open,
  isOpen,
  title = 'Konfirmasi Penghapusan',
  message = 'Apakah Anda yakin ingin menghapus data ini? Tindakan ini tidak dapat dibatalkan.',
  confirmText = 'Hapus',
  cancelText = 'Batal',
  isDanger = true,
  isLoading = false,
  onCancel,
  onConfirm,
}) {
  const visible = Boolean(open ?? isOpen);
  if (!visible) return null;

  return (
    <div
      className="fixed inset-0 z-[120] grid place-items-center bg-[#1E1B3A]/45 p-4 backdrop-blur-sm overflow-y-auto"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isLoading) onCancel?.();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="kesiswaan-confirm-title"
        aria-describedby="kesiswaan-confirm-description"
        tabIndex={-1}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && !isLoading) onCancel?.();
        }}
        className="w-full max-w-md rounded-3xl border border-[#E6E3F3] bg-white p-6 shadow-[0_24px_60px_rgba(79,67,153,0.2)] my-auto"
      >
        <div
          className={`mb-4 grid h-12 w-12 place-items-center rounded-2xl text-xl ${
            isDanger ? 'bg-[#FCE7EC] text-[#D64F5E]' : 'bg-[#EDEAF5] text-[#4B3B78]'
          }`}
          aria-hidden="true"
        >
          !
        </div>
        <h2 id="kesiswaan-confirm-title" className="text-lg font-bold text-[#1E1B3A]">
          {title}
        </h2>
        <p id="kesiswaan-confirm-description" className="mt-2 text-sm leading-6 text-[#4A4766]">
          {message}
        </p>
        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            autoFocus
            disabled={isLoading}
            onClick={onCancel}
            className="min-h-11 rounded-full border border-[#E6E3F3] bg-white px-5 text-sm font-semibold text-[#4A4766] transition-colors hover:bg-[#F5F3FF] disabled:opacity-50 cursor-pointer"
          >
            {cancelText}
          </button>
          <button
            type="button"
            disabled={isLoading}
            onClick={onConfirm}
            className={`min-h-11 rounded-full px-5 text-sm font-semibold text-white transition-colors disabled:opacity-50 cursor-pointer ${
              isDanger ? 'bg-[#D64F5E] hover:bg-[#B93F4D]' : 'bg-[#4B3B78] hover:bg-[#3D2E66]'
            }`}
          >
            {confirmText}
          </button>
        </div>
      </section>
    </div>
  );
}
