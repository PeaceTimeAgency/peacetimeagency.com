"use server";

import { redis } from "@/lib/redis";
import {
  createCreatorPasswordReset,
  setCreatorAccessStatus,
} from "@/lib/creator-auth";
import { approveCreatorIdentity, previewCreatorIdentityMatches, getApprovedIdentityByInternalId } from "@/lib/creator-identity";
import { getAgencyRoster } from "@/lib/roster/db";
import { checkSession } from "./actions";
import {
  createCreatorInvitation,
  revokeCreatorInvitation,
} from "@/lib/creator-invitations";

async function requireAdmin() {
  const authorized = await checkSession();

  if (!authorized) {
    throw new Error("Unauthorized");
  }
}

function getInvitationOrigin(): string {
  const namespace = process.env.PTA_ANALYTICS_NAMESPACE;

  if (namespace === "development") {
    return "https://adventurous-possibility-staging.up.railway.app";
  }

  if (namespace === "production") {
    return "https://www.peacetimeagency.com";
  }

  throw new Error("Invalid invitation environment.");
}

function validateCreatorId(creatorId: string) {
  if (
    typeof creatorId !== "string" ||
    !creatorId.trim() ||
    creatorId.length > 200
  ) {
    throw new Error("Invalid creator ID.");
  }
}

export async function generateCreatorInvitationAction(
  creatorId: string
) {
  await requireAdmin();
  validateCreatorId(creatorId);

  const origin = getInvitationOrigin();

  try {
    const invitation = await createCreatorInvitation(
      creatorId
    );

    const url = new URL("/creator/activate", origin);

    url.searchParams.set(
      "creatorId",
      invitation.creatorId
    );

    url.searchParams.set(
      "token",
      invitation.token
    );

    return {
      success: true as const,
      invitationUrl: url.toString(),
      expiresAt: invitation.expiresAt,
    };
  } catch {
    return {
      success: false as const,
      error:
        "Unable to generate invitation. Verify that the creator exists and has not already activated an account.",
    };
  }
}

export async function revokeCreatorInvitationAction(
  creatorId: string
) {
  await requireAdmin();
  validateCreatorId(creatorId);

  try {
    await revokeCreatorInvitation(creatorId);

    return {
      success: true as const,
    };
  } catch {
    return {
      success: false as const,
      error: "Unable to revoke invitation.",
    };
  }
}

// Read-only account status for owner review. Username matches are not authorization.
export async function getRosterAccountStatusAction() {
  await requireAdmin();
  try {
    const namespace = process.env.PTA_ANALYTICS_NAMESPACE;
    if (namespace !== "development" && namespace !== "production") {
      throw new Error("Invalid environment.");
    }
    const result = await previewCreatorIdentityMatches();
    const prefix = `pta:creator-auth:v1:${namespace}`;
    const statuses = await Promise.all(result.matches.map(async (match) => {
      const base = { tiktokCreatorId: match.tiktokCreatorId, candidateInternalId: match.status === "candidate" ? match.candidateInternalIds[0] : null };
      const linked = await redis.get<{internalId: string; tiktokCreatorId: string}>(`pta:creator-identity:v1:${namespace}:tiktok:${match.tiktokCreatorId}`);
      if (linked) {
        const verified = await getApprovedIdentityByInternalId(linked.internalId);
        if (!verified || verified.tiktokCreatorId !== match.tiktokCreatorId) throw new Error("Identity conflict.");
        const encoded = encodeURIComponent(verified.internalId);
        const [account, invitation] = await Promise.all([
          redis.get<{
  creatorId: string;
  accessStatus?: "active" | "suspended" | "removed";
}>(`${prefix}:account:${encoded}`),
          redis.get<{creatorId: string; expiresAt: number}>(`${prefix}:invitation:${encoded}`),
        ]);
        
        let status = "Identity approved";

        if (account?.creatorId === verified.internalId) {
          if (account.accessStatus === "suspended") {
            status = "Suspended";
          } else if (account.accessStatus === "removed") {
            status = "Access removed";
          } else if (
            account.accessStatus === undefined ||
            account.accessStatus === "active"
          ) {
            status = "Activated";
          } else {
            status = "Review required";
          }
        } else if (
          invitation?.creatorId === verified.internalId &&
          invitation.expiresAt > Date.now()
        ) {
          status = "Invitation pending";
        }

        return {
          ...base,
          candidateInternalId: null,
          status,
        };
account?.creatorId === verified.internalId ? "Activated" : invitation?.creatorId === verified.internalId && invitation.expiresAt > Date.now() ? "Invitation pending" : "Identity approved" };
      }
      if (match.status !== "candidate" || match.candidateInternalIds.length !== 1) {
        return { ...base, status: match.status === "ambiguous" ? "Review required" : "Not linked" };
      }
      const id = match.candidateInternalIds[0];
      const encoded = encodeURIComponent(id);
      const [account, invitation] = await Promise.all([
        redis.get<{ creatorId: string }>(`${prefix}:account:${encoded}`),
        redis.get<{ creatorId: string; expiresAt: number }>(`${prefix}:invitation:${encoded}`),
      ]);
      const status = account?.creatorId === id ? "Activated match" :
        invitation?.creatorId === id && invitation.expiresAt > Date.now() ? "Pending match" : "Review required";
      return { ...base, status };
    }));
    return { success: true as const, rosterImportId: result.rosterImportId, statuses };
  } catch {
    return { success: false as const, error: "Unable to verify account status." };
  }
}

export async function approveRosterIdentityAction(input: {tiktokCreatorId: string; rosterImportId: string; internalId: string | null}) {
  await requireAdmin();
  try {
    await approveCreatorIdentity(input);
    return { success: true as const };
  } catch {
    return { success: false as const, error: "Approval failed. Refresh the roster and check for identity conflicts." };
  }
}

// Resolve the approved identity on the server, never from a client-supplied internal ID.
async function resolveRosterInvitationTarget(tiktokCreatorId: string, rosterImportId: string) {
  await requireAdmin();
  if (typeof tiktokCreatorId !== "string" || !/^[0-9]{1,30}$/.test(tiktokCreatorId) || typeof rosterImportId !== "string") throw new Error("Invalid request.");
  const namespace = process.env.PTA_ANALYTICS_NAMESPACE;
  if (namespace !== "development" && namespace !== "production") throw new Error("Invalid environment.");
  const roster = await getAgencyRoster();
  if (!roster || roster.importId !== rosterImportId || roster.creators.filter(c => c.tiktokCreatorId === tiktokCreatorId).length !== 1) throw new Error("Roster changed.");
  const link = await redis.get<{internalId: string}>(`pta:creator-identity:v1:${namespace}:tiktok:${tiktokCreatorId}`);
  if (!link || typeof link.internalId !== "string") throw new Error("Identity not approved.");
  const verified = await getApprovedIdentityByInternalId(link.internalId);
  if (!verified || verified.tiktokCreatorId !== tiktokCreatorId) throw new Error("Identity conflict.");
  return verified.internalId;
}

export async function generateRosterInvitationAction(tiktokCreatorId: string, rosterImportId: string) {
  try {
    const id = await resolveRosterInvitationTarget(tiktokCreatorId, rosterImportId);
    return await generateCreatorInvitationAction(id);
  } catch {
    return {success: false as const, error: "Unable to issue invitation. Refresh and verify the approved identity."};
  }
}

export async function revokeRosterInvitationAction(tiktokCreatorId: string, rosterImportId: string) {
  try {
    const id = await resolveRosterInvitationTarget(tiktokCreatorId, rosterImportId);
    return await revokeCreatorInvitationAction(id);
  } catch {
    return {success: false as const, error: "Unable to revoke invitation. Refresh and verify the approved identity."};
  }
}

async function enforceRecoveryRateLimit(
  creatorId: string
) {
  const namespace = process.env.PTA_ANALYTICS_NAMESPACE;

  if (
    (namespace !== "development" &&
      namespace !== "production") ||
    !process.env.UPSTASH_REDIS_REST_URL ||
    !process.env.UPSTASH_REDIS_REST_TOKEN
  ) {
    throw new Error("Recovery database unavailable.");
  }

  const prefix = `pta:creator-auth:v1:${namespace}`;
  const encoded = encodeURIComponent(creatorId);

  const allowed = await redis.eval<
    (string | number)[],
    number
  >(
    `
    local creatorCount = tonumber(
      redis.call("GET", KEYS[1]) or "0"
    )

    local agencyCount = tonumber(
      redis.call("GET", KEYS[2]) or "0"
    )

    if creatorCount >= 5 or agencyCount >= 30 then
      return 0
    end

    local creatorNext = redis.call("INCR", KEYS[1])
    local agencyNext = redis.call("INCR", KEYS[2])

    if creatorNext == 1 then
      redis.call("EXPIRE", KEYS[1], ARGV[1])
    end

    if agencyNext == 1 then
      redis.call("EXPIRE", KEYS[2], ARGV[1])
    end

    return 1
    `,
    [
      `${prefix}:recovery-limit:${encoded}`,
      `${prefix}:recovery-limit:agency`,
    ],
    [900]
  );

  return allowed === 1;
}

export async function generateRosterPasswordResetAction(
  tiktokCreatorId: string,
  rosterImportId: string
) {
  try {
    const creatorId = await resolveRosterInvitationTarget(
      tiktokCreatorId,
      rosterImportId
    );

    const origin = getInvitationOrigin();

    if (!(await enforceRecoveryRateLimit(creatorId))) {
      return {
        success: false as const,
        error:
          "Recovery request limit reached. Please try again in 15 minutes.",
      };
    }

    const recovery = await createCreatorPasswordReset(
      creatorId
    );

    const url = new URL(
      "/creator/reset-password",
      origin
    );

    url.searchParams.set("creatorId", creatorId);
    url.searchParams.set("token", recovery.token);

    return {
      success: true as const,
      recoveryUrl: url.toString(),
      expiresAt: recovery.expiresAt,
    };
  } catch {
    return {
      success: false as const,
      error:
        "Unable to generate recovery link. Verify the creator has an activated account and refresh the roster.",
    };
  }
}

export async function revokeRosterPasswordResetAction(
  tiktokCreatorId: string,
  rosterImportId: string
) {
  try {
    const creatorId = await resolveRosterInvitationTarget(
      tiktokCreatorId,
      rosterImportId
    );

    const namespace = process.env.PTA_ANALYTICS_NAMESPACE;

    if (
      (namespace !== "development" &&
        namespace !== "production") ||
      !process.env.UPSTASH_REDIS_REST_URL ||
      !process.env.UPSTASH_REDIS_REST_TOKEN
    ) {
      throw new Error("Recovery database unavailable.");
    }

    const encoded = encodeURIComponent(creatorId);

    await redis.del(
      `pta:creator-auth:v1:${namespace}:password-reset:${encoded}`
    );

    return {
      success: true as const,
    };
  } catch {
    return {
      success: false as const,
      error: "Unable to revoke recovery link.",
    };
  }
}

export async function setRosterCreatorAccessAction(
  tiktokCreatorId: string,
  rosterImportId: string,
  status: "active" | "suspended" | "removed"
) {
  try {
    const creatorId = await resolveRosterInvitationTarget(
      tiktokCreatorId,
      rosterImportId
    );

    if (
      status !== "active" &&
      status !== "suspended" &&
      status !== "removed"
    ) {
      throw new Error("Invalid access status.");
    }

    await setCreatorAccessStatus(creatorId, status);

    return {
      success: true as const,
      status,
    };
  } catch {
    return {
      success: false as const,
      error:
        "Unable to change creator access. Refresh the roster and verify the account.",
    };
  }
}
