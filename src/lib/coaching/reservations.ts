import "server-only";
import type { StaffRole } from "@/lib/staff/types";
import { randomUUID } from "node:crypto";
import { getCoachingDatabase, getCoachingKeys } from "./db";
import { getCoachingSchedule } from "./schedules";
import { getStaffAppointments, getCoachingAppointment } from "./appointments";
import { generateCoachingSlots } from "./slots";
import { COACHING_SCHEMA_VERSION } from "./types";
import type { CoachingAppointment, CoachingDuration } from "./types";

export interface ReservationContext {
  staffId: string;
  tiktokCreatorId: string;
  internalCreatorId: string;
  rosterImportId: string;
  managementGroup: string;
  creatorSessionVersion: number;
  creatorSessionExpiresAt: number;
  staffSessionVersion: number;
  staffRole: StaffRole;
}

export interface StaffReservationActor {
  id: string;
  role: StaffRole;
  sessionVersion: number;
}

interface ReplacementRequest {
  appointmentId: string;
  expectedVersion: number;
  reason: string;
}

export async function reserveCreatorAppointment(
  context: ReservationContext,
  input: { startAt: string; durationMinutes: CoachingDuration; topic: string },
  replacement?: ReplacementRequest,
  staffActor?: StaffReservationActor
): Promise<CoachingAppointment> {
  if (staffActor && (!replacement || !/^[a-z0-9_-]{3,64}$/.test(staffActor.id) ||
      !["owner", "general_manager", "manager", "education_manager"].includes(staffActor.role) ||
      !Number.isSafeInteger(staffActor.sessionVersion))) {
    throw new Error("Invalid rescheduling request.");
  }
  const actorRole = staffActor ? "staff" as const : "creator" as const;
  const actorId = staffActor?.id ?? context.internalCreatorId;
  const start = Date.parse(input.startAt);
  const end = start + input.durationMinutes * 60000;
  if (!Number.isFinite(start) || new Date(start).toISOString() !== input.startAt ||
      ![15, 30, 60].includes(input.durationMinutes) ||
      typeof input.topic !== "string" || !input.topic.trim() || input.topic.length > 500 ||
      !/^\d{1,30}$/.test(context.tiktokCreatorId) ||
      (!staffActor && (!Number.isFinite(context.creatorSessionExpiresAt) || context.creatorSessionExpiresAt <= Date.now()))) {
    throw new Error("Invalid appointment request.");
  }
  let original: CoachingAppointment | null = null;
  if (replacement) {
    if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(replacement.appointmentId) ||
        !Number.isSafeInteger(replacement.expectedVersion) || replacement.expectedVersion < 1 ||
        replacement.expectedVersion >= Number.MAX_SAFE_INTEGER ||
        typeof replacement.reason !== "string" || !replacement.reason.trim() || replacement.reason.length > 500) {
      throw new Error("Invalid rescheduling request.");
    }
    original = await getCoachingAppointment(replacement.appointmentId);
    if (!original || original.staffId !== context.staffId ||
        original.internalCreatorId !== context.internalCreatorId || original.tiktokCreatorId !== context.tiktokCreatorId ||
        original.status !== "scheduled" || original.rescheduledToId || original.version !== replacement.expectedVersion ||
        Date.parse(original.startAt) <= Date.now() || original.startAt === input.startAt ||
        original.durationMinutes !== input.durationMinutes || original.topic !== input.topic.trim()) {
      throw new Error("This appointment has changed. Please refresh and try again.");
    }
  }
  const schedule = await getCoachingSchedule(context.staffId);
  const buffer = schedule.bufferMinutes * 60000;
  const appointments = await getStaffAppointments(context.staffId,
    new Date(start - buffer).toISOString(), new Date(end + buffer).toISOString());
  const now = Date.now();
  const endAt = new Date(end).toISOString();
  if (!generateCoachingSlots(schedule, appointments, {
    startAt: input.startAt, endAt, durationMinutes: input.durationMinutes, now,
    excludeAppointmentId: original?.id,
  }).some(slot => slot.startAt === input.startAt && slot.endAt === endAt)) {
    throw new Error("This appointment is no longer available.");
  }
  const id = randomUUID();
  const timestamp = new Date(now).toISOString();
  const appointment: CoachingAppointment = {
    schemaVersion: COACHING_SCHEMA_VERSION, id, staffId: context.staffId,
    tiktokCreatorId: context.tiktokCreatorId, internalCreatorId: context.internalCreatorId,
    startAt: input.startAt, endAt, durationMinutes: input.durationMinutes,
    status: "scheduled", topic: input.topic.trim(), createdByRole: actorRole,
    createdById: actorId, createdAt: timestamp, updatedAt: timestamp, version: 1,
    ...(original ? { rescheduledFromId: original.id } : {}),
  };
  const { redis, prefix } = getCoachingDatabase();
  const keys = getCoachingKeys(prefix);
  const ns = process.env.PTA_ANALYTICS_NAMESPACE;
  const internal = encodeURIComponent(context.internalCreatorId);
  const replacementData = original && replacement ? {
    id: original.id, version: original.version, startAt: original.startAt, endAt: original.endAt,
    start: Date.parse(original.startAt), reason: replacement.reason.trim(), timestamp,
  } : null;
  const audit = original && replacementData ? {
    event: "appointment_rescheduled", appointmentId: original.id, replacementAppointmentId: id,
    actorRole, actorId, staffId: context.staffId,
    tiktokCreatorId: context.tiktokCreatorId, previousStatus: "scheduled", nextStatus: "cancelled",
    previousVersion: original.version, newVersion: original.version + 1,
    replacementVersion: 1, previousStartAt: original.startAt, replacementStartAt: appointment.startAt,
    reason: replacementData.reason, createdAt: timestamp,
  } : {
    event: "appointment_created", appointmentId: id, staffId: context.staffId,
    tiktokCreatorId: context.tiktokCreatorId, createdAt: timestamp,
  };
  const result = await redis.eval<string[], number>(`
    local function read(key)
      local raw = redis.call('GET', key)
      if not raw then return nil end
      return cjson.decode(raw)
    end
    local a = cjson.decode(ARGV[1])
    local ctx = cjson.decode(ARGV[2])
    local r = cjson.decode(ARGV[9])
    local replacing = r ~= cjson.null
    local actor = cjson.decode(ARGV[10])
    local byStaff = actor ~= cjson.null
    if byStaff and not replacing then return -2 end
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
      if c.tiktokCreatorId == a.tiktokCreatorId then
        if c.group ~= ctx.managementGroup then return -2 end
        count = count + 1
      end
    end
    if count ~= 1 then return -2 end
    if staff.role == 'manager' then
      local allowed = false
      for _, group in ipairs(staff.managementGroups or {}) do
        if group == ctx.managementGroup then allowed = true end
      end
      if not allowed then return -2 end
    elseif staff.role ~= 'owner' and staff.role ~= 'general_manager' and staff.role ~= 'education_manager' then return -2 end
    if byStaff then
      local acting = read(KEYS[13])
      if not acting or acting.id ~= actor.id or acting.accessStatus ~= "active" or acting.role ~= actor.role or acting.sessionVersion ~= actor.sessionVersion then return -2 end
      if acting.role == "manager" then
        if acting.id ~= a.staffId then return -2 end
        local allowed = false
        for _, group in ipairs(acting.managementGroups or {}) do
          if group == ctx.managementGroup then allowed = true end
        end
        if not allowed then return -2 end
      elseif acting.role ~= "owner" and acting.role ~= "general_manager" and acting.role ~= "education_manager" then return -2 end
      if a.createdByRole ~= "staff" or a.createdById ~= acting.id then return -2 end
    elseif a.createdByRole ~= "creator" or a.createdById ~= a.internalCreatorId then return -2 end
    for i = 9, 10 do
      local link = read(KEYS[i])
      if not link or link.internalId ~= a.internalCreatorId or link.tiktokCreatorId ~= a.tiktokCreatorId then return -2 end
    end
    local start = tonumber(ARGV[4])
    local finish = tonumber(ARGV[5])
    local buffer = tonumber(ARGV[6])
    local clock = redis.call('TIME')
    local now = tonumber(clock[1]) * 1000 + math.floor(tonumber(clock[2]) / 1000)
    if not byStaff and (type(ctx.creatorSessionExpiresAt) ~= 'number' or ctx.creatorSessionExpiresAt <= now) then return -2 end
    if start <= now or start < now + s.minimumNoticeMinutes * 60000 or finish > now + s.bookingWindowDays * 86400000 then return -1 end
    for _, i in ipairs({2, 3, 5}) do
      local kind = redis.call('TYPE', KEYS[i]).ok
      if kind ~= 'none' and kind ~= 'zset' then return -4 end
    end
    local old = nil
    if replacing then
      old = read(KEYS[12])
      if not old or old.id ~= r.id or old.id == a.id or old.staffId ~= a.staffId or
        old.internalCreatorId ~= a.internalCreatorId or old.tiktokCreatorId ~= a.tiktokCreatorId or
        old.status ~= 'scheduled' or old.rescheduledToId or old.version ~= r.version or
        old.startAt ~= r.startAt or old.endAt ~= r.endAt or r.start <= now or r.start == start or
        old.durationMinutes ~= a.durationMinutes or old.topic ~= a.topic or a.rescheduledFromId ~= old.id then return -5 end
      for _, i in ipairs({2, 3, 5}) do
        if tonumber(redis.call('ZSCORE', KEYS[i], old.id)) ~= r.start then return -5 end
      end
    end
    local function conflicts(index, padding, field, identity)
      local ids = redis.call('ZRANGEBYSCORE', index, start-padding-3600000, finish+padding, 'LIMIT', 0, 1001)
      if #ids > 1000 then return true end
      for _, id in ipairs(ids) do
        local record = read(ARGV[7] .. id)
        if not record or record.id ~= id or record[field] ~= identity then return true end
        local score = tonumber(redis.call('ZSCORE', index, id))
        local duration = record.durationMinutes
        if not score or (duration ~= 15 and duration ~= 30 and duration ~= 60) then return true end
        if not (replacing and id == old.id) and record.status ~= 'cancelled' and start < score + duration*60000 + padding and finish > score-padding then return true end
      end
      return false
    end
    if conflicts(KEYS[2], buffer, 'staffId', a.staffId) or conflicts(KEYS[3], 0, 'tiktokCreatorId', a.tiktokCreatorId) then return -3 end
    if redis.call('EXISTS', KEYS[4], KEYS[11]) > 0 then return -4 end
    local oldJson = nil
    if replacing then
      old.status = 'cancelled'
      old.version = old.version + 1
      old.updatedAt = r.timestamp
      old.cancelledAt = r.timestamp
      old.cancelledById = a.createdById
      old.cancellationReason = 'Rescheduled: ' .. r.reason
      old.rescheduledToId = a.id
      old.rescheduledAt = r.timestamp
      old.rescheduledById = a.createdById
      old.rescheduledByRole = a.createdByRole
      old.reschedulingReason = r.reason
      oldJson = cjson.encode(old)
    end
    redis.call('SET', KEYS[4], ARGV[1])
    redis.call('ZADD', KEYS[2], start, a.id)
    redis.call('ZADD', KEYS[3], start, a.id)
    redis.call('ZADD', KEYS[5], start, a.id)
    redis.call('SET', KEYS[11], ARGV[8])
    if replacing then redis.call('SET', KEYS[12], oldJson) end
    return 1
  `, [keys.schedule(context.staffId), keys.staffAppointments(context.staffId),
    keys.creatorAppointments(context.tiktokCreatorId), keys.appointment(id), keys.agencyAppointments,
    `pta:staff-auth:v1:${ns}:account:${context.staffId}`,
    `pta:creator-auth:v1:${ns}:account:${internal}`,
    `pta:roster:v1:${ns}:snapshot`,
    `pta:creator-identity:v1:${ns}:tiktok:${context.tiktokCreatorId}`,
    `pta:creator-identity:v1:${ns}:internal:${internal}`, keys.audit(id),
    keys.appointment(original?.id ?? id),
    `pta:staff-auth:v1:${ns}:account:${staffActor?.id ?? context.staffId}`],
    [JSON.stringify(appointment), JSON.stringify(context), String(schedule.version), String(start),
      String(end), String(buffer), `${prefix}:appointment:`, JSON.stringify(audit), JSON.stringify(replacementData), JSON.stringify(staffActor ?? null)]);
  if (result !== 1) throw new Error(result === -3 ? "This time has already been booked." : result === -5 ?
    "This appointment has changed. Please refresh and try again." : "Booking could not be confirmed. Refresh and try again.");
  return appointment;
}
