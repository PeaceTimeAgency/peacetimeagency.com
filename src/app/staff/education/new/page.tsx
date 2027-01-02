import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getStaffSession } from "@/lib/staff/auth";
import { canManageEducation } from "@/lib/education/permissions";
import { EDUCATION_CATEGORIES } from "@/lib/education/types";
import { metricEducation } from "@/lib/education/metrics";
import { createLessonAction } from "../actions";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Create Lesson | Peace Time Agency",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

const fieldClass =
  "mt-2 w-full rounded-xl border border-white/10 bg-[#08090e] px-4 py-3 text-sm text-white outline-none transition focus:border-primary";

export default async function NewEducationLessonPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const staff = await getStaffSession();

  if (!staff) redirect("/staff/login");

  if (!canManageEducation(staff)) {
    redirect("/staff/dashboard");
  }

  const { error } = await searchParams;

  return (
    <main className="min-h-screen bg-[#08090e] px-4 pb-20 pt-36 text-white sm:px-6">
      <div className="mx-auto max-w-4xl">
        <Link
          href="/staff/education"
          prefetch={false}
          className="text-sm text-gray-400 hover:text-white"
        >
          &larr; Back to Education Management
        </Link>

        <header className="my-8">
          <p className="text-xs font-bold uppercase tracking-widest text-primary">
            Peace Time Agency | Education Management
          </p>
          <h1 className="mt-3 text-3xl font-bold sm:text-4xl">
            Create New Lesson
          </h1>
          <p className="mt-3 text-sm text-gray-400">
            Share your knowledge. Help creators grow.
          </p>
        </header>

        {error && (
          <div role="alert" className="mb-6 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
            {error === "validation"
              ? "Please check your lesson fields and resource links."
              : "Unable to save your lesson. Please try again."}
          </div>
        )}

        <form action={createLessonAction} className="space-y-6">
          <section className="space-y-5 rounded-2xl border border-white/10 bg-[#11141d] p-6">
            <h2 className="text-xl font-bold">
              Lesson Details
            </h2>

            <label className="block text-sm font-semibold">
              Lesson title
              <input
                name="title"
                required
                maxLength={150}
                placeholder="Give your lesson a title"
                className={fieldClass}
              />
            </label>

            <label className="block text-sm font-semibold">
              Short description
              <textarea
                name="description"
                required
                maxLength={500}
                rows={3}
                placeholder="What will creators learn?"
                className={fieldClass}
              />
            </label>

            <label className="block text-sm font-semibold">
              Education category
              <select
                name="category"
                required
                defaultValue=""
                className={fieldClass}
              >
                <option value="" disabled>
                  Select a category
                </option>
                {EDUCATION_CATEGORIES.map(category => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </label>
          </section>

          <section className="space-y-5 rounded-2xl border border-white/10 bg-[#11141d] p-6">
            <h2 className="text-xl font-bold">
              Educational Content
            </h2>

            <label className="block text-sm font-semibold">
              YouTube video (optional)
              <input
                name="youtubeUrl"
                type="text"
                maxLength={500}
                placeholder="Paste your unlisted YouTube link"
                className={fieldClass}
              />
              <span className="mt-2 block text-xs font-normal text-gray-400">
                Videos are hosted on YouTube, not on our website.
                Anyone with an unlisted link may be able to watch.
              </span>
            </label>

            <label className="block text-sm font-semibold">
              Discord resource (optional)
              <input
                name="discordUrl"
                type="url"
                maxLength={500}
                placeholder="Paste a Discord channel or message link"
                className={fieldClass}
              />
            </label>

            <label className="block text-sm font-semibold">
              Written lesson
              <textarea
                name="content"
                maxLength={30000}
                rows={14}
                placeholder="Write or paste your educational content here..."
                className={fieldClass}
              />
              <span className="mt-2 block text-xs font-normal text-gray-400">
                Supports plain text and paragraph breaks.
                Maximum 30,000 characters.
              </span>
            </label>
          </section>

          <section className="rounded-2xl border border-white/10 bg-[#11141d] p-6">
            <h2 className="text-xl font-bold">
              Connect to Creator Analytics
            </h2>

            <p className="mt-2 text-sm text-gray-400">
              Select the metrics this lesson helps creators improve.
            </p>

            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {Object.entries(metricEducation).map(([key, metric]) => (
                <label
                  key={key}
                  className="flex cursor-pointer items-center gap-3 rounded-xl border border-white/10 bg-[#08090e] p-4 text-sm hover:border-primary/40"
                >
                  <input
                    type="checkbox"
                    name="metrics"
                    value={key}
                    className="h-4 w-4 accent-[#ff365e]"
                  />
                  {metric.title}
                </label>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-white/10 bg-[#11141d] p-6">
            <label className="flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                name="featured"
                className="mt-1 h-4 w-4 accent-[#ff365e]"
              />
              <span>
                <span className="block font-semibold">
                  Feature this lesson
                </span>
                <span className="mt-1 block text-sm text-gray-400">
                  Highlight this resource in the Education Center
                  once it is published.
                </span>
              </span>
            </label>
          </section>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-xs text-gray-400">
              Author: {staff.displayName}
            </p>

            <button
              type="submit"
              className="rounded-xl bg-[#ff365e] px-8 py-3 text-sm font-bold text-white transition hover:bg-[#e82e53]"
            >
              Save as Draft
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}
