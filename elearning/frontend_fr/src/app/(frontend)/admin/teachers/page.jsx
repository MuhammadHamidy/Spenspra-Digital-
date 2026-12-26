'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  ArrowsClockwise,
  BookOpen,
  CheckCircle,
  Eye,
  EyeSlash,
  Key,
  Lightbulb,
  ShieldCheck,
  WarningCircle,
} from '@phosphor-icons/react';
import Button from '@/components/Button';
import Modal from '@/components/Modal';
import { useRevealOnScroll } from '@/components/MotionPrimitives';
import { Badge, PageHeader, Panel, Tile } from '@/components/ui';
import { accountApiAdapter } from '@/lib/features/auth/infrastructure/accountApiAdapter';
import { classApiAdapter } from '@/lib/features/classes/infrastructure/classApiAdapter';
import Pagination from '@/components/Pagination';

export default function MasterTeachersPage() {
  const filterReveal = useRevealOnScroll();
  const [teachers, setTeachers] = useState([]);
  const [availableClasses, setAvailableClasses] = useState([]);
  const [search, setSearch] = useState('');
  const [filterWalas, setFilterWalas] = useState('ALL');
  const [isLoading, setIsLoading] = useState(true);

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Modal Penetapan Walas State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState(null);
  const [formNip, setFormNip] = useState('');
  const [formName, setFormName] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formWalas, setFormWalas] = useState('');
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSyncingSSO, setIsSyncingSSO] = useState(false);

  // Modal Atur Sandi Guru oleh Admin State
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [passwordTeacher, setPasswordTeacher] = useState(null);
  const [adminCustomPassword, setAdminCustomPassword] = useState('');
  const [showPasswordEye, setShowPasswordEye] = useState(false);
  const [isSubmittingPassword, setIsSubmittingPassword] = useState(false);
  const [passwordNotice, setPasswordNotice] = useState(null);

  const [isCustomWalas, setIsCustomWalas] = useState(false);
  const [customWalasInput, setCustomWalasInput] = useState('');

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [teacherList, rombelList] = await Promise.all([
        accountApiAdapter.getTeachers(),
        classApiAdapter.getMasterRombel(),
      ]);
      setTeachers(Array.isArray(teacherList) ? teacherList : []);
      if (Array.isArray(rombelList) && rombelList.length > 0) {
        setAvailableClasses(rombelList);
      }
    } catch (err) {
      console.warn('Gagal memuat data guru:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSyncFromSSO = async () => {
    setIsSyncingSSO(true);
    try {
      const res = await accountApiAdapter.syncFromSSO();
      alert(res?.message || 'Data guru & siswa berhasil disinkronkan langsung dari Master Data SSO!');
      await loadData();
    } catch (err) {
      alert(err.message || 'Gagal menyinkronkan data dari SSO.');
    } finally {
      setIsSyncingSSO(false);
    }
  };

  const openEditModal = (teacher) => {
    setEditingTeacher(teacher);
    setFormNip(teacher.nim_nip || teacher.nip || '');
    setFormName(teacher.full_name || teacher.name || '');
    setFormEmail(teacher.email || '');
    setFormWalas(teacher.class_name || '');
    setFormError('');
    setIsModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!editingTeacher) return;

    setIsSubmitting(true);
    setFormError('');

    try {
      const fallbackUser = editingTeacher.username || 'guru';
      const payload = {
        nim_nip: formNip.trim(),
        full_name: formName.trim(),
        email: formEmail.trim() || `${formNip.trim() || fallbackUser}@smpn1prambon.sch.id`,
        class_name: formWalas.trim(),
        role_id: 'role-guru',
      };

      await accountApiAdapter.update(editingTeacher.id, payload);
      await loadData();
      setIsModalOpen(false);
    } catch (error) {
      setFormError(error.message || 'Gagal menyimpan penetapan wali kelas.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const openPasswordModal = (teacher) => {
    setPasswordTeacher(teacher);
    setAdminCustomPassword(teacher.nim_nip || teacher.nip || teacher.username || 'Spenspra2026');
    setShowPasswordEye(false);
    setPasswordNotice(null);
    setIsPasswordModalOpen(true);
  };

  const handleSaveTeacherPassword = async (e) => {
    e.preventDefault();
    if (!passwordTeacher) return;
    if (!adminCustomPassword || adminCustomPassword.length < 6) {
      setPasswordNotice({ type: 'error', text: 'Kata sandi minimal 6 karakter.' });
      return;
    }

    setIsSubmittingPassword(true);
    setPasswordNotice(null);

    try {
      await accountApiAdapter.resetPassword(passwordTeacher.id, {
        newPassword: adminCustomPassword,
        sendEmail: false,
      });

      setPasswordNotice({
        type: 'success',
        text: `Kata sandi untuk ${passwordTeacher.full_name || passwordTeacher.name} berhasil ditentukan dan disimpan.`,
      });

      setTimeout(() => {
        setIsPasswordModalOpen(false);
        setPasswordNotice(null);
      }, 1500);
    } catch (err) {
      setPasswordNotice({
        type: 'error',
        text: err.message || 'Gagal menyimpan kata sandi guru.',
      });
    } finally {
      setIsSubmittingPassword(false);
    }
  };

  // Filter Data
  const filtered = teachers.filter((t) => {
    const name = (t.full_name || t.name || '').toLowerCase();
    const nip = (t.nim_nip || t.nip || '').toLowerCase();
    const mapel = (t.course_names || []).join(', ').toLowerCase();
    const walas = (t.class_name || '').toLowerCase();

    const matchesSearch =
      !search ||
      name.includes(search.toLowerCase()) ||
      nip.includes(search.toLowerCase()) ||
      mapel.includes(search.toLowerCase()) ||
      walas.includes(search.toLowerCase());

    const matchesWalas =
      filterWalas === 'ALL'
        ? true
        : filterWalas === 'WALAS'
        ? Boolean(t.class_name)
        : !t.class_name;

    return matchesSearch && matchesWalas;
  });

  useEffect(() => {
    setCurrentPage(1);
  }, [search, filterWalas]);

  const paginated = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, currentPage, pageSize]);

  return (
    <div className="page">
      <PageHeader
        badge="MODUL E-RAPOR"
        category="admin"
        metaBadges={[{ label: 'Pengelolaan Guru & Walas', tone: 'info' }]}
        title="Data Guru & Penetapan Wali Kelas"
        keyword="Wali Kelas"
        subtitle="Akun guru disinkronkan langsung dari Master Data SSO. Admin e-Rapor bertugas mengatur penugasan wali kelas."
        actions={
          <Button
            variant="primary"
            onClick={handleSyncFromSSO}
            loading={isSyncingSSO}
            startIcon={<ArrowsClockwise size={16} weight="duotone" aria-hidden="true" />}
            title="Tarik & sinkronkan data guru & siswa langsung dari Master Data SSO"
          >
            {isSyncingSSO ? 'Menyinkronkan...' : 'Sinkronkan Data dari SSO'}
          </Button>
        }
      />

      {/* Bar Filter & Pencarian */}
      <Panel
        ref={filterReveal.ref}
        className={`reveal reveal-d0 ${filterReveal.visible ? 'is-visible' : ''}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="tabs">
            <button
              type="button"
              onClick={() => setFilterWalas('ALL')}
              className={`tab ${filterWalas === 'ALL' ? 'is-active' : ''}`}
            >
              Semua Guru ({teachers.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterWalas('WALAS')}
              className={`tab ${filterWalas === 'WALAS' ? 'is-active' : ''}`}
            >
              Hanya Wali Kelas ({teachers.filter((t) => Boolean(t.class_name)).length})
            </button>
            <button
              type="button"
              onClick={() => setFilterWalas('NON_WALAS')}
              className={`tab ${filterWalas === 'NON_WALAS' ? 'is-active' : ''}`}
            >
              Bukan Wali Kelas ({teachers.filter((t) => !t.class_name).length})
            </button>
          </div>

          <div className="w-full sm:w-80">
            <input
              type="text"
              aria-label="Cari NIP, nama guru, atau walas"
              placeholder="Cari NIP, nama guru, atau walas..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="input"
            />
          </div>
        </div>
      </Panel>

      {/* Tabel Data Guru */}
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th className="w-12 text-center">No</th>
              <th>NIP / Akun</th>
              <th>Nama Lengkap Guru</th>
              <th>Penetapan Wali Kelas</th>
              <th>
                Mata Pelajaran yang Diampu
                <span className="hint block">Ringkasan dari Pengampu Mapel</span>
              </th>
              <th>Rombel Ajar</th>
              <th className="text-right">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={7} className="py-8 text-center">
                  <div className="actions justify-center">
                    <span className="spinner" aria-hidden="true" />
                    <span className="hint">Memuat data guru...</span>
                  </div>
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={7}>
                  <Tile tone="info" className="text-center my-2">
                    Tidak ditemukan data guru yang sesuai.
                  </Tile>
                </td>
              </tr>
            ) : (
              paginated.map((teacher, idx) => {
                const isWalas = Boolean(teacher.class_name);
                const courseNames = teacher.course_names || [];
                const itemNo = (currentPage - 1) * pageSize + idx + 1;

                return (
                  <tr key={teacher.id || idx} className="is-hover">
                    <td className="text-center list-meta">{itemNo}</td>
                    <td>
                      {teacher.nim_nip || teacher.nip || '-'}
                    </td>
                    <td>
                      <div className="list-title">{teacher.full_name || teacher.name}</div>
                      {teacher.email && (
                        <div className="list-meta">{teacher.email}</div>
                      )}
                    </td>
                    <td>
                      {isWalas ? (
                        <Badge tone="warning">
                          <ShieldCheck size={14} weight="duotone" aria-hidden="true" />
                          <span>Wali Kelas {teacher.class_name.replace(/^Kelas\s*/i, '')}</span>
                        </Badge>
                      ) : (
                        <span className="hint">-</span>
                      )}
                    </td>
                    <td>
                      {courseNames.length > 0 ? (
                        <div className="actions">
                          {courseNames.map((cName, cIdx) => (
                            <Badge key={cIdx} tone="info">
                              {cName}
                            </Badge>
                          ))}
                        </div>
                      ) : (
                        <span className="hint">Belum ditentukan</span>
                      )}
                    </td>
                    <td>
                      {(teacher.class_codes || []).length > 0 ? (
                        <div className="actions">
                          {teacher.class_codes.map((cc, ccIdx) => (
                            <Badge key={ccIdx} tone="primary">
                              {cc}
                            </Badge>
                          ))}
                        </div>
                      ) : (
                        <span className="hint">-</span>
                      )}
                    </td>
                    <td className="text-right">
                      <div className="actions justify-end">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => openPasswordModal(teacher)}
                          startIcon={<Key size={14} weight="duotone" aria-hidden="true" />}
                          title="Tentukan kata sandi akun guru ini langsung oleh admin"
                        >
                          Atur Sandi
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => openEditModal(teacher)}
                          startIcon={<ShieldCheck size={14} weight="duotone" aria-hidden="true" />}
                          title="Tentukan penugasan wali kelas untuk guru ini"
                        >
                          Atur Walas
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

      {/* Paginasi Guru */}
      <Pagination
        currentPage={currentPage}
        totalItems={filtered.length}
        pageSize={pageSize}
        onPageChange={setCurrentPage}
        onPageSizeChange={(newSize) => {
          setPageSize(newSize);
          setCurrentPage(1);
        }}
        pageSizeOptions={[10, 20, 50]}
        itemLabel="guru"
      />

      {/* Modal Penetapan Wali Kelas */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Penetapan Wali Kelas (Walas)"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="alert alert-danger" role="alert">
              <WarningCircle size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
              <span>{formError}</span>
            </div>
          )}

          {/* Kartu Profil Guru (Master Data dari SSO) */}
          <Tile tone="info" className="flex items-center gap-3">
            <div className="tile__icon font-semibold" aria-hidden="true">
              {(formName || 'G').charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <div className="actions">
                <h4 className="list-title truncate m-0">{formName}</h4>
                <Badge tone="success" className="shrink-0">
                  SSO Akun
                </Badge>
              </div>
              <p className="list-meta mt-1 m-0">NIP: {formNip || '-'}</p>
              {formEmail && (
                <p className="list-meta truncate m-0">{formEmail}</p>
              )}
            </div>
          </Tile>

          {/* Penetapan Wali Kelas */}
          <Tile tone="primary" className="space-y-2">
            <label className="label flex items-center gap-2" htmlFor="select-walas">
              <ShieldCheck size={16} weight="duotone" aria-hidden="true" />
              <span>Penetapan Wali Kelas</span>
            </label>
            <p className="hint m-0">
              Tentukan kelas binaan jika guru ini ditugaskan sebagai wali kelas untuk lembar rekap rapor dan cetak PDF.
            </p>
            {!isCustomWalas ? (
              <div className="space-y-2">
                <select
                  id="select-walas"
                  value={formWalas}
                  onChange={(e) => {
                    if (e.target.value === '__CUSTOM__') {
                      setIsCustomWalas(true);
                      setCustomWalasInput('');
                    } else {
                      setFormWalas(e.target.value);
                    }
                  }}
                  className="select"
                >
                  <option value="">- Bukan Wali Kelas -</option>
                  {formWalas && !availableClasses.includes(formWalas) && (
                    <option value={formWalas}>Wali Kelas {formWalas}</option>
                  )}
                  {availableClasses.map((cls) => (
                    <option key={cls} value={cls}>
                      Wali Kelas {cls}
                    </option>
                  ))}
                  <option value="__CUSTOM__">+ Tentukan Rombel Baru / Manual...</option>
                </select>
                <div className="flex items-center justify-between gap-2">
                  <span className="hint">Daftar kelas tersinkron dari Master SSO &amp; Siswa.</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setIsCustomWalas(true);
                      setCustomWalasInput('');
                    }}
                  >
                    + Ketik Manual
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Ketik rombel walas (cth: 7C atau VII-A)"
                    value={customWalasInput}
                    onChange={(e) => {
                      setCustomWalasInput(e.target.value);
                      setFormWalas(e.target.value.trim());
                    }}
                    className="input"
                    autoFocus
                  />
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setIsCustomWalas(false);
                      setCustomWalasInput('');
                      setFormWalas('');
                    }}
                    className="whitespace-nowrap shrink-0"
                  >
                    Pilih dari Daftar
                  </Button>
                </div>
                <p className="hint m-0">
                  Ketik kode rombel sesuai kelas yang ada di SSO atau sekolah.
                </p>
              </div>
            )}
          </Tile>

          {/* Info Penugasan Mata Pelajaran */}
          <div className="alert alert-info">
            <BookOpen size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <div className="list-title">Penugasan Mata Pelajaran &amp; Jadwal</div>
              <p className="hint mt-1 m-0">
                Penugasan guru ke mata pelajaran dan rombel spesifik diatur secara terpusat melalui menu <strong>Pengampu Mata Pelajaran per Kelas</strong>.
              </p>
            </div>
          </div>

          {/* Aksi Modal */}
          <div className="actions justify-end">
            <Button
              variant="secondary"
              onClick={() => setIsModalOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={isSubmitting}
            >
              {isSubmitting ? 'Menyimpan...' : 'Simpan Penetapan Walas'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Atur Kata Sandi Guru oleh Admin */}
      <Modal
        isOpen={isPasswordModalOpen}
        onClose={() => setIsPasswordModalOpen(false)}
        title="Atur Kata Sandi Akun Guru"
      >
        <form onSubmit={handleSaveTeacherPassword} className="space-y-4">
          {passwordNotice && (
            <div
              className={`alert ${
                passwordNotice.type === 'success' ? 'alert-success' : 'alert-danger'
              }`}
              role={passwordNotice.type === 'success' ? 'status' : 'alert'}
            >
              {passwordNotice.type === 'success' ? (
                <CheckCircle size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
              ) : (
                <WarningCircle size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
              )}
              <span>{passwordNotice.text}</span>
            </div>
          )}

          {/* Kartu Profil Guru */}
          {passwordTeacher && (
            <Tile tone="info" className="flex items-center gap-3">
              <div className="tile__icon font-semibold" aria-hidden="true">
                {(passwordTeacher.full_name || passwordTeacher.name || 'G').charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <h4 className="list-title truncate m-0">
                  {passwordTeacher.full_name || passwordTeacher.name}
                </h4>
                <p className="list-meta mt-1 m-0">
                  NIP: {passwordTeacher.nim_nip || passwordTeacher.nip || '-'}
                </p>
                {passwordTeacher.email && (
                  <p className="list-meta truncate m-0">
                    {passwordTeacher.email}
                  </p>
                )}
              </div>
            </Tile>
          )}

          {/* Input Password Ditentukan Admin */}
          <div className="field">
            <label className="label required" htmlFor="teacher-password">
              Kata Sandi Baru (Ditentukan Langsung oleh Admin)
            </label>
            <div className="flex items-center gap-2">
              <input
                id="teacher-password"
                type={showPasswordEye ? 'text' : 'password'}
                required
                value={adminCustomPassword}
                onChange={(e) => setAdminCustomPassword(e.target.value)}
                placeholder="Masukkan kata sandi untuk guru ini"
                className="input"
              />
              <Button
                variant="secondary"
                onClick={() => setShowPasswordEye((prev) => !prev)}
                className="btn-icon shrink-0"
                aria-label={showPasswordEye ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                title={showPasswordEye ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
              >
                {showPasswordEye ? (
                  <EyeSlash size={16} weight="duotone" aria-hidden="true" />
                ) : (
                  <Eye size={16} weight="duotone" aria-hidden="true" />
                )}
              </Button>
            </div>
            <p className="hint mt-1 m-0">
              <Lightbulb size={16} weight="duotone" className="inline mr-1 align-text-bottom" aria-hidden="true" />
              Kata sandi tidak digenerate secara acak. Admin bebas menentukan kata sandi (misalnya sesuai NIP atau format baku instansi) agar mudah diingat oleh guru.
            </p>
          </div>

          {/* Tombol Aksi */}
          <div className="actions justify-end">
            <Button
              variant="secondary"
              onClick={() => setIsPasswordModalOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={isSubmittingPassword}
            >
              {isSubmittingPassword ? 'Menyimpan...' : 'Simpan Kata Sandi'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
