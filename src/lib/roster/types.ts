export const ROSTER_SCHEMA_VERSION = 1;

export const MAX_ROSTER_ROWS = 5000;
export const MAX_ROSTER_FILE_BYTES = 5 * 1024 * 1024;

export interface AgencyRosterCreator {
  tiktokCreatorId: string;
  username: string;
  group: string | null;

  // Management and recruitment
  managerIdentity: string | null;
  invitedBy: string | null;
  invitationType: string | null;

  // Creator status
  graduationStatus: string | null;
  tierStatus: string | null;
  tierLastMonth: number | null;
  relationshipStatus: string | null;
  subscriptionStatus: string | null;
  promotePermission: string | null;
  contentType: string | null;

  // Dates and activity
  joinTime: string | null;
  daysSinceJoining: number | null;
  lastLive: string | null;
  managementRelationshipDates: string | null;
  renewedManagementRelationshipDates: string | null;

  // Profile statistics
  followers: number | null;
  videos: number | null;
  likes: number | null;

  // Rolling 30-day statistics
  diamondsL30D: number | null;
  validLiveDaysL30D: number | null;
  liveDurationL30D: number | null;
  fanClubDiamondsL30D: number | null;
  activeFanClubMembersL30D: number | null;

  // TikTok Star Creator status
  achievedStarCreator: boolean | null;
  starCreatorDaysThisMonth: number | null;
}

export interface RosterImportIssue {
  row: number;
  field: string;
  message: string;
}

export interface RosterParseResult {
  schemaVersion: number;
  exportedAt: string | null;
  creators: AgencyRosterCreator[];
  errors: RosterImportIssue[];
  warnings: RosterImportIssue[];
}

export interface AgencyRosterSnapshot {
  schemaVersion: number;
  importId: string;
  importedAt: string;
  exportedAt: string | null;
  creatorCount: number;
  creators: AgencyRosterCreator[];
}
