
"use client";

import { useMemo, useState } from "react";

type Session = {
  startTime: string;
  durationSeconds: number;
  diamonds: number;
  multiGuestDiamonds: number;
  impressions: number;
  viewers: number;
  peakConcurrentViewers: number;
  averageConcurrentViewers: number;
  averageWatchSeconds: number;
  newFollowers: number;
  gifts: number;
  gifters: number;
  commenters: number;
};

type SortKey = keyof Session;

const columns: {
  key: SortKey;
  label: string;
}[] = [
  { key: "startTime", label: "Date" },
  { key: "durationSeconds", label: "Duration" },
  { key: "diamonds", label: "Diamonds" },
  { key: "impressions", label: "Impressions" },
  { key: "viewers", label: "Viewers" },
  { key: "averageWatchSeconds", label: "Avg. Watch" },
  { key: "newFollowers", label: "New Followers" },
  { key: "peakConcurrentViewers", label: "Peak Viewers" },
  { key: "averageConcurrentViewers", label: "Avg. Viewers" },
  { key: "gifts", label: "Gifts" },
  { key: "gifters", label: "Gifters" },
  { key: "commenters", label: "Commenters" },
  { key: "multiGuestDiamonds", label: "Multi-Guest Diamonds" },
];

function formatNumber(value: number): string {
  return value.toLocaleString("en-US", {
    maximumFractionDigits: 2,
  });
}

function formatDuration(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remaining = Math.floor(seconds % 60);

  return hours > 0
    ? `${hours}h ${minutes}m ${remaining}s`
    : `${minutes}m ${remaining}s`;
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

function formatValue(
  session: Session,
  key: SortKey
): string {
  if (key === "startTime") {
    return formatDate(session.startTime);
  }

  if (
    key === "durationSeconds" ||
    key === "averageWatchSeconds"
  ) {
    return formatDuration(session[key]);
  }

  return formatNumber(session[key]);
}

export default function SessionPerformance({
  sessions,
}: {
  sessions: Session[];
}) {
  const [sort, setSort] =
    useState<SortKey>("startTime");

  const [descending, setDescending] = useState(true);
  const [expanded, setExpanded] = useState(false);

  const sortedSessions = useMemo(() => {
    return [...sessions].sort((a, b) => {
      const first =
        sort === "startTime"
          ? Date.parse(a.startTime)
          : a[sort];

      const second =
        sort === "startTime"
          ? Date.parse(b.startTime)
          : b[sort];

      return (
        (descending ? second - first : first - second) ||
        Date.parse(b.startTime) - Date.parse(a.startTime)
      );
    });
  }, [sessions, sort, descending]);

  const visibleColumns = expanded
    ? columns
    : columns.slice(0, 7);

  function changeSort(key: SortKey) {
    if (sort === key) {
      setDescending((value) => !value);
    } else {
      setSort(key);
      setDescending(true);
    }
  }

  return (
    <section className="space-y-5 rounded-2xl border border-border bg-background p-5 sm:p-6">

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold">
            Individual Live Sessions
          </h2>

          <p className="mt-2 text-sm text-foreground-muted">
            {sessions.length} imported sessions.
            Select a column heading to sort performance.
          </p>
        </div>

        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => {
            if (expanded && !columns.slice(0, 7).some(
              (column) => column.key === sort
            )) {
              setSort("startTime");
              setDescending(true);
            }

            setExpanded((value) => !value);
          }}
          className="rounded-xl border border-primary/30 bg-primary/10 px-4 py-3 text-sm font-semibold text-primary"
        >
          {expanded
            ? "Show Essential Metrics"
            : "Show All Metrics"}
        </button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[900px] text-left text-sm">

          <thead className="border-b border-border">
            <tr>
              {visibleColumns.map((column) => (
                <th
                  key={column.key}
                  scope="col"
                  aria-sort={
                    sort === column.key
                      ? descending
                        ? "descending"
                        : "ascending"
                      : "none"
                  }
                  className={`whitespace-nowrap p-4 ${
                    column.key === "startTime"
                      ? "text-left"
                      : "text-right"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => changeSort(column.key)}
                    className={`text-xs font-bold uppercase tracking-wide hover:text-primary ${
                      sort === column.key
                        ? "text-primary"
                        : "text-foreground-muted"
                    }`}
                  >
                    {column.label}
                    {sort === column.key
                      ? descending
                        ? " ↓"
                        : " ↑"
                      : ""}
                  </button>
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {sortedSessions.map((session, index) => (
              <tr
                key={`${session.startTime}:${index}`}
                className="border-b border-border last:border-0 hover:bg-foreground/[0.03]"
              >
                {visibleColumns.map((column) => (
                  <td
                    key={column.key}
                    className={`whitespace-nowrap p-4 ${
                      column.key === "startTime"
                        ? "text-left font-semibold"
                        : "text-right tabular-nums"
                    } ${
                      column.key === "diamonds"
                        ? "font-bold text-primary"
                        : ""
                    }`}
                  >
                    {formatValue(session, column.key)}
                  </td>
                ))}
              </tr>
            ))}

            {sortedSessions.length === 0 && (
              <tr>
                <td
                  colSpan={visibleColumns.length}
                  className="p-10 text-center text-foreground-muted"
                >
                  No imported sessions for this month.
                </td>
              </tr>
            )}
          </tbody>

        </table>
      </div>

      <p className="text-xs leading-relaxed text-foreground-muted">
        Session start times are displayed in Central Time.
        Sessions are assigned to the calendar month in
        which they started. These records reflect imported
        analytics, not real-time reporting or verified
        monthly qualifying activity.
      </p>

    </section>
  );
}
