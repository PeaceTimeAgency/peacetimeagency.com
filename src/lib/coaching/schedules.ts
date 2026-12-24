
import "server-only";

import {
  getCoachingDatabase,
  getCoachingKeys,
} from "./db";

import {
  COACHING_SCHEMA_VERSION,
  DEFAULT_COACHING_SETTINGS,
  type CoachingSchedule,
} from "./types";

import {
  validateCoachingSchedule,
} from "./validation";

export class CoachingScheduleConflictError extends Error {
  constructor() {
    super(
      "Your schedule has changed. Refresh before saving again."
    );

    this.name = "CoachingScheduleConflictError";
  }
}

export function createDefaultCoachingSchedule(
  staffId: string
): CoachingSchedule {
  const schedule: CoachingSchedule = {
    schemaVersion: COACHING_SCHEMA_VERSION,
    staffId,
    enabled: DEFAULT_COACHING_SETTINGS.enabled,
    timeZone: DEFAULT_COACHING_SETTINGS.timeZone,
    weeklyAvailability: [],
    exceptions: [],
    allowedDurations: [
      ...DEFAULT_COACHING_SETTINGS.allowedDurations,
    ],
    minimumNoticeMinutes:
      DEFAULT_COACHING_SETTINGS.minimumNoticeMinutes,
    bookingWindowDays:
      DEFAULT_COACHING_SETTINGS.bookingWindowDays,
    bufferMinutes:
      DEFAULT_COACHING_SETTINGS.bufferMinutes,
    version: 0,
    updatedAt: new Date().toISOString(),
  };

  validateCoachingSchedule(schedule);

  return schedule;
}

export async function getCoachingSchedule(
  staffId: string
): Promise<CoachingSchedule> {
  const { redis, prefix } =
    getCoachingDatabase();

  const keys = getCoachingKeys(prefix);

  const schedule =
    await redis.get<CoachingSchedule>(
      keys.schedule(staffId)
    );

  if (schedule === null) {
    return createDefaultCoachingSchedule(staffId);
  }

  validateCoachingSchedule(schedule);

  if (schedule.staffId !== staffId) {
    throw new Error("Schedule identity mismatch.");
  }

  return schedule;
}

export async function saveCoachingSchedule(
  staffId: string,
  schedule: CoachingSchedule,
  expectedVersion: number
): Promise<CoachingSchedule> {
  if (
    !Number.isSafeInteger(expectedVersion) ||
    expectedVersion < 0 ||
    expectedVersion >= Number.MAX_SAFE_INTEGER - 1
  ) {
    throw new Error("Invalid schedule version.");
  }

  validateCoachingSchedule(schedule);

  if (schedule.staffId !== staffId) {
    throw new Error("Schedule identity mismatch.");
  }

  if (schedule.version !== expectedVersion) {
    throw new CoachingScheduleConflictError();
  }

  const nextSchedule: CoachingSchedule = {
    schemaVersion: COACHING_SCHEMA_VERSION,
    staffId,
    enabled: schedule.enabled,
    timeZone: schedule.timeZone,
    weeklyAvailability:
      schedule.weeklyAvailability.map((block) => ({
        id: block.id,
        weekday: block.weekday,
        startTime: block.startTime,
        endTime: block.endTime,
      })),
    exceptions: schedule.exceptions.map(
      (exception) => ({
        id: exception.id,
        startAt: exception.startAt,
        endAt: exception.endAt,
        type: exception.type,
        ...(exception.reason !== undefined
          ? { reason: exception.reason }
          : {}),
      })
    ),
    allowedDurations: [
      ...schedule.allowedDurations,
    ],
    minimumNoticeMinutes:
      schedule.minimumNoticeMinutes,
    bookingWindowDays:
      schedule.bookingWindowDays,
    bufferMinutes:
      schedule.bufferMinutes,
    version: expectedVersion + 1,
    updatedAt: new Date().toISOString(),
  };

  validateCoachingSchedule(nextSchedule);

  const { redis, prefix } =
    getCoachingDatabase();

  const keys = getCoachingKeys(prefix);

  const result = await redis.eval<
    string[],
    number
  >(
    `
      local current = redis.call("GET", KEYS[1])
      local expected = tonumber(ARGV[1])

      if current then
        local decoded = cjson.decode(current)

        if decoded.staffId ~= ARGV[3] then
          return -1
        end

        if decoded.version ~= expected then
          return 0
        end
      else
        if expected ~= 0 then
          return 0
        end
      end

      redis.call("SET", KEYS[1], ARGV[2])

      return 1
    `,
    [keys.schedule(staffId)],
    [
      String(expectedVersion),
      JSON.stringify(nextSchedule),
      staffId,
    ]
  );

  if (result === 0) {
    throw new CoachingScheduleConflictError();
  }

  if (result !== 1) {
    throw new Error(
      "Unable to save coaching schedule."
    );
  }

  return nextSchedule;
}
