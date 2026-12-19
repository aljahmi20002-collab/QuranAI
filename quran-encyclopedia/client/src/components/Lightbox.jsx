import { useEffect } from 'react';

/**
 * عارض الصور المكبّر مع تنقّل
 * items: [{ src, caption }]
 */
export default function Lightbox({ items, index, onClose, onIndex }) {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') onIndex((index + 1) % items.length);
      if (e.key === 'ArrowLeft') onIndex((index - 1 + items.length) % items.length);
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [index, items.length, onClose, onIndex]);

  if (index == null || !items[index]) return null;
  const item = items[index];

  return (
    <div className="lightbox" onClick={onClose}>
      <button className="lb-close" onClick={onClose} aria-label="إغلاق">
        ✕
      </button>
      {items.length > 1 && (
        <>
          <button
            className="lb-nav prev"
            onClick={(e) => {
              e.stopPropagation();
              onIndex((index - 1 + items.length) % items.length);
            }}
            aria-label="السابق"
          >
            ›
          </button>
          <button
            className="lb-nav next"
            onClick={(e) => {
              e.stopPropagation();
              onIndex((index + 1) % items.length);
            }}
            aria-label="التالي"
          >
            ‹
          </button>
        </>
      )}
      <img
        src={item.src}
        alt={item.caption || ''}
        onClick={(e) => e.stopPropagation()}
      />
      <div className="lb-bar" onClick={(e) => e.stopPropagation()}>
        <b>{item.caption}</b>
        <span>
          {index + 1} / {items.length}
        </span>
        <a className="btn sm" href={item.src} download target="_blank" rel="noreferrer">
          ⬇ تنزيل
        </a>
      </div>
    </div>
  );
}
