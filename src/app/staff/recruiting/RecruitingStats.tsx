import type { RecruitingMetric } from "@/lib/recruiting/types";

type Stats = {
  newCreators: RecruitingMetric;
  goLiveRate: RecruitingMetric;
  declineRate: RecruitingMetric;
  expirationRate: RecruitingMetric;
  importedAt: string;
};

function MetricCard({
  label,
  metric,
  percentage = false,
  lowerIsBetter = false,
}: {
  label: string;
  metric: RecruitingMetric;
  percentage?: boolean;
  lowerIsBetter?: boolean;
}) {
  const change = metric.change;

  const favorable = metric.infiniteChange
    ? !lowerIsBetter
    : change !== null &&
      (lowerIsBetter ? change < 0 : change > 0);

  const neutral =
    !metric.infiniteChange &&
    (change === null || change === 0);

  const changeLabel = metric.infiniteChange
    ? "+∞%"
    : change === null
      ? "Unavailable"
      : `${change > 0 ? "+" : ""}${change}%`;

  return (
    <div className="rounded-2xl border border-white/10 bg-[#11141d] p-5">
      <p className="text-sm text-gray-400">{label}</p>

      <p className="mt-3 text-3xl font-bold">
        {metric.value.toLocaleString("en-US", {
          maximumFractionDigits: 2,
        })}
        {percentage ? "%" : ""}
      </p>

      <p className={`mt-2 text-sm ${
        neutral
          ? "text-gray-400"
          : favorable
            ? "text-green-400"
            : "text-red-400"
      }`}>
        {changeLabel}
      </p>

      <p className="mt-1 text-xs text-gray-500">
        Backstage comparison
      </p>
    </div>
  );
}

export default function RecruitingStats({
  stats,
}: {
  stats: Stats | null;
}) {
  if (!stats) {
    return (
      <div className="rounded-2xl border border-white/10 bg-[#11141d] p-6">
        <h2 className="text-xl font-semibold">
          Your Recruiting Performance
        </h2>

        <p className="mt-3 text-sm text-gray-400">
          No recruiting statistics have been imported for
          this reporting period.
        </p>
      </div>
    );
  }

  return (
    <section>
      <h2 className="mb-4 text-xl font-semibold">
        Your Recruiting Performance
      </h2>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="New Creators"
          metric={stats.newCreators}
        />

        <MetricCard
          label="New Creator Go Live Rate"
          metric={stats.goLiveRate}
          percentage
        />

        <MetricCard
          label="Invitation Decline Rate"
          metric={stats.declineRate}
          percentage
          lowerIsBetter
        />

        <MetricCard
          label="Invitation Expiration Rate"
          metric={stats.expirationRate}
          percentage
          lowerIsBetter
        />
      </div>

      <p className="mt-3 text-xs text-gray-500">
        Last imported: {
          new Date(stats.importedAt).toLocaleString("en-US", {
            timeZone: "America/Chicago",
          })
        } CT
      </p>
    </section>
  );
}
