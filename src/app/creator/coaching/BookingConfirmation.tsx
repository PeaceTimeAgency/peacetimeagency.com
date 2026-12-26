
"use client";

import {
  useEffect,
  useState,
} from "react";

import type {
  CoachingManager,
} from "@/lib/coaching/directory";

import type {
  AvailableCoachingSlot,
} from "@/lib/coaching/types";

interface Props {
  manager: CoachingManager;
  slot: AvailableCoachingSlot;
  onConfirm: (topic: string) => void;
  booking?: boolean;
  error?: string;
}

const TOPICS = [
  "Live Performance & Analytics",
  "Content Strategy",
  "Audience Growth & Engagement",
  "Live Monetization",
  "Streaming Setup & Technical Help",
  "Goal Setting",
  "General Coaching",
];

const MAX_TOPIC_LENGTH = 500;

export default function BookingConfirmation({
  manager,
  slot,
  onConfirm,
  booking = false,
  error = "",
}: Props) {
  const [topic, setTopic] =
    useState("");

  const [details, setDetails] =
    useState("");

  const [confirmed, setConfirmed] =
    useState(false);

  const [timeZone, setTimeZone] =
    useState<string | null>(null);

  useEffect(() => {
    setTimeZone(
      Intl.DateTimeFormat()
        .resolvedOptions()
        .timeZone || "UTC"
    );
  }, []);

  useEffect(() => {
    setConfirmed(false);
  }, [
    manager.staffId,
    slot.startAt,
    slot.durationMinutes,
  ]);

  const combinedTopic = [
    topic.trim(),
    details.trim(),
  ]
    .filter(Boolean)
    .join("\n\n");

  const canConfirm =
    !booking &&
    !!timeZone &&
    !!topic.trim() &&
    combinedTopic.length <=
      MAX_TOPIC_LENGTH &&
    confirmed;

  function formatDate(
    timestamp: string
  ) {
    return new Intl.DateTimeFormat(
      "en-US",
      {
        timeZone: timeZone ?? "UTC",
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
      }
    ).format(
      new Date(timestamp)
    );
  }

  function formatTime(
    timestamp: string
  ) {
    return new Intl.DateTimeFormat(
      "en-US",
      {
        timeZone: timeZone ?? "UTC",
        hour: "numeric",
        minute: "2-digit",
        timeZoneName: "short",
      }
    ).format(
      new Date(timestamp)
    );
  }

  function submitBooking() {
    if (!canConfirm) return;

    onConfirm(combinedTopic);
  }

  return (
    <section className="space-y-5 rounded-2xl border border-primary/20 bg-[#11141d] p-5 sm:p-6">

      <div>

        <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-primary">
          Final Step
        </p>

        <h3 className="text-xl font-bold">
          Confirm Your Coaching Session
        </h3>

        <p className="mt-2 text-sm leading-relaxed text-gray-400">
          Review your appointment and tell
          your manager what you would like
          to work on together.
        </p>

      </div>

      <div className="grid gap-4 rounded-xl border border-white/10 bg-black/20 p-4 sm:grid-cols-2">

        <div>
          <p className="text-xs text-gray-500">
            Coaching Manager
          </p>
          <p className="mt-1 font-semibold text-white">
            {manager.displayName}
          </p>
        </div>

        <div>
          <p className="text-xs text-gray-500">
            Session Duration
          </p>
          <p className="mt-1 font-semibold text-white">
            {slot.durationMinutes} minutes
          </p>
        </div>

        <div>
          <p className="text-xs text-gray-500">
            Appointment Date
          </p>
          <p className="mt-1 text-sm font-semibold text-white">
            {timeZone
              ? formatDate(slot.startAt)
              : "Loading date..."}
          </p>
        </div>

        <div>
          <p className="text-xs text-gray-500">
            Appointment Time
          </p>
          <p className="mt-1 text-sm font-semibold text-white">
            {timeZone
              ? `${formatTime(slot.startAt)} to ${formatTime(slot.endAt)}`
              : "Loading time..."}
          </p>
        </div>

      </div>

      <div>

        <label
          htmlFor="coaching-topic"
          className="mb-2 block text-sm font-semibold text-gray-300"
        >
          What would you like to discuss?
        </label>

        <select
          id="coaching-topic"
          value={topic}
          disabled={booking}
          onChange={(event) => {
            setTopic(event.target.value);
            setConfirmed(false);
          }}
          className="w-full rounded-xl border border-white/10 bg-[#08090e] px-4 py-3 text-sm text-white disabled:opacity-50"
        >

          <option value="">
            Select a coaching topic
          </option>

          {TOPICS.map((item) => (
            <option
              key={item}
              value={item}
            >
              {item}
            </option>
          ))}

        </select>

      </div>

      <div>

        <label
          htmlFor="coaching-details"
          className="mb-2 block text-sm font-semibold text-gray-300"
        >
          Additional Details (Optional)
        </label>

        <textarea
          id="coaching-details"
          value={details}
          disabled={booking}
          maxLength={MAX_TOPIC_LENGTH}
          rows={4}
          onChange={(event) => {
            setDetails(event.target.value);
            setConfirmed(false);
          }}
          placeholder="Tell your manager about your goals, challenges or questions..."
          className="w-full resize-y rounded-xl border border-white/10 bg-[#08090e] px-4 py-3 text-sm text-white placeholder:text-gray-600 disabled:opacity-50"
        />

        <div className="mt-2 flex items-start justify-between gap-3">

          <p className="text-xs leading-relaxed text-gray-500">
            Your topic and details will be
            available to authorized management.
            Do not include passwords or other
            sensitive personal information.
          </p>

          <span
            className={
              "shrink-0 text-xs " +
              (combinedTopic.length >
              MAX_TOPIC_LENGTH
                ? "text-red-400"
                : "text-gray-500")
            }
          >
            {combinedTopic.length}/
            {MAX_TOPIC_LENGTH}
          </span>

        </div>

      </div>

      <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-4">

        <input
          type="checkbox"
          checked={confirmed}
          disabled={booking}
          onChange={(event) =>
            setConfirmed(
              event.target.checked
            )
          }
          className="mt-1 h-4 w-4 shrink-0 accent-primary"
        />

        <span className="text-sm leading-relaxed text-gray-300">
          I have reviewed my appointment
          details and intend to attend this
          coaching session at the selected
          date and time.
        </span>

      </label>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300"
        >
          {error}
        </div>
      )}

      <button
        type="button"
        disabled={!canConfirm}
        onClick={submitBooking}
        className="w-full rounded-xl bg-primary px-6 py-4 font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
      >
        {booking
          ? "Confirming Appointment..."
          : "Confirm Coaching Appointment"}
      </button>

      <p className="text-center text-xs leading-relaxed text-gray-500">
        Appointment availability is checked
        again when you confirm your booking.
      </p>

    </section>
  );
}
