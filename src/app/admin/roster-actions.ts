"use server";

import { checkSession } from "./actions";
import { getAgencyRoster } from "@/lib/roster/db";

export async function getAgencyRosterAction() {
  if (!(await checkSession())) {
    throw new Error("Unauthorized");
  }

  try {
    const roster = await getAgencyRoster();

    if (!roster) {
      return {
        success: true as const,
        roster: null,
      };
    }

    return {
      success: true as const,
      roster,
    };
  } catch {
    console.error("[ROSTER] Unable to retrieve roster.");

    return {
      success: false as const,
      error: "Unable to retrieve the agency roster.",
    };
  }
}
