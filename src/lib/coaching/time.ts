
import "server-only";

import type { Weekday } from "./types";

export interface CoachingLocalTime {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  weekday: Weekday;
  dateKey: string;
  minuteOfDay: number;
}

const formatters = new Map<
  string,
  Intl.DateTimeFormat
>();

function getFormatter(
  timeZone: string
): Intl.DateTimeFormat {
  const existing = formatters.get(timeZone);

  if (existing) return existing;

  const formatter = new Intl.DateTimeFormat(
    "en-US",
    {
      timeZone,
      calendar: "gregory",
      numberingSystem: "latn",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    }
  );

  if (formatters.size >= 100) {
    formatters.clear();
  }

  formatters.set(timeZone, formatter);

  return formatter;
}

export function getCoachingLocalTime(
  timestamp: number | Date,
  timeZone: string
): CoachingLocalTime {
  const date =
    timestamp instanceof Date
      ? timestamp
      : new Date(timestamp);

  if (!Number.isFinite(date.getTime())) {
    throw new Error("Invalid coaching timestamp.");
  }

  const parts = getFormatter(
    timeZone
  ).formatToParts(date);

  function readPart(
    type: Intl.DateTimeFormatPartTypes
  ): number {
    const part = parts.find(
      (item) => item.type === type
    );

    if (!part) {
      throw new Error(
        "Unable to resolve local coaching time."
      );
    }

    const value = Number(part.value);

    if (!Number.isInteger(value)) {
      throw new Error(
        "Invalid local coaching time."
      );
    }

    return value;
  }

  const year = readPart("year");
  const month = readPart("month");
  const day = readPart("day");
  const hour = readPart("hour");
  const minute = readPart("minute");
  const second = readPart("second");

  const weekday = new Date(
    Date.UTC(year, month - 1, day)
  ).getUTCDay() as Weekday;

  const dateKey = [
    String(year).padStart(4, "0"),
    String(month).padStart(2, "0"),
    String(day).padStart(2, "0"),
  ].join("-");

  return {
    year,
    month,
    day,
    hour,
    minute,
    second,
    weekday,
    dateKey,
    minuteOfDay: hour * 60 + minute,
  };
}

export function coachingTimeToMinutes(
  value: string
): number {
  if (
    typeof value !== "string" ||
    !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)
  ) {
    throw new Error(
      "Invalid coaching time format."
    );
  }

  const [hours, minutes] =
    value.split(":").map(Number);

  return hours * 60 + minutes;
}

export function intervalsOverlap(
  firstStart: number,
  firstEnd: number,
  secondStart: number,
  secondEnd: number
): boolean {
  return (
    firstStart < secondEnd &&
    firstEnd > secondStart
  );
}

export function roundUpToBookingInterval(
  timestamp: number,
  intervalMinutes = 15
): number {
  if (
    !Number.isFinite(timestamp) ||
    !Number.isInteger(intervalMinutes) ||
    intervalMinutes < 1 ||
    intervalMinutes > 60
  ) {
    throw new Error(
      "Invalid booking interval."
    );
  }

  const intervalMs =
    intervalMinutes * 60 * 1000;

  return (
    Math.ceil(timestamp / intervalMs) *
    intervalMs
  );
}

export function addCoachingMinutes(
  timestamp: number,
  minutes: number
): number {
  if (
    !Number.isFinite(timestamp) ||
    !Number.isFinite(minutes)
  ) {
    throw new Error(
      "Invalid coaching time calculation."
    );
  }

  const result =
    timestamp + minutes * 60 * 1000;

  if (!Number.isFinite(result)) {
    throw new Error(
      "Coaching time calculation overflow."
    );
  }

  return result;
}
