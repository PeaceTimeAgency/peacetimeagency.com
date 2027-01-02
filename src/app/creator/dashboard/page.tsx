import BackstagePerformance from "@/components/analytics/BackstagePerformance";
import EducationalMetric from "@/components/education/EducationalMetric";
import { listPublishedLessons } from "@/lib/education/db";
import type { EducationLesson } from "@/lib/education/types";
import { getBackstageDisplay } from "@/lib/analytics/backstage-display";

import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import {
  getCreatorSession,
  logoutCreator,
} from "@/lib/creator-auth";
import { getApprovedIdentityByInternalId } from "@/lib/creator-identity";
import { getAgencyRoster } from "@/lib/roster/db";
import type { AgencyRosterCreator } from "@/lib/roster/types";
import { getLiveSessions } from "@/lib/analytics/db";
import {
  summarizeMonthlyAnalytics,
  getCurrentAnalyticsMonth,
  type MonthlyAnalyticsSummary,
} from "@/lib/analytics/summary";
import {
  DEFAULT_ANALYTICS_TIMEZONE,
} from "@/lib/analytics/types";

import AudiencePerformance from "@/components/analytics/AudiencePerformance";
import PerformanceTrends from "@/app/staff/analytics/[creatorId]/PerformanceTrends";
import SessionPerformance from "@/app/staff/analytics/[creatorId]/SessionPerformance";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function formatNumber(value: number): string {
  return value.toLocaleString("en-US");
}

function formatDuration(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const remaining = Math.floor(seconds % 60);

  return `${minutes}m ${remaining}s`;
}

export default async function CreatorDashboard({ searchParams }: {
  searchParams: Promise<{ month?: string | string[] }>;
}) {
  const session = await getCreatorSession();

  if (!session) {
    redirect("/creator/login");
  }

  const educationLessonsPromise = listPublishedLessons()
    .catch((): EducationLesson[] => []);

  const educationLessons = (await educationLessonsPromise)
    .sort((a, b) => Number(b.featured) - Number(a.featured));

  async function handleLogout() {
    "use server";

    await logoutCreator();
    redirect("/creator/login");
  }

  let profile: AgencyRosterCreator | null = null;
  try {
    const identity = await getApprovedIdentityByInternalId(session.creatorId);
    if (identity && identity.internalId === session.creatorId) {
      const roster = await getAgencyRoster();
      const matches = roster?.creators.filter(
        (creator) => creator.tiktokCreatorId === identity.tiktokCreatorId
      ) ?? [];
      if (matches.length === 1) profile = matches[0];
    }
  } catch {
    // Profile lookup failure must not expose another creator's data.
  }

  const currentMonth = getCurrentAnalyticsMonth();
  const query = await searchParams;
  const month = typeof query.month === "string" &&
    /^\d{4}-(0[1-9]|1[0-2])$/.test(query.month) &&
    query.month >= "2000-01" && query.month <= currentMonth
    ? query.month : currentMonth;
  const months = Array.from({ length: 24 }, (_, i) => {
    const [year, number] = currentMonth.split("-").map(Number);
    return new Date(Date.UTC(year, number - 1 - i, 1)).toISOString().slice(0, 7);
  });
  if (!months.includes(month)) months.push(month);
  const monthFormatter = new Intl.DateTimeFormat("en-US", {
    month: "long", year: "numeric", timeZone: "UTC",
  });

  const monthLabel = new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${month}-01T00:00:00Z`));

  type Session = Awaited<ReturnType<typeof getLiveSessions>>[number];
  type DisplaySession = Pick<Session, "startTime" | "durationSeconds" | "diamonds" | "multiGuestDiamonds" | "impressions" | "viewers" | "peakConcurrentViewers" | "averageConcurrentViewers" | "averageWatchSeconds" | "newFollowers" | "gifts" | "gifters" | "commenters">;
  let monthlySessions: DisplaySession[] = [];
  let summary: MonthlyAnalyticsSummary | null = null;
  let analyticsUnavailable = false;
  let lastUpdated: string | null = null;

  try {
    const sessions = await getLiveSessions(
      session.creatorId
    );

    if (
      sessions.some(
        (record) =>
          record.creatorId !== session.creatorId
      )
    ) {
      throw new Error("Analytics identity mismatch.");
    }

    summary = summarizeMonthlyAnalytics(
      sessions,
      month,
      DEFAULT_ANALYTICS_TIMEZONE
    );

    const formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: DEFAULT_ANALYTICS_TIMEZONE, year: "numeric", month: "2-digit",
    });
    const seen = new Set<string>();
    monthlySessions = sessions.filter(record => {
      const parts = formatter.formatToParts(new Date(record.startTime));
      const year = parts.find(part => part.type === "year")?.value;
      const number = parts.find(part => part.type === "month")?.value;
      if (`${year}-${number}` !== month || seen.has(record.id)) return false;
      seen.add(record.id);
      return true;
    }).map(({ startTime, durationSeconds, diamonds, multiGuestDiamonds, impressions, viewers, peakConcurrentViewers, averageConcurrentViewers, averageWatchSeconds, newFollowers, gifts, gifters, commenters }) => ({ startTime, durationSeconds, diamonds, multiGuestDiamonds, impressions, viewers, peakConcurrentViewers, averageConcurrentViewers, averageWatchSeconds, newFollowers, gifts, gifters, commenters }));

    const importTimes = sessions
      .map((record) => Date.parse(record.importedAt))
      .filter((value) => Number.isFinite(value));

    if (importTimes.length > 0) {
      lastUpdated = new Intl.DateTimeFormat("en-US", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: DEFAULT_ANALYTICS_TIMEZONE,
      }).format(new Date(Math.max(...importTimes)));
    }
  } catch {
    analyticsUnavailable = true;
    summary = null;
    monthlySessions = [];
  }

  const backstage = profile
    ? await getBackstageDisplay(
        session.creatorId,
        month
      ).catch(() => null)
    : null;

  const hasData =
    summary !== null && summary.sessionCount > 0;

  const dataNote = analyticsUnavailable
    ? "Data temporarily unavailable"
    : hasData
      ? "Based on imported sessions"
      : "No sessions imported for this month";

  const stats = [
    {
      label: "Monthly Diamonds",
      value: summary && hasData
        ? formatNumber(summary.diamonds)
        : "—",
      note: dataNote,
    },
    {
      label: "Total Live Hours",
      value: summary && hasData
        ? formatNumber(summary.totalLiveHours)
        : "—",
      note: "Total imported streaming hours",
    },
    {
      label: "Active Live Days",
      value: summary && hasData
        ? formatNumber(summary.activeDays)
        : "—",
      note: "Days with imported Live sessions",
    },
    {
      label: "Estimated Creator Tier",
      value: summary && hasData
        ? summary.creatorTier
        : "—",
      note: "Based on imported monthly diamonds",
    },
  ];

  const performance = summary && hasData
    ? [
        {
          label: "Impressions",
          metric: "impressions" as const,
          value: formatNumber(summary.impressions),
        },
        {
          label: "Total Viewers",
          metric: "totalViewers" as const,
          value: formatNumber(summary.viewers),
        },
        {
          label: "New Followers",
          metric: "newFollowers" as const,
          value: formatNumber(summary.newFollowers),
        },
        {
          label: "Average Watch Time",
          metric: "averageWatchTime" as const,
          value: formatDuration(
            summary.averageWatchSeconds
          ),
        },
        {
          label: "Peak Concurrent Viewers",
          metric: "peakConcurrentViewers" as const,
          value: formatNumber(
            summary.peakConcurrentViewers
          ),
        },
        {
          label: "Average Concurrent Viewers",
          metric: "averageConcurrentViewers" as const,
          value: formatNumber(
            summary.averageConcurrentViewers
          ),
        },
        {
          label: "Total Gifts",
          metric: "totalGifts" as const,
          value: formatNumber(summary.gifts),
        },
        {
          label: "Gifters",
          metric: "gifters" as const,
          value: formatNumber(summary.gifters),
        },
        {
          label: "Commenters",
          metric: "commenters" as const,
          value: formatNumber(summary.commenters),
        },
      ]
    : [];

  return (
    <main className="min-h-screen bg-[#0b0c10] text-white px-6 pt-36 pb-24">
      <div className="max-w-7xl mx-auto space-y-8">

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-[#ff365e] font-bold">
              Private Creator Portal
            </p>

            <h1 className="text-3xl md:text-4xl font-black mt-3">
              {profile ? `Welcome back, @${profile.username}` : "Creator Dashboard"}
            </h1>

            <p className="text-gray-400 mt-2">
              Welcome to your personal Peace Time Agency dashboard.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 rounded-full border border-green-500/20 bg-green-500/10 px-4 py-2">
              <span className="h-2 w-2 rounded-full bg-green-400" />
              <span className="text-xs font-bold text-green-400">
                Active
              </span>
            </div>

            <form action={handleLogout}>
              <button
                type="submit"
                className="rounded-xl border border-[#ff365e]/30 bg-[#ff365e]/10 px-4 py-2 text-xs font-bold text-[#ff365e] transition hover:bg-[#ff365e] hover:text-white"
              >
                Sign Out
              </button>
            </form>
          </div>
        </div>


        <section className="space-y-4">

          <p className="text-xs font-bold uppercase tracking-wider text-[#ff365e]">
            Creator Development
          </p>

          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">

            <div className="flex flex-col rounded-2xl border border-[#ff365e]/20 bg-[#141720] p-6">

              <h2 className="text-xl font-bold">
                1-on-1 Coaching
              </h2>

              <p className="mt-3 flex-1 text-sm leading-relaxed text-gray-400">
                Connect with your management team
                to review your performance and
                develop a strategy for growth.
                Book or manage your appointments.
              </p>

              <Link
                href="/creator/coaching"
                prefetch={false}
                className="mt-5 rounded-xl bg-[#ff365e] px-6 py-3 text-center text-sm font-bold text-white transition hover:bg-[#e82e53]"
              >
                Schedule a 1-on-1
              </Link>

            </div>

            <div className="flex flex-col rounded-2xl border border-[#ff365e]/20 bg-[#141720] p-6">

              <h2 className="text-xl font-bold">
                Coaching Feedback
              </h2>

              <p className="mt-3 flex-1 text-sm leading-relaxed text-gray-400">
                Review personalized coaching notes,
                recommendations and action items
                shared by your management team.
                No appointment is required.
              </p>

              <Link
                href="/creator/coaching/notes"
                prefetch={false}
                className="mt-5 rounded-xl border border-[#ff365e]/50 bg-[#ff365e]/10 px-6 py-3 text-center text-sm font-bold text-[#ff365e] transition hover:bg-[#ff365e] hover:text-white"
              >
                View Coaching Notes
              </Link>

            </div>

            <div className="flex flex-col rounded-2xl border border-[#ff365e]/20 bg-[#141720] p-6">

              <h2 className="text-xl font-bold">
                Education Center
              </h2>

              <p className="mt-3 flex-1 text-sm leading-relaxed text-gray-400">
                Explore educational videos, tutorials
                and proven creator development strategies.
                Learn at your own pace and build your skills.
              </p>

              <Link
                href="/creator/education"
                prefetch={false}
                className="mt-5 rounded-xl bg-[#ff365e] px-6 py-3 text-center text-sm font-bold text-white transition hover:bg-[#e82e53]"
              >
                Explore Education
              </Link>

            </div>

          </div>

        </section>


        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#141720] p-5">
          <div>
            <p className="text-xs uppercase tracking-wider text-gray-500">
              Reporting Period
            </p>

            <h2 className="text-lg font-bold mt-1">
              {monthLabel}
            </h2>

            <p className="text-xs text-gray-500 mt-1">
              Backstage UTC / Sessions Central Time
            </p>
          </div>

          <form method="get" action="/creator/dashboard" className="flex flex-wrap items-center gap-2">
            <select name="month" aria-label="Reporting month" defaultValue={month} className="rounded-xl border border-white/10 bg-[#0d0f14] px-3 py-2 text-sm">
              {months.map(item => <option key={item} value={item}>{monthFormatter.format(new Date(`${item}-01T00:00:00Z`))}</option>)}
            </select>
            <button type="submit" className="rounded-xl bg-[#ff365e] px-4 py-2 text-sm font-bold text-white">View Month</button>
          </form>
          <div className="text-left sm:text-right">
            <p className="text-xs text-gray-400">
              {summary
                ? `${summary.sessionCount} imported Live sessions this month`
                : "Session data unavailable"}
            </p>

            <p className="text-xs text-gray-500 mt-1">
              {lastUpdated
                ? `Last import: ${lastUpdated} CT`
                : "No import timestamp available"}
            </p>
          </div>
        </div>

        {profile ? (
          <section className="rounded-2xl border border-white/10 bg-[#141720] p-6">
            <h2 className="text-xl font-bold">Your Agency Profile</h2>
            <p className="mt-2 text-sm text-gray-400">From your latest imported Backstage roster record.</p>
            <dl className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-5">
              {[
                ["TikTok username", `@${profile.username}`],
                ["Management group", profile.group || "Not assigned"],
                ["Agency join date", profile.joinTime || "Not available"],
              ].map(([label, value]) => (
                <div key={label} className="min-w-0 rounded-xl border border-white/10 bg-[#0d0f14] p-4">
                  <dt className="text-xs uppercase tracking-wider text-gray-400">{label}</dt>
                  <dd className="mt-2 font-bold break-words">{value}</dd>
                </div>
              ))}
            </dl>
          </section>
        ) : (
          <p className="text-sm text-gray-400">Agency profile details are not available yet. Your imported analytics remain accessible.</p>
        )}

        {analyticsUnavailable && (
          <div
            role="alert"
            className="rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-400"
          >
            Your analytics are temporarily unavailable.
            Please try again later.
          </div>
        )}

        <BackstagePerformance
          data={backstage}
          month={month}
        />

        <h2 className="text-xl font-bold">
          Individual Live Session Analytics
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {stats.map((stat) => (
            <div
              key={stat.label}
              className="rounded-2xl border border-white/10 bg-[#141720] p-6"
            >
              <p className="text-xs uppercase tracking-wider text-gray-400 font-bold">
                {stat.label}
              </p>

              <p className="text-4xl font-black mt-4">
                {stat.value}
              </p>

              <p className="text-xs text-gray-500 mt-3">
                {stat.note}
              </p>
            </div>
          ))}
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#141720] p-8">
          <h2 className="text-xl font-bold">
            Performance Overview
          </h2>

          <p className="text-sm text-gray-400 mt-2">
            Your imported streaming analytics for {monthLabel}.
          </p>

          {hasData ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mt-6 items-start">
                {performance.map((stat) => (
                  <EducationalMetric
                    key={stat.label}
                    metric={stat.metric}
                    label={stat.label}
                    value={stat.value}
                    recommendedLessons={educationLessons
                      .filter(lesson => lesson.metrics.includes(stat.metric))
                      .slice(0, 3)}
                  />
                ))}
              </div>

              <p className="text-xs text-gray-500 mt-5">
                Viewer, gifter and commenter totals are
                summed across imported sessions and may
                include returning individuals.
              </p>
            </>
          ) : (
            <div className="mt-6 min-h-[180px] flex items-center justify-center rounded-xl border border-dashed border-white/10">
              <p className="text-sm text-gray-500">
                {analyticsUnavailable
                  ? "Analytics temporarily unavailable"
                  : "No Live sessions imported for this month"}
              </p>
            </div>
          )}
        </div>

        {summary && hasData && (
          <>
            <AudiencePerformance summary={summary} />
            <PerformanceTrends key={`trends:${month}`} sessions={monthlySessions} />
            <SessionPerformance key={`sessions:${month}`} sessions={monthlySessions} />
          </>
        )}

        <div className="rounded-2xl border border-[#ff365e]/20 bg-[#141720] p-8">
          <h2 className="text-xl font-bold">
            Monthly Bonus Progress (Current Month)
          </h2>

          <p className="text-sm text-gray-400 mt-2">
            For {monthFormatter.format(new Date(`${currentMonth}-01T00:00:00Z`))}. Official qualifying activity has not yet
            been connected to your dashboard.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-6">
            <div>
              <p className="text-sm font-semibold">
                Qualifying Live Days
              </p>

              <p className="text-2xl font-bold mt-3">
                — / 8
              </p>

              <div className="h-2 rounded-full bg-white/10 mt-3" />

              <p className="text-xs text-gray-500 mt-2">
                Awaiting verified qualifying days
              </p>
            </div>

            <div>
              <p className="text-sm font-semibold">
                Qualifying Live Hours
              </p>

              <p className="text-2xl font-bold mt-3">
                — / 20
              </p>

              <div className="h-2 rounded-full bg-white/10 mt-3" />

              <p className="text-xs text-gray-500 mt-2">
                Awaiting verified qualifying hours
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#141720] p-5">
          <p className="text-xs leading-relaxed text-gray-400">
            Analytics are updated when Peace Time Agency
            imports new TikTok Live records. Statistics
            are not synchronized in real time and may
            differ from official TikTok reporting.
          </p>
        </div>

        <footer className="text-center text-xs uppercase tracking-widest text-gray-600 py-6">
          Peace Time Agency | Private Creator Portal
        </footer>

      </div>
    </main>
  );
}
