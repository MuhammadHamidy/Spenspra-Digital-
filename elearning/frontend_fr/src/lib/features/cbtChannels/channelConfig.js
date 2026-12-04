// Konfigurasi 4 Kanal Pembelajaran & CBT Spenspra v4.2 (NFR-02 & DESIGN fix.md)
// Kanal:
// 1. BELAJAR -> Spenspra Belajar (Materi, Tugas, Ulangan Harian / UH)
// 2. UTS     -> Ujian Tengah Semester (ASTS)
// 3. UAS     -> Ujian Akhir Semester (ASAS) - Menggunakan Proktor + PIN Pengawas
// 4. TKA     -> Tes Kemampuan Akademik - Menggunakan Proktor + PIN Pengawas

export const CBT_CHANNELS_LIST = [
  {
    key: 'BELAJAR',
    category: 'REGULAR',
    label: 'Spenspra Belajar (UH)',
    shortLabel: 'Ulangan Harian',
    description: 'Materi ajar, tugas harian, dan ulangan harian (UH) oleh guru mapel.',
    requiresProctor: false,
    tokenPrefix: 'UH',
    badgeStyle: 'bg-[#EDEAF5] text-[#30264F] border-[#B9B0D2]',
    dotColor: 'bg-[#4B3B78]',
    activeTabClass: 'bg-[#4B3B78] text-white shadow-xs',
  },
  {
    key: 'UTS',
    category: 'SEMESTER_UTS',
    label: 'Ujian UTS (ASTS)',
    shortLabel: 'UTS / ASTS',
    description: 'Asesmen Sumatif Tengah Semester serentak tingkat 7, 8, dan 9.',
    requiresProctor: false,
    tokenPrefix: 'ASTS',
    badgeStyle: 'bg-[#E4F1F8] text-[#183A4B] border-[#A8CBDD]',
    dotColor: 'bg-[#4F8FBB]',
    activeTabClass: 'bg-[#4F8FBB] text-white shadow-xs',
  },
  {
    key: 'UAS',
    category: 'SEMESTER_UAS',
    label: 'Ujian UAS (ASAS)',
    shortLabel: 'UAS / ASAS',
    description: 'Asesmen Sumatif Akhir Semester terawasi Guru Proktor & PIN Pengawas.',
    requiresProctor: true,
    tokenPrefix: 'ASAS',
    badgeStyle: 'bg-[#EDEAF5] text-[#30264F] border-[#4B3B78]/40',
    dotColor: 'bg-[#4B3B78]',
    activeTabClass: 'bg-[#4B3B78] text-white shadow-xs',
  },
  {
    key: 'TKA',
    category: 'TKA',
    label: 'Ujian TKA',
    shortLabel: 'TKA',
    description: 'Tes Kemampuan Akademik tingkat sekolah terawasi Guru Proktor & PIN Pengawas.',
    requiresProctor: true,
    tokenPrefix: 'TKA',
    badgeStyle: 'bg-[#F7FCF9] text-[#1C5038] border-[#A9D8BC]',
    dotColor: 'bg-[#2E7D5B]',
    activeTabClass: 'bg-[#2E7D5B] text-white shadow-xs',
  },
];

export const CBT_CHANNELS = CBT_CHANNELS_LIST.reduce((acc, ch) => {
  acc[ch.key] = ch;
  return acc;
}, {});

export function normalizeChannel(raw) {
  const v = String(raw || '').toUpperCase().trim();
  if (!v || v === 'ALL') return '';
  if (v === 'TKA') return 'TKA';
  if (v === 'UAS' || v === 'SEMESTER_UAS' || v === 'ASAS' || v === 'PAS') return 'UAS';
  if (v === 'UTS' || v === 'SEMESTER_UTS' || v === 'ASTS' || v === 'PTS' || v === 'STS') return 'UTS';
  if (v === 'BELAJAR' || v === 'REGULAR' || v === 'UH' || v === 'HARIAN') return 'BELAJAR';
  return '';
}

export function channelToCategory(channel) {
  const ch = normalizeChannel(channel);
  if (ch && CBT_CHANNELS[ch]) return CBT_CHANNELS[ch].category;
  return 'REGULAR';
}

export function categoryToChannel(category) {
  return normalizeChannel(category) || 'BELAJAR';
}

export function resolveExamChannel(exam) {
  if (!exam) return 'BELAJAR';
  const explicitCh = normalizeChannel(exam.examChannel || exam.exam_channel);
  if (explicitCh) return explicitCh;

  const explicitCat = normalizeChannel(exam.examCategory || exam.exam_category);
  if (explicitCat && explicitCat !== 'BELAJAR') return explicitCat;

  const title = String(exam.title || '');
  const token = String(exam.token || '');
  const rawDesc = String(exam.rawDescription || exam.description || '');
  const tagMatch = rawDesc.match(/\[CAT:(SEMESTER_UAS|SEMESTER_UTS|TKA|REGULAR)\]/i);
  if (tagMatch) {
    const tagCh = normalizeChannel(tagMatch[1]);
    if (tagCh) return tagCh;
  }

  if (/\btka\b/i.test(title) || /^tka/i.test(token)) return 'TKA';
  if (/\b(asts|uts|pts|sts)\b/i.test(title) || /^asts/i.test(token)) return 'UTS';
  if (
    exam.isCoordinatorExam ||
    exam.is_coordinator_exam ||
    Boolean(exam.targetGradeLevel || exam.target_grade_level) ||
    /\b(asas|uas|pas)\b/i.test(title) ||
    /^asas/i.test(token)
  ) {
    return 'UAS';
  }
  return 'BELAJAR';
}

export function getChannelMeta(channelOrExam) {
  const key =
    typeof channelOrExam === 'string'
      ? (normalizeChannel(channelOrExam) || 'BELAJAR')
      : resolveExamChannel(channelOrExam);
  return CBT_CHANNELS[key] || CBT_CHANNELS.BELAJAR;
}
