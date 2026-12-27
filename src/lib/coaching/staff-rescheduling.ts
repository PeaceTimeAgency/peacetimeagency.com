
import "server-only";

import { getStaffSession } from "@/lib/staff/auth";
import { getStaffAccountById } from "@/lib/staff/accounts";

import {
  hasAgencyWideCreatorAccess,
} from "@/lib/staff/permissions";

import {
  canAccessAssignedCreator,
} from "@/lib/assignments/permissions";

import {
  getCreatorAssignment,
} from "@/lib/assignments/read";

import { getAgencyRoster } from "@/lib/roster/db";

import {
  getApprovedIdentityByInternalId,
} from "@/lib/creator-identity";

import { getCoachingDatabase } from "./db";

import {
  getCoachingAppointment,
  getCreatorAppointments,
} from "./appointments";

import {
  getAvailableCoachingSlots,
} from "./slots";

import { validateDateRange } from "./booking";

import {
  reserveCreatorAppointment,
} from "./reservations";

import type {
  ReservationContext,
  StaffReservationActor,
} from "./reservations";

import type {
  AvailableCoachingSlot,
} from "./types";

export interface StaffReschedulingReference {
  appointmentId: string;
  expectedVersion: number;
}

async function authorizeStaffRescheduling(
  input: StaffReschedulingReference
) {
  const staff = await getStaffSession();

  if (
    !staff ||
    staff.accessStatus !== "active" ||
    (
      staff.role !== "owner" &&
      staff.role !== "general_manager" &&
      staff.role !== "education_manager" &&
      staff.role !== "manager"
    )
  ) {
    throw new Error(
      "Staff authentication required."
    );
  }

  if (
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
    (
      !hasAgencyWideCreatorAccess(staff) &&
      appointment.staffId !== staff.id
    )
  ) {
    throw new Error(
      "Appointment unavailable."
    );
  }

  const [roster, manager, identity] =
    await Promise.all([
      getAgencyRoster(),
      getStaffAccountById(
        appointment.staffId
      ),
      getApprovedIdentityByInternalId(
        appointment.internalCreatorId
      ),
    ]);

  const matches =
    roster?.creators.filter(
      (creator) =>
        creator.tiktokCreatorId ===
        appointment.tiktokCreatorId
    ) ?? [];

  const group = matches[0]?.group ?? "";

  const assignment = await getCreatorAssignment(
    appointment.tiktokCreatorId
  );

  if (
    !roster ||
    matches.length !== 1 ||
    !canAccessAssignedCreator(staff, group, assignment)
  ) {
    throw new Error(
      "Appointment unavailable."
    );
  }

  if (
    appointment.version !== input.expectedVersion ||
    appointment.status !== "scheduled" ||
    appointment.rescheduledToId ||
    Date.parse(appointment.startAt) <= Date.now()
  ) {
    throw new Error(
      "This appointment has changed. Please refresh and try again."
    );
  }

  if (
    !manager ||
    manager.accessStatus !== "active" ||
    (
      manager.role !== "owner" &&
      manager.role !== "general_manager" &&
      manager.role !== "education_manager" &&
      manager.role !== "manager"
    ) ||
    !canAccessAssignedCreator(manager, group, assignment)
  ) {
    throw new Error(
      "Coaching manager unavailable."
    );
  }

  if (
    !identity ||
    identity.internalId !== appointment.internalCreatorId ||
    identity.tiktokCreatorId !== appointment.tiktokCreatorId
  ) {
    throw new Error(
      "Creator account requires review."
    );
  }

  const { redis } = getCoachingDatabase();
  const namespace =
    process.env.PTA_ANALYTICS_NAMESPACE;

  const account = await redis.get<{
    creatorId: string;
    accessStatus?: string;
    sessionVersion?: number;
  }>(
    `pta:creator-auth:v1:${namespace}:account:${encodeURIComponent(
      appointment.internalCreatorId
    )}`
  );

  const creatorVersion =
    account?.sessionVersion ?? 0;

  if (
    !account ||
    account.creatorId !== appointment.internalCreatorId ||
    (account.accessStatus ?? "active") !== "active" ||
    !Number.isSafeInteger(creatorVersion) ||
    creatorVersion < 0
  ) {
    throw new Error(
      "Creator account requires review."
    );
  }

  const context: ReservationContext = {
    staffId: manager.id,
    tiktokCreatorId: appointment.tiktokCreatorId,
    internalCreatorId: appointment.internalCreatorId,
    rosterImportId: roster.importId,
    managementGroup: group,
    creatorSessionVersion: creatorVersion,
    creatorSessionExpiresAt: 0,
    staffSessionVersion: manager.sessionVersion,
    staffRole: manager.role,
  };

  const actor: StaffReservationActor = {
    id: staff.id,
    role: staff.role,
    sessionVersion: staff.sessionVersion,
  };

  return {
    appointment,
    context,
    actor,
  };
}

export async function getStaffReschedulingSlots(
  input: StaffReschedulingReference & {
    startAt: string;
    endAt: string;
  }
): Promise<AvailableCoachingSlot[]> {
  validateDateRange(
    input.startAt,
    input.endAt
  );

  const { appointment } =
    await authorizeStaffRescheduling(input);

  const [slots, creatorAppointments] =
    await Promise.all([
      getAvailableCoachingSlots(
        appointment.staffId,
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
        appointment.tiktokCreatorId,
        input.startAt,
        input.endAt
      ),
    ]);

  return slots.filter((slot) => {
    if (
      slot.startAt === appointment.startAt
    ) {
      return false;
    }

    const start = Date.parse(slot.startAt);
    const end = Date.parse(slot.endAt);

    return !creatorAppointments.some(
      (existing) =>
        existing.id !== appointment.id &&
        existing.status !== "cancelled" &&
        start < Date.parse(existing.endAt) &&
        end > Date.parse(existing.startAt)
    );
  });
}

export async function rescheduleStaffAppointment(
  input: StaffReschedulingReference & {
    startAt: string;
    reason: string;
  }
) {
  const start = Date.parse(input.startAt);
  const now = Date.now();

  if (
    !Number.isFinite(start) ||
    new Date(start).toISOString() !== input.startAt ||
    start <= now ||
    start > now + 90 * 86400000 ||
    typeof input.reason !== "string" ||
    !input.reason.trim() ||
    input.reason.length > 500
  ) {
    throw new Error(
      "Invalid rescheduling request."
    );
  }

  const {
    appointment,
    context,
    actor,
  } = await authorizeStaffRescheduling(input);

  if (
    input.startAt === appointment.startAt
  ) {
    throw new Error(
      "Choose a different appointment time."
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
      expectedVersion: input.expectedVersion,
      reason: input.reason.trim(),
    },
    actor
  );
}
