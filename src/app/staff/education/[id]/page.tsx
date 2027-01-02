import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getStaffSession } from "@/lib/staff/auth";
import { canManageEducation } from "@/lib/education/permissions";
import { EDUCATION_CATEGORIES } from "@/lib/education/types";
import { metricEducation } from "@/lib/education/metrics";
import {
  updateLessonAction,
  changeLessonStatusAction,
} from "../actions";
import { getManagedLesson } from "@/lib/education/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Edit Lesson | Peace Time Agency",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

const fieldClass =
  "mt-2 w-full rounded-xl border border-white/10 bg-[#08090e] px-4 py-3 text-sm text-white outline-none transition focus:border-primary";

export default async function EditEducationLessonPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    error?: string;
    saved?: string;
    statusChanged?: string;
  }>;
}) {
  const staff = await getStaffSession();

  if (!staff) redirect("/staff/login");

  if (!canManageEducation(staff)) {
    redirect("/staff/dashboard");
  }

  const { id } = await params;
  const { error, saved, statusChanged } = await searchParams;

  let lesson;

  try {
    lesson = await getManagedLesson(id);
  } catch {
    return (
      <main className="min-h-screen bg-[#08090e] px-4 pt-36 text-white">
        <div className="mx-auto max-w-4xl">
          <h1 className="text-2xl font-bold">
            Lesson unavailable
          </h1>
          <p className="mt-3 text-gray-400">
            This lesson could not be loaded.
          </p>
          <Link
            href="/staff/education"
            prefetch={false}
            className="mt-5 inline-block text-primary"
          >
            Return to Education Management
          </Link>
        </div>
      </main>
    );
  }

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
            Edit Lesson
          </h1>
          <p className="mt-3 text-sm text-gray-400">
            {lesson.title}
          </p>
        </header>

        {error && (
          <div role="alert" className="mb-6 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
            {error === "validation"
              ? "Please check your lesson fields and resource links."
              : error === "status"
                ? "Unable to change publication status. Save your content first and check for newer revisions."
                : "Unable to save changes. Reload the lesson and check for newer revisions."}
          </div>
        )}

        {(saved === "1" || statusChanged === "1") && !error && (
          <div role="status" className="mb-6 rounded-xl border border-green-500/30 bg-green-500/10 p-4 text-sm text-green-400">
            {statusChanged === "1"
              ? "Publication status updated."
              : "Lesson changes saved."}
          </div>
        )}

        <section className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#11141d] p-6">
          <div>
            <p className="text-xs uppercase tracking-wider text-gray-400">
              Publication Status
            </p>
            <p className="mt-2 text-lg font-bold">
              {lesson.status === "published" ? "Published" : "Draft"}
            </p>
            <p className="mt-1 text-xs text-gray-400">
              Publishing uses the last saved version.
            </p>
          </div>

          <form action={changeLessonStatusAction}>
            <input type="hidden" name="id" value={lesson.id} />
            <input type="hidden" name="revision" value={lesson.revision} />
            <input
              type="hidden"
              name="status"
              value={lesson.status === "published" ? "draft" : "published"}
            />
            <button
              type="submit"
              className="rounded-xl border border-primary/40 bg-primary/10 px-6 py-3 text-sm font-bold text-primary hover:bg-primary/20"
            >
              {lesson.status === "published"
                ? "Unpublish Lesson"
                : "Publish Lesson"}
            </button>
          </form>
        </section>

        <form action={updateLessonAction} className="space-y-6">
          <input type="hidden" name="id" value={lesson.id} />
          <input type="hidden" name="revision" value={lesson.revision} />
          <section className="space-y-5 rounded-2xl border border-white/10 bg-[#11141d] p-6">
            <h2 className="text-xl font-bold">
              Lesson Details
            </h2>

            <label className="block text-sm font-semibold">
              Lesson title
              <input
                name="title"
                defaultValue={lesson.title}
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
                defaultValue={lesson.description}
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
                defaultValue={lesson.category}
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
                defaultValue={lesson.youtubeVideoId
                  ? `https://www.youtube.com/watch?v=${lesson.youtubeVideoId}`
                  : ""}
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
                defaultValue={lesson.discordUrl ?? ""}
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
                defaultValue={lesson.content}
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
                    defaultChecked={lesson.metrics.some(metric => metric === key)}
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
                defaultChecked={lesson.featured}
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
              Author: {lesson.authorName} | Revision {lesson.revision}
            </p>

            <button
              type="submit"
              className="rounded-xl bg-[#ff365e] px-8 py-3 text-sm font-bold text-white transition hover:bg-[#e82e53]"
            >
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}
