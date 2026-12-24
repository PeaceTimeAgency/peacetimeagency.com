
"use server";

import { authorizeStaffAnalyticsImport } from "@/lib/staff/analytics-import";
import { parseTikTokAnalytics } from "@/lib/analytics/parser";
import { getLiveSessions } from "@/lib/analytics/db";
import { DEFAULT_ANALYTICS_TIMEZONE } from "@/lib/analytics/types";
import {
  enforceImportRateLimit,
  createImportPreviewToken,
} from "@/lib/staff/import-security";

function validateImport(
  rawText: string,
  timeZone: string
) {
  if (
    typeof rawText !== "string" ||
    !rawText.trim()
  ) {
    throw new Error("No analytics data provided.");
  }

  if (rawText.length > 250000) {
    throw new Error("Import is too large.");
  }

  const allowedTimeZones = [
    "America/Chicago",
    "America/New_York",
    "America/Denver",
    "America/Los_Angeles",
    "UTC",
  ];

  if (!allowedTimeZones.includes(timeZone)) {
    throw new Error("Invalid source time zone.");
  }
}

export async function previewStaffAnalyticsImportAction(
  tiktokCreatorId: string,
  rawText: string,
  timeZone: string = DEFAULT_ANALYTICS_TIMEZONE
) {
  const target =
    await authorizeStaffAnalyticsImport(
      tiktokCreatorId
    );

  await enforceImportRateLimit(
    target.staffId,
    "preview"
  );

  validateImport(rawText, timeZone);

  const result = parseTikTokAnalytics(
    rawText,
    target.internalId,
    timeZone
  );

  const existing = await getLiveSessions(
    target.internalId
  );

  if (
    existing.some(
      (session) =>
        session.creatorId !== target.internalId
    )
  ) {
    throw new Error("Analytics identity mismatch.");
  }

  const existingIds = new Set(
    existing.map((session) => session.id)
  );

  const newSessions = result.sessions.filter(
    (session) => !existingIds.has(session.id)
  );

  const canConfirm =
    result.errors.length === 0 &&
    newSessions.length > 0 &&
    result.sessions.length <= 1000;

  const confirmation = canConfirm
    ? await createImportPreviewToken({
        staffId: target.staffId,
        tiktokCreatorId: target.tiktokCreatorId,
        internalId: target.internalId,
        rosterImportId: target.rosterImportId,
        rawText,
        timeZone,
      })
    : null;

  return {
    username: target.username,
    tiktokCreatorId: target.tiktokCreatorId,
    managementGroup: target.managementGroup,
    totalRows: result.totalRows,
    duplicateCount: result.duplicateCount,
    errors: result.errors,
    newSessionCount: newSessions.length,
    existingSessionCount:
      result.sessions.length - newSessions.length,
    canConfirm,
    exceedsSessionLimit:
      result.sessions.length > 1000,
    previewToken: confirmation?.token ?? null,
    expiresAt: confirmation?.expiresAt ?? null,
    sessions: result.sessions.map((session) => ({
      startTime: session.startTime,
      sourceStartTime: session.sourceStartTime,
      durationSeconds: session.durationSeconds,
      diamonds: session.diamonds,
      impressions: session.impressions,
      viewers: session.viewers,
    })),
  };
}
