'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  CheckCircle,
  Eye,
  EyeSlash,
  IdentificationCard,
  LockKey,
  User,
  Warning,
} from '@phosphor-icons/react';
import { Badge, Button, PageHeader, Panel, Tile } from '@/components/ui';
import { useAuth } from '@/lib/features/auth/presentation/useAuth';
import { tokenStorage } from '@/lib/common/tokenStorage';
import { accountApiAdapter } from '@/lib/features/auth/infrastructure/accountApiAdapter';

function ProfileContent() {
  const searchParams = useSearchParams();
  const initialTabParam = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState(
    initialTabParam === 'password' ? 'password' : 'profile'
  );

  const { user } = useAuth();
  const [profile, setProfile] = useState({
    id: '',
    fullName: '',
    nip: '',
    username: '',
    email: '',
    phone: '',
    photoUrl: '',
    courseNames: [],
    classCodes: [],
    roleName: '',
  });

  const [form, setForm] = useState({
    username: '',
    fullName: '',
    email: '',
    phone: '',
    photoUrl: '',
    oldPassword: '',
    newPassword: '',
    confirmPassword: '',
  });

  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState(null);

  useEffect(() => {
    if (initialTabParam === 'password') {
      setActiveTab('password');
    } else if (initialTabParam === 'profile') {
      setActiveTab('profile');
    }
  }, [initialTabParam]);

  useEffect(() => {
    const currentUser = tokenStorage.getUser() || user;
    if (!currentUser) return;

    const courseList = currentUser.course_names || currentUser.courseNames || [];
    const classList = currentUser.class_codes || currentUser.classCodes || [];

    setProfile({
      id: currentUser.id || '',
      fullName: currentUser.fullName || currentUser.full_name || '',
      nip: currentUser.nimNip || currentUser.nim_nip || currentUser.nip || '-',
      username: currentUser.username || '',
      email: currentUser.email || '',
      phone: currentUser.phone || '',
      photoUrl: currentUser.photoUrl || currentUser.photo_url || '',
      courseNames: courseList,
      classCodes: classList,
      roleName: currentUser.roleName || currentUser.role_name || 'Guru',
    });

    setForm({
      username: currentUser.username || '',
      fullName: currentUser.fullName || currentUser.full_name || '',
      email: currentUser.email || '',
      phone: currentUser.phone || '',
      photoUrl: currentUser.photoUrl || currentUser.photo_url || '',
      oldPassword: '',
      newPassword: '',
      confirmPassword: '',
    });
  }, [user]);

  const handleSubmitProfile = async (e) => {
    e.preventDefault();
    setStatusMessage(null);

    if (!form.fullName.trim()) {
      setStatusMessage({ type: 'error', text: 'Nama lengkap wajib diisi.' });
      return;
    }
    if (!form.username.trim()) {
      setStatusMessage({ type: 'error', text: 'Username wajib diisi.' });
      return;
    }

    setSaving(true);
    try {
      const payload = {
        username: form.username.trim(),
        full_name: form.fullName.trim(),
        email: form.email ? form.email.trim() : '',
        phone: form.phone.trim(),
        photo_url: form.photoUrl,
      };

      await accountApiAdapter.updateProfile(profile.id, payload);

      const currentUser = tokenStorage.getUser() || {};
      const newUserData = {
        ...currentUser,
        username: payload.username,
        fullName: payload.full_name,
        full_name: payload.full_name,
        email: payload.email,
        phone: payload.phone,
        photoUrl: payload.photo_url,
      };
      tokenStorage.setUser(newUserData);

      setProfile((prev) => ({
        ...prev,
        username: payload.username,
        fullName: payload.full_name,
        email: payload.email,
        phone: payload.phone,
      }));

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('user-profile-updated', { detail: newUserData }));
      }

      setStatusMessage({
        type: 'success',
        text: 'Informasi profil akun dan kontak berhasil diperbarui & disinkronkan ke Superadmin.',
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err.message || 'Gagal menyimpan perubahan profil.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitPassword = async (e) => {
    e.preventDefault();
    setStatusMessage(null);

    if (!form.newPassword) {
      setStatusMessage({ type: 'error', text: 'Kata sandi baru wajib diisi.' });
      return;
    }
    if (form.newPassword.length < 6) {
      setStatusMessage({ type: 'error', text: 'Password baru minimal harus 6 karakter.' });
      return;
    }
    if (form.newPassword !== form.confirmPassword) {
      setStatusMessage({ type: 'error', text: 'Konfirmasi password baru tidak cocok.' });
      return;
    }

    setSaving(true);
    try {
      const payload = {
        username: form.username,
        full_name: form.fullName,
        phone: form.phone,
        old_password: form.oldPassword,
        new_password: form.newPassword,
      };

      await accountApiAdapter.updateProfile(profile.id, payload);

      setForm((prev) => ({
        ...prev,
        oldPassword: '',
        newPassword: '',
        confirmPassword: '',
      }));

      setStatusMessage({
        type: 'success',
        text: 'Kata sandi akun Anda berhasil diperbarui dengan aman.',
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err.message || 'Gagal mengubah kata sandi.',
      });
    } finally {
      setSaving(false);
    }
  };

  const initials =
    (profile.fullName || profile.username || 'GR')
      .split(' ')
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('') || 'GR';

  return (
    <div className="page">
      {/* Header */}
      <PageHeader
        badge="Identitas & Keamanan"
        category="akun"
        metaBadges={[{ label: profile.roleName || 'Guru', tone: 'success' }]}
        title="Profil Akun & Pengaturan Akses"
        keyword="Profil"
        subtitle="Kelola data diri, kontak, dan keamanan kata sandi akun SMPN 1 Prambon."
      />

      {/* Alert Banner */}
      {statusMessage && (
        <div
          className={`alert items-center ${
            statusMessage.type === 'success' ? 'alert-success' : 'alert-danger'
          }`}
        >
          {statusMessage.type === 'success' ? (
            <CheckCircle size={18} weight="duotone" aria-hidden="true" />
          ) : (
            <Warning size={18} weight="duotone" aria-hidden="true" />
          )}
          <span>{statusMessage.text}</span>
        </div>
      )}

      {/* Main Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Left Column: Identitas */}
        <Panel
          title="Identitas Akun"
          icon={<IdentificationCard size={20} weight="duotone" aria-hidden="true" />}
          badges={<Badge tone="success">{profile.roleName || 'Guru'}</Badge>}
        >
          <Tile tone="primary" className="flex flex-col items-center text-center gap-3">
            <span className="tile__icon font-bold" aria-hidden="true">
              {initials}
            </span>

            <div className="space-y-1 min-w-0 w-full">
              <h2 className="card-title m-0 truncate">
                {profile.fullName || 'Nama Pengguna'}
              </h2>
              <p className="list-meta m-0">NIP: {profile.nip}</p>
            </div>
          </Tile>

          <div className="kv-panel text-left">
            <div className="kv-row">
              <span className="list-meta">Username:</span>
              <span className="list-title">@{profile.username}</span>
            </div>
            <div className="kv-row">
              <span className="list-meta">No. Telepon:</span>
              <span className="list-title">{profile.phone || '-'}</span>
            </div>
            <div className="kv-row">
              <span className="list-meta">Email:</span>
              <span className="list-title truncate">{profile.email || '-'}</span>
            </div>
          </div>
        </Panel>

        {/* Right Column: Tabbed Form */}
        <Panel
          className="md:col-span-2"
          title="Pengaturan Profil & Keamanan"
          icon={<User size={20} weight="duotone" aria-hidden="true" />}
        >
          {/* Tab Bar */}
          <div className="tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'profile'}
              onClick={() => {
                setActiveTab('profile');
                setStatusMessage(null);
              }}
              className={`tab ${activeTab === 'profile' ? 'is-active' : ''}`}
            >
              <User size={16} weight="duotone" aria-hidden="true" />
              <span>Update Profile</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'password'}
              onClick={() => {
                setActiveTab('password');
                setStatusMessage(null);
              }}
              className={`tab ${activeTab === 'password' ? 'is-active' : ''}`}
            >
              <LockKey size={16} weight="duotone" aria-hidden="true" />
              <span>Ubah Password</span>
            </button>
          </div>

          {activeTab === 'profile' && (
            <form onSubmit={handleSubmitProfile} className="space-y-4">
              <div>
                <h3 className="card-title m-0">Perbarui Data Pribadi</h3>
                <p className="card-subtitle">
                  Ubah nama lengkap, username, dan kontak nomor telepon akun Anda.
                </p>
              </div>

              <div className="form">
                <div className="field">
                  <label htmlFor="profile-fullname" className="label required">
                    Nama Lengkap
                  </label>
                  <input
                    id="profile-fullname"
                    type="text"
                    required
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                    className="input"
                  />
                </div>

                <div className="field">
                  <label htmlFor="profile-username" className="label required">
                    Username Akun
                  </label>
                  <input
                    id="profile-username"
                    type="text"
                    required
                    value={form.username}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        username: e.target.value.toLowerCase().replace(/\s+/g, '_'),
                      })
                    }
                    className="input"
                  />
                </div>

                <div className="field">
                  <label htmlFor="profile-email" className="label">
                    Alamat Email Guru
                  </label>
                  <input
                    id="profile-email"
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="nama.guru@smpn1prambon.sch.id"
                    className="input"
                  />
                  <span className="hint">Tersinkronisasi ke Superadmin SSO.</span>
                </div>

                <div className="field">
                  <label htmlFor="profile-phone" className="label">
                    Nomor WhatsApp / HP
                  </label>
                  <input
                    id="profile-phone"
                    type="tel"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="08123456789"
                    className="input"
                  />
                  <span className="hint">Tersinkronisasi ke Superadmin SSO.</span>
                </div>
              </div>

              <div className="actions pt-1">
                <Button
                  type="submit"
                  variant="primary"
                  loading={saving}
                >
                  {saving ? 'Menyimpan...' : 'Simpan Pembaruan Profil'}
                </Button>
              </div>
            </form>
          )}

          {activeTab === 'password' && (
            <form onSubmit={handleSubmitPassword} className="space-y-4">
              <div>
                <h3 className="card-title m-0">Perbarui Kata Sandi</h3>
                <p className="card-subtitle">
                  Ganti kata sandi akun Anda secara berkala untuk menjaga keamanan.
                </p>
              </div>

              <div className="form">
                <div className="field field-full">
                  <label htmlFor="old-password" className="label">
                    Kata Sandi Lama (Opsional / Saat Ini)
                  </label>
                  <div className="relative">
                    <input
                      id="old-password"
                      type={showPassword ? 'text' : 'password'}
                      value={form.oldPassword}
                      onChange={(e) => setForm({ ...form, oldPassword: e.target.value })}
                      placeholder="Masukkan kata sandi saat ini jika ada"
                      className="input pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="btn btn-ghost btn-sm btn-icon absolute right-1 top-1"
                      aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                    >
                      {showPassword ? (
                        <EyeSlash size={16} weight="duotone" aria-hidden="true" />
                      ) : (
                        <Eye size={16} weight="duotone" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="field">
                  <label htmlFor="new-password" className="label required">
                    Kata Sandi Baru
                  </label>
                  <div className="relative">
                    <input
                      id="new-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={form.newPassword}
                      onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
                      placeholder="Minimal 6 karakter"
                      className="input pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="btn btn-ghost btn-sm btn-icon absolute right-1 top-1"
                      aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                    >
                      {showPassword ? (
                        <EyeSlash size={16} weight="duotone" aria-hidden="true" />
                      ) : (
                        <Eye size={16} weight="duotone" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="field">
                  <label htmlFor="confirm-password" className="label required">
                    Konfirmasi Kata Sandi Baru
                  </label>
                  <div className="relative">
                    <input
                      id="confirm-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={form.confirmPassword}
                      onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
                      placeholder="Ketik ulang kata sandi baru"
                      className="input pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="btn btn-ghost btn-sm btn-icon absolute right-1 top-1"
                      aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                    >
                      {showPassword ? (
                        <EyeSlash size={16} weight="duotone" aria-hidden="true" />
                      ) : (
                        <Eye size={16} weight="duotone" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                <label htmlFor="showPass" className="check field-full">
                  <input
                    type="checkbox"
                    id="showPass"
                    checked={showPassword}
                    onChange={(e) => setShowPassword(e.target.checked)}
                  />
                  <span>Tampilkan karakter kata sandi</span>
                </label>
              </div>

              <div className="actions pt-1">
                <Button
                  type="submit"
                  variant="primary"
                  loading={saving}
                >
                  {saving ? 'Menyimpan...' : 'Perbarui Kata Sandi'}
                </Button>
              </div>
            </form>
          )}
        </Panel>
      </div>
    </div>
  );
}

export default function ProfilePage() {
  return (
    <Suspense
      fallback={
        <div className="page">
          <div className="empty">Memuat profil...</div>
        </div>
      }
    >
      <ProfileContent />
    </Suspense>
  );
}
