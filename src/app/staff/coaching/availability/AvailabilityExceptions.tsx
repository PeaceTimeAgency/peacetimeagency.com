
"use client";

import { useState } from "react";

import type {
  AvailabilityException,
} from "@/lib/coaching/types";

interface Props {
  value: AvailabilityException[];
  onChange: (value: AvailabilityException[]) => void;
  disabled?: boolean;
}

const INPUT_CLASS =
  "mt-2 w-full rounded-xl border border-white/10 bg-[#08090e] px-3 py-3 text-sm text-white disabled:opacity-50";

export default function AvailabilityExceptions({
  value,
  onChange,
  disabled = false,
}: Props) {
  const [type, setType] = useState<
    "unavailable" | "available"
  >("unavailable");

  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");

  const browserTimeZone =
    Intl.DateTimeFormat().resolvedOptions().timeZone;

  function parseLocalDate(input: string): number {
    const match = input.match(
      /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/
    );

    if (!match) {
      throw new Error("Select a valid date and time.");
    }

    const [, y, m, d, h, min] = match;

    const date = new Date(
      Number(y),
      Number(m) - 1,
      Number(d),
      Number(h),
      Number(min),
      0,
      0
    );

    if (
      !Number.isFinite(date.getTime()) ||
      date.getFullYear() !== Number(y) ||
      date.getMonth() !== Number(m) - 1 ||
      date.getDate() !== Number(d) ||
      date.getHours() !== Number(h) ||
      date.getMinutes() !== Number(min)
    ) {
      throw new Error(
        "This local time is invalid. Select another time."
      );
    }

    const timestamp = date.getTime();

    // Reject repeated local times around clock changes.
    for (
      let offset = 15;
      offset <= 180;
      offset += 15
    ) {
      for (const direction of [-1, 1]) {
        const other = new Date(
          timestamp + direction * offset * 60000
        );

        if (
          other.getFullYear() === date.getFullYear() &&
          other.getMonth() === date.getMonth() &&
          other.getDate() === date.getDate() &&
          other.getHours() === date.getHours() &&
          other.getMinutes() === date.getMinutes()
        ) {
          throw new Error(
            "This time occurs twice due to a clock change. Select another time."
          );
        }
      }
    }

    return timestamp;
  }

  function addException() {
    if (disabled) return;

    setError("");

    if (value.length >= 100) {
      setError("Maximum availability exceptions reached.");
      return;
    }

    if (!start || !end) {
      setError("Select both a start and end date.");
      return;
    }

    try {
      const startTime = parseLocalDate(start);
      const endTime = parseLocalDate(end);

      if (endTime <= startTime) {
        throw new Error(
          "End time must be after start time."
        );
      }

      if (endTime <= Date.now()) {
        throw new Error(
          "The exception must end in the future."
        );
      }

      if (endTime - startTime > 366 * 86400000) {
        throw new Error(
          "Exceptions cannot exceed 366 days."
        );
      }

      onChange([
        ...value,
        {
          id: crypto.randomUUID(),
          type,
          startAt: new Date(startTime).toISOString(),
          endAt: new Date(endTime).toISOString(),
          ...(reason.trim()
            ? { reason: reason.trim() }
            : {}),
        },
      ]);

      setStart("");
      setEnd("");
      setReason("");
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Unable to add availability exception."
      );
    }
  }

  function removeException(id: string) {
    if (disabled) return;

    onChange(
      value.filter((exception) => exception.id !== id)
    );
  }

  function formatDate(timestamp: string) {
    return new Date(timestamp).toLocaleString(
      "en-US",
      {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: browserTimeZone,
      }
    );
  }

  const sortedExceptions = [...value].sort(
    (a, b) =>
      Date.parse(a.startAt) - Date.parse(b.startAt)
  );

  return (
    <section className="rounded-2xl border border-white/10 bg-[#11141d] p-5 sm:p-6">

      <h2 className="text-xl font-semibold">
        Vacation &amp; Custom Availability
      </h2>

      <p className="mt-2 text-sm text-gray-400">
        Temporarily block coaching hours or add
        additional availability without changing
        your recurring weekly schedule.
      </p>

      <div className="mt-5 rounded-xl border border-primary/20 bg-primary/5 p-4 text-xs leading-relaxed text-gray-300">
        Dates and times in this section use your
        device&apos;s local time zone:{" "}
        <strong>{browserTimeZone}</strong>.
        Unavailable periods will take priority over
        additional availability.
      </div>

      <div className="mt-6 space-y-4">

        <label className="block">
          <span className="text-sm font-semibold">
            Exception Type
          </span>

          <select
            value={type}
            disabled={disabled}
            onChange={(event) =>
              setType(
                event.target.value as
                  "unavailable" | "available"
              )
            }
            className={INPUT_CLASS}
          >
            <option value="unavailable">
              Block Time / Vacation
            </option>

            <option value="available">
              Additional Coaching Hours
            </option>
          </select>
        </label>

        <div className="grid gap-4 sm:grid-cols-2">

          <label className="block">
            <span className="text-sm font-semibold">
              Start Date &amp; Time
            </span>

            <input
              type="datetime-local"
              value={start}
              disabled={disabled}
              onChange={(event) =>
                setStart(event.target.value)
              }
              className={INPUT_CLASS}
            />
          </label>

          <label className="block">
            <span className="text-sm font-semibold">
              End Date &amp; Time
            </span>

            <input
              type="datetime-local"
              value={end}
              disabled={disabled}
              onChange={(event) =>
                setEnd(event.target.value)
              }
              className={INPUT_CLASS}
            />
          </label>

        </div>

        <label className="block">
          <span className="text-sm font-semibold">
            Private Reason (Optional)
          </span>

          <input
            type="text"
            value={reason}
            maxLength={250}
            disabled={disabled}
            placeholder="Vacation, family event, extra coaching hours..."
            onChange={(event) =>
              setReason(event.target.value)
            }
            className={INPUT_CLASS}
          />
        </label>

        {error && (
          <p
            role="alert"
            className="text-sm text-red-400"
          >
            {error}
          </p>
        )}

        <button
          type="button"
          disabled={disabled || value.length >= 100}
          onClick={addException}
          className="rounded-xl border border-primary/30 bg-primary/10 px-5 py-3 text-sm font-semibold text-primary transition-colors hover:bg-primary/20 disabled:opacity-50"
        >
          + Add Availability Exception
        </button>

      </div>

      <div className="mt-8 border-t border-white/10 pt-6">

        <h3 className="font-semibold">
          Configured Exceptions
        </h3>

        {sortedExceptions.length === 0 && (
          <p className="mt-3 text-sm text-gray-500">
            No availability exceptions configured.
          </p>
        )}

        <div className="mt-4 space-y-3">

          {sortedExceptions.map((exception) => (
            <div
              key={exception.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/10 bg-white/5 p-4"
            >

              <div>
                <span
                  className={
                    exception.type === "unavailable"
                      ? "text-xs font-semibold text-red-400"
                      : "text-xs font-semibold text-green-400"
                  }
                >
                  {exception.type === "unavailable"
                    ? "Unavailable"
                    : "Additional Availability"}
                </span>

                <p className="mt-2 text-sm font-medium">
                  {formatDate(exception.startAt)}
                </p>

                <p className="mt-1 text-xs text-gray-400">
                  Until {formatDate(exception.endAt)}
                </p>

                {exception.reason && (
                  <p className="mt-2 break-words text-xs text-gray-500">
                    {exception.reason}
                  </p>
                )}
              </div>

              <button
                type="button"
                disabled={disabled}
                onClick={() =>
                  removeException(exception.id)
                }
                className="rounded-lg px-3 py-2 text-sm text-red-400 hover:bg-red-500/10 disabled:opacity-50"
              >
                Remove
              </button>

            </div>
          ))}

        </div>

        <p className="mt-4 text-xs text-gray-500">
          {value.length} of 100 exceptions used.
        </p>

      </div>

    </section>
  );
}
