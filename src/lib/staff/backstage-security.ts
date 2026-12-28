import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { getStaffDatabase } from "@/lib/staff/db";
import {
  validateBackstageRevision
} from "@/lib/analytics/backstage-revision";

export {
  enforceImportRateLimit
} from "./import-security";

const PREVIEW_TTL = 15 * 60;

export interface BackstageConfirmationContext {
  staffId: string;
  staffRole: string;
  sessionVersion: number;
  sessionHash: string;
  tiktokCreatorId: string;
  internalId: string;
  username: string;
  rosterImportId: string;
  revision: number;
  rawHtml: string;
  requiresConfirmation: boolean;
}

function digest(value: string): string {
  return createHash("sha256")
    .update(value)
    .digest("hex");
}

export function getBackstageFingerprint(
  context: BackstageConfirmationContext
): string {
  validateBackstageRevision(context.revision);
  validateBackstageRevision(context.sessionVersion);

  if (
    typeof context.sessionHash !== "string" ||
    !/^[a-f0-9]{64}$/.test(context.sessionHash)
  ) {
    throw new Error("Invalid Backstage session reference.");
  }

  return digest(JSON.stringify([
    "backstage-v2",
    context.sessionHash,
    context.staffId,
    context.staffRole,
    context.sessionVersion,
    context.tiktokCreatorId,
    context.internalId,
    context.username,
    context.rosterImportId,
    context.revision,
    context.requiresConfirmation,
    "UTC",
    digest(context.rawHtml)
  ]));
}

export function getBackstagePreviewKey(
  token: string
): string {
  if (
    typeof token !== "string" ||
    !/^[a-f0-9]{64}$/.test(token)
  ) {
    throw new Error("Invalid Backstage confirmation.");
  }

  const { prefix } = getStaffDatabase();

  return `${prefix}:backstage-import:preview:${digest(token)}`;
}

export async function createBackstagePreviewToken(
  context: BackstageConfirmationContext
) {
  const { redis } = getStaffDatabase();

  const fingerprint = getBackstageFingerprint(context);
  const token = randomBytes(32).toString("hex");
  const key = getBackstagePreviewKey(token);

  const result = await redis.set(
    key,
    fingerprint,
    {
      ex: PREVIEW_TTL,
      nx: true
    }
  );

  if (result !== "OK") {
    throw new Error("Unable to create import preview.");
  }

  return {
    token,
    expiresAt: Date.now() + PREVIEW_TTL * 1000
  };
}
