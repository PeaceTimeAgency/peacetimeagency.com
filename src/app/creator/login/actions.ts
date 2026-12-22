"use server";

import { loginCreator } from "@/lib/creator-auth";

export async function loginCreatorAction(
  formData: FormData
) {
  const creatorId = formData.get("creatorId");
  const password = formData.get("password");

  if (
    typeof creatorId !== "string" ||
    typeof password !== "string"
  ) {
    return {
      success: false,
      error: "Invalid login credentials.",
    };
  }

  try {
    const result = await loginCreator(
      creatorId.trim(),
      password
    );

    if (!result.success) {
      return {
        success: false,
        error:
          result.error || "Invalid login credentials.",
      };
    }

    return { success: true };
  } catch {
    return {
      success: false,
      error: "Unable to sign in. Please try again.",
    };
  }
}
