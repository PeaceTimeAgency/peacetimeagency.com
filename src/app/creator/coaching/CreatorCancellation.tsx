
"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import {
  cancelCreatorAppointmentAction,
} from "./cancellation-actions";

import type {
  CreatorAppointmentSummary,
} from "@/lib/coaching/creator-appointments";

interface Props {
  appointment: CreatorAppointmentSummary;
}

export default function CreatorCancellation({
  appointment,
}: Props) {

  const router = useRouter();

  const [now, setNow] =
    useState<number | null>(null);

  const [open, setOpen] = useState(false);

  const [reason, setReason] = useState("");

  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");

  const [cancelled, setCancelled] = useState(false);

  const savingRef = useRef(false);

  useEffect(() => {

    setNow(Date.now());

    const interval = window.setInterval(
      () => setNow(Date.now()),
      15000
    );

    return () => window.clearInterval(interval);

  }, []);

  if (appointment.status === "cancelled") {

    return appointment.cancellationReason ? (
      <div className="rounded-lg border border-white/5 bg-black/20 p-3">

        <p className="text-xs text-gray-500">
          Cancellation Reason
        </p>

        <p className="mt-1 whitespace-pre-wrap break-words text-sm text-gray-300">
          {appointment.cancellationReason}
        </p>

      </div>
    ) : null;

  }

  if (cancelled) {

    return (
      <p
        role="status"
        className="text-xs text-green-300"
      >
        Your appointment has been cancelled.
        Check your appointment history.
      </p>
    );

  }

  if (appointment.status !== "scheduled") {
    return null;
  }

  const canCancel =
    now !== null &&
    now < Date.parse(appointment.startAt);

  async function confirmCancellation() {

    if (
      !canCancel ||
      !reason.trim() ||
      savingRef.current
    ) {
      return;
    }

    savingRef.current = true;

    setSaving(true);
    setError("");

    try {

      const result =
        await cancelCreatorAppointmentAction({
          appointmentId: appointment.id,
          expectedVersion: appointment.version,
          reason: reason.trim(),
        });

      if (!result.success) {

        setError(result.error);
        return;

      }

      setCancelled(true);
      setOpen(false);
      setReason("");

      router.refresh();

    } catch {

      setError(
        "Unable to confirm the cancellation. Refresh your appointments before trying again."
      );

    } finally {

      savingRef.current = false;
      setSaving(false);

    }

  }

  if (!canCancel && !open) {
    return null;
  }

  return (
    <div className="space-y-3 border-t border-white/10 pt-3">

      {!open ? (

        <button
          type="button"
          onClick={() => {
            setOpen(true);
            setError("");
          }}
          className="rounded-lg border border-red-500/20 bg-red-500/5 px-3 py-2 text-xs font-semibold text-red-300 transition-colors hover:bg-red-500/15"
        >
          Cancel Appointment
        </button>

      ) : (

        <div className="space-y-3 rounded-xl border border-red-500/15 bg-black/20 p-3">

          <h5 className="text-sm font-semibold text-white">
            Cancel Your Coaching Session?
          </h5>

          <p className="text-xs leading-relaxed text-gray-400">
            Your appointment will be cancelled
            and the reserved time will be released.
            Your management team will be able to
            see the cancellation and its reason.
          </p>

          <label className="block space-y-2">

            <span className="text-xs text-gray-400">
              Cancellation Reason (required)
            </span>

            <textarea
              value={reason}
              onChange={(event) =>
                setReason(event.target.value)
              }
              disabled={saving}
              maxLength={500}
              rows={3}
              placeholder="Let your manager know why you need to cancel..."
              className="w-full resize-y rounded-lg border border-white/10 bg-[#08090e] p-3 text-sm text-white outline-none focus:border-primary/50"
            />

            <span className="block text-right text-xs text-gray-500">
              {reason.length}/500
            </span>

          </label>

          {!canCancel && (
            <p
              role="alert"
              className="text-xs text-amber-300"
            >
              This appointment has started and
              can no longer be cancelled here.
              Contact your manager for assistance.
            </p>
          )}

          <div className="flex flex-wrap gap-2">

            <button
              type="button"
              disabled={
                saving ||
                !canCancel ||
                !reason.trim()
              }
              onClick={confirmCancellation}
              className="rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {saving
                ? "Cancelling..."
                : "Confirm Cancellation"}
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={() => {
                setOpen(false);
                setReason("");
                setError("");
              }}
              className="rounded-lg border border-white/10 px-3 py-2 text-xs text-gray-300 hover:bg-white/5 disabled:opacity-40"
            >
              Keep Appointment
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

    </div>
  );
}
