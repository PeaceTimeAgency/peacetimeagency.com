"use server";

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
