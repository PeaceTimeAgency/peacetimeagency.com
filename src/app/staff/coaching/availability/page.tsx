
import type { Metadata } from "next";
import Link from "next/link";
import { redirect, notFound } from "next/navigation";

import { getStaffSession } from "@/lib/staff/auth";

import {
  getCoachingSchedule,
} from "@/lib/coaching/schedules";

import ScheduleEditor from "./ScheduleEditor";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Coaching Availability | Peace Time Agency",
  robots: {
    index: false,
    follow: false,
  },
  referrer: "no-referrer",
};

export default async function CoachingAvailabilityPage() {
  const staff = await getStaffSession();

  if (!staff) {
    redirect("/staff/login");
  }

  if (
    staff.accessStatus !== "active" ||
    !["owner", "general_manager", "manager", "education_manager"]
      .includes(staff.role)
  ) {
    notFound();
  }

  let schedule: Awaited<
    ReturnType<typeof getCoachingSchedule>
  > | null = null;

  try {
    schedule = await getCoachingSchedule(staff.id);
  } catch {
    schedule = null;
  }

  return (
    <main className="min-h-screen bg-[#08090e] px-4 pb-20 pt-36 text-white sm:px-6">
      <div className="mx-auto max-w-5xl">

        <Link
          href="/staff/dashboard"
          prefetch={false}
          className="text-sm text-gray-400 transition-colors hover:text-white"
        >
          &larr; Back to Staff Dashboard
        </Link>

        <header className="mb-8 mt-6">

          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-primary">
            Peace Time Agency | Coaching
          </p>

          <h1 className="text-3xl font-bold sm:text-4xl">
            Coaching Availability
          </h1>

          <p className="mt-3 text-gray-400">
            Manage your weekly coaching hours,
            booking preferences and temporary
            availability exceptions.
          </p>

          <p className="mt-2 text-sm text-gray-500">
            Managing schedule for {staff.displayName}
          </p>

        </header>

        {!schedule ? (
          <div
            role="alert"
            className="rounded-xl border border-red-500/30 bg-red-500/10 p-5 text-sm text-red-300"
          >
            Your coaching schedule is temporarily
            unavailable. Please try again later.
          </div>
        ) : (
          <ScheduleEditor
            key={staff.id}
            initialSchedule={schedule}
          />
        )}

        <p className="mt-8 text-center text-xs leading-relaxed text-gray-500">
          Private staff scheduling settings.
          Changes apply to future booking availability.
          Existing appointments will not be automatically
          cancelled when availability changes.
        </p>

      </div>
    </main>
  );
}
