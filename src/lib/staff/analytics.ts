
import "server-only";

import { getStaffSession } from "@/lib/staff/auth";
import { canAccessManagementGroup } from "@/lib/staff/permissions";
import { getAgencyRoster } from "@/lib/roster/db";
import { getApprovedIdentityByTikTokId } from "@/lib/creator-identity";
import { getLiveSessions } from "@/lib/analytics/db";
import {
  getCurrentAnalyticsMonth,
  summarizeMonthlyAnalytics,
} from "@/lib/analytics/summary";

export async function getStaffAnalyticsDirectory() {
  const staff = await getStaffSession();

  if (!staff || staff.accessStatus !== "active") {
    throw new Error("Staff authorization required.");
  }

  const roster = await getAgencyRoster();

  if (!roster) {
    return null;
  }

  const creators = roster.creators
    .filter((creator) =>
      canAccessManagementGroup(
        staff,
        creator.group ?? ""
      )
    )
    .map((creator) => ({
      tiktokCreatorId: creator.tiktokCreatorId,
      username: creator.username,
      group: creator.group,
      managerIdentity: creator.managerIdentity,
      diamondsL30D: creator.diamondsL30D,
      validLiveDaysL30D: creator.validLiveDaysL30D,
      liveDurationL30D: creator.liveDurationL30D,
    }))
    .sort((a, b) =>
      a.username.localeCompare(b.username)
    );

  return {
    importedAt: roster.importedAt,
    exportedAt: roster.exportedAt,
    creatorCount: creators.length,
    creators,
  };
}

export async function getStaffCreatorAnalytics(
  tiktokCreatorId: string,
  month: string = getCurrentAnalyticsMonth()
) {
  const staff = await getStaffSession();

  if (!staff || staff.accessStatus !== "active") {
    throw new Error("Staff authorization required.");
  }

  if (
    typeof tiktokCreatorId !== "string" ||
    !/^[0-9]{1,30}$/.test(tiktokCreatorId)
  ) {
    return null;
  }

  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    throw new Error("Invalid analytics month.");
  }

  const roster = await getAgencyRoster();

  if (!roster) {
    return null;
  }

  const matches = roster.creators.filter(
    (creator) =>
      creator.tiktokCreatorId === tiktokCreatorId
  );

  if (matches.length !== 1) {
    return null;
  }

  const creator = matches[0];

  if (
    !canAccessManagementGroup(
      staff,
      creator.group ?? ""
    )
  ) {
    return null;
  }

  const profile = {
    tiktokCreatorId: creator.tiktokCreatorId,
    username: creator.username,
    group: creator.group,
    managerIdentity: creator.managerIdentity,
    diamondsL30D: creator.diamondsL30D,
    validLiveDaysL30D: creator.validLiveDaysL30D,
    liveDurationL30D: creator.liveDurationL30D,
  };

  const identity =
    await getApprovedIdentityByTikTokId(
      tiktokCreatorId
    );

  if (!identity) {
    return {
      creator: profile,
      status: "identity_required" as const,
      month,
      summary: null,
      totalImportedSessions: 0,
    };
  }

  const sessions = await getLiveSessions(
    identity.internalId
  );

  if (
    sessions.some(
      (session) =>
        session.creatorId !== identity.internalId
    )
  ) {
    throw new Error("Analytics identity mismatch.");
  }

  const summary = summarizeMonthlyAnalytics(
    sessions,
    month
  );

  return {
    creator: profile,
    status:
      summary.sessionCount > 0
        ? ("available" as const)
        : ("no_data" as const),
    month,
    summary:
      summary.sessionCount > 0 ? summary : null,
    totalImportedSessions: sessions.length,
  };
}
