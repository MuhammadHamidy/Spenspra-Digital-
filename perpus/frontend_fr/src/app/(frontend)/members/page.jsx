'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  AddressBook,
  ArrowsClockwise,
  Camera,
  ChalkboardTeacher,
  CheckCircle,
  DownloadSimple,
  EnvelopeSimple,
  Eye,
  FilePlus,
  FloppyDisk,
  Image as ImageIcon,
  Lightbulb,
  MagnifyingGlass,
  PencilSimple,
  Phone,
  Printer,
  Smiley,
  Sparkle,
  Student,
  Trash,
  UploadSimple,
  UserFocus,
  UserPlus,
  UsersThree,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import { Badge, Button, PageHeader, Panel, StatCard, Tile } from '@/components/ui';
import { useRevealOnScroll } from '@/components/MotionPrimitives';
import FaceCameraCapture from '@/components/FaceCameraCapture';
import StudentBarcodeStickerModal from '@/components/StudentBarcodeStickerModal';
import { membersApi } from '@/lib/features/library/api/membersApi';
import { faceApiAdapter } from '@/lib/features/faces/infrastructure/faceApiAdapter';
import { Barcode } from '@/lib/common/barcodeGenerator';
import {
  parseMemberSpreadsheet,
  downloadMemberImportTemplate,
  downloadStudentDapodikTemplate,
  SAMPLE_MEMBER_IMPORT_DATA,
} from '@/lib/common/excelHelper';

export function getMemberRole(m) {
  if (!m) return 'SISWA';
  // Prioritas pertama: field member_type atau role dari database / import
  if (m.member_type) {
    const mt = String(m.member_type).toUpperCase();
    if (mt === 'GURU' || mt.includes('GURU') || mt.includes('TEACHER') || mt.includes('DOSEN') || mt.includes('STAFF')) return 'GURU';
    if (mt === 'SISWA' || mt.includes('SISWA') || mt.includes('STUDENT')) return 'SISWA';
  }
  if (m.role) {
    const r = String(m.role).toUpperCase();
    if (r === 'GURU' || r.includes('GURU') || r.includes('TEACHER') || r.includes('DOSEN') || r.includes('STAFF')) return 'GURU';
    if (r === 'SISWA' || r.includes('SISWA') || r.includes('STUDENT')) return 'SISWA';
  }
  // Fallback: hanya berdasarkan identity_number (NIP) dan nama gelar — BUKAN max_borrow_limit
  const idNum = String(m.identity_number || '').toUpperCase();
  const name = String(m.full_name || '').toUpperCase();
  if (
    idNum.startsWith('NIP') ||
    name.includes(' S.PD') ||
    name.includes(' M.PD') ||
    name.includes('DRA. ') ||
    name.includes('DRS. ')
  ) {
    return 'GURU';
  }
  return 'SISWA';
}

export default function MembersAndEnrollmentPage() {
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL'); // 'ALL' | 'SISWA' | 'GURU'
  const [biometricFilter, setBiometricFilter] = useState('ALL'); // 'ALL' | 'ENROLLED' | 'NOT_ENROLLED'
  const [selectedMember, setSelectedMember] = useState(null);

  // Barcode Sticker Modal State (Siap di tempel di kartu pelajar)
  const [openBarcodeStickerModal, setOpenBarcodeStickerModal] = useState(false);
  const [barcodeStickerMember, setBarcodeStickerMember] = useState(null);
  const [isBatchSticker, setIsBatchSticker] = useState(false);

  // Multi-select state for bulk delete
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [isSyncingSSO, setIsSyncingSSO] = useState(false);

  // Detail modal state
  const [openDetailModal, setOpenDetailModal] = useState(false);
  const [detailMember, setDetailMember] = useState(null);
  const [detailEditMode, setDetailEditMode] = useState(false);
  const [detailEditForm, setDetailEditForm] = useState({});

  // Photo Upload & Camera Modal State
  const [openUploadModal, setOpenUploadModal] = useState(false);
  const [memberPhotoInputMode, setMemberPhotoInputMode] = useState('upload'); // 'upload' | 'camera'
  const [showAddMemberCam, setShowAddMemberCam] = useState(false);
  const [uploadedImage, setUploadedImage] = useState(null);
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [enrollStatus, setEnrollStatus] = useState(null); // 'success' | 'error' | null
  const [enrollMessage, setEnrollMessage] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef(null);
  const modalFileInputRef = useRef(null);

  // Add Single Member Modal
  const [openAddModal, setOpenAddModal] = useState(false);
  const [newMemberForm, setNewMemberForm] = useState({
    full_name: '',
    member_type: 'SISWA', // 'SISWA' | 'GURU'
    identity_number: '',
    class_name: 'VII-A',
    email: '',
    phone: '',
    max_borrow_limit: 3,
    photo_url: null,
  });

  // Digital Card Modal
  const [openCardModal, setOpenCardModal] = useState(false);

  // Batch Import (Excel/CSV) Modal
  const [openImportModal, setOpenImportModal] = useState(false);
  const [importFile, setImportFile] = useState(null);
  const [importRows, setImportRows] = useState([]);
  const [isParsingImport, setIsParsingImport] = useState(false);
  const [isCommittingImport, setIsCommittingImport] = useState(false);
  const [importError, setImportError] = useState('');
  const [importDragActive, setImportDragActive] = useState(false);
  const importFileInputRef = useRef(null);

  const statsReveal = useRevealOnScroll(0.05);
  const tableReveal = useRevealOnScroll(0.05);

  useEffect(() => {
    loadMembers();
  }, []);

  const loadMembers = async () => {
    setLoading(true);
    try {
      // 1. Bersihkan cache dummy lama jika ada di browser
      if (typeof window !== 'undefined') {
        try {
          const raw = localStorage.getItem('lib_members_data');
          if (raw && (raw.includes('Ahmad Subarjo') || raw.includes('usr-001'))) {
            localStorage.removeItem('lib_members_data');
          }
        } catch (e) {}
      }

      // 2. Ambil data asli dari backend (yang disinkronkan langsung dari Master SSO)
      const data = await membersApi.getMembers();
      let list = Array.isArray(data) ? data : data?.data || [];

      // Gabungkan foto yang diunggah lokal jika ada
      let savedPhotos = {};
      if (typeof window !== 'undefined') {
        try {
          savedPhotos = JSON.parse(localStorage.getItem('lib_member_photos') || '{}');
        } catch (e) {}
      }

      list = list.map((m) => {
        const role = getMemberRole(m);
        const className =
          m.class_name ||
          (m.address && !m.address.startsWith('Jl.')
            ? m.address
            : role === 'GURU'
              ? 'Guru Pengajar'
              : 'VII-A');
        const photoUrl = savedPhotos[m.id] || m.photo_url || null;
        return {
          ...m,
          member_type: role,
          class_name: className,
          photo_url: photoUrl,
          barcode_token: m.barcode_token || m.member_code || m.identity_number || m.id,
          is_enrolled: Boolean(photoUrl || m.face_vector),
        };
      });

      setMembers(list);
      setSelectedMember(list[0] || null);
    } catch (err) {
      console.error('Failed to load members from backend:', err);
      setMembers([]);
      setSelectedMember(null);
    } finally {
      setLoading(false);
    }
  };

  // Upload image handler
  const handleFileSelect = (file) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      alert('Hanya format file gambar (.jpg, .jpeg, .png, .webp) yang didukung.');
      return;
    }

    setUploadedFileName(file.name);
    setEnrollStatus(null);

    const reader = new FileReader();
    reader.onload = (e) => {
      setUploadedImage(e.target.result);
    };
    reader.readAsDataURL(file);
  };

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileSelect(e.dataTransfer.files[0]);
    }
  };

  // Sync all members from SSO Master Data
  const handleSyncFromSSO = async () => {
    setIsSyncingSSO(true);
    try {
      const res = await membersApi.syncFromSSO();
      alert(res?.message || 'Data anggota berhasil disinkronkan langsung dari Master Data SSO!');
      await loadMembers();
    } catch (err) {
      alert(err.message || 'Gagal menyinkronkan data anggota dari SSO.');
    } finally {
      setIsSyncingSSO(false);
    }
  };

  // Open dedicated photo upload modal for a member
  const handleOpenUploadModal = (member) => {
    setSelectedMember(member);
    setUploadedImage(member.photo_url || null);
    setUploadedFileName(member.photo_url ? 'foto_terdaftar.jpg' : '');
    setEnrollStatus(null);
    setEnrollMessage('');
    setMemberPhotoInputMode('upload');
    setOpenUploadModal(true);
  };

  // Open digital card modal for a member
  const handleOpenCardModal = (member) => {
    setSelectedMember(member);
    setOpenCardModal(true);
  };

  // Open barcode sticker modal for a member
  const handleOpenStickerModal = (member) => {
    const memberWithToken = {
      ...member,
      barcode_token: member.barcode_token || member.member_code || member.identity_number || member.id,
    };
    setBarcodeStickerMember(memberWithToken);
    setIsBatchSticker(false);
    setOpenBarcodeStickerModal(true);
  };

  // Commit Face Enrollment
  const handleSaveFaceEnrollment = async () => {
    if (!selectedMember) {
      alert('Pilih siswa atau guru terlebih dahulu.');
      return;
    }
    if (!uploadedImage) {
      alert('Silakan pilih atau unggah berkas foto wajah terlebih dahulu.');
      return;
    }

    setIsProcessing(true);
    setEnrollStatus(null);

    try {
      // 1. Extract 128-D vector embedding
      let faceEmbedding = [];
      try {
        const ext = await faceApiAdapter.extractEmbedding(uploadedImage);
        if (ext && ext.embedding) faceEmbedding = ext.embedding;
      } catch (err) {
        console.warn('Face embedding extraction notice:', err);
      }

      // 2. Register to backend API
      try {
        await faceApiAdapter.registerFace({
          user_id: selectedMember.id,
          full_name: selectedMember.full_name,
          nim: selectedMember.identity_number,
          photo_url: uploadedImage,
          face_vector: faceEmbedding,
        });
      } catch (err) {
        console.warn('Backend face register notice (persisted locally):', err);
      }

      // 3. Update state & localStorage
      const updatedList = members.map((m) =>
        m.id === selectedMember.id
          ? { ...m, is_enrolled: true, photo_url: uploadedImage }
          : m
      );

      setMembers(updatedList);
      if (typeof window !== 'undefined') {
        try {
          const savedPhotos = JSON.parse(localStorage.getItem('lib_member_photos') || '{}');
          savedPhotos[selectedMember.id] = uploadedImage;
          localStorage.setItem('lib_member_photos', JSON.stringify(savedPhotos));
        } catch (e) {}
      }

      setSelectedMember((prev) => ({
        ...prev,
        is_enrolled: true,
        photo_url: uploadedImage,
      }));

      setEnrollStatus('success');
      setEnrollMessage(
        `Foto wajah untuk ${selectedMember.full_name} (${selectedMember.member_type}) berhasil didaftarkan sebagai biometrik.`
      );
    } catch (err) {
      setEnrollStatus('error');
      setEnrollMessage(err.message || 'Gagal mendaftarkan biometrik wajah.');
    } finally {
      setIsProcessing(false);
    }
  };

  // Create single member
  const handleCreateNewMember = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        full_name: newMemberForm.full_name,
        identity_number: newMemberForm.identity_number,
        email: newMemberForm.email || `${newMemberForm.identity_number}@sekolah.id`,
        phone: newMemberForm.phone || '-',
        address: newMemberForm.class_name || '-',
        max_borrow_limit:
          parseInt(newMemberForm.max_borrow_limit, 10) ||
          (newMemberForm.member_type === 'GURU' ? 5 : 3),
      };

      let created;
      try {
        const res = await membersApi.createMember(payload);
        created = res?.data || res;
      } catch (backendErr) {
        console.warn('Backend createMember fallback to local:', backendErr);
        created = {
          id: `usr-${Date.now()}`,
          ...payload,
          member_type: newMemberForm.member_type,
          class_name: newMemberForm.class_name,
        };
      }

      const resolvedCode =
        created?.member_code ||
        (payload.identity_number
          ? `MBR-${payload.identity_number}`
          : `MBR-2026-${Date.now().toString().slice(-4)}`);

      const memberWithExtras = {
        ...created,
        member_code: resolvedCode,
        barcode_token: created?.barcode_token || resolvedCode || payload.identity_number,
        member_type: newMemberForm.member_type,
        class_name: newMemberForm.class_name,
        is_enrolled: Boolean(newMemberForm.photo_url),
        photo_url: newMemberForm.photo_url || null,
      };

      const updatedList = [memberWithExtras, ...members];
      setMembers(updatedList);
      if (typeof window !== 'undefined') {
        localStorage.setItem('lib_members_data', JSON.stringify(updatedList));
      }

      setSelectedMember(memberWithExtras);
      setOpenAddModal(false);
      setNewMemberForm({
        full_name: '',
        member_type: 'SISWA',
        identity_number: '',
        class_name: 'VII-A',
        email: '',
        phone: '',
        max_borrow_limit: 3,
        photo_url: null,
      });

      // Otomatis generate & tampilkan stiker barcode kartu pelajar yang siap ditempel
      setBarcodeStickerMember(memberWithExtras);
      setIsBatchSticker(false);
      setOpenBarcodeStickerModal(true);
    } catch (err) {
      alert(err.message || 'Gagal mendaftarkan anggota baru.');
    }
  };

  // Delete single Member
  const handleDeleteMember = async (memberId, memberName) => {
    if (!confirm(`Hapus anggota "${memberName}" dari data perpustakaan?`)) return;
    try {
      await membersApi.deleteMember(memberId);
    } catch (err) {
      console.warn('Backend deleteMember fallback to local:', err);
    }
    const updated = members.filter((m) => m.id !== memberId);
    setMembers(updated);
    if (typeof window !== 'undefined') {
      localStorage.setItem('lib_members_data', JSON.stringify(updated));
    }
    if (selectedMember?.id === memberId) setSelectedMember(updated[0] || null);
    setSelectedIds((prev) => {
      const s = new Set(prev);
      s.delete(memberId);
      return s;
    });
    if (detailMember?.id === memberId) setOpenDetailModal(false);
  };

  // Bulk delete selected members
  const handleBulkDelete = async () => {
    if (selectedIds.size === 0) return;
    if (!confirm(`Hapus ${selectedIds.size} anggota yang dipilih dari data perpustakaan?`)) return;
    const idsToDelete = Array.from(selectedIds);
    for (const id of idsToDelete) {
      try {
        await membersApi.deleteMember(id);
      } catch (e) {
        console.warn('bulk delete fallback:', e);
      }
    }
    const updated = members.filter((m) => !selectedIds.has(m.id));
    setMembers(updated);
    setSelectedIds(new Set());
    if (typeof window !== 'undefined') {
      localStorage.setItem('lib_members_data', JSON.stringify(updated));
    }
  };

  // Toggle single row selection
  const toggleSelect = (id) => {
    setSelectedIds((prev) => {
      const s = new Set(prev);
      if (s.has(id)) s.delete(id);
      else s.add(id);
      return s;
    });
  };

  // Toggle select all (from filtered list)
  const toggleSelectAll = () => {
    if (
      filteredMembers.length > 0 &&
      filteredMembers.every((m) => selectedIds.has(m.id))
    ) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredMembers.map((m) => m.id)));
    }
  };

  // Open detail modal
  const handleOpenDetailModal = (member) => {
    setDetailMember(member);
    setDetailEditForm({
      full_name: member.full_name || '',
      identity_number: member.identity_number || '',
      class_name: member.class_name || '',
      email: member.email || '',
      phone: member.phone || '',
      member_type: member.member_type || 'SISWA',
      max_borrow_limit: member.max_borrow_limit || 3,
    });
    setDetailEditMode(false);
    setOpenDetailModal(true);
  };

  // Save edit from detail modal
  const handleSaveDetailEdit = async () => {
    if (!detailMember) return;
    const updated = members.map((m) =>
      m.id === detailMember.id ? { ...m, ...detailEditForm } : m
    );
    setMembers(updated);
    const updatedMember = { ...detailMember, ...detailEditForm };
    setDetailMember(updatedMember);
    if (typeof window !== 'undefined') {
      localStorage.setItem('lib_members_data', JSON.stringify(updated));
    }
    try {
      await membersApi.updateMember?.(detailMember.id, detailEditForm);
    } catch (e) {}
    setDetailEditMode(false);
  };

  // Batch Import Handlers (Excel / CSV)
  const processImportFile = async (fileObj) => {
    setImportFile(fileObj);
    setIsParsingImport(true);
    setImportError('');

    try {
      const parsed = await parseMemberSpreadsheet(fileObj);
      if (parsed.length === 0) {
        throw new Error(
          'File tidak memiliki data siswa/guru yang valid atau format kolom tidak sesuai.'
        );
      }
      setImportRows(parsed);
    } catch (err) {
      setImportError(err.message || 'Gagal memproses file CSV/Excel.');
      setImportRows([]);
    } finally {
      setIsParsingImport(false);
    }
  };

  const handleUseDemoImportData = () => {
    setImportError('');
    const mapped = SAMPLE_MEMBER_IMPORT_DATA.map((item, idx) => ({
      id: `usr-sample-${Date.now()}-${idx}`,
      full_name: item.NamaLengkap,
      member_type: item.TipeAnggota,
      identity_number: item.NomorIdentitas,
      class_name: item.KelasAtauJabatan,
      email: item.Email,
      phone: item.NomorHP,
      max_borrow_limit: item.BatasPinjam,
      is_enrolled: false,
      photo_url: null,
    }));
    setImportRows(mapped);
    setImportFile({ name: 'sampel_data_siswa_guru.xlsx' });
  };

  const handleCommitImport = async () => {
    if (importRows.length === 0) return;
    setIsCommittingImport(true);
    try {
      const localInserted = [];
      for (const row of importRows) {
        try {
          const res = await membersApi.createMember({
            full_name: row.full_name,
            member_type: row.member_type,
            identity_number: row.identity_number,
            email: row.email || `${row.identity_number}@sekolah.id`,
            phone: row.phone || '-',
            address: row.class_name || '-',
            max_borrow_limit:
              parseInt(row.max_borrow_limit, 10) || (row.member_type === 'GURU' ? 5 : 3),
          });
          const created = res?.data || res;
          localInserted.push({
            ...row,
            id: created?.id || row.id,
            member_code: created?.member_code || row.member_code,
            barcode_token:
              created?.barcode_token ||
              created?.member_code ||
              row.member_code ||
              row.identity_number,
          });
        } catch (e) {
          console.warn('Importing row to backend fallback:', row.full_name, e);
          localInserted.push({
            ...row,
            barcode_token: row.member_code || row.identity_number || row.id,
          });
        }
      }

      setMembers((prev) => {
        const existingIds = new Set(prev.map((m) => m.id));
        const newOnes = localInserted.filter((r) => !existingIds.has(r.id));
        return [...newOnes, ...prev];
      });
      alert(`Berhasil mengimpor ${importRows.length} data siswa & guru ke sistem perpustakaan!`);
      setOpenImportModal(false);
      setImportRows([]);
      setImportFile(null);
    } catch (err) {
      setImportError(err.message || 'Gagal menyimpan data impor.');
    } finally {
      setIsCommittingImport(false);
    }
  };

  // Filtered members by role, biometric status, and search
  const filteredMembers = members.filter((m) => {
    const q = search.toLowerCase();
    const matchesSearch =
      !search ||
      m.full_name?.toLowerCase().includes(q) ||
      m.identity_number?.toLowerCase().includes(q) ||
      m.class_name?.toLowerCase().includes(q) ||
      m.email?.toLowerCase().includes(q) ||
      m.phone?.toLowerCase().includes(q);

    const role = getMemberRole(m);
    const matchesRole = roleFilter === 'ALL' || role === roleFilter;

    const matchesBiometric =
      biometricFilter === 'ALL' ||
      (biometricFilter === 'ENROLLED' && m.is_enrolled) ||
      (biometricFilter === 'NOT_ENROLLED' && !m.is_enrolled);

    return matchesSearch && matchesRole && matchesBiometric;
  });

  const totalMembers = members.length;
  const totalSiswa = members.filter((m) => getMemberRole(m) === 'SISWA').length;
  const totalGuru = members.filter((m) => getMemberRole(m) === 'GURU').length;
  const totalEnrolled = members.filter((m) => m.is_enrolled).length;

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      <PageHeader
        badge="Keanggotaan"
        category="siswa"
        title="Data Siswa & Guru"
        keyword="Siswa"
        subtitle="Kelola data anggota perpustakaan, status biometrik wajah, kartu digital, dan impor massal."
        actions={
          <div className="actions">
            <Button
              type="button"
              variant="tone"
              category="perpus"
              size="sm"
              onClick={handleSyncFromSSO}
              loading={isSyncingSSO}
              startIcon={<ArrowsClockwise size={16} weight="duotone" aria-hidden="true" />}
              title="Tarik dan perbarui data seluruh siswa dan guru langsung dari Master Data SSO"
            >
              {isSyncingSSO ? 'Menyinkronkan...' : 'Sinkronkan SSO'}
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => downloadMemberImportTemplate(true)}
              startIcon={<DownloadSimple size={16} weight="duotone" aria-hidden="true" />}
              title="Unduh berkas template Excel/CSV data siswa dan guru"
            >
              Unduh Template
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                setOpenImportModal(true);
                setImportError('');
                setImportRows([]);
                setImportFile(null);
              }}
              startIcon={<UploadSimple size={16} weight="duotone" aria-hidden="true" />}
            >
              Impor Data
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => setOpenAddModal(true)}
              startIcon={<UserPlus size={16} weight="duotone" aria-hidden="true" />}
            >
              Tambah Anggota
            </Button>
          </div>
        }
      />

      <div
        ref={statsReveal.ref}
        className={`stats-grid reveal reveal-d0 ${statsReveal.visible ? 'is-visible' : ''}`}
      >
        <StatCard
          label="Total Anggota"
          value={totalMembers}
          hint="Orang terdaftar"
          category="akademik"
          icon={<UsersThree size={24} weight="duotone" />}
          loading={loading}
        />
        <StatCard
          label="Siswa Terdaftar"
          value={totalSiswa}
          hint="Peserta didik"
          category="siswa"
          icon={<Student size={24} weight="duotone" />}
          loading={loading}
        />
        <StatCard
          label="Guru & Staf"
          value={totalGuru}
          hint="Pendidik & tenaga kependidikan"
          category="akademik"
          icon={<ChalkboardTeacher size={24} weight="duotone" />}
          loading={loading}
        />
        <StatCard
          label="Biometrik Wajah"
          value={totalEnrolled}
          hint="Wajah terverifikasi"
          category="perpus"
          icon={<Smiley size={24} weight="duotone" />}
          loading={loading}
        />
      </div>

      <div
        ref={tableReveal.ref}
        className={`reveal reveal-d1 ${tableReveal.visible ? 'is-visible' : ''}`}
      >
        <Panel
          title="Daftar Anggota Perpustakaan"
          subtitle={`Menampilkan ${filteredMembers.length} dari ${members.length} anggota terdaftar`}
          icon={<AddressBook size={20} weight="duotone" />}
          badges={
            selectedIds.size > 0 ? (
              <Badge category="siswa">{`${selectedIds.size} dipilih`}</Badge>
            ) : null
          }
          action={
            <div className="actions">
              {selectedIds.size > 0 && (
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  onClick={handleBulkDelete}
                  startIcon={<Trash size={16} weight="duotone" aria-hidden="true" />}
                >
                  {`Hapus ${selectedIds.size} Terpilih`}
                </Button>
              )}
              {(search || roleFilter !== 'ALL' || biometricFilter !== 'ALL') && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSearch('');
                    setRoleFilter('ALL');
                    setBiometricFilter('ALL');
                  }}
                >
                  Reset Filter
                </Button>
              )}
            </div>
          }
        >
          <div className="kv-panel">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <MagnifyingGlass
                  size={16}
                  weight="duotone"
                  className="text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  aria-label="Cari anggota"
                  placeholder="Cari nama anggota, NISN, NIP, kelas, email..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="input pl-9 pr-9"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    aria-label="Bersihkan pencarian"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--primary)] bg-transparent border-0 p-1 cursor-pointer"
                  >
                    <X size={14} weight="duotone" aria-hidden="true" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="tabs" role="tablist" aria-label="Filter peran anggota">
                  {[
                    { id: 'ALL', label: 'Semua Peran', Icon: null },
                    { id: 'SISWA', label: 'Siswa', Icon: Student },
                    { id: 'GURU', label: 'Guru', Icon: ChalkboardTeacher },
                  ].map((tab) => {
                    const TabIcon = tab.Icon;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={roleFilter === tab.id}
                        onClick={() => setRoleFilter(tab.id)}
                        className={`tab ${roleFilter === tab.id ? 'is-active' : ''}`}
                      >
                        {TabIcon && <TabIcon size={16} weight="duotone" aria-hidden="true" />}
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>

                <select
                  aria-label="Filter status wajah biometrik"
                  value={biometricFilter}
                  onChange={(e) => setBiometricFilter(e.target.value)}
                  className="select w-auto min-w-[180px]"
                >
                  <option value="ALL">Semua Status Wajah</option>
                  <option value="ENROLLED">Wajah Terdaftar</option>
                  <option value="NOT_ENROLLED">Belum Ada Foto</option>
                </select>
              </div>
            </div>
          </div>

          {loading ? (
            <div className="empty space-y-3">
              <span className="spinner text-[var(--primary)]" aria-hidden="true" />
              <p className="list-meta m-0">Memuat data siswa dan guru...</p>
            </div>
          ) : filteredMembers.length === 0 ? (
            <div className="empty space-y-3">
              <div className="flex justify-center">
                <span className="tile__icon" aria-hidden="true">
                  <MagnifyingGlass size={24} weight="duotone" />
                </span>
              </div>
              <div className="space-y-1">
                <h3 className="list-title m-0">Tidak ada anggota yang cocok</h3>
                <p className="list-meta m-0 max-w-md mx-auto">
                  Ubah kata kunci pencarian atau reset filter untuk melihat seluruh daftar anggota.
                </p>
              </div>
              <div className="pt-1">
                {search || roleFilter !== 'ALL' || biometricFilter !== 'ALL' ? (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      setSearch('');
                      setRoleFilter('ALL');
                      setBiometricFilter('ALL');
                    }}
                  >
                    Reset Semua Filter
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() => setOpenAddModal(true)}
                    startIcon={<UserPlus size={16} weight="duotone" aria-hidden="true" />}
                  >
                    Tambah Anggota
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th className="w-10 text-center">
                      <input
                        type="checkbox"
                        checked={
                          filteredMembers.length > 0 &&
                          filteredMembers.every((m) => selectedIds.has(m.id))
                        }
                        onChange={toggleSelectAll}
                        className="w-[18px] h-[18px] accent-[var(--primary)] cursor-pointer"
                        aria-label="Pilih semua anggota"
                      />
                    </th>
                    <th className="w-12 text-center">No</th>
                    <th className="w-16 text-center">Foto</th>
                    <th className="min-w-[200px]">Nama &amp; Kode</th>
                    <th className="min-w-[110px]">Peran</th>
                    <th className="min-w-[140px]">NISN / NIP</th>
                    <th className="min-w-[130px]">Kelas / Jabatan</th>
                    <th className="min-w-[180px]">Kontak</th>
                    <th className="min-w-[110px] text-right">Batas Pinjam</th>
                    <th className="min-w-[150px] text-center">Status Biometrik</th>
                    <th className="min-w-[170px] text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredMembers.map((member, index) => {
                    const role = getMemberRole(member);
                    const isGuru = role === 'GURU';
                    const isChecked = selectedIds.has(member.id);

                    return (
                      <tr key={member.id} className={isChecked ? 'bg-[var(--primary-soft)]/50' : ''}>
                        <td className="text-center">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleSelect(member.id)}
                            className="w-[18px] h-[18px] accent-[var(--primary)] cursor-pointer"
                            aria-label={`Pilih ${member.full_name}`}
                          />
                        </td>

                        <td className="text-center tabular-nums text-[var(--text-muted)] text-xs">
                          {index + 1}
                        </td>

                        <td className="text-center">
                          <button
                            type="button"
                            onClick={() => handleOpenUploadModal(member)}
                            className="relative group inline-flex items-center justify-center w-10 h-10 rounded-full overflow-hidden bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--border)] cursor-pointer p-0"
                            title="Klik untuk unggah atau ubah foto wajah"
                            aria-label={`Ubah foto wajah ${member.full_name}`}
                          >
                            {member.photo_url ? (
                              <img
                                src={member.photo_url}
                                alt={member.full_name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span className="font-bold text-xs">
                                {(member.full_name || 'U')[0]}
                              </span>
                            )}
                            <span className="absolute inset-0 bg-[var(--text)]/50 text-[var(--surface)] opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                              <Camera size={14} weight="duotone" aria-hidden="true" />
                            </span>
                          </button>
                        </td>

                        <td>
                          <div className="list-title">{member.full_name}</div>
                          <div className="hint tabular-nums">
                            ID: {member.member_code || member.id}
                          </div>
                        </td>

                        <td>
                          <Badge category={isGuru ? 'akademik' : 'siswa'}>
                            {isGuru ? (
                              <ChalkboardTeacher size={12} weight="duotone" aria-hidden="true" />
                            ) : (
                              <Student size={12} weight="duotone" aria-hidden="true" />
                            )}
                            <span>{isGuru ? 'GURU' : 'SISWA'}</span>
                          </Badge>
                        </td>

                        <td className="tabular-nums text-xs font-medium">
                          <Badge category="akademik" className="tabular-nums">
                            {member.identity_number || '-'}
                          </Badge>
                        </td>

                        <td className="font-medium text-sm">{member.class_name || '-'}</td>

                        <td>
                          <div className="space-y-1 text-xs">
                            {member.email && (
                              <div
                                className="text-[var(--text-muted)] flex items-center gap-1.5 truncate max-w-[170px]"
                                title={member.email}
                              >
                                <EnvelopeSimple size={14} weight="duotone" className="shrink-0" aria-hidden="true" />
                                <span className="truncate">{member.email}</span>
                              </div>
                            )}
                            {member.phone && (
                              <div className="text-[var(--text-muted)] flex items-center gap-1.5 tabular-nums">
                                <Phone size={14} weight="duotone" className="shrink-0" aria-hidden="true" />
                                <span>{member.phone}</span>
                              </div>
                            )}
                            {!member.email && !member.phone && (
                              <span className="hint">-</span>
                            )}
                          </div>
                        </td>

                        <td className="text-right tabular-nums font-semibold">
                          {member.max_borrow_limit || (isGuru ? 5 : 3)} Buku
                        </td>

                        <td className="text-center">
                          <Badge category={member.is_enrolled ? 'perpus' : 'peringatan'}>
                            {member.is_enrolled ? 'Terdaftar' : 'Belum Ada Foto'}
                          </Badge>
                        </td>

                        <td className="text-right">
                          <div className="actions justify-end">
                            <Button
                              type="button"
                              variant="tone"
                              category="siswa"
                              size="sm"
                              onClick={() => handleOpenUploadModal(member)}
                              startIcon={<Camera size={14} weight="duotone" aria-hidden="true" />}
                              title="Unggah foto wajah biometrik"
                            >
                              Foto
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => handleOpenDetailModal(member)}
                              startIcon={<Eye size={14} weight="duotone" aria-hidden="true" />}
                              title="Lihat detail, kartu, edit, atau hapus anggota"
                            >
                              Detail
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>

      {/* MODAL 1: UNGGAH FOTO WAJAH BIOMETRIK ANGGOTA */}
      {openUploadModal && selectedMember && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="upload-face-modal-title"
        >
          <div className="modal modal-lg">
            <div className="modal-head">
              <div className="flex items-center gap-3">
                <span className="panel-head__icon" aria-hidden="true">
                  <UserFocus size={20} weight="duotone" />
                </span>
                <div>
                  <h2 id="upload-face-modal-title" className="card-title m-0">
                    Unggah Foto Wajah Biometrik
                  </h2>
                  <p className="modal-subtitle m-0">
                    Untuk pemindaian wajah otomatis di Layanan Mandiri Perpustakaan.
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="btn-icon"
                onClick={() => setOpenUploadModal(false)}
                aria-label="Tutup modal"
              >
                <X size={18} weight="duotone" aria-hidden="true" />
              </Button>
            </div>

            <div className="modal-body">
              <Tile
                category={selectedMember.member_type === 'GURU' ? 'akademik' : 'siswa'}
                className="flex items-center justify-between gap-3 flex-wrap"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-[var(--surface)] border border-[var(--border-strong)] overflow-hidden flex items-center justify-center font-bold text-xs text-[var(--primary)] shrink-0">
                    {selectedMember.photo_url ? (
                      <img
                        src={selectedMember.photo_url}
                        alt={selectedMember.full_name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      (selectedMember.full_name || 'U')[0]
                    )}
                  </div>
                  <div>
                    <p className="list-title m-0">{selectedMember.full_name}</p>
                    <p className="hint m-0 tabular-nums">
                      {selectedMember.identity_number} &middot; {selectedMember.class_name}
                    </p>
                  </div>
                </div>
                <Badge
                  category={selectedMember.member_type === 'GURU' ? 'akademik' : 'siswa'}
                  className="bg-[var(--surface)] border border-[var(--border-strong)]"
                >
                  {selectedMember.member_type}
                </Badge>
              </Tile>

              {!uploadedImage && (
                <div className="tabs" role="tablist" aria-label="Pilih sumber foto">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={memberPhotoInputMode === 'upload'}
                    onClick={() => setMemberPhotoInputMode('upload')}
                    className={`tab ${memberPhotoInputMode === 'upload' ? 'is-active' : ''}`}
                  >
                    <ImageIcon size={16} weight="duotone" aria-hidden="true" />
                    <span>Unggah Berkas</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={memberPhotoInputMode === 'camera'}
                    onClick={() => setMemberPhotoInputMode('camera')}
                    className={`tab ${memberPhotoInputMode === 'camera' ? 'is-active' : ''}`}
                  >
                    <Camera size={16} weight="duotone" aria-hidden="true" />
                    <span>Ambil dari Kamera</span>
                  </button>
                </div>
              )}

              {uploadedImage ? (
                <div className="viewfinder">
                  <img
                    src={uploadedImage}
                    alt="Face Preview"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                    <div className="viewfinder-reticle" />
                  </div>
                  <div className="absolute bottom-3 left-3">
                    <Badge category="akademik" className="bg-[var(--surface)] tabular-nums">
                      {uploadedFileName || 'foto_anggota.jpg'}
                    </Badge>
                  </div>
                  <div className="absolute top-3 right-3">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setUploadedImage(null);
                        setUploadedFileName('');
                        setEnrollStatus(null);
                      }}
                      startIcon={<ArrowsClockwise size={14} weight="duotone" aria-hidden="true" />}
                    >
                      Ganti / Foto Ulang
                    </Button>
                  </div>
                </div>
              ) : memberPhotoInputMode === 'camera' ? (
                <FaceCameraCapture
                  onCapture={(base64) => {
                    setUploadedImage(base64);
                    setUploadedFileName(`kamera_${Date.now()}.jpg`);
                  }}
                  autoStart={true}
                  showConfirmStep={true}
                />
              ) : (
                <div
                  role="button"
                  tabIndex={0}
                  onDragEnter={handleDrag}
                  onDragLeave={handleDrag}
                  onDragOver={handleDrag}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  className={`dropzone py-10 ${dragActive ? 'border-[var(--primary)] bg-[var(--primary-soft)]' : ''}`}
                >
                  <span className="tile__icon w-14 h-14" aria-hidden="true">
                    <ImageIcon size={28} weight="duotone" />
                  </span>
                  <div className="space-y-1">
                    <p className="list-title m-0">Klik atau Tarik Berkas Foto ke Sini</p>
                    <p className="hint m-0">Format .JPG, .JPEG, .PNG, atau .WEBP (Maks. 5MB)</p>
                  </div>
                  <Button type="button" variant="secondary" size="sm">
                    Pilih Berkas Foto
                  </Button>
                </div>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/png, image/jpeg, image/jpg, image/webp"
                onChange={(e) => handleFileSelect(e.target.files?.[0])}
                className="hidden"
              />

              {enrollStatus && (
                <div
                  role="status"
                  className={`alert ${enrollStatus === 'success' ? 'alert-success' : 'alert-danger'}`}
                >
                  {enrollStatus === 'success' ? (
                    <CheckCircle size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
                  ) : (
                    <WarningCircle size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
                  )}
                  <span className="font-medium">{enrollMessage}</span>
                </div>
              )}

              <div className="kv-panel text-xs text-[var(--text-muted)] space-y-1.5">
                <div className="list-title flex items-center gap-1.5">
                  <Lightbulb size={16} weight="duotone" className="text-[var(--warning)]" aria-hidden="true" />
                  <span>Tips Foto Wajah</span>
                </div>
                <p className="m-0">Wajah menghadap lurus ke depan dengan pencahayaan merata.</p>
                <p className="m-0">Hindari masker, kacamata hitam, atau penutup wajah.</p>
              </div>
            </div>

            <div className="modal-foot">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setOpenUploadModal(false)}
              >
                Tutup
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={handleSaveFaceEnrollment}
                loading={isProcessing}
                disabled={!uploadedImage}
                startIcon={<FloppyDisk size={16} weight="duotone" aria-hidden="true" />}
              >
                {isProcessing ? 'Mendaftarkan Biometrik...' : 'Simpan & Daftarkan Wajah'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: KARTU ANGGOTA DIGITAL BER-BARCODE */}
      {openCardModal && selectedMember && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="digital-card-modal-title"
        >
          <div className="modal">
            <div className="modal-head">
              <h2 id="digital-card-modal-title" className="card-title m-0">
                Kartu Anggota Digital
              </h2>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="btn-icon"
                onClick={() => setOpenCardModal(false)}
                aria-label="Tutup modal"
              >
                <X size={18} weight="duotone" aria-hidden="true" />
              </Button>
            </div>

            <div className="modal-body">
              <Tile category="akademik" className="w-full space-y-4">
                <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
                  <div>
                    <p className="list-title m-0 uppercase tracking-wide">
                      Perpustakaan SMPN 1 Prambon
                    </p>
                    <p className="hint m-0">Kartu Anggota Digital Sekolah</p>
                  </div>
                  <Badge
                    category="akademik"
                    className="bg-[var(--surface)] border border-[var(--border-strong)]"
                  >
                    {selectedMember.member_type}
                  </Badge>
                </div>

                <div className="flex items-center gap-3">
                  <div className="w-14 h-14 rounded-[var(--radius-sm)] overflow-hidden bg-[var(--surface)] border border-[var(--border-strong)] flex items-center justify-center shrink-0">
                    {selectedMember.photo_url ? (
                      <img
                        src={selectedMember.photo_url}
                        alt={selectedMember.full_name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-base font-bold text-[var(--primary)]">
                        {(selectedMember.full_name || 'U')[0]}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="list-title m-0 truncate">{selectedMember.full_name}</p>
                    <p className="list-meta m-0 tabular-nums">{selectedMember.identity_number}</p>
                    <p className="hint m-0">{selectedMember.class_name}</p>
                  </div>
                </div>

                <div className="bg-[var(--surface)] p-3 rounded-[var(--radius-sm)] border border-[var(--border)] flex flex-col items-center justify-center text-center">
                  <Barcode
                    value={selectedMember.identity_number || selectedMember.id}
                    height={36}
                    width={1.2}
                    fontSize={10}
                  />
                </div>
              </Tile>
            </div>

            <div className="modal-foot">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setOpenCardModal(false)}
              >
                Tutup
              </Button>
              <Button
                type="button"
                variant="tone"
                category="perpus"
                size="sm"
                onClick={() => {
                  setOpenCardModal(false);
                  handleOpenStickerModal(selectedMember);
                }}
              >
                Stiker Barcode
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => window.print()}
                startIcon={<Printer size={16} weight="duotone" aria-hidden="true" />}
              >
                Cetak Kartu
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 5: DETAIL ANGGOTA (INFO LENGKAP + KARTU + EDIT + HAPUS) */}
      {openDetailModal && detailMember && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="member-detail-modal-title"
        >
          <div className="modal modal-lg">
            <div className="modal-head">
              <div className="flex items-center gap-3">
                <span className="panel-head__icon" aria-hidden="true">
                  {getMemberRole(detailMember) === 'GURU' ? (
                    <ChalkboardTeacher size={20} weight="duotone" />
                  ) : (
                    <Student size={20} weight="duotone" />
                  )}
                </span>
                <div>
                  <h2 id="member-detail-modal-title" className="card-title m-0">
                    Detail Anggota Perpustakaan
                  </h2>
                  <p className="modal-subtitle m-0">
                    Informasi lengkap, kartu digital, serta aksi edit dan hapus.
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="btn-icon"
                onClick={() => {
                  setOpenDetailModal(false);
                  setDetailEditMode(false);
                }}
                aria-label="Tutup modal"
              >
                <X size={18} weight="duotone" aria-hidden="true" />
              </Button>
            </div>

            <div className="modal-body">
              <Tile
                category={getMemberRole(detailMember) === 'GURU' ? 'akademik' : 'siswa'}
                className="flex items-center gap-4 flex-wrap"
              >
                <button
                  type="button"
                  onClick={() => {
                    setSelectedMember(detailMember);
                    setOpenDetailModal(false);
                    handleOpenUploadModal(detailMember);
                  }}
                  className="relative group w-20 h-20 rounded-[var(--radius-md)] overflow-hidden bg-[var(--surface)] border border-[var(--border-strong)] flex items-center justify-center shrink-0 cursor-pointer p-0"
                  title="Klik untuk ubah foto wajah"
                  aria-label="Ubah foto wajah"
                >
                  {detailMember.photo_url ? (
                    <img
                      src={detailMember.photo_url}
                      alt={detailMember.full_name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-2xl font-bold text-[var(--primary)]">
                      {(detailMember.full_name || 'U')[0]}
                    </span>
                  )}
                  <span className="absolute inset-0 bg-[var(--text)]/50 text-[var(--surface)] opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <Camera size={20} weight="duotone" aria-hidden="true" />
                  </span>
                </button>

                <div className="flex-1 min-w-0 space-y-2">
                  {detailEditMode ? (
                    <input
                      type="text"
                      aria-label="Nama lengkap anggota"
                      value={detailEditForm.full_name}
                      onChange={(e) =>
                        setDetailEditForm((f) => ({ ...f, full_name: e.target.value }))
                      }
                      className="input font-semibold"
                    />
                  ) : (
                    <h3 className="card-title m-0 truncate">{detailMember.full_name}</h3>
                  )}

                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge
                      category={getMemberRole(detailMember) === 'GURU' ? 'akademik' : 'siswa'}
                      className="bg-[var(--surface)] border border-[var(--border-strong)]"
                    >
                      {getMemberRole(detailMember)}
                    </Badge>
                    <span className="hint tabular-nums">
                      {detailMember.member_code || detailMember.id}
                    </span>
                    <Badge category={detailMember.is_enrolled ? 'perpus' : 'peringatan'}>
                      {detailMember.is_enrolled ? 'Biometrik Terdaftar' : 'Belum Ada Foto'}
                    </Badge>
                  </div>
                </div>
              </Tile>

              <div className="kv-panel">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[
                    {
                      label:
                        getMemberRole(detailMember) === 'GURU'
                          ? 'NIP / NUPTK'
                          : 'NISN / No. Induk',
                      field: 'identity_number',
                      type: 'text',
                    },
                    {
                      label:
                        getMemberRole(detailMember) === 'GURU'
                          ? 'Mata Pelajaran / Jabatan'
                          : 'Kelas / Rombel',
                      field: 'class_name',
                      type: 'text',
                    },
                    { label: 'Email', field: 'email', type: 'email' },
                    { label: 'No. HP / WhatsApp', field: 'phone', type: 'text' },
                    { label: 'Batas Pinjam (Buku)', field: 'max_borrow_limit', type: 'number' },
                  ].map(({ label, field, type }) => (
                    <div
                      key={field}
                      className={`field ${
                        field === 'email' || field === 'identity_number' ? 'sm:col-span-2' : ''
                      }`}
                    >
                      <label htmlFor={`detail-${field}`} className="label">
                        {label}
                      </label>
                      {detailEditMode ? (
                        <input
                          id={`detail-${field}`}
                          type={type}
                          value={detailEditForm[field] ?? ''}
                          onChange={(e) =>
                            setDetailEditForm((f) => ({ ...f, [field]: e.target.value }))
                          }
                          className="input"
                        />
                      ) : (
                        <div className="px-3 py-2 rounded-[var(--radius-sm)] bg-[var(--surface)] border border-[var(--border)] text-sm font-medium text-[var(--text)] tabular-nums">
                          {detailMember[field] || (
                            <span className="text-[var(--text-muted)]">Tidak diisi</span>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="label">Kartu Anggota Digital</span>
                  <div className="actions">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setOpenDetailModal(false);
                        handleOpenStickerModal(detailMember);
                      }}
                    >
                      Stiker Barcode
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setSelectedMember(detailMember);
                        setOpenDetailModal(false);
                        handleOpenCardModal(detailMember);
                      }}
                    >
                      Lihat Kartu Penuh
                    </Button>
                  </div>
                </div>

                <Tile category="akademik" className="space-y-3">
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--border)]">
                    <div>
                      <p className="list-title m-0 uppercase tracking-wide">
                        Perpustakaan SMPN 1 Prambon
                      </p>
                      <p className="hint m-0">Kartu Anggota Digital</p>
                    </div>
                    <Badge
                      category="akademik"
                      className="bg-[var(--surface)] border border-[var(--border-strong)]"
                    >
                      {getMemberRole(detailMember)}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-[var(--radius-sm)] overflow-hidden bg-[var(--surface)] border border-[var(--border-strong)] flex items-center justify-center shrink-0">
                      {detailMember.photo_url ? (
                        <img
                          src={detailMember.photo_url}
                          alt={detailMember.full_name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-base font-bold text-[var(--primary)]">
                          {(detailMember.full_name || 'U')[0]}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="list-title m-0 truncate">{detailMember.full_name}</p>
                      <p className="hint m-0 tabular-nums">{detailMember.identity_number}</p>
                      <p className="hint m-0">{detailMember.class_name}</p>
                    </div>
                  </div>
                  <div className="bg-[var(--surface)] p-2 rounded-[var(--radius-sm)] border border-[var(--border)] flex items-center justify-center">
                    <Barcode
                      value={detailMember.identity_number || detailMember.id}
                      height={28}
                      width={1}
                      fontSize={9}
                    />
                  </div>
                </Tile>
              </div>
            </div>

            <div className="modal-foot justify-between">
              <Button
                type="button"
                variant="danger"
                size="sm"
                onClick={() => handleDeleteMember(detailMember.id, detailMember.full_name)}
                startIcon={<Trash size={16} weight="duotone" aria-hidden="true" />}
              >
                Hapus Anggota
              </Button>

              <div className="actions">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setOpenDetailModal(false);
                    setDetailEditMode(false);
                  }}
                >
                  Tutup
                </Button>
                {detailEditMode ? (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={handleSaveDetailEdit}
                    startIcon={<FloppyDisk size={16} weight="duotone" aria-hidden="true" />}
                  >
                    Simpan Perubahan
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() => setDetailEditMode(true)}
                    startIcon={<PencilSimple size={16} weight="duotone" aria-hidden="true" />}
                  >
                    Edit Data
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: TAMBAH ANGGOTA BARU (SISWA / GURU) */}
      {openAddModal && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-member-modal-title"
        >
          <div className="modal">
            <form onSubmit={handleCreateNewMember}>
              <div className="modal-head">
                <h2 id="add-member-modal-title" className="card-title m-0">
                  Pendaftaran Anggota Perpustakaan
                </h2>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="btn-icon"
                  onClick={() => setOpenAddModal(false)}
                  aria-label="Tutup modal"
                >
                  <X size={18} weight="duotone" aria-hidden="true" />
                </Button>
              </div>

              <div className="modal-body">
                <div className="field">
                  <span className="label required">Tipe Anggota</span>
                  <div className="grid grid-cols-2 gap-3">
                    <Button
                      type="button"
                      variant={newMemberForm.member_type === 'SISWA' ? 'primary' : 'secondary'}
                      size="sm"
                      onClick={() =>
                        setNewMemberForm({
                          ...newMemberForm,
                          member_type: 'SISWA',
                          max_borrow_limit: 3,
                        })
                      }
                      startIcon={<Student size={16} weight="duotone" aria-hidden="true" />}
                    >
                      Siswa
                    </Button>
                    <Button
                      type="button"
                      variant={newMemberForm.member_type === 'GURU' ? 'primary' : 'secondary'}
                      size="sm"
                      onClick={() =>
                        setNewMemberForm({
                          ...newMemberForm,
                          member_type: 'GURU',
                          max_borrow_limit: 5,
                        })
                      }
                      startIcon={<ChalkboardTeacher size={16} weight="duotone" aria-hidden="true" />}
                    >
                      Guru / Staf
                    </Button>
                  </div>
                </div>

                <div className="field">
                  <label htmlFor="new-member-name" className="label required">
                    Nama Lengkap
                  </label>
                  <input
                    id="new-member-name"
                    type="text"
                    required
                    value={newMemberForm.full_name}
                    onChange={(e) =>
                      setNewMemberForm({ ...newMemberForm, full_name: e.target.value })
                    }
                    placeholder="Contoh: Muhammad Farhan"
                    className="input"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="field">
                    <label htmlFor="new-member-id" className="label required">
                      {newMemberForm.member_type === 'GURU'
                        ? 'NIP / NUPTK'
                        : 'NISN / Nomor Induk'}
                    </label>
                    <input
                      id="new-member-id"
                      type="text"
                      required
                      value={newMemberForm.identity_number}
                      onChange={(e) =>
                        setNewMemberForm({ ...newMemberForm, identity_number: e.target.value })
                      }
                      placeholder={newMemberForm.member_type === 'GURU' ? '198...' : '202300...'}
                      className="input tabular-nums"
                    />
                  </div>

                  <div className="field">
                    <label htmlFor="new-member-class" className="label">
                      {newMemberForm.member_type === 'GURU'
                        ? 'Mata Pelajaran / Posisi'
                        : 'Kelas / Rombel'}
                    </label>
                    <input
                      id="new-member-class"
                      type="text"
                      value={newMemberForm.class_name}
                      onChange={(e) =>
                        setNewMemberForm({ ...newMemberForm, class_name: e.target.value })
                      }
                      placeholder={
                        newMemberForm.member_type === 'GURU' ? 'Guru Matematika' : 'VII-A'
                      }
                      className="input"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="field">
                    <label htmlFor="new-member-email" className="label">
                      Email
                    </label>
                    <input
                      id="new-member-email"
                      type="email"
                      value={newMemberForm.email}
                      onChange={(e) =>
                        setNewMemberForm({ ...newMemberForm, email: e.target.value })
                      }
                      placeholder="anggota@sekolah.sch.id"
                      className="input"
                    />
                  </div>

                  <div className="field">
                    <label htmlFor="new-member-phone" className="label">
                      No. WhatsApp / HP
                    </label>
                    <input
                      id="new-member-phone"
                      type="text"
                      value={newMemberForm.phone}
                      onChange={(e) =>
                        setNewMemberForm({ ...newMemberForm, phone: e.target.value })
                      }
                      placeholder="0812..."
                      className="input tabular-nums"
                    />
                  </div>
                </div>

                <div className="kv-panel">
                  <span className="label">Foto Wajah Anggota (Opsional)</span>
                  <div className="flex items-center gap-3">
                    <div className="w-14 h-14 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--surface)] overflow-hidden flex items-center justify-center shrink-0">
                      {newMemberForm.photo_url ? (
                        <img
                          src={newMemberForm.photo_url}
                          alt="Preview"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <UserFocus size={24} weight="duotone" className="text-[var(--text-muted)]" aria-hidden="true" />
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <div className="actions">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => modalFileInputRef.current?.click()}
                          startIcon={<UploadSimple size={14} weight="duotone" aria-hidden="true" />}
                        >
                          {newMemberForm.photo_url ? 'Ganti File' : 'Unggah File'}
                        </Button>
                        <Button
                          type="button"
                          variant="tone"
                          category="siswa"
                          size="sm"
                          onClick={() => setShowAddMemberCam(true)}
                          startIcon={<Camera size={14} weight="duotone" aria-hidden="true" />}
                        >
                          Ambil Kamera
                        </Button>
                      </div>
                      <p className="hint m-0">
                        Bisa juga diunggah nanti melalui tabel data anggota.
                      </p>
                    </div>
                    <input
                      ref={modalFileInputRef}
                      type="file"
                      accept="image/png, image/jpeg, image/jpg, image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          const reader = new FileReader();
                          reader.onload = (ev) => {
                            setNewMemberForm((prev) => ({ ...prev, photo_url: ev.target.result }));
                          };
                          reader.readAsDataURL(file);
                        }
                      }}
                    />
                  </div>
                </div>
              </div>

              <div className="modal-foot">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setOpenAddModal(false)}
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  startIcon={<FloppyDisk size={16} weight="duotone" aria-hidden="true" />}
                >
                  Simpan Anggota
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* POPUP KAMERA UNTUK FORM TAMBAH ANGGOTA */}
      {showAddMemberCam && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-member-cam-title"
        >
          <div className="modal">
            <div className="modal-head">
              <h2 id="add-member-cam-title" className="card-title m-0">
                Ambil Foto Wajah Anggota
              </h2>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="btn-icon"
                onClick={() => setShowAddMemberCam(false)}
                aria-label="Tutup kamera"
              >
                <X size={18} weight="duotone" aria-hidden="true" />
              </Button>
            </div>
            <div className="modal-body">
              <FaceCameraCapture
                onCapture={(b64) => {
                  setNewMemberForm((prev) => ({ ...prev, photo_url: b64 }));
                  setShowAddMemberCam(false);
                }}
                onCancel={() => setShowAddMemberCam(false)}
                autoStart={true}
                showConfirmStep={true}
              />
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: IMPORT BATCH DATA SISWA & GURU (EXCEL / CSV) */}
      {openImportModal && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="import-members-modal-title"
        >
          <div className="modal modal-lg">
            <div className="modal-head">
              <div className="flex items-center gap-3">
                <span className="panel-head__icon" aria-hidden="true">
                  <UploadSimple size={20} weight="duotone" />
                </span>
                <h2 id="import-members-modal-title" className="card-title m-0">
                  Import Data Siswa &amp; Guru (Excel / CSV)
                </h2>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="btn-icon"
                onClick={() => setOpenImportModal(false)}
                aria-label="Tutup modal"
              >
                <X size={18} weight="duotone" aria-hidden="true" />
              </Button>
            </div>

            <div className="modal-body">
              <Tile
                category="siswa"
                className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
              >
                <div className="space-y-1">
                  <p className="list-title m-0">Format Spreadsheet yang Didukung</p>
                  <p className="hint m-0">
                    Mendukung Format Data Siswa (NISN, NAMA SISWA, JK, KELAS) maupun format lengkap sistem.
                  </p>
                </div>
                <div className="actions shrink-0">
                  <Button
                    type="button"
                    variant="tone"
                    category="perpus"
                    size="sm"
                    onClick={() => downloadStudentDapodikTemplate(true)}
                    startIcon={<DownloadSimple size={14} weight="duotone" aria-hidden="true" />}
                  >
                    Template Siswa (NISN)
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => downloadMemberImportTemplate(true)}
                    startIcon={<DownloadSimple size={14} weight="duotone" aria-hidden="true" />}
                  >
                    Template Lengkap
                  </Button>
                  <Button
                    type="button"
                    variant="tone"
                    category="siswa"
                    size="sm"
                    onClick={handleUseDemoImportData}
                    startIcon={<Sparkle size={14} weight="duotone" aria-hidden="true" />}
                  >
                    Data Sampel
                  </Button>
                </div>
              </Tile>

              <div
                role="button"
                tabIndex={0}
                onDragEnter={(e) => {
                  e.preventDefault();
                  setImportDragActive(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  setImportDragActive(false);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setImportDragActive(true);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  setImportDragActive(false);
                  if (e.dataTransfer.files?.[0]) processImportFile(e.dataTransfer.files[0]);
                }}
                onClick={() => importFileInputRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    importFileInputRef.current?.click();
                  }
                }}
                className={`dropzone ${importDragActive ? 'border-[var(--primary)] bg-[var(--primary-soft)]' : ''}`}
              >
                <span className="tile__icon w-12 h-12" aria-hidden="true">
                  <FilePlus size={24} weight="duotone" />
                </span>
                <div className="space-y-1">
                  <p className="list-title m-0">
                    {isParsingImport
                      ? 'Membaca berkas spreadsheet...'
                      : importFile
                        ? `Berkas terpilih: ${importFile.name}`
                        : 'Tarik & lepas file Excel/CSV ke sini, atau klik untuk memilih'}
                  </p>
                  <p className="hint m-0">
                    Mendukung format .CSV, .TXT, .XLS, dan .XLSX
                  </p>
                </div>
                <input
                  ref={importFileInputRef}
                  type="file"
                  accept=".csv, .txt, .xlsx, .xls"
                  onChange={(e) => {
                    if (e.target.files?.[0]) processImportFile(e.target.files[0]);
                  }}
                  className="hidden"
                />
              </div>

              {importError && (
                <div role="alert" className="alert alert-danger">
                  <WarningCircle size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
                  <span className="font-medium">{importError}</span>
                </div>
              )}

              {importRows.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="list-title">
                      Pratinjau Data Impor ({importRows.length} anggota terdeteksi)
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setImportRows([]);
                        setImportFile(null);
                      }}
                    >
                      Bersihkan
                    </Button>
                  </div>

                  <div className="table-wrap max-h-60 overflow-y-auto">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>No</th>
                          <th>Nama Lengkap</th>
                          <th>Tipe</th>
                          <th>No. Identitas</th>
                          <th>Kelas / Jabatan</th>
                          <th>Email</th>
                          <th>No. HP</th>
                        </tr>
                      </thead>
                      <tbody>
                        {importRows.map((row, idx) => (
                          <tr key={idx}>
                            <td className="tabular-nums text-[var(--text-muted)]">{idx + 1}</td>
                            <td className="font-semibold">{row.full_name}</td>
                            <td>
                              <Badge category={row.member_type === 'GURU' ? 'akademik' : 'siswa'}>
                                {row.member_type}
                              </Badge>
                            </td>
                            <td className="tabular-nums">{row.identity_number}</td>
                            <td>{row.class_name}</td>
                            <td className="text-[var(--text-muted)]">{row.email || '-'}</td>
                            <td className="text-[var(--text-muted)] tabular-nums">{row.phone || '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            <div className="modal-foot">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setOpenImportModal(false)}
              >
                Batal
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={handleCommitImport}
                loading={isCommittingImport}
                disabled={importRows.length === 0}
                startIcon={<FloppyDisk size={16} weight="duotone" aria-hidden="true" />}
              >
                {isCommittingImport
                  ? 'Menyimpan ke Sistem...'
                  : `Simpan & Import (${importRows.length}) Anggota`}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL STIKER BARCODE KARTU PELAJAR */}
      <StudentBarcodeStickerModal
        isOpen={openBarcodeStickerModal}
        onClose={() => setOpenBarcodeStickerModal(false)}
        member={barcodeStickerMember}
        members={filteredMembers}
        isBatch={isBatchSticker}
      />
    </div>
  );
}
