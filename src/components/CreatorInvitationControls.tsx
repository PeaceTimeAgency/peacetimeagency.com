"use client";

import { useState } from "react";
import { Link2, Copy, Trash2, Loader2 } from "lucide-react";
import {
  generateCreatorInvitationAction,
  revokeCreatorInvitationAction,
} from "@/app/admin/invitation-actions";

interface Props {
  creatorId: string;
  disabled?: boolean;
}

export default function CreatorInvitationControls({
  creatorId,
  disabled = false,
}: Props) {
  const [invitationUrl, setInvitationUrl] = useState("");
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);

  async function generateInvitation() {
    if (busy || disabled) return;

    if (
      !window.confirm(
        "Generate a new invitation? Any previous unused invitation will become invalid."
      )
    ) {
      return;
    }

    setBusy(true);
    setMessage("");
    setIsError(false);
    setInvitationUrl("");
    setExpiresAt(null);

    try {
      const result =
        await generateCreatorInvitationAction(creatorId);

      if (!result.success) {
        setIsError(true);
        setMessage(result.error);
        return;
      }

      setInvitationUrl(result.invitationUrl);
      setExpiresAt(result.expiresAt);
      setMessage("Invitation generated successfully.");
    } catch {
      setIsError(true);
      setMessage("Unable to generate invitation.");
    } finally {
      setBusy(false);
    }
  }

  async function copyInvitation() {
    if (!invitationUrl || busy || disabled) return;

    if (!expiresAt || expiresAt <= Date.now()) {
      setInvitationUrl("");
      setExpiresAt(null);
      setIsError(true);
      setMessage("Invitation expired. Generate a new one.");
      return;
    }

    try {
      await navigator.clipboard.writeText(invitationUrl);
      setIsError(false);
      setMessage("Invitation copied to clipboard.");
    } catch {
      setIsError(true);
      setMessage("Unable to copy invitation.");
    }
  }

  async function revokeInvitation() {
    if (busy || disabled) return;

    if (
      !window.confirm(
        "Revoke this creator's unused invitation?"
      )
    ) {
      return;
    }

    setBusy(true);
    setMessage("");
    setIsError(false);

    try {
      const result =
        await revokeCreatorInvitationAction(creatorId);

      if (!result.success) {
        setIsError(true);
        setMessage(result.error);
        return;
      }

      setInvitationUrl("");
      setExpiresAt(null);
      setMessage("Invitation revoked.");
    } catch {
      setIsError(true);
      setMessage("Unable to revoke invitation.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-5 pt-4 border-t border-white/10 space-y-3">
      <p className="text-[10px] font-black uppercase tracking-widest text-white/50">
        Creator Portal Access
      </p>

      <button
        type="button"
        onClick={generateInvitation}
        disabled={busy || disabled}
        className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-primary/10 border border-primary/20 text-primary text-xs font-bold hover:bg-primary/20 transition-colors disabled:opacity-40"
      >
        {busy ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <Link2 className="w-4 h-4" />
        )}

        Generate Invitation
      </button>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={copyInvitation}
          disabled={!invitationUrl || busy || disabled}
          className="flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white/70 text-xs font-bold hover:bg-white/10 transition-colors disabled:opacity-30"
        >
          <Copy className="w-3.5 h-3.5" />
          Copy Link
        </button>

        <button
          type="button"
          onClick={revokeInvitation}
          disabled={busy || disabled}
          className="flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-red-500/5 border border-red-500/20 text-red-400 text-xs font-bold hover:bg-red-500/10 transition-colors disabled:opacity-30"
        >
          <Trash2 className="w-3.5 h-3.5" />
          Revoke
        </button>
      </div>

      {expiresAt && (
        <p className="text-[10px] text-white/40">
          Expires: {new Date(expiresAt).toLocaleString()}
        </p>
      )}

      {message && (
        <p
          role="status"
          className={`text-[11px] ${
            isError ? "text-red-400" : "text-green-400"
          }`}
        >
          {message}
        </p>
      )}
    </div>
  );
}
