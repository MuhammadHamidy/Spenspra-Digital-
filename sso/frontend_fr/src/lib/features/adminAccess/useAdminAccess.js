'use client';

import { useState, useEffect, useCallback } from 'react';
import { adminAccessApi } from './adminAccessApi';
import { tokenStorage } from '@/lib/common/tokenStorage';

const INTERNAL_ERAPOR_SUB_MENUS = [
  { code: 'rapor_teachers', label: 'Data Guru & Walas', href: '/admin/erapor/teachers', target_app: 'sso' },
  { code: 'rapor_classes', label: 'Pengampu Mata Pelajaran', href: '/admin/erapor/schedule', target_app: 'sso' },
  { code: 'rapor_courses', label: 'Mata Pelajaran Rapor', href: '/admin/erapor/subjects', target_app: 'sso' },
  { code: 'rapor_monitoring_teachers', label: 'Progres Nilai & Tenggat Guru', href: '/admin/erapor/monitoring?tab=TEACHERS', target_app: 'sso' },
  { code: 'rapor_monitoring_matrix', label: 'Matriks Kelengkapan Rombel', href: '/admin/erapor/monitoring?tab=MATRIX', target_app: 'sso' },
  { code: 'rapor_monitoring_endorsements', label: 'Pengesahan Rapor Kepala Sekolah', href: '/admin/erapor/monitoring?tab=ENDORSEMENTS', target_app: 'sso' },
  { code: 'rapor_komponen', label: 'Nilai Akhir Komponen', href: '/admin/erapor/komponen', target_app: 'sso' },
  { code: 'rapor_walas', label: 'Rekapitulasi Nilai Walas', href: '/admin/erapor/wali-kelas', target_app: 'sso' },
  { code: 'rapor_backup', label: 'Backup & Restore Data', href: '/admin/erapor/backup', target_app: 'sso' },
];

function normalizeAdminAccessMenus(data) {
  if (!data || !Array.isArray(data.menus)) return data;
  return {
    ...data,
    menus: data.menus.map((mod) => {
      if (mod?.code === 'akademik_rapor') {
        return {
          ...mod,
          label: 'Pengelolaan e-Rapor',
          description:
            'Kelola data guru & walas, pengampu mata pelajaran, mapel rapor, monitoring progres & kunci rapor, nilai akhir komponen, rekapitulasi walas, dan backup data.',
          sub_menus: INTERNAL_ERAPOR_SUB_MENUS,
        };
      }
      if (mod?.code === 'kurikulum_presensi' && Array.isArray(mod.sub_menus)) {
        return {
          ...mod,
          sub_menus: mod.sub_menus.map((sub) =>
            sub?.target_app === 'rapor' ? { ...sub, target_app: 'kesiswaan' } : sub
          ),
        };
      }
      if (mod?.code === 'kesiswaan_bk' && Array.isArray(mod.sub_menus)) {
        return {
          ...mod,
          sub_menus: mod.sub_menus.map((sub) =>
            typeof sub?.href === 'string' && sub.href.startsWith('/tatib')
              ? { ...sub, href: sub.href.replace(/^\/tatib/, '/ketertiban') }
              : sub
          ),
        };
      }
      return mod;
    }),
  };
}

export function useAdminAccess(user) {
  const [access, setAccess] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const userId = user?.id || '';

  const refresh = useCallback(async () => {
    const token = tokenStorage.getToken();
    if (!token || !userId) {
      setAccess(null);
      return null;
    }
    setLoading(true);
    setError(null);
    try {
      const rawData = await adminAccessApi.getMyAccess();
      const data = normalizeAdminAccessMenus(rawData);
      setAccess(data);
      return data;
    } catch (err) {
      setError(err?.message || 'Gagal memuat hak akses admin');
      return null;
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const hasModule = useCallback(
    (moduleCode) => {
      if (access?.is_super_admin) return true;
      return Boolean(
        (access?.permissions || []).some((p) => p.module_code === moduleCode && p.can_view)
      );
    },
    [access]
  );

  const canEdit = useCallback(
    (moduleCode) => {
      if (access?.is_super_admin) return true;
      return Boolean(
        (access?.permissions || []).some((p) => p.module_code === moduleCode && p.can_edit)
      );
    },
    [access]
  );

  return { access, loading, error, refresh, hasModule, canEdit };
}
