import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCreatorInvitation } from "@/lib/creator-invitations";
import { activateCreatorAccount } from "@/lib/creator-auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Activate Your Account | Peace Time Agency",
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
    activated?: string;
    error?: string;
  }>;
}

export default async function ActivateCreatorPage({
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

  let invitation = null;
  let unavailable = false;

  if (
    creatorId &&
    creatorId.length <= 200 &&
    /^[a-f0-9]{64}$/.test(token)
  ) {
    try {
      invitation = await getCreatorInvitation(
        creatorId,
        token
      );
    } catch {
      unavailable = true;
    }
  }

  async function activate(formData: FormData) {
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
        `/creator/activate?${retryUrl.toString()}`
      );
    }

    let success = false;

    try {
      await activateCreatorAccount(
        creatorId,
        token,
        password
      );

      success = true;
    } catch {
      success = false;
    }

    if (!success) {
      retryUrl.set("error", "activation");

      redirect(
        `/creator/activate?${retryUrl.toString()}`
      );
    }

    redirect("/creator/activate?activated=1");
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

        {params.activated === "1" ? (
          <div className="text-center space-y-4">
            <div className="text-green-400 text-4xl">
              &#10003;
            </div>

            <h1 className="text-2xl font-black">
              Activation Complete
            </h1>

            <p className="text-sm text-white/60 leading-relaxed">
              If you have just completed activation,
              your creator account is ready.
              Creator login will be available when
              the portal launches.
            </p>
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
        ) : !invitation ? (
          <div className="text-center space-y-4">
            <h1 className="text-xl font-black">
              Invitation Unavailable
            </h1>

            <p className="text-sm text-white/60 leading-relaxed">
              This invitation is invalid, expired,
              revoked, or has already been used.
              Please contact your creator manager
              for assistance.
            </p>
          </div>
        ) : (
          <>
            <h1 className="text-2xl font-black text-center">
              Activate Your Account
            </h1>

            <p className="text-sm text-white/50 text-center mt-3 mb-8">
              Create your password to access your
              personal Peace Time creator portal.
            </p>

            {params.error === "password" && (
              <div className="mb-5 rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-400">
                Passwords must match and contain
                12 to 128 characters.
              </div>
            )}

            {params.error === "activation" && (
              <div className="mb-5 rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-400">
                Unable to activate your account.
                Please try again or contact your manager.
              </div>
            )}

            <form action={activate} className="space-y-5">
              <div className="space-y-2">
                <label
                  htmlFor="password"
                  className="text-xs font-bold text-white/70"
                >
                  Create Password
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
                  placeholder="Enter your password"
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
                  placeholder="Confirm your password"
                />
              </div>

              <p className="text-xs text-white/40">
                Use at least 12 characters and choose
                a password you do not use elsewhere.
              </p>

              <button
                type="submit"
                className="w-full rounded-xl bg-primary px-4 py-3 text-sm font-black text-white transition-opacity hover:opacity-90"
              >
                Activate My Account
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
