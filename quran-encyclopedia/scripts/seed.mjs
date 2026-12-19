/**
 * بناء قاعدة بيانات الموسوعة القرآنية المصورة
 * ------------------------------------------------
 * - قراءة بيانات السور والآيات (صفحة/جزء/ركن/منزل/سجدة) من المصادر الدقيقة
 * - قراءة نص القرآن العثماني (حفص)
 * - فحص الأصول المصورة recursively: صور الآيات (بما فيها المجلدات المتداخلة)،
 *   النسخ البديلة، أغلفة السور بأربعة مقاسات، المشاهد السينمائية
 * - حساب المؤشرات (كلمات/حروف/متوسطات) ونِسب التغطية
 * - إنشاء فهرس بحث نصي FTS5 بعد التطبيع العربي
 *
 * الاستخدام: node scripts/seed.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { normalizeArabic, countWords, countLetters } from './normalize.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..'); // جذر المستودع
const APP = path.resolve(__dirname, '..'); // مجلد المنظومة
const SOURCES = path.join(APP, 'data', 'sources');
const DB_PATH = path.join(APP, 'data', 'encyclopedia.db');

/* ------------------------------------------------------------------ */
/* خريطة مجلدات صور الآيات (QuranImages) إلى أرقام السور              */
/* ------------------------------------------------------------------ */
const QURAN_IMAGES_DIR = {
  1: 'alfatiha', 2: 'baqarah', 3: 'aaliimraan', 4: 'annisaa', 5: 'almaaida',
  6: 'alanaam', 7: 'alaraaf', 8: 'alanfaal', 9: 'attawba', 10: 'yunus',
  11: 'hud', 12: 'yusuf', 13: 'arraad', 14: 'ibrahim', 15: 'alhijr',
  16: 'annahl', 17: 'alisraa', 18: 'alkahf', 19: 'maryam', 20: 'taahaa',
  21: 'alanbiyaa', 22: 'alhajj', 23: 'almuminoon', 24: 'annoor', 25: 'alfurqaan',
  26: 'ashshuaraa', 27: 'annaml', 28: 'alqasas', 29: 'alankaboot', 30: 'arroom',
  31: 'luqman', 32: 'assajda', 33: 'alahzaab', 34: 'saba', 35: 'fatir',
  36: 'yasin', 37: 'assaaffaat', 38: 'sad', 39: 'azzumar', 40: 'ghafir',
  41: 'fussilat', 42: 'ashshura', 43: 'azzukhruf', 44: 'aldukhan', 45: 'aljathiya',
  46: 'alahqaf', 47: 'muhammad', 48: 'alfath', 49: 'alhujurat', 50: 'qaaf',
  51: 'adhdhaariyat', 52: 'attur', 53: 'annajm', 54: 'alqamar', 55: 'alrahman',
  56: 'alwaaqia', 57: 'alhadid', 58: 'almujaadila', 59: 'alhashr', 60: 'almumtahana',
  61: 'assaff', 62: 'aljumua', 63: 'almunaafiqoon', 64: 'attaghaabun', 65: 'attalaaq',
  66: 'attahrim', 67: 'almulk', 68: 'alqalam', 69: 'alhaqqah', 70: 'almaarij',
  71: 'nuh', 72: 'aljinn', 73: 'almuzzammil', 74: 'muddaththir', 75: 'alqiyamah',
  76: 'alinsan', 77: 'almursalat', 78: 'annaba', 79: 'annaaziaat', 80: 'abasa',
  81: 'attakwir', 82: 'alinfitaar', 83: 'almutaffifin', 84: 'alinshiqaaq', 85: 'alburooj',
  86: 'attaariq', 87: 'alalaa', 88: 'alghaashiya', 89: 'alfajr', 90: 'albalad',
  91: 'ashshams', 92: 'allail', 93: 'addhuhaa', 94: 'ashsharh', 95: 'attin',
  96: 'alalaq', 97: 'alqadr', 98: 'albayyina', 99: 'azzalzala', 100: 'alaadiyaat',
  101: 'alqaaria', 102: 'attakaathur', 103: 'alasr', 104: 'alhumaza', 105: 'alfil',
  106: 'alquraish', 107: 'almaaun', 108: 'alkawthar', 109: 'alkaafiroon', 110: 'annasr',
  111: 'almasad', 112: 'alikhlaas', 113: 'alfalaq', 114: 'annaas',
};

const SUAR_DIR = path.join(ROOT, 'suar-images');
const Q3D_16 = path.join(ROOT, 'quran3d', '16x9');
const Q3D_9 = path.join(ROOT, 'quran3d', '9x16');
const QIMG = path.join(ROOT, 'QuranImages');

const log = (...a) => console.log('•', ...a);

/* ------------------------------ أدوات ------------------------------ */

/**
 * الاسم للعرض: بلا ضبط، مع تصحيح الصور الهمزية وحروف المدّ
 * (محو التشكيل مع إبقاء الألف والياء والتاء المربوطة سليمة)
 */
function displayForm(original) {
  let s = original;
  // 1) ا + سطر مدّ → آ ، ثم ل + شدّة → لَل (لَيْل مثلاً)
  s = s.replace(/\u0627\u0670/g, 'آ');
  s = s.replace(/\u0644\u0651/g, 'لل');
  // 2) سطر مدّ: قبل ياء → علامة قصر (تُحذف ويُصحَّح ما بعدها)؛ وإلا → ألف
  s = s.replace(/\u0670(?=[\u064A\u0649])/g, '');                     // حٰي → حي  ثم ي→ى أدناه
  s = s.replace(/\u0670/g, 'ا');                                      // رٰن → ران
  // 3) صور الهمزة: ل (+سكون) + ألف بهمز → لأ ، وألف بكسرة → إ
  s = s.replace(/\u0644(?:\u0652)?\u0627\u064E/g, 'لأ');
  s = s.replace(/\u0627\u0650/g, 'إ');
  // 4) ياء أصلية في آخر الكلمة بعد حذف المدّ → ألف مقصورة
  s = s.replace(/(.)\u064A$/u, '$1ى').replace(/([^ ])\u064A(?=[ ]|$)/g, '$1ى');
  // 5) حذف بقية الضبط والعلامات
  s = s
    .replace(/[\u064B-\u065F\u06D6-\u06ED\u08D3-\u08FF\u06DF-\u06E9]/g, '')
    .replace(/\u0640/g, '')
    .replace(/[\uFD3E\uFD3F\u061C\u200F\u200E\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^س\s*و\s*ر\s*ة\s*/, '')
    .trim();
  return s;
}

/** تصحيحات أسماء يصعب اشتقاقها آليًا من الرسم العثماني */
const NAME_OVERRIDES = {
  34: 'سبأ',
  36: 'يس',
  78: 'النبأ',
  82: 'الانفطار',
  84: 'الانشقاق',
};

/** مسح مجلد صورة سورة بشكل متداخل (بما فيه المجلدات الفرعية) */
function scanAyahImages(dir) {
  const entries = [];
  const walk = (d, rel, depth) => {
    for (const f of fs.readdirSync(d)) {
      const fp = path.join(d, f);
      const st = fs.statSync(fp);
      if (st.isDirectory()) {
        if (depth < 2) walk(fp, rel ? `${rel}/${f}` : f, depth + 1);
      } else {
        entries.push({ rel: rel ? `${rel}/${f}` : f, bytes: st.size, depth });
      }
    }
  };
  walk(dir, '', 0);

  // الأعمق أولًا للأولوية: الملفات السطحية هي الأساسية
  entries.sort((a, b) => a.depth - b.depth || a.rel.localeCompare(b.rel, 'en', { numeric: true }));

  const primary = new Map(); // ayah -> entry
  const extras = [];
  for (const e of entries) {
    const base = e.rel.split('/').pop();
    const m = /^(\d+)\.jpg$/.exec(base);
    if (m) {
      const n = Number(m[1]);
      if (!primary.has(n)) primary.set(n, e);
      else extras.push({ ...e, kind: e.depth > 0 ? 'alternate_image' : 'duplicate' });
    } else if (/^hb-/.test(base)) extras.push({ ...e, kind: 'extra_image' });
    else if (/\.zip$/i.test(base)) extras.push({ ...e, kind: 'archive' });
    else extras.push({ ...e, kind: 'other' });
  }
  return { primary, extras };
}

const round = (n, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

/* ------------------------------ مصادر ------------------------------ */
log('قراءة المصادر الدقيقة...');
const info = JSON.parse(fs.readFileSync(path.join(SOURCES, 'info.min.json'), 'utf8'));
const uthmani = JSON.parse(
  fs.readFileSync(path.join(SOURCES, 'quran-uthmani.min.json'), 'utf8')
).quran;

if (info.chapters.length !== 114) throw new Error('عدد السور ليس 114');
if (uthmani.length !== 6236) throw new Error('عدد الآيات في النص ليس 6236');

const textMap = new Map(uthmani.map((v) => [`${v.chapter}:${v.verse}`, v.text]));

const suarDirs = fs.readdirSync(SUAR_DIR).filter((d) => /^\d{3}_/.test(d));
const files16 = fs.readdirSync(Q3D_16);
const files9 = fs.readdirSync(Q3D_9);

/* ------------------------ إنشاء قاعدة البيانات --------------------- */
log('إنشاء قاعدة البيانات:', path.relative(ROOT, DB_PATH));
for (const suffix of ['', '-wal', '-shm']) {
  const p = DB_PATH + suffix;
  if (fs.existsSync(p)) fs.unlinkSync(p);
}
const db = new DatabaseSync(DB_PATH);
db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
PRAGMA foreign_keys = OFF;
PRAGMA temp_store = MEMORY;
PRAGMA cache_size = -64000;

CREATE TABLE surahs (
  id              INTEGER PRIMARY KEY,
  name_ar         TEXT NOT NULL,          -- الاسم بالرسم العثماني مع الضبط
  name_short      TEXT NOT NULL,          -- الاسم للعرض (بلا ضبط، محفوظة الهمزات)
  name_search     TEXT NOT NULL,          -- الاسم مطبَّعًا للبحث
  name_en         TEXT NOT NULL,
  english_name    TEXT NOT NULL,
  revelation      TEXT NOT NULL,
  revelation_ar   TEXT NOT NULL,
  ayah_count      INTEGER NOT NULL,
  start_page      INTEGER NOT NULL,
  end_page        INTEGER NOT NULL,
  start_juz       INTEGER NOT NULL,
  end_juz         INTEGER NOT NULL,
  start_manzil    INTEGER NOT NULL,
  end_manzil      INTEGER NOT NULL,
  ruku_count      INTEGER NOT NULL,
  sajda_count     INTEGER NOT NULL,
  words           INTEGER NOT NULL,
  letters         INTEGER NOT NULL,
  chars           INTEGER NOT NULL,
  avg_ayah_words  REAL NOT NULL,
  longest_ayah    INTEGER,
  longest_words   INTEGER,
  shortest_ayah   INTEGER,
  shortest_words  INTEGER,
  images_found    INTEGER NOT NULL DEFAULT 0,
  images_missing  INTEGER NOT NULL DEFAULT 0,
  extra_images    INTEGER NOT NULL DEFAULT 0,
  image_coverage  REAL NOT NULL DEFAULT 0,
  image_bytes     INTEGER NOT NULL DEFAULT 0,
  suar_variants   TEXT NOT NULL DEFAULT '[]',
  suar_bytes      INTEGER NOT NULL DEFAULT 0,
  has_3d_16x9     INTEGER NOT NULL DEFAULT 0,
  has_3d_9x16     INTEGER NOT NULL DEFAULT 0,
  image_dir       TEXT NOT NULL,
  suar_dir        TEXT,
  missing_list    TEXT
);

CREATE TABLE ayahs (
  surah_id    INTEGER NOT NULL,
  ayah        INTEGER NOT NULL,
  text        TEXT NOT NULL,
  text_norm   TEXT NOT NULL,
  page        INTEGER NOT NULL,
  juz         INTEGER NOT NULL,
  manzil      INTEGER NOT NULL,
  ruku        INTEGER NOT NULL,
  line        INTEGER,
  sajda       INTEGER NOT NULL DEFAULT 0,
  words       INTEGER NOT NULL,
  letters     INTEGER NOT NULL,
  has_image   INTEGER NOT NULL DEFAULT 0,
  image_path  TEXT,
  image_bytes INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (surah_id, ayah),
  FOREIGN KEY (surah_id) REFERENCES surahs(id)
);

CREATE TABLE assets (
  kind     TEXT NOT NULL,
  surah_id INTEGER,
  path     TEXT NOT NULL,
  bytes    INTEGER NOT NULL,
  PRIMARY KEY (kind, path)
);

CREATE TABLE juz_ranges (
  juz         INTEGER PRIMARY KEY,
  start_surah INTEGER NOT NULL, start_ayah INTEGER NOT NULL,
  end_surah   INTEGER NOT NULL, end_ayah   INTEGER NOT NULL,
  ayahs       INTEGER NOT NULL
);

CREATE TABLE page_ranges (
  page        INTEGER PRIMARY KEY,
  start_surah INTEGER NOT NULL, start_ayah INTEGER NOT NULL,
  end_surah   INTEGER NOT NULL, end_ayah   INTEGER NOT NULL
);

CREATE VIRTUAL TABLE ayahs_fts USING fts5(
  text_norm,
  surah UNINDEXED,
  ayah UNINDEXED,
  tokenize = 'unicode61 remove_diacritics 2'
);

CREATE INDEX idx_ayahs_page ON ayahs(page);
CREATE INDEX idx_ayahs_juz  ON ayahs(juz);
CREATE INDEX idx_ayahs_image ON ayahs(has_image);
`);

const insertSurah = db.prepare(`
INSERT INTO surahs VALUES (
  @id,@name_ar,@name_short,@name_search,@name_en,@english_name,@revelation,@revelation_ar,
  @ayah_count,@start_page,@end_page,@start_juz,@end_juz,@start_manzil,@end_manzil,
  @ruku_count,@sajda_count,@words,@letters,@chars,@avg_ayah_words,
  @longest_ayah,@longest_words,@shortest_ayah,@shortest_words,
  @images_found,@images_missing,@extra_images,@image_coverage,@image_bytes,
  @suar_variants,@suar_bytes,@has_3d_16x9,@has_3d_9x16,@image_dir,@suar_dir,@missing_list
)`);
const insertAyah = db.prepare(`
INSERT INTO ayahs VALUES (
  @surah_id,@ayah,@text,@text_norm,@page,@juz,@manzil,@ruku,@line,@sajda,
  @words,@letters,@has_image,@image_path,@image_bytes
)`);
const insertFts = db.prepare(
  'INSERT INTO ayahs_fts(rowid, text_norm, surah, ayah) VALUES (?,?,?,?)'
);
const insertAsset = db.prepare('INSERT INTO assets VALUES (?,?,?,?)');

/* ------------------------- تعبئة البيانات -------------------------- */
log('تعبئة السور والآيات وفحص الأصول المصورة...');
const summary = {
  ayahs: 0, words: 0, letters: 0,
  imageFiles: 0, imageBytes: 0,
  byKind: {}, missingAyahs: [],
};
const bump = (kind, bytes) => {
  summary.byKind[kind] = summary.byKind[kind] || { files: 0, bytes: 0 };
  summary.byKind[kind].files += 1;
  summary.byKind[kind].bytes += bytes;
};

db.exec('BEGIN');
let ftsRowid = 0;

for (const ch of info.chapters) {
  const id = ch.chapter;
  const dirName = QURAN_IMAGES_DIR[id];
  if (!dirName) throw new Error(`لا يوجد مجلد صور للسورة ${id}`);
  const imgDir = path.join(QIMG, dirName);
  const { primary, extras } = scanAyahImages(imgDir);

  // أغلفة السورة بأربعة مقاسات
  const suarName = suarDirs.find((d) => d.startsWith(String(id).padStart(3, '0') + '_'));
  const suarVariants = [];
  let suarBytes = 0;
  if (suarName) {
    for (const f of fs.readdirSync(path.join(SUAR_DIR, suarName))) {
      suarBytes += fs.statSync(path.join(SUAR_DIR, suarName, f)).size;
      const mm = /_(16x9|1x1|4x5|9x16)\.jpg$/.exec(f);
      if (mm) suarVariants.push(mm[1]);
    }
  }
  const p16 = files16.find((f) => f.startsWith(String(id).padStart(3, '0') + '_') && f.endsWith('_16x9.jpg'));
  const p9 = files9.find((f) => f.startsWith(String(id).padStart(3, '0') + '_') && f.endsWith('_9x16.jpg'));

  let words = 0, letters = 0, chars = 0;
  let imagesFound = 0, imageBytes = 0;
  const missing = [];
  let longestAyah = 1, longestWords = -1;
  let shortestAyah = 1, shortestWords = Infinity;
  const rukus = new Set();
  let sajdas = 0;

  const first = ch.verses[0];
  const last = ch.verses[ch.verses.length - 1];

  for (const v of ch.verses) {
    const raw = textMap.get(`${id}:${v.verse}`);
    if (!raw) throw new Error(`النص ناقص: ${id}:${v.verse}`);
    const norm = normalizeArabic(raw);
    const w = countWords(norm);
    const l = countLetters(norm);
    words += w; letters += l; chars += raw.length;
    if (w > longestWords) { longestWords = w; longestAyah = v.verse; }
    if (w < shortestWords) { shortestWords = w; shortestAyah = v.verse; }
    rukus.add(v.ruku);
    if (v.sajda) sajdas += 1;

    const img = primary.get(v.verse);
    if (img) {
      imagesFound += 1;
      imageBytes += img.bytes;
      bump('ayah_image', img.bytes);
      insertAsset.run('ayah_image', id, `QuranImages/${dirName}/${img.rel}`, img.bytes);
    } else {
      missing.push(v.verse);
    }

    insertAyah.run({
      surah_id: id, ayah: v.verse, text: raw, text_norm: norm,
      page: v.page, juz: v.juz, manzil: v.manzil, ruku: v.ruku, line: v.line,
      sajda: v.sajda ? 1 : 0, words: w, letters: l,
      has_image: img ? 1 : 0,
      image_path: img ? `quran/${dirName}/${img.rel}` : null,
      image_bytes: img ? img.bytes : 0,
    });
    insertFts.run(++ftsRowid, norm, id, v.verse);

    summary.ayahs += 1;
    summary.words += w;
    summary.letters += l;
  }

  // الأصول الإضافية (نسخ بديلة/ملفات/أرشيفات)
  let extraCount = 0;
  for (const e of extras) {
    extraCount += 1;
    bump(e.kind, e.bytes);
    insertAsset.run(e.kind, id, `QuranImages/${dirName}/${e.rel}`, e.bytes);
  }

  // أغلفة السور والمشاهد السينمائية
  if (suarName) {
    for (const f of fs.readdirSync(path.join(SUAR_DIR, suarName))) {
      const b = fs.statSync(path.join(SUAR_DIR, suarName, f)).size;
      bump('surah_cover', b);
      insertAsset.run('surah_cover', id, `suar-images/${suarName}/${f}`, b);
    }
  }
  if (p16) {
    const b = fs.statSync(path.join(Q3D_16, p16)).size;
    bump('scene_16x9', b);
    insertAsset.run('scene_16x9', id, `quran3d/16x9/${p16}`, b);
  }
  if (p9) {
    const b = fs.statSync(path.join(Q3D_9, p9)).size;
    bump('scene_9x16', b);
    insertAsset.run('scene_9x16', id, `quran3d/9x16/${p9}`, b);
  }

  summary.imageFiles += imagesFound;
  summary.imageBytes += imageBytes;
  if (missing.length) summary.missingAyahs.push({ surah: id, missing });

  const nameShort = NAME_OVERRIDES[id] || displayForm(ch.arabicname);
  insertSurah.run({
    id,
    name_ar: ch.arabicname,
    name_short: nameShort,
    name_search: normalizeArabic(nameShort),
    name_en: ch.name,
    english_name: ch.englishname,
    revelation: ch.revelation,
    revelation_ar: ch.revelation === 'Mecca' ? 'مكية' : 'مدنية',
    ayah_count: ch.verses.length,
    start_page: first.page, end_page: last.page,
    start_juz: first.juz, end_juz: last.juz,
    start_manzil: first.manzil, end_manzil: last.manzil,
    ruku_count: rukus.size, sajda_count: sajdas,
    words, letters, chars,
    avg_ayah_words: round(words / ch.verses.length),
    longest_ayah: longestAyah, longest_words: longestWords,
    shortest_ayah: shortestAyah, shortest_words: shortestWords === Infinity ? 0 : shortestWords,
    images_found: imagesFound,
    images_missing: missing.length,
    extra_images: extraCount,
    image_coverage: round((imagesFound / ch.verses.length) * 100),
    image_bytes: imageBytes,
    suar_variants: JSON.stringify(suarVariants.sort()),
    suar_bytes: suarBytes,
    has_3d_16x9: p16 ? 1 : 0,
    has_3d_9x16: p9 ? 1 : 0,
    image_dir: dirName,
    suar_dir: suarName || null,
    missing_list: missing.length ? JSON.stringify(missing) : null,
  });
}

/* --------------------- جداول الأجزاء والصفحات ---------------------- */
const insertJuz = db.prepare('INSERT INTO juz_ranges VALUES (?,?,?,?,?,?)');
const perJuz = new Map();
for (const ch of info.chapters)
  for (const v of ch.verses) perJuz.set(v.juz, (perJuz.get(v.juz) || 0) + 1);
for (const j of info.juzs.references)
  insertJuz.run(j.juz, j.start.chapter, j.start.verse, j.end.chapter, j.end.verse, perJuz.get(j.juz) || 0);

const insertPage = db.prepare('INSERT INTO page_ranges VALUES (?,?,?,?,?)');
for (const p of info.pages.references)
  insertPage.run(p.page, p.start.chapter, p.start.verse, p.end.chapter, p.end.verse);

/* ------------------- ملفات المراجعة والتغليف العام ------------------ */
for (const f of fs.readdirSync(path.join(ROOT, 'quran3d'))) {
  const fp = path.join(ROOT, 'quran3d', f);
  if (fs.statSync(fp).isFile()) {
    const kind = f.endsWith('.mp4') ? 'video' : f.includes('contact_sheet') ? 'sheet' : 'review';
    const b = fs.statSync(fp).size;
    bump(kind, b);
    insertAsset.run(kind, null, `quran3d/${f}`, b);
  }
}

db.exec('COMMIT');
log('الفهرس النصي (FTS5)...');
db.exec("INSERT INTO ayahs_fts(ayahs_fts) VALUES('optimize')");
db.exec('ANALYZE');

/* -------------------------- التحقق النهائي ------------------------- */
const checks = [];
const one = (q) => Object.values(db.prepare(q).get())[0];
const fkErrors = db.prepare('PRAGMA foreign_key_check').all().length;

checks.push(['عدد السور', one('SELECT COUNT(*) FROM surahs'), 114]);
checks.push(['عدد الآيات', one('SELECT COUNT(*) FROM ayahs'), 6236]);
checks.push(['صور الآيات (تغطية كاملة)', summary.imageFiles, 6236]);
checks.push(['سور بلا صور', summary.missingAyahs.length, 0]);
checks.push(['سجلات البحث', one('SELECT COUNT(*) FROM ayahs_fts'), 6236]);
checks.push(['الأجزاء', one('SELECT COUNT(*) FROM juz_ranges'), 30]);
checks.push(['الصفحات', one('SELECT COUNT(*) FROM page_ranges'), 604]);
checks.push(['أسماء العرض فارغة', one("SELECT COUNT(*) FROM surahs WHERE name_short='' OR name_search=''"), 0]);
checks.push(['نزاعات المفاتيح الأجنبية', fkErrors, 0]);
checks.push(['الآيات بلا نص', one("SELECT COUNT(*) FROM ayahs WHERE text=''"), 0]);

let failed = 0;
for (const [label, got, want] of checks) {
  const ok = String(got) === String(want);
  if (!ok) failed += 1;
  console.log(`  ${ok ? '✔' : '✘'} ${label}: ${got}${ok ? '' : ` (متوقع ${want})`}`);
}

const dbBytes = fs.statSync(DB_PATH).size;
const kindLine = Object.entries(summary.byKind)
  .map(([k, v]) => `${k}=${v.files}`)
  .join(' · ');
console.log('\n== ملخص البناء ==');
console.log(`  الآيات: ${summary.ayahs} | الكلمات: ${summary.words} | الحروف: ${summary.letters}`);
console.log(`  صور الآيات الأساسية: ${summary.imageFiles} (${(summary.imageBytes / 1e6).toFixed(1)} م.ب)`);
console.log(`  الأصول حسب النوع: ${kindLine}`);
console.log(`  حجم قاعدة البيانات: ${(dbBytes / 1e6).toFixed(2)} م.ب`);
if (summary.missingAyahs.length)
  console.log('  ⚠ سور ناقصة:', summary.missingAyahs.map((m) => `${m.surah}:${m.missing.length}`).join('، '));
console.log(failed ? `\n⚠ فشل ${failed} فحص` : '\n✔ كل فحوصات الدقة ناجحة');

db.close();
process.exit(failed ? 1 : 0);
