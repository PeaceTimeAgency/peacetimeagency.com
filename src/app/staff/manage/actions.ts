
"use server";

import {
  updateStaffRole,
  type EditableStaffRole,
} from "@/lib/staff/role-management";

import { getStaffSession } from "@/lib/staff/auth";
import { getStaffDatabase } from "@/lib/staff/db";
import { setStaffAccessStatus, validStaffId } from "@/lib/staff/accounts";
import { revalidatePath } from "next/cache";
import { createStaffRecovery, revokeStaffRecovery } from "@/lib/staff/recovery";


import {
  createStaffInvitation,
  revokeStaffInvitation,
  getPendingStaffInvitations,
} from "@/lib/staff/invitations";


import { getAgencyRoster } from "@/lib/roster/db";

async function requireOwner() {
  const staff = await getStaffSession();

  if (
    !staff ||
    staff.role !== "owner" ||
    staff.accessStatus !== "active"
  ) {
    throw new Error("Owner authorization required.");
  }

  return staff;
}

async function getManagementGroups() {
  const roster = await getAgencyRoster();

  if (!roster) {
    return [];
  }

  return [
    ...new Set(
      roster.creators
        .map((creator) => creator.group)
        .filter(
          (group): group is string =>
            typeof group === "string" &&
            group.trim().length > 0 &&
            group !== "Not in a group"
        )
    ),
  ].sort((a, b) => a.localeCompare(b));
}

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

export async function getStaffManagementGroupsAction() {
  try {
    await requireOwner();

    const groups = await getManagementGroups();

    return {
      success: true as const,
      groups,
    };
  } catch {
    return {
      success: false as const,
      error: "Unable to retrieve management groups.",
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
    const owner = await requireOwner();

    if (
      typeof username !== "string" ||
      username.length > 32 ||
      typeof displayName !== "string" ||
      displayName.length > 100 ||
      !displayName.trim()
    ) {
      return {
        success: false as const,
        error: "Invalid staff account information.",
      };
    }

    if (
      role !== "general_manager" &&
      role !== "manager" &&
      role !== "education_manager" &&
      role !== "recruiter"
    ) {
      return {
        success: false as const,
        error: "Invalid staff role.",
      };
    }

    if (
      !Array.isArray(managementGroups) ||
      managementGroups.length > 100 ||
      managementGroups.some(
        (group) =>
          typeof group !== "string" ||
          group.length > 200
      )
    ) {
      return {
        success: false as const,
        error: "Invalid management groups.",
      };
    }

    let groups: string[] = [];

    if (role === "manager") {
      const availableGroups =
        await getManagementGroups();

      groups = [...new Set(managementGroups)];

      if (
        groups.length === 0 ||
        groups.some(
          (group) =>
            !availableGroups.includes(group)
        )
      ) {
        return {
          success: false as const,
          error:
            "Select a valid management group.",
        };
      }
    }

    const origin = getStaffOrigin();

    const { redis, prefix } =
      getStaffDatabase();

    const allowed = await redis.eval<
      number[],
      number
    >(
      `
      local attempts = redis.call(
        "INCR", KEYS[1]
      )

      if attempts == 1 then
        redis.call(
          "EXPIRE", KEYS[1], ARGV[1]
        )
      end

      if attempts > tonumber(ARGV[2]) then
        return 0
      end

      return 1
      `,
      [
        `${prefix}:invite-attempts:${owner.id}`,
      ],
      [900, 10]
    );

    if (allowed !== 1) {
      return {
        success: false as const,
        error:
          "Too many invitation attempts. Try again later.",
      };
    }

    const invitation =
      await createStaffInvitation({
        username,
        displayName,
        role,
        managementGroups: groups,
        issuedBy: owner.id,
      });

    const url = new URL(
      "/staff/activate",
      origin
    );

    url.searchParams.set(
      "username",
      invitation.username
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
        "Unable to create invitation. Verify the username is valid and not already registered or pending.",
    };
  }
}

export async function revokeStaffInvitationAction(
  username: string
) {
  try {
    const owner = await requireOwner();

    if (
      typeof username !== "string" ||
      !username.trim() ||
      username.length > 32
    ) {
      return {
        success: false as const,
        error: "Invalid staff username.",
      };
    }

    const revoked = await revokeStaffInvitation(
      username,
      owner.id
    );

    return {
      success: true as const,
      revoked,
    };
  } catch {
    return {
      success: false as const,
      error: "Unable to revoke staff invitation.",
    };
  }
}

export async function getPendingStaffInvitationsAction() {
  try {
    const owner = await requireOwner();

    const invitations =
      await getPendingStaffInvitations(owner.id);

    return {
      success: true as const,
      invitations,
    };
  } catch {
    return {
      success: false as const,
      error: "Unable to retrieve pending staff invitations.",
    };
  }
}


export async function setStaffAccessStatusAction(
  staffId: string,
  expectedStatus: "active" | "suspended" | "removed",
  nextStatus: "active" | "suspended" | "removed"
) {
  try {
    const owner = await requireOwner();
    const statuses = ["active", "suspended", "removed"];

    if (
      !validStaffId(staffId) ||
      staffId === owner.id ||
      !statuses.includes(expectedStatus) ||
      !statuses.includes(nextStatus) ||
      expectedStatus === nextStatus ||
      (expectedStatus === "removed" && nextStatus === "suspended")
    ) {
      return {
        success: false as const,
        error: "Invalid staff access change.",
      };
    }

    await setStaffAccessStatus(
      owner.id, staffId, expectedStatus, nextStatus
    );
  } catch {
    return {
      success: false as const,
      error: "Unable to change staff access. Refresh and try again.",
    };
  }

  revalidatePath("/staff/manage");
  return { success: true as const };
}


export async function createStaffRecoveryAction(staffId: string) {
  try {
    const owner = await requireOwner();
    if (!validStaffId(staffId) || staffId === owner.id) {
      return { success: false as const, error: "Invalid staff recovery target." };
    }

    const url = new URL("/staff/reset-password", getStaffOrigin());
    const recovery = await createStaffRecovery(staffId);
    url.searchParams.set("staffId", recovery.staffId);
    url.searchParams.set("token", recovery.token);

    return {
      success: true as const,
      recoveryUrl: url.toString(),
      expiresAt: recovery.expiresAt,
    };
  } catch {
    return {
      success: false as const,
      error: "Unable to issue recovery link. Verify the account is active and try again later.",
    };
  }
}

export async function revokeStaffRecoveryAction(staffId: string) {
  try {
    const owner = await requireOwner();
    if (!validStaffId(staffId) || staffId === owner.id) {
      return { success: false as const, error: "Invalid staff recovery target." };
    }
    const revoked = await revokeStaffRecovery(staffId);
    return { success: true as const, revoked };
  } catch {
    return {
      success: false as const,
      error: "Unable to revoke staff recovery link.",
    };
  }
}


export async function updateStaffRoleAction(
  staffId: string,
  expectedUpdatedAt: string,
  role: EditableStaffRole,
  managementGroups: string[]
) {
  try {
    await updateStaffRole(
      staffId,
      expectedUpdatedAt,
      role,
      managementGroups
    );
  } catch {
    return {
      success: false as const,
      error: "Unable to update staff role. Refresh and verify the selected permissions.",
    };
  }

  revalidatePath("/staff/manage");

  return { success: true as const };
}
