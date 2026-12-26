
"use client";

import { useEffect, useState } from "react";
import CreatorCancellation from "./CreatorCancellation";
import CreatorRescheduling from "./CreatorRescheduling";
import type {
  CreatorAppointmentHistory,
  CreatorAppointmentSummary,
} from "@/lib/coaching/creator-appointments";

interface Props {
  appointments: CreatorAppointmentHistory;
}

const STATUS_LABELS = {
  scheduled: "Scheduled",
  completed: "Completed",
  cancelled: "Cancelled",
  no_show: "Missed Appointment",
} as const;

const STATUS_STYLES = {
  scheduled:
    "border-blue-500/20 bg-blue-500/10 text-blue-300",
  completed:
    "border-green-500/20 bg-green-500/10 text-green-300",
  cancelled:
    "border-gray-500/20 bg-gray-500/10 text-gray-400",
  no_show:
    "border-red-500/20 bg-red-500/10 text-red-300",
} as const;

function AppointmentCard({
  appointment,
  timeZone,
}: {
  appointment: CreatorAppointmentSummary;
  timeZone: string;
}) {
  const start = new Date(
    appointment.startAt
  );

  const end = new Date(
    appointment.endAt
  );

  const dateLabel =
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    }).format(start);

  const timeFormatter =
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      hour: "numeric",
      minute: "2-digit",
      timeZoneName: "short",
    });

  const [topic, ...details] =
    appointment.topic.split("\n\n");

  return (
    <article className="space-y-4 rounded-xl border border-white/10 bg-white/[0.02] p-4">

      <div className="flex flex-wrap items-start justify-between gap-2">

        <h4 className="break-words text-sm font-semibold text-white">
          {topic}
        </h4>

        <span
          className={
            "rounded-full border px-2 py-1 text-[10px] font-medium " +
            (appointment.rescheduledToId
              ? "border-amber-500/20 bg-amber-500/10 text-amber-300"
              : STATUS_STYLES[appointment.status])
          }
        >
          {appointment.rescheduledToId
            ? "Rescheduled"
            : STATUS_LABELS[appointment.status]}
        </span>

       
      </div>

      <div>

        <p className="text-xs text-gray-500">
          Coaching Manager
        </p>

        <p className="mt-1 text-sm font-semibold text-white">
          {appointment.managerName}
        </p>

      </div>

      <div className="rounded-lg border border-white/5 bg-black/20 p-3">

        <p className="text-sm font-semibold text-gray-200">
          {dateLabel}
        </p>

        <p className="mt-2 text-xs leading-relaxed text-gray-400">
          {timeFormatter.format(start)}
          {" to "}
          {timeFormatter.format(end)}
        </p>

        <p className="mt-2 text-xs text-gray-500">
          {appointment.durationMinutes} minute session
        </p>

      </div>

      {details.length > 0 && (
        <div>

          <p className="text-xs text-gray-500">
            Your Session Details
          </p>

          <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-gray-300">
            {details.join("\n\n")}
          </p>

        </div>
      )}

      {appointment.status === "scheduled" &&
        end.getTime() <= Date.now() && (
          <p className="text-xs text-gray-500">
            Awaiting management status update.
          </p>
        )}

      <div className="border-t border-white/5 pt-3">

        <p className="text-[10px] uppercase tracking-wider text-gray-600">
          Appointment Reference
        </p>

        <p className="mt-1 break-all font-mono text-[10px] text-gray-500">
          {appointment.id}
        </p>

      </div>

  
      {appointment.rescheduledFromId && (
        <div className="rounded-lg border border-blue-500/20 bg-blue-500/5 p-3">

          <p className="text-xs font-semibold text-blue-300">
            Replacement Appointment
          </p>

          <p className="mt-1 text-xs text-gray-400">
            This session replaces a previous appointment.
          </p>

          <p className="mt-2 break-all font-mono text-[10px] text-gray-500">
            Previous reference: {appointment.rescheduledFromId}
          </p>

        </div>
      )}

      {appointment.rescheduledToId ? (
        <div className="space-y-2 rounded-lg border border-amber-500/20 bg-amber-500/5 p-3">

          <p className="text-xs font-semibold text-amber-300">
            Appointment Rescheduled
          </p>

          <p className="text-xs text-gray-400">
            Rescheduled by:{" "}
            {appointment.rescheduledByRole === "creator"
              ? "Creator"
              : appointment.rescheduledByRole === "staff"
                ? "Management"
                : "Not recorded"}
          </p>

          {appointment.rescheduledAt && (
            <p className="text-xs text-gray-400">
              Changed on:{" "}
              {new Intl.DateTimeFormat("en-US", {
                timeZone,
                dateStyle: "medium",
                timeStyle: "short",
              }).format(
                new Date(appointment.rescheduledAt)
              )}
            </p>
          )}

          {appointment.reschedulingReason && (
            <p className="whitespace-pre-wrap break-words text-sm text-gray-300">
              Reason: {appointment.reschedulingReason}
            </p>
          )}

          <p className="break-all font-mono text-[10px] text-gray-500">
            Replacement reference: {appointment.rescheduledToId}
          </p>

        </div>
      ) : (
        <div className="space-y-2">

          <CreatorRescheduling
            key={`reschedule:${appointment.id}:${appointment.version}`}
            appointment={appointment}
          />

          <CreatorCancellation
            key={`cancel:${appointment.id}:${appointment.version}`}
            appointment={appointment}
          />

        </div>
      )}


    </article>
  );
}

export default function AppointmentHistory({
  appointments,
}: Props) {
  const [tab, setTab] = useState<
    "upcoming" | "history"
  >("upcoming");

  const [timeZone, setTimeZone] =
    useState<string | null>(null);

  useEffect(() => {
    setTimeZone(
      Intl.DateTimeFormat()
        .resolvedOptions()
        .timeZone || "UTC"
    );
  }, []);

  const visibleAppointments =
    appointments[tab];

  return (
    <div className="space-y-4">

      <div className="grid grid-cols-2 gap-2 rounded-xl border border-white/5 bg-black/20 p-1">

        <button
          type="button"
          aria-pressed={tab === "upcoming"}
          onClick={() => setTab("upcoming")}
          className={
            "rounded-lg px-2 py-3 text-xs font-semibold transition-colors " +
            (tab === "upcoming"
              ? "bg-primary/15 text-primary"
              : "text-gray-400 hover:text-white")
          }
        >
          Upcoming ({appointments.upcoming.length})
        </button>

        <button
          type="button"
          aria-pressed={tab === "history"}
          onClick={() => setTab("history")}
          className={
            "rounded-lg px-2 py-3 text-xs font-semibold transition-colors " +
            (tab === "history"
              ? "bg-primary/15 text-primary"
              : "text-gray-400 hover:text-white")
          }
        >
          History ({appointments.history.length})
        </button>

      </div>

      {!timeZone ? (
        <p
          role="status"
          className="py-6 text-center text-sm text-gray-500"
        >
          Loading appointment times...
        </p>
      ) : visibleAppointments.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/10 p-6 text-center">

          <p className="text-sm font-medium text-gray-300">
            {tab === "upcoming"
              ? "No upcoming appointments"
              : "No recent appointment history"}
          </p>

          <p className="mt-2 text-xs leading-relaxed text-gray-500">
            {tab === "upcoming"
              ? "Your confirmed coaching sessions will appear here."
              : "Past coaching sessions from the last 180 days will appear here."}
          </p>

        </div>
      ) : (
        <div className="space-y-3">

          <p className="text-xs text-gray-500">
            Times displayed in {timeZone}
          </p>

          {visibleAppointments.map(
            (appointment) => (
              <AppointmentCard
                key={appointment.id}
                appointment={appointment}
                timeZone={timeZone}
              />
            )
          )}

        </div>
      )}

      <p className="text-xs leading-relaxed text-gray-600">

You can reschedule or cancel upcoming appointments here.
For changes to your coaching manager or session duration,
contact your management team.

      </p>

    </div>
  );
}
