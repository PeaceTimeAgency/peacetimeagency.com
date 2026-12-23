
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import {
  validateCreatorPasswordReset,
  resetCreatorPassword,
} from "@/lib/creator-auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Reset Your Password | Peace Time Agency",
  robots: {
    index: false,
    follow: false,
  },
  referrer: "no-referrer",
};

interface PageProps {
  searchParams: Promise<{
    creatorId?: string;
    token?: string;
    completed?: string;
    error?: string;
  }>;
}

export default async function ResetPasswordPage({
  searchParams,
}: PageProps) {
  const params = await searchParams;

  const creatorId =
    typeof params.creatorId === "string"
      ? params.creatorId
      : "";

  const token =
    typeof params.token === "string"
      ? params.token
      : "";

  let valid = false;
  let unavailable = false;

  if (
    creatorId &&
    creatorId.length <= 200 &&
    /^[a-f0-9]{64}$/.test(token)
  ) {
    try {
      valid = await validateCreatorPasswordReset(
        creatorId,
        token
      );
    } catch {
      unavailable = true;
    }
  }

  async function reset(formData: FormData) {
    "use server";

    const password = formData.get("password");
    const confirmation = formData.get("confirmation");

    const retryUrl = new URLSearchParams({
      creatorId,
      token,
    });

    if (
      typeof password !== "string" ||
      typeof confirmation !== "string" ||
      password.length < 12 ||
      password.length > 128 ||
      password !== confirmation
    ) {
      retryUrl.set("error", "password");

      redirect(
        `/creator/reset-password?${retryUrl.toString()}`
      );
    }

    let success = false;

    try {
      await resetCreatorPassword(
        creatorId,
        token,
        password
      );

      success = true;
    } catch {
      success = false;
    }

    if (!success) {
      retryUrl.set("error", "reset");

      redirect(
        `/creator/reset-password?${retryUrl.toString()}`
      );
    }

    redirect("/creator/reset-password?completed=1");
  }

  return (
    <main className="min-h-screen flex items-center justify-center px-6 py-24 bg-[#08090e] text-white">
      <div className="w-full max-w-md rounded-3xl border border-white/10 bg-[#11141d] p-8 shadow-2xl">

        <div className="text-center mb-8">
          <p className="text-2xl font-black tracking-tight">
            Peace Time
            <span className="text-primary">Agency</span>
          </p>

          <p className="mt-3 text-[10px] uppercase tracking-[0.3em] text-white/40 font-bold">
            Private Creator Portal
          </p>
        </div>

        {params.completed === "1" && !creatorId && !token ? (
          <div className="text-center space-y-5">
            <h1 className="text-2xl font-black">
              Password Recovery
            </h1>

            <p className="text-sm text-white/60 leading-relaxed">
              If you have just successfully reset your
              password, you can now sign in using your
              new password.
            </p>

            <Link
              href="/creator/login"
              className="block w-full rounded-xl bg-primary px-4 py-3 text-sm font-black text-white transition-opacity hover:opacity-90"
            >
              Sign In
            </Link>
          </div>
        ) : unavailable ? (
          <div className="text-center space-y-4">
            <h1 className="text-xl font-black">
              Temporarily Unavailable
            </h1>

            <p className="text-sm text-white/60">
              Please try again later or contact
              Peace Time Agency.
            </p>
          </div>
        ) : !valid ? (
          <div className="text-center space-y-5">
            <h1 className="text-xl font-black">
              Recovery Link Unavailable
            </h1>

            <p className="text-sm text-white/60 leading-relaxed">
              This recovery link is invalid, expired,
              replaced, or has already been used.
              Please contact your creator manager
              for assistance.
            </p>

            <Link
              href="/creator/login"
              className="block w-full rounded-xl border border-white/10 px-4 py-3 text-sm font-bold text-white/70 hover:bg-white/5"
            >
              Return to Sign In
            </Link>
          </div>
        ) : (
          <>
            <h1 className="text-2xl font-black text-center">
              Reset Your Password
            </h1>

            <p className="text-sm text-white/50 text-center mt-3 mb-8">
              Choose a new password for your personal
              Peace Time creator account.
            </p>

            {params.error === "password" && (
              <div
                role="alert"
                className="mb-5 rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-400"
              >
                Passwords must match and contain
                12 to 128 characters.
              </div>
            )}

            {params.error === "reset" && (
              <div
                role="alert"
                className="mb-5 rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-400"
              >
                Unable to reset your password.
                Please try again or contact your manager.
              </div>
            )}

            <form action={reset} className="space-y-5">
              <div className="space-y-2">
                <label
                  htmlFor="password"
                  className="text-xs font-bold text-white/70"
                >
                  New Password
                </label>

                <input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  minLength={12}
                  maxLength={128}
                  required
                  className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-sm outline-none focus:border-primary"
                  placeholder="Enter your new password"
                />
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="confirmation"
                  className="text-xs font-bold text-white/70"
                >
                  Confirm Password
                </label>

                <input
                  id="confirmation"
                  name="confirmation"
                  type="password"
                  autoComplete="new-password"
                  minLength={12}
                  maxLength={128}
                  required
                  className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-sm outline-none focus:border-primary"
                  placeholder="Confirm your new password"
                />
              </div>

              <p className="text-xs text-white/40">
                Use at least 12 characters and choose
                a password you do not use elsewhere.
              </p>

              <div className="rounded-xl border border-white/10 bg-white/5 p-3 text-xs text-white/60 leading-relaxed">
                For your security, resetting your
                password will invalidate your existing
                login sessions.
              </div>

              <button
                type="submit"
                className="w-full rounded-xl bg-primary px-4 py-3 text-sm font-black text-white transition-opacity hover:opacity-90"
              >
                Reset Password
              </button>
            </form>
          </>
        )}

        <div className="mt-8 border-t border-white/10 pt-5 text-center">
          <p className="text-[10px] uppercase tracking-widest text-white/30">
            Secure Creator Access
          </p>
        </div>
      </div>
    </main>
  );
}
