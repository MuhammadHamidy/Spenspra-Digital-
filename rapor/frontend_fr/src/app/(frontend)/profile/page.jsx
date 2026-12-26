'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  CheckCircle,
  FloppyDisk,
  Key,
  UserCircle,
  WarningCircle,
} from '@phosphor-icons/react';
import { useAuth } from '@/lib/features/auth/presentation/useAuth';
import { tokenStorage } from '@/lib/common/tokenStorage';
import { accountApiAdapter } from '@/lib/features/auth/infrastructure/accountApiAdapter';
import { Badge, Button, PageHeader, Panel } from '@/components/ui';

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

  const initials = (profile.fullName || profile.username || 'GR')
    .split(' ')
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('') || 'GR';

  return (
    <div className="page">
      {/* Header */}
      <PageHeader
        badge="Akun Pengguna"
        category="akun"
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
            <CheckCircle size={20} weight="duotone" className="shrink-0" aria-hidden="true" />
          ) : (
            <WarningCircle size={20} weight="duotone" className="shrink-0" aria-hidden="true" />
          )}
          <span>{statusMessage.text}</span>
        </div>
      )}

      {/* Main Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Left Column: Identitas */}
        <div className="space-y-4">
          <Panel className="text-center">
            <div className="flex justify-center">
              <div className="shell-avatar">{initials}</div>
            </div>

            <div className="space-y-1">
              <h2 className="card-title m-0">{profile.fullName || 'Nama Pengguna'}</h2>
              <p className="list-meta m-0">NIP: {profile.nip}</p>
              <Badge tone="primary">{profile.roleName || 'Guru'}</Badge>
            </div>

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
                <span className="list-title truncate max-w-[150px]">{profile.email || '-'}</span>
              </div>
            </div>
          </Panel>
        </div>

        {/* Right Column: Tabbed Form */}
        <div className="md:col-span-2">
          <Panel>
            {/* Tab Bar */}
            <div className="tabs">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('profile');
                  setStatusMessage(null);
                }}
                className={`tab ${activeTab === 'profile' ? 'is-active' : ''}`}
              >
                <UserCircle size={16} weight="duotone" aria-hidden="true" />
                <span>Update Profile</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('password');
                  setStatusMessage(null);
                }}
                className={`tab ${activeTab === 'password' ? 'is-active' : ''}`}
              >
                <Key size={16} weight="duotone" aria-hidden="true" />
                <span>Ubah Password</span>
              </button>
            </div>

            <div>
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
                      <label className="label required">Nama Lengkap</label>
                      <input
                        type="text"
                        required
                        value={form.fullName}
                        onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                        className="input"
                      />
                    </div>

                    <div className="field">
                      <label className="label required">Username Akun</label>
                      <input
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
                      <label className="label">Alamat Email Guru</label>
                      <input
                        type="email"
                        value={form.email}
                        onChange={(e) => setForm({ ...form, email: e.target.value })}
                        placeholder="nama.guru@smpn1prambon.sch.id"
                        className="input"
                      />
                      <span className="hint">Tersinkronisasi ke Superadmin SSO.</span>
                    </div>

                    <div className="field">
                      <label className="label">Nomor WhatsApp / HP</label>
                      <input
                        type="tel"
                        value={form.phone}
                        onChange={(e) => setForm({ ...form, phone: e.target.value })}
                        placeholder="08123456789"
                        className="input"
                      />
                      <span className="hint">Tersinkronisasi ke Superadmin SSO.</span>
                    </div>
                  </div>

                  <div className="actions">
                    <Button
                      type="submit"
                      variant="primary"
                      disabled={saving}
                      loading={saving}
                      startIcon={<FloppyDisk size={16} weight="duotone" aria-hidden="true" />}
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

                  <div className="field">
                    <label className="label">Kata Sandi Lama (Opsional / Saat Ini)</label>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={form.oldPassword}
                      onChange={(e) => setForm({ ...form, oldPassword: e.target.value })}
                      placeholder="Masukkan kata sandi saat ini jika ada"
                      className="input"
                    />
                  </div>

                  <div className="form">
                    <div className="field">
                      <label className="label required">Kata Sandi Baru</label>
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={form.newPassword}
                        onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
                        placeholder="Minimal 6 karakter"
                        className="input"
                      />
                    </div>

                    <div className="field">
                      <label className="label required">Konfirmasi Kata Sandi Baru</label>
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={form.confirmPassword}
                        onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
                        placeholder="Ketik ulang kata sandi baru"
                        className="input"
                      />
                    </div>
                  </div>

                  <label htmlFor="showPass" className="check">
                    <input
                      type="checkbox"
                      id="showPass"
                      checked={showPassword}
                      onChange={(e) => setShowPassword(e.target.checked)}
                    />
                    <span>Tampilkan karakter kata sandi</span>
                  </label>

                  <div className="actions">
                    <Button
                      type="submit"
                      variant="primary"
                      disabled={saving}
                      loading={saving}
                      startIcon={<Key size={16} weight="duotone" aria-hidden="true" />}
                    >
                      {saving ? 'Menyimpan...' : 'Perbarui Kata Sandi'}
                    </Button>
                  </div>
                </form>
              )}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}

export default function ProfilePage() {
  return (
    <Suspense
      fallback={
        <div className="page">
          <Panel className="flex items-center justify-center gap-2 py-8">
            <span className="spinner" aria-hidden="true" />
            <span className="list-meta">Memuat profil...</span>
          </Panel>
        </div>
      }
    >
      <ProfileContent />
    </Suspense>
  );
}
