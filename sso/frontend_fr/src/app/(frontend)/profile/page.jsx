'use client';

import React, { useState, useEffect } from 'react';
import { ArrowLeft, Key, UserCircle } from '@phosphor-icons/react';
import { useAuth } from '@/lib/features/auth/presentation/useAuth';
import { getDefaultLandingPath } from '@/lib/access/portalAccess';
import { tokenStorage } from '@/lib/common/tokenStorage';
import { accountApiAdapter } from '@/lib/features/auth/infrastructure/accountApiAdapter';
import {
  Badge,
  Button,
  PageHeader,
  Panel,
} from '@/components/ui';

export default function ProfilePage() {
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
      phone: currentUser.phone || '',
      photoUrl: currentUser.photoUrl || currentUser.photo_url || '',
      oldPassword: '',
      newPassword: '',
      confirmPassword: '',
    });
  }, [user]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setStatusMessage(null);

    if (form.newPassword) {
      if (form.newPassword.length < 6) {
        setStatusMessage({ type: 'error', text: 'Password baru minimal harus 6 karakter.' });
        return;
      }
      if (form.newPassword !== form.confirmPassword) {
        setStatusMessage({ type: 'error', text: 'Konfirmasi password baru tidak cocok.' });
        return;
      }
    }

    setSaving(true);
    try {
      const payload = {
        username: form.username,
        full_name: form.fullName,
        phone: form.phone,
        photo_url: form.photoUrl,
        old_password: form.oldPassword,
        new_password: form.newPassword,
      };

      await accountApiAdapter.updateProfile(profile.id, payload);

      const currentUser = tokenStorage.getUser() || {};
      const newUserData = {
        ...currentUser,
        username: form.username,
        fullName: form.fullName,
        full_name: form.fullName,
        phone: form.phone,
        photoUrl: form.photoUrl,
        photo_url: form.photoUrl,
      };
      tokenStorage.setUser(newUserData);

      setProfile((prev) => ({
        ...prev,
        username: form.username,
        fullName: form.fullName,
        phone: form.phone,
        photoUrl: form.photoUrl,
      }));

      setForm((prev) => ({
        ...prev,
        oldPassword: '',
        newPassword: '',
        confirmPassword: '',
      }));

      setStatusMessage({
        type: 'success',
        text: 'Profil dan kata sandi akun berhasil diperbarui.',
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

  const homeHref = getDefaultLandingPath(user) || '/';

  return (
    <div className="page space-y-6">
      <PageHeader
        backAction={
          <Button
            variant="secondary"
            size="sm"
            href={homeHref}
            startIcon={<ArrowLeft size={16} weight="bold" aria-hidden="true" />}
          >
            Kembali ke Menu Utama
          </Button>
        }
        badge="Akun & Keamanan SSO"
        category="akun"
        title="Profil Akun & Pengaturan Sandi"
        keyword="Profil"
        subtitle="Informasi identitas pengguna, penugasan mata pelajaran, dan pengaturan kata sandi."
      />

      {/* Alert Banner */}
      {statusMessage && (
        <div
          className={`alert ${
            statusMessage.type === 'success' ? 'alert-success' : 'alert-danger'
          }`}
        >
          <span>{statusMessage.text}</span>
        </div>
      )}

      {/* Main Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-start">
        {/* Left Column: Identitas */}
        <div>
          <Panel
            title={profile.fullName || 'Nama Pengguna'}
            subtitle={`NIP / NISN: ${profile.nip}`}
            icon={<UserCircle size={20} weight="duotone" />}
            badges={<Badge category="data">{profile.roleName || 'Civitas'}</Badge>}
          >
            <div className="kv-panel">
              <div className="kv-row">
                <span className="list-meta">Inisial:</span>
                <Badge category="akademik">{profile.fullName?.charAt(0) || 'G'}</Badge>
              </div>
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
        </div>

        {/* Right Column: Edit Profile & Password Form */}
        <div className="md:col-span-2">
          <Panel
            title="Ubah Informasi Profil & Kata Sandi"
            subtitle="Kosongkan bagian kata sandi jika Anda hanya ingin memperbarui informasi kontak."
            icon={<Key size={20} weight="duotone" />}
            className="space-y-5"
          >
            <form onSubmit={handleSubmit} className="form space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="field">
                  <label className="label">Nama Lengkap</label>
                  <input
                    type="text"
                    required
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                    className="input"
                  />
                </div>

                <div className="field">
                  <label className="label">Nomor WhatsApp / HP</label>
                  <input
                    type="text"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="08123456789"
                    className="input"
                  />
                </div>
              </div>

              <div className="field">
                <label className="label">Username Akun</label>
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

              <div className="kv-panel space-y-3.5">
                <h4 className="list-title m-0">Ganti Kata Sandi (Opsional)</h4>

                <div className="field">
                  <label className="label">Kata Sandi Lama</label>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={form.oldPassword}
                    onChange={(e) => setForm({ ...form, oldPassword: e.target.value })}
                    placeholder="Masukkan kata sandi saat ini"
                    className="input"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="field">
                    <label className="label">Kata Sandi Baru</label>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={form.newPassword}
                      onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
                      placeholder="Minimal 6 karakter"
                      className="input"
                    />
                  </div>

                  <div className="field">
                    <label className="label">Ulangi Kata Sandi Baru</label>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={form.confirmPassword}
                      onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
                      placeholder="Konfirmasi kata sandi"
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
              </div>

              <div className="actions justify-end pt-2">
                <Button
                  type="submit"
                  variant="primary"
                  loading={saving}
                >
                  {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
                </Button>
              </div>
            </form>
          </Panel>
        </div>
      </div>
    </div>
  );
}
