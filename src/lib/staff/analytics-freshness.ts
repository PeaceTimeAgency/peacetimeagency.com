import "server-only";

import { getApprovedIdentityByTikTokId } from "@/lib/creator-identity";
import { getBackstageState } from "@/lib/analytics/backstage-state";
import { getLiveSessions } from "@/lib/analytics/db";

function latestTimestamp(values: string[]): string | null {
  let latest = -Infinity;

  for (const value of values) {
    const time = Date.parse(value);
    if (Number.isFinite(time)) {
      latest = Math.max(latest, time);
    }
  }

  return Number.isFinite(latest)
    ? new Date(latest).toISOString()
    : null;
}

export async function getAnalyticsFreshness(
  tiktokCreatorId: string
) {
  try {
    const identity =
      await getApprovedIdentityByTikTokId(tiktokCreatorId);

    if (!identity) {
      return {
        status: "identity_required" as const,
        officialUpdatedAt: null,
        sessionsUpdatedAt: null,
        latestStreamAt: null,
      };
    }

    const [backstage, sessions] = await Promise.all([
      getBackstageState(identity.internalId),
      getLiveSessions(identity.internalId),
    ]);

    if (sessions.some(s => s.creatorId !== identity.internalId)) {
      throw new Error("Analytics identity mismatch.");
    }

    return {
      status: "available" as const,
      officialUpdatedAt: latestTimestamp([
        ...backstage.monthly.map(r => r.importedAt),
        ...backstage.daily.map(r => r.importedAt),
      ]),
      sessionsUpdatedAt: latestTimestamp(
        sessions.map(s => s.importedAt)
      ),
      latestStreamAt: latestTimestamp(
        sessions.map(s => s.startTime)
      ),
    };
  } catch {
    return {
      status: "unavailable" as const,
      officialUpdatedAt: null,
      sessionsUpdatedAt: null,
      latestStreamAt: null,
    };
  }
}
