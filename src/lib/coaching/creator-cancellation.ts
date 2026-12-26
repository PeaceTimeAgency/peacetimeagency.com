
import "server-only";

import { randomUUID } from "node:crypto";

import { getCreatorSession } from "@/lib/creator-auth";

import {
  getApprovedIdentityByInternalId,
} from "@/lib/creator-identity";

import {
  getCoachingDatabase,
  getCoachingKeys,
} from "./db";

import {
  getCoachingAppointment,
} from "./appointments";

import type {
  CoachingAppointment,
} from "./types";

export interface CreatorCancellationInput {
  appointmentId: string;
  expectedVersion: number;
  reason: string;
}

export async function cancelCreatorAppointment(
  input: CreatorCancellationInput
): Promise<CoachingAppointment> {

  const session = await getCreatorSession();

  if (
    !session ||
    session.expiresAt <= Date.now()
  ) {
    throw new Error("Please sign in again.");
  }

  if (
    !input ||
    typeof input.appointmentId !== "string" ||
    !/^[a-f0-9-]{36}$/i.test(input.appointmentId) ||
    !Number.isSafeInteger(input.expectedVersion) ||
    input.expectedVersion < 1 ||
    input.expectedVersion >= Number.MAX_SAFE_INTEGER ||
    typeof input.reason !== "string" ||
    !input.reason.trim() ||
    input.reason.length > 500
  ) {
    throw new Error("Invalid cancellation request.");
  }

  const identity =
    await getApprovedIdentityByInternalId(
      session.creatorId
    );

  if (!identity) {
    throw new Error("Appointment unavailable.");
  }

  const appointment =
    await getCoachingAppointment(
      input.appointmentId
    );

  if (
    !appointment ||
    appointment.internalCreatorId !== session.creatorId ||
    appointment.tiktokCreatorId !== identity.tiktokCreatorId
  ) {
    throw new Error("Appointment unavailable.");
  }

  const { redis, prefix } = getCoachingDatabase();

  const keys = getCoachingKeys(prefix);

  const ns = process.env.PTA_ANALYTICS_NAMESPACE;

  const internalId = encodeURIComponent(
    session.creatorId
  );

  const eventId = randomUUID();

  const result = await redis.eval<string[], number>(`
    local function read(key)
      local raw = redis.call('GET', key)
      if not raw then return nil end
      return cjson.decode(raw)
    end

    local appointment = read(KEYS[1])
    local account = read(KEYS[2])
    local roster = read(KEYS[3])
    local actor = cjson.decode(ARGV[1])

    local expectedVersion = tonumber(ARGV[2])
    local reason = ARGV[3]

    if not account or
       account.creatorId ~= actor.internalId or
       (account.accessStatus or 'active') ~= 'active' or
       (account.sessionVersion or 0) ~= actor.sessionVersion then
      return -1
    end

    if not appointment or
       appointment.id ~= ARGV[4] or
       appointment.internalCreatorId ~= actor.internalId or
       appointment.tiktokCreatorId ~= actor.tiktokCreatorId then
      return -1
    end

    if not roster then
      return -1
    end

    local count = 0

    for _, creator in ipairs(roster.creators) do
      if creator.tiktokCreatorId ==
         actor.tiktokCreatorId then
        count = count + 1
      end
    end

    if count ~= 1 then
      return -1
    end

    for i = 4, 5 do

      local identity = read(KEYS[i])

      if not identity or
         identity.internalId ~= actor.internalId or
         identity.tiktokCreatorId ~= actor.tiktokCreatorId then
        return -1
      end

    end

    if appointment.version ~= expectedVersion then
      return -2
    end

    if appointment.status ~= 'scheduled' then
      return -3
    end

    if appointment.startAt ~= ARGV[5] then
      return -2
    end

    local clock = redis.call('TIME')

    local now =
      tonumber(clock[1]) * 1000 +
      math.floor(tonumber(clock[2]) / 1000)

    local startAt = tonumber(ARGV[6])

    if not startAt then
      return -3
    end

    if now >= actor.expiresAt then
      return -1
    end

    if now >= startAt then
      return -4
    end

    if reason == '' then
      return -3
    end

    if redis.call('EXISTS', KEYS[6]) > 0 then
      return -5
    end

    local timestamp = ARGV[7]

    appointment.status = 'cancelled'
    appointment.updatedAt = timestamp
    appointment.cancelledAt = timestamp
    appointment.cancelledById = actor.internalId
    appointment.cancellationReason = reason
    appointment.version = appointment.version + 1

    local audit = {
      event = 'appointment_status_changed',
      appointmentId = appointment.id,
      staffId = appointment.staffId,
      tiktokCreatorId = appointment.tiktokCreatorId,
      actorRole = 'creator',
      actorId = actor.internalId,
      previousStatus = 'scheduled',
      nextStatus = 'cancelled',
      previousVersion = expectedVersion,
      newVersion = appointment.version,
      reason = reason,
      createdAt = timestamp
    }

    redis.call(
      'SET',
      KEYS[1],
      cjson.encode(appointment)
    )

    redis.call(
      'SET',
      KEYS[6],
      cjson.encode(audit)
    )

    return 1

  `, [
    keys.appointment(appointment.id),
    `pta:creator-auth:v1:${ns}:account:${internalId}`,
    `pta:roster:v1:${ns}:snapshot`,
    `pta:creator-identity:v1:${ns}:tiktok:${identity.tiktokCreatorId}`,
    `pta:creator-identity:v1:${ns}:internal:${internalId}`,
    keys.audit(eventId),
  ], [
    JSON.stringify({
      internalId: session.creatorId,
      tiktokCreatorId: identity.tiktokCreatorId,
      sessionVersion: session.sessionVersion ?? 0,
      expiresAt: session.expiresAt,
    }),
    String(input.expectedVersion),
    input.reason.trim(),
    appointment.id,
    appointment.startAt,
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
        "This appointment cannot be cancelled."
      );

    case -4:
      throw new Error(
        "This appointment has already started."
      );

    default:
      throw new Error(
        "Unable to confirm the cancellation."
      );

  }

  const updated =
    await getCoachingAppointment(appointment.id);

  if (!updated) {
    throw new Error(
      "Refresh your appointments to verify the cancellation."
    );
  }

  return updated;
}
