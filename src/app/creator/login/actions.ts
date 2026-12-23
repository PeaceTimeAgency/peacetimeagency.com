
"use server";

import { loginCreator } from "@/lib/creator-auth";
import { resolveCreatorLoginHandle } from "@/lib/creator-identity";

function normalizeUsername(value: string): string {
  return value.trim().replace(/^@/, "").toLowerCase();
}

export async function loginCreatorAction(
  formData: FormData
): Promise<{ success: boolean; error?: string }> {
  const username = formData.get("creatorId");
  const password = formData.get("password");

  const invalidCredentials = {
    success: false,
    error: "Invalid login credentials.",
  };

  if (
    typeof username !== "string" ||
    typeof password !== "string" ||
    username.trim().length === 0 ||
    username.length > 200 ||
    password.length < 12 ||
    password.length > 128
  ) {
    return invalidCredentials;
  }

  try {
    const normalized = normalizeUsername(username);

    if (!normalized) {
      return invalidCredentials;
    }

    const creatorId = await resolveCreatorLoginHandle(
      normalized
    );

    if (!creatorId) {
      return invalidCredentials;
    }

    const result = await loginCreator(
      creatorId,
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
