"use client";

import { useRef, useState } from "react";
import { previewBulkIdentityAction, confirmBulkIdentityBatchAction } from "../identity-actions";

type Row = { tiktokCreatorId: string; username: string; status: "approved" | "eligible" | "review" | "conflict" };
const labels = { approved: "Approved", eligible: "Eligible", review: "Manual review", conflict: "Conflict" };

export default function BulkIdentityApproval() {
  const [rows, setRows] = useState<Row[]>([]);
  const [rosterId, setRosterId] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [progress, setProgress] = useState({ done: 0, total: 0, approved: 0, skipped: 0 });
  const lock = useRef(false);
  const stop = useRef(false);
  const eligible = rows.filter(r => r.status === "eligible");
  const visible = rows.filter(r => (filter === "all" || r.status === filter) && r.username.toLowerCase().includes(search.toLowerCase().trim()));
  async function preview() {
    if (lock.current) return;
    lock.current = true; setBusy(true); setMessage(""); setRows([]); setSelected([]); setRosterId("");
    setProgress({ done: 0, total: 0, approved: 0, skipped: 0 });
    try {
      const result = await previewBulkIdentityAction();
      if (!result.success) { setMessage(result.error); return; }
      setRows(result.rows); setRosterId(result.rosterImportId);
    } catch { setMessage("Preview failed. Please try again."); }
    finally { lock.current = false; setBusy(false); }
  }
  async function approve() {
    if (lock.current || !rosterId || !selected.length) return;
    const ids = eligible.filter(r => selected.includes(r.tiktokCreatorId)).map(r => r.tiktokCreatorId);
    if (!ids.length || !window.confirm(`Approve ${ids.length} private creator identities? This does not activate accounts or send invitations.`)) return;
    lock.current = true; stop.current = false; setBusy(true); setMessage("");
    let done = 0, approved = 0, skipped = 0;
    setProgress({ done, total: ids.length, approved, skipped });
    try {
      for (let i = 0; i < ids.length && !stop.current; i += 10) {
        const result = await confirmBulkIdentityBatchAction(rosterId, ids.slice(i, i + 10));
        if (!result.success) { setMessage(result.error + " Earlier batches may have saved."); return; }
        const saved = new Set(result.results.filter(r => r.status === "approved").map(r => r.tiktokCreatorId));
        approved += result.approved; skipped += result.skipped; done += result.results.length;
        setRows(old => old.map(r => saved.has(r.tiktokCreatorId) ? { ...r, status: "approved" } : r));
        setProgress({ done, total: ids.length, approved, skipped });
      }
      setMessage(`${stop.current ? "Stopped after current batch." : "Processing finished."} ${approved} approved, ${skipped} skipped. Refresh preview before another approval.`);
    } catch { setMessage("Request interrupted. Some approvals may have saved. Refresh preview before retrying."); }
    finally { setRosterId(""); setSelected([]); lock.current = false; setBusy(false); }
  }
  const button = "rounded-xl border border-border px-4 py-3 text-sm font-bold disabled:opacity-40";
  return <section className="space-y-5 rounded-2xl border border-border bg-background p-5 sm:p-6">
    <p className="text-sm text-foreground-muted">Approve new private identities from the imported roster. Existing website matches require individual review. No accounts, invitations or public profiles are created.</p>
    <button className={button + " bg-primary text-white"} disabled={busy} onClick={preview}>{busy && !progress.total ? "Loading preview..." : "Preview / Refresh Identities"}</button>
    {message && <p role="status" className="rounded-xl border border-border p-3 text-sm">{message}</p>}
    {progress.total > 0 && <div aria-live="polite" className="space-y-2"><p className="text-sm">Processed {progress.done} / {progress.total} | Approved {progress.approved} | Skipped {progress.skipped}</p><progress className="w-full" value={progress.done} max={progress.total}/>{busy && <button className={button} onClick={() => { stop.current = true; setMessage("Stopping after current batch..."); }}>Stop after current batch</button>}</div>}
    {rows.length > 0 && <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{(Object.keys(labels) as Row["status"][]).map(status => <div key={status} className="rounded-xl border border-border p-4"><p className="text-sm text-foreground-muted">{labels[status]}</p><p className="text-2xl font-bold">{rows.filter(r => r.status === status).length}</p></div>)}</div>
      <div className="flex flex-wrap gap-2"><input aria-label="Search creators" placeholder="Search username" value={search} onChange={e => setSearch(e.target.value)} className="rounded-xl border border-border bg-background p-3"/><select aria-label="Filter identity status" value={filter} onChange={e => setFilter(e.target.value)} className="rounded-xl border border-border bg-background p-3"><option value="all">All statuses</option>{Object.entries(labels).map(([key,label]) => <option key={key} value={key}>{label}</option>)}</select></div>
      <div className="flex flex-wrap gap-2"><button className={button} disabled={busy || !rosterId} onClick={() => setSelected(eligible.map(r => r.tiktokCreatorId))}>Select all eligible ({eligible.length})</button><button className={button} disabled={busy} onClick={() => setSelected([])}>Clear selection</button><button className={button + " bg-primary text-white"} disabled={busy || !rosterId || !selected.length} onClick={approve}>Approve {selected.length} selected</button></div>
      <div className="max-h-[480px] overflow-auto rounded-xl border border-border"><table className="w-full text-left text-sm"><thead><tr><th className="p-3">Select</th><th className="p-3">Creator</th><th className="p-3">Status</th></tr></thead><tbody>{visible.map(r => <tr key={r.tiktokCreatorId} className="border-t border-border"><td className="p-3"><input type="checkbox" aria-label={`Select ${r.username}`} disabled={busy || !rosterId || r.status !== "eligible"} checked={selected.includes(r.tiktokCreatorId)} onChange={e => setSelected(old => e.target.checked ? [...old, r.tiktokCreatorId] : old.filter(id => id !== r.tiktokCreatorId))}/></td><td className="p-3">@{r.username}</td><td className="p-3">{labels[r.status]}</td></tr>)}</tbody></table></div>
    </>}
  </section>;
}
