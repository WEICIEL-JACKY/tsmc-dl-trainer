import type { ChartData } from '../types';

const COLORS = ['#0d9488', '#38bdf8', '#f59e0b', '#fb7185', '#a78bfa', '#34d399'];

export interface NormSeries {
  name: string;
  values: (number | null)[];
}

export interface NormChart {
  type: ChartData['type'];
  title?: string;
  labels: string[];
  unit?: string;
  series: NormSeries[];
}

export function normalizeChart(data: ChartData): NormChart {
  const labels = data.labels ?? [];
  if (data.series && data.series.length) {
    return {
      type: data.type,
      title: data.title,
      labels,
      unit: data.unit,
      series: data.series.map((series) => ({
        name: series.name,
        values: labels.map((_, index) => {
          const value = series.values[index];
          return typeof value === 'number' && Number.isFinite(value) ? value : null;
        }),
      })),
    };
  }
  const values = (data.values ?? []).map((value) => (typeof value === 'number' && Number.isFinite(value) ? value : null));
  return {
    type: data.type,
    title: data.title,
    labels,
    unit: data.unit,
    series: [{ name: data.unit || '數值', values: labels.map((_, index) => values[index] ?? null) }],
  };
}

export function compositionPieEligible(chart: NormChart): boolean {
  if (chart.type !== 'pie' && chart.type !== 'table') return false;
  if (chart.series.length !== 1) return false;
  const values = chart.series[0].values;
  return values.length >= 3 && values.every((value) => value !== null && value > 0);
}

function extent(chart: NormChart): number {
  let max = 0;
  for (const series of chart.series) {
    for (const value of series.values) if (value !== null) max = Math.max(max, value);
  }
  return max || 1;
}

export function DataChart({ data }: { data: ChartData }) {
  const chart = normalizeChart(data);
  const pie = chart.type === 'pie' || compositionPieEligible(chart);
  return (
    <figure data-testid="chart" className="chart-card">
      {chart.title ? <figcaption className="chart-title">{chart.title}</figcaption> : null}
      {chart.type === 'line' ? <LineChart chart={chart} /> : null}
      {chart.type === 'bar' ? <BarChart chart={chart} /> : null}
      {chart.type === 'line' || chart.type === 'bar' ? <SeriesLegend chart={chart} /> : null}
      {chart.type === 'table' ? <ChartTable chart={chart} /> : null}
      {pie ? <PieChart chart={chart} /> : null}
      {chart.unit ? <p className="chart-unit">單位：{chart.unit}</p> : null}
    </figure>
  );
}

function SeriesLegend({ chart }: { chart: NormChart }) {
  return (
    <ul className="pie-legend">
      {chart.series.map((series, index) => (
        <li key={series.name}>
          <span>
            <i style={{ background: COLORS[index % COLORS.length] }} />
            {series.name}
          </span>
        </li>
      ))}
    </ul>
  );
}

function ChartTable({ chart }: { chart: NormChart }) {
  return (
    <div className="table-wrap">
      <table className="q-table">
        <thead>
          <tr>
            <th>項目</th>
            {chart.series.map((series) => (
              <th key={series.name}>{series.name}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {chart.labels.map((label, index) => (
            <tr key={label}>
              <th>{label}</th>
              {chart.series.map((series) => (
                <td key={series.name} className={series.values[index] === null ? 'missing' : undefined}>
                  {series.values[index] === null ? '？' : series.values[index]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function BarChart({ chart }: { chart: NormChart }) {
  const max = extent(chart);
  const width = 360;
  const height = 210;
  const left = 28;
  const bottom = 32;
  const top = 12;
  const plotW = width - left - 8;
  const plotH = height - top - bottom;
  const group = plotW / Math.max(1, chart.labels.length);
  const barW = Math.max(4, (group * 0.72) / chart.series.length);
  return (
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={chart.title || '長條圖'} className="chart-svg">
      {[0, 0.5, 1].map((tick) => {
        const y = top + plotH * (1 - tick);
        return <line key={tick} x1={left} x2={width - 8} y1={y} y2={y} className="grid-line" />;
      })}
      {chart.labels.map((label, index) => {
        const x0 = left + index * group + (group - barW * chart.series.length) / 2;
        return (
          <g key={label}>
            {chart.series.map((series, seriesIndex) => {
              const value = series.values[index];
              if (value === null) return null;
              const h = (value / max) * plotH;
              return (
                <rect
                  key={series.name}
                  x={x0 + seriesIndex * barW}
                  y={top + plotH - h}
                  width={barW - 2}
                  height={Math.max(0, h)}
                  rx="2"
                  fill={COLORS[seriesIndex % COLORS.length]}
                />
              );
            })}
            <text x={left + index * group + group / 2} y={height - 10} textAnchor="middle" className="axis-label">
              {label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function LineChart({ chart }: { chart: NormChart }) {
  const max = extent(chart);
  const width = 360;
  const height = 210;
  const left = 28;
  const bottom = 32;
  const top = 16;
  const plotW = width - left - 10;
  const plotH = height - top - bottom;
  const step = chart.labels.length > 1 ? plotW / (chart.labels.length - 1) : plotW;
  const xAt = (index: number) => left + (chart.labels.length > 1 ? index * step : plotW / 2);
  const yAt = (value: number) => top + plotH - (value / max) * plotH;
  return (
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={chart.title || '折線圖'} className="chart-svg">
      {[0, 0.5, 1].map((tick) => {
        const y = top + plotH * (1 - tick);
        return <line key={tick} x1={left} x2={width - 8} y1={y} y2={y} className="grid-line" />;
      })}
      {chart.series.map((series, seriesIndex) => {
        const color = COLORS[seriesIndex % COLORS.length];
        let d = '';
        let pen = false;
        series.values.forEach((value, index) => {
          if (value === null) {
            pen = false;
            return;
          }
          d += `${pen ? 'L' : 'M'} ${xAt(index)} ${yAt(value)} `;
          pen = true;
        });
        return (
          <g key={series.name}>
            <path d={d.trim()} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
            {series.values.map((value, index) =>
              value === null ? null : <circle key={index} cx={xAt(index)} cy={yAt(value)} r="3.5" fill={color} />,
            )}
          </g>
        );
      })}
      {chart.labels.map((label, index) => (
        <text key={label} x={xAt(index)} y={height - 10} textAnchor="middle" className="axis-label">
          {label}
        </text>
      ))}
    </svg>
  );
}

export function piePaths(values: number[], cx = 80, cy = 80, r = 62): string[] {
  const sum = values.reduce((total, value) => total + value, 0) || 1;
  let angle = -Math.PI / 2;
  return values.map((value) => {
    const slice = (value / sum) * Math.PI * 2;
    const start = angle;
    const end = angle + slice;
    angle = end;
    if (slice >= Math.PI * 2 - 0.0001) {
      return `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx - 0.01} ${cy - r} Z`;
    }
    const large = slice > Math.PI ? 1 : 0;
    const x0 = cx + r * Math.cos(start);
    const y0 = cy + r * Math.sin(start);
    const x1 = cx + r * Math.cos(end);
    const y1 = cy + r * Math.sin(end);
    return `M ${cx} ${cy} L ${x0} ${y0} A ${r} ${r} 0 ${large} 1 ${x1} ${y1} Z`;
  });
}

function PieChart({ chart }: { chart: NormChart }) {
  const values = chart.series[0].values.map((value) => value ?? 0);
  const sum = values.reduce((total, value) => total + value, 0) || 1;
  const paths = piePaths(values);
  return (
    <div className="pie-row">
      <svg viewBox="0 0 160 160" role="img" aria-label={chart.title || '圓餅圖'} className="pie-svg">
        {paths.map((d, index) => (
          <path key={chart.labels[index] || index} d={d} fill={COLORS[index % COLORS.length]} />
        ))}
      </svg>
      <ul className="pie-legend">
        {chart.labels.map((label, index) => (
          <li key={label}>
            <i style={{ background: COLORS[index % COLORS.length] }} />
            <span>
              {label} {Math.round((values[index] / sum) * 100)}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function TrendChart({ points, label }: { points: { date: string; score: number | null }[]; label: string }) {
  const width = 360;
  const height = 180;
  const left = 28;
  const top = 12;
  const bottom = 28;
  const plotW = width - left - 8;
  const plotH = height - top - bottom;
  const step = points.length > 1 ? plotW / (points.length - 1) : plotW;
  const coords = points.map((point, index) => ({
    x: left + (points.length > 1 ? index * step : plotW / 2),
    y: point.score === null ? null : top + plotH - (point.score / 100) * plotH,
    date: point.date,
    score: point.score,
  }));
  let d = '';
  let pen = false;
  for (const point of coords) {
    if (point.y === null) {
      pen = false;
      continue;
    }
    d += `${pen ? 'L' : 'M'} ${point.x} ${point.y} `;
    pen = true;
  }
  const has = points.some((point) => point.score !== null);
  return (
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label} className="chart-svg">
      {[0, 50, 100].map((tick) => {
        const y = top + plotH - (tick / 100) * plotH;
        return (
          <g key={tick}>
            <line x1={left} x2={width - 8} y1={y} y2={y} className="grid-line" />
            <text x={2} y={y + 4} className="axis-label">
              {tick}
            </text>
          </g>
        );
      })}
      {has ? <path d={d.trim()} fill="none" stroke="#0d9488" strokeWidth="2.5" strokeLinejoin="round" /> : null}
      {coords.map((point) =>
        point.y === null ? null : <circle key={point.date} cx={point.x} cy={point.y} r="3.5" fill="#0d9488" />,
      )}
      {coords.map((point, index) =>
        index % Math.ceil(points.length / 6) === 0 ? (
          <text key={point.date} x={point.x} y={height - 8} textAnchor="middle" className="axis-label">
            {point.date}
          </text>
        ) : null,
      )}
      {has ? null : <text x={width / 2} y={height / 2} textAnchor="middle" className="axis-label">尚無紀錄</text>}
    </svg>
  );
}

export function RadarChart({ values, labels }: { values: number[]; labels: string[] }) {
  const cx = 150;
  const cy = 150;
  const r = 78;
  const n = Math.max(3, labels.length);
  const point = (index: number, ratio: number) => {
    const angle = -Math.PI / 2 + (index * 2 * Math.PI) / n;
    return [cx + r * ratio * Math.cos(angle), cy + r * ratio * Math.sin(angle)];
  };
  const grid = [0.25, 0.5, 0.75, 1].map((ratio) =>
    Array.from({ length: n }, (_, index) => point(index, ratio).join(',')).join(' '),
  );
  const poly = values
    .slice(0, n)
    .map((value, index) => point(index, Math.max(0, Math.min(100, value)) / 100).join(','))
    .join(' ');
  const short = ['英文', '數學', '長字', '適性', '面試'];
  return (
    <div>
      <svg viewBox="0 0 300 300" role="img" aria-label={`能力雷達：${labels.map((label, index) => `${label} ${values[index] ?? 0}`).join('、')}`} className="chart-svg">
        {grid.map((points) => (
          <polygon key={points} points={points} className="radar-grid" />
        ))}
        {Array.from({ length: n }, (_, index) => {
          const [x, y] = point(index, 1);
          return <line key={index} x1={cx} y1={cy} x2={x} y2={y} className="grid-line" />;
        })}
        <polygon points={poly} className="radar-shape" />
        {labels.slice(0, n).map((_, index) => {
          const [x, y] = point(index, 1.28);
          return (
            <text key={short[index] || index} x={x} y={y} textAnchor="middle" dominantBaseline="middle" className="radar-label">
              {short[index] || labels[index]}
            </text>
          );
        })}
      </svg>
      <ul className="radar-legend">
        {labels.map((label, index) => (
          <li key={label}>
            <b>{label}</b>
            <span>{values[index] ?? 0}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function MeterList({ rows }: { rows: { label: string; value: number | null }[] }) {
  return (
    <div className="meter-list">
      {rows.map((row) => (
        <div key={row.label} className="meter">
          <div className="meter-top">
            <span>{row.label}</span>
            <b>{row.value === null ? '—' : `${row.value}%`}</b>
          </div>
          <svg viewBox="0 0 100 8" className="meter-svg" aria-hidden="true">
            <rect x="0" y="0" width="100" height="8" rx="4" className="meter-track" />
            <rect x="0" y="0" width={Math.max(0, Math.min(100, row.value ?? 0))} height="8" rx="4" fill="#0d9488" />
          </svg>
        </div>
      ))}
    </div>
  );
}
