
"use client";

import { useState } from "react";

import type {
  CoachingSchedule,
} from "@/lib/coaching/types";

import {
  saveMyCoachingScheduleAction,
} from "../schedule-actions";

import WeeklyAvailabilityEditor from "./WeeklyAvailabilityEditor";
import BookingPreferences from "./BookingPreferences";
import AvailabilityExceptions from "./AvailabilityExceptions";

interface Props {
  initialSchedule: CoachingSchedule;
}

export default function ScheduleEditor({
  initialSchedule,
}: Props) {
  const [schedule, setSchedule] =
    useState(initialSchedule);

  const [savedSchedule, setSavedSchedule] =
    useState(initialSchedule);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const hasChanges =
    JSON.stringify(schedule) !==
    JSON.stringify(savedSchedule);

  const invalidWeeklyAvailability =
    schedule.weeklyAvailability.some(
      (block) =>
        block.endTime <= block.startTime ||
        schedule.weeklyAvailability.some(
          (other) =>
            other.id !== block.id &&
            other.weekday === block.weekday &&
            block.startTime < other.endTime &&
            block.endTime > other.startTime
        )
    );

  const invalidNotice =
    schedule.minimumNoticeMinutes >=
    schedule.bookingWindowDays * 1440;

  const missingAvailability =
    schedule.enabled &&
    schedule.weeklyAvailability.length === 0 &&
    !schedule.exceptions.some(
      (exception) =>
        exception.type === "available" &&
        Date.parse(exception.endAt) > Date.now()
    );

  const canSave =
    hasChanges &&
    !saving &&
    !invalidWeeklyAvailability &&
    !invalidNotice &&
    !missingAvailability;

  function updateSchedule(
    changes: Partial<CoachingSchedule>
  ) {
    if (saving) return;

    setSchedule((current) => ({
      ...current,
      ...changes,
    }));

    setError("");
    setSuccess("");
  }

  async function saveSchedule() {
    if (!canSave) return;

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const result =
        await saveMyCoachingScheduleAction({
          enabled: schedule.enabled,
          timeZone: schedule.timeZone,
          weeklyAvailability:
            schedule.weeklyAvailability,
          exceptions: schedule.exceptions,
          allowedDurations:
            schedule.allowedDurations,
          minimumNoticeMinutes:
            schedule.minimumNoticeMinutes,
          bookingWindowDays:
            schedule.bookingWindowDays,
          bufferMinutes:
            schedule.bufferMinutes,
          version: schedule.version,
        });

      if (!result.success) {
        setError(result.error);
        return;
      }

      setSchedule(result.schedule);
      setSavedSchedule(result.schedule);

      setSuccess(
        "Your coaching schedule has been saved successfully."
      );
    } catch {
      setError(
        "Unable to save your schedule. Please try again."
      );
    } finally {
      setSaving(false);
    }
  }

  function discardChanges() {
    if (saving) return;

    setSchedule(savedSchedule);
    setError("");
    setSuccess("");
  }

  return (
    <div className="space-y-6">

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#11141d] p-5">

        <div>
          <h2 className="font-semibold">
            Schedule Status
          </h2>

          <p className="mt-2 text-xs text-gray-400">
            {savedSchedule.version === 0
              ? "Your schedule has not been saved yet."
              : `Last saved: ${new Date(
                  savedSchedule.updatedAt
                ).toLocaleString("en-US", {
                  timeZone: savedSchedule.timeZone,
                })} (${savedSchedule.timeZone})`}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">

          <span
            className={
              savedSchedule.enabled
                ? "rounded-full bg-green-500/10 px-3 py-1 text-xs text-green-400"
                : "rounded-full bg-white/5 px-3 py-1 text-xs text-gray-400"
            }
          >
            {savedSchedule.enabled
              ? "Availability enabled"
              : "Availability disabled"}
          </span>

          {hasChanges && (
            <span className="rounded-full bg-yellow-500/10 px-3 py-1 text-xs text-yellow-400">
              Unsaved changes
            </span>
          )}

        </div>

      </div>

      <BookingPreferences
        value={schedule}
        onChange={updateSchedule}
        disabled={saving}
      />

      <WeeklyAvailabilityEditor
        value={schedule.weeklyAvailability}
        onChange={(weeklyAvailability) =>
          updateSchedule({ weeklyAvailability })
        }
        disabled={saving}
      />

      <AvailabilityExceptions
        value={schedule.exceptions}
        onChange={(exceptions) =>
          updateSchedule({ exceptions })
        }
        disabled={saving}
      />

      <section className="rounded-2xl border border-white/10 bg-[#11141d] p-5">

        {invalidWeeklyAvailability && (
          <p
            role="alert"
            className="mb-4 text-sm text-red-400"
          >
            Correct invalid or overlapping weekly
            availability blocks before saving.
          </p>
        )}

        {invalidNotice && (
          <p
            role="alert"
            className="mb-4 text-sm text-red-400"
          >
            Minimum advance notice must be shorter
            than your booking window.
          </p>
        )}

        {missingAvailability && (
          <p
            role="alert"
            className="mb-4 text-sm text-red-400"
          >
            Add availability before enabling
            coaching appointments.
          </p>
        )}

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300"
          >
            {error}
          </div>
        )}

        {success && (
          <div
            role="status"
            className="mb-4 rounded-xl border border-green-500/30 bg-green-500/10 p-4 text-sm text-green-300"
          >
            {success}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4">

          <p className="text-sm text-gray-400">
            {hasChanges
              ? "Save your changes to update your schedule."
              : "No unsaved changes."}
          </p>

          <div className="flex flex-wrap gap-3">

            <button
              type="button"
              disabled={!hasChanges || saving}
              onClick={discardChanges}
              className="rounded-xl border border-white/10 bg-white/5 px-5 py-3 text-sm font-medium hover:bg-white/10 disabled:opacity-40"
            >
              Discard Changes
            </button>

            <button
              type="button"
              disabled={!canSave}
              onClick={saveSchedule}
              className="rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              {saving
                ? "Saving Schedule..."
                : "Save Schedule"}
            </button>

          </div>

        </div>

      </section>

    </div>
  );
}
