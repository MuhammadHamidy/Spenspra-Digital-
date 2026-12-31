'use client';

import AppShell from '@/components/AppShell';
import Toast from '@/components/Toast';
import { Badge, Button } from '@/components/ui';
import dynamic from 'next/dynamic';

const QRViewfinder = dynamic(() => import('@/components/QRViewfinder'), {
  ssr: false,
  loading: () => <div className="empty py-6 text-xs">Menyiapkan pemindai barcode...</div>,
});
import {
  ArrowRight,
  ArrowsClockwise,
  BookOpenText,
  CalendarBlank,
  Camera,
  ChalkboardTeacher,
  Check,
  CheckCircle,
  Clock,
  DownloadSimple,
  Eye,
  Info,
  LockSimple,
  NotePencil,
  Plus,
  QrCode,
  ShieldCheck,
  Trash,
  UploadSimple,
  UsersThree,
  X,
} from '@phosphor-icons/react';
import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { attendanceApi } from '@/lib/attendanceApi';
import { attendanceAudio } from '@/lib/attendanceAudio';
import {
  ATTITUDE_ASPECTS,
  ATTITUDE_PREDICATES,
  ATTITUDE_TRAITS_BY_ASPECT,
  DAILY_GRADE_CATEGORIES,
  DAILY_GRADE_TITLE_PRESETS,
  kesiswaanApi,
} from '@/lib/kesiswaanApi';
import { tokenStorage } from '@/lib/tokenStorage';
import {
  ATTENDANCE_STATUSES,
  DELIVERY_STATUSES,
  dayNameFromNumber,
  lessonPresensiApi,
} from '@/lib/lessonPresensiApi';

function todayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDateDdMmYyyy(isoDate) {
  if (!isoDate) return '-';
  const raw = String(isoDate).slice(0, 10);
  const parts = raw.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatDateTimeId(val) {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

function formatJpRange(start, end) {
  const s = Number(start) || 0;
  const e = Number(end) || 0;
  if (s <= 0) return '-';
  if (e > s) return `JP ${s}–${e}`;
  return `JP ${s}`;
}

function formatJpWords(start, end) {
  const s = Number(start) || 0;
  const e = Number(end) || 0;
  if (s <= 0) return '-';
  if (e > s) return `Jam ke-${s} s/d Jam ke-${e}`;
  return `Jam ke-${s}`;
}

const MAX_TEACHING_PHOTOS = 3;

function parseTeachingPhotos(raw, fallbackTakenAt = null) {
  if (!raw || typeof raw !== 'string') return [];
  const trimmed = raw.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed
          .map((item, idx) => {
            if (typeof item === 'string') {
              return item.trim()
                ? { id: `saved-${idx}-${item.length}`, data: item.trim(), taken_at: fallbackTakenAt || '' }
                : null;
            }
            if (item && typeof item === 'object' && typeof item.data === 'string' && item.data.trim()) {
              return {
                id: `saved-${idx}-${item.data.length}`,
                data: item.data.trim(),
                taken_at: item.taken_at || fallbackTakenAt || '',
              };
            }
            return null;
          })
          .filter(Boolean)
          .slice(0, MAX_TEACHING_PHOTOS);
      }
    } catch {
      return [];
    }
    return [];
  }
  if (trimmed.startsWith('data:image/')) {
    return [{ id: `saved-0-${trimmed.length}`, data: trimmed, taken_at: fallbackTakenAt || '' }];
  }
  return [];
}

function serializeTeachingPhotos(photos) {
  if (!Array.isArray(photos) || photos.length === 0) return '';
  return JSON.stringify(
    photos.slice(0, MAX_TEACHING_PHOTOS).map((p) => ({
      data: p.data,
      taken_at: p.taken_at || '',
    }))
  );
}

function compressImageElementToJpegDataUrl(imgOrVideo, maxWidth = 800, quality = 0.70) {
  const srcW = imgOrVideo.videoWidth || imgOrVideo.naturalWidth || imgOrVideo.width || 640;
  const srcH = imgOrVideo.videoHeight || imgOrVideo.naturalHeight || imgOrVideo.height || 480;
  const scale = srcW > maxWidth ? maxWidth / srcW : 1;
  const targetW = Math.max(1, Math.round(srcW * scale));
  const targetH = Math.max(1, Math.round(srcH * scale));
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(imgOrVideo, 0, 0, targetW, targetH);
  return canvas.toDataURL('image/jpeg', quality);
}

function compressFileToJpegDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        try {
          resolve(compressImageElementToJpegDataUrl(img, 800, 0.70));
        } catch (err) {
          reject(err);
        }
      };
      img.onerror = () => reject(new Error('File gambar tidak dapat dibaca.'));
      img.src = reader.result;
    };
    reader.onerror = () => reject(new Error('Gagal membaca file foto.'));
    reader.readAsDataURL(file);
  });
}

function isoDateToDayOfWeek(dateStr) {
  if (!dateStr) return 1;
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return 1;
  const wd = d.getDay();
  return wd === 0 ? 7 : wd;
}

const CARD_CLS =
  'bg-[#FFFFFF] border border-[#E3E1F0] rounded-[12px] shadow-[0_1px_3px_rgba(30,27,58,0.06)] p-5 min-w-0';

function getStatusStyle(code) {
  const up = String(code || '').toUpperCase();
  if (up === 'HADIR') {
    return {
      tone: 'success',
      pill: 'bg-[#E4F4EC] text-[#12714A] border-[#A8D9BD]',
      select: 'bg-[#E4F4EC] text-[#12714A] border-[#A8D9BD]',
    };
  }
  if (up === 'TERLAMBAT') {
    return {
      tone: 'warning',
      pill: 'bg-[#FFF1DB] text-[#8F5300] border-[#F0D78D]',
      select: 'bg-[#FFF1DB] text-[#8F5300] border-[#F0D78D]',
    };
  }
  if (up === 'ALPHA' || up === 'BOLOS') {
    return {
      tone: 'danger',
      pill: 'bg-[#FCE8E9] text-[#C4161C] border-[#E5AAB6]',
      select: 'bg-[#FCE8E9] text-[#C4161C] border-[#E5AAB6]',
    };
  }
  return {
    tone: 'info',
    pill: 'bg-[#E4EFFA] text-[#2F5D8C] border-[#B8D2E8]',
    select: 'bg-[#E4EFFA] text-[#2F5D8C] border-[#B8D2E8]',
  };
}

function CardHeader({ icon, title, subtitle, badges, action }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#E3E1F0]">
      <div className="flex items-center gap-2 min-w-0 flex-1">
        {icon && (
          <span
            className="w-8 h-8 rounded-lg bg-[#EDEAF9] text-[#5B4BA8] inline-flex items-center justify-center shrink-0"
            aria-hidden="true"
          >
            {icon}
          </span>
        )}
        <div className="min-w-0">
          <h2 className="text-base font-bold text-[#1E1B3A] m-0 leading-snug truncate" title={title}>
            {title}
          </h2>
          {subtitle && (
            <p className="text-xs text-[#5F5B78] m-0 truncate" title={subtitle}>
              {subtitle}
            </p>
          )}
        </div>
      </div>
      {(badges || action) && (
        <div className="flex flex-wrap items-center gap-2 shrink-0 w-full md:w-auto justify-start md:justify-end">
          {badges}
          {action}
        </div>
      )}
    </div>
  );
}

function PresensiJurnalContent() {
  const [currentUser, setCurrentUser] = useState(null);
  const initialPeriod = tokenStorage.getActivePeriod();
  const [academicYear, setAcademicYear] = useState(initialPeriod.academicYear);
  const [semester, setSemester] = useState(initialPeriod.semester);

  const [activeTab, setActiveTab] = useState('jurnal'); // 'jurnal' | 'walas'
  const [sessionDate, setSessionDate] = useState(todayIso);
  const [piketMode, setPiketMode] = useState(false);

  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);

  const [dutyStatus, setDutyStatus] = useState(null);
  const [schedules, setSchedules] = useState([]);
  const [journals, setJournals] = useState([]);
  const [loadingList, setLoadingList] = useState(false);

  const [activeDetail, setActiveDetail] = useState(null);
  const [topicSummary, setTopicSummary] = useState('');
  const [cpTpRef, setCpTpRef] = useState('');
  const [cpTpOptions, setCpTpOptions] = useState([]);
  const [selectedDocId, setSelectedDocId] = useState('');
  const [selectedTps, setSelectedTps] = useState([]);
  const [suggestedData, setSuggestedData] = useState(null);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [selectedMeetingId, setSelectedMeetingId] = useState('');
  const [selectedMeetingNumber, setSelectedMeetingNumber] = useState(0);
  const [deliveryStatus, setDeliveryStatus] = useState('');
  const [attendanceRows, setAttendanceRows] = useState([]);
  const [qrInput, setQrInput] = useState('');
  const [isQrScannerOpen, setIsQrScannerOpen] = useState(false);
  const [qrScanFeedback, setQrScanFeedback] = useState('idle');
  const [qrScanStatusMsg, setQrScanStatusMsg] = useState('');
  const [qrScanRecentLogs, setQrScanRecentLogs] = useState([]);
  const [isScanningQrToken, setIsScanningQrToken] = useState(false);
  const qrFeedbackTimerRef = useRef(null);
  const [isSavingJournal, setIsSavingJournal] = useState(false);
  const [isOpeningJournal, setIsOpeningJournal] = useState(false);

  // UI-only states
  const [showModulDetail, setShowModulDetail] = useState(false);
  const dateInputRef = useRef(null);

  // Modal / Form Buka Pertemuan Manual atau Guru Pengganti
  const [isOpenFormVisible, setIsOpenFormVisible] = useState(false);
  const [manualClass, setManualClass] = useState('');
  const [manualSubject, setManualSubject] = useState('');
  const [manualStartPeriod, setManualStartPeriod] = useState(1);
  const [manualEndPeriod, setManualEndPeriod] = useState(1);
  const [manualSubstitute, setManualSubstitute] = useState(false);
  const [manualSubReason, setManualSubReason] = useState('');

  // Rentang JP & Foto Bukti Mengajar (saat KBM)
  const [sessionStartPeriod, setSessionStartPeriod] = useState(1);
  const [sessionEndPeriod, setSessionEndPeriod] = useState(1);
  const [teachingPhotos, setTeachingPhotos] = useState([]);
  const [clearTeachingPhoto, setClearTeachingPhoto] = useState(false);
  const [isCameraModalOpen, setIsCameraModalOpen] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [cameraFacingMode, setCameraFacingMode] = useState('environment');
  const [lightboxPhotoIndex, setLightboxPhotoIndex] = useState(null);
  const [photoLimitAlert, setPhotoLimitAlert] = useState('');
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const fileInputRef = useRef(null);
  const cameraCaptureInputRef = useRef(null);

  // Tab Walas Recap
  const [walasClass, setWalasClass] = useState('');
  const [walasRecap, setWalasRecap] = useState([]);
  const [loadingWalas, setLoadingWalas] = useState(false);
  const [syncingWalas, setSyncingWalas] = useState(false);

  const [banner, setBanner] = useState(null);

  // Tab Jurnal Nilai Harian & Praktik (Komponen Custom Guru)
  const [dgClass, setDgClass] = useState('');
  const [dgSubjectCode, setDgSubjectCode] = useState('');
  const [dgColumns, setDgColumns] = useState([]);
  const [dgRows, setDgRows] = useState([]);
  const [dgAllStudents, setDgAllStudents] = useState([]);
  const [dgDraftScores, setDgDraftScores] = useState({});
  const [dgDirtyKeys, setDgDirtyKeys] = useState({});
  const dgDraftScoresRef = useRef({});
  const dgDirtyKeysRef = useRef({});
  const dgLoadedScopeRef = useRef('');
  const [dgLoading, setDgLoading] = useState(false);
  const [dgSavingScores, setDgSavingScores] = useState(false);
  const [dgSyncingRapor, setDgSyncingRapor] = useState(false);
  const [dgDownloadingPdf, setDgDownloadingPdf] = useState(false);
  const [isDgColModalOpen, setIsDgColModalOpen] = useState(false);
  const [editingDgCol, setEditingDgCol] = useState(null);
  const [dgColForm, setDgColForm] = useState({
    title: 'Tugas 1',
    category: 'TUGAS',
    assessment_date: todayIso(),
    max_score: 100,
    notes: '',
  });
  const [dgColSaving, setDgColSaving] = useState(false);
  const [dgColError, setDgColError] = useState('');
  const [deleteDgColTarget, setDeleteDgColTarget] = useState(null);
  const [deletingDgCol, setDeletingDgCol] = useState(false);

  const normClassKey = (val) =>
    String(val || '')
      .toLowerCase()
      .trim()
      .replace(/^kelas\s+/i, '')
      .replace(/^rombel\s+/i, '')
      .replace(/[^a-z0-9]/g, '');

  const loadDailyGrades = useCallback(
    async (clsOverride, subjOverride, { preserveDirty = false, removedColumnId = '' } = {}) => {
      const targetClass = clsOverride ?? dgClass;
      const targetSubj = subjOverride ?? dgSubjectCode;
      if (!targetClass || !targetSubj) {
        setDgColumns([]);
        setDgRows([]);
        dgDraftScoresRef.current = {};
        dgDirtyKeysRef.current = {};
        dgLoadedScopeRef.current = '';
        setDgDraftScores({});
        setDgDirtyKeys({});
        return;
      }
      const scopeKey = `${academicYear}|${semester}|${targetClass}|${targetSubj}`;
      setDgLoading(true);
      try {
        const subjObj = subjects.find((s) => s.code === targetSubj);
        const [gridRes, stuList] = await Promise.all([
          kesiswaanApi.getDailyGradeGrid({
            academicYear,
            semester,
            className: targetClass,
            subjectCode: targetSubj,
            subjectName: subjObj?.name || targetSubj,
          }),
          dgAllStudents.length > 0
            ? Promise.resolve(dgAllStudents)
            : kesiswaanApi.listSchoolPeople('SISWA').catch(() => []),
        ]);
        if (dgAllStudents.length === 0 && Array.isArray(stuList) && stuList.length > 0) {
          setDgAllStudents(stuList);
        }
        const cols = gridRes?.success && Array.isArray(gridRes.data?.columns) ? gridRes.data.columns : [];
        const savedRows = gridRes?.success && Array.isArray(gridRes.data?.rows) ? gridRes.data.rows : [];
        setDgColumns(cols);

        const targetNorm = normClassKey(targetClass);
        const roster = (Array.isArray(stuList) ? stuList : []).filter(
          (s) => normClassKey(s?.class_name) === targetNorm
        );

        const map = new Map();
        const nisnToKey = new Map();
        roster.forEach((s) => {
          const sid = String(s.id || '').trim();
          const nisn = String(s.nisn || '').trim();
          const key = sid || `nisn:${nisn}`;
          if (!key || key === 'nisn:') return;
          if (nisn) nisnToKey.set(nisn, key);
          map.set(key, {
            student_sso_id: sid,
            student_nisn: nisn,
            student_name: String(s.full_name || s.name || '-').trim(),
            class_name: String(s.class_name || targetClass).trim(),
            scores: {},
          });
        });
        savedRows.forEach((r) => {
          const sid = String(r.student_sso_id || '').trim();
          const nisn = String(r.student_nisn || '').trim();
          let key = sid || `nisn:${nisn}`;
          if (!key || key === 'nisn:') return;
          if (!map.has(key) && nisn && nisnToKey.has(nisn)) {
            key = nisnToKey.get(nisn);
          }
          const prev = map.get(key) || {
            student_sso_id: sid,
            student_nisn: nisn,
            student_name: String(r.student_name || '-').trim(),
            class_name: String(r.class_name || targetClass).trim(),
            scores: {},
          };
          prev.scores = { ...(prev.scores || {}), ...(r.scores || {}) };
          map.set(key, prev);
        });

        const merged = Array.from(map.values()).sort((a, b) =>
          a.student_name.localeCompare(b.student_name, 'id')
        );
        setDgRows(merged);

        const drafts = {};
        const validColIds = new Set(cols.map((c) => c.id));
        merged.forEach((r) => {
          const skey = r.student_sso_id || `nisn:${r.student_nisn}`;
          cols.forEach((c) => {
            const val = r.scores?.[c.id];
            drafts[`${skey}|${c.id}`] = val === null || val === undefined ? '' : String(val);
          });
        });

        const shouldPreserve = preserveDirty && dgLoadedScopeRef.current === scopeKey;
        if (shouldPreserve) {
          const nextDirty = {};
          Object.keys(dgDirtyKeysRef.current).forEach((dirtyKey) => {
            const sepIdx = dirtyKey.lastIndexOf('|');
            if (sepIdx === -1) return;
            const colId = dirtyKey.slice(sepIdx + 1);
            if (removedColumnId && colId === removedColumnId) return;
            if (!validColIds.has(colId)) return;
            drafts[dirtyKey] = dgDraftScoresRef.current[dirtyKey] ?? '';
            nextDirty[dirtyKey] = true;
          });
          dgDraftScoresRef.current = drafts;
          dgDirtyKeysRef.current = nextDirty;
          setDgDraftScores(drafts);
          setDgDirtyKeys(nextDirty);
        } else {
          dgDraftScoresRef.current = drafts;
          dgDirtyKeysRef.current = {};
          setDgDraftScores(drafts);
          setDgDirtyKeys({});
        }
        dgLoadedScopeRef.current = scopeKey;
      } finally {
        setDgLoading(false);
      }
    },
    [dgClass, dgSubjectCode, academicYear, semester, subjects, dgAllStudents]
  );

  useEffect(() => {
    if (activeTab !== 'nilai') return;
    let nextCls = dgClass;
    let nextSubj = dgSubjectCode;
    if (!nextCls) {
      nextCls = activeDetail?.journal?.class_name || classes[0] || '';
      if (nextCls) setDgClass(nextCls);
    }
    if (!nextSubj) {
      nextSubj = activeDetail?.journal?.subject_code || subjects[0]?.code || '';
      if (nextSubj) setDgSubjectCode(nextSubj);
    }
    if (nextCls && nextSubj) {
      const nextScope = `${academicYear}|${semester}|${nextCls}|${nextSubj}`;
      loadDailyGrades(nextCls, nextSubj, {
        preserveDirty: dgLoadedScopeRef.current === nextScope,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, dgClass, dgSubjectCode, classes.length, subjects.length]);

  const handleDgScoreChange = (skey, colId, val) => {
    const key = `${skey}|${colId}`;
    dgDraftScoresRef.current = { ...dgDraftScoresRef.current, [key]: val };
    dgDirtyKeysRef.current = { ...dgDirtyKeysRef.current, [key]: true };
    setDgDraftScores(dgDraftScoresRef.current);
    setDgDirtyKeys(dgDirtyKeysRef.current);
  };

  const handleSaveDgScores = async () => {
    const dirtyList = Object.keys(dgDirtyKeys);
    if (dirtyList.length === 0 || !dgClass || !dgSubjectCode) return;
    const subjObj = subjects.find((s) => s.code === dgSubjectCode);
    const items = [];
    for (const key of dirtyList) {
      const [skey, colId] = key.split('|');
      const row = dgRows.find((r) => (r.student_sso_id || `nisn:${r.student_nisn}`) === skey);
      if (!row) continue;
      const raw = String(dgDraftScores[key] ?? '').trim();
      let score = null;
      if (raw !== '') {
        const num = Number(raw);
        if (Number.isNaN(num)) continue;
        score = num;
      }
      items.push({
        column_id: colId,
        student_sso_id: row.student_sso_id,
        student_nisn: row.student_nisn,
        student_name: row.student_name,
        score,
      });
    }
    setDgSavingScores(true);
    try {
      const res = await kesiswaanApi.saveDailyGradeScoresBulk({
        academic_year: academicYear,
        semester,
        class_name: dgClass,
        subject_code: dgSubjectCode,
        subject_name: subjObj?.name || dgSubjectCode,
        items,
      });
      if (res?.success) {
        if (res.data?.rapor_sync_error) {
          setBanner({
            type: 'warning',
            message: `Nilai harian berhasil disimpan di Kesiswaan & Portal Siswa, namun sinkronisasi ke e-Rapor gagal: ${res.data.rapor_sync_error}. Gunakan tombol "Sinkron e-Rapor" untuk mencoba ulang.`,
          });
        } else {
          setBanner({
            type: 'success',
            message: 'Nilai berhasil disimpan dan otomatis masuk ke e-Rapor & Portal Siswa.',
          });
        }
        await loadDailyGrades(dgClass, dgSubjectCode);
      } else {
        setBanner({
          type: 'error',
          message: res?.error?.message || 'Gagal menyimpan nilai harian.',
        });
      }
    } finally {
      setDgSavingScores(false);
    }
  };

  const openAddDgColModal = () => {
    setEditingDgCol(null);
    setDgColError('');
    setDgColForm({
      title: `Tugas ${dgColumns.length + 1}`,
      category: 'TUGAS',
      assessment_date: todayIso(),
      max_score: 100,
      notes: '',
    });
    setIsDgColModalOpen(true);
  };

  const openEditDgColModal = (col) => {
    setEditingDgCol(col);
    setDgColError('');
    setDgColForm({
      title: col.title || '',
      category: col.category || 'TUGAS',
      assessment_date: col.assessment_date || todayIso(),
      max_score: col.max_score || 100,
      notes: col.notes || '',
    });
    setIsDgColModalOpen(true);
  };

  const handleSaveDgCol = async (e) => {
    e.preventDefault();
    setDgColError('');
    if (!dgColForm.title.trim()) {
      setDgColError('Nama kolom penilaian wajib diisi (misal: Tugas 1, Praktik).');
      return;
    }
    if (!dgClass || !dgSubjectCode) {
      setDgColError('Pilih kelas dan mata pelajaran terlebih dahulu.');
      return;
    }
    const subjObj = subjects.find((s) => s.code === dgSubjectCode);
    setDgColSaving(true);
    try {
      const payload = {
        academic_year: academicYear,
        semester,
        class_name: dgClass,
        subject_code: dgSubjectCode,
        subject_name: subjObj?.name || dgSubjectCode,
        title: dgColForm.title.trim(),
        category: dgColForm.category,
        assessment_date: dgColForm.assessment_date,
        max_score: Number(dgColForm.max_score) || 100,
        notes: dgColForm.notes.trim(),
      };
      const res = editingDgCol
        ? await kesiswaanApi.updateDailyGradeColumn(editingDgCol.id, payload)
        : await kesiswaanApi.createDailyGradeColumn(payload);
      if (res?.success) {
        const pendingCount = Object.keys(dgDirtyKeysRef.current).length;
        setIsDgColModalOpen(false);
        const baseMsg = editingDgCol
          ? 'Kolom penilaian custom berhasil diperbarui.'
          : 'Kolom penilaian custom berhasil ditambahkan.';
        setBanner({
          type: 'success',
          message:
            pendingCount > 0
              ? `${baseMsg} Nilai yang sudah Anda isi tetap dipertahankan — klik Simpan Nilai untuk menyimpan.`
              : baseMsg,
        });
        await loadDailyGrades(dgClass, dgSubjectCode, { preserveDirty: true });
      } else {
        setDgColError(res?.error?.message || 'Gagal menyimpan kolom penilaian.');
      }
    } finally {
      setDgColSaving(false);
    }
  };

  const handleConfirmDeleteDgCol = async () => {
    if (!deleteDgColTarget) return;
    setDeletingDgCol(true);
    try {
      const removedId = deleteDgColTarget.id;
      const res = await kesiswaanApi.deleteDailyGradeColumn(removedId);
      if (res?.success) {
        setDeleteDgColTarget(null);
        setBanner({ type: 'success', message: 'Kolom penilaian beserta nilainya berhasil dihapus.' });
        await loadDailyGrades(dgClass, dgSubjectCode, {
          preserveDirty: true,
          removedColumnId: removedId,
        });
      } else {
        setBanner({ type: 'error', message: res?.error?.message || 'Gagal menghapus kolom penilaian.' });
      }
    } finally {
      setDeletingDgCol(false);
    }
  };

  const handleSyncDgToRapor = async () => {
    if (!dgClass || !dgSubjectCode) return;
    const subjObj = subjects.find((s) => s.code === dgSubjectCode);
    setDgSyncingRapor(true);
    try {
      const res = await kesiswaanApi.syncDailyGradesToRapor({
        academic_year: academicYear,
        semester,
        class_name: dgClass,
        subject_code: dgSubjectCode,
        subject_name: subjObj?.name || dgSubjectCode,
      });
      if (res?.success) {
        const count = res?.data?.synced_count ?? 0;
        setBanner({
          type: 'success',
          message: `${count} nilai harian & praktik berhasil disinkronkan ke e-Rapor.`,
        });
      } else {
        setBanner({
          type: 'error',
          message: res?.error?.message || 'Gagal menyinkronkan nilai ke e-Rapor.',
        });
      }
    } finally {
      setDgSyncingRapor(false);
    }
  };

  const handleDownloadDgPdf = async () => {
    if (!dgClass || !dgSubjectCode) return;
    const subjObj = subjects.find((s) => s.code === dgSubjectCode);
    setDgDownloadingPdf(true);
    try {
      const res = await kesiswaanApi.downloadDailyGradeJournalPDF({
        academicYear,
        semester,
        className: dgClass,
        subjectCode: dgSubjectCode,
        subjectName: subjObj?.name || dgSubjectCode,
      });
      if (!res?.success) {
        setBanner({ type: 'error', message: res?.error?.message || 'Gagal mengunduh PDF Jurnal Nilai Harian.' });
      }
    } finally {
      setDgDownloadingPdf(false);
    }
  };

  // Quick Jurnal Sikap modal state (terhubung dengan sesi pembelajaran aktif)
  const [sikapTarget, setSikapTarget] = useState(null);
  const [sessionSikapEntries, setSessionSikapEntries] = useState([]);
  const [loadingSessionSikap, setLoadingSessionSikap] = useState(false);
  const [editingSikapId, setEditingSikapId] = useState(null);
  const [deletingSikapId, setDeletingSikapId] = useState(null);
  const [sikapForm, setSikapForm] = useState({
    aspect: 'SOSIAL',
    attitude_trait: 'Disiplin',
    predicate: 'SANGAT_BAIK',
    behavior_note: '',
    follow_up: '',
  });
  const [savingSikap, setSavingSikap] = useState(false);
  const [sikapError, setSikapError] = useState('');
  const [sikapSuccessMsg, setSikapSuccessMsg] = useState('');

  const loadSessionSikap = useCallback(async (journalObj) => {
    if (!journalObj?.class_name || !journalObj?.session_date) {
      setSessionSikapEntries([]);
      return;
    }
    const dateStr = String(journalObj.session_date).slice(0, 10);
    setLoadingSessionSikap(true);
    try {
      const res = await kesiswaanApi.listAttitudeJournals({
        className: journalObj.class_name,
        dateFrom: dateStr,
        dateTo: dateStr,
      });
      const entries = Array.isArray(res?.data?.entries) ? res.data.entries : [];
      setSessionSikapEntries(entries);
    } catch {
      setSessionSikapEntries([]);
    } finally {
      setLoadingSessionSikap(false);
    }
  }, []);

  useEffect(() => {
    const j = activeDetail?.journal;
    if (!j?.id || !j?.class_name || !j?.session_date) {
      setSessionSikapEntries([]);
      return;
    }
    loadSessionSikap(j);
  }, [
    activeDetail?.journal?.id,
    activeDetail?.journal?.class_name,
    activeDetail?.journal?.session_date,
    loadSessionSikap,
  ]);

  const getStudentSikapEntries = useCallback(
    (row) => {
      if (!row || sessionSikapEntries.length === 0) return [];
      const rowSsoId = row.student_sso_id ? String(row.student_sso_id) : '';
      const rowNisn = row.student_nisn ? String(row.student_nisn) : '';
      const rowName = row.student_name ? String(row.student_name).trim().toLowerCase() : '';
      const activeJournalId = activeDetail?.journal?.id || '';

      return sessionSikapEntries
        .filter((entry) => {
          if (rowSsoId && entry.student_sso_id && String(entry.student_sso_id) === rowSsoId) {
            return true;
          }
          if (rowNisn && entry.student_nisn && String(entry.student_nisn) === rowNisn) {
            return true;
          }
          if (rowName && entry.student_name && String(entry.student_name).trim().toLowerCase() === rowName) {
            return true;
          }
          return false;
        })
        .sort((a, b) => {
          const aMatch = activeJournalId && a.lesson_journal_id === activeJournalId ? 1 : 0;
          const bMatch = activeJournalId && b.lesson_journal_id === activeJournalId ? 1 : 0;
          if (aMatch !== bMatch) return bMatch - aMatch;
          const aTime = new Date(a.updated_at || a.created_at || 0).getTime();
          const bTime = new Date(b.updated_at || b.created_at || 0).getTime();
          return bTime - aTime;
        });
    },
    [sessionSikapEntries, activeDetail?.journal?.id]
  );

  const resetSikapForm = () => {
    setEditingSikapId(null);
    setSikapError('');
    setSikapForm({
      aspect: 'SOSIAL',
      attitude_trait: 'Disiplin',
      predicate: 'SANGAT_BAIK',
      behavior_note: '',
      follow_up: '',
    });
  };

  // Unified Export PDF Jurnal modal (3-in-1 Terpadu / Pembelajaran / Sikap)
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [exportType, setExportType] = useState('COMBINED');
  const [exportClass, setExportClass] = useState('');
  const [exportSubjectCode, setExportSubjectCode] = useState('');
  const [exportDateFrom, setExportDateFrom] = useState('');
  const [exportDateTo, setExportDateTo] = useState('');
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const openExportModal = () => {
    const j = activeDetail?.journal;
    setExportType('COMBINED');
    setExportClass(j?.class_name || '');
    setExportSubjectCode(j?.subject_code || '');
    setExportDateFrom('');
    setExportDateTo('');
    setIsExportModalOpen(true);
  };

  const handleDownloadJournalPdf = async (e) => {
    e.preventDefault();
    setIsExportingPdf(true);
    try {
      const subjObj = subjects.find((s) => s.code === exportSubjectCode);
      const payload = {
        academicYear,
        semester,
        className: exportClass,
        subjectCode: exportSubjectCode,
        subjectName: subjObj?.name || '',
        dateFrom: exportDateFrom,
        dateTo: exportDateTo,
      };
      let res;
      if (exportType === 'PEMBELAJARAN') {
        res = await lessonPresensiApi.downloadLessonJournalPDF(payload);
      } else if (exportType === 'SIKAP') {
        res = await kesiswaanApi.downloadAttitudeJournalPDF(payload);
      } else if (exportType === 'NILAI') {
        res = await kesiswaanApi.downloadDailyGradeJournalPDF(payload);
      } else {
        res = await lessonPresensiApi.downloadCombinedJournalPDF(payload);
      }
      if (res?.success) {
        setBanner({
          type: 'success',
          message: `Dokumen PDF (${res.filename || 'Jurnal'}) berhasil diunduh.`,
        });
        setIsExportModalOpen(false);
      } else {
        setBanner({
          type: 'error',
          message: res?.error?.message || 'Gagal mengunduh dokumen PDF jurnal.',
        });
      }
    } finally {
      setIsExportingPdf(false);
    }
  };

  const openQuickSikapModal = (row) => {
    resetSikapForm();
    setSikapSuccessMsg('');
    setSikapTarget(row);
    if (activeDetail?.journal) {
      loadSessionSikap(activeDetail.journal);
    }
  };

  const closeQuickSikapModal = () => {
    if (savingSikap || Boolean(deletingSikapId)) return;
    setEditingSikapId(null);
    setSikapError('');
    setSikapSuccessMsg('');
    setSikapTarget(null);
  };

  const handleEditSikapEntry = (entry) => {
    setEditingSikapId(entry.id);
    setSikapError('');
    setSikapSuccessMsg('');
    setSikapForm({
      aspect: entry.aspect || 'SOSIAL',
      attitude_trait: entry.attitude_trait || 'Disiplin',
      predicate: entry.predicate || 'SANGAT_BAIK',
      behavior_note: entry.behavior_note || '',
      follow_up: entry.follow_up || '',
    });
  };

  const handleDeleteSikapEntry = async (entry) => {
    if (!entry?.id) return;
    if (typeof window !== 'undefined' && !window.confirm('Hapus catatan sikap ini?')) {
      return;
    }
    setSikapError('');
    setSikapSuccessMsg('');
    setDeletingSikapId(entry.id);
    try {
      const res = await kesiswaanApi.deleteAttitudeJournal(entry.id);
      if (res?.success) {
        if (editingSikapId === entry.id) {
          resetSikapForm();
        }
        setSikapSuccessMsg('Catatan sikap berhasil dihapus.');
        setBanner({
          type: 'success',
          message: 'Catatan sikap berhasil dihapus.',
        });
        await loadSessionSikap(activeDetail?.journal);
      } else {
        setSikapError(res?.error?.message || 'Gagal menghapus catatan sikap.');
      }
    } catch (err) {
      setSikapError(err?.message || 'Terjadi kesalahan saat menghapus catatan sikap.');
    } finally {
      setDeletingSikapId(null);
    }
  };

  const handleSaveQuickSikap = async (e) => {
    e.preventDefault();
    if (!sikapTarget || !activeDetail?.journal) return;
    setSikapError('');
    setSikapSuccessMsg('');
    if (!sikapForm.attitude_trait.trim()) {
      setSikapError('Butir sikap wajib diisi.');
      return;
    }
    if (!sikapForm.behavior_note.trim()) {
      setSikapError('Catatan perilaku wajib diisi.');
      return;
    }
    setSavingSikap(true);
    try {
      const j = activeDetail.journal;
      const lessonTimeStr =
        formatJpRange(sessionStartPeriod, sessionEndPeriod) !== '-'
          ? formatJpRange(sessionStartPeriod, sessionEndPeriod)
          : formatJpRange(j.period_number, j.end_period_number);
      const payload = {
        academic_year: j.academic_year || academicYear,
        semester: j.semester || semester,
        journal_date: String(j.session_date || sessionDate).slice(0, 10),
        lesson_time: lessonTimeStr,
        lesson_journal_id: j.id || '',
        student_sso_id: sikapTarget.student_sso_id || '',
        student_nisn: sikapTarget.student_nisn || '',
        student_name: sikapTarget.student_name || '',
        class_name: j.class_name || '',
        subject_code: j.subject_code || '',
        subject_name: j.subject_name || j.subject_code || 'Umum / Pembiasaan',
        aspect: sikapForm.aspect,
        attitude_trait: sikapForm.attitude_trait.trim(),
        predicate: sikapForm.predicate,
        behavior_note: sikapForm.behavior_note.trim(),
        follow_up: sikapForm.follow_up.trim(),
      };
      const isEditing = Boolean(editingSikapId);
      const res = isEditing
        ? await kesiswaanApi.updateAttitudeJournal(editingSikapId, payload)
        : await kesiswaanApi.createAttitudeJournal(payload);
      if (res?.success) {
        const msg = isEditing
          ? 'Catatan sikap berhasil diperbarui.'
          : `Catatan sikap untuk ${sikapTarget.student_name} berhasil disimpan dan langsung terlihat di Portal Siswa.`;
        resetSikapForm();
        setSikapSuccessMsg(msg);
        setBanner({
          type: 'success',
          message: msg,
        });
        await loadSessionSikap(j);
      } else {
        setSikapError(res?.error?.message || 'Gagal menyimpan catatan sikap.');
      }
    } catch (err) {
      setSikapError(err?.message || 'Terjadi kesalahan saat menyimpan catatan sikap.');
    } finally {
      setSavingSikap(false);
    }
  };

  const roleStr = String(currentUser?.role || currentUser?.roleName || '').toUpperCase();
  const isReadOnlyRole = roleStr.includes('KEPALA');
  const isAdminRole = roleStr.includes('ADMIN') || roleStr === 'SUPER_ADMIN';
  const canModifySikapEntry = (entry) => {
    if (isReadOnlyRole) return false;
    return (
      isAdminRole ||
      roleStr.includes('BK') ||
      roleStr.includes('WAKA') ||
      !entry?.recorded_by_sso_id ||
      String(entry.recorded_by_sso_id) === String(currentUser?.id || currentUser?.sub || '')
    );
  };
  const dayOfWeek = useMemo(() => isoDateToDayOfWeek(sessionDate), [sessionDate]);

  useEffect(() => {
    const user = tokenStorage.getUser();
    setCurrentUser(user);
    const period = tokenStorage.getActivePeriod();
    if (period?.academicYear) setAcademicYear(period.academicYear);
    if (period?.semester) setSemester(period.semester);

    Promise.all([attendanceApi.getClasses(), attendanceApi.getCourses()])
      .then(([clsRes, crsRes]) => {
        if (clsRes?.success && Array.isArray(clsRes.data)) {
          const names = [...new Set(clsRes.data.map((c) => c.class_code || c.name || c.id).filter(Boolean))];
          setClasses(names);
          if (names.length > 0) {
            setManualClass((prev) => prev || names[0]);
            setWalasClass((prev) => prev || user?.className || user?.class_name || names[0]);
          }
        }
        if (crsRes?.success && Array.isArray(crsRes.data)) {
          const list = crsRes.data.map((c) => ({ code: c.code, name: c.name }));
          setSubjects(list);
          if (list.length > 0) {
            setManualSubject((prev) => prev || list[0].code);
          }
        }
      })
      .catch(() => {});
  }, []);

  const loadDailyBoard = useCallback(async () => {
    setLoadingList(true);
    try {
      const user = tokenStorage.getUser();
      const teacherFilter = !piketMode && !isAdminRole && !isReadOnlyRole ? user?.id || '' : '';

      const [dutyRes, schedRes, journalRes] = await Promise.all([
        lessonPresensiApi.getTodayDutyStatus({ sessionDate, academicYear, semester }),
        lessonPresensiApi.getSchedules({
          academicYear,
          semester,
          dayOfWeek: dayOfWeek <= 6 ? dayOfWeek : 0,
          teacherId: teacherFilter,
        }),
        lessonPresensiApi.getJournals({
          sessionDate,
          academicYear,
          semester,
          teacherId: teacherFilter,
        }),
      ]);

      if (dutyRes?.success) {
        setDutyStatus(dutyRes.data);
      }
      if (schedRes?.success && Array.isArray(schedRes.data)) {
        setSchedules(schedRes.data);
      } else {
        setSchedules([]);
      }
      if (journalRes?.success && Array.isArray(journalRes.data)) {
        setJournals(journalRes.data);
      } else {
        setJournals([]);
      }
    } finally {
      setLoadingList(false);
    }
  }, [sessionDate, academicYear, semester, dayOfWeek, piketMode, isAdminRole, isReadOnlyRole]);

  useEffect(() => {
    loadDailyBoard();
  }, [loadDailyBoard]);

  const loadSuggestedMeetingsForJournal = useCallback(
    async (journal, { allowPrefill = false } = {}) => {
      if (!journal) return;
      setLoadingSuggestions(true);
      try {
        const res = await lessonPresensiApi.getSuggestedMeetings({
          className: journal.class_name || '',
          subjectCode: journal.subject_code || '',
          subjectName: journal.subject_name || '',
          academicYear: journal.academic_year || academicYear,
          semester: journal.semester || semester,
        });
        if (res?.success && res.data) {
          setSuggestedData(res.data);
          const rec = res.data.suggested;
          if (allowPrefill && rec) {
            if (!journal.meeting_id) {
              setSelectedMeetingId(rec.meeting_id || '');
              setSelectedMeetingNumber(rec.meeting_number || 0);
            }
            if (!journal.teaching_doc_id && rec.document_id) {
              setSelectedDocId(rec.document_id);
            }
            if (!String(journal.topic_summary || '').trim() && (rec.material || rec.focus)) {
              setTopicSummary(rec.material || rec.focus);
            }
            if (!String(journal.cp_tp_ref || '').trim()) {
              setCpTpRef(
                `[${rec.doc_type}] ${rec.document_title} — Pertemuan ${rec.meeting_number}${rec.objective ? `: ${rec.objective}` : ''}`
              );
            }
          }
        } else {
          setSuggestedData(null);
        }
      } catch {
        setSuggestedData(null);
      } finally {
        setLoadingSuggestions(false);
      }
    },
    [academicYear, semester]
  );

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      try {
        streamRef.current.getTracks().forEach((t) => t.stop());
      } catch {}
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => () => stopCameraStream(), [stopCameraStream]);

  const startCameraModal = useCallback(async (facing = 'environment') => {
    setCameraError('');
    stopCameraStream();
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      cameraCaptureInputRef.current?.click();
      setBanner({
        type: 'warning',
        message: 'Kamera langsung tidak tersedia di browser/iframe ini. Gunakan pemilih kamera atau unggah foto.',
      });
      return;
    }
    setIsCameraModalOpen(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: facing } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
    } catch {
      stopCameraStream();
      setIsCameraModalOpen(false);
      cameraCaptureInputRef.current?.click();
      setBanner({
        type: 'warning',
        message: 'Izin kamera tidak aktif di halaman ini. Silakan ambil foto lewat dialog kamera perangkat atau unggah foto.',
      });
    }
  }, [stopCameraStream]);

  const handleCloseCameraModal = useCallback(() => {
    stopCameraStream();
    setIsCameraModalOpen(false);
    setCameraError('');
  }, [stopCameraStream]);

  const showPhotoLimitWarning = useCallback((customMsg) => {
    const msg =
      customMsg ||
      `Batas maksimal ${MAX_TEACHING_PHOTOS} foto bukti mengajar sudah tercapai. Hapus salah satu foto terlebih dahulu untuk menambah foto baru.`;
    setPhotoLimitAlert(msg);
    setBanner({ type: 'warning', message: msg });
  }, []);

  const handleOpenCameraForPhoto = () => {
    if (teachingPhotos.length >= MAX_TEACHING_PHOTOS) {
      showPhotoLimitWarning(
        `Batas maksimal ${MAX_TEACHING_PHOTOS} foto bukti mengajar sudah tercapai. Hapus salah satu foto terlebih dahulu untuk mengambil foto baru.`
      );
      return;
    }
    setPhotoLimitAlert('');
    startCameraModal(cameraFacingMode);
  };

  const handleTriggerPhotoUpload = () => {
    if (teachingPhotos.length >= MAX_TEACHING_PHOTOS) {
      showPhotoLimitWarning(
        `Batas maksimal ${MAX_TEACHING_PHOTOS} foto bukti mengajar sudah tercapai. Hapus salah satu foto terlebih dahulu untuk mengunggah foto baru.`
      );
      return;
    }
    setPhotoLimitAlert('');
    fileInputRef.current?.click();
  };

  const handleCapturePhoto = () => {
    const video = videoRef.current;
    if (!video) return;
    if (teachingPhotos.length >= MAX_TEACHING_PHOTOS) {
      handleCloseCameraModal();
      showPhotoLimitWarning(
        `Batas maksimal ${MAX_TEACHING_PHOTOS} foto bukti mengajar sudah tercapai. Hapus salah satu foto terlebih dahulu untuk mengambil foto baru.`
      );
      return;
    }
    try {
      const dataUrl = compressImageElementToJpegDataUrl(video, 800, 0.70);
      const nextCount = teachingPhotos.length + 1;
      const newPhoto = {
        id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        data: dataUrl,
        taken_at: new Date().toISOString(),
      };
      setTeachingPhotos((prev) => [...prev, newPhoto].slice(0, MAX_TEACHING_PHOTOS));
      setClearTeachingPhoto(false);
      handleCloseCameraModal();
      if (nextCount >= MAX_TEACHING_PHOTOS) {
        setPhotoLimitAlert(
          `Batas maksimal ${MAX_TEACHING_PHOTOS} foto bukti mengajar untuk sesi ini sudah tercapai.`
        );
        setBanner({
          type: 'warning',
          message: `Foto ke-${MAX_TEACHING_PHOTOS} berhasil diambil (batas maksimal ${MAX_TEACHING_PHOTOS} foto tercapai). Klik "Simpan Presensi & Jurnal" untuk menyimpan.`,
        });
      } else {
        setPhotoLimitAlert('');
        setBanner({
          type: 'success',
          message: `Foto ke-${nextCount} dari ${MAX_TEACHING_PHOTOS} berhasil diambil. Klik "Simpan Presensi & Jurnal" untuk menyimpan.`,
        });
      }
    } catch {
      setCameraError('Gagal mengambil gambar dari kamera. Silakan coba lagi.');
    }
  };

  const handleFlipCamera = () => {
    const next = cameraFacingMode === 'environment' ? 'user' : 'environment';
    setCameraFacingMode(next);
    startCameraModal(next);
  };

  const handlePhotoFileChange = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const remaining = MAX_TEACHING_PHOTOS - teachingPhotos.length;
    if (remaining <= 0) {
      showPhotoLimitWarning(
        `Batas maksimal ${MAX_TEACHING_PHOTOS} foto bukti mengajar sudah tercapai. Hapus salah satu foto terlebih dahulu untuk mengunggah foto baru.`
      );
      return;
    }

    const imageFiles = files.filter((f) => f.type && f.type.startsWith('image/'));
    if (imageFiles.length === 0) {
      setBanner({ type: 'error', message: 'File harus berupa gambar (JPG, PNG, atau WebP).' });
      return;
    }

    const exceeded = imageFiles.length > remaining;
    const toProcess = imageFiles.slice(0, remaining);

    try {
      const addedPhotos = [];
      for (const file of toProcess) {
        const dataUrl = await compressFileToJpegDataUrl(file);
        addedPhotos.push({
          id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          data: dataUrl,
          taken_at: new Date().toISOString(),
        });
      }
      if (addedPhotos.length > 0) {
        const nextTotal = Math.min(MAX_TEACHING_PHOTOS, teachingPhotos.length + addedPhotos.length);
        setTeachingPhotos((prev) => [...prev, ...addedPhotos].slice(0, MAX_TEACHING_PHOTOS));
        setClearTeachingPhoto(false);
        if (exceeded) {
          const msg = `Maksimal ${MAX_TEACHING_PHOTOS} foto bukti mengajar per sesi. Hanya ${addedPhotos.length} foto pertama yang dilampirkan.`;
          setPhotoLimitAlert(msg);
          setBanner({ type: 'warning', message: msg });
        } else if (nextTotal >= MAX_TEACHING_PHOTOS) {
          const msg = `Batas maksimal ${MAX_TEACHING_PHOTOS} foto bukti mengajar untuk sesi ini sudah tercapai.`;
          setPhotoLimitAlert(msg);
          setBanner({
            type: 'warning',
            message: `${addedPhotos.length} foto ditambahkan (${nextTotal}/${MAX_TEACHING_PHOTOS} — batas maksimal tercapai). Klik "Simpan Presensi & Jurnal" untuk menyimpan.`,
          });
        } else {
          setPhotoLimitAlert('');
          setBanner({
            type: 'success',
            message: `${addedPhotos.length} foto bukti mengajar ditambahkan (${nextTotal}/${MAX_TEACHING_PHOTOS}). Klik "Simpan Presensi & Jurnal".`,
          });
        }
      }
    } catch (err) {
      setBanner({ type: 'error', message: err?.message || 'Gagal memproses foto.' });
    }
  };

  const handleRemoveTeachingPhoto = (photoId) => {
    setTeachingPhotos((prev) => {
      const next = prev.filter((p) => p.id !== photoId);
      setClearTeachingPhoto(next.length === 0);
      return next;
    });
    setPhotoLimitAlert('');
    setLightboxPhotoIndex(null);
  };

  const applyJournalDetail = (detail) => {
    if (!detail?.journal) return;
    const j = detail.journal;
    setActiveDetail(detail);
    setShowModulDetail(false);
    setTopicSummary(j.topic_summary || '');
    setCpTpRef(j.cp_tp_ref || '');
    setSelectedDocId(j.teaching_doc_id || '');
    setSelectedMeetingId(j.meeting_id || '');
    setSelectedMeetingNumber(Number(j.meeting_number) || 0);
    setDeliveryStatus(j.delivery_status || '');
    const startP = Number(j.period_number) || 1;
    const endP = Number(j.end_period_number) > startP ? Number(j.end_period_number) : startP;
    setSessionStartPeriod(startP);
    setSessionEndPeriod(endP);
    setTeachingPhotos(parseTeachingPhotos(j.teaching_photo_data, j.teaching_photo_taken_at));
    setClearTeachingPhoto(false);
    setPhotoLimitAlert('');
    setLightboxPhotoIndex(null);
    setSelectedTps([]);
    setAttendanceRows(Array.isArray(detail.attendances) ? detail.attendances : []);
  };

  const handleOpenScheduleJournal = async (sched) => {
    if (isReadOnlyRole) return;
    setIsOpeningJournal(true);
    setBanner(null);
    try {
      const isOtherTeacher =
        sched.teacher_sso_id && currentUser?.id && sched.teacher_sso_id !== currentUser.id;
      const startP = Number(sched.period_number) || 1;
      const endP = Number(sched.end_period_number) > startP ? Number(sched.end_period_number) : startP;
      const res = await lessonPresensiApi.openJournal({
        schedule_id: sched.id,
        academic_year: academicYear,
        semester,
        session_date: sessionDate,
        day_of_week: sched.day_of_week,
        period_number: startP,
        end_period_number: endP,
        start_time: sched.start_time,
        end_time: sched.end_time,
        class_name: sched.class_name,
        subject_code: sched.subject_code,
        subject_name: sched.subject_name,
        skip_module_autofill: true,
        is_substitute: Boolean(isOtherTeacher && (piketMode || dutyStatus?.is_duty_today)),
        substitute_reason:
          isOtherTeacher && dutyStatus?.is_duty_today ? 'Dibuka oleh Guru Piket Harian' : '',
      });
      if (res?.success && res.data) {
        applyJournalDetail(res.data);
        await loadDailyBoard();
        setBanner({
          type: 'success',
          message: `Pertemuan ${sched.subject_name || sched.subject_code} (${formatJpRange(startP, endP)}) — Kelas ${sched.class_name} siap dicatat.`,
        });
      } else {
        setBanner({
          type: 'error',
          message: res?.error?.message || 'Gagal membuka pertemuan kelas.',
        });
      }
    } finally {
      setIsOpeningJournal(false);
    }
  };

  const handleOpenManualJournal = async (e) => {
    e.preventDefault();
    if (isReadOnlyRole || !manualClass || !manualSubject) return;
    setIsOpeningJournal(true);
    setBanner(null);
    try {
      const subjObj = subjects.find((s) => s.code === manualSubject);
      const startP = Math.max(1, Number(manualStartPeriod) || 1);
      const endP = Math.max(startP, Number(manualEndPeriod) || startP);
      const res = await lessonPresensiApi.openJournal({
        academic_year: academicYear,
        semester,
        session_date: sessionDate,
        day_of_week: dayOfWeek <= 6 ? dayOfWeek : 1,
        period_number: startP,
        end_period_number: endP,
        class_name: manualClass,
        subject_code: manualSubject,
        subject_name: subjObj?.name || manualSubject,
        skip_module_autofill: true,
        is_substitute: manualSubstitute || piketMode,
        substitute_reason: manualSubReason,
      });
      if (res?.success && res.data) {
        applyJournalDetail(res.data);
        setIsOpenFormVisible(false);
        setManualSubReason('');
        await loadDailyBoard();
        setBanner({
          type: 'success',
          message: `Pertemuan manual Kelas ${manualClass} (${formatJpWords(startP, endP)}) — ${subjObj?.name || manualSubject} berhasil dibuka.`,
        });
      } else {
        setBanner({
          type: 'error',
          message: res?.error?.message || 'Gagal membuka pertemuan manual.',
        });
      }
    } finally {
      setIsOpeningJournal(false);
    }
  };

  const handleSelectJournal = async (journalId) => {
    const res = await lessonPresensiApi.getJournalDetail(journalId);
    if (res?.success && res.data) {
      applyJournalDetail(res.data);
    }
  };

  const handleUpdateStudentStatus = (studentSsoID, field, value) => {
    setAttendanceRows((prev) =>
      prev.map((row) => (row.student_sso_id === studentSsoID ? { ...row, [field]: value } : row))
    );
  };

  const handleMarkAllHadir = () => {
    setAttendanceRows((prev) => prev.map((row) => ({ ...row, status: 'HADIR' })));
  };

  const handleSaveAttendances = async () => {
    if (!activeDetail?.journal?.id || isReadOnlyRole) return;
    setIsSavingJournal(true);
    setBanner(null);
    try {
      const startP = Math.max(1, Number(sessionStartPeriod) || 1);
      const effectiveEndP = isSingleScheduledJp ? startP : Math.max(startP, Number(sessionEndPeriod) || startP);
      const startSlot =
        activeScheduleSlots.find((s) => Number(s.period_number) === startP) || periodTimeMap[startP] || null;
      const endSlot =
        activeScheduleSlots.find((s) => Number(s.period_number) === effectiveEndP) ||
        periodTimeMap[effectiveEndP] ||
        startSlot;
      const res = await lessonPresensiApi.saveJournalAttendances(activeDetail.journal.id, {
        topic_summary: topicSummary,
        cp_tp_ref: cpTpRef,
        delivery_status: deliveryStatus || '',
        period_number: startP,
        end_period_number: effectiveEndP,
        start_time: startSlot?.start_time || activeDetail.journal.start_time || '',
        end_time: endSlot?.end_time || activeDetail.journal.end_time || '',
        teaching_photo_data:
          clearTeachingPhoto || teachingPhotos.length === 0
            ? ''
            : serializeTeachingPhotos(teachingPhotos),
        clear_teaching_photo: clearTeachingPhoto || teachingPhotos.length === 0,
        attendances: attendanceRows.map((r) => ({
          student_sso_id: r.student_sso_id,
          student_nisn: r.student_nisn,
          student_name: r.student_name,
          status: r.status,
          reason_note: r.reason_note || '',
        })),
      });
      if (res?.success && res.data) {
        applyJournalDetail(res.data);
        await loadDailyBoard();
        setBanner({
          type: 'success',
          message: 'Jurnal mengajar & status kehadiran siswa berhasil disimpan.',
        });
      } else {
        setBanner({
          type: 'error',
          message: res?.error?.message || 'Gagal menyimpan jurnal presensi.',
        });
      }
    } finally {
      setIsSavingJournal(false);
    }
  };

  const openQrScannerModal = () => {
    if (!activeDetail?.journal?.id || isReadOnlyRole) return;
    setQrScanFeedback('idle');
    setQrScanStatusMsg('');
    setQrScanRecentLogs([]);
    setIsQrScannerOpen(true);
  };

  const closeQrScannerModal = () => {
    if (qrFeedbackTimerRef.current) {
      clearTimeout(qrFeedbackTimerRef.current);
      qrFeedbackTimerRef.current = null;
    }
    setIsQrScannerOpen(false);
    setQrScanFeedback('idle');
    setQrScanStatusMsg('');
  };

  useEffect(() => {
    return () => {
      if (qrFeedbackTimerRef.current) clearTimeout(qrFeedbackTimerRef.current);
    };
  }, []);

  const processStudentScanToken = useCallback(
    async (rawToken, { fromModal = false } = {}) => {
      const cleanToken = String(rawToken || '').trim();
      if (!activeDetail?.journal?.id || !cleanToken || isReadOnlyRole) return;

      setIsScanningQrToken(true);
      try {
        const res = await lessonPresensiApi.scanStudentQR(activeDetail.journal.id, cleanToken);
        if (res?.success && res.data) {
          applyJournalDetail(res.data);
          const attList = Array.isArray(res.data.attendances) ? res.data.attendances : [];
          const lowerNeedle = cleanToken.toLowerCase();
          let matched = attList.find(
            (a) =>
              (a.student_nisn && String(a.student_nisn).toLowerCase() === lowerNeedle) ||
              (a.student_sso_id && String(a.student_sso_id).toLowerCase() === lowerNeedle)
          );
          if (!matched) {
            const qrMarked = attList
              .filter((a) => String(a.reason_note || '').trim().toLowerCase() === 'scan qr kelas')
              .sort(
                (a, b) =>
                  new Date(b.recorded_at || 0).getTime() - new Date(a.recorded_at || 0).getTime()
              );
            if (qrMarked.length > 0) matched = qrMarked[0];
          }

          const message = matched?.student_name
            ? `Berhasil ditandai HADIR: ${matched.student_name}${matched.student_nisn ? ` (${matched.student_nisn})` : ''}`
            : 'Scan QR / NISN siswa berhasil ditandai HADIR.';
          setQrInput('');
          setBanner({ type: 'success', message });

          if (fromModal) {
            attendanceAudio.playSuccessBeep();
            setQrScanFeedback('success');
            setQrScanStatusMsg(message);
            const nowStr = new Date().toLocaleTimeString('id-ID', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            });
            setQrScanRecentLogs((prev) =>
              [
                {
                  key: `${matched?.student_sso_id || cleanToken}-${Date.now()}`,
                  label: matched?.student_name
                    ? `${matched.student_name}${matched.student_nisn ? ` (${matched.student_nisn})` : ''}`
                    : cleanToken,
                  time: nowStr,
                },
                ...prev,
              ].slice(0, 8)
            );
            if (qrFeedbackTimerRef.current) clearTimeout(qrFeedbackTimerRef.current);
            qrFeedbackTimerRef.current = setTimeout(() => {
              setQrScanFeedback('idle');
            }, 1200);
          }
        } else {
          const errMsg =
            res?.error?.message || 'Token Barcode/QR atau NISN siswa tidak ditemukan.';
          setBanner({ type: 'error', message: errMsg });
          if (fromModal) {
            attendanceAudio.playErrorBuzzer();
            setQrScanFeedback('error');
            setQrScanStatusMsg(errMsg);
            if (qrFeedbackTimerRef.current) clearTimeout(qrFeedbackTimerRef.current);
            qrFeedbackTimerRef.current = setTimeout(() => {
              setQrScanFeedback('idle');
            }, 1800);
          }
        }
      } catch (err) {
        const errMsg = err?.message || 'Terjadi kesalahan saat memproses scan barcode.';
        setBanner({ type: 'error', message: errMsg });
        if (fromModal) {
          attendanceAudio.playErrorBuzzer();
          setQrScanFeedback('error');
          setQrScanStatusMsg(errMsg);
          if (qrFeedbackTimerRef.current) clearTimeout(qrFeedbackTimerRef.current);
          qrFeedbackTimerRef.current = setTimeout(() => {
            setQrScanFeedback('idle');
          }, 1800);
        }
      } finally {
        setIsScanningQrToken(false);
      }
    },
    [activeDetail?.journal?.id, applyJournalDetail, isReadOnlyRole]
  );

  const handleModalQrScan = useCallback(
    (token) => {
      processStudentScanToken(token, { fromModal: true });
    },
    [processStudentScanToken]
  );

  const handleScanQR = async (e) => {
    e.preventDefault();
    if (!activeDetail?.journal?.id || isReadOnlyRole) return;
    if (!qrInput.trim()) {
      openQrScannerModal();
      return;
    }
    await processStudentScanToken(qrInput.trim(), { fromModal: false });
  };

  const handleCloseJournal = async () => {
    if (!activeDetail?.journal?.id || isReadOnlyRole) return;
    const res = await lessonPresensiApi.closeJournal(activeDetail.journal.id);
    if (res?.success && res.data) {
      applyJournalDetail(res.data);
      await loadDailyBoard();
      setBanner({ type: 'success', message: 'Pertemuan telah ditandai selesai (CLOSED).' });
    }
  };

  const loadWalasRecap = useCallback(async () => {
    if (!walasClass) return;
    setLoadingWalas(true);
    try {
      const res = await lessonPresensiApi.getWalasRecap({
        className: walasClass,
        academicYear,
        semester,
      });
      if (res?.success && res.data) {
        setWalasRecap(Array.isArray(res.data.suggestions) ? res.data.suggestions : []);
      } else {
        setWalasRecap([]);
      }
    } finally {
      setLoadingWalas(false);
    }
  }, [walasClass, academicYear, semester]);

  useEffect(() => {
    if (activeTab === 'walas') {
      loadWalasRecap();
    }
  }, [activeTab, loadWalasRecap]);

  const handleSyncWalas = async () => {
    if (!walasClass || isReadOnlyRole) return;
    setSyncingWalas(true);
    setBanner(null);
    try {
      const res = await lessonPresensiApi.syncWalasRecap({
        className: walasClass,
        academicYear,
        semester,
      });
      if (res?.success) {
        setBanner({
          type: 'success',
          message: `Usulan S/I/A kelas ${walasClass} berhasil disinkronkan ke Rekap Kehadiran Wali Kelas e-Rapor.`,
        });
      } else {
        setBanner({
          type: 'error',
          message: res?.error?.message || 'Gagal menyinkronkan rekap kehadiran ke buku Wali Kelas.',
        });
      }
    } finally {
      setSyncingWalas(false);
    }
  };

  const scheduleIds = useMemo(() => new Set(schedules.map((s) => s.id)), [schedules]);
  const extraJournals = useMemo(
    () => journals.filter((j) => !j.schedule_id || !scheduleIds.has(j.schedule_id)),
    [journals, scheduleIds]
  );

  // Gabungkan jadwal berurutan (kelas + mapel + guru sama) dan jurnal tanggal ini menjadi satu daftar sesi.
  const combinedSessions = useMemo(() => {
    const sortedScheds = [...schedules].sort((a, b) => {
      const ca = String(a.class_name || '').localeCompare(String(b.class_name || ''));
      if (ca !== 0) return ca;
      const sa = String(a.subject_code || '').localeCompare(String(b.subject_code || ''));
      if (sa !== 0) return sa;
      return (Number(a.period_number) || 0) - (Number(b.period_number) || 0);
    });

    const groupedSchedules = [];
    for (const sched of sortedScheds) {
      const pNum = Number(sched.period_number) || 0;
      const last = groupedSchedules[groupedSchedules.length - 1];
      const canMerge =
        last &&
        String(last.class_name || '').toLowerCase() === String(sched.class_name || '').toLowerCase() &&
        String(last.subject_code || '').toLowerCase() === String(sched.subject_code || '').toLowerCase() &&
        String(last.teacher_sso_id || '') === String(sched.teacher_sso_id || '') &&
        pNum === last.end_period_number + 1;
      if (canMerge) {
        last.end_period_number = pNum;
        if (sched.end_time) last.end_time = sched.end_time;
        last.scheduleIds.push(sched.id);
      } else {
        groupedSchedules.push({
          ...sched,
          period_number: pNum,
          end_period_number: pNum,
          scheduleIds: [sched.id],
        });
      }
    }

    const matchedJournalIds = new Set();
    const fromSchedules = groupedSchedules.map((grp) => {
      const idSet = new Set(grp.scheduleIds);
      const existing =
        journals.find((j) => {
          if (j.schedule_id && idSet.has(j.schedule_id)) return true;
          const jStart = Number(j.period_number) || 0;
          const jEnd = Number(j.end_period_number) > jStart ? Number(j.end_period_number) : jStart;
          const sameClsSub =
            String(j.class_name || '').toLowerCase() === String(grp.class_name || '').toLowerCase() &&
            String(j.subject_code || '').toLowerCase() === String(grp.subject_code || '').toLowerCase();
          return sameClsSub && jStart <= grp.end_period_number && jEnd >= grp.period_number;
        }) || null;
      if (existing) matchedJournalIds.add(existing.id);

      const dispStart = existing ? Number(existing.period_number) || grp.period_number : grp.period_number;
      const dispEnd = existing
        ? Math.max(dispStart, Number(existing.end_period_number) || dispStart)
        : grp.end_period_number;

      return {
        key: `sched-${grp.id}`,
        period_number: dispStart,
        end_period_number: dispEnd,
        timeLabel: grp.start_time && grp.end_time ? `${grp.start_time}–${grp.end_time}` : '',
        class_name: grp.class_name,
        subject_name: grp.subject_name || grp.subject_code,
        teacher_label: grp.teacher_name || grp.teacher_sso_id || '-',
        is_substitute: Boolean(existing?.is_substitute),
        schedule: grp,
        journal: existing,
        status: existing?.status || 'NOT_OPENED',
      };
    });

    const fromExtra = journals
      .filter((j) => !matchedJournalIds.has(j.id))
      .map((j) => {
        const sP = Number(j.period_number) || 0;
        const eP = Number(j.end_period_number) > sP ? Number(j.end_period_number) : sP;
        return {
          key: `jr-${j.id}`,
          period_number: sP,
          end_period_number: eP,
          timeLabel: j.start_time && j.end_time ? `${j.start_time}–${j.end_time}` : 'Manual',
          class_name: j.class_name,
          subject_name: j.subject_name || j.subject_code,
          teacher_label: j.recorded_by_teacher_name || j.recorded_by_teacher_id || '-',
          is_substitute: Boolean(j.is_substitute),
          schedule: null,
          journal: j,
          status: j.status || 'OPEN',
        };
      });

    return [...fromSchedules, ...fromExtra].sort((a, b) => a.period_number - b.period_number);
  }, [schedules, journals]);

  const periodTimeMap = useMemo(() => {
    const map = {};
    for (const sc of schedules) {
      const p = Number(sc?.period_number) || 0;
      if (p > 0 && !map[p] && sc.start_time && sc.end_time) {
        map[p] = { start_time: sc.start_time, end_time: sc.end_time };
      }
    }
    return map;
  }, [schedules]);

  const activeScheduleSlots = useMemo(() => {
    const j = activeDetail?.journal;
    if (!j) return [];
    const jCls = normClassKey(j.class_name);
    const jSub = String(j.subject_code || '').trim().toUpperCase();
    return schedules
      .filter(
        (sc) =>
          normClassKey(sc?.class_name) === jCls &&
          String(sc?.subject_code || '').trim().toUpperCase() === jSub
      )
      .sort((a, b) => (Number(a.period_number) || 0) - (Number(b.period_number) || 0));
  }, [activeDetail, schedules]);

  const isScheduledSession = activeScheduleSlots.length > 0;
  const isSingleScheduledJp = activeScheduleSlots.length === 1;

  useEffect(() => {
    if (isSingleScheduledJp && activeScheduleSlots[0]) {
      const onlyP = Number(activeScheduleSlots[0].period_number) || 1;
      setSessionStartPeriod(onlyP);
      setSessionEndPeriod(onlyP);
    }
  }, [isSingleScheduledJp, activeScheduleSlots]);

  const formatSlotTime = (pNum) => {
    const slot = activeScheduleSlots.find((s) => Number(s.period_number) === Number(pNum)) || periodTimeMap[pNum];
    if (slot?.start_time && slot?.end_time) return `${slot.start_time} – ${slot.end_time}`;
    return '';
  };

  const resolvedClockSummary = useMemo(() => {
    const startP = Number(sessionStartPeriod) || 0;
    const endP = isSingleScheduledJp ? startP : Math.max(startP, Number(sessionEndPeriod) || startP);
    const sSlot = activeScheduleSlots.find((s) => Number(s.period_number) === startP) || periodTimeMap[startP];
    const eSlot = activeScheduleSlots.find((s) => Number(s.period_number) === endP) || periodTimeMap[endP];
    const st = sSlot?.start_time || activeDetail?.journal?.start_time || '';
    const et = eSlot?.end_time || activeDetail?.journal?.end_time || '';
    if (st && et) return `${st}–${et}`;
    return '';
  }, [sessionStartPeriod, sessionEndPeriod, isSingleScheduledJp, activeScheduleSlots, periodTimeMap, activeDetail]);

  const statusSummary = useMemo(() => {
    const counts = {};
    ATTENDANCE_STATUSES.forEach((st) => {
      counts[st.code] = 0;
    });
    attendanceRows.forEach((row) => {
      const code = String(row.status || '').toUpperCase();
      counts[code] = (counts[code] || 0) + 1;
    });
    return counts;
  }, [attendanceRows]);

  const activeMeeting = useMemo(() => {
    if (!suggestedData?.meetings?.length) return null;
    return (
      suggestedData.meetings.find((m) => m.meeting_id === selectedMeetingId) ||
      suggestedData.suggested ||
      suggestedData.meetings[0]
    );
  }, [suggestedData, selectedMeetingId]);

  const activeDoc = useMemo(
    () => cpTpOptions.find((d) => d.id === selectedDocId) || null,
    [cpTpOptions, selectedDocId]
  );

  const labelForDelivery = (st) =>
    st === 'SELESAI' ? 'Selesai' : st === 'SEBAGIAN' ? 'Sebagian' : 'Belum';
  const toneForDelivery = (st) =>
    st === 'SELESAI' ? 'success' : st === 'SEBAGIAN' ? 'warning' : 'danger';

  const canTogglePiket = Boolean(dutyStatus?.is_duty_today || isAdminRole);

  return (
    <div
      className="w-full max-w-[1280px] mx-auto px-4 md:px-6 py-6 space-y-4"
      style={{ fontFamily: 'Poppins, system-ui, -apple-system, sans-serif', color: '#1E1B3A' }}
    >
      <Toast banner={banner} onClose={() => setBanner(null)} />

      {/* 1. HEADER: Judul satu warna, deskripsi 1 baris, tab aktif tegas */}
      <header className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="primary">Presensi Mapel &amp; Jurnal Mengajar</Badge>
            <Badge tone="info">
              {dayNameFromNumber(dayOfWeek)} · T.A {academicYear} ({semester})
            </Badge>
            {dutyStatus?.is_duty_today && (
              <Badge tone="success">Guru Piket Hari Ini</Badge>
            )}
          </div>
          <h1 className="text-2xl font-bold text-[#1E1B3A] m-0 leading-tight">
            Presensi Per Jam Pelajaran &amp; Mode Guru Piket
          </h1>
          <p
            className="text-sm text-[#5F5B78] m-0 truncate"
            title="Catat kehadiran siswa per jam pelajaran, tulis catatan pembelajaran hari ini, dan kelola mode guru piket."
          >
            Catat kehadiran siswa per jam pelajaran, tulis catatan pembelajaran hari ini, dan kelola mode guru piket.
          </p>
        </div>

        <nav
          aria-label="Navigasi Presensi"
          className="inline-flex flex-col sm:flex-row gap-1 p-1 rounded-[12px] bg-[#EDEAF9] border border-[#E3E1F0] shrink-0 w-full lg:w-auto"
        >
          <button
            type="button"
            onClick={() => setActiveTab('jurnal')}
            className={`h-10 px-4 rounded-lg text-sm border-0 cursor-pointer transition-colors whitespace-nowrap ${
              activeTab === 'jurnal'
                ? 'bg-[#5B4BA8] text-white font-semibold shadow-sm'
                : 'bg-transparent text-[#5F5B78] font-medium hover:text-[#1E1B3A]'
            }`}
          >
            Pertemuan &amp; Jurnal JP
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('nilai')}
            className={`h-10 px-4 rounded-lg text-sm border-0 cursor-pointer transition-colors whitespace-nowrap ${
              activeTab === 'nilai'
                ? 'bg-[#5B4BA8] text-white font-semibold shadow-sm'
                : 'bg-transparent text-[#5F5B78] font-medium hover:text-[#1E1B3A]'
            }`}
          >
            Jurnal Nilai (Custom)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('walas')}
            className={`h-10 px-4 rounded-lg text-sm border-0 cursor-pointer transition-colors whitespace-nowrap ${
              activeTab === 'walas'
                ? 'bg-[#5B4BA8] text-white font-semibold shadow-sm'
                : 'bg-transparent text-[#5F5B78] font-medium hover:text-[#1E1B3A]'
            }`}
          >
            Usulan S/I/A Wali Kelas
          </button>
        </nav>
      </header>

      {activeTab === 'jurnal' && (
        <>
          {/* 2. TOOLBAR SATU BARIS */}
          <section className={`${CARD_CLS} py-4`}>
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div className="flex flex-col sm:flex-row sm:items-center gap-4 min-w-0">
                {/* Input tanggal DD/MM/YYYY */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <label
                    htmlFor="jr-date"
                    className="text-xs font-semibold text-[#5F5B78] whitespace-nowrap"
                  >
                    Tanggal Pertemuan
                  </label>
                  <div
                    className="relative inline-flex items-center justify-between gap-2 h-10 min-w-[168px] px-3 rounded-lg bg-white border border-[#C9C5E0] hover:border-[#5B4BA8] text-sm font-medium text-[#1E1B3A] cursor-pointer"
                    onClick={() => {
                      if (dateInputRef.current?.showPicker) {
                        try {
                          dateInputRef.current.showPicker();
                        } catch {
                          dateInputRef.current.focus();
                        }
                      } else {
                        dateInputRef.current?.focus();
                      }
                    }}
                  >
                    <span className="tabular-nums">{formatDateDdMmYyyy(sessionDate)}</span>
                    <CalendarBlank size={18} weight="duotone" className="text-[#5B4BA8] shrink-0" aria-hidden="true" />
                    <input
                      ref={dateInputRef}
                      id="jr-date"
                      type="date"
                      value={sessionDate}
                      onChange={(e) => setSessionDate(e.target.value)}
                      aria-label="Tanggal Pertemuan"
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    />
                  </div>
                </div>

                {/* Toggle Mode Guru Piket */}
                {canTogglePiket && (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={piketMode}
                    onClick={() => setPiketMode((v) => !v)}
                    className={`h-10 px-3 rounded-lg border inline-flex items-center gap-2.5 text-sm font-medium cursor-pointer transition-colors w-full sm:w-auto justify-between sm:justify-start ${
                      piketMode
                        ? 'bg-[#EDEAF9] border-[#5B4BA8] text-[#5B4BA8]'
                        : 'bg-white border-[#E3E1F0] text-[#1E1B3A] hover:border-[#5B4BA8]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 whitespace-nowrap">
                      <ShieldCheck size={18} weight="duotone" className="text-[#5B4BA8] shrink-0" aria-hidden="true" />
                      <span>Mode Guru Piket</span>
                    </span>
                    <span
                      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                        piketMode ? 'bg-[#5B4BA8]' : 'bg-[#C9C5E0]'
                      }`}
                      aria-hidden="true"
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                          piketMode ? 'translate-x-[18px]' : 'translate-x-[3px]'
                        }`}
                      />
                    </span>
                  </button>
                )}
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full md:w-auto shrink-0">
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  className="h-10 w-full sm:w-auto shrink-0"
                  startIcon={<DownloadSimple size={16} weight="bold" />}
                  onClick={openExportModal}
                >
                  Unduh PDF Jurnal
                </Button>
                {!isReadOnlyRole && (
                  <Button
                    variant="primary"
                    size="md"
                    className="h-10 w-full sm:w-auto shrink-0"
                    startIcon={<Plus size={16} weight="bold" />}
                    onClick={() => setIsOpenFormVisible(true)}
                  >
                    Buka Pertemuan Manual
                  </Button>
                )}
              </div>
            </div>
          </section>

          {/* MODAL BUKA PERTEMUAN MANUAL */}
          {isOpenFormVisible && !isReadOnlyRole && (
            <div
              className="modal-overlay"
              onMouseDown={(e) => {
                if (e.target === e.currentTarget) setIsOpenFormVisible(false);
              }}
            >
              <form
                onSubmit={handleOpenManualJournal}
                className="modal modal-lg"
                role="dialog"
                aria-modal="true"
                aria-labelledby="jr-manual-title"
              >
                <div className="modal-head" id="jr-manual-title">
                  <span>Buka Pertemuan Kelas / Pengganti Manual</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setIsOpenFormVisible(false)}
                    className="btn-icon"
                    aria-label="Tutup"
                  >
                    <X size={16} weight="duotone" />
                  </Button>
                </div>
                <div className="modal-body">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="field">
                      <label htmlFor="jr-m-kelas" className="label required text-xs">Kelas</label>
                      <select
                        id="jr-m-kelas"
                        value={manualClass}
                        onChange={(e) => setManualClass(e.target.value)}
                        className="select h-10 text-sm"
                      >
                        {classes.map((c) => (
                          <option key={c} value={c}>Kelas {c}</option>
                        ))}
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor="jr-m-mapel" className="label required text-xs">Mata Pelajaran</label>
                      <select
                        id="jr-m-mapel"
                        value={manualSubject}
                        onChange={(e) => setManualSubject(e.target.value)}
                        className="select h-10 text-sm"
                      >
                        {subjects.map((s) => (
                          <option key={s.code} value={s.code}>{s.name} ({s.code})</option>
                        ))}
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor="jr-m-jp-start" className="label required text-xs">Dari Jam Ke-</label>
                      <select
                        id="jr-m-jp-start"
                        value={manualStartPeriod}
                        onChange={(e) => {
                          const val = Number(e.target.value) || 1;
                          setManualStartPeriod(val);
                          if (Number(manualEndPeriod) < val) setManualEndPeriod(val);
                        }}
                        className="select h-10 text-sm"
                      >
                        {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => {
                          const t = periodTimeMap[n] ? ` (${periodTimeMap[n].start_time} – ${periodTimeMap[n].end_time})` : '';
                          return (
                            <option key={n} value={n}>Jam ke-{n}{t}</option>
                          );
                        })}
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor="jr-m-jp-end" className="label required text-xs">Sampai Jam Ke-</label>
                      <select
                        id="jr-m-jp-end"
                        value={manualEndPeriod}
                        onChange={(e) => setManualEndPeriod(Number(e.target.value) || manualStartPeriod)}
                        className="select h-10 text-sm"
                      >
                        <option value={manualStartPeriod}>
                          Tidak aktif (1 JP saja)
                        </option>
                        {Array.from({ length: 12 }, (_, i) => i + 1)
                          .filter((n) => n > Number(manualStartPeriod))
                          .map((n) => {
                            const t = periodTimeMap[n] ? ` (${periodTimeMap[n].start_time} – ${periodTimeMap[n].end_time})` : '';
                            return (
                              <option key={n} value={n}>Jam ke-{n}{t}</option>
                            );
                          })}
                      </select>
                    </div>
                    <div className="field sm:col-span-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E3E1F0] bg-[#F3F2FC] px-3 py-2 text-xs text-[#5F5B78]">
                        <span>
                          Rentang terpilih:{' '}
                          <strong className="text-[#5B4BA8]">
                            {formatJpWords(manualStartPeriod, manualEndPeriod)} (
                            {Math.max(1, Number(manualEndPeriod) - Number(manualStartPeriod) + 1)} JP)
                          </strong>
                        </span>
                        <label className="check m-0">
                          <input
                            type="checkbox"
                            checked={manualSubstitute || piketMode}
                            onChange={(e) => setManualSubstitute(e.target.checked)}
                          />
                          <span className="text-sm">Sebagai Guru Pengganti / Piket</span>
                        </label>
                      </div>
                    </div>

                    {(manualSubstitute || piketMode) && (
                      <div className="field sm:col-span-2">
                        <label htmlFor="jr-m-alasan" className="label text-xs">Alasan Penggantian / Catatan Piket</label>
                        <input
                          id="jr-m-alasan"
                          type="text"
                          value={manualSubReason}
                          onChange={(e) => setManualSubReason(e.target.value)}
                          placeholder="Contoh: Menggantikan guru mapel berhalangan hadir / tugas luar"
                          className="input h-10 text-sm"
                        />
                      </div>
                    )}
                  </div>
                </div>
                <div className="modal-foot">
                  <Button
                    variant="secondary"
                    className="h-10 w-full sm:w-auto"
                    onClick={() => setIsOpenFormVisible(false)}
                  >
                    Batal
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    className="h-10 w-full sm:w-auto"
                    loading={isOpeningJournal}
                  >
                    {isOpeningJournal ? 'Membuka Pertemuan...' : 'Buka & Mulai Presensi'}
                  </Button>
                </div>
              </form>
            </div>
          )}

          {/* 3. DUA KOLOM: Sidebar Kiri 300px + Konten Kanan 1fr */}
          <div className="grid grid-cols-1 md:grid-cols-[300px_minmax(0,1fr)] gap-4 items-start">
            {/* SIDEBAR KIRI: Gabungan Jadwal & Jurnal */}
            <aside className={`${CARD_CLS} space-y-4`}>
              <CardHeader
                icon={<Clock size={18} weight="duotone" />}
                title="Daftar Sesi"
                subtitle={`${dayNameFromNumber(dayOfWeek)}, ${formatDateDdMmYyyy(sessionDate)}`}
                badges={<Badge tone="primary">{combinedSessions.length}</Badge>}
              />

              {loadingList ? (
                <div className="flex flex-col items-center justify-center gap-2 py-8 text-sm text-[#5F5B78]">
                  <span className="spinner" aria-hidden="true" />
                  <span>Memuat daftar sesi...</span>
                </div>
              ) : combinedSessions.length === 0 ? (
                <div className="rounded-[10px] border border-dashed border-[#C9C5E0] bg-[#F3F2FC] p-4 text-center space-y-3">
                  <p className="text-sm text-[#5F5B78] m-0">
                    Belum ada jadwal atau sesi pada {formatDateDdMmYyyy(sessionDate)}.
                  </p>
                  {!isReadOnlyRole && (
                    <Button
                      variant="primary"
                      size="sm"
                      className="h-10 w-full"
                      startIcon={<Plus size={16} weight="bold" />}
                      onClick={() => setIsOpenFormVisible(true)}
                    >
                      Buka Pertemuan Manual
                    </Button>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  {combinedSessions.map((item) => {
                    const isSelected = Boolean(item.journal && activeDetail?.journal?.id === item.journal.id);
                    const statusLabel =
                      item.status === 'CLOSED'
                        ? 'Selesai'
                        : item.status === 'OPEN'
                        ? 'Aktif'
                        : 'Belum Dibuka';
                    const statusTone =
                      item.status === 'CLOSED'
                        ? 'success'
                        : item.status === 'OPEN'
                        ? 'warning'
                        : 'info';

                    return (
                      <button
                        key={item.key}
                        type="button"
                        disabled={isOpeningJournal || (isReadOnlyRole && !item.journal)}
                        onClick={() =>
                          item.journal
                            ? handleSelectJournal(item.journal.id)
                            : handleOpenScheduleJournal(item.schedule)
                        }
                        className={`w-full text-left rounded-[10px] p-3 border cursor-pointer transition-colors disabled:opacity-60 disabled:cursor-not-allowed space-y-1.5 ${
                          isSelected
                            ? 'bg-[#EDEAF9] border-[#5B4BA8] border-l-4 shadow-sm'
                            : 'bg-white border-[#E3E1F0] hover:border-[#5B4BA8] hover:bg-[#F3F2FC]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5B4BA8] tabular-nums whitespace-nowrap">
                            <span>
                              {formatJpRange(item.period_number, item.end_period_number)}
                              {item.timeLabel ? ` · ${item.timeLabel}` : ''}
                            </span>
                            {item.journal?.teaching_photo_data && (
                              <Camera
                                size={13}
                                weight="fill"
                                className="text-[#12714A]"
                                aria-label="Foto bukti mengajar terlampir"
                                title="Foto bukti mengajar terlampir"
                              />
                            )}
                          </span>
                          <Badge tone={statusTone}>{statusLabel}</Badge>
                        </div>

                        <p
                          className={`text-sm font-semibold m-0 truncate ${
                            isSelected ? 'text-[#5B4BA8]' : 'text-[#1E1B3A]'
                          }`}
                          title={item.subject_name}
                        >
                          {item.subject_name}
                        </p>

                        <div className="flex items-center justify-between gap-2 text-xs text-[#5F5B78]">
                          <span className="font-medium shrink-0">Kelas {item.class_name}</span>
                          <span className="truncate" title={item.teacher_label}>
                            {item.teacher_label}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </aside>

            {/* PANEL PERTEMUAN (KANAN) */}
            <main className="min-w-0 space-y-4">
              {!activeDetail?.journal ? (
                <section className={`${CARD_CLS} text-center py-10 space-y-3`}>
                  <div className="w-12 h-12 rounded-[12px] bg-[#EDEAF9] text-[#5B4BA8] inline-flex items-center justify-center mx-auto">
                    <BookOpenText size={24} weight="duotone" aria-hidden="true" />
                  </div>
                  <h2 className="text-base font-bold text-[#1E1B3A] m-0">
                    Pilih atau Buka Pertemuan Terlebih Dahulu
                  </h2>
                  <p className="text-sm text-[#5F5B78] max-w-md mx-auto m-0">
                    Pilih salah satu sesi di daftar sebelah kiri atau buka pertemuan manual untuk mulai mencatat jurnal mengajar dan presensi siswa.
                  </p>
                  {!isReadOnlyRole && (
                    <div className="pt-2">
                      <Button
                        variant="primary"
                        className="h-10 w-full sm:w-auto"
                        startIcon={<Plus size={16} weight="bold" />}
                        onClick={() => setIsOpenFormVisible(true)}
                      >
                        Buka Pertemuan Manual
                      </Button>
                    </div>
                  )}
                </section>
              ) : (
                <>
                  {/* A. INFO SESI */}
                  <section className={`${CARD_CLS} space-y-4`}>
                    <CardHeader
                      icon={<BookOpenText size={18} weight="duotone" />}
                      title={activeDetail.journal.subject_name || activeDetail.journal.subject_code}
                      subtitle={`${formatJpWords(sessionStartPeriod, sessionEndPeriod)} · Kelas ${activeDetail.journal.class_name}`}
                      badges={
                        <>
                          <Badge tone={activeDetail.journal.status === 'CLOSED' ? 'success' : 'warning'}>
                            {activeDetail.journal.status === 'CLOSED' ? 'Selesai' : 'Aktif'}
                          </Badge>
                          {activeDetail.journal.is_substitute && (
                            <Badge tone="info">Guru Piket</Badge>
                          )}
                        </>
                      }
                      action={
                        !isReadOnlyRole &&
                        activeDetail.journal.status !== 'CLOSED' && (
                          <Button
                            variant="danger"
                            className="h-10 w-full md:w-auto"
                            startIcon={<LockSimple size={16} weight="duotone" />}
                            onClick={handleCloseJournal}
                          >
                            Tutup Pertemuan (Selesai)
                          </Button>
                        )
                      }
                    />

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className="rounded-[12px] bg-[#F3F2FC] border border-[#E3E1F0] px-3.5 py-2.5 min-w-0 flex flex-col justify-center">
                        <span className="block text-xs text-[#5F5B78]">Kelas</span>
                        <span className="block text-sm font-semibold text-[#1E1B3A] truncate">
                          Kelas {activeDetail.journal.class_name}
                        </span>
                      </div>
                      <div className="rounded-[12px] bg-[#F3F2FC] border border-[#E3E1F0] px-3.5 py-2.5 min-w-0 flex flex-col justify-center">
                        <span className="block text-xs text-[#5F5B78]">Jam Pelajaran</span>
                        <span className="block text-sm font-semibold text-[#1E1B3A] tabular-nums truncate">
                          {formatJpRange(sessionStartPeriod, isSingleScheduledJp ? sessionStartPeriod : sessionEndPeriod)}
                          {resolvedClockSummary ? ` · ${resolvedClockSummary}` : ''}
                        </span>
                      </div>
                      <div className="rounded-[12px] bg-[#F3F2FC] border border-[#E3E1F0] px-3.5 py-2.5 min-w-0 flex flex-col justify-center">
                        <span className="block text-xs text-[#5F5B78]">Tanggal</span>
                        <span className="block text-sm font-semibold text-[#1E1B3A] tabular-nums">
                          {formatDateDdMmYyyy(activeDetail.journal.session_date)}
                        </span>
                      </div>
                      <div className="rounded-[12px] bg-[#F3F2FC] border border-[#E3E1F0] px-3.5 py-2.5 min-w-0 flex flex-col justify-center">
                        <span className="block text-xs text-[#5F5B78]">Pencatat</span>
                        <span
                          className="block text-sm font-semibold text-[#1E1B3A] truncate"
                          title={
                            activeDetail.journal.recorded_by_teacher_name ||
                            activeDetail.journal.recorded_by_teacher_id
                          }
                        >
                          {activeDetail.journal.recorded_by_teacher_name ||
                            activeDetail.journal.recorded_by_teacher_id}
                        </span>
                      </div>
                    </div>

                    {/* PENGATURAN JAM PEMBELAJARAN (OTOMATIS DARI JADWAL ADMIN) */}
                    <div className="rounded-[12px] border border-[#E3E1F0] bg-[#FFFFFF] p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold uppercase tracking-wide text-[#5F5B78]">
                          Pengaturan Jam Pembelajaran
                        </span>
                        {activeScheduleSlots.length >= 2 ? (
                          <Badge tone="primary">
                            Otomatis dari Jadwal Admin ({activeScheduleSlots.length} JP)
                          </Badge>
                        ) : isSingleScheduledJp ? (
                          <Badge tone="info">Jadwal Admin 1 JP (Jam ke-2 nonaktif)</Badge>
                        ) : (
                          <Badge tone="warning">Pertemuan Manual</Badge>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="field">
                          <label htmlFor="jr-slot-1" className="text-xs font-semibold text-[#1E1B3A]">
                            Jam Ke-1 (Mulai)
                          </label>
                          <select
                            id="jr-slot-1"
                            disabled={isReadOnlyRole || isSingleScheduledJp}
                            value={sessionStartPeriod}
                            onChange={(e) => {
                              const val = Number(e.target.value) || 1;
                              setSessionStartPeriod(val);
                              if (sessionEndPeriod < val) setSessionEndPeriod(val);
                            }}
                            className={`select h-10 text-sm ${
                              isReadOnlyRole || isSingleScheduledJp
                                ? 'bg-[#F3F2FC] text-[#5F5B78] cursor-not-allowed'
                                : ''
                            }`}
                          >
                            {isScheduledSession
                              ? activeScheduleSlots.map((slot) => (
                                  <option key={slot.id} value={Number(slot.period_number)}>
                                    Jam ke-{slot.period_number}
                                    {slot.start_time && slot.end_time
                                      ? ` (${slot.start_time} – ${slot.end_time})`
                                      : ''}
                                  </option>
                                ))
                              : Array.from({ length: 12 }, (_, i) => i + 1).map((n) => {
                                  const t = formatSlotTime(n);
                                  return (
                                    <option key={n} value={n}>
                                      Jam ke-{n}
                                      {t ? ` (${t})` : ''}
                                    </option>
                                  );
                                })}
                          </select>
                        </div>

                        <div className="field">
                          <label htmlFor="jr-slot-2" className="text-xs font-semibold text-[#1E1B3A]">
                            Jam Ke-2 (Sampai)
                          </label>
                          <select
                            id="jr-slot-2"
                            disabled={isReadOnlyRole || isSingleScheduledJp}
                            value={isSingleScheduledJp ? '' : sessionEndPeriod}
                            onChange={(e) => {
                              const val = Number(e.target.value) || sessionStartPeriod;
                              setSessionEndPeriod(val);
                            }}
                            className={`select h-10 text-sm ${
                              isReadOnlyRole || isSingleScheduledJp
                                ? 'bg-[#F3F2FC] text-[#77748E] cursor-not-allowed'
                                : ''
                            }`}
                          >
                            {isSingleScheduledJp ? (
                              <option value="">Tidak aktif (Jadwal hanya 1 JP)</option>
                            ) : isScheduledSession ? (
                              activeScheduleSlots
                                .filter((slot) => Number(slot.period_number) >= sessionStartPeriod)
                                .map((slot) => (
                                  <option key={slot.id} value={Number(slot.period_number)}>
                                    {Number(slot.period_number) === sessionStartPeriod
                                      ? `Tidak aktif (hanya Jam ke-${slot.period_number})`
                                      : `Jam ke-${slot.period_number}${
                                          slot.start_time && slot.end_time
                                            ? ` (${slot.start_time} – ${slot.end_time})`
                                            : ''
                                        }`}
                                  </option>
                                ))
                            ) : (
                              <>
                                <option value={sessionStartPeriod}>Tidak aktif (1 JP saja)</option>
                                {Array.from({ length: 12 }, (_, i) => i + 1)
                                  .filter((n) => n > sessionStartPeriod)
                                  .map((n) => {
                                    const t = formatSlotTime(n);
                                    return (
                                      <option key={n} value={n}>
                                        Jam ke-{n}
                                        {t ? ` (${t})` : ''}
                                      </option>
                                    );
                                  })}
                              </>
                            )}
                          </select>
                        </div>
                      </div>

                      {!isSingleScheduledJp && sessionEndPeriod >= sessionStartPeriod && (
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          {Array.from(
                            { length: Math.min(12, sessionEndPeriod - sessionStartPeriod + 1) },
                            (_, idx) => sessionStartPeriod + idx
                          ).map((pNum) => {
                            const t = formatSlotTime(pNum);
                            return (
                              <span
                                key={pNum}
                                className="inline-flex items-center gap-1.5 rounded-full border border-[#D8D2F2] bg-[#EDEAF9] px-3 py-1 text-xs font-semibold text-[#5B4BA8] tabular-nums"
                              >
                                <Clock size={12} weight="bold" aria-hidden="true" />
                                <span>
                                  Jam ke-{pNum}
                                  {t ? `: ${t}` : ''}
                                </span>
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </section>

                  {/* B. CATATAN PEMBELAJARAN (DIISI SENDIRI OLEH GURU) */}
                  <section className={`${CARD_CLS} space-y-4`}>
                    <CardHeader
                      icon={<ChalkboardTeacher size={18} weight="duotone" />}
                      title="Catatan Pembelajaran"
                      subtitle="Tulis langsung catatan kegiatan belajar mengajar, materi yang dibahas, tugas/PR, atau kendala kelas hari ini."
                    />

                    <div className="field">
                      <label htmlFor="jr-cptp" className="text-xs font-semibold text-[#1E1B3A]">
                        Topik / Materi Hari Ini (Opsional)
                      </label>
                      <input
                        id="jr-cptp"
                        type="text"
                        disabled={isReadOnlyRole}
                        value={cpTpRef}
                        title={cpTpRef}
                        onChange={(e) => setCpTpRef(e.target.value)}
                        placeholder="Contoh: Bab 2 Teks Diskusi / Praktikum / Latihan Soal (opsional)"
                        className="input h-10 text-sm"
                      />
                    </div>

                    <div className="field">
                      <label htmlFor="jr-topic" className="text-xs font-semibold text-[#1E1B3A]">
                        Catatan Pembelajaran
                      </label>
                      <textarea
                        id="jr-topic"
                        rows={4}
                        disabled={isReadOnlyRole}
                        value={topicSummary}
                        onChange={(e) => setTopicSummary(e.target.value)}
                        placeholder="Tuliskan catatan jalannya pembelajaran hari ini: ringkasan materi yang diajarkan, aktivitas siswa, tugas/PR, atau kendala di kelas..."
                        className="textarea text-sm"
                      />
                    </div>

                    {!isReadOnlyRole && (
                      <div className="space-y-2">
                        <span className="block text-xs font-semibold text-[#1E1B3A]">
                          Status Keterlaksanaan Pertemuan (Opsional)
                        </span>
                        <div className="flex flex-wrap gap-2">
                          {DELIVERY_STATUSES.map((ds) => {
                            const isActive = deliveryStatus === ds.code;
                            return (
                              <button
                                key={ds.code}
                                type="button"
                                onClick={() => setDeliveryStatus(ds.code)}
                                className={`h-10 px-4 rounded-lg text-sm font-medium border inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                                  isActive
                                    ? 'bg-[#5B4BA8] text-white border-[#5B4BA8] font-semibold'
                                    : 'bg-white text-[#5F5B78] border-[#E3E1F0] hover:border-[#5B4BA8] hover:text-[#1E1B3A]'
                                }`}
                              >
                                {isActive && <Check size={14} weight="bold" aria-hidden="true" />}
                                <span>{ds.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* FOTO BUKTI MENGAJAR (SAAT KBM) */}
                    <div className="rounded-[12px] border border-[#E3E1F0] bg-[#F3F2FC] p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-8 h-8 rounded-lg bg-[#EDEAF9] text-[#5B4BA8] inline-flex items-center justify-center shrink-0">
                            <Camera size={18} weight="duotone" aria-hidden="true" />
                          </span>
                          <div className="min-w-0">
                            <h3 className="text-sm font-bold text-[#1E1B3A] m-0">
                              Foto Bukti Mengajar (Saat KBM)
                            </h3>
                            <p className="text-xs text-[#5F5B78] m-0">
                              Ambil foto langsung dari kamera kelas atau unggah dokumentasi saat mengajar (maksimal {MAX_TEACHING_PHOTOS} foto per sesi).
                            </p>
                          </div>
                        </div>
                        <Badge tone={teachingPhotos.length > 0 ? 'success' : 'warning'}>
                          {teachingPhotos.length} / {MAX_TEACHING_PHOTOS} Foto
                        </Badge>
                      </div>

                      {!isReadOnlyRole && (
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            ref={cameraCaptureInputRef}
                            type="file"
                            accept="image/*"
                            capture="environment"
                            className="hidden"
                            onChange={handlePhotoFileChange}
                          />
                          <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/*"
                            multiple
                            className="hidden"
                            onChange={handlePhotoFileChange}
                          />
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            className="h-10"
                            startIcon={<Camera size={16} weight="duotone" />}
                            onClick={handleOpenCameraForPhoto}
                          >
                            Ambil Foto Kamera
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            className="h-10"
                            startIcon={<UploadSimple size={16} weight="duotone" />}
                            onClick={handleTriggerPhotoUpload}
                          >
                            Unggah Foto
                          </Button>
                        </div>
                      )}

                      {(photoLimitAlert || teachingPhotos.length >= MAX_TEACHING_PHOTOS) && (
                        <div className="alert alert-warning text-xs" role="alert">
                          <Info size={16} weight="duotone" className="shrink-0" aria-hidden="true" />
                          <span>
                            {photoLimitAlert ||
                              `Batas maksimal ${MAX_TEACHING_PHOTOS} foto bukti mengajar sudah tercapai. Hapus salah satu foto jika ingin mengganti.`}
                          </span>
                        </div>
                      )}

                      {!clearTeachingPhoto && teachingPhotos.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          {teachingPhotos.map((photo, idx) => (
                            <div
                              key={photo.id}
                              className="flex flex-col rounded-[10px] border border-[#E3E1F0] bg-white overflow-hidden"
                            >
                              <button
                                type="button"
                                onClick={() => setLightboxPhotoIndex(idx)}
                                className="group relative w-full h-32 bg-[#F3F2FC] cursor-pointer overflow-hidden border-0 p-0"
                                aria-label={`Perbesar foto ${idx + 1}`}
                              >
                                <img
                                  src={photo.data}
                                  alt={`Foto bukti mengajar ${idx + 1}`}
                                  loading="lazy"
                                  decoding="async"
                                  className="w-full h-full object-cover transition-transform group-hover:scale-105"
                                />
                                <span className="absolute inset-0 bg-[#1E1B3A]/0 group-hover:bg-[#1E1B3A]/30 flex items-center justify-center text-white transition-colors">
                                  <Eye size={18} weight="bold" className="opacity-0 group-hover:opacity-100" />
                                </span>
                              </button>
                              <div className="p-2.5 flex flex-col gap-2 flex-1">
                                <div className="min-w-0">
                                  <div className="text-xs font-bold text-[#1E1B3A]">
                                    Foto {idx + 1}
                                  </div>
                                  <div className="text-xs text-[#5F5B78] truncate">
                                    {photo.taken_at
                                      ? formatDateTimeId(photo.taken_at)
                                      : 'Tersimpan'}
                                  </div>
                                </div>
                                <div className="flex flex-wrap gap-1.5 mt-auto">
                                  <Button
                                    type="button"
                                    variant="secondary"
                                    size="sm"
                                    startIcon={<Eye size={13} weight="duotone" />}
                                    onClick={() => setLightboxPhotoIndex(idx)}
                                  >
                                    Lihat
                                  </Button>
                                  {!isReadOnlyRole && (
                                    <Button
                                      type="button"
                                      variant="danger"
                                      size="sm"
                                      startIcon={<Trash size={13} weight="duotone" />}
                                      onClick={() => handleRemoveTeachingPhoto(photo.id)}
                                    >
                                      Hapus
                                    </Button>
                                  )}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </section>

                  {/* C. PRESENSI SISWA */}
                  <section className={`${CARD_CLS} space-y-4 overflow-visible`}>
                    <CardHeader
                      icon={<UsersThree size={18} weight="duotone" />}
                      title="Presensi Siswa"
                      subtitle="Scan QR/NISN atau ubah status kehadiran masing-masing siswa."
                      badges={<Badge tone="primary">{attendanceRows.length} siswa</Badge>}
                    />

                    {/* Input scan QR/NISN + tombol */}
                    {!isReadOnlyRole && (
                      <div className="flex flex-col md:flex-row gap-2">
                        <form
                          onSubmit={handleScanQR}
                          className="flex flex-col sm:flex-row gap-2 flex-1 min-w-0"
                        >
                          <input
                            type="text"
                            value={qrInput}
                            onChange={(e) => setQrInput(e.target.value)}
                            placeholder="Scan/ketik Token Barcode atau NISN, atau klik Scan Hadir untuk buka kamera..."
                            className="input h-10 text-sm flex-1 min-w-0"
                            aria-label="Scan QR Token atau ketik NISN siswa"
                          />
                          <Button
                            type="submit"
                            variant="tone"
                            tone="success"
                            loading={isScanningQrToken && !isQrScannerOpen}
                            className="h-10 w-full sm:w-auto shrink-0"
                            startIcon={<QrCode size={16} weight="duotone" />}
                          >
                            Scan Hadir
                          </Button>
                        </form>
                        <Button
                          variant="secondary"
                          className="h-10 w-full md:w-auto shrink-0"
                          startIcon={<CheckCircle size={16} weight="duotone" />}
                          onClick={handleMarkAllHadir}
                        >
                          Tandai Semua Hadir
                        </Button>
                      </div>
                    )}

                    {/* Ringkasan jumlah per status */}
                    <div className="flex flex-wrap items-center gap-2" aria-label="Ringkasan jumlah kehadiran per status">
                      {ATTENDANCE_STATUSES.map((st) => {
                        const style = getStatusStyle(st.code);
                        return (
                          <span
                            key={st.code}
                            className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-full border text-xs font-semibold tabular-nums ${style.pill}`}
                          >
                            <span>{st.label}</span>
                            <span>{statusSummary[st.code] || 0}</span>
                          </span>
                        );
                      })}
                      {sessionSikapEntries.length > 0 && (
                        <>
                          <span className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full border border-[#C7BEF2] bg-[#EDEAF9] text-[#4A3C8F] text-xs font-semibold tabular-nums">
                            <span>Catatan Sikap: {sessionSikapEntries.length}</span>
                          </span>
                          <Link
                            href="/sikap"
                            className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-semibold text-[#5B4BA8] hover:text-[#4A3C8F] hover:underline"
                          >
                            Buka Jurnal Sikap
                            <ArrowRight size={12} weight="bold" aria-hidden="true" />
                          </Link>
                        </>
                      )}
                    </div>

                    {/* Tabel Siswa Desktop (>= 768px) dengan sticky header */}
                    <div className="hidden md:block border border-[#E3E1F0] rounded-[12px] overflow-auto max-h-[480px]">
                      <table className="w-full border-collapse text-sm">
                        <thead className="sticky top-0 z-10 bg-[#EDEAF9]">
                          <tr className="text-left text-xs font-semibold uppercase tracking-wide text-[#5F5B78]">
                            <th className="py-3 px-4 w-14">No</th>
                            <th className="py-3 px-4">Nama &amp; NISN</th>
                            <th className="py-3 px-4 w-48">Status</th>
                            <th className="py-3 px-4">Catatan</th>
                            <th className="py-3 px-4 w-44 text-right">Sikap</th>
                          </tr>
                        </thead>
                        <tbody>
                          {attendanceRows.length === 0 ? (
                            <tr>
                              <td colSpan={5} className="py-8 px-4 text-center text-sm text-[#5F5B78]">
                                Belum ada daftar siswa aktif untuk kelas ini.
                              </td>
                            </tr>
                          ) : (
                            attendanceRows.map((row, idx) => {
                              const stStyle = getStatusStyle(row.status);
                              const studentSikapList = getStudentSikapEntries(row);
                              const hasSikap = studentSikapList.length > 0;
                              const sikapPreviewTitle = hasSikap
                                ? studentSikapList
                                    .map(
                                      (item) =>
                                        `${item.attitude_trait}: ${item.behavior_note || ''}`
                                    )
                                    .join('\n')
                                : 'Belum ada catatan sikap pada tanggal ini';
                              return (
                                <tr
                                  key={row.student_sso_id}
                                  className="border-t border-[#E3E1F0] hover:bg-[#F3F2FC] transition-colors"
                                >
                                  <td className="py-2.5 px-4 tabular-nums text-[#5F5B78]">{idx + 1}</td>
                                  <td className="py-2.5 px-4">
                                    <div className="font-semibold text-[#1E1B3A]" title={row.student_name}>
                                      {row.student_name}
                                    </div>
                                    <div className="text-xs text-[#5F5B78] tabular-nums">
                                      NISN: {row.student_nisn || '-'}
                                    </div>
                                  </td>
                                  <td className="py-2.5 px-4">
                                    <select
                                      disabled={isReadOnlyRole}
                                      value={row.status}
                                      aria-label={`Status kehadiran ${row.student_name}`}
                                      onChange={(e) =>
                                        handleUpdateStudentStatus(
                                          row.student_sso_id,
                                          'status',
                                          e.target.value
                                        )
                                      }
                                      className={`w-full h-10 px-3 rounded-lg border text-sm font-semibold cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#5B4BA8]/30 disabled:opacity-70 ${stStyle.select}`}
                                    >
                                      {ATTENDANCE_STATUSES.map((st) => (
                                        <option key={st.code} value={st.code} className="bg-white text-[#1E1B3A]">
                                          {st.label}
                                        </option>
                                      ))}
                                    </select>
                                  </td>
                                  <td className="py-2.5 px-4">
                                    <input
                                      type="text"
                                      disabled={isReadOnlyRole}
                                      value={row.reason_note || ''}
                                      title={row.reason_note || ''}
                                      aria-label={`Catatan ${row.student_name}`}
                                      onChange={(e) =>
                                        handleUpdateStudentStatus(
                                          row.student_sso_id,
                                          'reason_note',
                                          e.target.value
                                        )
                                      }
                                      placeholder="Keterangan opsional..."
                                      className="input h-10 text-sm"
                                    />
                                  </td>
                                  <td className="py-2.5 px-4 text-right whitespace-nowrap">
                                    {!isReadOnlyRole || hasSikap ? (
                                      <Button
                                        type="button"
                                        variant="secondary"
                                        size="sm"
                                        title={sikapPreviewTitle}
                                        onClick={() => openQuickSikapModal(row)}
                                        className={
                                          hasSikap
                                            ? '!bg-[#EDEAF9] !text-[#4A3C8F] !border-[#C7BEF2] hover:!bg-[#E2DCFA]'
                                            : ''
                                        }
                                        startIcon={
                                          isReadOnlyRole ? (
                                            <Eye size={14} weight="duotone" aria-hidden="true" />
                                          ) : (
                                            <NotePencil size={14} weight="duotone" aria-hidden="true" />
                                          )
                                        }
                                      >
                                        {hasSikap
                                          ? isReadOnlyRole
                                            ? `Lihat (${studentSikapList.length})`
                                            : `Sikap (${studentSikapList.length})`
                                          : 'Catat Sikap'}
                                      </Button>
                                    ) : (
                                      <span className="text-xs text-[#5F5B78]">-</span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>

                    {/* Kartu per Siswa Mobile (< 768px) */}
                    <div className="md:hidden space-y-2">
                      {attendanceRows.length === 0 ? (
                        <div className="rounded-[10px] border border-dashed border-[#C9C5E0] bg-[#F3F2FC] p-4 text-center text-sm text-[#5F5B78]">
                          Belum ada daftar siswa aktif untuk kelas ini.
                        </div>
                      ) : (
                        attendanceRows.map((row, idx) => {
                          const stStyle = getStatusStyle(row.status);
                          const stLabel =
                            ATTENDANCE_STATUSES.find((s) => s.code === row.status)?.label || row.status;
                          const studentSikapList = getStudentSikapEntries(row);
                          const hasSikap = studentSikapList.length > 0;
                          return (
                            <div
                              key={row.student_sso_id}
                              className="rounded-[12px] border border-[#E3E1F0] bg-white p-4 space-y-3"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="text-sm font-semibold text-[#1E1B3A]">
                                    {idx + 1}. {row.student_name}
                                  </div>
                                  <div className="text-xs text-[#5F5B78] tabular-nums">
                                    NISN: {row.student_nisn || '-'}
                                  </div>
                                </div>
                                <Badge tone={stStyle.tone}>{stLabel}</Badge>
                              </div>

                              <div className="space-y-2">
                                <div className="field">
                                  <label className="text-xs font-medium text-[#5F5B78]">Status</label>
                                  <select
                                    disabled={isReadOnlyRole}
                                    value={row.status}
                                    aria-label={`Status kehadiran ${row.student_name}`}
                                    onChange={(e) =>
                                      handleUpdateStudentStatus(
                                        row.student_sso_id,
                                        'status',
                                        e.target.value
                                      )
                                    }
                                    className={`w-full h-10 px-3 rounded-lg border text-sm font-semibold ${stStyle.select}`}
                                  >
                                    {ATTENDANCE_STATUSES.map((st) => (
                                      <option key={st.code} value={st.code} className="bg-white text-[#1E1B3A]">
                                        {st.label}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div className="field">
                                  <label className="text-xs font-medium text-[#5F5B78]">Catatan</label>
                                  <input
                                    type="text"
                                    disabled={isReadOnlyRole}
                                    value={row.reason_note || ''}
                                    title={row.reason_note || ''}
                                    aria-label={`Catatan ${row.student_name}`}
                                    onChange={(e) =>
                                      handleUpdateStudentStatus(
                                        row.student_sso_id,
                                        'reason_note',
                                        e.target.value
                                      )
                                    }
                                    placeholder="Keterangan opsional..."
                                    className="input h-10 text-sm"
                                  />
                                </div>
                                {(!isReadOnlyRole || hasSikap) && (
                                  <Button
                                    type="button"
                                    variant="secondary"
                                    size="sm"
                                    className={`w-full ${
                                      hasSikap
                                        ? '!bg-[#EDEAF9] !text-[#4A3C8F] !border-[#C7BEF2] hover:!bg-[#E2DCFA]'
                                        : ''
                                    }`}
                                    onClick={() => openQuickSikapModal(row)}
                                    startIcon={
                                      isReadOnlyRole ? (
                                        <Eye size={14} weight="duotone" aria-hidden="true" />
                                      ) : (
                                        <NotePencil size={14} weight="duotone" aria-hidden="true" />
                                      )
                                    }
                                  >
                                    {hasSikap
                                      ? isReadOnlyRole
                                        ? `Lihat Catatan Sikap (${studentSikapList.length})`
                                        : `Catatan Sikap (${studentSikapList.length})`
                                      : 'Catat Sikap Siswa'}
                                  </Button>
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>

                    {/* Sticky Action Bar bawah panel */}
                    {!isReadOnlyRole && (
                      <div className="sticky bottom-0 z-20 -mx-5 -mb-5 mt-4 px-5 py-3 bg-[#FFFFFF]/95 backdrop-blur border-t border-[#E3E1F0] rounded-b-[12px] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                        <span className="text-xs text-[#5F5B78]">
                          {attendanceRows.length} siswa tercatat · Hadir: {statusSummary.HADIR || 0} · Tidak hadir:{' '}
                          {(statusSummary.SAKIT || 0) +
                            (statusSummary.IZIN || 0) +
                            (statusSummary.ALPHA || 0) +
                            (statusSummary.BOLOS || 0)}
                        </span>
                        <Button
                          variant="primary"
                          loading={isSavingJournal}
                          className="h-10 w-full sm:w-auto shrink-0"
                          startIcon={<CheckCircle size={16} weight="duotone" />}
                          onClick={handleSaveAttendances}
                        >
                          {isSavingJournal ? 'Menyimpan...' : 'Simpan Presensi & Jurnal'}
                        </Button>
                      </div>
                    )}
                  </section>
                </>
              )}
            </main>
          </div>
        </>
      )}

      {activeTab === 'nilai' && (
        <section className={`${CARD_CLS} space-y-4`}>
          <CardHeader
            icon={<BookOpenText size={18} weight="duotone" />}
            title="Jurnal Nilai Harian & Praktik (Komponen Custom)"
            subtitle="Tambah kolom penilaian bebas seperti Tugas 1, Praktik, Kuis, atau Proyek. e-Rapor digunakan khusus untuk UTS, UAS, dan TKA."
            action={
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={!dgClass || !dgSubjectCode || dgDownloadingPdf}
                  loading={dgDownloadingPdf}
                  startIcon={<DownloadSimple size={15} weight="bold" />}
                  onClick={handleDownloadDgPdf}
                >
                  Unduh PDF
                </Button>
                {!isReadOnlyRole && (
                  <>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={!dgClass || !dgSubjectCode || dgColumns.length === 0 || dgSyncingRapor}
                      loading={dgSyncingRapor}
                      startIcon={<ShieldCheck size={15} weight="duotone" />}
                      onClick={handleSyncDgToRapor}
                    >
                      {dgSyncingRapor ? 'Menyinkronkan...' : 'Sinkron e-Rapor'}
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={!dgClass || !dgSubjectCode}
                      startIcon={<Plus size={15} weight="bold" />}
                      onClick={openAddDgColModal}
                    >
                      Tambah Kolom Nilai
                    </Button>
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={Object.keys(dgDirtyKeys).length === 0 || dgSavingScores}
                      loading={dgSavingScores}
                      startIcon={<CheckCircle size={15} weight="duotone" />}
                      onClick={handleSaveDgScores}
                    >
                      {dgSavingScores
                        ? 'Menyimpan...'
                        : Object.keys(dgDirtyKeys).length > 0
                        ? `Simpan Nilai (${Object.keys(dgDirtyKeys).length})`
                        : 'Simpan Nilai'}
                    </Button>
                  </>
                )}
              </div>
            }
          />

          <div className="flex flex-col sm:flex-row gap-3">
            <div className="field flex-1">
              <label className="text-xs font-semibold text-[#1E1B3A]">Kelas / Rombel</label>
              <select
                className="select h-10 text-sm"
                value={dgClass}
                onChange={(e) => setDgClass(e.target.value)}
              >
                <option value="">-- Pilih Kelas --</option>
                {classes.map((c) => (
                  <option key={c} value={c}>Kelas {c}</option>
                ))}
              </select>
            </div>
            <div className="field flex-1">
              <label className="text-xs font-semibold text-[#1E1B3A]">Mata Pelajaran</label>
              <select
                className="select h-10 text-sm"
                value={dgSubjectCode}
                onChange={(e) => setDgSubjectCode(e.target.value)}
              >
                <option value="">-- Pilih Mata Pelajaran --</option>
                {subjects.map((s) => (
                  <option key={s.code} value={s.code}>{s.name} ({s.code})</option>
                ))}
              </select>
            </div>
          </div>

          <div className="alert alert-info">
            <span>
              Nilai harian &amp; praktik yang disimpan di sini otomatis masuk ke <strong>e-Rapor</strong> (komponen <strong>Tugas / Keaktifan</strong>), langsung terlihat di Portal Siswa (tab <strong>Nilai</strong>), dan termuat di <strong>Bagian III PDF Buku Jurnal Guru Terpadu (3-in-1)</strong>.
            </span>
          </div>

          {dgLoading ? (
            <div className="empty">Memuat daftar siswa dan kolom penilaian custom...</div>
          ) : !dgClass || !dgSubjectCode ? (
            <div className="empty">Pilih kelas dan mata pelajaran terlebih dahulu untuk membuka jurnal nilai harian.</div>
          ) : dgColumns.length === 0 ? (
            <div className="empty space-y-2">
              <p className="list-title">Belum Ada Kolom Penilaian Custom</p>
              <p className="list-meta max-w-md mx-auto">
                Klik tombol <strong>Tambah Kolom Nilai</strong> untuk membuat kolom bebas seperti <em>Tugas 1</em>, <em>Praktik</em>, <em>Kuis</em>, atau <em>Proyek</em>.
              </p>
            </div>
          ) : (
            <div className="border border-[#E3E1F0] rounded-[12px] overflow-auto max-h-[540px]">
              <table className="w-full border-collapse text-sm">
                <thead className="sticky top-0 z-10 bg-[#EDEAF9]">
                  <tr className="text-left text-xs font-semibold uppercase tracking-wide text-[#5F5B78]">
                    <th className="py-3 px-3 w-12">No</th>
                    <th className="py-3 px-3 min-w-[200px]">Nama &amp; NISN</th>
                    {dgColumns.map((col) => (
                      <th key={col.id} className="py-2.5 px-3 min-w-[148px] text-center">
                        <div className="flex flex-col items-center gap-1">
                          <span className="text-[#1E1B3A] font-bold normal-case text-xs">{col.title}</span>
                          <div className="flex items-center gap-1">
                            <Badge tone="primary">{col.category || 'TUGAS'}</Badge>
                            {!isReadOnlyRole && (
                              <>
                                <button
                                  type="button"
                                  title="Edit kolom"
                                  onClick={() => openEditDgColModal(col)}
                                  className="btn btn-ghost btn-sm !h-6 !w-6 !p-0"
                                >
                                  <NotePencil size={13} weight="duotone" />
                                </button>
                                <button
                                  type="button"
                                  title="Hapus kolom"
                                  onClick={() => setDeleteDgColTarget(col)}
                                  className="btn btn-ghost btn-sm !h-6 !w-6 !p-0 text-[#C4161C]"
                                >
                                  <Trash size={13} weight="duotone" />
                                </button>
                              </>
                            )}
                          </div>
                          <span className="text-[11px] font-normal text-[#5F5B78] normal-case">
                            {col.assessment_date}
                          </span>
                        </div>
                      </th>
                    ))}
                    <th className="py-3 px-3 w-24 text-center">Rata-rata</th>
                  </tr>
                </thead>
                <tbody>
                  {dgRows.length === 0 ? (
                    <tr>
                      <td colSpan={dgColumns.length + 3} className="py-8 text-center text-[#5F5B78]">
                        Belum ada siswa terdaftar di Kelas {dgClass}.
                      </td>
                    </tr>
                  ) : (
                    dgRows.map((row, idx) => {
                      const skey = row.student_sso_id || `nisn:${row.student_nisn}`;
                      let sum = 0;
                      let cnt = 0;
                      dgColumns.forEach((c) => {
                        const raw = String(dgDraftScores[`${skey}|${c.id}`] ?? '').trim();
                        if (raw !== '') {
                          const n = Number(raw);
                          if (!Number.isNaN(n)) {
                            sum += n;
                            cnt++;
                          }
                        }
                      });
                      const avgText = cnt > 0 ? (Math.round((sum / cnt) * 100) / 100).toFixed(2) : '-';
                      return (
                        <tr key={skey} className="border-t border-[#E3E1F0] hover:bg-[#F3F2FC]">
                          <td className="py-2 px-3 tabular-nums text-[#5F5B78]">{idx + 1}</td>
                          <td className="py-2 px-3">
                            <div className="font-semibold text-[#1E1B3A]">{row.student_name}</div>
                            <div className="text-xs text-[#5F5B78] tabular-nums">NISN: {row.student_nisn || '-'}</div>
                          </td>
                          {dgColumns.map((col) => {
                            const key = `${skey}|${col.id}`;
                            const isDirty = Boolean(dgDirtyKeys[key]);
                            return (
                              <td key={col.id} className="py-2 px-3 text-center">
                                <input
                                  type="number"
                                  min="0"
                                  max={col.max_score || 100}
                                  step="0.5"
                                  disabled={isReadOnlyRole}
                                  value={dgDraftScores[key] ?? ''}
                                  onChange={(e) => handleDgScoreChange(skey, col.id, e.target.value)}
                                  placeholder="-"
                                  className={`input h-9 w-24 text-center text-sm mx-auto ${
                                    isDirty ? 'border-[#5B4BA8] bg-[#EDEAF9]' : ''
                                  }`}
                                />
                              </td>
                            );
                          })}
                          <td className="py-2 px-3 text-center font-bold text-[#1E1B3A] tabular-nums">
                            {avgText}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {activeTab === 'walas' && (
        <section className={`${CARD_CLS} space-y-4`}>
          <CardHeader
            icon={<UsersThree size={18} weight="duotone" />}
            title="Usulan Agregat Harian S/I/A untuk Wali Kelas"
            subtitle="Presensi per jam pelajaran dideduplikasi per hari tanggal pertemuan (Alpha 3 JP dalam 1 hari = 1 hari Alfa)."
            action={
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full md:w-auto">
                <select
                  value={walasClass}
                  onChange={(e) => setWalasClass(e.target.value)}
                  className="select h-10 text-sm w-full sm:w-auto min-w-[140px]"
                  aria-label="Pilih kelas rekap wali kelas"
                >
                  {classes.map((c) => (
                    <option key={c} value={c}>Kelas {c}</option>
                  ))}
                </select>
                {!isReadOnlyRole && (
                  <Button
                    variant="primary"
                    disabled={walasRecap.length === 0}
                    loading={syncingWalas}
                    className="h-10 w-full sm:w-auto shrink-0"
                    onClick={handleSyncWalas}
                  >
                    {syncingWalas ? 'Menyinkronkan...' : 'Sinkronkan ke Rekap Rapor Wali Kelas'}
                  </Button>
                )}
              </div>
            }
          />

          {/* Tabel Desktop */}
          <div className="hidden md:block border border-[#E3E1F0] rounded-[12px] overflow-auto max-h-[520px]">
            <table className="w-full border-collapse text-sm">
              <thead className="sticky top-0 z-10 bg-[#EDEAF9]">
                <tr className="text-left text-xs font-semibold uppercase tracking-wide text-[#5F5B78]">
                  <th className="py-3 px-4">Siswa</th>
                  <th className="py-3 px-4">Hadir (Hari)</th>
                  <th className="py-3 px-4">Sakit (Hari)</th>
                  <th className="py-3 px-4">Izin (Hari)</th>
                  <th className="py-3 px-4">Alfa (Hari)</th>
                  <th className="py-3 px-4">Terlambat (JP)</th>
                  <th className="py-3 px-4">Bolos (JP)</th>
                  <th className="py-3 px-4">Total JP</th>
                </tr>
              </thead>
              <tbody>
                {loadingWalas ? (
                  <tr>
                    <td colSpan={8} className="py-8 px-4 text-center text-sm text-[#5F5B78]">
                      Menghitung agregasi harian dari jurnal presensi JP...
                    </td>
                  </tr>
                ) : walasRecap.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 px-4 text-center text-sm text-[#5F5B78]">
                      Belum ada catatan jurnal presensi pada kelas {walasClass || '-'} semester ini.
                    </td>
                  </tr>
                ) : (
                  walasRecap.map((row) => (
                    <tr
                      key={row.student_id}
                      className="border-t border-[#E3E1F0] hover:bg-[#F3F2FC] transition-colors"
                    >
                      <td className="py-2.5 px-4">
                        <div className="font-semibold text-[#1E1B3A]">{row.student_name}</div>
                        <div className="text-xs text-[#5F5B78] tabular-nums">NISN: {row.nisn || '-'}</div>
                      </td>
                      <td className="py-2.5 px-4"><Badge tone="success">{row.hadir}</Badge></td>
                      <td className="py-2.5 px-4"><Badge tone="info">{row.sakit}</Badge></td>
                      <td className="py-2.5 px-4"><Badge tone="info">{row.izin}</Badge></td>
                      <td className="py-2.5 px-4"><Badge tone="danger">{row.alfa}</Badge></td>
                      <td className="py-2.5 px-4 tabular-nums">{row.terlambat_jp}</td>
                      <td className="py-2.5 px-4"><Badge tone="danger">{row.bolos_jp}</Badge></td>
                      <td className="py-2.5 px-4 tabular-nums font-semibold">{row.total_jp}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Kartu Mobile (< 768px) */}
          <div className="md:hidden space-y-2">
            {loadingWalas ? (
              <div className="rounded-[10px] border border-dashed border-[#C9C5E0] bg-[#F3F2FC] p-4 text-center text-sm text-[#5F5B78]">
                Menghitung agregasi harian dari jurnal presensi JP...
              </div>
            ) : walasRecap.length === 0 ? (
              <div className="rounded-[10px] border border-dashed border-[#C9C5E0] bg-[#F3F2FC] p-4 text-center text-sm text-[#5F5B78]">
                Belum ada catatan jurnal presensi pada kelas {walasClass || '-'} semester ini.
              </div>
            ) : (
              walasRecap.map((row) => (
                <div
                  key={row.student_id}
                  className="rounded-[12px] border border-[#E3E1F0] bg-white p-4 space-y-2"
                >
                  <div>
                    <div className="text-sm font-semibold text-[#1E1B3A]">{row.student_name}</div>
                    <div className="text-xs text-[#5F5B78] tabular-nums">NISN: {row.nisn || '-'}</div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Badge tone="success">Hadir: {row.hadir}</Badge>
                    <Badge tone="info">Sakit: {row.sakit}</Badge>
                    <Badge tone="info">Izin: {row.izin}</Badge>
                    <Badge tone="danger">Alfa: {row.alfa}</Badge>
                    <Badge tone="warning">Terlambat: {row.terlambat_jp} JP</Badge>
                    <Badge tone="danger">Bolos: {row.bolos_jp} JP</Badge>
                  </div>
                  <div className="text-xs text-[#5F5B78] tabular-nums">
                    Total tercatat: <strong className="text-[#1E1B3A]">{row.total_jp} JP</strong>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {sikapTarget &&
        typeof document !== 'undefined' &&
        activeDetail?.journal &&
        (() => {
          const targetSikapEntries = getStudentSikapEntries(sikapTarget);
          const jpLabel =
            formatJpRange(sessionStartPeriod, sessionEndPeriod) !== '-'
              ? formatJpRange(sessionStartPeriod, sessionEndPeriod)
              : formatJpRange(activeDetail.journal.period_number, activeDetail.journal.end_period_number);
          return createPortal(
            <div
              className="modal-overlay"
              onMouseDown={(e) => {
                if (e.target === e.currentTarget && !savingSikap && !deletingSikapId) {
                  closeQuickSikapModal();
                }
              }}
            >
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="quick-sikap-title"
                className="modal modal-lg"
              >
                <div className="modal-head">
                  <div className="min-w-0">
                    <div id="quick-sikap-title">Catat Sikap — {sikapTarget.student_name}</div>
                    <p className="modal-subtitle truncate">
                      Kelas {activeDetail.journal.class_name} · {activeDetail.journal.subject_name || activeDetail.journal.subject_code} · {jpLabel} ({formatDateDdMmYyyy(activeDetail.journal.session_date)})
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={closeQuickSikapModal}
                    disabled={savingSikap || Boolean(deletingSikapId)}
                    className="btn btn-ghost btn-sm btn-icon shrink-0"
                    aria-label="Tutup modal"
                  >
                    <X size={18} weight="bold" aria-hidden="true" />
                  </button>
                </div>
                <form onSubmit={handleSaveQuickSikap} className="flex flex-col flex-1 min-h-0">
                  <div className="modal-body space-y-4">
                    {sikapError && (
                      <div className="alert alert-danger">
                        <span>{sikapError}</span>
                      </div>
                    )}
                    {sikapSuccessMsg && (
                      <div className="alert alert-success">
                        <span>{sikapSuccessMsg}</span>
                      </div>
                    )}

                    {/* Daftar Catatan Sikap Tercatat */}
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-[#1E1B3A]">
                            Catatan Sikap Tercatat (Tanggal Ini)
                          </span>
                          <Badge tone={targetSikapEntries.length > 0 ? 'primary' : 'neutral'}>
                            {targetSikapEntries.length} catatan
                          </Badge>
                        </div>
                        <Link
                          href="/sikap"
                          className="text-xs font-semibold text-[#5B4BA8] hover:underline inline-flex items-center gap-1"
                        >
                          Riwayat Lengkap
                          <ArrowRight size={12} weight="bold" aria-hidden="true" />
                        </Link>
                      </div>

                      {loadingSessionSikap ? (
                        <div className="rounded-[10px] border border-[#E3E1F0] bg-[#F3F2FC] p-3 text-sm text-[#5F5B78]">
                          Memuat catatan sikap siswa...
                        </div>
                      ) : targetSikapEntries.length === 0 ? (
                        <div className="rounded-[10px] border border-dashed border-[#C9C5E0] bg-[#F3F2FC] p-3 text-sm text-[#5F5B78]">
                          Belum ada catatan sikap untuk siswa ini pada tanggal ini.
                        </div>
                      ) : (
                        <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
                          {targetSikapEntries.map((entry) => {
                            const isPositive = entry.predicate === 'SANGAT_BAIK';
                            const isEditingThis = editingSikapId === entry.id;
                            const isDeletingThis = deletingSikapId === entry.id;
                            const aspectLabel =
                              ATTITUDE_ASPECTS.find((a) => a.code === entry.aspect)?.label ||
                              (entry.aspect === 'SPIRITUAL' ? 'Sikap Spiritual' : 'Sikap Sosial');
                            const canModify = canModifySikapEntry(entry);
                            return (
                              <div
                                key={entry.id}
                                className={`rounded-[10px] border p-3 space-y-1.5 transition-colors ${
                                  isEditingThis
                                    ? 'border-[#5B4BA8] bg-[#F7F5FF]'
                                    : 'border-[#E3E1F0] bg-white'
                                }`}
                              >
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                    <Badge tone={isPositive ? 'success' : 'danger'}>
                                      {isPositive ? 'Perilaku Sangat Baik' : 'Perilaku Tidak Baik'}
                                    </Badge>
                                    <Badge tone="neutral">{aspectLabel}</Badge>
                                    <span className="text-sm font-bold text-[#1E1B3A]">
                                      {entry.attitude_trait}
                                    </span>
                                  </div>
                                  {canModify && (
                                    <div className="flex items-center gap-1 shrink-0">
                                      <Button
                                        type="button"
                                        variant="secondary"
                                        size="sm"
                                        disabled={savingSikap || Boolean(deletingSikapId)}
                                        onClick={() => handleEditSikapEntry(entry)}
                                        startIcon={<NotePencil size={13} weight="duotone" aria-hidden="true" />}
                                      >
                                        Ubah
                                      </Button>
                                      <Button
                                        type="button"
                                        variant="danger"
                                        size="sm"
                                        loading={isDeletingThis}
                                        disabled={savingSikap || (Boolean(deletingSikapId) && !isDeletingThis)}
                                        onClick={() => handleDeleteSikapEntry(entry)}
                                        startIcon={<Trash size={13} weight="duotone" aria-hidden="true" />}
                                      >
                                        Hapus
                                      </Button>
                                    </div>
                                  )}
                                </div>
                                <p className="text-sm text-[#1E1B3A] m-0 whitespace-pre-wrap break-words">
                                  {entry.behavior_note}
                                </p>
                                {entry.follow_up && (
                                  <p className="text-xs text-[#5F5B78] m-0">
                                    <strong>Tindak lanjut:</strong> {entry.follow_up}
                                  </p>
                                )}
                                <div className="text-xs text-[#5F5B78] pt-0.5">
                                  {entry.subject_name || 'Umum / Pembiasaan'} · {entry.lesson_time || '-'} · Dicatat oleh{' '}
                                  {entry.recorded_by_name || 'Guru'}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {!isReadOnlyRole && (
                      <>
                        <div className="pt-3 border-t border-[#E3E1F0] flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm font-bold text-[#1E1B3A]">
                            {editingSikapId ? 'Ubah Catatan Sikap' : 'Tambah Catatan Sikap Baru'}
                          </span>
                          {editingSikapId && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={savingSikap}
                              onClick={resetSikapForm}
                            >
                              Batal Ubah
                            </Button>
                          )}
                        </div>

                        <div className="field">
                          <label className="label required">Kategori Perilaku</label>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {ATTITUDE_PREDICATES.map((p) => {
                              const active = sikapForm.predicate === p.code;
                              return (
                                <button
                                  key={p.code}
                                  type="button"
                                  onClick={() => setSikapForm((prev) => ({ ...prev, predicate: p.code }))}
                                  className={`btn ${
                                    active
                                      ? p.code === 'SANGAT_BAIK'
                                        ? 'btn-primary'
                                        : 'btn-danger'
                                      : 'btn-secondary'
                                  }`}
                                >
                                  {p.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="field">
                            <label className="label required">Aspek Sikap</label>
                            <select
                              className="select"
                              value={sikapForm.aspect}
                              onChange={(e) => {
                                const nextAspect = e.target.value;
                                const defaults = ATTITUDE_TRAITS_BY_ASPECT[nextAspect] || [];
                                setSikapForm((prev) => ({
                                  ...prev,
                                  aspect: nextAspect,
                                  attitude_trait: defaults[0] || '',
                                }));
                              }}
                            >
                              {ATTITUDE_ASPECTS.map((a) => (
                                <option key={a.code} value={a.code}>{a.label}</option>
                              ))}
                            </select>
                          </div>
                          <div className="field">
                            <label className="label required">Butir Sikap</label>
                            <input
                              type="text"
                              required
                              className="input"
                              value={sikapForm.attitude_trait}
                              onChange={(e) => setSikapForm((prev) => ({ ...prev, attitude_trait: e.target.value }))}
                              placeholder="Disiplin, Jujur, Santun..."
                            />
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {(ATTITUDE_TRAITS_BY_ASPECT[sikapForm.aspect] || []).map((trait) => (
                            <button
                              key={trait}
                              type="button"
                              onClick={() => setSikapForm((prev) => ({ ...prev, attitude_trait: trait }))}
                              className={`btn btn-sm ${sikapForm.attitude_trait === trait ? 'btn-primary' : 'btn-secondary'}`}
                            >
                              {trait}
                            </button>
                          ))}
                        </div>
                        <div className="field">
                          <label className="label required">Catatan Perilaku</label>
                          <textarea
                            rows={3}
                            required
                            className="textarea"
                            value={sikapForm.behavior_note}
                            onChange={(e) => setSikapForm((prev) => ({ ...prev, behavior_note: e.target.value }))}
                            placeholder="Tuliskan perilaku siswa yang diamati pada sesi pembelajaran ini..."
                          />
                        </div>
                        <div className="field">
                          <label className="label">Tindak Lanjut / Apresiasi (Opsional)</label>
                          <input
                            type="text"
                            className="input"
                            value={sikapForm.follow_up}
                            onChange={(e) => setSikapForm((prev) => ({ ...prev, follow_up: e.target.value }))}
                            placeholder="Contoh: Apresiasi lisan / Pembinaan"
                          />
                        </div>
                      </>
                    )}
                  </div>
                  <div className="modal-foot">
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={savingSikap || Boolean(deletingSikapId)}
                      onClick={closeQuickSikapModal}
                    >
                      Tutup
                    </Button>
                    {!isReadOnlyRole && (
                      <Button
                        type="submit"
                        variant="primary"
                        loading={savingSikap}
                        disabled={Boolean(deletingSikapId)}
                      >
                        {editingSikapId ? 'Simpan Perubahan' : 'Simpan Catatan Sikap'}
                      </Button>
                    )}
                  </div>
                </form>
              </div>
            </div>,
            document.body
          );
        })()}
      {isExportModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="modal-overlay"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget && !isExportingPdf) setIsExportModalOpen(false);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="export-jurnal-title"
              className="modal modal-lg"
            >
              <div className="modal-head">
                <div className="min-w-0">
                  <div id="export-jurnal-title">Unduh Dokumentasi Jurnal (PDF)</div>
                  <p className="modal-subtitle">
                    Pilih PDF terpadu 3-in-1 (Pembelajaran + Sikap + Nilai) atau unduh per jurnal.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => !isExportingPdf && setIsExportModalOpen(false)}
                  className="btn btn-ghost btn-sm btn-icon shrink-0"
                  aria-label="Tutup modal"
                >
                  <X size={18} weight="bold" aria-hidden="true" />
                </button>
              </div>
              <form onSubmit={handleDownloadJournalPdf} className="flex flex-col flex-1 min-h-0">
                <div className="modal-body space-y-4">
                  <div className="field">
                    <label className="label required">Jenis Dokumen PDF</label>
                    <div className="grid grid-cols-1 gap-2">
                      {[
                        {
                          code: 'COMBINED',
                          title: 'Buku Jurnal Guru Terpadu (3-in-1 PDF)',
                          desc: 'Menggabungkan Jurnal Pembelajaran & Presensi, Jurnal Catatan Sikap, dan Jurnal Nilai Harian Custom dalam 1 file PDF.',
                        },
                        {
                          code: 'PEMBELAJARAN',
                          title: 'Jurnal Pembelajaran & Presensi (PDF)',
                          desc: 'Rekap tanggal, JP, catatan pembelajaran, topik/materi, serta kehadiran H/S/I/A siswa.',
                        },
                        {
                          code: 'SIKAP',
                          title: 'Jurnal Catatan Sikap Siswa (PDF)',
                          desc: 'Rekap catatan perilaku sangat baik & perilaku tidak baik beserta waktu pembelajaran.',
                        },
                        {
                          code: 'NILAI',
                          title: 'Jurnal Nilai Harian & Praktik (PDF)',
                          desc: 'Daftar nilai komponen custom (Tugas 1, Praktik, Kuis, Proyek, dll.) beserta rata-rata siswa.',
                        },
                      ].map((opt) => (
                        <button
                          key={opt.code}
                          type="button"
                          onClick={() => setExportType(opt.code)}
                          className={`choice-card ${exportType === opt.code ? 'is-active' : ''}`}
                        >
                          <span className="list-title">{opt.title}</span>
                          <span className="list-meta">{opt.desc}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="field">
                      <label className="label">Kelas / Rombel</label>
                      <select
                        className="select"
                        value={exportClass}
                        onChange={(e) => setExportClass(e.target.value)}
                      >
                        <option value="">Semua Kelas</option>
                        {classes.map((c) => (
                          <option key={c} value={c}>Kelas {c}</option>
                        ))}
                      </select>
                    </div>
                    <div className="field">
                      <label className="label">Mata Pelajaran</label>
                      <select
                        className="select"
                        value={exportSubjectCode}
                        onChange={(e) => setExportSubjectCode(e.target.value)}
                      >
                        <option value="">Semua Mata Pelajaran</option>
                        {subjects.map((s) => (
                          <option key={s.code} value={s.code}>{s.name} ({s.code})</option>
                        ))}
                      </select>
                    </div>
                    <div className="field">
                      <label className="label">Dari Tanggal (Opsional)</label>
                      <input
                        type="date"
                        className="input"
                        value={exportDateFrom}
                        onChange={(e) => setExportDateFrom(e.target.value)}
                      />
                    </div>
                    <div className="field">
                      <label className="label">Sampai Tanggal (Opsional)</label>
                      <input
                        type="date"
                        className="input"
                        value={exportDateTo}
                        onChange={(e) => setExportDateTo(e.target.value)}
                      />
                    </div>
                  </div>

                  {exportType === 'COMBINED' && (!exportClass || !exportSubjectCode) && (
                    <div className="alert alert-info">
                      <span>
                        Tips: Pilih <strong>Kelas</strong> dan <strong>Mata Pelajaran</strong> agar Bagian III (Daftar Nilai Komponen dari e-Rapor) ikut termuat otomatis dalam PDF gabungan.
                      </span>
                    </div>
                  )}
                </div>
                <div className="modal-foot">
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={isExportingPdf}
                    onClick={() => setIsExportModalOpen(false)}
                  >
                    Batal
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    loading={isExportingPdf}
                    startIcon={<DownloadSimple size={16} weight="bold" />}
                  >
                    {isExportingPdf ? 'Menyiapkan PDF...' : 'Unduh File PDF'}
                  </Button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
      {isDgColModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="modal-overlay"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget && !dgColSaving) setIsDgColModalOpen(false);
            }}
          >
            <div role="dialog" aria-modal="true" className="modal modal-sm">
              <div className="modal-head">
                <span>{editingDgCol ? 'Edit Kolom Penilaian Custom' : 'Tambah Kolom Penilaian Custom'}</span>
                <button
                  type="button"
                  onClick={() => !dgColSaving && setIsDgColModalOpen(false)}
                  className="btn btn-ghost btn-sm btn-icon shrink-0"
                  aria-label="Tutup modal"
                >
                  <X size={18} weight="bold" aria-hidden="true" />
                </button>
              </div>
              <form onSubmit={handleSaveDgCol} className="flex flex-col flex-1 min-h-0">
                <div className="modal-body space-y-3">
                  {dgColError && <div className="alert alert-danger"><span>{dgColError}</span></div>}
                  <div className="field">
                    <label className="label required">Nama Kolom Penilaian</label>
                    <div className="flex flex-wrap gap-1.5 mb-1.5">
                      {DAILY_GRADE_TITLE_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setDgColForm((p) => ({ ...p, title: preset }))}
                          className={`btn btn-sm ${dgColForm.title === preset ? 'btn-primary' : 'btn-secondary'}`}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                    <input
                      type="text"
                      required
                      className="input"
                      placeholder="Misal: Tugas 1, Praktik, Kuis, Proyek..."
                      value={dgColForm.title}
                      onChange={(e) => setDgColForm((p) => ({ ...p, title: e.target.value }))}
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="field">
                      <label className="label">Kategori</label>
                      <select
                        className="select"
                        value={dgColForm.category}
                        onChange={(e) => setDgColForm((p) => ({ ...p, category: e.target.value }))}
                      >
                        {DAILY_GRADE_CATEGORIES.map((c) => (
                          <option key={c.code} value={c.code}>{c.label}</option>
                        ))}
                      </select>
                    </div>
                    <div className="field">
                      <label className="label">Tanggal Penilaian</label>
                      <input
                        type="date"
                        className="input"
                        value={dgColForm.assessment_date}
                        onChange={(e) => setDgColForm((p) => ({ ...p, assessment_date: e.target.value }))}
                      />
                    </div>
                  </div>
                  <div className="field">
                    <label className="label">Skor Maksimal</label>
                    <input
                      type="number"
                      min="1"
                      max="1000"
                      className="input"
                      value={dgColForm.max_score}
                      onChange={(e) => setDgColForm((p) => ({ ...p, max_score: e.target.value }))}
                    />
                  </div>
                  <div className="field">
                    <label className="label">Keterangan (Opsional)</label>
                    <input
                      type="text"
                      className="input"
                      placeholder="Deskripsi singkat tugas / praktik..."
                      value={dgColForm.notes}
                      onChange={(e) => setDgColForm((p) => ({ ...p, notes: e.target.value }))}
                    />
                  </div>
                </div>
                <div className="modal-foot">
                  <Button type="button" variant="secondary" disabled={dgColSaving} onClick={() => setIsDgColModalOpen(false)}>
                    Batal
                  </Button>
                  <Button type="submit" variant="primary" loading={dgColSaving}>
                    {editingDgCol ? 'Simpan Perubahan' : 'Buat Kolom'}
                  </Button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {isCameraModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="modal-overlay" style={{ zIndex: 1200 }} onMouseDown={(e) => { if (e.target === e.currentTarget) handleCloseCameraModal(); }}>
            <div role="dialog" aria-modal="true" className="modal modal-lg">
              <div className="modal-head">
                <span>Ambil Foto Bukti Mengajar</span>
                <Button type="button" variant="ghost" size="sm" className="btn-icon" aria-label="Tutup kamera" onClick={handleCloseCameraModal}>
                  <X size={16} weight="duotone" />
                </Button>
              </div>
              <div className="modal-body space-y-3">
                {cameraError && (
                  <div className="alert alert-danger text-sm">{cameraError}</div>
                )}
                <div className="overflow-hidden rounded-[12px] border border-[#E3E1F0] bg-[#1E1B3A]">
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    autoPlay
                    className="block w-full max-h-[60vh] object-contain mx-auto"
                  />
                </div>
              </div>
              <div className="modal-foot">
                <Button type="button" variant="secondary" startIcon={<ArrowsClockwise size={16} weight="bold" />} onClick={handleFlipCamera}>
                  Balik Kamera
                </Button>
                <Button type="button" variant="ghost" onClick={handleCloseCameraModal}>
                  Batal
                </Button>
                <Button type="button" variant="primary" startIcon={<Camera size={16} weight="fill" />} onClick={handleCapturePhoto}>
                  Jepret Foto
                </Button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {lightboxPhotoIndex !== null &&
        teachingPhotos[lightboxPhotoIndex] &&
        typeof document !== 'undefined' &&
        (() => {
          const activePhoto = teachingPhotos[lightboxPhotoIndex];
          return createPortal(
            <div
              className="modal-overlay"
              style={{ zIndex: 1200 }}
              onMouseDown={(e) => {
                if (e.target === e.currentTarget) setLightboxPhotoIndex(null);
              }}
            >
              <div role="dialog" aria-modal="true" className="modal modal-lg">
                <div className="modal-head">
                  <span>
                    Foto {lightboxPhotoIndex + 1} dari {teachingPhotos.length} ({formatJpRange(sessionStartPeriod, sessionEndPeriod)})
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="btn-icon"
                    aria-label="Tutup pratinjau"
                    onClick={() => setLightboxPhotoIndex(null)}
                  >
                    <X size={16} weight="duotone" />
                  </Button>
                </div>
                <div className="modal-body space-y-2 text-center">
                  <img
                    src={activePhoto.data}
                    alt={`Foto bukti mengajar ${lightboxPhotoIndex + 1} ukuran penuh`}
                    className="max-h-[70vh] w-auto mx-auto rounded-[10px] border border-[#E3E1F0]"
                  />
                  {activePhoto.taken_at && (
                    <p className="text-xs text-[#5F5B78] m-0">
                      Diambil: {formatDateTimeId(activePhoto.taken_at)}
                    </p>
                  )}
                </div>
                <div className="modal-foot">
                  {teachingPhotos.length > 1 && (
                    <>
                      <Button
                        type="button"
                        variant="secondary"
                        disabled={lightboxPhotoIndex <= 0}
                        onClick={() => setLightboxPhotoIndex((i) => Math.max(0, (i ?? 0) - 1))}
                      >
                        Sebelumnya
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        disabled={lightboxPhotoIndex >= teachingPhotos.length - 1}
                        onClick={() =>
                          setLightboxPhotoIndex((i) =>
                            Math.min(teachingPhotos.length - 1, (i ?? 0) + 1)
                          )
                        }
                      >
                        Berikutnya
                      </Button>
                    </>
                  )}
                  <Button type="button" variant="primary" onClick={() => setLightboxPhotoIndex(null)}>
                    Tutup
                  </Button>
                </div>
              </div>
            </div>,
            document.body
          );
        })()}

      {isQrScannerOpen &&
        typeof document !== 'undefined' &&
        activeDetail?.journal &&
        createPortal(
          <div
            className="modal-overlay"
            style={{ zIndex: 1200 }}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) closeQrScannerModal();
            }}
          >
            <div role="dialog" aria-modal="true" aria-labelledby="qr-scanner-modal-title" className="modal modal-lg">
              <div className="modal-head">
                <div className="min-w-0">
                  <div id="qr-scanner-modal-title">Scan Barcode / QR Kehadiran Siswa</div>
                  <p className="modal-subtitle truncate">
                    Kelas {activeDetail.journal.class_name} · {activeDetail.journal.subject_name || activeDetail.journal.subject_code} ·{' '}
                    {formatJpRange(sessionStartPeriod, sessionEndPeriod) !== '-'
                      ? formatJpRange(sessionStartPeriod, sessionEndPeriod)
                      : formatJpRange(activeDetail.journal.period_number, activeDetail.journal.end_period_number)}{' '}
                    ({formatDateDdMmYyyy(activeDetail.journal.session_date)})
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeQrScannerModal}
                  className="btn btn-ghost btn-sm btn-icon shrink-0"
                  aria-label="Tutup scanner"
                >
                  <X size={18} weight="bold" aria-hidden="true" />
                </button>
              </div>
              <div className="modal-body space-y-4">
                <div className="alert alert-info text-xs">
                  <Info size={16} weight="duotone" className="shrink-0" aria-hidden="true" />
                  <span>
                    Arahkan kamera ke <strong>Kartu QR / Barcode Siswa</strong> resmi dari Admin, upload foto kartu QR, atau gunakan <strong>Scanner USB / ketik NISN</strong>.
                  </span>
                </div>

                <QRViewfinder
                  isScanning={isQrScannerOpen}
                  feedbackState={qrScanFeedback}
                  statusMessage={qrScanStatusMsg}
                  onScan={handleModalQrScan}
                />

                {qrScanRecentLogs.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-bold uppercase tracking-wide text-[#5F5B78]">
                      Siswa Berhasil Di-scan pada Sesi Ini ({qrScanRecentLogs.length})
                    </div>
                    <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                      {qrScanRecentLogs.map((log) => (
                        <div
                          key={log.key}
                          className="flex items-center justify-between gap-2 rounded-lg border border-[#E3E1F0] bg-[#F3F2FC] px-3 py-2 text-xs"
                        >
                          <span className="font-semibold text-[#1E1B3A] truncate">{log.label}</span>
                          <span className="text-[#5F5B78] tabular-nums shrink-0">{log.time}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <div className="modal-foot">
                <Button type="button" variant="primary" onClick={closeQrScannerModal}>
                  Selesai
                </Button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {deleteDgColTarget &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="modal-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget && !deletingDgCol) setDeleteDgColTarget(null); }}>
            <div role="dialog" aria-modal="true" className="modal modal-sm">
              <div className="modal-head">
                <span>Hapus Kolom Penilaian?</span>
              </div>
              <div className="modal-body">
                <p className="m-0">
                  Kolom <strong>{deleteDgColTarget.title}</strong> beserta seluruh nilai siswa di dalamnya akan dihapus permanen.
                </p>
              </div>
              <div className="modal-foot">
                <Button type="button" variant="secondary" disabled={deletingDgCol} onClick={() => setDeleteDgColTarget(null)}>
                  Batal
                </Button>
                <Button type="button" variant="danger" loading={deletingDgCol} onClick={handleConfirmDeleteDgCol}>
                  Ya, Hapus
                </Button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

export default function PresensiJurnalPage() {
  return (
    <AppShell>
      <Suspense
        fallback={
          <div className="page">
            <div className="empty">Memuat halaman presensi &amp; jurnal mengajar...</div>
          </div>
        }
      >
        <PresensiJurnalContent />
      </Suspense>
    </AppShell>
  );
}
