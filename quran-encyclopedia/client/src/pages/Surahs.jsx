import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, nf, nf1 } from '../api.js';
import { Loading, ErrorBox } from '../components/ui.jsx';
import DataTable from '../components/DataTable.jsx';

const parseVariants = (v) => {
  if (Array.isArray(v)) return v;
  try {
    return JSON.parse(v || '[]');
  } catch {
    return [];
  }
};

const coverUrl = (row) => {
  const variants = parseVariants(row.suar_variants);
  if (!row.suar_dir || !variants.includes('16x9')) return null;
  return `/img/suar/${row.suar_dir}/${row.suar_dir}_16x9.jpg`;
};

export default function Surahs() {
  const [params, setParams] = useSearchParams();
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);
  const [view, setView] = useState('grid');

  const q = params.get('q') || '';
  const revelation = params.get('revelation') || '';
  const incomplete = params.get('incomplete') === '1';
  const sort = params.get('sort') || 'id';

  const load = () => {
    setError(null);
    api
      .surahs({ q, revelation, incomplete: incomplete ? '1' : '', sort })
      .then(setRows)
      .catch((e) => setError(e.message));
  };
  useEffect(load, [q, revelation, incomplete, sort]);

  const setParam = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  const sorted = useMemo(() => {
    if (!rows) return [];
    return [...rows].sort((a, b) => {
      if (sort === 'ayahs') return b.ayah_count - a.ayah_count;
      if (sort === 'words') return b.words - a.words;
      if (sort === 'coverage') return a.image_coverage - b.image_coverage;
      if (sort === 'name') return a.name_short.localeCompare(b.name_short, 'ar');
      return a.id - b.id;
    });
  }, [rows, sort]);

  if (error) return <ErrorBox error={error} onRetry={load} />;
  if (!rows) return <Loading label="جارٍ تحميل فهرس السور…" />;

  return (
    <>
      <div className="report-toolbar">
        <div className="field" style={{ minWidth: 230 }}>
          <span className="ico">🔎</span>
          <input
            value={q}
            onChange={(e) => setParam('q', e.target.value)}
            placeholder="ابحث باسم السورة أو رقمها…"
            aria-label="بحث في السور"
          />
        </div>

        <div className="chips">
          <button className={'chip' + (!revelation && !incomplete ? ' on' : '')} onClick={() => setParams({}, { replace: true })}>
            الكل
          </button>
          <button className={'chip' + (revelation === 'mecca' ? ' on' : '')} onClick={() => setParam('revelation', 'mecca')}>
            مكية
          </button>
          <button className={'chip' + (revelation === 'madina' ? ' on' : '')} onClick={() => setParam('revelation', 'madina')}>
            مدنية
          </button>
          <button className={'chip' + (incomplete ? ' on' : '')} onClick={() => setParam('incomplete', incomplete ? '' : '1')}>
            🖼 ناقصة الصور
          </button>
        </div>

        <div className="grow" />

        <select className="sel" value={sort} onChange={(e) => setParam('sort', e.target.value)} aria-label="الترتيب">
          <option value="id">ترتيب تنازلي حسب الرقم</option>
          <option value="ayahs">الأكثر آيات</option>
          <option value="words">الأكثر كلمات</option>
          <option value="coverage">الأقل تغطية صور</option>
          <option value="name">أبجديًا</option>
        </select>

        <div className="chips">
          <button className={'chip' + (view === 'grid' ? ' on' : '')} onClick={() => setView('grid')} title="عرض بطاقات">
            ▦ بطاقات
          </button>
          <button className={'chip' + (view === 'table' ? ' on' : '')} onClick={() => setView('table')} title="عرض جدول">
            ☰ جدول
          </button>
        </div>
      </div>

      <div className="section-head">
        <h2>
          {sorted.length} سورة
        </h2>
        <span className="hint">
          {sorted.reduce((s, r) => s + r.ayah_count, 0)} آية ·{' '}
          {sorted.reduce((s, r) => s + r.images_found, 0)} صورة موضحة
        </span>
      </div>

      {!sorted.length ? (
        <div className="empty card">
          <span className="ico">🔍</span>
          لا نتائج مطابقة
        </div>
      ) : view === 'grid' ? (
        <div className="surah-grid">
          {sorted.map((s) => {
            const cover = coverUrl(s);
            return (
              <Link key={s.id} to={`/surahs/${s.id}`} className="surah-card">
                {cover ? (
                  <img
                    className="cover"
                    src={cover}
                    alt={`غلاف ${s.name_short}`}
                    loading="lazy"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                      e.currentTarget.insertAdjacentHTML(
                        'afterend',
                        '<div class="cover-fallback">﴿</div>'
                      );
                    }}
                  />
                ) : (
                  <div className="cover-fallback">﴿</div>
                )}
                <div className="body">
                  <div className="row1">
                    <span className="badge green">{s.revelation_ar}</span>
                    <span className="badge">الجزء {s.start_juz}</span>
                  </div>
                  <div className="ar-name">{s.name_short}</div>
                  <div className="en-name">
                    {s.id}. {s.name_en} — {s.english_name}
                  </div>
                  <div className="meta">
                    <span className="badge">{nf(s.ayah_count)} آية</span>
                    <span className="badge">{nf(s.words)} كلمة</span>
                    <span className={'badge ' + (s.images_missing ? 'red' : 'green')}>
                      🖼 {nf1(s.image_coverage)}%
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      ) : (
        <DataTable
          columns={[
            {
              key: 'id',
              label: '#',
              render: (r) => <span className="mini-num">{r.id}</span>,
            },
            {
              key: 'name',
              label: 'السورة',
              sortValue: (r) => r.name_short,
              render: (r) => (
                <span className="cell-name">
                  <Link className="link" to={`/surahs/${r.id}`}>
                    {r.name_short}
                  </Link>
                  <span style={{ color: 'var(--text-faint)', fontSize: 11 }}>{r.name_en}</span>
                </span>
              ),
            },
            { key: 'revelation_ar', label: 'النوع', render: (r) => <span className="badge">{r.revelation_ar}</span> },
            { key: 'ayah_count', label: 'الآيات', render: (r) => <span className="num">{nf(r.ayah_count)}</span> },
            { key: 'words', label: 'الكلمات', render: (r) => <span className="num">{nf(r.words)}</span> },
            { key: 'letters', label: 'الحروف', render: (r) => <span className="num">{nf(r.letters)}</span> },
            {
              key: 'pages',
              label: 'الصفحات',
              sortValue: (r) => r.start_page,
              render: (r) => <span className="num">{r.start_page}–{r.end_page}</span>,
            },
            { key: 'start_juz', label: 'الجزء', render: (r) => <span className="badge blue">{r.start_juz}</span> },
            {
              key: 'coverage',
              label: 'تغطية الصور',
              sortValue: (r) => r.image_coverage,
              render: (r) => (
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <div className={'progress' + (r.images_missing ? ' danger' : '')} style={{ minWidth: 74 }}>
                    <i style={{ width: `${r.image_coverage}%` }} />
                  </div>
                  <span className="num" style={{ fontSize: 11 }}>
                    {nf1(r.image_coverage)}%
                  </span>
                </div>
              ),
            },
            {
              key: 'scene',
              label: 'المشهد 3D',
              sortValue: (r) => r.has_3d_16x9,
              render: (r) => (r.has_3d_16x9 ? <span className="badge gold">✔</span> : <span className="badge red">✖</span>),
            },
          ]}
          rows={sorted}
          rowKey={(r) => r.id}
          defaultSort={sort === 'id' ? { key: 'id', dir: 'asc' } : null}
          onRowClick={(r) => (window.location.href = `/surahs/${r.id}`)}
        />
      )}

      <div className="footnote">
        انقر أي سورة لفتح لوحتها المعلوماتية الكاملة: مؤشرات النص، معرض صور الآيات، المشاهد السينمائية، والتقارير القابلة
        للتصدير.
      </div>
    </>
  );
}
