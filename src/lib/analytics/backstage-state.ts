import { getDailyPerformance } from "./daily-db";
import { getMonthlyOverviews } from "./monthly-db";
import { getBackstageRevision } from "./backstage-revision";

import type { DailyPerformance } from "./daily-types";
import type { MonthlyOverview } from "./monthly-types";

export interface BackstageState {
  creatorId: string;
  revision: number;
  daily: DailyPerformance[];
  monthly: MonthlyOverview[];
}

const MAX_READ_ATTEMPTS = 3;

export async function getBackstageState(
  creatorId: string
): Promise<BackstageState> {
  if (!creatorId.trim()) {
    throw new Error("Creator ID is required.");
  }

  for (
    let attempt = 0;
    attempt < MAX_READ_ATTEMPTS;
    attempt++
  ) {
    const before = await getBackstageRevision(
      creatorId
    );

    const [daily, monthly] = await Promise.all([
      getDailyPerformance(creatorId),
      getMonthlyOverviews(creatorId)
    ]);

    const after = await getBackstageRevision(
      creatorId
    );

    if (before === after) {
      return {
        creatorId,
        revision: after,
        daily,
        monthly
      };
    }
  }

  throw new Error(
    "Analytics changed during loading. Please try again."
  );
}
