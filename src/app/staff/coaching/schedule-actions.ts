
"use server";

import { revalidatePath } from "next/cache";

import { getStaffSession } from "@/lib/staff/auth";

import {
  getCoachingSchedule,
  saveCoachingSchedule,
  CoachingScheduleConflictError,
} from "@/lib/coaching/schedules";

import {
  COACHING_SCHEMA_VERSION,
  type CoachingSchedule,
} from "@/lib/coaching/types";

type ScheduleSettings = Pick<
  CoachingSchedule,
  | "enabled"
  | "timeZone"
  | "weeklyAvailability"
  | "exceptions"
  | "allowedDurations"
  | "minimumNoticeMinutes"
  | "bookingWindowDays"
  | "bufferMinutes"
  | "version"
>;

async function requireCoachingStaff() {
  const staff = await getStaffSession();

  if (
    !staff ||
    staff.accessStatus !== "active" ||
    !["owner", "general_manager", "manager", "education_manager"]
      .includes(staff.role)
  ) {
    throw new Error("Unauthorized.");
  }

  return staff;
}

export async function getMyCoachingScheduleAction() {
  try {
    const staff = await requireCoachingStaff();

    const schedule = await getCoachingSchedule(
      staff.id
    );

    return {
      success: true as const,
      schedule,
    };
  } catch {
    return {
      success: false as const,
      error:
        "Unable to load your coaching schedule.",
    };
  }
}

export async function saveMyCoachingScheduleAction(
  settings: ScheduleSettings
) {
  try {
    const staff = await requireCoachingStaff();

    if (
      !settings ||
      typeof settings !== "object" ||
      Array.isArray(settings)
    ) {
      return {
        success: false as const,
        error: "Invalid schedule settings.",
      };
    }

    if (
      !Array.isArray(settings.weeklyAvailability) ||
      !Array.isArray(settings.exceptions) ||
      !Array.isArray(settings.allowedDurations)
    ) {
      return {
        success: false as const,
        error: "Invalid availability settings.",
      };
    }

    const schedule: CoachingSchedule = {
      schemaVersion: COACHING_SCHEMA_VERSION,
      staffId: staff.id,
      enabled: settings.enabled,
      timeZone: settings.timeZone,
      weeklyAvailability:
        settings.weeklyAvailability,
      exceptions: settings.exceptions,
      allowedDurations:
        settings.allowedDurations,
      minimumNoticeMinutes:
        settings.minimumNoticeMinutes,
      bookingWindowDays:
        settings.bookingWindowDays,
      bufferMinutes:
        settings.bufferMinutes,
      version: settings.version,
      updatedAt: new Date().toISOString(),
    };

    const saved = await saveCoachingSchedule(
      staff.id,
      schedule,
      settings.version
    );

    revalidatePath("/staff/coaching");
    revalidatePath("/staff/coaching/availability");

    return {
      success: true as const,
      schedule: saved,
    };
  } catch (error) {
    if (
      error instanceof CoachingScheduleConflictError
    ) {
      return {
        success: false as const,
        error:
          "Your schedule has changed. Refresh before saving again.",
      };
    }

    return {
      success: false as const,
      error:
        "Unable to save your schedule. Check your availability settings and try again.",
    };
  }
}
