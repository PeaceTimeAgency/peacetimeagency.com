"use server";

import {
  getStaffCreatorAccountStatus,
  issueStaffCreatorInvitation,
} from "@/lib/staff/creator-invitations";

export async function getCreatorAccountStatusAction(
  tiktokCreatorId: string
) {
  try {
    const status =
      await getStaffCreatorAccountStatus(tiktokCreatorId);

    return {
      success: true as const,
      status,
    };
  } catch {
    return {
      success: false as const,
      error: "Unable to verify creator account status.",
    };
  }
}

export async function generateStaffCreatorInvitationAction(
  tiktokCreatorId: string
) {
  try {
    const invitation =
      await issueStaffCreatorInvitation(tiktokCreatorId);

    return {
      success: true as const,
      invitationUrl: invitation.invitationUrl,
      expiresAt: invitation.expiresAt,
    };
  } catch {
    return {
      success: false as const,
      error:
        "Unable to generate invitation. Verify creator access, identity approval and account status, or try again in 15 minutes.",
    };
  }
}