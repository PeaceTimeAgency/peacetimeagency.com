import SessionHtmlImport from "./SessionHtmlImport";
import BackstagePerformance from "@/components/analytics/BackstagePerformance";

import CoachingNotes from "@/app/staff/coaching/CoachingNotes";
import CreatorAccountAccess from "./CreatorAccountAccess";
import { getStaffCoachingNotes } from "@/lib/coaching/notes";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import AnalyticsImport from "./AnalyticsImport";
import BackstageImport from "./BackstageImport";
import { getStaffSession } from "@/lib/staff/auth";
import { getStaffCreatorAnalytics } from "@/lib/staff/analytics";
import { getCurrentAnalyticsMonth } from "@/lib/analytics/summary";
import SessionPerformance from "./SessionPerformance";
import PerformanceTrends from "./PerformanceTrends";
import AudiencePerformance from "@/components/analytics/AudiencePerformance";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Creator Performance | Peace Time Agency",
  robots: {
    index: false,
    follow: false,
  },
  referrer: "no-referrer",
};

function formatNumber(value: number | null): string {
  return value === null
    ? "—"
    : value.toLocaleString("en-US", {
        maximumFractionDigits: 2,
      });
}

function formatDuration(seconds: number): string {
  return `${Math.floor(seconds / 60)}m ${Math.floor(seconds % 60)}s`;
}

function formatRatio(
  numerator: number,
  denominator: number
): string {
  return denominator > 0
    ? `${((numerator / denominator) * 100).toFixed(2)}%`
    : "—";
}

function StatCard({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-2xl border border-border bg-background p-5">
      <p className="text-sm text-foreground-muted">
        {label}
      </p>
      <p className="mt-3 text-2xl font-black sm:text-3xl">
        {value}
      </p>
    </div>
  );
}

export default async function StaffCreatorAnalyticsPage({
  params,
  searchParams,
}: {
  params: Promise<{ creatorId: string }>;
  searchParams: Promise<{ month?: string | string[] }>;
}) {
  const staff = await getStaffSession();

  if (!staff || staff.accessStatus !== "active") {
    redirect("/staff/login");
  }

  const { creatorId } = await params;
  const query = await searchParams;

  if (!/^[0-9]{1,30}$/.test(creatorId)) {
    notFound();
  }

  const currentMonth = getCurrentAnalyticsMonth();

  const month =
    typeof query.month === "string" &&
    /^\d{4}-(0[1-9]|1[0-2])$/.test(query.month) &&
    query.month >= "2000-01" &&
    query.month <= currentMonth
      ? query.month
      : currentMonth;

  const monthLabel = new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${month}-01T00:00:00Z`));

  let data;

  try {
    data = await getStaffCreatorAnalytics(
      creatorId,
      month
    );
  } catch {
    return (
      <main className="min-h-screen px-6 pb-16 pt-36">
        <div className="mx-auto max-w-7xl space-y-6">
          <Link
            href="/staff/analytics"
            prefetch={false}
            className="text-sm text-primary hover:underline"
          >
            &larr; Back to Creator Analytics
          </Link>
          <p role="alert">
            Analytics are temporarily unavailable.
            Please try again later.
          </p>
        </div>
      </main>
    );
  }

  if (!data) {
    notFound();
  }

  const { creator, summary, status } = data;

  const coachingNotes =
    status !== "identity_required"
      ? await getStaffCoachingNotes(creatorId)
          .then((notes) =>
            notes.map((note) => ({
              id: note.id,
              authorDisplayName: note.authorDisplayName,
              authorRole: note.authorRole,
              category: note.category,
              notes: note.notes,
              actionItems: note.actionItems,
              sharedWithCreator: note.sharedWithCreator,
              appointmentId: note.appointmentId,
              createdAt: note.createdAt,
            }))
          )
          .catch(() => null)
      : null;

  const months: string[] = [];
  const [year, monthNumber] = currentMonth
    .split("-")
    .map(Number);

  for (let i = 0; i < 24; i++) {
    const date = new Date(
      Date.UTC(year, monthNumber - 1 - i, 1)
    );
    months.push(date.toISOString().slice(0, 7));
  }

  if (!months.includes(month)) {
    months.push(month);
  }

  return (
    <main className="min-h-screen px-4 pb-20 pt-36 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-8">

        <Link
          href="/staff/analytics"
          prefetch={false}
          className="text-sm font-semibold text-primary hover:underline"
        >
          &larr; Back to Creator Analytics
        </Link>

        <header className="space-y-3">
          <p className="text-xs font-bold uppercase tracking-widest text-primary">
            Peace Time Agency | Creator Performance
          </p>

          <h1 className="break-words text-3xl font-black sm:text-4xl">
            @{creator.username}
          </h1>

          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-border px-3 py-1 text-xs text-foreground-muted">
              Backstage group: {creator.group ?? "Unassigned"}
            </span>

            <span className="rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
              Assigned staff: {creator.managerIdentity ?? "Unassigned"}
            </span>

            {creator.assignmentSource === "manual" && (
              <span className="rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs text-primary">
                Manual assignment
              </span>
            )}
          </div>

          {creator.assignmentSource === "manual" && (
            <p className="text-xs text-foreground-muted">
              Original Backstage staff: {creator.backstageManagerIdentity ?? "Unassigned"}.
              Internal assignment overrides the imported management assignment.
            </p>
          )}
        </header>

        {["owner", "general_manager", "manager"].includes(staff.role) && (
          <CreatorAccountAccess
          key={creatorId}
          tiktokCreatorId={creatorId}
        />
        )}

        
        {status === "identity_required" ? (
          <section className="rounded-2xl border border-white/10 bg-[#141720] p-6">
            <h2 className="text-xl font-bold">
              Coaching Notes
            </h2>

            <p className="mt-2 text-sm text-gray-400">
              Creator identity approval is required
              before coaching notes can be recorded.
            </p>
          </section>
        ) : coachingNotes === null ? (
          <section className="rounded-2xl border border-white/10 bg-[#141720] p-6">
            <h2 className="text-xl font-bold">
              Coaching Notes
            </h2>

            <p
              role="alert"
              className="mt-2 text-sm text-gray-400"
            >
              Coaching history is temporarily unavailable.
              Please refresh and try again.
            </p>
          </section>
        ) : (
          <CoachingNotes
            key={creatorId}
            tiktokCreatorId={creatorId}
            notes={coachingNotes}
          />
        )}


        <section className="rounded-2xl border border-border bg-background p-6">
          <h2 className="text-xl font-bold">
            Rolling 30-Day Roster Performance
          </h2>

          <p className="mt-2 text-sm text-foreground-muted">
            From the latest imported agency roster.
            Independent of the selected calendar month.
          </p>

          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            <StatCard
              label="30-Day Diamonds"
              value={formatNumber(creator.diamondsL30D)}
            />
            <StatCard
              label="30-Day Valid Live Days"
              value={formatNumber(creator.validLiveDaysL30D)}
            />
            <StatCard
              label="30-Day Live Hours"
              value={formatNumber(creator.liveDurationL30D)}
            />
          </div>
        </section>

        
{status !== "identity_required" && (
  <BackstageImport
    key={`backstage:${creatorId}`}
    creatorId={creatorId}
    username={creator.username}
  />
)}

{status !== "identity_required" && (
  <SessionHtmlImport
    key={`session-html:${creatorId}`}
    creatorId={creatorId}
    username={creator.username}
  />
)}

{status !== "identity_required" && (
  <AnalyticsImport
    key={creatorId}
    creatorId={creatorId}
    username={creator.username}
  />
)}


        <section className="space-y-5">

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold">
                Monthly Performance
              </h2>
              <p className="mt-1 text-sm text-foreground-muted">
                {monthLabel} | Backstage UTC / Sessions Central Time
              </p>
            </div>

            <form
              method="get"
              action={`/staff/analytics/${creatorId}`}
              className="flex flex-wrap items-center gap-2"
            >
              <select
                name="month"
                aria-label="Reporting month"
                defaultValue={month}
                className="rounded-xl border border-border bg-background px-4 py-3 text-sm"
              >
                {months.map((item) => (
                  <option key={item} value={item}>
                    {new Intl.DateTimeFormat("en-US", {
                      month: "long",
                      year: "numeric",
                      timeZone: "UTC",
                    }).format(
                      new Date(`${item}-01T00:00:00Z`)
                    )}
                  </option>
                ))}
              </select>

              <button
                type="submit"
                className="rounded-xl bg-primary px-4 py-3 text-sm font-bold text-white"
              >
                View Month
              </button>
            </form>
          </div>

          {status !== "identity_required" && (
            <BackstagePerformance
              data={data.backstage}
              month={month}
            />
          )}

          <h3 className="text-lg font-bold">
            Individual Live Session Analytics
          </h3>

          {status === "identity_required" ? (
            <div className="rounded-2xl border border-border bg-background p-6">
              <h3 className="font-bold">
                Creator identity approval required
              </h3>
              <p className="mt-2 text-sm text-foreground-muted">
                Detailed analytics require an approved
                creator identity. Contact the agency owner.
              </p>
            </div>
          ) : !summary ? (
            <div className="rounded-2xl border border-border bg-background p-6">
              <h3 className="font-bold">
                No imported sessions for {monthLabel}
              </h3>
              <p className="mt-2 text-sm text-foreground-muted">
                Missing analytics do not indicate zero
                creator activity.
              </p>
              <p className="mt-3 text-sm text-foreground-muted">
                Total historical imported sessions:{" "}
                {formatNumber(data.totalImportedSessions)}
              </p>
            </div>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard
                  label="Monthly Diamonds"
                  value={formatNumber(summary.diamonds)}
                />
                <StatCard
                  label="Total Live Hours"
                  value={formatNumber(summary.totalLiveHours)}
                />
                <StatCard
                  label="Active Live Days"
                  value={formatNumber(summary.activeDays)}
                />
                <StatCard
                  label="Estimated Creator Tier"
                  value={summary.creatorTier}
                />
              </div>

              <section className="rounded-2xl border border-border bg-background p-6">
                <h2 className="text-xl font-bold">
                  Traffic & Engagement
                </h2>

                <p className="mt-2 text-sm text-foreground-muted">
                  Based on {summary.sessionCount} imported
                  Live sessions.
                </p>

                <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <StatCard
                    label="Impressions"
                    value={formatNumber(summary.impressions)}
                  />
                  <StatCard
                    label="Total Viewers"
                    value={formatNumber(summary.viewers)}
                  />
                  <StatCard
                    label="Viewer-to-Impression Ratio"
                    value={formatRatio(
                      summary.viewers,
                      summary.impressions
                    )}
                  />
                  <StatCard
                    label="Average Watch Time"
                    value={summary.viewers > 0
                      ? formatDuration(summary.averageWatchSeconds)
                      : "—"}
                  />
                  <StatCard
                    label="New Followers"
                    value={formatNumber(summary.newFollowers)}
                  />
                  <StatCard
                    label="Follower-to-Viewer Ratio"
                    value={formatRatio(
                      summary.newFollowers,
                      summary.viewers
                    )}
                  />
                  <StatCard
                    label="Peak Concurrent Viewers"
                    value={formatNumber(summary.peakConcurrentViewers)}
                  />
                  <StatCard
                    label="Average Concurrent Viewers"
                    value={formatNumber(summary.averageConcurrentViewers)}
                  />
                  <StatCard
                    label="Commenters"
                    value={formatNumber(summary.commenters)}
                  />
                  <StatCard
                    label="Total Gifts"
                    value={formatNumber(summary.gifts)}
                  />
                  <StatCard
                    label="Gifters"
                    value={formatNumber(summary.gifters)}
                  />
                  <StatCard
                    label="Gifter-to-Viewer Ratio"
                    value={formatRatio(
                      summary.gifters,
                      summary.viewers
                    )}
                  />
                </div>
              </section>
            </>
          )}
        </section>

        
        {status === "available" && (
          <>
             {summary && <AudiencePerformance summary={summary} />}
            
            <PerformanceTrends
              key={`trends:${creatorId}:${month}`}
              sessions={data.monthlySessions}
            />

            <SessionPerformance
              key={`sessions:${creatorId}:${month}`}
              sessions={data.monthlySessions}
            />
          </>
        )}


        <footer className="rounded-xl border border-border p-5 text-xs leading-relaxed text-foreground-muted">
          Analytics reflect manually imported TikTok
          Live records and are not synchronized in real
          time. Viewer, gifter and commenter totals may
          include returning individuals. Ratios are
          calculated from imported session totals and
          are not verified unique-user conversion rates.
          Active Live days and hours do not represent
          official monthly qualifying activity.
        </footer>

      </div>
    </main>
  );
}
