import "server-only";
import { randomUUID } from "node:crypto";
import { getCoachingDatabase, getCoachingKeys } from "./db";
import { getCoachingSchedule } from "./schedules";
import { getStaffAppointments } from "./appointments";
import { generateCoachingSlots } from "./slots";
import { COACHING_SCHEMA_VERSION } from "./types";
import type { CoachingAppointment, CoachingDuration } from "./types";

// Internal only. The authenticated booking service must supply this context.
export interface ReservationContext {
  staffId: string;
  tiktokCreatorId: string;
  internalCreatorId: string;
  rosterImportId: string;
  managementGroup: string;
  creatorSessionVersion: number;
  staffSessionVersion: number;
  staffRole: "owner" | "general_manager" | "manager";
}

export async function reserveCreatorAppointment(
  context: ReservationContext,
  input: { startAt: string; durationMinutes: CoachingDuration; topic: string }
): Promise<CoachingAppointment> {
  const start = Date.parse(input.startAt);
  const end = start + input.durationMinutes * 60000;
  if (!Number.isFinite(start) || new Date(start).toISOString() !== input.startAt ||
      ![15, 30, 60].includes(input.durationMinutes) ||
      typeof input.topic !== "string" || !input.topic.trim() || input.topic.length > 500 ||
      !/^\d{1,30}$/.test(context.tiktokCreatorId)) {
    throw new Error("Invalid appointment request.");
  }
  const schedule = await getCoachingSchedule(context.staffId);
  const buffer = schedule.bufferMinutes * 60000;
  const appointments = await getStaffAppointments(context.staffId,
    new Date(start - buffer).toISOString(), new Date(end + buffer).toISOString());
  const now = Date.now();
  const endAt = new Date(end).toISOString();
  if (!generateCoachingSlots(schedule, appointments, {
    startAt: input.startAt, endAt, durationMinutes: input.durationMinutes, now,
  }).some(slot => slot.startAt === input.startAt && slot.endAt === endAt)) {
    throw new Error("This appointment is no longer available.");
  }
  const id = randomUUID();
  const timestamp = new Date(now).toISOString();
  const appointment: CoachingAppointment = {
    schemaVersion: COACHING_SCHEMA_VERSION, id, staffId: context.staffId,
    tiktokCreatorId: context.tiktokCreatorId, internalCreatorId: context.internalCreatorId,
    startAt: input.startAt, endAt, durationMinutes: input.durationMinutes,
    status: "scheduled", topic: input.topic.trim(), createdByRole: "creator",
    createdById: context.internalCreatorId, createdAt: timestamp, updatedAt: timestamp, version: 1,
  };
  const { redis, prefix } = getCoachingDatabase();
  const keys = getCoachingKeys(prefix);
  const ns = process.env.PTA_ANALYTICS_NAMESPACE;
  const internal = encodeURIComponent(context.internalCreatorId);
  const result = await redis.eval<string[], number>(`
    local function read(key)
      local raw = redis.call('GET', key)
      if not raw then return nil end
      return cjson.decode(raw)
    end
    local a = cjson.decode(ARGV[1])
    local ctx = cjson.decode(ARGV[2])
    local s = read(KEYS[1])
    if not s or s.staffId ~= a.staffId or s.enabled ~= true or s.version ~= tonumber(ARGV[3]) then return -1 end
    local staff = read(KEYS[6])
    local creator = read(KEYS[7])
    if not staff or staff.id ~= a.staffId or staff.accessStatus ~= 'active' or staff.role ~= ctx.staffRole or staff.sessionVersion ~= ctx.staffSessionVersion then return -2 end
    if not creator or creator.creatorId ~= a.internalCreatorId or (creator.accessStatus or 'active') ~= 'active' or (creator.sessionVersion or 0) ~= ctx.creatorSessionVersion then return -2 end
    local roster = read(KEYS[8])
    if not roster or roster.importId ~= ctx.rosterImportId then return -2 end
    local count = 0
    for _, c in ipairs(roster.creators) do
      if c.tiktokCreatorId == a.tiktokCreatorId and c.group == ctx.managementGroup then count = count + 1 end
    end
    if count ~= 1 then return -2 end
    if staff.role == 'manager' then
      local allowed = false
      for _, group in ipairs(staff.managementGroups or {}) do
        if group == ctx.managementGroup then allowed = true end
      end
      if not allowed then return -2 end
    elseif staff.role ~= 'owner' and staff.role ~= 'general_manager' then return -2 end
    for i = 9, 10 do
      local link = read(KEYS[i])
      if not link or link.internalId ~= a.internalCreatorId or link.tiktokCreatorId ~= a.tiktokCreatorId then return -2 end
    end
    local start = tonumber(ARGV[4])
    local finish = tonumber(ARGV[5])
    local buffer = tonumber(ARGV[6])
    local clock = redis.call('TIME')
    local now = tonumber(clock[1]) * 1000 + math.floor(tonumber(clock[2]) / 1000)
    if start < now + s.minimumNoticeMinutes * 60000 or finish > now + s.bookingWindowDays * 86400000 then return -1 end
    local function conflicts(index, padding, field, identity)
      local ids = redis.call('ZRANGEBYSCORE', index, start-padding-3600000, finish+padding, 'LIMIT', 0, 1001)
      if #ids > 1000 then return true end
      for _, id in ipairs(ids) do
        local record = read(ARGV[7] .. id)
        if not record or record.id ~= id or record[field] ~= identity then return true end
        local score = tonumber(redis.call('ZSCORE', index, id))
        local duration = record.durationMinutes
        if not score or (duration ~= 15 and duration ~= 30 and duration ~= 60) then return true end
        if record.status ~= 'cancelled' and start < score + duration*60000 + padding and finish > score-padding then return true end
      end
      return false
    end
    if conflicts(KEYS[2], buffer, 'staffId', a.staffId) or conflicts(KEYS[3], 0, 'tiktokCreatorId', a.tiktokCreatorId) then return -3 end
    if redis.call('EXISTS', KEYS[4], KEYS[11]) > 0 then return -4 end
    local agencyType = redis.call('TYPE', KEYS[5]).ok
    if agencyType ~= 'none' and agencyType ~= 'zset' then return -4 end
    redis.call('SET', KEYS[4], ARGV[1])
    redis.call('ZADD', KEYS[2], start, a.id)
    redis.call('ZADD', KEYS[3], start, a.id)
    redis.call('ZADD', KEYS[5], start, a.id)
    redis.call('SET', KEYS[11], ARGV[8])
    return 1
  `, [keys.schedule(context.staffId), keys.staffAppointments(context.staffId),
    keys.creatorAppointments(context.tiktokCreatorId), keys.appointment(id), keys.agencyAppointments,
    `pta:staff-auth:v1:${ns}:account:${context.staffId}`,
    `pta:creator-auth:v1:${ns}:account:${internal}`,
    `pta:roster:v1:${ns}:snapshot`,
    `pta:creator-identity:v1:${ns}:tiktok:${context.tiktokCreatorId}`,
    `pta:creator-identity:v1:${ns}:internal:${internal}`, keys.audit(id)],
    [JSON.stringify(appointment), JSON.stringify(context), String(schedule.version), String(start),
      String(end), String(buffer), `${prefix}:appointment:`, JSON.stringify({
        event: "appointment_created", appointmentId: id, staffId: context.staffId,
        tiktokCreatorId: context.tiktokCreatorId, createdAt: timestamp,
      })]);
  if (result !== 1) throw new Error(result === -3 ? "This time has already been booked." : "Booking could not be confirmed. Refresh and try again.");
  return appointment;
}
