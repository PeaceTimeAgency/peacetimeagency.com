"use client";

import { useState, useRef } from "react";
import {
  previewRecruitingImportAction,
  confirmRecruitingImportAction,
} from "./actions";

type PreviewResponse = Extract<
  Awaited<ReturnType<typeof previewRecruitingImportAction>>,
  { success: true }
>;

export default function RecruitingImport({
  defaultStart,
  defaultEnd,
}: {
  defaultStart: string;
  defaultEnd: string;
}) {
  const [start, setStart] = useState(defaultStart);
  const [end, setEnd] = useState(defaultEnd);
  const [raw, setRaw] = useState("");
  const [result, setResult] = useState<PreviewResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const lock = useRef(false);

  function invalidate() {
    setResult(null);
    setError("");
    setMessage("");
  }

  async function preview() {
    if (lock.current) return;

    lock.current = true;
    setBusy(true);
    invalidate();

    try {
      const response = await previewRecruitingImportAction(
        raw, start, end
      );

      if (response.success) {
        setResult(response);
      } else {
        setError(response.error);
      }
    } catch {
      setError("Unable to preview recruiting report.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function confirm() {
    if (lock.current || !result?.preview.canConfirm) return;

    if (!window.confirm(
      `Import ${result.preview.matched.length} staff records for ${start} through ${end}? ${result.preview.unmatched.length} unmatched accounts will be skipped. Existing records for this exact period will be updated.`
    )) return;

    lock.current = true;
    setBusy(true);
    setError("");

    try {
      const response = await confirmRecruitingImportAction(
        raw, start, end, result.fingerprint
      );

      if (response.success) {
        setMessage(
          `Successfully saved ${response.savedRecords} staff recruiting records. Skipped ${result.preview.unmatched.length} unmatched accounts.`
        );
        setResult(null);
        setRaw("");
      } else {
        setError(response.error);
        setResult(null);
      }
    } catch {
      setError("Unable to confirm recruiting import.");
      setResult(null);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  const data = result?.preview;

  return (
    <section className="rounded-2xl border border-white/10 bg-[#11141d] p-6">
      <h2 className="text-xl font-semibold">
        Import Recruiting Report
      </h2>

      <p className="mt-2 text-sm text-gray-400">
        Copy the recruiting performance table from TikTok
        Backstage and paste it below. Select the same reporting
        dates used in Backstage.
      </p>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <label className="text-sm text-gray-400">
          Period Start
          <input
            type="date"
            value={start}
            disabled={busy}
            onChange={(e) => {
              setStart(e.target.value);
              invalidate();
            }}
            className="mt-2 block w-full rounded-lg border border-white/10 bg-black/20 p-3 text-white"
          />
        </label>

        <label className="text-sm text-gray-400">
          Period End
          <input
            type="date"
            value={end}
            disabled={busy}
            onChange={(e) => {
              setEnd(e.target.value);
              invalidate();
            }}
            className="mt-2 block w-full rounded-lg border border-white/10 bg-black/20 p-3 text-white"
          />
        </label>
      </div>

      <label className="mt-5 block text-sm text-gray-400">
        Backstage Recruiting Report
        <textarea
          value={raw}
          disabled={busy}
          maxLength={100000}
          rows={10}
          onChange={(e) => {
            setRaw(e.target.value);
            invalidate();
          }}
          placeholder="Paste the copied Backstage report here..."
          className="mt-2 w-full rounded-xl border border-white/10 bg-black/20 p-4 font-mono text-sm text-white"
        />
      </label>

      <button
        type="button"
        disabled={busy || !raw.trim() || !start || !end || start > end}
        onClick={preview}
        className="mt-4 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-black disabled:opacity-50"
      >
        {busy ? "Processing..." : "Preview Report"}
      </button>

      {error && (
        <p role="alert" className="mt-4 rounded-lg bg-red-500/10 p-3 text-sm text-red-400">
          {error}
        </p>
      )}

      {message && (
        <p role="status" className="mt-4 rounded-lg bg-green-500/10 p-3 text-sm text-green-400">
          {message}
        </p>
      )}

      {data && (
        <div className="mt-8 border-t border-white/10 pt-6">
          <h3 className="text-lg font-semibold">
            Import Preview
          </h3>

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ["Parsed", data.summary.parsedRows],
              ["Matched", data.summary.matchedRows],
              ["Unmatched", data.summary.unmatchedRows],
              ["Errors", data.summary.invalidRows],
            ].map(([label, value]) => (
              <div
                key={label}
                className="rounded-xl border border-white/10 bg-black/20 p-4"
              >
                <p className="text-xs text-gray-400">{label}</p>
                <p className="mt-2 text-2xl font-bold">{value}</p>
              </div>
            ))}
          </div>

          <div className="mt-5 overflow-x-auto">
            <table className="w-full whitespace-nowrap text-left text-sm">
              <thead className="border-b border-white/10 text-gray-400">
                <tr>
                  {[
                    "Staff",
                    "New Creators",
                    "Go Live Rate",
                    "Decline Rate",
                    "Expiration Rate",
                  ].map((heading) => (
                    <th key={heading} className="p-3 font-medium">
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {data.matched.map((row) => (
                  <tr key={row.staffId} className="border-b border-white/5">
                    <td className="p-3 font-medium">
                      {row.displayName}
                    </td>
                    <td className="p-3">{row.newCreators.value}</td>
                    <td className="p-3">{row.goLiveRate.value}%</td>
                    <td className="p-3">{row.declineRate.value}%</td>
                    <td className="p-3">{row.expirationRate.value}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {data.unmatched.length > 0 && (
            <div className="mt-5 rounded-xl border border-amber-500/20 bg-amber-500/10 p-4">
              <h4 className="font-semibold text-amber-400">
                Unmatched Backstage Accounts (Will Be Skipped)
              </h4>

              <p className="mt-2 text-sm text-gray-400">
                These accounts will be skipped during this import. Link them in Staff Management and import the report again to include their statistics.
              </p>

              {data.unmatched.map((row) => (
                <p key={row.email} className="mt-2 break-all text-sm">
                  {row.email}
                </p>
              ))}
            </div>
          )}

          {data.errors.length > 0 && (
            <div className="mt-5 rounded-xl bg-red-500/10 p-4 text-sm text-red-400">
              <h4 className="font-semibold">Report Errors</h4>
              {data.errors.map((item, i) => (
                <p key={i} className="mt-2">{item}</p>
              ))}
            </div>
          )}

          <p className="mt-5 text-sm text-gray-400">
            Existing records for this exact reporting period will
            be updated. Staff omitted from this report will retain
            their existing records.
          </p>

          <button
            type="button"
            disabled={busy || !data.canConfirm}
            onClick={confirm}
            className="mt-4 rounded-xl bg-green-600 px-5 py-3 text-sm font-semibold text-white disabled:opacity-40"
          >
            {busy ? "Processing..." : `Import ${data.matched.length} Matched Records`}
          </button>
        </div>
      )}
    </section>
  );
}
