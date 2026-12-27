
import "server-only";

import { getStaffSession } from "@/lib/staff/auth";
import { canAccessAssignedCreator } from "@/lib/assignments/permissions";
import {
  getCreatorAssignment,
  getCreatorAssignments,
} from "@/lib/assignments/read";
import { normalizeManagementGroup } from "@/lib/assignments/types";
import { getAgencyRoster } from "@/lib/roster/db";
import { getApprovedIdentityByTikTokId } from "@/lib/creator-identity";
import { getLiveSessions } from "@/lib/analytics/db";
import { DEFAULT_ANALYTICS_TIMEZONE } from "@/lib/analytics/types";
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

  const assignments = await getCreatorAssignments();

  const creators = roster.creators
    .filter((creator) =>
      canAccessAssignedCreator(
        staff,
        creator.group,
        assignments.get(creator.tiktokCreatorId) ?? null
      )
    )
    .map((creator) => ({
      tiktokCreatorId: creator.tiktokCreatorId,
      username: creator.username,
      group: normalizeManagementGroup(creator.group),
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
    return null;
  }

  const profile = {
    tiktokCreatorId: creator.tiktokCreatorId,
    username: creator.username,
    group: normalizeManagementGroup(creator.group),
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
      monthlySessions: [],
      lastImportedAt: null,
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

  const monthFormatter = new Intl.DateTimeFormat("en-US", {
    timeZone: DEFAULT_ANALYTICS_TIMEZONE,
    year: "numeric",
    month: "2-digit",
  });

  const seenSessions = new Set<string>();

  const selectedSessions = sessions.filter((session) => {
    const timestamp = new Date(session.startTime);

    if (!Number.isFinite(timestamp.getTime())) {
      throw new Error("Invalid analytics session timestamp.");
    }

    const parts = monthFormatter.formatToParts(timestamp);

    const year = parts.find(
      (part) => part.type === "year"
    )?.value;

    const monthNumber = parts.find(
      (part) => part.type === "month"
    )?.value;

    if (`${year}-${monthNumber}` !== month) {
      return false;
    }

    if (seenSessions.has(session.id)) {
      return false;
    }

    seenSessions.add(session.id);
    return true;
  });

  const summary = summarizeMonthlyAnalytics(
    selectedSessions,
    month,
    DEFAULT_ANALYTICS_TIMEZONE
  );

  const monthlySessions = selectedSessions.map((session) => ({
    startTime: session.startTime,
    durationSeconds: session.durationSeconds,
    diamonds: session.diamonds,
    multiGuestDiamonds: session.multiGuestDiamonds,
    impressions: session.impressions,
    viewers: session.viewers,
    peakConcurrentViewers: session.peakConcurrentViewers,
    averageConcurrentViewers: session.averageConcurrentViewers,
    averageWatchSeconds: session.averageWatchSeconds,
    newFollowers: session.newFollowers,
    gifts: session.gifts,
    gifters: session.gifters,
    commenters: session.commenters,
  }));

  const importTimes = sessions
    .map((session) => Date.parse(session.importedAt))
    .filter((timestamp) => Number.isFinite(timestamp));

  const lastImportedAt =
    importTimes.length > 0
      ? new Date(Math.max(...importTimes)).toISOString()
      : null;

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
    monthlySessions,
    lastImportedAt,
  };
}


