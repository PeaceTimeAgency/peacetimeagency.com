
import {
  DEFAULT_ANALYTICS_TIMEZONE,
  type LiveSession,
} from "./types";

export interface MonthlyAnalyticsSummary {
  month: string;
  timeZone: string;
  sessionCount: number;
  diamonds: number;
  multiGuestDiamonds: number;
  totalLiveSeconds: number;
  totalLiveHours: number;
  activeDays: number;
  impressions: number;
  viewers: number;
  gifts: number;
  gifters: number;
  commenters: number;
  newFollowers: number;
  peakConcurrentViewers: number;
  averageConcurrentViewers: number;
  averageWatchSeconds: number;
  creatorTier: "Creator" | "Rising" | "Elite" | "Star";
  qualifyingLiveDays: null;
  qualifyingLiveHours: null;
}

function getLocalDate(
  date: Date,
  timeZone: string
): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const get = (type: string) =>
    parts.find((part) => part.type === type)?.value;

  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function getCurrentAnalyticsMonth(
  timeZone: string = DEFAULT_ANALYTICS_TIMEZONE
): string {
  return getLocalDate(new Date(), timeZone).slice(0, 7);
}

export function getCreatorTier(
  diamonds: number
): MonthlyAnalyticsSummary["creatorTier"] {
  if (diamonds >= 200000) return "Star";
  if (diamonds >= 100000) return "Elite";
  if (diamonds >= 10000) return "Rising";

  return "Creator";
}

export function summarizeMonthlyAnalytics(
  sessions: LiveSession[],
  month: string = getCurrentAnalyticsMonth(),
  timeZone: string = DEFAULT_ANALYTICS_TIMEZONE
): MonthlyAnalyticsSummary {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    throw new Error("Invalid analytics month.");
  }

  const activeDates = new Set<string>();
  const seenSessions = new Set<string>();

  let sessionCount = 0;
  let diamonds = 0;
  let multiGuestDiamonds = 0;
  let totalLiveSeconds = 0;
  let impressions = 0;
  let viewers = 0;
  let gifts = 0;
  let gifters = 0;
  let commenters = 0;
  let newFollowers = 0;
  let peakConcurrentViewers = 0;
  let weightedConcurrentViewers = 0;
  let weightedWatchSeconds = 0;

  for (const session of sessions) {
    const date = new Date(session.startTime);

    if (!Number.isFinite(date.getTime())) {
      throw new Error("Invalid session start time.");
    }

    const localDate = getLocalDate(date, timeZone);

    if (localDate.slice(0, 7) !== month) {
      continue;
    }

    if (seenSessions.has(session.id)) {
      continue;
    }

    seenSessions.add(session.id);
    activeDates.add(localDate);

    sessionCount++;

    diamonds += session.diamonds;
    multiGuestDiamonds += session.multiGuestDiamonds;
    totalLiveSeconds += session.durationSeconds;
    impressions += session.impressions;
    viewers += session.viewers;
    gifts += session.gifts;
    gifters += session.gifters;
    commenters += session.commenters;
    newFollowers += session.newFollowers;

    peakConcurrentViewers = Math.max(
      peakConcurrentViewers,
      session.peakConcurrentViewers
    );

    weightedConcurrentViewers +=
      session.averageConcurrentViewers *
      session.durationSeconds;

    weightedWatchSeconds +=
      session.averageWatchSeconds *
      session.viewers;
  }

  return {
    month,
    timeZone,
    sessionCount,
    diamonds,
    multiGuestDiamonds,
    totalLiveSeconds,

    totalLiveHours:
      Math.round((totalLiveSeconds / 3600) * 100) / 100,

    activeDays: activeDates.size,
    impressions,
    viewers,
    gifts,
    gifters,
    commenters,
    newFollowers,
    peakConcurrentViewers,

    averageConcurrentViewers:
      totalLiveSeconds > 0
        ? Math.round(
            (weightedConcurrentViewers /
              totalLiveSeconds) * 10
          ) / 10
        : 0,

    averageWatchSeconds:
      viewers > 0
        ? Math.round(weightedWatchSeconds / viewers)
        : 0,

    creatorTier: getCreatorTier(diamonds),

    qualifyingLiveDays: null,
    qualifyingLiveHours: null,
  };
}
