import "server-only";

import { randomUUID } from "node:crypto";
import { redis } from "@/lib/redis";

import {
  ROSTER_SCHEMA_VERSION,
  MAX_ROSTER_ROWS,
  type AgencyRosterSnapshot,
  type RosterParseResult,
} from "./types";

function getRosterKey(): string {
  const namespace = process.env.PTA_ANALYTICS_NAMESPACE;

  if (
    namespace !== "development" &&
    namespace !== "production"
  ) {
    throw new Error("Invalid roster environment.");
  }

  if (
    !process.env.UPSTASH_REDIS_REST_URL ||
    !process.env.UPSTASH_REDIS_REST_TOKEN
  ) {
    throw new Error("Roster database is not configured.");
  }

  return `pta:roster:v1:${namespace}:snapshot`;
}

// READ CURRENT PRIVATE ROSTER

export async function getAgencyRoster():
  Promise<AgencyRosterSnapshot | null> {
  const key = getRosterKey();

  const snapshot =
    await redis.get<AgencyRosterSnapshot>(key);

  if (snapshot === null) {
    return null;
  }

  if (
    snapshot.schemaVersion !== ROSTER_SCHEMA_VERSION ||
    !Array.isArray(snapshot.creators) ||
    snapshot.creatorCount !== snapshot.creators.length ||
    snapshot.creators.length > MAX_ROSTER_ROWS
  ) {
    throw new Error("Invalid stored roster snapshot.");
  }

  return snapshot;
}

// SAVE VALIDATED ROSTER

export async function saveAgencyRoster(
  parsed: RosterParseResult
): Promise<AgencyRosterSnapshot> {
  const key = getRosterKey();

  if (
    parsed.schemaVersion !== ROSTER_SCHEMA_VERSION ||
    parsed.errors.length > 0 ||
    parsed.creators.length === 0 ||
    parsed.creators.length > MAX_ROSTER_ROWS
  ) {
    throw new Error("Roster validation failed.");
  }

  if (!parsed.exportedAt) {
    throw new Error("Export timestamp is required.");
  }

  const exportTime = Date.parse(parsed.exportedAt);

  if (!Number.isFinite(exportTime)) {
    throw new Error("Invalid export timestamp.");
  }

  const ids = new Set<string>();
  const usernames = new Set<string>();

  for (const creator of parsed.creators) {
    if (
      !/^\d{1,30}$/.test(creator.tiktokCreatorId) ||
      !/^[a-z0-9._]{1,24}$/.test(creator.username)
    ) {
      throw new Error("Invalid creator identity.");
    }

    if (
      ids.has(creator.tiktokCreatorId) ||
      usernames.has(creator.username)
    ) {
      throw new Error("Duplicate creator identity.");
    }

    ids.add(creator.tiktokCreatorId);
    usernames.add(creator.username);
  }

  const snapshot: AgencyRosterSnapshot = {
    schemaVersion: ROSTER_SCHEMA_VERSION,
    importId: randomUUID(),
    importedAt: new Date().toISOString(),
    exportedAt: parsed.exportedAt,
    creatorCount: parsed.creators.length,
    creators: parsed.creators,
  };

  const serialized = JSON.stringify(snapshot);

  if (Buffer.byteLength(serialized, "utf8") > 5 * 1024 * 1024) {
    throw new Error("Roster snapshot exceeds storage limit.");
  }

  const result = await redis.eval<
    [string, string],
    number
  >(
    `
      local current = redis.call("GET", KEYS[1])

      if current then
        local existing = cjson.decode(current)

        if existing.exportedAt and
           existing.exportedAt ~= cjson.null and
           existing.exportedAt >= ARGV[2] then
          return 0
        end
      end

      redis.call("SET", KEYS[1], ARGV[1])

      return 1
    `,
    [key],
    [serialized, snapshot.exportedAt]
  );

  if (result !== 1) {
    throw new Error(
      "This roster export is not newer than the stored roster."
    );
  }

  return snapshot;
}
