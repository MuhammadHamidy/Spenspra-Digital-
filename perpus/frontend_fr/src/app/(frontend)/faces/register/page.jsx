'use client';

import React, { useState, useEffect } from 'react';
import {
  ArrowsClockwise,
  Camera,
  CheckCircle,
  CloudArrowUp,
  FloppyDisk,
  IdentificationCard,
  Info,
  Printer,
  UploadSimple,
  UserFocus,
  UserPlus,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import { Badge, Button, PageHeader, Panel, Tile } from '@/components/ui';
import { useRevealOnScroll } from '@/components/MotionPrimitives';
import FaceCameraCapture from '@/components/FaceCameraCapture';
import { faceApiAdapter } from '@/lib/features/faces/infrastructure/faceApiAdapter';
import { classApiAdapter } from '@/lib/features/classes/infrastructure/classApiAdapter';
import { useRoleGuard } from '@/lib/features/auth/presentation/useRoleGuard';

export default function RegisterFacePage() {
  const { isAuthorized, loading: authLoading } = useRoleGuard(['ADMIN', 'GURU']);

  const [capturedData, setCapturedData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'info' });
  const [isSuccessModalOpen, setIsSuccessModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [uploadPreview, setUploadPreview] = useState(null);
  const [photoInputMode, setPhotoInputMode] = useState('upload'); // 'upload' | 'camera'
  const [isExtractingEmb, setIsExtractingEmb] = useState(false);
  const [classList, setClassList] = useState([]);

  // Imported Students List State
  const [importedStudents, setImportedStudents] = useState([]);
  const [selectedImportedStudentId, setSelectedImportedStudentId] = useState('');
  const [csvRawInput, setCsvRawInput] = useState(
    `0089281701, Ahmad Rizky Pratama, Kelas VII-A\n0089281702, Budi Santoso, Kelas VII-A\n0089281703, Citra Lestari, Kelas VIII-A\n0089281704, Dian Kurniawan, Kelas IX-A`
  );

  // Form State
  const [studentForm, setStudentForm] = useState({
    name: '',
    nisn: '',
    classCode: 'Kelas VII-A',
  });

  // Saved Card Result State
  const [savedStudentCard, setSavedStudentCard] = useState(null);

  const leftReveal = useRevealOnScroll(0.05);
  const rightReveal = useRevealOnScroll(0.05);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('smprambon_imported_students');
      if (saved) {
        setImportedStudents(JSON.parse(saved));
      }
    } catch (e) {
      console.warn('Failed to load imported students:', e);
    }

    async function loadClasses() {
      try {
        const data = await classApiAdapter.getAll();
        if (data && data.length > 0) {
          setClassList(data);
          setStudentForm((prev) => ({
            ...prev,
            classCode: data[0].class_code || data[0].name || 'Kelas VII-A',
          }));
        }
      } catch {
        // Fallback default options
      }
    }
    loadClasses();
  }, []);

  useEffect(() => {
    if (!snackbar.open) return undefined;
    const timer = setTimeout(() => {
      setSnackbar((prev) => ({ ...prev, open: false }));
    }, 4000);
    return () => clearTimeout(timer);
  }, [snackbar.open, snackbar.message]);

  const handleSelectImportedStudent = (e) => {
    const stId = e.target.value;
    setSelectedImportedStudentId(stId);
    if (!stId) return;

    const found = importedStudents.find((st) => String(st.id) === String(stId));
    if (found) {
      setStudentForm({
        name: found.name,
        nisn: found.nisn,
        classCode: found.classCode || 'Kelas VII-A',
      });
      setSnackbar({
        open: true,
        message: `Data ${found.name} dipilih. Silakan unggah foto siswa.`,
        severity: 'info',
      });
    }
  };

  const handleProcessCsvImport = async (e) => {
    e.preventDefault();
    if (!csvRawInput.trim()) return;

    const lines = csvRawInput.split('\n');
    const parsedList = [];

    lines.forEach((line, index) => {
      const cleanLine = line.trim();
      if (!cleanLine) return;

      if (
        index === 0 &&
        (cleanLine.toLowerCase().includes('nisn') || cleanLine.toLowerCase().includes('nama'))
      ) {
        return;
      }

      const parts = cleanLine.split(/,|\t|;/).map((p) => p.trim());
      if (parts.length >= 2) {
        const nisn = parts[0];
        const name = parts[1];
        const classCode = parts[2]
          ? parts[2].startsWith('Kelas')
            ? parts[2]
            : `Kelas ${parts[2]}`
          : 'Kelas VII-A';

        parsedList.push({
          id: `IMP-${Date.now()}-${index}`,
          nisn,
          name,
          classCode,
        });
      }
    });

    if (parsedList.length === 0) {
      setErrorMsg('Format CSV tidak valid. Gunakan format: NISN, Nama Lengkap, Rombel Kelas.');
      return;
    }

    const merged = [...parsedList, ...importedStudents];
    setImportedStudents(merged);
    try {
      localStorage.setItem('smprambon_imported_students', JSON.stringify(merged));
    } catch (err) {
      console.warn('Storage save notice:', err);
    }

    setSelectedImportedStudentId(parsedList[0].id);
    setStudentForm({
      name: parsedList[0].name,
      nisn: parsedList[0].nisn,
      classCode: parsedList[0].classCode,
    });

    setIsImportModalOpen(false);
    setSnackbar({
      open: true,
      message: `Berhasil mengimpor ${parsedList.length} data siswa.`,
      severity: 'success',
    });
  };

  const processFacePhoto = async (base64DataUrl) => {
    setErrorMsg(null);
    setUploadPreview(base64DataUrl);
    setIsExtractingEmb(true);

    try {
      const { extractFaceEmbeddingFromPhoto } = await import(
        '@/lib/features/faces/infrastructure/faceApiAdapter'
      );
      const embResult = await extractFaceEmbeddingFromPhoto(base64DataUrl);
      if (embResult.success && embResult.embedding.length > 0) {
        setCapturedData({ photoUrl: base64DataUrl, faceVector: embResult.embedding });
        setSnackbar({
          open: true,
          message: 'Wajah terdeteksi. Vektor biometrik 128-D berhasil diekstraksi.',
          severity: 'success',
        });
      } else {
        setErrorMsg(
          `${embResult.message || 'Wajah tidak terdeteksi pada foto ini.'} Pastikan wajah terlihat jelas dengan pencahayaan memadai.`
        );
        setCapturedData(null);
      }
    } catch (err) {
      setCapturedData({ photoUrl: base64DataUrl, faceVector: [] });
    } finally {
      setIsExtractingEmb(false);
    }
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Format file tidak valid. Pilih file gambar (JPG, PNG, WEBP).');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setErrorMsg('Ukuran file terlalu besar. Maksimal 10MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = async (ev) => {
      await processFacePhoto(ev.target.result);
    };
    reader.readAsDataURL(file);
  };

  const handleCameraCapture = async (base64Photo) => {
    await processFacePhoto(base64Photo);
  };

  const handleSaveStudentRegistration = async (e) => {
    e.preventDefault();

    if (!capturedData || !capturedData.photoUrl) {
      setErrorMsg('Foto wajah siswa wajib diunggah atau diambil terlebih dahulu.');
      return;
    }

    if (!studentForm.name.trim() || !studentForm.nisn.trim()) {
      setErrorMsg('Nama Lengkap dan NISN Siswa wajib diisi.');
      return;
    }

    setLoading(true);
    setErrorMsg(null);

    try {
      let faceVector = capturedData.faceVector;
      if (!faceVector || faceVector.length !== 128) {
        try {
          const { extractFaceEmbeddingFromPhoto } = await import(
            '@/lib/features/faces/infrastructure/faceApiAdapter'
          );
          const embResult = await extractFaceEmbeddingFromPhoto(capturedData.photoUrl);
          if (embResult.success && embResult.embedding.length > 0) {
            faceVector = embResult.embedding;
          } else if (embResult.message) {
            setErrorMsg(`${embResult.message}. Pastikan wajah terlihat jelas pada foto.`);
            setLoading(false);
            return;
          }
        } catch (embErr) {
          console.warn('Face service extraction notice:', embErr);
        }
      }

      await faceApiAdapter.registerFace({
        userId: studentForm.nisn,
        fullName: studentForm.name,
        nim: studentForm.nisn,
        photoUrl: capturedData.photoUrl,
        faceVector,
      });

      const targetClass = classList.find(
        (c) =>
          c.class_code === studentForm.classCode ||
          c.id === studentForm.classCode ||
          c.name === studentForm.classCode
      );
      if (targetClass?.id) {
        try {
          await classApiAdapter.enrollStudent(targetClass.id, studentForm.nisn);
        } catch (enrollErr) {
          console.warn('Auto-enrollment notice:', enrollErr.message);
        }
      }

      const cardData = {
        id: `STD-${Date.now()}`,
        name: studentForm.name,
        nisn: studentForm.nisn,
        classCode: studentForm.classCode,
        photoUrl: capturedData.photoUrl,
        registeredAt: new Date().toLocaleDateString('id-ID', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        }),
      };

      setSavedStudentCard(cardData);
      setIsSuccessModalOpen(true);
      setSnackbar({
        open: true,
        message: `Data siswa ${studentForm.name} dan sampel wajah berhasil disimpan.`,
        severity: 'success',
      });
    } catch (err) {
      setErrorMsg(
        err.response?.data?.error || err.message || 'Gagal menyimpan registrasi wajah siswa.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleResetForm = () => {
    setCapturedData(null);
    setUploadPreview(null);
    setPhotoInputMode('upload');
    setStudentForm({ name: '', nisn: '', classCode: 'Kelas VII-A' });
    setSavedStudentCard(null);
    setErrorMsg(null);
    setIsSuccessModalOpen(false);
  };

  if (authLoading || !isAuthorized) {
    return (
      <div className="max-w-5xl mx-auto py-12">
        <Panel title="Memverifikasi Akses" icon={<UserFocus size={20} weight="duotone" />}>
          <div className="flex items-center justify-center gap-3 py-12 text-[var(--text-muted)]">
            <span className="spinner text-[var(--primary)]" aria-hidden="true" />
            <span>Memuat halaman registrasi wajah...</span>
          </div>
        </Panel>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <PageHeader
        badge="Biometrik"
        category="siswa"
        title="Registrasi Wajah & Identitas Siswa"
        keyword="Registrasi Wajah"
        subtitle="Impor data massal atau daftarkan identitas siswa baru, lalu unggah sampel foto wajah AI presensi."
        actions={
          <div className="actions">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setIsImportModalOpen(true)}
              startIcon={<UploadSimple size={16} weight="duotone" aria-hidden="true" />}
            >
              Impor CSV / Excel
            </Button>
            {(capturedData || studentForm.name || studentForm.nisn) && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleResetForm}
                startIcon={<ArrowsClockwise size={16} weight="duotone" aria-hidden="true" />}
              >
                Reset Form
              </Button>
            )}
          </div>
        }
      />

      {errorMsg && (
        <div role="alert" className="alert alert-danger justify-between items-center">
          <div className="flex items-start gap-3">
            <WarningCircle size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
            <span className="font-medium">{errorMsg}</span>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="btn-icon shrink-0"
            onClick={() => setErrorMsg(null)}
            aria-label="Tutup pesan kesalahan"
          >
            <X size={16} weight="duotone" aria-hidden="true" />
          </Button>
        </div>
      )}

      <form onSubmit={handleSaveStudentRegistration}>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div
            ref={leftReveal.ref}
            className={`lg:col-span-7 reveal reveal-d0 ${leftReveal.visible ? 'is-visible' : ''}`}
          >
            <Panel
              title="Langkah 1: Foto Wajah Siswa"
              subtitle="Unggah berkas pas foto atau ambil langsung lewat kamera untuk ekstraksi vektor biometrik 128-D."
              icon={<UserFocus size={20} weight="duotone" />}
            >
              <div className="tabs" role="tablist" aria-label="Metode input foto wajah">
                <button
                  type="button"
                  role="tab"
                  aria-selected={photoInputMode === 'upload'}
                  onClick={() => setPhotoInputMode('upload')}
                  className={`tab ${photoInputMode === 'upload' ? 'is-active' : ''}`}
                >
                  <CloudArrowUp size={18} weight="duotone" aria-hidden="true" />
                  <span>Unggah Berkas Foto</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={photoInputMode === 'camera'}
                  onClick={() => setPhotoInputMode('camera')}
                  className={`tab ${photoInputMode === 'camera' ? 'is-active' : ''}`}
                >
                  <Camera size={18} weight="duotone" aria-hidden="true" />
                  <span>Ambil Lewat Kamera</span>
                </button>
              </div>

              {photoInputMode === 'upload' && !uploadPreview && (
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => !isExtractingEmb && document.getElementById('photo-upload-input')?.click()}
                  onKeyDown={(e) => {
                    if ((e.key === 'Enter' || e.key === ' ') && !isExtractingEmb) {
                      e.preventDefault();
                      document.getElementById('photo-upload-input')?.click();
                    }
                  }}
                  className={`dropzone py-10 ${isExtractingEmb ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                  <span className="tile__icon w-14 h-14" aria-hidden="true">
                    <CloudArrowUp size={28} weight="duotone" />
                  </span>
                  <div className="space-y-1">
                    <p className="list-title m-0">Klik atau seret berkas foto ke sini</p>
                    <p className="hint m-0">Format JPG, PNG, WEBP — maksimal 10MB</p>
                  </div>
                  <Badge category="perpus">Pas foto berseragam direkomendasikan</Badge>
                  <input
                    id="photo-upload-input"
                    type="file"
                    accept="image/jpeg,image/jpg,image/png,image/webp"
                    className="hidden"
                    onChange={handleFileUpload}
                  />
                </div>
              )}

              {photoInputMode === 'camera' && !uploadPreview && (
                <div className="w-full">
                  <FaceCameraCapture
                    onCapture={handleCameraCapture}
                    autoStart={true}
                    showConfirmStep={true}
                  />
                </div>
              )}

              {uploadPreview && (
                <Tile category="perpus" className="flex flex-col items-center gap-4 text-center">
                  <img
                    src={uploadPreview}
                    alt="Preview Foto Siswa"
                    className="max-h-[260px] max-w-full rounded-[var(--radius-md)] object-contain border border-[var(--border)] bg-[var(--surface)]"
                  />
                  <div className="actions justify-center">
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      onClick={() => {
                        setCapturedData(null);
                        setUploadPreview(null);
                      }}
                      startIcon={<ArrowsClockwise size={16} weight="duotone" aria-hidden="true" />}
                    >
                      Ganti / Ambil Ulang Foto
                    </Button>
                  </div>
                  <input
                    id="photo-upload-input"
                    type="file"
                    accept="image/jpeg,image/jpg,image/png,image/webp"
                    className="hidden"
                    onChange={handleFileUpload}
                  />
                </Tile>
              )}

              {isExtractingEmb && (
                <div role="status" className="alert alert-info items-center">
                  <span className="spinner shrink-0" aria-hidden="true" />
                  <span className="font-medium">
                    Menganalisis dan mengekstraksi fitur biometrik wajah siswa...
                  </span>
                </div>
              )}

              {capturedData?.photoUrl && !isExtractingEmb && (
                <Tile category="perpus" className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="tile__icon" aria-hidden="true">
                      <CheckCircle size={22} weight="duotone" />
                    </span>
                    <div className="min-w-0">
                      <p className="list-title m-0">Wajah Berhasil Dideteksi</p>
                      <p className="card-subtitle m-0">
                        {capturedData.faceVector?.length === 128
                          ? '128-D Face Vector biometrik siap dipasangkan.'
                          : `${capturedData.faceVector?.length || 0}-D vektor tersimpan.`}
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="tone"
                    category="perpus"
                    size="sm"
                    onClick={() => {
                      setCapturedData(null);
                      setUploadPreview(null);
                    }}
                  >
                    Ganti Foto
                  </Button>
                </Tile>
              )}
            </Panel>
          </div>

          <div
            ref={rightReveal.ref}
            className={`lg:col-span-5 space-y-6 reveal reveal-d1 ${rightReveal.visible ? 'is-visible' : ''}`}
          >
            <Panel
              title="Langkah 2: Data Identitas Siswa"
              subtitle="Pilih data siswa terimpor atau isi identitas secara manual."
              icon={<IdentificationCard size={20} weight="duotone" />}
            >
              <Tile category="siswa" className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="imported-student-select" className="label m-0">
                    Pilih dari Siswa Terimpor
                  </label>
                  <Badge
                    category="siswa"
                    className="bg-[var(--surface)] border border-[var(--border-strong)]"
                  >
                    {`${importedStudents.length} siswa`}
                  </Badge>
                </div>
                <select
                  id="imported-student-select"
                  value={selectedImportedStudentId}
                  onChange={handleSelectImportedStudent}
                  className="select"
                >
                  <option value="">-- Manual / Pilih Siswa Terimpor --</option>
                  {importedStudents.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name} ({st.nisn}) - {st.classCode}
                    </option>
                  ))}
                </select>
                {selectedImportedStudentId && (
                  <p className="hint m-0 inline-flex items-center gap-1.5 text-[var(--success)] font-medium">
                    <CheckCircle size={14} weight="duotone" aria-hidden="true" />
                    <span>Form terisi otomatis dari data impor.</span>
                  </p>
                )}
              </Tile>

              <div className="field">
                <label htmlFor="student-full-name" className="label required">
                  Nama Lengkap Siswa
                </label>
                <input
                  id="student-full-name"
                  type="text"
                  required
                  placeholder="Contoh: Ahmad Rizky Pratama"
                  value={studentForm.name}
                  onChange={(e) => setStudentForm({ ...studentForm, name: e.target.value })}
                  className="input"
                />
              </div>

              <div className="field">
                <label htmlFor="student-nisn" className="label required">
                  NISN / Nomor Induk Siswa
                </label>
                <input
                  id="student-nisn"
                  type="text"
                  required
                  placeholder="Contoh: 0089281723"
                  value={studentForm.nisn}
                  onChange={(e) => setStudentForm({ ...studentForm, nisn: e.target.value })}
                  className="input tabular-nums"
                />
              </div>

              <div className="field">
                <label htmlFor="student-class" className="label">
                  Rombel Kelas
                </label>
                <select
                  id="student-class"
                  value={studentForm.classCode}
                  onChange={(e) => setStudentForm({ ...studentForm, classCode: e.target.value })}
                  className="select"
                >
                  {classList.length > 0
                    ? classList.map((c) => (
                        <option key={c.id} value={c.class_code || c.name}>
                          {c.class_code ? `${c.class_code} - ${c.course_name || 'Mata Pelajaran'}` : c.name}
                        </option>
                      ))
                    : [
                        'VII-A',
                        'VII-B',
                        'VII-C',
                        'VII-D',
                        'VII-E',
                        'VII-F',
                        'VII-G',
                        'VIII-A',
                        'VIII-B',
                        'VIII-C',
                        'VIII-D',
                        'IX-A',
                        'IX-B',
                        'IX-C',
                      ].map((k) => (
                        <option key={k} value={`Kelas ${k}`}>
                          Kelas {k}
                        </option>
                      ))}
                </select>
              </div>

              <div className="pt-2">
                <Button
                  type="submit"
                  variant="primary"
                  loading={loading}
                  startIcon={<FloppyDisk size={16} weight="duotone" aria-hidden="true" />}
                  className="w-full"
                >
                  {loading ? 'Menyimpan Data...' : 'Simpan & Registrasikan Wajah'}
                </Button>
              </div>
            </Panel>

            <Panel
              title="Petunjuk Registrasi Wajah"
              icon={<Info size={20} weight="duotone" />}
            >
              <div className="kv-panel text-xs text-[var(--text-muted)] space-y-2">
                <p className="m-0">
                  Sampel biometrik akan otomatis disimpan ke database AI face recognition SMPN 1 Prambon.
                </p>
                <p className="m-0">
                  Siswa yang didaftarkan langsung terdaftar (auto-enrolled) ke rombel kelas yang dipilih.
                </p>
              </div>
            </Panel>
          </div>
        </div>
      </form>

      {isSuccessModalOpen && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="face-register-success-title"
        >
          <div className="modal">
            <div className="modal-head">
              <div>
                <h2 id="face-register-success-title" className="card-title m-0">
                  Registrasi Wajah Berhasil
                </h2>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="btn-icon"
                onClick={handleResetForm}
                aria-label="Tutup modal"
              >
                <X size={18} weight="duotone" aria-hidden="true" />
              </Button>
            </div>

            <div className="modal-body">
              <div className="alert alert-success">
                <CheckCircle size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
                <span className="font-medium">
                  Data wajah dan identitas siswa berhasil didaftarkan ke sistem presensi digital.
                </span>
              </div>

              {savedStudentCard && (
                <Tile category="akademik" className="space-y-4">
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--border)]">
                    <div>
                      <p className="list-title m-0 uppercase tracking-wide">
                        Kartu Presensi Digital
                      </p>
                      <p className="hint m-0">SMP Negeri 1 Prambon - Sidoarjo</p>
                    </div>
                    <Badge
                      category="akademik"
                      className="bg-[var(--surface)] border border-[var(--border-strong)]"
                    >
                      AI RECOGNITION
                    </Badge>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="w-20 h-24 rounded-[var(--radius-sm)] overflow-hidden border border-[var(--border-strong)] bg-[var(--surface)] shrink-0">
                      <img
                        src={savedStudentCard.photoUrl}
                        alt={savedStudentCard.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="space-y-1 min-w-0">
                      <p className="list-title m-0 truncate">{savedStudentCard.name}</p>
                      <p className="list-meta m-0 tabular-nums">
                        <strong>NISN:</strong> {savedStudentCard.nisn}
                      </p>
                      <p className="list-meta m-0">
                        <strong>Rombel:</strong> {savedStudentCard.classCode}
                      </p>
                      <Badge category="perpus">Sampel Wajah Terdaftar</Badge>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-[var(--border)] flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                    <span>Tgl Registrasi: {savedStudentCard.registeredAt}</span>
                    <span className="tabular-nums font-semibold text-[var(--text)]">
                      {savedStudentCard.id}
                    </span>
                  </div>
                </Tile>
              )}
            </div>

            <div className="modal-foot">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => window.print()}
                startIcon={<Printer size={16} weight="duotone" aria-hidden="true" />}
              >
                Cetak Kartu
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={handleResetForm}
                startIcon={<UserPlus size={16} weight="duotone" aria-hidden="true" />}
              >
                Daftar Siswa Baru
              </Button>
            </div>
          </div>
        </div>
      )}

      {isImportModalOpen && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="face-register-import-title"
        >
          <div className="modal modal-lg">
            <div className="modal-head">
              <div>
                <h2 id="face-register-import-title" className="card-title m-0">
                  Impor Massal Data Siswa (CSV / Excel)
                </h2>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="btn-icon"
                onClick={() => setIsImportModalOpen(false)}
                aria-label="Tutup modal"
              >
                <X size={18} weight="duotone" aria-hidden="true" />
              </Button>
            </div>

            <form onSubmit={handleProcessCsvImport}>
              <div className="modal-body">
                <div className="kv-panel space-y-1.5">
                  <p className="list-title m-0">Petunjuk Format Impor</p>
                  <p className="list-meta m-0">
                    Format per baris:{' '}
                    <code className="px-1.5 py-0.5 rounded-[var(--radius-sm)] bg-[var(--primary-soft)] text-[var(--primary)] font-semibold">
                      NISN, Nama Lengkap, Rombel Kelas
                    </code>
                  </p>
                  <p className="hint m-0">
                    Contoh: <code>0089281701, Ahmad Rizky Pratama, Kelas VII-A</code>
                  </p>
                </div>

                <div className="field">
                  <label htmlFor="csv-raw-input" className="label required">
                    Tempel Data CSV / Baris Daftar Siswa
                  </label>
                  <textarea
                    id="csv-raw-input"
                    rows={6}
                    required
                    value={csvRawInput}
                    onChange={(e) => setCsvRawInput(e.target.value)}
                    placeholder="0089281701, Ahmad Rizky Pratama, Kelas VII-A"
                    className="textarea tabular-nums text-xs"
                  />
                </div>
              </div>

              <div className="modal-foot">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setIsImportModalOpen(false)}
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  startIcon={<UploadSimple size={16} weight="duotone" aria-hidden="true" />}
                >
                  Proses &amp; Impor Data
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {snackbar.open && (
        <div className="toast-wrap" role="status" aria-live="polite">
          <div
            className={`toast ${
              snackbar.severity === 'success'
                ? 'toast-success'
                : snackbar.severity === 'error'
                  ? 'toast-danger'
                  : 'toast-info'
            }`}
          >
            {snackbar.severity === 'success' ? (
              <CheckCircle size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
            ) : snackbar.severity === 'error' ? (
              <WarningCircle size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <Info size={20} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <span className="flex-1 text-sm font-medium">{snackbar.message}</span>
            <button
              type="button"
              onClick={() => setSnackbar((prev) => ({ ...prev, open: false }))}
              className="text-current opacity-70 hover:opacity-100 cursor-pointer border-0 bg-transparent p-0"
              aria-label="Tutup notifikasi"
            >
              <X size={16} weight="duotone" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
