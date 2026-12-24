
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import CoachingBooking from "./CoachingBooking";

import AppointmentHistory from "./AppointmentHistory";

import {
  getMyCoachingAppointments,
} from "@/lib/coaching/creator-appointments";

import {
  getCreatorSession,
} from "@/lib/creator-auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Creator Coaching | Peace Time Agency",
  robots: {
    index: false,
    follow: false,
  },
  referrer: "no-referrer",
};

export default async function CreatorCoachingPage() {
  const session = await getCreatorSession();


  if (!session) {
    redirect("/creator/login");
  }

  const appointmentHistory =
    await getMyCoachingAppointments().catch(
      () => null
    );

  return (

    <main className="min-h-screen bg-[#08090e] px-4 pb-20 pt-36 text-white sm:px-6">
      <div className="mx-auto max-w-6xl">

        <Link
          href="/creator/dashboard"
          prefetch={false}
          className="text-sm text-gray-400 transition-colors hover:text-white"
        >
          &larr; Back to Creator Dashboard
        </Link>

        <header className="mb-8 mt-6">

          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-primary">
            Peace Time Agency | Creator Development
          </p>

          <h1 className="text-3xl font-bold sm:text-4xl">
            Your Coaching Center
          </h1>

          <p className="mt-3 max-w-2xl leading-relaxed text-gray-400">
            Connect with your management team,
            review your progress and build a
            personalized plan for your growth
            as a creator.
          </p>

        </header>

        <section className="mb-6 rounded-2xl border border-primary/20 bg-gradient-to-br from-primary/10 to-[#11141d] p-6 sm:p-8">

          <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-primary">
            Your Growth Starts Here
          </p>

          <h2 className="text-2xl font-bold">
            Book a 1-on-1 Coaching Session
          </h2>

          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-gray-300">
            Work directly with your management team
            to improve your Live performance,
            understand your analytics, strengthen
            your content strategy and set meaningful
            goals for your creator journey.
          </p>

          <div className="mt-5 flex flex-wrap gap-2">

            {[
              "Performance Analytics",
              "Content Strategy",
              "Audience Growth",
              "Live Monetization",
              "Goal Setting",
            ].map((topic) => (
              <span
                key={topic}
                className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-gray-300"
              >
                {topic}
              </span>
            ))}

          </div>

        </section>

        <div className="grid gap-5 lg:grid-cols-3">

          <section className="rounded-2xl border border-white/10 bg-[#11141d] p-6 lg:col-span-2">

            <h2 className="text-xl font-semibold">
              Available Coaching Managers
            </h2>

            <p className="mt-2 text-sm text-gray-400">
              Choose an available manager and
              find an appointment that works
              with your schedule.
            </p>

         
          <div className="mt-6">
            <CoachingBooking />
          </div>


          </section>

          <section className="rounded-2xl border border-white/10 bg-[#11141d] p-6">


            <h2 className="text-xl font-semibold">
              Your Appointments
            </h2>

            <p className="mt-2 text-sm text-gray-400">
              Keep track of your upcoming
              and previous coaching sessions.
            </p>

            <div className="mt-5">
              {appointmentHistory ? (
                <AppointmentHistory
                  appointments={appointmentHistory}
                />
              ) : (
                <div
                  role="alert"
                  className="rounded-xl border border-red-500/20 bg-red-500/5 p-4"
                >
                  <p className="text-sm text-red-300">
                    Unable to load your appointments.
                  </p>

                  <p className="mt-2 text-xs text-gray-400">
                    Refresh this page to try again.
                  </p>
                </div>
              )}
            </div>


          </section>

        </div>

        <div className="mt-5 grid gap-5 sm:grid-cols-2">

          <section className="rounded-2xl border border-white/10 bg-[#11141d] p-6">

            <h2 className="text-lg font-semibold">
              Coaching Notes
            </h2>

            <p className="mt-2 text-sm leading-relaxed text-gray-400">
              Review feedback and recommendations
              shared with you by your management team.
            </p>

            <p className="mt-4 text-xs text-gray-500">
              Coming in a future update.
            </p>

          </section>

          <section className="rounded-2xl border border-white/10 bg-[#11141d] p-6">

            <h2 className="text-lg font-semibold">
              Your Goals
            </h2>

            <p className="mt-2 text-sm leading-relaxed text-gray-400">
              Track personalized development goals
              and action items from your coaching
              sessions.
            </p>

            <p className="mt-4 text-xs text-gray-500">
              Coming in a future update.
            </p>

          </section>

        </div>

        <p className="mt-8 text-center text-xs text-gray-500">
          Your coaching center is private and
          available through your creator account.
        </p>

      </div>
    </main>
  );
}
