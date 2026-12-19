/**
 * خادم الموسوعة القرآنية المصورة
 * --------------------------------
 * - واجهات REST دقيقة للوحات المعلوماتية والتقارير (/api)
 * - خدمة الأصول المصورة من مستودع الصور مع حماية المسارات (/img)
 * - تقديم واجهة React المبنية (client/dist) وبدائلها التلقائية (SPA)
 * - تدابير أمان: helmet + تحديد المعدل + منع تسلل المسارات + تخزين مؤقت
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import { DatabaseSync } from 'node:sqlite';
import { normalizeArabic, toFtsQuery } from './normalize.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(__dirname, '..');
const ROOT = path.resolve(APP, '..'); // جذر المستودع (صور القرآن)
const DIST = path.join(APP, 'client', 'dist');
const DB_PATH = path.join(APP, 'data', 'encyclopedia.db');
const PORT = Number(process.env.PORT || 3001);

if (!fs.existsSync(DB_PATH)) {
  console.error('✖ قاعدة البيانات غير مبنية — شغّل أولاً: npm run seed');
  process.exit(1);
}

/* --------------------------- قاعدة البيانات ------------------------- */
const db = new DatabaseSync(DB_PATH, { readOnly: true });
db.exec('PRAGMA temp_store = MEMORY');

const all = (sql, params = {}) => db.prepare(sql).all(params);
const one = (sql, params = {}) => db.prepare(sql).get(params);
const scalar = (sql, params = {}) => {
  const row = db.prepare(sql).get(params);
  return row ? Object.values(row)[0] : null;
};

const MB = 1024 * 1024;
const round = (n, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

/* ---------------------------- المؤشرات ------------------------------ */
function globalStats() {
  const quran = {
    surahs: scalar('SELECT COUNT(*) c FROM surahs'),
    ayahs: scalar('SELECT COUNT(*) c FROM ayahs'),
    words: scalar('SELECT SUM(words) c FROM surahs'),
    letters: scalar('SELECT SUM(letters) c FROM surahs'),
    chars: scalar('SELECT SUM(chars) c FROM surahs'),
    juz: scalar('SELECT COUNT(*) c FROM juz_ranges'),
    pages: scalar('SELECT COUNT(*) c FROM page_ranges'),
    rukus: scalar('SELECT COUNT(*) c FROM juz_ranges') && scalar(
      'SELECT MAX(ruku) c FROM ayahs'
    ),
    sajdas: scalar('SELECT SUM(sajda_count) c FROM surahs'),
    manzils: scalar('SELECT MAX(manzil) c FROM ayahs'),
    meccaSurahs: scalar("SELECT COUNT(*) c FROM surahs WHERE revelation='Mecca'"),
    madinaSurahs: scalar("SELECT COUNT(*) c FROM surahs WHERE revelation='Madina'"),
    meccaAyahs: scalar("SELECT SUM(ayah_count) c FROM surahs WHERE revelation='Mecca'"),
    madinaAyahs: scalar("SELECT SUM(ayah_count) c FROM surahs WHERE revelation='Madina'"),
    firstRevelation: "SELECT 'مكية' AS x", // تُحسب أدناه
  };
  quran.rukus = scalar('SELECT COUNT(DISTINCT ruku) c FROM ayahs');
  delete quran.firstRevelation;

  const images = {
    found: scalar('SELECT SUM(images_found) c FROM surahs'),
    expected: quran.ayahs,
    extra: scalar('SELECT SUM(extra_images) c FROM surahs'),
    missing: scalar('SELECT SUM(images_missing) c FROM surahs'),
    bytes: scalar('SELECT SUM(image_bytes) c FROM surahs'),
  };
  images.coverage = round((images.found / images.expected) * 100, 2);

  const covers = {
    variants: scalar(
      `SELECT COALESCE(SUM(
         LENGTH(suar_variants) - LENGTH(REPLACE(suar_variants, ',', ''))
         + CASE WHEN suar_variants = '[]' THEN 0 ELSE 1 END), 0) c FROM surahs`
    ),
    expected: quran.surahs * 4,
    bytes: scalar('SELECT SUM(suar_bytes) c FROM surahs'),
  };
  covers.coverage = round((covers.variants / covers.expected) * 100, 2);

  const scenes = {
    w16x9: scalar('SELECT SUM(has_3d_16x9) c FROM surahs'),
    h9x16: scalar('SELECT SUM(has_3d_9x16) c FROM surahs'),
    extras: scalar("SELECT COUNT(*) c FROM assets WHERE kind IN ('sheet','video','review')"),
    extrasBytes: scalar("SELECT COALESCE(SUM(bytes),0) c FROM assets WHERE kind IN ('sheet','video','review')"),
  };

  const text = {
    avgAyahWords: round(quran.words / quran.ayahs, 2),
    avgAyahLetters: round(quran.letters / quran.ayahs, 2),
    longest: one(
      'SELECT surah_id s, ayah a, words w FROM ayahs ORDER BY words DESC, surah_id ASC LIMIT 1'
    ),
    shortest: one(
      'SELECT surah_id s, ayah a, words w FROM ayahs WHERE words > 0 ORDER BY words ASC, surah_id ASC LIMIT 1'
    ),
    mostWordsSurah: one('SELECT id, name_short, words FROM surahs ORDER BY words DESC LIMIT 1'),
    mostAyahsSurah: one('SELECT id, name_short, ayah_count FROM surahs ORDER BY ayah_count DESC LIMIT 1'),
    shortestSurah: one('SELECT id, name_short, ayah_count FROM surahs ORDER BY ayah_count ASC LIMIT 1'),
  };

  const dbBytes = fs.statSync(DB_PATH).size;
  const storage = {
    dbBytes,
    imagesBytes: images.bytes,
    coversBytes: covers.bytes,
    scenesBytes: scalar("SELECT COALESCE(SUM(bytes),0) c FROM assets WHERE kind IN ('scene_16x9','scene_9x16')"),
    extrasBytes: scenes.extrasBytes,
  };
  storage.totalBytes =
    storage.dbBytes + storage.imagesBytes + storage.coversBytes +
    storage.scenesBytes + storage.extrasBytes;

  return { quran, images, covers, scenes, text, storage };
}

function chartDatasets() {
  const perSurah = all(`
    SELECT id, name_short name, name_ar, ayah_count ayahs, words, letters,
           images_found images, image_coverage coverage, revelation,
           start_juz juz, start_page page, extra_images extra,
           LENGTH(suar_variants) - LENGTH(REPLACE(suar_variants, ',', '')) + CASE WHEN suar_variants = '[]' THEN 0 ELSE 1 END AS covers
    FROM surahs ORDER BY id`);
  for (const r of perSurah) r.covers = Math.min(4, r.covers);

  const perJuz = all(`
    SELECT juz AS j, start_surah s1, start_ayah a1, end_surah s2, end_ayah a2, ayahs
    FROM juz_ranges ORDER BY juz`).map((r) => ({
    juz: r.j,
    s1: r.s1, a1: r.a1, s2: r.s2, a2: r.a2, ayahs: r.ayahs,
    words: scalar(
      'SELECT COALESCE(SUM(words),0) w FROM ayahs WHERE juz = @j',
      { j: r.j }
    ),
    images: scalar(
      'SELECT COALESCE(SUM(has_image),0) w FROM ayahs WHERE juz = @j',
      { j: r.j }
    ),
  }));

  const perManzil = all(`
    SELECT manzil m, COUNT(*) ayahs, SUM(words) words, SUM(has_image) images,
           COUNT(DISTINCT surah_id) surahs
    FROM ayahs GROUP BY manzil ORDER BY manzil`);

  const revelation = all(`
    SELECT revelation_ar name, COUNT(*) surahs, SUM(ayah_count) ayahs,
           SUM(words) words, SUM(images_found) images
    FROM surahs GROUP BY revelation_ar ORDER BY revelation_ar DESC`);

  const pages = all(`
    SELECT page, COUNT(*) ayahs FROM ayahs GROUP BY page ORDER BY page`);

  return { perSurah, perJuz, perManzil, revelation, pages };
}

/* ------------------------------ التطبيق ---------------------------- */
const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use(
  helmet({
    contentSecurityPolicy: false, // تُضبط يدويًا أدناه لملفات الواجهة
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);
app.use(compression());
app.use(
  '/api',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 3000,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
  })
);
app.use(express.json({ limit: '32kb' }));

// رؤوس أمان مخصصة
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (req.path.startsWith('/api')) res.setHeader('Cache-Control', 'no-store');
  next();
});

/* ------------------------------- API -------------------------------- */
const api = express.Router();

api.get('/health', (req, res) => {
  res.json({ ok: true, service: 'quran-encyclopedia', version: '1.0.0' });
});

api.get('/stats', (req, res) => {
  res.json({
    ...globalStats(),
    charts: chartDatasets(),
    generatedAt: new Date().toISOString(),
  });
});

api.get('/surahs', (req, res) => {
  const { sort = 'id', order = 'asc', revelation, q, incomplete } = req.query;
  const sortMap = {
    id: 'id', ayahs: 'ayah_count', words: 'words', letters: 'letters',
    coverage: 'image_coverage', name: 'name_short', juz: 'start_juz',
    page: 'start_page', images: 'images_found',
  };
  const col = sortMap[sort] || 'id';
  const dir = String(order).toLowerCase() === 'desc' ? 'DESC' : 'ASC';
  const where = [];
  const params = {};
  if (revelation === 'mecca' || revelation === 'madina') {
    where.push('revelation = @rev');
    params.rev = revelation === 'mecca' ? 'Mecca' : 'Madina';
  }
  if (q) {
    where.push('(name_search LIKE @q OR name_en LIKE @q OR id = @qid)');
    params.q = `%${normalizeArabic(String(q))}%`;
    params.qid = Number(q) || -1;
  }
  if (incomplete === '1') where.push('images_missing > 0');
  const sql = `
    SELECT id, name_ar, name_short, name_search, name_en, english_name, revelation, revelation_ar,
           ayah_count, words, letters, avg_ayah_words, start_page, end_page,
           start_juz, end_juz, ruku_count, sajda_count, images_found, images_missing,
           extra_images, image_coverage, has_3d_16x9, has_3d_9x16, suar_variants,
           image_dir, suar_dir, missing_list
    FROM surahs
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY ${col} ${dir}`;
  res.json(all(sql, params));
});

api.get('/surahs/:id(\\d+)', (req, res) => {
  const id = Number(req.params.id);
  const surah = one('SELECT * FROM surahs WHERE id = @id', { id });
  if (!surah) return res.status(404).json({ error: 'سورة غير موجودة' });
  surah.suar_variants = JSON.parse(surah.suar_variants || '[]');
  surah.missing_list = surah.missing_list ? JSON.parse(surah.missing_list) : [];

  const perAyah = all(
    `SELECT ayah, words, letters, page, juz, ruku, sajda, has_image
     FROM ayahs WHERE surah_id = @id ORDER BY ayah`,
    { id }
  );
  const pages = [...new Set(perAyah.map((a) => a.page))];
  const juzs = [...new Set(perAyah.map((a) => a.juz))];

  // روابط الأصول الرقمية لهذه السورة (جاهزة للعرض)
  const assetFiles = { scene16x9: null, scene9x16: null, covers: [] };
  for (const a of all('SELECT kind, path, bytes FROM assets WHERE surah_id = @id', { id })) {
    if (a.kind === 'scene_16x9') assetFiles.scene16x9 = `/img/scene/${a.path.split('/').pop()}`;
    else if (a.kind === 'scene_9x16') assetFiles.scene9x16 = `/img/scene9/${a.path.split('/').pop()}`;
    else if (a.kind === 'surah_cover') {
      const parts = a.path.split('/'); // suar-images/<dir>/<file>
      assetFiles.covers.push({
        file: parts[2],
        variant: /_(16x9|1x1|4x5|9x16)\.jpg$/.exec(parts[2])?.[1] || 'unknown',
        url: `/img/suar/${parts[1]}/${parts[2]}`,
        bytes: a.bytes,
      });
    }
  }

  res.json({
    surah,
    charts: { perAyah },
    files: assetFiles,
    span: {
      pages: [pages[0], pages[pages.length - 1]],
      pagesCount: pages.length,
      juz: [juzs[0], juzs[juzs.length - 1]],
      juzCount: juzs.length,
    },
    assets: {
      ayahImages: surah.images_found,
      expected: surah.ayah_count,
      extra: surah.extra_images,
      covers: surah.suar_variants,
      scene16x9: !!surah.has_3d_16x9,
      scene9x16: !!surah.has_3d_9x16,
      bytes: surah.image_bytes + surah.suar_bytes,
    },
  });
});

api.get('/surahs/:id(\\d+)/ayahs', (req, res) => {
  const id = Number(req.params.id);
  const surah = one('SELECT id, name_short, image_dir FROM surahs WHERE id = @id', { id });
  if (!surah) return res.status(404).json({ error: 'سورة غير موجودة' });
  const rows = all(
    `SELECT ayah, text, page, juz, manzil, ruku, sajda, words, letters,
            has_image, image_path, image_bytes
     FROM ayahs WHERE surah_id = @id ORDER BY ayah`,
    { id }
  );
  res.json({ surah: { id: surah.id, name: surah.name_short }, ayahs: rows });
});

api.get('/search', (req, res) => {
  const qRaw = String(req.query.q || '').trim();
  const limit = Math.min(Number(req.query.limit) || 30, 100);
  const surahFilter = Number(req.query.surah) || 0;
  if (!qRaw) return res.status(400).json({ error: 'أدخل نص البحث' });

  const started = process.hrtime.bigint();
  const norm = normalizeArabic(qRaw);
  const fts = toFtsQuery(norm);
  let results = [];
  let mode = 'fts';

  if (fts) {
    const ftsParams = { q: fts, limit };
    if (surahFilter) {
      ftsParams.sid = surahFilter;
    }
    try {
      results = all(
        `SELECT a.surah_id surah, s.name_short name, s.name_ar, a.ayah, a.text,
                a.page, a.juz, a.has_image
         FROM ayahs_fts f
         JOIN ayahs a ON a.surah_id = f.surah AND a.ayah = f.ayah
         JOIN surahs s ON s.id = a.surah_id
         WHERE ayahs_fts MATCH @q ${surahFilter ? 'AND a.surah_id = @sid' : ''}
         ORDER BY rank, a.surah_id, a.ayah
         LIMIT @limit`,
        ftsParams
      );
    } catch {
      mode = 'like';
    }
  }
  if (!results.length) {
    mode = 'like';
    const likeParams = { q: `%${norm}%`, limit };
    if (surahFilter) likeParams.sid = surahFilter;
    results = all(
      `SELECT surah_id surah, (SELECT name_short FROM surahs WHERE id = surah_id) name,
              (SELECT name_ar FROM surahs WHERE id = surah_id) name_ar,
              ayah, text, page, juz, has_image
       FROM ayahs
       WHERE text_norm LIKE @q ${surahFilter ? 'AND surah_id = @sid' : ''}
       ORDER BY surah_id, ayah LIMIT @limit`,
      likeParams
    );
  }

  // إبراز المطابقة في النص الأصلي (تقريبي عبر المطابقة الجزئية)
  const tookMs = Number(process.hrtime.bigint() - started) / 1e6;
  res.json({
    query: qRaw,
    normalized: norm,
    mode,
    count: results.length,
    tookMs: round(tookMs, 2),
    results,
  });
});

api.get('/juz', (req, res) => {
  res.json(
    all(`
      SELECT juz AS j, start_surah s1, start_ayah a1, end_surah s2, end_ayah a2, ayahs,
             (SELECT COALESCE(SUM(words),0) FROM ayahs a WHERE a.juz = juz_ranges.juz) words,
             (SELECT COALESCE(SUM(has_image),0) FROM ayahs a WHERE a.juz = juz_ranges.juz) images
      FROM juz_ranges ORDER BY juz`)
  );
});

api.get('/assets', (req, res) => {
  const byKind = all(`
    SELECT kind, COUNT(*) files, COALESCE(SUM(bytes),0) bytes
    FROM assets GROUP BY kind ORDER BY kind`);
  const misc = all(`
    SELECT path, bytes FROM assets
    WHERE kind IN ('sheet','video','review') ORDER BY path`);
  res.json({ byKind, misc });
});

/* ---------------------------- التقارير ------------------------------ */
const reports = express.Router();

function coverageRows() {
  return all(`
    SELECT id, name_short, name_ar, revelation_ar, ayah_count,
           images_found, images_missing, image_coverage, extra_images,
           suar_variants, has_3d_16x9, has_3d_9x16, missing_list
    FROM surahs ORDER BY image_coverage ASC, id`);
}

reports.get('/coverage', (req, res) => {
  const rows = coverageRows().map((r) => ({
    ...r,
    suar_variants: JSON.parse(r.suar_variants || '[]').length,
    missing_list: r.missing_list ? JSON.parse(r.missing_list) : [],
    complete: r.images_missing === 0,
  }));
  const summary = {
    surahs: rows.length,
    complete: rows.filter((r) => r.complete).length,
    incomplete: rows.filter((r) => !r.complete).length,
    totalAyahs: rows.reduce((s, r) => s + r.ayah_count, 0),
    totalImages: rows.reduce((s, r) => s + r.images_found, 0),
    totalMissing: rows.reduce((s, r) => s + r.images_missing, 0),
    totalExtra: rows.reduce((s, r) => s + r.extra_images, 0),
    coverage: round(
      (rows.reduce((s, r) => s + r.images_found, 0) /
        rows.reduce((s, r) => s + r.ayah_count, 0)) * 100, 2
    ),
  };
  res.json({ summary, rows });
});

reports.get('/indicators', (req, res) => {
  const rows = all(`
    SELECT id, name_short, name_ar, revelation_ar, ayah_count, words, letters,
           avg_ayah_words, longest_ayah, longest_words, shortest_ayah, shortest_words,
           start_page, end_page, start_juz, end_juz, ruku_count, sajda_count,
           images_found, images_missing, image_coverage, extra_images
    FROM surahs ORDER BY id`);
  res.json({
    summary: globalStats(),
    rows,
  });
});

/* تصدير CSV (بترميز UTF-8 BOM ليعمل بأتمتة الملفات) */
function toCsv(rows, columns) {
  const esc = (v) => {
    if (v == null) return '';
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const head = columns.map((c) => esc(c.label)).join(',');
  const body = rows
    .map((r) => columns.map((c) => esc(typeof c.get === 'function' ? c.get(r) : r[c.key])).join(','))
    .join('\n');
  return '\ufeff' + head + '\n' + body + '\n';
}

const download = (filename) => (req, res, next) => {
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  next();
};

const coverageCols = [
  { key: 'id', label: 'رقم السورة' },
  { key: 'name_short', label: 'الاسم' },
  { key: 'revelation_ar', label: 'النوع' },
  { key: 'ayah_count', label: 'عدد الآيات' },
  { key: 'images_found', label: 'الصور المتاحة' },
  { key: 'images_missing', label: 'الصور الناقصة' },
  { key: 'image_coverage', label: 'نسبة التغطية %' },
  { key: 'extra_images', label: 'صور إضافية' },
  { get: (r) => JSON.parse(r.suar_variants || '[]').length, label: 'أغلفة المقاسات' },
  { get: (r) => (r.has_3d_16x9 ? 'نعم' : 'لا'), label: 'مشهد 16:9' },
  { get: (r) => (r.has_3d_9x16 ? 'نعم' : 'لا'), label: 'مشهد 9:16' },
  { get: (r) => (r.missing_list ? JSON.parse(r.missing_list).join(' ') : ''), label: 'أرقام الناقص' },
];

const indicatorCols = [
  { key: 'id', label: 'رقم السورة' },
  { key: 'name_short', label: 'الاسم' },
  { key: 'revelation_ar', label: 'مكية/مدنية' },
  { key: 'ayah_count', label: 'الآيات' },
  { key: 'words', label: 'الكلمات' },
  { key: 'letters', label: 'الحروف' },
  { key: 'avg_ayah_words', label: 'متوسط كلمات الآية' },
  { key: 'longest_ayah', label: 'أطول آية (رقم)' },
  { key: 'longest_words', label: 'أطول آية (كلمات)' },
  { key: 'shortest_ayah', label: 'أقصر آية (رقم)' },
  { key: 'shortest_words', label: 'أقصر آية (كلمات)' },
  { key: 'start_page', label: 'صفحة البداية' },
  { key: 'end_page', label: 'صفحة النهاية' },
  { key: 'start_juz', label: 'جزء البداية' },
  { key: 'end_juz', label: 'جزء النهاية' },
  { key: 'ruku_count', label: 'الأركان' },
  { key: 'sajda_count', label: 'السجود' },
  { key: 'images_found', label: 'صور الآيات' },
  { key: 'images_missing', label: 'الناقص' },
  { key: 'image_coverage', label: 'التغطية %' },
];

reports.get(
  '/coverage.csv',
  download('quran-coverage-report.csv'),
  (req, res) => res.send(toCsv(coverageRows(), coverageCols))
);
reports.get('/indicators.csv', download('quran-indicators-report.csv'), (req, res) =>
  res.send(
    toCsv(
      all('SELECT * FROM surahs ORDER BY id'),
      indicatorCols
    )
  )
);
reports.get('/indicators.json', (req, res) => {
  res.setHeader('Content-Disposition', 'attachment; filename="quran-indicators.json"');
  res.json({ generatedAt: new Date().toISOString(), ...globalStats(),
    rows: all('SELECT * FROM surahs ORDER BY id') });
});

app.use('/api/reports', reports);
app.use('/api', api);

/* --------------------------- خدمة الصور ----------------------------- */
const IMAGE_ROOTS = {
  quran: path.join(ROOT, 'QuranImages'),
  suar: path.join(ROOT, 'suar-images'),
  scene: path.join(ROOT, 'quran3d', '16x9'),
  scene9: path.join(ROOT, 'quran3d', '9x16'),
  misc: path.join(ROOT, 'quran3d'),
};

app.get('/img/:root/:dir/:file', serveImage);
app.get('/img/:root/:file', serveImage);
// مسارات متداخلة (مثل صور مجلد فرعي): /img/quran/alaraaf/alaraaf/45.jpg
app.get(/^\/img\/[^/]+\/.+$/, serveImageWildcard);

function splitImageReq(rootKey, rel) {
  const base = IMAGE_ROOTS[rootKey];
  if (!base) return null;
  if (rel.includes('\0')) return null;
  const abs = path.resolve(base, rel);
  if (abs !== base && !abs.startsWith(base + path.sep)) return null;
  return abs;
}

function sendImage(res, abs) {
  fs.stat(abs, (err, st) => {
    if (err || !st.isFile()) return res.status(404).send('Not found');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(abs);
  });
}

function serveImageWildcard(req, res) {
  const parts = req.path.split('/').filter(Boolean); // ['img', root, ...rest]
  const rootKey = parts[1];
  let rel;
  try {
    rel = decodeURIComponent(parts.slice(2).join('/'));
  } catch {
    return res.status(400).send('Bad path');
  }
  const abs = splitImageReq(rootKey, rel);
  if (!abs) return res.status(403).send('Forbidden');
  sendImage(res, abs);
}

function serveImage(req, res) {
  const { root: rootKey, dir, file } = req.params;
  let rel;
  try {
    rel = decodeURIComponent(dir ? `${dir}/${file}` : file);
  } catch {
    return res.status(400).send('Bad path');
  }
  const abs = splitImageReq(rootKey, rel);
  if (!abs) return res.status(403).send('Forbidden');
  sendImage(res, abs);
}

/* --------------------- تقديم واجهة React (SPA) ---------------------- */
if (fs.existsSync(DIST)) {
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:', 'blob:'],
          fontSrc: ["'self'", 'data:'],
          connectSrc: ["'self'"],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
        },
      },
      crossOriginEmbedderPolicy: false,
    })
  );
  app.use(express.static(DIST, { index: false, maxAge: '1h', setHeaders: (res, p) => {
    if (/\.(js|css|woff2?|png|jpg)$/.test(p) && /assets/.test(p))
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  } }));
  app.get(/^\/(?!api|img).*/, (req, res) =>
    res.sendFile(path.join(DIST, 'index.html'))
  );
}

/* ------------------------------ أخطاء ------------------------------- */
app.use((req, res) => res.status(404).json({ error: 'المسار غير موجود' }));
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({
    error: 'خطأ داخلي في الخادم',
    ...(process.env.NODE_ENV === 'production' ? {} : { detail: err.message }),
  });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`✔ الموسوعة القرآنية المصورة تعمل على المنفذ ${PORT}`);
  console.log(`  قاعدة البيانات: ${path.relative(APP, DB_PATH)} (${(fs.statSync(DB_PATH).size / MB).toFixed(2)} م.ب)`);
  console.log(`  الواجهة المبنية: ${fs.existsSync(DIST) ? 'نعم' : 'لا (وضع API فقط)'}`);
});
