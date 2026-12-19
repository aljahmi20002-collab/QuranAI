/**
 * إبراز نتائج البحث داخل النص الأصلي رغم التطبيع
 * (يبني خريطة بين محارف النص المُطبَّع ومحارفه الأصلية)
 */

function classify(ch) {
  // علامات تُحذف
  if (/[\u064B-\u065F\u0670\u06D6-\u06ED\u08D3-\u08FF\u06DF-\u06E9]/.test(ch)) return { op: 'drop' };
  if (ch === '\u0640') return { op: 'drop' }; // تطويل
  if (/[\u0622\u0623\u0625\u0671\u0672\u0673\u0675\u0627]/.test(ch)) return { op: 'map', to: 'ا' };
  if (/[\u0649\u06CC\u06D0]/.test(ch)) return { op: 'map', to: 'ي' };
  if (ch === '\u0624') return { op: 'map', to: 'و' };
  if (ch === '\u0626') return { op: 'map', to: 'ي' };
  if (ch === '\u0629') return { op: 'map', to: 'ه' };
  if (/[\uFD3E\uFD3F\u061C\u200F\u200E\uFEFF]/.test(ch)) return { op: 'drop' };
  if (/\s/.test(ch)) return { op: 'space' };
  return { op: 'keep' };
}

/** تطبيع مع حفظ خريطة المواقع: norm[i] = موضع المحرف الأصلي */
export function normalizeWithMap(input) {
  const s = String(input || '');
  let out = '';
  const map = [];
  let pendingSpace = false;
  let started = false;
  for (let i = 0; i < s.length; i++) {
    const { op, to } = classify(s[i]);
    if (op === 'drop') continue;
    if (op === 'space') {
      if (started) pendingSpace = true;
      continue;
    }
    if (pendingSpace) {
      out += ' ';
      map.push(i); // موضع أول مسافة طردية
      pendingSpace = false;
    }
    out += op === 'map' ? to : s[i];
    map.push(i);
    started = true;
  }
  return { norm: out, map };
}

const escapeRe = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * تقسيم النص إلى أجزاء: [{t, hit}]
 * يبرز أول ظهور لكل رمز من رموز الاستعلام (بعد التطبيع)
 */
export function highlightParts(original, query) {
  const { norm, map } = normalizeWithMap(original);
  const tokens = String(query || '')
    .trim()
    .split(/\s+/)
    .map((t) => t.replace(/["'*^]/g, ''))
    .filter(Boolean)
    .slice(0, 8);
  if (!tokens.length || !norm) return [{ t: original, hit: false }];

  const ranges = [];
  for (const tok of tokens) {
    const i = norm.indexOf(tok);
    if (i < 0) continue;
    const start = map[i];
    const end = map[i + tok.length - 1] + 1;
    ranges.push([start, Math.min(end, original.length)]);
  }
  if (!ranges.length) return [{ t: original, hit: false }];
  ranges.sort((a, b) => a[0] - b[0]);

  // دمج التداخل
  const merged = [];
  for (const r of ranges) {
    const last = merged[merged.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else merged.push([...r]);
  }

  const parts = [];
  let pos = 0;
  for (const [s, e] of merged) {
    if (s > pos) parts.push({ t: original.slice(pos, s), hit: false });
    parts.push({ t: original.slice(s, e), hit: true });
    pos = e;
  }
  if (pos < original.length) parts.push({ t: original.slice(pos), hit: false });
  return parts;
}

/** أرقام هندية (عربية) لعرض أرقام الآيات */
export const toArabicDigits = (n) =>
  String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);
