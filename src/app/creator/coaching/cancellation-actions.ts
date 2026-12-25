
"use server";

import { revalidatePath } from "next/cache";

import {
  getCreatorSession,
} from "@/lib/creator-auth";

import {
  cancelCreatorAppointment,
} from "@/lib/coaching/creator-cancellation";

import type {
  CreatorCancellationInput,
} from "@/lib/coaching/creator-cancellation";

import {
  enforceCoachingRateLimit,
  CoachingRateLimitError,
} from "@/lib/coaching/rate-limit";

const SAFE_ERRORS = new Set([
  "Please sign in again.",
  "Invalid cancellation request.",
  "Appointment unavailable.",
  "This appointment has changed. Refresh and try again.",
  "This appointment cannot be cancelled.",
  "This appointment has already started.",
]);

export async function cancelCreatorAppointmentAction(
  input: CreatorCancellationInput
) {

  let appointment;

  try {

    const session = await getCreatorSession();

    if (
      !session ||
      session.expiresAt <= Date.now()
    ) {
      throw new Error("Please sign in again.");
    }

    await enforceCoachingRateLimit(
      session.creatorId,
      "cancellation"
    );

    appointment =
      await cancelCreatorAppointment(input);

  } catch (error) {

    if (error instanceof CoachingRateLimitError) {

      return {
        success: false as const,
        error:
          "Too many cancellation requests. Please wait a minute and try again.",
      };

    }

    const message =
      error instanceof Error &&
      SAFE_ERRORS.has(error.message)
        ? error.message
        : "Unable to confirm the cancellation. Refresh your appointments before trying again.";

    return {
      success: false as const,
      error: message,
    };

  }

  try {

    revalidatePath("/creator/coaching");
    revalidatePath("/creator/dashboard");
    revalidatePath("/staff/coaching");
    revalidatePath("/staff/dashboard");

  } catch {

    // Cancellation has already been saved.
    // A refresh failure must not report it as failed.

  }

  return {
    success: true as const,
    appointment: {
      id: appointment.id,
      status: appointment.status,
      version: appointment.version,
      updatedAt: appointment.updatedAt,
    },
  };

}
