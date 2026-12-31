'use client';

import React, { useEffect, useState, useMemo, useCallback } from 'react';
import {
  ArrowsClockwise,
  Copy,
  EnvelopeSimple,
  Eye,
  EyeSlash,
  PaperPlaneTilt,
  SquaresFour,
  X,
} from '@phosphor-icons/react';
import { accountApiAdapter } from '@/lib/features/auth/infrastructure/accountApiAdapter';
import { schoolPeopleApi } from '@/lib/features/schoolPeopleApi';
import ConfirmModal from '@/components/ConfirmModal';
import { Badge, Button, PageHeader, Panel, Tile } from '@/components/ui';

const CENTRAL_ADMIN_USERNAME = 'Admin_Spenspra';

const APPS = [
  {
    id: 'elearning',
    code: 'elearning',
    category: 'belajar',
    name: 'Spenspra Belajar (LMS & CBT)',
    status: 'ACTIVE',
    tone: 'success',
    statusLabel: 'Rilis Aktif',
    roles: [
      { code: 'PROKTOR', label: 'Proktor UAS / ASAS' },
      { code: 'GURU', label: 'Guru (Materi & CBT)' },
      { code: 'SISWA', label: 'Siswa (Belajar & Ujian CBT)' },
    ],
  },
  {
    id: 'erapor',
    code: 'erapor',
    category: 'erapor',
    name: 'e-Rapor SMPN 1 Prambon',
    status: 'ACTIVE',
    tone: 'success',
    statusLabel: 'Rilis Aktif',
    roles: [
      { code: 'GURU', label: 'Guru (Mapel/Walas)' },
      { code: 'KEPALA_SEKOLAH', label: 'Kepala Sekolah (Pantau)' },
      { code: 'SISWA', label: 'Siswa (Lihat Rapor)' },
    ],
  },
  {
    id: 'eperpus',
    code: 'eperpus',
    category: 'perpus',
    name: 'Perpustakaan Digital Spenspra',
    status: 'ACTIVE',
    tone: 'success',
    statusLabel: 'Rilis Aktif',
    roles: [
      { code: 'PUSTAKAWAN', label: 'Pustakawan (Khusus Non-Guru; Guru atur di Struktur Jabatan)' },
      { code: 'GURU', label: 'Guru (Peminjaman)' },
      { code: 'SISWA', label: 'Siswa (Riwayat & Pinjam)' },
    ],
  },
  {
    id: 'presensi',
    code: 'presensi',
    category: 'presensi',
    name: 'Presensi QR Kelas & Guru',
    status: 'ACTIVE',
    tone: 'success',
    statusLabel: 'Terintegrasi',
    roles: [
      { code: 'GURU', label: 'Guru (Buka Sesi & Scan)' },
      { code: 'SISWA', label: 'Siswa (Kartu Barcode)' },
    ],
  },
];

export default function AppAccessMatrixPage() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  // Filter tab: 'GURU_TENDIK' (default) | 'SISWA' | 'SYSTEM_ADMIN' | 'ALL'
  const [activeTabFilter, setActiveTabFilter] = useState('GURU_TENDIK');
  const [accessMap, setAccessMap] = useState({});
  const [savingId, setSavingId] = useState(null);
  const [savedNotice, setSavedNotice] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);

  // Credential Modal State
  const [credentialModal, setCredentialModal] = useState(null);
  const [confirmModal, setConfirmModal] = useState({
    isOpen: false,
    title: '',
    message: '',
    confirmText: 'Ya, Hapus',
    cancelText: 'Batal',
    isDanger: true,
    onConfirm: null,
  });
  const [sendingEmail, setSendingEmail] = useState(false);
  const [showPasswordInModal, setShowPasswordInModal] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const [allAccounts, allPeople] = await Promise.all([
        accountApiAdapter.getAll().catch(() => []),
        schoolPeopleApi.list().catch(() => []),
      ]);

      const accountsList = Array.isArray(allAccounts) ? allAccounts : [];
      const peopleList = Array.isArray(allPeople) ? allPeople : [];

      const unifiedMap = new Map();

      // 1. Masukkan semua civitas dari school_people
      peopleList.forEach((p) => {
        const identifier = p.nip || p.nisn || p.id;
        const matchedAcc = accountsList.find(
          (a) =>
            a.person_id === p.id ||
            a.id === p.id ||
            (identifier && (a.username === identifier || a.nim_nip === identifier || a.nisn === identifier))
        );

        const unifiedUser = {
          id: matchedAcc?.id || p.id,
          person_id: p.id,
          fullName: p.full_name || matchedAcc?.full_name || matchedAcc?.fullName,
          username: matchedAcc?.username || identifier,
          nimNip: p.nip || p.nisn || matchedAcc?.nim_nip,
          password: matchedAcc?.initial_password || matchedAcc?.password || '',
          email: p.email || matchedAcc?.email || '',
          phone: p.phone || matchedAcc?.phone || '',
          role_name: matchedAcc?.role_name || matchedAcc?.roleName || p.person_type || 'GURU',
          category:
            String(matchedAcc?.username || '').toLowerCase() === CENTRAL_ADMIN_USERNAME.toLowerCase()
              ? 'SYSTEM_ADMIN'
              : ['GURU', 'TENAGA_KEPENDIDIKAN', 'KEPALA_SEKOLAH'].includes(p.person_type)
              ? 'GURU_TENDIK'
              : p.person_type === 'SISWA'
              ? 'SISWA'
              : 'GURU_TENDIK',
          hasAccount: !!matchedAcc,
        };

        unifiedMap.set(unifiedUser.id, unifiedUser);
      });

      // 2. Masukkan akun di accounts yang belum ada di school_people (seperti superadmin / admin teknis)
      accountsList.forEach((acc) => {
        if (!unifiedMap.has(acc.id)) {
          const role = (acc.role_name || acc.roleName || acc.role_id || '').toUpperCase();
          const isSysAdmin = String(acc.username || '').toLowerCase() === CENTRAL_ADMIN_USERNAME.toLowerCase();
          const isLegacyAdmin = ['SUPER_ADMIN', 'ADMIN', 'ADMIN_RAPOR', 'ADMIN_PERPUS', 'ADMIN_ABSENSI', 'ADMIN_PROKTOR'].includes(role);
          const isStaff = role.includes('GURU') || role.includes('KEPALA') || role.includes('TENDIK') || isLegacyAdmin;
          const isStudent = role.includes('SISWA');

          unifiedMap.set(acc.id, {
            id: acc.id,
            person_id: acc.person_id || null,
            fullName: acc.full_name || acc.fullName || acc.username,
            username: acc.username,
            nimNip: acc.nim_nip || acc.nisn || '-',
            password: acc.initial_password || acc.password || '',
            email: acc.email || '',
            phone: acc.phone || '',
            role_name: acc.role_name || acc.roleName || 'PENGGUNA',
            category: isSysAdmin ? 'SYSTEM_ADMIN' : isStaff ? 'GURU_TENDIK' : isStudent ? 'SISWA' : 'GURU_TENDIK',
            hasAccount: true,
          });
        }
      });

      const combinedUsers = Array.from(unifiedMap.values());
      setUsers(combinedUsers);

      const initialMap = {};
      combinedUsers.forEach((u) => {
        const storedRole = (u.role_name || '').toUpperCase();
        const isCentralAdmin = String(u.username || '').toLowerCase() === CENTRAL_ADMIN_USERNAME.toLowerCase();
        const legacyAdminRoles = [
          'SUPER_ADMIN',
          'ADMIN',
          'ADMIN_RAPOR',
          'ADMIN_PERPUS',
          'ADMIN_ABSENSI',
          'ADMIN_PROKTOR',
        ];
        const role = isCentralAdmin
          ? 'ADMIN'
          : storedRole === 'ADMIN_PROKTOR'
          ? 'PROKTOR'
          : legacyAdminRoles.includes(storedRole)
          ? u.category === 'GURU_TENDIK'
            ? 'GURU'
            : 'TENAGA_KEPENDIDIKAN'
          : storedRole;

        // Tentukan apakah pengguna berstatus pendidik/guru
        const isEducator =
          role.includes('GURU') ||
          role.includes('WALI_KELAS') ||
          u.category === 'GURU_TENDIK' ||
          (u.nimNip && u.nimNip.length > 5 && !role.includes('SISWA'));

        // Tentukan peran dasar SSO secara presisi:
        let ssoRole = 'GURU';
        if (role === 'ADMIN') ssoRole = 'ADMIN';
        else if (role === 'GURU_PROKTOR' || role === 'KOORDINATOR_UAS') ssoRole = 'GURU_PROKTOR';
        else if (role === 'PROKTOR') ssoRole = 'PROKTOR';
        else if (role.includes('KEPALA')) ssoRole = 'KEPALA_SEKOLAH';
        else if (role.includes('SISWA')) ssoRole = 'SISWA';
        else if (role.includes('TENDIK') || role.includes('TENAGA_KEPENDIDIKAN') || role.includes('STAFF')) ssoRole = 'TENAGA_KEPENDIDIKAN';
        else if (role === 'PUSTAKAWAN') ssoRole = 'PUSTAKAWAN';
        else if (isEducator) ssoRole = 'GURU';
        else ssoRole = role || 'GURU';

        // Tentukan peran Belajar (LMS & CBT) sesuai matriks ketat
        let elearningVal = 'NONE';
        if (isCentralAdmin) elearningVal = 'ADMIN';
        else if (role === 'PUSTAKAWAN' || role.includes('KEPALA')) elearningVal = 'NONE';
        else if (role === 'GURU_PROKTOR' || role === 'KOORDINATOR_UAS') elearningVal = 'GURU_PROKTOR';
        else if (role === 'PROKTOR') elearningVal = 'PROKTOR';
        else if (role.includes('SISWA')) elearningVal = 'SISWA';
        else if (isEducator) elearningVal = 'GURU';

        // Tentukan peran e-Rapor sesuai matriks ketat
        let eraporVal = 'NONE';
        if (isCentralAdmin) eraporVal = 'ADMIN';
        else if (role === 'PUSTAKAWAN') eraporVal = 'NONE';
        else if (role.includes('KEPALA')) eraporVal = 'KEPALA_SEKOLAH';
        else if (role.includes('SISWA')) eraporVal = 'SISWA';
        else if (isEducator || ['PROKTOR', 'GURU_PROKTOR', 'KOORDINATOR_UAS'].includes(role)) eraporVal = 'GURU';

        // Tentukan peran e-Perpus sesuai matriks ketat
        let eperpusVal = 'NONE';
        if (isCentralAdmin) eperpusVal = 'ADMIN';
        else if (role === 'PUSTAKAWAN') eperpusVal = 'PUSTAKAWAN';
        else if (role.includes('KEPALA')) eperpusVal = 'GURU';
        else if (role.includes('SISWA')) eperpusVal = 'SISWA';
        else if (isEducator || ['PROKTOR', 'GURU_PROKTOR', 'KOORDINATOR_UAS'].includes(role)) eperpusVal = 'GURU';

        // Tentukan peran Presensi
        let presensiVal = 'NONE';
        if (isCentralAdmin) presensiVal = 'ADMIN';
        else if (role.includes('SISWA')) presensiVal = 'SISWA';
        else if (isEducator || role === 'GURU_PROKTOR' || role === 'KOORDINATOR_UAS') presensiVal = 'GURU';

        initialMap[u.id] = {
          ssoRole,
          elearning: elearningVal,
          erapor: eraporVal,
          eperpus: eperpusVal,
          presensi: presensiVal,
        };
      });
      setAccessMap(initialMap);
    } catch (err) {
      console.warn('Gagal memuat pengguna:', err);
      setErrorMessage('Gagal memuat daftar pengguna dari server backend.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleRoleChange = (userId, key, newRole) => {
    setAccessMap((prev) => {
      const current = prev[userId] || {};
      const updated = { ...current, [key]: newRole };

      // Sinkronisasi otomatis antar dropdown agar konsisten sesuai matriks ketat
      if (key === 'ssoRole') {
        if (newRole === 'ADMIN') {
          updated.elearning = 'ADMIN';
          updated.erapor = 'ADMIN';
          updated.eperpus = 'ADMIN';
          updated.presensi = 'ADMIN';
        } else if (newRole === 'GURU_PROKTOR') {
          updated.elearning = 'GURU_PROKTOR';
          updated.erapor = 'GURU';
          updated.eperpus = 'GURU';
          updated.presensi = 'GURU';
        } else if (newRole === 'PROKTOR') {
          updated.elearning = 'PROKTOR';
          updated.erapor = 'GURU';
          updated.eperpus = 'GURU';
          updated.presensi = 'GURU';
        } else if (newRole === 'PUSTAKAWAN') {
          updated.elearning = 'NONE';
          updated.erapor = 'NONE';
          updated.eperpus = 'PUSTAKAWAN';
          updated.presensi = 'NONE';
        } else if (newRole === 'KEPALA_SEKOLAH') {
          updated.elearning = 'NONE';
          updated.erapor = 'KEPALA_SEKOLAH';
          updated.eperpus = 'GURU';
          updated.presensi = 'NONE';
        } else if (newRole === 'GURU') {
          updated.elearning = 'GURU';
          updated.erapor = 'GURU';
          updated.eperpus = 'GURU';
          updated.presensi = 'GURU';
        } else if (newRole === 'SISWA') {
          updated.elearning = 'SISWA';
          updated.erapor = 'SISWA';
          updated.eperpus = 'SISWA';
          updated.presensi = 'SISWA';
        }
      } else if (key === 'erapor') {
        if (newRole === 'KEPALA_SEKOLAH') {
          updated.ssoRole = 'KEPALA_SEKOLAH';
        }
      } else if (key === 'elearning') {
        if (newRole === 'GURU_PROKTOR') {
          updated.ssoRole = 'GURU_PROKTOR';
        } else if (newRole === 'PROKTOR' && ['GURU', 'GURU_PROKTOR', 'TENAGA_KEPENDIDIKAN'].includes(updated.ssoRole)) {
          updated.ssoRole = 'PROKTOR';
        } else if (newRole === 'SISWA') {
          updated.ssoRole = 'SISWA';
        } else if (newRole === 'GURU' && ['PROKTOR', 'GURU_PROKTOR'].includes(updated.ssoRole)) {
          updated.ssoRole = 'GURU';
        }
      }

      return {
        ...prev,
        [userId]: updated,
      };
    });
  };

  // Simpan Otorisasi Riil ke Database Backend
  const handleSaveAccess = async (user) => {
    setSavingId(user.id);
    setSavedNotice(null);
    setErrorMessage(null);

    const userRoles = accessMap[user.id] || {};
    const { ssoRole, elearning, erapor, eperpus, presensi } = userRoles;
    const isCentralAdmin = String(user.username || '').toLowerCase() === CENTRAL_ADMIN_USERNAME.toLowerCase();

    let updatedRole = ssoRole || 'GURU';
    if (ssoRole === 'ADMIN' && isCentralAdmin) {
      updatedRole = 'ADMIN';
    } else if (ssoRole === 'ADMIN') {
      updatedRole = user.category === 'GURU_TENDIK' ? 'GURU' : 'TENAGA_KEPENDIDIKAN';
    } else if (ssoRole === 'KEPALA_SEKOLAH') {
      updatedRole = 'KEPALA_SEKOLAH';
    } else if (ssoRole === 'SISWA') {
      updatedRole = 'SISWA';
    } else if (ssoRole === 'GURU_PROKTOR') {
      updatedRole = 'GURU_PROKTOR';
    } else if (ssoRole === 'GURU') {
      if (elearning === 'GURU_PROKTOR') updatedRole = 'GURU_PROKTOR';
      else if (elearning === 'PROKTOR') updatedRole = 'PROKTOR';
      else updatedRole = 'GURU';
    } else if (ssoRole === 'PROKTOR') {
      updatedRole = 'PROKTOR';
    } else if (ssoRole === 'TENAGA_KEPENDIDIKAN') {
      updatedRole = 'TENAGA_KEPENDIDIKAN';
    } else if (ssoRole === 'PUSTAKAWAN') {
      updatedRole = 'PUSTAKAWAN';
    } else {
      updatedRole = ssoRole || 'GURU';
    }

    try {
      if (user.hasAccount) {
        await accountApiAdapter.update(user.id, {
          ...user,
          role_name: updatedRole,
          role_id: updatedRole,
        });
      } else {
        await accountApiAdapter.create({
          id: user.id,
          person_id: user.person_id || user.id,
          username: user.username || user.nimNip,
          password: user.username || user.nimNip,
          full_name: user.fullName,
          email: user.email || `${user.username}@spenspra.sch.id`,
          phone: user.phone || '',
          nim_nip: user.nimNip,
          role_name: updatedRole,
          role_id: updatedRole,
        });
      }

      setSavedNotice(`Hak akses dan peran untuk ${user.fullName} berhasil disimpan sebagai ${updatedRole}.`);
      await loadUsers();
    } catch (err) {
      setErrorMessage(err.message || 'Gagal menyimpan hak akses ke database backend.');
    } finally {
      setSavingId(null);
      setTimeout(() => setSavedNotice(null), 3500);
    }
  };

  // Hapus Akun & Master Terpadu
  const handleDeleteUser = (user) => {
    const name = user.fullName || user.username;
    setConfirmModal({
      isOpen: true,
      title: `Hapus Akun & Data: ${name}`,
      message: `Tindakan ini menghapus akun login SSO, hak akses aplikasi, serta data master civitas terkait secara permanen. Apakah Anda yakin?`,
      confirmText: 'Ya, Hapus Permanen',
      cancelText: 'Batal',
      isDanger: true,
      onConfirm: async () => {
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
        try {
          if (user.hasAccount) {
            try {
              await accountApiAdapter.delete(user.id);
            } catch (e) {
              console.warn('Gagal hapus akun:', e.message);
            }
          }

          if (user.person_id) {
            try {
              await schoolPeopleApi.delete(user.person_id);
            } catch (e) {
              console.warn('Gagal hapus person:', e.message);
            }
          }

          setSavedNotice(`Seluruh data & akses ${name} berhasil dihapus dari sistem.`);
          setTimeout(() => setSavedNotice(null), 3000);
          loadUsers();
        } catch (err) {
          setErrorMessage(err.message || 'Gagal menghapus akun.');
        }
      },
    });
  };

  // Pengiriman & Pengaturan Kredensial Langsung dari Akses Aplikasi
  const handleOpenCredentialModal = (u) => {
    setShowPasswordInModal(false);
    setCredentialModal({
      id: u.id,
      person_id: u.person_id || u.id,
      fullName: u.fullName,
      username: u.username || u.nimNip,
      defaultPassword: u.password || 'Spenspra2026',
      email: u.email || '',
      phone: u.phone || '',
      role_name: accessMap[u.id]?.ssoRole || u.role_name || 'GURU',
      hasAccount: u.hasAccount,
    });
  };

  const handleSavePasswordDirect = async () => {
    if (!credentialModal) return;
    if (!credentialModal.defaultPassword) {
      alert('Kata sandi tidak boleh kosong.');
      return;
    }
    setSavingPassword(true);
    try {
      if (credentialModal.hasAccount) {
        await accountApiAdapter.resetPassword(credentialModal.id, {
          newPassword: credentialModal.defaultPassword,
          sendEmail: false,
        });
      } else {
        await accountApiAdapter.create({
          id: credentialModal.id,
          person_id: credentialModal.person_id,
          username: credentialModal.username,
          password: credentialModal.defaultPassword,
          full_name: credentialModal.fullName,
          email: credentialModal.email || `${credentialModal.username}@spenspra.sch.id`,
          phone: credentialModal.phone || '',
          nim_nip: credentialModal.username,
          role_name: credentialModal.role_name || 'GURU',
          role_id: credentialModal.role_name || 'GURU',
        });
      }
      setSavedNotice(`Kata sandi akun ${credentialModal.fullName} berhasil diperbarui langsung oleh Admin.`);
      setTimeout(() => setSavedNotice(null), 3500);
      await loadUsers();
    } catch (err) {
      alert(`Gagal menyimpan kata sandi: ${err.message}`);
    } finally {
      setSavingPassword(false);
    }
  };

  const handleSendEmailDirect = async () => {
    if (!credentialModal) return;
    if (!credentialModal.email) {
      alert('Alamat email belum diisi pada data pengguna ini. Silakan isi alamat email terlebih dahulu.');
      return;
    }
    setSendingEmail(true);
    try {
      await accountApiAdapter.sendAccessEmail({
        id: credentialModal.id,
        person_id: credentialModal.person_id,
        email: credentialModal.email,
        fullName: credentialModal.fullName,
        username: credentialModal.username,
        password: credentialModal.defaultPassword,
        role_name: credentialModal.role_name,
        hasAccount: credentialModal.hasAccount,
      });
      setSavedNotice(`Kredensial berhasil dikirimkan ke email ${credentialModal.email} dan akun login aktif.`);
      setTimeout(() => setSavedNotice(null), 3500);
      setCredentialModal(null);
      await loadUsers();
    } catch (err) {
      alert(`Pengiriman via SMTP: ${err.message}\n\nAnda dapat menggunakan tombol alternatif: "Buka Email Client" atau "Kirim WhatsApp".`);
    } finally {
      setSendingEmail(false);
    }
  };

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      const name = (u.fullName || u.username || '').toLowerCase();
      const nip = (u.nimNip || '').toLowerCase();
      const matchSearch = !search.trim() || name.includes(search.toLowerCase()) || nip.includes(search.toLowerCase());

      let matchTab = true;
      if (activeTabFilter === 'GURU_TENDIK') {
        matchTab = u.category === 'GURU_TENDIK';
      } else if (activeTabFilter === 'SISWA') {
        matchTab = u.category === 'SISWA';
      } else if (activeTabFilter === 'SYSTEM_ADMIN') {
        matchTab = u.category === 'SYSTEM_ADMIN';
      }

      return matchSearch && matchTab;
    });
  }, [users, search, activeTabFilter]);

  const teacherStaffCount = useMemo(() => users.filter((u) => u.category === 'GURU_TENDIK').length, [users]);
  const studentCount = useMemo(() => users.filter((u) => u.category === 'SISWA').length, [users]);
  const adminCount = useMemo(() => users.filter((u) => u.category === 'SYSTEM_ADMIN').length, [users]);

  return (
    <div className="page space-y-6">
      {/* Header */}
      <PageHeader
        badge="Kontrol Akses & Layanan"
        category="admin"
        metaBadges={[
          { label: `${users.length} Pengguna`, category: 'data' },
        ]}
        title="Pengguna & Akses Layanan"
        keyword="Akses Layanan"
        subtitle="Kelola akses layanan Guru, Proktor, Pustakawan, dan Siswa. Kendali Admin Sekolah hanya dimiliki akun pusat."
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={loadUsers}
            disabled={loading}
            loading={loading}
            startIcon={<ArrowsClockwise size={16} weight="bold" aria-hidden="true" />}
          >
            Segarkan Data
          </Button>
        }
      />

      {savedNotice && (
        <div className="alert alert-success">
          <span>{savedNotice}</span>
        </div>
      )}

      {errorMessage && (
        <div className="alert alert-danger">
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Ringkasan Registri Aplikasi */}
      <Panel icon={<SquaresFour size={20} weight="duotone" />} title="Pengguna & Akses Layanan" className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {APPS.map((app) => (
            <Tile key={app.id} category={app.category} className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="list-title">{app.name}</span>
                <Badge tone={app.tone} className="shrink-0">
                  {app.statusLabel}
                </Badge>
              </div>
              <p className="card-subtitle">
                Peran: {app.roles.map((r) => r.label).join(', ')}
              </p>
            </Tile>
          ))}
        </div>
      </Panel>

      {/* Tab Filter Kategori Pengguna */}
      <div className="tabs">
        {[
          { key: 'GURU_TENDIK', label: `Guru & Tenaga Kependidikan (${teacherStaffCount})` },
          { key: 'SISWA', label: `Siswa (${studentCount})` },
          { key: 'SYSTEM_ADMIN', label: `Admin Sekolah (${adminCount})` },
          { key: 'ALL', label: `Semua Pengguna (${users.length})` },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTabFilter(tab.key)}
            className={`tab ${activeTabFilter === tab.key ? 'is-active' : ''}`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tabel Matriks Akses Pengguna */}
      <Panel className="p-0 overflow-hidden">
        <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <input
            type="text"
            placeholder="Cari nama atau NIP/NISN..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input w-full sm:w-72"
          />

          <span className="hint m-0">
            Menampilkan {filteredUsers.length} pengguna
          </span>
        </div>

        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Nama Pengguna &amp; NIP/NISN</th>
                <th>Peran Utama SSO</th>
                <th>Belajar &amp; CBT</th>
                <th>e-Rapor</th>
                <th>e-Perpus</th>
                <th>Presensi</th>
                <th className="text-center">Aksi &amp; Kredensial</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="7" className="text-center py-8">
                    <span className="list-meta">
                      Memuat sinkronisasi data master dan akun dari database...
                    </span>
                  </td>
                </tr>
              ) : filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan="7" className="text-center py-8">
                    <span className="list-meta">
                      Tidak ada pengguna dalam kategori ini. Tambahkan data di menu Data Master.
                    </span>
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => {
                  const userAccess = accessMap[u.id] || {
                    ssoRole: 'GURU',
                    elearning: 'NONE',
                    erapor: 'NONE',
                    eperpus: 'NONE',
                    presensi: 'NONE',
                  };
                  const isSaving = savingId === u.id;
                  const isCentralAdmin = String(u.username || '').toLowerCase() === CENTRAL_ADMIN_USERNAME.toLowerCase();

                  return (
                    <tr key={u.id}>
                      {/* Kolom 1: Identitas */}
                      <td>
                        <p className="list-title">{u.fullName}</p>
                        <p className="list-meta">{u.nimNip || '-'}</p>
                        {u.email && <p className="list-meta">{u.email}</p>}
                      </td>

                      {/* Kolom 2: Peran Utama Akun SSO */}
                      <td>
                        <div className="space-y-1">
                          <select
                            value={userAccess.ssoRole || 'GURU'}
                            onChange={(e) => handleRoleChange(u.id, 'ssoRole', e.target.value)}
                            disabled={isCentralAdmin}
                            className="input"
                          >
                            {isCentralAdmin && <option value="ADMIN">Admin Sekolah</option>}
                            <option value="GURU_PROKTOR">Guru + Proktor (2 Akses)</option>
                            <option value="PROKTOR">Proktor CBT Murni</option>
                            {userAccess.ssoRole === 'PUSTAKAWAN' && <option value="PUSTAKAWAN">Pustakawan</option>}
                            <option value="KEPALA_SEKOLAH">Kepala Sekolah</option>
                            <option value="GURU">Guru (Tenaga Pendidik)</option>
                            <option value="TENAGA_KEPENDIDIKAN">Tenaga Kependidikan (TU/Staf)</option>
                            <option value="SISWA">Peserta Didik (Siswa)</option>
                          </select>
                          {!u.hasAccount && (
                            <Badge category="perhatian">Belum Aktivasi</Badge>
                          )}
                        </div>
                      </td>

                      {/* Kolom 3: Otorisasi Spenspra Belajar (LMS & CBT) */}
                      <td>
                        <select
                          value={userAccess.elearning || 'NONE'}
                          onChange={(e) => handleRoleChange(u.id, 'elearning', e.target.value)}
                          disabled={isCentralAdmin}
                          className="input"
                        >
                          <option value="NONE">Tanpa Akses</option>
                          <option value="GURU_PROKTOR">Guru + Proktor (2 Akses)</option>
                          <option value="PROKTOR">Proktor CBT</option>
                          {isCentralAdmin && <option value="ADMIN">Akses Admin Sekolah</option>}
                          <option value="GURU">Guru (Materi &amp; CBT)</option>
                          <option value="SISWA">Siswa (Belajar &amp; Ujian)</option>
                        </select>
                      </td>

                      {/* Kolom 4: Otorisasi e-Rapor */}
                      <td>
                        <select
                          value={userAccess.erapor || 'NONE'}
                          onChange={(e) => handleRoleChange(u.id, 'erapor', e.target.value)}
                          disabled={isCentralAdmin}
                          className="input"
                        >
                          <option value="NONE">Tanpa Akses</option>
                          {isCentralAdmin && <option value="ADMIN">Akses Admin Sekolah</option>}
                          <option value="GURU">Guru (Mapel/Walas)</option>
                          <option value="KEPALA_SEKOLAH">Kepala Sekolah (Pantau)</option>
                          <option value="SISWA">Siswa (Lihat Rapor)</option>
                        </select>
                      </td>

                      {/* Kolom 5: Otorisasi e-Perpus */}
                      <td>
                        <select
                          value={userAccess.eperpus || 'NONE'}
                          onChange={(e) => handleRoleChange(u.id, 'eperpus', e.target.value)}
                          disabled={isCentralAdmin}
                          className="input"
                        >
                          <option value="NONE">Tanpa Akses</option>
                          {isCentralAdmin && <option value="ADMIN">Akses Admin Sekolah</option>}
                          {userAccess.eperpus === 'PUSTAKAWAN' && <option value="PUSTAKAWAN">Pustakawan</option>}
                          <option value="GURU">Guru (Peminjaman)</option>
                          <option value="SISWA">Siswa (Riwayat &amp; Pinjam)</option>
                        </select>
                      </td>

                      {/* Kolom 6: Otorisasi Presensi (Absen) */}
                      <td>
                        <select
                          value={userAccess.presensi || 'NONE'}
                          onChange={(e) => handleRoleChange(u.id, 'presensi', e.target.value)}
                          disabled={isCentralAdmin}
                          className="input"
                        >
                          <option value="NONE">Tanpa Akses</option>
                          {isCentralAdmin && <option value="ADMIN">Akses Admin Sekolah</option>}
                          <option value="GURU">Guru (Buka Sesi &amp; Scan)</option>
                          <option value="SISWA">Siswa (Kartu Barcode)</option>
                        </select>
                      </td>

                      {/* Kolom 7: Aksi */}
                      <td className="text-center">
                        <div className="actions justify-center">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleOpenCredentialModal(u)}
                            title="Kirim detail akun ke pengguna"
                          >
                            Kirim Akun
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => handleSaveAccess(u)}
                            disabled={isSaving}
                            loading={isSaving}
                            title="Simpan otorisasi ke database"
                          >
                            {isSaving ? 'Menyimpan...' : 'Simpan'}
                          </Button>
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() => handleDeleteUser(u)}
                            title="Hapus dari data master & akun"
                          >
                            Hapus
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* MODAL PENGIRIMAN KREDENSIAL */}
      {credentialModal && (
        <div className="modal-overlay">
          <div className="modal">
            <div className="modal-head">
              <div>
                <h3 className="card-title">Kirim Akses Akun SSO</h3>
                <p className="modal-subtitle">
                  Kirimkan detail login (Username &amp; Password) kepada {credentialModal.fullName}.
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setCredentialModal(null)}
                aria-label="Tutup modal"
                className="btn-icon"
              >
                <X size={16} weight="bold" aria-hidden="true" />
              </Button>
            </div>

            <div className="modal-body space-y-4">
              <div className="kv-panel text-xs">
                <div className="kv-row">
                  <span className="list-meta">Nama Pengguna:</span>
                  <span className="list-title">{credentialModal.fullName}</span>
                </div>
                <div className="kv-row">
                  <span className="list-meta">Username SSO:</span>
                  <Badge category="sso">{credentialModal.username}</Badge>
                </div>
                <div className="field pt-1">
                  <label className="label">Kata Sandi Akun (Ditentukan oleh Admin):</label>
                  <div className="relative">
                    <input
                      type={showPasswordInModal ? 'text' : 'password'}
                      name="app_access_new_password"
                      autoComplete="new-password"
                      value={credentialModal.defaultPassword}
                      onChange={(e) =>
                        setCredentialModal({ ...credentialModal, defaultPassword: e.target.value })
                      }
                      placeholder="Tentukan kata sandi untuk akun ini"
                      className="input pr-10"
                    />
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setShowPasswordInModal((prev) => !prev)}
                      className="btn-icon absolute right-1 top-1/2 -translate-y-1/2"
                      aria-label={showPasswordInModal ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                      title={showPasswordInModal ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                    >
                      {showPasswordInModal ? (
                        <EyeSlash size={16} weight="duotone" aria-hidden="true" />
                      ) : (
                        <Eye size={16} weight="duotone" aria-hidden="true" />
                      )}
                    </Button>
                  </div>
                  <div className="flex justify-between items-center gap-2 mt-1.5">
                    <p className="hint m-0">
                      Kata sandi dibuat langsung oleh Admin (bukan acak).
                    </p>
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={savingPassword}
                      loading={savingPassword}
                      onClick={handleSavePasswordDirect}
                      className="shrink-0"
                    >
                      {savingPassword ? 'Menyimpan...' : '✓ Terapkan Sandi ke Akun'}
                    </Button>
                  </div>
                </div>
                <div className="kv-row">
                  <span className="list-meta">Email Tujuan:</span>
                  {credentialModal.email ? (
                    <span className="list-title">{credentialModal.email}</span>
                  ) : (
                    <Badge tone="danger">Belum diisi</Badge>
                  )}
                </div>
                <div className="kv-row">
                  <span className="list-meta">No. WhatsApp:</span>
                  <span className="list-title">{credentialModal.phone || 'Belum diisi'}</span>
                </div>
              </div>

              <div className="space-y-2">
                <p className="label">Pilih Metode Pengiriman:</p>

                <div className="grid gap-2 sm:grid-cols-2">
                  <Tile
                    category="akademik"
                    interactive
                    disabled={sendingEmail || !credentialModal.email}
                    onClick={handleSendEmailDirect}
                    className="text-left disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <div className="flex items-center gap-2">
                      <PaperPlaneTilt size={16} weight="duotone" className="text-[var(--tone)] shrink-0" aria-hidden="true" />
                      <p className="list-title">
                        {sendingEmail ? 'Sedang Mengirim...' : 'Kirim Email Otomatis'}
                      </p>
                    </div>
                    <p className="list-meta mt-0.5">Kirim notifikasi via server SMTP</p>
                  </Tile>

                  {/* Dynamic Portal Login URL */}
                  {(() => {
                    const portalUrl = typeof window !== 'undefined' ? `${window.location.origin}/login` : 'https://sso.spenspra.com/login';
                    return (
                      <>
                        <Tile
                          category="data"
                          interactive
                          href={`mailto:${credentialModal.email}?subject=Kredensial%20Akun%20SSO%20SMPN%201%20Prambon&body=Yth.%20${encodeURIComponent(
                            credentialModal.fullName
                          )},%0A%0ABerikut%20adalah%20informasi%20akses%20akun%20SSO%20SMPN%201%20Prambon%20Anda:%0A- Username:%20${encodeURIComponent(
                            credentialModal.username
                          )}%0A- Password:%20${encodeURIComponent(
                            credentialModal.defaultPassword
                          )}%0A- Tautan:%20${encodeURIComponent(portalUrl)}%0A%0ASilakan%20login%20dan%20segera%20ganti%20password%20Anda.`}
                          className="text-left"
                        >
                          <div className="flex items-center gap-2">
                            <EnvelopeSimple size={16} weight="duotone" className="text-[var(--tone)] shrink-0" aria-hidden="true" />
                            <p className="list-title">Buka Email Client</p>
                          </div>
                          <p className="list-meta mt-0.5">Buka via Outlook / Gmail</p>
                        </Tile>

                        <Tile
                          category="layanan"
                          interactive
                          external
                          href={`https://wa.me/${(credentialModal.phone || '').replace(/[^0-9]/g, '')}?text=Halo%20${encodeURIComponent(
                            credentialModal.fullName
                          )},%20berikut%20adalah%20akun%20SSO%20SMPN%201%20Prambon%20Anda:%0AUsername:%20${encodeURIComponent(
                            credentialModal.username
                          )}%0APassword:%20${encodeURIComponent(
                            credentialModal.defaultPassword
                          )}%0APortal:%20${encodeURIComponent(portalUrl)}`}
                          className="text-left"
                        >
                          <div className="flex items-center gap-2">
                            <PaperPlaneTilt size={16} weight="duotone" className="text-[var(--tone)] shrink-0" aria-hidden="true" />
                            <p className="list-title">Kirim WhatsApp</p>
                          </div>
                          <p className="list-meta mt-0.5">Kirimkan format teks via WA Web</p>
                        </Tile>

                        <Tile
                          category="perhatian"
                          interactive
                          onClick={() => {
                            const text = `Akun SSO SMPN 1 Prambon:\nNama: ${credentialModal.fullName}\nUsername: ${credentialModal.username}\nPassword: ${credentialModal.defaultPassword}\nPortal: ${portalUrl}`;
                            navigator.clipboard.writeText(text);
                            setSavedNotice('Kredensial berhasil disalin ke clipboard!');
                            setTimeout(() => setSavedNotice(null), 3000);
                          }}
                          className="text-left"
                        >
                          <div className="flex items-center gap-2">
                            <Copy size={16} weight="duotone" className="text-[var(--tone)] shrink-0" aria-hidden="true" />
                            <p className="list-title">Salin Teks</p>
                          </div>
                          <p className="list-meta mt-0.5">Salin teks kredensial cepat</p>
                        </Tile>
                      </>
                    );
                  })()}
                </div>
              </div>
            </div>

            <div className="modal-foot">
              <Button
                variant="secondary"
                onClick={() => setCredentialModal(null)}
              >
                Tutup
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal */}
      <ConfirmModal
        {...confirmModal}
        onCancel={() => setConfirmModal((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
}
