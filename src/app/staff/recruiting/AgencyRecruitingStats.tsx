import type { getAgencyRecruitingStats } from "@/lib/recruiting/read";

type Rows = Awaited<
  ReturnType<typeof getAgencyRecruitingStats>
>;

export default function AgencyRecruitingStats({
  rows,
}: {
  rows: Rows;
}) {
  const total = rows.reduce(
    (sum, row) => sum + row.newCreators.value,
    0
  );

  return (
    <section className="rounded-2xl border border-white/10 bg-[#11141d] p-6">
      <h2 className="text-xl font-semibold">
        Agency Recruiting Performance
      </h2>

      <div className="mt-5 grid gap-4 sm:grid-cols-3">
        {[
          ["Reported New Creators", total],
          ["Staff With Imported Data", rows.length],
          ["Staff With New Creators", rows.filter(
            (row) => row.newCreators.value > 0
          ).length],
        ].map(([label, value]) => (
          <div
            key={label}
            className="rounded-xl border border-white/10 bg-black/20 p-5"
          >
            <p className="text-sm text-gray-400">{label}</p>
            <p className="mt-3 text-3xl font-bold text-primary">
              {value}
            </p>
          </div>
        ))}
      </div>

      {rows.length === 0 ? (
        <p className="mt-5 text-sm text-gray-400">
          No recruiting records for this reporting period.
        </p>
      ) : (
        <div className="mt-6 overflow-x-auto">
          <table className="w-full whitespace-nowrap text-left text-sm">
            <thead className="border-b border-white/10 text-gray-400">
              <tr>
                {[
                  "Staff Member",
                  "New Creators",
                  "Go Live Rate",
                  "Decline Rate",
                  "Expiration Rate",
                ].map((label) => (
                  <th key={label} className="p-3 font-medium">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.staffId}
                  className="border-b border-white/5"
                >
                  <td className="p-3 font-medium">
                    {row.displayName}
                    {row.accessStatus !== "active" && (
                      <span className="ml-2 text-xs text-gray-500">
                        Inactive
                      </span>
                    )}
                  </td>
                  <td className="p-3 font-bold text-primary">
                    {row.newCreators.value}
                  </td>
                  <td className="p-3">{row.goLiveRate.value}%</td>
                  <td className="p-3">{row.declineRate.value}%</td>
                  <td className="p-3">{row.expirationRate.value}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="mt-5 text-xs text-gray-500">
        Totals reflect imported records only. Missing staff
        records are not counted as zero. Rates are reported
        individually as provided by TikTok Backstage.
      </p>
    </section>
  );
}
