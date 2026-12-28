import { getAnalyticsRedis } from "./db";
import { getDailyCreatorKey } from "./daily-db";
import {
  getMonthlyCreatorKey,
  getMonthlyPeriodField
} from "./monthly-db";
import {
  getBackstageRevisionKey,
  validateBackstageRevision
} from "./backstage-revision";
import { BACKSTAGE_ATOMIC_WRITE } from "./backstage-atomic";

import type { BackstageMergePlan } from "./backstage-merge";

export type BackstageWriteResult =
  | {
      status: "saved";
      revision: number;
      dailyRecords: number;
      monthlyRecords: number;
    }
  | {
      status: "unchanged" | "conflict";
      revision: number;
    };

function readRevision(value: unknown): number {
  if (
    typeof value === "string" &&
    /^\d+$/.test(value)
  ) {
    return validateBackstageRevision(Number(value));
  }

  return validateBackstageRevision(value);
}

// Internal only. Accepts a trusted server-generated plan.
// Never pass a client-supplied merge plan to this function.
export async function writeBackstageMerge(
  plan: BackstageMergePlan,
  expectedRevision: number,
  correctionsConfirmed: boolean
): Promise<BackstageWriteResult> {
  validateBackstageRevision(expectedRevision);

  if (expectedRevision >= Number.MAX_SAFE_INTEGER) {
    throw new Error("Analytics revision limit reached.");
  }

  const creatorId = plan.creatorId;

  if (
    !creatorId.trim() ||
    plan.schemaVersion !== 1 ||
    plan.daily.creatorId !== creatorId ||
    plan.monthly.creatorId !== creatorId
  ) {
    throw new Error("Invalid merge plan identity.");
  }

  if (
    (
      plan.requiresConfirmation ||
      plan.daily.requiresConfirmation ||
      plan.monthly.requiresConfirmation
    ) &&
    correctionsConfirmed !== true
  ) {
    throw new Error("Analytics corrections require confirmation.");
  }

  const daily: Record<string, string> =
    Object.create(null);

  const monthly: Record<string, string> =
    Object.create(null);

  for (const record of [
    ...plan.daily.inserts,
    ...plan.daily.updates
  ]) {
    if (
      record.creatorId !== creatorId ||
      record.schemaVersion !== 1 ||
      record.sourceTimeZone !== "UTC" ||
      record.source !== "backstage-html" ||
      Object.hasOwn(daily, record.date)
    ) {
      throw new Error("Invalid daily write record.");
    }

    daily[record.date] = JSON.stringify(record);
  }

  if (
    plan.monthly.action !== "insert" &&
    plan.monthly.action !== "update" &&
    plan.monthly.action !== "unchanged"
  ) {
    throw new Error("Invalid monthly write action.");
  }

  if (plan.monthly.action !== "unchanged") {
    const record = plan.monthly.record;

    if (
      record.creatorId !== creatorId ||
      record.schemaVersion !== 1 ||
      record.sourceTimeZone !== "UTC" ||
      record.source !== "backstage-html"
    ) {
      throw new Error("Invalid monthly write record.");
    }

    const field = getMonthlyPeriodField(
      record.periodStart,
      record.periodEnd
    );

    if (field !== plan.monthly.periodField) {
      throw new Error("Monthly reporting period mismatch.");
    }

    monthly[field] = JSON.stringify(record);
  }

  const dailyCount = Object.keys(daily).length;
  const monthlyCount = Object.keys(monthly).length;

  if (dailyCount > 31 || monthlyCount > 1) {
    throw new Error("Analytics write limit exceeded.");
  }

  const keys = [
    getDailyCreatorKey(creatorId),
    getMonthlyCreatorKey(creatorId),
    getBackstageRevisionKey(creatorId)
  ];

  const redis = getAnalyticsRedis();

  const result = await redis.eval<unknown[], unknown>(
    BACKSTAGE_ATOMIC_WRITE,
    keys,
    [
      String(expectedRevision),
      JSON.stringify(daily),
      JSON.stringify(monthly)
    ]
  );

  if (!Array.isArray(result)) {
    throw new Error("Invalid analytics storage response.");
  }

  const status = result[0];

  if (status === "conflict") {
    return {
      status,
      revision: readRevision(result[1])
    };
  }

  if (status === "unchanged") {
    const revision = readRevision(result[1]);

    if (
      revision !== expectedRevision ||
      dailyCount !== 0 ||
      monthlyCount !== 0
    ) {
      throw new Error("Unexpected unchanged response.");
    }

    return { status, revision };
  }

  if (status === "saved") {
    const revision = readRevision(result[1]);
    const dailyRecords = readRevision(result[2]);
    const monthlyRecords = readRevision(result[3]);

    if (
      revision !== expectedRevision + 1 ||
      dailyRecords !== dailyCount ||
      monthlyRecords !== monthlyCount
    ) {
      throw new Error("Unexpected analytics write response.");
    }

    return {
      status,
      revision,
      dailyRecords,
      monthlyRecords
    };
  }

  throw new Error("Analytics storage rejected the write.");
}
