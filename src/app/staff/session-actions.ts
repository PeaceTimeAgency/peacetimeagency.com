
"use server";

import { getStaffSession } from "@/lib/staff/auth";

export async function getStaffNavigationSessionAction(): Promise<{
  signedIn: boolean;
  isOwner: boolean;
}> {
  try {
    const staff = await getStaffSession();

    if (!staff || staff.accessStatus !== "active") {
      return {
        signedIn: false,
        isOwner: false,
      };
    }

    return {
      signedIn: true,
      isOwner: staff.role === "owner",
    };
  } catch {
    return {
      signedIn: false,
      isOwner: false,
    };
  }
}
