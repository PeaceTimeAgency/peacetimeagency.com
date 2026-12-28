import {
  assertBackstageCreator,
  readBackstageTables,
} from "./html-tables";

import {
  isDailyPerformanceTable,
  parseDailyPerformance,
} from "./daily-parser";

import type {
  DailyPerformanceParseResult,
} from "./daily-types";

export interface DailyImportResult
  extends DailyPerformanceParseResult {
  creatorId: string;
  creatorUsername: string;
  dateFrom: string;
  dateTo: string;
}

export function prepareDailyImport(
  html: string,
  creatorId: string,
  expectedUsername: string
): DailyImportResult {
  if (!creatorId.trim()) {
    throw new Error("Missing creator ID.");
  }

  const creatorUsername = assertBackstageCreator(
    html,
    expectedUsername
  );

  const tables = readBackstageTables(html)
    .filter(isDailyPerformanceTable);

  if (tables.length === 0) {
    throw new Error("No supported daily analytics table found.");
  }

  if (tables.length !== 1) {
    throw new Error("Multiple daily analytics tables found.");
  }

  const result = parseDailyPerformance(
    tables[0],
    creatorId
  );

  if (result.errors.length > 0) {
    throw new Error(
      "Analytics import rejected: " +
      result.errors.length +
      " invalid daily record(s)."
    );
  }

  if (result.records.length === 0) {
    throw new Error("No valid daily analytics records found.");
  }

  const dates = result.records
    .map(record => record.date)
    .sort();

  return {
    ...result,
    creatorId,
    creatorUsername,
    dateFrom: dates[0],
    dateTo: dates[dates.length - 1],
  };
}
