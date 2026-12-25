
"use server";

import { revalidatePath } from "next/cache";

import {
  updateStaffAppointmentStatus,
} from "@/lib/coaching/appointment-status";

import type {
  AppointmentStatusInput,
} from "@/lib/coaching/appointment-status";

const SAFE_ERRORS = new Set([
  "Unauthorized appointment update.",
  "Invalid appointment update.",
  "A cancellation reason is required.",
  "Appointment unavailable.",
  "This appointment has changed. Refresh and try again.",
  "This appointment status cannot be changed.",
  "This appointment has not ended yet.",
  "This appointment has already started.",
]);

export async function updateAppointmentStatusAction(
  input: AppointmentStatusInput
) {

  let appointment;

  try {

    appointment =
      await updateStaffAppointmentStatus(input);

  } catch (error) {

    const message =
      error instanceof Error &&
      SAFE_ERRORS.has(error.message)
        ? error.message
        : "Unable to confirm the appointment update. Refresh the calendar before trying again.";

    return {
      success: false as const,
      error: message,
    };

  }

  try {

    revalidatePath("/staff/coaching");
    revalidatePath("/staff/dashboard");
    revalidatePath("/creator/coaching");
    revalidatePath("/creator/dashboard");

  } catch {

    // The database update has already succeeded.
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
