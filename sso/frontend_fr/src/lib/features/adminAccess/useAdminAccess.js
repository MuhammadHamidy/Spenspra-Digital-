'use client';

import { useState, useEffect, useCallback } from 'react';
import { adminAccessApi } from './adminAccessApi';
import { tokenStorage } from '@/lib/common/tokenStorage';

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
      const data = await adminAccessApi.getMyAccess();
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
