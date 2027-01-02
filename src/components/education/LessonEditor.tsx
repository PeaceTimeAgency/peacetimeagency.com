"use client";

import { useActionState, useEffect, useState } from "react";
import {
  createLessonAction,
  updateLessonAction,
  changeLessonStatusAction,
} from "@/app/staff/education/actions";
import {
  EDUCATION_CATEGORIES,
  type EducationLesson,
} from "@/lib/education/types";
import { metricEducation } from "@/lib/education/metrics";

const fieldClass =
  "mt-2 w-full rounded-xl border border-white/10 bg-[#08090e] px-4 py-3 text-sm text-white outline-none transition focus:border-primary";

type EditorLesson = Pick<
  EducationLesson,
  "id" | "revision" | "status" | "title" | "description" |
  "category" | "content" | "youtubeVideoId" | "discordUrl" |
  "metrics" | "featured"
>;

interface EditorFields {
  title: string;
  description: string;
  category: string;
  content: string;
  youtubeUrl: string;
  discordUrl: string;
  metrics: string[];
  featured: boolean;
}

export default function LessonEditor({
  lesson,
  authorName,
}: {
  lesson?: EditorLesson;
  authorName: string;
}) {
  const [initialFields] = useState<EditorFields>(() => ({
    title: lesson?.title ?? "",
    description: lesson?.description ?? "",
    category: lesson?.category ?? "",
    content: lesson?.content ?? "",
    youtubeUrl: lesson?.youtubeVideoId
      ? `https://www.youtube.com/watch?v=${lesson.youtubeVideoId}`
      : "",
    discordUrl: lesson?.discordUrl ?? "",
    metrics: lesson?.metrics ?? [],
    featured: lesson?.featured ?? false,
  }));

  const [fields, setFields] = useState(initialFields);

  const [state, formAction, pending] = useActionState(
    lesson ? updateLessonAction : createLessonAction,
    { error: null }
  );

  const dirty =
    JSON.stringify(fields) !== JSON.stringify(initialFields);

  function changeField(
    name: "title" | "description" | "category" |
      "content" | "youtubeUrl" | "discordUrl",
    value: string
  ) {
    setFields(previous => ({ ...previous, [name]: value }));
  }

  useEffect(() => {
    if (!dirty) return;

    function warnBeforeLeaving(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }

    function warnBeforeNavigation(event: MouseEvent) {
      if (
        event.button !== 0 ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey
      ) return;

      const target = event.target;

      if (!(target instanceof Element)) return;

      const link = target.closest("a[href]");

      if (!(link instanceof HTMLAnchorElement)) return;
      if (link.target && link.target !== "_self") return;

      const destination = new URL(link.href, window.location.href);

      if (
        destination.pathname === window.location.pathname &&
        destination.search === window.location.search &&
        destination.origin === window.location.origin
      ) return;

      if (!window.confirm(
        "You have unsaved lesson changes. Leave without saving?"
      )) {
        event.preventDefault();
        event.stopPropagation();
      }
    }

    document.addEventListener("click", warnBeforeNavigation, true);

    window.addEventListener("beforeunload", warnBeforeLeaving);

    return () => {
      window.removeEventListener("beforeunload", warnBeforeLeaving);
      document.removeEventListener("click", warnBeforeNavigation, true);
    };
  }, [dirty]);

  return (
        <>
        {lesson && (
          <section className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#11141d] p-6">
          <div>
            <p className="text-xs uppercase tracking-wider text-gray-400">
              Publication Status
            </p>
            <p className="mt-2 text-lg font-bold">
              {lesson.status === "published" ? "Published" : "Draft"}
            </p>
            <p className="mt-1 text-xs text-gray-400">
              {dirty ? "Save your changes before changing publication status." : "Publishing uses the last saved version."}
            </p>
          </div>

          <form action={changeLessonStatusAction}>
            <input type="hidden" name="id" value={lesson.id} />
            <input type="hidden" name="revision" value={lesson.revision} />
            <input
              type="hidden"
              name="status"
              value={lesson.status === "published" ? "draft" : "published"}
            />
            <button
              type="submit"
              disabled={dirty || pending}
              className="disabled:cursor-not-allowed disabled:opacity-40 rounded-xl border border-primary/40 bg-primary/10 px-6 py-3 text-sm font-bold text-primary hover:bg-primary/20"
            >
              {lesson.status === "published"
                ? "Unpublish Lesson"
                : "Publish Lesson"}
            </button>
          </form>
        </section>
        )}
        <form action={formAction} className="space-y-6">
          {lesson && <input type="hidden" name="id" value={lesson.id} />}
          {lesson && <input type="hidden" name="revision" value={lesson.revision} />}
          {state.error && (
            <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
              {state.error}
              <p className="mt-2">Your entered content is still here.</p>
            </div>
          )}

          {dirty && (
            <p className="text-sm text-amber-300">
              You have unsaved changes.
            </p>
          )}

          {lesson?.status === "published" && (
            <p className="text-sm text-amber-300">
              Saving changes to a published lesson updates the creator-facing version.
            </p>
          )}

          <fieldset disabled={pending} className="min-w-0 space-y-6">
          <section className="space-y-5 rounded-2xl border border-white/10 bg-[#11141d] p-6">
            <h2 className="text-xl font-bold">
              Lesson Details
            </h2>

            <label className="block text-sm font-semibold">
              Lesson title
              <input
                name="title"
                value={fields.title}
                onChange={event => changeField("title", event.target.value)}
                required
                maxLength={150}
                placeholder="Give your lesson a title"
                className={fieldClass}
              />
            </label>

            <label className="block text-sm font-semibold">
              Short description
              <textarea
                name="description"
                value={fields.description}
                onChange={event => changeField("description", event.target.value)}
                required
                maxLength={500}
                rows={3}
                placeholder="What will creators learn?"
                className={fieldClass}
              />
            </label>

            <label className="block text-sm font-semibold">
              Education category
              <select
                name="category"
                required
                value={fields.category}
                onChange={event => changeField("category", event.target.value)}
                className={fieldClass}
              >
                <option value="" disabled>
                  Select a category
                </option>
                {EDUCATION_CATEGORIES.map(category => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </label>
          </section>

          <section className="space-y-5 rounded-2xl border border-white/10 bg-[#11141d] p-6">
            <h2 className="text-xl font-bold">
              Educational Content
            </h2>

            <label className="block text-sm font-semibold">
              YouTube video (optional)
              <input
                name="youtubeUrl"
                value={fields.youtubeUrl}
                onChange={event => changeField("youtubeUrl", event.target.value)}
                type="text"
                maxLength={500}
                placeholder="Paste your unlisted YouTube link"
                className={fieldClass}
              />
              <span className="mt-2 block text-xs font-normal text-gray-400">
                Videos are hosted on YouTube, not on our website.
                Anyone with an unlisted link may be able to watch.
              </span>
            </label>

            <label className="block text-sm font-semibold">
              Discord resource (optional)
              <input
                name="discordUrl"
                value={fields.discordUrl}
                onChange={event => changeField("discordUrl", event.target.value)}
                type="url"
                maxLength={500}
                placeholder="Paste a Discord channel or message link"
                className={fieldClass}
              />
            </label>

            <label className="block text-sm font-semibold">
              Written lesson
              <textarea
                name="content"
                value={fields.content}
                onChange={event => changeField("content", event.target.value)}
                maxLength={30000}
                rows={14}
                placeholder="Write or paste your educational content here..."
                className={fieldClass}
              />
              <span className="mt-2 block text-xs font-normal text-gray-400">
                Supports plain text and paragraph breaks.
                Maximum 30,000 characters.
              </span>
            </label>
          </section>

          <section className="rounded-2xl border border-white/10 bg-[#11141d] p-6">
            <h2 className="text-xl font-bold">
              Connect to Creator Analytics
            </h2>

            <p className="mt-2 text-sm text-gray-400">
              Select the metrics this lesson helps creators improve.
            </p>

            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {Object.entries(metricEducation).map(([key, metric]) => (
                <label
                  key={key}
                  className="flex cursor-pointer items-center gap-3 rounded-xl border border-white/10 bg-[#08090e] p-4 text-sm hover:border-primary/40"
                >
                  <input
                    type="checkbox"
                    name="metrics"
                    value={key}
                    checked={fields.metrics.includes(key)}
                    onChange={event => {
                      const checked = event.target.checked;
                      setFields(previous => ({
                        ...previous,
                        metrics: checked
                          ? [...previous.metrics, key]
                          : previous.metrics.filter(metric => metric !== key),
                      }));
                    }}
                    className="h-4 w-4 accent-[#ff365e]"
                  />
                  {metric.title}
                </label>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-white/10 bg-[#11141d] p-6">
            <label className="flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                name="featured"
                checked={fields.featured}
                onChange={event => setFields(previous => ({ ...previous, featured: event.target.checked }))}
                className="mt-1 h-4 w-4 accent-[#ff365e]"
              />
              <span>
                <span className="block font-semibold">
                  Feature this lesson
                </span>
                <span className="mt-1 block text-sm text-gray-400">
                  Highlight this resource in the Education Center
                  once it is published.
                </span>
              </span>
            </label>
          </section>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-xs text-gray-400">
              Author: {authorName}{lesson ? ` | Revision ${lesson.revision}` : ""}
            </p>

            <button
              type="submit"
              disabled={pending}
              className="rounded-xl bg-[#ff365e] px-8 py-3 text-sm font-bold text-white transition hover:bg-[#e82e53]"
            >
              {pending ? "Saving..." : lesson ? "Save Changes" : "Save as Draft"}
            </button>
          </div>
          </fieldset>
        </form>
    </>
  );
}
