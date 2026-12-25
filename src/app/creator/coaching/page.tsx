
import { getMySharedCoachingNotes } from "@/lib/coaching/creator-notes";
import { COACHING_NOTE_CATEGORY_LABELS } from "@/lib/coaching/types";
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

  const sharedNotes =
    await getMySharedCoachingNotes().catch(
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
              Coaching Notes &amp; Recommendations
            </h2>

            <p className="mt-2 text-sm leading-relaxed text-gray-400">
              Review feedback and recommendations
              shared with you by your management team.
            </p>

            <div className="mt-5 space-y-4">

              {sharedNotes === null ? (
                <p
                  role="alert"
                  className="text-sm text-gray-400"
                >
                  Coaching notes are temporarily
                  unavailable. Please refresh and
                  try again.
                </p>
              ) : sharedNotes.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/10 p-5 text-center">
                  <p className="text-sm text-gray-400">
                    Your management team has not
                    shared any coaching notes yet.
                  </p>
                </div>
              ) : (
                sharedNotes.map((note) => (
                  <article
                    key={note.id}
                    className="rounded-xl border border-white/10 bg-[#0d0f14] p-4"
                  >
                    <h3 className="font-semibold text-white">
                      {COACHING_NOTE_CATEGORY_LABELS[
                        note.category
                      ]}
                    </h3>

                    <p className="mt-2 text-xs text-gray-500">
                      {note.authorDisplayName}
                      {" · "}
                      {new Intl.DateTimeFormat(
                        "en-US",
                        {
                          dateStyle: "medium",
                          timeStyle: "short",
                          timeZone: "America/Chicago",
                        }
                      ).format(
                        new Date(note.createdAt)
                      )}
                      {" CT"}
                    </p>

                    <p className="mt-4 whitespace-pre-wrap break-words text-sm leading-relaxed text-gray-300">
                      {note.notes}
                    </p>

                    {note.actionItems && (
                      <div className="mt-4 rounded-lg border border-primary/20 bg-primary/5 p-3">
                        <p className="text-xs font-bold uppercase tracking-wider text-primary">
                          Recommended Action Items
                        </p>

                        <p className="mt-2 whitespace-pre-wrap break-words text-sm text-gray-300">
                          {note.actionItems}
                        </p>
                      </div>
                    )}
                  </article>
                ))
              )}

            </div>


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
