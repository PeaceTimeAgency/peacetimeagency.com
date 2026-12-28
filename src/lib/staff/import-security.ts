
import "server-only";

import {
  createHash,
  randomBytes,
} from "node:crypto";

import { getStaffDatabase } from "@/lib/staff/db";

const PREVIEW_TTL = 15 * 60;
const RATE_WINDOW = 60;

interface ImportContext {
  staffId: string;
  tiktokCreatorId: string;
  internalId: string;
  rosterImportId: string;
  rawText: string;
  purpose?: "session-html";
  timeZone: string;
}

function digest(value: string) {
  return createHash("sha256")
    .update(value)
    .digest("hex");
}

function fingerprint(context: ImportContext) {
  return digest(
    JSON.stringify([
      context.staffId,
      context.tiktokCreatorId,
      context.internalId,
      context.rosterImportId,
      context.timeZone,
      digest(context.rawText),
      ...(context.purpose ? [context.purpose] : []),
    ])
  );
}

export async function enforceImportRateLimit(
  staffId: string,
  operation: "preview" | "confirm"
) {
  const { redis, prefix } = getStaffDatabase();

  const staffLimit =
    operation === "preview" ? 10 : 5;

  const globalLimit =
    operation === "preview" ? 60 : 30;

 const result = await redis.eval<number[], number>(
    `
      local staff = redis.call("INCR", KEYS[1])
      if staff == 1 or redis.call("TTL", KEYS[1]) < 0 then
        redis.call("EXPIRE", KEYS[1], ARGV[1])
      end

      if staff > tonumber(ARGV[2]) then
        return 0
      end

      local global = redis.call("INCR", KEYS[2])
      if global == 1 or redis.call("TTL", KEYS[2]) < 0 then
        redis.call("EXPIRE", KEYS[2], ARGV[1])
      end

      if global > tonumber(ARGV[3]) then
        return 0
      end

      return 1
    `,
    [
      `${prefix}:analytics-import:rate:${operation}:${staffId}`,
      `${prefix}:analytics-import:rate:${operation}:global`,
    ],
    [
      RATE_WINDOW,
      staffLimit,
      globalLimit,
    ]
  );

  if (result !== 1) {
    throw new Error(
      "Too many import requests. Please wait a minute."
    );
  }
}

export async function createImportPreviewToken(
  context: ImportContext
) {
  const { redis, prefix } = getStaffDatabase();

  const token = randomBytes(32).toString("hex");

  const key =
    `${prefix}:analytics-import:preview:${digest(token)}`;

  await redis.set(
    key,
    fingerprint(context),
    { ex: PREVIEW_TTL }
  );

  return {
    token,
    expiresAt: Date.now() + PREVIEW_TTL * 1000,
  };
}

export async function consumeImportPreviewToken(
  token: string,
  context: ImportContext
) {
  if (
    typeof token !== "string" ||
    !/^[a-f0-9]{64}$/.test(token)
  ) {
    throw new Error("Invalid import confirmation.");
  }

  const { redis, prefix } = getStaffDatabase();

  const key =
    `${prefix}:analytics-import:preview:${digest(token)}`;

  const result = await redis.eval<string[], number>(
    `
      local stored = redis.call("GET", KEYS[1])

      if not stored or stored ~= ARGV[1] then
        return 0
      end

      redis.call("DEL", KEYS[1])

      return 1
    `,
    [key],
    [fingerprint(context)]
  );

  if (result !== 1) {
    throw new Error(
      "Import preview expired, changed, or was already used. Preview the data again."
    );
  }
}
