"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type Preview = {
  username: string;
  tiktokCreatorId: string;
  totalRows: number;
  duplicateCount: number;
  newSessionCount: number;
  existingSessionCount: number;
  canConfirm: boolean;
  previewToken: string | null;
  expiresAt: number | null;
  sessions: {
    startTime: string;
    sourceStartTime: string;
    durationSeconds: number;
    diamonds: number;
    impressions: number;
    viewers: number;
  }[];
};

export default function SessionHtmlImport({
  creatorId,
  username,
}: {
  creatorId: string;
  username: string;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const lock = useRef(false);

  const [file, setFile] = useState<File | null>(null);
  const [timeZone, setTimeZone] = useState("America/Chicago");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [now, setNow] = useState(0);

  useEffect(() => {
    if (!preview?.expiresAt) return;
    const timer = window.setInterval(
      () => setNow(Date.now()), 1000
    );
    return () => window.clearInterval(timer);
  }, [preview?.expiresAt]);

  const remaining = preview?.expiresAt
    ? Math.max(0, Math.ceil((preview.expiresAt - now) / 1000))
    : 0;

  function resetPreview() {
    setPreview(null);
    setError("");
    setMessage("");
  }

  function selectFile(next: File | null) {
    resetPreview();
    setFile(null);

    if (!next) return;

    if (!/\.html?$/i.test(next.name)) {
      setError("Select an HTML or HTM report.");
      return;
    }

    if (next.size === 0 || next.size > 10 * 1024 * 1024) {
      setError("The report must be between 1 byte and 10 MB.");
      return;
    }

    setFile(next);
  }

  async function send(
    operation: "preview" | "confirm",
    selected: File,
    token?: string
  ) {
    const headers: Record<string, string> = {
      "Content-Type": "application/octet-stream",
      "x-backstage-operation": operation,
      "x-backstage-creator-id": creatorId,
      "x-backstage-filename": "live-sessions.html",
      "x-session-time-zone": timeZone,
    };

    if (token) {
      headers["x-backstage-preview-token"] = token;
    }

    const response = await fetch(
      "/api/staff/analytics/sessions",
      {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers,
        body: selected,
      }
    );

    const result = await response.json();

    if (!response.ok || result.success !== true) {
      throw new Error(
        result.error || "Unable to process session report."
      );
    }

    return result;
  }

  async function runPreview() {
    if (!file || lock.current) return;

    lock.current = true;
    setBusy(true);
    resetPreview();

    try {
      const result = await send("preview", file);
      const reviewed = result.preview as Preview;

      if (
        !reviewed ||
        reviewed.tiktokCreatorId !== creatorId ||
        reviewed.username !== username
      ) {
        throw new Error("Creator identity changed. Refresh the page.");
      }

      setNow(Date.now());
      setPreview(reviewed);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Preview failed.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function confirmImport() {
    if (
      !file ||
      !preview?.canConfirm ||
      !preview.previewToken ||
      !preview.expiresAt ||
      Date.now() >= preview.expiresAt ||
      lock.current
    ) return;

    if (!window.confirm(
      `Save ${preview.newSessionCount} new sessions for @${username}? Verify the source time zone before continuing.`
    )) return;

    lock.current = true;
    setBusy(true);
    setError("");
    setMessage("");

    try {
      const result = await send(
        "confirm", file, preview.previewToken
      );

      setMessage(
        `Saved ${result.saved.inserted} sessions. ` +
        `Skipped ${result.saved.duplicates} duplicates. ` +
        `Import reference: ${result.saved.importId}`
      );

      setFile(null);
      if (input.current) input.current.value = "";
      router.refresh();
    } catch (err) {
      setError(
        (err instanceof Error ? err.message : "Import failed.") +
        " Check saved sessions before retrying."
      );
    } finally {
      setPreview(null);
      lock.current = false;
      setBusy(false);
    }
  }

  const centralTime = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago",
    dateStyle: "short",
    timeStyle: "medium",
  });

  return (
    <section className="rounded-2xl border border-border bg-background p-6">
      <h2 className="text-xl font-bold">
        Import Individual Live Sessions
      </h2>

      <p className="mt-2 text-sm text-foreground-muted">
        Import individual stream history for @{username}.
        Official monthly and daily Backstage analytics
        will not be changed.
      </p>

      <div className="mt-5 space-y-5">

        <details className="rounded-xl border border-border p-4">
          <summary className="cursor-pointer text-sm font-bold">
            How to save individual Live sessions
          </summary>

          <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-foreground-muted">
            <li>Open the correct creator in TikTok Live Backstage.</li>
            <li>Navigate to the individual Live stream table.</li>
            <li>Enable all 16 columns for best compatibility. Replay status, End time and Live type are optional, but all analytics metrics and Start time must remain enabled.</li>
            <li>Display as many stream records as available.</li>
            <li>Wait for the table to finish loading.</li>
            <li>Press Ctrl+S and save as HTML.</li>
            <li>Upload the file below and verify its source time zone.</li>
            <li>Repeat for additional pages if needed.</li>
          </ol>
        </details>

        <label className="block text-sm font-bold">
          Source time zone
          <select
            value={timeZone}
            disabled={busy}
            onChange={e => {
              setTimeZone(e.target.value);
              resetPreview();
            }}
            className="mt-2 block w-full rounded-xl border border-border bg-background p-3"
          >
            <option value="America/Chicago">Central Time</option>
            <option value="America/New_York">Eastern Time</option>
            <option value="America/Denver">Mountain Time</option>
            <option value="America/Los_Angeles">Pacific Time</option>
            <option value="UTC">UTC</option>
          </select>
        </label>

        <p className="text-xs text-foreground-muted">
          Select the time zone used by the individual stream
          timestamps, not the monthly reporting period.
        </p>

        <div className="rounded-xl border-2 border-dashed border-border p-5">
          <label className="block text-sm font-bold">
            Select Live Stream HTML
            <input
              ref={input}
              type="file"
              accept=".html,.htm"
              disabled={busy}
              onChange={e => selectFile(e.target.files?.[0] ?? null)}
              className="mt-3 block w-full text-sm file:mr-4 file:rounded-lg file:border-0 file:bg-primary file:px-4 file:py-3 file:font-bold file:text-white"
            />
          </label>

          <p className="mt-3 text-xs text-foreground-muted">
            HTML or HTM. Maximum 10 MB.
          </p>

          {file && (
            <p className="mt-2 break-all text-sm font-medium">
              {file.name} ({(file.size / 1048576).toFixed(2)} MB)
            </p>
          )}
        </div>

        <button
          type="button"
          disabled={!file || busy}
          onClick={runPreview}
          className="rounded-xl bg-primary px-5 py-3 font-bold text-white disabled:opacity-40"
        >
          {busy ? "Processing..." : "Preview Individual Sessions"}
        </button>

        {error && (
          <p role="alert" className="text-sm text-red-500">
            {error}
          </p>
        )}

        {message && (
          <p role="status" className="break-words text-sm text-green-600">
            {message}
          </p>
        )}

        {preview && (
          <div className="space-y-5 rounded-xl border border-border p-4">

            <h3 className="text-lg font-bold">
              Session preview for @{preview.username}
            </h3>

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {[
                ["Rows detected", preview.totalRows],
                ["New sessions", preview.newSessionCount],
                ["Already saved", preview.existingSessionCount],
                ["Repeated rows", preview.duplicateCount],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl border border-border p-3">
                  <p className="text-xs text-foreground-muted">{label}</p>
                  <p className="mt-2 text-xl font-bold">{value.toLocaleString()}</p>
                </div>
              ))}
            </div>

            <div className="max-h-96 overflow-auto">
              <table className="w-full whitespace-nowrap text-left text-sm">
                <thead>
                  <tr>
                    {[
                      "Source start",
                      "Central Time",
                      "Duration (min)",
                      "Diamonds",
                      "Impressions",
                      "Viewers",
                    ].map(label => (
                      <th key={label} className="p-2">{label}</th>
                    ))}
                  </tr>
                </thead>

                <tbody>
                  {preview.sessions.map(s => (
                    <tr key={s.startTime} className="border-t border-border">
                      <td className="p-2">{s.sourceStartTime}</td>
                      <td className="p-2">{centralTime.format(new Date(s.startTime))}</td>
                      <td className="p-2">{(s.durationSeconds / 60).toFixed(1)}</td>
                      <td className="p-2">{s.diamonds.toLocaleString()}</td>
                      <td className="p-2">{s.impressions.toLocaleString()}</td>
                      <td className="p-2">{s.viewers.toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <p className="text-sm text-foreground-muted">
              Existing sessions will not be overwritten.
              Only stream records present in this file are imported.
            </p>

            {!preview.canConfirm && (
              <p className="text-sm text-foreground-muted">
                All detected sessions are already saved.
              </p>
            )}

            {preview.canConfirm && (
              <>
                <p className="text-sm text-foreground-muted">
                  {remaining > 0
                    ? `Confirmation expires in ${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, "0")}`
                    : "Preview expired. Preview again."}
                </p>

                <button
                  type="button"
                  disabled={busy || remaining === 0}
                  onClick={confirmImport}
                  className="rounded-xl bg-green-700 px-5 py-3 font-bold text-white disabled:opacity-40"
                >
                  Confirm &amp; Save {preview.newSessionCount} Sessions
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
