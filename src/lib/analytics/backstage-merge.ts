import { prepareBackstageImport } from "./backstage-import";
import { planDailyMerge } from "./daily-merge";
import { planMonthlyMerge } from "./monthly-merge";

import type { DailyMergePlan } from "./daily-merge";
import type { MonthlyMergePlan } from "./monthly-merge";
import type { DailyPerformance } from "./daily-types";
import type { MonthlyOverview } from "./monthly-types";

export interface BackstageMergePlan {
  schemaVersion: 1;
  creatorId: string;
  creatorUsername: string;
  daily: DailyMergePlan;
  monthly: MonthlyMergePlan;
  coverage: {
    periodStart: string;
    periodEnd: string;
    reportingDays: number;
    uploadedDays: number;
    availableDays: number;
    missingDays: number;
    coveragePercent: number;
    complete: boolean;
  };
  requiresConfirmation: boolean;
  hasChanges: boolean;
  warnings: string[];
  preparedAt: string;
}

export function prepareBackstageMerge(
  html: string,
  creatorId: string,
  expectedUsername: string,
  existingDaily: DailyPerformance[],
  existingMonthly: MonthlyOverview[]
): BackstageMergePlan {
  const incoming = prepareBackstageImport(
    html,
    creatorId,
    expectedUsername
  );

  const daily = planDailyMerge(
    creatorId,
    existingDaily,
    incoming.daily
  );

  const monthly = planMonthlyMerge(
    creatorId,
    existingMonthly,
    incoming.monthly
  );

  const periodStart = incoming.monthly.periodStart;
  const periodEnd = incoming.monthly.periodEnd;
  const reportingDays = incoming.coverage.reportingDays;

  const dates = new Set<string>();

  for (const record of [
    ...existingDaily,
    ...incoming.daily
  ]) {
    if (
      record.date >= periodStart &&
      record.date <= periodEnd
    ) {
      dates.add(record.date);
    }
  }

  const availableDays = dates.size;
  const missingDays = reportingDays - availableDays;

  const warnings = incoming.warnings.filter(
    warning =>
      warning !==
      "Daily history is incomplete. Missing dates are not zero."
  );

  if (!periodStart.endsWith("-01")) {
    warnings.push(
      "Partial-month report. Totals reflect only the displayed reporting period."
    );
  }

  if (missingDays > 0) {
    warnings.push(
      "Daily history is incomplete. Missing dates are not zero."
    );
  }

  const requiresConfirmation =
    daily.requiresConfirmation ||
    monthly.requiresConfirmation;

  const hasChanges =
    daily.inserts.length > 0 ||
    daily.updates.length > 0 ||
    monthly.action !== "unchanged";

  return {
    schemaVersion: 1,
    creatorId,
    creatorUsername: incoming.creatorUsername,
    daily,
    monthly,
    coverage: {
      periodStart,
      periodEnd,
      reportingDays,
      uploadedDays: incoming.daily.length,
      availableDays,
      missingDays,
      coveragePercent:
        Math.round(availableDays / reportingDays * 10000) / 100,
      complete: missingDays === 0
    },
    requiresConfirmation,
    hasChanges,
    warnings,
    preparedAt: new Date().toISOString()
  };
}
