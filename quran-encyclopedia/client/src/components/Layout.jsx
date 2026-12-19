import { NavLink, useLocation } from 'react-router-dom';

const NAV = [
  { to: '/', ico: '📊', label: 'لوحة القرآن', end: true },
  { to: '/surahs', ico: '📖', label: 'السور' },
  { to: '/reports', ico: '🗂️', label: 'التقارير' },
  { to: '/search', ico: '🔍', label: 'البحث' },
];

const TITLES = {
  '/': ['لوحة المعلومات العامة', 'مؤشرات الموسوعة القرآنية المصورة'],
  '/surahs': ['فهرس السور', '114 سورة — بطاقات وجدول تفاعلي'],
  '/reports': ['التقارير والمؤشرات', 'تقارير قابلة للتصدير والطباعة'],
  '/search': ['البحث في القرآن', 'بحث نصي دقيق عبر الآيات الستة آلاف'],
};

export default function Layout({ children }) {
  const { pathname } = useLocation();
  const [title, sub] =
    TITLES[pathname] ||
    (pathname.startsWith('/surahs/')
      ? ['لوحة السورة', 'تفاصيل ومؤشرات ومعرض الآيات']
      : ['الموسوعة القرآنية المصورة', '']);

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">﴿</div>
          <div>
            <div className="brand-title">الموسوعة القرآنية المصورة</div>
            <div className="brand-sub">Quran Illustrated Encyclopedia</div>
          </div>
        </div>

        {NAV.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.end}
            className={({ isActive }) => 'nav-link' + (isActive ? ' active' : '')}
          >
            <span className="ico">{n.ico}</span>
            {n.label}
          </NavLink>
        ))}

        <div className="spacer" />
        <div className="sidebar-note">
          <b>منظومة متكاملة</b>
          <br />
          قاعدة بيانات SQLite · بحث FTS5 · 6236 آية · 8491 أصلًا مصورًا
          <br />
          لوحات معلوماتية وتقارير للكمبيوتر والموبايل
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <div>
            <h1>{title}</h1>
            <div className="page-sub">{sub}</div>
          </div>
          <div className="grow" />
          <ThemeToggle />
        </header>
        <main className="content">{children}</main>
      </div>

      <nav className="bottom-nav">
        {NAV.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.end}
            className={({ isActive }) => (isActive ? 'active' : '')}
          >
            <span className="ico">{n.ico}</span>
            {n.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

function ThemeToggle() {
  const toggle = () => {
    const el = document.documentElement;
    const next = el.classList.contains('light') ? 'dark' : 'light';
    el.classList.toggle('light', next === 'light');
    try {
      localStorage.setItem('quran-theme', next);
    } catch { /* تجاهل */ }
  };
  return (
    <button className="icon-btn" onClick={toggle} title="تبديل السمة (فاتح/داكن)" aria-label="تبديل السمة">
      <span id="theme-ico">🌙</span>
    </button>
  );
}
