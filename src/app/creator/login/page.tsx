"use client";

import { useState } from "react";
import { loginCreatorAction } from "./actions";

export default function CreatorLoginPage() {
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  async function handleLogin(formData: FormData) {
    if (loading) return;

    setLoading(true);
    setError("");
    setSuccess(false);

    try {
      const result = await loginCreatorAction(formData);

      if (!result.success) {
        setError(
          result.error || "Invalid login credentials."
        );
        return;
      }

      setSuccess(true);
    } catch {
      setError("Unable to sign in. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-[#09090b] px-4 py-24 text-white">
      <div className="w-full max-w-md rounded-3xl border border-white/10 bg-[#13151d] p-8 shadow-2xl">

        <div className="mb-10 text-center">
          <h1 className="text-2xl font-black tracking-tight">
            Peace Time
            <span className="text-[#ff365d]">Agency</span>
          </h1>

          <p className="mt-2 text-[10px] uppercase tracking-[0.3em] text-gray-500">
            Private Creator Portal
          </p>
        </div>

        {success ? (
          <div className="text-center" role="status">
            <div className="mb-4 text-4xl text-green-400">
              ✓
            </div>

            <h2 className="mb-3 text-2xl font-bold">
              Login Successful
            </h2>

            <p className="text-sm leading-relaxed text-gray-400">
              You have successfully signed in.
              Your creator dashboard will be available
              when the portal launches.
            </p>
          </div>
        ) : (
          <>
            <h2 className="mb-3 text-center text-2xl font-bold">
              Welcome Back
            </h2>

            <p className="mb-8 text-center text-sm text-gray-400">
              Sign in to your personal Peace Time
              creator portal.
            </p>

            {error && (
              <div
                role="alert"
                className="mb-6 rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-400"
              >
                {error}
              </div>
            )}

            <form action={handleLogin} className="space-y-6">
              <div>
                <label
                  htmlFor="creatorId"
                  className="mb-2 block text-sm font-semibold text-gray-300"
                >
                  Creator ID
                </label>

                <input
                  id="creatorId"
                  name="creatorId"
                  type="text"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                  maxLength={200}
                  disabled={loading}
                  placeholder="Enter your creator ID"
                  className="w-full rounded-xl border border-white/10 bg-[#0d0f14] px-4 py-3 text-sm outline-none focus:border-[#ff365d]"
                />
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="mb-2 block text-sm font-semibold text-gray-300"
                >
                  Password
                </label>

                <input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  minLength={12}
                  maxLength={128}
                  disabled={loading}
                  placeholder="Enter your password"
                  className="w-full rounded-xl border border-white/10 bg-[#0d0f14] px-4 py-3 text-sm outline-none focus:border-[#ff365d]"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-[#ff365d] py-3 text-sm font-bold text-white transition hover:bg-[#e92e52] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading ? "Signing in..." : "Sign In"}
              </button>
            </form>

            <p className="mt-6 text-center text-xs leading-relaxed text-gray-500">
              Need access or forgot your password?
              Contact your creator manager.
            </p>
          </>
        )}

        <div className="mt-8 border-t border-white/10 pt-6 text-center">
          <p className="text-[10px] uppercase tracking-widest text-gray-500">
            Secure Creator Access
          </p>
        </div>

      </div>
    </main>
  );
}
