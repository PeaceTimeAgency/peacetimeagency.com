export interface DailyPerformance {
  schemaVersion: 1;
  creatorId: string;
  date: string;
  sourceTimeZone: "UTC";

  diamonds: number | null;
  multiGuestDiamonds: number | null;
  multiGuestHostDiamonds: number | null;
  multiGuestGuestDiamonds: number | null;
  ownLiveDiamonds: number | null;

  impressions: number | null;
  reachedAudience: number | null;
  views: number | null;
  viewers: number | null;
  tapThroughRate: number | null;

  durationSeconds: number | null;
  averageWatchSeconds: number | null;

  newFollowers: number | null;
  thirtyDayFollowerChange: number | null;

  gifts: number | null;
  gifters: number | null;
  giftingRate: number | null;

  commenters: number | null;
  commentingRate: number | null;

  importedAt: string;
  source: "backstage-html";
}

export interface DailyPerformanceImportError {
  row: number;
  field: string;
  message: string;
}

export interface DailyPerformanceParseResult {
  records: DailyPerformance[];
  errors: DailyPerformanceImportError[];
  totalRows: number;
}
