/**
 * تطبيع النص العربي للبحث الدقيق وإحصاءات الحروف والكلمات
 * (يُستخدم في بناء القاعدة وفي خادم البحث لتطابق النتائج)
 */

// تشكيل + علامات الضبط القرآنية + علامات الرسم (ۖۗۘۙ۩۝...)
const TASHKEEL =
  /[\u064B-\u065F\u0670\u06D6-\u06ED\u08D3-\u08FF\u06DF-\u06E8\u06E9]/g;
const TATWEEL = /\u0640/g;
// توحيد صور الألف والياء والتاء المربوطة والهمزات
const ALEF = /[\u0622\u0623\u0625\u0671\u0672\u0673\u0675\u0627]/g;
const YAA = /[\u0649\u06CC\u06D0]/g;
const WAW = /[\u0624]/g;
const YAA_HAMZA = /[\u0626]/g;
const TA_MARBUTA = /\u0629/g;
const ORNATE = /[\uFD3E\uFD3F\u061C\u200F\u200E\uFEFF]/g;

/** تطبيع نص للبحث/المطابقة (بلا تشكيل، بتوحيد الألف والياء...) */
export function normalizeArabic(input) {
  if (!input) return '';
  return String(input)
    .replace(TASHKEEL, '')
    .replace(TATWEEL, '')
    .replace(ALEF, 'ا')
    .replace(YAA, 'ي')
    .replace(WAW, 'و')
    .replace(YAA_HAMZA, 'ي')
    .replace(TA_MARBUTA, 'ه')
    .replace(ORNATE, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** عدد الكلمات (حسب المسافات بعد التطبيع) */
export function countWords(normalized) {
  if (!normalized) return 0;
  return normalized.split(' ').filter(Boolean).length;
}

/** عدد الحروف (حروف عربية فقط، بلا مسافات وبلا علامات) */
export function countLetters(normalized) {
  if (!normalized) return 0;
  const onlyLetters = normalized.replace(/[^\u0621-\u064A]/g, '');
  return onlyLetters.length;
}

/** تحويل استعلام حرفي إلى استعلام FTS5 بأمان */
export function toFtsQuery(normalizedQuery) {
  const tokens = normalizedQuery
    .split(' ')
    .map((t) => t.replace(/["'*^]/g, '').trim())
    .filter(Boolean)
    .slice(0, 12);
  if (!tokens.length) return '';
  return tokens.map((t) => `"${t}"*`).join(' AND ');
}
