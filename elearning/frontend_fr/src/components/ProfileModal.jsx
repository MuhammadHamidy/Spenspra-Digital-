'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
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

  if (!isOpen || typeof document === 'undefined') return null;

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

  return createPortal(
    <div className="modal-overlay" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="modal"
      >
        {/* Header */}
        <div className="modal-head">
          <div className="flex items-center gap-3 min-w-0">
            <div className="service-icon text-sm font-bold uppercase">
              {initials}
            </div>
            <div className="min-w-0">
              <div className="truncate">Pengaturan Akun &amp; Keamanan</div>
              <p className="modal-subtitle truncate">
                Kelola informasi profil dan kata sandi Anda
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="btn btn-ghost btn-sm btn-icon shrink-0"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Tab Navigasi */}
        <div className="px-5 pt-3 shrink-0">
          <div className="tabs">
            <button
              type="button"
              onClick={() => {
                setActiveTab('profile');
                setStatusMessage(null);
              }}
              className={`tab ${activeTab === 'profile' ? 'is-active' : ''}`}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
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
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
              <span>Ubah Password</span>
            </button>
          </div>
        </div>

        {/* Body Form */}
        <div className="modal-body">
          {statusMessage && (
            <div
              className={`alert ${
                statusMessage.type === 'success' ? 'alert-success' : 'alert-danger'
              }`}
            >
              <span className="shrink-0">{statusMessage.type === 'success' ? '✓' : '!'}</span>
              <p className="flex-1 m-0">{statusMessage.text}</p>
            </div>
          )}

          {activeTab === 'profile' && (
            <form id="profile-form" onSubmit={handleUpdateProfile} className="form">
              <div className="doc-box field-full space-y-2">
                <div className="flex justify-between items-center gap-2">
                  <span className="hint">Peran Pengguna:</span>
                  <span className="badge badge-primary">{roleName}</span>
                </div>
                <div className="flex justify-between items-center gap-2">
                  <span className="hint">NIP / Identitas:</span>
                  <span className="list-title">{nip}</span>
                </div>
                {email && (
                  <div className="flex justify-between items-center gap-2">
                    <span className="hint">Email Terdaftar:</span>
                    <span className="list-title">{email}</span>
                  </div>
                )}
              </div>

              <div className="field field-full">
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

              <div className="field field-full">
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
            </form>
          )}

          {activeTab === 'password' && (
            <form id="password-form" onSubmit={handleUpdatePassword} className="space-y-4">
              <div className="alert alert-warning">
                <div>
                  <strong>Catatan Keamanan:</strong> Kata sandi baru minimal memiliki 6 karakter. Pastikan Anda mengingat kata sandi baru untuk login kembali.
                </div>
              </div>

              <div className="field">
                <label className="label">Kata Sandi Lama (Opsional / Saat Ini)</label>
                <div className="relative flex items-center">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={oldPassword}
                    onChange={(e) => setOldPassword(e.target.value)}
                    placeholder="Masukkan kata sandi saat ini jika ada"
                    className="input pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="btn btn-ghost btn-sm btn-icon absolute right-1"
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  >
                    {showPassword ? (
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M14.084 14.158a3 3 0 0 1-4.242-4.242" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="m2 2 20 20" />
                      </svg>
                    ) : (
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                      </svg>
                    )}
                  </button>
                </div>
              </div>

              <div className="field">
                <label className="label required">Kata Sandi Baru</label>
                <div className="relative flex items-center">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimal 6 karakter"
                    className="input pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="btn btn-ghost btn-sm btn-icon absolute right-1"
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  >
                    {showPassword ? (
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M14.084 14.158a3 3 0 0 1-4.242-4.242" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="m2 2 20 20" />
                      </svg>
                    ) : (
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                      </svg>
                    )}
                  </button>
                </div>
              </div>

              <div className="field">
                <label className="label required">Konfirmasi Kata Sandi Baru</label>
                <div className="relative flex items-center">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Ketik ulang kata sandi baru"
                    className="input pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="btn btn-ghost btn-sm btn-icon absolute right-1"
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  >
                    {showPassword ? (
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M14.084 14.158a3 3 0 0 1-4.242-4.242" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="m2 2 20 20" />
                      </svg>
                    ) : (
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                      </svg>
                    )}
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>

        {/* Footer */}
        <div className="modal-foot">
          <button type="button" onClick={onClose} className="btn btn-secondary">
            Batal
          </button>
          <button
            type="submit"
            form={activeTab === 'profile' ? 'profile-form' : 'password-form'}
            disabled={loading}
            className="btn btn-primary"
          >
            {loading
              ? 'Menyimpan...'
              : activeTab === 'profile'
              ? 'Simpan Profil'
              : 'Perbarui Kata Sandi'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
