import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, nf } from '../api.js';
import { Loading, ErrorBox, Empty } from '../components/ui.jsx';
import { highlightParts } from '../highlight.js';

const SUGGESTIONS = ['الرحمن', 'يوم تقوم الساعة', 'الصبر', 'يوسف', 'الملك', 'نور', 'يوم الدين'];

export default function SearchPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') || '';
  const [input, setInput] = useState(q);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    setInput(q);
    if (!q) {
      setResult(null);
      return;
    }
    setLoading(true);
    setError(null);
    api
      .search(q, { limit: 50 })
      .then(setResult)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [q]);

  const submit = (value) => {
    const v = (value ?? input).trim();
    setParams(v ? { q: v } : {}, { replace: false });
  };

  return (
    <>
      <div className="search-hero">
        <h2>🔍 البحث النصي في المصحف</h2>
        <p>
          بحث دقيق عبر {nf(6236)} آية — تطبيع عربي كامل (يتجاهل التشكيل ووحدّد صور الألف والياء) مع فهرس FTS5 فائق
          السرعة
        </p>
        <form
          className="field"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <span className="ico">🔎</span>
          <input
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="اكتب كلمة أو جزءًا من آية…"
            aria-label="نص البحث"
            autoFocus
          />
          {input ? (
            <button
              type="button"
              className="icon-btn"
              style={{ width: 30, height: 30, border: 'none', background: 'transparent' }}
              onClick={() => {
                setInput('');
                setParams({}, { replace: true });
                inputRef.current?.focus();
              }}
              aria-label="مسح"
            >
              ✕
            </button>
          ) : null}
          <button className=" btn primary" type="submit">
            بحث
          </button>
        </form>
        <div className="chips" style={{ justifyContent: 'center', marginTop: 14 }}>
          {SUGGESTIONS.map((s) => (
            <button key={s} className="chip" onClick={() => submit(s)}>
              {s}
            </button>
          ))}
        </div>
      </div>

      {loading && <Loading label="جارٍ البحث…" />}
      {error && <ErrorBox error={error} />}

      {!loading && !error && result && (
        <>
          <div className="section-head">
            <h2>
              {nf(result.count)} نتيجة {result.mode === 'fts' ? '(فهرس FTS5)' : '(مطابقة جزئية)'}
            </h2>
            <span className="hint">
              للاستعلام «{result.query}» — زمن التنفيذ {result.tookMs} م.ث
            </span>
          </div>

          {!result.results.length ? (
            <Empty icon="🌙" text="لا توجد آيات مطابقة لاستعلامك — جرّب كلمة أقصر أو صيغة مختلفة" />
          ) : (
            result.results.map((r, i) => (
              <div key={`${r.surah}-${r.ayah}-${i}`} className="result-card">
                <Link to={`/surahs/${r.surah}`} className="r-ayah" title={`فتح سورة ${r.name}`}>
                  {r.surah}:{r.ayah}
                </Link>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="r-text">
                    {highlightParts(r.text, result.normalized).map((p, j) =>
                      p.hit ? <mark key={j}>{p.t}</mark> : <span key={j}>{p.t}</span>
                    )}
                    <span style={{ color: 'var(--gold)' }}> ﴿{r.ayah}﴾</span>
                  </div>
                  <div className="r-meta">
                    <Link className="badge green" to={`/surahs/${r.surah}`}>
                      سورة {r.name}
                    </Link>
                    <span className="badge">صفحة {r.page}</span>
                    <span className="badge blue">جزء {r.juz}</span>
                    <span className={'badge ' + (r.has_image ? 'green' : 'red')}>
                      {r.has_image ? '🖼 مصوّرة' : '🖼 بلا صورة'}
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </>
      )}

      {!q && !loading && (
        <Empty icon="📖" text="ابدأ بكتابة كلمة في المصحف — أو اختر أحد الاقتراحات أعلاه" />
      )}

      <div className="footnote">
        كيف يعمل البحث؟ يُطبَّع النص العربي (إزالة التشكيل والعلامات القرآنية، توحيد أإآ→ا وى→ي وة→ه) ثم يُفهرس في
        جدول FTS5 — فتكون النتائج فورية حتى مع التشكيل المختلف.
      </div>
    </>
  );
}
