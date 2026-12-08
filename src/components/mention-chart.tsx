import { formatPercent, formatWeek } from "../lib/format";
import type { DatePoint, EngineId } from "../lib/types";
import { ENGINE_LABELS, ENGINE_ORDER } from "../lib/types";

const ENGINE_COLORS: Record<EngineId, string> = {
  gemini: "#1d6b56",
  perplexity: "#24639a",
  openai: "#a15c28",
  anthropic: "#6a4c86",
};

const WIDTH = 720;
const HEIGHT = 248;
const PAD = { top: 16, right: 16, bottom: 36, left: 40 };

function xAt(index: number, count: number): number {
  const inner = WIDTH - PAD.left - PAD.right;
  if (count <= 1) return PAD.left + inner / 2;
  return PAD.left + (index / (count - 1)) * inner;
}

function yAt(rate: number): number {
  const inner = HEIGHT - PAD.top - PAD.bottom;
  return PAD.top + (1 - rate) * inner;
}

function segments(series: DatePoint[], value: (point: DatePoint) => number | null): string[] {
  const paths: string[] = [];
  let current: string[] = [];
  series.forEach((point, index) => {
    const rate = value(point);
    if (rate === null) {
      if (current.length > 1) paths.push(current.join(" "));
      current = [];
      return;
    }
    current.push(`${xAt(index, series.length)},${yAt(rate)}`);
    if (index === series.length - 1 && current.length > 1) paths.push(current.join(" "));
  });
  return paths;
}

export function MentionChart({ series }: { series: DatePoint[] }) {
  if (series.length === 0) {
    return <p className="empty">No successful answers yet.</p>;
  }

  const first = series[0];
  const last = series[series.length - 1];
  const label = `Mention rate moved from ${formatPercent(first.mentionRate)} on ${formatWeek(first.date)} to ${formatPercent(last.mentionRate)} on ${formatWeek(last.date)}.`;
  const engines = ENGINE_ORDER.filter((engine) => series.some((point) => point.byEngine[engine]));
  const grid = [0, 0.5, 1];

  return (
    <figure className="chart-block">
      <div className="chart-scroll">
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={label}>
        {grid.map((rate) => (
          <g key={rate}>
            <line
              x1={PAD.left}
              x2={WIDTH - PAD.right}
              y1={yAt(rate)}
              y2={yAt(rate)}
              className="grid-line"
            />
            <text x={PAD.left - 8} y={yAt(rate) + 4} className="axis-label" textAnchor="end">
              {formatPercent(rate)}
            </text>
          </g>
        ))}
        {engines.map((engine) =>
          segments(series, (point) => {
            const stat = point.byEngine[engine];
            return stat && stat.total > 0 ? stat.mentioned / stat.total : null;
          }).map((path, index) => (
            <polyline key={`${engine}-${index}`} points={path} className="series-line" stroke={ENGINE_COLORS[engine]} />
          )),
        )}
        {segments(series, (point) => point.mentionRate).map((path, index) => (
          <polyline key={`overall-${index}`} points={path} className="series-line overall" />
        ))}
        {series.map((point, index) => (
          <circle key={point.date} cx={xAt(index, series.length)} cy={yAt(point.mentionRate)} r="3.5" className="series-dot" />
        ))}
        {series.map((point, index) => (
          <text
            key={`${point.date}-label`}
            x={xAt(index, series.length)}
            y={HEIGHT - 10}
            className="axis-label"
            textAnchor="middle"
          >
            {formatWeek(point.date)}
          </text>
        ))}
      </svg>
      </div>
      <figcaption className="legend">
        <span><i className="swatch overall" /> Overall</span>
        {engines.map((engine) => (
          <span key={engine}>
            <i className="swatch" style={{ background: ENGINE_COLORS[engine] }} /> {ENGINE_LABELS[engine]}
          </span>
        ))}
      </figcaption>
      <div className="chart-scroll">
      <table className="data-table">
        <caption>Mention rate by week</caption>
        <thead>
          <tr>
            <th scope="col">Week</th>
            <th scope="col">Overall</th>
            {engines.map((engine) => (
              <th key={engine} scope="col">{ENGINE_LABELS[engine]}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {series.map((point) => (
            <tr key={point.date}>
              <th scope="row">{formatWeek(point.date)}</th>
              <td>{formatPercent(point.mentionRate)}</td>
              {engines.map((engine) => {
                const stat = point.byEngine[engine];
                return <td key={engine}>{stat && stat.total > 0 ? formatPercent(stat.mentioned / stat.total) : "—"}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </figure>
  );
}
