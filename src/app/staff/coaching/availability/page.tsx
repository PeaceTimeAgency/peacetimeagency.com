
import type { Metadata } from "next";
import Link from "next/link";
import { redirect, notFound } from "next/navigation";

import { getStaffSession } from "@/lib/staff/auth";

import {
  getCoachingSchedule,
} from "@/lib/coaching/schedules";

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
    !["owner", "general_manager", "manager"]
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
            Manage when creators can book coaching
            sessions with you.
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
          <section className="rounded-2xl border border-white/10 bg-[#11141d] p-6">

            <div className="flex flex-wrap items-center justify-between gap-4">
              <h2 className="text-xl font-semibold">
                Your Coaching Schedule
              </h2>

              <span
                className={
                  schedule.enabled
                    ? "rounded-full bg-green-500/10 px-3 py-1 text-xs text-green-400"
                    : "rounded-full bg-white/5 px-3 py-1 text-xs text-gray-400"
                }
              >
                {schedule.enabled
                  ? "Availability enabled"
                  : "Availability disabled"}
              </span>
            </div>

            <div className="mt-6 grid gap-4 sm:grid-cols-2">

              <div className="rounded-xl bg-white/5 p-4">
                <p className="text-sm text-gray-400">
                  Time Zone
                </p>
                <p className="mt-2 font-semibold">
                  {schedule.timeZone}
                </p>
              </div>

              <div className="rounded-xl bg-white/5 p-4">
                <p className="text-sm text-gray-400">
                  Appointment Durations
                </p>
                <p className="mt-2 font-semibold">
                  {schedule.allowedDurations.join(", ")}
                  {" minutes"}
                </p>
              </div>

              <div className="rounded-xl bg-white/5 p-4">
                <p className="text-sm text-gray-400">
                  Advance Notice
                </p>
                <p className="mt-2 font-semibold">
                  {schedule.minimumNoticeMinutes} minutes
                </p>
              </div>

              <div className="rounded-xl bg-white/5 p-4">
                <p className="text-sm text-gray-400">
                  Booking Window
                </p>
                <p className="mt-2 font-semibold">
                  {schedule.bookingWindowDays} days
                </p>
              </div>

              <div className="rounded-xl bg-white/5 p-4">
                <p className="text-sm text-gray-400">
                  Appointment Buffer
                </p>
                <p className="mt-2 font-semibold">
                  {schedule.bufferMinutes} minutes
                </p>
              </div>

              <div className="rounded-xl bg-white/5 p-4">
                <p className="text-sm text-gray-400">
                  Weekly Availability Blocks
                </p>
                <p className="mt-2 font-semibold">
                  {schedule.weeklyAvailability.length}
                </p>
              </div>

            </div>

            <p className="mt-6 text-sm text-gray-500">
              Schedule editing and creator booking
              controls are currently under development.
            </p>

          </section>
        )}

      </div>
    </main>
  );
}
