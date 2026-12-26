'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/features/auth/presentation/useAuth';
import ConfirmModal from './ConfirmModal';

export default function PortalAccountActions() {
  const { logout } = useAuth();
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);

  return (
    <>
      <div className="actions">
        <Link href="/profile" className="btn btn-secondary btn-sm">
          Profil akun
        </Link>
        <button
          type="button"
          onClick={() => setLogoutConfirmOpen(true)}
          className="btn btn-danger btn-sm"
        >
          Keluar
        </button>
      </div>
      <ConfirmModal
        isOpen={logoutConfirmOpen}
        title="Konfirmasi Keluar Sesi"
        message="Keluar dari sesi portal SSO SMPN 1 Prambon? Seluruh sesi aktif pada layanan sekolah akan diakhiri secara aman."
        confirmText="Ya, Keluar Sesi"
        cancelText="Batal"
        isDanger
        onConfirm={logout}
        onCancel={() => setLogoutConfirmOpen(false)}
      />
    </>
  );
}
