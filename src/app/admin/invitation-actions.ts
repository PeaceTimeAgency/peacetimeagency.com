"use server";

import { redis } from "@/lib/redis";
import { approveCreatorIdentity, previewCreatorIdentityMatches } from "@/lib/creator-identity";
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
      if (linked) return { ...base, status: "Identity approved" };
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
