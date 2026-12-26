
"use server";

import { checkSession } from "./actions";
import { getStaffSession } from "@/lib/staff/auth";
import { getStaffDatabase } from "@/lib/staff/db";
import { createStaffInvitation } from "@/lib/staff/invitations";
import { getAgencyRoster } from "@/lib/roster/db";

function getStaffOrigin(): string {
  const namespace =
    process.env.PTA_ANALYTICS_NAMESPACE;

  if (namespace === "development") {
    return "https://adventurous-possibility-staging.up.railway.app";
  }

  if (namespace === "production") {
    return "https://www.peacetimeagency.com";
  }

  throw new Error("Invalid staff environment.");
}

function buildInvitationUrl(
  origin: string,
  username: string,
  token: string
) {
  const url = new URL("/staff/activate", origin);

  url.searchParams.set("username", username);
  url.searchParams.set("token", token);

  return url.toString();
}

export async function getStaffBootstrapStatusAction() {
  try {
    if (!(await checkSession())) {
      throw new Error("Unauthorized.");
    }

    const { redis, prefix } = getStaffDatabase();

    const ownerExists = Boolean(
      await redis.exists(`${prefix}:owner`)
    );

    const invitationPending = Boolean(
      await redis.exists(
        `${prefix}:owner-bootstrap`
      )
    );

    return {
      success: true as const,
      ownerExists,
      invitationPending,
    };
  } catch {
    return {
      success: false as const,
      error: "Unable to retrieve staff status.",
    };
  }
}

export async function bootstrapStaffOwnerAction(
  username: string,
  displayName: string
) {
  try {
    if (!(await checkSession())) {
      throw new Error("Unauthorized.");
    }

    const origin = getStaffOrigin();

    const invitation = await createStaffInvitation({
      username,
      displayName,
      role: "owner",
      managementGroups: [],
      issuedBy: "admin-bootstrap",
    });

    return {
      success: true as const,
      invitationUrl: buildInvitationUrl(
        origin,
        invitation.username,
        invitation.token
      ),
      expiresAt: invitation.expiresAt,
    };
  } catch {
    return {
      success: false as const,
      error:
        "Unable to create owner invitation. An owner or pending invitation may already exist.",
    };
  }
}

export async function inviteStaffAction(
  username: string,
  displayName: string,
  role: "general_manager" | "manager" | "education_manager" | "recruiter",
  managementGroups: string[]
) {
  try {
    const owner = await getStaffSession();

    if (
      !owner ||
      owner.role !== "owner" ||
      owner.accessStatus !== "active"
    ) {
      throw new Error("Unauthorized.");
    }

    if (
      role !== "general_manager" &&
      role !== "manager" &&
      role !== "education_manager" &&
      role !== "recruiter"
    ) {
      throw new Error("Invalid staff role.");
    }

    if (
      !Array.isArray(managementGroups) ||
      managementGroups.length > 100 ||
      managementGroups.some(
        (group) =>
          typeof group !== "string" ||
          !group.trim() ||
          group.length > 200
      )
    ) {
      throw new Error("Invalid management groups.");
    }

    let assignedGroups: string[] = [];

    if (role === "manager") {
      const roster = await getAgencyRoster();

      if (!roster) {
        throw new Error("Agency roster unavailable.");
      }

      const availableGroups = new Set(
        roster.creators
          .map((creator) => creator.group)
          .filter(
            (group): group is string =>
              typeof group === "string" &&
              group.trim().length > 0
          )
      );

      assignedGroups = [
        ...new Set(managementGroups),
      ];

      if (
        assignedGroups.length === 0 ||
        assignedGroups.some(
          (group) => !availableGroups.has(group)
        )
      ) {
        throw new Error(
          "Invalid roster management group."
        );
      }
    }

    const origin = getStaffOrigin();

    const invitation = await createStaffInvitation({
      username,
      displayName,
      role,
      managementGroups: assignedGroups,
      issuedBy: owner.id,
    });

    return {
      success: true as const,
      invitationUrl: buildInvitationUrl(
        origin,
        invitation.username,
        invitation.token
      ),
      expiresAt: invitation.expiresAt,
    };
  } catch {
    return {
      success: false as const,
      error:
        "Unable to create staff invitation. Verify permissions, username and management groups.",
    };
  }
}
