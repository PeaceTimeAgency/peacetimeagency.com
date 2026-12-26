import "server-only";

import { randomUUID } from "node:crypto";
import { getStaffSession } from "@/lib/staff/auth";
import { getStaffDatabase } from "@/lib/staff/db";
import { authorizeStaffAnalyticsImport } from "@/lib/staff/analytics-import";
import { getCreatorKey } from "@/lib/analytics/db";
import type { LiveSession } from "@/lib/analytics/types";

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
    if staff.role == 'manager' then
      local allowed = false
      if type(creator.group) == 'string' and creator.group ~= '' and
         type(staff.managementGroups) == 'table' then
        for _, group in ipairs(staff.managementGroups) do
          if group == creator.group then allowed = true end
        end
      end
      if not allowed then return {-1, 0} end
    elseif staff.role ~= 'owner' and staff.role ~= 'general_manager' and staff.role ~= 'education_manager' then
      return {-1, 0}
    end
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
  if (inserted < 0) {
    throw new Error("Import authorization or storage changed. Preview again.");
  }
  if (!Number.isInteger(inserted) || !Number.isInteger(duplicates) ||
      duplicates < 0 || inserted + duplicates !== sessions.length) {
    throw new Error("Unexpected import counts. Check saved sessions before retrying.");
  }
  return { importId, inserted, duplicates };
}
