import "server-only";
import { getStaffSession } from "@/lib/staff/auth";
import { getStaffDatabase } from "@/lib/staff/db";
import { approveCreatorIdentity, previewCreatorIdentityMatches, getApprovedIdentityByTikTokId } from "@/lib/creator-identity";

async function requireOwner() {
  const staff = await getStaffSession();
  if (!staff || staff.role !== "owner" || staff.accessStatus !== "active") {
    throw new Error("Unauthorized.");
  }
  return staff;
}

export async function previewBulkIdentities() {
  await requireOwner();
  const preview = await previewCreatorIdentityMatches();
  const { redis } = getStaffDatabase();
  const namespace = process.env.PTA_ANALYTICS_NAMESPACE;
  const prefix = `pta:creator-identity:v1:${namespace}`;
  const rows = [];
  for (let offset = 0; offset < preview.matches.length; offset += 25) {
    const batch = preview.matches.slice(offset, offset + 25);
    rows.push(...await Promise.all(batch.map(async (match) => {
      let status: "approved" | "eligible" | "review" | "conflict" = "review";
      try {
        const linked = await getApprovedIdentityByTikTokId(match.tiktokCreatorId);
        if (linked) status = "approved";
        else if (match.status === "unmatched") {
          const id = `tiktok:${match.tiktokCreatorId}`;
          const encoded = encodeURIComponent(id);
          const exists = await redis.exists(
            `${prefix}:internal:${encoded}`,
            `pta:creator-auth:v1:${namespace}:account:${encoded}`,
            `pta:creator-auth:v1:${namespace}:invitation:${encoded}`,
            `pta:creator:${id}`,
            `pta:analytics:v1:${namespace}:creator:${encoded}:sessions`
          );
          status = exists ? "conflict" : "eligible";
        } else if (match.status === "ambiguous") status = "conflict";
      } catch { status = "conflict"; }
      return { tiktokCreatorId: match.tiktokCreatorId, username: match.username, status };
    })));
  }
  return { rosterImportId: preview.rosterImportId, rows };
}

export async function approveBulkIdentityBatch(rosterImportId: string, ids: string[]) {
  await requireOwner();
  if (typeof rosterImportId !== "string" || !/^[a-f0-9-]{36}$/i.test(rosterImportId) ||
      !Array.isArray(ids) || ids.length < 1 || ids.length > 10 ||
      ids.some(id => typeof id !== "string" || !/^[0-9]{1,30}$/.test(id)) ||
      new Set(ids).size !== ids.length) throw new Error("Invalid approval batch.");
  const results: { tiktokCreatorId: string; status: "approved" | "skipped" }[] = [];
  for (const id of ids) {
    await requireOwner();
    try {
      await approveCreatorIdentity({ tiktokCreatorId: id, rosterImportId, internalId: null });
      results.push({ tiktokCreatorId: id, status: "approved" });
    } catch {
      results.push({ tiktokCreatorId: id, status: "skipped" });
    }
  }
  return results;
}
