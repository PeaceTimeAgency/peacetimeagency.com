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

export async function getAssignmentHistory(
  requestedPage = 1
) {
  const staff = await getStaffSession();

  if (!staff || !canManageAssignments(staff)) {
    throw new Error("Assignment authorization required.");
  }

  if (
    !Number.isSafeInteger(requestedPage) ||
    requestedPage < 1
  ) {
    throw new Error("Invalid history page.");
  }

  const { redis, historyKey, historyIndexKey } =
    getAssignmentDatabase();

  const result = await redis.eval<
    string[],
    [number, number, string[], unknown[]]
  >(`
    local count = redis.call('HLEN', KEYS[1])
    local indexed = redis.call('ZCARD', KEYS[2])

    if count ~= indexed then
      return {-1, 1, {}, {}}
    end

    local limit = tonumber(ARGV[1])
    local pages = math.max(1, math.ceil(count / limit))
    local page = math.min(tonumber(ARGV[2]), pages)
    local offset = (page - 1) * limit

    local ids = redis.call(
      'ZREVRANGE', KEYS[2],
      offset, offset + limit - 1
    )

    local records = {}

    for _, id in ipairs(ids) do
      local raw = redis.call('HGET', KEYS[1], id)

      if not raw then
        return {-1, 1, {}, {}}
      end

      table.insert(records, raw)
    end

    return {count, page, ids, records}
  `, [
    historyKey,
    historyIndexKey,
  ], [
    String(DISPLAY_LIMIT),
    String(requestedPage),
  ]);

  const [count, indexedPage, ids, values] = result;

  let history: AssignmentHistory[];
  let totalRecords: number;
  let page: number;
  let indexReady: boolean;

  if (count === -1) {
    // Preserve access to legacy, unindexed history.
    const legacyCount = await redis.hlen(historyKey);

    if (legacyCount > MAX_HISTORY_RECORDS) {
      throw new Error("Assignment history index requires maintenance.");
    }

    const records = await redis.hgetall<
      Record<string, AssignmentHistory>
    >(historyKey);

    const entries = Object.entries(records ?? {});

    if (entries.length > MAX_HISTORY_RECORDS) {
      throw new Error("Assignment history exceeds retrieval limits.");
    }

    const sorted = entries
      .map(([id, record]) => validateHistory(id, record))
      .sort((a, b) =>
        Date.parse(b.changedAt) - Date.parse(a.changedAt) ||
        b.id.localeCompare(a.id)
      );

    totalRecords = sorted.length;

    page = Math.min(
      requestedPage,
      Math.max(1, Math.ceil(totalRecords / DISPLAY_LIMIT))
    );

    const offset = (page - 1) * DISPLAY_LIMIT;

    history = sorted.slice(
      offset,
      offset + DISPLAY_LIMIT
    );

    indexReady = false;
  } else {
    if (
      !Number.isSafeInteger(count) ||
      count < 0 ||
      !Number.isSafeInteger(indexedPage) ||
      indexedPage < 1 ||
      !Array.isArray(ids) ||
      !Array.isArray(values) ||
      ids.length !== values.length ||
      ids.length > DISPLAY_LIMIT ||
      ids.length !== Math.min(
        DISPLAY_LIMIT,
        Math.max(0, count - (indexedPage - 1) * DISPLAY_LIMIT)
      )
    ) {
      throw new Error("Invalid assignment history index response.");
    }

    history = ids.map((id, index) => {
      const value = values[index];

      const record = typeof value === "string"
        ? JSON.parse(value)
        : value;

      return validateHistory(
        id,
        record as AssignmentHistory
      );
    });

    totalRecords = count;
    page = indexedPage;
    indexReady = true;
  }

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
    totalRecords,
    records: history,
    page,
    totalPages: Math.max(
      1,
      Math.ceil(totalRecords / DISPLAY_LIMIT)
    ),
    indexReady,
  };
}
