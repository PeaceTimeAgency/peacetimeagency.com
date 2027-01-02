import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getStaffSession } from "@/lib/staff/auth";
import { canManageEducation } from "@/lib/education/permissions";
import { listManagedLessons } from "@/lib/education/db";
import type { EducationLesson } from "@/lib/education/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Education Management | Peace Time Agency",
  robots: {
    index: false,
    follow: false,
  },
  referrer: "no-referrer",
};

export default async function EducationManagementPage({
  searchParams,
}: {
  searchParams: Promise<{ created?: string }>;
}) {
  const staff = await getStaffSession();

  if (!staff) {
    redirect("/staff/login");
  }

  if (!canManageEducation(staff)) {
    redirect("/staff/dashboard");
  }

  const { created } = await searchParams;

  let lessons: EducationLesson[] = [];
  let loadError = false;

  try {
    lessons = await listManagedLessons();
  } catch {
    loadError = true;
  }

  const published = lessons.filter(
    lesson => lesson.status === "published"
  ).length;

  const drafts = lessons.length - published;

  const stats = [
    { label: "Total Lessons", value: lessons.length },
    { label: "Published", value: published },
    { label: "Drafts", value: drafts },
    {
      label: "Featured",
      value: lessons.filter(
        lesson => lesson.featured &&
          lesson.status === "published"
      ).length,
    },
  ];

  return (
    <main className="min-h-screen bg-[#08090e] px-4 pb-20 pt-36 text-white sm:px-6">
      <div className="mx-auto max-w-7xl">
        <Link
          href="/staff/dashboard"
          prefetch={false}
          className="text-sm text-gray-400 transition hover:text-white"
        >
          &larr; Back to Staff Dashboard
        </Link>

        <header className="my-8">
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-primary">
            Peace Time Agency | Staff Portal
          </p>

          <h1 className="text-3xl font-bold sm:text-4xl">
            Education Management
          </h1>

          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-gray-400">
            Build educational resources, connect lessons
            to creator analytics and help our creators
            develop their skills.
          </p>
          <Link
            href="/staff/education/new"
            prefetch={false}
            className="mt-6 inline-flex rounded-xl bg-[#ff365e] px-6 py-3 text-sm font-bold text-white transition hover:bg-[#e82e53]"
          >
            + Create New Lesson
          </Link>
        </header>

        {created && lessons.some(lesson => lesson.id === created) && (
          <div role="status" className="mb-6 rounded-xl border border-green-500/30 bg-green-500/10 p-4 text-sm text-green-400">
            Lesson created successfully.
          </div>
        )}

        {loadError ? (
          <section className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6">
            <h2 className="font-semibold">
              Education library unavailable
            </h2>
            <p className="mt-2 text-sm text-gray-300">
              Unable to load educational resources.
              Please try again later.
            </p>
          </section>
        ) : (
          <>
            <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              {stats.map(stat => (
                <div
                  key={stat.label}
                  className="rounded-2xl border border-white/10 bg-[#11141d] p-5"
                >
                  <p className="text-sm text-gray-400">
                    {stat.label}
                  </p>
                  <p className="mt-2 text-3xl font-bold">
                    {stat.value}
                  </p>
                </div>
              ))}
            </section>

            <section className="mt-8 rounded-2xl border border-white/10 bg-[#11141d] p-6">
              <h2 className="text-xl font-bold">
                Resource Library
              </h2>

              <p className="mt-2 text-sm text-gray-400">
                Manage your educational content.
              </p>

              {lessons.length === 0 ? (
                <div className="mt-6 rounded-xl border border-dashed border-white/15 p-10 text-center">
                  <h3 className="text-lg font-semibold">
                    Build something meaningful.
                  </h3>
                  <p className="mt-2 text-sm text-gray-400">
                    Your educational resources will appear here.
                  </p>
                </div>
              ) : (
                <div className="mt-6 space-y-4">
                  {lessons.map(lesson => (
                    <article
                      key={lesson.id}
                      className="rounded-xl border border-white/10 bg-[#08090e] p-5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="text-xs font-semibold text-primary">
                            {lesson.category}
                          </p>
                          <h3 className="mt-1 text-lg font-bold">
                            {lesson.title}
                          </h3>
                        </div>

                        <span className={
                          lesson.status === "published"
                            ? "rounded-full bg-green-500/10 px-3 py-1 text-xs text-green-400"
                            : "rounded-full bg-white/10 px-3 py-1 text-xs text-gray-300"
                        }>
                          {lesson.status === "published"
                            ? "Published"
                            : "Draft"}
                        </span>
                      </div>

                      <p className="mt-3 text-sm text-gray-400">
                        {lesson.description}
                      </p>

                      <div className="mt-4 flex flex-wrap gap-3 text-xs text-gray-400">
                        <span>By {lesson.authorName}</span>
                        <span>
                          {lesson.metrics.length} analytics tags
                        </span>
                        {lesson.youtubeVideoId && (
                          <span>Video lesson</span>
                        )}
                        {lesson.featured && (
                          <span className="text-primary">
                            Featured
                          </span>
                        )}
                      </div>

                  <Link
                    href={`/staff/education/${lesson.id}`}
                    prefetch={false}
                    className="mt-4 inline-flex rounded-lg border border-primary/30 bg-primary/10 px-4 py-2 text-sm font-semibold text-primary transition hover:bg-primary/20"
                  >
                    Edit Lesson
                  </Link>
                </article>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </main>
  );
}
