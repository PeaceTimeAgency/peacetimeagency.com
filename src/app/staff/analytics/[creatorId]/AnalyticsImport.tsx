"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { previewStaffAnalyticsImportAction, confirmStaffAnalyticsImportAction } from "../import-actions";

type Preview = Awaited<ReturnType<typeof previewStaffAnalyticsImportAction>>;

export default function AnalyticsImport({ creatorId, username }: { creatorId: string; username: string }) {
  const router = useRouter();
  const [rawText, setRawText] = useState("");
  const [timeZone, setTimeZone] = useState("America/Chicago");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [now, setNow] = useState(0);
  const lock = useRef(false);
  useEffect(() => {
    if (!preview?.expiresAt) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [preview?.expiresAt]);
  const remaining = preview?.expiresAt ? Math.max(0, Math.ceil((preview.expiresAt - now) / 1000)) : 0;
  function clearPreview() { setPreview(null); setError(""); setMessage(""); }
  async function runPreview() {
    if (lock.current || !rawText.trim()) return;
    lock.current = true; setBusy(true); clearPreview();
    try {
      const result = await previewStaffAnalyticsImportAction(creatorId, rawText, timeZone);
      if (result.tiktokCreatorId !== creatorId || result.username !== username) throw new Error("Creator changed. Refresh the page.");
      setNow(Date.now()); setPreview(result);
    } catch { setError("Unable to preview. Check the pasted data, permissions and rate limits, then try again."); }
    finally { lock.current = false; setBusy(false); }
  }
  async function confirmImport() {
    if (lock.current || !preview?.canConfirm || !preview.previewToken || !preview.expiresAt || Date.now() >= preview.expiresAt) return;
    if (!window.confirm(`Save ${preview.newSessionCount} previewed new sessions for @${username}? Skip ${preview.errors.length} invalid rows? Verify that the copied data belongs to this creator.`)) return;
    lock.current = true; setBusy(true); setError(""); setMessage("");
    try {
      const result = await confirmStaffAnalyticsImportAction(creatorId, rawText, timeZone, preview.previewToken);
      setMessage(`Saved ${result.inserted.toLocaleString()} sessions. Skipped ${result.duplicates.toLocaleString()} duplicates and ${preview.errors.length.toLocaleString()} invalid rows. Import reference: ${result.importId}`);
      setRawText(""); router.refresh();
    } catch { setError("Import could not be confirmed. Check saved sessions before retrying, then preview again."); }
    finally { setPreview(null); lock.current = false; setBusy(false); }
  }
  return (
    <details className="rounded-2xl border border-border bg-background p-6">
      <summary className="cursor-pointer text-xl font-bold">Import TikTok Live Analytics</summary>
      <div className="mt-5 space-y-4">
        <div className="rounded-xl border border-border p-4">
          <p className="text-sm text-foreground-muted">Importing analytics for</p>
          <p className="break-words text-lg font-bold">@{username}</p>
          <p className="text-sm text-foreground-muted">Verify the Backstage creator before copying data. The pasted rows do not independently establish ownership.</p>
        </div>
        <label className="block text-sm font-semibold">Source time zone
          <select value={timeZone} disabled={busy} onChange={e => { setTimeZone(e.target.value); clearPreview(); }} className="mt-2 block w-full rounded-xl border border-border bg-background p-3">
            <option value="America/Chicago">Central Time</option><option value="America/New_York">Eastern Time</option><option value="America/Denver">Mountain Time</option><option value="America/Los_Angeles">Pacific Time</option><option value="UTC">UTC</option>
          </select>
        </label>
        <div className="rounded-xl border border-border p-4 text-sm text-foreground-muted">
          <p className="font-semibold text-foreground">Before copying analytics</p>
          <p className="mt-2">Open the individual Live streams table and enable all 16 columns for best compatibility.</p>
          <p className="mt-2">Replay status, End time and Live type may be disabled together if copying fails. Keep all analytics metrics and Start time enabled.</p>
          <p className="mt-2">Wait for the table to finish loading, copy the stream records and review the preview before saving.</p>
        </div>
        <label className="block text-sm font-semibold">TikTok Backstage analytics
          <textarea value={rawText} disabled={busy} maxLength={250000} onChange={e => { setRawText(e.target.value); clearPreview(); }} rows={8} placeholder="Paste Live analytics including the Start time column..." className="mt-2 block w-full rounded-xl border border-border bg-background p-3 font-mono text-sm" />
        </label>
        <p className="text-xs text-foreground-muted">Maximum 1,000 sessions per import. Existing sessions will not be overwritten.</p>
        <button type="button" disabled={busy || !rawText.trim()} onClick={runPreview} className="rounded-xl bg-primary px-5 py-3 font-bold text-white disabled:opacity-40">{busy ? "Processing..." : "Preview Import"}</button>
        {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
        {message && <p role="status" className="break-words text-sm text-green-600">{message}</p>}
        {preview && <div className="space-y-4 rounded-xl border border-border p-4">
          <h3 className="font-bold">Preview for @{preview.username}</h3>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[["Rows detected", preview.totalRows], ["New sessions", preview.newSessionCount], ["Already saved", preview.existingSessionCount], ["Repeated rows", preview.duplicateCount], ["Skipped invalid rows", preview.errors.length]].map(([label,value]) => <div key={label} className="rounded-xl border border-border p-3"><p className="text-xs text-foreground-muted">{label}</p><p className="text-xl font-bold">{value.toLocaleString()}</p></div>)}
          </div>
          {preview.exceedsSessionLimit && <p role="alert">Too many sessions. Split the import into smaller batches.</p>}
          {preview.errors.length > 0 && <p className="text-sm text-amber-500">Invalid rows listed below will be skipped. Review them before confirming.</p>}
          {preview.errors.length > 0 && <div className="max-h-48 overflow-auto text-sm text-amber-500">{preview.errors.map((item,i) => <p key={i}>Line {item.line}: {item.message}</p>)}</div>}
          {preview.sessions.length > 0 && <div className="max-h-80 overflow-auto"><table className="w-full whitespace-nowrap text-left text-sm"><thead><tr>{["Source start time","Duration (min)","Diamonds","Impressions","Viewers"].map(label => <th key={label} className="p-2">{label}</th>)}</tr></thead><tbody>{preview.sessions.map((s,i) => <tr key={`${s.startTime}:${i}`} className="border-t border-border"><td className="p-2">{s.sourceStartTime}</td><td className="p-2">{(s.durationSeconds/60).toFixed(1)}</td><td className="p-2">{s.diamonds.toLocaleString()}</td><td className="p-2">{s.impressions.toLocaleString()}</td><td className="p-2">{s.viewers.toLocaleString()}</td></tr>)}</tbody></table></div>}
          {preview.canConfirm && <p className="text-sm text-foreground-muted">{remaining > 0 ? `Confirmation expires in ${Math.floor(remaining/60)}:${String(remaining%60).padStart(2,"0")}` : "Preview expired. Preview again."}</p>}
          {!preview.canConfirm && <p className="text-sm text-foreground-muted">No confirmation available. Provide valid new sessions within the import limit.</p>}
          <button type="button" disabled={busy || !preview.canConfirm || !preview.previewToken || remaining === 0} onClick={confirmImport} className="rounded-xl bg-green-700 px-5 py-3 font-bold text-white disabled:opacity-40">Confirm &amp; Save {preview.newSessionCount} Sessions</button>
        </div>}
      </div>
    </details>
  );
}
