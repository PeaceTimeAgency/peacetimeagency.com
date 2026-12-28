
import "server-only";

import { getStaffSession } from "@/lib/staff/auth";
import { canAccessAssignedCreator } from "@/lib/assignments/permissions";
import { getCreatorAssignment } from "@/lib/assignments/read";
import { getAgencyRoster } from "@/lib/roster/db";
import { getApprovedIdentityByTikTokId } from "@/lib/creator-identity";

export async function authorizeStaffAnalyticsImport(
  tiktokCreatorId: string
) {
  const staff = await getStaffSession();

  if (!staff || staff.accessStatus !== "active") {
    throw new Error("Unauthorized.");
  }

  if (
    typeof tiktokCreatorId !== "string" ||
    !/^[0-9]{1,30}$/.test(tiktokCreatorId)
  ) {
    throw new Error("Invalid creator ID.");
  }

  const roster = await getAgencyRoster();

  if (!roster) {
    throw new Error("Agency roster unavailable.");
  }

  const matches = roster.creators.filter(
    (creator) =>
      creator.tiktokCreatorId === tiktokCreatorId
  );

  if (matches.length !== 1) {
    throw new Error("Creator unavailable.");
  }

  const creator = matches[0];

  const assignment = await getCreatorAssignment(
    tiktokCreatorId
  );

  if (
    !canAccessAssignedCreator(
      staff,
      creator.group,
      assignment
    )
  ) {
    throw new Error("Creator unavailable.");
  }

  const identity =
    await getApprovedIdentityByTikTokId(
      tiktokCreatorId
    );

  if (
    !identity ||
    identity.tiktokCreatorId !== tiktokCreatorId
  ) {
    throw new Error(
      "Creator identity approval is required before importing analytics."
    );
  }

  return {
    staffId: staff.id,
    staffRole: staff.role,
    tiktokCreatorId,
    internalId: identity.internalId,
    username: creator.username,
    managementGroup: creator.group,
    rosterImportId: roster.importId,
  };
}
