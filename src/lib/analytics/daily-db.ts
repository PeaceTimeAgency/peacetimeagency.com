import { getAnalyticsRedis } from "./db";
import type { DailyPerformance } from "./daily-types";

const DAILY_ANALYTICS_PREFIX = "pta:analytics:daily:v1";

export function getDailyCreatorKey(
  creatorId: string
): string {
  if (!creatorId.trim()) {
    throw new Error("Creator ID is required.");
  }

  const environment =
    process.env.PTA_ANALYTICS_NAMESPACE;

  if (
    environment !== "production" &&
    environment !== "development"
  ) {
    throw new Error(
      "Analytics environment is not configured."
    );
  }

  return `${DAILY_ANALYTICS_PREFIX}:${environment}:creator:${encodeURIComponent(creatorId)}:days`;
}

export async function getDailyPerformance(
  creatorId: string
): Promise<DailyPerformance[]> {
  const key = getDailyCreatorKey(creatorId);
  const redis = getAnalyticsRedis();

  const records = await redis.hgetall<
    Record<string, string | DailyPerformance>
  >(key);

  if (!records) return [];

  return Object.entries(records)
    .map(([date, value]): DailyPerformance => {
      const record = typeof value === "string"
        ? JSON.parse(value)
        : value;

      if (
        !record ||
        record.schemaVersion !== 1 ||
        record.creatorId !== creatorId ||
        record.date !== date ||
        record.sourceTimeZone !== "UTC" ||
        record.source !== "backstage-html"
      ) {
        throw new Error(
          "Invalid stored daily analytics record."
        );
      }

      return record;
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

export async function getDailyPerformanceCount(
  creatorId: string
): Promise<number> {
  const key = getDailyCreatorKey(creatorId);
  const redis = getAnalyticsRedis();

  return await redis.hlen(key);
}
