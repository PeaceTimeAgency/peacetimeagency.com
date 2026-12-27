
import "server-only";

import { randomUUID } from "node:crypto";
import { getStaffSession } from "@/lib/staff/auth";
import { canAccessAssignedCreator } from "@/lib/assignments/permissions";
import { getCreatorAssignment } from "@/lib/assignments/read";
import { getAssignmentDatabase } from "@/lib/assignments/db";
import { ASSIGNMENT_AUTHORIZATION_LUA } from "@/lib/assignments/authorization-lua";
import { getAgencyRoster } from "@/lib/roster/db";
import {
  getApprovedIdentityByTikTokId,
} from "@/lib/creator-identity";

import {
  getCoachingDatabase,
  getCoachingKeys,
} from "./db";

import { getCoachingAppointment } from "./appointments";

import {
  COACHING_NOTE_SCHEMA_VERSION,
  COACHING_NOTE_CATEGORIES,
  COACHING_NOTE_LIMITS,
} from "./types";

import type {
  CoachingNote,
  CoachingNoteCategory,
} from "./types";

export interface CreateCoachingNoteInput {
  tiktokCreatorId: string;
  category: CoachingNoteCategory;
  notes: string;
  actionItems?: string;
  sharedWithCreator: boolean;
  appointmentId?: string;
}

async function authorizeCoachingNotes(
  tiktokCreatorId: string
) {
  const staff = await getStaffSession();

  if (
    !staff ||
    staff.accessStatus !== "active" ||
    (
      staff.role !== "owner" &&
      staff.role !== "general_manager" &&
      staff.role !== "education_manager" &&
      staff.role !== "manager"
    )
  ) {
    throw new Error(
      "Staff authentication required."
    );
  }

  if (
    typeof tiktokCreatorId !== "string" ||
    !/^\d{1,30}$/.test(tiktokCreatorId)
  ) {
    throw new Error("Invalid creator reference.");
  }

  const [roster, identity] = await Promise.all([
    getAgencyRoster(),
    getApprovedIdentityByTikTokId(tiktokCreatorId),
  ]);

  const matches = roster?.creators.filter(
    (creator) =>
      creator.tiktokCreatorId === tiktokCreatorId
  ) ?? [];

  const group = matches[0]?.group ?? "";

  const assignment = await getCreatorAssignment(
    tiktokCreatorId
  );

  if (
    !roster ||
    matches.length !== 1 ||
    !canAccessAssignedCreator(staff, group, assignment)
  ) {
    throw new Error("Creator unavailable.");
  }

  if (
    !identity ||
    identity.tiktokCreatorId !== tiktokCreatorId
  ) {
    throw new Error(
      "Creator identity requires review."
    );
  }

  return {
    staff,
    identity,
    group,
    rosterImportId: roster.importId,
  };
}

export async function createCoachingNote(
  input: CreateCoachingNoteInput
): Promise<CoachingNote> {
  const {
    staff,
    identity,
    group,
    rosterImportId,
  } = await authorizeCoachingNotes(
    input.tiktokCreatorId
  );

  if (
    !COACHING_NOTE_CATEGORIES.includes(
      input.category
    ) ||
    typeof input.notes !== "string" ||
    !input.notes.trim() ||
    input.notes.length >
      COACHING_NOTE_LIMITS.notesMaxLength ||
    (
      input.actionItems !== undefined &&
      (
        typeof input.actionItems !== "string" ||
        input.actionItems.length >
          COACHING_NOTE_LIMITS.actionItemsMaxLength
      )
    ) ||
    typeof input.sharedWithCreator !== "boolean"
  ) {
    throw new Error("Invalid coaching note.");
  }

  if (input.appointmentId !== undefined) {
    if (
      typeof input.appointmentId !== "string" ||
      !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(
        input.appointmentId
      )
    ) {
      throw new Error(
        "Invalid appointment reference."
      );
    }

    const appointment =
      await getCoachingAppointment(
        input.appointmentId
      );

    if (
      !appointment ||
      appointment.tiktokCreatorId !==
        identity.tiktokCreatorId ||
      appointment.internalCreatorId !==
        identity.internalId
    ) {
      throw new Error("Appointment unavailable.");
    }
  }

  const id = randomUUID();
  const now = new Date().toISOString();

  const note: CoachingNote = {
    schemaVersion: COACHING_NOTE_SCHEMA_VERSION,
    id,

    tiktokCreatorId: identity.tiktokCreatorId,
    internalCreatorId: identity.internalId,

    authorStaffId: staff.id,
    authorDisplayName: staff.displayName,
    authorRole: staff.role === "recruiter"
      ? (() => { throw new Error("Unauthorized coaching role."); })()
      : staff.role,

    category: input.category,
    notes: input.notes.trim(),

    ...(input.actionItems?.trim()
      ? { actionItems: input.actionItems.trim() }
      : {}),

    sharedWithCreator: input.sharedWithCreator,

    ...(input.appointmentId
      ? { appointmentId: input.appointmentId }
      : {}),

    createdAt: now,
    updatedAt: now,
    version: 1,
  };

  const { redis, prefix } =
    getCoachingDatabase();

  const keys = getCoachingKeys(prefix);
  const { assignmentsKey } = getAssignmentDatabase();
  const ns = process.env.PTA_ANALYTICS_NAMESPACE;

  const audit = {
    event: "coaching_note_created",
    noteId: id,
    actorId: staff.id,
    actorRole: staff.role,
    tiktokCreatorId: identity.tiktokCreatorId,
    sharedWithCreator: note.sharedWithCreator,
    createdAt: now,
  };

  const result = await redis.eval<string[], number>(
    `
    ${ASSIGNMENT_AUTHORIZATION_LUA}
    local function read(key)
      local raw = redis.call('GET', key)
      if not raw then return nil end
      return cjson.decode(raw)
    end

    local note = cjson.decode(ARGV[1])
    local ctx = cjson.decode(ARGV[2])

    local staff = read(KEYS[4])

    if not staff or
      staff.id ~= note.authorStaffId or
      staff.accessStatus ~= 'active' or
      staff.role ~= note.authorRole or
      staff.sessionVersion ~= ctx.sessionVersion
    then return -1 end

    local roster = read(KEYS[5])

    if not roster or
      roster.importId ~= ctx.rosterImportId
    then return -1 end

    local count = 0
    local rosterCreator = nil

    for _, creator in ipairs(roster.creators) do
      if creator.tiktokCreatorId == note.tiktokCreatorId then
        local currentGroup = type(creator.group) == 'string' and creator.group or ''
        if currentGroup ~= ctx.group then
          return -1
        end
        rosterCreator = creator
        count = count + 1
      end
    end

    if count ~= 1 then return -1 end

    if not canAccessAssignedCreator(
      staff, rosterCreator, KEYS[10]
    ) then return -1 end

    for i = 6, 7 do
      local identity = read(KEYS[i])

      if not identity or
        identity.tiktokCreatorId ~= note.tiktokCreatorId or
        identity.internalId ~= note.internalCreatorId
      then return -1 end
    end

    if note.appointmentId then
      local appointment = read(KEYS[9])

      if not appointment or
        appointment.id ~= note.appointmentId or
        appointment.tiktokCreatorId ~= note.tiktokCreatorId or
        appointment.internalCreatorId ~= note.internalCreatorId
      then return -1 end
    end

    for _, i in ipairs({2, 3}) do
      local kind = redis.call('TYPE', KEYS[i]).ok

      if kind ~= 'none' and kind ~= 'zset' then
        return -2
      end
    end

    if redis.call('EXISTS', KEYS[1], KEYS[8]) > 0 then
      return -2
    end

    redis.call('SET', KEYS[1], ARGV[1])

    redis.call(
      'ZADD', KEYS[2], ARGV[3], note.id
    )

    if note.sharedWithCreator == true then
      redis.call(
        'ZADD', KEYS[3], ARGV[3], note.id
      )
    end

    redis.call('SET', KEYS[8], ARGV[4])

    return 1
    `,
    [
      keys.note(id),
      keys.creatorNotes(identity.tiktokCreatorId),
      keys.sharedCreatorNotes(identity.tiktokCreatorId),
      `pta:staff-auth:v1:${ns}:account:${staff.id}`,
      `pta:roster:v1:${ns}:snapshot`,
      `pta:creator-identity:v1:${ns}:tiktok:${identity.tiktokCreatorId}`,
      `pta:creator-identity:v1:${ns}:internal:${encodeURIComponent(identity.internalId)}`,
      keys.audit(id),
      keys.appointment(input.appointmentId ?? id),
      assignmentsKey,
    ],
    [
      JSON.stringify(note),
      JSON.stringify({
        sessionVersion: staff.sessionVersion,
        rosterImportId,
        group,
      }),
      String(Date.parse(now)),
      JSON.stringify(audit),
    ]
  );

  if (result !== 1) {
    throw new Error(
      "Coaching note could not be saved. Refresh and try again."
    );
  }

  return note;
}

export async function getStaffCoachingNotes(
  tiktokCreatorId: string
): Promise<CoachingNote[]> {
  const { identity } =
    await authorizeCoachingNotes(tiktokCreatorId);

  const { redis, prefix } =
    getCoachingDatabase();

  const keys = getCoachingKeys(prefix);

  const ids = await redis.zrange<string[]>(
    keys.creatorNotes(tiktokCreatorId),
    0,
    99,
    { rev: true }
  );

  if (!ids.length) return [];

  const records = await Promise.all(
    ids.map((id) =>
      redis.get<CoachingNote>(keys.note(id))
    )
  );

  const notes: CoachingNote[] = [];

  for (let i = 0; i < records.length; i++) {
    const note = records[i];

    if (
      !note ||
      note.schemaVersion !== COACHING_NOTE_SCHEMA_VERSION ||
      note.id !== ids[i] ||
      note.tiktokCreatorId !== identity.tiktokCreatorId ||
      note.internalCreatorId !== identity.internalId ||
      typeof note.notes !== "string" ||
      typeof note.sharedWithCreator !== "boolean"
    ) {
      throw new Error(
        "Coaching history temporarily unavailable."
      );
    }

    notes.push(note);
  }

  await authorizeCoachingNotes(tiktokCreatorId);

  return notes;
}
