import "server-only";

import { getBackstageState } from "./backstage-state";

export async function getBackstageDisplay(
  creatorId: string,
  month: string
) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    throw new Error("Invalid reporting month.");
  }

  const state = await getBackstageState(creatorId);

  const overview = state.monthly.find(
    record => record.month === month
  ) ?? null;

  const daily = state.daily.filter(
    record => record.date.slice(0, 7) === month
  );

  const coveredDays = overview
    ? daily.filter(record =>
        record.date >= overview.periodStart &&
        record.date <= overview.periodEnd
      ).length
    : 0;

  const reportingDays = overview
    ? Math.round(
        (
          Date.parse(overview.periodEnd + "T00:00:00Z") -
          Date.parse(overview.periodStart + "T00:00:00Z")
        ) / 86400000
      ) + 1
    : 0;

  return {
    overview,
    daily,
    coveredDays,
    reportingDays
  };
}

export type BackstageDisplay =
  Awaited<ReturnType<typeof getBackstageDisplay>>;
