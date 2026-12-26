
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import {
  getStaffSession,
} from "@/lib/staff/auth";

import {
  getStaffCoachingCalendar,
} from "@/lib/coaching/staff-appointments";

import CoachingCalendar from "./CoachingCalendar";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Staff Coaching Calendar | Peace Time Agency",
  robots: {
    index: false,
    follow: false,
  },
  referrer: "no-referrer",
};

interface Props {
  searchParams: Promise<{
    month?: string | string[];
  }>;
}

function getCurrentMonth() {
  const parts = new Intl.DateTimeFormat(
    "en-US",
    {
      timeZone: "America/Chicago",
      year: "numeric",
      month: "2-digit",
    }
  ).formatToParts(new Date());

  const year = parts.find(
    (part) => part.type === "year"
  )?.value;

  const month = parts.find(
    (part) => part.type === "month"
  )?.value;

  return `${year}-${month}`;
}

function isValidMonth(
  value: unknown
): value is string {
  return (
    typeof value === "string" &&
    /^(20[0-9]{2})-(0[1-9]|1[0-2])$/.test(value)
  );
}

function getCalendarRange(month: string) {
  const [year, monthNumber] =
    month.split("-").map(Number);

  const day = 24 * 60 * 60 * 1000;

  const start =
    Date.UTC(
      year,
      monthNumber - 1,
      1
    ) - day;

  const end =
    Date.UTC(
      year,
      monthNumber,
      1
    ) + day;

  return {
    startAt: new Date(start).toISOString(),
    endAt: new Date(end).toISOString(),
  };
}

export default async function StaffCoachingPage({
  searchParams,
}: Props) {

  const staff = await getStaffSession();

  if (!staff) {
    redirect("/staff/login");
  }

  if (
    staff.accessStatus !== "active" ||
    ![
      "owner",
      "general_manager",
      "education_manager",
      "manager",
    ].includes(staff.role)
  ) {
    redirect("/staff/dashboard");
  }

  const params = await searchParams;

  const month = isValidMonth(params.month)
    ? params.month
    : getCurrentMonth();

  const { startAt, endAt } =
    getCalendarRange(month);

  const calendar =
    await getStaffCoachingCalendar(
      startAt,
      endAt
    ).catch(() => null);

  return (
    <main className="min-h-screen bg-[#08090e] px-4 pb-20 pt-36 text-white sm:px-6">

      <div className="mx-auto max-w-7xl">

        <Link
          href="/staff/dashboard"
          prefetch={false}
          className="text-sm text-gray-400 transition-colors hover:text-white"
        >
          &larr; Back to Staff Dashboard
        </Link>

        <header className="mb-8 mt-6">

          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-primary">
            Peace Time Agency | Staff Management
          </p>

          <div className="flex flex-wrap items-start justify-between gap-4">

            <div>

              <h1 className="text-3xl font-bold sm:text-4xl">
                Coaching Calendar
              </h1>

              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-gray-400">
                Manage your coaching schedule,
                prepare for upcoming creator
                appointments and support your
                creators&apos; development.
              </p>

            </div>

            <Link
              href="/staff/coaching/availability"
              prefetch={false}
              className="rounded-xl border border-primary/30 bg-primary/10 px-5 py-3 text-sm font-semibold text-primary transition-colors hover:bg-primary/20"
            >
              Manage My Availability
            </Link>

          </div>

        </header>

        <section className="mb-6 rounded-2xl border border-primary/20 bg-gradient-to-br from-primary/10 to-[#11141d] p-5 sm:p-6">

          <p className="text-xs font-semibold uppercase tracking-widest text-primary">
            Coaching Workspace
          </p>

          <h2 className="mt-2 text-xl font-semibold">
            Welcome, {staff.displayName}
          </h2>

          <p className="mt-2 text-sm leading-relaxed text-gray-400">
            {staff.role === "owner" ||
            staff.role === "general_manager" ||
            staff.role === "education_manager"
              ? "You have agency-wide oversight of coaching appointments across all management teams."
              : "View your coaching appointments with creators within your assigned management groups."}
          </p>

        </section>

        {calendar ? (
          <CoachingCalendar
            key={month}
            calendar={calendar}
            month={month}
          />
        ) : (
          <div
            role="alert"
            className="rounded-xl border border-red-500/20 bg-red-500/5 p-6"
          >

            <h2 className="font-semibold text-red-300">
              Unable to load coaching calendar
            </h2>

            <p className="mt-2 text-sm text-gray-400">
              Refresh the page to try again.
              If the problem continues,
              contact agency administration.
            </p>

          </div>
        )}

        <p className="mt-8 text-center text-xs text-gray-500">
          This coaching workspace is private
          and restricted to authorized
          Peace Time Agency management.
        </p>

      </div>

    </main>
  );
}
