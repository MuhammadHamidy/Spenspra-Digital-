'use client';

import React, { useEffect, useState, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/features/auth/presentation/useAuth';
import { useAdminAccess } from '@/lib/features/adminAccess/useAdminAccess';
import { resolveAdminMenuHref } from '@/lib/features/adminAccess/crossAppUrl';
import { accountApiAdapter } from '@/lib/features/auth/infrastructure/accountApiAdapter';
import Button from '@/components/Button';

const TONE_BADGE = {
  primary: 'bg-primary-100 text-primary-800 border-primary-300',
  secondary: 'bg-secondary-100 text-secondary-1000 border-secondary-300',
  accent: 'bg-accent-100 text-accent-1000 border-accent-300',
  success: 'bg-success-50 text-success-800 border-success-300',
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

  const menus = Array.isArray(access?.menus) ? access.menus : [];

  return (
    <div className="space-y-6">
      {/* Header Hub */}
      <div className="rounded-xl border border-neutral-300 bg-white p-6 shadow-sm flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center px-3 py-0.5 rounded-full text-xs font-semibold bg-primary-100 text-primary-800">
              {access?.is_super_admin ? 'Super Administrator' : 'Admin Sub-Bagian'}
            </span>
            {period?.year && (
              <span className="inline-flex items-center px-3 py-0.5 rounded-full text-xs font-semibold bg-secondary-100 text-secondary-1000">
                T.A {period.year} · Semester {period.semester || 'AKTIF'}
              </span>
            )}
          </div>
          <h1 className="text-2xl sm:text-[28px] font-bold text-neutral-1000 tracking-tight">
            Unified Admin Hub Spenspra
          </h1>
          <p className="text-sm text-neutral-700">
            Kelola seluruh sub-bagian administrasi sekolah dari satu pintu sesuai izin akses Anda ({menus.length} modul aktif).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Button variant="outline" size="sm" onClick={refresh} disabled={loading}>
            {loading ? 'Memuat...' : 'Segarkan Izin'}
          </Button>
          {access?.is_super_admin && (
            <Link href="/admin/sub-admin">
              <Button variant="primary" size="sm">
                Atur Delegasi Sub-Admin
              </Button>
            </Link>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-danger-300 bg-danger-50 p-4 text-sm text-danger-800 flex items-center justify-between gap-3">
          <span>{error}</span>
          <Button variant="outline" size="xs" onClick={refresh}>
            Coba Lagi
          </Button>
        </div>
      )}

      {loading && menus.length === 0 ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-48 rounded-xl border border-neutral-300 bg-white p-6 animate-pulse" />
          ))}
        </div>
      ) : menus.length === 0 ? (
        <div className="rounded-xl border border-neutral-300 bg-white p-8 text-center shadow-sm space-y-2">
          <h2 className="text-lg font-bold text-neutral-1000">Belum Ada Modul Admin Terdelegasi</h2>
          <p className="text-sm text-neutral-700 max-w-md mx-auto">
            Hubungi Super Admin untuk mengaktifkan izin sub-bagian modul Anda melalui menu Delegasi Sub-Admin.
          </p>
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {menus.map((mod) => {
            const perm = permByCode[mod.code];
            const isHighlighted = focusSection && focusSection === mod.code;
            const badgeCls = TONE_BADGE[mod.tone] || TONE_BADGE.primary;

            return (
              <section
                key={mod.code}
                className={`rounded-xl border bg-white p-6 shadow-sm flex flex-col justify-between transition-all ${
                  isHighlighted
                    ? 'border-primary-500 ring-2 ring-primary-100'
                    : 'border-neutral-300'
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${badgeCls}`}>
                        {mod.category}
                      </span>
                      <h2 className="text-xl font-bold text-neutral-1000">{mod.label}</h2>
                    </div>
                    {perm && (
                      <span className="px-2.5 py-1 rounded-full text-[10px] font-semibold bg-neutral-100 text-neutral-700 border border-neutral-300 shrink-0">
                        {perm.source === 'ROLE' ? 'Role Default' : 'Delegasi Khusus'}
                      </span>
                    )}
                  </div>

                  <p className="text-xs leading-relaxed text-neutral-700">{mod.description}</p>

                  {/* Sub-menu action links */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                    {(mod.sub_menus || []).map((sub) => {
                      const resolved = resolveAdminMenuHref(sub, user);
                      if (resolved.external) {
                        return (
                          <a
                            key={sub.code}
                            href={resolved.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center justify-between gap-2 rounded-lg border border-neutral-300 bg-neutral-100 px-3 py-2 text-xs font-semibold text-neutral-1000 hover:border-primary-500 hover:bg-primary-50 hover:text-primary-700 transition-colors"
                          >
                            <span className="truncate">{sub.label}</span>
                            <span className="text-secondary-500 shrink-0">↗</span>
                          </a>
                        );
                      }
                      return (
                        <Link
                          key={sub.code}
                          href={resolved.href}
                          className="flex items-center justify-between gap-2 rounded-lg border border-neutral-300 bg-neutral-100 px-3 py-2 text-xs font-semibold text-neutral-1000 hover:border-primary-500 hover:bg-primary-50 hover:text-primary-700 transition-colors"
                        >
                          <span className="truncate">{sub.label}</span>
                          {sub.badge ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-accent-100 text-accent-1000 shrink-0">
                              {sub.badge}
                            </span>
                          ) : (
                            <span className="text-neutral-500 shrink-0">→</span>
                          )}
                        </Link>
                      );
                    })}
                  </div>
                </div>

                {/* Permission indicators */}
                {perm && (
                  <div className="mt-5 pt-3 border-t border-neutral-300 flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="text-neutral-700 font-semibold mr-1">Hak Akses:</span>
                    {[
                      ['can_view', 'Lihat'],
                      ['can_create', 'Tambah'],
                      ['can_edit', 'Ubah'],
                      ['can_delete', 'Hapus'],
                    ].map(([key, label]) => (
                      <span
                        key={key}
                        className={`px-2 py-0.5 rounded-full font-semibold ${
                          perm[key]
                            ? 'bg-success-50 text-success-800 border border-success-300'
                            : 'bg-neutral-100 text-neutral-500 border border-neutral-300'
                        }`}
                      >
                        {label}
                      </span>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function AdminHubPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-neutral-700">Memuat Admin Hub...</div>}>
      <AdminHubContent />
    </Suspense>
  );
}
