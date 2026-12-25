
"use client";

import {
  useEffect,
  useMemo,
  useState,
} from "react";

import type {
  AvailableCoachingSlot,
} from "@/lib/coaching/types";

interface Props {
  slots: AvailableCoachingSlot[];
  selectedSlot: AvailableCoachingSlot | null;
  onSelectSlot: (
    slot: AvailableCoachingSlot
  ) => void;
  loading?: boolean;
  disabled?: boolean;
  
  mode?: "booking" | "rescheduling";

}

function getDateKey(
  timestamp: string,
  timeZone: string
) {
  const parts = new Intl.DateTimeFormat(
    "en-US",
    {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }
  ).formatToParts(
    new Date(timestamp)
  );

  const year = parts.find(
    (part) => part.type === "year"
  )?.value;

  const month = parts.find(
    (part) => part.type === "month"
  )?.value;

  const day = parts.find(
    (part) => part.type === "day"
  )?.value;

  return `${year}-${month}-${day}`;
}

export default function AppointmentSelector({
  slots,
  selectedSlot,
  onSelectSlot,

  loading = false,
  disabled = false,
  mode = "booking",
}: Props) {

  const [timeZone, setTimeZone] =
    useState<string | null>(null);

  const [selectedDate, setSelectedDate] =
    useState("");

  useEffect(() => {
    setTimeZone(
      Intl.DateTimeFormat()
        .resolvedOptions()
        .timeZone || "UTC"
    );
  }, []);

  const groupedSlots = useMemo(() => {
    const groups = new Map<
      string,
      AvailableCoachingSlot[]
    >();

    if (!timeZone) return groups;

    const sorted = [...slots].sort(
      (first, second) =>
        Date.parse(first.startAt) -
        Date.parse(second.startAt)
    );

    for (const slot of sorted) {
      const dateKey = getDateKey(
        slot.startAt,
        timeZone
      );

      const existing =
        groups.get(dateKey) ?? [];

      existing.push(slot);

      groups.set(dateKey, existing);
    }

    return groups;
  }, [slots, timeZone]);

  const availableDates = [
    ...groupedSlots.keys(),
  ];

  const selectedSlotDate =
    selectedSlot && timeZone
      ? getDateKey(
          selectedSlot.startAt,
          timeZone
        )
      : "";

  const activeDate =
    groupedSlots.has(selectedDate)
      ? selectedDate
      : groupedSlots.has(selectedSlotDate)
        ? selectedSlotDate
        : availableDates[0] ?? "";

  const dailySlots =
    groupedSlots.get(activeDate) ?? [];

  function formatDate(
    timestamp: string
  ) {
    return new Intl.DateTimeFormat(
      "en-US",
      {
        timeZone: timeZone ?? "UTC",
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
      }
    ).format(
      new Date(timestamp)
    );
  }

  function formatTime(
    timestamp: string
  ) {
    return new Intl.DateTimeFormat(
      "en-US",
      {
        timeZone: timeZone ?? "UTC",
        hour: "numeric",
        minute: "2-digit",
        timeZoneName: "short",
      }
    ).format(
      new Date(timestamp)
    );
  }

  if (loading || !timeZone) {
    return (
      <div
        role="status"
        className="rounded-xl border border-white/10 bg-white/[0.02] p-6 text-center"
      >
        <p className="animate-pulse text-sm text-gray-400">
          Loading available appointment times...
        </p>
      </div>
    );
  }

  if (slots.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-white/10 p-6 text-center">

        <p className="font-medium text-gray-300">
          No appointments available
        </p>

        <p className="mt-2 text-sm leading-relaxed text-gray-500">

{mode === "rescheduling"
  ? "Try another date range."
  : "Try another appointment duration, manager or date range."}

        </p>

      </div>
    );
  }

  return (
    <div className="space-y-5">

      <div>

        <h3 className="text-sm font-semibold text-gray-300">
        
{mode === "rescheduling"
  ? "Choose a Replacement Date"
  : "3. Choose an Appointment Date"}

        </h3>

        <p className="mt-2 text-xs leading-relaxed text-gray-500">
          All appointment times are displayed
          in your device&apos;s local time zone.
        </p>

        <p className="mt-1 text-xs text-primary">
          {timeZone}
        </p>

      </div>

      <div className="flex gap-2 overflow-x-auto pb-2">

        {availableDates.map((dateKey) => {
          const dateSlots =
            groupedSlots.get(dateKey) ?? [];

          const first = new Date(
            dateSlots[0].startAt
          );

          const selected =
            activeDate === dateKey;

          const weekday =
            new Intl.DateTimeFormat(
              "en-US",
              {
                timeZone,
                weekday: "short",
              }
            ).format(first);

          const day =
            new Intl.DateTimeFormat(
              "en-US",
              {
                timeZone,
                day: "numeric",
              }
            ).format(first);

          const month =
            new Intl.DateTimeFormat(
              "en-US",
              {
                timeZone,
                month: "short",
              }
            ).format(first);

          return (
            <button
              key={dateKey}
              type="button"
              disabled={disabled}
              aria-pressed={selected}
              aria-label={
                formatDate(
                  dateSlots[0].startAt
                ) +
                `, ${dateSlots.length} available start times`
              }
              onClick={() =>
                setSelectedDate(dateKey)
              }
              className={
                "min-w-[76px] shrink-0 rounded-xl border px-3 py-3 text-center transition-colors disabled:opacity-50 " +
                (selected
                  ? "border-primary/60 bg-primary/10"
                  : "border-white/10 bg-white/[0.02] hover:bg-white/5")
              }
            >

              <span className="block text-xs text-gray-400">
                {weekday}
              </span>

              <span className="my-1 block text-xl font-bold text-white">
                {day}
              </span>

              <span className="block text-xs text-gray-400">
                {month}
              </span>

              <span className="mt-2 block text-[10px] text-green-400">
                {dateSlots.length} times
              </span>

            </button>
          );
        })}

      </div>

      {dailySlots.length > 0 && (
        <div>

          <h3 className="text-sm font-semibold text-gray-300">
         
{mode === "rescheduling"
  ? "Choose a Replacement Time"
  : "4. Choose an Appointment Time"}

          </h3>

          <p className="mb-4 mt-2 text-xs text-gray-500">
            {formatDate(
              dailySlots[0].startAt
            )}
          </p>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">

            {dailySlots.map((slot) => {
              const selected =
                selectedSlot?.staffId ===
                  slot.staffId &&
                selectedSlot?.startAt ===
                  slot.startAt &&
                selectedSlot?.durationMinutes ===
                  slot.durationMinutes;

              return (
                <button
                  key={
                    slot.staffId +
                    ":" +
                    slot.startAt
                  }
                  type="button"
                  disabled={disabled}
                  aria-pressed={selected}
                  onClick={() =>
                    onSelectSlot(slot)
                  }
                  className={
                    "rounded-xl border px-2 py-3 text-center transition-colors disabled:opacity-50 " +
                    (selected
                      ? "border-primary/60 bg-primary/10 text-white"
                      : "border-white/10 bg-white/[0.02] text-gray-300 hover:border-white/25 hover:bg-white/5")
                  }
                >

                  <span className="block text-sm font-semibold">
                    {formatTime(slot.startAt)}
                  </span>

                  <span className="mt-1 block text-xs text-gray-500">
                    {slot.durationMinutes} min
                  </span>

                </button>
              );
            })}

          </div>

        </div>
      )}

      {selectedSlot && (
        <div className="rounded-xl border border-primary/30 bg-primary/5 p-4">

          <p className="text-xs font-semibold uppercase tracking-wider text-primary">
            Selected Appointment
          </p>

          <p className="mt-2 font-semibold text-white">
            {formatDate(
              selectedSlot.startAt
            )}
          </p>

          <p className="mt-1 text-sm text-gray-300">
            {formatTime(
              selectedSlot.startAt
            )}{" "}
            to{" "}
            {formatTime(
              selectedSlot.endAt
            )}
          </p>

          <p className="mt-2 text-xs text-gray-500">

{mode === "rescheduling"
  ? "Your original appointment remains reserved until your replacement is confirmed."
  : "Your appointment is not reserved until booking is confirmed."}

          </p>

        </div>
      )}

    </div>
  );
}
