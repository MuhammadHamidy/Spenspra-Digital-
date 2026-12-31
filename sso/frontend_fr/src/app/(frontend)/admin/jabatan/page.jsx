'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Briefcase, Trash, UserCheck, UsersThree, X } from '@phosphor-icons/react';
import { useAuth } from '@/lib/features/auth/presentation/useAuth';
import { getRole, isAdminRole } from '@/lib/access/portalAccess';
import { accountApiAdapter } from '@/lib/features/auth/infrastructure/accountApiAdapter';
import { adminAccessApi } from '@/lib/features/adminAccess/adminAccessApi';
import ConfirmModal from '@/components/ConfirmModal';
import { ToastContainer, useToast } from '@/components/Toast';
import { Badge, Button, PageHeader, Panel, Tile } from '@/components/ui';

function getPositionCategory(code) {
  const norm = String(code || '').toUpperCase();
  if (norm.includes('KETERTIBAN') || norm.includes('OSIS')) return 'perhatian';
  if (norm.includes('BK') || norm.includes('WALI')) return 'data';
  if (norm.includes('PUSTAKA') || norm.includes('EKSKUL')) return 'layanan';
  return 'akademik';
}

export default function AdminStrukturJabatanPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const role = getRole(user);
  const isAdmin = isAdminRole(role);
  const { toasts, addToast, removeToast } = useToast();

  const [catalog, setCatalog] = useState([]);
  const [positions, setPositions] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [academicYear, setAcademicYear] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [filterCode, setFilterCode] = useState('');
  const [searchTeacher, setSearchTeacher] = useState('');
  const [selectedUserId, setSelectedUserId] = useState('');
  const [teacherDropdownOpen, setTeacherDropdownOpen] = useState(false);
  const teacherComboRef = useRef(null);
  const [positionCode, setPositionCode] = useState('TIM_KETERTIBAN');
  const [scopeLabel, setScopeLabel] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [catList, posList, accList, period] = await Promise.all([
        adminAccessApi.getPositionCatalog().catch(() => []),
        adminAccessApi.listPositions().catch(() => []),
        accountApiAdapter.getAll().catch(() => []),
        accountApiAdapter.getAcademicPeriod().catch(() => null),
      ]);
      setCatalog(catList);
      setPositions(posList);
      const staff = (Array.isArray(accList) ? accList : []).filter((a) => {
        const r = String(a.role_name || a.roleName || a.role_id || '').toUpperCase();
        return r && !r.includes('SISWA');
      });
      staff.sort((a, b) =>
        String(a.full_name || a.fullName || a.username || '').localeCompare(
          String(b.full_name || b.fullName || b.username || '')
        )
      );
      setAccounts(staff);
      if (period?.year) setAcademicYear(period.year);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace('/login?app=admin');
      return;
    }
    if (!authLoading && user && isAdmin) {
      loadData();
    } else if (!authLoading && user) {
      setLoading(false);
    }
  }, [authLoading, user, isAdmin, router, loadData]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (teacherComboRef.current && !teacherComboRef.current.contains(event.target)) {
        setTeacherDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const selectedCatalogItem = useMemo(
    () => catalog.find((c) => c.code === positionCode) || null,
    [catalog, positionCode]
  );

  const filteredAccounts = useMemo(() => {
    const q = searchTeacher.trim().toLowerCase();
    if (!q) return accounts;
    if (selectedUserId) {
      const selectedAcc = accounts.find((a) => String(a.id) === String(selectedUserId));
      if (selectedAcc) {
        const selectedName = selectedAcc.full_name || selectedAcc.fullName || selectedAcc.name || selectedAcc.username;
        const selectedRole = selectedAcc.role_name || selectedAcc.roleName || selectedAcc.role_id || '';
        const selectedLabel = `${selectedName} (${selectedRole})`.toLowerCase();
        if (q === selectedLabel) return accounts;
      }
    }
    return accounts.filter((a) => {
      const roleTag = a.role_name || a.roleName || a.role_id || '';
      const hay = `${a.full_name || a.fullName || ''} ${a.username || ''} ${a.nip || a.nim_nip || ''} ${roleTag}`.toLowerCase();
      return hay.includes(q);
    });
  }, [accounts, searchTeacher, selectedUserId]);

  const filteredPositions = useMemo(() => {
    if (!filterCode) return positions;
    return positions.filter((p) => String(p.position_code || '').toUpperCase() === filterCode);
  }, [positions, filterCode]);

  const handleAssign = async (e) => {
    e.preventDefault();
    if (!selectedUserId) {
      addToast('Pilih Guru / GTK terlebih dahulu.', 'error');
      return;
    }
    const acc = accounts.find((a) => String(a.id) === String(selectedUserId));
    if (!acc) {
      addToast('Data akun guru tidak ditemukan.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      await adminAccessApi.assignPosition({
        user_id: String(acc.id),
        person_id: String(acc.person_id || acc.personId || ''),
        username: String(acc.username || ''),
        user_full_name: String(acc.full_name || acc.fullName || acc.name || acc.username || ''),
        position_code: positionCode,
        scope_label: selectedCatalogItem?.needs_scope ? scopeLabel.trim() : '',
        academic_year: academicYear,
      });
      setScopeLabel('');
      setSelectedUserId('');
      setSearchTeacher('');
      setTeacherDropdownOpen(false);
      addToast(
        'Jabatan sekolah berhasil ditetapkan. Jika pengguna sedang login, silakan keluar lalu masuk ulang agar hak akses terbaru aktif.',
        'success'
      );
      await loadData();
    } catch (err) {
      addToast(err?.message || 'Gagal menetapkan jabatan sekolah.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteConfirmed = async () => {
    if (!deleteTarget?.id || deleting) return;
    setDeleting(true);
    try {
      await adminAccessApi.deletePosition(deleteTarget.id);
      setDeleteTarget(null);
      addToast('Penugasan jabatan berhasil dicabut.', 'success');
      await loadData();
    } catch (err) {
      addToast(err?.message || 'Gagal menghapus penugasan jabatan.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  if (authLoading) {
    return (
      <div className="page">
        <div className="empty">Memuat halaman Struktur Jabatan Sekolah...</div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="page">
        <Panel className="max-w-lg mx-auto text-center">
          <div className="alert alert-danger">
            <span>
              Halaman pengaturan Struktur Jabatan Sekolah hanya dapat diakses oleh Admin Utama.
            </span>
          </div>
          <div>
            <Button variant="primary" size="sm" href="/">
              Kembali ke Beranda
            </Button>
          </div>
        </Panel>
      </div>
    );
  }

  return (
    <div className="page space-y-6">
      <ToastContainer toasts={toasts} onRemove={removeToast} />

      <PageHeader
        badge="Struktur Jabatan Sekolah · Multi-Jabatan"
        category="admin"
        metaBadges={[
          { label: `${positions.length} Penugasan Aktif`, category: 'data' },
          ...(academicYear ? [{ label: `T.A ${academicYear}`, category: 'akademik' }] : []),
        ]}
        title="Plotting Struktur Jabatan & Tugas Tambahan Guru"
        keyword="Struktur Jabatan"
        subtitle="Satu guru pengampu dapat merangkap satu atau lebih jabatan struktural (mis. Kepala Sekolah, Tim Ketertiban, Guru BK, atau Wali Kelas). Menu portal guru akan otomatis menggabungkan menu mengajar dan seluruh menu jabatannya."
      />

      {/* FORM TAMBAH PENUGASAN JABATAN */}
      <Panel
        title="Tetapkan Jabatan Baru untuk Guru / GTK"
        subtitle="Penetapan bersifat aditif — menu mengajar guru tetap aktif berdampingan dengan menu jabatan tambahannya."
        icon={<UserCheck size={20} weight="duotone" />}
      >
        <form onSubmit={handleAssign} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-3.5 items-end">
            <div className="field min-w-0 relative" ref={teacherComboRef}>
              <label className="label">Pilih Guru / GTK *</label>
              <div className="relative">
                <input
                  type="text"
                  value={searchTeacher}
                  onFocus={() => setTeacherDropdownOpen(true)}
                  onChange={(e) => {
                    setSearchTeacher(e.target.value);
                    setSelectedUserId('');
                    setTeacherDropdownOpen(true);
                  }}
                  placeholder="Cari & pilih nama atau username guru..."
                  className="input pr-8"
                />
                {(searchTeacher || selectedUserId) && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setSearchTeacher('');
                      setSelectedUserId('');
                      setTeacherDropdownOpen(true);
                    }}
                    aria-label="Hapus pilihan guru"
                    className="btn-icon absolute right-1 top-1/2 -translate-y-1/2"
                  >
                    <X size={14} weight="bold" aria-hidden="true" />
                  </Button>
                )}
              </div>

              {teacherDropdownOpen && (
                <div className="absolute left-0 right-0 top-[calc(100%+4px)] z-30 w-full max-h-60 overflow-y-auto bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-md)] shadow-[var(--shadow-hover)]">
                  {filteredAccounts.length === 0 ? (
                    <div className="empty">Tidak ada guru / GTK yang cocok.</div>
                  ) : (
                    filteredAccounts.map((acc) => {
                      const name = acc.full_name || acc.fullName || acc.name || acc.username;
                      const roleTag = acc.role_name || acc.roleName || acc.role_id || '';
                      const isPicked = String(acc.id) === String(selectedUserId);
                      return (
                        <button
                          key={acc.id}
                          type="button"
                          onClick={() => {
                            setSelectedUserId(String(acc.id));
                            setSearchTeacher(`${name} (${roleTag})`);
                            setTeacherDropdownOpen(false);
                          }}
                          className="shell-dropdown-item flex items-center justify-between gap-2"
                        >
                          <span className="truncate">{name}</span>
                          <Badge tone={isPicked ? 'primary' : 'info'} className="shrink-0">
                            {roleTag}
                          </Badge>
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>

            <div className="field min-w-0">
              <label className="label">Jabatan Sekolah *</label>
              <select
                required
                value={positionCode}
                onChange={(e) => setPositionCode(e.target.value)}
                className="input"
              >
                {catalog.map((cat) => (
                  <option key={cat.code} value={cat.code}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="shrink-0">
              <Button
                type="submit"
                variant="primary"
                disabled={submitting || !selectedUserId}
                loading={submitting}
                className="w-full md:w-auto whitespace-nowrap px-5"
              >
                {submitting ? 'Menyimpan...' : '+ Tetapkan Jabatan'}
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-center pt-1">
            {selectedCatalogItem?.needs_scope && (
              <div className="field md:col-span-5">
                <label className="label">Keterangan Lingkup / Rombel / Ekskul</label>
                <input
                  type="text"
                  value={scopeLabel}
                  onChange={(e) => setScopeLabel(e.target.value)}
                  placeholder={selectedCatalogItem.scope_placeholder || 'Mis. VII-A atau Pramuka'}
                  className="input"
                />
              </div>
            )}

            {selectedCatalogItem && (
              <Tile
                category={getPositionCategory(selectedCatalogItem.code)}
                className={
                  selectedCatalogItem.needs_scope ? 'md:col-span-7' : 'md:col-span-12'
                }
              >
                <strong>{selectedCatalogItem.label}:</strong>{' '}
                {selectedCatalogItem.description}
              </Tile>
            )}
          </div>
        </form>
      </Panel>

      {/* FILTER & DAFTAR PENUGASAN AKTIF */}
      <Panel
        title="Daftar Pejabat & Tugas Tambahan Sekolah"
        icon={<UsersThree size={20} weight="duotone" />}
      >
        <div className="tabs">
          <button
            type="button"
            onClick={() => setFilterCode('')}
            className={`tab ${!filterCode ? 'is-active' : ''}`}
          >
            Semua ({positions.length})
          </button>
          {catalog.map((cat) => {
            const cnt = positions.filter(
              (p) => String(p.position_code || '').toUpperCase() === cat.code
            ).length;
            if (cnt === 0) return null;
            return (
              <button
                key={cat.code}
                type="button"
                onClick={() => setFilterCode((prev) => (prev === cat.code ? '' : cat.code))}
                className={`tab ${filterCode === cat.code ? 'is-active' : ''}`}
              >
                {cat.label} ({cnt})
              </button>
            );
          })}
        </div>

        {loading ? (
          <div className="empty">Memuat Struktur Jabatan Sekolah...</div>
        ) : filteredPositions.length === 0 ? (
          <div className="empty">
            Belum ada guru/GTK yang di-plot pada jabatan ini. Gunakan formulir di atas untuk menetapkan jabatan.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {filteredPositions.map((pos) => {
              const posCategory = getPositionCategory(pos.position_code);
              return (
                <Tile key={pos.id} category={posCategory} className="flex flex-col justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <Badge category={posCategory}>
                        <Briefcase size={12} weight="duotone" aria-hidden="true" />
                        <span>{pos.position_name || pos.position_code}</span>
                      </Badge>
                      {pos.academic_year && (
                        <Badge category="data">TA {pos.academic_year}</Badge>
                      )}
                    </div>
                    <h3 className="list-title truncate">
                      {pos.user_full_name || pos.username || pos.user_id}
                    </h3>
                    {pos.scope_label && (
                      <p className="list-meta">Lingkup: {pos.scope_label}</p>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2">
                    <span className="list-meta truncate">
                      @{pos.username || pos.user_id}
                    </span>
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => setDeleteTarget(pos)}
                      startIcon={<Trash size={14} weight="bold" aria-hidden="true" />}
                      className="shrink-0"
                    >
                      Cabut Jabatan
                    </Button>
                  </div>
                </Tile>
              );
            })}
          </div>
        )}
      </Panel>

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        title="Cabut Penugasan Jabatan?"
        message={`Cabut jabatan "${deleteTarget?.position_name || ''}" dari ${deleteTarget?.user_full_name || 'guru ini'}? Menu mengajar utama guru tetap aktif.`}
        confirmText="Ya, Cabut"
        cancelText="Batal"
        isDanger
        isLoading={deleting}
        onCancel={() => !deleting && setDeleteTarget(null)}
        onConfirm={handleDeleteConfirmed}
      />
    </div>
  );
}
