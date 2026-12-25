
"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import {
  updateAppointmentStatusAction,
} from "./appointment-actions";

import type {
  StaffAppointmentSummary,
} from "@/lib/coaching/staff-appointments";

import type {
  AppointmentStatusChange,
} from "@/lib/coaching/appointment-status";

interface Props {
  appointment: StaffAppointmentSummary;
}

const ACTION_LABELS = {
  completed: "Mark as Completed",
  cancelled: "Cancel Appointment",
  no_show: "Mark as No-show",
} as const;

const CONFIRMATION_MESSAGES = {
  completed:
    "Confirm that this coaching session was completed.",
  cancelled:
    "This appointment will be cancelled and its reserved time released.",
  no_show:
    "Confirm that the creator did not attend this coaching session.",
} as const;

export default function AppointmentControls({
  appointment,
}: Props) {

  const router = useRouter();

  const [now, setNow] =
    useState<number | null>(null);

  const [selectedAction, setSelectedAction] =
    useState<AppointmentStatusChange | null>(null);

  const [reason, setReason] = useState("");

  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");

  const [updated, setUpdated] = useState(false);

  const savingRef = useRef(false);

  useEffect(() => {

    setNow(Date.now());

    const interval = window.setInterval(
      () => setNow(Date.now()),
      15000
    );

    return () => window.clearInterval(interval);

  }, []);

  if (
    appointment.status !== "scheduled" ||
    updated
  ) {
    return updated ? (
      <p
        role="status"
        className="text-sm text-green-300"
      >
        Appointment successfully updated.
      </p>
    ) : null;
  }

  const canCancel =
    now !== null &&
    now < Date.parse(appointment.startAt);

  const canComplete =
    now !== null &&
    now >= Date.parse(appointment.endAt);

  const inProgress =
    now !== null &&
    now >= Date.parse(appointment.startAt) &&
    now < Date.parse(appointment.endAt);

  const actionAvailable =
    selectedAction === "cancelled"
      ? canCancel
      : selectedAction !== null && canComplete;

  const canConfirm =
    selectedAction !== null &&
    actionAvailable &&
    !saving &&
    (
      selectedAction !== "cancelled" ||
      reason.trim().length > 0
    );

  function chooseAction(
    action: AppointmentStatusChange
  ) {

    setSelectedAction(action);
    setReason("");
    setError("");

  }

  async function confirmAction() {

    if (
      !selectedAction ||
      !canConfirm ||
      savingRef.current
    ) {
      return;
    }

    savingRef.current = true;

    setSaving(true);
    setError("");

    try {

      const result =
        await updateAppointmentStatusAction({
          appointmentId: appointment.id,
          expectedVersion: appointment.version,
          status: selectedAction,
          reason: reason.trim() || undefined,
        });

      if (!result.success) {

        setError(result.error);
        return;

      }

      setUpdated(true);
      setSelectedAction(null);
      setReason("");

      router.refresh();

    } catch {

      setError(
        "Unable to confirm the update. Refresh the calendar before trying again."
      );

    } finally {

      savingRef.current = false;
      setSaving(false);

    }

  }

  return (
    <section className="space-y-3 border-t border-white/10 pt-4">

      <h5 className="text-sm font-semibold text-gray-200">
        Manage Appointment
      </h5>

      {inProgress && (
        <p className="rounded-lg bg-blue-500/10 p-3 text-xs text-blue-300">
          This appointment is currently in progress.
          Completion controls will become available
          after the scheduled end time.
        </p>
      )}

      <div className="flex flex-wrap gap-2">

        <button
          type="button"
          disabled={!canComplete || saving}
          onClick={() => chooseAction("completed")}
          className="rounded-lg border border-green-500/20 bg-green-500/10 px-3 py-2 text-xs font-semibold text-green-300 hover:bg-green-500/20 disabled:cursor-not-allowed disabled:opacity-30"
        >
          Mark as Completed
        </button>

        <button
          type="button"
          disabled={!canComplete || saving}
          onClick={() => chooseAction("no_show")}
          className="rounded-lg border border-amber-500/20 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/20 disabled:cursor-not-allowed disabled:opacity-30"
        >
          Mark as No-show
        </button>

        <button
          type="button"
          disabled={!canCancel || saving}
          onClick={() => chooseAction("cancelled")}
          className="rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-300 hover:bg-red-500/20 disabled:cursor-not-allowed disabled:opacity-30"
        >
          Cancel Appointment
        </button>

      </div>

      {canCancel && (
        <p className="text-xs text-gray-500">
          Completion and no-show controls become
          available after the appointment ends.
        </p>
      )}

      {selectedAction && (
        <div className="space-y-4 rounded-xl border border-white/10 bg-black/20 p-4">

          <div>

            <h6 className="text-sm font-semibold text-white">
              {ACTION_LABELS[selectedAction]}
            </h6>

            <p className="mt-2 text-xs leading-relaxed text-gray-400">
              {CONFIRMATION_MESSAGES[selectedAction]}
              {" "}This status change is permanent.
            </p>

          </div>

          <label className="block space-y-2">

            <span className="text-xs text-gray-400">
              {selectedAction === "cancelled"
                ? "Cancellation Reason (required)"
                : "Internal Status Note (optional)"}
            </span>

            <textarea
              value={reason}
              onChange={(event) =>
                setReason(event.target.value)
              }
              maxLength={500}
              rows={3}
              disabled={saving}
              placeholder={
                selectedAction === "cancelled"
                  ? "Explain why this appointment is being cancelled..."
                  : "Add an optional note about this status change..."
              }
              className="w-full resize-y rounded-lg border border-white/10 bg-[#08090e] p-3 text-sm text-white outline-none focus:border-primary/50"
            />

            <span className="block text-right text-xs text-gray-500">
              {reason.length}/500
            </span>

          </label>

          {!actionAvailable && (
            <p
              role="alert"
              className="text-xs text-amber-300"
            >
              This action is no longer available.
              Close this panel and refresh the calendar.
            </p>
          )}

          <div className="flex flex-wrap gap-2">

            <button
              type="button"
              disabled={!canConfirm}
              onClick={confirmAction}
              className={
                "rounded-lg px-4 py-2 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40 " +
                (
                  selectedAction === "cancelled"
                    ? "bg-red-600 hover:bg-red-500"
                    : "bg-primary hover:opacity-90"
                )
              }
            >
              {saving
                ? "Updating..."
                : "Confirm Status Change"}
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={() => {
                setSelectedAction(null);
                setReason("");
                setError("");
              }}
              className="rounded-lg border border-white/10 px-4 py-2 text-xs text-gray-300 hover:bg-white/5 disabled:opacity-40"
            >
              Go Back
            </button>

          </div>

        </div>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-xs text-red-300"
        >
          {error}
        </p>
      )}

    </section>
  );
}
