
import "server-only";

import { getCreatorSession } from "@/lib/creator-auth";

import {
  getApprovedIdentityByInternalId,
} from "@/lib/creator-identity";

import {
  getAgencyRoster,
} from "@/lib/roster/db";

import {
  getStaffAccountById,
  validStaffId,
} from "@/lib/staff/accounts";

import {
  canAccessAssignedCreator,
} from "@/lib/assignments/permissions";

import {
  getCreatorAssignment,
} from "@/lib/assignments/read";

import {
  getAvailableCoachingSlots,
} from "./slots";

import {
  getCreatorAppointments,
} from "./appointments";

import {
  reserveCreatorAppointment,
} from "./reservations";

import {
  COACHING_DURATIONS,
} from "./types";

import type {
  CoachingDuration,
  AvailableCoachingSlot,
} from "./types";

export async function authorizeCreatorBooking(
  staffId: string
) {
  const session = await getCreatorSession();

  if (
    !session ||
    session.expiresAt <= Date.now()
  ) {
    throw new Error(
      "Please sign in to book a coaching appointment."
    );
  }

  if (!validStaffId(staffId)) {
    throw new Error(
      "Invalid coaching manager."
    );
  }

  const [identity, roster, staff] =
    await Promise.all([
      getApprovedIdentityByInternalId(
        session.creatorId
      ),
      getAgencyRoster(),
      getStaffAccountById(staffId),
    ]);

  if (!identity || !roster || !staff) {
    throw new Error(
      "Coaching is currently unavailable."
    );
  }

  const matches = roster.creators.filter(
    (creator) =>
      creator.tiktokCreatorId ===
      identity.tiktokCreatorId
  );

  if (matches.length !== 1) {
    throw new Error(
      "Your creator account requires review."
    );
  }

  const creator = matches[0];
  const managementGroup = creator.group ?? "";

  const assignment = await getCreatorAssignment(
    creator.tiktokCreatorId
  );

  if (
    !canAccessAssignedCreator(
      staff,
      creator.group,
      assignment
    )
  ) {
    throw new Error(
      "This coaching manager is unavailable."
    );
  }

  return {
    staffId: staff.id,
    tiktokCreatorId:
      identity.tiktokCreatorId,
    internalCreatorId:
      session.creatorId,
    rosterImportId:
      roster.importId,
    managementGroup,
    creatorSessionVersion:
      session.sessionVersion ?? 0,
    creatorSessionExpiresAt:
      session.expiresAt,
    staffSessionVersion:
      staff.sessionVersion,
    staffRole: staff.role,
  };
}

function validateDuration(
  duration: CoachingDuration
) {
  if (
    !COACHING_DURATIONS.includes(duration)
  ) {
    throw new Error(
      "Invalid appointment duration."
    );
  }
}

export function validateDateRange(
  startAt: string,
  endAt: string
) {
  if (
    typeof startAt !== "string" ||
    typeof endAt !== "string"
  ) {
    throw new Error(
      "Invalid appointment date range."
    );
  }

  const start = Date.parse(startAt);
  const end = Date.parse(endAt);

  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    new Date(start).toISOString() !==
      startAt ||
    new Date(end).toISOString() !==
      endAt ||
    end <= start ||
    end - start >
      14 * 24 * 60 * 60 * 1000
  ) {
    throw new Error(
      "Select a valid date range of up to 14 days."
    );
  }

  return { start, end };
}

export async function getCreatorBookingSlots(
  staffId: string,
  input: {
    startAt: string;
    endAt: string;
    durationMinutes: CoachingDuration;
  }
): Promise<AvailableCoachingSlot[]> {
  validateDuration(
    input.durationMinutes
  );

  validateDateRange(
    input.startAt,
    input.endAt
  );

  const context =
    await authorizeCreatorBooking(
      staffId
    );

  const [slots, appointments] =
    await Promise.all([
      getAvailableCoachingSlots(
        context.staffId,
        {
          startAt: input.startAt,
          endAt: input.endAt,
          durationMinutes:
            input.durationMinutes,
        }
      ),
      getCreatorAppointments(
        context.tiktokCreatorId,
        input.startAt,
        input.endAt
      ),
    ]);

  const occupied = appointments.filter(
    (appointment) =>
      appointment.status !== "cancelled"
  );

  return slots.filter((slot) => {
    const start = Date.parse(
      slot.startAt
    );

    const end = Date.parse(
      slot.endAt
    );

    return !occupied.some(
      (appointment) =>
        start <
          Date.parse(
            appointment.endAt
          ) &&
        end >
          Date.parse(
            appointment.startAt
          )
    );
  });
}

export async function bookCreatorCoachingAppointment(
  staffId: string,
  input: {
    startAt: string;
    durationMinutes: CoachingDuration;
    topic: string;
  }
) {
  validateDuration(
    input.durationMinutes
  );

  if (
    typeof input.startAt !== "string" ||
    typeof input.topic !== "string" ||
    !input.topic.trim() ||
    input.topic.length > 500
  ) {
    throw new Error(
      "Invalid appointment details."
    );
  }

  const start = Date.parse(
    input.startAt
  );

  if (
    !Number.isFinite(start) ||
    new Date(start).toISOString() !==
      input.startAt ||
    start <= Date.now() ||
    start >
      Date.now() +
        90 * 24 * 60 * 60 * 1000
  ) {
    throw new Error(
      "Invalid appointment start time."
    );
  }

  const context =
    await authorizeCreatorBooking(
      staffId
    );

  const appointment =
    await reserveCreatorAppointment(
      context,
      {
        startAt: input.startAt,
        durationMinutes:
          input.durationMinutes,
        topic: input.topic.trim(),
      }
    );

  return {
    id: appointment.id,
    staffId: appointment.staffId,
    startAt: appointment.startAt,
    endAt: appointment.endAt,
    durationMinutes:
      appointment.durationMinutes,
    status: appointment.status,
    topic: appointment.topic,
  };
}
