// Design System Color Palette & Theme Tokens (selaras dengan design-system.css)
export const themeColors = {
  primary: {
    DEFAULT: 'var(--primary)',
    hover: 'var(--primary-hover)',
    focus: 'var(--primary-soft)',
    text: 'var(--surface)',
  },
  status: {
    hadir: {
      bg: 'var(--success-soft)',
      border: 'var(--success)',
      fg: 'var(--success)',
    },
    terlambat: {
      bg: 'var(--warning-soft)',
      border: 'var(--warning)',
      fg: 'var(--warning)',
    },
    alpha: {
      bg: 'var(--danger-soft)',
      border: 'var(--danger)',
      fg: 'var(--danger)',
    },
    sakit: {
      bg: 'var(--info-soft)',
      border: 'var(--info)',
      fg: 'var(--info)',
    },
    izin: {
      bg: 'var(--primary-soft)',
      border: 'var(--primary)',
      fg: 'var(--primary)',
    },
  },
  neutral: {
    bgApp: 'var(--bg)',
    bgSurface: 'var(--surface)',
    bgSurfaceHover: 'var(--primary-soft)',
    borderSubtle: 'var(--border)',
    borderStrong: 'var(--border-strong)',
    textPrimary: 'var(--text)',
    textSecondary: 'var(--text-muted)',
    textMuted: 'var(--text-muted)',
  },
  shadow: {
    modal: 'var(--shadow-modal)',
  },
};
