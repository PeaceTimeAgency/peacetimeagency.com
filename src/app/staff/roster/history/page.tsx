import type { Metadata } from "next";
import Link from "next/link";
import { redirect, notFound } from "next/navigation";
import { getStaffSession } from "@/lib/staff/auth";
import { getAgencyRoster } from "@/lib/roster/db";
import { canManageAssignments } from "@/lib/assignments/permissions";
import { getAssignmentHistory } from "@/lib/assignments/history";
import { getAssignmentStaffDirectory } from "@/lib/assignments/staff-directory";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Assignment History | Peace Time Agency",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function AssignmentHistoryPage({
  searchParams,
}: {
  searchParams: Promise<{
    page?: string | string[];
  }>;
}) {
  const staff = await getStaffSession();

  if (!staff) redirect("/staff/login");
  if (!canManageAssignments(staff)) notFound();

  const params = await searchParams;

  const rawPage = params.page;

  const parsedPage =
    typeof rawPage === "string" &&
    /^[1-9][0-9]{0,14}$/.test(rawPage)
      ? Number(rawPage)
      : 1;

  const requestedPage =
    Number.isSafeInteger(parsedPage) && parsedPage >= 1
      ? parsedPage
      : 1;

  async function loadHistory() {
    const [history, roster, directory] = await Promise.all([
      getAssignmentHistory(requestedPage),
      getAgencyRoster(),
      getAssignmentStaffDirectory(),
    ]);

    return { history, roster, directory };
  }

  let data: Awaited<ReturnType<typeof loadHistory>> | null = null;

  try {
    data = await loadHistory();
  } catch {
    data = null;
  }

  const currentStaff = await getStaffSession();

  if (
    !currentStaff ||
    currentStaff.id !== staff.id ||
    currentStaff.sessionVersion !== staff.sessionVersion ||
    !canManageAssignments(currentStaff)
  ) {
    notFound();
  }

  const creatorNames = new Map(
    (data?.roster?.creators ?? []).map((creator) => [
      creator.tiktokCreatorId,
      creator.username,
    ])
  );

  function staffName(id: string | null) {
    if (id === null) return "Backstage default";

    return data?.directory.get(id)?.displayName ??
      `Staff ID: ${id}`;
  }

  const dateFormatter = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago",
    dateStyle: "medium",
    timeStyle: "short",
  });

  return (
    <main className="min-h-screen bg-[#08090e] px-4 pb-20 pt-36 text-white sm:px-6">
      <div className="mx-auto max-w-7xl space-y-6">

        <Link
          href="/staff/roster"
          prefetch={false}
          className="text-sm font-semibold text-primary hover:underline"
        >
          Back to Roster Management
        </Link>

        <header>
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">
            Peace Time Agency | Administration
          </p>

          <h1 className="mt-2 text-3xl font-bold">
            Assignment History
          </h1>

          <p className="mt-3 text-sm text-gray-400">
            Audit trail of manual creator assignments,
            transfers and resets.
          </p>
        </header>

        {!data ? (
          <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-5 text-sm text-red-300">
            Assignment history is temporarily unavailable.
            Please try again later.
          </div>
        ) : (
          <>
            <section className="rounded-2xl border border-white/10 bg-[#11141d] p-5">
              <p className="text-sm text-gray-400">
                Recorded Assignment Changes
              </p>

              <p className="mt-2 text-3xl font-bold text-primary">
                {data.history.totalRecords.toLocaleString("en-US")}
              </p>

              <p className="mt-2 text-xs text-gray-500">
                {data.history.totalRecords === 0
                  ? "No recorded changes."
                  : `Showing ${((data.history.page - 1) * 100 + 1).toLocaleString("en-US")} to ${((data.history.page - 1) * 100 + data.history.records.length).toLocaleString("en-US")} of ${data.history.totalRecords.toLocaleString("en-US")} changes.`}
              </p>
            </section>

            {!data.history.indexReady && (
              <div
                role="status"
                className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-300"
              >
                The chronological history index requires maintenance.
                Existing records remain available through legacy retrieval.
              </div>
            )}

            <nav
              aria-label="Assignment history pagination"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#11141d] p-4"
            >
              {data.history.page > 1 ? (
                <Link
                  href={`/staff/roster/history?page=${data.history.page - 1}`}
                  prefetch={false}
                  className="rounded-lg border border-white/10 px-4 py-2 text-sm text-gray-300 hover:bg-white/5"
                >
                  &larr; Previous
                </Link>
              ) : (
                <span
                  aria-disabled="true"
                  className="rounded-lg border border-white/5 px-4 py-2 text-sm text-gray-600"
                >
                  &larr; Previous
                </span>
              )}

              <span className="text-sm font-medium text-gray-300">
                Page {data.history.page.toLocaleString("en-US")}
                {" of "}
                {data.history.totalPages.toLocaleString("en-US")}
              </span>

              {data.history.page < data.history.totalPages ? (
                <Link
                  href={`/staff/roster/history?page=${data.history.page + 1}`}
                  prefetch={false}
                  className="rounded-lg border border-white/10 px-4 py-2 text-sm text-gray-300 hover:bg-white/5"
                >
                  Next &rarr;
                </Link>
              ) : (
                <span
                  aria-disabled="true"
                  className="rounded-lg border border-white/5 px-4 py-2 text-sm text-gray-600"
                >
                  Next &rarr;
                </span>
              )}
            </nav>

            <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#11141d]">
              {data.history.records.length === 0 ? (
                <p className="p-10 text-center text-sm text-gray-400">
                  No assignment changes have been recorded yet.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[1050px] text-left text-sm">
                    <thead className="bg-white/5 text-xs text-gray-400">
                      <tr>
                        <th className="p-4">Date (CT)</th>
                        <th className="p-4">Creator</th>
                        <th className="p-4">Action</th>
                        <th className="p-4">Previous Assignment</th>
                        <th className="p-4">New Assignment</th>
                        <th className="p-4">Changed By</th>
                        <th className="p-4">Reason</th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-white/5">
                      {data.history.records.map((record) => (
                        <tr key={record.id} className="hover:bg-white/5">
                          <td className="p-4 text-gray-400">
                            {dateFormatter.format(new Date(record.changedAt))}
                          </td>

                          <td className="p-4 font-medium">
                            {creatorNames.has(record.tiktokCreatorId)
                              ? "@" + creatorNames.get(record.tiktokCreatorId)
                              : "Creator ID: " + record.tiktokCreatorId}
                          </td>

                          <td className="p-4">
                            <span className="rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs capitalize text-primary">
                              {record.action}
                            </span>
                          </td>

                          <td className="p-4 text-gray-400">
                            {staffName(record.previousStaffId)}
                          </td>

                          <td className="p-4 font-medium">
                            {staffName(record.newStaffId)}
                          </td>

                          <td className="p-4">
                            {staffName(record.changedBy)}
                          </td>

                          <td className="max-w-xs whitespace-pre-wrap break-words p-4 text-gray-400">
                            {record.reason}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <p className="text-xs leading-relaxed text-gray-500">
              Historical assignments are preserved using permanent IDs.
              Display names reflect the current staff directory and roster.
              Backstage default means no manual assignment was stored.
              It does not identify the historical Backstage manager.
            </p>
          </>
        )}
      </div>
    </main>
  );
}
