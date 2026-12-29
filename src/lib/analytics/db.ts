
import type { Redis } from "@upstash/redis";
import { redis } from "@/lib/redis";
import type { LiveSession } from "./types";

const ANALYTICS_PREFIX = "pta:analytics:v1";

export function getAnalyticsRedis(): Redis {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  const environment = process.env.PTA_ANALYTICS_NAMESPACE;

  if (!url || !token) {
    throw new Error(
      "Analytics database is unavailable."
    );
  }

  if (
    environment !== "production" &&
    environment !== "development"
  ) {
    throw new Error(
      "Analytics environment is not configured."
    );
  }

  return redis;
}

export function getCreatorKey(creatorId: string): string {
  if (!creatorId.trim()) {
    throw new Error("Creator ID is required.");
  }

  const environment =
    process.env.PTA_ANALYTICS_NAMESPACE;

  return `${ANALYTICS_PREFIX}:${environment}:creator:${encodeURIComponent(creatorId)}:sessions`;
}

export interface SaveAnalyticsResult {
  inserted: number;
  duplicates: number;
}

export async function saveLiveSessions(
  creatorId: string,
  sessions: LiveSession[]
): Promise<SaveAnalyticsResult> {
  const redis = getAnalyticsRedis();
  const key = getCreatorKey(creatorId);

  let inserted = 0;
  let duplicates = 0;

  if (sessions.length > 1000) {
    throw new Error(
      "A maximum of 1,000 sessions may be imported at once."
    );
  }

  for (const session of sessions) {
    if (
      session.creatorId !== creatorId ||
      session.id !== `${creatorId}:${session.startTime}`
    ) {
      throw new Error("Invalid session identity.");
    }
  }

  for (const session of sessions) {
    const result = await redis.hsetnx(
      key,
      session.startTime,
      JSON.stringify(session)
    );

    if (result === 1) {
      inserted++;
    } else {
      duplicates++;
    }
  }

  return { inserted, duplicates };
}

export async function getLiveSessions(
  creatorId: string
): Promise<LiveSession[]> {
  const redis = getAnalyticsRedis();
  const key = getCreatorKey(creatorId);

  const records = await redis.hgetall<
    Record<string, string | LiveSession>
  >(key);

  if (!records) {
    return [];
  }

  return Object.values(records)
    .map((record): LiveSession =>
      typeof record === "string"
        ? JSON.parse(record)
        : record
    )
    .sort(
      (a, b) =>
        Date.parse(b.startTime) -
        Date.parse(a.startTime)
    );
}

export async function getLiveSessionCount(
  creatorId: string
): Promise<number> {
  const redis = getAnalyticsRedis();

  return await redis.hlen(
    getCreatorKey(creatorId)
  );
}
