
"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import type { PendingStaffInvitation } from "@/lib/staff/invitations";
import {
  getPendingStaffInvitationsAction,
  revokeStaffInvitationAction,
} from "./actions";

export default function PendingInvitations() {
  const [invitations, setInvitations] =
    useState<PendingStaffInvitation[]>([]);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [now, setNow] = useState(Date.now());

  const busyRef = useRef(false);
  const requestRef = useRef(0);

  const refresh = useCallback(async () => {
    const requestId = ++requestRef.current;

    setLoading(true);
    setError("");

    try {
      const result =
        await getPendingStaffInvitationsAction();

      if (requestId !== requestRef.current) {
        return;
      }

      if (!result.success) {
        setError(result.error);
        return;
      }

      setInvitations(result.invitations);
      setNow(Date.now());
    } catch {
      if (requestId === requestRef.current) {
        setError(
          "Unable to retrieve pending invitations."
        );
      }
    } finally {
      if (requestId === requestRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void refresh();

    const handleChanged = () => { void refresh(); };
    window.addEventListener("pta:staff-invitations-changed", handleChanged);

    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("pta:staff-invitations-changed", handleChanged);
      requestRef.current++;
    };
  }, [refresh]);

  async function revoke(username: string) {
    if (busyRef.current) return;

    if (
      !window.confirm(
        `Revoke the invitation for @${username}?`
      )
    ) {
      return;
    }

    busyRef.current = true;
    setBusy(username);
    setError("");
    setMessage("");

    try {
      const result =
        await revokeStaffInvitationAction(username);

      if (!result.success) {
        setError(result.error);
        return;
      }

      setMessage(
        result.revoked
          ? `Invitation for @${username} revoked.`
          : "Invitation is no longer pending."
      );

      window.dispatchEvent(
        new CustomEvent<string>("pta:staff-invitation-revoked", { detail: username })
      );
      await refresh();
    } catch {
      setError("Unable to revoke invitation.");
    } finally {
      busyRef.current = false;
      setBusy("");
    }
  }

  const pending = invitations.filter(
    (invitation) => invitation.expiresAt > now
  );

  return (
    <section className="mb-8 rounded-2xl border border-white/10 bg-[#11141d] p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold">
            Pending Staff Invitations
          </h2>

          <p className="mt-1 text-sm text-gray-400">
            Manage outstanding staff activation links.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void refresh()}
          disabled={loading || Boolean(busy)}
          className="rounded-xl border border-white/10 px-4 py-2 text-sm hover:bg-white/5 disabled:opacity-50"
        >
          {loading ? "Loading..." : "Refresh"}
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300"
        >
          {error}
        </div>
      )}

      {message && (
        <div
          role="status"
          className="mt-4 rounded-xl border border-white/10 bg-white/5 p-3 text-sm text-gray-300"
        >
          {message}
        </div>
      )}

      {!loading && !error && pending.length === 0 && (
        <div className="mt-5 rounded-xl border border-dashed border-white/10 p-6 text-center text-sm text-gray-400">
          No pending staff invitations.
        </div>
      )}

      {!error && pending.length > 0 && (
        <div className="mt-5 space-y-3">
          {pending.map((invitation) => {
            const seconds = Math.max(
              0,
              Math.ceil(
                (invitation.expiresAt - now) / 1000
              )
            );

            const minutes = Math.floor(seconds / 60);
            const remainder = String(
              seconds % 60
            ).padStart(2, "0");

            return (
              <div
                key={invitation.staffId}
                className="rounded-xl border border-white/10 bg-black/20 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold">
                      {invitation.displayName}
                    </h3>

                    <p className="text-sm text-gray-400">
                      @{invitation.username}
                    </p>
                  </div>

                  <span className="rounded-full border border-amber-500/20 bg-amber-500/10 px-3 py-1 text-xs text-amber-300">
                    Pending
                  </span>
                </div>

                <div className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
                  <div>
                    <p className="text-gray-500">
                      Role
                    </p>
                    <p>
                      {invitation.role === "general_manager"
                        ? "General Manager"
                        : invitation.role === "education_manager"
                          ? "Education & Monetization Manager"
                          : invitation.role === "recruiter"
                            ? "Recruiter"
                            : "Manager"}
                    </p>
                  </div>

                  <div>
                    <p className="text-gray-500">
                      Management Scope
                    </p>
                    <p>
                      {invitation.role === "general_manager"
                        ? "Agency-wide"
                        : invitation.role === "education_manager"
                          ? "Agency-wide coaching"
                          : invitation.role === "recruiter"
                            ? "Personal recruiting"
                            : invitation.managementGroups.join(", ")}
                    </p>
                  </div>

                  <div>
                    <p className="text-gray-500">
                      Expires In
                    </p>
                    <p className="font-mono text-amber-300">
                      {minutes}:{remainder}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    void revoke(invitation.username)
                  }
                  disabled={Boolean(busy) || loading}
                  className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2 text-sm font-medium text-red-400 disabled:opacity-50"
                >
                  {busy === invitation.username
                    ? "Revoking..."
                    : "Revoke Invitation"}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
