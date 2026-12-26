import { NextRequest, NextResponse } from "next/server";
import { checkSession } from "@/app/admin/actions";
import { redis } from "@/lib/redis";
import { validateRosterUpload } from "@/lib/roster/upload-validation";
import { parseRosterWorkbook } from "@/lib/roster/parser";
import { getAgencyRoster, saveAgencyRoster, RosterConflictError } from "@/lib/roster/db";
import { MAX_ROSTER_FILE_BYTES } from "@/lib/roster/types";
import { createHash, randomUUID } from "node:crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function respond(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
    },
  });
}

export async function POST(request: NextRequest) {
  try {
    if (!(await checkSession())) {
      return respond({
        error: "Unauthorized.",
      }, 401);
    }

const origin = request.headers.get("origin");
const trustedOrigin = process.env.PTA_ADMIN_ORIGIN;

if (!trustedOrigin) {
  return respond({
    error: "Trusted admin origin is not configured.",
  }, 503);
}

if (!origin || origin !== trustedOrigin) {
  return respond({
    error: "Invalid request origin.",
  }, 403);
}


    const operation = request.headers.get("x-roster-operation") ?? "preview";
    if (operation !== "preview" && operation !== "confirm") {
      return respond({ error: "Invalid roster operation." }, 400);
    }
    const previewToken = request.headers.get("x-roster-preview-token") ?? "";
    if (operation === "confirm" && !/^[0-9a-f-]{36}$/i.test(previewToken)) {
      return respond({ error: "A valid preview is required." }, 400);
    }

    const contentType =
      request.headers.get("content-type");

    if (contentType !== "application/octet-stream") {
      return respond({
        error: "Invalid upload content type.",
      }, 415);
    }

    const filename =
      request.headers.get("x-roster-filename") ?? "";

    if (
      filename.length > 255 ||
      !filename.toLowerCase().endsWith(".xlsx")
    ) {
      return respond({
        error: "An XLSX spreadsheet is required.",
      }, 400);
    }

    const namespace =
      process.env.PTA_ANALYTICS_NAMESPACE;

    if (
      (namespace !== "development" &&
        namespace !== "production") ||
      !process.env.UPSTASH_REDIS_REST_URL ||
      !process.env.UPSTASH_REDIS_REST_TOKEN
    ) {
      return respond({
        error: "Roster service unavailable.",
      }, 503);
    }

    const rateKey =
      `pta:roster:v1:${namespace}:preview-rate`;

    const attempts = await redis.eval<
      number[],
      number
    >(
      `
        local count = redis.call("INCR", KEYS[1])

        if count == 1 or
           redis.call("TTL", KEYS[1]) < 0 then
          redis.call("EXPIRE", KEYS[1], ARGV[1])
        end

        return count
      `,
      [rateKey],
      [60]
    );

    if (attempts > 5) {
      return respond({
        error: "Too many uploads. Try again in one minute.",
      }, 429);
    }

    const contentLength =
      request.headers.get("content-length");

    if (contentLength !== null) {
      const length = Number(contentLength);

      if (
        !Number.isSafeInteger(length) ||
        length <= 0 ||
        length > MAX_ROSTER_FILE_BYTES
      ) {
        return respond({
          error: "Spreadsheet exceeds the upload limit.",
        }, 413);
      }
    }

    if (!request.body) {
      return respond({
        error: "No spreadsheet provided.",
      }, 400);
    }

    const reader = request.body.getReader();
    const chunks: Buffer[] = [];

    let total = 0;

    try {
      while (true) {
        const { done, value } = await reader.read();

        if (done) break;

        total += value.byteLength;

        if (total > MAX_ROSTER_FILE_BYTES) {
          await reader.cancel();

          return respond({
            error: "Spreadsheet exceeds the upload limit.",
          }, 413);
        }

        chunks.push(Buffer.from(value));
      }
    } finally {
      reader.releaseLock();
    }

    const buffer = Buffer.concat(chunks, total);

    try {
      validateRosterUpload(filename, buffer);
    } catch {
      return respond({
        error: "Spreadsheet failed upload safety validation.",
      }, 400);
    }

    const parsed = await parseRosterWorkbook(buffer);

    if (
      parsed.errors.length > 0 ||
      !parsed.exportedAt ||
      parsed.creators.length === 0
    ) {
      return respond({
        success: false,
        error: "Spreadsheet validation failed.",
        errors: parsed.errors,
        warnings: parsed.warnings,
      }, 422);
    }

    const existing = await getAgencyRoster();

    const existingIds = new Set(
      existing?.creators.map(
        (creator) => creator.tiktokCreatorId
      ) ?? []
    );

    const incomingIds = new Set(
      parsed.creators.map(
        (creator) => creator.tiktokCreatorId
      )
    );

    const newCreators = parsed.creators.filter(
      (creator) =>
        !existingIds.has(creator.tiktokCreatorId)
    );

    const missingCreators =
      existing?.creators.filter(
        (creator) =>
          !incomingIds.has(creator.tiktokCreatorId)
      ) ?? [];

    const unassignedCreators =
      parsed.creators.filter(
        (creator) => !creator.managerIdentity
      );

    const managerIdentities = new Set(
      parsed.creators
        .map((creator) => creator.managerIdentity)
        .filter(Boolean)
    );

    const isNewerExport =
      !existing?.exportedAt ||
      parsed.exportedAt > existing.exportedAt;

    const fileHash = createHash("sha256")
      .update(buffer)
      .digest("hex");

    const canConfirm = isNewerExport;

    if (operation === "confirm") {
      const reviewed = await redis.get<{
        fileHash: string;
        expectedImportId: string | null;
      }>(`pta:roster:v1:${namespace}:preview:${previewToken}`);

      if (!reviewed || reviewed.fileHash !== fileHash ||
          reviewed.expectedImportId !== (existing?.importId ?? null)) {
        return respond({ error: "Preview expired or changed. Preview again." }, 409);
      }
      if (!canConfirm) {
        return respond({ error: "Import blocked: outdated export." }, 409);
      }

      if (missingCreators.length > 0 &&
          request.headers.get("x-roster-approve-removals") !== "true") {
        return respond({
          error: "Explicit approval of missing creator removals is required.",
        }, 409);
      }
      const snapshot = await saveAgencyRoster(parsed, reviewed.expectedImportId);
      return respond({ success: true, roster: snapshot });
    }

    const token = canConfirm ? randomUUID() : null;
    if (token) {
      await redis.set(`pta:roster:v1:${namespace}:preview:${token}`, {
        fileHash,
        expectedImportId: existing?.importId ?? null,
      }, { ex: 900 });
    }

    return respond({
      success: true,
      previewToken: token,
      canConfirm,
      fileHash,
      exportedAt: parsed.exportedAt,
      creatorCount: parsed.creators.length,
      existingCreatorCount:
        existing?.creatorCount ?? 0,
      newCreatorCount: newCreators.length,
      missingCreatorCount: missingCreators.length,
      unassignedCreatorCount:
        unassignedCreators.length,
      managerCount: managerIdentities.size,
      isNewerExport,
      creators: parsed.creators,
      missingCreators,
      warnings: parsed.warnings,
    });
  } catch (error) {
    if (error instanceof RosterConflictError) {
      return respond({ error: error.message }, 409);
    }
    console.error("[ROSTER] Spreadsheet operation failed.");

    return respond({
      error: "Unable to process the spreadsheet.",
    }, 500);
  }
}
