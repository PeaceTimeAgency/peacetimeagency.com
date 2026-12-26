export interface RecruitingMetric {
  value: number;
  change: number | null;
  infiniteChange: boolean;
}

export interface RecruitingReportRow {
  group: string;
  email: string;
  newCreators: RecruitingMetric;
  goLiveRate: RecruitingMetric;
  declineRate: RecruitingMetric;
  expirationRate: RecruitingMetric;
}

export interface RecruitingRecord extends RecruitingReportRow {
  staffId: string;
  periodStart: string;
  periodEnd: string;
  importedAt: string;
}

export interface RecruitingParseResult {
  rows: RecruitingReportRow[];
  errors: string[];
}
