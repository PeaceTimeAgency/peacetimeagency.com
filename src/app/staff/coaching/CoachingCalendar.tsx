
"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import AppointmentControls from "./AppointmentControls";
import StaffRescheduling from "./StaffRescheduling";
import type {
  StaffAppointmentCalendar,
  StaffAppointmentSummary,
} from "@/lib/coaching/staff-appointments";

interface Props {
  calendar: StaffAppointmentCalendar;
  month: string;
}

const TIME_ZONE = "America/Chicago";

const WEEKDAYS = [
  "Sun", "Mon", "Tue", "Wed",
  "Thu", "Fri", "Sat",
];

const STATUS_LABELS = {
  rescheduled: "Rescheduled",
  scheduled: "Scheduled",
  completed: "Completed",
  cancelled: "Cancelled",
  no_show: "Missed",
} as const;

const STATUS_STYLES = {
  rescheduled: "bg-amber-500/15 text-amber-300",
  scheduled: "bg-blue-500/15 text-blue-300",
  completed: "bg-green-500/15 text-green-300",
  cancelled: "bg-gray-500/15 text-gray-400",
  no_show: "bg-red-500/15 text-red-300",
} as const;

function displayStatus(appointment: StaffAppointmentSummary) {
  return appointment.rescheduledToId ? "rescheduled" : appointment.status;
}

function formatTimestamp(timestamp: string) {
  if (!Number.isFinite(Date.parse(timestamp))) return "Unavailable";
  return `${formatDay(dateKey(timestamp))}, ${formatTime(timestamp)}`;
}

function dateKey(timestamp: string) {
  const parts = new Intl.DateTimeFormat(
    "en-US",
    {
      timeZone: TIME_ZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }
  ).formatToParts(new Date(timestamp));

  const get = (type: string) =>
    parts.find(
      (part) => part.type === type
    )?.value;

  return `${get("year")}-${get("month")}-${get("day")}`;
}

function formatTime(timestamp: string) {
  return new Intl.DateTimeFormat(
    "en-US",
    {
      timeZone: TIME_ZONE,
      hour: "numeric",
      minute: "2-digit",
      timeZoneName: "short",
    }
  ).format(new Date(timestamp));
}

function formatDay(day: string) {
  return new Intl.DateTimeFormat(
    "en-US",
    {
      timeZone: "UTC",
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    }
  ).format(
    new Date(`${day}T12:00:00Z`)
  );
}

function AppointmentCard({
  appointment,
}: {
  appointment: StaffAppointmentSummary;
}) {
  const [topic, ...details] =
    appointment.topic.split("\n\n");

  return (
    <article className="space-y-4 rounded-xl border border-white/10 bg-[#11141d] p-4">

      <div className="flex flex-wrap items-start justify-between gap-2">

        <div className="min-w-0">

          <h4 className="break-words font-semibold text-white">
            @{appointment.creatorUsername}
          </h4>

          <p className="mt-1 text-xs text-gray-500">
            {appointment.managementGroup}
          </p>

        </div>

        <span
          className={
            "rounded-full px-2.5 py-1 text-xs " +
            STATUS_STYLES[displayStatus(appointment)]
          }
        >
          {STATUS_LABELS[displayStatus(appointment)]}
        </span>

      </div>

      {appointment.requiresAssignmentReview && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4">
          <p className="text-sm font-semibold text-amber-300">
            Leadership Review Required
          </p>

          <p className="mt-2 text-sm text-gray-300">
            {appointment.assignmentReviewReason}
          </p>

          <p className="mt-2 text-xs text-gray-400">
            Review this appointment before proceeding.
            No automatic cancellation or reassignment has occurred.
          </p>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">

        <div>
          <p className="text-xs text-gray-500">
            Coaching Manager
          </p>
          <p className="mt-1 text-sm text-white">
            {appointment.managerName}
          </p>
        </div>

        <div>
          <p className="text-xs text-gray-500">
            Appointment Time
          </p>
          <p className="mt-1 text-sm text-white">
            {formatTime(appointment.startAt)}
            {" to "}
            {formatTime(appointment.endAt)}
          </p>
          <p className="mt-1 text-xs text-gray-500">
            {appointment.durationMinutes} minutes
          </p>
        </div>

      </div>

      <div className="rounded-lg border border-white/5 bg-black/20 p-3">

        <p className="text-xs text-gray-500">
          Coaching Topic
        </p>

        <p className="mt-1 break-words text-sm font-medium text-gray-200">
          {topic}
        </p>

        {details.length > 0 && (
          <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-gray-400">
            {details.join("\n\n")}
          </p>
        )}

      </div>

      {appointment.rescheduledFromId && (
        <div className="rounded-lg border border-blue-500/20 bg-blue-500/5 p-3 text-xs text-gray-400">
          <p className="font-semibold text-blue-300">Replacement Appointment</p>
          <p className="mt-2 break-all">Previous reference: {appointment.rescheduledFromId}</p>
        </div>
      )}

      {appointment.rescheduledToId ? (
        <div className="space-y-2 rounded-lg border border-amber-500/20 bg-amber-500/5 p-3 text-xs text-gray-400">
          <p className="font-semibold text-amber-300">Rescheduling Details</p>
          <p>Initiated by: {appointment.rescheduledByRole === "creator" ? "Creator" : appointment.rescheduledByRole === "staff" ? "Management" : "Not recorded"}</p>
          {appointment.rescheduledAt && <p>Changed on: {formatTimestamp(appointment.rescheduledAt)}</p>}
          {appointment.reschedulingReason && <p className="whitespace-pre-wrap break-words">Reason: {appointment.reschedulingReason}</p>}
          <p className="break-all">Replacement reference: {appointment.rescheduledToId}</p>
        </div>
      ) : appointment.status === "cancelled" ? (
        <div className="space-y-2 rounded-lg border border-white/10 bg-black/20 p-3 text-xs text-gray-400">
          <p className="font-semibold text-gray-300">Cancellation Details</p>
          {appointment.cancelledAt && <p>Cancelled on: {formatTimestamp(appointment.cancelledAt)}</p>}
          <p className="whitespace-pre-wrap break-words">Reason: {appointment.cancellationReason || "Not recorded"}</p>
        </div>
      ) : appointment.status === "completed" && appointment.completedAt ? (
        <p className="text-xs text-green-300">Completed on: {formatTimestamp(appointment.completedAt)}</p>
      ) : null}

      <p className="break-all font-mono text-[10px] text-gray-500">Appointment reference: {appointment.id}</p>

      <Link
        href={`/staff/analytics/${encodeURIComponent(
          appointment.tiktokCreatorId
        )}`}
        prefetch={false}
        className="inline-flex rounded-lg border border-primary/20 bg-primary/10 px-4 py-2 text-xs font-semibold text-primary transition-colors hover:bg-primary/20"
      >
        View Creator Analytics
      </Link>
<AppointmentControls
  key={`${appointment.id}:${appointment.version}`}
  appointment={appointment}
/>
  <StaffRescheduling
  key={`reschedule-${appointment.id}:${appointment.version}`}
  appointment={appointment}
/>

    </article>
  );
}

export default function CoachingCalendar({
  calendar,
  month,
}: Props) {
  const [managerFilter, setManagerFilter] =
    useState("all");

  const [statusFilter, setStatusFilter] =
    useState("all");

  const [selectedDate, setSelectedDate] =
    useState("");

  const [year, monthNumber] =
    month.split("-").map(Number);

  const firstDay = new Date(
    Date.UTC(year, monthNumber - 1, 1)
  );

  const daysInMonth = new Date(
    Date.UTC(year, monthNumber, 0)
  ).getUTCDate();

  const offset = firstDay.getUTCDay();

  const monthLabel =
    new Intl.DateTimeFormat("en-US", {
      timeZone: "UTC",
      month: "long",
      year: "numeric",
    }).format(firstDay);

  const previousMonth = new Date(
    Date.UTC(year, monthNumber - 2, 1)
  ).toISOString().slice(0, 7);

  const nextMonth = new Date(
    Date.UTC(year, monthNumber, 1)
  ).toISOString().slice(0, 7);

  const managers = useMemo(() => {
    const names = new Map<string, string>();

    for (const appointment of calendar.appointments) {
      names.set(
        appointment.staffId,
        appointment.managerName
      );
    }

    return [...names.entries()].sort(
      (a, b) => a[1].localeCompare(b[1])
    );
  }, [calendar.appointments]);

  const monthlyAppointments = useMemo(
    () =>
      calendar.appointments.filter(
        (appointment) =>
          dateKey(appointment.startAt)
            .startsWith(`${month}-`)
      ),
    [calendar.appointments, month]
  );

  const reviewAppointments = useMemo(
    () =>
      monthlyAppointments.filter(
        (appointment) =>
          appointment.requiresAssignmentReview
      ),
    [monthlyAppointments]
  );

  const filteredAppointments =
    useMemo(
      () =>
        monthlyAppointments.filter(
          (appointment) =>
            (
              managerFilter === "all" ||
              appointment.staffId === managerFilter
            ) &&
            (
              statusFilter === "all" ||
              displayStatus(appointment) === statusFilter
            )
        ),
      [
        monthlyAppointments,
        managerFilter,
        statusFilter,
      ]
    );

  const grouped = useMemo(() => {
    const groups = new Map<
      string,
      StaffAppointmentSummary[]
    >();

    for (const appointment of filteredAppointments) {
      const key = dateKey(
        appointment.startAt
      );

      const existing =
        groups.get(key) ?? [];

      existing.push(appointment);

      groups.set(key, existing);
    }

    return groups;
  }, [filteredAppointments]);

  const activeDate =
    selectedDate.startsWith(`${month}-`)
      ? selectedDate
      : [...grouped.keys()].sort()[0] ??
        `${month}-01`;

  const dailyAppointments =
    grouped.get(activeDate) ?? [];

  const stats = [
    {
      label: "Appointment Records",
      count: filteredAppointments.length,
      color: "text-white",
    },
    {
      label: "Scheduled",
      count: filteredAppointments.filter(
        (a) => displayStatus(a) === "scheduled"
      ).length,
      color: "text-blue-300",
    },
    {
      label: "Completed",
      count: filteredAppointments.filter(
        (a) => displayStatus(a) === "completed"
      ).length,
      color: "text-green-300",
    },
    {
      label: "Cancelled",
      count: filteredAppointments.filter((a) => displayStatus(a) === "cancelled").length,
      color: "text-gray-400",
    },
    {
      label: "Missed",
      count: filteredAppointments.filter((a) => displayStatus(a) === "no_show").length,
      color: "text-red-300",
    },
    {
      label: "Rescheduled",
      count: filteredAppointments.filter((a) => displayStatus(a) === "rescheduled").length,
      color: "text-amber-300",
    },
  ];

  return (
    <div className="space-y-6">

      {reviewAppointments.length > 0 && (
        <section className="space-y-4 rounded-2xl border border-amber-500/30 bg-[#11141d] p-5">

          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-bold text-amber-300">
              Coaching Appointments Requiring Review
            </h2>

            <span className="rounded-full bg-amber-500/15 px-3 py-1 text-sm font-semibold text-amber-300">
              {reviewAppointments.length} requiring review
            </span>
          </div>

          <p className="text-sm text-gray-400">
            Scheduled appointments affected by current
            creator assignments, roster membership or staff access.
            Showing appointments for {monthLabel}.
          </p>

          <div className="space-y-3">
            {reviewAppointments.map((appointment) => (
              <div
                key={appointment.id}
                className="rounded-xl border border-white/10 bg-black/20 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">

                  <div className="min-w-0">
                    <p className="break-words font-semibold text-white">
                      @{appointment.creatorUsername}
                    </p>

                    <p className="mt-1 text-sm text-gray-400">
                      Original coach: {appointment.managerName}
                    </p>

                    <p className="mt-1 text-sm text-gray-400">
                      {formatTimestamp(appointment.startAt)}
                    </p>

                    <p className="mt-2 text-sm text-amber-300">
                      {appointment.assignmentReviewReason}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setManagerFilter("all");
                      setStatusFilter("all");
                      setSelectedDate(dateKey(appointment.startAt));
                      document.getElementById(
                        "coaching-daily-appointments"
                      )?.scrollIntoView({
                        behavior: "smooth",
                        block: "start",
                      });
                    }}
                    className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/20"
                  >
                    Review Appointment
                  </button>

                </div>
              </div>
            ))}
          </div>

          <p className="text-xs text-gray-500">
            Review flags clear when the underlying conflict
            is resolved or the appointment is no longer scheduled.
            Existing appointment records remain intact.
          </p>

        </section>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">

        {stats.map((stat) => (
          <div
            key={stat.label}
            className="rounded-xl border border-white/10 bg-[#11141d] p-4"
          >
            <p className="text-xs text-gray-400">
              {stat.label}
            </p>
            <p className={`mt-2 text-2xl font-bold ${stat.color}`}>
              {stat.count}
            </p>
          </div>
        ))}

      </div>

      <div className="rounded-2xl border border-white/10 bg-[#11141d] p-4 sm:p-6">

        <div className="flex flex-wrap items-center justify-between gap-3">

          <h2 className="text-xl font-bold text-white">
            {monthLabel}
          </h2>

          <div className="flex gap-2">

            <Link
              href={`/staff/coaching?month=${previousMonth}`}
              prefetch={false}
              className="rounded-lg border border-white/10 px-3 py-2 text-sm text-gray-300 hover:bg-white/5"
            >
              &larr; Previous
            </Link>

            <Link
              href={`/staff/coaching?month=${nextMonth}`}
              prefetch={false}
              className="rounded-lg border border-white/10 px-3 py-2 text-sm text-gray-300 hover:bg-white/5"
            >
              Next &rarr;
            </Link>

          </div>

        </div>

        <div className="my-5 grid gap-3 sm:grid-cols-2">

          {calendar.agencyWide && (
            <label className="space-y-2">

              <span className="block text-xs text-gray-400">
                Coaching Manager
              </span>

              <select
                value={managerFilter}
                onChange={(event) =>
                  setManagerFilter(event.target.value)
                }
                className="w-full rounded-lg border border-white/10 bg-[#08090e] px-3 py-2.5 text-sm text-white"
              >
                <option value="all">
                  All Managers
                </option>

                {managers.map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>

            </label>
          )}

          <label className="space-y-2">

            <span className="block text-xs text-gray-400">
              Appointment Status
            </span>

            <select
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(event.target.value)
              }
              className="w-full rounded-lg border border-white/10 bg-[#08090e] px-3 py-2.5 text-sm text-white"
            >
              <option value="all">
                All Statuses
              </option>
              <option value="scheduled">
                Scheduled
              </option>
              <option value="completed">
                Completed
              </option>
              <option value="cancelled">
                Cancelled
              </option>
              <option value="rescheduled">
                Rescheduled
              </option>
              <option value="no_show">
                Missed
              </option>
            </select>

          </label>

        </div>

        <p className="mb-4 text-xs text-gray-500">
          Calendar time zone: America/Chicago
        </p>

        <div className="grid grid-cols-7 gap-1 sm:gap-2">

          {WEEKDAYS.map((weekday) => (
            <div
              key={weekday}
              className="py-2 text-center text-[10px] font-semibold text-gray-500 sm:text-xs"
            >
              {weekday}
            </div>
          ))}

          {Array.from(
            { length: offset },
            (_, index) => (
              <div
                key={`empty-${index}`}
                aria-hidden="true"
              />
            )
          )}

          {Array.from(
            { length: daysInMonth },
            (_, index) => {

              const day = index + 1;

              const key =
                `${month}-${String(day).padStart(2, "0")}`;

              const appointments =
                grouped.get(key) ?? [];

              const selected =
                activeDate === key;

              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={selected}
                  aria-label={`${formatDay(key)}, ${appointments.length} appointments`}
                  onClick={() =>
                    setSelectedDate(key)
                  }
                  className={
                    "flex min-h-[64px] min-w-0 flex-col items-center rounded-lg border p-1.5 transition-colors sm:min-h-[90px] sm:p-2 " +
                    (selected
                      ? "border-primary/60 bg-primary/10"
                      : "border-white/5 bg-white/[0.02] hover:border-white/20")
                  }
                >

                  <span className="text-sm font-semibold text-gray-200">
                    {day}
                  </span>

                  {appointments.length > 0 && (
                    <span className="mt-2 rounded-full bg-primary/15 px-1.5 py-1 text-[10px] font-semibold text-primary">
                      {appointments.length}
                      <span className="hidden sm:inline">
                        {" "}
                        {appointments.length === 1
                          ? "session"
                          : "sessions"}
                      </span>
                    </span>
                  )}

                </button>
              );
            }
          )}

        </div>

      </div>

      <section
        id="coaching-daily-appointments"
        className="scroll-mt-32 space-y-4"
      >

        <div>

          <h2 className="text-xl font-bold text-white">
            {formatDay(activeDate)}
          </h2>

          <p className="mt-1 text-sm text-gray-400">
            {dailyAppointments.length} coaching
            {dailyAppointments.length === 1
              ? " appointment"
              : " appointments"}
          </p>

        </div>

        {dailyAppointments.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/10 p-8 text-center text-sm text-gray-500">
            No matching appointments for this date.
          </div>
        ) : (
          dailyAppointments.map((appointment) => (
            <AppointmentCard
              key={appointment.id}
              appointment={appointment}
            />
          ))
        )}

      </section>

    </div>
  );
}
