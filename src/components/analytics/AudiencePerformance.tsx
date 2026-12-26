import type { MonthlyAnalyticsSummary } from "@/lib/analytics/summary";

const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

function ratio(numerator: number, denominator: number): string {
  return denominator > 0 ? `${(numerator / denominator * 100).toFixed(2)}%` : "—";
}

function hourly(value: number, seconds: number): string {
  return seconds > 0 ? decimal.format(value * 3600 / seconds) : "—";
}

function duration(seconds: number): string {
  const rounded = Math.round(seconds);
  return `${Math.floor(rounded / 60)}m ${rounded % 60}s`;
}

export default function AudiencePerformance({ summary }: { summary: MonthlyAnalyticsSummary }) {
  if (summary.sessionCount === 0) return null;

  const stages = [
    { label: "Impressions", value: summary.impressions, width: "100%", color: "bg-rose-600" },
    { label: "Viewers", value: summary.viewers, width: "80%", color: "bg-rose-700" },
    { label: "Gifters", value: summary.gifters, width: "60%", color: "bg-rose-800" },
  ];
  const ratios = [
    `${ratio(summary.viewers, summary.impressions)} viewer-to-impression ratio`,
    `${ratio(summary.gifters, summary.viewers)} gifter-to-viewer ratio`,
  ];
  const metrics = [
    { label: "Diamonds per Live hour", value: hourly(summary.diamonds, summary.totalLiveSeconds) },
    { label: "Viewers per Live hour", value: hourly(summary.viewers, summary.totalLiveSeconds) },
    { label: "New followers per Live hour", value: hourly(summary.newFollowers, summary.totalLiveSeconds) },
    { label: "Average watch time", value: summary.viewers > 0 ? duration(summary.averageWatchSeconds) : "—" },
    { label: "Follower-to-viewer ratio", value: ratio(summary.newFollowers, summary.viewers) },
    { label: "Commenter-to-viewer ratio", value: ratio(summary.commenters, summary.viewers) },
  ];

  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.02] p-4 sm:p-6 text-white">
      <h2 className="text-lg font-semibold">Audience Performance Funnel</h2>
      <p className="mt-1 text-sm text-white/60">Audience activity across imported Live sessions in the selected month.</p>
      <div className="mx-auto mt-6 max-w-2xl space-y-3 text-center">
        {stages.map((stage, index) => (
          <div key={stage.label} className="space-y-3">
            <div style={{ width: stage.width }} className={`mx-auto rounded-xl px-2 py-4 ${stage.color}`}>
              <p className="text-sm text-white/90">{stage.label}</p>
              <p className="mt-1 break-words text-xl font-bold tabular-nums sm:text-2xl">{number.format(stage.value)}</p>
            </div>
            {index < ratios.length && <p className="text-sm text-white/70">↓ {ratios[index]}</p>}
          </div>
        ))}
      </div>
      <p className="mt-4 text-xs leading-relaxed text-white/60">Funnel widths are illustrative, not proportional. Counts are summed across sessions and may include repeat individuals. Ratios are not verified unique-user conversions.</p>
      <div className="mt-6 border-t border-white/10 pt-6">
        <h2 className="text-lg font-semibold">Streaming Efficiency</h2>
        <p className="mt-1 text-sm text-white/60">Performance relative to time spent Live and audience activity.</p>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {metrics.map(metric => (
            <div key={metric.label} className="rounded-xl border border-white/10 p-4">
              <p className="text-sm text-white/60">{metric.label}</p>
              <p className="mt-2 text-xl font-bold tabular-nums">{metric.value}</p>
            </div>
          ))}
        </div>
        <p className="mt-4 text-xs leading-relaxed text-white/60">Hourly metrics use exact imported Live duration. Average watch time is weighted by session viewers. A dash indicates an unavailable calculation, not zero performance.</p>
      </div>
    </section>
  );
}
