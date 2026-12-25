
"use server";

import { revalidatePath } from "next/cache";

import { getCreatorSession } from "@/lib/creator-auth";

import {
  getCreatorReschedulingSlots,
  rescheduleCreatorAppointment,
} from "@/lib/coaching/rescheduling";

import {
  enforceCoachingRateLimit,
  CoachingRateLimitError,
} from "@/lib/coaching/rate-limit";

import type {
  ReschedulingReference,
} from "@/lib/coaching/rescheduling";

const SAFE_ERRORS = new Set([
  "Invalid appointment reference.",
  "Appointment unavailable.",
  "This appointment has changed. Please refresh and try again.",
  "This appointment can no longer be rescheduled.",
  "Invalid rescheduling request.",
  "Invalid appointment start time.",
  "Please select a different appointment time.",
  "Select a valid date range of up to 14 days.",
  "Invalid appointment date range.",
  "This appointment is no longer available.",
  "This time has already been booked.",
  "This coaching manager is unavailable.",
  "Coaching is currently unavailable.",
  "Your creator account requires review.",
  "Booking could not be confirmed. Refresh and try again.",
  "Please sign in to reschedule an appointment.",
]);

function safeError(error: unknown): string {
  if (error instanceof CoachingRateLimitError) {
    return "Too many requests. Please wait a minute and try again.";
  }

  if (
    error instanceof Error &&
    SAFE_ERRORS.has(error.message)
  ) {
    return error.message;
  }

  return "Your request could not be confirmed. Refresh your appointments before trying again.";
}

async function requireCreator() {
  const session = await getCreatorSession();

  if (
    !session ||
    session.expiresAt <= Date.now()
  ) {
    throw new Error(
      "Please sign in to reschedule an appointment."
    );
  }

  return session;
}

export async function getReschedulingSlotsAction(
  input: ReschedulingReference & {
    startAt: string;
    endAt: string;
  }
) {
  try {
    const session = await requireCreator();

    await enforceCoachingRateLimit(
      session.creatorId,
      "availability"
    );

    const slots =
      await getCreatorReschedulingSlots(input);

    return {
      success: true as const,
      slots,
    };
  } catch (error) {
    return {
      success: false as const,
      error: safeError(error),
    };
  }
}

export async function rescheduleAppointmentAction(
  input: ReschedulingReference & {
    startAt: string;
    reason: string;
  }
) {
  try {
    const session = await requireCreator();

    await enforceCoachingRateLimit(
      session.creatorId,
      "rescheduling"
    );

    const appointment =
      await rescheduleCreatorAppointment(input);

    for (const path of [
      "/creator/coaching",
      "/creator/dashboard",
      "/staff/coaching",
      "/staff/dashboard",
    ]) {
      try {
        revalidatePath(path);
      } catch {
        // The reservation has already succeeded.
        // Cache refresh failures must not report
        // the reservation itself as unsuccessful.
      }
    }

    return {
      success: true as const,
      appointment: {
        id: appointment.id,
        startAt: appointment.startAt,
        endAt: appointment.endAt,
        durationMinutes:
          appointment.durationMinutes,
        status: appointment.status,
        version: appointment.version,
        rescheduledFromId:
          appointment.rescheduledFromId,
      },
    };
  } catch (error) {
    return {
      success: false as const,
      error: safeError(error),
    };
  }
}
