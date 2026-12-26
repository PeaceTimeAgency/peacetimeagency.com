
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getStaffSession } from "@/lib/staff/auth";
import { getStaffDirectory } from "@/lib/staff/directory";

import InviteStaff from "./InviteStaff";

import PendingInvitations from "./PendingInvitations";
import StaffAccessControls from "./StaffAccessControls";
import StaffRecoveryControls from "./StaffRecoveryControls";
import StaffRoleControls from "./StaffRoleControls";
import RecruitingIdentityControls from "./RecruitingIdentityControls";
import { getRecruitingIdentities } from "@/lib/recruiting/identity";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Staff Management | Peace Time Agency",
  robots: {
    index: false,
    follow: false,
  },
  referrer: "no-referrer",
};

const ROLE_LABELS = {
  owner: "Agency Owner",
  general_manager: "General Manager",
  manager: "Manager",
  education_manager: "Education & Monetization Manager",
  recruiter: "Recruiter",
};

const STATUS_LABELS = {
  active: "Active",
  suspended: "Suspended",
  removed: "Access Removed",
};

export default async function StaffManagementPage() {
  const staff = await getStaffSession();

  if (!staff) {
    redirect("/staff/login");
  }

  if (
    staff.role !== "owner" ||
    staff.accessStatus !== "active"
  ) {
    redirect("/staff/dashboard");
  }

  let directory: Awaited<
    ReturnType<typeof getStaffDirectory>
  > = [];

  let unavailable = false;

  let recruitingIdentities: Record<string, string> = {};
  let recruitingUnavailable = false;

  try {
    recruitingIdentities = await getRecruitingIdentities();
  } catch {
    recruitingUnavailable = true;
  }


  try {
    directory = await getStaffDirectory();
  } catch {
    unavailable = true;
  }

  const activeCount = directory.filter(
    (account) => account.accessStatus === "active"
  ).length;

  return (
    <main className="min-h-screen bg-[#08090e] px-4 pb-20 pt-36 text-white sm:px-6">
      <div className="mx-auto max-w-6xl">

        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-primary">
              Peace Time Agency | Owner Administration
            </p>

            <h1 className="text-3xl font-bold">
              Staff Management
            </h1>

            <p className="mt-3 text-sm text-gray-400">
              Manage authorized agency personnel
              and their assigned responsibilities.
            </p>
          </div>

          <Link
            href="/staff/dashboard"
            className="rounded-xl border border-white/10 bg-white/5 px-5 py-3 text-sm font-medium hover:bg-white/10"
          >
            Back to Dashboard
          </Link>
        </header>

        {unavailable && (
          <div
            role="alert"
            className="mb-6 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300"
          >
            The staff directory is temporarily
            unavailable. Please try again later.
          </div>
        )}

        <section className="mb-8 grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-white/10 bg-[#11141d] p-5">
            <p className="text-sm text-gray-400">
              Registered Staff
            </p>

            <p className="mt-3 text-3xl font-bold">
              {unavailable ? "—" : directory.length}
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#11141d] p-5">
            <p className="text-sm text-gray-400">
              Active Accounts
            </p>

            <p className="mt-3 text-3xl font-bold text-green-400">
              {unavailable ? "—" : activeCount}
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#11141d] p-5">
            <p className="text-sm text-gray-400">
              Restricted Accounts
            </p>

            <p className="mt-3 text-3xl font-bold text-amber-400">
              {unavailable
                ? "—"
                : directory.length - activeCount}
            </p>
          </div>
        </section>

       <InviteStaff />
       <PendingInvitations />
  

        <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#11141d]">

          <div className="border-b border-white/10 p-5">
            <h2 className="text-xl font-semibold">
              Staff Directory
            </h2>

            <p className="mt-2 text-sm text-gray-400">
              Registered staff accounts and
              their current access permissions.
            </p>
          </div>

          <div className="divide-y divide-white/10">
            {directory.map((account) => (
              <div
                key={account.id}
                className="flex flex-wrap items-center justify-between gap-5 p-5"
              >
                <div className="flex items-center gap-4">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-primary/20 bg-primary/10 text-xl font-bold text-primary">
                    {account.displayName
                      .charAt(0)
                      .toUpperCase()}
                  </div>

                  <div>
                    <h3 className="font-semibold">
                      {account.displayName}
                    </h3>

                    <p className="mt-1 text-xs text-gray-400">
                      @{account.username}
                    </p>

                    <p className="mt-2 text-sm text-primary">
                      {ROLE_LABELS[account.role]}
                    </p>
                  </div>
                </div>

                <div className="min-w-[180px]">
                  <p className="text-xs text-gray-500">
                    Management Scope
                  </p>

                  <p className="mt-2 text-sm">
                    {account.role === "manager"
                      ? account.managementGroups.join(", ") ||
                        "No assigned groups"
                      : account.role === "recruiter"
                        ? "Personal recruiting"
                        : account.role === "education_manager"
                          ? "Agency-wide coaching"
                          : "Agency-wide"}
                  </p>
                </div>

                <div>
                  <span
                    className={
                      account.accessStatus === "active"
                        ? "rounded-full bg-green-500/10 px-3 py-1 text-xs text-green-400"
                        : "rounded-full bg-amber-500/10 px-3 py-1 text-xs text-amber-400"
                    }
                  >
                      {STATUS_LABELS[account.accessStatus]}
  </span>


<StaffAccessControls
  key={`${account.id}:${account.accessStatus}:${account.updatedAt}`}
  id={account.id}
  displayName={account.displayName}
  role={account.role}
  accessStatus={account.accessStatus}
/>

{recruitingUnavailable ? (
  <p className="mt-2 text-xs text-amber-400">
    Recruiting identities temporarily unavailable.
  </p>
) : (
  <RecruitingIdentityControls
    key={`recruiting:${account.id}:${recruitingIdentities[account.id] ?? ""}`}
    staffId={account.id}
    email={recruitingIdentities[account.id] ?? ""}
    accessStatus={account.accessStatus}
  />
)}

<StaffRoleControls
  key={`role:${account.id}:${account.updatedAt}`}
  id={account.id}
  displayName={account.displayName}
  role={account.role}
  accessStatus={account.accessStatus}
  managementGroups={account.managementGroups}
  updatedAt={account.updatedAt}
/>

<StaffRecoveryControls
  key={`recovery:${account.id}:${account.accessStatus}:${account.updatedAt}`}
  id={account.id}
  displayName={account.displayName}
  role={account.role}
  accessStatus={account.accessStatus}
/>

</div>
              </div>
            ))}
          </div>

          {!unavailable && directory.length === 0 && (
            <p className="p-8 text-center text-sm text-gray-400">
              No registered staff accounts found.
            </p>
          )}

        </section>

        <p className="mt-6 text-center text-xs text-gray-500">
          Owner-authorized access only.
          Staff account credentials are never
          displayed in this directory.
        </p>

      </div>
    </main>
  );
}
