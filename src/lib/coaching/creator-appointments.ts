
import "server-only";

import { getCreatorSession } from "@/lib/creator-auth";

import {
  getApprovedIdentityByInternalId,
} from "@/lib/creator-identity";

import {
  getStaffAccountById,
} from "@/lib/staff/accounts";

import {
  getCreatorAppointments,
} from "./appointments";

import type {
  AppointmentStatus,
  CoachingDuration,
} from "./types";


export interface CreatorAppointmentSummary {
  id: string;
  managerName: string;
  startAt: string;
  endAt: string;
  durationMinutes: CoachingDuration;
  status: AppointmentStatus;
  topic: string;
  version: number;
  cancellationReason?: string;
  rescheduledFromId?: string;
  rescheduledToId?: string;
  rescheduledAt?: string;
  rescheduledByRole?: "creator" | "staff";
  reschedulingReason?: string;
}


export interface CreatorAppointmentHistory {
  upcoming: CreatorAppointmentSummary[];
  history: CreatorAppointmentSummary[];
}

export async function getMyCoachingAppointments():
  Promise<CreatorAppointmentHistory> {

  const session = await getCreatorSession();

  if (
    !session ||
    session.expiresAt <= Date.now()
  ) {
    throw new Error(
      "Creator authentication required."
    );
  }

  const identity =
    await getApprovedIdentityByInternalId(
      session.creatorId
    );

  if (!identity) {
    return {
      upcoming: [],
      history: [],
    };
  }

  const now = Date.now();

  const day = 24 * 60 * 60 * 1000;

  const startAt = new Date(
    now - 180 * day
  ).toISOString();

  const endAt = new Date(
    now + 91 * day
  ).toISOString();

  const appointments =
    await getCreatorAppointments(
      identity.tiktokCreatorId,
      startAt,
      endAt
    );

  if (
    appointments.some(
      (appointment) =>
        appointment.internalCreatorId !==
        session.creatorId
    )
  ) {
    throw new Error(
      "Appointment identity mismatch."
    );
  }

  const staffIds = [
    ...new Set(
      appointments.map(
        (appointment) =>
          appointment.staffId
      )
    ),
  ];

  const managerNames =
    new Map<string, string>();

  for (
    let index = 0;
    index < staffIds.length;
    index += 20
  ) {
    const batch = staffIds.slice(
      index,
      index + 20
    );

    const accounts = await Promise.all(
      batch.map(
        (staffId) =>
          getStaffAccountById(staffId)
      )
    );

    batch.forEach((staffId, position) => {
      managerNames.set(
        staffId,
        accounts[position]?.displayName ??
          "Agency Management"
      );
    });
  }

  const upcoming:
    CreatorAppointmentSummary[] = [];

  const history:
    CreatorAppointmentSummary[] = [];

  for (const appointment of appointments) {

    const summary:
      CreatorAppointmentSummary = {
        id: appointment.id,
        managerName:
          managerNames.get(
            appointment.staffId
          ) ?? "Agency Management",
        startAt: appointment.startAt,
        endAt: appointment.endAt,
        durationMinutes:
          appointment.durationMinutes,
        status: appointment.status,
        topic: appointment.topic,
      

        version: appointment.version,
        cancellationReason:
          appointment.cancellationReason,
        rescheduledFromId:
          appointment.rescheduledFromId,
        rescheduledToId:
          appointment.rescheduledToId,
        rescheduledAt:
          appointment.rescheduledAt,
        rescheduledByRole:
          appointment.rescheduledByRole,
        reschedulingReason:
          appointment.reschedulingReason,


      };

    if (
      appointment.status === "scheduled" &&
      Date.parse(appointment.endAt) > now
    ) {
      upcoming.push(summary);
    } else {
      history.push(summary);
    }
  }

  upcoming.sort(
    (first, second) =>
      Date.parse(first.startAt) -
      Date.parse(second.startAt)
  );

  history.sort(
    (first, second) =>
      Date.parse(second.startAt) -
      Date.parse(first.startAt)
  );

  return {
    upcoming,
    history,
  };
}
