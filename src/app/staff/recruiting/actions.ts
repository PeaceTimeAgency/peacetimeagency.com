"use server";

import { revalidatePath } from "next/cache";
import { getStaffSession } from "@/lib/staff/auth";
import { getStaffDatabase } from "@/lib/staff/db";
import { previewRecruitingImport } from "@/lib/recruiting/preview";
import {
  saveRecruitingImport,
  createRecruitingPreviewToken,
} from "@/lib/recruiting/save";

async function authorizeImport(
  operation: "preview" | "confirm"
) {
  const owner = await getStaffSession();

  if (
    !owner ||
    owner.role !== "owner" ||
    owner.accessStatus !== "active"
  ) {
    throw new Error("Owner authorization required.");
  }

  const { redis, prefix } = getStaffDatabase();

  const allowed = await redis.eval<number[], number>(
    `
    local count = redis.call("INCR", KEYS[1])

    if count == 1 then
      redis.call("EXPIRE", KEYS[1], 60)
    end

    if count > tonumber(ARGV[1]) then
      return 0
    end

    return 1
    `,
    [
      `${prefix}:recruiting:limit:${operation}:${owner.id}`,
    ],
    [operation === "preview" ? 10 : 5]
  );

  if (allowed !== 1) {
    throw new Error("Too many import attempts.");
  }
}

export async function previewRecruitingImportAction(
  raw: string,
  periodStart: string,
  periodEnd: string
) {
  try {
    await authorizeImport("preview");

    const preview = await previewRecruitingImport(
      raw,
      periodStart,
      periodEnd
    );

    return {
      success: true as const,
      preview,
      fingerprint: await createRecruitingPreviewToken(preview),
    };
  } catch {
    return {
      success: false as const,
      error: "Unable to preview report. Verify the dates, report format and permissions.",
    };
  }
}

export async function confirmRecruitingImportAction(
  raw: string,
  periodStart: string,
  periodEnd: string,
  fingerprint: string
) {
  try {
    await authorizeImport("confirm");

    const result = await saveRecruitingImport(
      raw,
      periodStart,
      periodEnd,
      fingerprint
    );

    revalidatePath("/staff/recruiting");
    revalidatePath("/staff/dashboard");

    return {
      success: true as const,
      ...result,
    };
  } catch {
    return {
      success: false as const,
      error: "Import rejected. Generate a fresh preview and verify all staff identities.",
    };
  }
}
