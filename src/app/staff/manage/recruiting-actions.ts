"use server";

import { revalidatePath } from "next/cache";
import { setRecruitingIdentity } from "@/lib/recruiting/identity";

export async function saveRecruitingIdentityAction(
  staffId: string,
  email: string
) {
  try {
    await setRecruitingIdentity(staffId, email);
  } catch {
    return {
      success: false as const,
      error: "Unable to save email. Verify it is valid and not assigned to another staff member.",
    };
  }

  revalidatePath("/staff/manage");

  return { success: true as const };
}
