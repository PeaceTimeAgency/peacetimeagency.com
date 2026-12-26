
"use server";

import {
  previewBulkIdentities,
  approveBulkIdentityBatch,
} from "@/lib/staff/bulk-identity";

import { revalidatePath } from "next/cache";

export async function previewBulkIdentityAction() {
  try {
    const preview = await previewBulkIdentities();

    return {
      success: true as const,
      ...preview,
    };
  } catch {
    return {
      success: false as const,
      error:
        "Unable to preview identities. Verify owner access and roster availability.",
    };
  }
}

export async function confirmBulkIdentityBatchAction(
  rosterImportId: string,
  ids: string[]
) {
  try {
    const results = await approveBulkIdentityBatch(
      rosterImportId,
      ids
    );

    revalidatePath("/staff/analytics");
    revalidatePath("/staff/dashboard");
    revalidatePath("/admin");

    return {
      success: true as const,
      results,
      approved: results.filter(
        (item) => item.status === "approved"
      ).length,
      skipped: results.filter(
        (item) => item.status === "skipped"
      ).length,
    };
  } catch {
    return {
      success: false as const,
      error:
        "Unable to complete batch. Refresh the identity preview before continuing.",
    };
  }
}
