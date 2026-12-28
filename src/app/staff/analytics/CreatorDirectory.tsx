
"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
type Creator = {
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
  creators,
}: {
  creators: Creator[];
}) {
  const [search, setSearch] = useState("");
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

        return matchesGroup && matchesManager && matchesSearch;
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
  }, [creators, search, group, manager, sort, descending]);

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

      <div className="overflow-x-auto rounded-2xl border border-border bg-background">
        <table className="w-full min-w-[800px] text-left text-sm">
          <thead className="border-b border-border text-xs uppercase text-foreground-muted">
            <tr>
              <th className="p-4">Creator</th>
              <th className="p-4">Backstage Group</th>
              <th className="p-4">Assigned Staff</th>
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
                  colSpan={6}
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
        are displayed as a dash.
      </p>

    </section>
  );
}
