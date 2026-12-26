'use client';

import React, { useEffect } from 'react';
import { useAuth } from '@/lib/features/auth/presentation/useAuth';
import { getRole } from '@/lib/access/portalAccess';
import { tokenStorage } from '@/lib/common/tokenStorage';
import { getDynamicAppUrl } from '@/lib/common/urlHelper';
import { Panel } from '@/components/ui';

export default function DashboardPage() {
  const { user, loading } = useAuth();
  const role = getRole(user);
  const isAdmin = role === 'ADMIN';

  useEffect(() => {
    if (loading) return;

    if (!user) {
      window.location.replace('/login');
      return;
    }

    if (isAdmin) {
      window.location.replace('/superadmin');
      return;
    }

    const token = tokenStorage.getToken() || 'sso-session-token';
    const isEducator = ['GURU', 'WALI_KELAS', 'PENDIDIK', 'KEPALA_SEKOLAH', 'TENDIK'].includes(role);
    const isSiswa = role.includes('SISWA');
    const belajarRole = isSiswa ? 'SISWA' : 'GURU';

    const userPayload = {
      id: user?.id || user?.person_id || 'user-1',
      username: user?.username || '',
      fullName: user?.fullName || user?.full_name || '',
      roleName: belajarRole,
      peran: belajarRole,
      nimNip: user?.nimNip || user?.nip || user?.nisn || '',
      className: user?.className || user?.kelas || '',
      courseNames: user?.courseNames || user?.course_names || user?.courses || [],
      courseIds: user?.courseIds || user?.course_ids || [],
      classCodes: user?.classCodes || user?.class_codes || user?.classes || [],
      classIds: user?.classIds || user?.class_ids || [],
    };
    const encodedUser = typeof window !== 'undefined' ? btoa(unescape(encodeURIComponent(JSON.stringify(userPayload)))) : '';
    const belajarBaseUrl = getDynamicAppUrl(process.env.NEXT_PUBLIC_ELEARNING_URL || process.env.NEXT_PUBLIC_BELAJAR_URL, 'belajar');
    window.location.replace(`${belajarBaseUrl}/sso/callback?access_token=${encodeURIComponent(token)}&institution_id=smpn1prambon&sub=${encodeURIComponent(user?.id || '')}&user=${encodedUser}`);
  }, [user, loading, isAdmin, role]);

  return (
    <div className="page items-center justify-center min-h-[60vh]">
      <Panel className="callback-card">
        <span className="spinner" />
        <p className="list-meta">Mengarahkan langsung ke Spenspra Belajar...</p>
      </Panel>
    </div>
  );
}
