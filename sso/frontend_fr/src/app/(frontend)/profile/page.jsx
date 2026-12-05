'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/features/auth/presentation/useAuth';
import { getDefaultLandingPath } from '@/lib/access/portalAccess';
import { tokenStorage } from '@/lib/common/tokenStorage';
import { accountApiAdapter } from '@/lib/features/auth/infrastructure/accountApiAdapter';
import Button from '@/components/Button';
import Card from '@/components/Card';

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
    <div className="space-y-6 font-sans">
      <div>
        <Link
          href={homeHref}
          className="inline-flex items-center gap-2 rounded-md border border-neutral-300 bg-neutral-50 px-3.5 py-2 text-xs font-semibold text-neutral-1000 shadow-sm hover:bg-neutral-100 transition"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M19 12H5m5-5l-5 5 5 5" />
          </svg>
          <span>Kembali ke Menu Utama</span>
        </Link>
      </div>

      {/* Header Card */}
      <div className="rounded-lg border border-neutral-300 bg-neutral-50 p-5 sm:p-6 shadow-md">
        <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-primary-100 text-primary-800 border border-primary-300 mb-2">
          Akun &amp; Keamanan SSO
        </span>
        <h1 className="text-[22px] sm:text-[28px] font-bold leading-[1.3] text-neutral-1000">
          Profil Akun &amp; Pengaturan Sandi
        </h1>
        <p className="text-xs text-neutral-700 mt-1">
          Informasi identitas pengguna, penugasan mata pelajaran, dan pengaturan kata sandi.
        </p>
      </div>

      {/* Alert Banner */}
      {statusMessage && (
        <div
          className={`p-3.5 rounded-lg text-xs font-semibold border ${
            statusMessage.type === 'success'
              ? 'bg-success-50 border-success-300 text-success-800'
              : 'bg-danger-50 border-danger-300 text-danger-500'
          }`}
        >
          {statusMessage.text}
        </div>
      )}

      {/* Main Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Left Column: Identitas */}
        <div className="space-y-4">
          <Card className="text-center p-6 space-y-4 rounded-lg border border-neutral-300 bg-neutral-50 shadow-md">
            <div className="w-20 h-20 rounded-full bg-primary-100 text-primary-700 border border-primary-300 font-bold text-2xl flex items-center justify-center mx-auto">
              {profile.fullName?.charAt(0) || 'G'}
            </div>

            <div>
              <h2 className="text-base font-bold text-neutral-1000">
                {profile.fullName || 'Nama Pengguna'}
              </h2>
              <p className="text-xs text-neutral-700 mt-0.5 tabular-nums">
                NIP / NISN: {profile.nip}
              </p>
              <span className="inline-block mt-2 px-3 py-0.5 rounded-full bg-primary-100 border border-primary-300 text-xs font-semibold text-primary-800">
                {profile.roleName || 'Civitas'}
              </span>
            </div>

            <div className="pt-4 border-t border-neutral-300 text-left space-y-2 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-neutral-700">Username:</span>
                <span className="font-semibold text-neutral-1000">@{profile.username}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-neutral-700">No. Telepon:</span>
                <span className="font-semibold text-neutral-1000 tabular-nums">{profile.phone || '-'}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-neutral-700">Email:</span>
                <span className="font-semibold text-neutral-1000 truncate">{profile.email || '-'}</span>
              </div>
            </div>
          </Card>
        </div>

        {/* Right Column: Edit Profile & Password Form */}
        <div className="md:col-span-2">
          <Card className="p-6 space-y-5 rounded-lg border border-neutral-300 bg-neutral-50 shadow-md">
            <div>
              <h3 className="text-[18px] sm:text-[20px] font-bold text-neutral-1000">
                Ubah Informasi Profil &amp; Kata Sandi
              </h3>
              <p className="text-xs text-neutral-700 mt-0.5">
                Kosongkan bagian kata sandi jika Anda hanya ingin memperbarui informasi kontak.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-neutral-800 mb-1">
                    Nama Lengkap
                  </label>
                  <input
                    type="text"
                    required
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                    className="w-full bg-neutral-50 border border-neutral-300 rounded-sm px-3 py-2 text-xs text-neutral-1000 focus:outline-none focus:ring-2 focus:ring-primary-100 focus:border-primary-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-800 mb-1">
                    Nomor WhatsApp / HP
                  </label>
                  <input
                    type="text"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="08123456789"
                    className="w-full bg-neutral-50 border border-neutral-300 rounded-sm px-3 py-2 text-xs text-neutral-1000 focus:outline-none focus:ring-2 focus:ring-primary-100 focus:border-primary-500 tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-800 mb-1">
                  Username Akun
                </label>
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
                  className="w-full bg-neutral-50 border border-neutral-300 rounded-sm px-3 py-2 text-xs text-neutral-1000 focus:outline-none focus:ring-2 focus:ring-primary-100 focus:border-primary-500"
                />
              </div>

              <div className="pt-4 border-t border-neutral-300 space-y-3.5">
                <h4 className="text-xs font-bold text-neutral-1000">
                  Ganti Kata Sandi (Opsional)
                </h4>

                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Kata Sandi Lama
                  </label>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={form.oldPassword}
                    onChange={(e) => setForm({ ...form, oldPassword: e.target.value })}
                    placeholder="Masukkan kata sandi saat ini"
                    className="w-full bg-neutral-50 border border-neutral-300 rounded-sm px-3 py-2 text-xs text-neutral-1000 focus:outline-none focus:ring-2 focus:ring-primary-100 focus:border-primary-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 mb-1">
                      Kata Sandi Baru
                    </label>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={form.newPassword}
                      onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
                      placeholder="Minimal 6 karakter"
                      className="w-full bg-neutral-50 border border-neutral-300 rounded-sm px-3 py-2 text-xs text-neutral-1000 focus:outline-none focus:ring-2 focus:ring-primary-100 focus:border-primary-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 mb-1">
                      Ulangi Kata Sandi Baru
                    </label>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={form.confirmPassword}
                      onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
                      placeholder="Konfirmasi kata sandi"
                      className="w-full bg-neutral-50 border border-neutral-300 rounded-sm px-3 py-2 text-xs text-neutral-1000 focus:outline-none focus:ring-2 focus:ring-primary-100 focus:border-primary-500"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="showPass"
                    checked={showPassword}
                    onChange={(e) => setShowPassword(e.target.checked)}
                    className="rounded border-neutral-300 text-primary-500"
                  />
                  <label htmlFor="showPass" className="text-xs text-neutral-700 cursor-pointer">
                    Tampilkan karakter kata sandi
                  </label>
                </div>
              </div>

              <div className="pt-2">
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  loading={saving}
                >
                  Simpan Perubahan
                </Button>
              </div>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
}
