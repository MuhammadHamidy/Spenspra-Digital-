import { tokenStorage } from './common/tokenStorage';
import { getSchoolAcademicPeriod } from './academicPeriod';
import {
  normalizeChannel,
  channelToCategory,
  resolveExamChannel,
  getChannelMeta,
} from './features/cbtChannels/channelConfig';

export function getElearningApiBase() {
  if (process.env.NEXT_PUBLIC_ELEARNING_API_URL) {
    return process.env.NEXT_PUBLIC_ELEARNING_API_URL.replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    if (host.includes('spenspra.com')) return 'https://belajar.spenspra.com/api';
    if (host.includes('spenspra.sch.id')) return 'https://belajar.spenspra.sch.id/api';
    if (host === 'localhost' || host === '127.0.0.1') {
      return 'http://localhost:8084/api';
    }
    return `${window.location.origin}/api`;
  }
  return process.env.NEXT_PUBLIC_ELEARNING_API_URL || 'http://localhost:8084/api';
}

function sanitizeHeaderValue(val) {
  return String(val || '')
    .replace(/[\u2018\u2019\u201A\u201B\u02BC\u02BB]/g, "'")
    .replace(/[\u201C\u201D\u201E\u201F]/g, '"')
    .replace(/[\u2013\u2014\u2015]/g, '-')
    .replace(/[\u00A0\u2000-\u200B\uFEFF]/g, ' ')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '')
    .replace(/[\r\n]+/g, ' ')
    .trim();
}

async function fetchJson(endpoint, options = {}) {
  const baseUrl = getElearningApiBase();
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const url = `${baseUrl}${cleanEndpoint}`;
  const currentUser = tokenStorage.getUser();
  const userId = sanitizeHeaderValue(currentUser?.id || currentUser?.nimNip || currentUser?.nip || currentUser?.username || 'user-elearning-default');
  const userRole = sanitizeHeaderValue((currentUser?.role || currentUser?.roleName || currentUser?.role_name || 'GURU').toUpperCase());
  const userName = sanitizeHeaderValue(currentUser?.fullName || currentUser?.full_name || currentUser?.name || 'Bapak/Ibu Guru');
  const token = tokenStorage.getToken();

  const headers = {
    'Content-Type': 'application/json',
    'X-User-Id': userId,
    'X-User-Role': userRole,
    'X-User-Name': userName,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  try {
    const res = await fetch(url, { ...options, credentials: 'include', headers });
    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      return {
        success: false,
        error: errJson.error || { code: res.status, message: res.statusText },
      };
    }
    const json = await res.json();
    return json;
  } catch (err) {
    console.warn(`[E-Learning API] Endpoint ${url} fallback:`, err.message);
    return {
      success: false,
      error: { code: 'NETWORK_ERROR', message: err.message },
    };
  }
}

export function getSsoApiBase() {
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    if (host.includes('spenspra.com')) return 'https://sso.spenspra.com/api';
    if (host.includes('spenspra.sch.id')) return 'https://sso.spenspra.sch.id/api';
    if (host.includes('localhost') || host === '127.0.0.1') return 'http://localhost:8080/api';
  }
  return process.env.NEXT_PUBLIC_SSO_API_URL || 'https://sso.spenspra.com/api';
}

export function getRaporApiBase() {
  if (process.env.NEXT_PUBLIC_RAPOR_API_URL) {
    return process.env.NEXT_PUBLIC_RAPOR_API_URL.replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    if (host.includes('spenspra.com')) return 'https://rapor.spenspra.com/api';
    if (host.includes('spenspra.sch.id')) return 'https://rapor.spenspra.sch.id/api';
    if (host.includes('localhost') || host === '127.0.0.1') return 'http://localhost:8082/api';
  }
  return 'http://localhost:8082/api';
}

async function fetchPublicJson(url) {
  try {
    const token = tokenStorage.getToken();
    const institutionId =
      typeof tokenStorage.getInstitutionId === 'function'
        ? tokenStorage.getInstitutionId()
        : 'smpn1prambon';
    const res = await fetch(url, {
      method: 'GET',
      credentials: 'include',
      headers: {
        Accept: 'application/json',
        ...(institutionId ? { 'X-Institution-Id': institutionId } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
    if (!res.ok) return null;
    const json = await res.json();
    return json?.data || json;
  } catch (err) {
    return null;
  }
}

async function fetchSsoJson(endpoint, options = {}) {
  const ssoBase = getSsoApiBase();
  const url = `${ssoBase}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
  const currentUser = tokenStorage.getUser();
  const userId = currentUser?.id || 'user-elearning-default';
  const token = tokenStorage.getToken();

  const headers = {
    'Content-Type': 'application/json',
    'X-User-Id': sanitizeHeaderValue(userId),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  try {
    const res = await fetch(url, { ...options, credentials: 'include', headers });
    if (!res.ok) {
      return { success: false, status: res.status };
    }
    const json = await res.json();
    return json;
  } catch (err) {
    console.warn(`[SSO Client] Endpoint ${url} fallback:`, err.message);
    return { success: false, error: err.message };
  }
}

const INITIAL_MATERIALS = [];

const INITIAL_ASSIGNMENTS = [];

const INITIAL_EXAMS = [];

const INITIAL_QUESTIONS = {};

// Filter to completely purge any legacy dummy or demo items from client localStorage
const DUMMY_IDS = new Set([
  'mat-001', 'mat-002', 'mat-003', 'mat-004',
  'tug-001', 'tug-002', 'tug-003',
  'cbt-001', 'cbt-002', 'cbt-003',
  'q-101', 'q-102', 'q-103', 'q-104', 'q-105', 'q-106', 'q-201', 'q-202',
  'ses-101', 'ses-102', 'ses-103', 'ses-104'
]);

// Local storage key helpers for seamless client offline/preview
export function generateRandomPin(length = 6) {
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

function getLocal(key, fallback) {
  if (typeof window === 'undefined') return fallback;
  try {
    const data = localStorage.getItem(`spenspra_elearning_${key}`);
    if (!data) return fallback;
    const parsed = JSON.parse(data);
    if (Array.isArray(parsed)) {
      const filtered = parsed.filter((item) => !DUMMY_IDS.has(item?.id) && !DUMMY_IDS.has(item?.sessionId));
      if (filtered.length !== parsed.length) {
        localStorage.setItem(`spenspra_elearning_${key}`, JSON.stringify(filtered));
      }
      return filtered;
    }
    if (parsed && typeof parsed === 'object') {
      let changed = false;
      const clean = { ...parsed };
      for (const k of Object.keys(clean)) {
        if (DUMMY_IDS.has(k)) {
          delete clean[k];
          changed = true;
        }
      }
      if (changed) {
        localStorage.setItem(`spenspra_elearning_${key}`, JSON.stringify(clean));
      }
      return clean;
    }
    return parsed;
  } catch {
    return fallback;
  }
}

function setLocal(key, value) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(`spenspra_elearning_${key}`, JSON.stringify(value));
  } catch {}
}

export function normalizeClassCode(c) {
  if (!c) return '';
  let s = String(c)
    .toLowerCase()
    .trim()
    .replace(/^kelas\s*/i, '')
    .replace(/^rombel\s*/i, '')
    .replace(/[^a-z0-9]/g, '');
  if (s.startsWith('viii')) s = '8' + s.slice(4);
  else if (s.startsWith('vii')) s = '7' + s.slice(3);
  else if (s.startsWith('ix')) s = '9' + s.slice(2);
  return s;
}

export function extractGradeLevelDigit(c) {
  if (!c) return '';
  const str = String(c).toUpperCase();
  // 1. Tag eksplisit [ASAS:7] / [ASAS:8] / [ASAS:9] selalu jadi prioritas utama
  const asasTag = str.match(/\[ASAS:([789])\]/);
  if (asasTag) return asasTag[1];
  // 2. Frasa eksplisit Tingkat / Tk / Kelas
  if (/(?:TINGKAT|TK\.?|KELAS)\s*(?:VIII|8)\b/.test(str)) return '8';
  if (/(?:TINGKAT|TK\.?|KELAS)\s*(?:VII|7)\b/.test(str)) return '7';
  if (/(?:TINGKAT|TK\.?|KELAS)\s*(?:IX|9)\b/.test(str)) return '9';
  // 3. Kode rombel eksplisit (hanya huruf kelas A-Z, BUKAN angka seperti "80 menit" / "85")
  if (/\bVIII[-_\s]?[A-Z]\b|\b8[-_\s]?[A-Z]\b/.test(str)) return '8';
  if (/\bVII[-_\s]?[A-Z]\b|\b7[-_\s]?[A-Z]\b/.test(str)) return '7';
  if (/\bIX[-_\s]?[A-Z]\b|\b9[-_\s]?[A-Z]\b/.test(str)) return '9';
  if (/^(?:8|VIII)$/.test(str.trim())) return '8';
  if (/^(?:7|VII)$/.test(str.trim())) return '7';
  if (/^(?:9|IX)$/.test(str.trim())) return '9';
  const norm = normalizeClassCode(c);
  const m = norm.match(/^([789])[a-z]/);
  return m ? m[1] : '';
}

export function resolveQuestionStudentAnswer(q, idx, answersObj) {
  if (!answersObj) return null;
  const qNum = q.questionNumber || (idx + 1);
  const direct =
    answersObj[q.id] ??
    answersObj[String(q.id)] ??
    answersObj[qNum] ??
    answersObj[String(qNum)] ??
    answersObj[idx + 1] ??
    answersObj[String(idx + 1)] ??
    answersObj[`q-${qNum}`] ??
    answersObj[`q_${qNum}`] ??
    answersObj[`q-${idx + 1}`] ??
    answersObj[`q_${idx + 1}`];
  if (direct !== undefined && direct !== null) return direct;

  const values = Object.values(answersObj);
  const byQuestionId = values.find(
    (v) => v && typeof v === 'object' && (v.questionId === q.id || v.question_id === q.id || String(v.questionId) === String(q.id))
  );
  if (byQuestionId) return byQuestionId;

  const byQuestionNumber = values.find(
    (v) => v && typeof v === 'object' && (
      v.questionNumber === qNum ||
      v.question_number === qNum ||
      v.questionNumber === idx + 1 ||
      v.question_number === idx + 1
    )
  );
  if (byQuestionNumber) return byQuestionNumber;

  if (Array.isArray(answersObj) && answersObj[idx] !== undefined) {
    return answersObj[idx];
  }
  return null;
}

function cleanTeacherNameStr(n) {
  return String(n || '')
    .toLowerCase()
    .replace(/[.,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isItemForStudent(item, user) {
  if (!item || !user) return false;
  const rawStudentClass =
    user.className ||
    user.class_name ||
    user.kelas ||
    user.rombel ||
    (Array.isArray(user.classCodes) && user.classCodes.length > 0 ? user.classCodes[0] : '') ||
    '';
  const studentClassNorm = normalizeClassCode(rawStudentClass);
  const studentLevel = extractGradeLevelDigit(rawStudentClass);

  if (!studentClassNorm && !studentLevel) return false;

  const itemClassRaw = String(item.className || item.class_code || item.classCode || '');
  const isGradeLevelItem =
    item.examCategory === 'SEMESTER_UAS' ||
    item.examCategory === 'SEMESTER_UTS' ||
    item.examCategory === 'TKA' ||
    item.isCoordinatorExam ||
    Boolean(item.targetGradeLevel) ||
    /tingkat|semua rombel|semua kelas/i.test(itemClassRaw);

  if (isGradeLevelItem) {
    const itemLevel =
      extractGradeLevelDigit(item.targetGradeLevel) ||
      extractGradeLevelDigit(itemClassRaw) ||
      extractGradeLevelDigit(item.rawDescription) ||
      extractGradeLevelDigit(item.title);
    if (itemLevel && studentLevel) {
      return itemLevel === studentLevel;
    }
  }

  if (Array.isArray(item.targetClasses) && item.targetClasses.length > 0) {
    return item.targetClasses.some((tc) => normalizeClassCode(tc) === studentClassNorm);
  }

  const itemClassNorm = normalizeClassCode(itemClassRaw);
  if (!itemClassNorm) return false;
  return itemClassNorm === studentClassNorm;
}

// Auto-resolve & sinkronisasi class_name siswa terbaru dari SSO Master Data (cocokkan ketat via ID / NISN)
export async function ensureStudentClassSynced(currentUser) {
  const u = currentUser || tokenStorage.getUser();
  if (!u || typeof window === 'undefined') return u;

  const role = String(u.roleName || u.role || u.role_name || '').toUpperCase();
  if (!role.includes('SISWA') && !role.includes('STUDENT')) return u;

  const existingClass = String(
    u.className || u.class_name || u.kelas || u.rombel || (Array.isArray(u.classCodes) && u.classCodes[0]) || ''
  ).trim();
  // Jangan tembak /master/people (957 baris) dari ratusan HP siswa jika siswa sudah punya rombel dari login SSO!
  if (existingClass) return u;

  try {
    const host = window.location.hostname;
    const ssoApiBase = host.includes('spenspra.com')
      ? 'https://sso.spenspra.com/api'
      : host.includes('spenspra.sch.id')
      ? 'https://sso.spenspra.sch.id/api'
      : (process.env.NEXT_PUBLIC_SSO_API_URL || 'http://sso.localhost/api');

    const token = tokenStorage.getToken();
    const resp = await fetch(`${ssoApiBase}/master/people?person_type=SISWA`, {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });
    if (!resp.ok) return u;
    const json = await resp.json();
    const people = Array.isArray(json?.data) ? json.data : [];
    const myNisn = String(u.nisn || u.nimNip || u.nim_nip || '').trim().replace(/^siswa_/i, '');
    const myUsernameNisn = String(u.username || '').trim().replace(/^siswa_/i, '');
    const myName = String(u.fullName || u.full_name || u.name || '').trim().toLowerCase();
    const myId = String(u.person_id || u.personId || u.id || '').trim();

    // 1. Cocokkan ketat berdasarkan ID atau NISN terlebih dahulu (aman untuk menimpa rombel lama)
    let matched = people.find((p) => {
      if (!p) return false;
      if (myId && String(p.id || '').trim() === myId) return true;
      const pNisn = String(p.nisn || '').trim();
      if (pNisn && ((myNisn && pNisn === myNisn) || (myUsernameNisn && pNisn === myUsernameNisn))) return true;
      return false;
    });

    // 2. Fallback berdasarkan nama lengkap HANYA jika kelas siswa masih kosong
    if (!matched && !existingClass && myName) {
      matched = people.find((p) => p && String(p.full_name || '').trim().toLowerCase() === myName);
    }

    if (matched && String(matched.class_name || '').trim()) {
      const resolvedClass = String(matched.class_name).trim();
      if (resolvedClass !== existingClass) {
        const updatedUser = {
          ...u,
          className: resolvedClass,
          class_name: resolvedClass,
          rombel: resolvedClass,
        };
        tokenStorage.setUser(updatedUser);
        return updatedUser;
      }
    }
  } catch (err) {
    console.warn('[eLearning] Gagal sinkronisasi kelas siswa dari SSO:', err?.message || err);
  }
  return u;
}

export function isItemOwnedByTeacher(item, user) {
  if (!item || !user) return false;
  const myIds = [user.id, user.person_id, user.personId, user.nimNip, user.nip, user.username]
    .filter(Boolean)
    .map((v) => String(v).trim().toLowerCase());
  const myName = cleanTeacherNameStr(user.fullName || user.full_name || user.name || '');

  const itemTeacherId = String(item.teacherId || item.teacher_id || '')
    .trim()
    .toLowerCase();
  const itemTeacherName = cleanTeacherNameStr(item.teacherName || item.teacher_name || '');

  if (itemTeacherId && itemTeacherId !== 'user-elearning-default') {
    if (myIds.includes(itemTeacherId)) return true;
    if (myName && itemTeacherName && itemTeacherName !== 'bapak/ibu guru' && itemTeacherName === myName) {
      return true;
    }
    return false;
  }

  if (itemTeacherName && itemTeacherName !== 'bapak/ibu guru') {
    return Boolean(myName && itemTeacherName === myName);
  }

  return false;
}

function filterItemsByCurrentUserScope(items, params = {}) {
  if (!Array.isArray(items)) return [];
  if (params?.skipScopeFilter) return items;

  const currentUser = tokenStorage.getUser();
  if (!currentUser) return items;

  const role = String(currentUser.roleName || currentUser.role || currentUser.role_name || '').toUpperCase();
  const isAdmin = role === 'ADMIN' || role === 'SUPER_ADMIN' || role === 'ADMIN_ELEARNING' ||
    role === 'PROKTOR' || role === 'ADMIN_PROKTOR' || role === 'KOORDINATOR_UAS' || role.includes('KEPALA');
  if (isAdmin) return items;

  const isSiswa = role.includes('SISWA') || role.includes('STUDENT');
  if (isSiswa) {
    return items.filter((item) => isItemForStudent(item, currentUser));
  }

  // Guru / Pendidik: hanya melihat dan mengelola soal/ujian/materi/tugas yang dibuatnya sendiri
  return items.filter((item) => isItemOwnedByTeacher(item, currentUser));
}

export function mapExamItem(e) {
  if (!e) return null;
  const className = e.className || e.class_code || e.classCode || '';
  const startDT = e.startDateTime || e.start_time || '';
  const endDT = e.endDateTime || e.end_time || '';
  let sDate = e.scheduledDate || '';
  let sTime = e.startTime || '';
  let eTime = e.endTime || '';
  if (!sDate && startDT) sDate = startDT.split('T')[0];
  if (!sTime && startDT && startDT.includes('T')) sTime = startDT.split('T')[1].slice(0, 5);
  if (!eTime && endDT && endDT.includes('T')) eTime = endDT.split('T')[1].slice(0, 5);

  const token = (e.token || '').toUpperCase();
  const rawDesc = String(e.rawDescription || e.description || '');
  const title = String(e.title || '');

  // Check description tags [ASAS:x], [PIN:xxxx], [SCORE:0/1], [ANSWERS:0/1]
  const asasTagMatch = rawDesc.match(/\[ASAS:(\d+)\]/i);
  const pinTagMatch = rawDesc.match(/\[PIN:([A-Z0-9]+)\]/i);
  const scoreTagMatch = rawDesc.match(/\[SCORE:([01])\]/i);
  const answersTagMatch = rawDesc.match(/\[ANSWERS:([01])\]/i);
  const shuffleQTagMatch = rawDesc.match(/\[SHUFFLE_Q:([01])\]/i);
  const shuffleOptTagMatch = rawDesc.match(/\[SHUFFLE_OPT:([01])\]/i);

  // Detect whether it's UAS / ASAS Semester
  const isAsasByToken = token.startsWith('ASAS');
  const isAsasByClass = /tingkat|semua rombel|semua kelas/i.test(className);
  const isAsasByTitle = /asas|asesmen akhir|sumatif akhir|semester/i.test(title);
  const catTagMatch = rawDesc.match(/\[CAT:(SEMESTER_UAS|SEMESTER_UTS|TKA|REGULAR)\]/i);
  const explicitCat = String(
    catTagMatch?.[1] || e.examCategory || e.exam_category || ''
  ).toUpperCase();

  const isUas = Boolean(
    ['SEMESTER_UAS', 'SEMESTER_UTS', 'TKA'].includes(explicitCat) ||
    asasTagMatch ||
    e.isUAS ||
    e.targetGradeLevel ||
    e.target_grade_level ||
    isAsasByToken ||
    isAsasByClass ||
    (isAsasByTitle && !className.match(/^[789][A-H]$/i))
  );

  // Tentukan kategori spesifik: SEMESTER_UAS | SEMESTER_UTS | TKA | REGULAR
  let resolvedCategory = 'REGULAR';
  if (['SEMESTER_UAS', 'SEMESTER_UTS', 'TKA', 'REGULAR'].includes(explicitCat)) {
    resolvedCategory = explicitCat;
  } else if (/\btka\b/i.test(title) || /\btka\b/i.test(token)) {
    resolvedCategory = 'TKA';
  } else if (/\b(asts|uts|pts|sts)\b/i.test(title) || /\b(asts|uts|pts)\b/i.test(token)) {
    resolvedCategory = 'SEMESTER_UTS';
  } else if (isUas) {
    resolvedCategory = 'SEMESTER_UAS';
  }
  const isCoordinator = ['SEMESTER_UAS', 'SEMESTER_UTS', 'TKA'].includes(resolvedCategory) || isUas;

  // Determine targetGradeLevel (7, 8, or 9): prioritaskan kolom eksplisit target_grade_level dari database!
  let gradeLevel = '';
  const explicitGradeRaw = e.targetGradeLevel || e.target_grade_level || '';
  if (explicitGradeRaw) {
    gradeLevel = extractGradeLevelDigit(explicitGradeRaw) || String(explicitGradeRaw).trim();
  } else if (asasTagMatch) {
    gradeLevel = asasTagMatch[1];
  } else {
    const extracted = extractGradeLevelDigit(className) || extractGradeLevelDigit(title);
    if (extracted) {
      gradeLevel = extracted;
    } else if (isCoordinator) {
      gradeLevel = '7';
    }
  }

  // Determine supervisor PIN
  let pin = (e.supervisorPin || e.supervisor_pin || '').toUpperCase();
  if (!pin && pinTagMatch) {
    pin = pinTagMatch[1].toUpperCase();
  }

  // Determine publication settings
  const showScoreToStudent = scoreTagMatch
    ? scoreTagMatch[1] === '1'
    : (e.showScoreToStudent !== undefined ? Boolean(e.showScoreToStudent) : true);

  const showAnswersToStudent = answersTagMatch
    ? answersTagMatch[1] === '1'
    : (e.showAnswersToStudent !== undefined ? Boolean(e.showAnswersToStudent) : false);

  const shuffleQuestions = shuffleQTagMatch
    ? shuffleQTagMatch[1] === '1'
    : Boolean(e.shuffleQuestions ?? e.shuffle_questions ?? false);

  const shuffleOptions = shuffleOptTagMatch
    ? shuffleOptTagMatch[1] === '1'
    : Boolean(e.shuffleOptions ?? e.shuffle_options ?? false);

  // Clean description without tags for display
  const cleanDesc = rawDesc
    .replace(/\[CAT:(?:SEMESTER_UAS|SEMESTER_UTS|TKA|REGULAR)\]/gi, '')
    .replace(/\[ASAS:\d+\]/gi, '')
    .replace(/\[PIN:[A-Z0-9]+\]/gi, '')
    .replace(/\[SCORE:[01]\]/gi, '')
    .replace(/\[ANSWERS:[01]\]/gi, '')
    .replace(/\[SHUFFLE_Q:[01]\]/gi, '')
    .replace(/\[SHUFFLE_OPT:[01]\]/gi, '')
    .trim();

  const examChannel = resolveExamChannel({
    ...e,
    examCategory: resolvedCategory,
    isCoordinatorExam: isCoordinator,
    targetGradeLevel: gradeLevel,
  });
  const channelMeta = getChannelMeta(examChannel);
  const resolvedFinalCategory = resolvedCategory || channelMeta.category;
  const requiresProctor = Boolean(
    e.requiresProctor ?? e.requires_proctor ?? channelMeta.requiresProctor
  );

  return {
    ...e,
    className,
    class_code: className,
    subject: e.subject || e.course_name || e.courseName || '',
    subjectCode: e.subjectCode || e.course_id || e.courseId || 'MAPEL',
    durationMinutes: Number(e.durationMinutes || e.duration_minutes || 60),
    teacherId: e.teacherId || e.teacher_id || '',
    teacher_id: e.teacher_id || e.teacherId || '',
    teacherName: e.teacherName || e.teacher_name || 'Bapak/Ibu Guru',
    token,
    startDateTime: startDT,
    endDateTime: endDT,
    scheduledDate: sDate || new Date().toISOString().split('T')[0],
    startTime: sTime || '08:00',
    endTime: eTime || '09:30',
    maxViolations: Number(e.maxViolations || e.max_violations || 3),
    status: e.status || 'UPCOMING',
    description: cleanDesc,
    rawDescription: rawDesc,
    examCategory: resolvedFinalCategory,
    examChannel,
    exam_channel: examChannel,
    requiresProctor,
    requires_proctor: requiresProctor,
    targetGradeLevel: isCoordinator ? (gradeLevel || '7') : '',
    targetClasses: Array.isArray(e.targetClasses) ? e.targetClasses : (Array.isArray(e.target_classes) ? e.target_classes : []),
    isCoordinatorExam: isCoordinator,
    supervisorPin: pin,
    showScoreToStudent,
    show_score_to_student: showScoreToStudent,
    showAnswersToStudent,
    show_answers_to_student: showAnswersToStudent,
    shuffleQuestions,
    shuffle_questions: shuffleQuestions,
    shuffleOptions,
    shuffle_options: shuffleOptions,
  };
}

const CLASSES_CACHE_TTL_MS = 5 * 60 * 1000;
let _classesCache = { data: null, ts: 0 };
let _classesInFlight = null;
let _classAssignmentsCache = { data: null, ts: 0 };
let _classAssignmentsInFlight = null;

function invalidateClassesClientCache() {
  _classesCache = { data: null, ts: 0 };
  _classAssignmentsCache = { data: null, ts: 0 };
}

function extractClassesArray(res) {
  if (!res) return [];
  if (Array.isArray(res)) return res;
  if (Array.isArray(res?.data)) return res.data;
  if (Array.isArray(res?.data?.classes)) return res.data.classes;
  if (Array.isArray(res?.classes)) return res.classes;
  return [];
}

export const elearningApi = {
  // =================== MATERI ===================
  getMaterials: async (params = {}) => {
    const res = await fetchJson('/materials');
    let rawList = [];
    if (res.success && Array.isArray(res.data)) {
      rawList = res.data;
    } else {
      rawList = getLocal('materials', INITIAL_MATERIALS);
    }
    const scoped = filterItemsByCurrentUserScope(rawList, params);
    if (params.className) {
      return scoped.filter((m) => !m.className || normalizeClassCode(m.className || m.class_code) === normalizeClassCode(params.className));
    }
    return scoped;
  },

  getMaterialById: async (id) => {
    const res = await fetchJson(`/materials/${id}`);
    if (res.success && res.data) return res.data;
    const local = getLocal('materials', INITIAL_MATERIALS);
    return local.find((m) => m.id === id) || null;
  },

  createMaterial: async (payload) => {
    const currentUser = tokenStorage.getUser();
    const tId = payload.teacherId || payload.teacher_id || currentUser?.id || currentUser?.nimNip || currentUser?.nip || currentUser?.username || '';
    const tName = payload.teacherName || payload.teacher_name || currentUser?.fullName || currentUser?.full_name || currentUser?.name || 'Bapak/Ibu Guru';
    const fullPayload = {
      ...payload,
      teacherId: tId,
      teacher_id: tId,
      teacherName: tName,
      teacher_name: tName,
    };
    const res = await fetchJson('/materials', {
      method: 'POST',
      body: JSON.stringify(fullPayload),
    });
    const local = getLocal('materials', INITIAL_MATERIALS);
    const newMaterial = {
      id: `mat-${Date.now()}`,
      createdAt: new Date().toISOString(),
      viewsCount: 0,
      ...fullPayload,
    };
    setLocal('materials', [newMaterial, ...local]);
    return res.success ? res.data : newMaterial;
  },

  deleteMaterial: async (id) => {
    await fetchJson(`/materials/${id}`, { method: 'DELETE' });
    const local = getLocal('materials', INITIAL_MATERIALS);
    setLocal('materials', local.filter((m) => m.id !== id));
    return true;
  },

  // =================== TUGAS ===================
  getAssignments: async (params = {}) => {
    const res = await fetchJson('/assignments');
    let rawList = [];
    if (res.success && Array.isArray(res.data)) {
      rawList = res.data;
    } else {
      rawList = getLocal('assignments', INITIAL_ASSIGNMENTS);
    }

    const normalized = rawList.map((t) => ({
      id: t.id,
      title: t.title || t.name || 'Tugas Tanpa Judul',
      subject: t.subject || t.subject_name || t.course_name || t.courseName || 'Mata Pelajaran',
      subjectCode: t.subjectCode || t.subject_code || t.course_code || 'MAPEL',
      className: t.className || t.class_name || t.class_code || t.classCode || '',
      teacherId: t.teacherId || t.teacher_id || '',
      teacher_id: t.teacher_id || t.teacherId || '',
      teacherName: t.teacherName || t.teacher_name || 'Bapak/Ibu Guru',
      teacher_name: t.teacher_name || t.teacherName || 'Bapak/Ibu Guru',
      dueDate: t.dueDate || t.due_date || t.deadline || t.endDateTime || t.end_time || '',
      maxScore: Number(t.maxScore || t.max_score || 100),
      description: t.description || t.instruction || '',
      attachmentUrl: t.attachmentUrl || t.attachment_url || t.file_url || null,
      attachmentName: t.attachmentName || t.attachment_name || null,
      attachmentSize: t.attachmentSize || t.attachment_size || null,
      submittedCount: Number(t.submittedCount || t.submitted_count || 0),
      totalStudents: Number(t.totalStudents || t.total_students || 32),
      status: t.status || (t.is_active === false ? 'COMPLETED' : 'ACTIVE'),
      createdAt: t.createdAt || t.created_at || new Date().toISOString(),
    }));

    const scoped = filterItemsByCurrentUserScope(normalized, params);
    if (params.className) {
      return scoped.filter((t) => !t.className || normalizeClassCode(t.className) === normalizeClassCode(params.className));
    }
    return scoped;
  },

  getAssignmentById: async (id) => {
    const res = await fetchJson(`/assignments/${id}`);
    if (res.success && res.data) return res.data;
    const local = getLocal('assignments', INITIAL_ASSIGNMENTS);
    return local.find((t) => t.id === id) || null;
  },

  createAssignment: async (payload) => {
    const currentUser = tokenStorage.getUser();
    const tId = payload.teacherId || payload.teacher_id || currentUser?.id || currentUser?.nimNip || currentUser?.nip || currentUser?.username || '';
    const tName = payload.teacherName || payload.teacher_name || currentUser?.fullName || currentUser?.full_name || currentUser?.name || 'Bapak/Ibu Guru';
    const fullPayload = {
      ...payload,
      teacherId: tId,
      teacher_id: tId,
      teacherName: tName,
      teacher_name: tName,
    };
    const res = await fetchJson('/assignments', {
      method: 'POST',
      body: JSON.stringify(fullPayload),
    });
    const local = getLocal('assignments', INITIAL_ASSIGNMENTS);
    const newAssignment = {
      id: `tug-${Date.now()}`,
      createdAt: new Date().toISOString(),
      submittedCount: 0,
      status: 'ACTIVE',
      ...fullPayload,
    };
    setLocal('assignments', [newAssignment, ...local]);
    return res.success ? res.data : newAssignment;
  },

  updateAssignment: async (id, payload) => {
    const res = await fetchJson(`/assignments/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    const local = getLocal('assignments', INITIAL_ASSIGNMENTS);
    const updated = local.map((item) => (item.id === id ? { ...item, ...payload } : item));
    setLocal('assignments', updated);
    return res.success ? res.data : payload;
  },

  deleteAssignment: async (id) => {
    const res = await fetchJson(`/assignments/${id}`, {
      method: 'DELETE',
    });
    const local = getLocal('assignments', INITIAL_ASSIGNMENTS);
    const filtered = local.filter((item) => item.id !== id);
    setLocal('assignments', filtered);
    if (!res.success && res.error && res.error.code !== 404) {
      throw new Error(res.error.message || 'Gagal menghapus tugas di server');
    }
    return true;
  },

  submitAssignment: async (assignmentId, payload) => {
    const res = await fetchJson(`/assignments/${assignmentId}/submissions`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const key = `submissions_${assignmentId}`;
    const localSubmissions = getLocal(key, []);
    const submission = {
      id: `sub-${Date.now()}`,
      assignmentId,
      submittedAt: new Date().toISOString(),
      status: 'SUBMITTED',
      ...payload,
    };
    setLocal(key, [submission, ...localSubmissions]);
    return res.success ? res.data : submission;
  },

  getSubmissions: async (assignmentId) => {
    const res = await fetchJson(`/assignments/${assignmentId}/submissions`);
    if (res.success && res.data && res.data.length > 0) return res.data;
    const key = `submissions_${assignmentId}`;
    return getLocal(key, []);
  },

  gradeSubmission: async (submissionId, score, feedback) => {
    const res = await fetchJson(`/submissions/${submissionId}/grade`, {
      method: 'PUT',
      body: JSON.stringify({ score, feedback }),
    });
    return res.success;
  },

  getStudentSubmission: async (assignmentId, studentId) => {
    const key = `submissions_${assignmentId}`;
    const localSubmissions = getLocal(key, []);
    return localSubmissions.find((s) => s.studentId === studentId) || null;
  },

  // =================== CBT E-UJIAN ===================
  getExams: async (params = {}) => {
    const queryParts = [];
    if (params.className) {
      queryParts.push(`class_name=${encodeURIComponent(params.className)}`);
    }
    const channelFilter = params.channel ? normalizeChannel(params.channel) : '';
    if (channelFilter) {
      queryParts.push(`channel=${encodeURIComponent(channelFilter)}`);
    }
    const query = queryParts.length > 0 ? `?${queryParts.join('&')}` : '';
    // Retry otomatis hingga 3x jika koneksi sibuk sesaat agar daftar ujian tidak pernah tampil kosong
    let res = null;
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      res = await fetchJson(`/exams${query}`);
      if (res && res.success && Array.isArray(res.data)) break;
      if (attempt < 3) {
        await new Promise((r) => setTimeout(r, attempt * 600));
      }
    }

    let mapped = [];
    if (res && res.success && Array.isArray(res.data)) {
      mapped = res.data.map(mapExamItem).filter(Boolean);
    } else {
      const local = getLocal('exams', INITIAL_EXAMS);
      mapped = local.map(mapExamItem).filter(Boolean);
    }

    let scoped = filterItemsByCurrentUserScope(mapped, params);
    if (params.className) {
      scoped = scoped.filter((e) => normalizeClassCode(e.className) === normalizeClassCode(params.className));
    }
    if (channelFilter) {
      scoped = scoped.filter((e) => resolveExamChannel(e) === channelFilter);
    }
    return scoped;
  },

  getChannelSummary: async () => {
    const res = await fetchJson('/exams/channels/summary');
    if (res && res.success && res.data) {
      return res.data;
    }
    return { channels: [], proctor_can_view_scores: true };
  },

  getExamById: async (id) => {
    const res = await fetchJson(`/exams/${id}`);
    const local = getLocal('exams', INITIAL_EXAMS);
    const rawExam = (res.success && res.data) ? res.data : local.find((e) => e.id === id);
    if (!rawExam) return null;
    return mapExamItem(rawExam);
  },

  createExam: async (payload) => {
    const currentUser = tokenStorage.getUser();
    const currentTeacherId = payload.teacherId || payload.teacher_id || currentUser?.id || currentUser?.nimNip || currentUser?.nip || currentUser?.username || '';
    const currentTeacherName = payload.teacherName || payload.teacher_name || currentUser?.fullName || currentUser?.full_name || currentUser?.name || 'Bapak/Ibu Guru';
    const rawCat = String(payload.examCategory || payload.exam_category || '').toUpperCase();
    const explicitChannel = normalizeChannel(payload.examChannel || payload.exam_channel);
    const resolvedChannel = explicitChannel || normalizeChannel(rawCat) || (payload.targetGradeLevel || payload.isCoordinatorExam ? 'UAS' : 'BELAJAR');
    const resolvedCategory = channelToCategory(resolvedChannel);
    const isCoordCat = ['SEMESTER_UAS', 'SEMESTER_UTS', 'TKA'].includes(resolvedCategory);
    const isUas = isCoordCat || Boolean(payload.targetGradeLevel) || Boolean(payload.isCoordinatorExam);
    const requiresProctor = resolvedChannel === 'UAS' || resolvedChannel === 'TKA';
    const generatedPin = payload.supervisorPin || (isUas ? generateRandomPin(6) : '');
    const showScore = payload.showScoreToStudent !== false ? 1 : 0;
    const showAnswers = payload.showAnswersToStudent ? 1 : 0;
    const shuffleQ = payload.shuffleQuestions ? 1 : 0;
    const shuffleOpt = payload.shuffleOptions ? 1 : 0;

    let desc = payload.description || '';
    desc = desc
      .replace(/\[CAT:(?:SEMESTER_UAS|SEMESTER_UTS|TKA|REGULAR)\]/gi, '')
      .replace(/\[ASAS:\d+\]/gi, '')
      .replace(/\[PIN:[A-Z0-9]+\]/gi, '')
      .replace(/\[SCORE:[01]\]/gi, '')
      .replace(/\[ANSWERS:[01]\]/gi, '')
      .replace(/\[SHUFFLE_Q:[01]\]/gi, '')
      .replace(/\[SHUFFLE_OPT:[01]\]/gi, '')
      .trim();

    let tags = `[CAT:${resolvedCategory}][SCORE:${showScore}][ANSWERS:${showAnswers}][SHUFFLE_Q:${shuffleQ}][SHUFFLE_OPT:${shuffleOpt}]`;
    if (isUas) {
      const lvl = payload.targetGradeLevel || '7';
      tags = `[ASAS:${lvl}]${generatedPin ? `[PIN:${generatedPin}]` : ''}${tags}`;
    }
    desc = `${tags} ${desc}`.trim();

    const enhancedPayload = {
      ...payload,
      description: desc,
      class_code: payload.className || payload.class_code,
      course_name: payload.subject || payload.course_name,
      course_id: payload.subjectCode || payload.course_id || 'MAPEL',
      duration_minutes: Number(payload.durationMinutes || payload.duration_minutes || 60),
      teacherId: currentTeacherId,
      teacher_id: currentTeacherId,
      teacherName: currentTeacherName,
      teacher_name: currentTeacherName,
      token: (payload.token || '').toUpperCase(),
      examCategory: resolvedCategory,
      exam_category: resolvedCategory,
      examChannel: resolvedChannel,
      exam_channel: resolvedChannel,
      requiresProctor,
      requires_proctor: requiresProctor,
      target_grade_level: isUas ? (payload.targetGradeLevel || '7') : '',
      target_classes: payload.targetClasses || [],
      is_coordinator_exam: isUas,
      supervisor_pin: generatedPin.toUpperCase(),
      supervisorPin: generatedPin.toUpperCase(),
      showScoreToStudent: showScore === 1,
      show_score_to_student: showScore === 1,
      showAnswersToStudent: showAnswers === 1,
      show_answers_to_student: showAnswers === 1,
    };
    const res = await fetchJson('/exams', {
      method: 'POST',
      body: JSON.stringify(enhancedPayload),
    });
    const local = getLocal('exams', INITIAL_EXAMS);
    const newExam = {
      id: res.data?.id || `cbt-${Date.now()}`,
      createdAt: new Date().toISOString(),
      status: payload.status || 'UPCOMING',
      isActive: true,
      ...enhancedPayload,
      className: enhancedPayload.class_code,
      subject: enhancedPayload.course_name,
      durationMinutes: enhancedPayload.duration_minutes,
      teacherName: enhancedPayload.teacher_name,
      supervisorPin: enhancedPayload.supervisor_pin,
    };
    setLocal('exams', [newExam, ...local]);
    return res.success && res.data ? mapExamItem(res.data) : mapExamItem(newExam);
  },

  updateExam: async (id, rawPayload) => {
    const existingLocal = getLocal('exams', INITIAL_EXAMS).find((e) => e.id === id) || {};
    const payload = { ...existingLocal, ...rawPayload };
    const rawCat = String(payload.examCategory || payload.exam_category || '').toUpperCase();
    const explicitChannel = normalizeChannel(payload.examChannel || payload.exam_channel);
    const resolvedChannel = explicitChannel || normalizeChannel(rawCat) || (payload.targetGradeLevel || payload.isCoordinatorExam ? 'UAS' : 'BELAJAR');
    const resolvedCategory = channelToCategory(resolvedChannel);
    const isCoordCat = ['SEMESTER_UAS', 'SEMESTER_UTS', 'TKA'].includes(resolvedCategory);
    const isUas = isCoordCat || Boolean(payload.targetGradeLevel) || Boolean(payload.isCoordinatorExam);
    const requiresProctor = resolvedChannel === 'UAS' || resolvedChannel === 'TKA';
    const showScore = payload.showScoreToStudent !== undefined ? (payload.showScoreToStudent ? 1 : 0) : 1;
    const showAnswers = payload.showAnswersToStudent !== undefined ? (payload.showAnswersToStudent ? 1 : 0) : 0;
    const shuffleQ = payload.shuffleQuestions ? 1 : 0;
    const shuffleOpt = payload.shuffleOptions ? 1 : 0;

    let desc = payload.description || '';
    desc = desc
      .replace(/\[CAT:(?:SEMESTER_UAS|SEMESTER_UTS|TKA|REGULAR)\]/gi, '')
      .replace(/\[ASAS:\d+\]/gi, '')
      .replace(/\[PIN:[A-Z0-9]+\]/gi, '')
      .replace(/\[SCORE:[01]\]/gi, '')
      .replace(/\[ANSWERS:[01]\]/gi, '')
      .replace(/\[SHUFFLE_Q:[01]\]/gi, '')
      .replace(/\[SHUFFLE_OPT:[01]\]/gi, '')
      .trim();

    let tags = `[CAT:${resolvedCategory}][SCORE:${showScore}][ANSWERS:${showAnswers}][SHUFFLE_Q:${shuffleQ}][SHUFFLE_OPT:${shuffleOpt}]`;
    if (isUas) {
      const lvl = payload.targetGradeLevel || '7';
      const pin = payload.supervisorPin || '';
      tags = `[ASAS:${lvl}]${pin ? `[PIN:${pin}]` : ''}${tags}`;
    }
    desc = `${tags} ${desc}`.trim();

    const enhancedPayload = {
      ...payload,
      id,
      description: desc,
      showScoreToStudent: showScore === 1,
      show_score_to_student: showScore === 1,
      showAnswersToStudent: showAnswers === 1,
      show_answers_to_student: showAnswers === 1,
      ...(payload.className ? { class_code: payload.className } : {}),
      ...(payload.subject ? { course_name: payload.subject } : {}),
      ...(payload.subjectCode ? { course_id: payload.subjectCode } : {}),
      ...(payload.durationMinutes ? { duration_minutes: Number(payload.durationMinutes) } : {}),
      ...(payload.teacherName ? { teacher_name: payload.teacherName } : {}),
      ...(payload.teacherId ? { teacher_id: payload.teacherId } : {}),
      ...(payload.token ? { token: payload.token.toUpperCase() } : {}),
      examCategory: resolvedCategory,
      exam_category: resolvedCategory,
      examChannel: resolvedChannel,
      exam_channel: resolvedChannel,
      requiresProctor,
      requires_proctor: requiresProctor,
      target_grade_level: isUas ? (payload.targetGradeLevel || '7') : '',
      supervisor_pin: isUas ? String(payload.supervisorPin || '').toUpperCase() : '',
      is_coordinator_exam: isUas,
      ...(payload.status ? { status: payload.status } : {}),
      ...(payload.startDateTime ? { startDateTime: payload.startDateTime, start_time: payload.startDateTime } : {}),
      ...(payload.endDateTime ? { endDateTime: payload.endDateTime, end_time: payload.endDateTime } : {}),
      ...(payload.scheduledDate ? { scheduledDate: payload.scheduledDate } : {}),
      ...(payload.startTime ? { startTime: payload.startTime } : {}),
      ...(payload.endTime ? { endTime: payload.endTime } : {}),
    };

    const res = await fetchJson(`/exams/${id}`, {
      method: 'PUT',
      body: JSON.stringify(enhancedPayload),
    });

    const local = getLocal('exams', INITIAL_EXAMS);
    const updated = local.map((e) => {
      if (e.id === id) {
        return {
          ...e,
          ...enhancedPayload,
          status: payload.status || e.status,
          className: enhancedPayload.class_code || payload.className || e.className,
          subject: enhancedPayload.course_name || payload.subject || e.subject,
          subjectCode: enhancedPayload.course_id || payload.subjectCode || e.subjectCode,
          teacherName: enhancedPayload.teacher_name || payload.teacherName || e.teacherName,
          token: (enhancedPayload.token || e.token || '').toUpperCase(),
          examCategory: resolvedCategory,
          examChannel: resolvedChannel,
          requiresProctor,
          targetGradeLevel: payload.targetGradeLevel || e.targetGradeLevel,
          supervisorPin: payload.supervisorPin || e.supervisorPin,
          showScoreToStudent: showScore === 1,
          show_score_to_student: showScore === 1,
          showAnswersToStudent: showAnswers === 1,
          show_answers_to_student: showAnswers === 1,
        };
      }
      return e;
    });
    setLocal('exams', updated);

    if (!res.success && res.error) {
      console.warn(`[updateExam] PUT /exams/${id} error:`, res.error);
    }
    const finalResult = res?.data || updated.find((e) => e.id === id) || null;
    return mapExamItem(finalResult);
  },

  deleteExam: async (id) => {
    await fetchJson(`/exams/${id}`, { method: 'DELETE' }).catch(() => {});
    const local = getLocal('exams', INITIAL_EXAMS);
    const filtered = local.filter((e) => e.id !== id);
    setLocal('exams', filtered);
    const allQuestions = getLocal('questions', INITIAL_QUESTIONS);
    delete allQuestions[id];
    setLocal('questions', allQuestions);
    return true;
  },

  getStudents: async (className = '') => {
    return elearningApi.getStudentsByClass(className);
  },

  getStudentsByClass: async (className = '') => {
    try {
      const { accountApiAdapter } = await import('@/lib/features/auth/infrastructure/accountApiAdapter');
      const list = await accountApiAdapter.getStudents(className);
      if (Array.isArray(list) && list.length > 0) {
        if (!className) return list;

        const normalize = (c) =>
          String(c || '')
            .toLowerCase()
            .trim()
            .replace(/^kelas\s*/, '')
            .replace(/^rombel\s*/, '')
            .replace(/[^a-z0-9]/g, '')
            .replace(/^viii/, '8')
            .replace(/^vii/, '7')
            .replace(/^ix/, '9');

        const targetNorm = normalize(className);

        return list.filter((s) => {
          const sClassNorm = normalize(s.className || s.class_name || s.rombel || '');
          return (
            sClassNorm === targetNorm ||
            (sClassNorm && targetNorm && (sClassNorm.includes(targetNorm) || targetNorm.includes(sClassNorm)))
          );
        });
      }
      return [];
    } catch {
      return [];
    }
  },

  getExamQuestionsVersion: async (examId) => {
    try {
      const res = await fetchJson(`/exams/${examId}/questions/version`);
      if (res?.success && res?.data?.version) {
        return String(res.data.version);
      }
    } catch (_) {}
    return null;
  },

  getExamQuestions: async (examId) => {
    const allQuestions = getLocal('questions', INITIAL_QUESTIONS);
    const localList = allQuestions[examId] || [];

    // Retry otomatis hingga 3x jika koneksi sibuk/timeout sesaat agar soal tidak pernah kosong
    let res = null;
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      res = await fetchJson(`/exams/${examId}/questions`);
      if (res && res.success && Array.isArray(res.data)) break;
      if (attempt < 3) {
        await new Promise((r) => setTimeout(r, attempt * 600));
      }
    }
    let rawList = [];
    if (res && res.success && Array.isArray(res.data) && res.data.length > 0) {
      rawList = res.data;
    } else {
      rawList = localList;
    }

    const extractSpenspraMeta = (text) => {
      if (!text || typeof text !== 'string') return { cleanText: text || '', meta: null };
      const match = text.match(/<!--SPENSPRA_META:([\s\S]*?)-->/);
      if (!match) return { cleanText: text, meta: null };
      try {
        const meta = JSON.parse(match[1]);
        const cleanText = text.replace(/<!--SPENSPRA_META:[\s\S]*?-->/, '').trim();
        return { cleanText, meta };
      } catch {
        return { cleanText: text, meta: null };
      }
    };

    return rawList.map((q, idx) => {
      const localQ = localList.find((lq) => String(lq.id) === String(q.id)) || {};
      const rawText = q.questionText || q.question_text || '';
      const { cleanText, meta } = extractSpenspraMeta(rawText);

      const qType = meta?.type || q.type || (q.question_type === 'PILIHAN_GANDA' ? 'MCQ' : q.question_type) || localQ.type || 'MCQ';

      let options = q.options;
      if (!Array.isArray(options) || options.length === 0) {
        options = [];
        if (q.option_a) options.push({ key: 'A', text: q.option_a });
        if (q.option_b) options.push({ key: 'B', text: q.option_b });
        if (q.option_c) options.push({ key: 'C', text: q.option_c });
        if (q.option_d) options.push({ key: 'D', text: q.option_d });
        if (q.option_e) options.push({ key: 'E', text: q.option_e });
      }
      if (options.length === 0 && Array.isArray(localQ.options)) {
        options = localQ.options;
      }

      const rawPairs = (meta?.matchingPairs && meta.matchingPairs.length > 0)
        ? meta.matchingPairs
        : ((Array.isArray(q.matchingPairs) && q.matchingPairs.length > 0)
            ? q.matchingPairs
            : (Array.isArray(localQ.matchingPairs) ? localQ.matchingPairs : []));
      const matchingPairs = rawPairs.map((p, pIdx) => {
        const cleanRights = Array.isArray(p.rights)
          ? p.rights.map((r) => String(r || '').trim()).filter(Boolean)
          : undefined;
        const cleanRight = (p.right || (cleanRights && cleanRights[0]) || '').trim();
        return {
          ...p,
          id: p.id !== undefined && p.id !== null && p.id !== '' ? p.id : pIdx + 1,
          left: (p.left || '').trim(),
          right: cleanRight,
          ...(cleanRights && cleanRights.length > 0 ? { rights: cleanRights } : {}),
        };
      });

      const matchingRightOptions = (Array.isArray(meta?.matchingRightOptions) && meta.matchingRightOptions.length > 0)
        ? meta.matchingRightOptions.map((s) => String(s || '').trim()).filter(Boolean)
        : ((Array.isArray(q.matchingRightOptions) && q.matchingRightOptions.length > 0)
            ? q.matchingRightOptions.map((s) => String(s || '').trim()).filter(Boolean)
            : (Array.isArray(localQ.matchingRightOptions) && localQ.matchingRightOptions.length > 0
                ? localQ.matchingRightOptions.map((s) => String(s || '').trim()).filter(Boolean)
                : []));

      const matchingMultiSelect = typeof meta?.matchingMultiSelect === 'boolean'
        ? meta.matchingMultiSelect
        : (typeof q.matchingMultiSelect === 'boolean'
            ? q.matchingMultiSelect
            : Boolean(localQ.matchingMultiSelect));

      const rawCorrectStr = String(q.correctOption || q.correct_answer || localQ.correctOption || '').trim();

      let correctOptions = (meta?.correctOptions && meta.correctOptions.length > 0)
        ? meta.correctOptions
        : ((Array.isArray(q.correctOptions) && q.correctOptions.length > 0)
            ? q.correctOptions
            : (Array.isArray(localQ.correctOptions) && localQ.correctOptions.length > 0
                ? localQ.correctOptions
                : []));
      if (qType === 'COMPLEX_MCQ' && rawCorrectStr && rawCorrectStr !== '-') {
        const splitFromStr = rawCorrectStr.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
        if (splitFromStr.length > correctOptions.length) {
          correctOptions = splitFromStr;
        }
      }

      const trueFalseAnswer = typeof meta?.trueFalseAnswer === 'boolean'
        ? meta.trueFalseAnswer
        : (typeof q.trueFalseAnswer === 'boolean'
            ? q.trueFalseAnswer
            : (typeof localQ.trueFalseAnswer === 'boolean'
                ? localQ.trueFalseAnswer
                : (rawCorrectStr.toUpperCase() !== 'FALSE' && rawCorrectStr.toUpperCase() !== 'SALAH' && rawCorrectStr.toUpperCase() !== 'F')));

      const correctOption = qType === 'COMPLEX_MCQ' && correctOptions.length > 0
        ? correctOptions.join(',')
        : (qType === 'TRUE_FALSE'
            ? (trueFalseAnswer ? 'TRUE' : 'FALSE')
            : (rawCorrectStr || 'A'));
      const stimulusText = meta?.stimulusText || q.stimulusText || localQ.stimulusText || '';
      const essayRubric = meta?.essayRubric || q.essayRubric || q.essay_rubric || localQ.essayRubric || '';

      return {
        id: q.id || localQ.id || `q-${idx + 1}`,
        examId: q.examId || q.exam_id || examId,
        questionNumber: q.questionNumber || q.question_number || idx + 1,
        type: qType,
        questionText: cleanText || localQ.questionText || '',
        stimulusText,
        imageUrl: q.imageUrl || q.image_url || localQ.imageUrl || '',
        options,
        correctOption,
        correctOptions,
        trueFalseAnswer,
        matchingPairs,
        matchingRightOptions,
        matchingMultiSelect,
        essayRubric,
        points: Number(q.points || q.score_weight || localQ.points || 10),
      };
    });
  },

  saveExamQuestions: async (examId, questions) => {
    const normalizedQuestions = (Array.isArray(questions) ? questions : []).map((q, i) => {
      const pts = Number(q.points ?? q.score_weight);
      const safePoints = Number.isFinite(pts) && pts > 0 ? pts : 10;
      const qNum = Number(q.questionNumber ?? q.question_number);
      const safeNum = Number.isFinite(qNum) && qNum > 0 ? Math.trunc(qNum) : i + 1;
      const corr = q.correctOption !== undefined ? String(q.correctOption) : String(q.correct_answer || '');
      return {
        ...q,
        questionNumber: safeNum,
        question_number: safeNum,
        points: safePoints,
        score_weight: safePoints,
        correctOption: corr,
        correct_answer: corr,
      };
    });

    const res = await fetchJson(`/exams/${examId}/questions`, {
      method: 'PUT',
      body: JSON.stringify({ questions: normalizedQuestions }),
    });

    if (!res?.success) {
      const errCode = String(res?.error?.code || '').toUpperCase();
      if (errCode === 'NOT_FOUND' || res?.error?.code === 404 || String(res?.error?.message || '').toLowerCase() === 'not found') {
        throw new Error(
          'Ujian belum tercatat di server (data lama di penyimpanan lokal). Silakan muat ulang halaman lalu buat ulang jadwal ujian terlebih dahulu.'
        );
      }
      const errMsg =
        res?.error?.message ||
        (typeof res?.error === 'string' ? res.error : '') ||
        res?.message ||
        'Gagal menyimpan soal ke server. Pastikan sesi login masih aktif dan ukuran gambar tidak terlalu besar.';
      throw new Error(errMsg);
    }

    const merged = Array.isArray(res?.data)
      ? normalizedQuestions.map((origQ, i) => {
          const srvQ = res.data[i] || res.data.find((sq) => sq.id === origQ.id) || {};
          return {
            ...origQ,
            id: srvQ.id || origQ.id,
            questionNumber: origQ.questionNumber || i + 1,
          };
        })
      : normalizedQuestions;

    const allQuestions = getLocal('questions', INITIAL_QUESTIONS);
    allQuestions[examId] = merged;
    setLocal('questions', allQuestions);

    const exams = getLocal('exams', INITIAL_EXAMS);
    const idx = exams.findIndex((e) => e.id === examId);
    if (idx >= 0) {
      exams[idx].totalQuestions = merged.length;
      setLocal('exams', exams);
    }

    return merged;
  },

  // =================== MATA PELAJARAN (COURSES / SUBJECTS) ===================
  getSubjects: async () => {
    // Sumber utama adalah master mata pelajaran Admin e-Rapor.
    // SSO hanya fallback jika endpoint e-Rapor benar-benar tidak tersedia.
    const raporBase = getRaporApiBase();
    const [ssoRes, raporRes, beRes] = await Promise.all([
      fetchSsoJson('/school/courses').catch(() => null),
      fetchPublicJson(`${raporBase}/school/courses`).catch(() => null),
      fetchJson('/school/courses').catch(() => null),
    ]);

    const rawCourses = [];
    if (raporRes?.success && Array.isArray(raporRes.data)) rawCourses.push(...raporRes.data);
    else if (Array.isArray(raporRes)) rawCourses.push(...raporRes);
    else if (Array.isArray(raporRes?.data?.courses)) rawCourses.push(...raporRes.data.courses);

    if (rawCourses.length === 0) {
      if (ssoRes?.success && Array.isArray(ssoRes.data)) rawCourses.push(...ssoRes.data);
      else if (Array.isArray(ssoRes)) rawCourses.push(...ssoRes);
      else if (Array.isArray(ssoRes?.data?.courses)) rawCourses.push(...ssoRes.data.courses);
      if (beRes?.success && Array.isArray(beRes.data)) rawCourses.push(...beRes.data);
    }

    const mergedMap = new Map();
    
    // Gunakan hanya mata pelajaran yang terdaftar pada master SSO/e-Rapor.
    // Jangan menambahkan daftar mapel hardcode sebagai fallback.
    rawCourses.forEach((c) => {
      if (!c) return;
      const code = (c.code || c.course_code || c.id || '').toUpperCase();
      const name = c.name || c.course_name || c.title || code;
      if (!code && !name) return;
      if (code === 'UMUM' || /pembelajaran umum|wali kelas/i.test(name)) return;

      const effectiveCode = code || name.slice(0, 3).toUpperCase();
      const existing = mergedMap.get(effectiveCode) || {};

      mergedMap.set(effectiveCode, {
        id: c.id || `crs-${effectiveCode.toLowerCase()}`,
        code: effectiveCode,
        name: name,
        category: c.category || existing.category || 'Umum',
        color: c.color || existing.color || 'indigo',
        icon: c.icon || existing.icon || '📚',
        description: c.description || existing.description || `Mata Pelajaran ${name}`,
      });
    });

    const result = Array.from(mergedMap.values());
    setLocal('subjects', result);
    return result;
  },

  createSubject: async (payload) => {
    await fetchSsoJson('/school/courses', {
      method: 'POST',
      body: JSON.stringify(payload),
    }).catch(() => {});

    const list = getLocal('custom_subjects', []);
    const newSubject = {
      id: `crs-${Date.now()}`,
      code: (payload.code || 'MAPEL').toUpperCase(),
      name: payload.name || 'Mata Pelajaran Baru',
      category: payload.category || 'Umum',
      color: payload.color || 'indigo',
      icon: payload.icon || '📚',
      description: payload.description || '',
      ...payload,
    };
    setLocal('custom_subjects', [...list, newSubject]);
    return newSubject;
  },

  // =================== KELAS / ROMBEL (CLASSES) ===================
  getClasses: async (forceRefresh = false) => {
    if (!forceRefresh && _classesCache.data && Date.now() - _classesCache.ts < CLASSES_CACHE_TTL_MS) {
      return _classesCache.data;
    }
    if (!forceRefresh && _classesInFlight) {
      return _classesInFlight;
    }

    _classesInFlight = (async () => {
      // Sumber utama adalah master rombel Admin e-Rapor/SSO (fallback berurutan, bukan fan-out paralel 3x).
      const raporBase = getRaporApiBase();
      let rawList = extractClassesArray(await fetchPublicJson(`${raporBase}/school/classes`).catch(() => null));

      if (rawList.length === 0) {
        rawList = extractClassesArray(await fetchSsoJson('/school/classes').catch(() => null));
      }
      if (rawList.length === 0) {
        rawList = extractClassesArray(await fetchJson('/school/classes').catch(() => null));
      }

      const mergedMap = new Map();
      rawList.forEach((c) => {
        if (!c) return;
        const rawName = typeof c === 'string' ? c : (c.name || c.class_name || c.class_code || '');
        const cleanName = rawName.replace(/^Kelas\s*/i, '').trim().toUpperCase();
        if (!cleanName) return;

        const levelNum = Number(c.level) ||
          (cleanName.startsWith('VII') || cleanName.startsWith('7') ? 7 :
           cleanName.startsWith('VIII') || cleanName.startsWith('8') ? 8 :
           cleanName.startsWith('IX') || cleanName.startsWith('9') ? 9 : 0);

        mergedMap.set(cleanName, {
          id: c.id || `cls-${cleanName.toLowerCase()}`,
          name: cleanName,
          level: levelNum,
          academicYear: c.academic_year || c.academicYear || getSchoolAcademicPeriod().year,
          teacherId: c.teacher_id || c.dosen_id || null,
          teacherName: c.teacher_name || null,
          courseId: c.course_id || null,
          courseName: c.course_name || null,
          courseCode: c.course_code || null,
        });
      });

      const result = Array.from(mergedMap.values()).sort((a, b) => {
        if (a.level !== b.level) return a.level - b.level;
        return a.name.localeCompare(b.name, undefined, { numeric: true });
      });

      if (result.length > 0) {
        _classesCache = { data: result, ts: Date.now() };
      }
      setLocal('classes', result);
      return result;
    })().finally(() => {
      _classesInFlight = null;
    });

    return _classesInFlight;
  },

  createClass: async (payload) => {
    await fetchSsoJson('/school/classes', {
      method: 'POST',
      body: JSON.stringify(payload),
    }).catch(() => {});

    invalidateClassesClientCache();

    const list = getLocal('custom_classes', []);
    const cleanName = (payload.name || payload.className || '7A').replace(/^Kelas\s*/i, '').trim().toUpperCase();
    const newClass = {
      id: `cls-${Date.now()}`,
      name: cleanName,
      level: Number(payload.level) || 7,
      academicYear: payload.academicYear || getSchoolAcademicPeriod().year,
      ...payload,
    };
    setLocal('custom_classes', [...list, newClass]);
    return newClass;
  },

  getClassAssignments: async (forceRefresh = false) => {
    if (!forceRefresh && _classAssignmentsCache.data && Date.now() - _classAssignmentsCache.ts < CLASSES_CACHE_TTL_MS) {
      return _classAssignmentsCache.data;
    }
    if (!forceRefresh && _classAssignmentsInFlight) {
      return _classAssignmentsInFlight;
    }

    _classAssignmentsInFlight = (async () => {
      try {
        const ssoBase = getSsoApiBase();
        const raporBase = getRaporApiBase();
        const token = tokenStorage.getToken();
        const institutionId =
          typeof tokenStorage.getInstitutionId === 'function'
            ? tokenStorage.getInstitutionId()
            : 'smpn1prambon';
        const authHeaders = {
          Accept: 'application/json',
          ...(institutionId ? { 'X-Institution-Id': institutionId } : {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        };
        const fetchWithAuth = async (url) => {
          try {
            const res = await fetch(url, {
              method: 'GET',
              credentials: 'include',
              headers: authHeaders,
            });
            if (!res.ok) return null;
            const json = await res.json();
            return json?.data || json;
          } catch {
            return null;
          }
        };

        const hasAssignmentMeta = (items) =>
          Array.isArray(items) &&
          items.some((a) => a && (a.course_name || a.course_code || a.course_id || a.teacher_id || a.dosen_id));

        // Prioritaskan plotting guru pengampu terbaru dari e-Rapor terlebih dahulu; fallback bila kosong/tanpa metadata pengampu.
        let list = extractClassesArray(await fetchWithAuth(`${raporBase}/school/classes`));
        if (!hasAssignmentMeta(list)) {
          const ssoList = extractClassesArray(await fetchWithAuth(`${ssoBase}/school/classes`));
          if (hasAssignmentMeta(ssoList)) {
            list = list.length > 0 ? [...list, ...ssoList] : ssoList;
          } else if (list.length === 0) {
            list = ssoList;
          }
        }
        if (!hasAssignmentMeta(list)) {
          const localList = extractClassesArray(await fetchJson('/school/classes').then((r) => r?.data || r).catch(() => null));
          if (hasAssignmentMeta(localList)) {
            list = list.length > 0 ? [...list, ...localList] : localList;
          } else if (list.length === 0) {
            list = localList;
          }
        }

        if (list.length > 0) {
          _classAssignmentsCache = { data: list, ts: Date.now() };
        }
        return list;
      } catch {
        return [];
      }
    })().finally(() => {
      _classAssignmentsInFlight = null;
    });

    return _classAssignmentsInFlight;
  },

  getTeacherScope: async (customUser = null) => {
    const currentUser = customUser || tokenStorage.getUser();
    const roleUpper = String(currentUser?.roleName || currentUser?.role || currentUser?.peran || '').toUpperCase();
    const isGuru = roleUpper === 'GURU' || roleUpper.includes('GURU') || roleUpper.includes('TEACHER') || roleUpper.includes('WALI');

    const ssoBase = getSsoApiBase();
    const raporBase = getRaporApiBase();

    const [subjData, clsData, rawAssignments, ssoAccountsRes, raporTeachersRes] = await Promise.all([
      elearningApi.getSubjects(),
      elearningApi.getClasses(),
      elearningApi.getClassAssignments(),
      fetchPublicJson(`${ssoBase}/accounts?role=GURU`),
      fetchPublicJson(`${raporBase}/school/teachers`),
    ]);

    // Jika bukan guru (Super Admin / Admin), akses semua master data
    if (!isGuru) {
      return {
        isGuru: false,
        subjects: subjData || [],
        classes: clsData || [],
        assignments: rawAssignments || [],
      };
    }

    const myId = String(currentUser?.id || currentUser?.person_id || '').toLowerCase().trim();
    const myNip = String(currentUser?.nimNip || currentUser?.nip || '').toLowerCase().trim();
    const myUsername = String(currentUser?.username || '').toLowerCase().trim();
    const myName = cleanTeacherNameStr(currentUser?.fullName || currentUser?.full_name || currentUser?.name || '');

    // Kumpulkan seluruh data guru terdaftar dari SSO & e-Rapor untuk mencocokkan profil aktif
    const teacherProfiles = [];
    const appendProfiles = (res) => {
      if (!res) return;
      if (Array.isArray(res)) teacherProfiles.push(...res);
      else if (Array.isArray(res?.data)) teacherProfiles.push(...res.data);
      else if (Array.isArray(res?.teachers)) teacherProfiles.push(...res.teachers);
    };
    appendProfiles(ssoAccountsRes);
    appendProfiles(raporTeachersRes);

    const matchedProfiles = teacherProfiles.filter((t) => {
      if (!t) return false;
      const tId = String(t.id || t.person_id || '').toLowerCase().trim();
      const tNip = String(t.nim_nip || t.nimNip || t.nip || '').toLowerCase().trim();
      const tUsername = String(t.username || '').toLowerCase().trim();
      const tName = cleanTeacherNameStr(t.full_name || t.fullName || t.name || '');

      if (myId && tId && (tId === myId || myId.includes(tId) || tId.includes(myId))) return true;
      if (myNip && tNip && (tNip === myNip || tId === myNip)) return true;
      if (myUsername && tUsername && tUsername === myUsername) return true;
      if (myName && tName && (tName === myName || tName.includes(myName) || myName.includes(tName))) return true;
      if (myUsername && tName && (tName === myUsername || tName.includes(myUsername))) return true;
      return false;
    });

    const teacherIdSet = new Set();
    const teacherNipSet = new Set();
    const teacherNameSet = new Set();
    if (myId) teacherIdSet.add(myId);
    if (currentUser?.person_id) teacherIdSet.add(String(currentUser.person_id).toLowerCase().trim());
    if (myNip) teacherNipSet.add(myNip);
    if (myName) teacherNameSet.add(myName);
    if (myUsername) teacherNameSet.add(cleanTeacherNameStr(myUsername));

    const teacherCourseNames = new Set();
    const teacherCourseCodes = new Set();
    const teacherClassCodes = new Set();

    // A. Ambil dari seluruh matchedProfiles (profil SSO & e-Rapor, termasuk jika UUID berbeda antar layanan)
    matchedProfiles.forEach((profile) => {
      if (profile.id) teacherIdSet.add(String(profile.id).toLowerCase().trim());
      if (profile.person_id) teacherIdSet.add(String(profile.person_id).toLowerCase().trim());
      const pNip = String(profile.nim_nip || profile.nimNip || profile.nip || '').toLowerCase().trim();
      if (pNip) teacherNipSet.add(pNip);
      const pUsername = cleanTeacherNameStr(profile.username || '');
      if (pUsername) teacherNameSet.add(pUsername);
      const pName = cleanTeacherNameStr(profile.full_name || profile.fullName || profile.name || '');
      if (pName) teacherNameSet.add(pName);

      const pCourses = profile.course_names || profile.courseNames || [];
      if (Array.isArray(pCourses)) {
        pCourses.forEach((c) => {
          const cName = typeof c === 'string' ? c.trim().toLowerCase() : (c.name || '').trim().toLowerCase();
          const cCode = typeof c === 'string' ? c.trim().toUpperCase() : (c.code || '').trim().toUpperCase();
          if (cName) teacherCourseNames.add(cName);
          if (cCode) teacherCourseCodes.add(cCode);
        });
      }
      const pClasses = profile.class_codes || profile.classCodes || [];
      if (Array.isArray(pClasses)) {
        pClasses.forEach((cc) => {
          const clean = String(typeof cc === 'string' ? cc : cc.name || cc.code || '').replace(/^Kelas\s*/i, '').trim().toUpperCase();
          if (clean) teacherClassCodes.add(clean);
        });
      }
      if (profile.class_name) {
        const cleanWalas = String(profile.class_name).replace(/^Kelas\s*/i, '').trim().toUpperCase();
        if (cleanWalas) teacherClassCodes.add(cleanWalas);
      }
    });

    if (matchedProfiles.length > 0) {
      // Self-heal local session agar tidak perlu logout/login ulang
      try {
        const updatedUser = {
          ...currentUser,
          courseNames: Array.from(teacherCourseNames),
          course_names: Array.from(teacherCourseNames),
          classCodes: Array.from(teacherClassCodes),
          class_codes: Array.from(teacherClassCodes),
        };
        tokenStorage.setUser(updatedUser);
      } catch (e) {}
    }

    // B. Ambil dari session tokenStorage (jika ada)
    const ssoCourses = currentUser?.courseNames || currentUser?.course_names || currentUser?.courses || [];
    if (Array.isArray(ssoCourses)) {
      ssoCourses.forEach((c) => {
        const cName = typeof c === 'string' ? c.trim().toLowerCase() : (c.name || '').trim().toLowerCase();
        const cCode = typeof c === 'string' ? c.trim().toUpperCase() : (c.code || '').trim().toUpperCase();
        if (cName) teacherCourseNames.add(cName);
        if (cCode) teacherCourseCodes.add(cCode);
      });
    }

    const ssoClasses = currentUser?.classCodes || currentUser?.class_codes || currentUser?.classes || [];
    if (Array.isArray(ssoClasses)) {
      ssoClasses.forEach((cls) => {
        const clean = String(typeof cls === 'string' ? cls : cls.name || cls.code || '').replace(/^Kelas\s*/i, '').trim().toUpperCase();
        if (clean) teacherClassCodes.add(clean);
      });
    }

    // C. Ambil dari tabel penugasan /school/classes (e-Rapor schedule / SSO classes)
    const myAssignments = (rawAssignments || []).filter((a) => {
      if (!a) return false;
      const tId = String(a.teacher_id || a.dosen_id || '').toLowerCase().trim();
      const tNip = String(a.teacher_nip || a.dosen_nip || '').toLowerCase().trim();
      const tName = cleanTeacherNameStr(a.teacher_name || a.dosen_name || '');

      if (tId && Array.from(teacherIdSet).some((id) => id && (tId === id || tId.includes(id) || id.includes(tId)))) return true;
      if (Array.from(teacherNipSet).some((nip) => nip && (tNip === nip || tId === nip))) return true;
      if (tName && Array.from(teacherNameSet).some((nm) => nm && (tName === nm || tName.includes(nm) || nm.includes(tName)))) return true;
      return false;
    });

    myAssignments.forEach((a) => {
      if (a.course_name) teacherCourseNames.add(a.course_name.trim().toLowerCase());
      if (a.course_code) teacherCourseCodes.add(a.course_code.trim().toUpperCase());
      if (!a.course_name && !a.course_code && a.course_id) {
        const matchedSubj = (subjData || []).find((s) => String(s.id || '').toLowerCase() === String(a.course_id).toLowerCase());
        if (matchedSubj) {
          if (matchedSubj.name) teacherCourseNames.add(matchedSubj.name.trim().toLowerCase());
          if (matchedSubj.code) teacherCourseCodes.add(matchedSubj.code.trim().toUpperCase());
        }
      }
      if (a.class_code) {
        const clean = a.class_code.replace(/^Kelas\s*/i, '').trim().toUpperCase();
        if (clean) teacherClassCodes.add(clean);
      }
    });

    // Filter daftar mata pelajaran yang diampu
    let filteredSubjects = [];
    if (teacherCourseNames.size > 0 || teacherCourseCodes.size > 0) {
      filteredSubjects = (subjData || []).filter((s) => {
        const sName = (s.name || '').trim().toLowerCase();
        const sCode = (s.code || '').trim().toUpperCase();
        return (
          teacherCourseNames.has(sName) ||
          teacherCourseCodes.has(sCode) ||
          Array.from(teacherCourseNames).some((tc) => tc.includes(sName) || sName.includes(tc))
        );
      });

      // Tambahkan subject yang ada di penugasan guru tapi belum ada di master subjData
      teacherCourseNames.forEach((nameLower) => {
        const exists = filteredSubjects.some((s) => (s.name || '').toLowerCase() === nameLower || (s.name || '').toLowerCase().includes(nameLower));
        if (!exists) {
          const matchingAssignment = myAssignments.find((a) => String(a.course_name || '').trim().toLowerCase() === nameLower);
          const matchingCode = matchingAssignment?.course_code || Array.from(teacherCourseCodes)[0] || nameLower.slice(0, 3).toUpperCase();
          filteredSubjects.push({
            id: matchingAssignment?.course_id || `crs-${String(matchingCode).toLowerCase()}`,
            code: String(matchingCode).toUpperCase(),
            name: nameLower.split(' ').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' '),
          });
        }
      });
    }

    // Filter daftar rombel kelas yang diampu (gunakan normalizeClassCode agar VII-A == 7A)
    const normalizedTeacherClassSet = new Set(Array.from(teacherClassCodes).map((cc) => normalizeClassCode(cc)).filter(Boolean));
    let filteredClasses = [];
    if (teacherClassCodes.size > 0) {
      filteredClasses = (clsData || []).filter((cls) => {
        const normName = normalizeClassCode(cls.name || '');
        return normName && normalizedTeacherClassSet.has(normName);
      });

      teacherClassCodes.forEach((cName) => {
        const normTarget = normalizeClassCode(cName);
        const exists = filteredClasses.some((c) => normalizeClassCode(c.name || '') === normTarget);
        if (!exists) {
          filteredClasses.push({
            id: `cls-${cName.toLowerCase()}`,
            name: cName,
          });
        }
      });
    }

    return {
      isGuru: true,
      subjects: filteredSubjects,
      classes: filteredClasses,
      assignments: myAssignments,
    };
  },

  getStudentExamSession: async (examId, studentId) => {
    const sessionKey = `exam_session_${examId}_${studentId || 'demo'}`;
    const localSess = getLocal(sessionKey, null);

    // Prioritaskan data sesi dan nilai resmi langsung dari database PostgreSQL server
    try {
      const res = await fetchJson(`/exams/${examId}/session?student_id=${encodeURIComponent(studentId || '')}`);
      if (res?.success && res?.data) {
        const serverSess = res.data;
        const serverId = serverSess.sessionId || serverSess.id;
        // Jika server mengembalikan sesi BARU (ID berbeda dari cache lokal), abaikan jawaban/status lama
        const isDifferentSession = Boolean(localSess?.sessionId && serverId && String(localSess.sessionId) !== String(serverId));
        const baseLocal = isDifferentSession ? {} : (localSess || {});
        const srvViol = serverSess.violations_count !== undefined && serverSess.violations_count !== null
          ? Number(serverSess.violations_count)
          : (serverSess.violationsCount !== undefined && serverSess.violationsCount !== null
              ? Number(serverSess.violationsCount)
              : Number(baseLocal?.violationsCount ?? baseLocal?.violations_count ?? 0));
        const merged = {
          ...baseLocal,
          ...serverSess,
          id: serverId || baseLocal?.id,
          sessionId: serverId || baseLocal?.sessionId,
          status: serverSess.status || baseLocal?.status,
          violationsCount: srvViol,
          violations_count: srvViol,
          score: serverSess.score !== undefined && serverSess.score !== null ? serverSess.score : baseLocal?.score,
          submittedAt: serverSess.submittedAt || serverSess.submitted_at || baseLocal?.submittedAt,
        };
        setLocal(sessionKey, merged);
        return merged;
      }

      // Jika server merespons dengan jelas bahwa sesi TIDAK ADA (404 / data: null — artinya guru menghapus/mereset sesi),
      // bersihkan cache lokal agar siswa bisa mengerjakan ujian dari 0 kembali!
      const isServerAuthoritativeEmpty =
        (res?.success && !res?.data) ||
        res?.error?.code === 404 ||
        res?.error?.code === 'NOT_FOUND';
      if (isServerAuthoritativeEmpty) {
        const pending = getLocal('pending_exam_finishes', []);
        const hasPendingFinish = Array.isArray(pending) && pending.some((item) => String(item.examId || '') === String(examId));
        if (!hasPendingFinish) {
          if (typeof window !== 'undefined') {
            try {
              localStorage.removeItem(`spenspra_elearning_${sessionKey}`);
            } catch (_) {}
          }
          return null;
        }
      }
    } catch (_) {}

    return localSess;
  },

  startExamSession: async (examId, token, student) => {
    const exam = await elearningApi.getExamById(examId);
    if (!exam) throw new Error('Ujian tidak ditemukan!');
    if (exam.token && exam.token.toUpperCase() !== token.trim().toUpperCase()) {
      throw new Error('Token ujian tidak valid! Periksa token yang diberikan pengawas.');
    }

    const studentId = String(student?.id || student?.nisn || 'std-demo');
    const studentName = student?.fullName || student?.full_name || student?.name || 'Siswa Spenspra';
    const className = student?.className || student?.class_name || exam.className || '7A';
    const studentNisn = String(
      student?.nisn ||
      student?.studentNISN ||
      student?.student_nisn ||
      student?.username ||
      student?.identityNumber ||
      student?.nimNip ||
      ''
    );

    // 0. Flush antrean finish offline jika sebelumnya sempat terputus sinyal
    const sessionKey = `exam_session_${examId}_${studentId}`;
    let existing = getLocal(sessionKey, null);
    if (typeof window !== 'undefined') {
      try {
        const pending = getLocal('pending_exam_finishes', []);
        if (Array.isArray(pending) && pending.length > 0) {
          const remaining = [];
          for (const item of pending) {
            try {
              const r = await fetchJson(`/sessions/${item.sessionId}/finish`, {
                method: 'POST',
                body: JSON.stringify(item.payload),
              });
              if (!r?.success) remaining.push(item);
            } catch (_) {
              remaining.push(item);
            }
          }
          setLocal('pending_exam_finishes', remaining);
        }
      } catch (_) {}
    }

    // 1. Daftarkan / cek sesi secara resmi di server PostgreSQL (dengan retry 3x agar selalu terdeteksi di Live Proctoring)
    let serverSessionId = null;
    let serverSessionData = null;
    const startPayload = {
      token: token.trim().toUpperCase(),
      student_id: studentId,
      studentId: studentId,
      student_name: studentName,
      studentName: studentName,
      class_code: className,
      className: className,
      nisn: studentNisn,
    };
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      let authoritativeError = null;
      try {
        const res = await fetchJson(`/exams/${examId}/start`, {
          method: 'POST',
          body: JSON.stringify(startPayload),
        });
        if (res?.success && res?.data) {
          serverSessionData = res.data;
          serverSessionId = res.data.id || res.data.sessionId;
          break;
        }
        if (res && res.success === false) {
          const errCode = String(res?.error?.code || '').toUpperCase();
          if (
            ['AUTH_ERROR', 'EXAM_CLOSED', 'EXAM_NOT_STARTED', 'FORBIDDEN', 'NOT_FOUND', '401', '403', '404'].includes(
              errCode
            )
          ) {
            authoritativeError = new Error(
              res?.error?.message || res?.message || 'Token ujian tidak valid! Periksa token yang diberikan pengawas.'
            );
          }
        }
      } catch (e) {
        console.warn(`Sync sesi ujian ke backend (percobaan ${attempt}/3):`, e);
      }
      if (authoritativeError) {
        throw authoritativeError;
      }
      if (attempt < 3) {
        await new Promise((r) => setTimeout(r, attempt * 600));
      }
    }

    if (!serverSessionData && !exam.token) {
      throw new Error('Gagal memverifikasi token ujian ke server. Periksa koneksi internet Anda lalu coba lagi.');
    }

    // Jika server menyatakan siswa SUDAH SELESAI (SUBMITTED), JANGAN buat sesi baru!
    if (serverSessionData && String(serverSessionData.status || '').toUpperCase() === 'SUBMITTED') {
      const submittedSession = {
        ...(existing || {}),
        ...serverSessionData,
        sessionId: serverSessionId || existing?.sessionId,
        studentId,
        studentName: serverSessionData.student_name || serverSessionData.studentName || studentName,
        className: serverSessionData.class_code || serverSessionData.className || className,
        nisn: studentNisn || existing?.nisn || '-',
        status: 'SUBMITTED',
        score: serverSessionData.score ?? existing?.score ?? 0,
      };
      setLocal(sessionKey, submittedSession);
      return submittedSession;
    }

    // DETEKSI RESET SESI OLEH GURU/PROKTOR:
    // Jika server mengembalikan sessionId BARU yang berbeda dari cache lokal (artinya sesi lama sudah dihapus guru),
    // bersihkan seluruh cache jawaban lokal agar siswa benar-benar memulai ujian dari 0!
    const wasResetByTeacher = Boolean(
      serverSessionId &&
      existing?.sessionId &&
      String(existing.sessionId) !== String(serverSessionId) &&
      String(serverSessionData?.status || 'IN_PROGRESS').toUpperCase() !== 'SUBMITTED'
    );
    if (wasResetByTeacher) {
      existing = null;
      if (typeof window !== 'undefined') {
        try {
          localStorage.removeItem(`spenspra_elearning_${sessionKey}`);
          const pending = getLocal('pending_exam_finishes', []);
          if (Array.isArray(pending) && pending.length > 0) {
            setLocal(
              'pending_exam_finishes',
              pending.filter((item) => String(item.examId || '') !== String(examId))
            );
          }
        } catch (_) {}
      }
    }

    // Jika cache lokal menyatakan SUBMITTED dan sesi di server BUKAN sesi baru hasil reset guru, pertahankan SUBMITTED!
    if (existing && existing.status === 'SUBMITTED' && (!serverSessionId || String(serverSessionId) === String(existing.sessionId))) {
      const targetSessId = serverSessionId || existing.sessionId;
      if (targetSessId) {
        fetchJson(`/sessions/${targetSessId}/finish`, {
          method: 'POST',
          body: JSON.stringify({
            score: existing.score ?? 0,
            answers: existing.answers || {},
          }),
        }).catch(() => {});
      }
      return existing;
    }

    if (existing && existing.status !== 'SUBMITTED') {
      if (studentNisn && (!existing.nisn || existing.nisn === '-')) {
        existing.nisn = studentNisn;
        existing.student_nisn = studentNisn;
        existing.studentNISN = studentNisn;
      }
      if (serverSessionId && existing.sessionId !== serverSessionId) {
        existing.sessionId = serverSessionId;
      }
      // Sinkronkan status & violationsCount otoritatif dari server (penting saat pengawas baru klik Buka Kunci)
      if (serverSessionData) {
        const srvStatus = String(serverSessionData.status || '').toUpperCase();
        const srvViol = Number(serverSessionData.violations_count ?? serverSessionData.violationsCount ?? 0);
        if (srvStatus === 'IN_PROGRESS') {
          existing.status = 'IN_PROGRESS';
          existing.violationsCount = srvViol;
          existing.violations_count = srvViol;
        } else if (srvStatus === 'LOCKED') {
          existing.status = 'LOCKED';
          existing.violationsCount = Math.max(Number(existing.violationsCount || 0), srvViol);
          existing.violations_count = existing.violationsCount;
        }
      }
      setLocal(sessionKey, existing);
      return existing;
    }

    const newSession = {
      sessionId: serverSessionId || `ses-${Date.now()}`,
      examId,
      studentId,
      studentName,
      nisn: studentNisn || '-',
      student_nisn: studentNisn || '-',
      studentNISN: studentNisn || '-',
      className,
      startTime: new Date().toISOString(),
      durationSeconds: (exam.durationMinutes || 60) * 60,
      remainingSeconds: (exam.durationMinutes || 60) * 60,
      maxViolations: exam.maxViolations || 3,
      violationsCount: 0,
      violations: [],
      answers: {},
      doubtfuls: {},
      status: 'IN_PROGRESS', // IN_PROGRESS | LOCKED | SUBMITTED
    };

    setLocal(sessionKey, newSession);

    // Sync juga ke live monitoring store lokal agar guru langsung melihat
    const monitorKey = `proctoring_${examId}`;
    const liveSessions = getLocal(monitorKey, []);
    const idx = liveSessions.findIndex((s) => s.studentId === studentId);
    if (idx >= 0) {
      liveSessions[idx] = newSession;
    } else {
      liveSessions.push(newSession);
    }
    setLocal(monitorKey, liveSessions);

    return newSession;
  },

  saveAnswer: async (sessionId, examId, studentId, questionId, selectedOption, essayAnswer = '', isDoubtful = false) => {
    const sId = String(studentId || 'demo');
    const effId = sessionId;

    // Save locally under multiple possible session keys for fallback resiliency
    const possibleKeys = [
      `exam_session_${examId}_${sId}`,
      effId ? `exam_session_${effId}` : null,
    ].filter(Boolean);

    let session = null;
    let targetKey = possibleKeys[0];

    for (const key of possibleKeys) {
      const found = getLocal(key, null);
      if (found) {
        session = found;
        targetKey = key;
        break;
      }
    }

    if (!session && typeof window !== 'undefined') {
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.startsWith(`exam_session_${examId}_`)) {
            const found = getLocal(k, null);
            if (found) {
              session = found;
              targetKey = k;
              break;
            }
          }
        }
      } catch (_) {}
    }

    if (session) {
      if (!session.answers) session.answers = {};
      const prevAns = session.answers[questionId] || {};
      let parsedMatching = prevAns.matchingAnswers;
      let parsedOptions = prevAns.selectedOptions;
      if (typeof selectedOption === 'string' && selectedOption.trim().startsWith('{')) {
        try {
          parsedMatching = JSON.parse(selectedOption);
        } catch (_) {}
      } else if (typeof selectedOption === 'string' && selectedOption.includes(',')) {
        parsedOptions = selectedOption.split(',').map((s) => s.trim()).filter(Boolean);
      }
      session.answers[questionId] = {
        ...prevAns,
        questionId,
        selectedOption,
        ...(parsedOptions ? { selectedOptions: parsedOptions } : {}),
        ...(parsedMatching ? { matchingAnswers: parsedMatching } : {}),
        essayAnswer,
        isDoubtful,
        updatedAt: new Date().toISOString(),
      };
      if (!session.doubtfuls) session.doubtfuls = {};
      session.doubtfuls[questionId] = isDoubtful;
      setLocal(targetKey, session);

      // Sync to teacher live monitoring store
      const monitorKey = `proctoring_${examId}`;
      const liveSessions = getLocal(monitorKey, []);
      const effSessionId = effId || session.sessionId;
      const idx = liveSessions.findIndex((s) => s.sessionId === effSessionId || s.studentId === sId);
      if (idx >= 0) {
        liveSessions[idx] = { ...liveSessions[idx], ...session };
      } else {
        liveSessions.push(session);
      }
      setLocal(monitorKey, liveSessions);
    }

    // ALWAYS SEND TO BACKEND DATABASE REGARDLESS OF LOCAL STORAGE
    const finalSessionId = effId || session?.sessionId;
    if (finalSessionId) {
      fetchJson(`/sessions/${finalSessionId}/answers`, {
        method: 'POST',
        body: JSON.stringify({
          questionId,
          question_id: questionId,
          selectedOption,
          selected_option: selectedOption,
          essayAnswer,
          essay_answer: essayAnswer,
          isDoubtful,
          is_doubtful: isDoubtful,
        }),
      }).catch((e) => {
        console.warn('Gagal sync answer ke backend:', e);
      });
    }
  },

  recordViolationLog: async (sessionId, examId, studentId, violation) => {
    const sId = studentId || 'demo';
    const sessionKey = `exam_session_${examId}_${sId}`;
    const session = getLocal(sessionKey, null);
    if (!session) return;

    const vType = violation.type || violation.violation_type || 'WINDOW_BLUR';
    let vDesc = violation.description || violation.message || '';
    if (!vDesc || (typeof vDesc === 'string' && (vDesc.trim().startsWith('{') || vDesc.includes('visibilityState')))) {
      if (vType === 'WINDOW_BLUR') vDesc = 'Layar ujian tertutup sementara karena muncul notifikasi lain, menarik bilah atas HP, atau berpindah aplikasi.';
      else if (vType === 'TAB_SWITCH') vDesc = 'Membuka tab baru di browser atau beralih ke jendela browser lain.';
      else if (vType === 'FULLSCREEN_EXIT') vDesc = 'Keluar dari mode layar penuh (fullscreen) ujian.';
      else if (vType === 'SPLIT_SCREEN') vDesc = 'Terdeteksi menggunakan mode layar belah (Split-Screen) atau jendela mengambang.';
      else if (vType === 'PAGE_HIDE') vDesc = 'Aplikasi ujian disembunyikan atau diminimalkan ke latar belakang.';
      else if (vType === 'INSPECT_ATTEMPT') vDesc = 'Mencoba membuka inspect element atau menu pengembang peramban.';
      else if (vType === 'SUPERVISOR_UNLOCK') vDesc = 'Kunci ujian berhasil dibuka kembali oleh pengawas dengan token / PIN resmi.';
      else if (vType === 'MAX_VIOLATIONS_REACHED') vDesc = 'Layar ujian terkunci otomatis karena terdeteksi keluar dari layar ujian.';
      else vDesc = 'Terdeteksi keluar dari layar ujian CBT.';
    }
    const timestamp = violation.timestamp || new Date().toISOString();

    const isActualCheatingViolation = ['WINDOW_BLUR', 'TAB_SWITCH', 'FULLSCREEN_EXIT', 'SPLIT_SCREEN', 'INSPECT_ATTEMPT', 'PAGE_HIDE'].includes(vType);

    // HANYA tambah hitungan pelanggaran jika benar-benar pelanggaran kecurangan siswa (Bukan Buka Kunci Pengawas / Auto-Lock sistem)
    if (isActualCheatingViolation) {
      session.violationsCount = (session.violationsCount || 0) + 1;
    }

    // Jika buka kunci pengawas, pastikan status sesi kembali aktif (IN_PROGRESS)
    if (vType === 'SUPERVISOR_UNLOCK') {
      session.status = 'IN_PROGRESS';
    }

    session.violations = session.violations || [];

    // Hindari duplikasi jika event MAX_VIOLATIONS_REACHED dipicu berbarengan dengan event pelanggaran terakhir
    const isRedundantMaxViolation = vType === 'MAX_VIOLATIONS_REACHED' && session.violations.some((v) => v.type === 'MAX_VIOLATIONS_REACHED');
    if (!isRedundantMaxViolation) {
      session.violations.push({
        id: `viol-${Date.now()}`,
        type: vType,
        violation_type: vType,
        category: isActualCheatingViolation ? 'VIOLATION' : (vType === 'SUPERVISOR_UNLOCK' ? 'SUPERVISOR_ACTION' : 'SYSTEM_LOG'),
        description: vDesc,
        details: violation.details || vDesc,
        timestamp,
      });
    }

    if (session.violationsCount >= (session.maxViolations || 3) && vType !== 'SUPERVISOR_UNLOCK') {
      session.status = 'LOCKED';
    }

    setLocal(sessionKey, session);

    // Sync to teacher live monitoring store
    const monitorKey = `proctoring_${examId}`;
    const liveSessions = getLocal(monitorKey, []);
    const effSessionId = sessionId || session.sessionId;
    const idx = liveSessions.findIndex((s) => s.sessionId === effSessionId || s.studentId === sId);
    if (idx >= 0) {
      liveSessions[idx] = { ...liveSessions[idx], ...session };
    } else {
      liveSessions.push(session);
    }
    setLocal(monitorKey, liveSessions);

    // Call backend async
    if (effSessionId) {
      fetchJson(`/sessions/${effSessionId}/violations`, {
        method: 'POST',
        body: JSON.stringify({
          type: vType,
          violation_type: vType,
          description: vDesc,
          details: vDesc,
          student_id: sId,
          studentId: sId,
        }),
      }).catch((e) => {
        console.warn('Gagal sync violation ke backend:', e);
      });
    }

    return session;
  },

  finishExamSession: async (sessionId, examId, studentId, inMemoryAnswers = null) => {
    const sId = String(studentId || 'demo');
    const effSessionId = sessionId;

    let session = getLocal(`exam_session_${examId}_${sId}`, null);
    if (!session && typeof window !== 'undefined') {
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.startsWith(`exam_session_${examId}_`)) {
            const found = getLocal(k, null);
            if (found) {
              session = found;
              break;
            }
          }
        }
      } catch (_) {}
    }

    const mergedAnswers = {
      ...(session?.answers || {}),
      ...(inMemoryAnswers || {}),
    };

    // Hitung skor otomatis untuk seluruh butir soal ujian
    const questions = await elearningApi.getExamQuestions(examId);
    let correctCount = 0;
    let totalAutoGraded = 0;
    let totalEssay = 0;
    let totalAutoPoints = 0;
    let totalExamPoints = 0;
    let earnedAutoPoints = 0;

    const reviewItems = questions.map((q, idx) => {
      const qPoints = Number(q.points) > 0 ? Number(q.points) : 10;
      totalExamPoints += qPoints;
      const ans = resolveQuestionStudentAnswer(q, idx, mergedAnswers) || {};
      let isCorrect = false;
      let studentAnswerDisplay = '-';
      let correctAnswerDisplay = '-';

      const qType = String(q.type || q.questionType || q.question_type || 'MCQ').toUpperCase();

      if (qType === 'MCQ' || qType === 'PILIHAN_GANDA') {
        totalAutoGraded += 1;
        totalAutoPoints += qPoints;
        const rawOpt = typeof ans === 'string' ? ans : (ans.selectedOption || ans.selected_option || '');
        const studentOptKey = String(rawOpt || '').trim().toUpperCase();
        const correctOptKey = String(q.correctOption || q.correct_option || 'A').trim().toUpperCase();
        isCorrect = Boolean(studentOptKey && studentOptKey === correctOptKey);
        if (isCorrect) {
          correctCount += 1;
          earnedAutoPoints += qPoints;
        }
        const sOpt = (q.options || []).find((o) => o.key.toUpperCase() === studentOptKey);
        const cOpt = (q.options || []).find((o) => o.key.toUpperCase() === correctOptKey);
        studentAnswerDisplay = studentOptKey ? `${studentOptKey}. ${sOpt?.text || (sOpt?.imageUrl ? '[Gambar]' : '')}` : 'Tidak dijawab';
        correctAnswerDisplay = correctOptKey ? `${correctOptKey}. ${cOpt?.text || (cOpt?.imageUrl ? '[Gambar]' : '')}` : '-';
      } else if (qType === 'COMPLEX_MCQ') {
        totalAutoGraded += 1;
        totalAutoPoints += qPoints;
        let studentOpts = [];
        if (Array.isArray(ans?.selectedOptions)) {
          studentOpts = ans.selectedOptions;
        } else if (typeof ans?.selectedOption === 'string' && ans.selectedOption && !ans.selectedOption.startsWith('{')) {
          studentOpts = ans.selectedOption.split(',').map((s) => s.trim()).filter(Boolean);
        } else if (typeof ans?.selected_option === 'string' && ans.selected_option && !ans.selected_option.startsWith('{')) {
          studentOpts = ans.selected_option.split(',').map((s) => s.trim()).filter(Boolean);
        } else if (typeof ans === 'string' && ans && !ans.startsWith('{')) {
          studentOpts = ans.split(',').map((s) => s.trim()).filter(Boolean);
        }
        const correctOpts = (Array.isArray(q.correctOptions) && q.correctOptions.length > 0)
          ? q.correctOptions
          : ((q.correctOption || q.correct_answer || 'A').split(',').map((s) => s.trim()).filter(Boolean));
        const sortedStudent = [...studentOpts].map((s) => s.toUpperCase()).sort().join(',');
        const sortedCorrect = [...correctOpts].map((s) => s.toUpperCase()).sort().join(',');
        isCorrect = Boolean(sortedStudent && sortedStudent === sortedCorrect);
        if (isCorrect) {
          correctCount += 1;
          earnedAutoPoints += qPoints;
        }
        studentAnswerDisplay = studentOpts.length > 0 ? studentOpts.join(', ') : 'Tidak dijawab';
        correctAnswerDisplay = correctOpts.length > 0 ? correctOpts.join(', ') : '-';
      } else if (qType === 'TRUE_FALSE') {
        totalAutoGraded += 1;
        totalAutoPoints += qPoints;
        const rawStudent = typeof ans === 'string' ? ans : (ans.selectedOption ?? (ans.trueFalseAnswer !== undefined ? (ans.trueFalseAnswer ? 'TRUE' : 'FALSE') : ''));
        const studentAns = String(rawStudent || '').trim().toUpperCase();
        const expected = String(q.trueFalseAnswer !== undefined ? (q.trueFalseAnswer ? 'TRUE' : 'FALSE') : (q.correctOption || 'TRUE')).toUpperCase();
        isCorrect = Boolean(studentAns && (studentAns === expected || (studentAns === 'TRUE' && expected === 'BENAR') || (studentAns === 'FALSE' && expected === 'SALAH')));
        if (isCorrect) {
          correctCount += 1;
          earnedAutoPoints += qPoints;
        }
        studentAnswerDisplay = (studentAns === 'TRUE' || studentAns === 'BENAR') ? 'Benar' : (studentAns === 'FALSE' || studentAns === 'SALAH') ? 'Salah' : 'Tidak dijawab';
        correctAnswerDisplay = (expected === 'TRUE' || expected === 'BENAR') ? 'Benar' : 'Salah';
      } else if (qType === 'MATCHING') {
        totalAutoGraded += 1;
        totalAutoPoints += qPoints;
        let matchingAns = ans.matchingAnswers;
        if (!matchingAns && typeof ans.selectedOption === 'string' && ans.selectedOption.startsWith('{')) {
          try {
            matchingAns = JSON.parse(ans.selectedOption);
          } catch (_) {}
        }
        matchingAns = matchingAns || {};
        const pairs = Array.isArray(q.matchingPairs) ? q.matchingPairs : [];
        const toNormArr = (val) => {
          const arr = Array.isArray(val) ? val : (val ? [val] : []);
          return Array.from(new Set(arr.map((s) => String(s || '').trim().toLowerCase()).filter(Boolean))).sort();
        };
        let matchedCorrect = 0;
        const pairDetails = pairs.map((p, pIdx) => {
          const rawVal =
            matchingAns[p.id] ??
            matchingAns[String(p.id)] ??
            matchingAns[`idx_${pIdx}`] ??
            matchingAns[(p.left || '').trim()] ??
            matchingAns[pIdx + 1] ??
            matchingAns[String(pIdx + 1)] ??
            '';
          const studentArr = toNormArr(rawVal);
          const expectedRaw = Array.isArray(p.rights) && p.rights.length > 0 ? p.rights : (p.right ? [p.right] : []);
          const expectedArr = toNormArr(expectedRaw);
          const matchOk = Boolean(studentArr.length > 0 && expectedArr.length > 0 && studentArr.join('||') === expectedArr.join('||'));
          if (matchOk) matchedCorrect++;
          const dispVal = Array.isArray(rawVal) ? rawVal.join(', ') : rawVal;
          return `${p.left} ➔ ${dispVal || '(Kosong)'}${matchOk ? ' (✓)' : ' (✗)'}`;
        });
        const ratio = pairs.length > 0 ? matchedCorrect / pairs.length : 0;
        earnedAutoPoints += Math.round(ratio * qPoints);
        if (ratio === 1) {
          correctCount += 1;
          isCorrect = true;
        } else {
          isCorrect = false;
        }
        studentAnswerDisplay = pairDetails.length > 0 ? pairDetails.join('\n') : 'Tidak dijawab';
        correctAnswerDisplay = pairs
          .map((p) => `${p.left} ➔ ${Array.isArray(p.rights) && p.rights.length > 0 ? p.rights.join(', ') : p.right}`)
          .join('\n');
      } else if (q.type === 'ESSAY') {
        totalEssay += 1;
        studentAnswerDisplay = ans.essayAnswer || 'Tidak dijawab';
        correctAnswerDisplay = q.essayRubric ? `Rubrik: ${q.essayRubric}` : 'Menunggu koreksi guru';
        isCorrect = null;
      }

      return {
        questionId: q.id,
        questionNumber: q.questionNumber || (idx + 1),
        type: q.type,
        questionText: q.questionText,
        stimulusText: q.stimulusText,
        imageUrl: q.imageUrl,
        options: q.options,
        isCorrect,
        studentAnswerDisplay,
        correctAnswerDisplay,
        points: qPoints,
      };
    });

    // Nilai akhir adalah akumulasi langsung poin yang diperoleh siswa (mis. 30 soal × 2 poin = maks 60)
    const score = totalAutoGraded > 0
      ? Math.round(earnedAutoPoints * 100) / 100
      : null;

    if (session) {
      session.status = 'SUBMITTED';
      session.submittedAt = new Date().toISOString();
      session.score = score;
      session.correctCount = correctCount;
      session.totalMcq = totalAutoGraded;
      session.totalEssay = totalEssay;
      session.totalMcqPoints = totalAutoPoints;
      session.earnedMcqPoints = earnedAutoPoints;
      session.isEssayOnly = totalAutoGraded === 0 && totalEssay > 0;
      session.answers = mergedAnswers;
      session.reviewItems = reviewItems;
      if (!session.nisn || session.nisn === '-') {
        const studentNisn = String(studentId || '').trim();
        if (studentNisn && studentNisn !== 'std-demo' && studentNisn !== 'std-active') {
          session.nisn = studentNisn;
          session.student_nisn = studentNisn;
          session.studentNISN = studentNisn;
        }
      }
      setLocal(`exam_session_${examId}_${sId}`, session);

      // Update teacher monitor
      const monitorKey = `proctoring_${examId}`;
      const liveSessions = getLocal(monitorKey, []);
      const activeSessId = effSessionId || session.sessionId;
      const idx = liveSessions.findIndex((s) => s.sessionId === activeSessId || s.studentId === sId);
      if (idx >= 0) {
        liveSessions[idx] = session;
        setLocal(monitorKey, liveSessions);
      }
    }

    // Sinkronkan penyelesaian ujian ke backend dengan mekanisme retry otomatis (3x)
    // agar status SUBMITTED di database tidak pernah gagal tersimpan walau sinyal Wi-Fi sempat goyang.
    const finalSessId = effSessionId || session?.sessionId;
    if (finalSessId) {
      const finishPayload = {
        score: score !== null ? score : 0,
        answers: mergedAnswers,
      };
      let serverConfirmed = false;
      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          const res = await fetchJson(`/sessions/${finalSessId}/finish`, {
            method: 'POST',
            body: JSON.stringify(finishPayload),
          });
          if (res?.success) {
            serverConfirmed = true;
            if (res?.data && session) {
              if (res.data.score !== undefined && res.data.score !== null) {
                session.score = res.data.score;
              }
              if (typeof res.data.correctCount === 'number') {
                session.correctCount = res.data.correctCount;
                correctCount = res.data.correctCount;
              }
              if (typeof res.data.wrongCount === 'number') {
                session.wrongCount = res.data.wrongCount;
              }
              if (typeof res.data.totalAutoGraded === 'number' && res.data.totalAutoGraded > 0) {
                session.totalMcq = res.data.totalAutoGraded;
                session.totalAutoGraded = res.data.totalAutoGraded;
                totalAutoGraded = res.data.totalAutoGraded;
              }
              if (typeof res.data.totalEssay === 'number') {
                session.totalEssay = res.data.totalEssay;
                totalEssay = res.data.totalEssay;
              }
              session.status = 'SUBMITTED';
              setLocal(`exam_session_${examId}_${sId}`, session);
            }
            break;
          }
        } catch (e) {
          console.warn(`Gagal finish session ke backend (percobaan ${attempt}/3):`, e);
        }
        if (attempt < 3) {
          await new Promise((r) => setTimeout(r, attempt * 800));
        }
      }

      // Jika jaringan benar-benar terputus saat submit, simpan ke antrean lokal agar otomatis terkirim saat online lagi
      if (!serverConfirmed && typeof window !== 'undefined') {
        try {
          const pending = getLocal('pending_exam_finishes', []);
          const nextPending = (Array.isArray(pending) ? pending : []).filter((p) => p.sessionId !== finalSessId);
          nextPending.push({
            sessionId: finalSessId,
            examId,
            studentId: sId,
            payload: finishPayload,
            savedAt: new Date().toISOString(),
          });
          setLocal('pending_exam_finishes', nextPending);
        } catch (_) {}
      } else if (serverConfirmed && typeof window !== 'undefined') {
        try {
          const pending = getLocal('pending_exam_finishes', []);
          if (Array.isArray(pending) && pending.length > 0) {
            setLocal('pending_exam_finishes', pending.filter((p) => p.sessionId !== finalSessId));
          }
        } catch (_) {}
      }
    }

    // Nilai UAS/PAS dikirim ke e-Rapor setelah skor otoritatif CBT tersedia.
    // Endpoint bulk e-Rapor bersifat upsert sehingga aman dipanggil saat siswa
    // membuka ulang halaman hasil ujian.
    if (session && score !== null) {
      try {
        const exam = await elearningApi.getExamById(examId);
        const catUpper = String(exam?.examCategory || exam?.exam_category || '').toUpperCase();
        const isTka =
          catUpper === 'TKA' ||
          /\btka\b/i.test(String(exam?.title || '')) ||
          /\btka\b/i.test(String(exam?.token || ''));
        const isUas = !isTka && (catUpper === 'SEMESTER_UAS' || Boolean(exam?.isCoordinatorExam));
        const targetAssessmentType = isTka ? 'TKA' : (isUas ? 'PAS' : '');
        if (targetAssessmentType) {
          const currentUser = tokenStorage.getUser() || {};
          const token = tokenStorage.getToken();
          const raporBase = getRaporApiBase();
          const raporHeaders = {
            'Content-Type': 'application/json',
            'X-User-Id': sanitizeHeaderValue(currentUser.id || currentUser.nimNip || currentUser.username || studentId || ''),
            'X-User-Name': sanitizeHeaderValue(currentUser.fullName || currentUser.full_name || currentUser.name || session.studentName || ''),
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          };
          const now = new Date();
          const academicStart = now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1;
          const semester = now.getMonth() >= 6 ? 'GANJIL' : 'GENAP';
          const normalizeAssignmentValue = (value) => String(value || '')
            .replace(/^kelas\s*/i, '')
            .replace(/^rombel\s*/i, '')
            .trim()
            .toLowerCase();
          const studentClass = normalizeAssignmentValue(session.className || session.class_code || exam.className);
          const subjectCode = String(exam.subjectCode || exam.course_id || '').trim().toUpperCase();
          const subjectName = String(exam.subject || exam.course_name || '').trim().toLowerCase();
          let subjectAssignment = null;
          try {
            const assignments = await elearningApi.getClassAssignments();
            const matchingAssignments = (assignments || []).filter((assignment) => {
              const assignmentClass = normalizeAssignmentValue(assignment.class_code || assignment.className);
              const assignmentCode = String(assignment.course_code || assignment.subject_code || '').trim().toUpperCase();
              const assignmentName = String(assignment.course_name || assignment.subject_name || '').trim().toLowerCase();
              const sameClass = !studentClass || !assignmentClass || assignmentClass === studentClass;
              const sameSubject = (subjectCode && assignmentCode === subjectCode) ||
                (subjectName && assignmentName === subjectName) ||
                (subjectName && assignmentName.includes(subjectName));
              return sameClass && sameSubject;
            });
            subjectAssignment = matchingAssignments[0] || null;
          } catch (assignmentError) {
            console.warn('Gagal membaca penugasan guru untuk sinkronisasi nilai UAS:', assignmentError);
          }
          const assignedTeacherId = subjectAssignment?.teacher_id || subjectAssignment?.dosen_id;
          const assignedTeacherName = subjectAssignment?.teacher_name || subjectAssignment?.dosen_name;
          if (!assignedTeacherId && !assignedTeacherName) {
            throw new Error(`Guru pengampu belum diatur untuk mapel "${subjectName}" pada kelas "${studentClass}"`);
          }
          const raporResponse = await fetch(`${raporBase}/grades/bulk`, {
            method: 'POST',
            headers: raporHeaders,
            body: JSON.stringify({
              class_name: session.className || session.class_code || exam.className || '',
              subject_code: subjectCode || 'MAPEL',
              subject_name: exam.subject || exam.course_name || '',
              assessment_type: targetAssessmentType,
              academic_year: `${academicStart}/${academicStart + 1}`,
              semester,
              teacher_id: assignedTeacherId || '',
              teacher_name: assignedTeacherName || '',
              grades: [{
                student_id: String(session.studentId || studentId || ''),
                student_name: session.studentName || currentUser.fullName || currentUser.name || 'Siswa',
                nisn: session.studentNISN || session.student_nisn || '',
                score: Number(session.score ?? score),
              }],
            }),
          });
          if (!raporResponse.ok) {
            console.warn('Sinkronisasi nilai UAS ke e-Rapor ditolak:', raporResponse.status);
          }
        }
      } catch (e) {
        console.warn('Gagal sinkronisasi nilai UAS ke e-Rapor:', e);
      }
    }

    return session || { status: 'SUBMITTED', score, answers: mergedAnswers, reviewItems, correctCount, totalMcq: totalAutoGraded, totalEssay };
  },

  getSessionAnswers: async (sessionId) => {
    if (!sessionId) return {};
    try {
      const res = await fetchJson(`/sessions/${sessionId}/answers`);
      if (res?.success && res?.data) {
        return res.data;
      }
    } catch (_) {}
    return {};
  },

  updateSessionScore: async (sessionId, score, essayScores = null) => {
    if (!sessionId) throw new Error('ID sesi siswa tidak ditemukan');
    const payload = {
      score: Number(score) || 0,
      ...(essayScores && Object.keys(essayScores).length > 0 ? { essay_scores: essayScores } : {}),
    };
    const res = await fetchJson(`/sessions/${sessionId}/finish`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (!res?.success) {
      const errMsg =
        typeof res?.error === 'string'
          ? res.error
          : res?.error?.message || 'Gagal menyimpan koreksi nilai ke server';
      throw new Error(errMsg);
    }
    return true;
  },

  regradeExamSessions: async (examId) => {
    if (!examId) throw new Error('ID ujian tidak ditemukan');
    const res = await fetchJson(`/exams/${examId}/regrade`, {
      method: 'POST',
    });
    if (!res?.success) {
      const errMsg =
        typeof res?.error === 'string'
          ? res.error
          : res?.error?.message || 'Gagal menghitung ulang nilai siswa di server';
      throw new Error(errMsg);
    }
    return res?.data || { regraded_count: 0 };
  },


  // =================== PROCTORING MONITOR (GURU) ===================
  getLiveProctoringData: async (examId) => {
    const normalizeSession = (s) => ({
      ...s,
      sessionId: s.sessionId || s.id,
      id: s.id || s.sessionId,
      studentId: String(s.studentId || s.student_id || ''),
      student_id: String(s.student_id || s.studentId || ''),
      studentName: s.studentName || s.student_name || 'Siswa',
      student_name: s.student_name || s.studentName || 'Siswa',
      nisn: s.nisn || s.student_nisn || '-',
      student_nisn: s.student_nisn || s.nisn || '-',
      className: s.className || s.class_code || '-',
      class_code: s.class_code || s.className || '-',
      violationsCount: Number(s.violationsCount ?? s.violation_count ?? 0),
      violation_count: Number(s.violation_count ?? s.violationsCount ?? 0),
      status: s.status || 'IN_PROGRESS',
      violations: Array.isArray(s.violations) ? s.violations : [],
      answers: s.answers || {},
    });

    const res = await fetchJson(`/exams/${examId}/monitoring`);
    let serverSessions = [];
    if (res?.success && res?.data) {
      if (Array.isArray(res.data)) serverSessions = res.data;
      else if (Array.isArray(res.data.sessions)) serverSessions = res.data.sessions;
    }

    const monitorKey = `proctoring_${examId}`;
    const localList = getLocal(monitorKey, []);

    // Gabungkan sesi dari server backend dan cache lokal (deduplikasi by studentId / sessionId)
    const combinedMap = new Map();
    (Array.isArray(localList) ? localList : []).forEach((s) => {
      const key = String(s.sessionId || s.studentId || s.id || '');
      if (key) combinedMap.set(key, s);
    });
    serverSessions.forEach((s) => {
      const key = String(s.sessionId || s.studentId || s.id || '');
      const existing = combinedMap.get(key) || {};
      const mergedAnswers = { ...(existing.answers || {}), ...(s.answers || {}) };
      if (key) combinedMap.set(key, { ...existing, ...s, answers: mergedAnswers });
    });

    const allSessions = Array.from(combinedMap.values());
    return allSessions.map(normalizeSession);
  },


  unlockStudentSession: async (examId, sessionId, { keepCount = false, pin = '' } = {}) => {
    if (sessionId) {
      const qs = keepCount ? '?keep_count=1' : '';
      const cleanPin = String(pin || '').trim().toUpperCase();
      const res = await fetchJson(`/sessions/${sessionId}/unlock${qs}`, {
        method: 'POST',
        ...(cleanPin ? { body: JSON.stringify({ pin: cleanPin }) } : {}),
      });
      if (res && res.success === false && res.error) {
        const errMsg = typeof res.error === 'string' ? res.error : (res.error.message || 'Gagal membuka kunci sesi di server');
        throw new Error(errMsg);
      }
    }

    const monitorKey = `proctoring_${examId}`;
    const liveSessions = getLocal(monitorKey, []);
    const idx = liveSessions.findIndex((s) => s.sessionId === sessionId || s.id === sessionId);
    if (idx >= 0) {
      liveSessions[idx].status = 'IN_PROGRESS';
      if (!keepCount) {
        liveSessions[idx].violationsCount = 0;
      }
      setLocal(monitorKey, liveSessions);

      const studentId = liveSessions[idx].studentId || liveSessions[idx].student_id;
      const sessionKey = `exam_session_${examId}_${studentId}`;
      const session = getLocal(sessionKey, null);
      if (session) {
        session.status = 'IN_PROGRESS';
        if (!keepCount) {
          session.violationsCount = 0;
          session.violations_count = 0;
        }
        setLocal(sessionKey, session);
      }
    }

    return true;
  },

  deleteAllExamSessions: async (examId, className = '') => {
    if (!examId) throw new Error('ID ujian tidak ditemukan');
    const cleanClass = String(className || '').trim();
    const qs = cleanClass && cleanClass.toUpperCase() !== 'ALL'
      ? `?class_name=${encodeURIComponent(cleanClass)}`
      : '';

    const res = await fetchJson(`/exams/${examId}/sessions${qs}`, { method: 'DELETE' });
    if (res && res.success === false && res.error) {
      const errMsg = typeof res.error === 'string' ? res.error : (res.error.message || 'Gagal mereset seluruh jawaban siswa di server');
      throw new Error(errMsg);
    }

    // Bersihkan cache proctoring lokal
    const monitorKey = `proctoring_${examId}`;
    if (!cleanClass || cleanClass.toUpperCase() === 'ALL') {
      setLocal(monitorKey, []);
    } else {
      const liveSessions = getLocal(monitorKey, []);
      const targetNorm = normalizeClassCode(cleanClass);
      setLocal(
        monitorKey,
        (Array.isArray(liveSessions) ? liveSessions : []).filter(
          (s) => normalizeClassCode(s.className || s.class_code || '') !== targetNorm
        )
      );
    }

    return res?.data || { deleted_count: 0 };
  },

  deleteStudentSession: async (examId, sessionId, studentId = '') => {
    const sId = String(studentId || '');
    const sessId = String(sessionId || '');

    // 1. Hapus dari server PostgreSQL
    if (sessId && !sessId.startsWith('not-joined')) {
      const res = await fetchJson(`/sessions/${sessId}`, { method: 'DELETE' });
      if (res && res.success === false && res.error) {
        const errMsg = typeof res.error === 'string' ? res.error : (res.error.message || 'Gagal menghapus sesi di server');
        throw new Error(errMsg);
      }
    }

    // 2. Bersihkan cache proctoring & sesi lokal
    if (examId) {
      const monitorKey = `proctoring_${examId}`;
      const liveSessions = getLocal(monitorKey, []);
      const filtered = (Array.isArray(liveSessions) ? liveSessions : []).filter((s) => {
        const curSess = String(s.sessionId || s.id || '');
        const curStd = String(s.studentId || s.student_id || '');
        if (sessId && curSess === sessId) return false;
        if (sId && curStd === sId) return false;
        return true;
      });
      setLocal(monitorKey, filtered);
    }

    if (typeof window !== 'undefined') {
      const keysToRemove = [
        examId && sId ? `exam_session_${examId}_${sId}` : null,
        examId && sId ? `spenspra_elearning_exam_session_${examId}_${sId}` : null,
        sessId ? `exam_session_${sessId}` : null,
        sessId ? `spenspra_elearning_exam_session_${sessId}` : null,
        examId && sId ? `essay_grades_${examId}_${sId}` : null,
      ].filter(Boolean);
      keysToRemove.forEach((k) => {
        try {
          localStorage.removeItem(k);
        } catch (_) {}
      });
    }

    return true;
  },

  getUASClassRecap: async (className) => {
    // 1. Ambil daftar siswa riil di kelas dari SSO (Zero Dummy)
    const rawStudents = await elearningApi.getStudentsByClass(className);
    const students = Array.isArray(rawStudents) ? rawStudents : [];
    if (students.length === 0) {
      return { className, students: [], subjects: [], uasExams: [], matrix: [], subjectStats: {} };
    }

    // 2. Ambil daftar mapel resmi dari SSO
    const rawSubjects = await elearningApi.getSubjects();
    const subjects = Array.isArray(rawSubjects) ? rawSubjects : [];

    // 3. Ambil seluruh ujian CBT bertipe SEMESTER_UAS yang berlaku untuk kelas ini
    const allExams = await elearningApi.getExams();
    const cNorm = normalizeClassCode(className);
    const classLevel = extractGradeLevelDigit(className);

    const uasExams = (allExams || []).filter((ex) => {
      const isUasType = ex.examCategory === 'SEMESTER_UAS' || ex.isCoordinatorExam || Boolean(ex.targetGradeLevel);
      if (!isUasType) return false;

      if (ex.targetClasses && Array.isArray(ex.targetClasses) && ex.targetClasses.length > 0) {
        return ex.targetClasses.some((tc) => normalizeClassCode(tc) === cNorm);
      }
      const exLevel = extractGradeLevelDigit(ex.targetGradeLevel || ex.className || ex.title);
      if (exLevel && classLevel) {
        return exLevel === classLevel;
      }
      return normalizeClassCode(ex.className) === cNorm;
    });

    // 4. Kumpulkan seluruh hasil/sesi ujian untuk ujian-ujian tersebut
    const examResultsMap = new Map();
    for (const ex of uasExams) {
      try {
        const sessions = await elearningApi.getExamMonitorSessions(ex.id);
        (sessions || []).forEach((sess) => {
          const sId = String(sess.studentId || sess.student_id || sess.id || '');
          if (sId) {
            const score = typeof sess.score === 'number' ? sess.score : (Number(sess.score) || 0);
            examResultsMap.set(`${ex.id}_${sId}`, { score, status: sess.status });
          }
        });
      } catch (_) {}
    }

    // 5. Susun matriks nilai per siswa untuk setiap mata pelajaran resmi SSO
    const matrix = students.map((std, idx) => {
      const sId = String(std.id || std.nisn || std.username || '');
      const studentName = std.name || std.fullName || std.full_name || `Siswa ${idx + 1}`;
      const nisn = std.nisn || std.nis || std.username || '-';

      const subjectScores = {};
      let totalScore = 0;
      let countWithScore = 0;

      subjects.forEach((sb) => {
        const matchedExam = uasExams.find((ex) =>
          (ex.subjectCode && sb.code && ex.subjectCode === sb.code) ||
          (ex.subject && sb.name && ex.subject.toLowerCase() === sb.name.toLowerCase())
        );

        if (matchedExam) {
          const res = examResultsMap.get(`${matchedExam.id}_${sId}`);
          if (res !== undefined) {
            subjectScores[sb.code || sb.name] = res.score;
            totalScore += res.score;
            countWithScore += 1;
          } else {
            subjectScores[sb.code || sb.name] = null;
          }
        } else {
          subjectScores[sb.code || sb.name] = null;
        }
      });

      const average = countWithScore > 0 ? Number((totalScore / countWithScore).toFixed(1)) : null;

      return {
        studentId: sId,
        nisn,
        name: studentName,
        scores: subjectScores,
        totalScore,
        average,
        completedCount: countWithScore,
        totalUasExams: uasExams.length,
      };
    });

    // Hitung Peringkat / Rank Kelas
    const sorted = [...matrix].sort((a, b) => (b.average || 0) - (a.average || 0));
    sorted.forEach((item, rIdx) => {
      const original = matrix.find((m) => m.studentId === item.studentId);
      if (original) original.rank = item.average !== null ? rIdx + 1 : '-';
    });

    // Hitung Statistik Nilai per Mapel
    const subjectStats = {};
    subjects.forEach((sb) => {
      const key = sb.code || sb.name;
      const validScores = matrix.map((m) => m.scores[key]).filter((s) => s !== null && typeof s === 'number');
      if (validScores.length > 0) {
        const sum = validScores.reduce((acc, v) => acc + v, 0);
        subjectStats[key] = {
          average: Number((sum / validScores.length).toFixed(1)),
          highest: Math.max(...validScores),
          lowest: Math.min(...validScores),
          count: validScores.length,
        };
      } else {
        subjectStats[key] = { average: null, highest: null, lowest: null, count: 0 };
      }
    });

    return {
      className,
      students,
      subjects,
      uasExams,
      matrix,
      subjectStats,
    };
  },
};
