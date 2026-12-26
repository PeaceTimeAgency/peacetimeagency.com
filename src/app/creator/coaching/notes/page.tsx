
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { getCreatorSession } from "@/lib/creator-auth";
import { getMySharedCoachingNotes } from "@/lib/coaching/creator-notes";
import { COACHING_NOTE_CATEGORY_LABELS } from "@/lib/coaching/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Coaching Feedback | Peace Time Agency",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function CreatorCoachingNotesPage() {
  const session = await getCreatorSession();

  if (!session || session.expiresAt <= Date.now()) {
    redirect("/creator/login");
  }

  const notes =
    await getMySharedCoachingNotes().catch(() => null);

  const formatter = new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Chicago",
  });

  return (
    <main className="min-h-screen bg-[#0b0c10] px-4 pb-20 pt-36 text-white sm:px-6">
      <div className="mx-auto max-w-4xl space-y-6">

        <Link
          href="/creator/dashboard"
          prefetch={false}
          className="text-sm text-gray-400 hover:text-white"
        >
          &larr; Back to Creator Dashboard
        </Link>

        <header>
          <p className="text-xs font-bold uppercase tracking-widest text-[#ff365e]">
            Peace Time Agency | Creator Development
          </p>

          <h1 className="mt-3 text-3xl font-black sm:text-4xl">
            Your Coaching Feedback
          </h1>

          <p className="mt-3 text-sm leading-relaxed text-gray-400">
            Review personalized feedback,
            recommendations and action items
            shared by your management team.
            No coaching appointment is required.
          </p>
        </header>

        {notes === null ? (
          <div
            role="alert"
            className="rounded-2xl border border-white/10 bg-[#141720] p-6"
          >
            Coaching feedback is temporarily
            unavailable. Please refresh and try again.
          </div>
        ) : notes.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/10 bg-[#141720] p-8 text-center">
            <h2 className="font-bold">
              No Coaching Feedback Yet
            </h2>

            <p className="mt-2 text-sm text-gray-400">
              Recommendations from your management
              team will appear here when shared.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {notes.map((note) => (
              <article
                key={note.id}
                className="rounded-2xl border border-white/10 bg-[#141720] p-6"
              >
                <h2 className="text-lg font-bold">
                  {COACHING_NOTE_CATEGORY_LABELS[
                    note.category
                  ]}
                </h2>

                <p className="mt-2 text-xs text-gray-400">
                  {note.authorDisplayName}
                  {" · "}
                  {formatter.format(
                    new Date(note.createdAt)
                  )}
                  {" CT"}
                </p>

                <p className="mt-5 whitespace-pre-wrap break-words text-sm leading-relaxed text-gray-300">
                  {note.notes}
                </p>

                {note.actionItems && (
                  <div className="mt-5 rounded-xl border border-[#ff365e]/20 bg-[#ff365e]/5 p-4">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#ff365e]">
                      Recommended Action Items
                    </h3>

                    <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-gray-300">
                      {note.actionItems}
                    </p>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}

        <p className="text-center text-xs text-gray-500">
          This feedback is private to your creator
          account and authorized management.
        </p>

      </div>
    </main>
  );
}
