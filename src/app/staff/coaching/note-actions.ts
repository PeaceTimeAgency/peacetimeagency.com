
"use server";

import { revalidatePath } from "next/cache";
import { getStaffSession } from "@/lib/staff/auth";

import {
  createCoachingNote,
} from "@/lib/coaching/notes";

import type {
  CreateCoachingNoteInput,
} from "@/lib/coaching/notes";

import {
  enforceCoachingRateLimit,
  CoachingRateLimitError,
} from "@/lib/coaching/rate-limit";

const SAFE_ERRORS = new Set([
  "Staff authentication required.",
  "Invalid creator reference.",
  "Creator unavailable.",
  "Creator identity requires review.",
  "Invalid coaching note.",
  "Invalid appointment reference.",
  "Appointment unavailable.",
  "Coaching note could not be saved. Refresh and try again.",
]);

export async function createCoachingNoteAction(
  input: CreateCoachingNoteInput
) {
  try {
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

    await enforceCoachingRateLimit(
      staff.id,
      "staff_notes"
    );

    const note = await createCoachingNote(input);

    const paths = [
      `/staff/analytics/${encodeURIComponent(
        note.tiktokCreatorId
      )}`,
      "/staff/coaching",
    ];

    if (note.sharedWithCreator) {
      paths.push(
        "/creator/coaching",
        "/creator/dashboard"
      );
    }

    for (const path of paths) {
      try {
        revalidatePath(path);
      } catch {
        // The note has already been saved.
        // Cache refresh errors must not report
        // a successful save as failed.
      }
    }

    return {
      success: true as const,
      note: {
        id: note.id,
        authorDisplayName: note.authorDisplayName,
        authorRole: note.authorRole,
        category: note.category,
        notes: note.notes,
        actionItems: note.actionItems,
        sharedWithCreator: note.sharedWithCreator,
        appointmentId: note.appointmentId,
        createdAt: note.createdAt,
      },
    };
  } catch (error) {
    if (error instanceof CoachingRateLimitError) {
      return {
        success: false as const,
        error:
          "Too many requests. Please wait a minute and try again.",
      };
    }

    if (
      error instanceof Error &&
      SAFE_ERRORS.has(error.message)
    ) {
      return {
        success: false as const,
        error: error.message,
      };
    }

    return {
      success: false as const,
      error:
        "Unable to confirm the note was saved. Refresh the coaching history before trying again.",
    };
  }
}
