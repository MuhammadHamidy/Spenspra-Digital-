'use client';

import React from 'react';
import TextField from '@mui/material/TextField';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import Select from '@mui/material/Select';
import InputAdornment from '@mui/material/InputAdornment';
import SearchIcon from '@mui/icons-material/Search';
import { styled } from '@mui/material/styles';

export const StyledTextField = styled(TextField)(() => ({
  '& .MuiOutlinedInput-root': {
    backgroundColor: 'var(--surface)',
    borderRadius: 'var(--radius-control)',
    fontFamily: 'var(--font)',
    transition: 'all 0.15s ease',
    '& fieldset': {
      borderColor: 'var(--border-strong)',
    },
    '&:hover fieldset': {
      borderColor: 'var(--text-muted)',
    },
    '&.Mui-focused fieldset': {
      borderColor: 'var(--primary)',
      borderWidth: '1.5px',
    },
  },
  '& .MuiInputLabel-root': {
    color: 'var(--text-muted)',
    fontFamily: 'var(--font)',
    fontWeight: 500,
    fontSize: '0.875rem',
    '&.Mui-focused': {
      color: 'var(--primary)',
      fontWeight: 600,
    },
  },
  '& .MuiInputBase-input': {
    color: 'var(--text)',
    fontFamily: 'var(--font)',
    fontWeight: 500,
    fontSize: '0.875rem',
  },
}));

export function MuiSearchInput({
  value,
  onChange,
  placeholder = 'Cari...',
  className = '',
  size = 'small',
  ...props
}) {
  return (
    <StyledTextField
      variant="outlined"
      size={size}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      className={className}
      slotProps={{
        input: {
          startAdornment: (
            <InputAdornment position="start">
              <SearchIcon sx={{ color: 'var(--text-muted)', fontSize: 18 }} />
            </InputAdornment>
          ),
        },
      }}
      {...props}
    />
  );
}

export function MuiSelectField({
  label,
  value,
  onChange,
  children,
  size = 'small',
  fullWidth = true,
  className = '',
  ...props
}) {
  return (
    <FormControl fullWidth={fullWidth} size={size} className={className}>
      {label && (
        <InputLabel
          sx={{
            color: 'var(--text-muted)',
            fontFamily: 'var(--font)',
            fontWeight: 500,
            fontSize: '0.875rem',
            '&.Mui-focused': { color: 'var(--primary)', fontWeight: 600 },
          }}
        >
          {label}
        </InputLabel>
      )}
      <Select
        value={value}
        label={label}
        onChange={onChange}
        sx={{
          backgroundColor: 'var(--surface)',
          borderRadius: 'var(--radius-control)',
          fontFamily: 'var(--font)',
          fontWeight: 500,
          color: 'var(--text)',
          '& .MuiOutlinedInput-notchedOutline': {
            borderColor: 'var(--border-strong)',
          },
          '&:hover .MuiOutlinedInput-notchedOutline': {
            borderColor: 'var(--text-muted)',
          },
          '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
            borderColor: 'var(--primary)',
            borderWidth: '1.5px',
          },
        }}
        {...props}
      >
        {children}
      </Select>
    </FormControl>
  );
}
