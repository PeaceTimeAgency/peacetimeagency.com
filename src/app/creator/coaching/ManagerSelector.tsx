
"use client";

import type {
  CoachingManager,
} from "@/lib/coaching/directory";

import type {
  CoachingDuration,
} from "@/lib/coaching/types";

interface Props {
  managers: CoachingManager[];
  selectedStaffId: string | null;
  selectedDuration: CoachingDuration | null;
  onSelectManager: (
    manager: CoachingManager
  ) => void;
  onSelectDuration: (
    duration: CoachingDuration
  ) => void;
  disabled?: boolean;
}

const ROLE_LABELS = {
  owner: "Agency Owner",
  general_manager: "General Manager",
  education_manager: "Education & Monetization Manager",
  recruiter: "Recruiter",
  manager: "Creator Manager",
} as const;

function getInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) =>
      part.charAt(0).toUpperCase()
    )
    .join("");
}

export default function ManagerSelector({
  managers,
  selectedStaffId,
  selectedDuration,
  onSelectManager,
  onSelectDuration,
  disabled = false,
}: Props) {
  const selectedManager =
    managers.find(
      (manager) =>
        manager.staffId === selectedStaffId
    ) ?? null;

  if (managers.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-white/10 p-6 text-center">

        <p className="font-medium text-gray-300">
          No coaching managers available
        </p>

        <p className="mt-2 text-sm leading-relaxed text-gray-500">
          Your management team may not have
          opened their coaching schedules yet.
          Please check back later.
        </p>

      </div>
    );
  }

  return (
    <div className="space-y-6">

      <div>

        <h3 className="mb-3 text-sm font-semibold text-gray-300">
          1. Choose Your Manager
        </h3>

        <div className="grid gap-3">

          {managers.map((manager) => {
            const selected =
              selectedStaffId ===
              manager.staffId;

            return (
              <button
                key={manager.staffId}
                type="button"
                disabled={disabled}
                aria-pressed={selected}
                onClick={() =>
                  onSelectManager(manager)
                }
                className={
                  "w-full rounded-xl border p-4 text-left transition-colors disabled:opacity-50 " +
                  (selected
                    ? "border-primary/60 bg-primary/10"
                    : "border-white/10 bg-white/[0.02] hover:border-white/25 hover:bg-white/5")
                }
              >

                <div className="flex items-center gap-4">

                  <div
                    className={
                      "flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-sm font-bold " +
                      (selected
                        ? "bg-primary/20 text-primary"
                        : "bg-white/10 text-gray-300")
                    }
                  >
                    {getInitials(
                      manager.displayName
                    )}
                  </div>

                  <div className="min-w-0 flex-1">

                    <p className="break-words font-semibold text-white">
                      {manager.displayName}
                    </p>

                    <p className="mt-1 text-xs text-gray-400">
                      {ROLE_LABELS[manager.role]}
                    </p>

                    <p className="mt-2 text-xs text-gray-500">
                      {[
                        ...manager.allowedDurations,
                      ]
                        .sort((a, b) => a - b)
                        .join(" / ")}{" "}
                      minute sessions
                    </p>

                  </div>

                  <div
                    className={
                      "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border " +
                      (selected
                        ? "border-primary bg-primary"
                        : "border-white/20")
                    }
                  >
                    {selected && (
                      <span className="h-2 w-2 rounded-full bg-white" />
                    )}
                  </div>

                </div>

              </button>
            );
          })}

        </div>

      </div>

      {selectedManager && (
        <div>

          <h3 className="mb-3 text-sm font-semibold text-gray-300">
            2. Choose Session Duration
          </h3>

          <div className="grid grid-cols-3 gap-2">

            {[
              ...selectedManager.allowedDurations,
            ]
              .sort((a, b) => a - b)
              .map((duration) => {
                const selected =
                  selectedDuration === duration;

                return (
                  <button
                    key={duration}
                    type="button"
                    disabled={disabled}
                    aria-pressed={selected}
                    onClick={() =>
                      onSelectDuration(duration)
                    }
                    className={
                      "rounded-xl border px-2 py-4 text-center transition-colors disabled:opacity-50 " +
                      (selected
                        ? "border-primary/60 bg-primary/10 text-white"
                        : "border-white/10 bg-white/[0.02] text-gray-400 hover:bg-white/5")
                    }
                  >

                    <span className="block text-xl font-bold">
                      {duration}
                    </span>

                    <span className="mt-1 block text-xs">
                      Minutes
                    </span>

                  </button>
                );
              })}

          </div>

          <p className="mt-3 text-xs leading-relaxed text-gray-500">
            Available appointment lengths are
            determined by your selected manager.
          </p>

        </div>
      )}

    </div>
  );
}
