import { useMemo, useState } from 'react';

/**
 * جدول بيانات عام قابل للفرز
 * columns: [{ key, label, align?, sortable?, render?, sortValue? }]
 */
export default function DataTable({ columns, rows, defaultSort, rowKey, onRowClick, dense }) {
  const [sort, setSort] = useState(defaultSort || null); // {key, dir}

  const sorted = useMemo(() => {
    if (!sort) return rows;
    const col = columns.find((c) => c.key === sort.key);
    const get =
      col?.sortValue ||
      ((r) => (col && col.sortValue ? col.sortValue(r) : r[sort.key]));
    const mul = sort.dir === 'desc' ? -1 : 1;
    return [...rows].sort((a, b) => {
      const va = get(a);
      const vb = get(b);
      if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * mul;
      return String(va ?? '').localeCompare(String(vb ?? ''), 'ar') * mul;
    });
  }, [rows, sort, columns]);

  const toggle = (col) => {
    if (col.sortable === false) return;
    setSort((s) =>
      s && s.key === col.key
        ? { key: col.key, dir: s.dir === 'asc' ? 'desc' : 'asc' }
        : { key: col.key, dir: 'asc' }
    );
  };

  return (
    <div className="table-wrap">
      <table className="data" style={dense ? { fontSize: 12 } : undefined}>
        <thead>
          <tr>
            {columns.map((c) => (
              <th
                key={c.key}
                className={c.sortable === false ? '' : 'sortable'}
                style={{ textAlign: c.align || 'start' }}
                onClick={() => toggle(c)}
              >
                {c.label}
                {sort?.key === c.key ? (sort.dir === 'asc' ? ' ▲' : ' ▼') : ''}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((r, i) => (
            <tr
              key={rowKey ? rowKey(r) : i}
              onClick={onRowClick ? () => onRowClick(r) : undefined}
              style={onRowClick ? { cursor: 'pointer' } : undefined}
            >
              {columns.map((c) => (
                <td key={c.key} style={{ textAlign: c.align || 'start' }}>
                  {c.render ? c.render(r) : r[c.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
