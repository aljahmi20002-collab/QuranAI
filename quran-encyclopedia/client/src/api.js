/** طبقة الاتصال بواجهات الموسوعة (كلها نسبية — تعمل عبر أي مضيف/منفذ) */

async function getJson(url) {
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try {
      const body = await res.json();
      if (body.error) msg = body.error;
    } catch { /* تجاهل */ }
    throw new Error(msg);
  }
  return res.json();
}

export const api = {
  stats: () => getJson('/api/stats'),
  surahs: (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== '' && v != null)
    ).toString();
    return getJson(`/api/surahs${qs ? `?${qs}` : ''}`);
  },
  surah: (id) => getJson(`/api/surahs/${id}`),
  ayahs: (id) => getJson(`/api/surahs/${id}/ayahs`),
  search: (q, opts = {}) => {
    const qs = new URLSearchParams({ q, ...opts }).toString();
    return getJson(`/api/search?${qs}`);
  },
  juz: () => getJson('/api/juz'),
  assets: () => getJson('/api/assets'),
  coverage: () => getJson('/api/reports/coverage'),
  indicators: () => getJson('/api/reports/indicators'),
};

/** تنسيق الأرقام بالعربية (فواصل آلاف) */
export const nf = (n) => Number(n ?? 0).toLocaleString('en-US');
export const nf1 = (n) =>
  Number(n ?? 0).toLocaleString('en-US', { maximumFractionDigits: 1 });

/** حجم الملفات بالوحدة المناسبة */
export function bytesLabel(b = 0) {
  if (b >= 1024 ** 3) return `${(b / 1024 ** 3).toFixed(2)} غ.ب`;
  if (b >= 1024 ** 2) return `${(b / 1024 ** 2).toFixed(1)} م.ب`;
  if (b >= 1024) return `${(b / 1024).toFixed(0)} ك.ب`;
  return `${b} ب`;
}

/** إنشاء وتنزيل ملف CSV من الصفوف والأعمدة (تصدير محلي فوري) */
export function downloadCsv(filename, columns, rows) {
  const esc = (v) => {
    if (v == null) return '';
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv =
    '\ufeff' +
    columns.map((c) => esc(c.label)).join(',') +
    '\n' +
    rows
      .map((r) => columns.map((c) => esc(typeof c.get === 'function' ? c.get(r) : r[c.key])).join(','))
      .join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  triggerDownload(blob, filename);
}

export function downloadJson(filename, data) {
  triggerDownload(
    new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
    filename
  );
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
