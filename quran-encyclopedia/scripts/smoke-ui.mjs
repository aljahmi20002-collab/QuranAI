/**
 * اختبار دخان للواجهة: يبني التطبيق بـ esbuild ثم يشغّله داخل jsdom
 * على الصفحات الحقيقية للتأكد من عدم وجود أخطاء وقت التشغيل
 * الاستخدام: node scripts/smoke-ui.mjs [baseURL]
 */
import jsdomPkg from 'jsdom';
import { build } from 'esbuild';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const { JSDOM, VirtualConsole } = jsdomPkg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(__dirname, '..');
const BASE = process.argv[2] || 'http://127.0.0.1:3001';

const PAGES = [
  { path: '/', expect: ['لوحة المعلومات', 'عدد السور', '6,236', 'مكتملة التغطية'] },
  { path: '/surahs', expect: ['الفاتحة', 'البقرة', 'سورة'] },
  { path: '/surahs/1', expect: ['الفاتحة', 'معرض الآيات', 'المؤشرات'] },
  { path: '/surahs/7', expect: ['الأعراف', 'المؤشرات'] },
  { path: '/reports', expect: ['تقرير التغطية', '100'] },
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

  // انتظار اكتمال التحميل والطلبات
  await new Promise((r) => setTimeout(r, 3000));

  const text = window.document.body.textContent || '';
  const missing = p.expect.filter((t) => !text.includes(t));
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
