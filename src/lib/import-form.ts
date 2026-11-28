import { POSITIONS, type PositionKey } from "./constants.ts";
import { normalizeSaudiPhone, toLatinDigits } from "./phone.ts";

export interface ParsedPlayer {
  fullName: string;
  birthYear: number;
  position: PositionKey;
  guardianPhone: string; // +9665XXXXXXXX
}

export interface ParseError {
  line: number; // رقم السطر (يبدأ من 1)
  text: string;
  reason: string;
}

// كلمات المراكز كما يكتبها الناس، مع الكلمات القريبة
const POSITION_ALIASES: Array<[PositionKey, string[]]> = [
  ["GOALKEEPER", ["حارس", "حارس مرمى", "قول", "قولكيبر"]],
  ["FULLBACK", ["ظهير", "ظهير أيمن", "ظهير ايمن", "ظهير أيسر", "ظهير ايسر"]],
  ["DEFENDER", ["مدافع", "دفاع", "قلب دفاع", "ليبرو"]],
  ["WINGER", ["جناح", "جناح أيمن", "جناح ايمن", "جناح أيسر", "جناح ايسر"]],
  ["MIDFIELDER", ["وسط", "خط وسط", "محور", "صانع ألعاب", "صانع العاب", "ارتكاز"]],
  ["FORWARD", ["مهاجم", "هجوم", "رأس حربة", "راس حربة", "هداف"]],
];

function normalizeArabic(s: string): string {
  return s.trim().replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/\s+/g, " ");
}

export function parsePosition(text: string): PositionKey | null {
  const t = normalizeArabic(text);
  for (const [key, aliases] of POSITION_ALIASES) {
    if (aliases.some((a) => t === normalizeArabic(a) || t.startsWith(normalizeArabic(a)))) return key;
  }
  // اسم المركز الرسمي
  for (const [key, label] of Object.entries(POSITIONS) as [PositionKey, string][]) {
    if (t.startsWith(normalizeArabic(label))) return key;
  }
  return null;
}

/**
 * يحلل نص قائمة اللاعبين من قوقل فورم.
 * الصيغة: سطر لكل لاعب — «الاسم الثلاثي – سنة الميلاد – المركز – جوال ولي الأمر»
 * يقبل الفواصل: – — - | ، ,
 */
export function parsePlayersText(text: string): { players: ParsedPlayer[]; errors: ParseError[] } {
  const players: ParsedPlayer[] = [];
  const errors: ParseError[] = [];

  const lines = text.split(/\r?\n/);
  lines.forEach((raw, idx) => {
    const line = toLatinDigits(raw).trim();
    if (!line) return;

    const parts = line
      .split(/\s*[–—|،,]\s*|\s+-\s+/)
      .map((p) => p.trim())
      .filter(Boolean);

    if (parts.length < 4) {
      errors.push({ line: idx + 1, text: raw, reason: "السطر ناقص: المطلوب الاسم والسنة والمركز والجوال" });
      return;
    }

    const [fullName, yearText, positionText, phoneText] = parts;
    const birthYear = Number(yearText);
    if (!Number.isInteger(birthYear) || birthYear < 1990 || birthYear > 2025) {
      errors.push({ line: idx + 1, text: raw, reason: "سنة الميلاد غير صحيحة" });
      return;
    }
    const position = parsePosition(positionText);
    if (!position) {
      errors.push({ line: idx + 1, text: raw, reason: `المركز غير معروف: ${positionText}` });
      return;
    }
    const guardianPhone = normalizeSaudiPhone(phoneText);
    if (!guardianPhone) {
      errors.push({ line: idx + 1, text: raw, reason: "جوال ولي الأمر غير صحيح" });
      return;
    }
    if (fullName.split(" ").filter(Boolean).length < 2) {
      errors.push({ line: idx + 1, text: raw, reason: "اكتب الاسم الثلاثي" });
      return;
    }
    players.push({ fullName, birthYear, position, guardianPhone });
  });

  return { players, errors };
}
