
import "server-only";

import {
  getStaffSession,
} from "@/lib/staff/auth";

import {
  getStaffAccountById,
} from "@/lib/staff/accounts";

import {
  hasAgencyWideCreatorAccess,
} from "@/lib/staff/permissions";

import {
  canAccessAssignedCreator,
  canManageAssignments,
} from "@/lib/assignments/permissions";

import {
  getCreatorAssignments,
} from "@/lib/assignments/read";

import {
  normalizeManagementGroup,
} from "@/lib/assignments/types";

import {
  getAgencyRoster,
} from "@/lib/roster/db";

import {
  getAgencyAppointments,
  getStaffAppointments,
} from "./appointments";

import type {
  AppointmentStatus,
  CoachingDuration,
} from "./types";



export interface StaffAppointmentSummary {
  id: string;
  staffId: string;
  managerName: string;
  tiktokCreatorId: string;
  creatorUsername: string;
  managementGroup: string;
  startAt: string;
  endAt: string;
  durationMinutes: CoachingDuration;
  status: AppointmentStatus;
  topic: string;
  version: number;
  requiresAssignmentReview: boolean;
  assignmentReviewReason?: string;
  cancelledAt?: string;
  cancelledById?: string;
  cancellationReason?: string;
  completedAt?: string;
  rescheduledFromId?: string;
  rescheduledToId?: string;
  rescheduledAt?: string;
  rescheduledById?: string;
  rescheduledByRole?: "creator" | "staff";
  reschedulingReason?: string;
}


export interface StaffAppointmentCalendar {
  appointments: StaffAppointmentSummary[];
  agencyWide: boolean;
  currentStaffId: string;
}

export async function getStaffCoachingCalendar(
  startAt: string,
  endAt: string
): Promise<StaffAppointmentCalendar> {

  const staff = await getStaffSession();

  if (
    !staff ||
    staff.accessStatus !== "active" ||
    ![
      "owner",
      "general_manager",
      "education_manager",
      "manager",
    ].includes(staff.role)
  ) {
    throw new Error(
      "Staff authentication required."
    );
  }

  const start = Date.parse(startAt);
  const end = Date.parse(endAt);

  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    end <= start ||
    end - start >
      93 * 24 * 60 * 60 * 1000
  ) {
    throw new Error(
      "Invalid calendar date range."
    );
  }

  const agencyWide =
    hasAgencyWideCreatorAccess(staff);

  const [roster, appointments, assignments] =
    await Promise.all([
      getAgencyRoster(),
      agencyWide
        ? getAgencyAppointments(
            startAt,
            endAt
          )
        : getStaffAppointments(
            staff.id,
            startAt,
            endAt
          ),
      getCreatorAssignments(),
    ]);

  if (!roster) {
    throw new Error(
      "Agency roster unavailable."
    );
  }

  const rosterById = new Map(
    roster.creators.map((creator) => [
      creator.tiktokCreatorId,
      creator,
    ])
  );

  const authorizedAppointments =
    appointments.filter((appointment) => {

      if (agencyWide) {
        return true;
      }

      if (
        appointment.staffId !== staff.id
      ) {
        return false;
      }

      const creator = rosterById.get(
        appointment.tiktokCreatorId
      );

      if (!creator) {
        return false;
      }

      return canAccessAssignedCreator(
        staff,
        creator.group,
        assignments.get(
          creator.tiktokCreatorId
        ) ?? null
      );
    });

  const managerIds = [
    ...new Set(
      authorizedAppointments.map(
        (appointment) =>
          appointment.staffId
      )
    ),
  ];

  const managerNames =
    new Map<string, string>();

  const managerAccounts = new Map<
    string,
    Awaited<ReturnType<typeof getStaffAccountById>>
  >();

  for (
    let index = 0;
    index < managerIds.length;
    index += 20
  ) {
    const batch = managerIds.slice(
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
      managerAccounts.set(
        staffId,
        accounts[position]
      );

      managerNames.set(
        staffId,
        accounts[position]?.displayName ??
          "Former Manager"
      );
    });
  }

  const summaries =
    authorizedAppointments.map(
      (appointment):
        StaffAppointmentSummary => {

        const creator = rosterById.get(
          appointment.tiktokCreatorId
        );

        let assignmentReviewReason: string | undefined;

        if (
          canManageAssignments(staff) &&
          appointment.status === "scheduled"
        ) {
          const coach = managerAccounts.get(
            appointment.staffId
          );

          if (!creator) {
            assignmentReviewReason =
              "Creator is no longer on the agency roster.";
          } else if (
            !coach ||
            coach.accessStatus !== "active"
          ) {
            assignmentReviewReason =
              "Assigned coach is no longer active.";
          } else if (
            !canAccessAssignedCreator(
              coach,
              creator.group,
              assignments.get(
                creator.tiktokCreatorId
              ) ?? null
            )
          ) {
            assignmentReviewReason =
              "Coach no longer has access to this creator.";
          }
        }

        return {
          requiresAssignmentReview:
            Boolean(assignmentReviewReason),
          assignmentReviewReason,
          id: appointment.id,
          staffId: appointment.staffId,
          managerName:
            managerNames.get(
              appointment.staffId
            ) ?? "Agency Management",
          tiktokCreatorId:
            appointment.tiktokCreatorId,
          creatorUsername:
            creator?.username ??
            "Former Creator",
          managementGroup:
            creator
              ? normalizeManagementGroup(creator.group)
              : "Unavailable",
          startAt: appointment.startAt,
          endAt: appointment.endAt,
          durationMinutes:
            appointment.durationMinutes,
          status: appointment.status,
          topic: appointment.topic,

          version: appointment.version,
          cancelledAt:
            appointment.cancelledAt,
          cancelledById:
            appointment.cancelledById,
          cancellationReason:
            appointment.cancellationReason,
          completedAt:
            appointment.completedAt,
          rescheduledFromId:
            appointment.rescheduledFromId,
          rescheduledToId:
            appointment.rescheduledToId,
          rescheduledAt:
            appointment.rescheduledAt,
          rescheduledById:
            appointment.rescheduledById,
          rescheduledByRole:
            appointment.rescheduledByRole,
          reschedulingReason:
            appointment.reschedulingReason,

        };
      }
    );

  summaries.sort(
    (first, second) =>
      Date.parse(first.startAt) -
      Date.parse(second.startAt)
  );

  return {
    appointments: summaries,
    agencyWide,
    currentStaffId: staff.id,
  };
}
