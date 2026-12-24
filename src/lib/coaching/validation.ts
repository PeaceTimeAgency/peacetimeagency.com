
import "server-only";

import {
  COACHING_SCHEMA_VERSION,
  COACHING_DURATIONS,
  type CoachingSchedule,
} from "./types";

export function timeToMinutes(value: string): number {
  if (
    typeof value !== "string" ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)
  ) {
    throw new Error("Invalid availability time.");
  }

  const [hours, minutes] = value.split(":").map(Number);

  return hours * 60 + minutes;
}

export function validateTimeZone(value: string): void {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.length > 100
  ) {
    throw new Error("Invalid time zone.");
  }

  try {
    new Intl.DateTimeFormat("en-US", {
      timeZone: value,
    }).format(new Date());
  } catch {
    throw new Error("Unsupported time zone.");
  }
}

function validateInteger(
  value: number,
  minimum: number,
  maximum: number,
  label: string
): void {
  if (
    !Number.isInteger(value) ||
    value < minimum ||
    value > maximum
  ) {
    throw new Error(`Invalid ${label}.`);
  }
}

function validateId(value: string): void {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.length > 200
  ) {
    throw new Error("Invalid schedule identity.");
  }
}

function parseUtcTimestamp(value: string): number {
  if (typeof value !== "string") {
    throw new Error("Invalid timestamp.");
  }

  const timestamp = Date.parse(value);

  if (
    !Number.isFinite(timestamp) ||
    new Date(timestamp).toISOString() !== value
  ) {
    throw new Error("A valid UTC timestamp is required.");
  }

  return timestamp;
}

export function validateCoachingSchedule(
  schedule: CoachingSchedule
): void {
  if (!schedule || typeof schedule !== "object") {
    throw new Error("Invalid coaching schedule.");
  }

  if (
    schedule.schemaVersion !== COACHING_SCHEMA_VERSION
  ) {
    throw new Error("Unsupported schedule version.");
  }

  validateId(schedule.staffId);
  validateTimeZone(schedule.timeZone);

  if (typeof schedule.enabled !== "boolean") {
    throw new Error("Invalid availability status.");
  }

  validateInteger(
    schedule.version,
    0,
    Number.MAX_SAFE_INTEGER - 1,
    "schedule version"
  );

  parseUtcTimestamp(schedule.updatedAt);

  validateInteger(
    schedule.minimumNoticeMinutes,
    0,
    10080,
    "minimum notice"
  );

  validateInteger(
    schedule.bookingWindowDays,
    1,
    90,
    "booking window"
  );

  validateInteger(
    schedule.bufferMinutes,
    0,
    60,
    "appointment buffer"
  );

  if (
    schedule.minimumNoticeMinutes >=
    schedule.bookingWindowDays * 1440
  ) {
    throw new Error(
      "Minimum notice must be shorter than the booking window."
    );
  }

  if (
    !Array.isArray(schedule.allowedDurations) ||
    schedule.allowedDurations.length === 0 ||
    schedule.allowedDurations.length > 3 ||
    new Set(schedule.allowedDurations).size !==
      schedule.allowedDurations.length ||
    schedule.allowedDurations.some(
      (duration) =>
        !COACHING_DURATIONS.includes(duration)
    )
  ) {
    throw new Error("Invalid appointment durations.");
  }

  if (
    !Array.isArray(schedule.weeklyAvailability) ||
    schedule.weeklyAvailability.length > 35
  ) {
    throw new Error("Invalid weekly availability.");
  }

  const weeklyIds = new Set<string>();

  for (const block of schedule.weeklyAvailability) {
    validateId(block.id);

    if (weeklyIds.has(block.id)) {
      throw new Error("Duplicate availability block.");
    }

    weeklyIds.add(block.id);

    validateInteger(block.weekday, 0, 6, "weekday");

    const start = timeToMinutes(block.startTime);
    const end = timeToMinutes(block.endTime);

    if (end <= start) {
      throw new Error(
        "Availability must end after its start time."
      );
    }

    if (start % 15 !== 0 || end % 15 !== 0) {
      throw new Error(
        "Availability must use 15-minute increments."
      );
    }
  }

  for (let day = 0; day <= 6; day++) {
    const blocks = schedule.weeklyAvailability
      .filter((block) => block.weekday === day)
      .map((block) => ({
        start: timeToMinutes(block.startTime),
        end: timeToMinutes(block.endTime),
      }))
      .sort((a, b) => a.start - b.start);

    for (let i = 1; i < blocks.length; i++) {
      if (blocks[i].start < blocks[i - 1].end) {
        throw new Error(
          "Weekly availability blocks cannot overlap."
        );
      }
    }
  }

  if (
    !Array.isArray(schedule.exceptions) ||
    schedule.exceptions.length > 100
  ) {
    throw new Error("Invalid schedule exceptions.");
  }

  const exceptionIds = new Set<string>();

  for (const exception of schedule.exceptions) {
    validateId(exception.id);

    if (exceptionIds.has(exception.id)) {
      throw new Error("Duplicate schedule exception.");
    }

    exceptionIds.add(exception.id);

    if (
      exception.type !== "available" &&
      exception.type !== "unavailable"
    ) {
      throw new Error("Invalid exception type.");
    }

    const start = parseUtcTimestamp(exception.startAt);
    const end = parseUtcTimestamp(exception.endAt);

    if (end <= start) {
      throw new Error(
        "Schedule exceptions must end after they start."
      );
    }

    if (end - start > 366 * 86400000) {
      throw new Error("Schedule exception is too long.");
    }

    if (
      exception.reason !== undefined &&
      (
        typeof exception.reason !== "string" ||
        exception.reason.length > 250
      )
    ) {
      throw new Error("Invalid exception reason.");
    }
  }
}
