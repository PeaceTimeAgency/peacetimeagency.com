"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { StaffAccountSummary } from "@/lib/staff/types";
import { setStaffAccessStatusAction } from "./actions";

type Status = StaffAccountSummary["accessStatus"];
type Props = Pick<StaffAccountSummary, "id" | "displayName" | "role" | "accessStatus">;

export default function StaffAccessControls({
  id, displayName, role, accessStatus,
}: Props) {
  const router = useRouter();
  const busyRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [completed, setCompleted] = useState(false);

  if (role === "owner") {
    return <p className="mt-2 text-xs text-gray-400">Protected owner account</p>;
  }

  const actions: { label: string; next: Status }[] =
    accessStatus === "active"
      ? [{ label: "Suspend Access", next: "suspended" }, { label: "Remove Access", next: "removed" }]
      : accessStatus === "suspended"
        ? [{ label: "Restore Access", next: "active" }, { label: "Remove Access", next: "removed" }]
        : [{ label: "Reauthorize Access", next: "active" }];

  async function change(next: Status, label: string) {
    if (busyRef.current || completed) return;
    if (!window.confirm(`${label} for ${displayName}? Existing login sessions will be invalidated. Historical records will be preserved.`)) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await setStaffAccessStatusAction(id, accessStatus, next);
      if (!result.success) {
        setError(result.error);
        router.refresh();
        return;
      }
      setCompleted(true);
      router.refresh();
    } catch {
      setError("Unable to confirm the access change. Refresh before trying again.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="mt-3 space-y-2">
      <div className="flex flex-wrap gap-2">
        {actions.map(({ label, next }) => (
          <button
            key={next}
            type="button"
            disabled={busy || completed}
            onClick={() => void change(next, label)}
            className={`rounded-lg border px-3 py-2 text-xs font-medium disabled:opacity-50 ${
              next === "removed"
                ? "border-red-500/30 bg-red-500/10 text-red-400"
                : "border-white/10 bg-white/5 text-gray-200"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {busy && <p role="status" className="text-xs text-gray-400">Updating access...</p>}
      {completed && <p role="status" className="text-xs text-green-400">Access updated. Refreshing directory...</p>}
      {error && <p role="alert" className="text-xs text-red-300">{error}</p>}
    </div>
  );
}
