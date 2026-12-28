
import "server-only";

import { randomUUID } from "node:crypto";
import { getAssignmentDatabase } from "@/lib/assignments/db";
import { ASSIGNMENT_AUTHORIZATION_LUA } from "@/lib/assignments/authorization-lua";

import { getStaffSession } from "@/lib/staff/auth";
import { getCoachingDatabase, getCoachingKeys } from "./db";
import { getCoachingAppointment } from "./appointments";

import type { CoachingAppointment } from "./types";

export type AppointmentStatusChange =
  | "completed"
  | "cancelled"
  | "no_show";

export interface AppointmentStatusInput {
  appointmentId: string;
  expectedVersion: number;
  status: AppointmentStatusChange;
  reason?: string;
}

export async function updateStaffAppointmentStatus(
  input: AppointmentStatusInput
): Promise<CoachingAppointment> {

  const staff = await getStaffSession();

  if (
    !staff ||
    staff.accessStatus !== "active" ||
    !["owner", "general_manager", "manager", "education_manager"].includes(
      staff.role
    )
  ) {
    throw new Error("Unauthorized appointment update.");
  }

  if (
    !input ||
    typeof input.appointmentId !== "string" ||
    !/^[a-f0-9-]{36}$/i.test(input.appointmentId) ||
    !Number.isSafeInteger(input.expectedVersion) ||
    input.expectedVersion < 1 ||
    input.expectedVersion >= Number.MAX_SAFE_INTEGER ||
    !["completed", "cancelled", "no_show"].includes(
      input.status
    ) ||
    (
      input.reason !== undefined &&
      (
        typeof input.reason !== "string" ||
        input.reason.length > 500
      )
    )
  ) {
    throw new Error("Invalid appointment update.");
  }

  const reason = input.reason?.trim() ?? "";

  if (
    input.status === "cancelled" &&
    !reason
  ) {
    throw new Error("A cancellation reason is required.");
  }

  const appointment =
    await getCoachingAppointment(input.appointmentId);

  if (!appointment) {
    throw new Error("Appointment unavailable.");
  }

  if (
    staff.role === "manager" &&
    appointment.staffId !== staff.id
  ) {
    throw new Error("Appointment unavailable.");
  }

  const { redis, prefix } = getCoachingDatabase();
  const { assignmentsKey } = getAssignmentDatabase();

  const keys = getCoachingKeys(prefix);

  const ns = process.env.PTA_ANALYTICS_NAMESPACE;

  const eventId = randomUUID();

  const result = await redis.eval<string[], number>(`
    ${ASSIGNMENT_AUTHORIZATION_LUA}
    local function read(key)
      local raw = redis.call('GET', key)
      if not raw then return nil end
      return cjson.decode(raw)
    end

    local appointment = read(KEYS[1])
    local staff = read(KEYS[2])

    local actor = cjson.decode(ARGV[1])
    local expectedVersion = tonumber(ARGV[2])
    local nextStatus = ARGV[3]
    local reason = ARGV[4]

    if not staff or
       staff.id ~= actor.id or
       staff.accessStatus ~= 'active' or
       staff.sessionVersion ~= actor.sessionVersion or
       staff.role ~= actor.role then
      return -1
    end

    if not appointment or
       appointment.id ~= ARGV[5] or
       appointment.staffId ~= ARGV[6] or
       appointment.tiktokCreatorId ~= ARGV[7] then
      return -1
    end

    if staff.role == 'manager' then

      if appointment.staffId ~= staff.id then
        return -1
      end

      local roster = read(KEYS[3])

      if not roster then return -1 end

      local count = 0
      local allowed = false

      for _, creator in ipairs(roster.creators) do
        if creator.tiktokCreatorId ==
           appointment.tiktokCreatorId then

          count = count + 1

          allowed = canAccessAssignedCreator(
            staff, creator, KEYS[5]
          )

        end
      end

      if count ~= 1 or not allowed then
        return -1
      end

    elseif staff.role ~= 'owner' and
           staff.role ~= 'general_manager' and staff.role ~= 'education_manager' then

      return -1

    end

    if appointment.version ~= expectedVersion then
      return -2
    end

    if appointment.status ~= 'scheduled' then
      return -3
    end

    if nextStatus ~= 'completed' and
       nextStatus ~= 'cancelled' and
       nextStatus ~= 'no_show' then
      return -3
    end

    if appointment.startAt ~= ARGV[8] or
       appointment.endAt ~= ARGV[9] then
      return -2
    end

    local clock = redis.call('TIME')

    local now =
      tonumber(clock[1]) * 1000 +
      math.floor(tonumber(clock[2]) / 1000)

    local endAt = tonumber(ARGV[10])
    local startAt = tonumber(ARGV[11])

    if not endAt or not startAt then
      return -3
    end

    if nextStatus == 'completed' or
       nextStatus == 'no_show' then

      if now < endAt then
        return -4
      end

    end

    if nextStatus == 'cancelled' then

      if now >= startAt then
        return -5
      end

      if reason == '' then
        return -3
      end

    end

    local timestamp = ARGV[12]

    local previousStatus = appointment.status

    appointment.status = nextStatus
    appointment.updatedAt = timestamp
    appointment.version = appointment.version + 1

    if nextStatus == 'completed' then

      appointment.completedAt = timestamp

    elseif nextStatus == 'cancelled' then

      appointment.cancelledAt = timestamp
      appointment.cancelledById = staff.id
      appointment.cancellationReason = reason

    end

    local audit = {
      event = 'appointment_status_changed',
      appointmentId = appointment.id,
      staffId = appointment.staffId,
      tiktokCreatorId = appointment.tiktokCreatorId,
      actorRole = staff.role,
      actorId = staff.id,
      previousStatus = previousStatus,
      nextStatus = nextStatus,
      previousVersion = expectedVersion,
      newVersion = appointment.version,
      reason = reason,
      createdAt = timestamp
    }

    if redis.call('EXISTS', KEYS[4]) > 0 then
      return -6
    end

    redis.call(
      'SET',
      KEYS[1],
      cjson.encode(appointment)
    )

    redis.call(
      'SET',
      KEYS[4],
      cjson.encode(audit)
    )

    return 1

  `, [
    keys.appointment(appointment.id),
    `pta:staff-auth:v1:${ns}:account:${staff.id}`,
    `pta:roster:v1:${ns}:snapshot`,
    keys.audit(eventId),
    assignmentsKey,
  ], [
    JSON.stringify({
      id: staff.id,
      role: staff.role,
      sessionVersion: staff.sessionVersion,
    }),
    String(input.expectedVersion),
    input.status,
    reason,
    appointment.id,
    appointment.staffId,
    appointment.tiktokCreatorId,
    appointment.startAt,
    appointment.endAt,
    String(Date.parse(appointment.endAt)),
    String(Date.parse(appointment.startAt)),
    new Date().toISOString(),
  ]);

  switch (result) {

    case 1:
      break;

    case -1:
      throw new Error("Appointment unavailable.");

    case -2:
      throw new Error(
        "This appointment has changed. Refresh and try again."
      );

    case -3:
      throw new Error(
        "This appointment status cannot be changed."
      );

    case -4:
      throw new Error(
        "This appointment has not ended yet."
      );

    case -5:
      throw new Error(
        "This appointment has already started."
      );

    default:
      throw new Error(
        "Unable to update the appointment."
      );

  }

  const updated =
    await getCoachingAppointment(appointment.id);

  if (!updated) {
    throw new Error(
      "Refresh the calendar to verify the appointment status."
    );
  }

  return updated;
}
