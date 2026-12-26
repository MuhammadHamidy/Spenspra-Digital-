'use client';

import React, { useState, useEffect } from 'react';
import { tokenStorage } from '@/lib/common/tokenStorage';
import { accountApiAdapter } from '@/lib/features/auth/infrastructure/accountApiAdapter';

export default function ProfileModal({
  isOpen,
  onClose,
  initialTab = 'profile', // 'profile' | 'password'
}) {
  const [activeTab, setActiveTab] = useState(initialTab);
  const [user, setUser] = useState(null);

  // Profile fields
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [nip, setNip] = useState('');
  const [roleName, setRoleName] = useState('');

  // Password fields
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // State status
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState(null);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setStatusMessage(null);
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');

      const currentUser = tokenStorage.getUser();
      if (currentUser) {
        setUser(currentUser);
        setFullName(currentUser.fullName || currentUser.full_name || '');
        setUsername(currentUser.username || '');
        setPhone(currentUser.phone || '');
        setEmail(currentUser.email || '');
        setNip(currentUser.nimNip || currentUser.nim_nip || currentUser.nip || '-');
        setRoleName(currentUser.roleName || currentUser.role_name || 'Guru');
      }
    }
  }, [isOpen, initialTab]);

  if (!isOpen) return null;

  const initials = (fullName || username || 'GR')
    .split(' ')
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('') || 'GR';

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    setStatusMessage(null);

    if (!fullName.trim()) {
      setStatusMessage({ type: 'error', text: 'Nama lengkap wajib diisi.' });
      return;
    }
    if (!username.trim()) {
      setStatusMessage({ type: 'error', text: 'Username wajib diisi.' });
      return;
    }

    setLoading(true);
    try {
      const payload = {
        username: username.trim(),
        full_name: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
      };

      const userId = user?.id || '';
      await accountApiAdapter.updateProfile(userId, payload);

      // Update local storage
      const current = tokenStorage.getUser() || {};
      const updatedUser = {
        ...current,
        username: payload.username,
        fullName: payload.full_name,
        full_name: payload.full_name,
        email: payload.email,
        phone: payload.phone,
      };
      tokenStorage.setUser(updatedUser);
      setUser(updatedUser);

      // Dispatch event agar Navbar & komponen lain langsung sinkron
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('user-profile-updated', { detail: updatedUser }));
      }

      setStatusMessage({
        type: 'success',
        text: 'Profil dan kontak berhasil diperbarui & disinkronkan ke Superadmin.',
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err.message || 'Gagal memperbarui profil.',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleUpdatePassword = async (e) => {
    e.preventDefault();
    setStatusMessage(null);

    if (!newPassword) {
      setStatusMessage({ type: 'error', text: 'Kata sandi baru wajib diisi.' });
      return;
    }
    if (newPassword.length < 6) {
      setStatusMessage({ type: 'error', text: 'Kata sandi baru minimal 6 karakter.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setStatusMessage({ type: 'error', text: 'Konfirmasi kata sandi baru tidak cocok.' });
      return;
    }

    setLoading(true);
    try {
      const payload = {
        username: username.trim(),
        full_name: fullName.trim(),
        phone: phone.trim(),
        old_password: oldPassword,
        new_password: newPassword,
      };

      const userId = user?.id || '';
      await accountApiAdapter.updateProfile(userId, payload);

      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');

      setStatusMessage({
        type: 'success',
        text: 'Kata sandi berhasil diperbarui dengan aman.',
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err.message || 'Gagal mengubah kata sandi.',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} className="modal">
        {/* Header */}
        <div className="modal-head">
          <div className="flex items-center gap-3">
            <div className="shell-avatar">{initials}</div>
            <div>
              <div>Pengaturan Akun &amp; Keamanan</div>
              <p className="modal-subtitle">Kelola informasi profil dan kata sandi Anda</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="btn btn-ghost btn-sm"
          >
            Tutup
          </button>
        </div>

        {/* Body Form */}
        <div className="modal-body">
          {/* Tab Navigasi */}
          <div className="tabs">
            <button
              type="button"
              onClick={() => {
                setActiveTab('profile');
                setStatusMessage(null);
              }}
              className={`tab ${activeTab === 'profile' ? 'is-active' : ''}`}
            >
              Update Profile
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('password');
                setStatusMessage(null);
              }}
              className={`tab ${activeTab === 'password' ? 'is-active' : ''}`}
            >
              Ubah Password
            </button>
          </div>

          {statusMessage && (
            <div
              className={`alert ${
                statusMessage.type === 'success' ? 'alert-success' : 'alert-danger'
              }`}
            >
              <span>{statusMessage.text}</span>
            </div>
          )}

          {activeTab === 'profile' && (
            <form onSubmit={handleUpdateProfile} className="space-y-4">
              <div className="doc-box space-y-2">
                <div className="flex justify-between items-center gap-2">
                  <span className="list-meta">Peran Pengguna:</span>
                  <span className="badge badge-primary">{roleName}</span>
                </div>
                <div className="flex justify-between items-center gap-2">
                  <span className="list-meta">NIP / Identitas:</span>
                  <span className="list-title">{nip}</span>
                </div>
                {email && (
                  <div className="flex justify-between items-center gap-2">
                    <span className="list-meta">Email Terdaftar:</span>
                    <span className="list-title">{email}</span>
                  </div>
                )}
              </div>

              <div className="field">
                <label className="label required">Nama Lengkap</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Masukkan nama lengkap beserta gelar"
                  className="input"
                />
              </div>

              <div className="field">
                <label className="label required">Username Akun</label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Username untuk login"
                  className="input"
                />
              </div>

              <div className="form">
                <div className="field">
                  <label className="label">Alamat Email Guru</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nama.guru@smpn1prambon.sch.id"
                    className="input"
                  />
                  <span className="hint">Tersinkronisasi ke Superadmin SSO.</span>
                </div>
                <div className="field">
                  <label className="label">Nomor WhatsApp / HP</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="08123456789"
                    className="input"
                  />
                  <span className="hint">Tersinkronisasi ke Superadmin SSO.</span>
                </div>
              </div>

              <div className="modal-foot">
                <button type="button" onClick={onClose} className="btn btn-secondary">
                  Batal
                </button>
                <button type="submit" disabled={loading} className="btn btn-primary">
                  {loading ? 'Menyimpan...' : 'Simpan Profil'}
                </button>
              </div>
            </form>
          )}

          {activeTab === 'password' && (
            <form onSubmit={handleUpdatePassword} className="space-y-4">
              <div className="alert alert-warning">
                <span>
                  <strong>Catatan Keamanan:</strong> Kata sandi baru minimal memiliki 6 karakter. Pastikan Anda mengingat kata sandi baru untuk login kembali.
                </span>
              </div>

              <div className="field">
                <label className="label">Kata Sandi Lama (Opsional / Saat Ini)</label>
                <div className="flex items-center gap-2">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={oldPassword}
                    onChange={(e) => setOldPassword(e.target.value)}
                    placeholder="Masukkan kata sandi saat ini jika ada"
                    className="input flex-1"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="btn btn-ghost btn-sm shrink-0"
                  >
                    {showPassword ? 'Sembunyikan' : 'Lihat'}
                  </button>
                </div>
              </div>

              <div className="field">
                <label className="label required">Kata Sandi Baru</label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  className="input"
                />
              </div>

              <div className="field">
                <label className="label required">Konfirmasi Kata Sandi Baru</label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Ketik ulang kata sandi baru"
                  className="input"
                />
              </div>

              <div className="modal-foot">
                <button type="button" onClick={onClose} className="btn btn-secondary">
                  Batal
                </button>
                <button type="submit" disabled={loading} className="btn btn-primary">
                  {loading ? 'Menyimpan...' : 'Perbarui Kata Sandi'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
