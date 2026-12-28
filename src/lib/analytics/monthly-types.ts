export interface OverviewMetric {
  value: number | null;
  displayValue: string | null;
  approximate: boolean;
  previousValue: number | null;
  previousDisplayValue: string | null;
  previousApproximate: boolean;
  changePercent: number | null;
}

export interface MonthlyTrafficSources {
  liveFeed: number | null;
  forYouFeed: number | null;
  following: number | null;
  share: number | null;
  other: number | null;
}

export interface MonthlyOverview {
  schemaVersion: 1;
  creatorId: string;
  month: string;
  periodStart: string;
  periodEnd: string;
  previousPeriodStart: string | null;
  previousPeriodEnd: string | null;
  sourceTimeZone: "UTC";

  diamonds: OverviewMetric;
  validLiveDays: OverviewMetric;
  averageWatchSeconds: OverviewMetric;
  durationSeconds: OverviewMetric;
  liveStreams: OverviewMetric;
  newFollowers: OverviewMetric;
  tapThroughRate: OverviewMetric;
  giftingRate: OverviewMetric;

  trafficSources: MonthlyTrafficSources;

  importedAt: string;
  source: "backstage-html";
}

export interface MonthlyOverviewParseResult {
  overview: MonthlyOverview | null;
  errors: string[];
  warnings: string[];
}
