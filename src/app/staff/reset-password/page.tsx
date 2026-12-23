import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { validateStaffRecovery, resetStaffPassword } from "@/lib/staff/recovery";
import { validStaffPassword } from "@/lib/staff/password";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const metadata: Metadata = {
  title: "Staff Password Recovery | Peace Time Agency",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

type Query = { staffId?: string | string[]; token?: string | string[]; error?: string | string[] };

export default async function StaffResetPasswordPage({
  searchParams,
}: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  const staffId = typeof query.staffId === "string" ? query.staffId : "";
  const token = typeof query.token === "string" ? query.token : "";
  let valid = false;
  try {
    valid = await validateStaffRecovery(staffId, token);
  } catch {
    valid = false;
  }

  async function submit(formData: FormData) {
    "use server";
    const password = formData.get("password");
    const confirmation = formData.get("confirmation");
    const retry = new URLSearchParams({ staffId, token });
    if (typeof password !== "string" || !validStaffPassword(password) || password !== confirmation) {
      retry.set("error", "password");
      redirect(`/staff/reset-password?${retry.toString()}`);
    }
    let success = false;
    try {
      success = await resetStaffPassword(staffId, token, password);
    } catch {
      success = false;
    }
    if (success) redirect("/staff/login");
    retry.set("error", "reset");
    redirect(`/staff/reset-password?${retry.toString()}`);
  }

  return (
    <main className="min-h-screen bg-[#090b12] px-4 pb-16 pt-36 text-white">
      <section className="mx-auto max-w-md rounded-2xl border border-white/10 bg-[#11141d] p-6 sm:p-8">
        <p className="mb-3 text-sm font-semibold uppercase tracking-widest text-rose-400">Peace Time Agency · Staff</p>
        <h1 className="mb-4 text-2xl font-bold">{valid ? "Reset Staff Password" : "Recovery Link Unavailable"}</h1>
        {valid ? (
          <>
            <p className="mb-6 text-sm text-gray-400">Choose a new password. Your existing staff sessions will be invalidated after the reset.</p>
            {query.error === "password" && <p role="alert" className="mb-4 text-sm text-rose-400">Passwords must match and contain 16 to 128 characters.</p>}
            {query.error === "reset" && <p role="alert" className="mb-4 text-sm text-rose-400">Unable to reset your password. Try again later or request a new link from the agency owner.</p>}
            <form action={submit} className="space-y-5">
              <label className="block text-sm font-medium">New password
                <input name="password" type="password" required minLength={16} maxLength={128} autoComplete="new-password" className="mt-2 block w-full rounded-lg border border-white/15 bg-black/30 p-3 text-white" />
              </label>
              <label className="block text-sm font-medium">Confirm new password
                <input name="confirmation" type="password" required minLength={16} maxLength={128} autoComplete="new-password" className="mt-2 block w-full rounded-lg border border-white/15 bg-black/30 p-3 text-white" />
              </label>
              <button type="submit" className="w-full rounded-lg bg-rose-600 px-4 py-3 font-semibold hover:bg-rose-500">Reset Password</button>
            </form>
          </>
        ) : (
          <p className="mb-6 text-sm text-gray-400">This recovery link is invalid, expired, revoked, or already used. Contact the agency owner if you need a new link.</p>
        )}
        <Link href="/staff/login" className="mt-6 inline-block text-sm text-rose-400 hover:underline">Return to Staff Login</Link>
      </section>
    </main>
  );
}
