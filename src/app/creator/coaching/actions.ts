
"use server";

import { revalidatePath } from "next/cache";

import {
  getCreatorSession,
} from "@/lib/creator-auth";

import {
  getCreatorCoachingManagers,
} from "@/lib/coaching/directory";

import {
  getCreatorBookingSlots,
  bookCreatorCoachingAppointment,
} from "@/lib/coaching/booking";

import {
  enforceCoachingRateLimit,
  CoachingRateLimitError,
} from "@/lib/coaching/rate-limit";

import {
  COACHING_DURATIONS,
} from "@/lib/coaching/types";

import type {
  CoachingDuration,
} from "@/lib/coaching/types";

import {
  validStaffId,
} from "@/lib/staff/accounts";

async function requireCreator() {
  const session = await getCreatorSession();

  if (
    !session ||
    session.expiresAt <= Date.now()
  ) {
    throw new Error(
      "Creator authentication required."
    );
  }

  return session;
}

function validDuration(
  value: unknown
): value is CoachingDuration {
  return (
    typeof value === "number" &&
    COACHING_DURATIONS.includes(
      value as CoachingDuration
    )
  );
}

function validTimestamp(
  value: unknown
): value is string {
  if (
    typeof value !== "string" ||
    value.length !== 24
  ) {
    return false;
  }

  const timestamp = Date.parse(value);

  return (
    Number.isFinite(timestamp) &&
    new Date(timestamp).toISOString() ===
      value
  );
}

export async function
getCoachingManagersAction() {
  try {
    const session =
      await requireCreator();

    await enforceCoachingRateLimit(
      session.creatorId,
      "directory"
    );

    const managers =
      await getCreatorCoachingManagers();

    return {
      success: true as const,
      managers,
    };
  } catch (error) {
    return {
      success: false as const,
      error:
        error instanceof CoachingRateLimitError
          ? error.message
          : "Unable to load coaching managers. Please sign in and try again.",
    };
  }
}

export async function
getCoachingSlotsAction(input: {
  staffId: string;
  startAt: string;
  endAt: string;
  durationMinutes: CoachingDuration;
}) {
  try {
    const session =
      await requireCreator();

    await enforceCoachingRateLimit(
      session.creatorId,
      "availability"
    );

    if (
      !input ||
      typeof input !== "object" ||
      !validStaffId(input.staffId) ||
      !validTimestamp(input.startAt) ||
      !validTimestamp(input.endAt) ||
      !validDuration(
        input.durationMinutes
      )
    ) {
      return {
        success: false as const,
        error:
          "Invalid appointment search.",
      };
    }

    const slots =
      await getCreatorBookingSlots(
        input.staffId,
        {
          startAt: input.startAt,
          endAt: input.endAt,
          durationMinutes:
            input.durationMinutes,
        }
      );

    return {
      success: true as const,
      slots,
    };
  } catch (error) {
    return {
      success: false as const,
      error:
        error instanceof CoachingRateLimitError
          ? error.message
          : "Unable to load appointment times. Please refresh and try again.",
    };
  }
}

export async function
bookCoachingAppointmentAction(input: {
  staffId: string;
  startAt: string;
  durationMinutes: CoachingDuration;
  topic: string;
}) {
  try {
    const session =
      await requireCreator();

    await enforceCoachingRateLimit(
      session.creatorId,
      "booking"
    );

    if (
      !input ||
      typeof input !== "object" ||
      !validStaffId(input.staffId) ||
      !validTimestamp(input.startAt) ||
      !validDuration(
        input.durationMinutes
      ) ||
      typeof input.topic !== "string" ||
      !input.topic.trim() ||
      input.topic.length > 500
    ) {
      return {
        success: false as const,
        error:
          "Invalid appointment details.",
      };
    }

    const appointment =
      await bookCreatorCoachingAppointment(
        input.staffId,
        {
          startAt: input.startAt,
          durationMinutes:
            input.durationMinutes,
          topic: input.topic.trim(),
        }
      );

    // A cache refresh failure must not
    // turn a committed booking into an
    // apparent reservation failure.
    try {
      revalidatePath("/creator/coaching");
      revalidatePath("/creator/dashboard");
      revalidatePath("/staff/coaching");
    } catch {
      console.error(
        "Coaching appointment cache refresh failed."
      );
    }

    return {
      success: true as const,
      appointment,
    };
  } catch (error) {
    return {
      success: false as const,
      error:
        error instanceof CoachingRateLimitError
          ? error.message
          : "Unable to confirm your appointment. Check your appointments before trying again.",
    };
  }
}
