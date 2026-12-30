import type { BackstageDisplay } from "@/lib/analytics/backstage-display";
import type { OverviewMetric } from "@/lib/analytics/monthly-types";
import type { DailyPerformance } from "@/lib/analytics/daily-types";

function number(value: number | null) {
  return value === null
    ? "—"
    : value.toLocaleString("en-US", {
        maximumFractionDigits: 2
      });
}

function duration(value: number | null) {
  if (value === null) return "—";

  const hours = Math.floor(value / 3600);
  const minutes = Math.floor((value % 3600) / 60);
  const seconds = value % 60;

  return [
    hours ? `${hours}h` : "",
    `${minutes}m`,
    `${seconds}s`
  ].filter(Boolean).join(" ");
}

function percent(value: number | null) {
  return value === null ? "—" : `${number(value)}%`;
}

function Metric({
  label,
  metric
}: {
  label: string;
  metric: OverviewMetric;
}) {
  const change = metric.changePercent;

  return (
    <div className="rounded-xl border border-border bg-background p-4">
      <p className="text-xs font-semibold text-foreground-muted">
        {label}
      </p>

      <p className="mt-2 text-2xl font-black">
        {metric.displayValue ?? "—"}
      </p>

      {metric.approximate && (
        <p className="mt-1 text-xs text-foreground-muted">
          Rounded by Backstage
        </p>
      )}

      {metric.previousDisplayValue !== null && (
        <p className="mt-2 text-xs text-foreground-muted">
          Previous: {metric.previousDisplayValue}
        </p>
      )}

      {change !== null && (
        <p className="mt-1 text-xs font-semibold">
          {change > 0 ? "+" : ""}{number(change)}% change
        </p>
      )}
    </div>
  );
}

type DailyField = Exclude<
  keyof DailyPerformance,
  "schemaVersion" | "creatorId" | "date" |
  "sourceTimeZone" | "importedAt" | "source"
>;

const columns: {
  key: DailyField;
  label: string;
  format?: "duration" | "percent";
}[] = [
  { key: "diamonds", label: "Diamonds" },
  { key: "impressions", label: "Impressions" },
  { key: "reachedAudience", label: "Reached Audience" },
  { key: "views", label: "Views" },
  { key: "viewers", label: "Viewers" },
  { key: "tapThroughRate", label: "Tap-through Rate", format: "percent" },
  { key: "durationSeconds", label: "Live Duration", format: "duration" },
  { key: "averageWatchSeconds", label: "Avg. Watch Time", format: "duration" },
  { key: "newFollowers", label: "New Followers" },
  { key: "thirtyDayFollowerChange", label: "30-Day Follower Change" },
  { key: "gifts", label: "Gifts" },
  { key: "gifters", label: "Gifters" },
  { key: "giftingRate", label: "Gifting Rate", format: "percent" },
  { key: "commenters", label: "Commenters" },
  { key: "commentingRate", label: "Commenting Rate", format: "percent" },
  { key: "ownLiveDiamonds", label: "Own Live Diamonds" },
  { key: "multiGuestDiamonds", label: "Multi-Guest Diamonds" },
  { key: "multiGuestHostDiamonds", label: "Multi-Guest Host" },
  { key: "multiGuestGuestDiamonds", label: "Multi-Guest Guest" }
];

export default function BackstagePerformance({
  data,
  month
}: {
  data: BackstageDisplay | null;
  month: string;
}) {
  const monthLabel = new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC"
  }).format(new Date(`${month}-01T00:00:00Z`));

  if (!data) {
    return (
      <section className="rounded-2xl border border-border bg-background p-6">
        <h2 className="text-xl font-bold">
          Backstage Analytics
        </h2>
        <p className="mt-2 text-sm text-foreground-muted">
          Backstage analytics are currently unavailable.
        </p>
      </section>
    );
  }

  const { overview, daily, coveredDays, reportingDays } = data;

  const partialMonth = Boolean(
    overview && !overview.periodStart.endsWith("-01")
  );

  const newerDailyData = Boolean(
    overview && daily.some(record =>
      record.date > overview.periodEnd
    )
  );

  if (!overview && daily.length === 0) {
    return (
      <section className="rounded-2xl border border-border bg-background p-6">
        <h2 className="text-xl font-bold">
          Backstage Analytics
        </h2>
        <p className="mt-2 text-sm text-foreground-muted">
          No Backstage report imported for {monthLabel}.
          Missing data does not indicate zero activity.
        </p>
      </section>
    );
  }

  const traffic = overview ? [
    ["Live Feed", overview.trafficSources.liveFeed],
    ["For You Feed", overview.trafficSources.forYouFeed],
    ["Following", overview.trafficSources.following],
    ["Share", overview.trafficSources.share],
    ["Other", overview.trafficSources.other]
  ] as const : [];

  return (
    <section className="space-y-6 rounded-2xl border border-border bg-background p-4 sm:p-6">

      <header>
        <p className="text-xs font-bold uppercase tracking-widest text-primary">
          TikTok Backstage
        </p>

        <h2 className="mt-2 text-2xl font-black">
          {partialMonth ? "Partial-Month Performance" : "Monthly Performance"}
        </h2>

        <p className="mt-1 text-sm text-foreground-muted">
          {monthLabel} | UTC
        </p>
      </header>

      {overview && (
        <>
          <div className="space-y-1 text-sm text-foreground-muted">
            <p>
              Reporting period: {overview.periodStart} through {overview.periodEnd}
            </p>

            {partialMonth && (
              <p className="mt-2 font-semibold text-amber-500">
                Partial-month report. Totals reflect only the displayed reporting period.
              </p>
            )}

            {newerDailyData && (
              <p className="mt-2 text-amber-500">
                Newer daily records are available below.
                Overview totals reflect the reporting period shown above.
              </p>
            )}

            {overview.previousPeriodStart && overview.previousPeriodEnd && (
              <p>
                Compared with: {overview.previousPeriodStart} through {overview.previousPeriodEnd}
              </p>
            )}

            <p>
              Monthly snapshot imported: {
                new Date(overview.importedAt).toLocaleString("en-US", {
                  timeZone: "UTC",
                  dateStyle: "medium",
                  timeStyle: "short"
                })
              } UTC
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Metric label={partialMonth ? "Reporting Period Diamonds" : "Monthly Diamonds"} metric={overview.diamonds} />
            <Metric label="Valid Live Days" metric={overview.validLiveDays} />
            <Metric label="Live Duration" metric={overview.durationSeconds} />
            <Metric label="Live Streams" metric={overview.liveStreams} />
            <Metric label="Avg. Watch Duration" metric={overview.averageWatchSeconds} />
            <Metric label="New Followers" metric={overview.newFollowers} />
            <Metric label="Tap-through Rate" metric={overview.tapThroughRate} />
            <Metric label="Gifting Rate" metric={overview.giftingRate} />
          </div>

          <div className="space-y-4 rounded-xl border border-border p-5">
            <h3 className="text-lg font-bold">
              Traffic Sources
            </h3>

            {traffic.map(([label, value]) => (
              <div key={label}>
                <div className="mb-2 flex justify-between gap-3 text-sm">
                  <span>{label}</span>
                  <span className="font-bold">{percent(value)}</span>
                </div>

                {value !== null && (
                  <progress
                    aria-label={label}
                    value={value}
                    max={100}
                    className="h-2 w-full accent-primary"
                  />
                )}
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-border p-4">
            <div className="flex flex-wrap justify-between gap-2">
              <h3 className="font-bold">
                Daily History Coverage
              </h3>

              <span className="text-sm font-bold">
                {coveredDays} / {reportingDays} reporting days
              </span>
            </div>

            {reportingDays > 0 && (
              <progress
                aria-label="Daily history coverage"
                value={coveredDays}
                max={reportingDays}
                className="mt-3 h-3 w-full accent-primary"
              />
            )}

            <p className="mt-2 text-xs text-foreground-muted">
              Daily history accumulates with future uploads.
              Missing dates are unavailable, not zero activity.
              Monthly totals come directly from Backstage.
            </p>
          </div>
        </>
      )}

      <details className="rounded-xl border border-border p-4">
        <summary className="cursor-pointer text-lg font-bold">
          Daily Performance History ({daily.length} days)
        </summary>

        <p className="mt-3 text-xs text-foreground-muted">
          All dates use UTC. Scroll horizontally to view additional metrics.
          A dash indicates unavailable data.
          Daily audience counts may include returning individuals.
        </p>

        {daily.length > 0 ? (
          <div className="mt-4 max-h-[520px] overflow-auto">
            <table className="w-full whitespace-nowrap text-left text-sm">
              <thead className="sticky top-0 bg-background">
                <tr>
                  <th scope="col" className="p-3">Date</th>

                  {columns.map(column => (
                    <th scope="col" key={column.key} className="p-3">
                      {column.label}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {daily.map(record => (
                  <tr key={record.date} className="border-t border-border">
                    <th scope="row" className="p-3 font-semibold">
                      {record.date}
                    </th>

                    {columns.map(column => (
                      <td key={column.key} className="p-3">
                        {column.format === "duration"
                          ? duration(record[column.key])
                          : column.format === "percent"
                            ? percent(record[column.key])
                            : number(record[column.key])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mt-4 text-sm text-foreground-muted">
            No daily records available.
          </p>
        )}
      </details>

      <p className="text-xs leading-relaxed text-foreground-muted">
        Backstage analytics are manually imported.
        These figures are separate from individual Live session analytics
        and must not be added together.
        Total Live duration does not establish qualifying Live hours
        or bonus eligibility.
      </p>
    </section>
  );
}
