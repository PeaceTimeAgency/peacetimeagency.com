
"use server";

import { getCreatorSession } from "@/lib/creator-auth";

export async function getCreatorNavigationSessionAction(): Promise<boolean> {
  try {
    const session = await getCreatorSession();

    return Boolean(session);
  } catch {
    return false;
  }
}
