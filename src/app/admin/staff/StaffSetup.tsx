
"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import {
  getStaffBootstrapStatusAction,
  bootstrapStaffOwnerAction,
} from "../staff-actions";

export default function StaffSetup() {
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const [status, setStatus] = useState<{
    ownerExists: boolean;
    invitationPending: boolean;
  } | null>(null);

  const [invitation, setInvitation] = useState<{
    url: string;
    expiresAt: number;
  } | null>(null);

  async function loadStatus() {
    setLoading(true);
    setError("");

    try {
      const result =
        await getStaffBootstrapStatusAction();

      if (!result.success) {
        setStatus(null);
        setError(result.error);
        return;
      }

      setStatus({
        ownerExists: result.ownerExists,
        invitationPending:
          result.invitationPending,
      });

      if (
        result.ownerExists ||
        !result.invitationPending
      ) {
        setInvitation(null);
      }
    } catch {
      setStatus(null);
      setError("Unable to retrieve staff status.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadStatus();
  }, []);

  useEffect(() => {
    if (!invitation) return;

    const timer = window.setTimeout(() => {
      setInvitation(null);
      setCopied(false);
      void loadStatus();
    }, Math.max(
      0,
      invitation.expiresAt - Date.now()
    ));

    return () => window.clearTimeout(timer);
  }, [invitation]);

  async function createOwner(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (
      busy ||
      loading ||
      !status ||
      status.ownerExists ||
      status.invitationPending
    ) {
      return;
    }

    if (
      !window.confirm(
        "Create the initial agency owner invitation?"
      )
    ) {
      return;
    }

    setBusy(true);
    setError("");
    setCopied(false);

    try {
      const result =
        await bootstrapStaffOwnerAction(
          username,
          displayName
        );

      if (!result.success) {
        setError(result.error);
        return;
      }

      setInvitation({
        url: result.invitationUrl,
        expiresAt: result.expiresAt,
      });

      setStatus({
        ownerExists: false,
        invitationPending: true,
      });
    } catch {
      setError("Unable to create owner invitation.");
    } finally {
      setBusy(false);
    }
  }

  async function copyInvitation() {
    if (
      !invitation ||
      invitation.expiresAt <= Date.now()
    ) {
      return;
    }

    try {
      await navigator.clipboard.writeText(
        invitation.url
      );

      setCopied(true);
    } catch {
      setError(
        "Unable to copy. Select the link manually."
      );
    }
  }

  return (
    <div className="space-y-6">

      <header>
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-primary">
          Peace Time Agency | Administration
        </p>

        <h1 className="text-3xl font-bold">
          Staff Account Setup
        </h1>

        <p className="mt-3 text-sm text-gray-400">
          Establish the initial agency owner account.
        </p>
      </header>

      <div className="rounded-2xl border border-white/10 bg-[#11141d] p-6">

        {error && (
          <div
            role="alert"
            className="mb-5 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300"
          >
            {error}
          </div>
        )}

        {loading ? (
          <p className="text-gray-400">
            Checking staff account status...
          </p>
        ) : !status ? (
          <button
            onClick={loadStatus}
            className="rounded-xl bg-white/10 px-4 py-3 text-sm"
          >
            Retry
          </button>
        ) : status.ownerExists ? (
          <div className="space-y-4">
            <h2 className="text-xl font-semibold text-green-400">
              Owner Account Established
            </h2>

            <p className="text-sm text-gray-400">
              Initial owner setup is complete.
              Additional staff invitations require
              owner authentication.
            </p>

            <Link
              href="/staff/login"
              className="block rounded-xl bg-primary px-5 py-3 text-center font-semibold"
            >
              Open Staff Login
            </Link>
          </div>
        ) : status.invitationPending ? (
          <div className="space-y-4">
            <h2 className="text-xl font-semibold text-amber-400">
              Owner Invitation Pending
            </h2>

            <p className="text-sm text-gray-400">
              An owner invitation has been created.
              Complete activation before it expires.
            </p>

            {!invitation && (
              <p className="text-sm text-gray-400">
                If you no longer have the invitation
                link, wait for the pending invitation
                to expire before creating another.
              </p>
            )}
          </div>
        ) : (
          <form
            onSubmit={createOwner}
            className="space-y-5"
          >
            <div>
              <h2 className="text-xl font-semibold">
                Create Owner Invitation
              </h2>

              <p className="mt-2 text-sm text-gray-400">
                This account will have the Owner role.
              </p>
            </div>

            <div>
              <label
                htmlFor="username"
                className="mb-2 block text-sm font-medium"
              >
                Staff Username
              </label>

              <input
                id="username"
                value={username}
                onChange={(event) =>
                  setUsername(event.target.value)
                }
                placeholder="Choose your username"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                minLength={3}
                maxLength={32}
                pattern="[a-zA-Z0-9._\\-]{3,32}"
                required
                disabled={busy}
                className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3"
              />
            </div>

            <div>
              <label
                htmlFor="displayName"
                className="mb-2 block text-sm font-medium"
              >
                Display Name
              </label>

              <input
                id="displayName"
                value={displayName}
                onChange={(event) =>
                  setDisplayName(event.target.value)
                }
                placeholder="Your name"
                maxLength={100}
                required
                disabled={busy}
                className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-primary px-5 py-3 font-semibold disabled:opacity-50"
            >
              {busy
                ? "Creating invitation..."
                : "Generate Owner Invitation"}
            </button>
          </form>
        )}

        {invitation && !status?.ownerExists && (
          <div className="mt-6 space-y-4 rounded-xl border border-white/10 bg-black/20 p-4">
            <h3 className="font-semibold">
              Private Activation Link
            </h3>

            <p className="text-xs text-gray-400">
              Expires at{" "}
              {new Date(
                invitation.expiresAt
              ).toLocaleString()}
            </p>

            <textarea
              readOnly
              value={invitation.url}
              rows={4}
              aria-label="Private activation link"
              className="w-full rounded-lg border border-white/10 bg-black/30 p-3 text-xs"
            />

            <button
              onClick={copyInvitation}
              className="w-full rounded-lg bg-white/10 px-4 py-3 text-sm font-medium"
            >
              {copied
                ? "Copied"
                : "Copy Activation Link"}
            </button>

            <p className="text-xs text-amber-300">
              Keep this link private. Do not share
              it in screenshots or messages.
            </p>
          </div>
        )}

      </div>

      <div className="flex items-center justify-between">
        <Link
          href="/admin"
          className="text-sm text-gray-400 hover:text-white"
        >
          Back to Admin
        </Link>

        <button
          onClick={loadStatus}
          disabled={loading || busy}
          className="text-sm text-gray-400 hover:text-white disabled:opacity-50"
        >
          Refresh Status
        </button>
      </div>

    </div>
  );
}
