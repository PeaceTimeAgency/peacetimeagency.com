
"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { staffLoginAction } from "./actions";

export default function StaffLoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleLogin(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (loading) return;

    setLoading(true);
    setError("");

    try {
      const result = await staffLoginAction(
        username,
        password
      );

      if (result.success) {
        setPassword("");
        window.location.replace("/staff/dashboard");
        return;
      }

      setError(
        result.error || "Unable to sign in."
      );

      setPassword("");
    } catch {
      setError(
        "Unable to connect. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#08090e] px-4 pb-20 pt-36 text-white">
      <div className="mx-auto max-w-md">

        <div className="mb-8 text-center">
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.25em] text-primary">
            Peace Time Agency
          </p>

          <h1 className="text-3xl font-bold">
            Staff Portal
          </h1>

          <p className="mt-3 text-sm text-gray-400">
            Agency management and operations.
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#11141d] p-6 sm:p-8">

          <form
            onSubmit={handleLogin}
            className="space-y-5"
          >
            <div>
              <h2 className="text-xl font-semibold">
                Staff Sign In
              </h2>

              <p className="mt-2 text-sm text-gray-400">
                Sign in with your authorized staff
                account.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300"
              >
                {error}
              </div>
            )}

            <div>
              <label
                htmlFor="username"
                className="mb-2 block text-sm font-medium"
              >
                Staff Username
              </label>

              <input
                id="username"
                name="username"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={32}
                value={username}
                onChange={(event) =>
                  setUsername(event.target.value)
                }
                required
                disabled={loading}
                className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 outline-none focus:border-primary"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="mb-2 block text-sm font-medium"
              >
                Password
              </label>

              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                maxLength={128}
                value={password}
                onChange={(event) =>
                  setPassword(event.target.value)
                }
                required
                disabled={loading}
                className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 outline-none focus:border-primary"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-primary px-5 py-3 font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {loading
                ? "Signing in..."
                : "Sign In"}
            </button>

            <p className="text-center text-xs leading-relaxed text-gray-500">
              Need account assistance?
              Contact the agency owner.
            </p>
          </form>

        </div>

        <div className="mt-6 text-center">
          <Link
            href="/creator/login"
            className="text-sm text-gray-400 transition-colors hover:text-white"
          >
            Looking for the Creator Portal?
          </Link>
        </div>

        <p className="mt-8 text-center text-xs text-gray-500">
          Peace Time Agency | Authorized Personnel Only
        </p>

      </div>
    </main>
  );
}
