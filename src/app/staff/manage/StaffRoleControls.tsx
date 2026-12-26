"use client";

import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import type { StaffRole } from "@/lib/staff/types";
import {
  updateStaffRoleAction,
  getStaffManagementGroupsAction,
} from "./actions";

type EditableRole = Exclude<StaffRole, "owner">;

type Props = {
  id: string;
  displayName: string;
  role: StaffRole;
  accessStatus: string;
  managementGroups: string[];
  updatedAt: string;
};

const LABELS: Record<EditableRole, string> = {
  general_manager: "General Manager",
  education_manager: "Education & Monetization Manager",
  manager: "Manager",
  recruiter: "Recruiter",
};

const DESCRIPTIONS: Record<EditableRole, string> = {
  general_manager:
    "Agency-wide creator operations and recruiting oversight.",
  education_manager:
    "Agency-wide creator analytics and coaching.",
  manager:
    "Creator operations within assigned management groups.",
  recruiter:
    "Personal recruiting performance only.",
};

export default function StaffRoleControls({
  id,
  displayName,
  role,
  accessStatus,
  managementGroups,
  updatedAt,
}: Props) {
  const router = useRouter();
  const lock = useRef(false);

  const [open, setOpen] = useState(false);
  const [nextRole, setNextRole] = useState<EditableRole>(
    role === "owner" ? "manager" : role
  );
  const [groups, setGroups] = useState(managementGroups);
  const [availableGroups, setAvailableGroups] =
    useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (role === "owner" || accessStatus !== "active") {
    return null;
  }

  async function openEditor() {
    setOpen(true);
    setLoading(true);
    setError("");

    try {
      const result = await getStaffManagementGroupsAction();

      if (result.success) {
        setAvailableGroups(result.groups);
      } else {
        setError(result.error);
      }
    } catch {
      setError("Unable to load management groups.");
    } finally {
      setLoading(false);
    }
  }

  async function save() {
    if (lock.current || loading) return;

    if (
      nextRole === "manager" &&
      (
        !groups.length ||
        groups.some((group) => !availableGroups.includes(group))
      )
    ) {
      setError("Select valid management groups.");
      return;
    }

    if (!window.confirm(
      `Change ${displayName}'s role to ${LABELS[nextRole]}? Existing login sessions will be invalidated.`
    )) {
      return;
    }

    lock.current = true;
    setBusy(true);
    setError("");

    try {
      const result = await updateStaffRoleAction(
        id,
        updatedAt,
        nextRole,
        nextRole === "manager" ? groups : []
      );

      if (!result.success) {
        setError(result.error);
        return;
      }

      setOpen(false);
      router.refresh();
    } catch {
      setError("Unable to save role changes.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={openEditor}
        className="mt-2 block rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 text-xs font-medium text-primary"
      >
        Edit Role
      </button>
    );
  }

  return (
    <div className="mt-3 w-full max-w-sm rounded-xl border border-white/10 bg-black/20 p-4">
      <h4 className="mb-3 text-sm font-semibold">
        Edit Staff Role
      </h4>

      <select
        aria-label="Staff role"
        value={nextRole}
        disabled={busy}
        onChange={(event) =>
          setNextRole(event.target.value as EditableRole)
        }
        className="w-full rounded-lg border border-white/10 bg-[#11141d] p-3 text-sm text-white"
      >
        {Object.entries(LABELS).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>

      <p className="mt-3 text-xs text-gray-400">
        {DESCRIPTIONS[nextRole]}
      </p>

      {nextRole === "manager" && (
        <div className="mt-4 space-y-2">
          <p className="text-xs font-semibold text-gray-300">
            Management Groups
          </p>

          {loading && (
            <p className="text-xs text-gray-400">
              Loading groups...
            </p>
          )}

          {availableGroups.map((group) => (
            <label
              key={group}
              className="flex items-center gap-2 text-sm"
            >
              <input
                type="checkbox"
                disabled={busy}
                checked={groups.includes(group)}
                onChange={(event) =>
                  setGroups((previous) =>
                    event.target.checked
                      ? [...previous, group]
                      : previous.filter((item) => item !== group)
                  )
                }
              />
              {group}
            </label>
          ))}
        </div>
      )}

      <p className="mt-4 text-xs text-amber-400">
        Saving will require this staff member to sign in again.
        Their account and existing history will be preserved.
      </p>

      {error && (
        <p role="alert" className="mt-3 text-xs text-red-400">
          {error}
        </p>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy || loading}
          onClick={save}
          className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-black disabled:opacity-50"
        >
          {busy ? "Saving..." : "Save Role"}
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setNextRole(role);
            setGroups(managementGroups);
            setOpen(false);
          }}
          className="rounded-lg border border-white/10 px-4 py-2 text-xs"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
