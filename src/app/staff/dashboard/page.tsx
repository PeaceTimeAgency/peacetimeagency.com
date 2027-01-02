
import type { Metadata } from "next";
import Link from "next/link";
import { canManageEducation } from "@/lib/education/permissions";
import { redirect } from "next/navigation";
import {
  getStaffSession,
  logoutStaff,
} from "@/lib/staff/auth";
import { getAgencyRoster } from "@/lib/roster/db";
import {
  hasAgencyWideCreatorAccess,
} from "@/lib/staff/permissions";
import {
  canAccessAssignedCreator,
  canManageAssignments,
} from "@/lib/assignments/permissions";
import { getCreatorAssignments } from "@/lib/assignments/read";
import { normalizeManagementGroup } from "@/lib/assignments/types";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Staff Dashboard | Peace Time Agency",
  robots: {
    index: false,
    follow: false,
  },
  referrer: "no-referrer",
};

const ROLE_LABELS = {
  owner: "Agency Owner",
  general_manager: "General Manager",
  education_manager: "Education & Monetization Manager",
  recruiter: "Recruiter",
  manager: "Manager",
};

export default async function StaffDashboardPage() {
  const staff = await getStaffSession();

  if (!staff) {
    redirect("/staff/login");
  }

if (staff.role === "recruiter") {
    return (
      <main className="min-h-screen bg-[#08090e] px-4 pb-20 pt-36 text-white">
        <div className="mx-auto max-w-5xl">
          <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-primary">
            Peace Time Agency | Recruiting Portal
          </p>
          <h1 className="text-3xl font-bold">
            Welcome back, {staff.displayName}
          </h1>
          <p className="mt-3 text-sm text-gray-400">
            Recruiter
          </p>
          <section className="mt-8 rounded-2xl border border-white/10 bg-[#11141d] p-6">
            <h2 className="text-xl font-semibold">
              Your Recruiting Performance
            </h2>
            <p className="mt-3 text-sm text-gray-400">
              View your recruiting performance, new creators and invitation statistics.
            </p>

            <Link
              href="/staff/recruiting"
              className="mt-5 inline-flex rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-black"
            >
              Open Recruiting Center
            </Link>
          </section>
          <form action={async () => {
            "use server";
            await logoutStaff();
            redirect("/staff/login");
          }}>
            <button className="mt-6 rounded-xl border border-white/10 px-5 py-3 text-sm">
              Sign Out
            </button>
          </form>
        </div>
      </main>
    );
  }

  const agencyWide = hasAgencyWideCreatorAccess(staff);

  let roster: Awaited<
    ReturnType<typeof getAgencyRoster>
  > = null;

  let rosterError = false;

  let assignments: Awaited<
    ReturnType<typeof getCreatorAssignments>
  > = new Map();

  try {
    [roster, assignments] = await Promise.all([
      getAgencyRoster(),
      getCreatorAssignments(),
    ]);
  } catch {
    rosterError = true;
    roster = null;
  }

  const creators = (roster?.creators ?? []).filter(
    (creator) =>
      canAccessAssignedCreator(
        staff,
        creator.group,
        assignments.get(creator.tiktokCreatorId) ?? null
      )
  );


  const groups = new Set(
    creators
      .map((creator) => normalizeManagementGroup(creator.group))
  );

  const diamonds = creators.reduce(
    (total, creator) =>
      total + (creator.diamondsL30D ?? 0),
    0
  );

  const sortedCreators = [...creators].sort(
    (a, b) =>
      (b.diamondsL30D ?? 0) -
      (a.diamondsL30D ?? 0)
  );

  const number = new Intl.NumberFormat("en-US");

  const hasRoster = Boolean(roster);

  async function signOut() {
    "use server";

    await logoutStaff();
    redirect("/staff/login");
  }

  return (
    <main className="min-h-screen bg-[#08090e] px-4 pb-20 pt-36 text-white sm:px-6">
      <div className="mx-auto max-w-7xl">

        <header className="mb-8 flex flex-wrap items-center justify-between gap-5">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-primary">
              Peace Time Agency | Staff Portal
            </p>

            <h1 className="text-3xl font-bold sm:text-4xl">
              Welcome back, {staff.displayName}
            </h1>

            <div className="mt-3 flex flex-wrap gap-2">
              <span className="rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
                {ROLE_LABELS[staff.role]}
              </span>

              <span className="rounded-full border border-white/10 px-3 py-1 text-xs text-gray-400">
                {agencyWide
                  ? "Agency-wide access"
                  : "Assigned team access"}
              </span>
            </div>
          </div>


<div className="flex flex-wrap items-center gap-3">
  
<Link
  href="/staff/recruiting"
  className="rounded-xl border border-primary/30 bg-primary/10 px-5 py-3 text-sm font-semibold text-primary hover:bg-primary/20"
>
  Recruiting Center
</Link>

<Link
  href="/staff/analytics"
  prefetch={false}
  className="rounded-xl border border-primary/30 bg-primary/10 px-5 py-3 text-sm font-semibold text-primary transition-colors hover:bg-primary/20"
>
  Creator Analytics
</Link>

{canManageEducation(staff) && (
  <Link
    href="/staff/education"
    prefetch={false}
    className="rounded-xl border border-primary/30 bg-primary/10 px-5 py-3 text-sm font-semibold text-primary transition-colors hover:bg-primary/20"
  >
    Education Management
  </Link>
)}

{canManageAssignments(staff) && (
  <Link
    href="/staff/roster"
    prefetch={false}
    className="rounded-xl border border-primary/30 bg-primary/10 px-5 py-3 text-sm font-semibold text-primary transition-colors hover:bg-primary/20"
  >
    Roster Management
  </Link>
)}

<Link
  href="/staff/coaching/availability"
  prefetch={false}
  className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-white/10"
>
  Coaching Availability
</Link>

<Link
  href="/staff/coaching"
  prefetch={false}
  className="rounded-xl border border-primary/30 bg-primary/10 px-4 py-2.5 text-sm font-semibold text-primary transition-colors hover:bg-primary/20"
>
  Coaching Calendar
</Link>

  {staff.role === "owner" && (
    <Link
      href="/staff/manage"
      prefetch={false}
      className="rounded-xl border border-primary/30 bg-primary/10 px-5 py-3 text-sm font-semibold text-primary transition-colors hover:bg-primary/20"
    >
      Staff Management
    </Link>
  )}

{staff.role === "owner" && (
  <Link
    href="/staff/identities"
    prefetch={false}
    className="rounded-xl border border-primary/30 bg-primary/10 px-5 py-3 text-sm font-semibold text-primary transition-colors hover:bg-primary/20"
  >
    Creator Identity Management
  </Link>
)}

  <form action={signOut}>
    <button
      type="submit"
      className="rounded-xl border border-white/10 bg-white/5 px-5 py-3 text-sm font-medium transition-colors hover:bg-white/10"
    >
      Sign Out
    </button>
  </form>
</div>

        </header>

        {!agencyWide && (
          <section className="mb-6 rounded-2xl border border-white/10 bg-[#11141d] p-5">
            <h2 className="font-semibold">
              Your Backstage Management Groups
            </h2>

            <div className="mt-3 flex flex-wrap gap-2">
              {staff.managementGroups.map((group) => (
                <span
                  key={group}
                  className="rounded-lg bg-white/5 px-3 py-2 text-sm text-gray-300"
                >
                  {normalizeManagementGroup(group)}
                </span>
              ))}
            </div>
          </section>
        )}

        {rosterError && (
          <div
            role="alert"
            className="mb-6 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300"
          >
            Agency roster or assignment data is temporarily
            unavailable. Please try again later.
          </div>
        )}

        {!rosterError && !hasRoster && (
          <div className="mb-6 rounded-xl border border-white/10 bg-white/5 p-4 text-sm text-gray-400">
            No agency roster has been imported yet.
          </div>
        )}

        <section className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-white/10 bg-[#11141d] p-5">
            <p className="text-sm text-gray-400">
              Roster Creators
            </p>

            <p className="mt-3 text-3xl font-bold">
              {hasRoster
                ? number.format(creators.length)
                : "—"}
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#11141d] p-5">
            <p className="text-sm text-gray-400">
              Backstage Groups
            </p>

            <p className="mt-3 text-3xl font-bold">
              {hasRoster
                ? number.format(groups.size)
                : "—"}
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#11141d] p-5">
            <p className="text-sm text-gray-400">
              Reported Diamonds (L30D)
            </p>

            <p className="mt-3 text-3xl font-bold text-primary">
              {hasRoster &&
              creators.some(
                (creator) =>
                  creator.diamondsL30D != null
              )
                ? number.format(diamonds)
                : "—"}
            </p>

            <p className="mt-2 text-xs text-gray-500">
              Last 30 days at time of export
            </p>
          </div>
        </section>

        <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#11141d]">

          <div className="border-b border-white/10 p-5">
            <h2 className="text-xl font-semibold">
              {agencyWide
                ? "Agency Creator Roster"
                : "Your Creator Roster"}
            </h2>

            <p className="mt-2 text-sm text-gray-400">
              {hasRoster
                ? `${creators.length} creators within your authorized scope.`
                : "Roster data unavailable."}
            </p>

            {roster?.exportedAt && (
              <p className="mt-2 text-xs text-gray-500">
                Data exported:{" "}
                {new Date(
                  roster.exportedAt
                ).toLocaleString("en-US", {
                  timeZone: "America/Chicago",
                })}{" "}
                CT
              </p>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead className="bg-white/5 text-xs text-gray-400">
                <tr>
                  <th className="px-5 py-4">
                    Creator
                  </th>
                  <th className="px-5 py-4">
                    Backstage Group
                  </th>
                  <th className="px-5 py-4 text-right">
                    Diamonds (L30D)
                  </th>
                  <th className="px-5 py-4 text-right">
                    Valid Live Days (L30D)
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-white/5">
                {sortedCreators.map((creator) => (
                  <tr
                    key={creator.tiktokCreatorId}
                    className="hover:bg-white/5"
                  >
                    <td className="px-5 py-4 font-medium">
                      @{creator.username}
                    </td>

                    <td className="px-5 py-4 text-gray-400">
                      {normalizeManagementGroup(creator.group)}
                      {assignments.has(creator.tiktokCreatorId) && (
                        <span className="ml-2 inline-flex rounded-full border border-primary/30 bg-primary/10 px-2 py-1 text-xs text-primary">
                          Manual assignment
                        </span>
                      )}
                    </td>

                    <td className="px-5 py-4 text-right tabular-nums">
                      {creator.diamondsL30D == null
                        ? "—"
                        : number.format(
                            creator.diamondsL30D
                          )}
                    </td>

                    <td className="px-5 py-4 text-right tabular-nums">
                      {creator.validLiveDaysL30D == null
                        ? "—"
                        : number.format(
                            creator.validLiveDaysL30D
                          )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {creators.length === 0 && (
              <p className="p-8 text-center text-sm text-gray-400">
                No creators available within your
                authorized scope.
              </p>
            )}
          </div>
        </section>

        <p className="mt-6 text-center text-xs leading-relaxed text-gray-500">
          Private agency data. Metrics reflect the
          latest imported roster, not real-time
          activity or calendar-month bonus totals.
          Diamond totals exclude missing values.
        </p>

      </div>
    </main>
  );
}
