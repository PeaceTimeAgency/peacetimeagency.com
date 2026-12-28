import "server-only";

import { getStaffSession } from "@/lib/staff/auth";
import { getAgencyRoster } from "@/lib/roster/db";
import { getAssignmentDatabase } from "./db";
import { canManageAssignments } from "./permissions";
import { getCreatorAssignments } from "./read";
import { getAssignmentStaffDirectory } from "./staff-directory";
import { normalizeManagementGroup } from "./types";

export async function getRosterManagementData() {
  const staff = await getStaffSession();

  if (!staff || !canManageAssignments(staff)) {
    throw new Error("Assignment authorization required.");
  }

  const { redis, revisionKey } = getAssignmentDatabase();

  const revisionBefore =
    (await redis.get<string>(revisionKey)) ?? "";

  const [roster, assignments, directory] = await Promise.all([
    getAgencyRoster(),
    getCreatorAssignments(),
    getAssignmentStaffDirectory(),
  ]);

  const revisionAfter =
    (await redis.get<string>(revisionKey)) ?? "";

  const latestRoster = await getAgencyRoster();

  if (
    revisionBefore !== revisionAfter ||
    roster?.importId !== latestRoster?.importId
  ) {
    throw new Error(
      "Roster or assignments changed. Refresh and try again."
    );
  }

  const currentStaff = await getStaffSession();

  if (
    !currentStaff ||
    currentStaff.id !== staff.id ||
    currentStaff.sessionVersion !== staff.sessionVersion ||
    !canManageAssignments(currentStaff)
  ) {
    throw new Error("Assignment authorization changed.");
  }

  if (!roster) {
    return null;
  }

  const managers = [...directory.values()]
    .filter((manager) => manager.eligible)
    .map((manager) => ({
      id: manager.id,
      displayName: manager.displayName,
      role: manager.role,
    }))
    .sort((a, b) =>
      a.displayName.localeCompare(b.displayName)
    );

  const creators = roster.creators.map((creator) => {
    const assignment =
      assignments.get(creator.tiktokCreatorId) ?? null;

    const manager = assignment
      ? directory.get(assignment.staffId)
      : undefined;

    const group = normalizeManagementGroup(creator.group);

    const requiresReview =
      assignment !== null && (!manager || !manager.eligible);

    const effectiveManager = assignment
      ? manager?.displayName ?? "Unknown staff"
      : group === "Nick's Group"
        ? "Nick's Group"
        : creator.managerIdentity ?? "Unassigned";

    return {
      tiktokCreatorId: creator.tiktokCreatorId,
      username: creator.username,
      backstageGroup: group,
      backstageManager: creator.managerIdentity,
      effectiveManager,
      assignedStaffId: assignment?.staffId ?? null,
      assignmentSource: assignment
        ? ("manual" as const)
        : ("backstage" as const),
      assignedAt: assignment?.assignedAt ?? null,
      assignmentReason: assignment?.reason ?? null,
      requiresReview,
      diamondsL30D: creator.diamondsL30D,
      validLiveDaysL30D: creator.validLiveDaysL30D,
      liveDurationL30D: creator.liveDurationL30D,
    };
  }).sort((a, b) =>
    a.username.localeCompare(b.username)
  );

  return {
    rosterImportId: roster.importId,
    importedAt: roster.importedAt,
    exportedAt: roster.exportedAt,
    revision: revisionAfter,
    managers,
    creators,
    statistics: {
      totalCreators: creators.length,
      manualAssignments: creators.filter(
        (creator) => creator.assignmentSource === "manual"
      ).length,
      backstageAssignments: creators.filter(
        (creator) => creator.assignmentSource === "backstage"
      ).length,
      requiresReview: creators.filter(
        (creator) => creator.requiresReview
      ).length,
    },
  };
}

export type RosterManagementData = NonNullable<
  Awaited<ReturnType<typeof getRosterManagementData>>
>;
