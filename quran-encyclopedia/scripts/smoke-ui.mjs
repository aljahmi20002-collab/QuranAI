/**
 * اختبار دخان للواجهة: يبني التطبيق بـ esbuild ثم يشغّله داخل jsdom
 * على الصفحات الحقيقية للتأكد من عدم وجود أخطاء وقت التشغيل
 * الاستخدام: node scripts/smoke-ui.mjs [baseURL]
 */
import jsdomPkg from 'jsdom';
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const { JSDOM, VirtualConsole } = jsdomPkg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(__dirname, '..');
const BASE = process.argv[2] || 'http://127.0.0.1:3001';

const mainSource = fs.readFileSync(path.join(APP, 'client', 'src', 'main.jsx'), 'utf8');
const stylesSource = fs.readFileSync(path.join(APP, 'client', 'src', 'styles.css'), 'utf8');
const FONT_ROLES = [
  ['الرقعة', mainSource, "@fontsource/aref-ruqaa/arabic-400.css", "--font-ruqaa: 'Aref Ruqaa'"],
  ['النسخ', mainSource, "@fontsource/noto-naskh-arabic/arabic-400.css", "--font: 'Noto Naskh Arabic'"],
  ['الأميري', mainSource, "@fontsource/amiri/arabic-400.css", "--font-tafsir: 'Amiri'"],
  ['الكوفي', mainSource, "@fontsource/noto-kufi-arabic/arabic-700.css", "--font-heading: 'Noto Kufi Arabic'"],
  ['العثماني', stylesSource, 'kfgqpc-uthmanic-hafs-v18.woff2', "--font-quran: 'KFGQPC Uthmanic Hafs'"],
];
const missingFontRoles = FONT_ROLES.filter(([name, source, entry, declaration]) =>
  !source.includes(entry) || !stylesSource.includes(declaration)
);
const quranFont = fs.readFileSync(
  path.join(APP, 'client', 'src', 'assets', 'fonts', 'kfgqpc-uthmanic-hafs-v18.woff2')
);
if (quranFont.toString('ascii', 0, 4) !== 'wOF2') {
  throw new Error('ملف خط حفص العثماني ليس WOFF2 صالحًا');
}
const fontLicenses = [
  'aref-ruqaa-OFL.txt',
  'noto-naskh-arabic-OFL.txt',
  'amiri-OFL.txt',
  'noto-kufi-arabic-OFL.txt',
];
const missingLicenses = fontLicenses.filter((file) =>
  !fs.existsSync(path.join(APP, 'client', 'public', 'fonts', 'licenses', file))
);
if (missingLicenses.length) {
  throw new Error(`ملفات ترخيص الخطوط مفقودة: ${missingLicenses.join('، ')}`);
}
if (missingFontRoles.length) {
  throw new Error(`خطوط غير مربوطة في الواجهة: ${missingFontRoles.map(([name]) => name).join('، ')}`);
}
if (/fonts\.googleapis\.com|fonts\.gstatic\.com/.test(mainSource + stylesSource)) {
  throw new Error('اكتُشف تحميل خط من مصدر خارجي؛ يجب أن تبقى الخطوط محلية');
}
console.log('✔ الخطوط الخمسة مضمّنة ومربوطة محليًا');

const PAGES = [
  { path: '/', expect: ['لوحة المعلومات', 'عدد السور', '6,236', 'مكتملة التغطية'] },
  { path: '/surahs', expect: ['الفاتحة', 'البقرة', 'سورة'] },
  { path: '/surahs/1', expect: ['الفاتحة', 'معرض الآيات', 'المؤشرات'] },
  { path: '/surahs/7', expect: ['الأعراف', 'المؤشرات'] },
  {
    path: '/reports',
    expect: ['تقرير التغطية', '100'],
    interactions: [
      { button: 'تقرير المؤشرات الإحصائية', expect: ['متوسط كلمات الآية', '79,848'] },
      { button: 'تقرير الأصول الرقمية', expect: ['جرد حسب نوع الملف', 'صور الآيات'] },
    ],
  },
  { path: '/search?q=%D8%A7%D9%84%D8%B1%D8%AD%D9%85%D9%86', expect: ['نتيجة'] },
];

console.log('بناء حزمة الاختبار (esbuild)…');
const t0 = Date.now();
const result = await build({
  entryPoints: [path.join(APP, 'client', 'src', 'main.jsx')],
  bundle: true,
  write: false,
  format: 'iife',
  platform: 'browser',
  jsx: 'automatic',
  minify: true,
  define: { 'process.env.NODE_ENV': '"production"' },
  loader: { '.css': 'empty' },
  logLevel: 'error',
});
const bundle = result.outputFiles[0].text;
console.log(`✔ الحزمة جاهزة (${((Date.now() - t0) / 1000).toFixed(1)}ث، ${(bundle.length / 1024).toFixed(0)} ك.ب)`);

async function waitForContent(window, expected, errors, timeoutMs = 6000) {
  const deadline = Date.now() + timeoutMs;
  let text = '';
  let missing = expected;
  while (Date.now() < deadline && !errors.length) {
    text = window.document.body.textContent || '';
    missing = expected.filter((item) => !text.includes(item));
    if (!missing.length) {
      // فترة استقرار قصيرة لالتقاط أخطاء الطلبات اللاحقة
      await new Promise((resolve) => setTimeout(resolve, 120));
      text = window.document.body.textContent || '';
      missing = expected.filter((item) => !text.includes(item));
      if (!missing.length) return { text, missing };
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return { text, missing };
}

let failed = 0;
for (const p of PAGES) {
  const errors = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', (e) => errors.push('jsdomError: ' + e.message));
  vc.on('error', (...a) => errors.push('console.error: ' + a.join(' ')));

  const dom = await JSDOM.fromURL(BASE + p.path, {
    runScripts: 'dangerously',
    resources: 'usable',
    pretendToBeVisual: true,
    virtualConsole: vc,
  });
  const { window } = dom;

  // تهيئة بيئة المتصفح كما في المتصفح الحقيقي
  window.scrollTo = () => {};
  window.ResizeObserver =
    window.ResizeObserver ||
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  // جلب عبر Node (يعالج الضغط gzip بشكل صحيح)
  window.fetch = (url, opts) => fetch(new URL(String(url), window.location.origin), opts);
  if (!window.matchMedia) {
    window.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
  }

  try {
    window.eval(bundle);
  } catch (e) {
    errors.push('eval: ' + e.message);
  }

  const missing = [];
  const initial = await waitForContent(window, p.expect, errors);
  missing.push(...initial.missing);

  if (!errors.length && !missing.length) {
    for (const interaction of p.interactions || []) {
      const button = [...window.document.querySelectorAll('button')].find((el) =>
        el.textContent.includes(interaction.button)
      );
      if (!button) {
        errors.push(`تعذر العثور على زر: ${interaction.button}`);
        break;
      }
      button.click();
      const screen = await waitForContent(window, interaction.expect, errors);
      if (screen.missing.length) {
        missing.push(`${interaction.button}: ${screen.missing.join('، ')}`);
      }
      if (errors.length || screen.missing.length) break;
    }
  }

  const text = window.document.body.textContent || '';
  const ok = !errors.length && !missing.length;
  if (!ok) failed += 1;
  console.log(`${ok ? '✔' : '✘'} ${p.path}`);
  if (missing.length) console.log(`   ناقص في العرض: ${missing.join(' | ')}`);
  if (errors.length) console.log('   أخطاء:\n     ' + errors.slice(0, 5).join('\n     '));
  if (!text.trim()) console.log('   (صفحة فارغة)');
  window.close();
}

console.log(failed ? `\n⚠ ${failed} صفحة بها مشكلة` : '\n✔ كل الصفحات تعرض بدون أخطاء');
process.exit(failed ? 1 : 0);
