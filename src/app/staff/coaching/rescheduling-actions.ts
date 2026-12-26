
"use server";

import { revalidatePath } from "next/cache";
import { getStaffSession } from "@/lib/staff/auth";

import {
  getStaffReschedulingSlots,
  rescheduleStaffAppointment,
} from "@/lib/coaching/staff-rescheduling";

import type {
  StaffReschedulingReference,
} from "@/lib/coaching/staff-rescheduling";

import {
  enforceCoachingRateLimit,
  CoachingRateLimitError,
} from "@/lib/coaching/rate-limit";

const SAFE_ERRORS = new Set([
  "Staff authentication required.",
  "Invalid appointment reference.",
  "Appointment unavailable.",
  "This appointment has changed. Please refresh and try again.",
  "Coaching manager unavailable.",
  "Creator account requires review.",
  "Invalid rescheduling request.",
  "Choose a different appointment time.",
  "Invalid appointment request.",
  "Invalid date range.",
  "This appointment is no longer available.",
  "This time has already been booked.",
  "Booking could not be confirmed. Refresh and try again.",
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

async function requireStaff() {
  const staff = await getStaffSession();

  if (
    !staff ||
    staff.accessStatus !== "active" ||
    ![
      "owner",
      "general_manager",
      "education_manager",
      "manager",
    ].includes(staff.role)
  ) {
    throw new Error(
      "Staff authentication required."
    );
  }

  return staff;
}

export async function getStaffReschedulingSlotsAction(
  input: StaffReschedulingReference & {
    startAt: string;
    endAt: string;
  }
) {
  try {
    const staff = await requireStaff();

    await enforceCoachingRateLimit(
      staff.id,
      "staff_availability"
    );

    const slots =
      await getStaffReschedulingSlots(input);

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

export async function rescheduleStaffAppointmentAction(
  input: StaffReschedulingReference & {
    startAt: string;
    reason: string;
  }
) {
  try {
    const staff = await requireStaff();

    await enforceCoachingRateLimit(
      staff.id,
      "staff_rescheduling"
    );

    const appointment =
      await rescheduleStaffAppointment(input);

    for (const path of [
      "/staff/coaching",
      "/staff/dashboard",
      "/creator/coaching",
      "/creator/dashboard",
    ]) {
      try {
        revalidatePath(path);
      } catch {
        // The reservation is already committed.
        // Cache refresh failures must not
        // report a successful booking as failed.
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
