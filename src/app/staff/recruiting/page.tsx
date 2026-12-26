import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getStaffSession } from "@/lib/staff/auth";
import {
  getRecruitingPeriods,
  getMyRecruitingStats,
  getAgencyRecruitingStats,
} from "@/lib/recruiting/read";

import RecruitingImport from "./RecruitingImport";
import RecruitingStats from "./RecruitingStats";
import AgencyRecruitingStats from "./AgencyRecruitingStats";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Recruiting | Peace Time Agency",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function RecruitingPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string }>;
}) {
  const staff = await getStaffSession();

  if (!staff || staff.accessStatus !== "active") {
    redirect("/staff/login");
  }

  const isOwner = staff.role === "owner";

  const agencyWide =
    isOwner || staff.role === "general_manager";

  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Chicago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  const monthStart = `${today.slice(0, 7)}-01`;

  const params = await searchParams;

  let periods: Awaited<
    ReturnType<typeof getRecruitingPeriods>
  > = [];

  let personal: Awaited<
    ReturnType<typeof getMyRecruitingStats>
  > = null;

  let agency: Awaited<
    ReturnType<typeof getAgencyRecruitingStats>
  > = [];

  let selected: {
    start: string;
    end: string;
    key: string;
  } | undefined;

  let unavailable = false;

  try {
    periods = await getRecruitingPeriods();

    selected =
      periods.find((period) => period.key === params.period) ??
      periods[0];

    if (selected) {
      personal = await getMyRecruitingStats(
        selected.start,
        selected.end
      );

      if (agencyWide) {
        agency = await getAgencyRecruitingStats(
          selected.start,
          selected.end
        );
      }
    }
  } catch {
    unavailable = true;
  }

  return (
    <main className="min-h-screen bg-[#08090e] px-4 pb-20 pt-36 text-white sm:px-6">
      <div className="mx-auto max-w-6xl space-y-8">
        <header>
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">
            Peace Time Agency | Recruiting
          </p>

          <h1 className="mt-3 text-3xl font-bold">
            Recruiting Center
          </h1>

          <p className="mt-3 text-sm text-gray-400">
            Track recruiting performance and creator onboarding.
          </p>

          <div className="mt-5 flex flex-wrap gap-3">
            <Link
              href="/staff/dashboard"
              className="rounded-xl border border-white/10 px-4 py-3 text-sm"
            >
              Back to Dashboard
            </Link>

            {isOwner && (
              <Link
                href="/staff/manage"
                className="rounded-xl border border-white/10 px-4 py-3 text-sm"
              >
                Manage Staff Identities
              </Link>
            )}
          </div>
        </header>

        {unavailable ? (
          <p role="alert" className="rounded-xl bg-red-500/10 p-4 text-sm text-red-400">
            Recruiting statistics are temporarily unavailable.
          </p>
        ) : (
          <>
            {periods.length > 0 && (
              <form
                method="GET"
                action="/staff/recruiting"
                className="flex flex-wrap items-end gap-3"
              >
                <label className="text-sm text-gray-400">
                  Reporting Period
                  <select
                    name="period"
                    defaultValue={selected?.key}
                    className="mt-2 block rounded-xl border border-white/10 bg-[#11141d] p-3 text-white"
                  >
                    {periods.map((period) => (
                      <option key={period.key} value={period.key}>
                        {period.start} through {period.end}
                      </option>
                    ))}
                  </select>
                </label>

                <button
                  type="submit"
                  className="rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-black"
                >
                  View Report
                </button>
              </form>
            )}

            <RecruitingStats stats={personal} />

            {agencyWide && (
              <AgencyRecruitingStats rows={agency} />
            )}
          </>
        )}

        {isOwner && (
          <RecruitingImport
            defaultStart={monthStart}
            defaultEnd={today}
          />
        )}
      </div>
    </main>
  );
}
