import type { Metadata } from "next";
import Link from "next/link";
import { redirect, notFound } from "next/navigation";
import { getCreatorSession } from "@/lib/creator-auth";
import { getPublishedLesson } from "@/lib/education/db";
import { metricEducation } from "@/lib/education/metrics";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Education Lesson | Peace Time Agency",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function CreatorLessonPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getCreatorSession();

  if (!session) {
    redirect("/creator/login");
  }

  const { id } = await params;

  let lesson;

  try {
    lesson = await getPublishedLesson(id);
  } catch {
    notFound();
  }

  const videoId =
    lesson.youtubeVideoId &&
    /^[A-Za-z0-9_-]{11}$/.test(lesson.youtubeVideoId)
      ? lesson.youtubeVideoId
      : null;

  const discordUrl =
    lesson.discordUrl &&
    /^https:\/\/discord\.com\/channels\/\d{17,20}\/\d{17,20}(?:\/\d{17,20})?\/?$/.test(lesson.discordUrl)
      ? lesson.discordUrl
      : null;

  return (
    <main className="min-h-screen bg-[#08090e] px-4 pb-20 pt-36 text-white sm:px-6">
      <div className="mx-auto max-w-5xl">
        <Link
          href="/creator/education"
          prefetch={false}
          className="text-sm text-gray-400 transition hover:text-white"
        >
          &larr; Back to Education Center
        </Link>

        <header className="mb-8 mt-6">
          <p className="text-xs font-bold uppercase tracking-widest text-primary">
            Peace Time Agency | Education Center
          </p>

          <Link
            href={`/creator/education?category=${encodeURIComponent(lesson.category)}#resource-library`}
            prefetch={false}
            className="mt-5 inline-block rounded-lg bg-primary/10 px-3 py-2 text-xs font-semibold text-primary"
          >
            {lesson.category}
          </Link>

          <h1 className="mt-4 break-words text-3xl font-black sm:text-5xl">
            {lesson.title}
          </h1>

          <p className="mt-4 break-words leading-relaxed text-gray-400">
            {lesson.description}
          </p>

          <p className="mt-4 text-sm text-gray-400">
            Created by {lesson.authorName}
          </p>
        </header>

        {videoId && (
          <section className="mb-8 overflow-hidden rounded-2xl border border-white/10 bg-[#11141d]">
            <div className="aspect-video bg-black">
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${videoId}`}
                title={lesson.title}
                className="h-full w-full border-0"
                loading="lazy"
                referrerPolicy="strict-origin-when-cross-origin"
                allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                allowFullScreen
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 p-5">
              <p className="text-sm font-semibold">
                Educational Video
              </p>

              <a
                href={`https://www.youtube.com/watch?v=${videoId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm font-semibold text-primary"
              >
                Open in YouTube
              </a>
            </div>
          </section>
        )}

        {lesson.content && (
          <section className="mb-8 rounded-2xl border border-white/10 bg-[#11141d] p-6 sm:p-8">
            <h2 className="mb-5 text-xl font-bold">
              Lesson Content
            </h2>

            <div className="whitespace-pre-wrap break-words text-sm leading-8 text-gray-200 sm:text-base">
              {lesson.content}
            </div>
          </section>
        )}

        {discordUrl && (
          <section className="mb-8 rounded-2xl border border-white/10 bg-[#11141d] p-6">
            <h2 className="text-xl font-bold">
              Additional Resources
            </h2>

            <p className="mt-3 text-sm text-gray-400">
              Explore the associated resource in our Discord community.
            </p>

            <a
              href={discordUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-5 inline-flex rounded-xl bg-[#5865F2] px-5 py-3 text-sm font-bold text-white"
            >
              Open Discord Resource
            </a>
          </section>
        )}

        {lesson.metrics.length > 0 && (
          <section className="mb-8 rounded-2xl border border-primary/20 bg-primary/5 p-6">
            <h2 className="text-lg font-bold">
              Connected Creator Analytics
            </h2>

            <p className="mt-2 text-sm text-gray-400">
              This lesson is associated with the following
              areas of your creator performance.
            </p>

            <div className="mt-4 flex flex-wrap gap-2">
              {lesson.metrics.map(metric => (
                <span
                  key={metric}
                  className="rounded-lg border border-primary/20 bg-primary/10 px-3 py-2 text-xs font-semibold text-primary"
                >
                  {metricEducation[metric]?.title ?? metric}
                </span>
              ))}
            </div>

            <Link
              href="/creator/dashboard"
              prefetch={false}
              className="mt-5 inline-block text-sm font-semibold text-primary"
            >
              View My Analytics
            </Link>
          </section>
        )}

        <Link
          href="/creator/education"
          prefetch={false}
          className="inline-flex rounded-xl border border-white/10 bg-white/5 px-5 py-3 text-sm font-semibold transition hover:bg-white/10"
        >
          Explore More Lessons
        </Link>
      </div>
    </main>
  );
}
