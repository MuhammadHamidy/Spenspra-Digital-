'use client';

import React, { useState, useEffect } from 'react';
import {
  At,
  BookOpen,
  Buildings,
  ChalkboardTeacher,
  CheckCircle,
  EnvelopeSimple,
  Eye,
  EyeSlash,
  FloppyDisk,
  GearSix,
  LockKey,
  Phone,
  UserCircle,
  WarningCircle,
} from '@phosphor-icons/react';
import { useAuth } from '@/lib/features/auth/presentation/useAuth';
import { tokenStorage } from '@/lib/common/tokenStorage';
import { accountApiAdapter } from '@/lib/features/auth/infrastructure/accountApiAdapter';
import { Badge, Button, PageHeader, Panel, Tile } from '@/components/ui';
import { useRevealOnScroll } from '@/components/MotionPrimitives';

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

  const leftReveal = useRevealOnScroll(0.05);
  const rightReveal = useRevealOnScroll(0.05);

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
      roleName: currentUser.roleName || currentUser.role_name || 'GURU',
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

    const fetchLatestProfile = async () => {
      try {
        const teachers = await accountApiAdapter.getTeachers();
        const found = teachers.find(
          (t) => t.id === currentUser.id || t.username === currentUser.username || t.email === currentUser.email
        );
        if (found) {
          const freshCourses = found.course_names || [];
          const freshClasses = found.class_codes || [];

          setProfile((prev) => ({
            ...prev,
            fullName: found.full_name || prev.fullName,
            nip: found.nim_nip || prev.nip,
            email: found.email || prev.email,
            phone: found.phone || prev.phone,
            photoUrl: found.photo_url || prev.photoUrl,
            courseNames: freshCourses,
            classCodes: freshClasses,
          }));

          const updatedUser = {
            ...currentUser,
            ...found,
            fullName: found.full_name,
            nimNip: found.nim_nip,
            courseNames: freshCourses,
            course_names: freshCourses,
            classCodes: freshClasses,
            class_codes: freshClasses,
          };
          tokenStorage.setUser(updatedUser);
        }
      } catch (err) {
        console.warn('Silent refresh teacher profile error:', err);
      }
    };

    fetchLatestProfile();
  }, [user]);

  const handlePhotoUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setForm((prev) => ({ ...prev, photoUrl: reader.result }));
      };
      reader.readAsDataURL(file);
    }
  };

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
        text: 'Profil dan kredensial akun berhasil diperbarui. Privasi data Anda telah tersimpan.',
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

  const avatarSrc = form.photoUrl || profile.photoUrl;
  const avatarInitial = (profile.fullName || 'G').charAt(0).toUpperCase();

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <PageHeader
        badge="Akun & Privasi"
        category="akademik"
        title="Profil Saya & Privasi Akun"
        keyword="Profil"
        subtitle="Informasi identitas guru, penugasan mata pelajaran, daftar kelas, dan pengaturan kredensial login."
      />

      {statusMessage && (
        <div
          role="alert"
          className={`alert ${statusMessage.type === 'success' ? 'alert-success' : 'alert-danger'}`}
        >
          {statusMessage.type === 'success' ? (
            <CheckCircle size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
          ) : (
            <WarningCircle size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
          )}
          <span className="font-medium">{statusMessage.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-start">
        <div
          ref={leftReveal.ref}
          className={`space-y-6 reveal reveal-d0 ${leftReveal.visible ? 'is-visible' : ''}`}
        >
          <Panel
            title={profile.fullName || 'Nama Guru'}
            subtitle={`NIP: ${profile.nip}`}
            icon={<UserCircle size={20} weight="duotone" />}
          >
            <Tile category="akademik" className="flex flex-col items-center text-center gap-3">
              {avatarSrc ? (
                <div className="w-24 h-24 rounded-full overflow-hidden border-2 border-[var(--border-strong)] bg-[var(--surface)] shadow-sm">
                  <img
                    src={avatarSrc}
                    alt={profile.fullName || 'Foto profil'}
                    className="w-full h-full object-cover"
                  />
                </div>
              ) : (
                <div className="w-24 h-24 rounded-full border-2 border-[var(--border-strong)] bg-[var(--surface)] flex items-center justify-center text-3xl font-bold text-[var(--primary)]">
                  {avatarInitial}
                </div>
              )}

              <div className="space-y-1">
                <p className="list-title m-0">{profile.fullName || 'Nama Guru'}</p>
                <p className="hint m-0 tabular-nums">NIP: {profile.nip}</p>
              </div>

              <Badge
                category="akademik"
                className="bg-[var(--surface)] border border-[var(--border-strong)]"
              >
                {`${profile.roleName} SMPN 1 PRAMBON`}
              </Badge>
            </Tile>

            <div className="kv-panel">
              <div className="kv-row">
                <span className="inline-flex items-center gap-2 text-[var(--text-muted)]">
                  <EnvelopeSimple size={16} weight="duotone" aria-hidden="true" />
                  <span>Email</span>
                </span>
                <strong className="text-[var(--text)] text-right truncate max-w-[170px]">
                  {profile.email || '-'}
                </strong>
              </div>
              <div className="kv-row">
                <span className="inline-flex items-center gap-2 text-[var(--text-muted)]">
                  <Phone size={16} weight="duotone" aria-hidden="true" />
                  <span>No. HP/WA</span>
                </span>
                <strong className="text-[var(--text)] tabular-nums text-right">
                  {profile.phone || '-'}
                </strong>
              </div>
              <div className="kv-row">
                <span className="inline-flex items-center gap-2 text-[var(--text-muted)]">
                  <At size={16} weight="duotone" aria-hidden="true" />
                  <span>Username</span>
                </span>
                <strong className="text-[var(--primary)] text-right">
                  @{profile.username}
                </strong>
              </div>
            </div>
          </Panel>

          <Panel
            title="Penugasan Mengajar"
            subtitle="Mata pelajaran dan rombel kelas yang diampu"
            icon={<ChalkboardTeacher size={20} weight="duotone" />}
          >
            <Tile category="akademik" className="space-y-2.5">
              <div className="flex items-center gap-2">
                <span className="tile__icon" aria-hidden="true">
                  <BookOpen size={20} weight="duotone" />
                </span>
                <h3 className="list-title m-0">Mata Pelajaran</h3>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {profile.courseNames && profile.courseNames.length > 0 ? (
                  profile.courseNames.map((name, i) => (
                    <Badge
                      key={i}
                      category="akademik"
                      className="bg-[var(--surface)] border border-[var(--border-strong)]"
                    >
                      {name}
                    </Badge>
                  ))
                ) : (
                  <p className="hint m-0">Belum ada penugasan mata pelajaran.</p>
                )}
              </div>
            </Tile>

            <Tile category="perpus" className="space-y-2.5">
              <div className="flex items-center gap-2">
                <span className="tile__icon" aria-hidden="true">
                  <Buildings size={20} weight="duotone" />
                </span>
                <h3 className="list-title m-0">Kelas yang Diampu</h3>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {profile.classCodes && profile.classCodes.length > 0 ? (
                  profile.classCodes.map((code, i) => (
                    <Badge
                      key={i}
                      category="perpus"
                      className="bg-[var(--surface)] border border-[var(--border-strong)]"
                    >
                      {`Kelas ${code}`}
                    </Badge>
                  ))
                ) : (
                  <p className="hint m-0">Semua kelas atau belum diatur.</p>
                )}
              </div>
            </Tile>
          </Panel>
        </div>

        <div
          ref={rightReveal.ref}
          className={`md:col-span-2 reveal reveal-d1 ${rightReveal.visible ? 'is-visible' : ''}`}
        >
          <Panel
            title="Pengaturan Profil & Privasi"
            subtitle="Ubah foto profil, username, dan kata sandi agar kredensial tetap aman."
            icon={<GearSix size={20} weight="duotone" />}
          >
            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="field">
                <label htmlFor="profile-photo-upload" className="label">
                  Perbarui Foto Profil
                </label>
                <input
                  id="profile-photo-upload"
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  className="input cursor-pointer"
                />
                <span className="hint">Format gambar JPG, PNG, atau WEBP.</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="field">
                  <label htmlFor="profile-fullname" className="label required">
                    Nama Lengkap Guru
                  </label>
                  <input
                    id="profile-fullname"
                    type="text"
                    required
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                    className="input"
                    placeholder="Contoh: Budi Santoso, S.Pd"
                  />
                </div>
                <div className="field">
                  <label htmlFor="profile-phone" className="label">
                    Nomor HP / WhatsApp
                  </label>
                  <input
                    id="profile-phone"
                    type="text"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="08123456789"
                    className="input"
                  />
                </div>
              </div>

              <div className="field">
                <label htmlFor="profile-username" className="label required">
                  Username Login
                </label>
                <input
                  id="profile-username"
                  type="text"
                  required
                  value={form.username}
                  onChange={(e) =>
                    setForm({ ...form, username: e.target.value.toLowerCase().replace(/\s+/g, '_') })
                  }
                  className="input"
                />
              </div>

              <div className="kv-panel space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <h3 className="list-title m-0 inline-flex items-center gap-2">
                      <LockKey size={18} weight="duotone" className="text-[var(--primary)]" aria-hidden="true" />
                      <span>Ganti Password Akun</span>
                    </h3>
                    <p className="hint m-0">
                      Kosongkan bagian ini jika tidak ingin mengubah kata sandi saat ini.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowPassword(!showPassword)}
                    startIcon={
                      showPassword ? (
                        <EyeSlash size={16} weight="duotone" aria-hidden="true" />
                      ) : (
                        <Eye size={16} weight="duotone" aria-hidden="true" />
                      )
                    }
                  >
                    {showPassword ? 'Sembunyikan' : 'Tampilkan'}
                  </Button>
                </div>

                <div className="field">
                  <label htmlFor="profile-old-password" className="label">
                    Password Lama (wajib jika ganti password)
                  </label>
                  <input
                    id="profile-old-password"
                    type={showPassword ? 'text' : 'password'}
                    value={form.oldPassword}
                    onChange={(e) => setForm({ ...form, oldPassword: e.target.value })}
                    placeholder="Masukkan password saat ini"
                    className="input"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="field">
                    <label htmlFor="profile-new-password" className="label">
                      Password Baru
                    </label>
                    <input
                      id="profile-new-password"
                      type={showPassword ? 'text' : 'password'}
                      value={form.newPassword}
                      onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
                      placeholder="Minimal 6 karakter"
                      className="input"
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="profile-confirm-password" className="label">
                      Ulangi Password Baru
                    </label>
                    <input
                      id="profile-confirm-password"
                      type={showPassword ? 'text' : 'password'}
                      value={form.confirmPassword}
                      onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
                      placeholder="Konfirmasi password baru"
                      className="input"
                    />
                  </div>
                </div>
              </div>

              <div className="actions justify-end pt-2">
                <Button
                  type="submit"
                  loading={saving}
                  variant="primary"
                  size="md"
                  startIcon={<FloppyDisk size={16} weight="duotone" aria-hidden="true" />}
                >
                  {saving ? 'Menyimpan...' : 'Simpan Perubahan Profil'}
                </Button>
              </div>
            </form>
          </Panel>
        </div>
      </div>
    </div>
  );
}
