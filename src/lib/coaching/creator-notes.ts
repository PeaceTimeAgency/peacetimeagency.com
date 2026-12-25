
import "server-only";

import { getCreatorSession } from "@/lib/creator-auth";
import {
  getApprovedIdentityByInternalId,
} from "@/lib/creator-identity";

import { getAgencyRoster } from "@/lib/roster/db";

import {
  getCoachingDatabase,
  getCoachingKeys,
} from "./db";

import {
  COACHING_NOTE_SCHEMA_VERSION,
  COACHING_NOTE_CATEGORIES,
} from "./types";

import type {
  CoachingNote,
  CoachingNoteCategory,
} from "./types";

export interface CreatorSharedNote {
  id: string;
  authorDisplayName: string;
  category: CoachingNoteCategory;
  notes: string;
  actionItems?: string;
  createdAt: string;
}

export async function getMySharedCoachingNotes():
  Promise<CreatorSharedNote[]> {

  const session = await getCreatorSession();

  if (
    !session ||
    session.expiresAt <= Date.now()
  ) {
    throw new Error(
      "Creator authentication required."
    );
  }

  const [identity, roster] =
    await Promise.all([
      getApprovedIdentityByInternalId(
        session.creatorId
      ),
      getAgencyRoster(),
    ]);

  if (
    !identity ||
    identity.internalId !== session.creatorId ||
    !roster ||
    roster.creators.filter(
      (creator) =>
        creator.tiktokCreatorId ===
        identity.tiktokCreatorId
    ).length !== 1
  ) {
    throw new Error(
      "Creator identity unavailable."
    );
  }

  const { redis, prefix } =
    getCoachingDatabase();

  const keys = getCoachingKeys(prefix);

  const ids = await redis.zrange<string[]>(
    keys.sharedCreatorNotes(
      identity.tiktokCreatorId
    ),
    0,
    99,
    { rev: true }
  );

  if (!ids.length) return [];

  const records = await Promise.all(
    ids.map((id) =>
      redis.get<CoachingNote>(
        keys.note(id)
      )
    )
  );

  const notes: CreatorSharedNote[] = [];

  for (let i = 0; i < records.length; i++) {
    const note = records[i];

    if (
      !note ||
      note.id !== ids[i] ||
      note.schemaVersion !==
        COACHING_NOTE_SCHEMA_VERSION ||
      note.sharedWithCreator !== true ||
      note.internalCreatorId !== session.creatorId ||
      note.tiktokCreatorId !==
        identity.tiktokCreatorId ||
      typeof note.notes !== "string" ||
      typeof note.authorDisplayName !== "string" ||
      !COACHING_NOTE_CATEGORIES.includes(
        note.category
      ) ||
      !Number.isFinite(Date.parse(note.createdAt)) ||
      (
        note.actionItems !== undefined &&
        typeof note.actionItems !== "string"
      )
    ) {
      continue;
    }

    notes.push({
      id: note.id,
      authorDisplayName: note.authorDisplayName,
      category: note.category,
      notes: note.notes,
      actionItems: note.actionItems,
      createdAt: note.createdAt,
    });
  }

  const currentSession = await getCreatorSession();

  if (
    !currentSession ||
    currentSession.creatorId !== session.creatorId ||
    currentSession.sessionVersion !==
      session.sessionVersion ||
    currentSession.expiresAt <= Date.now()
  ) {
    throw new Error(
      "Creator authentication required."
    );
  }

  return notes;
}
