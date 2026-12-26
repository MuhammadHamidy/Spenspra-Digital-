'use client';

import React, { useEffect } from 'react';
import { ArrowRight } from '@phosphor-icons/react';
import { PageBackgroundDecor } from '@/components/MotionPrimitives';
import { Badge, Button, Panel, Tile } from '@/components/ui';
import { redirectToSsoLogin } from '@/lib/features/beranda/ssoHelper';

export default function LoginPage() {
  useEffect(() => {
    redirectToSsoLogin();
  }, []);

  return (
    <div className="callback-page w-full">
      <PageBackgroundDecor />
      <Panel className="callback-card">
        <div className="shell-brand-logo">
          <img
            src="/image/new_logo_prambon.png"
            alt="SMPN 1 Prambon"
            className="h-full w-full object-contain"
          />
        </div>
        <Badge category="perpus">Single Sign-On</Badge>
        <h2 className="card-title m-0">
          Mengalihkan ke Portal SSO SMPN 1 Prambon...
        </h2>
        <Tile category="akademik" className="w-full flex items-center gap-3 text-left">
          <span className="spinner shrink-0 text-[var(--primary)]" aria-hidden="true" />
          <p className="list-meta m-0">
            Autentikasi pustakawan dan staf perpustakaan sekarang terpusat melalui Single Sign-On (SSO).
          </p>
        </Tile>
        <Button
          type="button"
          variant="primary"
          onClick={() => redirectToSsoLogin()}
          endIcon={<ArrowRight size={16} weight="bold" aria-hidden="true" />}
        >
          Klik di sini jika tidak beralih otomatis
        </Button>
      </Panel>
    </div>
  );
}
