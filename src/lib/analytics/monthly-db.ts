import { getAnalyticsRedis } from "./db";
import type { MonthlyOverview } from "./monthly-types";

const MONTHLY_ANALYTICS_PREFIX =
  "pta:analytics:monthly:v1";

export function getMonthlyCreatorKey(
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

  return `${MONTHLY_ANALYTICS_PREFIX}:${environment}:creator:${encodeURIComponent(creatorId)}:overviews`;
}

function validDate(value: string): boolean {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    return false;
  }

  const date = new Date(`${value}T00:00:00Z`);

  return Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === value;
}

export function getMonthlyPeriodField(
  periodStart: string,
  periodEnd: string
): string {
  if (
    !validDate(periodStart) ||
    !validDate(periodEnd) ||
    periodStart > periodEnd ||
    periodStart.slice(0, 7) !== periodEnd.slice(0, 7)
  ) {
    throw new Error("Invalid monthly reporting period.");
  }

  return `${periodStart}:${periodEnd}`;
}

export async function getMonthlyOverviews(
  creatorId: string
): Promise<MonthlyOverview[]> {
  const key = getMonthlyCreatorKey(creatorId);
  const redis = getAnalyticsRedis();

  const records = await redis.hgetall<
    Record<string, string | MonthlyOverview>
  >(key);

  if (!records) {
    return [];
  }

  return Object.entries(records)
    .map(([field, value]): MonthlyOverview => {
      const record =
        typeof value === "string"
          ? JSON.parse(value)
          : value;

      if (
        !record ||
        record.schemaVersion !== 1 ||
        record.creatorId !== creatorId ||
        record.sourceTimeZone !== "UTC" ||
        record.source !== "backstage-html" ||
        typeof record.periodStart !== "string" ||
        typeof record.periodEnd !== "string" ||
        record.month !== record.periodStart.slice(0, 7) ||
        field !== getMonthlyPeriodField(
          record.periodStart,
          record.periodEnd
        )
      ) {
        throw new Error(
          "Invalid stored monthly analytics record."
        );
      }

      return record;
    })
    .sort((a, b) =>
      b.month.localeCompare(a.month) ||
      a.periodStart.localeCompare(b.periodStart) ||
      b.periodEnd.localeCompare(a.periodEnd)
    );
}

export async function getLatestMonthlyOverview(
  creatorId: string,
  month: string
): Promise<MonthlyOverview | null> {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    throw new Error("Invalid reporting month.");
  }

  const records = await getMonthlyOverviews(creatorId);

  return records.find(
    record => record.month === month
  ) ?? null;
}

export async function getMonthlyOverviewCount(
  creatorId: string
): Promise<number> {
  const key = getMonthlyCreatorKey(creatorId);
  const redis = getAnalyticsRedis();

  return await redis.hlen(key);
}
