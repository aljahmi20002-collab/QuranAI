/** بطاقات المؤشرات (KPI) */
export function Kpi({ label, value, unit, foot, icon, color = 'var(--accent)' }) {
  return (
    <div className="kpi" style={{ '--kpi-color': color }}>
      <span className="ico">{icon}</span>
      <div className="kpi-label">{label}</div>
      <div className="kpi-value">
        {value}
        {unit ? <small> {unit}</small> : null}
      </div>
      {foot ? <div className="kpi-foot">{foot}</div> : null}
    </div>
  );
}

/** حالة تحميل موحدة */
export function Loading({ label = 'جارٍ تحميل البيانات…' }) {
  return (
    <div className="loading">
      <div className="spinner" />
      {label}
    </div>
  );
}

/** حالة خطأ موحدة */
export function ErrorBox({ error, onRetry }) {
  return (
    <div className="error-box card">
      <div style={{ fontSize: 34 }}>⚠️</div>
      <b>تعذّر تحميل البيانات</b>
      <div style={{ fontSize: 13, margin: '6px 0 12px' }}>{String(error)}</div>
      {onRetry ? (
        <button className="btn" onClick={onRetry}>
          🔄 إعادة المحاولة
        </button>
      ) : null}
    </div>
  );
}

/** حالة فراغ */
export function Empty({ icon = '📭', text }) {
  return (
    <div className="empty card">
      <span className="ico">{icon}</span>
      {text}
    </div>
  );
}

/** شريط تقدم بنسبة */
export function Progress({ value, danger = false }) {
  const v = Math.max(0, Math.min(100, Number(value) || 0));
  return (
    <div className={'progress' + (danger ? ' danger' : '')} title={`${v.toFixed(1)}%`}>
      <i style={{ width: `${v}%` }} />
    </div>
  );
}
