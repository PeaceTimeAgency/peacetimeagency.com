
"use client";

import { useState } from "react";
import {
  BarChart3,
  Upload,
  Loader2,
  RefreshCcw,
  AlertCircle,
} from "lucide-react";

import {
  previewAnalyticsImportAction,
  importAnalyticsAction,
  getCreatorAnalyticsAction,
} from "@/app/admin/analytics-actions";

import type {
  LiveSession,
} from "@/lib/analytics/types";

interface AnalyticsCreator {
  id: string;
  name: string;
  handle: string;
}

interface Props {
  creators: AnalyticsCreator[];
}

type Preview = Awaited<
  ReturnType<typeof previewAnalyticsImportAction>
>;

export default function AnalyticsDashboard({
  creators,
}: Props) {
  const [creatorId, setCreatorId] = useState("");
  const [rawText, setRawText] = useState("");
  const [timeZone, setTimeZone] =
    useState("America/Chicago");

  const [sessions, setSessions] =
    useState<LiveSession[]>([]);

  const [preview, setPreview] =
    useState<Preview | null>(null);

  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const number = (value: number) =>
    value.toLocaleString("en-US");

  function clearPreview() {
    setPreview(null);
    setMessage("");
    setError("");
  }

  async function loadCreator(id: string) {
    setCreatorId(id);
    setSessions([]);
    setRawText("");
    clearPreview();

    if (!id) return;

    setBusy(true);

    try {
      const data =
        await getCreatorAnalyticsAction(id);

      setSessions(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load analytics."
      );
    } finally {
      setBusy(false);
    }
  }

  async function handlePreview() {
    clearPreview();
    setBusy(true);

    try {
      const result =
        await previewAnalyticsImportAction(
          creatorId,
          rawText,
          timeZone
        );

      setPreview(result);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to preview import."
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleImport() {
    if (
      !preview ||
      preview.errors.length > 0 ||
      preview.newSessionCount === 0
    ) {
      return;
    }

    setBusy(true);
    setError("");
    setMessage("");

    try {
      const result = await importAnalyticsAction(
        creatorId,
        rawText,
        timeZone
      );

      if (!result.success) {
        setError(
          result.error || "Import failed."
        );
        return;
      }

      setMessage(
        `Saved ${result.inserted} sessions. ` +
        `Skipped ${result.duplicates} duplicates.`
      );

      setPreview(null);
      setRawText("");

      try {
        const updated =
          await getCreatorAnalyticsAction(
            creatorId
          );

        setSessions(updated);
      } catch {
        setError(
          "Import saved, but the dashboard " +
          "could not refresh."
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Import failed. Check saved sessions before retrying."
      );
    } finally {
      setBusy(false);
    }
  }

  async function refreshSessions() {
    if (!creatorId) return;

    setBusy(true);
    setError("");

    try {
      setSessions(
        await getCreatorAnalyticsAction(
          creatorId
        )
      );
    } catch {
      setError("Unable to refresh analytics.");
    } finally {
      setBusy(false);
    }
  }

  const totals = sessions.reduce(
    (acc, session) => ({
      diamonds: acc.diamonds + session.diamonds,
      impressions:
        acc.impressions + session.impressions,
      viewers: acc.viewers + session.viewers,
      seconds:
        acc.seconds + session.durationSeconds,
      followers:
        acc.followers + session.newFollowers,
      gifters: acc.gifters + session.gifters,
    }),
    {
      diamonds: 0,
      impressions: 0,
      viewers: 0,
      seconds: 0,
      followers: 0,
      gifters: 0,
    }
  );

  const hours = totals.seconds / 3600;

  const conversion =
    totals.impressions > 0
      ? (
          (totals.viewers /
            totals.impressions) *
          100
        ).toFixed(2)
      : "0.00";

  const diamondsPerHour =
    hours > 0
      ? Math.round(totals.diamonds / hours)
      : 0;

  const metrics = [
    {
      label: "Total Diamonds",
      value: number(totals.diamonds),
    },
    {
      label: "Live Hours",
      value: hours.toFixed(1),
    },
    {
      label: "Impressions",
      value: number(totals.impressions),
    },
    {
      label: "New Followers",
      value: number(totals.followers),
    },
    {
      label: "Live Sessions",
      value: number(sessions.length),
    },
    {
      label: "Viewer / Impression Ratio",
      value: `${conversion}%`,
    },
    {
      label: "Diamonds / Hour",
      value: number(diamondsPerHour),
    },
    {
      label: "Session Gifter Total",
      value: number(totals.gifters),
    },
  ];

  return (
    <div className="p-6 md:p-8 space-y-6 overflow-auto">

      <div className="flex items-center gap-3">
        <BarChart3 className="w-7 h-7 text-primary" />

        <div>
          <h2 className="text-2xl font-black text-white">
            Creator Analytics
          </h2>

          <p className="text-sm text-white/40">
            Private TikTok Live performance data
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-3">

        <select
          value={creatorId}
          disabled={busy}
          onChange={(e) =>
            loadCreator(e.target.value)
          }
          className="flex-1 min-w-[220px] bg-[#10121F] border border-white/10 rounded-xl px-4 py-3 text-white"
        >
          <option value="">
            Select a creator
          </option>

          {[...creators]
            .sort((a, b) =>
              a.name.localeCompare(b.name)
            )
            .map((creator) => (
              <option
                key={creator.id}
                value={creator.id}
              >
                {creator.name} ({creator.handle})
              </option>
            ))}
        </select>

        <button
          onClick={refreshSessions}
          disabled={busy || !creatorId}
          className="px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white disabled:opacity-40"
        >
          <RefreshCcw
            className={`w-5 h-5 ${
              busy ? "animate-spin" : ""
            }`}
          />
        </button>
      </div>

      {error && (
        <div className="flex gap-3 bg-red-500/10 border border-red-500/20 rounded-xl p-4 text-red-400 text-sm">
          <AlertCircle className="w-5 h-5 shrink-0" />
          {error}
        </div>
      )}

      {message && (
        <div className="bg-green-500/10 border border-green-500/20 rounded-xl p-4 text-green-400 text-sm">
          {message}
        </div>
      )}

      {creatorId && (
        <>
          <p className="text-xs text-white/40 uppercase tracking-widest">
            All imported history
          </p>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {metrics.map((metric) => (
              <div
                key={metric.label}
                className="bg-white/5 border border-white/10 rounded-2xl p-4"
              >
                <p className="text-xs text-white/40 uppercase font-bold">
                  {metric.label}
                </p>

                <p className="text-2xl font-black text-white mt-2">
                  {metric.value}
                </p>
              </div>
            ))}
          </div>

          <section className="bg-white/5 border border-white/10 rounded-2xl p-5 space-y-4">

            <h3 className="flex items-center gap-2 text-lg font-bold text-white">
              <Upload className="w-5 h-5 text-primary" />
              Import TikTok Live Analytics
            </h3>

            <p className="text-sm text-white/40">
              Copy the creator's Live analytics
              from TikTok Backstage, including
              the Start time column.
              Multiple pages are supported.
            </p>

            <label className="block text-xs text-white/50 uppercase">
              Source time zone
            </label>

            <select
              value={timeZone}
              disabled={busy}
              onChange={(e) => {
                setTimeZone(e.target.value);
                clearPreview();
              }}
              className="w-full bg-[#10121F] border border-white/10 rounded-xl p-3 text-white"
            >
              <option value="America/Chicago">
                Central Time
              </option>
              <option value="America/New_York">
                Eastern Time
              </option>
              <option value="America/Denver">
                Mountain Time
              </option>
              <option value="America/Los_Angeles">
                Pacific Time
              </option>
              <option value="UTC">
                UTC
              </option>
            </select>

            <textarea
              value={rawText}
              disabled={busy}
              onChange={(e) => {
                setRawText(e.target.value);
                clearPreview();
              }}
              placeholder="Paste TikTok analytics here..."
              rows={8}
              className="w-full bg-black/30 border border-white/10 rounded-xl p-4 text-white font-mono text-sm resize-y"
            />

            <div className="flex flex-wrap gap-3">

              <button
                onClick={handlePreview}
                disabled={busy || !rawText.trim()}
                className="bg-primary text-white rounded-xl px-5 py-3 font-bold disabled:opacity-40"
              >
                Preview Import
              </button>

              <button
                onClick={handleImport}
                disabled={
                  busy ||
                  !preview ||
                  preview.errors.length > 0 ||
                  preview.newSessionCount === 0
                }
                className="bg-green-600 text-white rounded-xl px-5 py-3 font-bold disabled:opacity-40"
              >
                Save Sessions
              </button>

              {busy && (
                <Loader2 className="w-6 h-6 animate-spin text-white self-center" />
              )}
            </div>

            {preview && (
              <div className="bg-black/30 border border-white/10 rounded-xl p-4 space-y-2 text-sm text-white">

                <p>
                  Rows detected: {preview.totalRows}
                </p>

                <p className="text-green-400">
                  New sessions: {preview.newSessionCount}
                </p>

                <p>
                  Already saved: {preview.existingSessionCount}
                </p>

                <p>
                  Repeated rows: {preview.duplicateCount}
                </p>

                <p>
                  Errors: {preview.errors.length}
                </p>

                {preview.sessions.length > 0 && (
                  <div className="text-xs text-white/60 space-y-1">
                    <p>First parsed session:</p>
                    <p>
                      {preview.sessions[0].sourceStartTime}
                    </p>
                    <p>
                      {number(preview.sessions[0].diamonds)}
                      {" diamonds"}
                    </p>
                    <p>
                      {number(preview.sessions[0].impressions)}
                      {" impressions"}
                    </p>
                  </div>
                )}

                {preview.errors.map((item, index) => (
                  <p
                    key={index}
                    className="text-red-400"
                  >
                    Line {item.line}: {item.message}
                  </p>
                ))}
              </div>
            )}
          </section>

          <section className="bg-white/5 border border-white/10 rounded-2xl p-5">

            <h3 className="text-lg font-bold text-white mb-4">
              Historical Live Sessions
            </h3>

            {sessions.length === 0 ? (
              <p className="text-white/40 text-sm">
                No imported sessions loaded.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left text-white/70 whitespace-nowrap">

                  <thead className="text-xs uppercase text-white/40 border-b border-white/10">
                    <tr>
                      {[
                        "Start Time",
                        "Duration",
                        "Diamonds",
                        "Impressions",
                        "Viewers",
                        "PCU",
                        "ACU",
                        "Avg Watch",
                        "Followers",
                        "Gifters",
                      ].map((heading) => (
                        <th
                          key={heading}
                          className="p-3"
                        >
                          {heading}
                        </th>
                      ))}
                    </tr>
                  </thead>

                  <tbody>
                    {sessions.map((session) => (
                      <tr
                        key={session.id}
                        className="border-b border-white/5 hover:bg-white/5"
                      >
                        <td className="p-3">
                          {session.sourceStartTime}
                          <span className="block text-[10px] text-white/40">
                            {session.sourceTimeZone}
                          </span>
                        </td>

                        <td className="p-3">
                          {(session.durationSeconds / 3600).toFixed(2)}h
                        </td>

                        <td className="p-3 text-white font-bold">
                          {number(session.diamonds)}
                        </td>

                        <td className="p-3">
                          {number(session.impressions)}
                        </td>

                        <td className="p-3">
                          {number(session.viewers)}
                        </td>

                        <td className="p-3">
                          {session.peakConcurrentViewers}
                        </td>

                        <td className="p-3">
                          {session.averageConcurrentViewers}
                        </td>

                        <td className="p-3">
                          {session.averageWatchSeconds}s
                        </td>

                        <td className="p-3">
                          {session.newFollowers}
                        </td>

                        <td className="p-3">
                          {session.gifters}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
