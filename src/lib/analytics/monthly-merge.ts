import type {
  MonthlyOverview,
  OverviewMetric
} from "./monthly-types";

import { getMonthlyPeriodField } from "./monthly-db";

const METRICS = [
  "diamonds",
  "validLiveDays",
  "averageWatchSeconds",
  "durationSeconds",
  "liveStreams",
  "newFollowers",
  "tapThroughRate",
  "giftingRate"
] as const;

const TRAFFIC = [
  "liveFeed",
  "forYouFeed",
  "following",
  "share",
  "other"
] as const;

export interface MonthlyMergePlan {
  creatorId: string;
  action: "insert" | "update" | "unchanged";
  periodField: string;
  record: MonthlyOverview;
  previousRecord: MonthlyOverview | null;
  changedFields: string[];
  requiresConfirmation: boolean;
  totalSnapshotsBefore: number;
  totalSnapshotsAfter: number;
}

function validDate(value: string): boolean {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) return false;

  const date = new Date(`${value}T00:00:00Z`);

  return Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === value;
}

function validateNumber(
  value: number | null,
  rate: boolean
): void {
  if (value === null) return;

  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < 0 ||
    (rate ? value > 100 : !Number.isSafeInteger(value))
  ) {
    throw new Error("Invalid monthly metric.");
  }
}

function validateMetric(
  metric: OverviewMetric,
  rate: boolean
): void {
  if (!metric || typeof metric !== "object") {
    throw new Error("Missing monthly metric.");
  }

  validateNumber(metric.value, rate);
  validateNumber(metric.previousValue, rate);

  if (
    typeof metric.approximate !== "boolean" ||
    typeof metric.previousApproximate !== "boolean" ||
    (metric.displayValue !== null &&
      typeof metric.displayValue !== "string") ||
    (metric.previousDisplayValue !== null &&
      typeof metric.previousDisplayValue !== "string") ||
    (metric.changePercent !== null &&
      (typeof metric.changePercent !== "number" ||
       !Number.isFinite(metric.changePercent)))
  ) {
    throw new Error("Invalid monthly metric metadata.");
  }
}

function validateRecord(
  record: MonthlyOverview,
  creatorId: string
): string {
  if (
    !record ||
    record.schemaVersion !== 1 ||
    record.creatorId !== creatorId ||
    record.sourceTimeZone !== "UTC" ||
    record.source !== "backstage-html"
  ) {
    throw new Error("Invalid monthly analytics identity.");
  }

  const field = getMonthlyPeriodField(
    record.periodStart,
    record.periodEnd
  );

  if (record.month !== record.periodStart.slice(0, 7)) {
    throw new Error("Invalid reporting month.");
  }

  const from = record.previousPeriodStart;
  const to = record.previousPeriodEnd;

  if (from !== null || to !== null) {
    if (
      from === null ||
      to === null ||
      !validDate(from) ||
      !validDate(to) ||
      from > to ||
      to >= record.periodStart
    ) {
      throw new Error("Invalid comparison period.");
    }
  }

  for (const key of METRICS) {
    validateMetric(
      record[key],
      key === "tapThroughRate" ||
      key === "giftingRate"
    );
  }

  const reportingDays =
    (Date.parse(record.periodEnd) -
     Date.parse(record.periodStart)) / 86400000 + 1;

  if (
    record.validLiveDays.value !== null &&
    record.validLiveDays.value > reportingDays
  ) {
    throw new Error("Valid Live days exceed reporting period.");
  }

  if (!record.trafficSources) {
    throw new Error("Missing traffic sources.");
  }

  for (const key of TRAFFIC) {
    validateNumber(record.trafficSources[key], true);
  }

  return field;
}

function metricSignature(metric: OverviewMetric): string {
  return JSON.stringify([
    metric.value,
    metric.approximate,
    metric.previousValue,
    metric.previousApproximate,
    metric.changePercent
  ]);
}

export function planMonthlyMerge(
  creatorId: string,
  existing: MonthlyOverview[],
  incoming: MonthlyOverview
): MonthlyMergePlan {
  if (!creatorId.trim()) {
    throw new Error("Creator ID is required.");
  }

  const stored = new Map<string, MonthlyOverview>();

  for (const record of existing) {
    const field = validateRecord(record, creatorId);

    if (stored.has(field)) {
      throw new Error("Duplicate stored monthly period.");
    }

    stored.set(field, record);
  }

  const periodField = validateRecord(incoming, creatorId);
  const previous = stored.get(periodField);

  const plan: MonthlyMergePlan = {
    creatorId,
    action: "insert",
    periodField,
    record: structuredClone(incoming),
    previousRecord: previous
      ? structuredClone(previous)
      : null,
    changedFields: [],
    requiresConfirmation: false,
    totalSnapshotsBefore: stored.size,
    totalSnapshotsAfter: stored.size + 1
  };

  if (!previous) return plan;

  plan.totalSnapshotsAfter = stored.size;

  for (const key of METRICS) {
    if (
      metricSignature(previous[key]) !==
      metricSignature(incoming[key])
    ) {
      plan.changedFields.push(key);
    }
  }

  for (const key of TRAFFIC) {
    if (
      previous.trafficSources[key] !==
      incoming.trafficSources[key]
    ) {
      plan.changedFields.push(`trafficSources.${key}`);
    }
  }

  if (
    previous.previousPeriodStart !== incoming.previousPeriodStart ||
    previous.previousPeriodEnd !== incoming.previousPeriodEnd
  ) {
    plan.changedFields.push("comparisonPeriod");
  }

  if (plan.changedFields.length === 0) {
    plan.action = "unchanged";
    plan.record = structuredClone(previous);
    return plan;
  }

  plan.action = "update";
  plan.requiresConfirmation = true;

  return plan;
}
