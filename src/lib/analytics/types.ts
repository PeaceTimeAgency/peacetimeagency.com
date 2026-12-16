
// PTA Creator Analytics
// Private analytics data structures

export interface LiveSession {
  id: string;
  creatorId: string;

  // Session timing
  startTime: string;
  sourceStartTime: string;
  sourceTimeZone: string;
  durationSeconds: number;

  // Monetization
  diamonds: number;
  multiGuestDiamonds: number;
  gifts: number;
  gifters: number;

  // Traffic and viewership
  impressions: number;
  viewers: number;
  peakConcurrentViewers: number;
  averageConcurrentViewers: number;
  averageWatchSeconds: number;

  // Engagement
  commenters: number;
  newFollowers: number;

  // Import tracking
  importedAt: string;
}

export interface AnalyticsImportError {
  line: number;
  message: string;
  raw: string;
}

export interface AnalyticsImportResult {
  sessions: LiveSession[];
  errors: AnalyticsImportError[];
  duplicateCount: number;
  totalRows: number;
}

export const DEFAULT_ANALYTICS_TIMEZONE =
  "America/Chicago";
