import { bandColor } from '../lib/format';
import type { JobMatch, ScoreDimension } from '../lib/types';

/** Circular match-score indicator. */
export function MatchScore({
  score,
  band,
  size = 60,
  thickness = 6,
}: {
  score: number;
  band?: string;
  size?: number;
  thickness?: number;
}) {
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, score));
  const offset = circumference * (1 - clamped / 100);
  const color = bandColor(band ?? (clamped >= 80 ? 'excellent' : clamped >= 65 ? 'strong' : clamped >= 50 ? 'moderate' : 'stretch'));

  return (
    <div className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" role="img" aria-label={`${clamped}% match`}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#e2e8f0"
          strokeWidth={thickness}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color.stroke}
          strokeWidth={thickness}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-[stroke-dashoffset] duration-700 ease-out"
        />
      </svg>
      <span className={`absolute text-sm font-bold tabular-nums ${color.text}`} style={{ fontSize: size < 52 ? 12 : 14 }}>
        {clamped}
        <span className="text-[0.7em] font-semibold">%</span>
      </span>
    </div>
  );
}

const DIMENSION_LABELS: Record<string, string> = {
  skills: 'Skills coverage',
  role: 'Role alignment',
  experience: 'Experience fit',
  semantic: 'Context similarity',
  location: 'Location & work mode',
};

/** Horizontal bars explaining how each weighted component contributed. */
export function ScoreBreakdown({ match }: { match: JobMatch }) {
  const entries = Object.entries(match.breakdown) as [keyof JobMatch['breakdown'], ScoreDimension][];

  return (
    <div className="space-y-3">
      {entries.map(([key, dimension]) => (
        <div key={key}>
          <div className="flex items-baseline justify-between gap-3 text-xs">
            <span className="font-semibold text-navy-800">
              {DIMENSION_LABELS[key] ?? key}
              <span className="ml-1.5 font-normal text-slate-400">weight {dimension.weight}%</span>
            </span>
            <span className="font-semibold tabular-nums text-slate-700">
              {dimension.score}%
              <span className="ml-1 font-normal text-slate-400">→ +{dimension.contribution}</span>
            </span>
          </div>
          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-gradient-to-r from-navy-700 to-brand-500 transition-all duration-500"
              style={{ width: `${Math.max(4, dimension.score)}%` }}
            />
          </div>
          <p className="mt-1 text-xs text-slate-500">{dimension.note}</p>
        </div>
      ))}
    </div>
  );
}

/** Stacked bar showing how matches are distributed across score bands. */
export function BandDistribution({
  distribution,
  total,
}: {
  distribution: Record<string, number>;
  total: number;
}) {
  const segments = [
    { key: 'excellent', label: 'Excellent (80%+)', color: 'bg-emerald-500' },
    { key: 'strong', label: 'Strong (65–79%)', color: 'bg-brand-500' },
    { key: 'moderate', label: 'Moderate (50–64%)', color: 'bg-amber-400' },
    { key: 'stretch', label: 'Stretch (<50%)', color: 'bg-slate-300' },
  ];

  if (!total) {
    return <p className="text-sm text-slate-500">No matches to analyse yet.</p>;
  }

  return (
    <div>
      <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100">
        {segments.map((segment) => {
          const value = distribution[segment.key] ?? 0;
          if (!value) return null;
          return (
            <div
              key={segment.key}
              className={`${segment.color} transition-all duration-500`}
              style={{ width: `${(value / total) * 100}%` }}
              title={`${segment.label}: ${value}`}
            />
          );
        })}
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3">
        {segments.map((segment) => (
          <div key={segment.key} className="flex items-center gap-2">
            <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${segment.color}`} />
            <div className="min-w-0">
              <dt className="truncate text-xs text-slate-500">{segment.label}</dt>
              <dd className="text-sm font-semibold tabular-nums text-navy-900">{distribution[segment.key] ?? 0}</dd>
            </div>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Generic horizontal bar chart for category counts. */
export function HorizontalBars({
  items,
  max,
  valueFormatter = (value: number) => String(value),
  accent = 'bg-brand-500',
}: {
  items: { label: string; value: number; hint?: string }[];
  max?: number;
  valueFormatter?: (value: number) => string;
  accent?: string;
}) {
  if (!items.length) return <p className="text-sm text-slate-500">No data yet.</p>;
  const ceiling = max ?? Math.max(...items.map((item) => item.value), 1);

  return (
    <div className="space-y-3">
      {items.map((item) => (
        <div key={item.label}>
          <div className="flex items-baseline justify-between gap-3">
            <span className="truncate text-sm font-medium text-navy-800" title={item.label}>
              {item.label}
            </span>
            <span className="shrink-0 text-sm font-semibold tabular-nums text-slate-700">
              {valueFormatter(item.value)}
              {item.hint && <span className="ml-1 text-xs font-normal text-slate-400">{item.hint}</span>}
            </span>
          </div>
          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full ${accent} transition-all duration-500`}
              style={{ width: `${Math.max(3, (item.value / ceiling) * 100)}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Vertical column chart for compact comparisons. */
export function ColumnChart({
  items,
  valueFormatter = (value: number) => String(value),
}: {
  items: { label: string; value: number }[];
  valueFormatter?: (value: number) => string;
}) {
  if (!items.length) return <p className="text-sm text-slate-500">No data yet.</p>;
  const ceiling = Math.max(...items.map((item) => item.value), 1);

  return (
    <div className="flex h-48 items-end gap-3">
      {items.map((item) => (
        <div key={item.label} className="flex min-w-0 flex-1 flex-col items-center gap-2">
          <span className="text-xs font-semibold tabular-nums text-slate-700">{valueFormatter(item.value)}</span>
          <div className="flex w-full flex-1 items-end rounded-t-lg bg-slate-100/70">
            <div
              className="w-full rounded-t-lg bg-gradient-to-t from-navy-800 to-brand-500 transition-all duration-500"
              style={{ height: `${Math.max(4, (item.value / ceiling) * 100)}%` }}
            />
          </div>
          <span className="w-full truncate text-center text-[11px] font-medium text-slate-500" title={item.label}>
            {item.label}
          </span>
        </div>
      ))}
    </div>
  );
}
