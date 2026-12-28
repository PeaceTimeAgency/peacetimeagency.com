import "server-only";

import { randomUUID } from "node:crypto";
import { requireBackstageSession } from "./backstage-session";
import { getStaffDatabase } from "@/lib/staff/db";
import { getAssignmentDatabase } from "@/lib/assignments/db";
import { authorizeStaffAnalyticsImport } from "./analytics-import";

import {
  prepareBackstageWrite,
  readBackstageWriteResult
} from "@/lib/analytics/backstage-write";

import {
  getBackstageFingerprint,
  getBackstagePreviewKey
} from "./backstage-security";

import {
  BACKSTAGE_AUTHORIZED_SAVE_LUA
} from "./backstage-save-lua";

import type {
  BackstageConfirmationContext
} from "./backstage-security";

import type {
  BackstageMergePlan
} from "@/lib/analytics/backstage-merge";

type ImportTarget = Awaited<
  ReturnType<typeof authorizeStaffAnalyticsImport>
>;

export async function saveStaffBackstageAnalytics(
  target: ImportTarget,
  plan: BackstageMergePlan,
  context: BackstageConfirmationContext,
  previewToken: string,
  correctionsConfirmed: boolean
) {
  const { staff, sessionKey, sessionHash } =
    await requireBackstageSession();

  if (
    !staff ||
    staff.accessStatus !== "active" ||
    staff.id !== target.staffId ||
    staff.id !== context.staffId ||
    staff.role !== target.staffRole ||
    staff.role !== context.staffRole ||
    staff.sessionVersion !== context.sessionVersion ||
    sessionHash !== context.sessionHash
  ) {
    throw new Error("Unauthorized.");
  }

  if (
    target.internalId !== plan.creatorId ||
    target.internalId !== context.internalId ||
    target.tiktokCreatorId !== context.tiktokCreatorId ||
    target.username !== context.username ||
    target.rosterImportId !== context.rosterImportId ||
    plan.requiresConfirmation !== context.requiresConfirmation
  ) {
    throw new Error("Backstage import identity mismatch.");
  }

  const payload = prepareBackstageWrite(
    plan,
    context.revision,
    correctionsConfirmed
  );

  const fingerprint = getBackstageFingerprint(context);
  const previewKey = getBackstagePreviewKey(previewToken);

  const { redis, prefix } = getStaffDatabase();
  const { assignmentsKey } = getAssignmentDatabase();

  const namespace = process.env.PTA_ANALYTICS_NAMESPACE;

  if (
    namespace !== "development" &&
    namespace !== "production"
  ) {
    throw new Error("Invalid analytics namespace.");
  }

  const identityPrefix =
    `pta:creator-identity:v1:${namespace}`;

  const importId = randomUUID();

  const audit = {
    importId,
    staffId: staff.id,
    staffRole: staff.role,
    tiktokCreatorId: target.tiktokCreatorId,
    internalId: target.internalId,
    rosterImportId: target.rosterImportId,
    importedAt: new Date().toISOString(),
    source: "backstage-html",
    periodStart: plan.coverage.periodStart,
    periodEnd: plan.coverage.periodEnd,
    dailyInserted: plan.daily.inserts.length,
    dailyUpdated: plan.daily.updates.length,
    dailyUnchanged: plan.daily.unchangedDates.length,
    correctedDays: plan.daily.corrections.length,
    monthlyAction: plan.monthly.action,
    correctionsConfirmed:
      plan.requiresConfirmation &&
      correctionsConfirmed === true
  };

  const result = await redis.eval<unknown[], unknown>(
    BACKSTAGE_AUTHORIZED_SAVE_LUA,
    [
      ...payload.keys,
      `${prefix}:account:${staff.id}`,
      `pta:roster:v1:${namespace}:snapshot`,
      `${identityPrefix}:tiktok:${target.tiktokCreatorId}`,
      `${identityPrefix}:internal:${encodeURIComponent(target.internalId)}`,
      assignmentsKey,
      previewKey,
      `${prefix}:backstage-import:audit:${importId}`,
      sessionKey
    ],
    [
      ...payload.args,
      staff.id,
      String(staff.sessionVersion),
      staff.role,
      target.rosterImportId,
      target.tiktokCreatorId,
      target.internalId,
      target.username,
      fingerprint,
      JSON.stringify(audit)
    ]
  );

  if (Array.isArray(result)) {
    switch (result[0]) {
      case "unauthorized":
        throw new Error("Import authorization changed.");

      case "roster_changed":
      case "identity_changed":
        throw new Error(
          "Creator information changed. Preview again."
        );

      case "invalid_confirmation":
        throw new Error(
          "Confirmation is invalid or expired. Preview again."
        );
    }
  }

  const saved = readBackstageWriteResult(
    result,
    payload.expectedRevision,
    payload.dailyCount,
    payload.monthlyCount
  );

  if (saved.status === "conflict") {
    throw new Error(
      "Analytics changed since your preview. Preview again."
    );
  }

  return {
    ...saved,
    importId,
    username: target.username
  };
}
