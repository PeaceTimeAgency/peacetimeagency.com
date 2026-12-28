import type { DailyPerformance } from "./daily-types";

const METRIC_FIELDS = [
  "diamonds",
  "multiGuestDiamonds",
  "multiGuestHostDiamonds",
  "multiGuestGuestDiamonds",
  "ownLiveDiamonds",
  "impressions",
  "reachedAudience",
  "views",
  "viewers",
  "tapThroughRate",
  "durationSeconds",
  "averageWatchSeconds",
  "newFollowers",
  "thirtyDayFollowerChange",
  "gifts",
  "gifters",
  "giftingRate",
  "commenters",
  "commentingRate"
] as const;

export type DailyMetricField =
  typeof METRIC_FIELDS[number];

export interface DailyMetricChange {
  field: DailyMetricField;
  previous: number | null;
  incoming: number;
}

export interface DailyCorrection {
  date: string;
  changes: DailyMetricChange[];
}

export interface DailyMergePlan {
  creatorId: string;
  inserts: DailyPerformance[];
  updates: DailyPerformance[];
  unchangedDates: string[];
  corrections: DailyCorrection[];
  preservedMissingValues: number;
  totalDaysBefore: number;
  totalDaysAfter: number;
  requiresConfirmation: boolean;
}

function validateRecord(
  record: DailyPerformance,
  creatorId: string
): void {
  if (
    !record ||
    record.schemaVersion !== 1 ||
    record.creatorId !== creatorId ||
    record.sourceTimeZone !== "UTC" ||
    record.source !== "backstage-html" ||
    typeof record.date !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(record.date)
  ) {
    throw new Error("Invalid daily analytics identity.");
  }

  const date = new Date(`${record.date}T00:00:00Z`);

  if (
    !Number.isFinite(date.getTime()) ||
    date.toISOString().slice(0, 10) !== record.date
  ) {
    throw new Error("Invalid daily analytics date.");
  }

  for (const field of METRIC_FIELDS) {
    const value = record[field];

    if (value === null) continue;

    if (
      typeof value !== "number" ||
      !Number.isFinite(value)
    ) {
      throw new Error(`Invalid daily metric: ${field}`);
    }

    const isRate =
      field === "tapThroughRate" ||
      field === "giftingRate" ||
      field === "commentingRate";

    if (isRate) {
      if (value < 0 || value > 100) {
        throw new Error(`Invalid daily rate: ${field}`);
      }
    } else if (
      !Number.isSafeInteger(value) ||
      (value < 0 && field !== "thirtyDayFollowerChange")
    ) {
      throw new Error(`Invalid daily metric: ${field}`);
    }
  }
}

export function planDailyMerge(
  creatorId: string,
  existing: DailyPerformance[],
  incoming: DailyPerformance[]
): DailyMergePlan {
  if (!creatorId.trim()) {
    throw new Error("Creator ID is required.");
  }

  const stored = new Map<string, DailyPerformance>();
  const seen = new Set<string>();

  for (const record of existing) {
    validateRecord(record, creatorId);

    if (stored.has(record.date)) {
      throw new Error("Duplicate stored daily date.");
    }

    stored.set(record.date, record);
  }

  const plan: DailyMergePlan = {
    creatorId,
    inserts: [],
    updates: [],
    unchangedDates: [],
    corrections: [],
    preservedMissingValues: 0,
    totalDaysBefore: stored.size,
    totalDaysAfter: stored.size,
    requiresConfirmation: false
  };

  for (const record of incoming) {
    validateRecord(record, creatorId);

    if (seen.has(record.date)) {
      throw new Error("Duplicate incoming daily date.");
    }

    seen.add(record.date);

    const previous = stored.get(record.date);

    if (!previous) {
      plan.inserts.push({ ...record });
      continue;
    }

    const merged = { ...previous };
    const corrections: DailyMetricChange[] = [];
    let changed = false;

    for (const field of METRIC_FIELDS) {
      const oldValue = previous[field];
      const newValue = record[field];

      if (newValue === null) {
        if (oldValue !== null) {
          plan.preservedMissingValues++;
        }

        continue;
      }

      if (oldValue === newValue) continue;

      merged[field] = newValue;
      changed = true;

      if (oldValue !== null) {
        corrections.push({
          field,
          previous: oldValue,
          incoming: newValue
        });
      }
    }

    if (!changed) {
      plan.unchangedDates.push(record.date);
      continue;
    }

    merged.importedAt = record.importedAt;
    plan.updates.push(merged);

    if (corrections.length > 0) {
      plan.corrections.push({
        date: record.date,
        changes: corrections
      });
    }
  }

  plan.totalDaysAfter =
    plan.totalDaysBefore + plan.inserts.length;

  plan.requiresConfirmation =
    plan.corrections.length > 0;

  return plan;
}
