'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  ArrowsClockwise,
  ChalkboardTeacher,
  Plus,
  UserCheck,
} from '@phosphor-icons/react';
import { Badge, Button, PageHeader, Panel } from '@/components/ui';
import Modal from '@/components/Modal';
import { accountApiAdapter } from '@/lib/rapor/raporAccountApiAdapter';
import { classApiAdapter } from '@/lib/rapor/classApiAdapter';
import Pagination from '@/components/Pagination';

export default function MasterTeachersPage() {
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
      alert(res?.message || 'Data guru & siswa berhasil disinkronkan ke modul e-Rapor!');
      await loadData();
    } catch (err) {
      alert(err.message || 'Gagal menyinkronkan data ke e-Rapor.');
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
    <div className="page space-y-6">
      {/* Header */}
      <PageHeader
        badge="MODUL E-RAPOR"
        category="erapor"
        metaBadges={[
          { label: 'Penetapan Wali Kelas', category: 'akademik' },
        ]}
        title="Penetapan Wali Kelas"
        keyword="Wali Kelas"
        subtitle="Data guru disinkronkan dari Master Data SSO (Guru & GTK). Halaman ini khusus untuk menetapkan wali kelas per rombel; pengaturan akun & kata sandi dikelola di menu Guru & GTK."
        actions={
          <Button
            variant="primary"
            size="sm"
            onClick={handleSyncFromSSO}
            loading={isSyncingSSO}
            disabled={isSyncingSSO}
            startIcon={<ArrowsClockwise size={16} weight="duotone" />}
            title="Tarik & sinkronkan data master guru & siswa ke modul e-Rapor"
          >
            {isSyncingSSO ? 'Menyinkronkan...' : 'Sinkronkan Data ke e-Rapor'}
          </Button>
        }
      />

      {/* Bar Filter & Pencarian */}
      <Panel>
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

          <input
            type="text"
            placeholder="Cari NIP, nama guru, atau walas..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input w-full sm:w-80"
          />
        </div>
      </Panel>

      {/* Tabel Data Guru */}
      <Panel
        title="Daftar Guru & Penetapan Wali Kelas"
        icon={<ChalkboardTeacher size={20} weight="duotone" />}
        badges={<Badge category="rapor">{filtered.length} Guru</Badge>}
      >
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th className="w-12 text-center">No</th>
                <th>NIP / Akun</th>
                <th>Nama Lengkap Guru</th>
                <th>Penetapan Wali Kelas</th>
                <th>
                  <div>Mata Pelajaran yang Diampu</div>
                  <span className="list-meta">Ringkasan dari Pengampu Mapel</span>
                </th>
                <th>Rombel Ajar</th>
                <th className="text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan="7" className="text-center py-8">
                    <span className="list-meta">Memuat data guru...</span>
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan="7" className="text-center py-8">
                    <span className="list-meta">Tidak ditemukan data guru yang sesuai.</span>
                  </td>
                </tr>
              ) : (
                paginated.map((teacher, idx) => {
                  const isWalas = Boolean(teacher.class_name);
                  const courseNames = teacher.course_names || [];
                  const itemNo = (currentPage - 1) * pageSize + idx + 1;

                  return (
                    <tr key={teacher.id || idx}>
                      <td className="text-center">{itemNo}</td>
                      <td className="font-semibold">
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
                          <Badge category="menunggu">
                            Wali Kelas {teacher.class_name.replace(/^Kelas\s*/i, '')}
                          </Badge>
                        ) : (
                          <span className="list-meta">-</span>
                        )}
                      </td>
                      <td>
                        {courseNames.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {courseNames.map((cName, cIdx) => (
                              <Badge key={cIdx} category="akademik">
                                {cName}
                              </Badge>
                            ))}
                          </div>
                        ) : (
                          <span className="list-meta">Belum ditentukan</span>
                        )}
                      </td>
                      <td>
                        {(teacher.class_codes || []).length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {teacher.class_codes.map((cc, ccIdx) => (
                              <Badge key={ccIdx} category="rapor">
                                {cc}
                              </Badge>
                            ))}
                          </div>
                        ) : (
                          <span className="list-meta">-</span>
                        )}
                      </td>
                      <td className="text-right">
                        <div className="actions justify-end">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => openEditModal(teacher)}
                            startIcon={<UserCheck size={16} weight="duotone" />}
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
      </Panel>

      {/* Modal Penetapan Wali Kelas */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Penetapan Wali Kelas (Walas)"
      >
        <form onSubmit={handleSubmit} className="form space-y-4">
          {formError && (
            <div className="alert alert-danger">
              <span>{formError}</span>
            </div>
          )}

          {/* Kartu Profil Guru (Master Data dari SSO) */}
          <div className="kv-panel flex-row items-center gap-3">
            <Badge category="akademik" className="shrink-0">
              {(formName || 'G').charAt(0).toUpperCase()}
            </Badge>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h4 className="list-title truncate">{formName}</h4>
                <Badge category="aktif" className="shrink-0">SSO Akun</Badge>
              </div>
              <p className="list-meta mt-0.5">NIP: {formNip || '-'}</p>
              {formEmail && (
                <p className="list-meta truncate">{formEmail}</p>
              )}
            </div>
          </div>

          {/* Penetapan Wali Kelas */}
          <div className="kv-panel gap-2">
            <label className="label">Penetapan Wali Kelas</label>
            <p className="hint m-0">
              Tentukan kelas binaan jika guru ini ditugaskan sebagai wali kelas untuk lembar rekap rapor dan cetak PDF.
            </p>
            {!isCustomWalas ? (
              <div className="space-y-2">
                <select
                  value={formWalas}
                  onChange={(e) => {
                    if (e.target.value === '__CUSTOM__') {
                      setIsCustomWalas(true);
                      setCustomWalasInput('');
                    } else {
                      setFormWalas(e.target.value);
                    }
                  }}
                  className="input"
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
                  <span className="hint m-0">
                    Daftar kelas tersinkron dari Master SSO &amp; Siswa.
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setIsCustomWalas(true);
                      setCustomWalasInput('');
                    }}
                    startIcon={<Plus size={16} weight="duotone" />}
                  >
                    Ketik Manual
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
                    className="input flex-1"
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
                    className="shrink-0"
                  >
                    Pilih dari Daftar
                  </Button>
                </div>
                <p className="hint m-0">
                  Ketik kode rombel sesuai kelas yang ada di SSO atau sekolah.
                </p>
              </div>
            )}
          </div>

          {/* Info Penugasan Mata Pelajaran */}
          <div className="kv-panel gap-1">
            <h5 className="list-title">Penugasan Mata Pelajaran &amp; Jadwal</h5>
            <p className="list-meta">
              Penugasan guru ke mata pelajaran dan rombel spesifik diatur secara terpusat melalui menu <strong>Pengampu Mata Pelajaran per Kelas</strong>.
            </p>
          </div>

          {/* Aksi Modal */}
          <div className="modal-foot">
            <Button
              variant="ghost"
              onClick={() => setIsModalOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={isSubmitting}
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Menyimpan...' : 'Simpan Penetapan Walas'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
