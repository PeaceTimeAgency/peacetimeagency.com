
"use client";

import {
  COACHING_DURATIONS,
  type CoachingDuration,
  type CoachingSchedule,
} from "@/lib/coaching/types";

type Preferences = Pick<
  CoachingSchedule,
  | "enabled"
  | "timeZone"
  | "allowedDurations"
  | "minimumNoticeMinutes"
  | "bookingWindowDays"
  | "bufferMinutes"
>;

interface Props {
  value: Preferences;
  onChange: (value: Preferences) => void;
  disabled?: boolean;
}

const TIME_ZONES = [
  { value: "America/New_York", label: "Eastern Time" },
  { value: "America/Chicago", label: "Central Time" },
  { value: "America/Denver", label: "Mountain Time" },
  { value: "America/Phoenix", label: "Arizona Time" },
  { value: "America/Los_Angeles", label: "Pacific Time" },
  { value: "America/Anchorage", label: "Alaska Time" },
  { value: "Pacific/Honolulu", label: "Hawaii Time" },
  { value: "UTC", label: "Coordinated Universal Time" },
];

const NOTICE_OPTIONS = [
  { value: 0, label: "No minimum notice" },
  { value: 30, label: "30 minutes" },
  { value: 60, label: "1 hour" },
  { value: 120, label: "2 hours" },
  { value: 240, label: "4 hours" },
  { value: 720, label: "12 hours" },
  { value: 1440, label: "24 hours" },
  { value: 2880, label: "48 hours" },
  { value: 4320, label: "3 days" },
  { value: 10080, label: "7 days" },
];

const WINDOW_OPTIONS = [7, 14, 21, 30, 60, 90];

const BUFFER_OPTIONS = [0, 5, 10, 15, 20, 30, 45, 60];

const SELECT_CLASS =
  "mt-2 w-full rounded-xl border border-white/10 bg-[#08090e] px-4 py-3 text-sm text-white disabled:opacity-50";

export default function BookingPreferences({
  value,
  onChange,
  disabled = false,
}: Props) {
  function update<K extends keyof Preferences>(
    field: K,
    nextValue: Preferences[K]
  ) {
    if (disabled) return;

    onChange({
      ...value,
      [field]: nextValue,
    });
  }

  function toggleDuration(duration: CoachingDuration) {
    if (disabled) return;

    const selected =
      value.allowedDurations.includes(duration);

    if (
      selected &&
      value.allowedDurations.length === 1
    ) {
      return;
    }

    const durations = selected
      ? value.allowedDurations.filter(
          (item) => item !== duration
        )
      : [...value.allowedDurations, duration];

    update(
      "allowedDurations",
      durations.sort((a, b) => a - b)
    );
  }

  const invalidNotice =
    value.minimumNoticeMinutes >=
    value.bookingWindowDays * 1440;

  return (
    <section className="rounded-2xl border border-white/10 bg-[#11141d] p-5 sm:p-6">

      <h2 className="text-xl font-semibold">
        Booking Preferences
      </h2>

      <p className="mt-2 text-sm text-gray-400">
        Customize how creators can schedule coaching
        sessions with you.
      </p>

      <div className="mt-6 rounded-xl border border-white/10 bg-white/5 p-4">

        <label className="flex cursor-pointer items-center justify-between gap-4">

          <div>
            <span className="font-semibold">
              Accept Coaching Appointments
            </span>

            <p className="mt-1 text-xs text-gray-400">
              Enable or pause availability for new
              creator bookings.
            </p>
          </div>

          <input
            type="checkbox"
            checked={value.enabled}
            disabled={disabled}
            onChange={(event) =>
              update("enabled", event.target.checked)
            }
            className="h-5 w-5 shrink-0 accent-primary"
          />

        </label>

      </div>

      <div className="mt-6 grid gap-6 sm:grid-cols-2">

        <label className="block">
          <span className="text-sm font-semibold">
            Coaching Time Zone
          </span>

          <select
            value={value.timeZone}
            disabled={disabled}
            onChange={(event) =>
              update("timeZone", event.target.value)
            }
            className={SELECT_CLASS}
          >
            {!TIME_ZONES.some(
              (zone) => zone.value === value.timeZone
            ) && (
              <option value={value.timeZone}>
                {value.timeZone}
              </option>
            )}

            {TIME_ZONES.map((zone) => (
              <option
                key={zone.value}
                value={zone.value}
              >
                {zone.label}
              </option>
            ))}
          </select>

          <p className="mt-2 text-xs text-gray-500">
            Your recurring weekly hours use this time zone.
          </p>
        </label>

        <label className="block">
          <span className="text-sm font-semibold">
            Minimum Advance Notice
          </span>

          <select
            value={value.minimumNoticeMinutes}
            disabled={disabled}
            onChange={(event) =>
              update(
                "minimumNoticeMinutes",
                Number(event.target.value)
              )
            }
            className={SELECT_CLASS}
          >
            {!NOTICE_OPTIONS.some(
              (option) =>
                option.value === value.minimumNoticeMinutes
            ) && (
              <option value={value.minimumNoticeMinutes}>
                {value.minimumNoticeMinutes} minutes
              </option>
            )}

            {NOTICE_OPTIONS.map((option) => (
              <option
                key={option.value}
                value={option.value}
              >
                {option.label}
              </option>
            ))}
          </select>

          <p className="mt-2 text-xs text-gray-500">
            How much notice you need before an appointment.
          </p>
        </label>

        <label className="block">
          <span className="text-sm font-semibold">
            Booking Window
          </span>

          <select
            value={value.bookingWindowDays}
            disabled={disabled}
            onChange={(event) =>
              update(
                "bookingWindowDays",
                Number(event.target.value)
              )
            }
            className={SELECT_CLASS}
          >
            {!WINDOW_OPTIONS.includes(
              value.bookingWindowDays
            ) && (
              <option value={value.bookingWindowDays}>
                {value.bookingWindowDays} days
              </option>
            )}

            {WINDOW_OPTIONS.map((days) => (
              <option key={days} value={days}>
                {days} days
              </option>
            ))}
          </select>

          <p className="mt-2 text-xs text-gray-500">
            How far into the future creators can book.
          </p>
        </label>

        <label className="block">
          <span className="text-sm font-semibold">
            Appointment Buffer
          </span>

          <select
            value={value.bufferMinutes}
            disabled={disabled}
            onChange={(event) =>
              update(
                "bufferMinutes",
                Number(event.target.value)
              )
            }
            className={SELECT_CLASS}
          >
            {!BUFFER_OPTIONS.includes(
              value.bufferMinutes
            ) && (
              <option value={value.bufferMinutes}>
                {value.bufferMinutes} minutes
              </option>
            )}

            {BUFFER_OPTIONS.map((minutes) => (
              <option key={minutes} value={minutes}>
                {minutes === 0
                  ? "No buffer"
                  : `${minutes} minutes`}
              </option>
            ))}
          </select>

          <p className="mt-2 text-xs text-gray-500">
            Reserved time between coaching appointments.
          </p>
        </label>

      </div>

      <div className="mt-6">

        <h3 className="text-sm font-semibold">
          Available Appointment Durations
        </h3>

        <p className="mt-2 text-xs text-gray-500">
          Select the session lengths you want to offer.
          At least one duration must remain enabled.
        </p>

        <div className="mt-3 flex flex-wrap gap-3">

          {COACHING_DURATIONS.map((duration) => {
            const selected =
              value.allowedDurations.includes(duration);

            return (
              <button
                key={duration}
                type="button"
                aria-pressed={selected}
                disabled={
                  disabled ||
                  (
                    selected &&
                    value.allowedDurations.length === 1
                  )
                }
                onClick={() => toggleDuration(duration)}
                className={
                  selected
                    ? "rounded-xl border border-primary/40 bg-primary/10 px-5 py-3 text-sm font-semibold text-primary"
                    : "rounded-xl border border-white/10 bg-white/5 px-5 py-3 text-sm text-gray-400 hover:bg-white/10"
                }
              >
                {duration} minutes
              </button>
            );
          })}

        </div>

      </div>

      {invalidNotice && (
        <div
          role="alert"
          className="mt-6 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300"
        >
          Minimum advance notice must be shorter than
          your booking window.
        </div>
      )}

    </section>
  );
}
