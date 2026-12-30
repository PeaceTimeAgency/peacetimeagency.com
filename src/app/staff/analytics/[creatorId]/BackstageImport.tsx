"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type {
  previewStaffBackstageImport,
  confirmStaffBackstageImport
} from "@/lib/staff/backstage-workflow";

type Preview = Awaited<
  ReturnType<typeof previewStaffBackstageImport>
>;

type Saved = Awaited<
  ReturnType<typeof confirmStaffBackstageImport>
>;

const MAX_BYTES = 10 * 1024 * 1024;

type MonthlySnapshot = Preview["monthly"]["overview"];

const monthlyLabels: Record<string, string> = {
  diamonds: "Diamonds",
  validLiveDays: "Valid Live Days",
  averageWatchSeconds: "Average Watch Duration",
  durationSeconds: "Live Duration",
  liveStreams: "Live Streams",
  newFollowers: "New Followers",
  tapThroughRate: "Tap-through Rate",
  giftingRate: "Gifting Rate",
  "trafficSources.liveFeed": "Live Feed Traffic",
  "trafficSources.forYouFeed": "For You Feed Traffic",
  "trafficSources.following": "Following Traffic",
  "trafficSources.share": "Share Traffic",
  "trafficSources.other": "Other Traffic",
  comparisonPeriod: "Comparison Period"
};

function monthlyCorrectionValue(
  snapshot: MonthlySnapshot,
  field: string
): string {
  if (field === "comparisonPeriod") {
    return snapshot.previousPeriodStart &&
      snapshot.previousPeriodEnd
      ? `${snapshot.previousPeriodStart} through ${snapshot.previousPeriodEnd}`
      : "Unavailable";
  }

  if (field.startsWith("trafficSources.")) {
    const key = field.split(".")[1] as
      keyof MonthlySnapshot["trafficSources"];

    const value = snapshot.trafficSources[key];

    return value == null ? "Unavailable" : `${value}%`;
  }

  const value = snapshot[field as keyof MonthlySnapshot];

  if (
    value &&
    typeof value === "object" &&
    "displayValue" in value
  ) {
    const current = value.displayValue ?? "Unavailable";
    const previous = value.previousDisplayValue ?? "Unavailable";
    const change = value.changePercent === null
      ? "Unavailable"
      : `${value.changePercent}%`;

    return [
      `Current: ${current}${value.approximate ? " (rounded)" : ""}`,
      `Comparison: ${previous}${value.previousApproximate ? " (rounded)" : ""}`,
      `Change: ${change}`
    ].join(" | ");
  }

  return "Unavailable";
}

function Metric({
  label,
  value
}: {
  label: string;
  value: string | number;
}) {
  return (
    <div className="rounded-xl border border-border p-4">
      <p className="text-xs text-foreground-muted">{label}</p>
      <p className="mt-2 text-xl font-black">{value}</p>
    </div>
  );
}

export default function BackstageImport({
  creatorId,
  username
}: {
  creatorId: string;
  username: string;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const lock = useRef(false);

  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  const [approved, setApproved] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [now, setNow] = useState(0);

  useEffect(() => {
    if (!preview) return;

    const timer = window.setInterval(
      () => setNow(Date.now()), 1000
    );

    return () => window.clearInterval(timer);
  }, [preview]);

  const remaining = preview
    ? Math.max(0, Math.ceil((preview.expiresAt - now) / 1000))
    : 0;

  function selectFile(next: File | null) {
    setPreview(null);
    setApproved(false);
    setError("");
    setMessage("");
    setFile(null);

    if (!next) return;

    if (!/\.html?$/i.test(next.name)) {
      setError("Select an HTML or HTM Backstage report.");
      return;
    }

    if (next.size === 0 || next.size > MAX_BYTES) {
      setError("The report must be between 1 byte and 10 MB.");
      return;
    }

    setFile(next);
  }

  async function send(
    operation: "preview" | "confirm",
    selected: File,
    reviewed?: Preview
  ) {
    const headers: Record<string, string> = {
      "Content-Type": "application/octet-stream",
      "x-backstage-operation": operation,
      "x-backstage-creator-id": creatorId,
      "x-backstage-filename": "backstage-report.html"
    };

    if (reviewed) {
      headers["x-backstage-preview-token"] = reviewed.previewToken;
      headers["x-backstage-revision"] = String(reviewed.revision);
      headers["x-backstage-approve-corrections"] = String(approved);
    }

    const response = await fetch(
      "/api/staff/analytics/backstage",
      {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers,
        body: selected
      }
    );

    const result = await response.json();

    if (!response.ok || result.success !== true) {
      throw new Error(
        typeof result.error === "string"
          ? result.error
          : "Unable to process the report."
      );
    }

    return result;
  }

  async function runPreview() {
    if (!file || lock.current) return;

    lock.current = true;
    setBusy(true);
    setPreview(null);
    setApproved(false);
    setError("");
    setMessage("");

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
      setError(
        err instanceof Error
          ? err.message
          : "Unable to preview report."
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function confirmImport() {
    if (
      !file ||
      !preview ||
      lock.current ||
      Date.now() >= preview.expiresAt ||
      (preview.requiresConfirmation && !approved)
    ) return;

    lock.current = true;
    setBusy(true);
    setError("");
    setMessage("");

    try {
      const result = await send("confirm", file, preview);
      const saved = result.saved as Saved;

      setMessage(
        saved.status === "unchanged"
          ? "Report reviewed. All analytics were already saved."
          : "Backstage analytics saved successfully."
      );

      setFile(null);
      if (input.current) input.current.value = "";
      router.refresh();

    } catch (err) {
      setError(
        (err instanceof Error ? err.message : "Import failed.") +
        " Refresh and check saved analytics before retrying."
      );
    } finally {
      setPreview(null);
      setApproved(false);
      lock.current = false;
      setBusy(false);
    }
  }

  const overview = preview?.monthly.overview;

  return (
    <section className="rounded-2xl border border-border bg-background p-6">
      <h2 className="text-xl font-bold">
        Import Backstage Analytics
      </h2>

      <p className="mt-2 text-sm text-foreground-muted">
        Import monthly performance and daily history for @{username}.
      </p>

      <div className="mt-5 space-y-5">

        <details className="rounded-xl border border-border p-4">
          <summary className="cursor-pointer text-sm font-bold">
            How to save a Backstage report
          </summary>

          <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-foreground-muted">
            <li>Open the correct creator in TikTok Live Backstage.</li>
            <li>Select a reporting period within one calendar month. Start on the first day whenever available. Partial-month reports are supported.</li>
            <li>Use UTC+00:00 and turn off Display match data only.</li>
            <li>Wait for all analytics and daily performance tables to finish loading before saving the HTML file.</li>
            <li>Press Ctrl+S and save as HTML.</li>
            <li>Upload the saved HTML or HTM file below.</li>
          </ol>

          <p className="mt-3 text-xs text-foreground-muted">
            No additional historical exports are required.
            Daily history accumulates with future imports.
          </p>
        </details>

        <div className="rounded-xl border-2 border-dashed border-border p-5">
          <label className="block text-sm font-bold">
            Select Backstage report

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
          {busy ? "Processing..." : "Preview Backstage Report"}
        </button>

        {error && (
          <p role="alert" className="text-sm text-red-500">
            {error}
          </p>
        )}

        {message && (
          <p role="status" className="text-sm text-green-600">
            {message}
          </p>
        )}

        {preview && overview && (
          <div className="space-y-5 rounded-xl border border-border p-4 sm:p-5">

            <div>
              <h3 className="text-lg font-bold">
                Report preview for @{preview.username}
              </h3>
              <p className="mt-1 text-sm text-foreground-muted">
                {overview.periodStart} through {overview.periodEnd} | UTC
              </p>
              <p className="mt-2 text-xs text-green-600">
                Report username matches selected creator.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Metric label="Diamonds" value={overview.diamonds.displayValue ?? "—"} />
              <Metric label="Valid Live Days" value={overview.validLiveDays.displayValue ?? "—"} />
              <Metric label="Live Duration" value={overview.durationSeconds.displayValue ?? "—"} />
              <Metric label="Avg. Watch Duration" value={overview.averageWatchSeconds.displayValue ?? "—"} />
              <Metric label="Live Streams" value={overview.liveStreams.displayValue ?? "—"} />
              <Metric label="New Followers" value={overview.newFollowers.displayValue ?? "—"} />
              <Metric label="Tap-through Rate" value={overview.tapThroughRate.displayValue ?? "—"} />
              <Metric label="Gifting Rate" value={overview.giftingRate.displayValue ?? "—"} />
            </div>

            <div className="rounded-xl border border-border p-4">
              <div className="flex flex-wrap justify-between gap-2">
                <h4 className="font-bold">Daily History Coverage</h4>
                <span className="text-sm font-bold">
                  {preview.coverage.availableDays} / {preview.coverage.reportingDays} days
                </span>
              </div>

              <progress
                aria-label="Daily history coverage"
                value={preview.coverage.availableDays}
                max={preview.coverage.reportingDays}
                className="mt-3 h-3 w-full accent-green-600"
              />

              <p className="mt-2 text-xs text-foreground-muted">
                Missing dates are unavailable, not zero activity.
                Monthly totals come directly from Backstage.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Metric label="New Daily Records" value={preview.daily.inserted} />
              <Metric label="Updated Records" value={preview.daily.updated} />
              <Metric label="Unchanged Records" value={preview.daily.unchanged} />
              <Metric label="Monthly Snapshot" value={preview.monthly.action} />
            </div>

            {preview.warnings.length > 0 && (
              <div className="space-y-2 rounded-xl border border-amber-500/30 p-4 text-sm text-amber-500">
                {preview.warnings.map((warning, i) => (
                  <p key={i}>{warning}</p>
                ))}
              </div>
            )}

            {preview.requiresConfirmation && (
              <div className="space-y-3 rounded-xl border border-amber-500/40 p-4">
                <h4 className="font-bold text-amber-500">
                  Review Analytics Corrections
                </h4>

                {preview.daily.corrections.map(correction => (
                  <div key={correction.date} className="text-sm">
                    <p className="font-semibold">{correction.date}</p>
                    {correction.changes.map(change => (
                      <p key={change.field} className="text-foreground-muted">
                        {change.field}: {change.previous ?? "Unavailable"} → {change.incoming}
                      </p>
                    ))}
                  </div>
                ))}

                {preview.monthly.previousOverview && (
                  <div className="space-y-3">
                    <h5 className="font-semibold">
                      Monthly Snapshot Corrections
                    </h5>

                    {preview.monthly.changedFields.map(field => (
                      <div
                        key={field}
                        className="rounded-lg border border-border p-3 text-sm"
                      >
                        <p className="font-bold">
                          {monthlyLabels[field] ?? field}
                        </p>

                        <p className="mt-2 text-foreground-muted">
                          Stored: {monthlyCorrectionValue(
                            preview.monthly.previousOverview!,
                            field
                          )}
                        </p>

                        <p className="mt-2">
                          Replacement: {monthlyCorrectionValue(
                            preview.monthly.overview,
                            field
                          )}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                <label className="flex items-start gap-3 text-sm font-semibold">
                  <input
                    type="checkbox"
                    checked={approved}
                    disabled={busy}
                    onChange={e => setApproved(e.target.checked)}
                    className="mt-1"
                  />
                  I reviewed and approve the listed analytics corrections.
                </label>
              </div>
            )}

            {!preview.hasChanges && (
              <p className="text-sm text-foreground-muted">
                No new or changed analytics were detected.
              </p>
            )}

            <p className="text-sm text-foreground-muted">
              {remaining > 0
                ? `Confirmation expires in ${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, "0")}`
                : "Preview expired. Preview the report again."}
            </p>

            <button
              type="button"
              onClick={confirmImport}
              disabled={
                busy ||
                remaining === 0 ||
                (preview.requiresConfirmation && !approved)
              }
              className="rounded-xl bg-green-700 px-5 py-3 font-bold text-white disabled:opacity-40"
            >
              {busy
                ? "Saving..."
                : preview.hasChanges
                  ? "Confirm & Save Analytics"
                  : "Confirm Report Review"}
            </button>

          </div>
        )}
      </div>
    </section>
  );
}
