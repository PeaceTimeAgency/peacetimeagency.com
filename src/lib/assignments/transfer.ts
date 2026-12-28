import "server-only";

import { randomUUID } from "node:crypto";
import { getStaffSession } from "@/lib/staff/auth";
import { getStaffDatabase } from "@/lib/staff/db";
import { getAssignmentDatabase } from "./db";
import { canManageAssignments } from "./permissions";

export interface TransferInput {
  creatorIds: string[];
  targetStaffId: string | null;
  expectedRosterImportId: string;
  expectedRevision: string;
  reason: string;
}

export async function transferCreators(input: TransferInput) {
  const staff = await getStaffSession();

  if (!staff || !canManageAssignments(staff)) {
    throw new Error("Assignment authorization required.");
  }

  if (
    !input ||
    !Array.isArray(input.creatorIds) ||
    input.creatorIds.length < 1 ||
    input.creatorIds.length > 500 ||
    input.creatorIds.some(
      id => typeof id !== "string" || !/^\d{1,30}$/.test(id)
    ) ||
    new Set(input.creatorIds).size !== input.creatorIds.length ||
    (
      input.targetStaffId !== null &&
      (
        typeof input.targetStaffId !== "string" ||
        !/^[a-z0-9_-]{3,64}$/.test(input.targetStaffId)
      )
    ) ||
    typeof input.expectedRosterImportId !== "string" ||
    !/^[a-f0-9-]{36}$/i.test(input.expectedRosterImportId) ||
    typeof input.expectedRevision !== "string" ||
    input.expectedRevision.length > 64 ||
    typeof input.reason !== "string" ||
    !input.reason.trim() ||
    Buffer.byteLength(input.reason, "utf8") > 500
  ) {
    throw new Error("Invalid creator transfer request.");
  }

  const { redis, assignmentsKey, historyKey, historyIndexKey, revisionKey } =
    getAssignmentDatabase();

  const { prefix: staffPrefix } = getStaffDatabase();
  const namespace = process.env.PTA_ANALYTICS_NAMESPACE;

  const eventId = randomUUID();
  const timestamp = new Date().toISOString();
  const timestampMs = Date.parse(timestamp);

  const request = {
    ...input,
    reason: input.reason.trim(),
    actorId: staff.id,
    actorRole: staff.role,
    sessionVersion: staff.sessionVersion,
    eventId,
    timestamp,
    timestampMs,
  };

  const result = await redis.eval<string[], number>(`
    local function read(key)
      local raw = redis.call('GET', key)
      if not raw then return nil end
      return cjson.decode(raw)
    end

    local q = cjson.decode(ARGV[1])
    local actor = read(KEYS[1])

    if not actor or
       actor.id ~= q.actorId or
       actor.accessStatus ~= 'active' or
       actor.sessionVersion ~= q.sessionVersion or
       actor.role ~= q.actorRole or
       (actor.role ~= 'owner' and
        actor.role ~= 'general_manager') then
      return -1
    end

    local roster = read(KEYS[2])

    if not roster or
       roster.importId ~= q.expectedRosterImportId then
      return -2
    end

    local revision = redis.call('GET', KEYS[5]) or ''

    if revision ~= q.expectedRevision then
      return -3
    end

    local resetting = q.targetStaffId == cjson.null

    if not resetting then
      local target = read(KEYS[6])

      if not target or
         target.id ~= q.targetStaffId or
         target.accessStatus ~= 'active' or
         (target.role ~= 'owner' and
          target.role ~= 'general_manager' and
          target.role ~= 'manager') then
        return -4
      end
    end

    for _, i in ipairs({3, 4}) do
      local kind = redis.call('TYPE', KEYS[i]).ok
      if kind ~= 'none' and kind ~= 'hash' then
        return -5
      end
    end

    local indexType = redis.call('TYPE', KEYS[7]).ok

    if indexType ~= 'none' and indexType ~= 'zset' then
      return -5
    end

    if type(q.timestampMs) ~= 'number' or
       q.timestampMs <= 0 or
       q.timestampMs % 1 ~= 0 then
      return -5
    end

    local rosterCounts = {}

    for _, creator in ipairs(roster.creators) do
      local id = creator.tiktokCreatorId
      rosterCounts[id] = (rosterCounts[id] or 0) + 1
    end

    local pending = {}
    local newCount = redis.call('HLEN', KEYS[3])

    for _, id in ipairs(q.creatorIds) do
      if rosterCounts[id] ~= 1 then return -2 end

      local raw = redis.call('HGET', KEYS[3], id)
      local previous = nil

      if raw then
        previous = cjson.decode(raw)

        if previous.schemaVersion ~= 1 or
           previous.tiktokCreatorId ~= id or
           type(previous.staffId) ~= 'string' or
           type(previous.version) ~= 'number' or
           previous.version < 1 or
           previous.version % 1 ~= 0 or
           previous.version >= 9007199254740991 then
          return -5
        end
      end

      local changed =
        (resetting and previous ~= nil) or
        (not resetting and
          (not previous or previous.staffId ~= q.targetStaffId))

      if changed then
        local historyId = q.eventId .. ':' .. id

        if redis.call('HEXISTS', KEYS[4], historyId) == 1 or
           redis.call('ZSCORE', KEYS[7], historyId) then
          return -5
        end

        local history = {
          id = historyId,
          tiktokCreatorId = id,
          previousStaffId = previous and previous.staffId or cjson.null,
          newStaffId = q.targetStaffId,
          changedBy = q.actorId,
          changedAt = q.timestamp,
          reason = q.reason,
          action = resetting and 'reset' or
                   (previous and 'transferred' or 'assigned')
        }

        local record = nil

        if resetting then
          newCount = newCount - 1
        else
          if not previous then newCount = newCount + 1 end

          record = cjson.encode({
            schemaVersion = 1,
            tiktokCreatorId = id,
            staffId = q.targetStaffId,
            assignedBy = q.actorId,
            assignedAt = q.timestamp,
            reason = q.reason,
            version = previous and previous.version + 1 or 1
          })
        end

        table.insert(pending, {
          id = id,
          record = record,
          historyId = historyId,
          history = cjson.encode(history)
        })
      end
    end

    if newCount > 5000 then return -5 end

    for _, item in ipairs(pending) do
      if resetting then
        redis.call('HDEL', KEYS[3], item.id)
      else
        redis.call('HSET', KEYS[3], item.id, item.record)
      end

      redis.call('HSET', KEYS[4], item.historyId, item.history)
      redis.call('ZADD', KEYS[7], q.timestampMs, item.historyId)
    end

    if #pending > 0 then
      redis.call('SET', KEYS[5], q.eventId)
    end

    return #pending
  `, [
    `${staffPrefix}:account:${staff.id}`,
    `pta:roster:v1:${namespace}:snapshot`,
    assignmentsKey,
    historyKey,
    revisionKey,
    `${staffPrefix}:account:${input.targetStaffId ?? staff.id}`,
    historyIndexKey,
  ], [
    JSON.stringify(request),
  ]);

  if (result === -1) {
    throw new Error("Assignment authorization changed.");
  }

  if (result === -2 || result === -3) {
    throw new Error("Roster or assignments changed. Refresh and try again.");
  }

  if (result === -4) {
    throw new Error("Selected manager is no longer eligible.");
  }

  if (
    !Number.isInteger(result) ||
    result < 0 ||
    result > input.creatorIds.length
  ) {
    throw new Error("Transfer could not be confirmed.");
  }

  return {
    changed: result,
    unchanged: input.creatorIds.length - result,
    revision: result > 0 ? eventId : input.expectedRevision,
  };
}
