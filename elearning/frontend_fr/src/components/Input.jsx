'use client';

import React from 'react';

export default function Input({
  label,
  id,
  type = 'text',
  placeholder,
  value,
  onChange,
  error,
  helperText,
  required = false,
  disabled = false,
  startIcon,
  endIcon,
  className = '',
  ...props
}) {
  const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);
  const descriptionId = inputId ? `${inputId}-description` : undefined;

  return (
    <div className={`field ${error ? 'is-invalid' : ''}`.trim()}>
      {label && (
        <label htmlFor={inputId} className={`label ${required ? 'required' : ''}`.trim()}>
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        {startIcon && (
          <span className="absolute left-3 pointer-events-none flex items-center text-muted">
            {startIcon}
          </span>
        )}
        <input
          id={inputId}
          type={type}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          disabled={disabled}
          required={required}
          aria-invalid={Boolean(error)}
          aria-describedby={error || helperText ? descriptionId : undefined}
          className={`input ${error ? 'is-invalid' : ''} ${startIcon ? 'pl-10' : ''} ${endIcon ? 'pr-10' : ''} ${className}`.trim()}
          {...props}
        />
        {endIcon && (
          <span className="absolute right-3 flex items-center">
            {endIcon}
          </span>
        )}
      </div>
      {error && (
        <span id={descriptionId} role="alert" className="error">
          {error}
        </span>
      )}
      {!error && helperText && (
        <span id={descriptionId} className="hint">
          {helperText}
        </span>
      )}
    </div>
  );
}
