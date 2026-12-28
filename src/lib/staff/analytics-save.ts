import "server-only";

import { randomUUID } from "node:crypto";
import { getStaffSession } from "@/lib/staff/auth";
import { getStaffDatabase } from "@/lib/staff/db";
import { authorizeStaffAnalyticsImport } from "@/lib/staff/analytics-import";
import { getCreatorKey } from "@/lib/analytics/db";
import type { LiveSession } from "@/lib/analytics/types";
import { getAssignmentDatabase } from "@/lib/assignments/db";
import { ASSIGNMENT_AUTHORIZATION_LUA } from "@/lib/assignments/authorization-lua";

type ImportTarget = Awaited<ReturnType<typeof authorizeStaffAnalyticsImport>>;

export async function saveStaffAnalytics(
  target: ImportTarget,
  sessions: LiveSession[]
) {
  const staff = await getStaffSession();
  if (!staff || staff.id !== target.staffId || staff.accessStatus !== "active") {
    throw new Error("Unauthorized.");
  }
  if (!sessions.length || sessions.length > 1000) {
    throw new Error("Import must contain 1 to 1,000 sessions.");
  }
  const seen = new Set<string>();
  const records = sessions.map(session => {
    if (session.creatorId !== target.internalId ||
        session.id !== `${target.internalId}:${session.startTime}` ||
        !Number.isFinite(Date.parse(session.startTime)) ||
        seen.has(session.startTime)) {
      throw new Error("Invalid or repeated session identity.");
    }
    seen.add(session.startTime);
    return { field: session.startTime, value: JSON.stringify(session) };
  });
  const { redis, prefix } = getStaffDatabase();
  const { assignmentsKey } = getAssignmentDatabase();
  const namespace = process.env.PTA_ANALYTICS_NAMESPACE;
  const identityPrefix = `pta:creator-identity:v1:${namespace}`;
  const importId = randomUUID();
  const audit = {
    importId,
    staffId: staff.id,
    staffRole: staff.role,
    tiktokCreatorId: target.tiktokCreatorId,
    internalId: target.internalId,
    rosterImportId: target.rosterImportId,
    importedAt: new Date().toISOString(),
  };
  const result = await redis.eval<string[], number[]>(`
    ${ASSIGNMENT_AUTHORIZATION_LUA}
    local function read(key)
      local raw = redis.call('GET', key)
      if not raw then return nil end
      return cjson.decode(raw)
    end
    local staff = read(KEYS[1])
    if not staff or staff.id ~= ARGV[1] or
       staff.accessStatus ~= 'active' or
       staff.sessionVersion ~= tonumber(ARGV[2]) or
       staff.role ~= ARGV[3] then return {-1, 0} end
    local roster = read(KEYS[2])
    if not roster or roster.importId ~= ARGV[4] then return {-2, 0} end
    local creator = nil
    local matches = 0
    for _, item in ipairs(roster.creators) do
      if item.tiktokCreatorId == ARGV[5] then
        creator = item
        matches = matches + 1
      end
    end
    if matches ~= 1 then return {-2, 0} end
    if not canAccessAssignedCreator(
      staff, creator, KEYS[7]
    ) then return {-1, 0} end
    local forward = read(KEYS[3])
    local reverse = read(KEYS[4])
    if not forward or not reverse or
       forward.tiktokCreatorId ~= ARGV[5] or reverse.tiktokCreatorId ~= ARGV[5] or
       forward.internalId ~= ARGV[6] or reverse.internalId ~= ARGV[6] then
      return {-3, 0}
    end
    local storageType = redis.call('TYPE', KEYS[5]).ok
    if storageType ~= 'none' and storageType ~= 'hash' then return {-4, 0} end
    if redis.call('EXISTS', KEYS[6]) ~= 0 then return {-4, 0} end
    local records = cjson.decode(ARGV[7])
    local audit = cjson.decode(ARGV[8])
    -- Check possible shifted duplicates before writing any records.
    local function sameMetrics(a, b)
      return a.durationSeconds == b.durationSeconds
        and a.diamonds == b.diamonds
        and a.impressions == b.impressions
        and a.viewers == b.viewers
        and a.gifts == b.gifts
        and a.gifters == b.gifters
    end

    local function possibleConflict(a, b)
      return a.startTime ~= b.startTime
        and a.sourceTimeZone ~= b.sourceTimeZone
        and a.sourceStartTime == b.sourceStartTime
        and sameMetrics(a, b)
    end

    local stored = redis.call('HVALS', KEYS[5])
    local previous = {}

    for _, value in ipairs(stored) do
      previous[#previous + 1] = cjson.decode(value)
    end

    for _, record in ipairs(records) do
      local incoming = cjson.decode(record.value)

      for _, existing in ipairs(previous) do
        if possibleConflict(incoming, existing) then
          return {-5, 0}
        end
      end

      previous[#previous + 1] = incoming
    end

    local inserted = 0
    local duplicates = 0
    for _, record in ipairs(records) do
      if redis.call('HSETNX', KEYS[5], record.field, record.value) == 1 then
        inserted = inserted + 1
      else
        duplicates = duplicates + 1
      end
    end
    audit.inserted = inserted
    audit.duplicates = duplicates
    redis.call('SET', KEYS[6], cjson.encode(audit))
    return {inserted, duplicates}
  `, [
    `${prefix}:account:${staff.id}`,
    `pta:roster:v1:${namespace}:snapshot`,
    `${identityPrefix}:tiktok:${target.tiktokCreatorId}`,
    `${identityPrefix}:internal:${encodeURIComponent(target.internalId)}`,
    getCreatorKey(target.internalId),
    `${prefix}:analytics-import:audit:${importId}`,
    assignmentsKey,
  ], [
    staff.id,
    String(staff.sessionVersion),
    staff.role,
    target.rosterImportId,
    target.tiktokCreatorId,
    target.internalId,
    JSON.stringify(records),
    JSON.stringify(audit),
  ]);
  if (!Array.isArray(result) || result.length !== 2) {
    throw new Error("Unexpected import result. Check saved sessions before retrying.");
  }
  const [inserted, duplicates] = result;
  if (inserted === -5) {
    throw new Error(
      "Possible time zone duplicate. Verify the source time zone before importing."
    );
  }
  if (inserted < 0) {
    throw new Error("Import authorization or storage changed. Preview again.");
  }
  if (!Number.isInteger(inserted) || !Number.isInteger(duplicates) ||
      duplicates < 0 || inserted + duplicates !== sessions.length) {
    throw new Error("Unexpected import counts. Check saved sessions before retrying.");
  }
  return { importId, inserted, duplicates };
}
