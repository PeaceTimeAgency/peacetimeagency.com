
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { checkSession } from "../actions";
import StaffSetup from "./StaffSetup";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Staff Setup | Peace Time Agency",
  robots: {
    index: false,
    follow: false,
  },
  referrer: "no-referrer",
};

export default async function StaffSetupPage() {
  if (!(await checkSession())) {
    redirect("/admin");
  }

  return (
    <main className="min-h-screen bg-[#08090e] px-4 pb-20 pt-36 text-white">
      <div className="mx-auto max-w-2xl">
        <StaffSetup />
      </div>
    </main>
  );
}
