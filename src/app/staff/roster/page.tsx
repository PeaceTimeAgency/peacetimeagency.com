import type { Metadata } from "next";
import Link from "next/link";
import { redirect, notFound } from "next/navigation";
import { getStaffSession } from "@/lib/staff/auth";
import { canManageAssignments } from "@/lib/assignments/permissions";
import { getRosterManagementData } from "@/lib/assignments/management";
import RosterManagement from "./RosterManagement";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Roster Management | Peace Time Agency",
  robots: {
    index: false,
    follow: false,
  },
  referrer: "no-referrer",
};

export default async function StaffRosterPage() {
  const staff = await getStaffSession();

  if (!staff || staff.accessStatus !== "active") {
    redirect("/staff/login");
  }

  if (!canManageAssignments(staff)) {
    notFound();
  }

  let data;

  try {
    data = await getRosterManagementData();
  } catch {
    return (
      <main className="min-h-screen px-6 pb-16 pt-36">
        <div className="mx-auto max-w-7xl space-y-6">
          <Link
            href="/staff/dashboard"
            prefetch={false}
            className="text-sm text-primary hover:underline"
          >
            &larr; Back to Staff Dashboard
          </Link>

          <p role="alert">
            Roster management is temporarily unavailable.
            Please refresh and try again.
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen px-4 pb-20 pt-36 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-8">

        <Link
          href="/staff/dashboard"
          prefetch={false}
          className="text-sm font-semibold text-primary hover:underline"
        >
          &larr; Back to Staff Dashboard
        </Link>

        <header className="space-y-3">
          <p className="text-xs font-bold uppercase tracking-widest text-primary">
            Peace Time Agency | Administration
          </p>

          <h1 className="text-3xl font-black sm:text-4xl">
            Roster Management
          </h1>

          <p className="max-w-3xl text-sm text-foreground-muted">
            Manage internal creator assignments, balance manager
            workloads and maintain agency coverage without
            changing the original TikTok Backstage roster.
          </p>
        </header>

        {data ? (
          <>
            <div className="mb-6">
              <Link
                href="/staff/roster/history"
                prefetch={false}
                className="inline-flex rounded-xl border border-primary/30 bg-primary/10 px-5 py-3 text-sm font-semibold text-primary transition-colors hover:bg-primary/20"
              >
                View Assignment History
              </Link>
            </div>

            <RosterManagement
            key={`${data.rosterImportId}:${data.revision}`}
            data={data}
          />
          </>
        ) : (
          <section className="rounded-2xl border border-border bg-background p-6">
            <h2 className="text-xl font-bold">
              No agency roster available
            </h2>

            <p className="mt-2 text-sm text-foreground-muted">
              Import an agency roster before managing creator
              assignments.
            </p>
          </section>
        )}

      </div>
    </main>
  );
}
