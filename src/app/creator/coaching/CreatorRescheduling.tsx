
"use client";

import {
  useEffect,
  useRef,
  useState,
} from "react";

import { useRouter } from "next/navigation";

import AppointmentSelector from "./AppointmentSelector";

import {
  getReschedulingSlotsAction,
  rescheduleAppointmentAction,
} from "./rescheduling-actions";

import type {
  CreatorAppointmentSummary,
} from "@/lib/coaching/creator-appointments";

import type {
  AvailableCoachingSlot,
} from "@/lib/coaching/types";

const DAY = 86400000;
const PAGE_DAYS = 7;

interface Props {
  appointment: CreatorAppointmentSummary;
}

export default function CreatorRescheduling({
  appointment,
}: Props) {
  const router = useRouter();

  const [now, setNow] = useState(0);
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(0);
  const [anchor, setAnchor] = useState(0);

  const [slots, setSlots] = useState<
    AvailableCoachingSlot[]
  >([]);

  const [selectedSlot, setSelectedSlot] =
    useState<AvailableCoachingSlot | null>(null);

  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");

  const requestId = useRef(0);
  const submitLock = useRef(false);

  useEffect(() => {
    setNow(Date.now());

    const timer = window.setInterval(
      () => setNow(Date.now()),
      15000
    );

    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!open || !anchor || success) return;

    const currentRequest = ++requestId.current;

    const start = anchor + page * PAGE_DAYS * DAY;
    const end = Math.min(
      start + PAGE_DAYS * DAY,
      anchor + 90 * DAY
    );

    setLoading(true);
    setSlots([]);
    setSelectedSlot(null);
    setError("");

    async function loadSlots() {
      try {
        const result =
          await getReschedulingSlotsAction({
            appointmentId: appointment.id,
            expectedVersion: appointment.version,
            startAt: new Date(start).toISOString(),
            endAt: new Date(end).toISOString(),
          });

        if (
          requestId.current !== currentRequest
        ) return;

        if (result.success) {
          setSlots(result.slots);
        } else {
          setError(result.error);
        }
      } catch {
        if (
          requestId.current === currentRequest
        ) {
          setError(
            "Unable to load replacement times."
          );
        }
      } finally {
        if (
          requestId.current === currentRequest
        ) {
          setLoading(false);
        }
      }
    }

    void loadSlots();

    return () => {
      requestId.current += 1;
    };
  }, [
    open,
    anchor,
    page,
    success,
    appointment.id,
    appointment.version,
  ]);

  function openPanel() {
    setAnchor(Date.now());
    setPage(0);
    setSlots([]);
    setSelectedSlot(null);
    setReason("");
    setError("");
    setLoading(true);
    setOpen(true);
  }

  function closePanel() {
    if (submitLock.current) return;

    requestId.current += 1;

    setOpen(false);
    setSlots([]);
    setSelectedSlot(null);
    setReason("");
    setError("");
    setLoading(false);
  }

  function changePage(nextPage: number) {
    if (
      submitting ||
      nextPage < 0 ||
      nextPage > 12
    ) return;

    requestId.current += 1;

    setSlots([]);
    setSelectedSlot(null);
    setLoading(true);
    setError("");
    setPage(nextPage);
  }

  async function confirmRescheduling() {
    if (
      submitLock.current ||
      loading ||
      !selectedSlot ||
      !reason.trim() ||
      reason.length > 500 ||
      Date.parse(appointment.startAt) <= Date.now() ||
      !slots.some(
        (slot) =>
          slot.staffId === selectedSlot.staffId &&
          slot.startAt === selectedSlot.startAt &&
          slot.endAt === selectedSlot.endAt
      )
    ) return;

    submitLock.current = true;
    setSubmitting(true);
    setError("");

    try {
      const result =
        await rescheduleAppointmentAction({
          appointmentId: appointment.id,
          expectedVersion: appointment.version,
          startAt: selectedSlot.startAt,
          reason: reason.trim(),
        });

      if (result.success) {
        setSuccess(true);
        setOpen(false);
        router.refresh();
      } else {
        setError(result.error);
      }
    } catch {
      setError(
        "Unable to confirm the request. Refresh your appointment history before trying again."
      );
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  }

  if (success) {
    return (
      <div
        role="status"
        className="mt-3 rounded-xl border border-green-500/30 bg-green-500/10 p-3 text-sm text-green-300"
      >
        Your appointment has been rescheduled.
      </div>
    );
  }

  if (
    appointment.status !== "scheduled" ||
    appointment.rescheduledToId ||
    !now ||
    Date.parse(appointment.startAt) <= now
  ) {
    return null;
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={openPanel}
        className="mt-3 rounded-lg border border-white/15 px-4 py-2 text-sm font-semibold text-white transition hover:border-primary/60 hover:bg-primary/10"
      >
        Reschedule Appointment
      </button>
    );
  }

  const rangeStart =
    anchor + page * PAGE_DAYS * DAY;

  const rangeEnd = Math.min(
    rangeStart + PAGE_DAYS * DAY,
    anchor + 90 * DAY
  );

  const dateFormatter = new Intl.DateTimeFormat(
    "en-US",
    {
      month: "short",
      day: "numeric",
      year: "numeric",
    }
  );

  return (
    <div className="mt-4 space-y-5 rounded-xl border border-white/10 bg-white/[0.02] p-4">

      <div>
        <h3 className="font-semibold text-white">
          Reschedule Your Appointment
        </h3>

        <p className="mt-2 text-sm text-gray-400">
          Your coaching manager, topic and
          appointment duration will remain the same.
        </p>
      </div>

      <div className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm text-gray-300">
        Your original appointment remains reserved
        until your replacement is confirmed.
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">

        <button
          type="button"
          disabled={page === 0 || submitting}
          onClick={() => changePage(page - 1)}
          className="rounded-lg border border-white/10 px-3 py-2 text-xs text-white disabled:opacity-30"
        >
          Previous
        </button>

        <span className="text-center text-xs text-gray-400">
          {dateFormatter.format(new Date(rangeStart))}
          {" to "}
          {dateFormatter.format(new Date(rangeEnd - 1))}
        </span>

        <button
          type="button"
          disabled={page >= 12 || submitting}
          onClick={() => changePage(page + 1)}
          className="rounded-lg border border-white/10 px-3 py-2 text-xs text-white disabled:opacity-30"
        >
          Next
        </button>

      </div>

      <AppointmentSelector
        key={page}
        mode="rescheduling"
        slots={slots}
        selectedSlot={selectedSlot}
        onSelectSlot={(slot) => {
          setSelectedSlot(slot);
          setError("");
        }}
        loading={loading}
        disabled={submitting}
      />

      {selectedSlot && (
        <div className="space-y-2">

          <label
            htmlFor={`reschedule-reason-${appointment.id}`}
            className="block text-sm font-semibold text-gray-300"
          >
            Reason for rescheduling
          </label>

          <textarea
            id={`reschedule-reason-${appointment.id}`}
            value={reason}
            onChange={(event) =>
              setReason(event.target.value)
            }
            maxLength={500}
            rows={3}
            disabled={submitting}
            placeholder="Please explain why you need to move your appointment."
            className="w-full rounded-lg border border-white/10 bg-black/20 p-3 text-sm text-white placeholder:text-gray-500"
          />

          <p className="text-right text-xs text-gray-500">
            {reason.length}/500
          </p>

          <p className="text-xs text-gray-500">
            Your management team can review this reason.
          </p>

        </div>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-300"
        >
          {error}
        </p>
      )}

      <div className="flex flex-wrap gap-2">

        <button
          type="button"
          disabled={
            submitting ||
            loading ||
            !selectedSlot ||
            !reason.trim()
          }
          onClick={confirmRescheduling}
          className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
        >
          {submitting
            ? "Confirming..."
            : "Confirm Rescheduling"}
        </button>

        <button
          type="button"
          disabled={submitting}
          onClick={closePanel}
          className="rounded-lg border border-white/10 px-4 py-2 text-sm text-gray-300 disabled:opacity-40"
        >
          Keep Original Appointment
        </button>

      </div>

    </div>
  );
}
