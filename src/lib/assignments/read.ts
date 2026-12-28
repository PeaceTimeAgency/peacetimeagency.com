import "server-only";

import { getAssignmentDatabase } from "./db";
import {
  ASSIGNMENT_SCHEMA_VERSION,
  type CreatorAssignment,
} from "./types";

function validateAssignment(
  id: string,
  record: CreatorAssignment
): CreatorAssignment {
  if (
    !record ||
    record.schemaVersion !== ASSIGNMENT_SCHEMA_VERSION ||
    record.tiktokCreatorId !== id ||
    !/^\d{1,30}$/.test(id) ||
    !/^[a-z0-9_-]{3,64}$/.test(record.staffId) ||
    !/^[a-z0-9_-]{3,64}$/.test(record.assignedBy) ||
    !Number.isSafeInteger(record.version) ||
    record.version < 1 ||
    typeof record.assignedAt !== "string" ||
    !Number.isFinite(Date.parse(record.assignedAt)) ||
    typeof record.reason !== "string" ||
    Buffer.byteLength(record.reason, "utf8") > 500
  ) {
    throw new Error("Invalid stored creator assignment.");
  }

  return record;
}

export async function getCreatorAssignment(
  tiktokCreatorId: string
): Promise<CreatorAssignment | null> {
  if (!/^\d{1,30}$/.test(tiktokCreatorId)) {
    throw new Error("Invalid creator identity.");
  }

  const { redis, assignmentsKey } =
    getAssignmentDatabase();

  const record = await redis.hget<CreatorAssignment>(
    assignmentsKey,
    tiktokCreatorId
  );

  if (record === null) return null;

  return validateAssignment(tiktokCreatorId, record);
}

export async function getCreatorAssignments(): Promise<
  Map<string, CreatorAssignment>
> {
  const { redis, assignmentsKey } =
    getAssignmentDatabase();

  const count = await redis.hlen(assignmentsKey);

  if (count > 5000) {
    throw new Error("Assignment storage exceeds limits.");
  }

  const records = await redis.hgetall<
    Record<string, CreatorAssignment>
  >(assignmentsKey);

  const entries = Object.entries(records ?? {});

  if (entries.length > 5000) {
    throw new Error("Assignment storage exceeds limits.");
  }

  return new Map(
    entries.map(([id, record]) => [
      id,
      validateAssignment(id, record),
    ])
  );
}
