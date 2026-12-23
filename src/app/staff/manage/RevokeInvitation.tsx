
"use client";

import { useState, useRef } from "react";
import type { FormEvent } from "react";
import { revokeStaffInvitationAction } from "./actions";

export default function RevokeInvitation() {
  const [username, setUsername] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const busyRef = useRef(false);

  async function revoke(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (busyRef.current || !username.trim()) {
      return;
    }

    if (
      !window.confirm(
        `Revoke the pending invitation for ${username}?`
      )
    ) {
      return;
    }

    busyRef.current = true;
    setBusy(true);
    setError("");
    setMessage("");

    try {
      const result =
        await revokeStaffInvitationAction(
          username
        );

      if (!result.success) {
        setError(result.error);
        return;
      }

      setMessage(
        result.revoked
          ? "Staff invitation successfully revoked."
          : "No pending invitation was found."
      );

      setUsername("");
    } catch {
      setError("Unable to revoke invitation.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  return (
    <section className="mb-8 rounded-2xl border border-white/10 bg-[#11141d] p-5 sm:p-6">
      <h2 className="text-xl font-semibold">
        Revoke Staff Invitation
      </h2>

      <p className="mt-2 text-sm text-gray-400">
        Cancel an outstanding invitation using
        the staff username. Activated accounts
        are not affected.
      </p>

      <form
        onSubmit={revoke}
        className="mt-5 space-y-4"
      >
        <div>
          <label
            htmlFor="revoke-username"
            className="mb-2 block text-sm font-medium"
          >
            Staff Username
          </label>

          <input
            id="revoke-username"
            value={username}
            onChange={(event) =>
              setUsername(event.target.value)
            }
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={32}
            required
            disabled={busy}
            placeholder="Enter staff username"
            className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3"
          />
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300"
          >
            {error}
          </div>
        )}

        {message && (
          <div
            role="status"
            className="rounded-xl border border-white/10 bg-white/5 p-3 text-sm text-gray-300"
          >
            {message}
          </div>
        )}

        <button
          type="submit"
          disabled={busy || !username.trim()}
          className="rounded-xl border border-red-500/30 bg-red-500/10 px-5 py-3 text-sm font-semibold text-red-400 disabled:opacity-50"
        >
          {busy
            ? "Revoking invitation..."
            : "Revoke Invitation"}
        </button>
      </form>
    </section>
  );
}
