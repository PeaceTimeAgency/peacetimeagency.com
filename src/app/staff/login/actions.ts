
"use server";

import { loginStaff } from "@/lib/staff/auth";

export async function staffLoginAction(
  username: string,
  password: string
) {
  try {
    const result = await loginStaff(
      username,
      password
    );

    if (!result.success) {
      return {
        success: false as const,
        error:
          result.error ||
          "Invalid username or password.",
      };
    }

    return {
      success: true as const,
    };
  } catch {
    return {
      success: false as const,
      error:
        "Staff authentication is temporarily unavailable.",
    };
  }
}
