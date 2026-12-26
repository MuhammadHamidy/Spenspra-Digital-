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
    backgroundColor: '#FFFFFF',
    borderRadius: '10px',
    transition: 'border-color 120ms ease, box-shadow 120ms ease',
    '& fieldset': {
      borderColor: '#E3E1F0',
    },
    '&:hover fieldset': {
      borderColor: '#BCB2E8',
    },
    '&.Mui-focused fieldset': {
      borderColor: '#7B6FD0',
      borderWidth: '1px',
    },
  },
  '& .MuiInputLabel-root': {
    color: '#5F5B78',
    fontWeight: 600,
    fontSize: '0.875rem',
    '&.Mui-focused': {
      color: '#5B4BA8',
      fontWeight: 700,
    },
  },
  '& .MuiInputBase-input': {
    color: '#1E1B3A',
    fontWeight: 600,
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
              <SearchIcon sx={{ color: '#5B4BA8', fontSize: 20 }} />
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
            color: '#5F5B78',
            fontWeight: 600,
            fontSize: '0.875rem',
            '&.Mui-focused': { color: '#5B4BA8', fontWeight: 700 },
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
          backgroundColor: '#FFFFFF',
          borderRadius: '10px',
          fontWeight: 600,
          color: '#1E1B3A',
          '& .MuiOutlinedInput-notchedOutline': {
            borderColor: '#E3E1F0',
          },
          '&:hover .MuiOutlinedInput-notchedOutline': {
            borderColor: '#BCB2E8',
          },
          '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
            borderColor: '#7B6FD0',
            borderWidth: '1px',
          },
        }}
        {...props}
      >
        {children}
      </Select>
    </FormControl>
  );
}
