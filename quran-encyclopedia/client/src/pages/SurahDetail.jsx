import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, nf, nf1, bytesLabel, downloadCsv, downloadJson } from '../api.js';
import { Kpi, Loading, ErrorBox } from '../components/ui.jsx';
import { BarBox, LineBox, PieBox } from '../components/charts.jsx';
import DataTable from '../components/DataTable.jsx';
import Lightbox from '../components/Lightbox.jsx';
import { toArabicDigits } from '../highlight.js';

const TABS = [
  { id: 'gallery', label: '🖼 معرض الآيات' },
  { id: 'text', label: '📖 النص القرآني' },
  { id: 'indicators', label: '📐 المؤشرات' },
  { id: 'assets', label: '🎬 الأصول الرقمية' },
];

export default function SurahDetail() {
  const { id } = useParams();
  const [detail, setDetail] = useState(null);
  const [ayahData, setAyahData] = useState(null);
  const [error, setError] = useState(null);
  const [tab, setTab] = useState('gallery');
  const [lb, setLb] = useState(null); // فهرس الصورة في العارض

  const load = () => {
    setError(null);
    Promise.all([api.surah(id), api.ayahs(id)])
      .then(([d, a]) => {
        setDetail(d);
        setAyahData(a);
      })
      .catch((e) => setError(e.message));
  };
  useEffect(() => {
    window.scrollTo(0, 0);
    load();
  }, [id]);

  const galleryItems = useMemo(() => {
    if (!ayahData) return [];
    return ayahData.ayahs
      .filter((a) => a.has_image && a.image_path)
      .map((a) => ({
        src: `/img/${a.image_path}`,
        caption: `الآية ${a.ayah} — ${detail?.surah?.name_short || ''}`,
      }));
  }, [ayahData, detail]);

  if (error) return <ErrorBox error={error} onRetry={load} />;
  if (!detail || !ayahData) return <Loading label="جارٍ تحميل لوحة السورة…" />;

  const { surah, span, assets, files, charts } = detail;
  const ayahs = ayahData.ayahs;
  const numId = String(surah.id).padStart(3, '0');
  const heroImg = files.scene16x9 || galleryItems[0]?.src || null;

  // بيانات الرسوم
  const wordsSeries = charts.perAyah.map((a) => ({ x: a.ayah, words: a.words, letters: a.letters }));
  let acc = 0;
  const cumulative = charts.perAyah.map((a) => {
    acc += a.words;
    return { x: a.ayah, cumulative: acc };
  });
  const perPage = Object.entries(
    charts.perAyah.reduce((m, a) => {
      m[a.page] = (m[a.page] || 0) + 1;
      return m;
    }, {})
  ).map(([page, count]) => ({ page: `ص${page}`, count }));

  const imagePie = [
    { name: 'آيات مصوّرة', value: assets.ayahImages },
    { name: 'بلا صورة', value: Math.max(0, assets.expected - assets.ayahImages) },
  ];

  const exportAyahsCsv = () =>
    downloadCsv(
      `${numId}_${surah.name_short}_ayahs.csv`,
      [
        { key: 'ayah', label: 'الآية' },
        { key: 'text', label: 'النص' },
        { key: 'words', label: 'الكلمات' },
        { key: 'letters', label: 'الحروف' },
        { key: 'page', label: 'الصفحة' },
        { key: 'juz', label: 'الجزء' },
        { key: 'ruku', label: 'الركن' },
        { key: 'manzil', label: 'المنزل' },
        { get: (r) => (r.sajda ? 'نعم' : 'لا'), label: 'سجدة' },
        { get: (r) => (r.has_image ? 'نعم' : 'لا'), label: 'صورة' },
      ],
      ayahs
    );

  const exportSurahJson = () =>
    downloadJson(`${numId}_${surah.name_short}.json`, {
      surah,
      span,
      assets,
      indicators: {
        ayahs: surah.ayah_count,
        words: surah.words,
        letters: surah.letters,
        avgAyahWords: surah.avg_ayah_words,
        longest: { ayah: surah.longest_ayah, words: surah.longest_words },
        shortest: { ayah: surah.shortest_ayah, words: surah.shortest_words },
        coverage: surah.image_coverage,
      },
      ayahs,
      exportedAt: new Date().toISOString(),
    });

  return (
    <>
      {/* ------------------------- البطل ------------------------- */}
      <div className="surah-hero section" style={{ marginBottom: 0 }}>
        {heroImg ? <img className="bg" src={heroImg} alt="" /> : null}
        <div className="veil" />
        <div className="nav-arrows">
          {surah.id > 1 ? (
            <Link to={`/surahs/${surah.id - 1}`} title="السورة السابقة" aria-label="السورة السابقة">
              ←
            </Link>
          ) : null}
          {surah.id < 114 ? (
            <Link to={`/surahs/${surah.id + 1}`} title="السورة التالية" aria-label="السورة التالية">
              →
            </Link>
          ) : null}
        </div>
        <div className="hero-body">
          <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
            <div className="hero-num">{surah.id}</div>
            <div>
              <h2>{surah.name_short}</h2>
              <div className="en">
                {surah.name_en} — {surah.english_name} · {surah.name_ar}
              </div>
            </div>
          </div>
          <div className="hero-chips">
            <span className="badge">{surah.revelation_ar}</span>
            <span className="badge">{nf(surah.ayah_count)} آية</span>
            <span className="badge">
              الصفحات {span.pages[0]}–{span.pages[1]} ({span.pagesCount})
            </span>
            <span className="badge">
              الأجزاء {span.juz[0]}
              {span.juz[1] !== span.juz[0] ? `–${span.juz[1]}` : ''} ({span.juzCount})
            </span>
            <span className="badge">{nf(surah.ruku_count)} ركنًا</span>
            {surah.sajda_count ? <span className="badge">سجدة ×{surah.sajda_count}</span> : null}
            <span className="badge" style={surah.images_missing ? { color: '#ffb4a8' } : undefined}>
              تغطية {nf1(surah.image_coverage)}%
            </span>
          </div>
        </div>
      </div>

      {/* --------------------- مؤشرات السورة --------------------- */}
      <div className="kpi-grid section" style={{ marginTop: 16 }}>
        <Kpi label="عدد الآيات" value={nf(surah.ayah_count)} icon="﴿" />
        <Kpi label="الكلمات" value={nf(surah.words)} icon="✍️" color="var(--info)" foot={`متوسط ${surah.avg_ayah_words} كلمة/آية`} />
        <Kpi label="الحروف" value={nf(surah.letters)} icon="ا" color="var(--violet)" />
        <Kpi label="الصفحات" value={`${span.pages[0]}–${span.pages[1]}`} icon="📄" color="var(--gold)" foot={`${span.pagesCount} صفحة مصحفية`} />
        <Kpi label="الأجزاء" value={span.juzCount === 1 ? span.juz[0] : `${span.juz[0]}–${span.juz[1]}`} icon="🕋" color="var(--gold)" foot={`${span.juzCount} جزءًا`} />
        <Kpi label="الأركان" value={nf(surah.ruku_count)} icon="🧱" color="var(--info)" />
        <Kpi label="صور الآيات" value={`${assets.ayahImages}/${assets.expected}`} icon="🖼️" color={surah.images_missing ? 'var(--danger)' : 'var(--accent)'} foot={surah.images_missing ? `ناقص ${assets.expected - assets.ayahImages} صورة` : 'تغطية كاملة ✔'} />
        <Kpi label="أصول رقمية" value={bytesLabel(assets.bytes)} icon="🎬" color="var(--gold)" foot={`${assets.covers.length} أغلفة · مشهدان سينمائيان`} />
      </div>

      {/* ------------------------- الرسوم ------------------------- */}
      <div className="grid cols-2 section">
        <div className="card">
          <h3 className="card-title">📊 طول الآيات (بالكلمات)</h3>
          <p className="card-sub">
            أطول آية: {surah.longest_words} كلمة (الآية {surah.longest_ayah}) · أقصر:{' '}
            {surah.shortest_words} كلمة (الآية {surah.shortest_ayah})
          </p>
          <BarBox
            data={wordsSeries}
            xKey="x"
            bars={[{ key: 'words', name: 'الكلمات', color: 'var(--accent)' }]}
            formatter={nf}
            height={260}
          />
        </div>

        <div className="card">
          <h3 className="card-title">📈 النمو التراكمي للكلمات</h3>
          <p className="card-sub">تراكم كلمات السورة عبر تسلسل آياتها</p>
          <LineBox
            data={cumulative}
            xKey="x"
            lines={[{ key: 'cumulative', name: 'الكلمات التراكمية', color: 'var(--gold)' }]}
            area
            formatter={nf}
            height={260}
          />
        </div>

        <div className="card">
          <h3 className="card-title">📄 توزيع الآيات على الصفحات</h3>
          <p className="card-sub">عدد الآيات في كل صفحة مصحفية تشملها السورة</p>
          <BarBox
            data={perPage}
            xKey="page"
            bars={[{ key: 'count', name: 'الآيات', color: 'var(--info)' }]}
            formatter={nf}
            horizontalTick
            height={250}
          />
        </div>

        <div className="card">
          <h3 className="card-title">🖼️ حالة التصوير داخل السورة</h3>
          <p className="card-sub">
            {assets.ayahImages} آية لها صورة موضحة من أصل {assets.expected}
            {assets.extra ? ` · ${assets.extra} صورة إضافية` : ''}
          </p>
          <PieBox data={imagePie} dataKey="value" colors={['var(--accent)', 'var(--danger)']} formatter={nf} height={250} />
        </div>
      </div>

      {/* ------------------------- التبويبات ------------------------- */}
      <div className="tabs">
        {TABS.map((t) => (
          <button key={t.id} className={'tab' + (tab === t.id ? ' on' : '')} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
        <div style={{ flex: 1 }} />
        <button className="tab" onClick={exportAyahsCsv} title="تصدير جدول الآيات CSV">
          ⬇ CSV
        </button>
        <button className="tab" onClick={exportSurahJson} title="تصدير تقرير السورة JSON">
          ⬇ JSON
        </button>
      </div>

      {tab === 'gallery' && (
        <div className="ayah-gallery">
          {ayahs.map((a) => {
            const gi = galleryItems.findIndex((g) => g.src === `/img/${a.image_path}`);
            if (a.has_image && a.image_path) {
              return (
                <div key={a.ayah} className="ayah-tile" onClick={() => setLb(gi)} role="button" tabIndex={0}
                  onKeyDown={(e) => e.key === 'Enter' && setLb(gi)}>
                  <img src={`/img/${a.image_path}`} alt={`صورة الآية ${a.ayah}`} loading="lazy" />
                  <span className="tag">آية {a.ayah}</span>
                </div>
              );
            }
            return (
              <div key={a.ayah} className="ayah-tile missing">
                <div>
                  <div style={{ fontSize: 22 }}>🖼️</div>
                  الآية {a.ayah}
                  <div style={{ fontSize: 11 }}>صورة غير متاحة بعد</div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'text' && (
        <div className="ayah-list">
          {ayahs.map((a) => (
            <div key={a.ayah} className={'ayah-row' + (a.sajda ? ' sajda' : '')}>
              <div className="idx">{a.ayah}</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="text">
                  {a.text} <span className="ayamarks">﴿{toArabicDigits(a.ayah)}﴾</span>
                </div>
                <div className="sub">
                  <span className="badge">صفحة {a.page}</span>
                  <span className="badge blue">جزء {a.juz}</span>
                  <span className="badge">ركن {a.ruku}</span>
                  <span className="badge violet">منزل {a.manzil}</span>
                  <span className="badge">{a.words} كلمة</span>
                  {a.sajda ? <span className="badge gold">۩ سجدة</span> : null}
                  {a.has_image ? (
                    <span className="badge green">🖼 مصوّرة</span>
                  ) : (
                    <span className="badge red">🖼 بلا صورة</span>
                  )}
                </div>
              </div>
              {a.has_image && a.image_path ? (
                <img
                  className="thumb"
                  src={`/img/${a.image_path}`}
                  alt={`صورة الآية ${a.ayah}`}
                  loading="lazy"
                  onClick={() => setLb(galleryItems.findIndex((g) => g.src === `/img/${a.image_path}`))}
                />
              ) : (
                <div className="thumb missing">لا صورة</div>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'indicators' && (
        <>
          <div className="summary-strip">
            <div className="cell">
              <div className="v">{nf(surah.avg_ayah_words)}</div>
              <div className="k">متوسط كلمات الآية</div>
            </div>
            <div className="cell">
              <div className="v">{nf1(surah.letters / surah.ayah_count)}</div>
              <div className="k">متوسط حروف الآية</div>
            </div>
            <div className="cell">
              <div className="v">
                {surah.longest_words} <small style={{ fontSize: 12 }}>كلمة</small>
              </div>
              <div className="k">أطول آية (رقم {surah.longest_ayah})</div>
            </div>
            <div className="cell">
              <div className="v">
                {surah.shortest_words} <small style={{ fontSize: 12 }}>كلمة</small>
              </div>
              <div className="k">أقصر آية (رقم {surah.shortest_ayah})</div>
            </div>
            <div className="cell">
              <div className="v">{nf(surah.chars)}</div>
              <div className="k">إجمالي المحارف (مع الضبط)</div>
            </div>
            <div className="cell">
              <div className="v">{nf1(surah.image_coverage)}%</div>
              <div className="k">تغطية الصور</div>
            </div>
          </div>

          <DataTable
            dense
            columns={[
              { key: 'ayah', label: 'الآية', render: (r) => <span className="mini-num">{r.ayah}</span> },
              { key: 'words', label: 'الكلمات', render: (r) => <span className="num">{r.words}</span> },
              { key: 'letters', label: 'الحروف', render: (r) => <span className="num">{r.letters}</span> },
              { key: 'page', label: 'الصفحة', render: (r) => <span className="badge">{r.page}</span> },
              { key: 'juz', label: 'الجزء', render: (r) => <span className="badge blue">{r.juz}</span> },
              { key: 'ruku', label: 'الركن', render: (r) => <span className="badge">{r.ruku}</span> },
              {
                key: 'sajda',
                label: 'سجدة',
                render: (r) => (r.sajda ? <span className="badge gold">✔</span> : <span style={{ color: 'var(--text-faint)' }}>—</span>),
              },
              {
                key: 'has_image',
                label: 'الصورة',
                render: (r) =>
                  r.has_image ? <span className="badge green">مصوّرة</span> : <span className="badge red">ناقصة</span>,
              },
            ]}
            rows={charts.perAyah}
            rowKey={(r) => r.ayah}
            defaultSort={{ key: 'ayah', dir: 'asc' }}
          />
        </>
      )}

      {tab === 'assets' && (
        <div className="grid cols-2">
          <div className="card">
            <h3 className="card-title">🖼️ أغلفة السورة (4 مقاسات)</h3>
            <p className="card-sub">جاهزة للنشر على مختلف المنصات</p>
            <div className="grid cols-2">
              {files.covers.map((c) => (
                <a key={c.file} href={c.url} target="_blank" rel="noreferrer" className="surah-card" style={{ display: 'block' }}>
                  <img src={c.url} alt={c.variant} loading="lazy" style={{ width: '100%', display: 'block' }} />
                  <div className="body" style={{ padding: '8px 12px' }}>
                    <span className="badge">{c.variant}</span>{' '}
                    <span style={{ fontSize: 11, color: 'var(--text-faint)' }}>{bytesLabel(c.bytes)}</span>
                  </div>
                </a>
              ))}
              {!files.covers.length ? <div className="empty">لا أغلفة</div> : null}
            </div>
          </div>

          <div className="card">
            <h3 className="card-title">🎬 المشاهد السينمائية ثلاثية الأبعاد</h3>
            <p className="card-sub">تعبير بصري عن معنى السورة — بلا نص داخل الصورة</p>
            <div className="grid" style={{ gap: 10 }}>
              {files.scene16x9 ? (
                <a href={files.scene16x9} target="_blank" rel="noreferrer">
                  <img src={files.scene16x9} alt="مشهد 16:9" loading="lazy" style={{ width: '100%', borderRadius: 10, border: '1px solid var(--line)' }} />
                  <div style={{ fontSize: 12, marginTop: 4 }}>
                    <span className="badge gold">16:9 أفقي</span> للعروض والريلز
                  </div>
                </a>
              ) : null}
              {files.scene9x16 ? (
                <a href={files.scene9x16} target="_blank" rel="noreferrer">
                  <img src={files.scene9x16} alt="مشهد 9:16" loading="lazy" style={{ width: '55%', borderRadius: 10, border: '1px solid var(--line)' }} />
                  <div style={{ fontSize: 12, marginTop: 4 }}>
                    <span className="badge gold">9:16 رأسي</span> للموبايل
                  </div>
                </a>
              ) : null}
            </div>
          </div>

          <div className="card">
            <h3 className="card-title">📁 مخزون صور الآيات</h3>
            <p className="card-sub">كل آية لها صورة فردية بدقة عالية</p>
            <div className="summary-strip" style={{ gridTemplateColumns: '1fr 1fr 1fr' }}>
              <div className="cell">
                <div className="v">{nf(assets.ayahImages)}</div>
                <div className="k">صورة آية</div>
              </div>
              <div className="cell">
                <div className="v">{nf(assets.extra)}</div>
                <div className="k">صورة إضافية</div>
              </div>
              <div className="cell">
                <div className="v">{bytesLabel(surah.image_bytes)}</div>
                <div className="k">حجم الملفات</div>
              </div>
            </div>
            {surah.missing_list.length ? (
              <>
                <h3 className="card-title" style={{ marginTop: 12, color: 'var(--danger)' }}>
                  الآيات الناقصة ({surah.missing_list.length})
                </h3>
                <div className="chips">
                  {surah.missing_list.slice(0, 60).map((n) => (
                    <span key={n} className="chip" style={{ cursor: 'default' }}>
                      {n}
                    </span>
                  ))}
                  {surah.missing_list.length > 60 ? <span className="chip">+{surah.missing_list.length - 60}…</span> : null}
                </div>
              </>
            ) : (
              <div className="badge green" style={{ marginTop: 10 }}>
                ✔ تغطية كاملة لجميع الآيات
              </div>
            )}
          </div>

          <div className="card">
            <h3 className="card-title">⬇ التصدير</h3>
            <p className="card-sub">تقارير السورة بصيغ قابلة للمعالجة</p>
            <div className="chips">
              <button className="btn" onClick={exportAyahsCsv}>
                📄 جدول الآيات (CSV)
              </button>
              <button className="btn" onClick={exportSurahJson}>
                📦 تقرير شامل (JSON)
              </button>
              <a className="btn" href="/api/reports/indicators.csv" download>
                📊 مؤشرات كل السور (CSV)
              </a>
              <button className="btn" onClick={() => window.print()}>
                🖨 طباعة اللوحة
              </button>
            </div>
            <div className="footnote" style={{ marginTop: 16 }}>
              مصدر النص: عثماني حفص · بيانات الصفحة/الجزء/الركن/المنزل/السجدة دقيقة لكل آية · الصور من مستودع الموسوعة.
            </div>
          </div>
        </div>
      )}

      <Lightbox items={galleryItems} index={lb} onClose={() => setLb(null)} onIndex={setLb} />

      <div className="footnote">
        <Link className="link" to="/surahs">
          ← العودة لفهرس السور
        </Link>{' '}
        · <Link to="/reports">التقارير</Link> · <Link to="/">لوحة القرآن العامة</Link>
      </div>
    </>
  );
}
