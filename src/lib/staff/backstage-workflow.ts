import "server-only";

import { requireBackstageSession } from "./backstage-session";
import { authorizeStaffAnalyticsImport } from "./analytics-import";
import { getBackstageState } from "@/lib/analytics/backstage-state";
import { prepareBackstageMerge } from "@/lib/analytics/backstage-merge";
import { MAX_HTML_BYTES } from "@/lib/analytics/html-tables";
import { validateBackstageRevision } from "@/lib/analytics/backstage-revision";
import { saveStaffBackstageAnalytics } from "./backstage-save";

import {
  enforceImportRateLimit,
  createBackstagePreviewToken
} from "./backstage-security";

import type {
  BackstageConfirmationContext
} from "./backstage-security";

async function prepareImport(
  tiktokCreatorId: string,
  readHtml: () => Promise<string>,
  operation: "preview" | "confirm",
  expectedRevision?: number
) {
  const target =
    await authorizeStaffAnalyticsImport(tiktokCreatorId);

  const { staff, sessionHash } =
    await requireBackstageSession();

  if (
    !staff ||
    staff.accessStatus !== "active" ||
    staff.id !== target.staffId ||
    staff.role !== target.staffRole
  ) {
    throw new Error("Unauthorized.");
  }

  await enforceImportRateLimit(staff.id, operation);

  const rawHtml = await readHtml();

  const current = await requireBackstageSession();

  if (
    current.sessionHash !== sessionHash ||
    current.staff.id !== staff.id ||
    current.staff.role !== staff.role ||
    current.staff.sessionVersion !== staff.sessionVersion
  ) {
    throw new Error("Unauthorized.");
  }


  if (
    typeof rawHtml !== "string" ||
    !rawHtml.trim()
  ) {
    throw new Error("No Backstage report provided.");
  }

  if (
    Buffer.byteLength(rawHtml, "utf8") > MAX_HTML_BYTES
  ) {
    throw new Error("Backstage report exceeds 10 MB.");
  }

  const verifiedTarget =
    await authorizeStaffAnalyticsImport(tiktokCreatorId);

  if (
    verifiedTarget.staffId !== target.staffId ||
    verifiedTarget.staffRole !== target.staffRole ||
    verifiedTarget.internalId !== target.internalId ||
    verifiedTarget.tiktokCreatorId !== target.tiktokCreatorId ||
    verifiedTarget.username !== target.username ||
    verifiedTarget.rosterImportId !== target.rosterImportId
  ) {
    throw new Error("Creator information changed. Preview again.");
  }

  const state = await getBackstageState(target.internalId);

  if (
    expectedRevision !== undefined &&
    state.revision !== expectedRevision
  ) {
    throw new Error(
      "Analytics changed since your preview. Preview again."
    );
  }

  const plan = prepareBackstageMerge(
    rawHtml,
    target.internalId,
    target.username,
    state.daily,
    state.monthly
  );

  const context: BackstageConfirmationContext = {
    staffId: staff.id,
    staffRole: staff.role,
    sessionVersion: staff.sessionVersion,
    sessionHash,
    tiktokCreatorId: target.tiktokCreatorId,
    internalId: target.internalId,
    username: target.username,
    rosterImportId: target.rosterImportId,
    revision: state.revision,
    rawHtml,
    requiresConfirmation: plan.requiresConfirmation
  };

  return { target, plan, context };
}

export async function previewStaffBackstageImport(
  tiktokCreatorId: string,
  readHtml: () => Promise<string>
) {
  const { target, plan, context } = await prepareImport(
    tiktokCreatorId,
    readHtml,
    "preview"
  );

  const confirmation =
    await createBackstagePreviewToken(context);

  return {
    username: target.username,
    tiktokCreatorId: target.tiktokCreatorId,
    managementGroup: target.managementGroup,
    revision: context.revision,
    coverage: plan.coverage,
    warnings: plan.warnings,
    hasChanges: plan.hasChanges,
    requiresConfirmation: plan.requiresConfirmation,
    daily: {
      inserted: plan.daily.inserts.length,
      updated: plan.daily.updates.length,
      unchanged: plan.daily.unchangedDates.length,
      corrections: plan.daily.corrections,
      totalDaysAfter: plan.daily.totalDaysAfter,
      preservedMissingValues:
        plan.daily.preservedMissingValues
    },
    monthly: {
      action: plan.monthly.action,
      changedFields: plan.monthly.changedFields,
      previousOverview: plan.monthly.action === "update"
        ? plan.monthly.previousRecord
        : null,
      overview: plan.monthly.record
    },
    previewToken: confirmation.token,
    expiresAt: confirmation.expiresAt
  };
}

export async function confirmStaffBackstageImport(
  tiktokCreatorId: string,
  readHtml: () => Promise<string>,
  expectedRevision: number,
  previewToken: string,
  correctionsConfirmed: boolean
) {
  validateBackstageRevision(expectedRevision);

  if (
    typeof previewToken !== "string" ||
    !/^[a-f0-9]{64}$/.test(previewToken)
  ) {
    throw new Error("Invalid confirmation.");
  }

  if (typeof correctionsConfirmed !== "boolean") {
    throw new Error("Invalid correction approval.");
  }

  const { target, plan, context } = await prepareImport(
    tiktokCreatorId,
    readHtml,
    "confirm",
    expectedRevision
  );

  if (
    plan.requiresConfirmation &&
    correctionsConfirmed !== true
  ) {
    throw new Error(
      "Analytics corrections require explicit approval."
    );
  }

  return saveStaffBackstageAnalytics(
    target,
    plan,
    context,
    previewToken,
    correctionsConfirmed
  );
}
