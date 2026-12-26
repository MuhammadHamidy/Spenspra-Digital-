'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowsClockwise,
  ArrowsLeftRight,
  BookOpen,
  Books,
  CalendarBlank,
  CaretDown,
  CaretUp,
  Check,
  CheckCircle,
  CheckSquare,
  ClipboardText,
  Clock,
  Eye,
  FileText,
  GraduationCap,
  Image as ImageIcon,
  Info,
  Lightbulb,
  LinkSimple,
  LockKey,
  MagnifyingGlass,
  Medal,
  PencilSimple,
  Play,
  Plus,
  RadioButton,
  Sparkle,
  Trash,
  UploadSimple,
  Warning,
  X,
  XCircle,
} from '@phosphor-icons/react';
import { Badge, Button, PageHeader, Panel, StatCard, Tile } from '@/components/ui';
import Input from '@/components/Input';
import Modal from '@/components/Modal';
import ConfirmModal from '@/components/ConfirmModal';
import MathText from '@/components/MathText';
import { elearningApi, generateRandomPin, normalizeClassCode } from '@/lib/elearningApi';
import { tokenStorage } from '@/lib/common/tokenStorage';
import {
  categoryToChannel,
  channelToCategory,
  getChannelMeta,
  normalizeChannel,
  resolveExamChannel,
} from '@/lib/features/cbtChannels/channelConfig';
import mammoth from 'mammoth';
import JSZip from 'jszip';
import {
  StudentPreviewModal,
  getQuestionIssues,
  getTypeMeta,
} from '@/components/exam/StudentQuestionPreview';

const formatDateDisplay = (dateStr) => {
  if (!dateStr) return 'Sesuai Jadwal';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('id-ID', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return dateStr;
  }
};

const MATH_SYMBOLS = [
  '²', '³', '√', 'π', '∞', '≤', '≥', '≠', '≈', '×', '÷', '±', '½', '¼', '¾',
  '∑', '∫', 'Δ', 'θ', 'α', 'β', 'γ', 'λ', 'μ', 'σ', 'Σ', '°', '∝', '∈', '∉', '∅',
];

function MathSymbolToolbar({ onInsert, label = 'Simbol matematika', compact = false }) {
  return (
    <div className={compact ? 'flex flex-wrap items-center gap-1 pl-11 pt-1' : 'kv-panel !flex-row flex-wrap items-center gap-1 !p-2.5'}>
      {!compact && <span className="hint mr-1">{label}:</span>}
      {MATH_SYMBOLS.map((symbol) => (
        <Button
          key={symbol}
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => onInsert(symbol)}
          className="min-w-7 px-2"
          title={`Tambahkan ${symbol}`}
        >
          {symbol}
        </Button>
      ))}
    </div>
  );
}

// Memeriksa apakah kode warna heksadesimal atau nama warna tergolong merah atau hijau (tanda kunci jawaban)
function isAnswerColor(hexOrName) {
  if (!hexOrName) return false;
  const s = String(hexOrName).trim().toLowerCase().replace(/^#/, '');
  if (['red', 'darkred', 'crimson', 'firebrick', 'maroon', 'green', 'darkgreen', 'ee0000', 'ff0000', 'ed1c24', 'c00000', '800000', '990000', 'accent2'].includes(s)) return true;
  if (/^[0-9a-f]{6}$/.test(s)) {
    const r = parseInt(s.slice(0, 2), 16);
    const g = parseInt(s.slice(2, 4), 16);
    const b = parseInt(s.slice(4, 6), 16);
    // Warna merah dominan (termasuk merah tua/maroon)
    if (r >= 140 && g < 120 && b < 120) return true;
    if (r >= 100 && r > g * 1.45 && r > b * 1.45) return true;
    // Warna hijau dominan
    if (g >= 115 && g > r * 1.45 && g > b * 1.45) return true;
  }
  return false;
}

// Kompresi otomatis gambar Base64 di browser (Client-Side HTML5 Canvas Compression)
// Menurunkan resolusi berlebih dan kompresi JPEG 75-80% agar ukuran gambar kecil (<80KB) dan ringan diakses ratusan siswa serentak.
async function compressImageBase64(base64Uri, maxWidth = 960, quality = 0.78) {
  if (typeof window === 'undefined' || !base64Uri || !base64Uri.startsWith('data:image')) {
    return base64Uri;
  }
  // Jika ukuran string sudah cukup ringkas (< 65KB), lewati kompresi
  if (base64Uri.length < 65000) {
    return base64Uri;
  }
  return new Promise((resolve) => {
    try {
      const img = new Image();
      img.onload = () => {
        let width = img.width;
        let height = img.height;
        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(base64Uri);
        // Latar putih agar diagram PNG transparan dari Word tidak menjadi hitam pekat saat disimpan sebagai JPEG
        ctx.fillStyle = 'white';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/jpeg', quality);
        resolve(compressed.length < base64Uri.length ? compressed : base64Uri);
      };
      img.onerror = () => resolve(base64Uri);
      img.src = base64Uri;
    } catch (_) {
      resolve(base64Uri);
    }
  });
}

// Helper konversi entitas XML, pangkat (superscript), indeks (subscript), dan Word Equation (OMML <m:oMath>)
const SUPERSCRIPT_MAP = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
  '+': '⁺', '-': '⁻', '−': '⁻', '=': '⁼', '(': '⁽', ')': '⁾',
  'a': 'ᵃ', 'b': 'ᵇ', 'c': 'ᶜ', 'd': 'ᵈ', 'e': 'ᵉ', 'f': 'ᶠ', 'g': 'ᵍ', 'h': 'ʰ', 'i': 'ⁱ', 'j': 'ʲ',
  'k': 'ᵏ', 'l': 'ˡ', 'm': 'ᵐ', 'n': 'ⁿ', 'o': 'ᵒ', 'p': 'ᵖ', 'r': 'ʳ', 's': 'ˢ', 't': 'ᵗ', 'u': 'ᵘ',
  'v': 'ᵛ', 'w': 'ʷ', 'x': 'ˣ', 'y': 'ʸ', 'z': 'ᶻ',
  'A': 'ᴬ', 'B': 'ᴮ', 'D': 'ᴰ', 'E': 'ᴱ', 'G': 'ᴳ', 'H': 'ᴴ', 'I': 'ᴵ', 'J': 'ᴶ', 'K': 'ᴷ', 'L': 'ᴸ',
  'M': 'ᴹ', 'N': 'ᴺ', 'O': 'ᴼ', 'P': 'ᴾ', 'R': 'ᴿ', 'T': 'ᵀ', 'U': 'ᵁ', 'V': 'ⱽ', 'W': 'ᵂ',
};

const SUBSCRIPT_MAP = {
  '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉',
  '+': '₊', '-': '₋', '−': '₋', '=': '₌', '(': '₍', ')': '₎',
  'a': 'ₐ', 'e': 'ₑ', 'h': 'ₕ', 'i': 'ᵢ', 'j': 'ⱼ', 'k': 'ₖ', 'l': 'ₗ', 'm': 'ₘ', 'n': 'ₙ',
  'o': 'ₒ', 'p': 'ₚ', 'r': 'ᵣ', 's': 'ₛ', 't': 'ₜ', 'u': 'ᵤ', 'v': 'ᵥ', 'x': 'ₓ',
};

function decodeXmlEntities(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)));
}

function toUnicodeSuperscript(str) {
  const s = String(str || '').trim();
  if (!s) return '';
  let allMapped = true;
  let mapped = '';
  for (const ch of s) {
    if (ch === ' ') continue;
    if (SUPERSCRIPT_MAP[ch]) {
      mapped += SUPERSCRIPT_MAP[ch];
    } else {
      allMapped = false;
      break;
    }
  }
  return allMapped && mapped ? mapped : `^(${s})`;
}

function toUnicodeSubscript(str) {
  const s = String(str || '').trim();
  if (!s) return '';
  let allMapped = true;
  let mapped = '';
  for (const ch of s) {
    if (ch === ' ') continue;
    if (SUBSCRIPT_MAP[ch]) {
      mapped += SUBSCRIPT_MAP[ch];
    } else {
      allMapped = false;
      break;
    }
  }
  return allMapped && mapped ? mapped : `_${s}`;
}

function extractOmathText(omathXml) {
  let xml = String(omathXml || '');
  const extractRawText = (frag) =>
    decodeXmlEntities(
      (String(frag || '').match(/<m:t[^>]*>([\s\S]*?)<\/m:t>/g) || [])
        .map((x) => x.replace(/<[^>]+>/g, ''))
        .join('')
    ).trim();

  // Proses bertahap dari terdalam ke terluar untuk pangkat, indeks, pecahan, dan akar
  for (let pass = 0; pass < 5; pass += 1) {
    let changed = false;

    // 1. Subscript + Superscript (<m:sSubSup>)
    xml = xml.replace(/<m:sSubSup\b[^>]*>([\s\S]*?)<\/m:sSubSup>/g, (full, inner) => {
      const base = (inner.match(/<m:e\b[^>]*>([\s\S]*?)<\/m:e>/) || [])[1];
      const sub = (inner.match(/<m:sub\b[^>]*>([\s\S]*?)<\/m:sub>/) || [])[1];
      const sup = (inner.match(/<m:sup\b[^>]*>([\s\S]*?)<\/m:sup>/) || [])[1];
      if (base !== undefined) {
        changed = true;
        return `<m:t>${extractRawText(base)}${toUnicodeSubscript(extractRawText(sub))}${toUnicodeSuperscript(extractRawText(sup))}</m:t>`;
      }
      return full;
    });

    // 2. Superscript / Pangkat (<m:sSup>)
    xml = xml.replace(/<m:sSup\b[^>]*>([\s\S]*?)<\/m:sSup>/g, (full, inner) => {
      if (/<m:sSup\b/.test(inner)) return full;
      const base = (inner.match(/<m:e\b[^>]*>([\s\S]*?)<\/m:e>/) || [])[1];
      const sup = (inner.match(/<m:sup\b[^>]*>([\s\S]*?)<\/m:sup>/) || [])[1];
      if (base !== undefined && sup !== undefined) {
        changed = true;
        return `<m:t>${extractRawText(base)}${toUnicodeSuperscript(extractRawText(sup))}</m:t>`;
      }
      return full;
    });

    // 3. Subscript / Indeks (<m:sSub>)
    xml = xml.replace(/<m:sSub\b[^>]*>([\s\S]*?)<\/m:sSub>/g, (full, inner) => {
      if (/<m:sSub\b/.test(inner)) return full;
      const base = (inner.match(/<m:e\b[^>]*>([\s\S]*?)<\/m:e>/) || [])[1];
      const sub = (inner.match(/<m:sub\b[^>]*>([\s\S]*?)<\/m:sub>/) || [])[1];
      if (base !== undefined && sub !== undefined) {
        changed = true;
        return `<m:t>${extractRawText(base)}${toUnicodeSubscript(extractRawText(sub))}</m:t>`;
      }
      return full;
    });

    // 4. Pecahan (<m:f>) -> simpan sebagai \frac{pembilang}{penyebut} agar tampil bertingkat vertikal
    xml = xml.replace(/<m:f\b[^>]*>([\s\S]*?)<\/m:f>/g, (full, inner) => {
      if (/<m:f\b/.test(inner)) return full;
      const num = (inner.match(/<m:num\b[^>]*>([\s\S]*?)<\/m:num>/) || [])[1];
      const den = (inner.match(/<m:den\b[^>]*>([\s\S]*?)<\/m:den>/) || [])[1];
      if (num !== undefined && den !== undefined) {
        changed = true;
        const nTxt = extractRawText(num);
        const dTxt = extractRawText(den);
        return `<m:t>\\frac{${nTxt}}{${dTxt}}</m:t>`;
      }
      return full;
    });

    // 5. Akar (<m:rad>)
    xml = xml.replace(/<m:rad\b[^>]*>([\s\S]*?)<\/m:rad>/g, (full, inner) => {
      if (/<m:rad\b/.test(inner)) return full;
      const deg = (inner.match(/<m:deg\b[^>]*>([\s\S]*?)<\/m:deg>/) || [])[1];
      const base = (inner.match(/<m:e\b[^>]*>([\s\S]*?)<\/m:e>/) || [])[1];
      if (base !== undefined) {
        changed = true;
        const degTxt = extractRawText(deg);
        const baseTxt = extractRawText(base);
        const prefix = degTxt ? `${toUnicodeSuperscript(degTxt)}√` : '√';
        return `<m:t>${prefix}${baseTxt.length > 1 ? `(${baseTxt})` : baseTxt}</m:t>`;
      }
      return full;
    });

    // 6. Tanda Kurung / Delimiter (<m:d>) seperti (x + 2), [a, b], |x|
    xml = xml.replace(/<m:d\b[^>]*>([\s\S]*?)<\/m:d>/g, (full, inner) => {
      if (/<m:d\b/.test(inner)) return full;
      const dPr = (inner.match(/<m:dPr\b[^>]*>([\s\S]*?)<\/m:dPr>/) || [])[1] || '';
      const begMatch = dPr.match(/<m:begChr\s+[^>]*m:val="([^"]*)"/i);
      const endMatch = dPr.match(/<m:endChr\s+[^>]*m:val="([^"]*)"/i);
      const sepMatch = dPr.match(/<m:sepChr\s+[^>]*m:val="([^"]*)"/i);
      const begChr = begMatch ? decodeXmlEntities(begMatch[1]) : '(';
      const endChr = endMatch ? decodeXmlEntities(endMatch[1]) : ')';
      const sepChr = sepMatch ? decodeXmlEntities(sepMatch[1]) : ', ';
      const elems = (inner.match(/<m:e\b[^>]*>[\s\S]*?<\/m:e>/g) || []).map((e) => extractRawText(e));
      if (elems.length > 0) {
        changed = true;
        return `<m:t>${begChr}${elems.join(sepChr)}${endChr}</m:t>`;
      }
      return full;
    });

    if (!changed) break;
  }

  return extractRawText(xml);
}

// Ekstraksi struktur dokumen Word (.docx) secara langsung dari XML OpenXML:
// Menangani penomoran otomatis Word (w:numPr), opsi A-D, gambar tersemat (Base64), dan kunci jawaban berwarna merah.
async function extractDocxStructure(arrayBuffer) {
  const zip = await JSZip.loadAsync(arrayBuffer);
  const docXmlFile = zip.file('word/document.xml');
  if (!docXmlFile) return null;

  const docXml = await docXmlFile.async('string');
  const numberingXmlFile = zip.file('word/numbering.xml');
  const numberingXml = numberingXmlFile ? await numberingXmlFile.async('string') : '';
  const stylesXmlFile = zip.file('word/styles.xml');
  const stylesXml = stylesXmlFile ? await stylesXmlFile.async('string') : '';
  const relsXmlFile = zip.file('word/_rels/document.xml.rels');
  const relsXml = relsXmlFile ? await relsXmlFile.async('string') : '';

  // 0. Peta styleId -> { numId, ilvl } dari word/styles.xml (jika penomoran soal/opsi diwarisi dari Paragraph Style)
  const styleNumMap = {};
  if (stylesXml) {
    const styleMatches = stylesXml.match(/<w:style\b[^>]*>[\s\S]*?<\/w:style>/g) || [];
    for (const sm of styleMatches) {
      const styleId = (sm.match(/w:styleId="([^"]+)"/) || [])[1];
      const sNumPr = sm.match(/<w:numPr\b[\s\S]*?<\/w:numPr>/);
      if (styleId && sNumPr) {
        const sNumId = (sNumPr[0].match(/<w:numId\s+w:val="(\d+)"/) || [])[1];
        const sIlvl = (sNumPr[0].match(/<w:ilvl\s+w:val="(\d+)"/) || [])[1] || '0';
        if (sNumId && sNumId !== '0') {
          styleNumMap[styleId] = { numId: sNumId, ilvl: sIlvl };
        }
      }
    }
  }

  // 1. Peta relasi gambar (Relationship Id -> file path dalam ZIP)
  const rels = {};
  const relMatches = relsXml.match(/<Relationship\s+[^>]*\/>/g) || [];
  for (const r of relMatches) {
    const id = (r.match(/Id="([^"]+)"/) || [])[1];
    const target = (r.match(/Target="([^"]+)"/) || [])[1];
    if (id && target) {
      rels[id] = target.replace(/^word\//, '');
    }
  }

  // 2. Peta definisi penomoran (numId -> abstractNumId -> lvl -> format + startOverride)
  const numToAbs = {};
  const numStartOverrides = {};
  const numMatches = numberingXml.match(/<w:num\s+[^>]*>[\s\S]*?<\/w:num>/g) || [];
  for (const nm of numMatches) {
    const numId = (nm.match(/w:numId="(\d+)"/) || [])[1];
    const absId = (nm.match(/<w:abstractNumId\s+w:val="(\d+)"/) || [])[1];
    if (numId && absId) {
      numToAbs[numId] = absId;
      const lvlOverrides = nm.match(/<w:lvlOverride\b[^>]*>[\s\S]*?<\/w:lvlOverride>/g) || [];
      for (const lo of lvlOverrides) {
        const oIlvl = (lo.match(/w:ilvl="(\d+)"/) || [])[1] || '0';
        const oStart = (lo.match(/<w:startOverride\s+w:val="(\d+)"/) || [])[1];
        if (oStart) {
          numStartOverrides[`${numId}:${oIlvl}`] = Number(oStart);
        }
      }
    }
  }

  const absFormats = {};
  const absMatches = numberingXml.match(/<w:abstractNum\s+[^>]*>[\s\S]*?<\/w:abstractNum>/g) || [];
  for (const am of absMatches) {
    const absId = (am.match(/w:abstractNumId="(\d+)"/) || [])[1];
    const lvlMatches = am.match(/<w:lvl\s+[^>]*>[\s\S]*?<\/w:lvl>/g) || [];
    absFormats[absId] = {};
    for (const lm of lvlMatches) {
      const ilvl = (lm.match(/w:ilvl="(\d+)"/) || [])[1] || '0';
      const numFmt = (lm.match(/<w:numFmt\s+w:val="([^"]+)"/) || [])[1] || 'decimal';
      const lvlText = (lm.match(/<w:lvlText\s+w:val="([^"]+)"/) || [])[1] || '%1.';
      const startVal = Number((lm.match(/<w:start\s+w:val="(\d+)"/) || [])[1] || 1);
      absFormats[absId][ilvl] = { numFmt, lvlText, startVal };
    }
  }

  // Kunci counter per `${numId}:${ilvl}` agar multi-level list Word (lvl 0 = 1.2.3, lvl 1 = a.b.c.d)
  // tidak saling menimpa dan opsi A-D selalu mulai ulang dari A pada setiap soal baru!
  const numCounters = {};
  let currentQuestionNum = null;

  function resetOptionCounters() {
    Object.keys(numCounters).forEach((counterKey) => {
      const [kNumId, kIlvl = '0'] = counterKey.split(':');
      const absId = numToAbs[kNumId];
      const fmtInfo = (absFormats[absId] && absFormats[absId][kIlvl]) || {};
      if (fmtInfo.numFmt === 'upperLetter' || fmtInfo.numFmt === 'lowerLetter') {
        delete numCounters[counterKey];
      }
    });
  }

  function getListPrefix(numId, ilvl = '0') {
    if (!numId || numId === '0') return null;
    const absId = numToAbs[numId];
    const fmtInfo = (absFormats[absId] && absFormats[absId][ilvl]) || { numFmt: 'decimal', lvlText: '%1.', startVal: 1 };
    if (fmtInfo.numFmt === 'none') return null;

    const counterKey = `${numId}:${ilvl}`;
    if (numCounters[counterKey] === undefined) {
      const startOverride = numStartOverrides[counterKey];
      numCounters[counterKey] = (startOverride !== undefined ? startOverride : (fmtInfo.startVal || 1)) - 1;
    }
    numCounters[counterKey]++;
    const count = numCounters[counterKey];

    // Saat level induk (ilvl 0) maju ke nomor berikutnya, reset semua sub-level (ilvl > 0) pada numId yang sama
    if (ilvl === '0') {
      Object.keys(numCounters).forEach((ck) => {
        if (ck.startsWith(`${numId}:`) && ck !== counterKey) {
          delete numCounters[ck];
        }
      });
    }

    const toRoman = (num) => {
      const vals = [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']];
      let n = Math.max(1, Math.min(num, 3999));
      let out = '';
      for (const [v, sym] of vals) {
        while (n >= v) {
          out += sym;
          n -= v;
        }
      }
      return out;
    };

    if (fmtInfo.numFmt === 'upperLetter') {
      const letter = String.fromCharCode(64 + Math.min(Math.max(count, 1), 26));
      return { prefix: `${letter}. `, isQuestion: false, isOption: true, letter, count };
    } else if (fmtInfo.numFmt === 'lowerLetter') {
      const letter = String.fromCharCode(96 + Math.min(Math.max(count, 1), 26));
      return { prefix: `${letter}. `, isQuestion: false, isOption: true, letter: letter.toUpperCase(), count };
    } else if (fmtInfo.numFmt === 'lowerRoman' || fmtInfo.numFmt === 'upperRoman') {
      const romRaw = toRoman(count);
      const rom = fmtInfo.numFmt === 'upperRoman' ? romRaw.toUpperCase() : romRaw;
      const lvlTpl = String(fmtInfo.lvlText || '(%1)');
      const formatted = lvlTpl.includes('%') ? lvlTpl.replace(/%\d+/g, rom) : `(${rom})`;
      return { prefix: `${formatted} `, isQuestion: false, isOption: false, count };
    } else if (fmtInfo.numFmt === 'decimal') {
      const lvlTpl = String(fmtInfo.lvlText || '%1.');
      // Sub-pernyataan seperti "(1)", "(2)" atau level bersarang (ilvl > 0) bukan nomor soal baru
      const isParenDecimal = /^\(\%\d+\)$/.test(lvlTpl.trim());
      if (isParenDecimal) {
        return { prefix: `(${count}) `, isQuestion: false, isOption: false, count };
      }
      return { prefix: `${count}. `, isQuestion: ilvl === '0', isOption: false, count };
    } else if (fmtInfo.numFmt === 'bullet') {
      return { prefix: `- `, isQuestion: false, isOption: false, count };
    }
    return { prefix: `${count}. `, isQuestion: ilvl === '0', isOption: false, count };
  }

  // Hapus <mc:Fallback> agar isi TextBox Word tidak terduplikasi dua kali (DrawingML + VML)
  const cleanedDocXml = docXml.replace(/<mc:Fallback\b[\s\S]*?<\/mc:Fallback>/g, '');

  // Ekstraktor paragraf <w:p> yang mendukung TextBox (<w:txbxContent>) bersarang,
  // tabel kotak 1 kolom (<w:tbl> 1 sel/baris), dan paragraf berbingkai (<w:pBdr>)
  // agar kotak wacana/bacaan otomatis dikenali sebagai STIMULUS soal.
  const extractPlainTextQuick = (xmlFragment) => {
    const toks = String(xmlFragment || '').match(/<m:oMath\b[\s\S]*?<\/m:oMath>|<w:t[^>]*>[\s\S]*?<\/w:t>/g) || [];
    return toks
      .map((tk) => (tk.startsWith('<m:oMath') ? extractOmathText(tk) : decodeXmlEntities(tk.replace(/<[^>]+>/g, ''))))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
  };

  const looksLikeQuestionOrOptionsBox = (xmlFragment) => {
    const innerPs = xmlFragment.match(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g) || [];
    let optLines = 0;
    for (const ip of innerPs) {
      const txt = extractPlainTextQuick(ip);
      if (/^[A-E]\s*[.)\]:\-]\s+/i.test(txt)) optLines += 1;
    }
    return optLines >= 2;
  };

  // Deteksi & konversi Tabel Menjodohkan Word (cth: | No | Kolom A | Jawaban | Kolom B | atau | Kolom A | Kolom B |)
  // menjadi blok terstruktur [JODOH] dengan pasangan + kunci merah yang langsung terbaca parser!
  const extractCellText = (cellXml) => {
    const ps = cellXml.match(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g) || [];
    return ps
      .map((cp) => extractPlainTextQuick(cp))
      .filter(Boolean)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
  };

  const extractRedLinesFromCell = (cellXml) => {
    const ps = cellXml.match(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g) || [];
    const reds = [];
    ps.forEach((cp) => {
      const runs = cp.match(/<w:r\b[\s\S]*?<\/w:r>/g) || [];
      let redTxt = '';
      runs.forEach((r) => {
        const cv = (r.match(/<w:color\s+[^>]*w:val="([^"]+)"/i) || [])[1];
        const tc = (r.match(/<w:color\s+[^>]*w:themeColor="([^"]+)"/i) || [])[1];
        const hv = (r.match(/<w:highlight\s+[^>]*w:val="([^"]+)"/i) || [])[1];
        if (isAnswerColor(cv) || isAnswerColor(tc) || ['red', 'magenta', 'yellow', 'green'].includes(String(hv).toLowerCase())) {
          redTxt += extractPlainTextQuick(r) + ' ';
        }
      });
      if (redTxt.trim()) reds.push(redTxt.trim());
    });
    return reds;
  };

  // Tandai tabel 1-kolom (kotak wacana), abaikan tabel kop surat, DAN ubah tabel Menjodohkan multi-kolom menjadi paragraf [JODOH]
  const markedDocXml = cleanedDocXml.replace(/<w:tbl\b[\s\S]*?<\/w:tbl>/g, (tblXml) => {
    const rows = tblXml.match(/<w:tr\b[\s\S]*?<\/w:tr>/g) || [];
    if (rows.length === 0) return tblXml;

    // 0. Abaikan tabel Kop Surat / Identitas Naskah Ujian agar logo & header sekolah tidak pernah terbaca jadi soal
    const tblPlain = extractPlainTextQuick(tblXml);
    const isKopSuratTable =
      /(?:PEMERINTAH\s+KABUPATEN|PEMERINTAH\s+KOTA|DINAS\s+PENDIDIKAN|SMP\s+NEGERI\s+\d+|SOAL\s+ASESMEN\s+SUMATIF|PENILAIAN\s+AKHIR\s+SEMESTER|PENILAIAN\s+TENGAH\s+SEMESTER)/i.test(tblPlain) ||
      (/(?:MATA\s+PELAJARAN|ALOKASI\s+WAKTU)/i.test(tblPlain) && /(?:GURU\s+PENG|TAHUN\s+AJARAN|SEMESTER)/i.test(tblPlain));
    if (isKopSuratTable && !looksLikeQuestionOrOptionsBox(tblXml)) {
      return '';
    }

    // 1. Cek apakah ini Tabel Menjodohkan (header mengandung Kolom A & Kolom B / Premis & Jawaban)
    if (rows.length >= 3) {
      const headerCells = (rows[0].match(/<w:tc\b[\s\S]*?<\/w:tc>/g) || []).map(extractCellText);
      const colAIdx = headerCells.findIndex((h) => /kolom\s*a|premis|pernyataan|kasus|masalah/i.test(h));
      const colBIdx = headerCells.findIndex((h) => /kolom\s*b|penyebab|solusi|pasangan|pilihan\s*jawaban/i.test(h));
      const ansIdx = headerCells.findIndex((h, idx) => idx !== colAIdx && idx !== colBIdx && /jawaban|kunci|pilihan/i.test(h));
      const noIdx = headerCells.findIndex((h) => /^no\.?$|nomor/i.test(h.trim()));

      if (colAIdx !== -1 && colBIdx !== -1) {
        const dataRows = rows.slice(1).map((r) => r.match(/<w:tc\b[\s\S]*?<\/w:tc>/g) || []);
        // Kumpulkan semua opsi Kolom B (A. ..., B. ..., C. ...)
        const colBMap = {};
        const colBList = [];
        dataRows.forEach((cells, rIdx) => {
          const bRaw = cells[colBIdx] ? extractCellText(cells[colBIdx]) : '';
          if (!bRaw) return;
          const bMatch = bRaw.match(/^([A-Z])\s*[.)\]:\-]\s*(.+)$/);
          const letter = bMatch ? bMatch[1].toUpperCase() : String.fromCharCode(65 + rIdx);
          const cleanB = bMatch ? bMatch[2].trim() : bRaw.trim();
          colBMap[letter] = cleanB;
          colBList.push(cleanB);
        });

        let firstNo = '1';
        const pairLines = [];
        dataRows.forEach((cells, rIdx) => {
          const aText = cells[colAIdx] ? extractCellText(cells[colAIdx]) : '';
          if (!aText) return;
          if (rIdx === 0 && noIdx !== -1 && cells[noIdx]) {
            const noTxt = extractCellText(cells[noIdx]).match(/\d+/);
            if (noTxt) firstNo = noTxt[0];
          }
          let matchedRight = colBList[rIdx] || colBList[0] || '';
          if (ansIdx !== -1 && cells[ansIdx]) {
            const redLines = extractRedLinesFromCell(cells[ansIdx]);
            for (const rl of redLines) {
              // Cari huruf target di teks merah, mis: "No. 4 dengan C" atau "b. No. 4 dengan C"
              const withLetter = rl.match(/(?:dengan|->|=>|=|:)\s*([A-Z])\b/i) || rl.match(/\b([A-Z])\s*$/);
              if (withLetter && colBMap[withLetter[1].toUpperCase()]) {
                matchedRight = colBMap[withLetter[1].toUpperCase()];
                break;
              }
            }
          }
          pairLines.push(`Pasangan: ${aText} -> ${matchedRight}`);
        });

        if (pairLines.length >= 2) {
          const escXml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
          const syntheticPs = [
            `${firstNo}. [JODOH] Cocokkanlah pernyataan pada Kolom A dengan jawaban yang paling tepat pada Kolom B.`,
            ...pairLines,
          ].map((line) => `<w:p><w:r><w:t>${escXml(line)}</w:t></w:r></w:p>`);
          return syntheticPs.join('');
        }
      }
    }

    // 2. Cek apakah ini tabel 1-kolom (sering dipakai guru sebagai kotak teks wacana di Word)
    const isSingleColumnTable = rows.every((row) => (row.match(/<w:tc\b/g) || []).length === 1);
    if (!isSingleColumnTable) return tblXml;
    if (looksLikeQuestionOrOptionsBox(tblXml)) return tblXml;
    const plain = extractPlainTextQuick(tblXml);
    // Hanya anggap kotak stimulus jika berisi teks bacaan yang cukup bermakna (>= 25 karakter)
    if (plain.length < 25) return tblXml;
    return tblXml.replace(/<w:p(\s[^>]*)?>/g, '<w:p data-spenspra-box="1"$1>');
  });

  const extractWordParagraphs = (xml) => {
    const result = [];
    const tagRegex = /<w:p(?:\s[^>]*)?>|<\/w:p>/g;
    let depth = 0;
    let startIdx = -1;
    let m;
    while ((m = tagRegex.exec(xml)) !== null) {
      if (m[0].endsWith('/>')) continue; // Abaikan tag paragraf kosong self-closing (<w:p/> atau <w:p w14:paraId="..."/>) agar depth tidak pernah meleset!
      const isClose = m[0].startsWith('</w:p');
      if (!isClose) {
        if (depth === 0) startIdx = m.index;
        depth += 1;
      } else {
        depth -= 1;
        if (depth === 0 && startIdx !== -1) {
          const outerP = xml.slice(startIdx, tagRegex.lastIndex);
          const txbxMatches = outerP.match(/<w:txbxContent\b[\s\S]*?<\/w:txbxContent>/g);
          if (txbxMatches && txbxMatches.length > 0) {
            // 1. Ambil bagian luar paragraf (tanpa isi textbox agar tidak dobel)
            const outerOnly = outerP.replace(/<w:txbxContent\b[\s\S]*?<\/w:txbxContent>/g, '');
            if (/<w:t\b|<m:oMath\b|<a:blip\b|<v:imagedata\b/.test(outerOnly)) {
              result.push({ xml: outerOnly, isFromBox: false });
            }
            // 2. Ekstrak seluruh paragraf di dalam setiap TextBox
            txbxMatches.forEach((box) => {
              const isStimulusBox = !looksLikeQuestionOrOptionsBox(box);
              const innerPs = box.match(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g) || [];
              innerPs.forEach((ip) => result.push({ xml: ip, isFromBox: isStimulusBox }));
            });
          } else {
            const fromTableBox = outerP.startsWith('<w:p data-spenspra-box="1"');
            const hasFullBorder =
              /<w:pBdr\b[\s\S]*?<\/w:pBdr>/.test(outerP) &&
              /<w:top\b/.test(outerP) &&
              /<w:bottom\b/.test(outerP) &&
              /<w:left\b/.test(outerP) &&
              /<w:right\b/.test(outerP);
            result.push({ xml: outerP, isFromBox: fromTableBox || hasFullBorder });
          }
          startIdx = -1;
        }
      }
    }
    return result;
  };

  const paragraphs = extractWordParagraphs(markedDocXml);
  const lines = [];
  const coloredKeysByNumber = {};
  const coloredKeysInOrder = [];
  const boldKeysByNumber = {};
  const optionCountByNumber = {};

  for (let i = 0; i < paragraphs.length; i++) {
    const pObj = paragraphs[i];
    const p = pObj.xml;
    const isFromBox = Boolean(pObj.isFromBox);

    // Penomoran otomatis Word (langsung di <w:numPr> maupun diwarisi dari <w:pStyle> di word/styles.xml)
    const numPr = p.match(/<w:numPr\b[\s\S]*?<\/w:numPr>/);
    let numId = numPr ? (numPr[0].match(/<w:numId\s+w:val="(\d+)"/) || [])[1] : null;
    let ilvl = numPr ? (numPr[0].match(/<w:ilvl\s+w:val="(\d+)"/) || [])[1] : '0';
    if (!numId) {
      const pStyleId = (p.match(/<w:pStyle\s+w:val="([^"]+)"/) || [])[1];
      if (pStyleId && styleNumMap[pStyleId]) {
        numId = styleNumMap[pStyleId].numId;
        ilvl = styleNumMap[pStyleId].ilvl;
      }
    }

    let listInfo = null;
    if (numId && numId !== '0') {
      listInfo = getListPrefix(numId, ilvl);
      if (listInfo?.isQuestion) {
        currentQuestionNum = listInfo.count;
        resetOptionCounters();
      }
    }

    // Gambar tersemat dalam paragraf ini
    let imgUri = null;
    const blipMatches = p.match(/<(?:a:blip|v:imagedata)\s+[^>]*(?:r:embed|r:id)="([^"]+)"/g) || [];
    for (const bm of blipMatches) {
      const rId = (bm.match(/(?:r:embed|r:id)="([^"]+)"/) || [])[1];
      const target = rels[rId];
      if (target) {
        const imgPath = target.startsWith('word/') ? target : `word/${target}`;
        const imgFile = zip.file(imgPath);
        if (imgFile) {
          const imgBase64 = await imgFile.async('base64');
          const ext = target.split('.').pop().toLowerCase();
          const mime = ext === 'png' ? 'image/png' : ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : 'image/png';
          const rawUri = `data:${mime};base64,${imgBase64}`;
          imgUri = await compressImageBase64(rawUri, 960, 0.78);
          break;
        }
      }
    }

    // Teks, warna teks, cetak tebal (bold), pangkat/indeks (vertAlign), persamaan Word (<m:oMath>),
    // serta soft line-break Shift+Enter (<w:br/> / <w:cr/>) yang dipecah menjadi baris terpisah
    // agar opsi A/B/C/D yang dipisah Shift+Enter tidak menempel dan warna merahnya akurat per opsi!
    const pPrMatch = p.match(/<w:pPr\b[\s\S]*?<\/w:pPr>/);
    const pPrColor = pPrMatch ? (pPrMatch[0].match(/<w:color\s+[^>]*w:val="([^"]+)"/i) || [])[1] : null;
    const pPrThemeColor = pPrMatch ? (pPrMatch[0].match(/<w:color\s+[^>]*w:themeColor="([^"]+)"/i) || [])[1] : null;
    const pPrIsRed = isAnswerColor(pPrColor) || isAnswerColor(pPrThemeColor);

    const tokens = p.match(/<m:oMath\b[\s\S]*?<\/m:oMath>|<w:r\b[\s\S]*?<\/w:r>/g) || [];
    const subLines = [{ text: '', isRed: false, redChunks: [], redRanges: [], boldChars: 0, totalChars: 0 }];

    tokens.forEach((tok) => {
      if (tok.startsWith('<m:oMath')) {
        const mathTxt = extractOmathText(tok);
        if (mathTxt) {
          const cur = subLines[subLines.length - 1];
          const startPos = cur.text.length;
          cur.text += mathTxt;
          cur.totalChars += mathTxt.trim().length;
          // Cek apakah rumus Word Equation ini diberi warna merah/stabilo (kunci jawaban matematika!)
          const mc = tok.match(/<w:color\s+[^>]*w:val="([^"]+)"/i);
          const mtc = tok.match(/<w:color\s+[^>]*w:themeColor="([^"]+)"/i);
          const mh = tok.match(/<w:highlight\s+[^>]*w:val="([^"]+)"/i);
          const mathIsRed =
            isAnswerColor(mc ? mc[1] : null) ||
            isAnswerColor(mtc ? mtc[1] : null) ||
            ['red', 'magenta', 'yellow', 'green', 'cyan'].includes(String(mh ? mh[1] : '').toLowerCase()) ||
            (!mc && !mtc && pPrIsRed);
          if (mathIsRed && mathTxt.trim().length > 0) {
            cur.isRed = true;
            cur.redChunks.push(mathTxt);
            cur.redRanges.push([startPos, cur.text.length]);
          }
        }
        return;
      }
      const c = tok.match(/<w:color\s+[^>]*w:val="([^"]+)"/i);
      const tc = tok.match(/<w:color\s+[^>]*w:themeColor="([^"]+)"/i);
      const shd = tok.match(/<w:shd\s+[^>]*w:fill="([^"]+)"/i);
      const h = tok.match(/<w:highlight\s+[^>]*w:val="([^"]+)"/i);
      const va = tok.match(/<w:vertAlign\s+[^>]*w:val="([^"]+)"/i);
      const hasBoldTag = /<w:b(?:\s+w:val="(?:1|true|on)")?\s*\/?>/i.test(tok) && !/<w:b\s+w:val="(?:0|false|off)"/i.test(tok);
      const colorVal = c ? c[1] : null;
      const themeColorVal = tc ? tc[1] : null;
      const shdVal = shd ? shd[1] : null;
      const highlightVal = h ? h[1] : null;
      const runIsRed =
        isAnswerColor(colorVal) ||
        isAnswerColor(themeColorVal) ||
        isAnswerColor(shdVal) ||
        ['red', 'magenta', 'yellow', 'green', 'cyan'].includes(String(highlightVal).toLowerCase()) ||
        (!colorVal && !themeColorVal && pPrIsRed);
      const vertAlign = va ? va[1].toLowerCase() : '';

      const parts = tok.match(/<w:t[^>]*>[\s\S]*?<\/w:t>|<w:br\b[^>]*\/?>|<w:cr\b[^>]*\/?>|<w:tab\b[^>]*\/?>/g) || [];
      parts.forEach((part) => {
        if (/^<w:(?:br|cr)\b/i.test(part)) {
          subLines.push({ text: '', isRed: false, redChunks: [], redRanges: [], boldChars: 0, totalChars: 0 });
          return;
        }
        if (/^<w:tab\b/i.test(part)) {
          subLines[subLines.length - 1].text += ' ';
          return;
        }
        const rawT = part.replace(/<[^>]+>/g, '');
        const t = decodeXmlEntities(rawT);
        if (!t) return;
        const cur = subLines[subLines.length - 1];
        const startPos = cur.text.length;
        if (vertAlign === 'superscript') {
          cur.text += toUnicodeSuperscript(t);
        } else if (vertAlign === 'subscript') {
          cur.text += toUnicodeSubscript(t);
        } else {
          cur.text += t;
        }
        const trimmedLen = t.trim().length;
        cur.totalChars += trimmedLen;
        if (hasBoldTag && trimmedLen > 0) {
          cur.boldChars += trimmedLen;
        }
        if (runIsRed && trimmedLen > 0) {
          cur.isRed = true;
          cur.redChunks.push(t);
          cur.redRanges.push([startPos, cur.text.length]);
        }
      });
    });

    const recordColoredKey = (qNum, letter) => {
      if (!letter) return;
      const upper = letter.toUpperCase();
      if (qNum) {
        if (!coloredKeysByNumber[qNum]) coloredKeysByNumber[qNum] = [];
        if (!coloredKeysByNumber[qNum].includes(upper)) coloredKeysByNumber[qNum].push(upper);
      }
      coloredKeysInOrder.push(upper);
    };

    let emittedImg = false;
    subLines.forEach((sl, slIdx) => {
      const isBoldParagraph = sl.totalChars > 0 && sl.boldChars / sl.totalChars >= 0.5;
      const cleanText = sl.text.replace(/\s+/g, ' ').trim();
      const activeListInfo = slIdx === 0 ? listInfo : null;

      // Deteksi nomor soal eksplisit di teks (abaikan sub-pernyataan seperti "1).", "2).", "3).")
      const isSubStatementLine = /^\d+\)\.?(\s|$)/.test(cleanText);
      const manualQMatch = !isSubStatementLine && (
        cleanText.match(/^(?:soal\s*|pertanyaan\s*)?(?:nomor\s*)?(\d+)\s*[.\]:\-]/i) ||
        cleanText.match(/^(?:soal|nomor|no\.?)\s*(?:nomor\s*)?(\d+)\s*$/i)
      );
      if (manualQMatch) {
        const numVal = Number(manualQMatch[1]);
        if (!currentQuestionNum || numVal > currentQuestionNum || (optionCountByNumber[currentQuestionNum] || 0) >= 2) {
          currentQuestionNum = numVal;
          resetOptionCounters();
        }
      }

      const prefix = activeListInfo?.prefix || '';
      const full = (prefix + cleanText).trim();
      const explicitOpt = full.match(/^([A-E])\s*[.)\]:\-]\s*(.*)$/i);
      const optKey = activeListInfo?.isOption ? activeListInfo.letter : (explicitOpt ? explicitOpt[1].toUpperCase() : null);

      if (optKey && currentQuestionNum) {
        optionCountByNumber[currentQuestionNum] = (optionCountByNumber[currentQuestionNum] || 0) + 1;
      }

      // Kunci jawaban berwarna (mendukung baris tunggal maupun beberapa opsi menempel dalam 1 baris seperti "A. 2   B. 24")
      // Menggunakan posisi karakter eksak (redRanges) agar angka pendek seperti "2" pada Opsi A tidak ikut menandai Opsi B ("24") sebagai PG Kompleks!
      if (sl.isRed) {
        const rawLine = sl.text;
        const inlineOptRegex = /(?:^|[\s\u00A0]+|(?<=[a-z0-9.,!?)”"…}²³⁴⁵⁶⁷⁸⁹⁰°%\]√]))([A-Ea-e])\s*[.)\]:\-]\s*/g;
        const rawMarkers = Array.from(rawLine.matchAll(inlineOptRegex));

        if (rawMarkers.length >= 2 || (!optKey && rawMarkers.length >= 1)) {
          let matchedInline = false;
          for (let mIdx = 0; mIdx < rawMarkers.length; mIdx++) {
            const mk = rawMarkers[mIdx];
            const segStart = mk.index;
            const segEnd = mIdx + 1 < rawMarkers.length ? rawMarkers[mIdx + 1].index : rawLine.length;
            const hasRedInsideSeg = (sl.redRanges || []).some(([rStart, rEnd]) => rStart < segEnd && rEnd > segStart);
            if (hasRedInsideSeg) {
              recordColoredKey(currentQuestionNum, mk[1]);
              matchedInline = true;
            }
          }
          if (!matchedInline) {
            const redText = sl.redChunks.join('').replace(/\s+/g, ' ').trim();
            const directRedOpt = redText.match(/^([A-E])\s*[.)\]:\-]/i);
            if (directRedOpt) {
              recordColoredKey(currentQuestionNum, directRedOpt[1]);
            } else if (optKey) {
              recordColoredKey(currentQuestionNum, optKey);
            }
          }
        } else if (optKey) {
          recordColoredKey(currentQuestionNum, optKey);
        }
      }

      // Kunci jawaban bercetak tebal (Bold)
      if (isBoldParagraph && optKey && currentQuestionNum) {
        if (!boldKeysByNumber[currentQuestionNum]) {
          boldKeysByNumber[currentQuestionNum] = [];
        }
        if (!boldKeysByNumber[currentQuestionNum].includes(optKey)) {
          boldKeysByNumber[currentQuestionNum].push(optKey);
        }
      }

      if (imgUri && !emittedImg) {
        emittedImg = true;
        if (activeListInfo?.isOption || explicitOpt) {
          const optLetter = activeListInfo?.isOption ? activeListInfo.letter : explicitOpt[1].toUpperCase();
          const remText = explicitOpt ? explicitOpt[2].trim() : cleanText;
          lines.push(`${optLetter}. ${remText ? remText + ' ' : ''}GAMBAR: ${imgUri}`);
        } else {
          lines.push(`GAMBAR: ${imgUri}`);
          if (full) lines.push(isFromBox && !optKey ? `STIMULUS_BOX: ${full}` : full);
        }
      } else if (full) {
        lines.push(isFromBox && !optKey ? `STIMULUS_BOX: ${full}` : full);
      }
    });

    if (imgUri && !emittedImg) {
      lines.push(`GAMBAR: ${imgUri}`);
    }
  }

  // Buang seluruh blok Kop Surat / Identitas Naskah di bagian paling atas dokumen (termasuk logo Kabupaten & teks identitas)
  // agar tidak pernah masuk sebagai gambar/stimulus Soal No. 1 maupun menjadi soal palsu.
  const isKopSuratLine = (rawLine) => {
    const t = String(rawLine || '').replace(/^STIMULUS_BOX:\s*/i, '').trim();
    if (!t || /^GAMBAR:/i.test(t)) return false;
    return /(?:PEMERINTAH\s+(?:KABUPATEN|KOTA)|DINAS\s+PENDIDIKAN|SMP\s+NEGERI|SMA\s+NEGERI|SD\s+NEGERI|KODE\s+POS\s*\d|POS-EL|WEBSITE\s*:|TELP\.?\s*:|DS\.\s+\w+|SOAL\s+(?:ASESMEN|ULANGAN|UJIAN|PENILAIAN)|PENILAIAN\s+(?:HARIAN|TENGAH|AKHIR)|TAHUN\s+(?:AJARAN|PELAJARAN)|MATA\s+PELAJARAN|ALOKASI\s+WAKTU|GURU\s+(?:PENGAJAR|PENGAMPU|MAPEL)|^SEMESTER\b|^NILAI\b|^PILIHAN\s+GANDA\b|^A\.\s*PILIHAN\s+GANDA|^I\.\s*PILIHAN\s+GANDA|^JAWABLAH\s+PERTANYAAN|^PILIHLAH\s+(?:SOAL|JAWABAN|SALAH\s+SATU)|^BERILAH\s+TANDA\s+SILANG|^PETUNJUK\s+UMUM)/i.test(t);
  };

  let lastKopIdx = -1;
  const maxHeaderScan = Math.min(lines.length, 45);
  for (let idx = 0; idx < maxHeaderScan; idx++) {
    const ln = String(lines[idx] || '').trim();
    // Berhenti memindai kop surat begitu menemukan opsi pilihan ganda (A./B./C./D.)
    if (/^[A-E]\s*[.)\]:\-]\s+\S/i.test(ln) && !/^A\.\s*PILIHAN\s+GANDA/i.test(ln)) break;
    if (isKopSuratLine(ln)) {
      lastKopIdx = idx;
    }
  }
  const finalLines = lastKopIdx >= 0 ? lines.slice(lastKopIdx + 1) : lines;

  // Saring kunci bold: jika SEMUA opsi dalam satu soal dicetak tebal, berarti hanya gaya font biasa (bukan kunci)
  const filteredBoldKeysByNumber = {};
  Object.entries(boldKeysByNumber).forEach(([qNum, keys]) => {
    const totalOpts = optionCountByNumber[qNum] || 4;
    if (keys.length > 0 && keys.length < totalOpts) {
      filteredBoldKeysByNumber[qNum] = keys;
    }
  });

  return { lines: finalLines, coloredKeysByNumber, coloredKeysInOrder, boldKeysByNumber: filteredBoldKeysByNumber };
}

// Mengekstrak opsi jawaban yang diberi tinta merah/stabilo langsung dari XML Word (.docx)
function extractColoredKeysFromDocxXml(docXml) {
  if (!docXml) return { keysByNumber: {}, keysInOrder: [] };
  const paragraphs = docXml.match(/<w:p\b[\s\S]*?<\/w:p>/g) || [];
  let currentQNum = null;
  const keysByNumber = {};
  const keysInOrder = [];

  paragraphs.forEach((p) => {
    const runs = p.match(/<w:r\b[\s\S]*?<\/w:r>/g) || [];
    let pFullText = '';
    const runList = [];

    runs.forEach((r) => {
      const c = r.match(/<w:color\s+w:val="([^"]+)"/i);
      const h = r.match(/<w:highlight\s+w:val="([^"]+)"/i);
      const text = (r.match(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g) || [])
        .map((x) => x.replace(/<[^>]+>/g, ''))
        .join('');
      if (text) {
        pFullText += text;
        const colorVal = c ? c[1] : null;
        const highlightVal = h ? h[1] : null;
        const isColored = isAnswerColor(colorVal) || ['red', 'yellow', 'green', 'cyan'].includes(String(highlightVal).toLowerCase());
        runList.push({ text, isColored, color: colorVal, highlight: highlightVal });
      }
    });

    const trimmed = pFullText.trim();
    if (!trimmed) return;

    // Deteksi nomor atau header soal
    const qMatch = trimmed.match(/^(?:soal\s*|pertanyaan\s*)?(?:nomor\s*)?(\d+)\s*[.)\]:\-]/i);
    const headerMatch = trimmed.match(/^(?:soal|nomor|no\.?)\s*(?:nomor\s*)?(\d+)\s*$/i);
    if (qMatch) {
      currentQNum = Number(qMatch[1]);
    } else if (headerMatch) {
      currentQNum = Number(headerMatch[1]);
    }

    const hasColored = runList.some((r) => r.isColored);
    if (hasColored && currentQNum) {
      // Cari opsi (A-E) mana yang berada di dalam potongan teks berwarna
      const markerRegex = /(?:^|[\s\u00A0]+)([A-E])\s*[.)\]:\-]\s+/g;
      const markers = Array.from(trimmed.matchAll(markerRegex));
      if (markers.length > 0) {
        const options = markers.map((m, i) => {
          const key = m[1].toUpperCase();
          const start = m.index;
          const end = i + 1 < markers.length ? markers[i + 1].index : trimmed.length;
          return { key, start, end };
        });

        let charPos = 0;
        for (const r of runList) {
          const runStart = charPos;
          const runEnd = charPos + r.text.length;
          charPos = runEnd;
          if (r.isColored) {
            const matched = options.find((opt) => runStart < opt.end && runEnd > opt.start);
            if (matched) {
              if (!keysByNumber[currentQNum]) keysByNumber[currentQNum] = [];
              if (!keysByNumber[currentQNum].includes(matched.key)) {
                keysByNumber[currentQNum].push(matched.key);
                keysInOrder.push(matched.key);
              }
            }
          }
        }
      } else {
        // Baris tanpa marker eksplisit di awal, cek apakah huruf opsi A-E diwarnai
        const single = trimmed.match(/^([A-E])(?![A-Za-z])/i);
        if (single) {
          const key = single[1].toUpperCase();
          if (!keysByNumber[currentQNum]) keysByNumber[currentQNum] = [];
          if (!keysByNumber[currentQNum].includes(key)) {
            keysByNumber[currentQNum].push(key);
            keysInOrder.push(key);
          }
        }
      }
    }
  });

  return { keysByNumber, keysInOrder };
}

function normalizeImportQuestionType(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return null;
  if (/^(?:pg\s*kompleks|pgk|kompleks|complex(?:_?mcq)?|multiple[\s_-]*answer|pilihan\s*ganda\s*kompleks|banyak\s*jawaban)$/.test(s)) {
    return 'COMPLEX_MCQ';
  }
  if (/^(?:benar\s*[\/\-]?\s*salah|b\s*\/\s*s|bs|true\s*[\/\-]?\s*false|true_false|tf)$/.test(s)) {
    return 'TRUE_FALSE';
  }
  if (/^(?:menjodohkan|jodoh(?:kan)?|pencocokan|cocokkan|matching|pasangan)$/.test(s)) {
    return 'MATCHING';
  }
  if (/^(?:esai|uraian|essay|isian(?:\s*panjang|\s*singkat)?)$/.test(s)) {
    return 'ESSAY';
  }
  if (/^(?:pg|pilihan\s*ganda|mcq|multiple[\s_-]*choice)$/.test(s)) {
    return 'MCQ';
  }
  return null;
}

function parseTrueFalseAnswerText(raw, allowSingleLetter = false) {
  const s = String(raw || '').trim().toLowerCase();
  if (/^(?:benar|true|betul|ya)$/.test(s) || (allowSingleLetter && s === 'b')) return true;
  if (/^(?:salah|false|tidak|keliru)$/.test(s) || (allowSingleLetter && s === 's')) return false;
  return null;
}

function parseChoiceKeysFromAnswer(raw) {
  const cleaned = String(raw || '')
    .replace(/^(?:opsi|pilihan|huruf)\s+/i, '')
    .replace(/\bdan\b/gi, ',')
    .trim();
  if (!cleaned) return [];
  // Hanya dianggap kunci opsi bila seluruh string terdiri dari huruf A-E dan pemisah (, ; / & + spasi)
  if (!/^[A-Ea-e](?:[\s,;/&+]+[A-Ea-e])*$/.test(cleaned)) return [];
  const letters = cleaned.toUpperCase().match(/[A-E]/g) || [];
  return Array.from(new Set(letters));
}

function looksLikeEssayQuestion(text) {
  const s = String(text || '').trim();
  if (s.length < 15) return false;
  if (/\?$/.test(s)) return true;
  return /^(?:jelaskan|sebutkan|uraikan|hitung(?:lah)?|mengapa|bagaimana|analisis(?:lah)?|bandingkan|tuliskan|buatlah|tentukan|gambarkan|deskripsikan|apa\s+yang\s+dimaksud|berikan\s+contoh|simpulkan)/i.test(s);
}

function parseQuestionImport(text, options = {}) {
  const { coloredKeysByNumber = {}, coloredKeysInOrder = [], boldKeysByNumber = {} } = options;
  const allLines = String(text || '')
    .split(/\r?\n/)
    .map((line) => line.replace(/\t/g, ' ').trim())
    .filter(Boolean);

  // Bagian "Kunci Jawaban" terpisah di akhir dokumen (mendukung PG: "1. A", PGK: "2. A, C", B/S: "3. Benar")
  const keyHeaderIdx = allLines.findIndex((line) => /^kunci(?:\s+jawaban)?\s*[:.]?$/i.test(line));
  const answerKeyList = [];
  const answerKeyByNumber = {};
  const lines = keyHeaderIdx >= 0 ? allLines.slice(0, keyHeaderIdx) : allLines;
  if (keyHeaderIdx >= 0) {
    allLines.slice(keyHeaderIdx + 1).forEach((line) => {
      // Baris dengan banyak pasangan nomor-kunci: "1. A  2. B  3. C"
      const multi = Array.from(line.matchAll(/(\d+)\s*[.)\-:=]\s*(benar|salah|true|false|[A-E](?:\s*[,/&+]\s*[A-E])*)(?![A-Za-z])/gi));
      if (multi.length > 1) {
        multi.forEach((m) => {
          answerKeyByNumber[Number(m[1])] = m[2].trim();
        });
        return;
      }
      const single = line.match(/^(?:(\d+)\s*[.)\-:=]?\s*)?(benar|salah|true|false|[A-E](?:\s*(?:[,;/&+]|\bdan\b)\s*[A-E])*)(?![A-Za-z])/i);
      if (!single) return;
      const val = single[2].trim();
      if (single[1]) answerKeyByNumber[Number(single[1])] = val;
      answerKeyList.push(val);
    });
  }

  const rawQuestions = [];
  let current = null;
  let currentOption = null;
  // Blok "Soal N" (tanpa titik) biasanya diikuti wacana/stimulus sebelum nomor pertanyaan.
  let collectingStimulus = false;
  let pendingStimulus = [];
  let pendingImage = '';
  let pendingType = null;

  const pushCurrent = () => {
    if (!current || !current.questionText) return;
    rawQuestions.push(current);
  };

  const expandInlineOptions = (line) => {
    // Mendukung opsi A-E maupun a-e dalam satu baris, termasuk setelah rumus matematika (}, ², ³, °, %, ])
    // atau bila menempel tanpa spasi (cth: "A. 12 cm²B. 15 cm²", "A. \frac{1}{2} B. \frac{3}{4}")
    const markerRegex = /(?:^|[\s\u00A0]+|(?<=[a-z0-9.,!?)”"…}²³⁴⁵⁶⁷⁸⁹⁰°%\]√]))([A-Ea-e])\s*[.)\]:\-]\s*/g;
    const allMarkers = Array.from(line.matchAll(markerRegex)).filter((m) => {
      // Pastikan setelah marker opsi ada isi (atau bukan bagian dari kata seperti "e.g." / "s.d.")
      const after = line.slice(m.index + m[0].length);
      if (!after.trim()) return false;
      // Jika marker berupa huruf kecil diikuti titik tanpa spasi sebelum huruf kecil lain (cth: "s.d."), abaikan
      if (m[1] === m[1].toLowerCase() && !/\s$/.test(m[0]) && /^[a-z]\./.test(after)) return false;
      return true;
    });
    if (allMarkers.length === 0) return [line];

    // Ambil hanya marker yang berurutan A, B, C, ... (atau a, b, c, ...) agar huruf di tengah kalimat tidak terpotong.
    const startIdx = allMarkers.findIndex((m) => m[1].toUpperCase() === 'A');
    if (startIdx === -1) return [line];
    const startIsUpper = allMarkers[startIdx][1] === 'A';
    const markers = [allMarkers[startIdx]];
    for (let i = startIdx + 1; i < allMarkers.length; i += 1) {
      const cand = allMarkers[i][1];
      const expected = String.fromCharCode(markers[markers.length - 1][1].toUpperCase().charCodeAt(0) + 1);
      if (cand.toUpperCase() === expected && (cand === cand.toUpperCase()) === startIsUpper) {
        markers.push(allMarkers[i]);
      }
    }

    const prefix = line.slice(0, markers[0].index).trim();
    // Hanya satu marker "A." di tengah baris: pisahkan bila didahului akhir kalimat (cth. "...?" A. Opsi)
    if (markers.length < 2) {
      if (!prefix || !/[?.:!…]$/.test(prefix)) return [line];
    }

    const segments = [];
    if (prefix) segments.push(prefix);
    for (let i = 0; i < markers.length; i += 1) {
      const marker = markers[i];
      const contentStart = marker.index + marker[0].length;
      const contentEnd = i + 1 < markers.length ? markers[i + 1].index : line.length;
      const content = line.slice(contentStart, contentEnd).trim();
      segments.push(`${marker[1].toUpperCase()}. ${content}`);
    }
    return segments;
  };

  const startQuestion = (line) => {
    // Jangan salah mengira baris pasangan "1) Indonesia = Jakarta" sebagai nomor soal baru bila sedang di dalam soal Menjodohkan
    if (
      current?.explicitType === 'MATCHING' &&
      /^\d+\s*[.)]\s*.+?(?:->|=>|↔|::|\||=)\s*.+$/.test(line)
    ) {
      return false;
    }

    const match = line.match(/^(?:soal\s*|pertanyaan\s*)?(?:nomor\s*)?(\d+)\s*([.)\]:\-])(\.?)\s*(.+)$/i);
    const labeledMatch = line.match(/^(?:soal|pertanyaan)\s*[:\-]\s*(.+)$/i);
    if (!match && !labeledMatch) return false;

    // Jika sedang di dalam soal aktif yang BELUM menerima opsi A-E atau pasangan,
    // jangan pecah sub-pernyataan bernomor seperti "1). Apabila...", "2). Apabila...", "3). Apabila..."
    // menjadi soal baru!
    if (match && current && current.options.length === 0 && current.matchingPairs.length === 0 && !current.keyDetected) {
      const candidateNum = Number(match[1]);
      const sep = match[2];
      const hasParenSubStyle = sep === ')' || /^\d+\)\.?/.test(line.trim());
      const currentHasSubList = /(?:^|\n)\s*\d+\)\.?/.test(current.questionText);
      const isSubSequence = candidateNum <= current.questionNumber || hasParenSubStyle || currentHasSubList;
      if (isSubSequence && !/^(?:soal|pertanyaan|nomor)/i.test(line.trim())) {
        return false;
      }
    }

    pushCurrent();

    let qText = (match ? match[4] : labeledMatch[1]).trim();
    let inlineType = pendingType || null;
    // Deteksi tag tipe inline di awal soal, misal: "[PGK] ...", "[B/S] ...", "[JODOH] ...", "[ESAI] ..."
    const inlineTagMatch = qText.match(/^\[([^\]]+)\]\s*(.+)$/) || qText.match(/^\((PG\s*Kompleks|PGK|Benar\s*[\/\-]?\s*Salah|B\/S|Menjodohkan|Jodoh|Esai|Uraian|Essay)\)\s*(.+)$/i);
    if (inlineTagMatch) {
      const parsedType = normalizeImportQuestionType(inlineTagMatch[1]);
      if (parsedType) {
        inlineType = parsedType;
        qText = inlineTagMatch[2].trim();
      }
    }

    current = {
      questionNumber: match ? Number(match[1]) : rawQuestions.length + 1,
      questionText: qText,
      explicitType: inlineType,
      options: [],
      correctOption: 'A',
      correctOptions: [],
      trueFalseAnswer: null,
      matchingPairs: [],
      essayRubric: '',
      hasEssayHint: false,
      inRubric: false,
      keyDetected: false,
      points: 10,
      hasExplicitPoints: false,
      stimulusText: pendingStimulus.join('\n\n'),
      imageUrl: pendingImage,
    };
    collectingStimulus = false;
    pendingStimulus = [];
    pendingImage = '';
    pendingType = null;
    currentOption = null;
    return true;
  };

  const isExamHeaderLine = (text) => {
    const t = String(text || '').replace(/^STIMULUS_BOX:\s*/i, '').trim();
    if (!t) return true;
    return /^(?:PEMERINTAH\s+(?:KABUPATEN|KOTA)|DINAS\s+PENDIDIKAN|SMP\s+NEGERI|SMA\s+NEGERI|SD\s+NEGERI|YAYASAN|DS\.\s+\w+|JL\.\s+\w+|TELP\.|WEBSITE|POS-EL|EMAIL|KODE\s+POS|NILAI\b|SOAL\s+(?:ASESMEN|ULANGAN|UJIAN|PENILAIAN)|PENILAIAN\s+(?:HARIAN|TENGAH|AKHIR)|UJIAN\s+(?:SEKOLAH|SEMESTER|AKHIR)|TAHUN\s+(?:AJARAN|PELAJARAN)|MATA\s+PELAJARAN|ALOKASI\s+WAKTU|GURU\s+(?:PENGAJAR|PENGAMPU|MAPEL)|SEMESTER\s*[:\-]|KELAS\s*[:\-]|HARI\s*\/?\s*TANGGAL|WAKTU\s*[:\-]|PETUNJUK\s+UMUM|PILIHAN\s+GANDA\s*$|A\.\s*PILIHAN\s+GANDA|JAWABLAH\s+PERTANYAAN)/i.test(t);
  };

  function parseLine(line) {
    // Abaikan baris kop surat / identitas ujian sebelum soal pertama dimulai
    if (!current && rawQuestions.length === 0 && isExamHeaderLine(line)) {
      return;
    }

    // Baris yang diekstrak dari TextBox / Kotak Teks Word -> otomatis menjadi Wacana / Stimulus
    const stimulusBoxMatch = line.match(/^STIMULUS_BOX:\s*(.+)$/);
    if (stimulusBoxMatch) {
      const boxText = stimulusBoxMatch[1].trim();
      if (!boxText) return;
      // Jika soal sebelumnya sudah selesai punya opsi A-D, kotak teks baru ini adalah stimulus untuk soal BERIKUTNYA!
      if (current && (current.options.length >= 2 || current.matchingPairs.length >= 2)) {
        pushCurrent();
        current = null;
        currentOption = null;
        collectingStimulus = true;
        pendingStimulus = [boxText];
        pendingImage = '';
        return;
      }
      if (!current) {
        collectingStimulus = true;
        pendingStimulus.push(boxText);
      } else {
        current.stimulusText = current.stimulusText
          ? `${current.stimulusText}\n${boxText}`
          : boxText;
        current.inRubric = false;
        currentOption = null;
      }
      return;
    }

    // Header blok seperti "Soal 6" / "Soal Nomor 6" tanpa teks pertanyaan
    if (/^(?:soal|nomor|no\.?)\s*(?:nomor\s*)?\d+\s*$/i.test(line)) {
      pushCurrent();
      current = null;
      currentOption = null;
      collectingStimulus = true;
      pendingStimulus = [];
      pendingImage = '';
      pendingType = null;
      return;
    }

    // Tag tipe di sebelum nomor soal (cth. "Tipe: Menjodohkan" sebelum "1. Pasangkan...")
    const standaloneTypeMatch = line.match(/^(?:tipe|jenis)(?:\s+soal)?\s*[:=.-]\s*(.+)$/i);
    if (standaloneTypeMatch) {
      const parsedType = normalizeImportQuestionType(standaloneTypeMatch[1]);
      if (parsedType) {
        if (current) {
          current.explicitType = parsedType;
          currentOption = null;
          current.inRubric = false;
        } else {
          pendingType = parsedType;
        }
        return;
      }
    }

    if (startQuestion(line)) return;

    const isStimulusIntroLine =
      /^(?:bacalah|perhatikan|simaklah|cermatilah|cermati|amatilah|amati)\b.*(?:teks|kutipan|wacana|dialog|puisi|cerita|paragraf|artikel|poster|iklan|gambar|grafik|tabel|diagram|ilustrasi|infografis|soal\s+(?:nomor|no\.?))/i.test(line);

    // Jika soal sebelumnya sudah punya opsi A-D/pasangan dan muncul instruksi wacana/poster baru
    // (cth: "Cermatilah poster berikut untuk menjawab soal nomor 21 s.d. 23!"), tutup soal lama
    // dan tampung sebagai stimulus + gambar untuk soal berikutnya agar tidak masuk ke Opsi D!
    // Header bagian baru di tengah naskah (cth: "B. Jawablah pertanyaan dibawah ini dengan benar!", "II. Uraian / Esai")
    // Jangan pernah masuk sebagai Opsi B soal sebelumnya!
    if (/^(?:[A-E]|[IVX]+)\.\s*(?:JAWABLAH\s+PERTANYAAN|PILIHAN\s+GANDA|PG\s+KOMPLEKS|MENJODOHKAN|BENAR\s*\/?\s*SALAH|URAIAN|ESAI|ESSAY|ISIAN\s+SINGKAT)/i.test(line)) {
      pushCurrent();
      current = null;
      currentOption = null;
      collectingStimulus = false;
      pendingStimulus = [];
      pendingImage = '';
      if (/URAIAN|ESAI|ESSAY/i.test(line)) {
        pendingType = 'ESSAY';
      } else {
        pendingType = null;
      }
      return;
    }

    if (current && (current.options.length >= 2 || current.matchingPairs.length >= 2) && isStimulusIntroLine) {
      pushCurrent();
      current = null;
      currentOption = null;
      collectingStimulus = true;
      pendingStimulus = [line];
      pendingImage = '';
      return;
    }

    if (!current) {
      const img = line.match(/^(?:gambar|image)\s*[:=]\s*(.+)$/i);
      if (img) {
        pendingImage = img[1].trim();
        collectingStimulus = true;
        return;
      }
      if (collectingStimulus) {
        pendingStimulus.push(line.replace(/^(?:stimulus|wacana|teks\s*kasus)\s*[:\-]\s*/i, ''));
      } else if (isStimulusIntroLine) {
        collectingStimulus = true;
        pendingStimulus.push(line);
      }
      return;
    }

    const stimulusMatch = line.match(/^(?:stimulus|wacana|teks\s*kasus)\s*[:\-]?\s*(.*)$/i);
    if (stimulusMatch) {
      current.stimulusText = stimulusMatch[1].trim();
      current.inStimulus = true;
      current.inRubric = false;
      currentOption = null;
      return;
    }

    // Rubrik / Pedoman Penskoran untuk soal Esai / Uraian
    const rubricMatch = line.match(/^(?:rubrik(?:\s+penilaian)?|pedoman(?:\s+penskoran)?|pembahasan|kunci\s+(?:esai|uraian))\s*[:=.-]\s*(.*)$/i);
    if (rubricMatch) {
      const txt = rubricMatch[1].trim();
      current.essayRubric = current.essayRubric ? `${current.essayRubric}\n${txt}` : txt;
      current.hasEssayHint = true;
      current.inRubric = true;
      currentOption = null;
      return;
    }

    // Poin / Bobot soal
    const pointsMatch = line.match(/^(?:poin|points|bobot|nilai|skor)\s*[:=.-]\s*(\d+(?:[.,]\d+)?)\s*(?:poin|point|nilai|skor)?$/i);
    if (pointsMatch) {
      current.points = Number(pointsMatch[1].replace(',', '.')) || 10;
      current.hasExplicitPoints = true;
      currentOption = null;
      current.inRubric = false;
      return;
    }

    // Kunci / Jawaban (mendukung PG: "Kunci: B", PGK: "Kunci: A, C", B/S: "Kunci: Benar", Esai: "Kunci: teks uraian...")
    const answerLineMatch = line.match(/^(?:kunci(?:\s+(?:jawaban|benar))?|jawaban(?:\s+benar)?|answer)\s*[:=.-]\s*(.+)$/i);
    if (answerLineMatch) {
      const rawAns = answerLineMatch[1].trim();
      currentOption = null;
      current.inRubric = false;

      const allowSingleBS = current.explicitType === 'TRUE_FALSE' || current.options.length === 0;
      const tfVal = parseTrueFalseAnswerText(rawAns, allowSingleBS);
      if (tfVal !== null && (current.explicitType === 'TRUE_FALSE' || current.options.length === 0 || /^(?:benar|salah|true|false)$/i.test(rawAns))) {
        current.trueFalseAnswer = tfVal;
        current.correctOption = tfVal ? 'TRUE' : 'FALSE';
        current.keyDetected = true;
        return;
      }

      const choiceKeys = parseChoiceKeysFromAnswer(rawAns);
      if (choiceKeys.length > 0) {
        current.correctOptions = choiceKeys;
        current.correctOption = choiceKeys.join(',');
        current.keyDetected = true;
        return;
      }

      // Bila tidak cocok A-E atau Benar/Salah dan soal tidak punya opsi PG -> anggap kunci/rubrik esai
      if (current.options.length === 0) {
        current.essayRubric = current.essayRubric ? `${current.essayRubric}\n${rawAns}` : rawAns;
        current.hasEssayHint = true;
        current.inRubric = true;
        current.keyDetected = true;
        return;
      }
      return;
    }

    // Pasangan Menjodohkan:
    // 1. Eksplisit "Pasangan: Kiri = Kanan" atau "Pasangan: Kiri -> Kanan"
    const explicitPairMatch = line.match(/^(?:pasangan|jodoh|cocokkan|pair)\s*\d*\s*[:=.-]\s*(.+?)\s*(?:->|=>|↔|::|\||=)\s*(.+)$/i);
    if (explicitPairMatch) {
      current.matchingPairs.push({
        id: current.matchingPairs.length + 1,
        left: explicitPairMatch[1].trim(),
        right: explicitPairMatch[2].trim(),
      });
      currentOption = null;
      current.inRubric = false;
      return;
    }

    // 2. Pemisah panah / pipa ("Kiri -> Kanan", "Kiri => Kanan", "Kiri ↔ Kanan", "Kiri :: Kanan", "Kiri | Kanan")
    if (current.explicitType === 'MATCHING' || current.options.length === 0) {
      const arrowPairMatch = line.match(/^(?:[-•*]|\d+[.)]|[a-z][.)])?\s*(.+?)\s*(?:->|=>|↔|::|\|)\s*(.+)$/);
      if (arrowPairMatch && arrowPairMatch[1].trim() && arrowPairMatch[2].trim()) {
        current.matchingPairs.push({
          id: current.matchingPairs.length + 1,
          left: arrowPairMatch[1].trim(),
          right: arrowPairMatch[2].trim(),
        });
        currentOption = null;
        current.inRubric = false;
        return;
      }

      // 3. Pemisah "=" untuk Menjodohkan HANYA aktif bila soal bertipe eksplisit MATCHING!
      // (Jangan pernah ubah persamaan matematika seperti "1) 2x + 3 = 7" menjadi soal Menjodohkan!)
      if (current.explicitType === 'MATCHING') {
        const eqPairMatch = line.match(/^(?:[-•*]|\d+[.)]|[a-z][.)])?\s*(.+?)\s*=\s*(.+)$/);
        if (eqPairMatch && eqPairMatch[1].trim() && eqPairMatch[2].trim()) {
          current.matchingPairs.push({
            id: current.matchingPairs.length + 1,
            left: eqPairMatch[1].trim(),
            right: eqPairMatch[2].trim(),
          });
          currentOption = null;
          current.inRubric = false;
          return;
        }
      }
    }

    // Opsi berupa gambar atau teks bergambar (cth: "A. GAMBAR: ...", "A. Garis bilangan GAMBAR: ...")
    const optionImagePrefixMatch = line.match(/^([A-E])(?:[\s.)\]:-]+)\s*(.*?)(?:gambar|image)\s*[:=]\s*(.+)$/i);
    if (optionImagePrefixMatch && current.explicitType !== 'MATCHING' && current.explicitType !== 'ESSAY') {
      const key = optionImagePrefixMatch[1].toUpperCase();
      const txt = (optionImagePrefixMatch[2] || '').trim();
      const img = optionImagePrefixMatch[3].trim();
      current.options.push({ key, text: txt, imageUrl: img });
      currentOption = key;
      current.inRubric = false;
      return;
    }

    // Opsi bertuliskan huruf saja, misal "A." atau "A)" tanpa teks (gambarnya berada di baris berikutnya)
    const bareOptionMatch = line.match(/^([A-E])\s*[.)\]:-]?\s*$/i);
    if (bareOptionMatch && current.explicitType !== 'MATCHING' && current.explicitType !== 'ESSAY') {
      const key = bareOptionMatch[1].toUpperCase();
      current.options.push({ key, text: '', imageUrl: '' });
      currentOption = key;
      current.inRubric = false;
      return;
    }

    const optionImageMatch = line.match(/^(?:gambar|image)\s*([A-E])\s*[:=]\s*(.+)$/i);
    if (optionImageMatch) {
      const optionKey = optionImageMatch[1].toUpperCase();
      const option = current.options.find((item) => item.key === optionKey);
      if (option) option.imageUrl = optionImageMatch[2].trim();
      else current.options.push({ key: optionKey, text: '', imageUrl: optionImageMatch[2].trim() });
      currentOption = optionKey;
      return;
    }

    const generalImageMatch = line.match(/^(?:gambar|image)\s*[:=]\s*(.+)$/i);
    if (generalImageMatch) {
      const imgUrl = generalImageMatch[1].trim();
      if (currentOption) {
        const opt = current.options.find((o) => o.key === currentOption);
        const otherOptsHaveImages = current.options.some((o) => o.key !== currentOption && Boolean(o.imageUrl));
        const isEmptyTextOption = opt && (!opt.text || !opt.text.trim());
        // Hanya tempelkan gambar ke opsi jika opsi tersebut memang opsi bergambar (teks kosong atau opsi lain juga bergambar).
        // Jika soal PG teks sudah punya >= 2 opsi dan opsi terakhir sudah berisi teks (mis. Opsi D selesai),
        // maka gambar berdiri sendiri setelah Opsi D adalah GAMBAR UNTUK SOAL BERIKUTNYA!
        if (opt && (isEmptyTextOption || otherOptsHaveImages)) {
          opt.imageUrl = imgUrl;
          return;
        }
        if (current.options.length >= 2) {
          pushCurrent();
          current = null;
          currentOption = null;
          collectingStimulus = true;
          pendingStimulus = [];
          pendingImage = imgUrl;
          return;
        }
      }
      current.imageUrl = imgUrl;
      return;
    }

    const optionMatch = line.match(/^([A-E])(?:[\s.)\]:-]+)\s*(.+)$/i);
    if (optionMatch && current.explicitType !== 'MATCHING' && current.explicitType !== 'ESSAY') {
      const key = optionMatch[1].toUpperCase();
      current.options.push({ key, text: optionMatch[2].trim() });
      currentOption = key;
      current.inRubric = false;
      return;
    }

    if (current.inRubric) {
      current.essayRubric = `${current.essayRubric}\n${line}`.trim();
    } else if (currentOption) {
      const option = current.options.find((item) => item.key === currentOption);
      if (option) option.text = `${option.text} ${line}`.trim();
    } else if (current.inStimulus && !current.options.length && !current.matchingPairs.length) {
      current.stimulusText = `${current.stimulusText}\n${line}`.trim();
    } else {
      current.questionText = `${current.questionText}\n${line}`.trim();
    }
  }

  lines.forEach((line) => {
    expandInlineOptions(line).forEach((expandedLine) => parseLine(expandedLine));
  });

  pushCurrent();

  // Propagasi stimulus & gambar bersama untuk instruksi seperti "untuk menjawab soal nomor 21 s.d. 23!" / "nomor 24 dan 25"
  rawQuestions.forEach((srcQ) => {
    const hasStim = Boolean(srcQ.stimulusText && srcQ.stimulusText.trim());
    const hasImg = Boolean(srcQ.imageUrl && srcQ.imageUrl.trim());
    if (!hasStim && !hasImg) return;
    const combinedPrompt = `${srcQ.questionText || ''}\n${srcQ.stimulusText || ''}`;
    const targetNums = new Set();

    // Pola rentang: "nomor 3 - 5", "nomor 21 s.d. 23", "no. 3 sampai 5"
    const rangeRegex = /(?:soal\s*)?(?:nomor|no\.?)\s*(\d+)\s*(?:-|–|—|s\.?d\.?|sampai(?:\s+dengan)?|hingga)\s*(\d+)/gi;
    let rm;
    while ((rm = rangeRegex.exec(combinedPrompt)) !== null) {
      const startN = Number(rm[1]);
      const endN = Number(rm[2]);
      if (startN > 0 && endN >= startN && endN - startN <= 20) {
        for (let n = startN; n <= endN; n++) targetNums.add(n);
      }
    }

    // Pola daftar: "nomor 3 dan 4", "soal nomor 3, 4, dan 5"
    const listRegex = /(?:soal\s*)?(?:nomor|no\.?)\s*(\d+(?:\s*,\s*\d+)*(?:\s*(?:dan|&)\s*\d+)+)/gi;
    let lm;
    while ((lm = listRegex.exec(combinedPrompt)) !== null) {
      const nums = lm[1].match(/\d+/g) || [];
      nums.forEach((nStr) => targetNums.add(Number(nStr)));
    }

    if (targetNums.size > 0) {
      rawQuestions.forEach((dstQ) => {
        if (dstQ === srcQ) return;
        if (targetNums.has(Number(dstQ.questionNumber))) {
          if (hasStim && !(dstQ.stimulusText && dstQ.stimulusText.trim())) {
            dstQ.stimulusText = srcQ.stimulusText;
          }
          if (hasImg && !(dstQ.imageUrl && dstQ.imageUrl.trim())) {
            dstQ.imageUrl = srcQ.imageUrl;
          }
        }
      });
    }
  });

  const resolvedQuestions = [];
  const diagnostics = Array.isArray(options?.diagnostics) ? options.diagnostics : [];
  const acceptedSourceNumbers = new Set();
  const missingKeyNumbers = [];

  rawQuestions.forEach((question, index) => {
    // 1. Cek kunci inline di akhir teks soal, misal "(jawaban A, C)", "(kunci: B)", "(kunci jawaban C)", "(jawaban Benar)"
    if (!question.keyDetected) {
      const inlineKeyMatch = question.questionText.match(/\((?:kunci\s+jawaban|kunci|jawaban)\s*[:=]?\s*(benar|salah|true|false|[A-E](?:\s*(?:[,;/&+]|\bdan\b)\s*[A-E])*)\)/i);
      if (inlineKeyMatch) {
        const rawInline = inlineKeyMatch[1].trim();
        const tfVal = parseTrueFalseAnswerText(rawInline, question.options.length === 0);
        if (tfVal !== null && (question.explicitType === 'TRUE_FALSE' || /^(?:benar|salah|true|false)$/i.test(rawInline))) {
          question.trueFalseAnswer = tfVal;
          question.correctOption = tfVal ? 'TRUE' : 'FALSE';
        } else {
          const keys = parseChoiceKeysFromAnswer(rawInline);
          if (keys.length > 0) {
            question.correctOptions = keys;
            question.correctOption = keys.join(',');
            // Jika seluruh pilihan A-D ada di dalam 1 gambar soal (seperti soal PAI bergambar opsi A-D),
            // buatkan opsi klik A, B, C, D secara otomatis agar soal tetap terbaca sebagai Pilihan Ganda!
            if (question.options.length === 0 && question.imageUrl) {
              question.options = ['A', 'B', 'C', 'D'].map((k) => ({ key: k, text: `Pilihan ${k} (lihat gambar)` }));
            }
          }
        }
        question.keyDetected = true;
        question.keySource = 'TEKS_SOAL';
        question.questionText = question.questionText.replace(/\s*\((?:kunci\s+jawaban|kunci|jawaban)\s*[:=]?\s*(?:benar|salah|true|false|[A-E](?:\s*(?:[,;/&+]|\bdan\b)\s*[A-E])*)\)/i, '').trim();
      }
    }

    // 2. Cek kunci dari teks berwarna merah / stabilo pada dokumen Word (.docx)
    if (!question.keyDetected && question.options.length >= 2) {
      const rawColorKey = coloredKeysByNumber[question.questionNumber];
      const colorList = Array.isArray(rawColorKey)
        ? rawColorKey
        : rawColorKey
          ? [rawColorKey]
          : coloredKeysInOrder[index]
            ? [coloredKeysInOrder[index]]
            : [];
      if (colorList.length > 0) {
        question.correctOptions = colorList;
        question.correctOption = colorList.join(',');
        question.keyDetected = true;
        question.keySource = 'WARNA_MERAH';
      }
    }

    // 2B. Cek kunci dari opsi bercetak tebal (Bold) pada dokumen Word (.docx)
    if (!question.keyDetected && question.options.length >= 2) {
      const rawBoldKey = boldKeysByNumber[question.questionNumber];
      const boldList = Array.isArray(rawBoldKey) ? rawBoldKey : (rawBoldKey ? [rawBoldKey] : []);
      if (boldList.length > 0) {
        question.correctOptions = boldList;
        question.correctOption = boldList.join(',');
        question.keyDetected = true;
        question.keySource = 'TEKS_TEBAL';
      }
    }

    // 3. Cek kunci dari daftar kunci terpisah di akhir dokumen (header Kunci Jawaban)
    if (!question.keyDetected) {
      const rawListKey = answerKeyByNumber[question.questionNumber] || answerKeyList[index];
      if (rawListKey) {
        const tfVal = parseTrueFalseAnswerText(rawListKey, question.options.length === 0);
        if (tfVal !== null && (question.explicitType === 'TRUE_FALSE' || question.options.length === 0 || /^(?:benar|salah|true|false)$/i.test(rawListKey))) {
          question.trueFalseAnswer = tfVal;
          question.correctOption = tfVal ? 'TRUE' : 'FALSE';
          question.keyDetected = true;
          question.keySource = 'DAFTAR_KUNCI';
        } else {
          const keys = parseChoiceKeysFromAnswer(rawListKey);
          if (keys.length > 0) {
            question.correctOptions = keys;
            question.correctOption = keys.join(',');
            question.keyDetected = true;
            question.keySource = 'DAFTAR_KUNCI';
          }
        }
      }
    }

    // Tentukan tipe soal final (MCQ | COMPLEX_MCQ | TRUE_FALSE | MATCHING | ESSAY)
    const isTwoOptionTrueFalse =
      question.options.length === 2 &&
      question.options.every((opt) => parseTrueFalseAnswerText(opt.text, false) !== null);

    let finalType = null;
    if (question.explicitType === 'MATCHING' || question.matchingPairs.length >= 2) {
      if (question.matchingPairs.length < 2) {
        diagnostics.push({
          level: 'error',
          questionNumber: question.questionNumber,
          reason: `Tipe Menjodohkan hanya memiliki ${question.matchingPairs.length} pasangan (minimal 2 pasangan).`,
          snippet: (question.questionText || '').slice(0, 90),
        });
        return; // Abaikan jika pasangan kurang dari 2
      }
      finalType = 'MATCHING';
    } else if (question.explicitType === 'TRUE_FALSE' || question.trueFalseAnswer !== null || isTwoOptionTrueFalse) {
      finalType = 'TRUE_FALSE';
      if (question.trueFalseAnswer === null && isTwoOptionTrueFalse) {
        const matchedOpt = question.options.find((o) => o.key === question.correctOption);
        const mappedTf = matchedOpt ? parseTrueFalseAnswerText(matchedOpt.text, false) : true;
        question.trueFalseAnswer = mappedTf !== null ? mappedTf : true;
      }
      if (question.trueFalseAnswer === null) question.trueFalseAnswer = true;
    } else if (question.options.length >= 2) {
      const multiKeys = question.correctOptions.length > 0
        ? question.correctOptions
        : parseChoiceKeysFromAnswer(question.correctOption);
      if (question.explicitType === 'COMPLEX_MCQ' || multiKeys.length >= 2) {
        finalType = 'COMPLEX_MCQ';
        question.correctOptions = multiKeys.length > 0 ? multiKeys : ['A'];
        question.correctOption = question.correctOptions.join(',');
      } else {
        finalType = 'MCQ';
        question.correctOption = multiKeys[0] || 'A';
      }
      if (question.options.length < 4) {
        diagnostics.push({
          level: 'warning',
          questionNumber: question.questionNumber,
          reason: `Hanya terbaca ${question.options.length} opsi (${question.options.map((o) => o.key).join(', ')}). Periksa format penulisan opsi lainnya.`,
          snippet: (question.questionText || '').slice(0, 90),
        });
      }
      if (!question.keyDetected) {
        missingKeyNumbers.push(question.questionNumber);
      }
    } else if (
      question.explicitType === 'ESSAY' ||
      question.hasEssayHint ||
      Boolean(question.essayRubric) ||
      question.hasExplicitPoints ||
      looksLikeEssayQuestion(question.questionText)
    ) {
      finalType = 'ESSAY';
    } else {
      // Abaikan diam-diam jika ini hanya butir Petunjuk Umum ujian di bagian atas naskah
      // (cth: "1. Berdoalah sebelum mengerjakan soal.", "2. Soal terdiri atas 30 soal pilihan ganda...")
      const qTxtLower = String(question.questionText || '').trim();
      const isGeneralExamInstruction =
        resolvedQuestions.length === 0 &&
        question.options.length === 0 &&
        /(?:berdoalah|bacalah\s+doa|soal\s+terdiri\s+atas|lembar\s+jawaban|periksalah\s+(?:kembali\s+)?(?:pekerjaan|jawaban|kelengkapan)|tulislah\s+(?:nama|identitas|nomor)|laporkan\s+kepada\s+pengawas|dahulukan\s+(?:menjawab|mengerjakan)|tidak\s+di(?:izinkan|perkenankan)\s+menggunakan|kerjakan\s+(?:semuanya|terlebih\s+dahulu|dengan\s+teliti)|waktu\s+pengerjaan|selamat\s+mengerjakan)/i.test(qTxtLower);
      if (isGeneralExamInstruction) {
        return;
      }

      // Catat penyebab kenapa blok bernomor ini dilewati oleh parser
      const optCount = question.options.length;
      diagnostics.push({
        level: 'error',
        questionNumber: question.questionNumber,
        reason: optCount === 0
          ? 'Opsi jawaban A–D tidak terdeteksi (pastikan opsi diawali A., B., C., D. atau gunakan numbering Word yang rapi) dan tidak bertanda [ESAI].'
          : `Hanya terbaca 1 opsi (${question.options[0]?.key || '?'}) — Pilihan Ganda membutuhkan minimal 2 opsi A–E.`,
        snippet: (question.questionText || '').slice(0, 100),
      });
      return;
    }

    acceptedSourceNumbers.add(Number(question.questionNumber));
    const qNum = resolvedQuestions.length + 1;
    resolvedQuestions.push({
      id: `q-import-${Date.now()}-${qNum}`,
      questionNumber: qNum,
      type: finalType,
      questionText: question.questionText,
      options: finalType === 'MCQ' || finalType === 'COMPLEX_MCQ' ? question.options : [],
      correctOption:
        finalType === 'MCQ'
          ? question.correctOption
          : finalType === 'COMPLEX_MCQ'
            ? question.correctOptions.join(',')
            : finalType === 'TRUE_FALSE'
              ? (question.trueFalseAnswer ? 'TRUE' : 'FALSE')
              : '',
      correctOptions: finalType === 'COMPLEX_MCQ' ? question.correctOptions : undefined,
      trueFalseAnswer: finalType === 'TRUE_FALSE' ? Boolean(question.trueFalseAnswer) : undefined,
      matchingPairs: finalType === 'MATCHING' ? question.matchingPairs : undefined,
      essayRubric: finalType === 'ESSAY' ? (question.essayRubric.trim() || undefined) : undefined,
      keyDetected: question.keyDetected,
      keySource: question.keySource || undefined,
      sourceQuestionNumber: Number(question.questionNumber),
      points: question.points || 10,
      stimulusText: question.stimulusText || undefined,
      imageUrl: question.imageUrl || undefined,
    });
  });

  // Cek nomor soal yang melompat / hilang dari urutan 1..maxNum
  const allDetectedNums = rawQuestions
    .map((q) => Number(q.questionNumber))
    .filter((n) => Number.isFinite(n) && n > 0 && n <= 200);
  if (allDetectedNums.length > 0) {
    const maxNum = Math.max(...allDetectedNums);
    const missingNums = [];
    for (let n = 1; n <= maxNum; n++) {
      if (!acceptedSourceNumbers.has(n)) missingNums.push(n);
    }
    if (missingNums.length > 0) {
      diagnostics.unshift({
        level: 'error',
        questionNumber: null,
        reason: `Nomor soal tidak terbaca / terlewat (${missingNums.length} nomor dari rentang 1–${maxNum}): No. ${missingNums.slice(0, 30).join(', ')}${missingNums.length > 30 ? ', ...' : ''}. Kemungkinan nomor tersebut tidak memiliki opsi A–D yang terbaca, berada di tabel multi-kolom, atau nomornya menempel pada paragraf sebelumnya.`,
        snippet: '',
      });
    }
  }
  if (missingKeyNumbers.length > 0) {
    diagnostics.push({
      level: 'warning',
      questionNumber: null,
      reason: `${missingKeyNumbers.length} soal Pilihan Ganda belum terdeteksi kunci jawabannya (No. ${missingKeyNumbers.join(', ')}). Kunci sementara disetel ke A — silakan periksa di Preview.`,
      snippet: '',
    });
  }

  return resolvedQuestions;
}

// Hapus field bantu parser sebelum dikirim ke server
const stripImportMeta = (question) => {
  const { keyDetected, keySource, sourceQuestionNumber, ...rest } = question;
  return rest;
};

function TeacherExamsManagementContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryChannel = normalizeChannel(searchParams?.get('channel') || '');
  const [user, setUser] = useState(null);
  const [exams, setExams] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [classes, setClasses] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingExamId, setEditingExamId] = useState(null);
  const [activeQuestionEditorExam, setActiveQuestionEditorExam] = useState(null);
  const [confirmModal, setConfirmModal] = useState({
    isOpen: false,
    title: '',
    message: '',
    confirmText: 'Ya, Lanjutkan',
    cancelText: 'Batal',
    isDanger: true,
    onConfirm: null,
  });

  // Form State: Create / Edit Exam
  const [examCategory, setExamCategory] = useState('SEMESTER_UAS'); // 'REGULAR' | 'SEMESTER_UAS'
  const [targetGradeLevel, setTargetGradeLevel] = useState('7'); // '7' | '8' | '9'
  const [supervisorPin, setSupervisorPin] = useState(() => generateRandomPin(6));
  const [examFilterTab, setExamFilterTab] = useState(
    queryChannel ? channelToCategory(queryChannel) : 'REGULAR'
  ); // 'REGULAR' | 'SEMESTER_UTS' | 'SEMESTER_UAS' | 'TKA'
  const [examGradeFilter, setExamGradeFilter] = useState('ALL'); // 'ALL' | '7' | '8' | '9'
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [subjectCode, setSubjectCode] = useState('');
  const [className, setClassName] = useState('');
  const [token, setToken] = useState('');
  const [examDate, setExamDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('09:30');
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [maxViolations, setMaxViolations] = useState(1);
  const [showScoreToStudent, setShowScoreToStudent] = useState(true);
  const [showAnswersToStudent, setShowAnswersToStudent] = useState(false);
  const [shuffleQuestions, setShuffleQuestions] = useState(true);
  const [shuffleOptions, setShuffleOptions] = useState(true);
  const [description, setDescription] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [activatingExamId, setActivatingExamId] = useState(null);

  // Question Editor State
  const [examQuestions, setExamQuestions] = useState([]);
  const [editingQuestionId, setEditingQuestionId] = useState(null);
  const [newQuestionType, setNewQuestionType] = useState('MCQ');
  const [isStimulusOpen, setIsStimulusOpen] = useState(false);
  const [stimulusText, setStimulusText] = useState('');
  const [isImageOpen, setIsImageOpen] = useState(false);
  const [imageUrl, setImageUrl] = useState('');
  const [newQuestionText, setNewQuestionText] = useState('');
  const [optA, setOptA] = useState('');
  const [optB, setOptB] = useState('');
  const [optC, setOptC] = useState('');
  const [optD, setOptD] = useState('');
  const [optE, setOptE] = useState('');
  const [optAImage, setOptAImage] = useState('');
  const [optBImage, setOptBImage] = useState('');
  const [optCImage, setOptCImage] = useState('');
  const [optDImage, setOptDImage] = useState('');
  const [optEImage, setOptEImage] = useState('');
  const [correctOption, setCorrectOption] = useState('A');
  const [correctOptions, setCorrectOptions] = useState(['A']); // Untuk Pilihan Ganda Kompleks (Multi-Select)
  const [trueFalseAnswer, setTrueFalseAnswer] = useState(true); // Untuk Benar / Salah
  const [matchingPairs, setMatchingPairs] = useState([
    { id: 1, left: '', right: '', rights: [] },
    { id: 2, left: '', right: '', rights: [] },
    { id: 3, left: '', right: '', rights: [] },
  ]); // Untuk Menjodohkan / Pencocokan
  const [matchingRightOptions, setMatchingRightOptions] = useState(['', '', '', '']); // Pilihan Kolom B (termasuk pengecoh)
  const [matchingMultiSelect, setMatchingMultiSelect] = useState(true); // Multi-pilih & pengecoh per baris
  const [mcqPoints, setMcqPoints] = useState(10);
  const [essayPoints, setEssayPoints] = useState(10);
  const [essayRubric, setEssayRubric] = useState('');
  const [isSavingQuestion, setIsSavingQuestion] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState('');
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [isImporting, setIsImporting] = useState(false);
  const [docxFileName, setDocxFileName] = useState('');
  const [docxImported, setDocxImported] = useState(null); // hasil parse file Word (belum disimpan)
  const [importDiagnostics, setImportDiagnostics] = useState([]); // laporan peringatan/kesalahan impor Word
  const [importRawPreview, setImportRawPreview] = useState(''); // teks mentah hasil ekstrak Word untuk debugging
  const [showRawImportDebug, setShowRawImportDebug] = useState(false);
  const [studentPreview, setStudentPreview] = useState({ isOpen: false, questions: [], index: 0, subtitle: '' });
  const [questionSearch, setQuestionSearch] = useState('');
  const [questionTypeFilter, setQuestionTypeFilter] = useState('ALL');
  const [expandedStimulus, setExpandedStimulus] = useState({});
  const [isQuickEditMode, setIsQuickEditMode] = useState(false);
  const [bulkPoints, setBulkPoints] = useState(10);
  const [scheduleClock, setScheduleClock] = useState(() => new Date());

  useEffect(() => {
    setExamFilterTab(channelToCategory(queryChannel || 'BELAJAR'));
  }, [queryChannel]);

  const handleSelectExamFilterTab = (nextCat) => {
    setExamFilterTab(nextCat);
    if (nextCat === 'ALL') {
      router.replace('/guru/ujian', { scroll: false });
      return;
    }
    const ch = categoryToChannel(nextCat);
    router.replace(`/guru/ujian?channel=${ch}`, { scroll: false });
  };

  useEffect(() => {
    loadInitialData();
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setScheduleClock(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const loadInitialData = async () => {
    setLoading(true);
    try {
      const currentUser = tokenStorage.getUser();
      setUser(currentUser);
      const [exData, teacherScope] = await Promise.all([
        elearningApi.getExams(),
        elearningApi.getTeacherScope(currentUser),
      ]);
      setExams(exData || []);

      const validSubjects = teacherScope?.subjects || [];
      const validClasses = teacherScope?.classes || [];
      setSubjects(validSubjects);
      setClasses(validClasses);
      setAssignments(teacherScope?.assignments || []);

      if (validSubjects.length > 0) {
        setSubject(validSubjects[0].name);
        setSubjectCode(validSubjects[0].code);
      }
      if (validClasses.length > 0) {
        setClassName(validClasses[0].name);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const getClassesForSubject = (subjName) => {
    if (!subjName || !assignments || assignments.length === 0) return classes;
    const target = subjName.toLowerCase().trim();
    const matched = assignments.filter((a) => {
      const cName = String(a.course_name || '').toLowerCase().trim();
      const cCode = String(a.course_code || '').toLowerCase().trim();
      return cName === target || cCode === target || cName.includes(target);
    });
    if (matched.length === 0) return classes;
    const classCodes = new Set(matched.map((m) => normalizeClassCode(m.class_code || '')));
    const filtered = classes.filter((c) => {
      const clean = normalizeClassCode(c.name || '');
      return clean && classCodes.has(clean);
    });
    return filtered.length > 0 ? filtered : classes;
  };

  // Helper mendapatkan seluruh rombel paralel tingkat dari Master SSO (cth: Tingkat 7 -> 7A, 7B, dst.)
  const getParallelClassesForLevel = (lvl) => {
    if (!lvl) return [];
    const level = String(lvl).trim();
    return classes.filter((cls) => {
      const clean = String(cls.name || '').trim().replace(/^kelas\s*/i, '').toUpperCase();
      if (level === '7') {
        // Jangan mencocokkan 'VIII' saat prefix 'VII'
        return clean.startsWith('7') || (clean.startsWith('VII') && !clean.startsWith('VIII'));
      }
      if (level === '8') {
        return clean.startsWith('8') || clean.startsWith('VIII');
      }
      if (level === '9') {
        return clean.startsWith('9') || clean.startsWith('IX');
      }
      return clean.startsWith(level);
    });
  };

  const loadExams = async () => {
    try {
      const data = await elearningApi.getExams();
      setExams(data || []);
    } catch (e) {
      console.error(e);
    }
  };

  const userRoleStr = String(user?.roleName || user?.role || user?.role_name || '').toUpperCase();
  const canManageSchoolExams = Boolean(
    userRoleStr.includes('PROKTOR') ||
    userRoleStr.includes('ADMIN') ||
    userRoleStr.includes('KURIKULUM') ||
    userRoleStr.includes('KEPALA') ||
    userRoleStr.includes('KOORDINATOR')
  );

  const handleOpenCreateModal = () => {
    const defaultSubj = subjects[0] || { name: '', code: '' };
    setEditingExamId(null);
    setTitle('');
    const activeCatFromTab = queryChannel
      ? channelToCategory(queryChannel)
      : (examFilterTab && examFilterTab !== 'ALL' ? examFilterTab : 'REGULAR');
    const chosenCat = canManageSchoolExams
      ? activeCatFromTab
      : 'REGULAR';
    const chosenMeta = getChannelMeta(categoryToChannel(chosenCat));
    setExamCategory(chosenCat);
    setTargetGradeLevel('7');
    setSupervisorPin(generateRandomPin(6));
    setSubject(defaultSubj.name || '');
    setSubjectCode(defaultSubj.code || '');

    const relevantClasses = defaultSubj.name ? getClassesForSubject(defaultSubj.name) : classes;
    const defaultClass = relevantClasses[0]?.name || classes[0]?.name || '';
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const startStr = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
    const endObj = new Date(now.getTime() + 90 * 60 * 1000);
    const endStr = `${pad(endObj.getHours())}:${pad(endObj.getMinutes())}`;

    setToken(
      `${chosenMeta.tokenPrefix || 'UH'}${Math.random().toString(36).substring(2, 6).toUpperCase()}`
    );
    setExamDate(now.toISOString().split('T')[0]);
    setStartTime(startStr);
    setEndTime(endStr);
    setDurationMinutes(90);
    setMaxViolations(1);
    setShowScoreToStudent(true);
    setShowAnswersToStudent(false);
    setShuffleQuestions(true);
    setShuffleOptions(true);
    setDescription('');
    setIsCreateModalOpen(true);
  };

  const handleOpenEditModal = (ex) => {
    setEditingExamId(ex.id);
    setTitle(ex.title || '');
    const validCats = ['SEMESTER_UAS', 'SEMESTER_UTS', 'TKA', 'REGULAR'];
    const isParallel = ex.isCoordinatorExam || Boolean(ex.targetGradeLevel);
    const resolvedCat = validCats.includes(ex.examCategory)
      ? ex.examCategory
      : isParallel
        ? 'SEMESTER_UAS'
        : 'REGULAR';
    setExamCategory(resolvedCat);
    setTargetGradeLevel(ex.targetGradeLevel || '7');
    setSupervisorPin(ex.supervisorPin || generateRandomPin(6));
    setSubject(ex.subject || subjects[0]?.name || '');
    setSubjectCode(ex.subjectCode || subjects[0]?.code || '');
    setClassName(ex.className || classes[0]?.name || '');
    setToken(ex.token || '');
    setDurationMinutes(ex.durationMinutes || 60);
    setMaxViolations(ex.maxViolations || 1);
    setShowScoreToStudent(ex.showScoreToStudent !== false);
    setShowAnswersToStudent(Boolean(ex.showAnswersToStudent));
    setShuffleQuestions(Boolean(ex.shuffleQuestions));
    setShuffleOptions(Boolean(ex.shuffleOptions));
    if (ex.startDateTime) {
      const [d, t] = ex.startDateTime.split('T');
      setExamDate(d || new Date().toISOString().split('T')[0]);
      setStartTime(t ? t.slice(0, 5) : '08:00');
    } else {
      setExamDate(ex.scheduledDate || new Date().toISOString().split('T')[0]);
      setStartTime(ex.startTime || '08:00');
    }
    if (ex.endDateTime) {
      const [, t] = ex.endDateTime.split('T');
      setEndTime(t ? t.slice(0, 5) : '09:30');
    } else {
      setEndTime(ex.endTime || '09:30');
    }
    setDescription(ex.description || '');
    setIsEditModalOpen(true);
  };

  const handleSaveExam = async (e) => {
    e.preventDefault();
    if (!title.trim() || !token.trim()) {
      alert('Judul dan Token ujian wajib diisi!');
      return;
    }

    const startDateTime = `${examDate}T${startTime}:00`;
    const endDateTime = `${examDate}T${endTime}:00`;
    if (new Date(endDateTime).getTime() <= new Date(startDateTime).getTime()) {
      alert('Jam berakhir ujian harus lebih besar dari jam mulai!');
      return;
    }

    setIsSubmitting(true);
    try {
      const teacherName = user?.fullName || user?.full_name || user?.nama || user?.name || 'Bapak/Ibu Guru';
      const teacherId = String(user?.id || user?.nip || user?.username || '');

      const isUas = ['SEMESTER_UAS', 'SEMESTER_UTS', 'TKA'].includes(examCategory);
      const parallelClasses = isUas ? getParallelClassesForLevel(targetGradeLevel).map((c) => c.name) : [];
      const effectiveClassName = isUas
        ? `Tingkat ${targetGradeLevel} (${parallelClasses.length > 0 ? parallelClasses.join(', ') : 'Semua Rombel'})`
        : className;

      const activeChannel = categoryToChannel(examCategory);
      const payload = {
        title: title.trim(),
        subject,
        course_name: subject,
        subjectCode,
        course_id: subjectCode,
        className: effectiveClassName,
        class_code: effectiveClassName,
        examCategory,
        exam_category: examCategory,
        examChannel: activeChannel,
        exam_channel: activeChannel,
        requiresProctor: activeChannel === 'UAS' || activeChannel === 'TKA',
        requires_proctor: activeChannel === 'UAS' || activeChannel === 'TKA',
        targetGradeLevel: isUas ? targetGradeLevel : '',
        target_grade_level: isUas ? targetGradeLevel : '',
        targetClasses: isUas ? parallelClasses : [className],
        target_classes: isUas ? parallelClasses : [className],
        isCoordinatorExam: isUas,
        is_coordinator_exam: isUas,
        supervisorPin: isUas ? supervisorPin.trim().toUpperCase() : '',
        supervisor_pin: isUas ? supervisorPin.trim().toUpperCase() : '',
        teacherName,
        teacher_name: teacherName,
        teacherId,
        teacher_id: teacherId,
        token: token.trim().toUpperCase(),
        durationMinutes: Number(durationMinutes) || 60,
        maxViolations: Number(maxViolations) || 3,
        showScoreToStudent,
        show_score_to_student: showScoreToStudent,
        showAnswersToStudent: showScoreToStudent ? showAnswersToStudent : false,
        show_answers_to_student: showScoreToStudent ? showAnswersToStudent : false,
        shuffleQuestions,
        shuffle_questions: shuffleQuestions,
        shuffleOptions,
        shuffle_options: shuffleOptions,
        scheduledDate: examDate,
        startTime,
        endTime,
        startDateTime,
        endDateTime,
        description: description.trim(),
      };

      if (editingExamId) {
        await elearningApi.updateExam(editingExamId, payload);
        setIsEditModalOpen(false);
        await loadExams();
      } else {
        const createdExam = await elearningApi.createExam({
          ...payload,
          totalQuestions: 0,
          status: 'UPCOMING',
          isActive: true,
        });
        setIsCreateModalOpen(false);
        await loadExams();
        // Langsung arahkan guru ke halaman penuh pembuatan butir soal tanpa popup
        const targetExam = createdExam && (createdExam.id || createdExam._id)
          ? createdExam
          : { ...payload, id: createdExam?.id || `exam-${Date.now()}` };
        await handleOpenQuestionEditor(targetExam);
        return;
      }
    } catch (err) {
      alert('Gagal menyimpan jadwal ujian: ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const getExamStatus = (ex) => {
    if (ex.status === 'COMPLETED' || ex.status === 'CLOSED') return 'COMPLETED';

    const dateStr = ex.scheduledDate || (ex.startDateTime ? ex.startDateTime.split('T')[0] : '');
    const startTimeStr = ex.startTime || (ex.startDateTime ? ex.startDateTime.split('T')[1]?.slice(0, 5) : '');
    const endTimeStr = ex.endTime || (ex.endDateTime ? ex.endDateTime.split('T')[1]?.slice(0, 5) : '');

    // Evaluasi presisi berbasis waktu lokal perangkat (WIB) tanpa tergeser zona waktu server
    if (dateStr && startTimeStr && endTimeStr) {
      const now = scheduleClock || new Date();
      const [year, month, day] = dateStr.split('-').map(Number);
      const [startH, startM] = startTimeStr.split(':').map(Number);
      const [endH, endM] = endTimeStr.split(':').map(Number);

      if (year && month && day) {
        const start = new Date(year, month - 1, day, startH || 0, startM || 0, 0);
        const end = new Date(year, month - 1, day, endH || 0, endM || 0, 0);

        if (now > end) return 'COMPLETED';
        if (now >= start && now <= end) return 'ACTIVE';
        if (ex.status === 'ACTIVE') return 'ACTIVE';
        if (now < start) return 'UPCOMING';
      }
    }

    if (ex.startDateTime && ex.endDateTime) {
      const now = scheduleClock || new Date();
      const start = new Date(ex.startDateTime);
      const end = new Date(ex.endDateTime);
      if (now > end) return 'COMPLETED';
      if (now >= start && now <= end) return 'ACTIVE';
      if (ex.status === 'ACTIVE') return 'ACTIVE';
      if (now < start) return 'UPCOMING';
    }

    if (ex.status === 'ACTIVE') return 'ACTIVE';
    return ex.status || 'UPCOMING';
  };

  const handleStartExamNow = async (exam) => {
    if (activatingExamId) return;
    setActivatingExamId(exam.id);
    try {
      const now = new Date();
      const pad = (n) => String(n).padStart(2, '0');
      const startStr = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
      const endObj = new Date(now.getTime() + (Number(exam.durationMinutes) || 90) * 60 * 1000);
      const endStr = `${pad(endObj.getHours())}:${pad(endObj.getMinutes())}`;
      const todayDate = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
      const startDT = `${todayDate}T${startStr}:00`;
      const endDT = `${todayDate}T${endStr}:00`;

      // 1. Optimistic update local state immediately so UI changes to ACTIVE instantly
      setExams((prev) =>
        prev.map((item) =>
          item.id === exam.id
            ? {
                ...item,
                status: 'ACTIVE',
                scheduledDate: todayDate,
                startTime: startStr,
                endTime: endStr,
                startDateTime: startDT,
                endDateTime: endDT,
              }
            : item
        )
      );

      // 2. Persist update to backend
      await elearningApi.updateExam(exam.id, {
        ...exam,
        status: 'ACTIVE',
        scheduledDate: todayDate,
        startTime: startStr,
        endTime: endStr,
        startDateTime: startDT,
        endDateTime: endDT,
        subject: exam.subject || exam.course_name,
        className: exam.className || exam.class_code,
        teacherName: exam.teacherName || exam.teacher_name,
      });

      await loadExams();
    } catch (err) {
      console.error(err);
      alert('Gagal mengaktifkan ujian: ' + err.message);
      await loadExams();
    } finally {
      setActivatingExamId(null);
    }
  };

  const handleEndExamNow = (exam) => {
    setConfirmModal({
      isOpen: true,
      title: 'Tutup & Selesaikan Sesi Ujian?',
      message: `Tutup sesi ujian "${exam.title}" sekarang? Siswa tidak akan dapat mengakses atau mengirimkan jawaban lagi.`,
      confirmText: 'Ya, Tutup Ujian',
      cancelText: 'Batal',
      isDanger: true,
      onConfirm: async () => {
        try {
          await elearningApi.updateExam(exam.id, {
            ...exam,
            status: 'COMPLETED',
            subject: exam.subject || exam.course_name,
            className: exam.className || exam.class_code,
            teacherName: exam.teacherName || exam.teacher_name,
          });
          await loadExams();
        } catch (err) {
          console.error(err);
        }
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
      },
    });
  };

  const handleDeleteExam = (examId, examTitle) => {
    const targetExam = exams.find((item) => item.id === examId);
    setConfirmModal({
      isOpen: true,
      title: 'Hapus Jadwal Ujian?',
      message: `Hapus jadwal ujian "${examTitle}" beserta seluruh butir soalnya? Nilai siswa (TKA/UAS/UTS) akan otomatis diarsipkan terlebih dahulu ke e-Rapor sebelum sesi dihapus.`,
      confirmText: 'Ya, Hapus Ujian',
      cancelText: 'Batal',
      isDanger: true,
      onConfirm: async () => {
        try {
          // Arsipkan nilai peserta TKA / UAS / UTS ke database e-Rapor sebelum sesi CBT dihapus
          if (targetExam) {
            const cat = resolveExamCat(targetExam);
            const assessmentType =
              cat === 'TKA' ? 'TKA' : cat === 'SEMESTER_UAS' ? 'UAS' : cat === 'SEMESTER_UTS' ? 'PTS' : '';
            if (assessmentType) {
              try {
                const sessions = await elearningApi.getExamSessions(examId);
                if (Array.isArray(sessions) && sessions.length > 0) {
                  const raporBase =
                    process.env.NEXT_PUBLIC_RAPOR_API_URL ||
                    (typeof window !== 'undefined' && window.location.hostname.endsWith('spenspra.com')
                      ? 'https://erapor.spenspra.com/api'
                      : 'http://localhost:8082/api');
                  const token = tokenStorage.getToken();
                  const periodYear = `${new Date().getFullYear()}/${new Date().getFullYear() + 1}`;
                  const periodSem = new Date().getMonth() >= 6 ? 'Ganjil' : 'Genap';
                  const bulkPayload = sessions
                    .filter((s) => s && s.score !== undefined && s.score !== null && !Number.isNaN(Number(s.score)))
                    .map((s) => ({
                      student_id: s.studentId || s.student_id || '',
                      student_name: s.studentName || s.student_name || 'Siswa',
                      nisn: s.nisn || s.student_nisn || s.studentNISN || '',
                      class_name: s.className || s.class_name || targetExam.className || '',
                      subject_code: targetExam.subjectCode || targetExam.course_id || targetExam.subject || '',
                      subject_name: targetExam.subject || targetExam.course_name || '',
                      assessment_type: assessmentType,
                      academic_year: periodYear,
                      semester: periodSem,
                      score: Number(s.score),
                      description:
                        assessmentType === 'TKA'
                          ? 'Hasil Tes Kemampuan Akademik (TKA)'
                          : `Nilai ${assessmentType} (Arsip CBT)`,
                    }))
                    .filter((item) => item.student_id && item.class_name && item.subject_code);
                  if (bulkPayload.length > 0) {
                    await fetch(`${raporBase}/grades/bulk`, {
                      method: 'POST',
                      headers: {
                        'Content-Type': 'application/json',
                        ...(token ? { Authorization: `Bearer ${token}` } : {}),
                        ...(user?.id ? { 'X-User-Id': user.id } : {}),
                      },
                      body: JSON.stringify(bulkPayload),
                    });
                  }
                }
              } catch (archiveErr) {
                console.warn('Arsip otomatis nilai sebelum hapus ujian gagal:', archiveErr);
              }
            }
          }

          await elearningApi.deleteExam(examId);
          await loadExams();
        } catch (err) {
          console.error(err);
        }
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
      },
    });
  };

  const handleCloseQuestionEditor = () => {
    setActiveQuestionEditorExam(null);
    setEditingQuestionId(null);
    resetQuestionForm();
    loadExams();
  };

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && activeQuestionEditorExam) {
        handleCloseQuestionEditor();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeQuestionEditorExam]);

  const resetQuestionForm = (keepPoints = false, customPoints = null) => {
    setEditingQuestionId(null);
    setNewQuestionType('MCQ');
    setIsStimulusOpen(false);
    setStimulusText('');
    setIsImageOpen(false);
    setImageUrl('');
    setNewQuestionText('');
    setOptA('');
    setOptB('');
    setOptC('');
    setOptD('');
    setOptE('');
    setOptAImage('');
    setOptBImage('');
    setOptCImage('');
    setOptDImage('');
    setOptEImage('');
    setCorrectOption('A');
    setCorrectOptions(['A']);
    setTrueFalseAnswer(true);
    setMatchingPairs([
      { id: 1, left: '', right: '', rights: [] },
      { id: 2, left: '', right: '', rights: [] },
      { id: 3, left: '', right: '', rights: [] },
    ]);
    setMatchingRightOptions(['', '', '', '']);
    setMatchingMultiSelect(true);
    if (customPoints !== null && Number(customPoints) > 0) {
      setMcqPoints(Number(customPoints));
      setEssayPoints(Number(customPoints));
    } else if (!keepPoints) {
      setMcqPoints(10);
      setEssayPoints(10);
    }
    setEssayRubric('');
    setSaveSuccessMsg('');
  };

  const handleOpenQuestionEditor = async (exam) => {
    setActiveQuestionEditorExam(exam);
    const qs = await elearningApi.getExamQuestions(exam.id);
    const list = qs || [];
    setExamQuestions(list);
    const lastPts = list.length > 0 ? Number(list[0]?.points) || 10 : 10;
    resetQuestionForm(false, lastPts);
  };

  const updateQuestionInline = (questionId, patch) => {
    setExamQuestions((current) =>
      current.map((question) => (question.id === questionId ? { ...question, ...patch } : question))
    );
  };

  const updateQuestionOptionInline = (questionId, key, text) => {
    setExamQuestions((current) =>
      current.map((question) => {
        if (question.id !== questionId) return question;
        const existingOptions = question.options || [];
        const hasOption = existingOptions.some((option) => option.key === key);
        const options = hasOption
          ? existingOptions.map((option) => (option.key === key ? { ...option, text } : option))
          : [...existingOptions, { key, text }];
        return { ...question, options };
      })
    );
  };

  const updateQuestionOptionImageInline = (questionId, key, imageUrl) => {
    setExamQuestions((current) =>
      current.map((question) => {
        if (question.id !== questionId) return question;
        const existingOptions = question.options || [];
        const hasOption = existingOptions.some((option) => option.key === key);
        const options = hasOption
          ? existingOptions.map((option) => (option.key === key ? { ...option, imageUrl } : option))
          : [...existingOptions, { key, text: '', imageUrl }];
        return { ...question, options };
      })
    );
  };

  const handleSaveAllQuestions = async () => {
    if (!activeQuestionEditorExam || examQuestions.length === 0) return;
    setIsSavingQuestion(true);
    try {
      await elearningApi.saveExamQuestions(activeQuestionEditorExam.id, examQuestions);
      setSaveSuccessMsg(`Seluruh ${examQuestions.length} butir soal berhasil disimpan ke server!`);
      setTimeout(() => setSaveSuccessMsg(''), 4000);
    } catch (e) {
      alert('Gagal menyimpan seluruh soal: ' + e.message);
    } finally {
      setIsSavingQuestion(false);
    }
  };

  const handleEditQuestion = (q) => {
    setEditingQuestionId(q.id);
    const type = q.type || 'MCQ';
    setNewQuestionType(type);
    setNewQuestionText(q.questionText || '');
    setStimulusText(q.stimulusText || '');
    setIsStimulusOpen(Boolean(q.stimulusText));
    setImageUrl(q.imageUrl || '');
    setIsImageOpen(Boolean(q.imageUrl));
    setMcqPoints(q.points || 10);
    setEssayPoints(q.points || 10);

    if (type === 'MCQ' || type === 'COMPLEX_MCQ') {
      const optMap = (q.options || []).reduce((acc, curr) => ({ ...acc, [curr.key]: curr }), {});
      setOptA(optMap.A?.text || '');
      setOptB(optMap.B?.text || '');
      setOptC(optMap.C?.text || '');
      setOptD(optMap.D?.text || '');
      setOptE(optMap.E?.text || '');
      setOptAImage(optMap.A?.imageUrl || '');
      setOptBImage(optMap.B?.imageUrl || '');
      setOptCImage(optMap.C?.imageUrl || '');
      setOptDImage(optMap.D?.imageUrl || '');
      setOptEImage(optMap.E?.imageUrl || '');
      setCorrectOption(q.correctOption || 'A');
      let initCorrectOpts = [];
      if (Array.isArray(q.correctOptions) && q.correctOptions.length > 0) {
        initCorrectOpts = q.correctOptions;
      } else if (typeof q.correctOption === 'string' && q.correctOption && q.correctOption !== '-') {
        initCorrectOpts = q.correctOption.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
      } else if (typeof q.correct_answer === 'string' && q.correct_answer && q.correct_answer !== '-') {
        initCorrectOpts = q.correct_answer.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
      }
      if (initCorrectOpts.length === 0) initCorrectOpts = ['A'];
      setCorrectOptions(initCorrectOpts);
    } else if (type === 'TRUE_FALSE') {
      setTrueFalseAnswer(q.trueFalseAnswer !== undefined ? q.trueFalseAnswer : (q.correctOption === 'TRUE' || q.correctOption === 'BENAR'));
    } else if (type === 'MATCHING') {
      if (Array.isArray(q.matchingPairs) && q.matchingPairs.length > 0) {
        const normalizedPairs = q.matchingPairs.map((p, idx) => {
          const rList = Array.isArray(p.rights) && p.rights.length > 0
            ? p.rights
            : (p.right ? [p.right] : []);
          return {
            id: p.id || idx + 1,
            left: p.left || '',
            right: p.right || rList[0] || '',
            rights: rList,
          };
        });
        setMatchingPairs(normalizedPairs);
        const derivedPool = Array.from(new Set([
          ...(Array.isArray(q.matchingRightOptions) ? q.matchingRightOptions : []),
          ...normalizedPairs.flatMap((p) => (p.rights?.length ? p.rights : [p.right])),
        ].map((s) => String(s || '').trim()).filter(Boolean)));
        setMatchingRightOptions(
          derivedPool.length >= 2
            ? derivedPool
            : derivedPool.length === 1
            ? [derivedPool[0], '']
            : ['', '', '', '']
        );
        const hasMulti = Boolean(q.matchingMultiSelect) || normalizedPairs.some((p) => (p.rights?.length || 0) > 1) || (Array.isArray(q.matchingRightOptions) && q.matchingRightOptions.length > normalizedPairs.length);
        setMatchingMultiSelect(hasMulti);
      } else {
        setMatchingPairs([
          { id: 1, left: '', right: '', rights: [] },
          { id: 2, left: '', right: '', rights: [] },
          { id: 3, left: '', right: '', rights: [] },
        ]);
        setMatchingRightOptions(['', '', '', '']);
        setMatchingMultiSelect(true);
      }
    } else {
      setEssayRubric(q.essayRubric || '');
    }
  };

  const handleImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const rawUri = String(reader.result || '');
      const compressed = await compressImageBase64(rawUri, 960, 0.78);
      setImageUrl(compressed);
      setIsImageOpen(true);
    };
    reader.readAsDataURL(file);
  };

  const handleOptionImageUpload = (setter) => (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const rawUri = String(reader.result || '');
      const compressed = await compressImageBase64(rawUri, 500, 0.75);
      setter(compressed);
    };
    reader.readAsDataURL(file);
  };

  const handleAddQuestion = async (e) => {
    e.preventDefault();
    if (!newQuestionText.trim()) {
      alert('Teks pertanyaan / pernyataan soal tidak boleh kosong!');
      return;
    }

    const optionValues = [
      [optA, optAImage], [optB, optBImage], [optC, optCImage], [optD, optDImage],
    ];
    if (newQuestionType === 'MCQ') {
      if (optionValues.some(([text, image]) => !text.trim() && !image.trim())) {
        alert('Untuk soal pilihan ganda tunggal, mohon lengkapi semua Opsi A, B, C, dan D!');
        return;
      }
    }

    if (newQuestionType === 'COMPLEX_MCQ') {
      if (optionValues.some(([text, image]) => !text.trim() && !image.trim())) {
        alert('Untuk soal pilihan ganda kompleks, mohon lengkapi opsi A, B, C, dan D!');
        return;
      }
      if (!correctOptions || correctOptions.length === 0) {
        alert('Untuk pilihan ganda kompleks, centang minimal 1 atau lebih jawaban kunci benar!');
        return;
      }
    }

    if (newQuestionType === 'MATCHING') {
      const validPairs = matchingPairs.filter((p) => {
        const hasLeft = Boolean(p.left && p.left.trim());
        const rList = matchingMultiSelect
          ? (Array.isArray(p.rights) ? p.rights.filter((r) => String(r || '').trim()) : [])
          : (p.right && p.right.trim() ? [p.right.trim()] : []);
        return hasLeft && rList.length > 0;
      });
      if (validPairs.length < 1) {
        alert('Untuk soal menjodohkan, isi minimal 1 premis Kolom A dan pilih minimal 1 kunci jawaban benar dari Kolom B!');
        return;
      }
      if (!matchingMultiSelect && validPairs.length < 2) {
        alert('Untuk soal menjodohkan 1-ke-1, mohon isi minimal 2 pasang premis dan jawaban!');
        return;
      }
    }

    setIsSavingQuestion(true);
    try {
      const optionsList = [];
      if (newQuestionType === 'MCQ' || newQuestionType === 'COMPLEX_MCQ') {
        [
          ['A', optA, optAImage], ['B', optB, optBImage], ['C', optC, optCImage],
          ['D', optD, optDImage], ['E', optE, optEImage],
        ].forEach(([key, text, optionImage]) => {
          if (text.trim() || optionImage.trim()) {
            optionsList.push({ key, text: text.trim(), imageUrl: optionImage.trim() || undefined });
          }
        });
      }

      const cleanRightPool = Array.from(
        new Set(matchingRightOptions.map((s) => String(s || '').trim()).filter(Boolean))
      );

      const validPairs = matchingPairs
        .map((p, idx) => {
          const left = String(p.left || '').trim();
          const rights = matchingMultiSelect
            ? Array.from(new Set((Array.isArray(p.rights) ? p.rights : []).map((r) => String(r || '').trim()).filter(Boolean)))
            : (String(p.right || '').trim() ? [String(p.right || '').trim()] : []);
          return {
            id: p.id || idx + 1,
            left,
            right: rights[0] || '',
            ...(matchingMultiSelect ? { rights } : {}),
          };
        })
        .filter((p) => p.left && p.right);

      const finalRightOptions = Array.from(
        new Set([
          ...cleanRightPool,
          ...validPairs.flatMap((p) => (Array.isArray(p.rights) && p.rights.length > 0 ? p.rights : [p.right])),
        ].filter(Boolean))
      );

      const targetPoints = Number(newQuestionType === 'ESSAY' ? essayPoints : mcqPoints) || 10;

      const resolvedCorrectOpt = newQuestionType === 'MCQ'
        ? correctOption
        : (newQuestionType === 'COMPLEX_MCQ'
            ? (correctOptions && correctOptions.length > 0 ? correctOptions.join(',') : 'A')
            : (newQuestionType === 'TRUE_FALSE' ? (trueFalseAnswer ? 'TRUE' : 'FALSE') : ''));

      const newQ = {
        id: editingQuestionId || `q-${Date.now()}`,
        questionNumber: editingQuestionId
          ? (examQuestions.find((q) => q.id === editingQuestionId)?.questionNumber || examQuestions.length + 1)
          : examQuestions.length + 1,
        type: newQuestionType,
        questionText: newQuestionText.trim(),
        stimulusText: stimulusText.trim() || undefined,
        imageUrl: imageUrl.trim() || undefined,
        options: optionsList,
        correctOption: resolvedCorrectOpt,
        correct_answer: resolvedCorrectOpt,
        correctOptions: newQuestionType === 'COMPLEX_MCQ' ? correctOptions : undefined,
        trueFalseAnswer: newQuestionType === 'TRUE_FALSE' ? trueFalseAnswer : undefined,
        matchingPairs: newQuestionType === 'MATCHING' ? validPairs : undefined,
        matchingRightOptions: newQuestionType === 'MATCHING' ? finalRightOptions : undefined,
        matchingMultiSelect: newQuestionType === 'MATCHING' ? matchingMultiSelect : undefined,
        points: targetPoints,
        score_weight: targetPoints,
        essayRubric: newQuestionType === 'ESSAY' ? essayRubric.trim() || undefined : undefined,
      };

      let updated;
      if (editingQuestionId) {
        updated = examQuestions.map((q) => (q.id === editingQuestionId ? { ...q, ...newQ } : q));
      } else {
        updated = [...examQuestions, newQ];
      }

      if (activeQuestionEditorExam?.id) {
        const savedList = await elearningApi.saveExamQuestions(activeQuestionEditorExam.id, updated);
        setExamQuestions(Array.isArray(savedList) ? savedList : updated);
      } else {
        setExamQuestions(updated);
      }

      if (editingQuestionId) {
        setSaveSuccessMsg(`Soal #${newQ.questionNumber} berhasil diperbarui dan tersimpan di server!`);
      } else {
        const labels = {
          MCQ: 'Pilihan Ganda',
          COMPLEX_MCQ: 'PG Kompleks',
          TRUE_FALSE: 'Benar/Salah',
          MATCHING: 'Menjodohkan',
          ESSAY: 'Esai',
        };
        setSaveSuccessMsg(
          `Soal #${newQ.questionNumber} (${labels[newQuestionType] || 'Soal'}) tersimpan di server!`
        );
      }

      setTimeout(() => setSaveSuccessMsg(''), 4000);
      resetQuestionForm(true, targetPoints);
    } catch (err) {
      alert('Gagal menyimpan soal: ' + err.message);
    } finally {
      setIsSavingQuestion(false);
    }
  };

  const handleDeleteQuestion = (qId) => {
    setConfirmModal({
      isOpen: true,
      title: 'Hapus Butir Soal?',
      message: 'Hapus butir soal ini dari bank soal ujian?',
      confirmText: 'Hapus Soal',
      cancelText: 'Batal',
      isDanger: true,
      onConfirm: async () => {
        const filtered = examQuestions
          .filter((q) => q.id !== qId)
          .map((q, idx) => ({ ...q, questionNumber: idx + 1 }));

        setExamQuestions(filtered);
        if (activeQuestionEditorExam?.id) {
          await elearningApi.saveExamQuestions(activeQuestionEditorExam.id, filtered);
        }
        if (editingQuestionId === qId) {
          resetQuestionForm();
        }
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
      },
    });
  };

  const handleMoveQuestion = async (fromIndex, direction) => {
    const toIndex = fromIndex + direction;
    if (toIndex < 0 || toIndex >= examQuestions.length) return;
    const reordered = [...examQuestions];
    const [moved] = reordered.splice(fromIndex, 1);
    reordered.splice(toIndex, 0, moved);
    const normalized = reordered.map((q, idx) => ({ ...q, questionNumber: idx + 1 }));
    setExamQuestions(normalized);
    if (activeQuestionEditorExam?.id) {
      setIsSavingQuestion(true);
      try {
        await elearningApi.saveExamQuestions(activeQuestionEditorExam.id, normalized);
        setSaveSuccessMsg(`Urutan soal berhasil dipindahkan ke nomor ${toIndex + 1}.`);
        setTimeout(() => setSaveSuccessMsg(''), 2500);
      } catch (err) {
        alert('Gagal menyimpan perubahan urutan soal: ' + err.message);
      } finally {
        setIsSavingQuestion(false);
      }
    }
  };

  const handleApplyPointsToAll = async () => {
    const points = Number(bulkPoints);
    if (!Number.isFinite(points) || points < 1) {
      alert('Poin harus berupa angka minimal 1.');
      return;
    }
    const updated = examQuestions.map((question) => ({
      ...question,
      points,
      score_weight: points,
    }));
    setExamQuestions(updated);
    if (activeQuestionEditorExam?.id) {
      setIsSavingQuestion(true);
      try {
        await elearningApi.saveExamQuestions(activeQuestionEditorExam.id, updated);
        setSaveSuccessMsg(`Poin ${points} berhasil diterapkan dan disimpan ke server untuk seluruh ${updated.length} soal.`);
        setTimeout(() => setSaveSuccessMsg(''), 4000);
      } catch (err) {
        alert(`Poin diubah di layar, namun gagal menyimpan ke server: ${err.message}`);
      } finally {
        setIsSavingQuestion(false);
      }
    } else {
      setSaveSuccessMsg(`Poin ${points} diterapkan ke ${updated.length} soal.`);
    }
  };

  const handleDeleteAllQuestions = () => {
    if (examQuestions.length === 0) return;
    setConfirmModal({
      isOpen: true,
      title: 'Hapus Semua Soal?',
      message: `Semua ${examQuestions.length} soal pada ujian ini akan dihapus dan tidak dapat dibatalkan.`,
      confirmText: 'Hapus Semua',
      cancelText: 'Batal',
      isDanger: true,
      onConfirm: async () => {
        setIsSavingQuestion(true);
        try {
          await elearningApi.saveExamQuestions(activeQuestionEditorExam.id, []);
          setExamQuestions([]);
          resetQuestionForm();
          setIsQuickEditMode(false);
          setConfirmModal((prev) => ({ ...prev, isOpen: false }));
          setSaveSuccessMsg('Semua soal berhasil dihapus.');
        } catch (error) {
          alert('Gagal menghapus semua soal: ' + error.message);
        } finally {
          setIsSavingQuestion(false);
        }
      },
    });
  };

  const handleImportQuestions = async () => {
    const rawList = (docxImported && docxImported.length > 0)
      ? docxImported
      : parseQuestionImport(importText);

    if (!rawList || rawList.length === 0) {
      alert('Tidak ada soal yang terbaca. Masukkan teks soal atau pilih berkas Word (.docx) yang valid.');
      return;
    }

    setIsImporting(true);
    try {
      const cleaned = rawList.map(stripImportMeta);
      const updated = [...examQuestions, ...cleaned].map((question, index) => ({
        ...question,
        questionNumber: index + 1,
      }));
      setExamQuestions(updated);
      await elearningApi.saveExamQuestions(activeQuestionEditorExam.id, updated);
      setImportText('');
      setDocxImported(null);
      setDocxFileName('');
      setIsImportOpen(false);
      setSaveSuccessMsg(`${cleaned.length} butir soal berhasil diimpor dan disimpan ke server.`);
      setTimeout(() => setSaveSuccessMsg(''), 4000);
    } catch (error) {
      alert(`Gagal mengimpor soal: ${error.message}`);
    } finally {
      setIsImporting(false);
    }
  };

  const handleImportDocx = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const extension = file.name.toLowerCase().split('.').pop();
    if (!['docx', 'dotx', 'docm', 'dotm'].includes(extension)) {
      alert('Pilih file Word modern (.docx, .docm, .dotx, atau .dotm). Format .doc lama belum didukung.');
      return;
    }

    setDocxFileName(file.name);
    setImportDiagnostics([]);
    setImportRawPreview('');
    setShowRawImportDebug(false);
    setIsImporting(true);
    try {
      const arrayBuffer = await file.arrayBuffer();
      let imported = null;
      let collectedDiagnostics = [];
      let rawExtractedLines = [];

      // 1. Ekstraksi struktur langsung dari OpenXML Docx (Mendukung penomoran otomatis Word, opsi gambar, dan kunci merah)
      try {
        const extracted = await extractDocxStructure(arrayBuffer);
        if (extracted && extracted.lines && extracted.lines.length > 0) {
          rawExtractedLines = extracted.lines;
          const diag = [];
          const parsed = parseQuestionImport(extracted.lines.join('\n'), {
            coloredKeysByNumber: extracted.coloredKeysByNumber,
            coloredKeysInOrder: extracted.coloredKeysInOrder,
            boldKeysByNumber: extracted.boldKeysByNumber,
            diagnostics: diag,
          });
          collectedDiagnostics = diag;
          if (parsed && parsed.length > 0) {
            imported = parsed;
          }
        }
      } catch (xmlErr) {
        console.warn('Ekstraksi XML docx langsung gagal, beralih ke fallback mammoth:', xmlErr);
        collectedDiagnostics.push({
          level: 'warning',
          questionNumber: null,
          reason: `Pembacaan XML Word langsung menemui kendala (${xmlErr?.message || 'format tidak standar'}), beralih ke mode pembacaan alternatif.`,
          snippet: '',
        });
      }

      // 2. Fallback menggunakan Mammoth jika ekstraksi langsung tidak menghasilkan soal
      if (!imported || imported.length === 0) {
        let coloredKeysByNumber = {};
        let coloredKeysInOrder = [];
        try {
          const zip = await JSZip.loadAsync(arrayBuffer);
          const docXmlFile = zip.file('word/document.xml');
          if (docXmlFile) {
            const docXml = await docXmlFile.async('string');
            const res = extractColoredKeysFromDocxXml(docXml);
            coloredKeysByNumber = res.keysByNumber;
            coloredKeysInOrder = res.keysInOrder;
          }
        } catch (zipErr) {
          console.warn('Gagal membaca warna XML docx:', zipErr);
        }

        const result = await mammoth.convertToHtml(
          { arrayBuffer },
          {
            convertImage: mammoth.images.imgElement((image) =>
              image.read('base64').then(async (base64) => ({
                src: await compressImageBase64(`data:${image.contentType};base64,${base64}`, 960, 0.78),
              }))
            ),
          }
        );
        const body = new DOMParser().parseFromString(result.value, 'text/html').body;
        const lines = [];

        Array.from(body.children).forEach((element) => {
          if (element.tagName === 'TABLE') {
            element.querySelectorAll('tr').forEach((row) => {
              const cells = Array.from(row.querySelectorAll('th, td'));
              if (cells.length > 0) {
                cells.forEach((cell) => {
                  cell.querySelectorAll('img').forEach((image) => {
                    lines.push(`GAMBAR: ${image.getAttribute('src') || ''}`);
                  });
                  const text = String(cell.textContent || '').replace(/\s+/g, ' ').trim();
                  if (text) lines.push(text);
                });
              }
            });
            return;
          }

          if (element.tagName === 'OL' || element.tagName === 'UL') {
            element.querySelectorAll('li').forEach((li) => {
              li.querySelectorAll('img').forEach((image) => {
                lines.push(`GAMBAR: ${image.getAttribute('src') || ''}`);
              });
              const liText = String(li.textContent || '').replace(/\s+/g, ' ').trim();
              if (liText) lines.push(liText);
            });
            return;
          }

          element.querySelectorAll('img').forEach((image) => {
            lines.push(`GAMBAR: ${image.getAttribute('src') || ''}`);
          });
          const text = String(element.textContent || '').replace(/\s+/g, ' ').trim();
          if (text) lines.push(text);
        });

        const fallbackDiag = [];
        const fallbackParsed = parseQuestionImport(lines.join('\n'), {
          coloredKeysByNumber,
          coloredKeysInOrder,
          diagnostics: fallbackDiag,
        });
        if (rawExtractedLines.length === 0) rawExtractedLines = lines;
        if (fallbackParsed && fallbackParsed.length > 0) {
          imported = fallbackParsed;
          collectedDiagnostics = fallbackDiag;
        } else if (fallbackDiag.length > 0 && collectedDiagnostics.length === 0) {
          collectedDiagnostics = fallbackDiag;
        }
      }

      setImportDiagnostics(collectedDiagnostics);
      setImportRawPreview(
        rawExtractedLines
          .map((l) => (l.startsWith('GAMBAR: data:') ? 'GAMBAR: [Gambar Tersemat]' : l))
          .slice(0, 300)
          .join('\n')
      );

      if (!imported || imported.length === 0) {
        if (collectedDiagnostics.length === 0) {
          setImportDiagnostics([
            {
              level: 'error',
              questionNumber: null,
              reason: 'Struktur soal tidak dikenali. Pastikan file memuat nomor soal (cth: 1. Soal) dan opsi A–D.',
              snippet: '',
            },
          ]);
        }
        setDocxImported(null);
      } else {
        setDocxImported(imported);
      }
    } catch (error) {
      setImportDiagnostics([
        {
          level: 'error',
          questionNumber: null,
          reason: `Gagal membaca file Word: ${error.message}`,
          snippet: '',
        },
      ]);
      setDocxImported(null);
    } finally {
      setIsImporting(false);
      event.target.value = '';
    }
  };

  if (activeQuestionEditorExam) {
    const mcqCount = examQuestions.filter((q) => q.type !== 'ESSAY').length;
    const essayCount = examQuestions.filter((q) => q.type === 'ESSAY').length;
    const totalPoints = examQuestions.reduce((sum, q) => sum + (Number(q.points) || 10), 0);

    return (
      <div className="page">
        {/* Top Page Header */}
        <PageHeader
          backAction={
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleCloseQuestionEditor}
              startIcon={<ArrowLeft size={16} weight="duotone" aria-hidden="true" />}
              title="Kembali ke Daftar Ujian (Esc)"
            >
              Daftar Ujian
            </Button>
          }
          badge={activeQuestionEditorExam.subject || activeQuestionEditorExam.course_name || 'Mata Pelajaran'}
          category="ujian"
          metaBadges={[
            {
              label: `Kelas ${activeQuestionEditorExam.className || activeQuestionEditorExam.class_code || 'Semua'}`,
              tone: 'info',
            },
            {
              label: `Token: ${activeQuestionEditorExam.token}`,
              tone: 'warning',
            },
            {
              label: `${activeQuestionEditorExam.durationMinutes || activeQuestionEditorExam.duration_minutes || 60} Menit`,
              tone: 'primary',
            },
          ]}
          title={`Kelola Butir Soal: ${activeQuestionEditorExam.title}`}
          keyword={activeQuestionEditorExam.title}
          subtitle={`${examQuestions.length} Butir Soal (${mcqCount} Objektif, ${essayCount} Esai) • Total ${totalPoints} Poin`}
          actions={
            <>
              {examQuestions.length > 0 && (
                <>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      setStudentPreview({
                        isOpen: true,
                        questions: examQuestions,
                        index: 0,
                        subtitle: `${activeQuestionEditorExam.title} • Total ${examQuestions.length} Butir Soal`,
                      })
                    }
                    startIcon={<Eye size={16} weight="duotone" aria-hidden="true" />}
                    title="Buka simulasi layar ujian siswa"
                  >
                    Preview Siswa
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleSaveAllQuestions}
                    loading={isSavingQuestion}
                    startIcon={<ArrowsClockwise size={16} weight="duotone" aria-hidden="true" />}
                  >
                    Simpan ke Server ({examQuestions.length} Soal)
                  </Button>
                </>
              )}
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setDocxImported(null);
                  setDocxFileName('');
                  setIsImportOpen(true);
                }}
                startIcon={<UploadSimple size={16} weight="duotone" aria-hidden="true" />}
              >
                Impor Soal Word/Teks
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={handleCloseQuestionEditor}
                startIcon={<Check size={16} weight="duotone" aria-hidden="true" />}
              >
                Selesai &amp; Kembali
              </Button>
            </>
          }
        />

        {/* Ringkasan Statistik Butir Soal */}
        <section className="stats-grid" aria-label="Ringkasan butir soal">
          <StatCard
            label="Total Butir Soal"
            value={examQuestions.length}
            hint="Seluruh soal tersimpan"
            tone="primary"
            icon={<ClipboardText size={24} weight="duotone" aria-hidden="true" />}
          />
          <StatCard
            label="Soal Objektif"
            value={mcqCount}
            hint="PG, PGK, B/S & Menjodohkan"
            tone="info"
            icon={<CheckSquare size={24} weight="duotone" aria-hidden="true" />}
          />
          <StatCard
            label="Soal Esai / Uraian"
            value={essayCount}
            hint="Dikoreksi dengan rubrik"
            tone="warning"
            icon={<PencilSimple size={24} weight="duotone" aria-hidden="true" />}
          />
          <StatCard
            label="Total Bobot Poin"
            value={totalPoints}
            hint="Akumulasi skor maksimal"
            tone="success"
            icon={<Medal size={24} weight="duotone" aria-hidden="true" />}
          />
        </section>

        {/* Studio: form dan daftar soal menggunakan lebar penuh agar mudah diedit */}
        <div className="space-y-6">
          {/* LEFT COLUMN: Input Form */}
          <div className="space-y-5">
            <Panel
              icon={
                editingQuestionId ? (
                  <PencilSimple size={20} weight="duotone" aria-hidden="true" />
                ) : (
                  <Plus size={20} weight="duotone" aria-hidden="true" />
                )
              }
              title={editingQuestionId ? 'Edit Butir Soal' : 'Form Input Butir Soal Baru'}
              subtitle={
                editingQuestionId
                  ? 'Ubah konten soal, opsi jawaban, atau bobot nilai di bawah ini.'
                  : 'Tentukan tipe soal (Pilihan Ganda atau Esai), lalu lengkapi pertanyaan di bawah.'
              }
              badges={
                <>
                  <Badge tone={editingQuestionId ? 'warning' : 'primary'}>
                    {editingQuestionId ? 'Mode Edit' : `#${examQuestions.length + 1}`}
                  </Badge>
                  {saveSuccessMsg && (
                    <Badge tone="success">
                      <CheckCircle size={14} weight="duotone" aria-hidden="true" />
                      {saveSuccessMsg}
                    </Badge>
                  )}
                </>
              }
              className="space-y-5"
            >
              <form onSubmit={handleAddQuestion} className="space-y-4">
                {/* 1. Tipe Soal (Segmented Toggle 5 Variasi Soal) */}
                <div className="field">
                  <label className="label">Pilih Variasi Tipe Soal:</label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                    {[
                      { key: 'MCQ', tone: 'primary', badge: 'PG', title: 'Pilihan Ganda', desc: '1 Kunci Benar', Icon: RadioButton },
                      { key: 'COMPLEX_MCQ', tone: 'info', badge: 'PGK', title: 'PG Kompleks', desc: 'Banyak Kunci Benar', Icon: CheckSquare },
                      { key: 'TRUE_FALSE', tone: 'success', badge: 'B/S', title: 'Benar / Salah', desc: 'Pernyataan Logis', Icon: ClipboardText },
                      { key: 'MATCHING', tone: 'primary', badge: 'Jodoh', title: 'Pencocokan', desc: 'Menjodohkan', Icon: LinkSimple },
                      { key: 'ESSAY', tone: 'warning', badge: 'Esai', title: 'Soal Uraian', desc: 'Jawaban Bebas', Icon: PencilSimple },
                    ].map((t) => {
                      const isSel = newQuestionType === t.key;
                      const TypeIcon = t.Icon;
                      return (
                        <Tile
                          key={t.key}
                          tone={t.tone}
                          onClick={() => setNewQuestionType(t.key)}
                          className={`flex flex-col justify-between gap-2 !p-3.5 ${isSel ? 'ring-2 ring-[var(--primary)]' : ''}`}
                        >
                          <div className="flex items-center justify-between w-full">
                            <span className="tile__icon !w-8 !h-8">
                              <TypeIcon size={18} weight="duotone" aria-hidden="true" />
                            </span>
                            <Badge tone={t.tone}>
                              {isSel ? `${t.badge} · Aktif` : t.badge}
                            </Badge>
                          </div>
                          <div>
                            <p className="list-title m-0">{t.title}</p>
                            <p className="list-meta mt-0.5 m-0">{t.desc}</p>
                          </div>
                        </Tile>
                      );
                    })}
                  </div>
                </div>

                {/* 2. Optional Toolbar Buttons (Wacana Stimulus & Gambar) */}
                <div className="pt-1">
                  <div className="toolbar">
                    <span className="label mr-1">Elemen Tambahan:</span>
                    <Button
                      type="button"
                      variant={isStimulusOpen || stimulusText ? 'secondary' : 'ghost'}
                      size="sm"
                      onClick={() => setIsStimulusOpen((prev) => !prev)}
                      startIcon={<FileText size={16} weight="duotone" aria-hidden="true" />}
                    >
                      {isStimulusOpen || stimulusText ? 'Wacana / Teks Kasus (Aktif)' : '+ Tambah Wacana / Teks Kasus'}
                    </Button>

                    <Button
                      type="button"
                      variant={isImageOpen || imageUrl ? 'secondary' : 'ghost'}
                      size="sm"
                      onClick={() => setIsImageOpen((prev) => !prev)}
                      startIcon={<ImageIcon size={16} weight="duotone" aria-hidden="true" />}
                    >
                      {isImageOpen || imageUrl ? 'Gambar Soal (Aktif)' : '+ Tambah Gambar / Diagram'}
                    </Button>
                  </div>
                </div>

                {/* Optional Box 1: Wacana / Teks Kasus / Stimulus */}
                {(isStimulusOpen || stimulusText) && (
                  <Tile tone="warning" className="space-y-2 !p-4">
                    <div className="flex items-center justify-between gap-2">
                      <label className="label flex items-center gap-1.5">
                        <FileText size={16} weight="duotone" aria-hidden="true" />
                        <span>Wacana / Stimulus Kasus / Cuplikan Kode / Bacaan</span>
                      </label>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setStimulusText('');
                          setIsStimulusOpen(false);
                        }}
                        startIcon={<XCircle size={14} weight="duotone" aria-hidden="true" />}
                      >
                        Hapus Wacana
                      </Button>
                    </div>
                    <textarea
                      rows={4}
                      placeholder="Tuliskan teks wacana, studi kasus, atau cuplikan kode di sini...&#10;Contoh: Denda Keterlambatan Buku Perpustakaan&#10;Perpustakaan SMPN 1 Prambon menerapkan aturan denda Rp 500 per hari..."
                      value={stimulusText}
                      onChange={(e) => setStimulusText(e.target.value)}
                      className="textarea"
                    />
                    <p className="hint m-0">
                      Wacana ini akan tampil di bagian atas pertanyaan sebagai bahan acuan siswa.
                    </p>
                  </Tile>
                )}

                {/* Optional Box 2: Gambar / Diagram / Grafik */}
                {(isImageOpen || imageUrl) && (
                  <Tile tone="info" className="space-y-2 !p-4">
                    <div className="flex items-center justify-between gap-2">
                      <label className="label flex items-center gap-1.5">
                        <ImageIcon size={16} weight="duotone" aria-hidden="true" />
                        <span>Gambar / Diagram / Flowchart Pendukung Soal</span>
                      </label>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setImageUrl('');
                          setIsImageOpen(false);
                        }}
                        startIcon={<XCircle size={14} weight="duotone" aria-hidden="true" />}
                      >
                        Hapus Gambar
                      </Button>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleImageUpload}
                        className="input cursor-pointer"
                      />
                      <Input
                        type="text"
                        placeholder="Atau tempel URL gambar langsung (https://...)"
                        value={imageUrl}
                        onChange={(e) => setImageUrl(e.target.value)}
                      />
                    </div>
                    {imageUrl && (
                      <div className="relative mt-2 inline-block">
                        <img
                          src={imageUrl}
                          alt="Preview Gambar Soal"
                          className="max-h-48 object-contain"
                        />
                      </div>
                    )}
                  </Tile>
                )}

                {/* 3. Teks Pertanyaan Utama */}
                <div className="field">
                  <div className="flex items-center justify-between gap-2">
                    <label className="label required">
                      Teks Pertanyaan Soal
                    </label>
                    <span className="hint">
                      {newQuestionType === 'ESSAY' ? 'Mendukung sub-soal poin a, b, c' : 'Pertanyaan utama'}
                    </span>
                  </div>
                  <textarea
                    rows={newQuestionType === 'ESSAY' ? 5 : 3}
                    placeholder={
                      newQuestionType === 'ESSAY'
                        ? 'Tuliskan pertanyaan esai di sini. Jika soal memiliki sub-pertanyaan, gunakan format terstruktur:&#10;a. Berdasarkan teks di atas, hitunglah denda yang harus dibayar!&#10;b. Tuliskan pseudocode algoritma untuk menghitung total denda!&#10;c. Gambarkan flowchart alur programnya!'
                        : newQuestionType === 'TRUE_FALSE'
                        ? 'Tuliskan pernyataan yang akan dinilai oleh siswa apakah BENAR atau SALAH... Contoh: Sudut siku-siku memiliki besar 90 derajat.'
                        : newQuestionType === 'MATCHING'
                        ? 'Tuliskan instruksi penjodohan... Contoh: Pasangkan istilah perangkat keras komputer di sebelah kiri dengan fungsinya di sebelah kanan!'
                        : newQuestionType === 'COMPLEX_MCQ'
                        ? 'Tuliskan pertanyaan pilihan ganda kompleks di sini... (Siswa dapat mencentang lebih dari 1 pilihan yang benar).'
                        : 'Tuliskan pertanyaan pilihan ganda di sini...'
                    }
                    value={newQuestionText}
                    onChange={(e) => setNewQuestionText(e.target.value)}
                    className="textarea"
                    required
                  />
                  <MathSymbolToolbar
                    onInsert={(symbol) => setNewQuestionText((current) => `${current}${symbol}`)}
                  />
                  <p className="hint">Simbol lain dapat langsung ditempel dari Word atau ditulis sebagai teks LaTeX/Unicode.</p>
                </div>

                {/* 4A. Form Khusus Pilihan Ganda Tunggal: Opsi A, B, C, D & 1 Kunci */}
                {newQuestionType === 'MCQ' && (
                  <div className="kv-panel space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                      <label className="label">
                        Opsi Pilihan Jawaban &amp; Tentukan Kunci Jawaban Benar:
                      </label>
                      <span className="hint">
                        Klik tombol huruf untuk memilih 1 kunci benar
                      </span>
                    </div>

                    <div className="space-y-2.5">
                      {[
                        { key: 'A', value: optA, setter: setOptA, image: optAImage, imageSetter: setOptAImage, imageUpload: handleOptionImageUpload(setOptAImage) },
                        { key: 'B', value: optB, setter: setOptB, image: optBImage, imageSetter: setOptBImage, imageUpload: handleOptionImageUpload(setOptBImage) },
                        { key: 'C', value: optC, setter: setOptC, image: optCImage, imageSetter: setOptCImage, imageUpload: handleOptionImageUpload(setOptCImage) },
                        { key: 'D', value: optD, setter: setOptD, image: optDImage, imageSetter: setOptDImage, imageUpload: handleOptionImageUpload(setOptDImage) },
                        { key: 'E', value: optE, setter: setOptE, image: optEImage, imageSetter: setOptEImage, imageUpload: handleOptionImageUpload(setOptEImage), optional: true },
                      ].map((opt) => {
                        const isCorrect = correctOption === opt.key;
                        return (
                          <Tile
                            key={opt.key}
                            tone={isCorrect ? 'success' : 'primary'}
                            className="space-y-2 !p-3.5"
                          >
                            <div className="flex flex-wrap items-center gap-2 w-full">
                              <Button
                                type="button"
                                variant={isCorrect ? 'primary' : 'secondary'}
                                size="sm"
                                onClick={() => setCorrectOption(opt.key)}
                                className="btn-icon shrink-0"
                                title={`Pilih ${opt.key} sebagai Kunci Jawaban Benar`}
                              >
                                {opt.key}
                              </Button>

                              <input
                                type="text"
                                placeholder={`Teks Jawaban Opsi ${opt.key}${opt.optional ? ' (Opsional)...' : '...'}`}
                                value={opt.value}
                                onChange={(e) => opt.setter(e.target.value)}
                                className="input min-w-45 flex-1"
                                required={!opt.optional && !opt.image}
                              />

                              {isCorrect && (
                                <Badge tone="success" className="shrink-0">
                                  <Check size={12} weight="duotone" aria-hidden="true" />
                                  <span>KUNCI BENAR</span>
                                </Badge>
                              )}
                            </div>

                            <MathSymbolToolbar
                              compact
                              onInsert={(symbol) => opt.setter((current) => `${current || ''}${symbol}`)}
                            />
                            <div className="flex w-full items-center gap-2 pl-11">
                              <input
                                type="url"
                                value={opt.image || ''}
                                onChange={(e) => opt.imageSetter(e.target.value)}
                                placeholder={`URL gambar opsi ${opt.key} (opsional)`}
                                className="input min-w-0 flex-1"
                              />
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() => document.getElementById(`opt-img-mcq-${opt.key}`)?.click()}
                                startIcon={<UploadSimple size={14} weight="duotone" aria-hidden="true" />}
                                className="shrink-0"
                              >
                                Unggah
                              </Button>
                              <input
                                id={`opt-img-mcq-${opt.key}`}
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={opt.imageUpload}
                              />
                            </div>
                            {opt.image && (
                              <img src={opt.image} alt={`Gambar opsi ${opt.key}`} className="ml-11 max-h-16 max-w-24 object-contain" />
                            )}
                          </Tile>
                        );
                      })}
                    </div>

                    {/* Bobot Skor */}
                    <Tile tone="info" className="flex items-center justify-between gap-3 flex-wrap !p-3.5">
                      <div>
                        <label className="label">
                          Bobot Skor / Nilai Butir Soal Ini:
                        </label>
                        <p className="hint m-0">
                          Poin otomatis yang didapat siswa jika menjawab benar
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <input
                          type="number"
                          min="1"
                          max="100"
                          value={mcqPoints}
                          onChange={(e) => setMcqPoints(e.target.value)}
                          className="input w-20 text-center"
                        />
                        <span className="hint">Poin</span>
                      </div>
                    </Tile>
                  </div>
                )}

                {/* 4B. Form Khusus Pilihan Ganda Kompleks (Multi-Select Checkbox) */}
                {newQuestionType === 'COMPLEX_MCQ' && (
                  <div className="kv-panel space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                      <label className="label flex items-center gap-1.5">
                        <CheckSquare size={16} weight="duotone" aria-hidden="true" />
                        <span>Opsi Jawaban &amp; Centang Semua Kunci yang Benar (Bisa Lebih Dari 1):</span>
                      </label>
                      <Badge tone="info">
                        {correctOptions.length} Opsi Terpilih Sebagai Kunci
                      </Badge>
                    </div>

                    <div className="space-y-2.5">
                      {[
                        { key: 'A', value: optA, setter: setOptA, image: optAImage, imageSetter: setOptAImage, imageUpload: handleOptionImageUpload(setOptAImage) },
                        { key: 'B', value: optB, setter: setOptB, image: optBImage, imageSetter: setOptBImage, imageUpload: handleOptionImageUpload(setOptBImage) },
                        { key: 'C', value: optC, setter: setOptC, image: optCImage, imageSetter: setOptCImage, imageUpload: handleOptionImageUpload(setOptCImage) },
                        { key: 'D', value: optD, setter: setOptD, image: optDImage, imageSetter: setOptDImage, imageUpload: handleOptionImageUpload(setOptDImage) },
                        { key: 'E', value: optE, setter: setOptE, image: optEImage, imageSetter: setOptEImage, imageUpload: handleOptionImageUpload(setOptEImage), optional: true },
                      ].map((opt) => {
                        const isChecked = correctOptions.includes(opt.key);
                        return (
                          <Tile
                            key={opt.key}
                            tone={isChecked ? 'success' : 'info'}
                            className="space-y-2 !p-3.5"
                          >
                            <div className="flex flex-wrap items-center gap-2 w-full">
                              <label className="check shrink-0">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => {
                                    setCorrectOptions((prev) =>
                                      prev.includes(opt.key)
                                        ? (prev.length > 1 ? prev.filter((k) => k !== opt.key) : prev)
                                        : [...prev, opt.key]
                                    );
                                  }}
                                />
                                <span>{opt.key}</span>
                              </label>

                              <input
                                type="text"
                                placeholder={`Teks Pernyataan / Opsi ${opt.key}${opt.optional ? ' (Opsional)...' : '...'}`}
                                value={opt.value}
                                onChange={(e) => opt.setter(e.target.value)}
                                className="input min-w-45 flex-1"
                                required={!opt.optional && !opt.image}
                              />

                              {isChecked && (
                                <Badge tone="success" className="shrink-0">
                                  <Check size={12} weight="duotone" aria-hidden="true" />
                                  <span>KUNCI BENAR</span>
                                </Badge>
                              )}
                            </div>

                            <MathSymbolToolbar
                              compact
                              onInsert={(symbol) => opt.setter((current) => `${current || ''}${symbol}`)}
                            />
                            <div className="flex w-full items-center gap-2 pl-11">
                              <input
                                type="url"
                                value={opt.image || ''}
                                onChange={(e) => opt.imageSetter(e.target.value)}
                                placeholder={`URL gambar opsi ${opt.key} (opsional)`}
                                className="input min-w-0 flex-1"
                              />
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() => document.getElementById(`opt-img-cmcq-${opt.key}`)?.click()}
                                startIcon={<UploadSimple size={14} weight="duotone" aria-hidden="true" />}
                                className="shrink-0"
                              >
                                Unggah
                              </Button>
                              <input
                                id={`opt-img-cmcq-${opt.key}`}
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={opt.imageUpload}
                              />
                            </div>
                            {opt.image && (
                              <img src={opt.image} alt={`Gambar opsi ${opt.key}`} className="ml-11 max-h-16 max-w-24 object-contain" />
                            )}
                          </Tile>
                        );
                      })}
                    </div>

                    {/* Bobot Skor */}
                    <Tile tone="info" className="flex items-center justify-between gap-3 flex-wrap !p-3.5">
                      <div>
                        <label className="label">
                          Bobot Skor Butir Soal PG Kompleks:
                        </label>
                        <p className="hint m-0">
                          Siswa memperoleh poin jika mencentang seluruh kombinasi opsi yang benar
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <input
                          type="number"
                          min="1"
                          max="100"
                          value={mcqPoints}
                          onChange={(e) => setMcqPoints(e.target.value)}
                          className="input w-20 text-center"
                        />
                        <span className="hint">Poin</span>
                      </div>
                    </Tile>
                  </div>
                )}

                {/* 4C. Form Khusus Benar / Salah (True / False) */}
                {newQuestionType === 'TRUE_FALSE' && (
                  <div className="kv-panel space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                      <label className="label flex items-center gap-1.5">
                        <ClipboardText size={16} weight="duotone" aria-hidden="true" />
                        <span>Tentukan Kunci Kebenaran dari Pernyataan Soal:</span>
                      </label>
                      <Badge tone={trueFalseAnswer ? 'success' : 'danger'}>
                        Kunci: {trueFalseAnswer ? 'BENAR (TRUE)' : 'SALAH (FALSE)'}
                      </Badge>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <Tile
                        tone={trueFalseAnswer ? 'success' : 'primary'}
                        onClick={() => setTrueFalseAnswer(true)}
                        className={`flex items-center justify-center !p-4 ${trueFalseAnswer ? 'ring-2 ring-[var(--success)]' : ''}`}
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="tile__icon !w-9 !h-9">
                            <CheckCircle size={20} weight="duotone" aria-hidden="true" />
                          </span>
                          <div>
                            <p className="list-title m-0">BENAR (TRUE)</p>
                            <p className="list-meta m-0">Pernyataan di atas bernilai benar</p>
                          </div>
                        </div>
                      </Tile>

                      <Tile
                        tone={!trueFalseAnswer ? 'danger' : 'primary'}
                        onClick={() => setTrueFalseAnswer(false)}
                        className={`flex items-center justify-center !p-4 ${!trueFalseAnswer ? 'ring-2 ring-[var(--danger)]' : ''}`}
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="tile__icon !w-9 !h-9">
                            <XCircle size={20} weight="duotone" aria-hidden="true" />
                          </span>
                          <div>
                            <p className="list-title m-0">SALAH (FALSE)</p>
                            <p className="list-meta m-0">Pernyataan di atas bernilai salah</p>
                          </div>
                        </div>
                      </Tile>
                    </div>

                    {/* Bobot Skor */}
                    <Tile tone="info" className="flex items-center justify-between gap-3 flex-wrap !p-3.5">
                      <div>
                        <label className="label">
                          Bobot Skor Butir Soal Benar/Salah:
                        </label>
                        <p className="hint m-0">
                          Poin otomatis yang didapat jika siswa memilih nilai kebenaran yang tepat
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <input
                          type="number"
                          min="1"
                          max="100"
                          value={mcqPoints}
                          onChange={(e) => setMcqPoints(e.target.value)}
                          className="input w-20 text-center"
                        />
                        <span className="hint">Poin</span>
                      </div>
                    </Tile>
                  </div>
                )}

                {/* 4D. Form Khusus Menjodohkan / Pencocokan (Mendukung 1-ke-1 maupun Multi-Pilih + Pengecoh Kolom B) */}
                {newQuestionType === 'MATCHING' && (
                  <div className="kv-panel space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2">
                      <label className="label flex items-center gap-1.5">
                        <LinkSimple size={16} weight="duotone" aria-hidden="true" />
                        <span>Konfigurasi Soal Menjodohkan (Kolom A ↔ Kolom B):</span>
                      </label>
                      <label className="check">
                        <input
                          type="checkbox"
                          checked={matchingMultiSelect}
                          onChange={(e) => setMatchingMultiSelect(e.target.checked)}
                        />
                        <span>Multi-Pilih per Baris &amp; Pengecoh Kolom B</span>
                      </label>
                    </div>

                    {matchingMultiSelect ? (
                      <div className="space-y-4">
                        {/* Bagian 1: Daftar Pilihan Kolom B (Jawaban & Pengecoh) */}
                        <Tile tone="primary" className="space-y-3 !p-4">
                          <div>
                            <p className="list-title m-0">
                              1. Daftar Pilihan Kolom B (Jawaban Benar &amp; Pengecoh)
                            </p>
                            <p className="hint m-0">
                              Isi semua pilihan yang akan muncul di Kolom B (boleh lebih banyak dari Kolom A sebagai pengecoh).
                            </p>
                          </div>
                          <div className="space-y-2">
                            {matchingRightOptions.map((optText, oIdx) => {
                              const letter = String.fromCharCode(65 + oIdx);
                              return (
                                <div key={oIdx} className="flex items-center gap-2">
                                  <Badge tone="primary" className="shrink-0">
                                    {letter}
                                  </Badge>
                                  <input
                                    type="text"
                                    placeholder={`Pilihan Kolom B (${letter})...`}
                                    value={optText}
                                    onChange={(e) => {
                                      const oldVal = matchingRightOptions[oIdx];
                                      const newVal = e.target.value;
                                      setMatchingRightOptions((prev) =>
                                        prev.map((item, i) => (i === oIdx ? newVal : item))
                                      );
                                      if (oldVal && oldVal.trim()) {
                                        setMatchingPairs((prev) =>
                                          prev.map((p) => ({
                                            ...p,
                                            rights: (p.rights || []).map((r) => (r === oldVal ? newVal : r)),
                                            right: p.right === oldVal ? newVal : p.right,
                                          }))
                                        );
                                      }
                                    }}
                                    className="input flex-1"
                                  />
                                  {matchingRightOptions.length > 2 && (
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => {
                                        const removed = matchingRightOptions[oIdx];
                                        setMatchingRightOptions((prev) => prev.filter((_, i) => i !== oIdx));
                                        if (removed) {
                                          setMatchingPairs((prev) =>
                                            prev.map((p) => {
                                              const nextR = (p.rights || []).filter((r) => r !== removed);
                                              return { ...p, rights: nextR, right: nextR[0] || '' };
                                            })
                                          );
                                        }
                                      }}
                                      className="btn-icon shrink-0"
                                      aria-label="Hapus pilihan ini"
                                      title="Hapus pilihan ini"
                                    >
                                      <XCircle size={14} weight="duotone" aria-hidden="true" />
                                    </Button>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                          <div>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => setMatchingRightOptions((prev) => [...prev, ''])}
                              startIcon={<Plus size={14} weight="duotone" aria-hidden="true" />}
                            >
                              Tambah Pilihan Kolom B
                            </Button>
                          </div>
                        </Tile>

                        {/* Bagian 2: Daftar Premis Kolom A & Centang Kunci Jawaban Benar */}
                        <div className="space-y-2.5">
                          <div>
                            <p className="list-title m-0">
                              2. Daftar Premis Kolom A &amp; Tentukan Kunci Jawaban Benar (Bisa &gt; 1 Opsi)
                            </p>
                            <p className="hint m-0">
                              Untuk setiap baris Kolom A, centang 1 atau lebih pilihan Kolom B yang merupakan jawaban benarnya.
                            </p>
                          </div>
                          {(() => {
                            const filledRightOpts = matchingRightOptions
                              .map((txt, idx) => ({ letter: String.fromCharCode(65 + idx), text: String(txt || '').trim() }))
                              .filter((o) => o.text);
                            return matchingPairs.map((pair, idx) => {
                              const selectedRights = Array.isArray(pair.rights) ? pair.rights : (pair.right ? [pair.right] : []);
                              return (
                                <Tile key={pair.id || idx} tone="primary" className="space-y-2.5 !p-4">
                                  <div className="flex items-center gap-2">
                                    <Badge tone="primary" className="shrink-0">
                                      {idx + 1}
                                    </Badge>
                                    <input
                                      type="text"
                                      placeholder={`Premis / Kasus Kolom A No. ${idx + 1}...`}
                                      value={pair.left}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        setMatchingPairs((prev) =>
                                          prev.map((p, i) => (i === idx ? { ...p, left: val } : p))
                                        );
                                      }}
                                      className="input flex-1"
                                    />
                                    {matchingPairs.length > 1 && (
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => setMatchingPairs((prev) => prev.filter((_, i) => i !== idx))}
                                        className="btn-icon shrink-0"
                                        aria-label="Hapus baris premis ini"
                                        title="Hapus baris premis ini"
                                      >
                                        <XCircle size={14} weight="duotone" aria-hidden="true" />
                                      </Button>
                                    )}
                                  </div>

                                  <div className="pl-8 space-y-1.5">
                                    <p className="label m-0">
                                      Kunci Jawaban Benar ({selectedRights.length} dipilih):
                                    </p>
                                    {filledRightOpts.length === 0 ? (
                                      <p className="hint m-0">
                                        Isi pilihan Kolom B di bagian atas terlebih dahulu agar bisa dicentang sebagai kunci.
                                      </p>
                                    ) : (
                                      <div className="flex flex-wrap gap-1.5">
                                        {filledRightOpts.map((opt) => {
                                          const checked = selectedRights.includes(opt.text);
                                          return (
                                            <Button
                                              key={opt.letter + opt.text}
                                              type="button"
                                              variant={checked ? 'primary' : 'secondary'}
                                              size="sm"
                                              onClick={() => {
                                                setMatchingPairs((prev) =>
                                                  prev.map((p, i) => {
                                                    if (i !== idx) return p;
                                                    const cur = Array.isArray(p.rights) ? p.rights : (p.right ? [p.right] : []);
                                                    const next = cur.includes(opt.text)
                                                      ? cur.filter((r) => r !== opt.text)
                                                      : [...cur, opt.text];
                                                    return { ...p, rights: next, right: next[0] || '' };
                                                  })
                                                );
                                              }}
                                              startIcon={
                                                checked ? (
                                                  <Check size={13} weight="duotone" aria-hidden="true" />
                                                ) : (
                                                  <Plus size={13} weight="duotone" aria-hidden="true" />
                                                )
                                              }
                                            >
                                              <span className="inline-flex items-center gap-1 max-w-65 truncate">
                                                <span>{opt.letter}.</span>
                                                <span className="truncate">{opt.text}</span>
                                              </span>
                                            </Button>
                                          );
                                        })}
                                      </div>
                                    )}
                                  </div>
                                </Tile>
                              );
                            });
                          })()}

                          <div>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => {
                                setMatchingPairs((prev) => [
                                  ...prev,
                                  { id: Date.now(), left: '', right: '', rights: [] },
                                ]);
                              }}
                              startIcon={<Plus size={14} weight="duotone" aria-hidden="true" />}
                            >
                              Tambah Baris Premis Kolom A
                            </Button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="space-y-2.5">
                          {matchingPairs.map((pair, idx) => (
                            <Tile
                              key={pair.id || idx}
                              tone="primary"
                              className="flex items-center justify-between gap-3 flex-wrap !p-3.5"
                            >
                              <Badge tone="primary" className="shrink-0">
                                {idx + 1}
                              </Badge>

                              <div className="flex-1 min-w-40">
                                <input
                                  type="text"
                                  placeholder={`Premis / Soal Kiri ${idx + 1}...`}
                                  value={pair.left}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setMatchingPairs((prev) =>
                                      prev.map((p, i) => (i === idx ? { ...p, left: val } : p))
                                    );
                                  }}
                                  className="input"
                                  required
                                />
                              </div>

                              <ArrowsLeftRight size={16} weight="duotone" className="shrink-0 hidden sm:inline" aria-hidden="true" />

                              <div className="flex-1 min-w-40">
                                <input
                                  type="text"
                                  placeholder={`Jawaban Cocok Kanan ${idx + 1}...`}
                                  value={pair.right}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setMatchingPairs((prev) =>
                                      prev.map((p, i) => (i === idx ? { ...p, right: val, rights: val ? [val] : [] } : p))
                                    );
                                  }}
                                  className="input"
                                  required
                                />
                              </div>

                              {matchingPairs.length > 2 && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => {
                                    setMatchingPairs((prev) => prev.filter((_, i) => i !== idx));
                                  }}
                                  className="btn-icon shrink-0"
                                  aria-label="Hapus Pasangan Ini"
                                  title="Hapus Pasangan Ini"
                                >
                                  <XCircle size={14} weight="duotone" aria-hidden="true" />
                                </Button>
                              )}
                            </Tile>
                          ))}
                        </div>

                        <div>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              setMatchingPairs((prev) => [
                                ...prev,
                                { id: Date.now(), left: '', right: '', rights: [] },
                              ]);
                            }}
                            startIcon={<Plus size={14} weight="duotone" aria-hidden="true" />}
                          >
                            Tambah Pasangan Menjodohkan
                          </Button>
                        </div>
                      </>
                    )}

                    {/* Bobot Skor */}
                    <Tile tone="info" className="flex items-center justify-between gap-3 flex-wrap !p-3.5">
                      <div>
                        <label className="label">
                          Total Bobot Skor Soal Menjodohkan:
                        </label>
                        <p className="hint m-0">
                          Poin dihitung secara proporsional berdasarkan jumlah pasangan yang dicocokkan dengan tepat
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <input
                          type="number"
                          min="1"
                          max="100"
                          value={mcqPoints}
                          onChange={(e) => setMcqPoints(e.target.value)}
                          className="input w-20 text-center"
                        />
                        <span className="hint">Poin</span>
                      </div>
                    </Tile>
                  </div>
                )}

                {/* 4E. Form Khusus Esai / Uraian */}
                {newQuestionType === 'ESSAY' && (
                  <div className="kv-panel space-y-3">
                    <div className="flex items-center gap-2 label">
                      <Info size={16} weight="duotone" aria-hidden="true" />
                      <span>Konfigurasi Jawaban Uraian / Esai</span>
                    </div>

                    <div className="field">
                      <label className="label">
                        Bobot Poin / Nilai Soal Ini
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min="1"
                          max="100"
                          value={essayPoints}
                          onChange={(e) => setEssayPoints(e.target.value)}
                          className="input w-24"
                        />
                        <span className="hint">Poin (standar 10-25 poin)</span>
                      </div>
                    </div>

                    <div className="field">
                      <div className="flex items-center justify-between gap-2">
                        <label className="label">
                          Pedoman Penilaian / Kunci Jawaban Acuan Guru (Opsional)
                        </label>
                        <span className="hint">Tidak terlihat oleh siswa</span>
                      </div>
                      <textarea
                        rows={3}
                        placeholder="Tuliskan poin-poin jawaban yang diharapkan dari siswa sebagai acuan koreksi..."
                        value={essayRubric}
                        onChange={(e) => setEssayRubric(e.target.value)}
                        className="textarea"
                      />
                    </div>
                  </div>
                )}

                {/* 5. Tombol Submit Form */}
                <div className="actions justify-end pt-3">
                  {editingQuestionId ? (
                    <Button
                      type="button"
                      variant="secondary"
                      size="md"
                      onClick={resetQuestionForm}
                    >
                      Batal Edit
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="secondary"
                      size="md"
                      onClick={resetQuestionForm}
                    >
                      Reset Form
                    </Button>
                  )}
                  <Button
                    type="submit"
                    variant="primary"
                    size="md"
                    loading={isSavingQuestion}
                    startIcon={
                      editingQuestionId ? (
                        <Check size={16} weight="duotone" aria-hidden="true" />
                      ) : (
                        <Plus size={16} weight="duotone" aria-hidden="true" />
                      )
                    }
                  >
                    {editingQuestionId
                      ? 'Simpan Perubahan Soal'
                      : `Simpan Butir Soal #${examQuestions.length + 1}`}
                  </Button>
                </div>
              </form>
            </Panel>
          </div>

          {/* RIGHT COLUMN: Daftar Soal Tersimpan */}
          <div className="space-y-4">
            <Panel
              icon={<ClipboardText size={20} weight="duotone" aria-hidden="true" />}
              title="Daftar Soal Tersimpan"
              subtitle={`Total ${examQuestions.length} Butir (${mcqCount} Objektif, ${essayCount} Esai) • Total ${totalPoints} Poin`}
              badges={<Badge tone="primary">{examQuestions.length} Butir</Badge>}
              action={
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    setStudentPreview({
                      isOpen: true,
                      questions: examQuestions,
                      index: 0,
                      subtitle: `${activeQuestionEditorExam.title} (${examQuestions.length} Soal)`,
                    })
                  }
                  disabled={examQuestions.length === 0}
                  startIcon={<Eye size={16} weight="duotone" aria-hidden="true" />}
                >
                  Preview Tampilan Siswa
                </Button>
              }
              className="space-y-4"
            >
              {examQuestions.length > 0 && (
                <div className="space-y-3">
                  {/* Search and Type Filter */}
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <div className="relative flex-1">
                      <input
                        type="text"
                        value={questionSearch}
                        onChange={(e) => setQuestionSearch(e.target.value)}
                        placeholder="Cari teks pertanyaan, opsi, atau wacana..."
                        className="input pl-9 pr-9"
                      />
                      <MagnifyingGlass
                        size={16}
                        weight="duotone"
                        className="absolute left-3 top-3 text-[var(--text-muted)] pointer-events-none"
                        aria-hidden="true"
                      />
                      {questionSearch && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setQuestionSearch('')}
                          className="btn-icon absolute right-1 top-1"
                          aria-label="Hapus pencarian"
                        >
                          <X size={14} weight="duotone" aria-hidden="true" />
                        </Button>
                      )}
                    </div>

                    <div className="tabs overflow-x-auto">
                      {[
                        { key: 'ALL', label: `Semua (${examQuestions.length})` },
                        { key: 'MCQ', label: 'PG' },
                        { key: 'COMPLEX_MCQ', label: 'PG Kompleks' },
                        { key: 'TRUE_FALSE', label: 'B/S' },
                        { key: 'MATCHING', label: 'Jodoh' },
                        { key: 'ESSAY', label: 'Esai' },
                      ].map((chip) => (
                        <button
                          key={chip.key}
                          type="button"
                          onClick={() => setQuestionTypeFilter(chip.key)}
                          className={`tab ${questionTypeFilter === chip.key ? 'is-active' : ''}`}
                        >
                          {chip.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Bulk points & quick edit tools */}
                  <Tile tone="info" className="flex items-center justify-between gap-3 flex-wrap !p-3.5">
                    <div className="toolbar">
                      <label className="label flex items-center gap-1.5">
                        <span>Poin:</span>
                        <input
                          type="number"
                          min="1"
                          value={bulkPoints}
                          onChange={(event) => setBulkPoints(event.target.value)}
                          className="input w-20"
                        />
                      </label>
                      <Button type="button" variant="secondary" size="sm" onClick={handleApplyPointsToAll}>
                        Terapkan ke Semua
                      </Button>
                      <Button
                        type="button"
                        variant={isQuickEditMode ? 'primary' : 'secondary'}
                        size="sm"
                        onClick={() => setIsQuickEditMode((current) => !current)}
                      >
                        {isQuickEditMode ? 'Tutup Edit Cepat' : 'Edit Cepat Semua'}
                      </Button>
                    </div>
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      onClick={handleDeleteAllQuestions}
                      startIcon={<Trash size={14} weight="duotone" aria-hidden="true" />}
                      className="self-start sm:self-auto"
                    >
                      Hapus Semua Soal
                    </Button>
                  </Tile>
                </div>
              )}

              {/* Scrollable Questions List */}
              <div className="space-y-3 max-h-[calc(100vh-280px)] overflow-y-auto pr-1">
                {examQuestions.length === 0 ? (
                  <Tile tone="primary" className="text-center py-8 space-y-3">
                    <div className="flex justify-center">
                      <span className="tile__icon">
                        <BookOpen size={24} weight="duotone" aria-hidden="true" />
                      </span>
                    </div>
                    <div className="space-y-1">
                      <p className="list-title m-0">Belum Ada Butir Soal Tersimpan</p>
                      <p className="hint max-w-sm mx-auto m-0">
                        Susun soal baru melalui formulir di sebelah kiri atau klik tombol <strong>Impor Soal Word/Teks</strong> di kanan atas untuk mengunggah naskah ujian.
                      </p>
                    </div>
                  </Tile>
                ) : isQuickEditMode ? (
                  <div className="space-y-3">
                    <div className="alert alert-info">
                      <Info size={18} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
                      <span>Ubah soal, opsi, kunci, dan poin langsung di daftar ini. Klik <strong>Simpan Semua Perubahan</strong> setelah selesai.</span>
                    </div>
                    {examQuestions.map((q, idx) => {
                      const optionMap = (q.options || []).reduce((result, option) => {
                        result[option.key] = option;
                        return result;
                      }, {});
                      const isChoiceQuestion = q.type === 'MCQ' || q.type === 'COMPLEX_MCQ';
                      return (
                        <Tile key={q.id || idx} tone="primary" className="space-y-3 !p-4">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <Badge tone="primary">#{idx + 1}</Badge>
                              <span className="list-meta">
                                {q.type === 'MCQ' ? 'Pilihan Ganda' : q.type === 'COMPLEX_MCQ' ? 'PG Kompleks' : q.type}
                              </span>
                            </div>
                            <Button
                              type="button"
                              variant="danger"
                              size="sm"
                              onClick={() => handleDeleteQuestion(q.id)}
                              className="btn-icon"
                              aria-label="Hapus soal"
                              title="Hapus soal"
                            >
                              <Trash size={14} weight="duotone" aria-hidden="true" />
                            </Button>
                          </div>
                          <textarea
                            value={q.questionText || ''}
                            onChange={(event) => updateQuestionInline(q.id, { questionText: event.target.value })}
                            rows={2}
                            className="textarea"
                            placeholder="Teks pertanyaan"
                          />
                          {isChoiceQuestion && (
                            <div className="grid gap-2 sm:grid-cols-2">
                              {['A', 'B', 'C', 'D', 'E'].map((key) => (
                                <div key={key} className="kv-panel space-y-1.5 !p-3">
                                  <div className="flex items-center gap-1.5">
                                    <Badge tone="primary" className="shrink-0">{key}</Badge>
                                    <input
                                      value={optionMap[key]?.text || ''}
                                      onChange={(event) => updateQuestionOptionInline(q.id, key, event.target.value)}
                                      className="input min-w-0 flex-1"
                                      placeholder={`Opsi ${key}`}
                                    />
                                  </div>
                                  <input
                                    type="url"
                                    value={optionMap[key]?.imageUrl || ''}
                                    onChange={(event) => updateQuestionOptionImageInline(q.id, key, event.target.value)}
                                    className="input"
                                    placeholder={`URL gambar opsi ${key} (opsional)`}
                                  />
                                  {optionMap[key]?.imageUrl && (
                                    <img src={optionMap[key].imageUrl} alt={`Gambar opsi ${key}`} className="ml-6 max-h-12 max-w-20 object-contain" />
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                          <div className="grid grid-cols-2 gap-2">
                            <label className="field">
                              <span className="label">Kunci</span>
                              <input
                                value={Array.isArray(q.correctOptions) ? q.correctOptions.join(', ') : q.correctOption || ''}
                                onChange={(event) => {
                                  const value = event.target.value.toUpperCase().replace(/[^A-E, ]/g, '');
                                  updateQuestionInline(q.id, {
                                    correctOption: q.type === 'COMPLEX_MCQ' ? value.replace(/\s/g, '') : value.trim().charAt(0),
                                    correctOptions: q.type === 'COMPLEX_MCQ'
                                      ? value.split(',').map((item) => item.trim()).filter(Boolean)
                                      : undefined,
                                  });
                                }}
                                className="input"
                                placeholder="A"
                              />
                            </label>
                            <label className="field">
                              <span className="label">Poin</span>
                              <input
                                type="number"
                                min="1"
                                value={q.points || 10}
                                onChange={(event) => updateQuestionInline(q.id, { points: Number(event.target.value) || 1 })}
                                className="input"
                              />
                            </label>
                          </div>
                        </Tile>
                      );
                    })}
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={handleSaveAllQuestions}
                      loading={isSavingQuestion}
                      className="w-full"
                    >
                      Simpan Semua Perubahan
                    </Button>
                  </div>
                ) : (
                  (() => {
                    const filteredList = examQuestions
                      .map((q, originalIndex) => ({ ...q, originalIndex }))
                      .filter((q) => {
                        if (questionTypeFilter !== 'ALL' && q.type !== questionTypeFilter) return false;
                        if (!questionSearch.trim()) return true;
                        const s = questionSearch.toLowerCase();
                        const matchText = (q.questionText || '').toLowerCase().includes(s);
                        const matchStim = (q.stimulusText || '').toLowerCase().includes(s);
                        const matchOpts = (q.options || []).some((o) => (o.text || '').toLowerCase().includes(s));
                        return matchText || matchStim || matchOpts;
                      });

                    if (filteredList.length === 0) {
                      return (
                        <Tile tone="warning" className="text-center py-6 space-y-1">
                          <p className="list-title m-0">Tidak Ada Soal yang Sesuai Filter</p>
                          <p className="hint m-0">Coba ubah kata kunci pencarian atau ganti filter tipe soal.</p>
                        </Tile>
                      );
                    }

                    const typeToneMap = {
                      MCQ: 'primary',
                      COMPLEX_MCQ: 'info',
                      TRUE_FALSE: 'success',
                      MATCHING: 'primary',
                      ESSAY: 'warning',
                    };

                    return filteredList.map((q) => {
                      const meta = getTypeMeta(q.type);
                      const typeTone = typeToneMap[q.type] || 'primary';
                      const issues = getQuestionIssues(q);
                      const isEditing = editingQuestionId === q.id;
                      const isExpanded = Boolean(expandedStimulus[q.id]);
                      const correctKeys = q.type === 'COMPLEX_MCQ'
                        ? (Array.isArray(q.correctOptions) ? q.correctOptions : String(q.correctOption || '').split(',').map((s) => s.trim().toUpperCase()))
                        : [String(q.correctOption || 'A').toUpperCase()];

                      return (
                        <Tile
                          key={q.id || q.originalIndex}
                          tone={isEditing ? 'warning' : 'primary'}
                          className={`space-y-3 !p-4 ${isEditing ? 'ring-2 ring-[var(--warning)]' : ''}`}
                        >
                          {/* Card Top: Number, Type badge, indicators, points, actions */}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge tone="primary">
                                #{q.originalIndex + 1}
                              </Badge>
                              {isEditing && (
                                <Badge tone="warning">Sedang Diedit</Badge>
                              )}
                              <Badge tone={typeTone}>
                                {meta.label}
                              </Badge>
                              {q.stimulusText && (
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => setExpandedStimulus((prev) => ({ ...prev, [q.id]: !isExpanded }))}
                                  startIcon={<BookOpen size={14} weight="duotone" aria-hidden="true" />}
                                  endIcon={
                                    isExpanded ? (
                                      <CaretUp size={12} weight="duotone" aria-hidden="true" />
                                    ) : (
                                      <CaretDown size={12} weight="duotone" aria-hidden="true" />
                                    )
                                  }
                                  title="Klik untuk membuka/menutup wacana"
                                >
                                  Wacana
                                </Button>
                              )}
                              {q.imageUrl && (
                                <Badge tone="info">
                                  <ImageIcon size={13} weight="duotone" aria-hidden="true" />
                                  <span>Gambar</span>
                                </Badge>
                              )}
                              {q.type === 'MCQ' && (
                                <Badge tone="success">
                                  <span>Kunci:</span>
                                  <strong>{q.correctOption || 'A'}</strong>
                                  {q.keySource === 'WARNA_MERAH' && (
                                    <span title="Kunci terdeteksi dari teks merah Word">
                                      (Teks Merah)
                                    </span>
                                  )}
                                </Badge>
                              )}
                              {q.type === 'COMPLEX_MCQ' && (
                                <Badge tone="info">
                                  Kunci: {correctKeys.join(', ') || 'A'}
                                </Badge>
                              )}
                              {q.type === 'TRUE_FALSE' && (
                                <Badge
                                  tone={
                                    q.trueFalseAnswer || q.correctOption === 'TRUE' || q.correctOption === 'BENAR'
                                      ? 'success'
                                      : 'danger'
                                  }
                                >
                                  Kunci: {q.trueFalseAnswer || q.correctOption === 'TRUE' || q.correctOption === 'BENAR' ? 'BENAR' : 'SALAH'}
                                </Badge>
                              )}
                              {q.type === 'MATCHING' && (
                                <Badge tone="primary">
                                  {Array.isArray(q.matchingPairs) ? q.matchingPairs.length : 0} Pasang
                                </Badge>
                              )}
                              <Badge tone="info">
                                {q.points || 10} Poin
                              </Badge>
                            </div>

                            {/* Action Buttons: Urutan Naik/Turun, Preview Siswa, Edit, Delete */}
                            <div className="actions shrink-0">
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                disabled={q.originalIndex === 0 || isSavingQuestion}
                                onClick={() => handleMoveQuestion(q.originalIndex, -1)}
                                className="btn-icon"
                                aria-label="Pindahkan soal ke atas"
                                title="Pindahkan soal ke atas (nomor sebelumnya)"
                              >
                                <ArrowUp size={14} weight="duotone" aria-hidden="true" />
                              </Button>
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                disabled={q.originalIndex >= examQuestions.length - 1 || isSavingQuestion}
                                onClick={() => handleMoveQuestion(q.originalIndex, 1)}
                                className="btn-icon"
                                aria-label="Pindahkan soal ke bawah"
                                title="Pindahkan soal ke bawah (nomor berikutnya)"
                              >
                                <ArrowDown size={14} weight="duotone" aria-hidden="true" />
                              </Button>
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() =>
                                  setStudentPreview({
                                    isOpen: true,
                                    questions: examQuestions,
                                    index: q.originalIndex,
                                    subtitle: `${activeQuestionEditorExam.title} • Soal #${q.originalIndex + 1}`,
                                  })
                                }
                                startIcon={<Eye size={14} weight="duotone" aria-hidden="true" />}
                                title="Lihat persis seperti yang dilihat siswa di ujian"
                              >
                                Preview Siswa
                              </Button>
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() => handleEditQuestion(q)}
                                startIcon={<PencilSimple size={14} weight="duotone" aria-hidden="true" />}
                                title="Edit Soal Ini di Formulir Kiri"
                              >
                                Edit
                              </Button>
                              <Button
                                type="button"
                                variant="danger"
                                size="sm"
                                onClick={() => handleDeleteQuestion(q.id)}
                                className="btn-icon"
                                aria-label="Hapus Soal"
                                title="Hapus Soal"
                              >
                                <Trash size={14} weight="duotone" aria-hidden="true" />
                              </Button>
                            </div>
                          </div>

                          {/* Warning issue banner if detected */}
                          {issues.length > 0 && (
                            <div className="alert alert-warning">
                              <Warning size={18} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
                              <span><strong>Perlu dicek:</strong> {issues.join('; ')}</span>
                            </div>
                          )}

                          {/* Collapsible Wacana / Stimulus */}
                          {q.stimulusText && (
                            <div className="kv-panel space-y-1 !p-3">
                              <div className="flex items-center justify-between gap-2">
                                <span className="doc-section-title">Wacana / Teks Bacaan:</span>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setExpandedStimulus((prev) => ({ ...prev, [q.id]: !isExpanded }))}
                                >
                                  {isExpanded ? 'Sembunyikan' : 'Baca Lengkap'}
                                </Button>
                              </div>
                              <p className={`m-0 ${isExpanded ? 'whitespace-pre-wrap' : 'line-clamp-2'}`}>
                                {q.stimulusText}
                              </p>
                            </div>
                          )}

                          {/* Image preview */}
                          {q.imageUrl && (
                            <div className="pt-1">
                              <img
                                src={q.imageUrl}
                                alt="Preview Soal"
                                className="max-h-36 object-contain"
                              />
                            </div>
                          )}

                          {/* Question Text */}
                          <div className="whitespace-pre-wrap">
                            <MathText text={q.questionText} />
                          </div>

                          {/* Choice Options List */}
                          {(q.type === 'MCQ' || q.type === 'COMPLEX_MCQ' || !q.type) && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                              {(q.options || []).map((opt) => {
                                const isKey = correctKeys.includes(opt.key);
                                return (
                                  <div
                                    key={opt.key}
                                    className={`kv-panel !p-3 ${isKey ? '!bg-[var(--success-soft)] !border-[var(--success)]' : ''}`}
                                  >
                                    <div className="flex items-start gap-2.5 w-full">
                                      <Badge tone={isKey ? 'success' : 'primary'} className="shrink-0">
                                        {opt.key}
                                      </Badge>
                                      <div className="flex-1 min-w-0">
                                        <p className="break-words m-0"><MathText text={opt.text} /></p>
                                        {opt.imageUrl && (
                                          <img src={opt.imageUrl} alt={`Opsi ${opt.key}`} className="mt-1 max-h-16 object-contain" />
                                        )}
                                      </div>
                                      {isKey && (
                                        <Badge tone="success" className="shrink-0">
                                          <Check size={12} weight="duotone" aria-hidden="true" />
                                          <span>Kunci</span>
                                        </Badge>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {/* True / False Preview */}
                          {q.type === 'TRUE_FALSE' && (
                            <div className="flex items-center gap-2 pt-1">
                              {['TRUE', 'FALSE'].map((tfVal) => {
                                const isCorrect = (tfVal === 'TRUE') === (q.trueFalseAnswer || q.correctOption === 'TRUE' || q.correctOption === 'BENAR');
                                return (
                                  <Badge
                                    key={tfVal}
                                    tone={isCorrect ? 'success' : 'primary'}
                                  >
                                    {isCorrect && <Check size={12} weight="duotone" aria-hidden="true" />}
                                    <span>{tfVal === 'TRUE' ? 'BENAR' : 'SALAH'}</span>
                                    {isCorrect && <span>(Kunci)</span>}
                                  </Badge>
                                );
                              })}
                            </div>
                          )}

                          {/* Matching Preview */}
                          {q.type === 'MATCHING' && Array.isArray(q.matchingPairs) && (
                            <div className="space-y-1.5 pt-1">
                              {q.matchingPairs.map((p, pIdx) => (
                                <div key={p.id || pIdx} className="kv-panel !flex-row items-center justify-between gap-2 !p-2.5">
                                  <span className="list-title flex-1">{p.left}</span>
                                  <ArrowsLeftRight size={14} weight="duotone" className="shrink-0" aria-hidden="true" />
                                  <Badge tone="success">
                                    {p.right}
                                  </Badge>
                                </div>
                              ))}
                            </div>
                          )}

                          {/* Essay Preview */}
                          {q.type === 'ESSAY' && q.essayRubric && (
                            <div className="kv-panel space-y-1 !p-3">
                              <span className="section-heading">Rubrik Jawaban:</span>
                              <p className="whitespace-pre-wrap m-0">{q.essayRubric}</p>
                            </div>
                          )}
                        </Tile>
                      );
                    });
                  })()
                )}
              </div>

              {/* Bottom Sticky Action Bar */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    setStudentPreview({
                      isOpen: true,
                      questions: examQuestions,
                      index: 0,
                      subtitle: `${activeQuestionEditorExam.title} (${examQuestions.length} Soal)`,
                    })
                  }
                  disabled={examQuestions.length === 0}
                  startIcon={<Eye size={16} weight="duotone" aria-hidden="true" />}
                  className="w-full sm:w-auto"
                >
                  Preview Tampilan Siswa ({examQuestions.length} Soal)
                </Button>

                <div className="actions w-full sm:w-auto justify-end">
                  {examQuestions.length > 0 && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={handleSaveAllQuestions}
                      loading={isSavingQuestion}
                      startIcon={<ArrowsClockwise size={16} weight="duotone" aria-hidden="true" />}
                    >
                      Simpan Semua
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={handleCloseQuestionEditor}
                    startIcon={<Check size={16} weight="duotone" aria-hidden="true" />}
                  >
                    Selesai &amp; Keluar
                  </Button>
                </div>
              </div>
            </Panel>
          </div>
        </div>

        {/* Modal Impor Soal */}
        <Modal
          isOpen={isImportOpen}
          onClose={() => {
            setIsImportOpen(false);
            setDocxImported(null);
            setDocxFileName('');
          }}
          title="Impor Soal dari Word / Teks (Semua Tipe)"
          subtitle="Mendukung Pilihan Ganda, PG Kompleks, Benar/Salah, Menjodohkan, dan Esai dari berkas Word (.docx) atau tempel teks."
          size="lg"
          footerActions={(
            <div className="flex items-center justify-between gap-3 w-full flex-wrap">
              <span className="hint">
                {docxImported?.length
                  ? `${docxImported.length} butir soal siap ditambahkan ke ujian.`
                  : 'Pilih file Word atau isi teks di atas.'}
              </span>
              <div className="actions">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setIsImportOpen(false);
                    setDocxImported(null);
                    setDocxFileName('');
                  }}
                >
                  Batal
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={handleImportQuestions}
                  loading={isImporting}
                  disabled={isImporting || (!docxImported?.length && !importText.trim())}
                >
                  {docxImported?.length ? `Simpan ${docxImported.length} Soal ke Ujian` : 'Impor & Simpan Soal'}
                </Button>
              </div>
            </div>
          )}
        >
          <div className="space-y-4">
            {/* Status Box jika file Word berhasil dibaca */}
            {docxImported && docxImported.length > 0 ? (
              <Tile tone="success" className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-2">
                    <p className="list-title flex items-center gap-1.5 m-0">
                      <CheckCircle size={18} weight="duotone" aria-hidden="true" />
                      <span>File Word Terbaca: {docxFileName}</span>
                    </p>
                    <p className="list-meta m-0">
                      Berhasil mendeteksi <strong>{docxImported.length} butir soal</strong> dari file Word Anda.
                    </p>
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {[
                        ['MCQ', 'Pilihan Ganda', 'primary'],
                        ['COMPLEX_MCQ', 'PG Kompleks', 'info'],
                        ['TRUE_FALSE', 'Benar/Salah', 'success'],
                        ['MATCHING', 'Menjodohkan', 'warning'],
                        ['ESSAY', 'Esai', 'primary'],
                      ].map(([typeKey, label, badgeTone]) => {
                        const cnt = docxImported.filter((q) => (q.type || 'MCQ') === typeKey).length;
                        if (!cnt) return null;
                        return (
                          <Badge key={typeKey} tone={badgeTone}>
                            {cnt} {label}
                          </Badge>
                        );
                      })}
                    </div>
                    {docxImported.some((q) => q.keySource === 'WARNA_MERAH') && (
                      <div className="alert alert-success">
                        <Sparkle size={18} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
                        <span>
                          Kunci jawaban otomatis terdeteksi dari <strong>teks/opsi berwarna merah</strong> pada naskah Word!
                        </span>
                      </div>
                    )}
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setDocxImported(null);
                      setDocxFileName('');
                    }}
                    className="shrink-0"
                  >
                    Ganti File
                  </Button>
                </div>

                <div className="actions pt-1">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      setStudentPreview({
                        isOpen: true,
                        questions: docxImported,
                        index: 0,
                        subtitle: `Preview Hasil Baca File Word: ${docxFileName} (${docxImported.length} Soal)`,
                      })
                    }
                    startIcon={<Eye size={16} weight="duotone" aria-hidden="true" />}
                  >
                    Preview Tampilan Siswa ({docxImported.length} Soal)
                  </Button>
                  {importRawPreview && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setShowRawImportDebug((v) => !v)}
                    >
                      {showRawImportDebug ? 'Sembunyikan Teks Mentah' : 'Lihat Teks Mentah Word'}
                    </Button>
                  )}
                </div>
                <p className="hint m-0">
                  Klik tombol di atas untuk memastikan butir soal dan kunci sudah sesuai sebelum disimpan ke database.
                </p>

                {showRawImportDebug && importRawPreview && importDiagnostics.length === 0 && (
                  <pre className="kv-panel mt-2 max-h-48 overflow-auto whitespace-pre-wrap text-xs">
                    {importRawPreview}
                  </pre>
                )}

                {/* Panel Laporan Kesalahan / Peringatan Impor Word */}
                {importDiagnostics.length > 0 && (
                  <div className="alert alert-warning flex-col space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap w-full">
                      <p className="list-title flex items-center gap-1.5 m-0">
                        <Warning size={18} weight="duotone" className="shrink-0" aria-hidden="true" />
                        <span>
                          Catatan &amp; Kesalahan Impor ({importDiagnostics.length} temuan — periksa jika jumlah soal kurang dari aslinya)
                        </span>
                      </p>
                      {importRawPreview && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setShowRawImportDebug((v) => !v)}
                        >
                          {showRawImportDebug ? 'Sembunyikan Teks Mentah' : 'Lihat Teks Mentah Word'}
                        </Button>
                      )}
                    </div>
                    <ul className="list max-h-48 overflow-y-auto w-full">
                      {importDiagnostics.map((d, idx) => (
                        <li
                          key={idx}
                          className={`alert ${d.level === 'error' ? 'alert-danger' : ''} flex-col`}
                        >
                          <div>
                            <strong>
                              {d.questionNumber ? `Soal No. ${d.questionNumber}: ` : d.level === 'error' ? 'Terlewat / Gagal: ' : 'Peringatan: '}
                            </strong>
                            <span>{d.reason}</span>
                          </div>
                          {d.snippet && (
                            <span className="hint truncate w-full">
                              Cuplikan: &ldquo;{d.snippet}&rdquo;
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                    {showRawImportDebug && importRawPreview && (
                      <pre className="kv-panel mt-2 max-h-44 overflow-auto whitespace-pre-wrap w-full text-xs">
                        {importRawPreview}
                      </pre>
                    )}
                  </div>
                )}
              </Tile>
            ) : (
              <>
                {importDiagnostics.length > 0 && (
                  <div className="alert alert-danger flex-col space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap w-full">
                      <p className="list-title flex items-center gap-1.5 m-0">
                        <XCircle size={18} weight="duotone" className="shrink-0" aria-hidden="true" />
                        <span>Gagal Membaca Soal dari {docxFileName || 'File Word'}</span>
                      </p>
                      {importRawPreview && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setShowRawImportDebug((v) => !v)}
                        >
                          {showRawImportDebug ? 'Sembunyikan Teks Mentah' : 'Lihat Teks Mentah Word'}
                        </Button>
                      )}
                    </div>
                    <ul className="list max-h-40 overflow-y-auto w-full">
                      {importDiagnostics.map((d, idx) => (
                        <li key={idx} className="kv-panel !p-2.5">
                          <div>
                            <strong>{d.questionNumber ? `No. ${d.questionNumber}: ` : ''}</strong>
                            <span>{d.reason}</span>
                          </div>
                        </li>
                      ))}
                    </ul>
                    {showRawImportDebug && importRawPreview && (
                      <pre className="kv-panel mt-2 max-h-44 overflow-auto whitespace-pre-wrap w-full text-xs">
                        {importRawPreview}
                      </pre>
                    )}
                  </div>
                )}
                <div className="alert alert-info flex-col space-y-1.5">
                  <p className="list-title flex items-center gap-1.5 m-0">
                    <Lightbulb size={18} weight="duotone" className="shrink-0" aria-hidden="true" />
                    <span>Panduan Format Otomatis 5 Tipe Soal (Word &amp; Teks):</span>
                  </p>
                  <p className="m-0">
                    • <strong>Pilihan Ganda (PG)</strong>: Tulis <code>1. Pertanyaan</code> + opsi <code>A–E</code> + <code>Kunci: B</code> atau warnai opsi benar dengan <strong>tinta merah</strong> di Word.
                  </p>
                  <p className="m-0">
                    • <strong>PG Kompleks</strong>: Tulis lebih dari satu kunci (<code>Kunci: A, C</code>) atau warnai <strong>2+ opsi merah</strong> di Word (bisa juga tambah <code>[PGK]</code>).
                  </p>
                  <p className="m-0">
                    • <strong>Benar / Salah</strong>: Tulis <code>2. Pernyataan...</code> lalu <code>Kunci: Benar</code> / <code>Kunci: Salah</code> (atau <code>[B/S]</code>).
                  </p>
                  <p className="m-0">
                    • <strong>Menjodohkan</strong>: Tulis <code>3. Pasangkan...</code> lalu baris pasangan dengan panah/sama dengan: <code>- Indonesia = Jakarta</code> atau <code>Indonesia -&gt; Jakarta</code>.
                  </p>
                  <p className="m-0">
                    • <strong>Esai / Uraian</strong>: Tulis <code>4. [ESAI] Jelaskan...</code> (atau pertanyaan uraian tanpa opsi A–E), opsional <code>Rubrik: ...</code> &amp; <code>Poin: 20</code>.
                  </p>
                </div>

                <label className="dropzone">
                  <span className="list-title">Pilih Berkas Word (.docx, .docm, .dotx)</span>
                  <span className="hint">
                    Otomatis mendeteksi PG, PG Kompleks, Benar/Salah, Menjodohkan, Esai, wacana, kunci tinta merah, dan gambar.
                  </span>
                  {docxFileName && <Badge tone="success">{docxFileName}</Badge>}
                  <input
                    type="file"
                    accept=".docx,.docm,.dotx,.dotm,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-word.document.macroEnabled.12,application/vnd.openxmlformats-officedocument.wordprocessingml.template"
                    onChange={handleImportDocx}
                    className="hidden"
                  />
                </label>

                <div className="field">
                  <label className="label">Atau Tempel Teks Soal Manual di Sini:</label>
                  <textarea
                    value={importText}
                    onChange={(event) => setImportText(event.target.value)}
                    rows={8}
                    placeholder={'1. Ibu kota Indonesia adalah ...\nA. Bandung\nB. Jakarta\nKunci: B\n\n2. [PGK] Pilih bilangan prima:\nA. 2\nB. 4\nC. 5\nKunci: A, C\n\n3. [B/S] Air mendidih pada suhu 100°C.\nKunci: Benar\n\n4. Pasangkan negara dan ibukotanya:\n- Indonesia = Jakarta\n- Jepang = Tokyo\n\n5. [ESAI] Jelaskan proses fotosintesis!\nRubrik: Menyebut cahaya matahari, air, CO2, dan klorofil.\nPoin: 20'}
                    className="textarea"
                  />
                </div>
              </>
            )}
          </div>
        </Modal>

        {/* Modal Simulasi Layar Ujian Siswa */}
        <StudentPreviewModal
          isOpen={studentPreview.isOpen}
          onClose={() => setStudentPreview((prev) => ({ ...prev, isOpen: false }))}
          questions={studentPreview.questions}
          initialIndex={studentPreview.index}
          examTitle={activeQuestionEditorExam?.title || 'Preview Soal'}
          subtitle={studentPreview.subtitle}
        />

        <ConfirmModal
          {...confirmModal}
          onCancel={() => setConfirmModal((prev) => ({ ...prev, isOpen: false }))}
        />
      </div>
    );
  }

  if (isCreateModalOpen || isEditModalOpen) {
    return (
      <div className="page">
        {/* Top Page Header */}
        <PageHeader
          backAction={
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                if (!isSubmitting) {
                  setIsCreateModalOpen(false);
                  setIsEditModalOpen(false);
                }
              }}
              startIcon={<ArrowLeft size={16} weight="duotone" aria-hidden="true" />}
              title="Kembali ke Daftar Ujian"
            >
              Daftar Ujian
            </Button>
          }
          badge={editingExamId ? 'Edit Sesi CBT' : 'Jadwal Baru'}
          category="ujian"
          title={editingExamId ? 'Edit Jadwal & Sesi e-Ujian' : 'Buat Jadwal & Sesi e-Ujian Baru'}
          keyword="e-Ujian"
          subtitle="Pengaturan jadwal pelaksanaan, token CBT, dan toleransi anti-cheat browser lockdown."
          actions={
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                if (!isSubmitting) {
                  setIsCreateModalOpen(false);
                  setIsEditModalOpen(false);
                }
              }}
              disabled={isSubmitting}
            >
              Batal
            </Button>
          }
        />

        {/* Full Form Panel (Tanpa Popup Modal) */}
        <Panel
          icon={<CalendarBlank size={20} weight="duotone" aria-hidden="true" />}
          title={editingExamId ? 'Konfigurasi Jadwal Ujian' : 'Formulir Jadwal & Sesi CBT'}
          subtitle="Lengkapi kategori, mapel pengampu, jadwal, token, dan aturan pengawasan."
        >
          <form onSubmit={handleSaveExam} className="space-y-5">
            {/* Pilihan Kategori Ujian: UAS/ASAS, UTS/ASTS, TKA, dan Ujian Reguler */}
            <div className="field">
              <label className="label">Jenis / Kategori Ujian:</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  {
                    key: 'SEMESTER_UAS',
                    title: 'Ujian UAS / ASAS Semester (Proktor)',
                    desc: '1 Guru PJ/Proktor membuat soal untuk seluruh rombel paralel tingkat (7, 8, atau 9). Menggunakan Guru Proktor & PIN Pengawas.',
                    proctorLabel: 'Menggunakan Guru Proktor + PIN Pengawas',
                    tone: 'warning',
                    Icon: Medal,
                    tokenPrefix: 'ASAS',
                    isCoord: true,
                  },
                  {
                    key: 'SEMESTER_UTS',
                    title: 'Ujian UTS / ASTS Tengah Semester',
                    desc: 'Asesmen Sumatif Tengah Semester serentak tingkat (7, 8, atau 9). Nilai siap disinkron ke e-Rapor UTS/STS.',
                    proctorLabel: 'Tanpa Proktor Khusus (Guru Mapel / Kelas)',
                    tone: 'info',
                    Icon: CalendarBlank,
                    tokenPrefix: 'ASTS',
                    isCoord: true,
                  },
                  {
                    key: 'TKA',
                    title: 'Ujian TKA (Tes Kemampuan Akademik · Proktor)',
                    desc: 'Tes Kemampuan Akademik serentak tingkat sekolah (7, 8, atau 9) terawasi Guru Proktor + PIN Pengawas.',
                    proctorLabel: 'Menggunakan Guru Proktor + PIN Pengawas',
                    tone: 'success',
                    Icon: GraduationCap,
                    tokenPrefix: 'TKA',
                    isCoord: true,
                  },
                  {
                    key: 'REGULAR',
                    title: 'Spenspra Belajar — Ulangan Harian (UH)',
                    desc: 'Ulangan harian atau kuis mandiri per rombel kelas yang diajar guru mapel bersangkutan.',
                    proctorLabel: 'Tanpa Proktor Khusus (Guru Mapel / Kelas)',
                    tone: 'primary',
                    Icon: Books,
                    tokenPrefix: 'UH',
                    isCoord: false,
                  },
                ]
                  .filter((cat) => canManageSchoolExams || !cat.isCoord)
                  .map((cat) => {
                  const active = examCategory === cat.key;
                  const CatIcon = cat.Icon;
                  return (
                    <Tile
                      key={cat.key}
                      tone={cat.tone}
                      onClick={() => {
                        setExamCategory(cat.key);
                        if (cat.isCoord) {
                          if (!supervisorPin) setSupervisorPin(generateRandomPin(6));
                        }
                        if (!editingExamId && (!token || /^(ASAS|ASTS|TKA|UH)[A-Z0-9]{4}$/.test(token))) {
                          setToken(`${cat.tokenPrefix}${Math.random().toString(36).substring(2, 6).toUpperCase()}`);
                        }
                      }}
                      className={`!p-4 ${active ? 'ring-2 ring-[var(--primary)]' : ''}`}
                    >
                      <div className="flex items-start gap-3 w-full">
                        <span className="tile__icon shrink-0">
                          <CatIcon size={20} weight="duotone" aria-hidden="true" />
                        </span>
                        <div className="space-y-1.5 min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <p className="list-title m-0">{cat.title}</p>
                            {active && <Badge tone="primary">Dipilih</Badge>}
                          </div>
                          <Badge tone={cat.tone}>
                            {cat.proctorLabel}
                          </Badge>
                          <p className="list-meta m-0">
                            {cat.desc}
                          </p>
                        </div>
                      </div>
                    </Tile>
                  );
                })}
              </div>
            </div>

            <Input
              label="Nama / Judul Ujian"
              type="text"
              placeholder={
                examCategory === 'SEMESTER_UAS'
                  ? 'Contoh: Asesmen Sumatif Akhir Semester (ASAS) Ganjil 2026/2027'
                  : examCategory === 'SEMESTER_UTS'
                  ? 'Contoh: Asesmen Sumatif Tengah Semester (ASTS) Ganjil 2026/2027'
                  : examCategory === 'TKA'
                  ? 'Contoh: TKA Bahasa Indonesia Tingkat 9'
                  : 'Contoh: Penilaian Harian Bab 1 Algoritma & Pemrograman'
              }
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="field">
                <div className="flex items-center justify-between gap-2">
                  <label className="label">Mata Pelajaran (Diampu di SSO)</label>
                  <Badge tone="primary">
                    Sesuai Penugasan SSO
                  </Badge>
                </div>
                {subjects.length === 0 ? (
                  <div className="alert alert-warning">
                    <Warning size={18} weight="duotone" className="mt-0.5 shrink-0" aria-hidden="true" />
                    <span>Akun Anda belum memiliki mata pelajaran pengampu yang diatur oleh Administrator di SSO / e-Rapor. Hubungi Administrator untuk mengatur penugasan mapel Anda.</span>
                  </div>
                ) : (
                  <select
                    value={subject}
                    onChange={(e) => {
                      const newSubj = e.target.value;
                      setSubject(newSubj);
                      const matched = subjects.find((s) => s.name === newSubj);
                      setSubjectCode(matched?.code || 'MAPEL');
                      const relevantClasses = getClassesForSubject(newSubj);
                      if (relevantClasses.length > 0 && !relevantClasses.some((c) => c.name === className)) {
                        setClassName(relevantClasses[0].name);
                      }
                    }}
                    className="select"
                  >
                    {subjects.map((s) => (
                      <option key={s.id || s.code} value={s.name}>
                        {s.name} ({s.code})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {['SEMESTER_UAS', 'SEMESTER_UTS', 'TKA'].includes(examCategory) ? (
                <div className="field">
                  <div className="flex items-center justify-between gap-2">
                    <label className="label">Target Jenjang Tingkat (Paralel)</label>
                    <Badge tone="success">
                      Koordinator Mapel
                    </Badge>
                  </div>
                  <select
                    value={targetGradeLevel}
                    onChange={(e) => setTargetGradeLevel(e.target.value)}
                    className="select"
                  >
                    <option value="7">Tingkat 7 (Semua Kelas 7)</option>
                    <option value="8">Tingkat 8 (Semua Kelas 8)</option>
                    <option value="9">Tingkat 9 (Semua Kelas 9)</option>
                  </select>
                  <p className="hint m-0">
                    Rombel terdaftar di SSO: <strong>{getParallelClassesForLevel(targetGradeLevel).map((c) => c.name).join(', ') || 'Belum ada rombel di SSO'}</strong>
                  </p>
                </div>
              ) : (
                <div className="field">
                  <label className="label">Target Kelas / Rombel</label>
                  <select
                    value={className}
                    onChange={(e) => setClassName(e.target.value)}
                    disabled={subjects.length === 0}
                    className="select"
                  >
                    {getClassesForSubject(subject).map((cls) => (
                      <option key={cls.id || cls.name} value={cls.name}>
                        Kelas {cls.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Jadwal Pelaksanaan */}
            <div className="kv-panel space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <label className="label flex items-center gap-1.5">
                  <CalendarBlank size={16} weight="duotone" aria-hidden="true" />
                  <span>Waktu Pelaksanaan Ujian:</span>
                </label>
                <span className="hint">Ujian dibuka otomatis pada jadwal ini</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Input
                  label="Tanggal Ujian"
                  type="date"
                  value={examDate}
                  onChange={(e) => setExamDate(e.target.value)}
                  required
                />

                <Input
                  label="Jam Mulai"
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  required
                />

                <Input
                  label="Batas Selesai / Deadline"
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Input
                label={['SEMESTER_UAS', 'SEMESTER_UTS', 'TKA'].includes(examCategory)
                  ? 'Token Masuk Serentak 1 Sekolah'
                  : 'Token Ujian'}
                type="text"
                placeholder="TOKEN"
                value={token}
                onChange={(e) => setToken(e.target.value.toUpperCase())}
                required
              />

              <div className="field">
                <label className="label">Durasi Pengerjaan</label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(e.target.value)}
                    min="10"
                    max="180"
                    className="input flex-1"
                    required
                  />
                  <span className="hint shrink-0">Menit</span>
                </div>
              </div>

              <div className="field">
                <label className="label">Toleransi Anti-Cheat</label>
                <select
                  value={maxViolations}
                  onChange={(e) => setMaxViolations(Number(e.target.value))}
                  className="select"
                >
                  <option value={1}>1x (Zero Tolerance - Ketat)</option>
                  <option value={2}>2x Pelanggaran</option>
                  <option value={3}>3x Pelanggaran (Standar)</option>
                </select>
              </div>
            </div>

            {/* PIN Buka Kunci Pengawas Acak Dinamis Sistem */}
            <div className="kv-panel space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <p className="label flex items-center gap-1.5 m-0">
                  <LockKey size={16} weight="duotone" aria-hidden="true" />
                  <span>PIN Buka Kunci Pengawas (Acak Dinamis Sistem):</span>
                </p>
                {['SEMESTER_UAS', 'SEMESTER_UTS', 'TKA'].includes(examCategory) && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setSupervisorPin(generateRandomPin(6))}
                    startIcon={<ArrowsClockwise size={14} weight="duotone" aria-hidden="true" />}
                    title="Buat PIN acak baru"
                  >
                    Acak Ulang PIN
                  </Button>
                )}
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <input
                  type="text"
                  value={supervisorPin}
                  onChange={(e) => setSupervisorPin(e.target.value.toUpperCase())}
                  className="input w-36 text-center shrink-0"
                  required
                />
                <p className="hint m-0">
                  PIN ini seragam satu sekolah untuk seluruh ruang ujian pada sesi ini. Pengawas dapat membukanya langsung di HP siswa tanpa perlu kata sandi statis.
                </p>
              </div>
            </div>

            {/* Opsi Pengacakan Soal & Jawaban per Siswa */}
            <div className="kv-panel space-y-3">
              <label className="label flex items-center gap-1.5">
                <ArrowsClockwise size={16} weight="duotone" aria-hidden="true" />
                <span>Pengacakan Soal &amp; Opsi Jawaban (Anti-Mencontek):</span>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <Tile tone="primary" className="!p-0">
                  <label className="flex items-start gap-3 w-full p-4 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={shuffleQuestions}
                      onChange={(e) => setShuffleQuestions(e.target.checked)}
                      className="mt-1 shrink-0"
                    />
                    <div className="flex-1">
                      <p className="list-title m-0">Acak Urutan Soal</p>
                      <p className="list-meta m-0">
                        Setiap siswa mendapat urutan nomor soal yang berbeda dari temannya (tetap konsisten jika refresh).
                      </p>
                    </div>
                  </label>
                </Tile>

                <Tile tone="info" className="!p-0">
                  <label className="flex items-start gap-3 w-full p-4 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={shuffleOptions}
                      onChange={(e) => setShuffleOptions(e.target.checked)}
                      className="mt-1 shrink-0"
                    />
                    <div className="flex-1">
                      <p className="list-title m-0">Acak Urutan Opsi Jawaban</p>
                      <p className="list-meta m-0">
                        Urutan pilihan A–E diacak unik per siswa untuk PG &amp; PG Kompleks tanpa mengubah akurasi kunci.
                      </p>
                    </div>
                  </label>
                </Tile>
              </div>
            </div>

            {/* Opsi Publikasi Skor & Lembar Jawaban ke Siswa */}
            <div className="kv-panel space-y-3">
              <label className="label flex items-center gap-1.5">
                <ClipboardText size={16} weight="duotone" aria-hidden="true" />
                <span>Publikasi Nilai &amp; Pembahasan ke Siswa:</span>
              </label>

              <div className="space-y-2.5">
                <Tile tone="success" className="!p-0">
                  <label className="flex items-start gap-3 w-full p-4 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showScoreToStudent}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setShowScoreToStudent(checked);
                        if (!checked) setShowAnswersToStudent(false);
                      }}
                      className="mt-1 shrink-0"
                    />
                    <div className="flex-1">
                      <p className="list-title m-0">Tampilkan Skor / Nilai Akhir ke Siswa</p>
                      <p className="list-meta m-0">
                        Jika dicentang, siswa akan langsung melihat jumlah soal benar dan skor akhir setelah menekan tombol Selesai Ujian.
                      </p>
                    </div>
                  </label>
                </Tile>

                <Tile tone="primary" className={`!p-0 ${showScoreToStudent ? '' : 'opacity-60'}`}>
                  <label className="flex items-start gap-3 w-full p-4 cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={!showScoreToStudent}
                      checked={showScoreToStudent && showAnswersToStudent}
                      onChange={(e) => setShowAnswersToStudent(e.target.checked)}
                      className="mt-1 shrink-0"
                    />
                    <div className="flex-1">
                      <p className="list-title m-0">Buka Lembar Jawaban &amp; Pembahasan</p>
                      <p className="list-meta m-0">
                        Jika dicentang, siswa dapat meninjau butir soal, jawaban yang telah dipilih, serta kunci jawaban yang benar setelah ujian selesai.
                      </p>
                    </div>
                  </label>
                </Tile>
              </div>
            </div>

            <div className="field">
              <label className="label">Petunjuk Pengerjaan (Opsional)</label>
              <textarea
                rows={3}
                placeholder="Instruksi tambahan bagi peserta sebelum memulai ujian..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="textarea"
              />
            </div>

            <div className="actions justify-end pt-4">
              <Button
                type="button"
                variant="secondary"
                size="md"
                className="w-full sm:w-auto"
                disabled={isSubmitting}
                onClick={() => {
                  setIsCreateModalOpen(false);
                  setIsEditModalOpen(false);
                }}
              >
                Batal
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="md"
                className="w-full sm:w-auto"
                loading={isSubmitting}
                disabled={isSubmitting || subjects.length === 0}
                endIcon={!editingExamId ? <ArrowRight size={16} weight="duotone" aria-hidden="true" /> : null}
              >
                {editingExamId ? 'Simpan Perubahan Jadwal' : 'Simpan & Lanjut Buat Butir Soal'}
              </Button>
            </div>
          </form>
        </Panel>
      </div>
    );
  }

  const resolveExamCat = (ex) => {
    const ch = resolveExamChannel(ex);
    return channelToCategory(ch);
  };

  // Guru biasa dapat melihat jadwal sesuai kanal (namun hanya mengelola soal reguler/UH miliknya; UAS/TKA/UTS dikelola Proktor/Admin)
  const scopedExams = canManageSchoolExams
    ? exams
    : exams;

  const uasCount = scopedExams.filter((e) => resolveExamCat(e) === 'SEMESTER_UAS').length;
  const utsCount = scopedExams.filter((e) => resolveExamCat(e) === 'SEMESTER_UTS').length;
  const tkaCount = scopedExams.filter((e) => resolveExamCat(e) === 'TKA').length;
  const regularCount = scopedExams.filter((e) => resolveExamCat(e) === 'REGULAR').length;

  const resolveExamGrade = (ex) => {
    if (!ex) return '';
    if (['7', '8', '9'].includes(String(ex.targetGradeLevel || '').trim())) {
      return String(ex.targetGradeLevel).trim();
    }
    const hay = `${ex.className || ''} ${ex.title || ''} ${ex.rawDescription || ''}`.toUpperCase();
    if (/(?:TINGKAT|TK\.?|KELAS)\s*(?:VIII|8)\b|\bVIII[-_\sA-Z0-9]|\b8[A-Z]\b|\[ASAS:8\]/.test(hay)) return '8';
    if (/(?:TINGKAT|TK\.?|KELAS)\s*(?:VII|7)\b|\bVII[-_\sA-Z0-9]|\b7[A-Z]\b|\[ASAS:7\]/.test(hay)) return '7';
    if (/(?:TINGKAT|TK\.?|KELAS)\s*(?:IX|9)\b|\bIX[-_\sA-Z0-9]|\b9[A-Z]\b|\[ASAS:9\]/.test(hay)) return '9';
    return '';
  };

  const effectiveExamTab = queryChannel
    ? channelToCategory(queryChannel)
    : (canManageSchoolExams ? (examFilterTab || 'REGULAR') : 'REGULAR');
  const currentChannelMeta = effectiveExamTab !== 'ALL' ? getChannelMeta(categoryToChannel(effectiveExamTab)) : null;

  const filteredExams = scopedExams.filter((ex) => {
    if (effectiveExamTab !== 'ALL' && resolveExamCat(ex) !== effectiveExamTab) return false;
    if (examGradeFilter !== 'ALL' && resolveExamGrade(ex) !== examGradeFilter) return false;
    return true;
  });

  const CHANNEL_TONE_MAP = {
    BELAJAR: 'primary',
    UTS: 'info',
    UAS: 'warning',
    TKA: 'success',
  };

  const renderCategoryBadge = (ex) => {
    const chMeta = getChannelMeta(ex);
    const lvl = ex.targetGradeLevel || '';
    const tone = CHANNEL_TONE_MAP[chMeta.key] || 'primary';
    return (
      <Badge tone={tone}>
        {chMeta.shortLabel}
        {lvl ? ` TK. ${lvl}` : ''}
        {chMeta.requiresProctor ? ' · Proktor' : ''}
      </Badge>
    );
  };

  return (
    <div className="page">
      {/* Page Header */}
      <PageHeader
        badge={currentChannelMeta ? currentChannelMeta.shortLabel : 'Manajemen CBT'}
        category="ujian"
        metaBadges={
          currentChannelMeta?.requiresProctor
            ? [{ label: 'Kanal Proktor + Akses Nilai', tone: 'warning' }]
            : []
        }
        title={currentChannelMeta ? currentChannelMeta.label : 'Bank Soal & 4 Kanal CBT'}
        keyword={currentChannelMeta ? currentChannelMeta.shortLabel : '4 Kanal CBT'}
        subtitle={
          currentChannelMeta
            ? currentChannelMeta.description
            : canManageSchoolExams
              ? 'Kelola kanal Spenspra Belajar (UH), Ujian UTS, Ujian UAS (Proktor), dan TKA (Proktor) terintegrasi SSO & e-Rapor.'
              : 'Kelola Ulangan Harian (Spenspra Belajar) untuk rombel yang Anda ampu, serta pantau jadwal UTS, UAS, dan TKA.'
        }
        actions={
          <Button
            variant="primary"
            size="md"
            onClick={handleOpenCreateModal}
            startIcon={<Plus size={16} weight="duotone" aria-hidden="true" />}
            className="w-full sm:w-auto shrink-0"
          >
            {currentChannelMeta ? `Buat ${currentChannelMeta.shortLabel}` : 'Buat Jadwal Ujian'}
          </Button>
        }
      />

      {/* Ringkasan Statistik Kanal CBT */}
      <section className="stats-grid" aria-label="Ringkasan jadwal per kanal CBT">
        <StatCard
          label="Spenspra Belajar (UH)"
          value={regularCount}
          hint="Ulangan harian guru mapel"
          tone="primary"
          loading={loading}
          icon={<Books size={24} weight="duotone" aria-hidden="true" />}
        />
        <StatCard
          label="UTS / ASTS"
          value={utsCount}
          hint="Asesmen tengah semester"
          tone="info"
          loading={loading}
          icon={<CalendarBlank size={24} weight="duotone" aria-hidden="true" />}
        />
        <StatCard
          label="UAS / ASAS · Proktor"
          value={uasCount}
          hint="Ujian akhir semester sekolah"
          tone="warning"
          loading={loading}
          icon={<Medal size={24} weight="duotone" aria-hidden="true" />}
        />
        <StatCard
          label="TKA · Proktor"
          value={tkaCount}
          hint="Tes kemampuan akademik"
          tone="success"
          loading={loading}
          icon={<GraduationCap size={24} weight="duotone" aria-hidden="true" />}
        />
      </section>

      {!canManageSchoolExams && (effectiveExamTab === 'SEMESTER_UAS' || effectiveExamTab === 'TKA' || effectiveExamTab === 'SEMESTER_UTS') && (
        <div className="alert alert-info flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <Info size={18} weight="duotone" className="shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              <strong>Informasi Kanal Sekolah:</strong> Pembuatan bank soal {currentChannelMeta?.label} dikelola oleh <strong>Guru Proktor / Koordinator</strong>. Anda tetap dapat membuat Ulangan Harian di kanal <strong>Spenspra Belajar (UH)</strong> atau memantau hasil di <strong>Live Monitoring</strong>.
            </span>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => handleSelectExamFilterTab('REGULAR')}
            className="shrink-0"
          >
            Buka Spenspra Belajar (UH)
          </Button>
        </div>
      )}

      {/* Filter Tabs Segmented Control & Grade Filter */}
      <Panel className="space-y-3">
        {!queryChannel && (
          <div className="tabs overflow-x-auto">
            <button
              type="button"
              onClick={() => handleSelectExamFilterTab('REGULAR')}
              className={`tab ${effectiveExamTab === 'REGULAR' ? 'is-active' : ''}`}
            >
              <Books size={16} weight="duotone" aria-hidden="true" />
              <span>Spenspra Belajar (UH)</span>
              <Badge tone="primary">{regularCount}</Badge>
            </button>

            <button
              type="button"
              onClick={() => handleSelectExamFilterTab('SEMESTER_UTS')}
              className={`tab ${effectiveExamTab === 'SEMESTER_UTS' ? 'is-active' : ''}`}
            >
              <CalendarBlank size={16} weight="duotone" aria-hidden="true" />
              <span>UTS / ASTS</span>
              <Badge tone="info">{utsCount}</Badge>
            </button>

            <button
              type="button"
              onClick={() => handleSelectExamFilterTab('SEMESTER_UAS')}
              className={`tab ${effectiveExamTab === 'SEMESTER_UAS' ? 'is-active' : ''}`}
            >
              <Medal size={16} weight="duotone" aria-hidden="true" />
              <span>UAS / ASAS · Proktor</span>
              <Badge tone="warning">{uasCount}</Badge>
            </button>

            <button
              type="button"
              onClick={() => handleSelectExamFilterTab('TKA')}
              className={`tab ${effectiveExamTab === 'TKA' ? 'is-active' : ''}`}
            >
              <GraduationCap size={16} weight="duotone" aria-hidden="true" />
              <span>TKA · Proktor</span>
              <Badge tone="success">{tkaCount}</Badge>
            </button>
          </div>
        )}

        {/* Filter Tingkat Kelas (Kelas 7, 8, 9) */}
        <div className="toolbar">
          <span className="label mr-1">Filter Kelas:</span>
          {[
            { key: 'ALL', label: 'Semua Kelas' },
            { key: '7', label: 'Kelas 7' },
            { key: '8', label: 'Kelas 8' },
            { key: '9', label: 'Kelas 9' },
          ].map((g) => {
            const active = examGradeFilter === g.key;
            const cnt = g.key === 'ALL'
              ? scopedExams.filter((ex) => effectiveExamTab === 'ALL' || resolveExamCat(ex) === effectiveExamTab).length
              : scopedExams.filter((ex) => (effectiveExamTab === 'ALL' || resolveExamCat(ex) === effectiveExamTab) && resolveExamGrade(ex) === g.key).length;
            return (
              <button
                key={g.key}
                type="button"
                onClick={() => setExamGradeFilter(g.key)}
                className={`tab ${active ? 'is-active' : ''}`}
              >
                <span>{g.label}</span>
                <Badge tone={active ? 'primary' : 'info'}>{cnt}</Badge>
              </button>
            );
          })}
        </div>
      </Panel>

      {/* MOBILE & TABLET VIEW (< lg): Clean Responsive Panels without text collisions */}
      <div className="lg:hidden space-y-4">
        {loading ? (
          <Panel>
            <Tile tone="primary" className="text-center py-8">
              <div className="flex flex-col items-center justify-center gap-2">
                <span className="spinner" aria-hidden="true" />
                <p className="hint m-0">Memuat daftar ujian...</p>
              </div>
            </Tile>
          </Panel>
        ) : filteredExams.length === 0 ? (
          <Panel>
            <Tile tone="primary" className="text-center py-8 space-y-3">
              <div className="flex justify-center">
                <span className="tile__icon">
                  <BookOpen size={24} weight="duotone" aria-hidden="true" />
                </span>
              </div>
              <div className="space-y-1 max-w-sm mx-auto">
                <p className="list-title m-0">Belum Ada Jadwal Ujian CBT</p>
                <p className="hint m-0">
                  Klik tombol &ldquo;Buat Jadwal Ujian&rdquo; di atas untuk membuat sesi ujian baru.
                </p>
              </div>
            </Tile>
          </Panel>
        ) : (
          filteredExams.map((ex) => {
            const currentStatus = getExamStatus(ex);
            const isUas = resolveExamCat(ex) !== 'REGULAR' || ex.isCoordinatorExam || Boolean(ex.targetGradeLevel);
            const examDateStr = ex.scheduledDate || (ex.startDateTime ? ex.startDateTime.split('T')[0] : '');
            const chMeta = getChannelMeta(ex);
            const channelTone = CHANNEL_TONE_MAP[chMeta.key] || 'primary';

            return (
              <Panel key={ex.id} className="space-y-4">
                {/* Top bar: Category Badge + Status Pill */}
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  {renderCategoryBadge(ex)}

                  {currentStatus === 'ACTIVE' ? (
                    <Badge tone="success">Sedang Berlangsung</Badge>
                  ) : currentStatus === 'UPCOMING' ? (
                    <Badge tone="warning">Akan Datang</Badge>
                  ) : (
                    <Badge tone="info">Selesai</Badge>
                  )}
                </div>

                {/* Title & Subject/Class */}
                <div className="space-y-1">
                  <h3 className="card-title m-0">
                    {ex.title}
                  </h3>
                  <div className="flex flex-wrap items-center gap-2 list-meta">
                    <Badge tone="primary">{ex.subject}</Badge>
                    <span>•</span>
                    <span>
                      {isUas ? `Semua Rombel Tk. ${ex.targetGradeLevel}` : `Kelas ${ex.className}`}
                    </span>
                  </div>
                  {ex.description && (
                    <p className="hint line-clamp-2 pt-0.5 m-0">
                      {ex.description}
                    </p>
                  )}
                </div>

                {/* 2-Column Info Box: Jadwal & Token/PIN */}
                <Tile tone={channelTone} className="grid grid-cols-1 sm:grid-cols-2 gap-3 !p-3.5">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-1.5 list-title">
                      <CalendarBlank size={15} weight="duotone" aria-hidden="true" />
                      <span className="whitespace-nowrap">{formatDateDisplay(examDateStr)}</span>
                    </div>
                    <div className="flex items-center gap-1.5 list-meta">
                      <Clock size={15} weight="duotone" aria-hidden="true" />
                      <span className="whitespace-nowrap">{ex.startTime || '08:00'} - {ex.endTime || '09:30'} WIB</span>
                      <Badge tone={channelTone}>
                        {ex.durationMinutes || 90} Mnt
                      </Badge>
                    </div>
                  </div>

                  <div className="flex flex-wrap sm:flex-col sm:items-end justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="hint">Token</span>
                      <Badge tone="primary" className="select-all">
                        {ex.token}
                      </Badge>
                    </div>
                    {ex.supervisorPin && (
                      <div className="flex items-center gap-1.5">
                        <span className="hint">PIN</span>
                        <Badge tone="success" className="select-all">
                          {ex.supervisorPin}
                        </Badge>
                      </div>
                    )}
                  </div>
                </Tile>

                {/* Action Buttons Footer */}
                <div className="actions pt-1">
                  {currentStatus !== 'ACTIVE' ? (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      loading={activatingExamId === ex.id}
                      onClick={() => handleStartExamNow(ex)}
                      startIcon={<Play size={14} weight="duotone" aria-hidden="true" />}
                      className="flex-1"
                    >
                      {activatingExamId === ex.id ? 'Mengaktifkan...' : 'Aktifkan'}
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      onClick={() => handleEndExamNow(ex)}
                      startIcon={<XCircle size={14} weight="duotone" aria-hidden="true" />}
                      className="flex-1"
                    >
                      Tutup Sesi
                    </Button>
                  )}

                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => handleOpenQuestionEditor(ex)}
                    startIcon={<PencilSimple size={14} weight="duotone" aria-hidden="true" />}
                    className="flex-1"
                  >
                    Kelola Soal
                  </Button>

                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => router.push('/guru/monitoring')}
                    startIcon={<ClipboardText size={15} weight="duotone" aria-hidden="true" />}
                  >
                    Hasil
                  </Button>

                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => handleOpenEditModal(ex)}
                    className="btn-icon shrink-0"
                    aria-label="Edit Jadwal & Konfigurasi"
                    title="Edit Jadwal & Konfigurasi"
                  >
                    <PencilSimple size={15} weight="duotone" aria-hidden="true" />
                  </Button>

                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    onClick={() => handleDeleteExam(ex.id, ex.title)}
                    className="btn-icon shrink-0"
                    aria-label="Hapus Ujian"
                    title="Hapus Ujian"
                  >
                    <Trash size={15} weight="duotone" aria-hidden="true" />
                  </Button>
                </div>
              </Panel>
            );
          })
        )}
      </div>

      {/* DESKTOP VIEW (>= lg): Balanced 5-Column Exam Table with Zero Text Collisions */}
      <div className="hidden lg:block table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Sesi Ujian &amp; Sasaran</th>
              <th>Jadwal &amp; Waktu</th>
              <th>Akses CBT</th>
              <th>Status</th>
              <th className="text-right">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={5}>
                  <Tile tone="primary" className="text-center py-8 my-2">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <span className="spinner" aria-hidden="true" />
                      <p className="hint m-0">Memuat daftar ujian...</p>
                    </div>
                  </Tile>
                </td>
              </tr>
            ) : filteredExams.length === 0 ? (
              <tr>
                <td colSpan={5}>
                  <Tile tone="primary" className="text-center py-8 my-2 space-y-3">
                    <div className="flex justify-center">
                      <span className="tile__icon">
                        <BookOpen size={24} weight="duotone" aria-hidden="true" />
                      </span>
                    </div>
                    <div className="space-y-1 max-w-sm mx-auto">
                      <p className="list-title m-0">Belum Ada Jadwal Ujian CBT</p>
                      <p className="hint m-0">
                        Klik tombol &ldquo;Buat Jadwal Ujian&rdquo; di atas untuk membuat sesi ujian baru.
                      </p>
                    </div>
                  </Tile>
                </td>
              </tr>
            ) : (
              filteredExams.map((ex) => {
                const currentStatus = getExamStatus(ex);
                const isUas = resolveExamCat(ex) !== 'REGULAR' || ex.isCoordinatorExam || Boolean(ex.targetGradeLevel);
                const examDateStr = ex.scheduledDate || (ex.startDateTime ? ex.startDateTime.split('T')[0] : '');

                return (
                  <tr key={ex.id} className="is-hover">
                    {/* 1. Sesi Ujian & Sasaran */}
                    <td className="max-w-75">
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {renderCategoryBadge(ex)}
                          <Badge tone="primary">{ex.subject}</Badge>
                          <span className="list-meta">•</span>
                          <span className="list-meta whitespace-nowrap">
                            {isUas ? `Semua Rombel Tk. ${ex.targetGradeLevel}` : `Kelas ${ex.className}`}
                          </span>
                        </div>

                        <div className="list-title truncate" title={ex.title}>
                          {ex.title}
                        </div>

                        {ex.description && (
                          <p className="hint truncate max-w-70 m-0" title={ex.description}>
                            {ex.description}
                          </p>
                        )}
                      </div>
                    </td>

                    {/* 2. Jadwal & Waktu */}
                    <td className="whitespace-nowrap">
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5 list-title">
                          <CalendarBlank size={15} weight="duotone" aria-hidden="true" />
                          <span>{formatDateDisplay(examDateStr)}</span>
                        </div>
                        <div className="flex items-center gap-1.5 list-meta">
                          <Clock size={15} weight="duotone" aria-hidden="true" />
                          <span>{ex.startTime || '08:00'} - {ex.endTime || '09:30'} WIB</span>
                          <Badge tone="info">
                            {ex.durationMinutes || 90} Mnt
                          </Badge>
                        </div>
                      </div>
                    </td>

                    {/* 3. Akses CBT */}
                    <td className="whitespace-nowrap">
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5">
                          <span className="hint w-10">Token</span>
                          <Badge tone="primary" className="select-all">
                            {ex.token}
                          </Badge>
                        </div>
                        {ex.supervisorPin && (
                          <div className="flex items-center gap-1.5">
                            <span className="hint w-10">PIN</span>
                            <Badge tone="success" className="select-all">
                              {ex.supervisorPin}
                            </Badge>
                          </div>
                        )}
                      </div>
                    </td>

                    {/* 4. Status Badge (Single Line, Non-Wrapping) */}
                    <td className="whitespace-nowrap">
                      {currentStatus === 'ACTIVE' ? (
                        <Badge tone="success">Sedang Berlangsung</Badge>
                      ) : currentStatus === 'UPCOMING' ? (
                        <Badge tone="warning">Akan Datang</Badge>
                      ) : (
                        <Badge tone="info">Selesai</Badge>
                      )}
                    </td>

                    {/* 5. Aksi */}
                    <td className="text-right whitespace-nowrap">
                      <div className="actions justify-end">
                        {currentStatus !== 'ACTIVE' ? (
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            loading={activatingExamId === ex.id}
                            onClick={() => handleStartExamNow(ex)}
                            startIcon={<Play size={14} weight="duotone" aria-hidden="true" />}
                            className="shrink-0"
                            title="Aktifkan & buka sesi ujian sekarang untuk siswa"
                          >
                            {activatingExamId === ex.id ? 'Mengaktifkan...' : 'Aktifkan'}
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            variant="danger"
                            size="sm"
                            onClick={() => handleEndExamNow(ex)}
                            startIcon={<XCircle size={14} weight="duotone" aria-hidden="true" />}
                            className="shrink-0"
                            title="Tutup & selesaikan sesi ujian sekarang"
                          >
                            Tutup
                          </Button>
                        )}

                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => handleOpenQuestionEditor(ex)}
                          startIcon={<PencilSimple size={14} weight="duotone" aria-hidden="true" />}
                          className="shrink-0"
                          title="Kelola Butir Soal"
                        >
                          Kelola Soal
                        </Button>

                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => router.push('/guru/monitoring')}
                          startIcon={<ClipboardText size={14} weight="duotone" aria-hidden="true" />}
                          className="shrink-0"
                          title="Lihat hasil pengerjaan & lembar jawaban siswa"
                        >
                          Hasil
                        </Button>

                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => handleOpenEditModal(ex)}
                          className="btn-icon shrink-0"
                          aria-label="Edit Jadwal & Konfigurasi"
                          title="Edit Jadwal & Konfigurasi"
                        >
                          <PencilSimple size={14} weight="duotone" aria-hidden="true" />
                        </Button>

                        <Button
                          type="button"
                          variant="danger"
                          size="sm"
                          onClick={() => handleDeleteExam(ex.id, ex.title)}
                          className="btn-icon shrink-0"
                          aria-label="Hapus Ujian"
                          title="Hapus Ujian"
                        >
                          <Trash size={14} weight="duotone" aria-hidden="true" />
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
      {/* Confirmation Modal */}
      <ConfirmModal
        {...confirmModal}
        onCancel={() => setConfirmModal((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
}

export default function TeacherExamsManagementPage() {
  return (
    <Suspense
      fallback={
        <div className="page">
          <Panel>
            <Tile tone="primary" className="text-center py-8">
              <p className="list-meta m-0">Memuat manajemen kanal CBT...</p>
            </Tile>
          </Panel>
        </div>
      }
    >
      <TeacherExamsManagementContent />
    </Suspense>
  );
}
