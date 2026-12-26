
"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { createCoachingNoteAction } from "./note-actions";

import {
  COACHING_NOTE_CATEGORIES,
  COACHING_NOTE_CATEGORY_LABELS,
  COACHING_NOTE_LIMITS,
} from "@/lib/coaching/types";

import type {
  CoachingNote,
  CoachingNoteCategory,
} from "@/lib/coaching/types";

type DisplayNote = Pick<
  CoachingNote,
  | "id"
  | "authorDisplayName"
  | "authorRole"
  | "category"
  | "notes"
  | "actionItems"
  | "sharedWithCreator"
  | "appointmentId"
  | "createdAt"
>;

interface Props {
  tiktokCreatorId: string;
  notes: DisplayNote[];
  appointmentId?: string;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Chicago",
  }).format(new Date(value));
}

export default function CoachingNotes({
  tiktokCreatorId,
  notes,
  appointmentId,
}: Props) {
  const router = useRouter();

  const [open, setOpen] = useState(false);

  const [category, setCategory] =
    useState<CoachingNoteCategory>("general");

  const [body, setBody] = useState("");
  const [actionItems, setActionItems] = useState("");
  const [shared, setShared] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [refreshRequired, setRefreshRequired] =
    useState(false);

  const [recentNotes, setRecentNotes] =
    useState<DisplayNote[]>([]);

  const submitLock = useRef(false);

  const history = [
    ...recentNotes,
    ...notes.filter(
      (note) =>
        !recentNotes.some(
          (recent) => recent.id === note.id
        )
    ),
  ].sort(
    (a, b) =>
      Date.parse(b.createdAt) -
      Date.parse(a.createdAt)
  );

  function resetForm() {
    setCategory("general");
    setBody("");
    setActionItems("");
    setShared(false);
    setError("");
  }

  async function saveNote(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (
      submitLock.current ||
      refreshRequired ||
      !body.trim() ||
      body.length >
        COACHING_NOTE_LIMITS.notesMaxLength ||
      actionItems.length >
        COACHING_NOTE_LIMITS.actionItemsMaxLength
    ) return;

    submitLock.current = true;
    setSubmitting(true);
    setError("");
    setSuccess("");

    try {
      const result =
        await createCoachingNoteAction({
          tiktokCreatorId,
          category,
          notes: body.trim(),
          actionItems: actionItems.trim(),
          sharedWithCreator: shared,
          ...(appointmentId
            ? { appointmentId }
            : {}),
        });

      if (result.success) {
        setRecentNotes((previous) => [
          result.note,
          ...previous,
        ]);

        resetForm();
        setOpen(false);
        setSuccess("Coaching note saved.");
        router.refresh();
      } else {
        setError(result.error);

        if (
          result.error.startsWith(
            "Unable to confirm"
          )
        ) {
          setRefreshRequired(true);
        }
      }
    } catch {
      setError(
        "Unable to confirm the note was saved. Refresh before trying again."
      );
      setRefreshRequired(true);
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  }

  return (
    <section className="space-y-5 rounded-2xl border border-white/10 bg-[#141720] p-6">

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#ff365e]">
            Creator Development
          </p>

          <h2 className="mt-2 text-xl font-bold text-white">
            Coaching Notes
          </h2>

          <p className="mt-2 text-sm text-gray-400">
            Document coaching conversations,
            recommendations and follow-up items.
          </p>
        </div>

        {!open && (
          <button
            type="button"
            onClick={() => {
              resetForm();
              setSuccess("");
              setOpen(true);
            }}
            className="rounded-xl bg-[#ff365e] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#e82e53]"
          >
            + Add Note
          </button>
        )}
      </div>

      {success && (
        <p
          role="status"
          className="rounded-xl border border-green-500/20 bg-green-500/10 p-3 text-sm text-green-300"
        >
          {success}
        </p>
      )}

      {open && (
        <form
          onSubmit={saveNote}
          className="space-y-5 rounded-xl border border-white/10 bg-[#0d0f14] p-5"
        >
          <div>
            <label
              htmlFor="coaching-note-category"
              className="text-sm font-semibold text-gray-300"
            >
              Coaching Category
            </label>

            <select
              id="coaching-note-category"
              value={category}
              onChange={(event) =>
                setCategory(
                  event.target.value as CoachingNoteCategory
                )
              }
              disabled={submitting}
              className="mt-2 w-full rounded-lg border border-white/10 bg-[#141720] p-3 text-sm text-white"
            >
              {COACHING_NOTE_CATEGORIES.map(
                (item) => (
                  <option key={item} value={item}>
                    {COACHING_NOTE_CATEGORY_LABELS[item]}
                  </option>
                )
              )}
            </select>
          </div>

          <div>
            <label
              htmlFor="coaching-note-body"
              className="text-sm font-semibold text-gray-300"
            >
              Coaching Notes
            </label>

            <textarea
              id="coaching-note-body"
              value={body}
              onChange={(event) =>
                setBody(event.target.value)
              }
              required
              rows={5}
              maxLength={
                COACHING_NOTE_LIMITS.notesMaxLength
              }
              disabled={submitting}
              placeholder="Document the conversation, observations and recommendations..."
              className="mt-2 w-full rounded-lg border border-white/10 bg-[#141720] p-3 text-sm text-white placeholder:text-gray-500"
            />

            <p className="mt-1 text-right text-xs text-gray-500">
              {body.length}/
              {COACHING_NOTE_LIMITS.notesMaxLength}
            </p>
          </div>

          <div>
            <label
              htmlFor="coaching-note-actions"
              className="text-sm font-semibold text-gray-300"
            >
              Recommended Action Items (Optional)
            </label>

            <textarea
              id="coaching-note-actions"
              value={actionItems}
              onChange={(event) =>
                setActionItems(event.target.value)
              }
              rows={3}
              maxLength={
                COACHING_NOTE_LIMITS.actionItemsMaxLength
              }
              disabled={submitting}
              placeholder="What should the creator work on next?"
              className="mt-2 w-full rounded-lg border border-white/10 bg-[#141720] p-3 text-sm text-white placeholder:text-gray-500"
            />

            <p className="mt-1 text-right text-xs text-gray-500">
              {actionItems.length}/
              {COACHING_NOTE_LIMITS.actionItemsMaxLength}
            </p>
          </div>

          <div className="rounded-xl border border-white/10 p-4">
            <label className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={shared}
                onChange={(event) =>
                  setShared(event.target.checked)
                }
                disabled={submitting}
                className="h-4 w-4 accent-[#ff365e]"
              />

              <span className="text-sm font-bold text-white">
                Share with Creator
              </span>
            </label>

            <p className="mt-2 text-xs text-gray-400">
              {shared
                ? "The creator will be able to read the entire note and all action items. Do not include confidential staff observations."
                : "This note is private and accessible only to authorized management."}
            </p>
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-300"
            >
              {error}
            </p>
          )}

          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={
                submitting ||
                refreshRequired ||
                !body.trim()
              }
              className="rounded-xl bg-[#ff365e] px-5 py-3 text-sm font-bold text-white disabled:opacity-40"
            >
              {submitting
                ? "Saving..."
                : "Save Coaching Note"}
            </button>

            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                resetForm();
                setOpen(false);
              }}
              className="rounded-xl border border-white/10 px-5 py-3 text-sm text-gray-300"
            >
              Cancel
            </button>

            {refreshRequired && (
              <button
                type="button"
                onClick={() =>
                  window.location.reload()
                }
                className="rounded-xl border border-white/10 px-5 py-3 text-sm text-white"
              >
                Refresh History
              </button>
            )}
          </div>
        </form>
      )}

      <div className="flex items-center justify-between">
        <h3 className="font-bold text-white">
          Coaching History
        </h3>

        <span className="text-xs text-gray-500">
          {history.length} recent notes
        </span>
      </div>

      {history.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/10 p-8 text-center">
          <p className="text-sm text-gray-400">
            No coaching notes have been recorded yet.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {history.map((note) => (
            <article
              key={note.id}
              className="rounded-xl border border-white/10 bg-[#0d0f14] p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-bold text-white">
                  {COACHING_NOTE_CATEGORY_LABELS[
                    note.category
                  ]}
                </span>

                <span
                  className={
                    note.sharedWithCreator
                      ? "rounded-full bg-green-500/10 px-3 py-1 text-xs font-semibold text-green-400"
                      : "rounded-full bg-white/5 px-3 py-1 text-xs font-semibold text-gray-400"
                  }
                >
                  {note.sharedWithCreator
                    ? "Shared with Creator"
                    : "Staff Only"}
                </span>
              </div>

              <p className="mt-2 text-xs text-gray-500">
                {note.authorDisplayName}
                {" · "}
                {formatDate(note.createdAt)} CT
              </p>

              <p className="mt-4 whitespace-pre-wrap break-words text-sm leading-relaxed text-gray-300">
                {note.notes}
              </p>

              {note.actionItems && (
                <div className="mt-4 rounded-lg border border-[#ff365e]/20 bg-[#ff365e]/5 p-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#ff365e]">
                    Recommended Action Items
                  </p>

                  <p className="mt-2 whitespace-pre-wrap break-words text-sm text-gray-300">
                    {note.actionItems}
                  </p>
                </div>
              )}

              {note.appointmentId && (
                <p className="mt-3 break-all text-xs text-gray-500">
                  Appointment: {note.appointmentId}
                </p>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
