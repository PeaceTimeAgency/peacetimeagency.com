"use client";

import { useEffect, useRef, useState } from "react";
import {
  getCreatorAccountStatusAction,
  generateStaffCreatorInvitationAction,
} from "../invitation-actions";

const statusLabels = {
  identity_required: "Identity approval required",
  review_required: "Review required",
  suspended: "Suspended",
  removed: "Access removed",
  activated: "Activated",
  invitation_pending: "Invitation pending",
  not_activated: "Not activated",
};

type AccountStatus = keyof typeof statusLabels;

export default function CreatorAccountAccess({
  tiktokCreatorId,
}: {
  tiktokCreatorId: string;
}) {
  const [status, setStatus] =
    useState<AccountStatus | null>(null);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [invitationUrl, setInvitationUrl] = useState("");
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);

  const locked = useRef(false);

  useEffect(() => {
    let active = true;

    async function loadStatus() {
      setLoading(true);
      setError("");
      setStatus(null);
      setInvitationUrl("");
      setExpiresAt(null);
      setCopied(false);

      try {
        const result =
          await getCreatorAccountStatusAction(tiktokCreatorId);

        if (!active) return;

        if (result.success) {
          setStatus(result.status);
        } else {
          setError(result.error);
        }
      } catch {
        if (active) {
          setError("Unable to load creator account status.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadStatus();

    return () => {
      active = false;
    };
  }, [tiktokCreatorId]);

  async function generateInvitation() {
    if (locked.current) return;

    if (
      status !== "not_activated" &&
      status !== "invitation_pending"
    ) {
      return;
    }

    if (
      status === "invitation_pending" &&
      !window.confirm(
        "Generating a new invitation will invalidate the previous link. Continue?"
      )
    ) {
      return;
    }

    locked.current = true;
    setBusy(true);
    setError("");
    setCopied(false);
    setInvitationUrl("");
    setExpiresAt(null);

    try {
      const result =
        await generateStaffCreatorInvitationAction(
          tiktokCreatorId
        );

      if (result.success) {
        setInvitationUrl(result.invitationUrl);
        setExpiresAt(result.expiresAt);
        setStatus("invitation_pending");
      } else {
        setError(result.error);
      }
    } catch {
      setError("Unable to generate invitation.");
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  async function copyInvitation() {
    try {
      await navigator.clipboard.writeText(invitationUrl);
      setCopied(true);
    } catch {
      setError("Please select and copy the link manually.");
    }
  }

  const canInvite =
    status === "not_activated" ||
    status === "invitation_pending";

  return (
    <section className="rounded-2xl border border-border bg-background p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold">
          Creator Portal Access
        </h2>

        {status && (
          <span
            className={`rounded-full px-3 py-1 text-xs font-bold ${
              status === "activated"
                ? "bg-green-500/15 text-green-500"
                : "bg-amber-500/15 text-amber-500"
            }`}
          >
            {statusLabels[status]}
          </span>
        )}
      </div>

      {loading && (
        <p className="mt-3 text-sm text-foreground-muted">
          Checking account status...
        </p>
      )}

      {status === "activated" && (
        <p className="mt-3 text-sm text-foreground-muted">
          This creator has activated their Peace Time account.
        </p>
      )}

      {status === "identity_required" && (
        <p className="mt-3 text-sm text-foreground-muted">
          Contact the agency owner to approve this creator's identity.
        </p>
      )}

      {status === "review_required" && (
        <p className="mt-3 text-sm text-foreground-muted">
          Contact the agency owner to review this account.
        </p>
      )}

      {(status === "suspended" || status === "removed") && (
        <p className="mt-3 text-sm text-foreground-muted">
          This account is restricted. Contact the agency owner.
        </p>
      )}

      {canInvite && (
        <div className="mt-4 space-y-4">
          <p className="text-sm text-foreground-muted">
            Generate a private invitation for this creator to
            set up their Peace Time account.
          </p>

          <button
            type="button"
            disabled={busy || loading}
            onClick={generateInvitation}
            className="rounded-xl bg-primary px-4 py-3 text-sm font-bold text-white disabled:opacity-50"
          >
            {busy
              ? "Generating..."
              : status === "invitation_pending"
                ? "Generate New Invitation"
                : "Generate Invitation Link"}
          </button>

          <p className="text-xs text-foreground-muted">
            Invitations expire after 48 hours.
            Share only with the intended creator.
          </p>
        </div>
      )}

      {invitationUrl && (
        <div className="mt-5 space-y-3 rounded-xl border border-border p-4">
          <label className="text-sm font-bold">
            Private activation link
          </label>

          <input
            aria-label="Private activation link"
            readOnly
            value={invitationUrl}
            onFocus={(event) => event.target.select()}
            className="w-full rounded-lg border border-border bg-background p-3 text-sm"
          />

          <button
            type="button"
            onClick={copyInvitation}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-bold text-white"
          >
            {copied ? "Copied!" : "Copy Invitation Link"}
          </button>

          {expiresAt && (
            <p className="text-xs text-foreground-muted">
              Expires:{" "}
              {new Date(expiresAt).toLocaleString("en-US", {
                timeZone: "America/Chicago",
              })}{" "}
              CT
            </p>
          )}
        </div>
      )}

      {error && (
        <p role="alert" className="mt-4 text-sm text-red-500">
          {error}
        </p>
      )}
    </section>
  );
}