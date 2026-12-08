'use client';

import React from 'react';

export default function Button({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  loading = false,
  disabled = false,
  startIcon,
  endIcon,
  type = 'button',
  onClick,
  ...props
}) {
  const sizeClasses =
    {
      xs: 'min-h-11 px-3 text-xs rounded-full gap-1',
      sm: 'min-h-11 px-3.5 text-xs rounded-full gap-1.5',
      md: 'min-h-11 px-4 text-sm rounded-full gap-2',
      lg: 'min-h-12 px-5 text-base rounded-full gap-2.5',
    }[size] || 'min-h-11 px-4 text-sm rounded-full gap-2';

  const variantClasses =
    {
      primary:
        'bg-primary-700 text-white hover:bg-primary-800 border border-primary-800/50 shadow-sm font-bold',
      secondary:
        'bg-white text-primary-700 border border-primary-100 hover:border-primary-300 hover:bg-primary-50 shadow-xs font-bold',
      outline:
        'bg-white text-primary-700 border border-primary-100 hover:border-primary-300 hover:bg-primary-50 shadow-xs font-bold',
      accent:
        'bg-accent-500 text-neutral-1000 hover:bg-accent-700 border border-accent-700/70 shadow-sm font-bold',
      gold:
        'bg-accent-500 text-neutral-1000 hover:bg-accent-700 border border-accent-700/70 shadow-sm font-bold',
      success:
        'bg-success-500 text-white hover:bg-success-800 border border-success-800/50 shadow-sm font-bold',
      danger:
        'bg-danger-500 text-white hover:bg-danger-800 border border-danger-800/50 shadow-sm font-bold',
      ghost:
        'bg-transparent text-neutral-800 hover:bg-neutral-100 border border-transparent font-semibold',
    }[variant] || 'bg-primary-700 text-white hover:bg-primary-800 border border-primary-800/50 shadow-sm font-bold';

  return (
    <button
      type={type}
      disabled={disabled || loading}
      onClick={onClick}
      className={`inline-flex items-center justify-center font-bold transition-all duration-150 select-none cursor-pointer focus:outline-none disabled:opacity-50 disabled:pointer-events-none ${variantClasses} ${sizeClasses} ${className}`}
      {...props}
    >
      {loading && (
        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
      )}
      {!loading && startIcon}
      <span>{children}</span>
      {!loading && endIcon}
    </button>
  );
}
