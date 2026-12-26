import React from 'react';

export const THEME_PALETTE = {
  bgApp: '#F3F2FC',
  bgSurface: '#FFFFFF',
  borderSubtle: '#E3E1F0',
  borderStrong: '#C9C5E0',
  textPrimary: '#1E1B3A',
  textSecondary: '#5F5B78',
  primary: '#5B4BA8',
  primaryHover: '#4A3C8F',
  primarySoft: '#EDEAF9',
  success: '#12714A',
  warning: '#8F5300',
  danger: '#C4161C',
};

export function RoleThemeBadge({ role }) {
  const roleUpper = (role || 'GURU').toUpperCase();
  if (roleUpper === 'ADMIN') {
    return <span className="badge badge-primary">Admin</span>;
  }
  return <span className="badge">Guru</span>;
}
