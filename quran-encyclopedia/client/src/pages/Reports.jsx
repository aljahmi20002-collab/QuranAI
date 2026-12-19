import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, nf, nf1, bytesLabel } from '../api.js';
import { Loading, ErrorBox, Kpi } from '../components/ui.jsx';
import DataTable from '../components/DataTable.jsx';

const TABS = [
  { id: 'coverage', label: '🖼 تقرير التغطية المصوّرة' },
  { id: 'indicators', label: '📐 تقرير المؤشرات الإحصائية' },
  { id: 'assets', label: '🗄 تقرير الأصول الرقمية' },
];

/** يقبل القيمة كمصفوفة أو كسلسلة JSON (كلا الشكلين يصل من الخادم) */
const asArray = (v) => {
  if (Array.isArray(v)) return v;
  if (typeof v === 'string' && v) {
    try {
      return JSON.parse(v);
    } catch {
      return [];
    }
  }
  return [];
};

/** عدد المقاسات: رقم جاهز أو مصفوفة أو سلسلة JSON */
const countOf = (v) => {
  if (typeof v === 'number') return v;
  const a = asArray(v);
  if (Array.isArray(a)) return a.length;
  return 0;
};

export default function Reports() {
  const [tab, setTab] = useState('coverage');
  const [coverage, setCoverage] = useState(null);
  const [indicators, setIndicators] = useState(null);
  const [assets, setAssets] = useState(null);
  const [error, setError] = useState(null);

  const loadAll = () => {
    setError(null);
    Promise.all([api.coverage(), api.indicators(), api.assets()])
      .then(([c, i, a]) => {
        setCoverage(c);
        setIndicators(i);
        setAssets(a);
      })
      .catch((e) => setError(e.message));
  };
  useEffect(loadAll, []);

  if (error) return <ErrorBox error={error} onRetry={loadAll} />;
  if (!coverage || !indicators || !assets) return <Loading label="جارٍ تجهيز التقارير…" />;

  const c = coverage.summary;
  const quran = indicators.summary.quran;
  const totalWords = indicators.rows.reduce((s, r) => s + r.words, 0);
  const totalLetters = indicators.rows.reduce((s, r) => s + r.letters, 0);

  return (
    <>
      <div className="tabs" style={{ marginTop: 0 }}>
        {TABS.map((t) => (
          <button key={t.id} className={'tab' + (tab === t.id ? ' on' : '')} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
        <div style={{ flex: 1 }} />
        <button className="tab" onClick={() => window.print()} title="طباعة التقرير الحالي">
          🖨 طباعة
        </button>
      </div>

      {/* ================= تقرير التغطية ================= */}
      {tab === 'coverage' && (
        <>
          <div className="summary-strip">
            <div className="cell">
              <div className="v">{nf1(c.coverage)}%</div>
              <div className="k">نسبة التغطية العامة</div>
            </div>
            <div className="cell">
              <div className="v">
                {c.complete}/{c.surahs}
              </div>
              <div className="k">سور مكتملة التصوير</div>
            </div>
            <div className="cell">
              <div className="v">{nf(c.totalImages)}</div>
              <div className="k">صورة آية متاحة</div>
            </div>
            <div className="cell">
              <div className="v" style={{ color: c.totalMissing ? 'var(--danger)' : undefined }}>
                {nf(c.totalMissing)}
              </div>
              <div className="k">صورة ناقصة</div>
            </div>
            <div className="cell">
              <div className="v">{nf(c.totalExtra)}</div>
              <div className="k">صورة إضافية (نسخ بديلة)</div>
            </div>
          </div>

          <div className="report-toolbar">
            <span className="badge">مرتبة من الأقل تغطية إلى الأكثر</span>
            <div className="grow" />
            <a className="btn" href="/api/reports/coverage.csv" download>
              ⬇ تنزيل CSV
            </a>
          </div>

          <DataTable
            dense
            defaultSort={{ key: 'image_coverage', dir: 'asc' }}
            columns={[
              {
                key: 'name_short',
                label: 'السورة',
                render: (r) => (
                  <span className="cell-name">
                    <span className="mini-num">{r.id}</span>
                    <Link className="link" to={`/surahs/${r.id}`}>
                      {r.name_short}
                    </Link>
                  </span>
                ),
              },
              { key: 'revelation_ar', label: 'النوع', render: (r) => <span className="badge">{r.revelation_ar}</span> },
              { key: 'ayah_count', label: 'الآيات', render: (r) => <span className="num">{nf(r.ayah_count)}</span> },
              { key: 'images_found', label: 'المصوّرة', render: (r) => <span className="num">{nf(r.images_found)}</span> },
              {
                key: 'images_missing',
                label: 'الناقص',
                render: (r) =>
                  r.images_missing ? <span className="badge red">{nf(r.images_missing)}</span> : <span className="badge green">0</span>,
              },
              {
                key: 'image_coverage',
                label: 'التغطية',
                render: (r) => (
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <div className={'progress' + (r.images_missing ? ' danger' : '')} style={{ minWidth: 80 }}>
                      <i style={{ width: `${r.image_coverage}%` }} />
                    </div>
                    <span className="num" style={{ fontSize: 11 }}>
                      {nf1(r.image_coverage)}%
                    </span>
                  </div>
                ),
              },
              { key: 'extra_images', label: 'إضافية', render: (r) => <span className="num">{r.extra_images}</span> },
              {
                key: 'covers',
                label: 'الأغلفة',
                sortValue: (r) => countOf(r.suar_variants),
                render: (r) => {
                  const n = countOf(r.suar_variants);
                  return <span className={'badge ' + (n === 4 ? 'green' : 'gold')}>{n}/4</span>;
                },
              },
              {
                key: 'scenes',
                label: 'المشاهد 3D',
                sortValue: (r) => r.has_3d_16x9 + r.has_3d_9x16,
                render: (r) => (
                  <span className="badge blue">
                    {r.has_3d_16x9 ? '16:9' : '—'} · {r.has_3d_9x16 ? '9:16' : '—'}
                  </span>
                ),
              },
              {
                key: 'missing_list',
                label: 'أرقام الآيات الناقصة',
                render: (r) => {
                  const ml = asArray(r.missing_list);
                  return ml.length ? (
                    <span style={{ color: 'var(--danger)', fontSize: 11 }}>
                      {ml.slice(0, 14).join('، ')}
                      {ml.length > 14 ? ' …' : ''}
                    </span>
                  ) : (
                    <span style={{ color: 'var(--text-faint)' }}>—</span>
                  );
                },
              },
            ]}
            rows={coverage.rows}
            rowKey={(r) => r.id}
          />
        </>
      )}

      {/* ================= تقرير المؤشرات ================= */}
      {tab === 'indicators' && (
        <>
          <div className="summary-strip">
            <div className="cell">
              <div className="v">{nf(indicators.rows.length)}</div>
              <div className="k">سورة</div>
            </div>
            <div className="cell">
              <div className="v">{nf(totalWords)}</div>
              <div className="k">كلمة</div>
            </div>
            <div className="cell">
              <div className="v">{nf(totalLetters)}</div>
              <div className="k">حرف</div>
            </div>
            <div className="cell">
              <div className="v">{nf1(totalWords / quran.ayahs)}</div>
              <div className="k">متوسط كلمات الآية</div>
            </div>
            <div className="cell">
              <div className="v">{nf(quran.pages)}</div>
              <div className="k">صفحة مصحفية</div>
            </div>
            <div className="cell">
              <div className="v">{nf(quran.juz)}</div>
              <div className="k">جزءًا</div>
            </div>
          </div>

          <div className="report-toolbar">
            <span className="badge">114 سورة × 20 مؤشرًا</span>
            <div className="grow" />
            <a className="btn" href="/api/reports/indicators.csv" download>
              ⬇ CSV
            </a>
            <a className="btn" href="/api/reports/indicators.json" download>
              ⬇ JSON
            </a>
          </div>

          <DataTable
            dense
            defaultSort={{ key: 'id', dir: 'asc' }}
            columns={[
              { key: 'id', label: '#', render: (r) => <span className="mini-num">{r.id}</span> },
              {
                key: 'name_short',
                label: 'السورة',
                render: (r) => (
                  <Link className="link" to={`/surahs/${r.id}`}>
                    {r.name_short}
                  </Link>
                ),
              },
              { key: 'revelation_ar', label: 'مكية/مدنية', render: (r) => <span className="badge">{r.revelation_ar}</span> },
              { key: 'ayah_count', label: 'الآيات', render: (r) => <span className="num">{nf(r.ayah_count)}</span> },
              { key: 'words', label: 'الكلمات', render: (r) => <span className="num">{nf(r.words)}</span> },
              { key: 'letters', label: 'الحروف', render: (r) => <span className="num">{nf(r.letters)}</span> },
              { key: 'avg_ayah_words', label: 'متوسط الكلمات', render: (r) => <span className="num">{r.avg_ayah_words}</span> },
              {
                key: 'longest',
                label: 'أطول آية',
                sortValue: (r) => r.longest_words,
                render: (r) => (
                  <span className="num">
                    {r.longest_ayah} ({r.longest_words})
                  </span>
                ),
              },
              {
                key: 'shortest',
                label: 'أقصر آية',
                sortValue: (r) => r.shortest_words,
                render: (r) => (
                  <span className="num">
                    {r.shortest_ayah} ({r.shortest_words})
                  </span>
                ),
              },
              {
                key: 'pages',
                label: 'الصفحات',
                sortValue: (r) => r.start_page,
                render: (r) => (
                  <span className="num">
                    {r.start_page}–{r.end_page}
                  </span>
                ),
              },
              {
                key: 'juz',
                label: 'الأجزاء',
                sortValue: (r) => r.start_juz,
                render: (r) => (
                  <span className="badge blue">
                    {r.start_juz}
                    {r.end_juz !== r.start_juz ? `–${r.end_juz}` : ''}
                  </span>
                ),
              },
              { key: 'ruku_count', label: 'الأركان', render: (r) => <span className="num">{r.ruku_count}</span> },
              { key: 'sajda_count', label: 'السجود', render: (r) => <span className="num">{r.sajda_count}</span> },
              {
                key: 'image_coverage',
                label: 'تغطية الصور %',
                render: (r) => <span className="num">{nf1(r.image_coverage)}</span>,
              },
            ]}
            rows={indicators.rows}
            rowKey={(r) => r.id}
          />
        </>
      )}

      {/* ================= تقرير الأصول ================= */}
      {tab === 'assets' && (
        <>
          <div className="summary-strip">
            {assets.byKind.map((k) => (
              <div className="cell" key={k.kind}>
                <div className="v">{nf(k.files)}</div>
                <div className="k">
                  {KIND_LABELS[k.kind] || k.kind} · {bytesLabel(k.bytes)}
                </div>
              </div>
            ))}
          </div>

          <div className="grid cols-2">
            <div className="card">
              <h3 className="card-title">🗂 جرد حسب نوع الملف</h3>
              <p className="card-sub">كل الأصول الرقمية داخل مستودع الموسوعة</p>
              <DataTable
                dense
                columns={[
                  { key: 'kind', label: 'النوع', render: (r) => <span className="badge">{KIND_LABELS[r.kind] || r.kind}</span> },
                  { key: 'files', label: 'الملفات', render: (r) => <span className="num">{nf(r.files)}</span> },
                  { key: 'bytes', label: 'الحجم', render: (r) => <span className="num">{bytesLabel(r.bytes)}</span> },
                  {
                    key: 'pct',
                    label: 'النسبة',
                    sortValue: (r) => r.bytes,
                    render: (r) => {
                      const total = assets.byKind.reduce((s, x) => s + x.bytes, 0) || 1;
                      return (
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                          <div className="progress" style={{ minWidth: 70 }}>
                            <i style={{ width: `${(r.bytes / total) * 100}%` }} />
                          </div>
                          <span className="num" style={{ fontSize: 11 }}>
                            {nf1((r.bytes / total) * 100)}%
                          </span>
                        </div>
                      );
                    },
                  },
                ]}
                rows={assets.byKind}
                rowKey={(r) => r.kind}
              />
            </div>

            <div className="card">
              <h3 className="card-title">🎞 ملفات المراجعة والتغليف العام</h3>
              <p className="card-sub">أوراق تجميعية وفيديو ريلز للمعاينة</p>
              <DataTable
                dense
                columns={[
                  { key: 'file', label: 'الملف', sortValue: (r) => r.path, render: (r) => <code style={{ fontSize: 11 }}>{r.path.split('/').pop()}</code> },
                  { key: 'bytes', label: 'الحجم', render: (r) => <span className="num">{bytesLabel(r.bytes)}</span> },
                ]}
                rows={assets.misc}
                rowKey={(r) => r.path}
              />
            </div>
          </div>
        </>
      )}

      <div className="footnote">
        تقارير قابلة للطباعة (استخدم زر الطباعة) وللتصدير بصيغتي CSV (مع دعم Excel العربي) وJSON — مصدرها نفسه قاعدة
        البيانات الحيّة.
      </div>
    </>
  );
}

const KIND_LABELS = {
  ayah_image: 'صور الآيات',
  extra_image: 'صور إضافية',
  surah_cover: 'أغلفة السور',
  scene_16x9: 'مشاهد 16:9',
  scene_9x16: 'مشاهد 9:16',
  sheet: 'أوراق تجميعية',
  video: 'فيديوهات',
  review: 'ملفات مراجعة',
};
