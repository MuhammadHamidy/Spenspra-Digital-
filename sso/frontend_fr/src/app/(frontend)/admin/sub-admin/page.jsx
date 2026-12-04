'use client';

import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { useAuth } from '@/lib/features/auth/presentation/useAuth';
import { getRole } from '@/lib/access/portalAccess';
import { adminAccessApi } from '@/lib/features/adminAccess/adminAccessApi';
import { accountApiAdapter } from '@/lib/features/auth/infrastructure/accountApiAdapter';
import Modal from '@/components/Modal';
import Button from '@/components/Button';

const PRESETS = [
  {
    label: 'Admin e-Rapor',
    modules: ['akademik_rapor'],
  },
  {
    label: 'Kurikulum & Presensi',
    modules: ['akademik_rapor', 'kurikulum_presensi'],
  },
  {
    label: 'Admin CBT / Proktor',
    modules: ['cbt_proktor'],
  },
  {
    label: 'Admin Kesiswaan / BK',
    modules: ['kesiswaan_bk'],
  },
  {
    label: 'Pustakawan',
    modules: ['perpus_literasi'],
  },
];

export default function SubAdminDelegationPage() {
  const { user } = useAuth();
  const isSuperAdmin = getRole(user) === 'SUPER_ADMIN';

  const [modules, setModules] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [permRows, setPermRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState('ALL'); // ALL | DELEGATED
  const [notice, setNotice] = useState(null);
  const [errorMsg, setErrorMsg] = useState(null);

  // Modal state
  const [editingUser, setEditingUser] = useState(null);
  const [draftPerms, setDraftPerms] = useState({});
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    if (!isSuperAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const [mods, accounts, allPerms] = await Promise.all([
        adminAccessApi.getModules(),
        accountApiAdapter.getAll(),
        adminAccessApi.listPermissions(),
      ]);

      const nonStudents = (Array.isArray(accounts) ? accounts : []).filter((a) => {
        const r = String(a?.role_name || a?.roleName || '').toUpperCase();
        return r !== 'SISWA' && r !== 'STUDENT' && r !== 'SUPER_ADMIN';
      });

      setModules(Array.isArray(mods) ? mods : []);
      setStaffList(nonStudents);
      setPermRows(Array.isArray(allPerms) ? allPerms : []);
    } catch (err) {
      setErrorMsg(err?.message || 'Gagal memuat data delegasi sub-admin');
    } finally {
      setLoading(false);
    }
  }, [isSuperAdmin]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const permsByUser = useMemo(() => {
    const map = {};
    permRows.forEach((p) => {
      if (!p?.user_id) return;
      if (!map[p.user_id]) map[p.user_id] = [];
      map[p.user_id].push(p);
    });
    return map;
  }, [permRows]);

  const moduleLabelMap = useMemo(() => {
    const m = {};
    modules.forEach((mod) => {
      m[mod.code] = mod.label;
    });
    return m;
  }, [modules]);

  const filteredStaff = useMemo(() => {
    const q = search.trim().toLowerCase();
    return staffList.filter((u) => {
      const uid = u.id;
      const userPerms = permsByUser[uid] || [];
      if (filterMode === 'DELEGATED' && userPerms.length === 0) return false;
      if (!q) return true;
      const hay = `${u.full_name || ''} ${u.username || ''} ${u.nim_nip || ''} ${u.role_name || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [staffList, permsByUser, filterMode, search]);

  const openEditor = (targetUser) => {
    const existing = permsByUser[targetUser.id] || [];
    const nextDraft = {};
    modules.forEach((mod) => {
      const found = existing.find((p) => p.module_code === mod.code);
      nextDraft[mod.code] = {
        module_code: mod.code,
        can_view: Boolean(found?.can_view),
        can_create: Boolean(found?.can_create),
        can_edit: Boolean(found?.can_edit),
        can_delete: Boolean(found?.can_delete),
      };
    });
    setDraftPerms(nextDraft);
    setEditingUser(targetUser);
  };

  const toggleFlag = (moduleCode, field) => {
    setDraftPerms((prev) => {
      const cur = prev[moduleCode] || {
        module_code: moduleCode,
        can_view: false,
        can_create: false,
        can_edit: false,
        can_delete: false,
      };
      const updated = { ...cur, [field]: !cur[field] };
      if (field === 'can_view' && !updated.can_view) {
        updated.can_create = false;
        updated.can_edit = false;
        updated.can_delete = false;
      } else if (field !== 'can_view' && updated[field]) {
        updated.can_view = true;
      }
      return { ...prev, [moduleCode]: updated };
    });
  };

  const applyPreset = (moduleCodes) => {
    const set = new Set(moduleCodes);
    setDraftPerms((prev) => {
      const next = { ...prev };
      modules.forEach((mod) => {
        const active = set.has(mod.code);
        next[mod.code] = {
          module_code: mod.code,
          can_view: active,
          can_create: active,
          can_edit: active,
          can_delete: false,
        };
      });
      return next;
    });
  };

  const handleSave = async () => {
    if (!editingUser) return;
    setSaving(true);
    try {
      const payload = Object.values(draftPerms).filter(
        (p) => p.can_view || p.can_create || p.can_edit || p.can_delete
      );
      await adminAccessApi.updateUserPermissions(editingUser.id, payload);
      setNotice(`Hak modul sub-admin untuk ${editingUser.full_name || editingUser.username} berhasil disimpan.`);
      setTimeout(() => setNotice(null), 4000);
      setEditingUser(null);
      await loadData();
    } catch (err) {
      setErrorMsg(err?.message || 'Gagal menyimpan delegasi sub-admin');
    } finally {
      setSaving(false);
    }
  };

  if (!isSuperAdmin) {
    return (
      <div className="rounded-xl border border-danger-300 bg-danger-50 p-8 text-center shadow-sm space-y-2">
        <h1 className="text-xl font-bold text-danger-800">Akses Ditolak (Super Admin Only)</h1>
        <p className="text-sm text-neutral-700">
          Hanya Super Admin yang berwenang mengatur delegasi sub-bagian Admin Hub.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-xl border border-neutral-300 bg-white p-6 shadow-sm flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-1">
          <span className="inline-flex items-center px-3 py-0.5 rounded-full text-xs font-semibold bg-primary-100 text-primary-800">
            Kontrol Delegasi Terpusat
          </span>
          <h1 className="text-2xl font-bold text-neutral-1000">Delegasi Sub-Admin</h1>
          <p className="text-sm text-neutral-700">
            Berikan izin sub-bagian tertentu (e-Rapor, Presensi/Piket, CBT Proktor, Kesiswaan, atau Pustaka) kepada Guru/Tendik tanpa memberikan akses penuh Super Admin.
          </p>
        </div>
        <div className="shrink-0">
          <Button variant="outline" size="sm" onClick={loadData} disabled={loading}>
            {loading ? 'Memuat...' : 'Muat Ulang'}
          </Button>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl border border-success-300 bg-success-50 px-4 py-3 text-sm font-medium text-success-800">
          {notice}
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-danger-300 bg-danger-50 px-4 py-3 text-sm font-medium text-danger-800">
          {errorMsg}
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="rounded-xl border border-neutral-300 bg-white p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari nama guru/staf, username, NIP, atau role..."
          className="w-full sm:w-80 rounded-sm border border-neutral-300 bg-white px-3.5 py-2 text-sm text-neutral-1000 placeholder:text-neutral-500 focus:outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-100"
        />

        <div className="flex items-center gap-2">
          {[
            ['ALL', `Semua Guru & Staf (${staffList.length})`],
            ['DELEGATED', `Aktif Sub-Admin (${Object.keys(permsByUser).length})`],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilterMode(key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                filterMode === key
                  ? 'bg-primary-500 text-white'
                  : 'bg-neutral-100 text-neutral-700 border border-neutral-300 hover:bg-primary-50 hover:text-primary-700'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Staff Table */}
      <div className="rounded-xl border border-neutral-300 bg-white shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-neutral-100 border-b border-neutral-300 text-xs font-semibold text-neutral-700">
                <th className="px-4 py-3">Nama & Identitas</th>
                <th className="px-4 py-3">Role Dasar SSO</th>
                <th className="px-4 py-3">Modul Sub-Admin Terdelegasi</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-300 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-neutral-700">
                    Memuat daftar akun staf...
                  </td>
                </tr>
              ) : filteredStaff.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-neutral-700">
                    Tidak ada akun yang sesuai dengan filter pencarian.
                  </td>
                </tr>
              ) : (
                filteredStaff.map((u) => {
                  const userPerms = permsByUser[u.id] || [];
                  return (
                    <tr key={u.id} className="hover:bg-primary-50 transition-colors">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-neutral-1000">
                          {u.full_name || u.fullName || u.username}
                        </p>
                        <p className="text-xs text-neutral-700">
                          @{u.username} · {u.nim_nip || u.nimNip || '-'}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-secondary-100 text-secondary-1000">
                          {u.role_name || u.roleName || '-'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {userPerms.length === 0 ? (
                          <span className="text-xs text-neutral-500">Mengikuti role dasar</span>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {userPerms.map((p) => (
                              <span
                                key={p.id || p.module_code}
                                className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-primary-100 text-primary-800"
                              >
                                {moduleLabelMap[p.module_code] || p.module_code}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button variant="primary" size="xs" onClick={() => openEditor(u)}>
                          Atur Hak Modul
                        </Button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Delegasi Izin */}
      <Modal
        isOpen={Boolean(editingUser)}
        onClose={() => !saving && setEditingUser(null)}
        title={`Delegasi Hak Modul: ${editingUser?.full_name || editingUser?.username || ''}`}
        subtitle="Pilih modul dan tingkat akses yang boleh dikelola pengguna ini pada Unified Admin Hub."
        size="lg"
        footerActions={
          <>
            <Button variant="outline" size="sm" onClick={() => setEditingUser(null)} disabled={saving}>
              Batal
            </Button>
            <Button variant="primary" size="sm" onClick={handleSave} loading={saving}>
              Simpan Delegasi
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {/* Quick Presets */}
          <div className="flex flex-wrap items-center gap-2 pb-3 border-b border-neutral-300">
            <span className="text-xs font-semibold text-neutral-700 mr-1">Preset Cepat:</span>
            {PRESETS.map((pr) => (
              <button
                key={pr.label}
                type="button"
                onClick={() => applyPreset(pr.modules)}
                className="px-2.5 py-1 rounded-full text-xs font-semibold bg-primary-100 text-primary-700 hover:bg-primary-300/40 transition-colors cursor-pointer"
              >
                {pr.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => applyPreset([])}
              className="px-2.5 py-1 rounded-full text-xs font-semibold bg-danger-50 text-danger-500 border border-danger-300 hover:bg-danger-300/20 transition-colors cursor-pointer"
            >
              Cabut Semua
            </button>
          </div>

          {/* Module Matrix */}
          <div className="space-y-2.5">
            {modules.map((mod) => {
              const cur = draftPerms[mod.code] || {};
              return (
                <div
                  key={mod.code}
                  className="rounded-xl border border-neutral-300 bg-neutral-100 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-sm font-bold text-neutral-1000">{mod.label}</p>
                    <p className="text-xs text-neutral-700">{mod.description}</p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    {[
                      ['can_view', 'Lihat'],
                      ['can_create', 'Tambah'],
                      ['can_edit', 'Ubah'],
                      ['can_delete', 'Hapus'],
                    ].map(([field, label]) => (
                      <label key={field} className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(cur[field])}
                          onChange={() => toggleFlag(mod.code, field)}
                          className="h-4 w-4 rounded border-neutral-300 accent-[#4B3B78] cursor-pointer"
                        />
                        <span>{label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </Modal>
    </div>
  );
}
