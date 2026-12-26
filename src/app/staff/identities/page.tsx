
import type { Metadata } from "next";
import Link from "next/link";
import { redirect, notFound } from "next/navigation";

import { getStaffSession } from "@/lib/staff/auth";
import BulkIdentityApproval from "./BulkIdentityApproval";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Creator Identity Management | Peace Time Agency",
  robots: {
    index: false,
    follow: false,
  },
  referrer: "no-referrer",
};

export default async function StaffIdentitiesPage() {
  const staff = await getStaffSession();

  if (!staff || staff.accessStatus !== "active") {
    redirect("/staff/login");
  }

  if (staff.role !== "owner") {
    notFound();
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
            Creator Identity Management
          </h1>

          <p className="max-w-3xl text-sm leading-relaxed text-foreground-muted">
            Review and approve private creator identities
            using the imported agency roster. Identity
            approval enables detailed analytics and future
            account activation without publishing creator
            information on the public website.
          </p>
        </header>

        <BulkIdentityApproval />
      </div>
    </main>
  );
}
