
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  validateStaffInvitation,
  activateStaffAccount,
} from "@/lib/staff/invitations";
import { validStaffPassword } from "@/lib/staff/password";
import { getStaffDatabase } from "@/lib/staff/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Staff Activation | Peace Time Agency",
  robots: {
    index: false,
    follow: false,
  },
  referrer: "no-referrer",
};

type SearchParams = {
  username?: string;
  token?: string;
  completed?: string;
  error?: string;
};

export default async function StaffActivationPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;

  const username =
    typeof params.username === "string"
      ? params.username
      : "";

  const token =
    typeof params.token === "string"
      ? params.token
      : "";

  const completed = params.completed === "1";

  let valid = false;
  let unavailable = false;

  if (!completed) {
    try {
      valid = await validateStaffInvitation(
        username,
        token
      );
    } catch {
      unavailable = true;
    }
  }

  async function activate(formData: FormData) {
    "use server";

    const password = formData.get("password");
    const confirmation =
      formData.get("confirmation");

    const query = new URLSearchParams({
      username,
      token,
    });

    const retry = (error: string) => {
      query.set("error", error);

      return `/staff/activate?${query.toString()}`;
    };

    if (
      !validStaffPassword(password) ||
      password !== confirmation
    ) {
      redirect(retry("password"));
    }

    let success = false;
    let error = "activation";

    try {
      if (
        await validateStaffInvitation(
          username,
          token
        )
      ) {
        const { redis, prefix } =
          getStaffDatabase();

        const allowed = await redis.eval<
          number[],
          number
        >(
          `
          local attempts = redis.call(
            "INCR", KEYS[1]
          )

          if attempts == 1 then
            redis.call(
              "EXPIRE", KEYS[1], ARGV[1]
            )
          end

          if attempts > tonumber(ARGV[2]) then
            return 0
          end

          return 1
          `,
          [`${prefix}:activation-attempts:${username}`],
          [900, 5]
        );

        if (allowed === 1) {
          await activateStaffAccount(
            username,
            token,
            password
          );

          success = true;
        } else {
          error = "rate";
        }
      }
    } catch {
      success = false;
    }

    if (!success) {
      redirect(retry(error));
    }

    redirect("/staff/activate?completed=1");
  }

  return (
    <main className="min-h-screen bg-[#08090e] px-4 pb-20 pt-36 text-white">
      <div className="mx-auto max-w-lg">

        <div className="mb-8 text-center">
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.25em] text-primary">
            Peace Time Agency
          </p>

          <h1 className="text-3xl font-bold">
            Staff Account Activation
          </h1>

          <p className="mt-3 text-sm text-gray-400">
            Private access for authorized agency staff.
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#11141d] p-6 sm:p-8">

          {completed ? (
            <div className="space-y-5 text-center">
              <h2 className="text-xl font-semibold">
                Activation Complete
              </h2>

              <p className="text-sm leading-relaxed text-gray-400">
                If your activation was successful,
                your staff account is ready.
                You can now sign in using your
                username and password.
              </p>

              <Link
                href="/staff/login"
                className="block rounded-xl bg-primary px-5 py-3 font-semibold text-white"
              >
                Continue to Staff Login
              </Link>
            </div>
          ) : unavailable ? (
            <div className="space-y-4 text-center">
              <h2 className="text-xl font-semibold">
                Service Unavailable
              </h2>

              <p className="text-sm text-gray-400">
                Staff activation is temporarily
                unavailable. Please try again later.
              </p>
            </div>
          ) : !valid ? (
            <div className="space-y-4 text-center">
              <h2 className="text-xl font-semibold">
                Invitation Unavailable
              </h2>

              <p className="text-sm leading-relaxed text-gray-400">
                This invitation is invalid, expired,
                or has already been used. Contact
                the agency owner for assistance.
              </p>
            </div>
          ) : (
            <form
              action={activate}
              className="space-y-5"
            >
              <div>
                <h2 className="text-xl font-semibold">
                  Welcome, {username}
                </h2>

                <p className="mt-2 text-sm text-gray-400">
                  Create your private staff password
                  to activate your account.
                </p>
              </div>

              {params.error && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300"
                >
                  {params.error === "password"
                    ? "Passwords must match and contain 16 to 128 characters."
                    : params.error === "rate"
                      ? "Too many attempts. Please try again later."
                      : "Activation failed. Your invitation may have expired."}
                </div>
              )}

              <div>
                <label
                  htmlFor="password"
                  className="mb-2 block text-sm font-medium"
                >
                  Create Password
                </label>

                <input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  minLength={16}
                  maxLength={128}
                  required
                  className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 outline-none focus:border-primary"
                />

                <p className="mt-2 text-xs text-gray-400">
                  Use at least 16 characters.
                  A unique passphrase is recommended.
                </p>
              </div>

              <div>
                <label
                  htmlFor="confirmation"
                  className="mb-2 block text-sm font-medium"
                >
                  Confirm Password
                </label>

                <input
                  id="confirmation"
                  name="confirmation"
                  type="password"
                  autoComplete="new-password"
                  minLength={16}
                  maxLength={128}
                  required
                  className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 outline-none focus:border-primary"
                />
              </div>

              <button
                type="submit"
                className="w-full rounded-xl bg-primary px-5 py-3 font-semibold text-white transition-opacity hover:opacity-90"
              >
                Activate Staff Account
              </button>

              <p className="text-center text-xs leading-relaxed text-gray-500">
                Staff invitations expire after
                30 minutes and can only be used once.
                Never share your invitation or password.
              </p>
            </form>
          )}

        </div>

        <p className="mt-6 text-center text-xs text-gray-500">
          Peace Time Agency | Authorized Personnel Only
        </p>

      </div>
    </main>
  );
}
