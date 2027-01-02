import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getStaffSession } from "@/lib/staff/auth";
import { canManageEducation } from "@/lib/education/permissions";
import LessonEditor from "@/components/education/LessonEditor";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Create Lesson | Peace Time Agency",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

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

        <LessonEditor authorName={staff.displayName} />
      </div>
    </main>
  );
}
