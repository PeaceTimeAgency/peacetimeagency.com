
"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
type Freshness = {
  status: "available" | "identity_required" | "unavailable" | "loading";
  officialUpdatedAt: string | null;
  sessionsUpdatedAt: string | null;
  latestStreamAt: string | null;
};

type Creator = {
  freshness: Freshness;
  tiktokCreatorId: string;
  username: string;
  group: string | null;
  managerIdentity: string | null;
  backstageManagerIdentity: string | null;
  assignmentSource: "manual" | "backstage";
  diamondsL30D: number | null;
  validLiveDaysL30D: number | null;
  liveDurationL30D: number | null;
};

type FreshnessStatus =
  | "loading"
  | "today"
  | "recent"
  | "outdated"
  | "missing"
  | "identity_required"
  | "unavailable";

function freshnessStatus(
  freshness: Freshness,
  timestamp: string | null
): FreshnessStatus {
  if (freshness.status !== "available") {
    return freshness.status;
  }

  if (!timestamp) return "missing";

  const time = Date.parse(timestamp);
  if (!Number.isFinite(time)) return "unavailable";

  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Chicago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

  const now = Date.now();
  if (time > now) return "unavailable";

  if (formatter.format(time) === formatter.format(now)) {
    return "today";
  }

  return now - time <= 3 * 86400000
    ? "recent"
    : "outdated";
}

const statusLabels: Record<FreshnessStatus, string> = {
  loading: "Checking...",
  today: "Updated today",
  recent: "Recent",
  outdated: "Needs update",
  missing: "Not imported",
  identity_required: "Identity required",
  unavailable: "Unavailable",
};

const statusColors: Record<FreshnessStatus, string> = {
  loading: "text-foreground-muted",
  today: "text-green-500",
  recent: "text-blue-500",
  outdated: "text-amber-500",
  missing: "text-red-500",
  identity_required: "text-amber-500",
  unavailable: "text-foreground-muted",
};

function formatTimestamp(value: string) {
  return new Date(value).toLocaleString("en-US", {
    timeZone: "America/Chicago",
    dateStyle: "medium",
    timeStyle: "short",
  }) + " CT";
}

function FreshnessIndicator({
  freshness,
  timestamp,
}: {
  freshness: Freshness;
  timestamp: string | null;
}) {
  const status = freshnessStatus(freshness, timestamp);

  return (
    <div>
      <div className={`text-xs font-semibold ${statusColors[status]}`}>
        ● {statusLabels[status]}
      </div>
      {timestamp && status !== "unavailable" && (
        <div className="mt-1 text-xs text-foreground-muted">
          {formatTimestamp(timestamp)}
        </div>
      )}
    </div>
  );
}

type SortKey =
  | "username"
  | "diamondsL30D"
  | "validLiveDaysL30D"
  | "liveDurationL30D";

function formatNumber(value: number | null) {
  return value === null
    ? "—"
    : value.toLocaleString("en-US", {
        maximumFractionDigits: 2,
      });
}

export default function CreatorDirectory({
  creators: rosterCreators,
}: {
  creators: Omit<Creator, "freshness">[];
}) {
  const [freshnessMap, setFreshnessMap] =
    useState<Map<string, Freshness>>(new Map());
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    setLoading(true);
    setLoadFailed(false);
    setFreshnessMap(new Map());
    setFreshnessFilter("");

    async function loadFreshness() {
      try {
        const response = await fetch(
          "/api/staff/analytics/freshness",
          {
            cache: "no-store",
            credentials: "same-origin",
            signal: controller.signal,
          }
        );

        if (!response.ok) {
          throw new Error("Analytics unavailable.");
        }

        const data = await response.json();

        if (!Array.isArray(data.results)) {
          throw new Error("Invalid analytics response.");
        }

        const next = new Map<string, Freshness>();

        for (const row of data.results) {
          next.set(row.tiktokCreatorId, row.freshness);
        }

        if (active) setFreshnessMap(next);
      } catch {
        if (active) setLoadFailed(true);
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadFreshness();

    return () => {
      active = false;
      controller.abort();
    };
  }, [rosterCreators, attempt]);

  const creators = useMemo<Creator[]>(() =>
    rosterCreators.map(creator => ({
      ...creator,
      freshness: freshnessMap.get(creator.tiktokCreatorId) ?? {
        status: loading ? "loading" : "unavailable",
        officialUpdatedAt: null,
        sessionsUpdatedAt: null,
        latestStreamAt: null,
      },
    })),
    [rosterCreators, freshnessMap, loading]
  );

  const [search, setSearch] = useState("");
  const [freshnessFilter, setFreshnessFilter] = useState("");
  const [group, setGroup] = useState("");
  const [manager, setManager] = useState("");
  const [sort, setSort] =
    useState<SortKey>("diamondsL30D");
  const [descending, setDescending] = useState(true);

  const groups = useMemo(
    () =>
      [...new Set(
        creators.map((c) => c.group ?? "Unassigned")
      )].sort(),
    [creators]
  );

  const managers = useMemo(
    () =>
      [...new Set(
        creators.map((c) => c.managerIdentity ?? "Unassigned")
      )].sort(),
    [creators]
  );

  const filtered = useMemo(() => {
    const query = search.trim().replace(/^@/, "").toLowerCase();

    return creators
      .filter((creator) => {
        const matchesGroup =
          !group ||
          (creator.group ?? "Unassigned") === group;

        const matchesSearch =
          !query ||
          creator.username.toLowerCase().includes(query) ||
          (creator.managerIdentity ?? "")
            .toLowerCase()
            .includes(query);

        const matchesManager =
          !manager ||
          (creator.managerIdentity ?? "Unassigned") === manager;

        const official = freshnessStatus(
          creator.freshness,
          creator.freshness.officialUpdatedAt
        );

        const sessions = freshnessStatus(
          creator.freshness,
          creator.freshness.sessionsUpdatedAt
        );

        const matchesFreshness =
          !freshnessFilter ||
          (freshnessFilter === "attention"
            ? [official, sessions].some(status =>
                ["outdated", "missing", "identity_required", "unavailable"].includes(status)
              )
            : official === freshnessFilter ||
              sessions === freshnessFilter);

        return matchesGroup && matchesManager &&
          matchesSearch && matchesFreshness;
      })
      .sort((a, b) => {
        const direction = descending ? -1 : 1;

        if (sort === "username") {
          return direction *
            a.username.localeCompare(b.username);
        }

        const first = a[sort];
        const second = b[sort];

        if (first === null && second === null) {
          return a.username.localeCompare(b.username);
        }

        if (first === null) return 1;
        if (second === null) return -1;

        return direction * (first - second) ||
          a.username.localeCompare(b.username);
      });
  }, [creators, search, group, manager, sort, descending, freshnessFilter]);

  const totalDiamonds = filtered.reduce(
    (sum, creator) => sum + (creator.diamondsL30D ?? 0),
    0
  );

  const reportedDiamonds = filtered.filter(
    (creator) => creator.diamondsL30D !== null
  ).length;

  const controlClass =
    "rounded-xl border border-border bg-background px-4 py-3 text-sm";

  return (
    <section className="space-y-6">

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-border bg-background p-5">
          <p className="text-sm text-foreground-muted">
            Managed Creators
          </p>
          <p className="mt-2 text-3xl font-black text-primary">
            {creators.length.toLocaleString("en-US")}
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-background p-5">
          <p className="text-sm text-foreground-muted">
            Matching Creators
          </p>
          <p className="mt-2 text-3xl font-black">
            {filtered.length.toLocaleString("en-US")}
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-background p-5">
          <p className="text-sm text-foreground-muted">
            Filtered 30-Day Diamonds
          </p>
          <p className="mt-2 text-3xl font-black text-primary">
            {reportedDiamonds > 0
              ? formatNumber(totalDiamonds)
              : "—"}
          </p>
          <p className="mt-2 text-xs text-foreground-muted">
            {reportedDiamonds} of {filtered.length} creators reporting
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-3">

        <input
          type="search"
          aria-label="Search creators or staff identities"
          placeholder="Search creators or staff..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className={`${controlClass} min-w-0 flex-1`}
        />

        <select
          aria-label="Backstage group"
          value={group}
          onChange={(e) => setGroup(e.target.value)}
          className={controlClass}
        >
          <option value="">All Backstage groups</option>
          {groups.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>

        <select
          aria-label="Assigned manager"
          value={manager}
          onChange={(e) => setManager(e.target.value)}
          className={controlClass}
        >
          <option value="">All assigned managers</option>
          {managers.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>

        <select
          aria-label="Analytics update status"
          disabled={loading}
          value={freshnessFilter}
          onChange={(e) => setFreshnessFilter(e.target.value)}
          className={controlClass}
        >
          <option value="">All update statuses</option>
          <option value="attention">Needs attention</option>
          <option value="today">Updated today</option>
          <option value="recent">Recently updated</option>
          <option value="outdated">Needs update</option>
          <option value="missing">Not imported</option>
          <option value="identity_required">Identity required</option>
          <option value="unavailable">Unavailable</option>
        </select>

        <select
          aria-label="Sort creators"
          value={sort}
          onChange={(e) =>
            setSort(e.target.value as SortKey)
          }
          className={controlClass}
        >
          <option value="username">Username</option>
          <option value="diamondsL30D">Diamonds</option>
          <option value="validLiveDaysL30D">Valid Live days</option>
          <option value="liveDurationL30D">Live hours</option>
        </select>

        <button
          type="button"
          onClick={() => setDescending((value) => !value)}
          className={controlClass}
        >
          {descending ? "Descending ↓" : "Ascending ↑"}
        </button>

        <button
          type="button"
          onClick={() => {
            setSearch("");
            setFreshnessFilter("");
            setGroup("");
            setManager("");
            setSort("diamondsL30D");
            setDescending(true);
          }}
          className={controlClass}
        >
          Reset
        </button>

      </div>

      <div aria-live="polite">
        {loading && (
          <p className="text-sm text-foreground-muted">
            Checking analytics update history...
          </p>
        )}
        {loadFailed && (
          <div className="flex items-center gap-3">
            <p className="text-sm text-foreground-muted">
              Analytics update history could not be loaded.
            </p>
            <button
              type="button"
              className="text-sm text-primary hover:underline"
              onClick={() => setAttempt(value => value + 1)}
            >
              Retry
            </button>
          </div>
        )}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-border bg-background">
        <table className="w-full min-w-[1200px] text-left text-sm">
          <thead className="border-b border-border text-xs uppercase text-foreground-muted">
            <tr>
              <th className="p-4">Creator</th>
              <th className="p-4">Backstage Group</th>
              <th className="p-4">Assigned Staff</th>
              <th className="p-4">Official Analytics</th>
              <th className="p-4">Individual Sessions</th>
              <th className="p-4 text-right">Diamonds</th>
              <th className="p-4 text-right">Valid Days</th>
              <th className="p-4 text-right">Live Hours</th>
            </tr>
          </thead>

          <tbody>
            {filtered.map((creator) => (
              <tr
                key={creator.tiktokCreatorId}
                className="border-b border-border last:border-0 hover:bg-foreground/[0.03]"
              >
                
<td className="p-4 font-semibold">
  <Link
    href={`/staff/analytics/${encodeURIComponent(creator.tiktokCreatorId)}`}
    prefetch={false}
    className="text-primary hover:underline"
  >
    @{creator.username}
    <span className="ml-2 text-xs opacity-60">
      ↗
    </span>
  </Link>
</td>


                <td className="p-4">
                  {creator.group ?? "Unassigned"}
                </td>

                <td className="p-4 text-foreground-muted">
                  <div>
                    {creator.managerIdentity ?? "Unassigned"}
                  </div>

                  {creator.assignmentSource === "manual" && (
                    <>
                      <span className="mt-1 inline-flex rounded-full border border-primary/30 bg-primary/10 px-2 py-1 text-xs font-medium text-primary">
                        Manual assignment
                      </span>
                      <div className="mt-1 text-xs opacity-70">
                        Backstage: {creator.backstageManagerIdentity ?? "Unassigned"}
                      </div>
                    </>
                  )}
                </td>

                <td className="p-4">
                  <FreshnessIndicator
                    freshness={creator.freshness}
                    timestamp={creator.freshness.officialUpdatedAt}
                  />
                </td>

                <td className="p-4">
                  <FreshnessIndicator
                    freshness={creator.freshness}
                    timestamp={creator.freshness.sessionsUpdatedAt}
                  />
                  {creator.freshness.latestStreamAt &&
                    creator.freshness.status === "available" && (
                    <div className="mt-2 text-xs text-foreground-muted">
                      Latest stream: {formatTimestamp(creator.freshness.latestStreamAt)}
                    </div>
                  )}
                </td>

                <td className="p-4 text-right font-semibold text-primary">
                  {formatNumber(creator.diamondsL30D)}
                </td>

                <td className="p-4 text-right">
                  {formatNumber(creator.validLiveDaysL30D)}
                </td>

                <td className="p-4 text-right">
                  {formatNumber(creator.liveDurationL30D)}
                </td>
              </tr>
            ))}

            {filtered.length === 0 && (
              <tr>
                <td
                  colSpan={8}
                  className="p-10 text-center text-foreground-muted"
                >
                  No creators match your filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <p className="text-xs text-foreground-muted">
        Performance figures reflect the latest imported
        rolling 30-day agency roster, not real-time
        or calendar-month analytics. Missing values
        are displayed as a dash. Update indicators reflect
        the last saved analytics changes, not live TikTok data
        or complete reporting coverage. Recent means within
        72 hours. Status filters match either analytics column.
      </p>

    </section>
  );
}
