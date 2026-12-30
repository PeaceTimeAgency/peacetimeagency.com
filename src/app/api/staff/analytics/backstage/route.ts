import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";

import {
  requireBackstageSession
} from "@/lib/staff/backstage-session";

import {
  previewStaffBackstageImport,
  confirmStaffBackstageImport
} from "@/lib/staff/backstage-workflow";

import {
  readBackstageUpload,
  BackstageUploadError
} from "@/lib/staff/backstage-upload";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function respond(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    }
  });
}

export async function POST(request: NextRequest) {
  const trustedOrigin = process.env.PTA_ADMIN_ORIGIN;

  if (!trustedOrigin) {
    return respond({
      error: "Upload service unavailable."
    }, 503);
  }

  if (request.headers.get("origin") !== trustedOrigin) {
    return respond({
      error: "Invalid request origin."
    }, 403);
  }

  try {
    await requireBackstageSession();
  } catch {
    return respond({
      error: "Staff authentication required."
    }, 401);
  }

  const operation =
    request.headers.get("x-backstage-operation");

  const creatorId =
    request.headers.get("x-backstage-creator-id") ?? "";

  if (operation !== "preview" && operation !== "confirm") {
    return respond({
      error: "Invalid import operation."
    }, 400);
  }

  if (!/^\d{1,30}$/.test(creatorId)) {
    return respond({
      error: "Invalid creator identity."
    }, 400);
  }

  const readHtml = () => readBackstageUpload(request);

  try {
    if (operation === "preview") {
      const preview = await previewStaffBackstageImport(
        creatorId,
        readHtml
      );

      return respond({
        success: true,
        preview
      });
    }

    const token =
      request.headers.get("x-backstage-preview-token") ?? "";

    const revisionHeader =
      request.headers.get("x-backstage-revision") ?? "";

    const approval =
      request.headers.get("x-backstage-approve-corrections");

    const revision = Number(revisionHeader);

    if (
      !/^[a-f0-9]{64}$/.test(token) ||
      !/^\d+$/.test(revisionHeader) ||
      !Number.isSafeInteger(revision) ||
      revision < 0 ||
      (approval !== "true" && approval !== "false")
    ) {
      return respond({
        error: "Invalid import confirmation."
      }, 400);
    }

    const saved = await confirmStaffBackstageImport(
      creatorId,
      readHtml,
      revision,
      token,
      approval === "true"
    );

    try {
      revalidatePath(`/staff/analytics/${creatorId}`);
      revalidatePath("/creator/dashboard");
    } catch {
      console.error("[BACKSTAGE] Dashboard refresh failed.");
    }

    return respond({
      success: true,
      saved
    });

  } catch (error) {
    if (error instanceof BackstageUploadError) {
      return respond({
        error: error.message
      }, error.status);
    }

    const message =
      error instanceof Error ? error.message : "";

    const knownErrors: Record<string, number> = {
      "Unauthorized.": 403,
      "Import authorization changed.": 403,
      "Too many import requests. Please wait a minute.": 429,
      "Analytics changed since your preview. Preview again.": 409,
      "Analytics changed during loading. Please try again.": 409,
      "Creator information changed. Preview again.": 409,
      "Confirmation is invalid or expired. Preview again.": 409,
      "Analytics corrections require explicit approval.": 409
    };

    if (Object.prototype.hasOwnProperty.call(knownErrors, message)) {
      return respond({
        error: message
      }, knownErrors[message]);
    }

    const reportErrors: Record<string, string> = {
      "Backstage reporting timezone must be UTC+00:00.":
        "Set the Backstage reporting timezone to UTC+00:00 before saving the report.",

      "Missing or unexpected Backstage match filters.":
        "The report may be incomplete. Wait for Backstage to finish loading before saving.",

      "Ambiguous Backstage match filter.":
        "Unable to verify the match filters. Reload Backstage and save the report again.",

      "Unable to verify Backstage match filter.":
        "Unable to verify the match filters. Reload Backstage and save the report again.",

      "Turn off Display match data only before exporting.":
        "Turn off all Display match data only filters before saving the report.",

      "Reporting dates must be ordered and within the same calendar month.":
        "Select a reporting period within one calendar month. Partial-month reports are supported.",

      "Invalid monthly count.":
        "The report contains an unsupported numerical format. Save a fresh Backstage report and try again.",

      "Invalid monthly duration.":
        "The report contains an unsupported duration format.",

      "Invalid monthly percentage.":
        "The report contains an unsupported percentage format.",

      "Invalid monthly percentage change.":
        "The report contains an unsupported comparison format.",

      "Inconsistent comparison periods.":
        "The report contains inconsistent comparison dates. Reload Backstage and save again.",

      "Valid Live days exceed reporting period.":
        "The reported valid Live days exceed the selected reporting period."
    };

    if (Object.prototype.hasOwnProperty.call(reportErrors, message)) {
      return respond({
        error: reportErrors[message]
      }, 422);
    }

    console.error("[BACKSTAGE] Import operation failed.");

    return respond({
      error: "Unable to process this Backstage report. Verify the creator, report settings and file, then try again."
    }, 422);
  }
}
