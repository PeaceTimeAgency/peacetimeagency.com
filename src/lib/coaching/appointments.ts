
import "server-only";

import {
  getCoachingDatabase,
  getCoachingKeys,
} from "./db";

import {
  COACHING_SCHEMA_VERSION,
  COACHING_DURATIONS,
} from "./types";

import type {
  CoachingAppointment,
} from "./types";

const MAX_QUERY_DAYS = 366;
const MAX_QUERY_RESULTS = 5000;
const READ_BATCH_SIZE = 100;

function validateQueryRange(
  startAt: string,
  endAt: string
) {
  const start = Date.parse(startAt);
  const end = Date.parse(endAt);

  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    end <= start ||
    end - start >
      MAX_QUERY_DAYS * 24 * 60 * 60 * 1000
  ) {
    throw new Error(
      "Invalid appointment query range."
    );
  }

  return { start, end };
}

function validateAppointment(
  appointment: CoachingAppointment,
  expectedId: string
): CoachingAppointment {
  if (
    !appointment ||
    typeof appointment !== "object" ||
    appointment.schemaVersion !==
      COACHING_SCHEMA_VERSION ||
    appointment.id !== expectedId ||
    typeof appointment.staffId !== "string" ||
    !appointment.staffId ||
    typeof appointment.internalCreatorId !==
      "string" ||
    !appointment.internalCreatorId ||
    typeof appointment.tiktokCreatorId !==
      "string" ||
    !/^\d{1,30}$/.test(
      appointment.tiktokCreatorId
    ) ||
    ![
      "scheduled",
      "completed",
      "cancelled",
      "no_show",
    ].includes(appointment.status) ||
    !COACHING_DURATIONS.includes(
      appointment.durationMinutes
    ) ||
    !Number.isSafeInteger(
      appointment.version
    ) ||
    appointment.version < 1
  ) {
    throw new Error(
      "Invalid stored coaching appointment."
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
    new Date(start).toISOString() !==
      appointment.startAt ||
    new Date(end).toISOString() !==
      appointment.endAt ||
    end - start !==
      appointment.durationMinutes * 60 * 1000
  ) {
    throw new Error(
      "Invalid stored appointment duration."
    );
  }

  return appointment;
}

export async function getCoachingAppointment(
  appointmentId: string
): Promise<CoachingAppointment | null> {
  const { redis, prefix } =
    getCoachingDatabase();

  const keys = getCoachingKeys(prefix);

  const appointment =
    await redis.get<CoachingAppointment>(
      keys.appointment(appointmentId)
    );

  if (appointment === null) {
    return null;
  }

  return validateAppointment(
    appointment,
    appointmentId
  );
}

async function readAppointmentIndex(
  indexKey: string,
  startAt: string,
  endAt: string
): Promise<CoachingAppointment[]> {
  const { start, end } =
    validateQueryRange(startAt, endAt);

  const { redis, prefix } =
    getCoachingDatabase();

  const keys = getCoachingKeys(prefix);

  // Include appointments beginning before
  // the requested range that may overlap it.
  const earliestStart =
    start - 60 * 60 * 1000;

  const appointmentIds =
    await redis.zrange<string[]>(
      indexKey,
      earliestStart,
      end,
      {
        byScore: true,
        offset: 0,
        count: MAX_QUERY_RESULTS + 1,
      }
    );

  if (
    appointmentIds.length >
    MAX_QUERY_RESULTS
  ) {
    throw new Error(
      "Appointment query is too large. " +
      "Use a shorter date range."
    );
  }

  const appointments:
    CoachingAppointment[] = [];

  for (
    let offset = 0;
    offset < appointmentIds.length;
    offset += READ_BATCH_SIZE
  ) {
    const batch = appointmentIds.slice(
      offset,
      offset + READ_BATCH_SIZE
    );

    const records =
      await redis.mget<
        (CoachingAppointment | null)[]
      >(
        ...batch.map((id) =>
          keys.appointment(id)
        )
      );

    records.forEach((record, index) => {
      if (!record) {
        throw new Error(
          "Appointment index references " +
          "a missing record."
        );
      }

      const appointment =
        validateAppointment(
          record,
          batch[index]
        );

      const appointmentStart =
        Date.parse(appointment.startAt);

      const appointmentEnd =
        Date.parse(appointment.endAt);

      if (
        appointmentStart < end &&
        appointmentEnd > start
      ) {
        appointments.push(appointment);
      }
    });
  }

  return appointments.sort(
    (first, second) =>
      Date.parse(first.startAt) -
      Date.parse(second.startAt)
  );
}

export async function getStaffAppointments(
  staffId: string,
  startAt: string,
  endAt: string
): Promise<CoachingAppointment[]> {
  const { prefix } =
    getCoachingDatabase();

  const keys = getCoachingKeys(prefix);

  const appointments =
    await readAppointmentIndex(
      keys.staffAppointments(staffId),
      startAt,
      endAt
    );

  if (
    appointments.some(
      (appointment) =>
        appointment.staffId !== staffId
    )
  ) {
    throw new Error(
      "Staff appointment index mismatch."
    );
  }

  return appointments;
}

export async function getCreatorAppointments(
  tiktokCreatorId: string,
  startAt: string,
  endAt: string
): Promise<CoachingAppointment[]> {
  const { prefix } =
    getCoachingDatabase();

  const keys = getCoachingKeys(prefix);

  const appointments =
    await readAppointmentIndex(
      keys.creatorAppointments(
        tiktokCreatorId
      ),
      startAt,
      endAt
    );

  if (
    appointments.some(
      (appointment) =>
        appointment.tiktokCreatorId !==
        tiktokCreatorId
    )
  ) {
    throw new Error(
      "Creator appointment index mismatch."
    );
  }

  return appointments;
}

export async function getAgencyAppointments(
  startAt: string,
  endAt: string
): Promise<CoachingAppointment[]> {
  const { prefix } =
    getCoachingDatabase();

  const keys = getCoachingKeys(prefix);

  return readAppointmentIndex(
    keys.agencyAppointments,
    startAt,
    endAt
  );
}
