'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpenText,
  CalendarCheck,
  FolderOpen,
  IdentificationCard,
  ShieldCheck,
} from '@phosphor-icons/react';
import { useAuth } from '@/lib/features/auth/presentation/useAuth';
import { useAdminAccess } from '@/lib/features/adminAccess/useAdminAccess';
import { resolveAdminMenuHref } from '@/lib/features/adminAccess/crossAppUrl';
import { accountApiAdapter } from '@/lib/features/auth/infrastructure/accountApiAdapter';
import {
  Badge,
  Button,
  PageHeader,
  Panel,
  Tile,
  getCategoryTone,
} from '@/components/ui';

const HIDDEN_ADMIN_MENU_CODES = new Set(['cbt_proktor', 'perpus_literasi']);

const MODULE_ICONS = {
  sso_identity: IdentificationCard,
  akademik_rapor: BookOpenText,
  kurikulum_presensi: CalendarCheck,
  kesiswaan_bk: ShieldCheck,
};

function AdminHubContent() {
  const searchParams = useSearchParams();
  const focusSection = searchParams?.get('section') || '';
  const { user } = useAuth();
  const { access, loading, error, refresh } = useAdminAccess(user);
  const [period, setPeriod] = useState(null);

  useEffect(() => {
    accountApiAdapter.getAcademicPeriod().then((p) => {
      if (p) setPeriod(p);
    }).catch(() => {});
  }, []);

  const permByCode = {};
  (access?.permissions || []).forEach((p) => {
    permByCode[p.module_code] = p;
  });

  const menus = (Array.isArray(access?.menus) ? access.menus : []).filter(
    (mod) => !HIDDEN_ADMIN_MENU_CODES.has(mod?.code)
  );

  return (
    <div className="page space-y-6">
      <PageHeader
        badge="Admin Sekolah"
        category="admin"
        metaBadges={
          period?.year
            ? [
                {
                  label: `T.A ${period.year} · Semester ${period.semester || 'AKTIF'}`,
                  category: 'data',
                },
              ]
            : []
        }
        title="Administrasi Sekolah Spenspra"
        keyword="Spenspra"
        subtitle={`Kelola data pusat dan buka layanan sekolah dari satu akun Admin Sekolah (${menus.length} modul tersedia).`}
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={refresh}
            loading={loading}
          >
            {loading ? 'Memuat...' : 'Segarkan Data'}
          </Button>
        }
      />

      {error && (
        <div className="alert alert-danger">
          <span>{error}</span>
          <Button
            variant="secondary"
            size="sm"
            onClick={refresh}
            className="shrink-0"
          >
            Coba Lagi
          </Button>
        </div>
      )}

      {loading && menus.length === 0 ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="skeleton h-48" />
          ))}
        </div>
      ) : menus.length === 0 ? (
        <div className="empty space-y-1">
          <h2 className="card-title">Modul Administrasi Belum Tersedia</h2>
          <p className="card-subtitle max-w-md mx-auto">
            Tidak ada modul administrasi yang dapat ditampilkan untuk akun ini.
          </p>
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {menus.map((mod) => {
            const perm = permByCode[mod.code];
            const isHighlighted = focusSection && focusSection === mod.code;
            const modTone = getCategoryTone(mod.code, mod.tone || 'primary');
            const IconComp = MODULE_ICONS[mod.code] || FolderOpen;

            return (
              <Panel
                key={mod.code}
                title={mod.label}
                subtitle={mod.description}
                icon={<IconComp size={20} weight="duotone" />}
                badges={
                  <>
                    <Badge tone={modTone}>{mod.category}</Badge>
                    {isHighlighted && <Badge tone="primary">Aktif</Badge>}
                    {perm && (
                      <Badge category="data">
                        {perm.source === 'ROLE' ? 'Role Default' : 'Delegasi Khusus'}
                      </Badge>
                    )}
                  </>
                }
                className="flex flex-col justify-between"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {(mod.sub_menus || []).map((sub) => {
                    const resolved = resolveAdminMenuHref(sub, user);
                    const subTone = getCategoryTone(
                      sub.code,
                      sub.target_app && sub.target_app !== 'sso'
                        ? getCategoryTone(sub.target_app, modTone)
                        : modTone
                    );

                    return (
                      <Tile
                        key={sub.code}
                        tone={subTone}
                        href={resolved.href}
                        external={resolved.external}
                        interactive
                        className="flex items-center justify-between gap-2 p-3.5"
                      >
                        <span className="list-title truncate">{sub.label}</span>
                        {resolved.external ? (
                          <ArrowUpRight size={14} weight="bold" className="shrink-0 text-[var(--tone)]" aria-hidden="true" />
                        ) : sub.badge ? (
                          <Badge category="perhatian" className="shrink-0">
                            {sub.badge}
                          </Badge>
                        ) : (
                          <ArrowRight size={14} weight="bold" className="shrink-0 text-[var(--tone)]" aria-hidden="true" />
                        )}
                      </Tile>
                    );
                  })}
                </div>

                {/* Permission indicators */}
                {perm && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-2">
                    <span className="list-meta mr-1">Hak Akses:</span>
                    {[
                      ['can_view', 'Lihat'],
                      ['can_create', 'Tambah'],
                      ['can_edit', 'Ubah'],
                      ['can_delete', 'Hapus'],
                    ].map(([key, label]) => (
                      <Badge
                        key={key}
                        tone={perm[key] ? 'success' : 'primary'}
                      >
                        {label}
                      </Badge>
                    ))}
                  </div>
                )}
              </Panel>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function AdminHubPage() {
  return (
    <Suspense
      fallback={
        <div className="page">
          <div className="empty">Memuat Admin Hub...</div>
        </div>
      }
    >
      <AdminHubContent />
    </Suspense>
  );
}
