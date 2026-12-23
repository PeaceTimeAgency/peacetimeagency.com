
import { redirect } from "next/navigation";
import {
  getCreatorSession,
  logoutCreator,
} from "@/lib/creator-auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export default async function CreatorDashboard() {
  const session = await getCreatorSession();

  if (!session) {
    redirect("/creator/login");
  }

  async function handleLogout() {
    "use server";

    await logoutCreator();
    redirect("/creator/login");
  }

  const stats = [
    { label: "Monthly Diamonds", value: "—" },
    { label: "Qualifying Live Hours", value: "—" },
    { label: "Qualifying Live Days", value: "—" },
    { label: "Creator Tier", value: "—" },
  ];

  return (
    <main className="min-h-screen bg-[#0b0c10] text-white px-6 pt-36 pb-24">
      <div className="max-w-7xl mx-auto space-y-8">

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-[#ff365e] font-bold">
              Private Creator Portal
            </p>

            <h1 className="text-3xl md:text-4xl font-black mt-3">
              Creator Dashboard
            </h1>

            <p className="text-gray-400 mt-2">
              Welcome to your personal Peace Time Agency dashboard.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 rounded-full border border-green-500/20 bg-green-500/10 px-4 py-2">
              <span className="h-2 w-2 rounded-full bg-green-400" />
              <span className="text-xs font-bold text-green-400">
                Authenticated
              </span>
            </div>

            <form action={handleLogout}>
              <button
                type="submit"
                className="rounded-xl border border-[#ff365e]/30 bg-[#ff365e]/10 px-4 py-2 text-xs font-bold text-[#ff365e] transition hover:bg-[#ff365e] hover:text-white"
              >
                Sign Out
              </button>
            </form>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {stats.map((stat) => (
            <div
              key={stat.label}
              className="rounded-2xl border border-white/10 bg-[#141720] p-6"
            >
              <p className="text-xs uppercase tracking-wider text-gray-400 font-bold">
                {stat.label}
              </p>

              <p className="text-4xl font-black mt-4">
                {stat.value}
              </p>

              <p className="text-xs text-gray-500 mt-3">
                Data connection pending
              </p>
            </div>
          ))}
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#141720] p-8">
          <h2 className="text-xl font-bold">
            Performance Overview
          </h2>

          <p className="text-sm text-gray-400 mt-2">
            Your personal streaming analytics will appear here.
          </p>

          <div className="mt-6 min-h-[240px] flex items-center justify-center rounded-xl border border-dashed border-white/10">
            <p className="text-sm text-gray-500">
              Analytics integration coming soon
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-[#ff365e]/20 bg-[#141720] p-8">
          <h2 className="text-xl font-bold">
            Monthly Bonus Progress
          </h2>

          <p className="text-sm text-gray-400 mt-2">
            Track your progress toward monthly agency bonus eligibility.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-6">
            <div>
              <p className="text-sm font-semibold">
                Qualifying Live Days
              </p>
              <div className="h-2 rounded-full bg-white/10 mt-3" />
              <p className="text-xs text-gray-500 mt-2">
                Monthly requirement: 8 days
              </p>
            </div>

            <div>
              <p className="text-sm font-semibold">
                Qualifying Live Hours
              </p>
              <div className="h-2 rounded-full bg-white/10 mt-3" />
              <p className="text-xs text-gray-500 mt-2">
                Monthly requirement: 20 hours
              </p>
            </div>
          </div>
        </div>

        <footer className="text-center text-xs uppercase tracking-widest text-gray-600 py-6">
          Peace Time Agency | Private Creator Portal
        </footer>

      </div>
    </main>
  );
}
