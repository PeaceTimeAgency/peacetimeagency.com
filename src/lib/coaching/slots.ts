
import "server-only";

import type {
  CoachingSchedule,
  CoachingDuration,
  CoachingAppointment,
  AvailableCoachingSlot,
} from "./types";

import {
  COACHING_DURATIONS,
} from "./types";

import {
  getCoachingLocalTime,
  coachingTimeToMinutes,
  intervalsOverlap,
  roundUpToBookingInterval,
  addCoachingMinutes,
} from "./time";

import {
  validateCoachingSchedule,
} from "./validation";

import {
  getCoachingSchedule,
} from "./schedules";

import {
  getStaffAppointments,
} from "./appointments";

const SLOT_INTERVAL_MINUTES = 15;
const MAX_SLOT_RESULTS = 500;

interface SlotOptions {
  durationMinutes: CoachingDuration;
  startAt: string;
  endAt: string;
  now?: number;
  excludeAppointmentId?: string;
}

interface TimeInterval {
  start: number;
  end: number;
}

function isWithinWeeklyAvailability(
  schedule: CoachingSchedule,
  start: number,
  end: number
): boolean {
  const first = getCoachingLocalTime(
    start,
    schedule.timeZone
  );

  const last = getCoachingLocalTime(
    end,
    schedule.timeZone
  );

  if (first.dateKey !== last.dateKey) {
    return false;
  }

  // Reject appointments crossing a clock
  // change, including daylight saving.
  const elapsedMinutes =
    (end - start) / 60000;

  const localElapsedMinutes =
    last.minuteOfDay - first.minuteOfDay;

  if (
    localElapsedMinutes !== elapsedMinutes ||
    first.second !== 0 ||
    last.second !== 0
  ) {
    return false;
  }

  return schedule.weeklyAvailability.some(
    (block) =>
      block.weekday === first.weekday &&
      first.minuteOfDay >=
        coachingTimeToMinutes(
          block.startTime
        ) &&
      last.minuteOfDay <=
        coachingTimeToMinutes(
          block.endTime
        )
  );
}

export function generateCoachingSlots(
  schedule: CoachingSchedule,
  appointments: CoachingAppointment[],
  options: SlotOptions
): AvailableCoachingSlot[] {
  validateCoachingSchedule(schedule);

  if (!schedule.enabled) {
    return [];
  }

  const { durationMinutes } = options;

  if (
    !COACHING_DURATIONS.includes(
      durationMinutes
    ) ||
    !schedule.allowedDurations.includes(
      durationMinutes
    )
  ) {
    return [];
  }

  const now = options.now ?? Date.now();

  const requestedStart =
    Date.parse(options.startAt);

  const requestedEnd =
    Date.parse(options.endAt);

  if (
    !Number.isFinite(now) ||
    !Number.isFinite(requestedStart) ||
    !Number.isFinite(requestedEnd) ||
    requestedEnd <= requestedStart
  ) {
    throw new Error(
      "Invalid coaching slot query."
    );
  }

  const earliestBooking =
    addCoachingMinutes(
      now,
      schedule.minimumNoticeMinutes
    );

  const latestBooking =
    addCoachingMinutes(
      now,
      schedule.bookingWindowDays * 1440
    );

  const rangeStart = Math.max(
    requestedStart,
    earliestBooking
  );

  const rangeEnd = Math.min(
    requestedEnd,
    latestBooking
  );

  if (rangeEnd <= rangeStart) {
    return [];
  }

  const unavailable: TimeInterval[] =
    schedule.exceptions
      .filter(
        (exception) =>
          exception.type === "unavailable"
      )
      .map((exception) => ({
        start: Date.parse(
          exception.startAt
        ),
        end: Date.parse(
          exception.endAt
        ),
      }));

  const additional: TimeInterval[] =
    schedule.exceptions
      .filter(
        (exception) =>
          exception.type === "available"
      )
      .map((exception) => ({
        start: Date.parse(
          exception.startAt
        ),
        end: Date.parse(
          exception.endAt
        ),
      }));


  const busy: TimeInterval[] =
    appointments
      .filter(
        (appointment) =>
          appointment.status !== "cancelled" &&
          !(
            appointment.status === "scheduled" &&
            appointment.id ===
              options.excludeAppointmentId
          )
      )

      .map((appointment) => {
        if (
          appointment.staffId !==
          schedule.staffId
        ) {
          throw new Error(
            "Appointment staff mismatch."
          );
        }

        const start = Date.parse(
          appointment.startAt
        );

        const end = Date.parse(
          appointment.endAt
        );

        if (
          !Number.isFinite(start) ||
          !Number.isFinite(end) ||
          end <= start
        ) {
          throw new Error(
            "Invalid appointment interval."
          );
        }

        return {
          start: addCoachingMinutes(
            start,
            -schedule.bufferMinutes
          ),
          end: addCoachingMinutes(
            end,
            schedule.bufferMinutes
          ),
        };
      });

  const slots: AvailableCoachingSlot[] = [];

  let candidateStart =
    roundUpToBookingInterval(
      rangeStart,
      SLOT_INTERVAL_MINUTES
    );

  while (
    candidateStart < rangeEnd &&
    slots.length < MAX_SLOT_RESULTS
  ) {
    const candidateEnd =
      addCoachingMinutes(
        candidateStart,
        durationMinutes
      );

    if (candidateEnd > rangeEnd) {
      break;
    }

    const localStart =
      getCoachingLocalTime(
        candidateStart,
        schedule.timeZone
      );

    const aligned =
      localStart.minute %
        SLOT_INTERVAL_MINUTES === 0 &&
      localStart.second === 0;

    const blocked = unavailable.some(
      (interval) =>
        intervalsOverlap(
          candidateStart,
          candidateEnd,
          interval.start,
          interval.end
        )
    );

    const occupied = busy.some(
      (interval) =>
        intervalsOverlap(
          candidateStart,
          candidateEnd,
          interval.start,
          interval.end
        )
    );

    if (
      aligned &&
      !blocked &&
      !occupied
    ) {
      const weekly =
        isWithinWeeklyAvailability(
          schedule,
          candidateStart,
          candidateEnd
        );

      const custom = additional.some(
        (interval) =>
          candidateStart >= interval.start &&
          candidateEnd <= interval.end
      );

      if (weekly || custom) {
        slots.push({
          staffId: schedule.staffId,
          startAt: new Date(
            candidateStart
          ).toISOString(),
          endAt: new Date(
            candidateEnd
          ).toISOString(),
          durationMinutes,
        });
      }
    }

    candidateStart =
      addCoachingMinutes(
        candidateStart,
        SLOT_INTERVAL_MINUTES
      );
  }

  return slots;
}

export async function getAvailableCoachingSlots(
  staffId: string,
  options: SlotOptions
): Promise<AvailableCoachingSlot[]> {
  const schedule =
    await getCoachingSchedule(staffId);

  if (!schedule.enabled) {
    return [];
  }

  const now = options.now ?? Date.now();

  const requestedStart =
    Date.parse(options.startAt);

  const requestedEnd =
    Date.parse(options.endAt);

  if (
    !Number.isFinite(now) ||
    !Number.isFinite(requestedStart) ||
    !Number.isFinite(requestedEnd) ||
    requestedEnd <= requestedStart
  ) {
    throw new Error(
      "Invalid coaching availability range."
    );
  }

  const rangeStart = Math.max(
    requestedStart,
    addCoachingMinutes(
      now,
      schedule.minimumNoticeMinutes
    )
  );

  const rangeEnd = Math.min(
    requestedEnd,
    addCoachingMinutes(
      now,
      schedule.bookingWindowDays * 1440
    )
  );

  if (rangeEnd <= rangeStart) {
    return [];
  }

  const appointments =
    await getStaffAppointments(
      staffId,
      new Date(
        addCoachingMinutes(
          rangeStart,
          -schedule.bufferMinutes
        )
      ).toISOString(),
      new Date(
        addCoachingMinutes(
          rangeEnd,
          schedule.bufferMinutes
        )
      ).toISOString()
    );

  return generateCoachingSlots(
    schedule,
    appointments,
    {
      ...options,
      now,
      startAt: new Date(
        rangeStart
      ).toISOString(),
      endAt: new Date(
        rangeEnd
      ).toISOString(),
    }
  );
}
