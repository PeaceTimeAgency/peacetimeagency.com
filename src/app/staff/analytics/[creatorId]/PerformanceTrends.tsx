"use client";

import { useState } from "react";

type Session = {
  startTime: string;
  durationSeconds: number;
  diamonds: number;
  impressions: number;
  viewers: number;
  averageWatchSeconds: number;
  newFollowers: number;
};

const metrics = [
  { key: "diamonds", label: "Diamonds" },
  { key: "impressions", label: "Impressions" },
  { key: "viewers", label: "Viewers" },
  { key: "averageWatchSeconds", label: "Average Watch Time" },
  { key: "newFollowers", label: "New Followers" },
  { key: "diamondsPerHour", label: "Diamonds per Live Hour" },
] as const;

type Metric = (typeof metrics)[number]["key"];

function getValue(session: Session, metric: Metric): number | null {
  const value = metric === "diamondsPerHour"
    ? session.durationSeconds > 0
      ? session.diamonds * 3600 / session.durationSeconds
      : null
    : metric === "averageWatchSeconds" && session.viewers === 0
      ? null
      : session[metric];
  return value !== null && Number.isFinite(value) && value >= 0 ? value : null;
}

function formatValue(value: number, metric: Metric): string {
  if (metric === "averageWatchSeconds") {
    return `${Math.floor(value / 60)}m ${Math.floor(value % 60)}s`;
  }
  return value.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

function formatDate(value: string, detailed = false): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago",
    month: "short",
    day: "numeric",
    ...(detailed ? { hour: "numeric", minute: "2-digit" } : {}),
  }).format(new Date(value));
}

export default function PerformanceTrends({ sessions }: { sessions: Session[] }) {
  const [metric, setMetric] = useState<Metric>("diamonds");
  const [selected, setSelected] = useState<number | null>(null);
  const ordered = [...sessions].filter(s => Number.isFinite(Date.parse(s.startTime)))
    .sort((a, b) => Date.parse(a.startTime) - Date.parse(b.startTime));
  const values = ordered.map(s => getValue(s, metric));
  const valid = values.filter((v): v is number => v !== null);
  const max = Math.max(1, ...valid);
  const left = 100, right = 780, top = 20, bottom = 240;
  const x = (i: number) => ordered.length <= 1 ? (left + right) / 2 : left + i * (right - left) / (ordered.length - 1);
  const y = (v: number) => bottom - v / max * (bottom - top);
  const path = values.map((v, i) => v === null ? "" : `${i === 0 || values[i - 1] === null ? "M" : "L"}${x(i)},${y(v)}`).join(" ");
  const label = metrics.find(m => m.key === metric)?.label ?? "Performance";
  const active = selected !== null && values[selected] != null ? selected : null;
  const ticks = [...new Set(Array.from({ length: Math.min(5, ordered.length) }, (_, i) => Math.round(i * (ordered.length - 1) / Math.max(1, Math.min(5, ordered.length) - 1))))];

  return (
    <section className="space-y-5 rounded-2xl border border-border bg-background p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold">Performance Trends</h2>
          <p className="mt-2 text-sm text-foreground-muted">Compare individual Live sessions in the selected month.</p>
        </div>
        <select aria-label="Performance metric" value={metric} onChange={e => { setMetric(e.target.value as Metric); setSelected(null); }} className="rounded-xl border border-border bg-background px-4 py-3 text-sm">
          {metrics.map(m => <option key={m.key} value={m.key}>{m.label}</option>)}
        </select>
      </div>
      {valid.length === 0 ? <p className="py-10 text-center text-sm text-foreground-muted">No available values for this metric.</p> : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-border p-4">
              <p className="text-xs text-foreground-muted">Highest session value</p>
              <p className="mt-2 text-2xl font-black text-primary">{formatValue(Math.max(...valid), metric)}</p>
            </div>
            <div className="rounded-xl border border-border p-4">
              <p className="text-xs text-foreground-muted">Sessions with available values</p>
              <p className="mt-2 text-2xl font-black">{valid.length} / {ordered.length}</p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <svg viewBox="0 0 800 280" className="w-full min-w-[560px]" role="img" aria-label={`${label} by Live session, chronological order`}>
              {[0, 1, 2, 3, 4].map(i => {
                const value = max * i / 4;
                return <g key={i}><line x1={left} x2={right} y1={y(value)} y2={y(value)} stroke="currentColor" opacity="0.12"/><text x={left - 10} y={y(value) + 4} textAnchor="end" fill="currentColor" opacity="0.65" fontSize="11">{formatValue(value, metric)}</text></g>;
              })}
              <path d={path} fill="none" stroke="#ff365e" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round"/>
              {values.map((v, i) => v === null ? null : <circle key={i} cx={x(i)} cy={y(v)} r={active === i ? 6 : 3.5} fill="#ff365e" onMouseEnter={() => setSelected(i)} onClick={() => setSelected(i)}><title>{formatDate(ordered[i].startTime, true)} CT: {formatValue(v, metric)}</title></circle>)}
              {ticks.map(i => <text key={i} x={x(i)} y={bottom + 22} textAnchor="middle" fontSize="11" fill="currentColor" opacity="0.65">{formatDate(ordered[i].startTime)}</text>)}
            </svg>
          </div>
          <label className="block text-sm text-foreground-muted">
            Inspect a session
            <select value={active ?? ""} onChange={e => setSelected(e.target.value === "" ? null : Number(e.target.value))} className="mt-2 block w-full rounded-xl border border-border bg-background px-4 py-3 text-sm">
              <option value="">Select a session</option>
              {ordered.map((s, i) => values[i] === null ? null : <option key={i} value={i}>{formatDate(s.startTime, true)} CT</option>)}
            </select>
          </label>
          {active !== null && <p className="rounded-xl border border-border p-4 text-sm" aria-live="polite">{formatDate(ordered[active].startTime, true)} CT: <strong>{formatValue(values[active]!, metric)}</strong> {label}</p>}
        </>
      )}
      <p className="text-xs text-foreground-muted">Each point represents an imported Live session, ordered by start time and equally spaced, not elapsed calendar time. Missing values are omitted. Times are Central Time.</p>
    </section>
  );
}
