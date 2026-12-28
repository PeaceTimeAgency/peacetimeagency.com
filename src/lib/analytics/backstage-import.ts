import { assertBackstageReportSettings } from "./report-settings";
import { prepareDailyImport } from "./daily-import";
import { parseMonthlyOverview } from "./monthly-parser";
import type { DailyPerformance } from "./daily-types";
import type { MonthlyOverview } from "./monthly-types";

export interface BackstageImportPreview {
  schemaVersion: 1;
  creatorId: string;
  creatorUsername: string;
  monthly: MonthlyOverview;
  daily: DailyPerformance[];
  coverage: {
    periodStart: string;
    periodEnd: string;
    reportingDays: number;
    availableDays: number;
    missingDays: number;
    coveragePercent: number;
    complete: boolean;
  };
  warnings: string[];
  preparedAt: string;
}

export function prepareBackstageImport(
  html: string,
  creatorId: string,
  expectedUsername: string
): BackstageImportPreview {
  assertBackstageReportSettings(html);

  const daily = prepareDailyImport(
    html,
    creatorId,
    expectedUsername
  );

  const monthly = parseMonthlyOverview(
    html,
    creatorId,
    expectedUsername
  );

  if (!monthly.overview || monthly.errors.length > 0) {
    throw new Error(
      monthly.errors.join("; ") ||
      "Monthly overview is unavailable."
    );
  }

  const overview = monthly.overview;

  if (
    daily.creatorId !== overview.creatorId ||
    overview.creatorId !== creatorId
  ) {
    throw new Error("Creator identity mismatch.");
  }

  const dates = new Set<string>();

  for (const record of daily.records) {
    if (
      record.creatorId !== creatorId ||
      record.sourceTimeZone !== overview.sourceTimeZone
    ) {
      throw new Error("Inconsistent daily analytics identity.");
    }

    if (
      record.date < overview.periodStart ||
      record.date > overview.periodEnd
    ) {
      throw new Error("Daily record outside reporting period.");
    }

    if (dates.has(record.date)) {
      throw new Error("Duplicate daily analytics date.");
    }

    dates.add(record.date);
  }

  const reportingDays =
    (
      Date.parse(overview.periodEnd) -
      Date.parse(overview.periodStart)
    ) / 86400000 + 1;

  const availableDays = dates.size;
  const missingDays = reportingDays - availableDays;

  const coveragePercent = Math.round(
    availableDays / reportingDays * 10000
  ) / 100;

  const warnings = [...monthly.warnings];

  if (missingDays > 0) {
    warnings.push(
      "Daily history is incomplete. Missing dates are not zero."
    );
  }

  if (overview.diamonds.approximate) {
    warnings.push(
      "Monthly diamond total is rounded by Backstage."
    );
  }

  return {
    schemaVersion: 1,
    creatorId,
    creatorUsername: daily.creatorUsername,
    monthly: overview,
    daily: daily.records,
    coverage: {
      periodStart: overview.periodStart,
      periodEnd: overview.periodEnd,
      reportingDays,
      availableDays,
      missingDays,
      coveragePercent,
      complete: missingDays === 0
    },
    warnings,
    preparedAt: new Date().toISOString()
  };
}
