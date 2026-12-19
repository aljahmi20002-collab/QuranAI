import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, nf, nf1, bytesLabel } from '../api.js';
import { Kpi, Loading, ErrorBox } from '../components/ui.jsx';
import { BarBox, PieBox, LineBox } from '../components/charts.jsx';
import DataTable from '../components/DataTable.jsx';

const GOLD = 'var(--gold)';
const INFO = 'var(--info)';
const DANGER = 'var(--danger)';

export default function Home() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [q, setQ] = useState('');
  const navigate = useNavigate();

  const load = () => {
    setError(null);
    api.stats().then(setData).catch((e) => setError(e.message));
  };
  useEffect(load, []);

  if (error) return <ErrorBox error={error} onRetry={load} />;
  if (!data) return <Loading />;

  const { quran, images, covers, scenes, text, storage, charts } = data;
  const coveragePie = [
    { name: 'آيات مصوّرة', value: images.found },
    { name: 'آيات بلا صورة', value: images.missing },
  ];
  const assetsBar = [
    { name: 'صور الآيات', value: images.found, color: 'var(--accent)' },
    { name: 'صور إضافية', value: images.extra, color: GOLD },
    { name: 'أغلفة السور', value: covers.variants, color: INFO },
    { name: 'مشاهد 16:9', value: scenes.w16x9, color: 'var(--violet)' },
    { name: 'مشاهد 9:16', value: scenes.h9x16, color: 'var(--danger)' },
  ];
  const topAyahs = [...charts.perSurah]
    .sort((a, b) => b.ayahs - a.ayahs)
    .slice(0, 10)
    .map((s) => ({ name: s.name, ayahs: s.ayahs, id: s.id }));
  const incomplete = charts.perSurah.filter((s) => s.ayahs - s.images > 0);

  return (
    <>
      {/* ---------------- المؤشرات العامة ---------------- */}
      <div className="kpi-grid section">
        <Kpi label="عدد السور" value={nf(quran.surahs)} icon="📖" foot={`${quran.meccaSurahs} مكية · ${quran.madinaSurahs} مدنية`} />
        <Kpi label="عدد الآيات" value={nf(quran.ayahs)} icon="﴿" color={GOLD} foot={`${nf(quran.pages)} صفحة · ${quran.juz} جزءًا`} />
        <Kpi label="الكلمات" value={nf(quran.words)} icon="✍️" color={INFO} foot={`متوسط الآية ${text.avgAyahWords} كلمة`} />
        <Kpi label="الحروف" value={nf(quran.letters)} icon="ا" color="var(--violet)" foot={`متوسط الآية ${text.avgAyahLetters} حرفًا`} />
        <Kpi
          label="تغطية صور الآيات"
          value={nf1(images.coverage)}
          unit="%"
          icon="🖼️"
          foot={`${nf(images.found)} من ${nf(images.expected)} · ناقص ${nf(images.missing)}`}
        />
        <Kpi
          label="المشاهد السينمائية"
          value={`${scenes.w16x9}+${scenes.h9x16}`}
          icon="🎬"
          color={GOLD}
          foot={`${nf(scenes.extras)} ملف مراجعة/فيديو إضافي`}
        />
        <Kpi label="أغلفة السور" value={`${covers.variants}/${covers.expected}`} icon="🖼" color={INFO} foot="4 مقاسات لكل سورة (16:9 · 1:1 · 4:5 · 9:16)" />
        <Kpi label="إجمالي حجم الأصول" value={bytesLabel(storage.totalBytes)} icon="🗄️" color="var(--violet)" foot={`قاعدة البيانات ${bytesLabel(storage.dbBytes)}`} />
      </div>

      {/* ---------------- الرسوم الأساسية ---------------- */}
      <div className="section-head">
        <h2>تحليلات الموسوعة</h2>
        <span className="hint">مرّر فوق العناصر للتفاصيل · انقر أي رسم للتفاعل</span>
      </div>
      <div className="grid cols-2 section">
        <div className="card">
          <h3 className="card-title">⚖️ الآيات بين المكية والمدنية</h3>
          <p className="card-sub">
            {quran.meccaSurahs} سورة مكية ({nf(quran.meccaAyahs)} آية) · {quran.madinaSurahs} سورة مدنية (
            {nf(quran.madinaAyahs)} آية)
          </p>
          <PieBox data={charts.revelation} dataKey="ayahs" nameKey="name" formatter={nf} />
        </div>

        <div className="card">
          <h3 className="card-title">🕋 الآيات والأجزاء الثلاثون</h3>
          <p className="card-sub">عدد الآيات في كل جزء من أجزاء القرآن الكريم</p>
          <BarBox
            data={charts.perJuz}
            xKey="juz"
            bars={[{ key: 'ayahs', name: 'الآيات', color: 'var(--accent)' }]}
            horizontalTick
            formatter={nf}
            height={270}
          />
        </div>

        <div className="card">
          <h3 className="card-title">🏆 أعلى عشر سور بعدد الآيات</h3>
          <p className="card-sub">انقر على أي عمود لفتح لوحة السورة</p>
          <BarBox
            data={topAyahs}
            xKey="name"
            layout="horizontal"
            bars={[{ key: 'ayahs', name: 'الآيات', color: 'var(--accent)' }]}
            formatter={nf}
            height={300}
          />
        </div>

        <div className="card">
          <h3 className="card-title">🌾 توزيع الكلمات على المنازل السبعة</h3>
          <p className="card-sub">إجمالي كلمات كل منزل ومقدار ما صُوّر منه</p>
          <BarBox
            data={charts.perManzil.map((m) => ({ name: `المنزل ${m.m}`, words: m.words, images: m.images }))}
            xKey="name"
            bars={[
              { key: 'words', name: 'الكلمات', color: INFO },
              { key: 'images', name: 'الصور المتوفرة', color: GOLD },
            ]}
            formatter={nf}
            height={270}
          />
        </div>

        <div className="card">
          <h3 className="card-title">🖼️ تغطية المحتوى المصوّر</h3>
          <p className="card-sub">
            نسبة الآيات التي لها صورة موضحة: {nf1(images.coverage)}% — الناقص {nf(images.missing)} آية
          </p>
          <PieBox data={coveragePie} dataKey="value" colors={['var(--accent)', DANGER]} formatter={nf} />
        </div>

        <div className="card">
          <h3 className="card-title">📦 الأصول الرقمية في المنظومة</h3>
          <p className="card-sub">جرد جميع الملفات المصورة والسينمائية</p>
          <BarBox
            data={assetsBar}
            xKey="name"
            layout="horizontal"
            bars={[{ key: 'value', name: 'الملفات', color: 'var(--accent)' }]}
            colors={(d) => d.color}
            formatter={nf}
            height={270}
          />
        </div>
      </div>

      {/* ---------------- لوحات جانبية ---------------- */}
      <div className="grid cols-2 section">
        <div className="card">
          <h3 className="card-title">⚠️ سور تحتاج إكمال الصور</h3>
          <p className="card-sub">
            {incomplete.length
              ? `${incomplete.length} سورة غير مكتملة التصوير — تُعرض بالترتيب من الأقل تغطية`
              : 'كل السور مكتملة التغطية ✔'}
          </p>
          {incomplete.length ? (
            <DataTable
              dense
              columns={[
                {
                  key: 'name',
                  label: 'السورة',
                  render: (r) => (
                    <span className="cell-name">
                      <span className="mini-num">{r.id}</span>
                      <Link className="link" to={`/surahs/${r.id}`}>
                        {r.name}
                      </Link>
                    </span>
                  ),
                },
                { key: 'ayahs', label: 'الآيات', render: (r) => <span className="num">{nf(r.ayahs)}</span> },
                { key: 'images', label: 'المصوّرة', render: (r) => <span className="num">{nf(r.images)}</span> },
                {
                  key: 'missing',
                  label: 'الناقص',
                  sortValue: (r) => r.ayahs - r.images,
                  render: (r) => <span className="badge red">{nf(r.ayahs - r.images)}</span>,
                },
                {
                  key: 'coverage',
                  label: 'التغطية',
                  render: (r) => (
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <div className="progress danger" style={{ minWidth: 70 }}>
                        <i style={{ width: `${r.coverage}%` }} />
                      </div>
                      <span className="num" style={{ fontSize: 11 }}>
                        {nf1(r.coverage)}%
                      </span>
                    </div>
                  ),
                },
              ]}
              rows={incomplete}
              rowKey={(r) => r.id}
            />
          ) : null}
        </div>

        <div className="card">
          <h3 className="card-title">📐 أطول وأقصر آية · أثقل السور كلمات</h3>
          <p className="card-sub">مؤشرات إحصائية للنص القرآني (بعد التطبيع)</p>
          <div className="summary-strip" style={{ gridTemplateColumns: '1fr 1fr' }}>
            <div className="cell">
              <div className="v" style={{ fontSize: 15 }}>
                {text.longest?.w} كلمة
              </div>
              <div className="k">
                أطول آية:{' '}
                <Link className="link" to={`/surahs/${text.longest?.s}`}>
                  {charts.perSurah[text.longest?.s - 1]?.name} · {text.longest?.s}:{text.longest?.a}
                </Link>
              </div>
            </div>
            <div className="cell">
              <div className="v" style={{ fontSize: 15 }}>
                {text.shortest?.w} كلمة
              </div>
              <div className="k">
                أقصر آية:{' '}
                <Link className="link" to={`/surahs/${text.shortest?.s}`}>
                  {charts.perSurah[text.shortest?.s - 1]?.name} · {text.shortest?.s}:{text.shortest?.a}
                </Link>
              </div>
            </div>
            <div className="cell">
              <div className="v" style={{ fontSize: 15 }}>
                {nf(text.mostWordsSurah?.words)} كلمة
              </div>
              <div className="k">
                أغزر سورة:{' '}
                <Link className="link" to={`/surahs/${text.mostWordsSurah?.id}`}>
                  {text.mostWordsSurah?.name_short}
                </Link>
              </div>
            </div>
            <div className="cell">
              <div className="v" style={{ fontSize: 15 }}>
                {nf(text.mostAyahsSurah?.ayah_count)} آية
              </div>
              <div className="k">
                أكثر السور آيات:{' '}
                <Link className="link" to={`/surahs/${text.mostAyahsSurah?.id}`}>
                  {text.mostAyahsSurah?.name_short}
                </Link>
              </div>
            </div>
          </div>

          <h3 className="card-title" style={{ marginTop: 8 }}>
            🔍 بحث سريع في الآيات
          </h3>
          <form
            className="field"
            onSubmit={(e) => {
              e.preventDefault();
              if (q.trim()) navigate(`/search?q=${encodeURIComponent(q.trim())}`);
            }}
          >
            <span className="ico">🔎</span>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="مثال: الرحمن · الملك · بسم الله…"
              aria-label="بحث"
            />
            <button className="btn primary sm" type="submit">
              بحث
            </button>
          </form>

          <div className="chips" style={{ marginTop: 12 }}>
            <Link className="chip" to="/surahs?incomplete=1">
              🖼 سور ناقصة الصور
            </Link>
            <Link className="chip" to="/reports">
              🗂 كل التقارير
            </Link>
            <Link className="chip" to="/surahs">
              📖 فهرس السور
            </Link>
          </div>
        </div>
      </div>

      <div className="footnote">
        المصدر الدقيق للنصوص والبيانات: معلومات السور والآيات (صفحة/جزء/ركن/منزل/سجدة) + نص عثماني حفص — مخزّنة في
        قاعدة بيانات SQLite بفهرس بحث FTS5 بعد التطبيع العربي. الصور من مستودع الموسوعة (
        {nf(images.found + images.extra)} ملفًا). جميع الحسابات متجددة عبر <code>npm run seed</code>.
      </div>
    </>
  );
}
