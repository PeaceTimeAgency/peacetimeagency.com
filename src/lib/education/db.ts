import "server-only";

import { randomUUID } from "node:crypto";
import { getStaffSession } from "@/lib/staff/auth";
import { getCreatorSession } from "@/lib/creator-auth";
import { canManageEducation } from "./permissions";
import { getEducationStorage } from "./storage";
import { validateEducationLesson } from "./validation";
import type { EducationLesson } from "./types";

async function requireEducationManager() {
  const staff = await getStaffSession();

  if (!staff || !canManageEducation(staff)) {
    throw new Error("Education management access denied.");
  }

  return staff;
}

async function readLessons(): Promise<EducationLesson[]> {
  const { redis, lessonsKey } = getEducationStorage();

  const records = await redis.hgetall<
    Record<string, EducationLesson | string>
  >(lessonsKey);

  if (!records) return [];

  return Object.entries(records)
    .map(([id, record]) => {
      const lesson = typeof record === "string"
        ? JSON.parse(record) as EducationLesson
        : record;

      if (
        !lesson ||
        lesson.id !== id ||
        !["draft", "published"].includes(lesson.status)
      ) {
        throw new Error("Invalid education database record.");
      }

      return lesson;
    })
    .sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt)
    );
}

export async function listManagedLessons() {
  await requireEducationManager();
  return readLessons();
}

export async function listPublishedLessons() {
  const creator = await getCreatorSession();

  if (!creator) {
    throw new Error("Creator access required.");
  }

  const lessons = await readLessons();

  return lessons.filter(
    lesson => lesson.status === "published"
  );
}

export async function createEducationLesson(
  input: unknown
): Promise<EducationLesson> {
  const staff = await requireEducationManager();
  const data = validateEducationLesson(input);
  const { redis, lessonsKey } = getEducationStorage();

  const now = new Date().toISOString();

  const lesson: EducationLesson = {
    ...data,
    id: randomUUID(),
    status: "draft",
    authorId: staff.id,
    authorName: staff.displayName,
    createdAt: now,
    updatedAt: now,
    publishedAt: null,
    revision: 1,
  };

  const saved = await redis.hsetnx(
    lessonsKey,
    lesson.id,
    JSON.stringify(lesson)
  );

  if (saved !== 1) {
    throw new Error("Unable to create lesson.");
  }

  return lesson;
}

const UPDATE_LESSON_SCRIPT = `
local raw = redis.call("HGET", KEYS[1], ARGV[1])

if not raw then
  return 0
end

local current = cjson.decode(raw)

if current.revision ~= tonumber(ARGV[2]) then
  return -1
end

redis.call("HSET", KEYS[1], ARGV[1], ARGV[3])

return 1
`;

function validateLessonId(id: string) {
  if (
    typeof id !== "string" ||
    !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id)
  ) {
    throw new Error("Invalid lesson ID.");
  }
}

async function readLesson(
  id: string
): Promise<EducationLesson> {
  validateLessonId(id);

  const { redis, lessonsKey } = getEducationStorage();

  const record = await redis.hget<
    EducationLesson | string
  >(lessonsKey, id);

  if (!record) {
    throw new Error("Lesson not found.");
  }

  const lesson = typeof record === "string"
    ? JSON.parse(record) as EducationLesson
    : record;

  if (
    lesson.id !== id ||
    !["draft", "published"].includes(lesson.status) ||
    !Number.isSafeInteger(lesson.revision) ||
    lesson.revision < 1
  ) {
    throw new Error("Invalid lesson record.");
  }

  return lesson;
}

async function saveLessonRevision(
  lesson: EducationLesson,
  expectedRevision: number
) {
  if (
    !Number.isSafeInteger(expectedRevision) ||
    expectedRevision < 1
  ) {
    throw new Error("Invalid lesson revision.");
  }

  const { redis, lessonsKey } = getEducationStorage();

  const result = await redis.eval<string[], number>(
    UPDATE_LESSON_SCRIPT,
    [lessonsKey],
    [
      lesson.id,
      String(expectedRevision),
      JSON.stringify(lesson),
    ]
  );

  if (result === -1) {
    throw new Error(
      "This lesson was updated by another editor. Reload and try again."
    );
  }

  if (result !== 1) {
    throw new Error("Unable to save lesson.");
  }

  return lesson;
}

export async function getManagedLesson(id: string) {
  await requireEducationManager();
  return readLesson(id);
}

export async function getPublishedLesson(id: string) {
  const creator = await getCreatorSession();

  if (!creator) {
    throw new Error("Creator access required.");
  }

  const lesson = await readLesson(id);

  if (lesson.status !== "published") {
    throw new Error("Lesson not found.");
  }

  return lesson;
}

export async function updateEducationLesson(
  id: string,
  expectedRevision: number,
  input: unknown
) {
  await requireEducationManager();

  const data = validateEducationLesson(input);
  const current = await readLesson(id);

  if (current.revision !== expectedRevision) {
    throw new Error(
      "This lesson has changed. Reload and try again."
    );
  }

  if (
    current.status === "published" &&
    !data.content &&
    !data.youtubeVideoId &&
    !data.discordUrl
  ) {
    throw new Error(
      "A published lesson must contain educational content."
    );
  }

  const lesson: EducationLesson = {
    ...current,
    ...data,
    updatedAt: new Date().toISOString(),
    revision: current.revision + 1,
  };

  return saveLessonRevision(
    lesson,
    expectedRevision
  );
}

export async function setEducationLessonStatus(
  id: string,
  expectedRevision: number,
  status: "draft" | "published"
) {
  await requireEducationManager();

  if (status !== "draft" && status !== "published") {
    throw new Error("Invalid publishing status.");
  }

  const current = await readLesson(id);

  if (current.revision !== expectedRevision) {
    throw new Error(
      "This lesson has changed. Reload and try again."
    );
  }

  if (status === "published") {
    const data = validateEducationLesson(current);

    if (
      !data.content &&
      !data.youtubeVideoId &&
      !data.discordUrl
    ) {
      throw new Error(
        "Add educational content before publishing."
      );
    }
  }

  const now = new Date().toISOString();

  const lesson: EducationLesson = {
    ...current,
    status,
    publishedAt: status === "published"
      ? current.publishedAt ?? now
      : null,
    updatedAt: now,
    revision: current.revision + 1,
  };

  return saveLessonRevision(
    lesson,
    expectedRevision
  );
}
