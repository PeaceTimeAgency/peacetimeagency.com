"use client";

import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { saveRecruitingIdentityAction } from "./recruiting-actions";

type Props = {
  staffId: string;
  email: string;
  accessStatus: string;
};

export default function RecruitingIdentityControls({
  staffId,
  email,
  accessStatus,
}: Props) {
  const router = useRouter();
  const lock = useRef(false);
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(email);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    if (lock.current || !value.trim()) return;

    if (!window.confirm(
      "Assign this Backstage email to this staff account? Future recruiting imports will use this mapping."
    )) return;

    lock.current = true;
    setBusy(true);
    setError("");

    try {
      const result = await saveRecruitingIdentityAction(
        staffId,
        value
      );

      if (!result.success) {
        setError(result.error);
        return;
      }

      setEditing(false);
      router.refresh();
    } catch {
      setError("Unable to save Backstage email.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="mt-3 max-w-sm rounded-lg border border-white/10 bg-black/20 p-3">
      <p className="text-xs font-semibold text-gray-400">
        TikTok Backstage Email
      </p>

      {!editing ? (
        <>
          <p className="mt-1 break-all text-xs text-gray-300">
            {email || "Not linked"}
          </p>

          {accessStatus === "active" && (
            <button
              type="button"
              onClick={() => {
                setValue(email);
                setError("");
                setEditing(true);
              }}
              className="mt-2 text-xs font-medium text-primary"
            >
              {email ? "Edit Backstage Email" : "Link Backstage Email"}
            </button>
          )}
        </>
      ) : (
        <>
          <input
            type="email"
            aria-label="TikTok Backstage email"
            maxLength={254}
            value={value}
            disabled={busy}
            onChange={(event) => setValue(event.target.value)}
            placeholder="Backstage email address"
            className="mt-2 w-full rounded-lg border border-white/10 bg-[#11141d] p-2 text-sm text-white"
          />

          <p className="mt-2 text-xs text-gray-500">
            Private recruiting identity. This does not change login credentials.
          </p>

          {error && (
            <p role="alert" className="mt-2 text-xs text-red-400">
              {error}
            </p>
          )}

          <div className="mt-3 flex gap-2">
            <button
              type="button"
              disabled={busy || !value.trim()}
              onClick={save}
              className="rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-black disabled:opacity-50"
            >
              {busy ? "Saving..." : "Save Email"}
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => setEditing(false)}
              className="rounded-lg border border-white/10 px-3 py-2 text-xs"
            >
              Cancel
            </button>
          </div>
        </>
      )}
    </div>
  );
}
