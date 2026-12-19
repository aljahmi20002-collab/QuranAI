import {
  ResponsiveContainer,
  BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Cell,
  PieChart, Pie, Legend,
  LineChart, Line, AreaChart, Area,
} from 'recharts';

const AXIS = { stroke: 'currentColor', fontSize: 11 };

function Tip({ active, payload, label, formatter }) {
  if (!active || !payload || !payload.length) return null;
  return (
    <div style={{ background: 'var(--panel-3)', border: '1px solid var(--line-strong)', borderRadius: 10, padding: '8px 12px', fontSize: 12 }}>
      <div style={{ fontWeight: 800, marginBottom: 4 }}>{label}</div>
      {payload.map((p, i) => (
        <div key={i} style={{ color: 'var(--text-soft)' }}>
          {p.name}: <b style={{ color: p.color || 'var(--accent)' }}>{formatter ? formatter(p.value) : p.value}</b>
        </div>
      ))}
    </div>
  );
}

/** رسم أعمدة عام (عمودي أو أفقي) */
export function BarBox({
  data, xKey, bars, height = 270, layout = 'vertical',
  horizontalTick = false, formatter, barSize,
}) {
  const isH = layout === 'horizontal';
  return (
    <div className="chart-box" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          layout={isH ? 'vertical' : 'horizontal'}
          margin={{ top: 8, right: 12, bottom: 4, left: isH ? 8 : 0 }}
          barGap={2}
        >
          <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" vertical={isH} horizontal={!isH} />
          {isH ? (
            <XAxis type="number" tick={{ fill: 'var(--text-faint)', fontSize: 11 }} axisLine={false} tickLine={false} />
          ) : (
            <XAxis
              dataKey={xKey}
              tick={{ fill: 'var(--text-faint)', fontSize: horizontalTick ? 10 : 11 }}
              axisLine={false}
              tickLine={false}
              interval="preserveStartEnd"
              minTickGap={12}
            />
          )}
          <YAxis
            type={isH ? 'category' : 'number'}
            dataKey={isH ? xKey : undefined}
            width={isH ? 92 : 44}
            tick={{ fill: 'var(--text-faint)', fontSize: 11 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip content={<Tip formatter={formatter} />} cursor={{ fill: 'var(--accent-soft)' }} />
          {bars.map((b) => (
            <Bar
              key={b.key}
              dataKey={b.key}
              name={b.name || b.key}
              fill={b.color || 'var(--accent)'}
              radius={isH ? [0, 6, 6, 0] : [6, 6, 0, 0]}
              barSize={barSize}
              background={{ fill: 'var(--panel-3)', radius: 6 }}
            >
              {b.colors ? (
                data.map((_, i) => <Cell key={i} fill={b.colors(data[i], i)} />)
              ) : null}
            </Bar>
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** رسم دائري (pie/donut) */
export function PieBox({ data, dataKey, nameKey = 'name', colors, height = 270, formatter }) {
  const palette = colors || ['var(--accent)', 'var(--gold)', 'var(--info)', 'var(--violet)', 'var(--danger)'];
  return (
    <div className="chart-box" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey={dataKey}
            nameKey={nameKey}
            innerRadius="58%"
            outerRadius="86%"
            paddingAngle={3}
            strokeWidth={0}
          >
            {data.map((_, i) => (
              <Cell key={i} fill={palette[i % palette.length]} />
            ))}
          </Pie>
          <Tooltip content={<Tip formatter={formatter} />} />
          <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" iconSize={9} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}

/** رسم خطي/مساحي عام */
export function LineBox({ data, xKey, lines, height = 270, area = false, formatter, type = 'monotone' }) {
  const Cmp = area ? AreaChart : LineChart;
  const CmpChild = area ? Area : Line;
  return (
    <div className="chart-box" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <Cmp data={data} margin={{ top: 8, right: 14, bottom: 4, left: 0 }}>
          <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" />
          <XAxis
            dataKey={xKey}
            tick={{ fill: 'var(--text-faint)', fontSize: 11 }}
            axisLine={false} tickLine={false}
            interval="preserveStartEnd" minTickGap={18}
          />
          <YAxis
            width={44}
            tick={{ fill: 'var(--text-faint)', fontSize: 11 }}
            axisLine={false} tickLine={false}
          />
          <Tooltip content={<Tip formatter={formatter} />} cursor={{ stroke: 'var(--accent)', strokeDasharray: '4 4' }} />
          {lines.map((l) => (
            <CmpChild
              key={l.key}
              type={type}
              dataKey={l.key}
              name={l.name || l.key}
              stroke={l.color || 'var(--accent)'}
              fill={l.color || 'var(--accent)'}
              fillOpacity={area ? 0.18 : 0}
              strokeWidth={2.4}
              dot={false}
              activeDot={{ r: 4 }}
            />
          ))}
        </Cmp>
      </ResponsiveContainer>
    </div>
  );
}
