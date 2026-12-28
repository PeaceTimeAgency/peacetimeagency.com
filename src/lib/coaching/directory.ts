
import "server-only";

import { getCreatorSession } from "@/lib/creator-auth";

import {
  getApprovedIdentityByInternalId,
} from "@/lib/creator-identity";

import {
  getAgencyRoster,
} from "@/lib/roster/db";

import {
  getStaffDatabase,
} from "@/lib/staff/db";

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

import type {
  StaffRole,
} from "@/lib/staff/types";

import {
  getCoachingSchedule,
} from "./schedules";

import type {
  CoachingDuration,
} from "./types";

export interface CoachingManager {
  staffId: string;
  displayName: string;
  role: StaffRole;
  timeZone: string;
  allowedDurations: CoachingDuration[];
  bookingWindowDays: number;
  minimumNoticeMinutes: number;
}

const ROLE_ORDER: Record<StaffRole, number> = {
  owner: 0,
  general_manager: 1,
  manager: 2,
  education_manager: 3,
  recruiter: 4,
};

export async function getCreatorCoachingManagers():
  Promise<CoachingManager[]> {
  const session = await getCreatorSession();

  if (
    !session ||
    session.expiresAt <= Date.now()
  ) {
    throw new Error(
      "Please sign in to view coaching availability."
    );
  }

  const [identity, roster] =
    await Promise.all([
      getApprovedIdentityByInternalId(
        session.creatorId
      ),
      getAgencyRoster(),
    ]);

  if (!identity || !roster) {
    return [];
  }

  const matches = roster.creators.filter(
    (creator) =>
      creator.tiktokCreatorId ===
      identity.tiktokCreatorId
  );

  if (matches.length !== 1) {
    return [];
  }

  const creator = matches[0];

  const assignment = await getCreatorAssignment(
    creator.tiktokCreatorId
  );

  const { redis, prefix } =
    getStaffDatabase();

  const staffIds =
    await redis.smembers<string[]>(
      `${prefix}:registry`
    );

  if (
    !Array.isArray(staffIds) ||
    staffIds.length > 500 ||
    staffIds.some(
      (id) => !validStaffId(id)
    )
  ) {
    throw new Error(
      "Invalid coaching staff registry."
    );
  }

  const managers: CoachingManager[] = [];

  const batchSize = 20;

  for (
    let offset = 0;
    offset < staffIds.length;
    offset += batchSize
  ) {
    const batch = staffIds.slice(
      offset,
      offset + batchSize
    );

    const results = await Promise.all(
      batch.map(async (staffId) => {
        const staff =
          await getStaffAccountById(
            staffId
          );

        if (
          !staff ||
          staff.accessStatus !== "active" ||
          !canAccessAssignedCreator(
            staff,
            creator.group,
            assignment
          )
        ) {
          return null;
        }

        const schedule =
          await getCoachingSchedule(
            staff.id
          );

        if (!schedule.enabled) {
          return null;
        }

        const hasAvailability =
          schedule.weeklyAvailability.length > 0 ||
          schedule.exceptions.some(
            (exception) =>
              exception.type === "available" &&
              Date.parse(exception.endAt) >
                Date.now()
          );

        if (!hasAvailability) {
          return null;
        }

        const manager: CoachingManager = {
          staffId: staff.id,
          displayName: staff.displayName,
          role: staff.role,
          timeZone: schedule.timeZone,
          allowedDurations: [
            ...schedule.allowedDurations,
          ],
          bookingWindowDays:
            schedule.bookingWindowDays,
          minimumNoticeMinutes:
            schedule.minimumNoticeMinutes,
        };

        return manager;
      })
    );

    for (const manager of results) {
      if (manager !== null) {
        managers.push(manager);
      }
    }
  }

  return managers.sort(
    (first, second) =>
      ROLE_ORDER[first.role] -
        ROLE_ORDER[second.role] ||
      first.displayName.localeCompare(
        second.displayName
      )
  );
}
