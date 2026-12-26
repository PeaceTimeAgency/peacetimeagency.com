
import "server-only";

import { getCreatorSession } from "@/lib/creator-auth";

import {
  authorizeCreatorBooking,
  validateDateRange,
} from "./booking";

import {
  getCoachingAppointment,
  getCreatorAppointments,
} from "./appointments";

import {
  getAvailableCoachingSlots,
} from "./slots";

import type {
  AvailableCoachingSlot,
} from "./types";
import {
  reserveCreatorAppointment,
} from "./reservations";
export interface ReschedulingReference {
  appointmentId: string;
  expectedVersion: number;
}

export async function authorizeCreatorRescheduling(
  input: ReschedulingReference
) {
  const session = await getCreatorSession();

  if (
    !session ||
    session.expiresAt <= Date.now()
  ) {
    throw new Error(
      "Please sign in to reschedule an appointment."
    );
  }

  if (
    typeof input.appointmentId !== "string" ||
    !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(
      input.appointmentId
    ) ||
    !Number.isSafeInteger(input.expectedVersion) ||
    input.expectedVersion < 1 ||
    input.expectedVersion >= Number.MAX_SAFE_INTEGER
  ) {
    throw new Error(
      "Invalid appointment reference."
    );
  }

  const appointment =
    await getCoachingAppointment(
      input.appointmentId
    );

  if (
    !appointment ||
    appointment.internalCreatorId !==
      session.creatorId
  ) {
    throw new Error(
      "Appointment unavailable."
    );
  }

  const context =
    await authorizeCreatorBooking(
      appointment.staffId
    );

  if (
    appointment.tiktokCreatorId !==
      context.tiktokCreatorId ||
    appointment.internalCreatorId !==
      context.internalCreatorId
  ) {
    throw new Error(
      "Appointment unavailable."
    );
  }

  if (
    appointment.version !==
      input.expectedVersion
  ) {
    throw new Error(
      "This appointment has changed. Please refresh and try again."
    );
  }

  if (
    appointment.status !== "scheduled" ||
    appointment.rescheduledToId ||
    Date.parse(appointment.startAt) <=
      Date.now()
  ) {
    throw new Error(
      "This appointment can no longer be rescheduled."
    );
  }

  return {
    appointment,
    context,
  };
}

export async function getCreatorReschedulingSlots(
  input: ReschedulingReference & {
    startAt: string;
    endAt: string;
  }
): Promise<AvailableCoachingSlot[]> {
  validateDateRange(
    input.startAt,
    input.endAt
  );

  const { appointment, context } =
    await authorizeCreatorRescheduling(
      input
    );

  const [slots, appointments] =
    await Promise.all([
      getAvailableCoachingSlots(
        context.staffId,
        {
          startAt: input.startAt,
          endAt: input.endAt,
          durationMinutes:
            appointment.durationMinutes,
          excludeAppointmentId:
            appointment.id,
        }
      ),
      getCreatorAppointments(
        context.tiktokCreatorId,
        input.startAt,
        input.endAt
      ),
    ]);

  const occupied = appointments.filter(
    (existing) =>
      existing.id !== appointment.id &&
      existing.status !== "cancelled"
  );

  return slots.filter((slot) => {
    if (
      slot.startAt === appointment.startAt
    ) {
      return false;
    }

    const start = Date.parse(slot.startAt);
    const end = Date.parse(slot.endAt);

    return !occupied.some(
      (existing) =>
        start < Date.parse(existing.endAt) &&
        end > Date.parse(existing.startAt)
    );
  });
}

export async function rescheduleCreatorAppointment(
  input: ReschedulingReference & {
    startAt: string;
    reason: string;
  }
) {
  if (
    typeof input.startAt !== "string" ||
    typeof input.reason !== "string" ||
    !input.reason.trim() ||
    input.reason.length > 500
  ) {
    throw new Error(
      "Invalid rescheduling request."
    );
  }

  const start = Date.parse(input.startAt);

  if (
    !Number.isFinite(start) ||
    new Date(start).toISOString() !==
      input.startAt ||
    start <= Date.now() ||
    start > Date.now() + 90 * 86400000
  ) {
    throw new Error(
      "Invalid appointment start time."
    );
  }

  const { appointment, context } =
    await authorizeCreatorRescheduling(
      input
    );

  if (
    input.startAt === appointment.startAt
  ) {
    throw new Error(
      "Please select a different appointment time."
    );
  }

  return reserveCreatorAppointment(
    context,
    {
      startAt: input.startAt,
      durationMinutes:
        appointment.durationMinutes,
      topic: appointment.topic,
    },
    {
      appointmentId: appointment.id,
      expectedVersion:
        input.expectedVersion,
      reason: input.reason.trim(),
    }
  );
}
