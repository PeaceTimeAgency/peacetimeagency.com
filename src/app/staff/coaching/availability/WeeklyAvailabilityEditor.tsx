
"use client";

import type {
  WeeklyAvailability,
  Weekday,
} from "@/lib/coaching/types";

const DAYS: {
  value: Weekday;
  label: string;
}[] = [
  { value: 1, label: "Monday" },
  { value: 2, label: "Tuesday" },
  { value: 3, label: "Wednesday" },
  { value: 4, label: "Thursday" },
  { value: 5, label: "Friday" },
  { value: 6, label: "Saturday" },
  { value: 0, label: "Sunday" },
];

const TIMES = Array.from(
  { length: 96 },
  (_, index) => {
    const hours = Math.floor(index / 4);
    const minutes = (index % 4) * 15;

    const value =
      `${String(hours).padStart(2, "0")}:` +
      String(minutes).padStart(2, "0");

    const label =
      `${hours % 12 || 12}:` +
      `${String(minutes).padStart(2, "0")} ` +
      (hours < 12 ? "AM" : "PM");

    return { value, label };
  }
);

interface Props {
  value: WeeklyAvailability[];
  onChange: (value: WeeklyAvailability[]) => void;
  disabled?: boolean;
}

export default function WeeklyAvailabilityEditor({
  value,
  onChange,
  disabled = false,
}: Props) {
  function addBlock(weekday: Weekday) {
    if (disabled || value.length >= 35) {
      return;
    }

    const dayBlocks = value
      .filter((block) => block.weekday === weekday)
      .sort((a, b) =>
        a.startTime.localeCompare(b.startTime)
      );

    let startTime = "09:00";
    let endTime = "17:00";

    if (dayBlocks.length > 0) {
      const available = TIMES.find(
        (time, index) => {
          const next = TIMES[index + 1];

          if (!next) return false;

          return !dayBlocks.some(
            (block) =>
              time.value < block.endTime &&
              next.value > block.startTime
          );
        }
      );

      if (!available) return;

      const index = TIMES.findIndex(
        (time) => time.value === available.value
      );

      startTime = available.value;
      endTime = TIMES[index + 1].value;
    }

    onChange([
      ...value,
      {
        id: crypto.randomUUID(),
        weekday,
        startTime,
        endTime,
      },
    ]);
  }

  function updateBlock(
    id: string,
    field: "startTime" | "endTime",
    time: string
  ) {
    if (disabled) return;

    onChange(
      value.map((block) =>
        block.id === id
          ? { ...block, [field]: time }
          : block
      )
    );
  }

  function removeBlock(id: string) {
    if (disabled) return;

    onChange(
      value.filter((block) => block.id !== id)
    );
  }

  return (
    <section className="rounded-2xl border border-white/10 bg-[#11141d] p-5 sm:p-6">

      <h2 className="text-xl font-semibold">
        Weekly Availability
      </h2>

      <p className="mt-2 text-sm text-gray-400">
        Set your recurring coaching hours.
        Add multiple time blocks to accommodate breaks
        or other commitments.
      </p>

      <div className="mt-6 divide-y divide-white/10">

        {DAYS.map((day) => {
          const blocks = value.filter(
            (block) => block.weekday === day.value
          );

          return (
            <div
              key={day.value}
              className="grid gap-3 py-4 sm:grid-cols-[120px_1fr_auto]"
            >

              <div className="pt-2 text-sm font-semibold">
                {day.label}
              </div>

              <div className="space-y-3">

                {blocks.length === 0 && (
                  <p className="py-2 text-sm text-gray-500">
                    Unavailable
                  </p>
                )}

                {blocks.map((block, index) => {
                  const invalid =
                    block.endTime <= block.startTime;

                  const overlapping = blocks.some(
                    (other) =>
                      other.id !== block.id &&
                      block.startTime < other.endTime &&
                      block.endTime > other.startTime
                  );

                  return (
                    <div key={block.id}>

                      <div className="flex flex-wrap items-center gap-2">

                        <select
                          aria-label={`${day.label} block ${index + 1} start time`}
                          disabled={disabled}
                          value={block.startTime}
                          onChange={(event) =>
                            updateBlock(
                              block.id,
                              "startTime",
                              event.target.value
                            )
                          }
                          className="rounded-lg border border-white/10 bg-[#08090e] px-3 py-2 text-sm text-white"
                        >
                          {TIMES.map((time) => (
                            <option
                              key={time.value}
                              value={time.value}
                            >
                              {time.label}
                            </option>
                          ))}
                        </select>

                        <span className="text-sm text-gray-500">
                          to
                        </span>

                        <select
                          aria-label={`${day.label} block ${index + 1} end time`}
                          disabled={disabled}
                          value={block.endTime}
                          onChange={(event) =>
                            updateBlock(
                              block.id,
                              "endTime",
                              event.target.value
                            )
                          }
                          className="rounded-lg border border-white/10 bg-[#08090e] px-3 py-2 text-sm text-white"
                        >
                          {TIMES.map((time) => (
                            <option
                              key={time.value}
                              value={time.value}
                            >
                              {time.label}
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() =>
                            removeBlock(block.id)
                          }
                          className="rounded-lg px-3 py-2 text-sm text-red-400 transition-colors hover:bg-red-500/10 disabled:opacity-50"
                        >
                          Remove
                        </button>

                      </div>

                      {(invalid || overlapping) && (
                        <p
                          role="alert"
                          className="mt-2 text-xs text-red-400"
                        >
                          {invalid
                            ? "End time must be after start time."
                            : "Availability blocks cannot overlap."}
                        </p>
                      )}

                    </div>
                  );
                })}

              </div>

              <div>
                <button
                  type="button"
                  disabled={
                    disabled || value.length >= 35
                  }
                  onClick={() => addBlock(day.value)}
                  className="rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 text-xs font-semibold text-primary transition-colors hover:bg-primary/20 disabled:opacity-50"
                >
                  + Add Hours
                </button>
              </div>

            </div>
          );
        })}

      </div>

      <p className="mt-4 text-xs text-gray-500">
        {value.length} of 35 availability blocks used.
        All times follow your selected coaching time zone.
      </p>

    </section>
  );
}
