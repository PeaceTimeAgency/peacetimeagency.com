
"use server";

import { checkSession } from "./actions";
import { Redis } from "@upstash/redis";
import { parseTikTokAnalytics } from "@/lib/analytics/parser";
import {
  saveLiveSessions,
  getLiveSessions,
} from "@/lib/analytics/db";
import {
  DEFAULT_ANALYTICS_TIMEZONE,
} from "@/lib/analytics/types";

async function requireAdmin() {
  const authorized = await checkSession();

  if (!authorized) {
    throw new Error("Unauthorized");
  }
}

async function validateCreator(creatorId: string) {
  if (
    typeof creatorId !== "string" ||
    !creatorId.trim() ||
    creatorId.length > 200
  ) {
    throw new Error("Invalid creator ID.");
  }

  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!url || !token) {
    throw new Error("Creator database unavailable.");
  }

  const redis = new Redis({ url, token });

  const registry = await redis.get<string[]>(
    "pta:creators_registry"
  );

  if (Array.isArray(registry) && registry.length > 0) {
    if (!registry.includes(creatorId)) {
      throw new Error("Creator not found.");
    }

    const creator = await redis.get<{ id: string }>(
      `pta:creator:${creatorId}`
    );

    if (!creator || creator.id !== creatorId) {
      throw new Error("Creator not found.");
    }

    return;
  }

  const legacy = await redis.get<{ id: string }[]>(
    "pta:creators_list"
  );

  if (
    !Array.isArray(legacy) ||
    !legacy.some((creator) => creator.id === creatorId)
  ) {
    throw new Error("Creator not found.");
  }
}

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

  if (
    typeof timeZone !== "string" ||
    timeZone.length > 100
  ) {
    throw new Error("Invalid time zone.");
  }

  try {
    new Intl.DateTimeFormat("en-US", {
      timeZone,
    });
  } catch {
    throw new Error("Invalid time zone.");
  }
}

export async function previewAnalyticsImportAction(
  creatorId: string,
  rawText: string,
  timeZone: string = DEFAULT_ANALYTICS_TIMEZONE
) {
  await requireAdmin();
  await validateCreator(creatorId);
  validateImport(rawText, timeZone);

  const result = parseTikTokAnalytics(
    rawText,
    creatorId,
    timeZone
  );

  const existing = await getLiveSessions(creatorId);

  const existingIds = new Set(
    existing.map((session) => session.id)
  );

  const newSessions = result.sessions.filter(
    (session) => !existingIds.has(session.id)
  );

  return {
    ...result,
    newSessionCount: newSessions.length,
    existingSessionCount:
      result.sessions.length - newSessions.length,
  };
}

export async function importAnalyticsAction(
  creatorId: string,
  rawText: string,
  timeZone: string = DEFAULT_ANALYTICS_TIMEZONE
) {
  await requireAdmin();
  await validateCreator(creatorId);
  validateImport(rawText, timeZone);

  const result = parseTikTokAnalytics(
    rawText,
    creatorId,
    timeZone
  );

  if (result.errors.length > 0) {
    return {
      success: false,
      error: "Resolve import errors before saving.",
      errors: result.errors,
    };
  }

  if (result.sessions.length === 0) {
    return {
      success: false,
      error: "No valid Live sessions found.",
    };
  }

  const saved = await saveLiveSessions(
    creatorId,
    result.sessions
  );

  return {
    success: true,
    inserted: saved.inserted,
    duplicates:
      saved.duplicates + result.duplicateCount,
  };
}

export async function getCreatorAnalyticsAction(
  creatorId: string
) {
  await requireAdmin();
  await validateCreator(creatorId);

  return await getLiveSessions(creatorId);
}
