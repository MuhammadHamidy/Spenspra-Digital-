'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle,
  DownloadSimple,
  Paperclip,
  PaperPlaneRight,
  Plus,
  Sparkle,
  Trash,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import { kurikulumApi } from '@/lib/kurikulumApi';
import PaketSklAtpPanel from '@/components/kurikulum/PaketSklAtpPanel';
import ModulAjarSectionsPanel from '@/components/kurikulum/ModulAjarSectionsPanel';

/* Token warna PRD:
 * primary #5B4BA8 | hover #4A3C8F | soft #EDEAF9 | bg #F3F2FC
 * surface #FFFFFF | border #E3E1F0 | text #1E1B3A | muted #5F5B78
 */
const T = {
  primary: '#5B4BA8',
  hover: '#4A3C8F',
  soft: '#EDEAF9',
  bg: '#F3F2FC',
  surface: '#FFFFFF',
  border: '#E3E1F0',
  text: '#1E1B3A',
  muted: '#5F5B78',
  success: '#12714A',
  successSoft: '#E4F4EC',
  warning: '#8F5300',
  warningSoft: '#FFF1DB',
  danger: '#C4161C',
  dangerSoft: '#FCE8E9',
};

const CARD_STYLE = {
  background: T.surface,
  border: `1px solid ${T.border}`,
  borderRadius: '12px',
  boxShadow: '0 1px 3px rgba(30, 27, 58, 0.06)',
};

const DOC_TYPES = [
  { key: 'PAKET_PERANGKAT', label: 'Paket 9 Dokumen' },
  { key: 'MODUL_AJAR', label: 'Modul Ajar / RPP' },
  { key: 'LKPD', label: 'LKPD' },
];

function gradeToRoman(g) {
  const s = String(g || '').trim();
  if (s === '7') return 'VII';
  if (s === '8') return 'VIII';
  if (s === '9') return 'IX';
  return s || 'VII';
}

const STAGE_META = {
  obrolan: { label: 'Obrolan', bg: T.soft, color: T.primary, cta: 'Buat Rancangan' },
  draf: { label: 'Draf', bg: T.warningSoft, color: T.warning, cta: 'Setujui Rancangan' },
  disetujui: { label: 'Disetujui Guru', bg: T.successSoft, color: T.success, cta: 'Buat Dokumen' },
  dibuat: { label: 'Paket Dibuat', bg: T.successSoft, color: T.success, cta: 'Buat Versi Baru' },
  perlu_dibuat_ulang: { label: 'Perlu Dibuat Ulang', bg: T.warningSoft, color: T.warning, cta: 'Setujui Ulang' },
  final: { label: 'Final (Menunggu TTD Kepsek)', bg: T.soft, color: T.primary, cta: 'Simpan ke Folder' },
  tersimpan: { label: 'Tersimpan', bg: T.successSoft, color: T.success, cta: 'Buat Versi Baru' },
};

function sanitizeFileSegment(v) {
  return (
    String(v || 'Topik')
      .replace(/[\\/:*?"<>|]+/g, ' ')
      .trim()
      .slice(0, 40) || 'Topik'
  );
}

function emptyDraft({ docType, teacherName, teacherNip, academicYear, semester }) {
  return {
    doc_type: docType || 'MODUL_AJAR',
    title: docType === 'LKPD' ? 'LKPD Baru' : 'Modul Ajar Baru',
    version: 1,
    identitas: {
      sekolah: 'SMP Negeri 1 Prambon',
      guru: teacherName || 'Bapak/Ibu Guru',
      nip: teacherNip || '',
      mapel: '',
      mapel_kode: '',
      tingkat: '',
      rombel: '',
      fase: 'Fase D',
      tahun: (academicYear || '2026/2027').replace(/\//g, '-'),
      semester: String(semester || 'GANJIL').toUpperCase() === 'GENAP' ? 'Genap' : 'Ganjil',
      jp: '',
      topik: '',
      target_siswa: 'Peserta Didik Reguler/Tipikal',
    },
    cp: { status: 'empty', ref: '', text: '', elemen: '' },
    tujuan: '',
    komponen: { model: '', metode: '', pendekatan: '', materi_esensial: '' },
    pertemuan: [],
    asesmen: { diagnostik: '', formatif: '', sumatif: '', rubrik_ringkas: '' },
    lkpd: { judul: '', bacaan: '', petunjuk: '', tugas: '', refleksi: '' },
    pengesahan: {
      kepsek_nama: '',
      kepsek_nip: '',
      status_kepsek: 'Menunggu persetujuan & TTD Kepala Sekolah sebelum tampil di Jurnal Presensi',
    },
  };
}

function MissingBadge() {
  return (
    <span
      className="inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded-full shrink-0"
      style={{ background: T.warningSoft, color: T.warning }}
    >
      Belum diisi
    </span>
  );
}

function ReadyBadge({ label = 'Terisi' }) {
  return (
    <span
      className="inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded-full shrink-0"
      style={{ background: T.successSoft, color: T.success }}
    >
      {label}
    </span>
  );
}

function SectionCard({ title, subtitle, filled, badge, children }) {
  return (
    <section className="p-4 sm:p-5 space-y-3" style={CARD_STYLE}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold m-0 leading-snug" style={{ color: T.text }}>
            {title}
          </h3>
          {subtitle && (
            <p className="text-xs m-0 mt-0.5" style={{ color: T.muted }}>
              {subtitle}
            </p>
          )}
        </div>
        {badge || (filled ? <ReadyBadge /> : <MissingBadge />)}
      </div>
      {children}
    </section>
  );
}

export default function PerangkatTwoPaneWorkspace({
  editingId,
  currentUser,
  teachingContext,
  academicYear,
  semester,
  quota,
  docForm,
  onRefreshQuota,
  onBack,
}) {
  const teacherName =
    teachingContext?.teacher_name ||
    currentUser?.fullName ||
    currentUser?.full_name ||
    currentUser?.name ||
    'Bapak/Ibu Guru';
  const teacherNip =
    teachingContext?.master_defaults?.['master:nip_guru'] ||
    currentUser?.nimNip ||
    currentUser?.nip ||
    '';

  const storageKey = `spenspra_assistant_session_${editingId || 'new'}`;

  const [sessionId, setSessionId] = useState('');
  const [documentId, setDocumentId] = useState(editingId || '');
  const [docType, setDocType] = useState(docForm?.doc_type === 'LKPD' ? 'LKPD' : 'MODUL_AJAR');
  const [stage, setStage] = useState('obrolan');
  const [principalStatus, setPrincipalStatus] = useState('');
  const [principalSignatureCode, setPrincipalSignatureCode] = useState('');
  const [principalNote, setPrincipalNote] = useState('');
  const [serverFolderPath, setServerFolderPath] = useState('');
  const [versions, setVersions] = useState([]);
  const [packages, setPackages] = useState([]);
  const [modulValidation, setModulValidation] = useState(null);
  const [sectionBusy, setSectionBusy] = useState('');
  const [downloadingKey, setDownloadingKey] = useState('');
  const [showA4Preview, setShowA4Preview] = useState(false);
  const [workflowBusy, setWorkflowBusy] = useState(false);
  const [revisionNoteInput, setRevisionNoteInput] = useState('');
  const [draft, setDraft] = useState(() =>
    emptyDraft({
      docType: docForm?.doc_type === 'LKPD' ? 'LKPD' : 'MODUL_AJAR',
      teacherName,
      teacherNip,
      academicYear,
      semester,
    })
  );
  const [messages, setMessages] = useState([]);
  const [turnsUsed, setTurnsUsed] = useState(0);
  const [maxTurns, setMaxTurns] = useState(25);
  const [liveQuota, setLiveQuota] = useState(quota || null);

  const [loadingSession, setLoadingSession] = useState(true);
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState('');
  const [quotaExceededMsg, setQuotaExceededMsg] = useState('');
  const [saveState, setSaveState] = useState(''); // '' | 'saving' | 'saved' | 'error'
  const [notice, setNotice] = useState(null);
  const [mobileTab, setMobileTab] = useState('obrolan');
  const [expandChat, setExpandChat] = useState(false);
  const [useWebSearch, setUseWebSearch] = useState(false);

  const [inputText, setInputText] = useState('');
  const [attachedFile, setAttachedFile] = useState(null); // { name, text }
  const [lastFailedSend, setLastFailedSend] = useState(null);

  const fileInputRef = useRef(null);
  const messagesEndRef = useRef(null);
  const saveTimerRef = useRef(null);
  const hydratedRef = useRef(false);

  const applySessionPayload = useCallback((data) => {
    if (!data) return;
    setSessionId(data.session_id || '');
    if (data.document_id !== undefined) setDocumentId(data.document_id || '');
    if (data.doc_type) {
      const normalized =
        data.doc_type === 'LKPD'
          ? 'LKPD'
          : data.doc_type === 'PAKET_PERANGKAT'
            ? 'PAKET_PERANGKAT'
            : 'MODUL_AJAR';
      setDocType(normalized);
    }
    if (data.stage) {
      setStage(data.stage);
      if (data.stage === 'final' || data.stage === 'tersimpan') setShowA4Preview(true);
    }
    if (data.principal_status !== undefined) setPrincipalStatus(data.principal_status || '');
    if (data.principal_signature_code !== undefined) setPrincipalSignatureCode(data.principal_signature_code || '');
    if (data.principal_note !== undefined) setPrincipalNote(data.principal_note || '');
    if (data.folder_path) setServerFolderPath(data.folder_path);
    setVersions(Array.isArray(data.versions) ? data.versions : []);
    setPackages(Array.isArray(data.packages) ? data.packages : []);
    setModulValidation(data.modul_validation || null);
    if (data.draft) {
      setDraft({
        ...data.draft,
        version: data.version || data.draft.version || 1,
        pertemuan: Array.isArray(data.draft.pertemuan) ? data.draft.pertemuan : [],
      });
    }
    if (Array.isArray(data.messages)) setMessages(data.messages);
    if (typeof data.turns_used === 'number') setTurnsUsed(data.turns_used);
    if (typeof data.max_turns === 'number') setMaxTurns(data.max_turns);
    if (data.quota) setLiveQuota(data.quota);
  }, []);

  const myTeaching = useMemo(
    () => (Array.isArray(teachingContext?.my_teaching) ? teachingContext.my_teaching : []),
    [teachingContext?.my_teaching]
  );

  const assignmentSubjects = useMemo(() => {
    const map = new Map();
    myTeaching.forEach((mt) => {
      const code = String(mt.subject_code || '').trim();
      const name = String(mt.subject_name || code).trim();
      if (!name) return;
      const key = code || name;
      if (!map.has(key)) map.set(key, { code, name });
    });
    return Array.from(map.values());
  }, [myTeaching]);

  const assignmentGrades = useMemo(() => {
    const selectedCode = String(draft.identitas?.mapel_kode || '').trim().toUpperCase();
    const selectedName = String(draft.identitas?.mapel || '').trim().toLowerCase();
    const filtered = myTeaching.filter((mt) => {
      if (!selectedCode && !selectedName) return false;
      const mc = String(mt.subject_code || '').trim().toUpperCase();
      const mn = String(mt.subject_name || '').trim().toLowerCase();
      return (selectedCode && mc === selectedCode) || (selectedName && mn === selectedName);
    });
    const seen = new Set();
    const out = [];
    filtered.forEach((mt) => {
      const g = String(mt.grade_level || '').trim();
      if (g && !seen.has(g)) {
        seen.add(g);
        out.push({ grade: g, weekly_jp: mt.weekly_jp || 0, class_names: mt.class_names || [] });
      }
    });
    return out;
  }, [myTeaching, draft.identitas?.mapel_kode, draft.identitas?.mapel]);

  const assignmentRombels = useMemo(() => {
    const g = String(draft.identitas?.tingkat || '').trim();
    const match = assignmentGrades.find((x) => x.grade === g);
    return Array.isArray(match?.class_names) ? match.class_names : [];
  }, [assignmentGrades, draft.identitas?.tingkat]);

  const applyServerIdentityAndMeta = useCallback((data) => {
    if (!data) return;
    if (data.stage) setStage(data.stage);
    if (data.folder_path !== undefined) setServerFolderPath(data.folder_path || '');
    if (data.modul_validation !== undefined) setModulValidation(data.modul_validation || null);
    if (data.draft) {
      setDraft((prev) => ({
        ...prev,
        ...data.draft,
        version: data.version || data.draft.version || prev.version || 1,
        pertemuan: Array.isArray(data.draft.pertemuan) ? data.draft.pertemuan : prev.pertemuan,
      }));
    }
  }, []);

  const syncSelectionNow = useCallback(
    async (nextDraft) => {
      if (!sessionId || !hydratedRef.current) return;
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      setSaveState('saving');
      setDraft(nextDraft);
      try {
        const res = await kurikulumApi.saveAssistantDraft(sessionId, { draft: nextDraft });
        if (res?.success && res.data) {
          applyServerIdentityAndMeta(res.data);
          setSaveState('saved');
        } else {
          setSaveState('error');
        }
      } catch {
        setSaveState('error');
      }
    },
    [applyServerIdentityAndMeta, sessionId]
  );

  const handleSelectSubject = (codeOrName) => {
    const subj = assignmentSubjects.find(
      (s) => s.code === codeOrName || s.name === codeOrName
    );
    if (!subj) return;
    const firstMatch = myTeaching.find(
      (mt) =>
        (subj.code && String(mt.subject_code || '').toUpperCase() === subj.code.toUpperCase()) ||
        String(mt.subject_name || '').toLowerCase() === subj.name.toLowerCase()
    );
    const nextGrade = String(firstMatch?.grade_level || '').trim();
    const rombelList = Array.isArray(firstMatch?.class_names) ? firstMatch.class_names : [];
    const nextDraft = {
      ...draft,
      jp_per_week: Number(firstMatch?.weekly_jp) || 0,
      identitas: {
        ...draft.identitas,
        mapel_kode: subj.code,
        mapel: subj.name,
        tingkat: nextGrade,
        rombel: rombelList.join(', '),
      },
    };
    syncSelectionNow(nextDraft);
  };

  const handleSelectGrade = (nextGrade) => {
    const gradeMeta = assignmentGrades.find((g) => g.grade === nextGrade);
    const rombelList = Array.isArray(gradeMeta?.class_names) ? gradeMeta.class_names : [];
    const nextDraft = {
      ...draft,
      jp_per_week: Number(gradeMeta?.weekly_jp) || draft.jp_per_week || 0,
      identitas: {
        ...draft.identitas,
        tingkat: nextGrade,
        rombel: rombelList.join(', '),
      },
    };
    syncSelectionNow(nextDraft);
  };

  const handleSelectRombel = (nextRombel) => {
    const nextDraft = {
      ...draft,
      identitas: {
        ...draft.identitas,
        rombel: nextRombel,
      },
    };
    syncSelectionNow(nextDraft);
  };

  const initSession = useCallback(
    async (forceNew = false, targetDocType = '') => {
      setLoadingSession(true);
      setChatError('');
      setQuotaExceededMsg('');
      hydratedRef.current = false;
      try {
        if (!forceNew && typeof window !== 'undefined') {
          const cachedId = sessionStorage.getItem(storageKey);
          if (cachedId) {
            const existing = await kurikulumApi.getAssistantSession(cachedId);
            if (existing?.success && existing.data?.session_id) {
              applySessionPayload(existing.data);
              hydratedRef.current = true;
              setLoadingSession(false);
              return;
            }
          }
          if (editingId) {
            const listRes = await kurikulumApi.listAssistantSessions({ documentId: editingId });
            const first = Array.isArray(listRes?.data) ? listRes.data[0] : null;
            if (first?.session_id) {
              sessionStorage.setItem(storageKey, first.session_id);
              applySessionPayload(first);
              hydratedRef.current = true;
              setLoadingSession(false);
              return;
            }
          }
        }

        const firstAssign = myTeaching[0] || null;
        const createRes = await kurikulumApi.createAssistantSession({
          document_id: editingId || undefined,
          doc_type: targetDocType || docType,
          academic_year: academicYear || '',
          semester: semester || '',
          mapel: docForm?.subject_name || firstAssign?.subject_name || '',
          mapel_kode: docForm?.subject_code || firstAssign?.subject_code || '',
          tingkat: docForm?.grade_level || firstAssign?.grade_level || '',
          rombel: Array.isArray(firstAssign?.class_names) ? firstAssign.class_names.join(', ') : '',
        });
        if (createRes?.success && createRes.data?.session_id) {
          if (typeof window !== 'undefined') {
            sessionStorage.setItem(storageKey, createRes.data.session_id);
          }
          applySessionPayload(createRes.data);
          hydratedRef.current = true;
        } else {
          setChatError(createRes?.error?.message || 'Tidak dapat memulai sesi obrolan saat ini.');
        }
      } catch (err) {
        setChatError(err?.message || 'Koneksi ke server perangkat ajar terganggu.');
      } finally {
        setLoadingSession(false);
      }
    },
    [academicYear, applySessionPayload, docForm?.grade_level, docForm?.subject_code, docForm?.subject_name, docType, editingId, myTeaching, semester, storageKey]
  );

  useEffect(() => {
    initSession(false);
  }, [initSession]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, sending]);

  const scheduleAutoSave = useCallback(
    (nextDraft) => {
      if (!sessionId || !hydratedRef.current) return;
      setSaveState('saving');
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(async () => {
        try {
          const res = await kurikulumApi.saveAssistantDraft(sessionId, { draft: nextDraft });
          if (res?.success && res.data) {
            if (res.data.folder_path !== undefined) {
              setServerFolderPath(res.data.folder_path || '');
            }
            if (res.data.stage) setStage(res.data.stage);
            if (res.data.draft) {
              setDraft((prev) => ({
                ...prev,
                cp: res.data.draft.cp || prev.cp,
                cp_needs_review: Boolean(res.data.draft.cp_needs_review),
                jp_per_week: res.data.draft.jp_per_week ?? prev.jp_per_week,
                effective_weeks: res.data.draft.effective_weeks ?? prev.effective_weeks,
                identitas: {
                  ...prev.identitas,
                  mapel_kode: res.data.draft.identitas?.mapel_kode || prev.identitas.mapel_kode,
                  rombel: res.data.draft.identitas?.rombel ?? prev.identitas.rombel,
                },
              }));
            }
            setSaveState('saved');
          } else {
            setSaveState('error');
          }
        } catch {
          setSaveState('error');
        }
      }, 900);
    },
    [sessionId]
  );

  useEffect(() => () => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
  }, []);

  const mutateDraft = (updater) => {
    setDraft((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      scheduleAutoSave(next);
      return next;
    });
  };

  const handleSendChat = async (textToSend, { generateDraft = false, forceWebSearch = false } = {}) => {
    const cleanText = String(textToSend || '').trim();
    if (!sessionId || sending) return;
    if (!cleanText && !generateDraft) return;

    const searchFlag = !generateDraft && (forceWebSearch || useWebSearch);
    setSending(true);
    setChatError('');
    setNotice(null);
    setLastFailedSend({ text: cleanText, generateDraft, forceWebSearch: searchFlag });

    try {
      const res = await kurikulumApi.sendAssistantChat(sessionId, {
        message: cleanText || 'Tolong susun rancangan lengkap berdasarkan obrolan kita.',
        attachment_name: attachedFile?.name || '',
        attachment_text: attachedFile?.text || '',
        generate_draft: generateDraft,
        use_web_search: searchFlag,
      });

      if (res?.success && res.data) {
        applySessionPayload(res.data);
        setInputText('');
        setAttachedFile(null);
        setUseWebSearch(false);
        setLastFailedSend(null);
        setQuotaExceededMsg('');
        onRefreshQuota?.();
        if (res.data.notice) {
          setNotice({ type: 'warning', text: res.data.notice });
        } else if (res.data.pending_proposal) {
          setNotice({
            type: 'info',
            text: 'Asisten memberi usulan perubahan. Tinjau lalu tekan "Pakai usulan ini" untuk menerapkannya.',
          });
        }
        if (generateDraft) {
          setMobileTab('obrolan');
        }
      } else {
        const code = String(res?.error?.code || '').toUpperCase();
        const msg = res?.error?.message || 'Asisten sedang tidak dapat dihubungi.';
        if (code.includes('QUOTA') || code === 'HTTP_429') {
          setQuotaExceededMsg(msg);
        } else {
          setChatError(msg);
        }
      }
    } catch (err) {
      setChatError(err?.message || 'Gagal mengirim pesan ke asisten.');
    } finally {
      setSending(false);
    }
  };

  const latestAiQuickReplies = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].role === 'ai' && Array.isArray(messages[i].pilihan_cepat)) {
        return messages[i].pilihan_cepat;
      }
    }
    return [];
  }, [messages]);

  const handleApplyProposal = async (messageId) => {
    if (!sessionId || !messageId || workflowBusy) return;
    setWorkflowBusy(true);
    setNotice(null);
    try {
      const res = await kurikulumApi.applyAssistantProposal(sessionId, messageId);
      if (res?.success && res.data) {
        applySessionPayload(res.data);
        const report = res.data.apply_report;
        setNotice({
          type: report?.partial ? 'warning' : 'success',
          text: report?.summary_message || 'Usulan diterapkan ke rancangan.',
        });
        setMobileTab('rancangan');
      } else {
        setNotice({ type: 'warning', text: res?.error?.message || 'Gagal menerapkan usulan.' });
      }
    } catch (err) {
      setNotice({ type: 'warning', text: err?.message || 'Gagal menghubungi server.' });
    } finally {
      setWorkflowBusy(false);
    }
  };

  const handleDismissProposal = async (messageId) => {
    if (!sessionId || !messageId || workflowBusy) return;
    setWorkflowBusy(true);
    try {
      const res = await kurikulumApi.dismissAssistantProposal(sessionId, messageId);
      if (res?.success && res.data) {
        applySessionPayload(res.data);
      }
    } finally {
      setWorkflowBusy(false);
    }
  };

  const isCPUnavailable = draft.cp?.status !== 'found' || Boolean(draft.cp_needs_review);
  const isCalendarMissing = docType === 'PAKET_PERANGKAT' && (Number(draft.effective_weeks) || 0) <= 0;

  const missingRequired = useMemo(() => {
    const missing = [];
    if (!draft.identitas?.mapel || !draft.identitas?.tingkat) missing.push('Mata pelajaran & kelas');
    if (isCPUnavailable) missing.push('CP resmi belum tersedia atau belum terverifikasi');
    if (docType === 'PAKET_PERANGKAT') {
      if ((Number(draft.effective_weeks) || 0) <= 0) {
        missing.push('Kalender pendidikan belum diatur admin (minggu efektif = 0)');
      }
      if (!Array.isArray(draft.skl_rows) || draft.skl_rows.length === 0) missing.push('Baris Analisis SKL');
      if (!Array.isArray(draft.atp_rows) || draft.atp_rows.length === 0) missing.push('Baris ATP');
      const eff = (Number(draft.effective_weeks) || 0) * (Number(draft.jp_per_week) || 0);
      const allocSum =
        (draft.atp_rows || []).reduce((acc, r) => acc + (Number(r.total_jp) || 0), 0) +
        (Number(draft.reserve_jp) || 0);
      if (eff <= 0 || allocSum !== eff) {
        missing.push('Alokasi JP belum cocok dengan JP efektif semester');
      }
      return missing;
    }
    if (!draft.identitas?.topik) missing.push('Topik materi');
    if (!String(draft.tujuan || '').trim()) missing.push('Tujuan pembelajaran');
    if (docType === 'MODUL_AJAR') {
      if (!String(draft.komponen?.model || '').trim()) missing.push('Model pembelajaran');
      if (!Array.isArray(draft.pertemuan) || draft.pertemuan.length === 0) missing.push('Daftar pertemuan');
      if (!String(draft.asesmen?.formatif || '').trim() && !String(draft.asesmen?.sumatif || '').trim()) {
        missing.push('Asesmen');
      }
    } else {
      if (!String(draft.lkpd?.judul || '').trim()) missing.push('Judul LKPD');
      if (!String(draft.lkpd?.petunjuk || '').trim() || !String(draft.lkpd?.tugas || '').trim()) {
        missing.push('Petunjuk & tugas LKPD');
      }
    }
    return missing;
  }, [draft, docType, isCPUnavailable]);

  const folderPath = useMemo(() => {
    const mapel = sanitizeFileSegment(draft.identitas?.mapel || 'Umum');
    const year = draft.identitas?.tahun || '2026-2027';
    const sem = draft.identitas?.semester || 'Ganjil';
    const ver = draft.version || 1;
    if (docType === 'PAKET_PERANGKAT') {
      return `Perangkat Ajar / ${year} / ${sem} / ${mapel} / Kelas ${gradeToRoman(draft.identitas?.tingkat)} / v${ver}`;
    }
    const typeName = docType === 'LKPD' ? 'LKPD' : 'Modul Ajar';
    const kelas = draft.identitas?.tingkat ? `Kelas ${draft.identitas.tingkat}` : 'Kelas 7';
    const topik = sanitizeFileSegment(draft.identitas?.topik || 'Rancangan');
    return `Perangkat Ajar / ${year} / ${sem} / ${mapel} / ${kelas} / ${typeName} - ${topik} - v${ver}`;
  }, [docType, draft]);

  const stageMeta = STAGE_META[stage] || STAGE_META.obrolan;
  const isLocked = stage === 'final' || stage === 'tersimpan';
  const isQuotaBlocked = Boolean(quotaExceededMsg);
  const canApprove = (stage === 'draf' || stage === 'perlu_dibuat_ulang') && missingRequired.length === 0;
  const isPrimaryActionBlocked =
    (stage === 'draf' || stage === 'perlu_dibuat_ulang')
      ? !canApprove
      : stage === 'disetujui'
        ? isCPUnavailable || isCalendarMissing
        : false;
  const quotaRemaining = liveQuota?.monthly?.remaining_points ?? quota?.monthly?.remaining_points ?? 0;
  const quotaLimit = liveQuota?.monthly?.limit_points ?? quota?.monthly?.limit_points ?? 400;
  const effectiveFolderPath = serverFolderPath || folderPath;
  const userRole = String(currentUser?.role || currentUser?.roleName || currentUser?.role_name || '').toUpperCase();
  const canPrincipalApprove =
    userRole.includes('KEPALA') || userRole === 'ADMIN' || userRole === 'SUPER_ADMIN';

  const handlePrimaryAction = async () => {
    if (!sessionId || workflowBusy) return;
    setNotice(null);
    if (stage === 'obrolan') {
      await handleSendChat('Tolong susun rancangan lengkap berdasarkan obrolan kita.', {
        generateDraft: true,
      });
      return;
    }

    setWorkflowBusy(true);
    try {
      let res = null;
      let successMsg = '';
      if (stage === 'draf' || stage === 'perlu_dibuat_ulang') {
        res = await kurikulumApi.approveAssistantSession(sessionId);
        successMsg =
          docType === 'PAKET_PERANGKAT'
            ? 'Rancangan paket disetujui. Klik "Buat Paket 9 Dokumen" untuk menghasilkan seluruh berkas.'
            : 'Rancangan disetujui oleh guru. Klik "Buat Dokumen" untuk membuka pratinjau A4.';
      } else if (stage === 'disetujui' && docType === 'PAKET_PERANGKAT') {
        res = await kurikulumApi.generateAssistantPackage(sessionId);
        successMsg = 'Paket 9 dokumen perangkat ajar berhasil dibuat dan disimpan berversi.';
      } else if (stage === 'disetujui') {
        res = await kurikulumApi.finalizeAssistantSession(sessionId);
        successMsg = 'Dokumen final siap ditinjau dalam format A4 sebelum disimpan ke folder.';
      } else if (stage === 'final') {
        res = await kurikulumApi.saveAssistantSession(sessionId);
        successMsg =
          docType === 'LKPD'
            ? 'LKPD berhasil disimpan ke folder sekolah.'
            : 'Modul Ajar berhasil disimpan & masuk antrean persetujuan / TTD Kepala Sekolah.';
      } else if (stage === 'tersimpan' || stage === 'dibuat') {
        res = await kurikulumApi.createNewAssistantVersion(sessionId);
        setShowA4Preview(false);
        successMsg = 'Versi baru berhasil dibuat. Versi sebelumnya tetap tersimpan aman.';
      }

      if (res?.success && res.data) {
        applySessionPayload(res.data);
        setNotice({ type: 'success', text: successMsg });
      } else {
        setNotice({
          type: 'warning',
          text: res?.error?.message || 'Tidak dapat memproses perpindahan status dokumen.',
        });
      }
    } catch (err) {
      setNotice({ type: 'warning', text: err?.message || 'Gagal menghubungi server.' });
    } finally {
      setWorkflowBusy(false);
    }
  };

  const handlePrincipalDecision = async (decision) => {
    if (!documentId || workflowBusy) return;
    setWorkflowBusy(true);
    setNotice(null);
    try {
      const res = await kurikulumApi.reviewPrincipalApproval(documentId, {
        decision,
        note: revisionNoteInput.trim(),
      });
      if (res?.success) {
        const refreshed = await kurikulumApi.getAssistantSession(sessionId);
        if (refreshed?.success && refreshed.data) {
          applySessionPayload(refreshed.data);
        }
        setRevisionNoteInput('');
        setNotice({
          type: 'success',
          text:
            decision === 'APPROVED'
              ? 'Modul Ajar berhasil disetujui & ditandatangani Kepala Sekolah.'
              : 'Catatan revisi dikirim kembali ke guru.',
        });
      } else {
        setNotice({ type: 'warning', text: res?.error?.message || 'Gagal menyimpan keputusan pengesahan.' });
      }
    } catch (err) {
      setNotice({ type: 'warning', text: err?.message || 'Gagal menghubungi server.' });
    } finally {
      setWorkflowBusy(false);
    }
  };

  const handleCreateModulFromATP = async (atpRow) => {
    if (!sessionId || !atpRow?.id || workflowBusy) return;
    setWorkflowBusy(true);
    setNotice(null);
    try {
      const res = await kurikulumApi.createModulFromATP({
        package_session_id: sessionId,
        atp_row_id: atpRow.id,
      });
      if (res?.success && res.data?.session_id) {
        if (typeof window !== 'undefined') {
          sessionStorage.setItem(storageKey, res.data.session_id);
        }
        applySessionPayload(res.data);
        setNotice({
          type: 'success',
          text: `Modul Ajar untuk "${atpRow.materi}" berhasil dibuat dari baris ATP.`,
        });
      } else {
        setNotice({
          type: 'warning',
          text: res?.error?.message || 'Gagal membuat Modul Ajar dari baris ATP.',
        });
      }
    } catch (err) {
      setNotice({ type: 'warning', text: err?.message || 'Gagal menghubungi server.' });
    } finally {
      setWorkflowBusy(false);
    }
  };

  const handleGenerateModulSection = async (section, meetingNumber = 0) => {
    if (!sessionId || sectionBusy) return;
    const busyKey = meetingNumber > 0 ? `${section}-${meetingNumber}` : section;
    setSectionBusy(busyKey);
    setNotice(null);
    try {
      const res = await kurikulumApi.generateModulSection(sessionId, {
        section,
        meeting_number: meetingNumber,
      });
      if (res?.success && res.data) {
        applySessionPayload(res.data);
        setNotice({
          type: 'success',
          text:
            meetingNumber > 0
              ? `Pertemuan ${meetingNumber} berhasil disusun tanpa mengubah bagian lain.`
              : `Bagian berhasil disusun tanpa mengubah bagian lain.`,
        });
      } else {
        setNotice({
          type: 'warning',
          text: res?.error?.message || 'Gagal menyusun bagian Modul Ajar.',
        });
      }
    } catch (err) {
      setNotice({ type: 'warning', text: err?.message || 'Gagal menghubungi server.' });
    } finally {
      setSectionBusy('');
    }
  };

  const handleDownloadPackageFile = async (packageId, targetDocType, fallbackName) => {
    if (!packageId || downloadingKey) return;
    const key = `pkg-${packageId}-${targetDocType}`;
    setDownloadingKey(key);
    setNotice(null);
    try {
      await kurikulumApi.downloadPackageFile(packageId, targetDocType, fallbackName);
      setNotice({
        type: 'success',
        text: targetDocType === 'ZIP' ? 'Paket 9 dokumen (ZIP) berhasil diunduh.' : `Berkas ${targetDocType} berhasil diunduh.`,
      });
    } catch (err) {
      setNotice({ type: 'warning', text: err?.message || 'Gagal mengunduh berkas paket.' });
    } finally {
      setDownloadingKey('');
    }
  };

  const handleDownloadVersion = async (targetDocId, ver, format) => {
    if (!targetDocId || downloadingKey) return;
    const key = `${targetDocId}-${ver}-${format}`;
    setDownloadingKey(key);
    setNotice(null);
    try {
      await kurikulumApi.downloadDocumentVersion(
        targetDocId,
        ver,
        format,
        draft.title || 'Perangkat_Ajar'
      );
      setNotice({
        type: 'success',
        text: `Berkas ${String(format).toUpperCase()} versi v${ver} berhasil diunduh.`,
      });
    } catch (err) {
      setNotice({ type: 'warning', text: err?.message || 'Gagal mengunduh berkas dokumen.' });
    } finally {
      setDownloadingKey('');
    }
  };

  const handleFileChange = (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.type.startsWith('text/') || /\.(txt|md|csv)$/i.test(f.name)) {
      const reader = new FileReader();
      reader.onload = () => {
        setAttachedFile({ name: f.name, text: String(reader.result || '').slice(0, 2500) });
      };
      reader.readAsText(f);
    } else {
      setAttachedFile({ name: f.name, text: '' });
    }
    setNotice({ type: 'info', text: `Bahan "${f.name}" dilampirkan untuk pesan berikutnya.` });
    e.target.value = '';
  };

  const addMeeting = () => {
    mutateDraft((prev) => {
      const nextNo = (prev.pertemuan?.length || 0) + 1;
      return {
        ...prev,
        identitas: { ...prev.identitas, jp: `${nextNo * 2} JP (${nextNo} Pertemuan × 2 JP)` },
        pertemuan: [
          ...(prev.pertemuan || []),
          { nomor: nextNo, jp: '2 JP', fokus: '', tujuan: '', materi: '', kegiatan: '', asesmen: '' },
        ],
      };
    });
  };

  const removeMeeting = (idx) => {
    mutateDraft((prev) => {
      const next = (prev.pertemuan || [])
        .filter((_, i) => i !== idx)
        .map((m, i) => ({ ...m, nomor: i + 1 }));
      return {
        ...prev,
        identitas: {
          ...prev.identitas,
          jp: next.length > 0 ? `${next.length * 2} JP (${next.length} Pertemuan × 2 JP)` : '',
        },
        pertemuan: next,
      };
    });
  };

  return (
    <div
      className="w-full max-w-[1360px] mx-auto px-4 sm:px-6 py-3 flex flex-col gap-3 lg:h-[calc(100dvh-64px)] lg:overflow-hidden print:h-auto print:overflow-visible"
      style={{ color: T.text, fontFamily: 'Poppins, system-ui, sans-serif' }}
    >
      {/* Header Atas */}
      <header className="p-3.5 sm:p-4 space-y-2.5 shrink-0" style={CARD_STYLE}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="btn btn-secondary btn-sm"
            >
              <ArrowLeft size={14} weight="bold" aria-hidden="true" />
              <span>Daftar</span>
            </button>

            <div
              className="inline-flex items-center p-0.5 rounded-lg"
              style={{ background: T.bg, border: `1px solid ${T.border}` }}
            >
              {DOC_TYPES.map((dt) => {
                const active = docType === dt.key;
                return (
                  <button
                    key={dt.key}
                    type="button"
                    disabled={loadingSession || sending}
                    onClick={() => {
                      if (active) return;
                      setDocType(dt.key);
                      initSession(true, dt.key);
                    }}
                    className="px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer transition-colors"
                    style={{
                      border: 0,
                      background: active ? T.surface : 'transparent',
                      color: active ? T.primary : T.muted,
                      boxShadow: active ? '0 1px 2px rgba(30,27,58,0.08)' : 'none',
                    }}
                  >
                    {dt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {saveState === 'saving' && (
              <span className="text-xs" style={{ color: T.muted }}>Menyimpan...</span>
            )}
            {saveState === 'saved' && (
              <span className="text-xs inline-flex items-center gap-1" style={{ color: T.success }}>
                <CheckCircle size={14} weight="duotone" /> Tersimpan otomatis
              </span>
            )}
            {saveState === 'error' && (
              <span className="text-xs" style={{ color: T.danger }}>Gagal menyimpan otomatis</span>
            )}

            <span
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium"
              style={{
                background: isQuotaBlocked ? T.dangerSoft : T.soft,
                color: isQuotaBlocked ? T.danger : T.primary,
              }}
            >
              <Sparkle size={14} weight="duotone" aria-hidden="true" />
              <span>
                {isQuotaBlocked
                  ? 'Jatah AI habis'
                  : `Sisa jatah: ${quotaRemaining}/${quotaLimit} poin`}
              </span>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold"
                style={{ background: stageMeta.bg, color: stageMeta.color }}
              >
                {stageMeta.label}
              </span>
              <span className="text-xs font-medium" style={{ color: T.muted }}>
                Versi v{draft.version || 1} · {turnsUsed}/{maxTurns} pesan sesi
              </span>
            </div>
            <input
              type="text"
              value={draft.title || ''}
              placeholder="Ketik judul perangkat ajar..."
              onChange={(e) => mutateDraft((p) => ({ ...p, title: e.target.value }))}
              aria-label="Judul dokumen perangkat ajar"
              className="input text-base sm:text-lg font-bold"
            />
          </div>

          <div className="flex flex-col items-end gap-1 shrink-0">
            <button
              type="button"
              onClick={handlePrimaryAction}
              disabled={loadingSession || sending || workflowBusy || isPrimaryActionBlocked}
              className="btn btn-primary"
            >
              {workflowBusy ? 'Memproses...' : sending && stage === 'obrolan' ? 'Menyusun...' : stageMeta.cta}
            </button>
            {isCalendarMissing ? (
              <span className="text-[11px] text-right" style={{ color: T.danger }}>
                Kalender belum diatur admin (minggu efektif = 0)
              </span>
            ) : isCPUnavailable && stage !== 'obrolan' ? (
              <span className="text-[11px] text-right" style={{ color: T.danger }}>
                CP belum tersedia — dokumen tidak dapat dibuat
              </span>
            ) : (stage === 'draf' || stage === 'perlu_dibuat_ulang') && missingRequired.length > 0 ? (
              <span className="text-[11px] text-right" style={{ color: T.warning }}>
                Lengkapi {missingRequired.length} bagian wajib agar bisa disetujui
              </span>
            ) : null}
          </div>
        </div>

        {notice && (
          <div
            role="status"
            className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg text-xs"
            style={{
              background:
                notice.type === 'success'
                  ? T.successSoft
                  : notice.type === 'warning'
                    ? T.warningSoft
                    : T.soft,
              color:
                notice.type === 'success'
                  ? T.success
                  : notice.type === 'warning'
                    ? T.warning
                    : T.primary,
            }}
          >
            <span>{notice.text}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="bg-transparent border-0 cursor-pointer p-0.5"
              style={{ color: 'inherit' }}
              aria-label="Tutup pemberitahuan"
            >
              <X size={14} weight="bold" />
            </button>
          </div>
        )}
      </header>

      {/* Tab Ponsel */}
      <div
        className="grid grid-cols-2 gap-1 p-1 rounded-xl lg:hidden shrink-0"
        style={{ background: T.surface, border: `1px solid ${T.border}` }}
      >
        <button
          type="button"
          onClick={() => setMobileTab('obrolan')}
          className="h-9 rounded-lg text-xs font-semibold border-0 cursor-pointer"
          style={{
            background: mobileTab === 'obrolan' ? T.soft : 'transparent',
            color: mobileTab === 'obrolan' ? T.primary : T.muted,
          }}
        >
          Obrolan
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('rancangan')}
          className="h-9 rounded-lg text-xs font-semibold border-0 cursor-pointer inline-flex items-center justify-center gap-1.5"
          style={{
            background: mobileTab === 'rancangan' ? T.soft : 'transparent',
            color: mobileTab === 'rancangan' ? T.primary : T.muted,
          }}
        >
          <span>Rancangan</span>
          {missingRequired.length > 0 && (
            <span
              className="px-1.5 py-0.5 rounded-full text-[10px]"
              style={{ background: T.warningSoft, color: T.warning }}
            >
              {missingRequired.length}
            </span>
          )}
        </button>
      </div>

      {/* Dua Panel Utama */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch flex-1 min-h-0">
        {/* PANEL KIRI: OBROLAN (50% default, dapat diperlebar penuh) */}
        <aside
          className={`${mobileTab === 'obrolan' ? 'flex' : 'hidden'} lg:flex ${expandChat ? 'lg:col-span-12' : 'lg:col-span-6'} flex-col overflow-hidden h-[calc(100dvh-220px)] min-h-[380px] lg:min-h-0 lg:h-full`}
          style={CARD_STYLE}
        >
          <div
            className="px-4 py-3 flex items-center justify-between gap-2 shrink-0"
            style={{ borderBottom: `1px solid ${T.border}` }}
          >
            <div className="min-w-0">
              <h2 className="text-[15px] font-semibold m-0" style={{ color: T.text }}>
                Asisten AI &amp; Pencarian Web
              </h2>
              <p className="text-xs m-0 mt-0.5" style={{ color: T.muted }}>
                Tanya apa saja. Rancangan hanya berubah jika Anda menekan &ldquo;Pakai usulan ini&rdquo;.
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setExpandChat((v) => !v)}
                className={`hidden lg:inline-flex btn btn-sm ${expandChat ? 'btn-primary' : 'btn-secondary'}`}
              >
                {expandChat ? '2 Panel' : 'Perlebar'}
              </button>
              <button
                type="button"
                onClick={() => initSession(true, docType)}
                disabled={loadingSession || sending}
                className="btn btn-secondary btn-sm shrink-0"
              >
                Sesi Baru
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3" style={{ background: '#FAF9FE' }}>
            {loadingSession ? (
              <div className="space-y-3">
                <div className="h-16 w-4/5 rounded-xl animate-pulse" style={{ background: T.soft }} />
                <div className="h-10 w-3/5 rounded-xl ml-auto animate-pulse" style={{ background: T.border }} />
                <p className="text-xs text-center m-0 pt-2" style={{ color: T.muted }}>
                  Memuat sesi obrolan...
                </p>
              </div>
            ) : messages.length === 0 && !chatError ? (
              <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center p-6 space-y-3">
                <h3 className="text-sm font-semibold m-0" style={{ color: T.text }}>
                  Belum ada obrolan dimulai
                </h3>
                <button
                  type="button"
                  onClick={() => initSession(true, docType)}
                  className="btn btn-primary btn-sm"
                >
                  Mulai Obrolan Baru
                </button>
              </div>
            ) : (
              <>
                {quotaExceededMsg && (
                  <div
                    className="p-3.5 rounded-xl text-xs"
                    style={{ background: T.warningSoft, color: T.warning, border: '1px solid #F1D5A5' }}
                  >
                    <div className="flex items-start gap-2">
                      <WarningCircle size={18} weight="duotone" className="shrink-0 mt-0.5" />
                      <p className="m-0 leading-relaxed">{quotaExceededMsg}</p>
                    </div>
                  </div>
                )}

                {chatError && (
                  <div
                    className="p-3.5 rounded-xl space-y-2 text-xs"
                    style={{ background: T.dangerSoft, color: T.danger, border: '1px solid #F3C4C6' }}
                  >
                    <div className="flex items-start gap-2">
                      <WarningCircle size={18} weight="duotone" className="shrink-0 mt-0.5" />
                      <p className="m-0 leading-relaxed">{chatError}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (lastFailedSend) {
                          handleSendChat(lastFailedSend.text, {
                            generateDraft: lastFailedSend.generateDraft,
                            forceWebSearch: lastFailedSend.forceWebSearch,
                          });
                        } else {
                          initSession(false);
                        }
                      }}
                      className="btn btn-secondary btn-sm"
                    >
                      Coba Lagi
                    </button>
                  </div>
                )}

                {messages.map((msg) => {
                  const isGuru = msg.role === 'guru';
                  return (
                    <div
                      key={msg.id}
                      className={`flex ${isGuru ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className="max-w-[94%] px-4 py-3 text-[13.5px] leading-relaxed"
                        style={{
                          borderRadius: '12px',
                          background: isGuru ? T.primary : T.surface,
                          color: isGuru ? '#FFFFFF' : T.text,
                          border: isGuru ? 'none' : `1px solid ${T.border}`,
                        }}
                      >
                        {msg.attachment_name && (
                          <div className="text-[11px] opacity-85 mb-1 inline-flex items-center gap-1">
                            <Paperclip size={11} weight="bold" />
                            <span>{msg.attachment_name}</span>
                          </div>
                        )}
                        <div className="whitespace-pre-wrap break-words">{msg.text}</div>
                        {!isGuru && Array.isArray(msg.sources) && msg.sources.length > 0 && (
                          <div
                            className="mt-2.5 pt-2 space-y-1 text-[11px]"
                            style={{ borderTop: `1px solid ${T.border}` }}
                          >
                            <div className="font-semibold" style={{ color: T.muted }}>
                              Sumber Web:
                            </div>
                            <ul className="m-0 pl-4 space-y-1">
                              {msg.sources.map((src, sIdx) => (
                                <li key={`${msg.id}-src-${sIdx}`}>
                                  <a
                                    href={src.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="underline break-all"
                                    style={{ color: T.primary }}
                                  >
                                    {src.title || src.url}
                                  </a>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                        {!isGuru && msg.usulan_perubahan && (
                          <div
                            className="mt-2.5 p-2.5 rounded-lg space-y-2 text-[11px]"
                            style={{ background: T.bg, border: `1px solid ${T.border}`, color: T.text }}
                          >
                            <div className="font-medium">
                              {msg.proposal_summary || 'Usulan pembaruan rancangan'}
                            </div>
                            {msg.proposal_status === 'applied' ? (
                              <div className="space-y-1">
                                <span
                                  className="inline-flex items-center px-2 py-0.5 rounded-full font-medium"
                                  style={{ background: T.successSoft, color: T.success }}
                                >
                                  Usulan diterapkan
                                </span>
                                {msg.applied_summary && (
                                  <p className="m-0 text-[11px] leading-snug" style={{ color: T.muted }}>
                                    {msg.applied_summary}
                                  </p>
                                )}
                              </div>
                            ) : msg.proposal_status === 'dismissed' ? (
                              <span
                                className="inline-flex items-center px-2 py-0.5 rounded-full font-medium"
                                style={{ background: T.border, color: T.muted }}
                              >
                                Diabaikan
                              </span>
                            ) : (
                              !isLocked && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={workflowBusy}
                                    onClick={() => handleApplyProposal(msg.id)}
                                    className="btn btn-primary btn-sm"
                                  >
                                    Pakai usulan ini
                                  </button>
                                  <button
                                    type="button"
                                    disabled={workflowBusy}
                                    onClick={() => handleDismissProposal(msg.id)}
                                    className="btn btn-secondary btn-sm"
                                  >
                                    Abaikan
                                  </button>
                                </div>
                              )
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}

                {sending && (
                  <div className="flex justify-start">
                    <div
                      className="px-3.5 py-2.5 text-xs rounded-xl animate-pulse"
                      style={{ background: T.soft, color: T.primary }}
                    >
                      Asisten sedang menyusun balasan...
                    </div>
                  </div>
                )}

                {!sending && !isQuotaBlocked && latestAiQuickReplies.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {latestAiQuickReplies.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => handleSendChat(chip)}
                        className="px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-colors"
                        style={{
                          background: T.soft,
                          color: T.primary,
                          border: `1px solid ${T.border}`,
                        }}
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                )}
                <div ref={messagesEndRef} />
              </>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendChat(inputText);
            }}
            className="p-3 space-y-2 shrink-0 min-w-0"
            style={{ borderTop: `1px solid ${T.border}`, background: T.surface }}
          >
            {attachedFile && (
              <div
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium"
                style={{ background: T.soft, color: T.primary }}
              >
                <Paperclip size={12} weight="bold" />
                <span className="truncate max-w-[200px]">{attachedFile.name}</span>
                <button
                  type="button"
                  onClick={() => setAttachedFile(null)}
                  className="bg-transparent border-0 cursor-pointer p-0"
                  style={{ color: T.primary }}
                  aria-label="Hapus lampiran"
                >
                  <X size={12} weight="bold" />
                </button>
              </div>
            )}

            <div className="flex items-center gap-2 min-w-0">
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.doc,.docx,.txt,.md,.csv,.png,.jpg,.jpeg"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={loadingSession || sending}
                title="Unggah materi referensi"
                aria-label="Unggah materi referensi"
                className="w-10 h-10 rounded-lg inline-flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-50"
                style={{ background: T.bg, border: `1px solid ${T.border}`, color: T.muted }}
              >
                <Paperclip size={18} weight="duotone" />
              </button>

              <button
                type="button"
                onClick={() => setUseWebSearch((v) => !v)}
                disabled={loadingSession || sending || isLocked || isQuotaBlocked || turnsUsed >= maxTurns}
                title="Cari informasi terbaru di web untuk pesan ini"
                className="h-10 px-2.5 rounded-lg inline-flex items-center justify-center shrink-0 text-xs font-medium cursor-pointer disabled:opacity-50"
                style={{
                  background: useWebSearch ? T.soft : T.bg,
                  border: `1px solid ${useWebSearch ? T.primary : T.border}`,
                  color: useWebSearch ? T.primary : T.muted,
                }}
              >
                Cari Web
              </button>

              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                disabled={loadingSession || sending || isLocked || isQuotaBlocked || turnsUsed >= maxTurns}
                placeholder={
                  isLocked
                    ? 'Dokumen terkunci — klik Buat Versi Baru untuk ubah'
                    : isQuotaBlocked
                      ? 'Obrolan nonaktif — silakan edit manual di kanan'
                      : turnsUsed >= maxTurns
                        ? 'Batas pesan sesi tercapai — edit manual di kanan'
                        : useWebSearch
                          ? 'Cari di web atau tanya info terbaru...'
                          : 'Tanya apa saja, cari info terbaru, atau bantu perangkat ajar...'
                }
                className="flex-1 min-w-0 h-10 px-3 rounded-lg text-[13px] outline-none disabled:opacity-60"
                style={{ background: T.surface, border: `1px solid ${T.border}`, color: T.text }}
              />

              <button
                type="submit"
                disabled={!inputText.trim() || loadingSession || sending || isLocked || isQuotaBlocked || turnsUsed >= maxTurns}
                aria-label="Kirim pesan"
                className="w-10 h-10 rounded-lg inline-flex items-center justify-center shrink-0 border-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                style={{ background: T.primary, color: '#FFFFFF' }}
              >
                <PaperPlaneRight size={18} weight="fill" />
              </button>
            </div>
          </form>
        </aside>

        {/* PANEL KANAN: RANCANGAN (50% default, sembunyi saat mode Perlebar) */}
        <main className={`${mobileTab === 'rancangan' ? 'block' : 'hidden'} ${expandChat ? 'lg:hidden' : 'lg:block lg:col-span-6'} min-h-0 lg:h-full lg:overflow-y-auto lg:pr-1 space-y-4 pb-6 print:h-auto print:overflow-visible`}>
          {loadingSession ? (
            <div className="space-y-4">
              {[...Array(3)].map((_, i) => (
                <div key={i} className="p-5 space-y-3" style={CARD_STYLE}>
                  <div className="h-5 w-1/3 rounded animate-pulse" style={{ background: T.soft }} />
                  <div className="h-4 w-full rounded animate-pulse" style={{ background: T.bg }} />
                  <div className="h-4 w-3/4 rounded animate-pulse" style={{ background: T.bg }} />
                </div>
              ))}
            </div>
          ) : (
            <>
              {/* Banner Peringatan Global (CP belum diverifikasi / Kalender belum diatur) */}
              {draft.cp_needs_review && (
                <div
                  role="alert"
                  className="p-3.5 rounded-xl flex items-start gap-2.5 text-xs"
                  style={{ background: T.dangerSoft, color: T.danger, border: '1px solid #F3C4C6' }}
                >
                  <WarningCircle size={18} weight="duotone" className="shrink-0 mt-0.5" />
                  <div>
                    <strong className="block">CP lama perlu diperiksa (belum diverifikasi)</strong>
                    <span>
                      Rancangan ini memakai CP lama yang belum diverifikasi terhadap lampiran resmi Kepka BSKAP 046/H/KR/2025 atau Kepka BKPDM 020/2026. Anda tetap dapat berdiskusi dengan asisten, namun dokumen tidak dapat dibuat sampai CP resmi diverifikasi admin.
                    </span>
                  </div>
                </div>
              )}

              {isCalendarMissing && (
                <div
                  role="alert"
                  className="p-3.5 rounded-xl flex items-start gap-2.5 text-xs"
                  style={{ background: T.warningSoft, color: T.warning, border: '1px solid #F1D5A5' }}
                >
                  <WarningCircle size={18} weight="duotone" className="shrink-0 mt-0.5" />
                  <div>
                    <strong className="block">Kalender pendidikan belum diatur oleh admin</strong>
                    <span>
                      Minggu efektif semester ini masih 0. Minta admin sekolah mengatur dan memverifikasi kalender pendidikan agar alokasi JP dan pembuatan dokumen dapat dijalankan.
                    </span>
                  </div>
                </div>
              )}

              {/* 1. Identitas */}
              <SectionCard
                title="Identitas"
                subtitle="Mapel, kelas, dan rombel diambil dari penugasan guru yang login."
                filled={Boolean(
                  draft.identitas?.mapel &&
                    draft.identitas?.tingkat &&
                    (docType === 'PAKET_PERANGKAT' || draft.identitas?.topik)
                )}
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-2.5 rounded-lg" style={{ background: T.bg }}>
                    <span className="block" style={{ color: T.muted }}>Satuan Pendidikan</span>
                    <strong style={{ color: T.text }}>{draft.identitas?.sekolah || 'SMP Negeri 1 Prambon'}</strong>
                  </div>
                  <div className="p-2.5 rounded-lg" style={{ background: T.bg }}>
                    <span className="block" style={{ color: T.muted }}>Guru Pengampu</span>
                    <strong style={{ color: T.text }}>{draft.identitas?.guru || teacherName}</strong>
                  </div>
                  <div className="p-2.5 rounded-lg" style={{ background: T.bg }}>
                    <span className="block" style={{ color: T.muted }}>Tahun Ajaran &amp; Semester</span>
                    <strong style={{ color: T.text }}>
                      {draft.identitas?.tahun} · {draft.identitas?.semester}
                    </strong>
                  </div>
                  <div className="p-2.5 rounded-lg" style={{ background: T.bg }}>
                    <span className="block" style={{ color: T.muted }}>
                      {docType === 'PAKET_PERANGKAT' ? 'JP per Minggu' : 'Alokasi Waktu'}
                    </span>
                    <strong
                      style={{
                        color:
                          docType === 'PAKET_PERANGKAT'
                            ? Number(draft.jp_per_week) > 0
                              ? T.text
                              : T.warning
                            : draft.identitas?.jp
                              ? T.text
                              : T.warning,
                      }}
                    >
                      {docType === 'PAKET_PERANGKAT'
                        ? Number(draft.jp_per_week) > 0
                          ? `${draft.jp_per_week} JP/minggu`
                          : 'Belum diatur di master mapel'
                        : draft.identitas?.jp || 'Belum diisi'}
                    </strong>
                  </div>
                </div>

                {assignmentSubjects.length === 0 ? (
                  <div
                    className="p-3 rounded-lg text-xs"
                    style={{ background: T.warningSoft, color: T.warning, border: '1px solid #F1D5A5' }}
                  >
                    Penugasan mengajar Anda belum ditemukan pada <strong>Daftar Penugasan Guru Pengampu</strong>. Hubungi admin sekolah agar mapel, kelas, dan rombel dapat dipilih.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                    <label className="space-y-1 text-xs">
                      <span className="font-medium" style={{ color: T.muted }}>Mata Pelajaran</span>
                      <select
                        value={draft.identitas?.mapel_kode || draft.identitas?.mapel || ''}
                        disabled={isLocked || Boolean(draft.atp_link)}
                        onChange={(e) => handleSelectSubject(e.target.value)}
                        className="select text-xs"
                      >
                        <option value="">-- Pilih mapel penugasan --</option>
                        {assignmentSubjects.map((s) => (
                          <option key={s.code || s.name} value={s.code || s.name}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="font-medium" style={{ color: T.muted }}>Kelas</span>
                      <select
                        value={draft.identitas?.tingkat || ''}
                        disabled={isLocked || Boolean(draft.atp_link) || assignmentGrades.length === 0}
                        onChange={(e) => handleSelectGrade(e.target.value)}
                        className="select text-xs"
                      >
                        <option value="">-- Pilih kelas --</option>
                        {assignmentGrades.map((g) => (
                          <option key={g.grade} value={g.grade}>
                            Kelas {gradeToRoman(g.grade)} ({g.grade})
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="font-medium" style={{ color: T.muted }}>Rombel</span>
                      <select
                        value={draft.identitas?.rombel || ''}
                        disabled={isLocked || assignmentRombels.length === 0}
                        onChange={(e) => handleSelectRombel(e.target.value)}
                        className="select text-xs"
                      >
                        {assignmentRombels.length > 0 && (
                          <option value={assignmentRombels.join(', ')}>
                            Semua Rombel ({assignmentRombels.join(', ')})
                          </option>
                        )}
                        {assignmentRombels.map((rb) => (
                          <option key={rb} value={rb}>
                            {rb}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                )}

                {docType !== 'PAKET_PERANGKAT' && (
                  <label className="block space-y-1 text-xs">
                    <span className="font-medium" style={{ color: T.muted }}>Topik / Elemen</span>
                    <input
                      type="text"
                      disabled={isLocked}
                      value={draft.identitas?.topik || ''}
                      placeholder="Belum diisi"
                      onChange={(e) =>
                        mutateDraft((p) => ({
                          ...p,
                          identitas: { ...p.identitas, topik: e.target.value },
                        }))
                      }
                      className="input text-xs"
                    />
                  </label>
                )}

                <p className="text-[11px] m-0" style={{ color: T.muted }}>
                  {docType === 'PAKET_PERANGKAT'
                    ? `Folder paket: ${effectiveFolderPath}`
                    : `Folder tujuan: ${effectiveFolderPath}.docx & .pdf`}
                </p>
              </SectionCard>

              {/* 2. CP dan TP */}
              <SectionCard
                title="CP dan TP"
                subtitle="CP hanya diambil dari lampiran resmi Kepka BSKAP 046/H/KR/2025 (Agama: Kepka BKPDM 020/2026) yang sudah diverifikasi admin."
                filled={draft.cp?.status === 'found' && !draft.cp_needs_review}
                badge={
                  draft.cp?.status === 'found' && !draft.cp_needs_review ? (
                    <ReadyBadge label="CP Resmi Terverifikasi" />
                  ) : (
                    <span
                      className="inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded-full shrink-0"
                      style={{ background: T.dangerSoft, color: T.danger }}
                    >
                      {draft.cp_needs_review ? 'Perlu diperiksa' : 'CP belum tersedia'}
                    </span>
                  )
                }
              >
                {draft.cp?.status === 'found' && !draft.cp_needs_review ? (
                  <div className="p-3 rounded-lg space-y-1 text-xs" style={{ background: T.bg }}>
                    <span className="font-semibold" style={{ color: T.primary }}>
                      Rujukan: {draft.cp.ref}
                    </span>
                    <p className="m-0 leading-relaxed whitespace-pre-line" style={{ color: T.text }}>
                      {draft.cp.text}
                    </p>
                  </div>
                ) : (
                  <div className="p-3 rounded-lg text-xs" style={{ background: T.dangerSoft, color: T.danger }}>
                    <strong>CP belum tersedia.</strong>{' '}
                    {draft.identitas?.mapel
                      ? `Teks CP resmi terverifikasi untuk mapel ${draft.identitas.mapel} belum tersedia di tabel rujukan sekolah.`
                      : 'Pilih mata pelajaran dari penugasan Anda terlebih dahulu.'}{' '}
                    Selama CP belum tersedia, Anda tetap boleh berdiskusi dengan asisten (AI tidak akan mengarang CP), namun dokumen belum dapat dibuat.
                  </div>
                )}

                {docType === 'PAKET_PERANGKAT' ? (
                  <div className="space-y-1.5 text-xs">
                    <span className="font-medium block" style={{ color: T.muted }}>
                      Ringkasan TP dari ATP ({Array.isArray(draft.atp_rows) ? draft.atp_rows.length : 0})
                    </span>
                    {!Array.isArray(draft.atp_rows) || draft.atp_rows.length === 0 ? (
                      <p className="m-0 text-xs" style={{ color: T.muted }}>
                        Belum ada TP. Susun bersama asisten di obrolan atau tambahkan pada kartu ATP di bawah.
                      </p>
                    ) : (
                      <ul className="m-0 pl-4 space-y-1" style={{ color: T.text }}>
                        {draft.atp_rows.map((r, i) => (
                          <li key={`tp-sum-${r.id || 'row'}-${i}`}>
                            {r.tp || r.materi || `TP #${i + 1}`}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ) : (
                  <label className="block space-y-1 text-xs">
                    <span className="font-medium" style={{ color: T.muted }}>Tujuan Pembelajaran</span>
                    <textarea
                      rows={3}
                      disabled={isLocked}
                      value={draft.tujuan || ''}
                      placeholder="Belum diisi — lanjutkan obrolan atau ketik langsung di sini."
                      onChange={(e) => mutateDraft((p) => ({ ...p, tujuan: e.target.value }))}
                      className="textarea text-xs"
                    />
                  </label>
                )}
              </SectionCard>

              {/* 3, 4, 5. Khusus Tab Paket 9 Dokumen: ATP -> Analisis SKL -> Ringkasan JP -> Paket Tersimpan */}
              {docType === 'PAKET_PERANGKAT' && (
                <PaketSklAtpPanel
                  draft={draft}
                  stage={stage}
                  isLocked={isLocked}
                  onMutateDraft={mutateDraft}
                  packages={packages}
                  downloadingKey={downloadingKey}
                  onDownloadPackageFile={handleDownloadPackageFile}
                  onCreateModulFromATP={handleCreateModulFromATP}
                />
              )}

              {/* Khusus Tab Modul Ajar: Bagian Terstruktur (tanpa duplikasi kartu lama) */}
              {docType === 'MODUL_AJAR' && (
                <ModulAjarSectionsPanel
                  draft={draft}
                  modulValidation={modulValidation}
                  isLocked={isLocked}
                  sectionBusy={sectionBusy}
                  onGenerateSection={handleGenerateModulSection}
                  onMutateDraft={mutateDraft}
                />
              )}

              {/* Khusus Tab LKPD */}
              {docType === 'LKPD' && (
                <SectionCard
                  title="Isi Lembar Kerja Peserta Didik (LKPD)"
                  subtitle="Bahan bacaan, petunjuk kerja, tugas kelompok, dan refleksi siswa."
                  filled={Boolean(draft.lkpd?.judul?.trim() && draft.lkpd?.tugas?.trim())}
                >
                  <label className="block space-y-1 text-xs">
                    <span className="font-medium" style={{ color: T.muted }}>Judul LKPD</span>
                    <input
                      type="text"
                      disabled={isLocked}
                      value={draft.lkpd?.judul || ''}
                      placeholder="Belum diisi"
                      onChange={(e) =>
                        mutateDraft((p) => ({ ...p, lkpd: { ...p.lkpd, judul: e.target.value } }))
                      }
                      className="input text-xs"
                    />
                  </label>
                  <label className="block space-y-1 text-xs">
                    <span className="font-medium" style={{ color: T.muted }}>Petunjuk Kerja</span>
                    <textarea
                      rows={2}
                      disabled={isLocked}
                      value={draft.lkpd?.petunjuk || ''}
                      placeholder="Belum diisi"
                      onChange={(e) =>
                        mutateDraft((p) => ({ ...p, lkpd: { ...p.lkpd, petunjuk: e.target.value } }))
                      }
                      className="textarea text-xs"
                    />
                  </label>
                  <label className="block space-y-1 text-xs">
                    <span className="font-medium" style={{ color: T.muted }}>Tugas / Aktivitas</span>
                    <textarea
                      rows={2}
                      disabled={isLocked}
                      value={draft.lkpd?.tugas || ''}
                      placeholder="Belum diisi"
                      onChange={(e) =>
                        mutateDraft((p) => ({ ...p, lkpd: { ...p.lkpd, tugas: e.target.value } }))
                      }
                      className="textarea text-xs"
                    />
                  </label>
                  <label className="block space-y-1 text-xs">
                    <span className="font-medium" style={{ color: T.muted }}>Pertanyaan Reflektif</span>
                    <input
                      type="text"
                      disabled={isLocked}
                      value={draft.lkpd?.refleksi || ''}
                      placeholder="Belum diisi"
                      onChange={(e) =>
                        mutateDraft((p) => ({ ...p, lkpd: { ...p.lkpd, refleksi: e.target.value } }))
                      }
                      className="input text-xs"
                    />
                  </label>
                </SectionCard>
              )}

              {/* Pratinjau Lembar A4 & Riwayat Versi (Hanya untuk Modul Ajar & LKPD) */}
              {docType !== 'PAKET_PERANGKAT' && isLocked && (
                <section
                  className="p-4 sm:p-5 space-y-3"
                  style={{ ...CARD_STYLE, background: stage === 'tersimpan' ? T.successSoft : T.soft }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <CheckCircle
                        size={18}
                        weight="duotone"
                        style={{ color: stage === 'tersimpan' ? T.success : T.primary }}
                      />
                      <span className="text-xs font-semibold" style={{ color: T.text }}>
                        {stage === 'tersimpan'
                          ? `Versi v${draft.version || 1} Tersimpan — Isi terkunci (klik Buat Versi Baru untuk ubah)`
                          : `Dokumen Final v${draft.version || 1} — Siap disimpan ke folder sekolah`}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {documentId && (
                        <>
                          <button
                            type="button"
                            disabled={Boolean(downloadingKey)}
                            onClick={() => handleDownloadVersion(documentId, draft.version || 1, 'docx')}
                            className="btn btn-secondary btn-sm"
                          >
                            <DownloadSimple size={14} weight="bold" />
                            <span>{downloadingKey === `${documentId}-${draft.version || 1}-docx` ? 'Mengunduh...' : 'Unduh DOCX'}</span>
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(downloadingKey)}
                            onClick={() => handleDownloadVersion(documentId, draft.version || 1, 'pdf')}
                            className="btn btn-primary btn-sm"
                          >
                            <DownloadSimple size={14} weight="bold" />
                            <span>{downloadingKey === `${documentId}-${draft.version || 1}-pdf` ? 'Mengunduh...' : 'Unduh PDF'}</span>
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowA4Preview((p) => !p)}
                        className="btn btn-secondary btn-sm"
                      >
                        {showA4Preview ? 'Tutup Pratinjau A4' : 'Lihat Pratinjau A4'}
                      </button>
                    </div>
                  </div>

                  {versions.length > 0 && (
                    <div
                      className="rounded-xl p-3 space-y-2"
                      style={{ background: T.surface, border: `1px solid ${T.border}` }}
                    >
                      <p className="text-[11px] font-semibold m-0" style={{ color: T.muted }}>
                        Riwayat Versi Berkas Tersimpan
                      </p>
                      <div className="space-y-1.5">
                        {versions.map((v) => {
                          const docxKB = v.docx_size_bytes ? `${Math.max(1, Math.round(v.docx_size_bytes / 1024))} KB` : '-';
                          const pdfKB = v.pdf_size_bytes ? `${Math.max(1, Math.round(v.pdf_size_bytes / 1024))} KB` : '-';
                          return (
                            <div
                              key={v.id || `${v.document_id}-${v.version}`}
                              className="flex flex-wrap items-center justify-between gap-2 text-xs py-1.5 px-2.5 rounded-lg"
                              style={{ background: T.bg }}
                            >
                              <div className="min-w-0">
                                <strong style={{ color: T.text }}>v{v.version}</strong>
                                <span className="ml-2 text-[11px]" style={{ color: T.muted }}>
                                  DOCX {docxKB} · PDF {pdfKB}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={Boolean(downloadingKey)}
                                  onClick={() => handleDownloadVersion(v.document_id, v.version, 'docx')}
                                  className="btn btn-secondary btn-sm"
                                >
                                  DOCX
                                </button>
                                <button
                                  type="button"
                                  disabled={Boolean(downloadingKey)}
                                  onClick={() => handleDownloadVersion(v.document_id, v.version, 'pdf')}
                                  className="btn btn-secondary btn-sm"
                                >
                                  PDF
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {showA4Preview && (
                    <div className="p-5 sm:p-6 space-y-4 rounded-xl" style={{ background: T.surface, border: `1px solid ${T.border}` }}>
                      <div className="text-center pb-3 space-y-0.5" style={{ borderBottom: `2px solid ${T.text}` }}>
                        <p className="text-[11px] font-medium m-0">PEMERINTAH KABUPATEN SIDOARJO</p>
                        <p className="text-sm font-bold m-0">SMP NEGERI 1 PRAMBON</p>
                        <p className="text-[11px] m-0" style={{ color: T.muted }}>
                          {docType === 'LKPD' ? 'LEMBAR KERJA PESERTA DIDIK (LKPD)' : 'MODUL AJAR PEMBELAJARAN MENDALAM'}
                        </p>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div><strong>Mapel:</strong> {draft.identitas?.mapel || '-'}</div>
                        <div><strong>Kelas / Fase:</strong> {draft.identitas?.tingkat || '-'} / {draft.identitas?.fase || 'Fase D'}</div>
                        <div><strong>Penyusun:</strong> {draft.identitas?.guru || teacherName}</div>
                        <div><strong>Alokasi Waktu:</strong> {draft.identitas?.jp || '-'}</div>
                      </div>
                      {draft.tujuan && (
                        <div className="text-xs">
                          <strong>Tujuan Pembelajaran:</strong>
                          <p className="m-0 mt-1">{draft.tujuan}</p>
                        </div>
                      )}
                      <div className="grid grid-cols-2 gap-6 pt-5 text-xs text-center">
                        <div>
                          <p className="m-0">Mengetahui,</p>
                          <p className="m-0">Kepala Sekolah</p>
                          <div className="h-12 flex items-center justify-center">
                            {principalSignatureCode ? (
                              <span
                                className="px-2 py-0.5 rounded text-[10px] font-semibold"
                                style={{ background: T.successSoft, color: T.success }}
                              >
                                ✓ {principalSignatureCode}
                              </span>
                            ) : (
                              <span className="text-[11px] italic" style={{ color: T.warning }}>
                                (Menunggu TTD Kepsek)
                              </span>
                            )}
                          </div>
                          <p className="font-semibold underline m-0">
                            {draft.pengesahan?.kepsek_nama || 'Belum diatur di master sekolah'}
                          </p>
                          <p className="m-0" style={{ color: T.muted }}>
                            NIP. {draft.pengesahan?.kepsek_nip || '-'}
                          </p>
                        </div>
                        <div>
                          <p className="m-0">Prambon, {draft.identitas?.semester} {draft.identitas?.tahun}</p>
                          <p className="m-0">Guru Mata Pelajaran</p>
                          <div className="h-12" />
                          <p className="font-semibold underline m-0">{draft.identitas?.guru || teacherName}</p>
                          <p className="m-0" style={{ color: T.muted }}>NIP. {draft.identitas?.nip || teacherNip || '-'}</p>
                        </div>
                      </div>
                    </div>
                  )}
                </section>
              )}

              {/* Pengesahan Kepala Sekolah (Hanya untuk Tab Modul Ajar) */}
              {docType === 'MODUL_AJAR' && (
                <SectionCard
                  title="Pengesahan & Tanda Tangan Kepala Sekolah"
                  subtitle="Modul Ajar aktif dipakai di Jurnal Presensi setelah disetujui & ditandatangani Kepala Sekolah."
                  filled={principalStatus === 'APPROVED'}
                  badge={
                    principalStatus === 'APPROVED' ? (
                      <ReadyBadge label="Sudah TTD Kepsek" />
                    ) : principalStatus === 'REVISION_REQUESTED' ? (
                      <span
                        className="inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded-full shrink-0"
                        style={{ background: T.dangerSoft, color: T.danger }}
                      >
                        Perlu Revisi
                      </span>
                    ) : (
                      <span
                        className="inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded-full shrink-0"
                        style={{ background: T.soft, color: T.primary }}
                      >
                        Menunggu TTD Kepsek
                      </span>
                    )
                  }
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-lg" style={{ background: T.bg }}>
                      <span className="block" style={{ color: T.muted }}>Kepala Sekolah</span>
                      <strong className="block" style={{ color: T.text }}>
                        {draft.pengesahan?.kepsek_nama || 'Belum diatur di master sekolah'}
                      </strong>
                      <span style={{ color: T.muted }}>
                        NIP. {draft.pengesahan?.kepsek_nip || '-'}
                      </span>
                      {principalSignatureCode && (
                        <div className="mt-1.5 text-[11px] font-semibold" style={{ color: T.success }}>
                          Kode TTD: {principalSignatureCode}
                        </div>
                      )}
                    </div>
                    <div className="p-3 rounded-lg" style={{ background: T.bg }}>
                      <span className="block" style={{ color: T.muted }}>Guru Mata Pelajaran</span>
                      <strong className="block" style={{ color: T.text }}>
                        {draft.identitas?.guru || teacherName}
                      </strong>
                      <span style={{ color: T.muted }}>
                        NIP. {draft.identitas?.nip || teacherNip || '-'}
                      </span>
                    </div>
                  </div>
                  {principalNote && (
                    <p className="text-xs m-0 p-2.5 rounded-lg" style={{ background: T.warningSoft, color: T.warning }}>
                      <strong>Catatan Kepala Sekolah:</strong> {principalNote}
                    </p>
                  )}
                  {canPrincipalApprove && stage === 'tersimpan' && documentId && (
                    <div className="space-y-2 pt-1">
                      <input
                        type="text"
                        value={revisionNoteInput}
                        onChange={(e) => setRevisionNoteInput(e.target.value)}
                        placeholder="Catatan pengesahan atau alasan revisi (wajib bila minta revisi)"
                        className="input text-xs"
                      />
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={workflowBusy}
                          onClick={() => handlePrincipalDecision('APPROVED')}
                          className="btn btn-primary btn-sm"
                        >
                          Setujui &amp; TTD Kepala Sekolah
                        </button>
                        <button
                          type="button"
                          disabled={workflowBusy || !revisionNoteInput.trim()}
                          onClick={() => handlePrincipalDecision('REVISION_REQUESTED')}
                          className="btn btn-danger btn-sm"
                        >
                          Minta Revisi
                        </button>
                      </div>
                    </div>
                  )}
                </SectionCard>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
