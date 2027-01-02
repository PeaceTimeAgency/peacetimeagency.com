import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getStaffSession } from "@/lib/staff/auth";
import { canManageEducation } from "@/lib/education/permissions";
import LessonEditor from "@/components/education/LessonEditor";
import { getManagedLesson } from "@/lib/education/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Edit Lesson | Peace Time Agency",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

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



        <LessonEditor
          key={`${lesson.id}:${lesson.revision}`}
          authorName={lesson.authorName}
          lesson={{
            id: lesson.id,
            revision: lesson.revision,
            status: lesson.status,
            title: lesson.title,
            description: lesson.description,
            category: lesson.category,
            content: lesson.content,
            youtubeVideoId: lesson.youtubeVideoId,
            discordUrl: lesson.discordUrl,
            metrics: lesson.metrics,
            featured: lesson.featured,
          }}
        />
      </div>
    </main>
  );
}
