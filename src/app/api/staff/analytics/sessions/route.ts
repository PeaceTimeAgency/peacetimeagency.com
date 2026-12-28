import { NextRequest, NextResponse } from "next/server";
import { requireBackstageSession } from "@/lib/staff/backstage-session";
import { authorizeStaffAnalyticsImport } from "@/lib/staff/analytics-import";
import {
  enforceImportRateLimit,
  createImportPreviewToken,
  consumeImportPreviewToken,
} from "@/lib/staff/import-security";
import { getLiveSessions } from "@/lib/analytics/db";
import { saveStaffAnalytics } from "@/lib/staff/analytics-save";
import { revalidatePath } from "next/cache";
import {
  readBackstageUpload,
  BackstageUploadError,
} from "@/lib/staff/backstage-upload";
import { parseBackstageSessions } from "@/lib/analytics/session-html-parser";


export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function respond(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function POST(request: NextRequest) {
  const origin = process.env.PTA_ADMIN_ORIGIN;

  if (!origin) {
    return respond({ error: "Upload unavailable." }, 503);
  }

  if (request.headers.get("origin") !== origin) {
    return respond({ error: "Invalid request origin." }, 403);
  }

  try {
    await requireBackstageSession();
  } catch {
    return respond({ error: "Staff authentication required." }, 401);
  }

  const operation = request.headers.get("x-backstage-operation");
  const creatorId = request.headers.get("x-backstage-creator-id") ?? "";
  const timeZone = request.headers.get("x-session-time-zone") ?? "";
  const token = request.headers.get("x-backstage-preview-token") ?? "";

  if (operation !== "preview" && operation !== "confirm") {
    return respond({ error: "Invalid operation." }, 400);
  }

  if (!/^\d{1,30}$/.test(creatorId)) {
    return respond({ error: "Invalid creator identity." }, 400);
  }

  if (![
    "America/Chicago",
    "America/New_York",
    "America/Denver",
    "America/Los_Angeles",
    "UTC",
  ].includes(timeZone)) {
    return respond({ error: "Select a valid source time zone." }, 400);
  }

  if (operation === "confirm" && !/^[a-f0-9]{64}$/.test(token)) {
    return respond({ error: "Invalid confirmation." }, 400);
  }

  try {
    const target = await authorizeStaffAnalyticsImport(creatorId);

    await enforceImportRateLimit(target.staffId, operation);

    const html = await readBackstageUpload(request);

    const parsed = parseBackstageSessions(
      html,
      target.internalId,
      target.username,
      timeZone
    );

    if (parsed.errors.length > 0 || parsed.sessions.length === 0) {
      return respond({
        error: "Report contains invalid or missing sessions."
      }, 422);
    }

    const context = {
      staffId: target.staffId,
      tiktokCreatorId: target.tiktokCreatorId,
      internalId: target.internalId,
      rosterImportId: target.rosterImportId,
      rawText: html,
      purpose: "session-html" as const,
      timeZone,
    };

    if (operation === "preview") {
      const existing = await getLiveSessions(target.internalId);

      if (existing.some(s => s.creatorId !== target.internalId)) {
        throw new Error("Analytics identity mismatch.");
      }

      const existingIds = new Set(existing.map(s => s.id));
      const newSessions = parsed.sessions.filter(
        s => !existingIds.has(s.id)
      );

      const canConfirm = newSessions.length > 0;

      const confirmation = canConfirm
        ? await createImportPreviewToken(context)
        : null;

      return respond({
        success: true,
        preview: {
          username: target.username,
          tiktokCreatorId: target.tiktokCreatorId,
          managementGroup: target.managementGroup,
          totalRows: parsed.totalRows,
          duplicateCount: parsed.duplicateCount,
          errors: [],
          newSessionCount: newSessions.length,
          existingSessionCount:
            parsed.sessions.length - newSessions.length,
          canConfirm,
          previewToken: confirmation?.token ?? null,
          expiresAt: confirmation?.expiresAt ?? null,
          sessions: parsed.sessions.map(s => ({
            startTime: s.startTime,
            sourceStartTime: s.sourceStartTime,
            durationSeconds: s.durationSeconds,
            diamonds: s.diamonds,
            impressions: s.impressions,
            viewers: s.viewers,
          })),
        },
      });
    }

    await consumeImportPreviewToken(token, context);

    const saved = await saveStaffAnalytics(
      target,
      parsed.sessions
    );

    revalidatePath(`/staff/analytics/${target.tiktokCreatorId}`);
    revalidatePath("/creator/dashboard");

    return respond({
      success: true,
      saved: {
        importId: saved.importId,
        inserted: saved.inserted,
        duplicates: saved.duplicates + parsed.duplicateCount,
        username: target.username,
      },
    });

  } catch (error) {
    if (
      error instanceof Error &&
      error.message.startsWith("Possible time zone duplicate.")
    ) {
      return respond({ error: error.message }, 409);
    }

    if (error instanceof BackstageUploadError) {
      return respond({ error: error.message }, error.status);
    }

    if (
      error instanceof Error &&
      error.message === "Too many import requests. Please wait a minute."
    ) {
      return respond({ error: error.message }, 429);
    }

    return respond({
      error: "Unable to import sessions. Verify the creator, file, permissions and preview."
    }, 422);
  }
}
