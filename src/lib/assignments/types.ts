export const ASSIGNMENT_SCHEMA_VERSION = 1;

export const DEFAULT_MANAGEMENT_GROUP = "Nick's Group";

export interface CreatorAssignment {
  schemaVersion: number;
  tiktokCreatorId: string;
  staffId: string;
  assignedBy: string;
  assignedAt: string;
  reason: string;
  version: number;
}

export interface AssignmentHistory {
  id: string;
  tiktokCreatorId: string;
  previousStaffId: string | null;
  newStaffId: string | null;
  changedBy: string;
  changedAt: string;
  reason: string;
  action: "assigned" | "transferred" | "reset";
}

export function normalizeManagementGroup(
  group: string | null | undefined
): string {
  const value = group?.trim();

  if (!value || value.toLowerCase() === "not in a group") {
    return DEFAULT_MANAGEMENT_GROUP;
  }

  return value;
}
