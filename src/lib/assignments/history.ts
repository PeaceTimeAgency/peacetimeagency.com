import "server-only";

import { getStaffSession } from "@/lib/staff/auth";
import { getAssignmentDatabase } from "./db";
import { canManageAssignments } from "./permissions";
import type { AssignmentHistory } from "./types";

const MAX_HISTORY_RECORDS = 10000;
const DISPLAY_LIMIT = 100;

function validStaffId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[a-z0-9_-]{3,64}$/.test(value)
  );
}

function validateHistory(
  id: string,
  record: AssignmentHistory
): AssignmentHistory {
  if (
    !record ||
    record.id !== id ||
    !/^\d{1,30}$/.test(record.tiktokCreatorId) ||
    !id.endsWith(":" + record.tiktokCreatorId) ||
    !validStaffId(record.changedBy) ||
    (
      record.previousStaffId !== null &&
      !validStaffId(record.previousStaffId)
    ) ||
    (
      record.newStaffId !== null &&
      !validStaffId(record.newStaffId)
    ) ||
    typeof record.changedAt !== "string" ||
    !Number.isFinite(Date.parse(record.changedAt)) ||
    typeof record.reason !== "string" ||
    !record.reason.trim() ||
    record.reason.length > 500 ||
    !["assigned", "transferred", "reset"].includes(record.action)
  ) {
    throw new Error("Invalid assignment history record.");
  }

  if (
    (record.action === "assigned" &&
      (record.previousStaffId !== null ||
       record.newStaffId === null)) ||
    (record.action === "transferred" &&
      (record.previousStaffId === null ||
       record.newStaffId === null ||
       record.previousStaffId === record.newStaffId)) ||
    (record.action === "reset" &&
      (record.previousStaffId === null ||
       record.newStaffId !== null))
  ) {
    throw new Error("Invalid assignment history transition.");
  }

  return record;
}

export async function getAssignmentHistory() {
  const staff = await getStaffSession();

  if (!staff || !canManageAssignments(staff)) {
    throw new Error("Assignment authorization required.");
  }

  const { redis, historyKey } = getAssignmentDatabase();

  const count = await redis.hlen(historyKey);

  if (count > MAX_HISTORY_RECORDS) {
    throw new Error("Assignment history exceeds retrieval limits.");
  }

  const records = await redis.hgetall<
    Record<string, AssignmentHistory>
  >(historyKey);

  const entries = Object.entries(records ?? {});

  if (entries.length > MAX_HISTORY_RECORDS) {
    throw new Error("Assignment history exceeds retrieval limits.");
  }

  const history = entries
    .map(([id, record]) => validateHistory(id, record))
    .sort((a, b) =>
      Date.parse(b.changedAt) - Date.parse(a.changedAt) ||
      b.id.localeCompare(a.id)
    );

  const currentStaff = await getStaffSession();

  if (
    !currentStaff ||
    currentStaff.id !== staff.id ||
    currentStaff.sessionVersion !== staff.sessionVersion ||
    !canManageAssignments(currentStaff)
  ) {
    throw new Error("Assignment authorization changed.");
  }

  return {
    totalRecords: history.length,
    records: history.slice(0, DISPLAY_LIMIT),
  };
}
