"use server";

import { revalidatePath } from "next/cache";
import { getStaffSession } from "@/lib/staff/auth";
import { getAssignmentDatabase } from "@/lib/assignments/db";
import { canManageAssignments } from "@/lib/assignments/permissions";
import {
  transferCreators,
  type TransferInput,
} from "@/lib/assignments/transfer";

export async function transferCreatorsAction(input: TransferInput) {
  try {
    const staff = await getStaffSession();

    if (!staff || !canManageAssignments(staff)) {
      return {
        ok: false as const,
        message: "Assignment authorization required.",
      };
    }

    const { redis, revisionKey } = getAssignmentDatabase();

    const rateResult = await redis.eval<string[], number>(
      `
        local staffCount = redis.call('INCR', KEYS[1])

        if staffCount == 1 then
          redis.call('EXPIRE', KEYS[1], 60)
        end

        if staffCount > 10 then
          return 0
        end

        local agencyCount = redis.call('INCR', KEYS[2])

        if agencyCount == 1 then
          redis.call('EXPIRE', KEYS[2], 60)
        end

        if agencyCount > 30 then
          return 0
        end

        return 1
      `,
      [
        revisionKey + ":rate:staff:" + staff.id,
        revisionKey + ":rate:agency",
      ],
      []
    );

    if (rateResult !== 1) {
      return {
        ok: false as const,
        message: "Too many transfer requests. Please wait one minute.",
      };
    }

    const result = await transferCreators(input);

    revalidatePath("/staff/roster");
    revalidatePath("/staff/dashboard");
    revalidatePath("/staff/analytics");
    revalidatePath("/staff/analytics/[creatorId]", "page");
    revalidatePath("/staff/coaching");
    revalidatePath("/creator/coaching");

    return {
      ok: true as const,
      changed: result.changed,
      unchanged: result.unchanged,
      revision: result.revision,
    };
  } catch (error) {
    const allowedMessages = [
      "Assignment authorization required.",
      "Assignment authorization changed.",
      "Invalid creator transfer request.",
      "Roster or assignments changed. Refresh and try again.",
      "Selected manager is no longer eligible.",
    ];

    const message =
      error instanceof Error &&
      allowedMessages.includes(error.message)
        ? error.message
        : "Transfer could not be confirmed. Refresh the roster before retrying.";

    return {
      ok: false as const,
      message,
    };
  }
}
