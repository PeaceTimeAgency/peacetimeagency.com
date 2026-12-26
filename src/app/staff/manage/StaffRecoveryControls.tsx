"use client";

import { useEffect, useRef, useState } from "react";
import { createStaffRecoveryAction, revokeStaffRecoveryAction } from "./actions";

type Props = {
  id: string;
  displayName: string;
  role: "owner" | "general_manager" | "manager" | "education_manager" | "recruiter";
  accessStatus: "active" | "suspended" | "removed";
};

export default function StaffRecoveryControls({ id, displayName, role, accessStatus }: Props) {
  const [link, setLink] = useState<{ url: string; expiresAt: number } | null>(null);
  const [now, setNow] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const lock = useRef(false);

  useEffect(() => {
    if (!link) return;
    const tick = () => {
      const current = Date.now();
      setNow(current);
      if (current >= link.expiresAt) {
        setLink(null);
        setMessage("Recovery link expired.");
      }
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [link]);

  if (role === "owner") return null;

  async function change(operation: "create" | "revoke") {
    if (lock.current || (operation === "create" && accessStatus !== "active")) return;
    if (!window.confirm(operation === "create"
      ? `Generate a password recovery link for ${displayName}? Any previous recovery link will become invalid.`
      : `Revoke any outstanding recovery link for ${displayName}?`)) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    setLink(null);
    try {
      if (operation === "create") {
        const result = await createStaffRecoveryAction(id);
        if (!result.success) { setError(result.error); return; }
        setNow(Date.now());
        setLink({ url: result.recoveryUrl, expiresAt: result.expiresAt });
        setMessage("Recovery link generated. Share privately with the staff member only.");
      } else {
        const result = await revokeStaffRecoveryAction(id);
        if (!result.success) { setError(result.error); return; }
        setMessage(result.revoked ? "Recovery link revoked." : "No outstanding recovery link found.");
      }
    } catch {
      setError("Unable to confirm the recovery operation. Try again or revoke the link.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function copyLink() {
    if (!link || busy || Date.now() >= link.expiresAt) return;
    try {
      await navigator.clipboard.writeText(link.url);
      setMessage("Recovery link copied. Share privately.");
    } catch {
      setError("Clipboard unavailable. Select and copy the link manually.");
    }
  }

  const seconds = link ? Math.max(0, Math.ceil((link.expiresAt - now) / 1000)) : 0;
  const buttonClass = "rounded-lg border border-white/10 px-3 py-2 text-xs font-medium hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50";

  return (
    <div className="mt-3 max-w-sm space-y-2 border-t border-white/10 pt-3">
      <div className="flex flex-wrap gap-2">
        {accessStatus === "active" && (
          <button type="button" disabled={busy} onClick={() => void change("create")} className={`${buttonClass} text-primary`}>
            {link ? "Replace Recovery Link" : "Reset Password"}
          </button>
        )}
        <button type="button" disabled={busy} onClick={() => void change("revoke")} className={buttonClass}>
          Revoke Recovery Link
        </button>
      </div>
      {error && <p role="alert" className="text-xs text-red-300">{error}</p>}
      {message && <p role="status" className="text-xs text-gray-300">{message}</p>}
      {accessStatus === "active" && link && seconds > 0 && (
        <div className="space-y-2 rounded-lg border border-primary/20 bg-primary/5 p-3">
          <p className="text-xs text-amber-300">Private link · Expires in {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</p>
          <textarea aria-label="Private staff recovery link" readOnly value={link.url} rows={3} className="w-full rounded-md border border-white/10 bg-black/30 p-2 text-xs text-white" onFocus={(event) => event.currentTarget.select()} />
          <button type="button" disabled={busy} onClick={() => void copyLink()} className={buttonClass}>Copy Recovery Link</button>
        </div>
      )}
    </div>
  );
}
