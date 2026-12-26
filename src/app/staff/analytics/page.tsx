
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { getStaffSession } from "@/lib/staff/auth";
import { getStaffAnalyticsDirectory } from "@/lib/staff/analytics";
import CreatorDirectory from "./CreatorDirectory";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Creator Analytics | Peace Time Agency",
  robots: {
    index: false,
    follow: false,
  },
  referrer: "no-referrer",
};

export default async function StaffAnalyticsPage() {
  const staff = await getStaffSession();

  if (!staff || staff.accessStatus !== "active") {
    redirect("/staff/login");
  }

  if (staff.role === "recruiter") {
    redirect("/staff/dashboard");
  }

  const directory = await getStaffAnalyticsDirectory()
    .catch(() => null);

  return (
    <main className="min-h-screen px-4 pb-16 pt-36 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-8">

        <Link
          href="/staff/dashboard"
          prefetch={false}
          className="text-sm font-medium text-primary hover:underline"
        >
          &larr; Back to Staff Dashboard
        </Link>

        <header>
          <p className="mb-2 text-xs font-bold uppercase tracking-widest text-primary">
            Peace Time Agency | Staff Portal
          </p>

          <h1 className="text-3xl font-black sm:text-4xl">
            Creator Analytics
          </h1>

          <p className="mt-2 text-foreground-muted">
            Monitor creator performance across your
            authorized management groups.
          </p>

          {directory && (
            <p className="mt-3 text-xs text-foreground-muted">
              Roster last imported:{" "}
              {new Date(directory.importedAt).toLocaleString(
                "en-US",
                {
                  timeZone: "America/Chicago",
                  dateStyle: "medium",
                  timeStyle: "short",
                }
              )}{" "}
              CT
            </p>
          )}
        </header>

        {!directory ? (
          <section className="rounded-2xl border border-border bg-background p-6">
            <h2 className="font-bold">
              Analytics directory unavailable
            </h2>

            <p className="mt-2 text-sm text-foreground-muted">
              The agency roster could not be loaded.
              Please try again later.
            </p>
          </section>
        ) : (
          <CreatorDirectory creators={directory.creators} />
        )}

      </div>
    </main>
  );
}
