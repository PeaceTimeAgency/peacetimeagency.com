"use client";

import { useEffect, useRef, useState } from "react";
import {
  FileSpreadsheet,
  Upload,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Users,
} from "lucide-react";

import type { AgencyRosterCreator, AgencyRosterSnapshot } from "@/lib/roster/types";
import { approveRosterIdentityAction, getRosterAccountStatusAction, generateRosterInvitationAction, revokeRosterInvitationAction, generateRosterPasswordResetAction, revokeRosterPasswordResetAction, setRosterCreatorAccessAction } from "@/app/admin/invitation-actions";
import { getAgencyRosterAction } from "@/app/admin/roster-actions";

type ImportIssue = {
  row: number;
  field: string;
  message: string;
};

type RosterPreview = {
  success: true;
  fileHash: string;
  previewToken: string | null;
  canConfirm: boolean;
  exportedAt: string;
  creatorCount: number;
  existingCreatorCount: number;
  newCreatorCount: number;
  missingCreatorCount: number;
  unassignedCreatorCount: number;
  managerCount: number;
  isNewerExport: boolean;
  creators: AgencyRosterCreator[];
  missingCreators: AgencyRosterCreator[];
  warnings: ImportIssue[];
};

const MAX_FILE_SIZE = 5 * 1024 * 1024;

export default function RosterDashboard() {
  const [stored, setStored] = useState<AgencyRosterSnapshot | null>(null);
  const [accountStatus, setAccountStatus] = useState<{ importId: string; statuses: Record<string, string>; candidates: Record<string, string | null> } | null>(null);
  const [issued, setIssued] = useState<{username: string; url: string; expiresAt: number} | null>(null);
  const [recovery, setRecovery] = useState<{ username: string; url: string; expiresAt: number } | null>(null);
  const [approving, setApproving] = useState(false);
  const [approvalMessage, setApprovalMessage] = useState("");
  const [accountError, setAccountError] = useState(false);
  const [reading, setReading] = useState(true);
  const [readError, setReadError] = useState("");
  const [reload, setReload] = useState(0);
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [savedCount, setSavedCount] = useState<number | null>(null);
  const [expired, setExpired] = useState(false);
  const [approveRemovals, setApproveRemovals] = useState(false);
  const busy = useRef(false);
  const [preview, setPreview] =
    useState<RosterPreview | null>(null);

  const [error, setError] = useState("");
  const [issues, setIssues] =
    useState<ImportIssue[]>([]);

  const [search, setSearch] = useState("");
  const [groupFilter, setGroupFilter] = useState("");
  const [managerFilter, setManagerFilter] =
    useState("");

  useEffect(() => {
    let active = true;
    getAgencyRosterAction()
      .then((result) => {
        if (!active) return;
        if (result.success) {
          setStored(result.roster);
          setReadError("");
        } else {
          setStored(null);
          setReadError(result.error);
        }
      })
      .catch(() => {
        if (active) {
          setStored(null);
          setReadError("Unable to load the saved roster.");
        }
      })
      .finally(() => {
        if (active) setReading(false);
      });
    return () => { active = false; };
  }, [reload]);

  useEffect(() => {
    if (!stored?.importId) return;
    let active = true;
    setAccountStatus(null);
    setAccountError(false);
    getRosterAccountStatusAction().then((result) => {
      if (!active) return;
      if (!result.success || result.rosterImportId !== stored.importId) {
        setAccountError(true);
        return;
      }
      setAccountStatus({ importId: result.rosterImportId, statuses: Object.fromEntries(result.statuses.map((item) => [item.tiktokCreatorId, item.status])), candidates: Object.fromEntries(result.statuses.map(item => [item.tiktokCreatorId, item.candidateInternalId])) });
    }).catch(() => { if (active) setAccountError(true); });
    return () => { active = false; };
  }, [stored?.importId, reload]);

  useEffect(() => {
    if (!preview?.previewToken) return;
    const timer = window.setTimeout(() => setExpired(true), 14 * 60 * 1000);
    return () => window.clearTimeout(timer);
  }, [preview]);

  async function approveIdentity(creator: AgencyRosterCreator) {
    if (!stored || preview || approving || busy.current || accountStatus?.importId !== stored.importId) return;
    const status = accountStatus.statuses[creator.tiktokCreatorId];
    const internalId = accountStatus.candidates[creator.tiktokCreatorId];
    if (status === "Identity approved" || (status !== "Not linked" && !internalId)) return;
    if (!window.confirm(internalId ? `Confirm you have verified @${creator.username} belongs to existing account ${internalId}. This permanently links the identities.` : `Confirm @${creator.username} has no existing account, including under an old username. Create a private identity?`)) return;
    setApproving(true);
    setApprovalMessage("");
    try {
      const result = await approveRosterIdentityAction({tiktokCreatorId: creator.tiktokCreatorId, rosterImportId: stored.importId, internalId: internalId ?? null});
      setApprovalMessage(result.success ? "Identity approved." : result.error);
      setAccountStatus(null);
      setReload(n => n + 1);
    } catch { setApprovalMessage("Unable to verify approval. Refresh before retrying."); }
    finally { setApproving(false); }
  }

  async function manageInvitation(creator: AgencyRosterCreator, revoke = false) {
    if (!stored || preview || approving || busy.current || accountStatus?.importId !== stored.importId) return;
    const status = accountStatus.statuses[creator.tiktokCreatorId];
    if (status !== "Invitation pending" && (revoke || status !== "Identity approved")) return;
    if (!window.confirm(`${revoke ? "Revoke invitation for" : status === "Invitation pending" ? "Replace existing invitation for" : "Generate invitation for"} @${creator.username}?`)) return;
    setApproving(true);
    busy.current = true;
    setIssued(null);
    setRecovery(null);
    setApprovalMessage("");
    try {
      if (revoke) {
        const result = await revokeRosterInvitationAction(creator.tiktokCreatorId, stored.importId);
        setApprovalMessage(result.success ? "Invitation revoked." : result.error);
      } else {
        const result = await generateRosterInvitationAction(creator.tiktokCreatorId, stored.importId);
        if (result.success) {
          setIssued({username: creator.username, url: result.invitationUrl, expiresAt: result.expiresAt});
          setApprovalMessage("Invitation generated.");
        } else setApprovalMessage(result.error);
      }
    } catch { setApprovalMessage("Invitation result unavailable. Refresh before retrying."); }
    finally {
      setAccountStatus(null);
      setReload(n => n + 1);
      busy.current = false;
      setApproving(false);
    }
  }

  useEffect(() => {
    if (!recovery) return;
    const timer = window.setTimeout(() => setRecovery(null), Math.max(0, recovery.expiresAt - Date.now()));
    return () => window.clearTimeout(timer);
  }, [recovery]);

  async function manageRecovery(creator: AgencyRosterCreator, revoke = false) {
    if (!stored || preview || approving || busy.current || accountStatus?.importId !== stored.importId || accountStatus.statuses[creator.tiktokCreatorId] !== "Activated") return;
    if (!window.confirm(revoke ? `Revoke any unused recovery link for @${creator.username}?` : `Generate a password recovery link for @${creator.username}? This replaces any previous recovery link. Share only with the verified creator.`)) return;
    busy.current = true;
    setApproving(true);
    setIssued(null);
    setRecovery(null);
    setApprovalMessage("");
    try {
      if (revoke) {
        const result = await revokeRosterPasswordResetAction(creator.tiktokCreatorId, stored.importId);
        setApprovalMessage(result.success ? `Recovery link revoked for @${creator.username}.` : result.error);
      } else {
        const result = await generateRosterPasswordResetAction(creator.tiktokCreatorId, stored.importId);
        if (result.success) {
          setRecovery({ username: creator.username, url: result.recoveryUrl, expiresAt: result.expiresAt });
          setApprovalMessage("Recovery link generated. See the private link above the roster.");
        } else setApprovalMessage(result.error);
      }
    } catch {
      setApprovalMessage("Recovery request result unavailable. Verify before retrying.");
    } finally {
      busy.current = false;
      setApproving(false);
    }
  }

  async function manageAccess(creator: AgencyRosterCreator, status: "active" | "suspended" | "removed") {
    if (!stored || preview || approving || busy.current || accountError || accountStatus?.importId !== stored.importId) return;
    const current = accountStatus.statuses[creator.tiktokCreatorId];
    if (status === "active" ? !["Suspended", "Access removed"].includes(current) : status === "suspended" ? current !== "Activated" : !["Activated", "Suspended"].includes(current)) return;
    const action = status === "active" ? (current === "Access removed" ? "Reauthorize access" : "Restore access") : status === "suspended" ? "Suspend access" : "Remove access";
    if (!window.confirm(`${action} for @${creator.username}? ${status === "active" ? "This allows login with existing credentials." : "This blocks portal access and invalidates existing sessions and recovery links."} Historical analytics will be retained.`)) return;
    busy.current = true;
    setApproving(true);
    setIssued(null);
    setRecovery(null);
    setApprovalMessage("");
    try {
      const result = await setRosterCreatorAccessAction(creator.tiktokCreatorId, stored.importId, status);
      setApprovalMessage(result.success ? `Access status updated for @${creator.username}.` : result.error);
    } catch {
      setApprovalMessage("Access change result unavailable. Verify account status before retrying.");
    } finally {
      setAccountStatus(null);
      setReload(n => n + 1);
      busy.current = false;
      setApproving(false);
    }
  }

  function selectFile(selected: File | null) {
    if (busy.current) return;
    setApproveRemovals(false);
    setIssued(null);
    setRecovery(null);
    setSavedCount(null);
    setExpired(false);
    setFile(null);
    if (!selected) {
      const input = document.getElementById("roster-file") as HTMLInputElement | null;
      if (input) input.value = "";
    }
    setPreview(null);
    setError("");
    setIssues([]);
    setSearch("");
    setManagerFilter("");
    setGroupFilter("");

    if (!selected) return;

    if (!selected.name.toLowerCase().endsWith(".xlsx")) {
      setError("Please select an XLSX spreadsheet.");
      return;
    }

    if (
      selected.size === 0 ||
      selected.size > MAX_FILE_SIZE
    ) {
      setError("Spreadsheet must be under 5 MB.");
      return;
    }

    setFile(selected);
  }

  async function previewRoster() {
    if (!file || busy.current) return;
    setApproveRemovals(false);
    busy.current = true;
    setSavedCount(null);
    setExpired(false);

    setLoading(true);
    setPreview(null);
    setError("");
    setIssues([]);
    setSearch("");
    setManagerFilter("");
    setGroupFilter("");

    try {
      const response = await fetch(
        "/api/admin/roster/preview",
        {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
          headers: {
            "Content-Type": "application/octet-stream",
            "X-Roster-Filename": encodeURIComponent(file.name),
          },
          body: file,
        }
      );

      const data = await response.json();

      if (!response.ok || data.success !== true) {
        setError(
          data.error || "Unable to preview spreadsheet."
        );

        setIssues([
          ...(Array.isArray(data.errors)
            ? data.errors
            : []),
          ...(Array.isArray(data.warnings)
            ? data.warnings
            : []),
        ]);

        return;
      }

      setPreview(data);
    } catch {
      setError(
        "Unable to connect to the roster service."
      );
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }

  async function confirmRoster() {
    if (!file || !preview?.previewToken || !preview.canConfirm ||
        !preview.isNewerExport || (preview.missingCreatorCount > 0 && !approveRemovals) ||
        expired || savedCount !== null || busy.current) return;

    if (!window.confirm(
      `Save ${preview.creatorCount} creator records to the private agency roster? ` +
      `Review all warnings before continuing. ${preview.warnings.length} warning(s).` +
      (preview.missingCreatorCount > 0
        ? ` This removes ${preview.missingCreatorCount} missing creator(s) from the active roster.`
        : "")
    )) return;

    busy.current = true;
    setImporting(true);
    setError("");
    setIssues([]);
    try {
      const response = await fetch("/api/admin/roster/preview", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: {
          "Content-Type": "application/octet-stream",
          "X-Roster-Filename": encodeURIComponent(file.name),
          "X-Roster-Operation": "confirm",
          "X-Roster-Preview-Token": preview.previewToken,
          "X-Roster-Approve-Removals": String(approveRemovals),
        },
        body: file,
      });
      const data = await response.json();
      if (!response.ok || data.success !== true ||
          data.roster?.creatorCount !== preview.creatorCount) {
        setError(data.error || "Import could not be verified. Preview again to check the stored roster.");
        setIssues([
          ...(Array.isArray(data.errors) ? data.errors : []),
          ...(Array.isArray(data.warnings) ? data.warnings : []),
        ]);
        setExpired(true);
        return;
      }
      setSavedCount(data.roster.creatorCount);
      setStored(data.roster);
      setReadError("");
      setPreview(null);
    } catch {
      setError("Import result could not be verified. Preview again to check whether the roster was saved.");
      setExpired(true);
    } finally {
      busy.current = false;
      setImporting(false);
    }
  }

  const displayedCreators = preview?.creators ?? stored?.creators ?? [];
  const managers = new Map<string, number>();
  const groups = new Map<string, number>();
  const groupName = (creator: AgencyRosterCreator) =>
    creator.group?.trim() || "Unassigned group";

  for (const creator of displayedCreators) {
    const group = groupName(creator);
    groups.set(group, (groups.get(group) ?? 0) + 1);
  }

  const groupEntries = Array.from(groups.entries()).sort(
    (a, b) => a[0].localeCompare(b[0])
  );

  for (const creator of displayedCreators) {
    const manager =
      creator.managerIdentity || "Unassigned";

    managers.set(
      manager,
      (managers.get(manager) ?? 0) + 1
    );
  }

  const filteredCreators =
    displayedCreators.filter((creator) => {
      const manager =
        creator.managerIdentity || "Unassigned";

      return (
        creator.username.includes(
          search.trim().toLowerCase().replace(/^@/, "")
        ) &&
        (!groupFilter || groupName(creator) === groupFilter) &&
        (!managerFilter || manager === managerFilter)
      );
    }) ?? [];

  const formatNumber = (value: number | null) =>
    value === null ? "—" : value.toLocaleString();

  return (
    <div className="p-4 md:p-8 space-y-8 text-white">
      <div className="flex items-center gap-4">
        <div className="p-3 rounded-2xl bg-primary/10 border border-primary/20">
          <FileSpreadsheet className="w-7 h-7 text-primary" />
        </div>

        <div>
          <h2 className="text-2xl font-black">
            Agency Roster
          </h2>

          <p className="text-sm text-white/50">
            Import and review TikTok Backstage creator data.
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-dashed border-white/20 bg-white/[0.02] p-6 space-y-4">
        <label
          htmlFor="roster-file"
          className="block font-bold"
        >
          Backstage Excel export
        </label>

        <input
          id="roster-file"
          type="file"
          accept=".xlsx"
          disabled={reading || loading || importing || approving}
          onChange={(event) =>
            selectFile(event.target.files?.[0] ?? null)
          }
          className="block w-full text-sm text-white/60 file:mr-4 file:rounded-lg file:border-0 file:bg-white/10 file:px-4 file:py-3 file:text-white"
        />

        <p className="text-xs text-white/40">
          XLSX only. Maximum file size: 5 MB.
          Previewing does not save creator records.
        </p>

        {file && (
          <p className="text-sm text-white/70 break-all">
            Selected: {file.name}
          </p>
        )}

        <button
          type="button"
          disabled={!file || reading || loading || importing || approving}
          onClick={previewRoster}
          className="flex items-center gap-2 px-5 py-3 rounded-xl bg-primary font-bold disabled:opacity-40"
        >
          {loading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Upload className="w-4 h-4" />
          )}

          {loading
            ? "Validating spreadsheet..."
            : "Preview roster"}
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-red-300"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-5 h-5" />
            {error}
          </div>

          {issues.length > 0 && (
            <div className="mt-4 max-h-64 overflow-auto space-y-2 text-sm">
              {issues.map((issue, index) => (
                <p key={index}>
                  Row {issue.row}: {issue.field} —{" "}
                  {issue.message}
                </p>
              ))}
            </div>
          )}
        </div>
      )}

      {reading && <p role="status" className="text-white/60">Loading saved roster...</p>}
      {readError && (
        <div role="alert" className="rounded-xl border border-red-500/20 p-4 text-red-300">
          {readError}
          <button type="button" disabled={loading || importing || reading} className="ml-4 underline" onClick={() => {
            setReading(true);
            setReload((value) => value + 1);
          }}>Retry</button>
        </div>
      )}
      {!reading && !readError && !stored && !preview && (
        <p className="text-white/60">No saved roster yet. Upload a Backstage export to begin.</p>
      )}
      {preview && (
        <button type="button" disabled={loading || importing} className="rounded-xl border border-white/20 px-4 py-2" onClick={() => selectFile(null)}>
          Discard preview and return to saved roster
        </button>
      )}
      {approvalMessage && <p role="status" className="text-sm text-white/80">{approvalMessage}</p>}
      {issued && !preview && <div className="rounded-xl border border-green-500/20 p-4 space-y-3">
        <p className="font-bold">Invitation for @{issued.username}</p>
        <p className="text-sm text-white/60">Expires {new Date(issued.expiresAt).toLocaleString()}. Share privately with this creator only.</p>
        <input aria-label="Private invitation link" readOnly value={issued.url} className="w-full rounded bg-white/5 p-3 text-sm" onFocus={e => e.target.select()} />
        <button type="button" className="rounded border border-white/20 px-3 py-2" onClick={async () => { try { await navigator.clipboard.writeText(issued.url); setApprovalMessage("Invitation copied."); } catch { setApprovalMessage("Select and copy the link manually."); } }}>Copy invitation</button>
        <button type="button" className="ml-3 underline" onClick={() => setIssued(null)}>Hide link</button>
      </div>}
      {recovery && !preview && <div className="rounded-xl border border-green-500/20 p-4 space-y-3">
        <p className="font-bold">Password recovery for @{recovery.username}</p>
        <p className="text-sm text-white/60">Expires {new Date(recovery.expiresAt).toLocaleString()}. Share privately with the verified creator only. Hiding this link does not revoke it.</p>
        <input aria-label="Private recovery link" readOnly value={recovery.url} className="w-full rounded bg-white/5 p-3 text-sm" onFocus={e => e.target.select()} />
        <button type="button" className="rounded border border-white/20 px-3 py-2" onClick={async () => { try { if (Date.now() >= recovery.expiresAt) { setRecovery(null); return; } await navigator.clipboard.writeText(recovery.url); setApprovalMessage("Recovery link copied."); } catch { setApprovalMessage("Select and copy the link manually."); } }}>Copy recovery link</button>
        <button type="button" className="ml-3 underline" onClick={() => setRecovery(null)}>Hide link</button>
      </div>}
      {(preview || stored) && (
        <>
          <div
            role="status"
            className="rounded-xl border border-green-500/20 bg-green-500/10 p-4"
          >
            <div className="flex items-center gap-2 text-green-400 font-bold">
              <CheckCircle2 className="w-5 h-5" />
              {preview ? "Spreadsheet validated successfully" : savedCount !== null ? "Roster saved successfully" : "Saved agency roster"}
            </div>

            <p className="mt-2 text-xs text-white/60">
              Exported:{" "}
              {new Date(
                preview?.exportedAt ?? stored?.exportedAt ?? ""
              ).toLocaleString("en-US", {
                timeZone: "UTC",
              })}{" "}
              UTC
            </p>

            <p className="mt-1 text-xs text-white/60">
              {preview ? "Unsaved spreadsheet preview. The stored roster has not changed." : `Private saved roster. Last imported: ${new Date(stored!.importedAt).toLocaleString("en-US", { timeZone: "UTC" })} UTC.`}
            </p>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              ["Total creators", displayedCreators.length],
              ...(preview ? [["New records", preview.newCreatorCount], ["Missing creators", preview.missingCreatorCount]] : []),
              ["Unassigned", displayedCreators.filter((creator) => !creator.managerIdentity).length],
              ["Staff identities", new Set(displayedCreators.map((creator) => creator.managerIdentity).filter(Boolean)).size],
              ["Groups detected", groups.size],
              ["Stored roster", preview?.existingCreatorCount ?? stored?.creatorCount ?? 0],
            ].map(([label, value]) => (
              <div
                key={label}
                className="rounded-2xl border border-white/10 bg-white/5 p-5"
              >
                <p className="text-xs text-white/50">
                  {label}
                </p>

                <p className="mt-2 text-3xl font-black">
                  {value.toLocaleString()}
                </p>
              </div>
            ))}
          </div>

          {preview && !preview.isNewerExport && (
            <p className="text-amber-400 text-sm">
              This export is not newer than the stored roster.
            </p>
          )}

          {preview && preview.missingCreatorCount > 0 && (
            <div className="rounded-xl border border-amber-500/20 bg-amber-500/10 p-4">
              <p className="font-bold text-amber-400">
                Creators missing from this export
              </p>

              <div className="mt-2 max-h-48 overflow-auto text-sm">
                {preview.missingCreators.map((creator) => (
                  <p key={creator.tiktokCreatorId}>
                    @{creator.username}
                  </p>
                ))}
              </div>
              <label className="mt-4 flex items-start gap-3 text-sm text-amber-200">
                <input
                  type="checkbox"
                  checked={approveRemovals}
                  disabled={importing || loading || expired || !preview.isNewerExport}
                  onChange={(event) => setApproveRemovals(event.target.checked)}
                  className="mt-1"
                />
                <span>
                  I have reviewed all {preview.missingCreatorCount} missing creator(s)
                  and approve their removal from the active agency roster.
                  Historical analytics and coaching records will be retained.
                </span>
              </label>
            </div>
          )}

          <div className="rounded-2xl border border-white/10 p-5 space-y-4">
            <h3 className="font-bold">Management groups</h3>
            <p className="text-xs text-white/50">
              Group names are taken from Backstage and are not yet verified access permissions.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {groupEntries.map(([group, count]) => (
                <button
                  key={group}
                  type="button"
                  aria-pressed={groupFilter === group}
                  onClick={() => {
                    setGroupFilter(groupFilter === group ? "" : group);
                    setManagerFilter("");
                    setSearch("");
                  }}
                  className={`rounded-xl border p-4 text-left ${groupFilter === group ? "border-primary bg-primary/10" : "border-white/10 bg-white/5"}`}
                >
                  <span className="block break-words font-bold">{group}</span>
                  <span className="block mt-2 text-2xl font-black">{count.toLocaleString()}</span>
                  <span className="text-xs text-white/50">Creators</span>
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Users className="w-5 h-5 text-primary" />
              <h3 className="font-bold">
                Backstage staff assignments
              </h3>
            </div>

            {Array.from(managers.entries())
              .sort((a, b) => b[1] - a[1])
              .map(([manager, count]) => (
                <div
                  key={manager}
                  className="flex justify-between gap-4 border-b border-white/5 pb-3 text-sm"
                >
                  <span className="break-all">
                    {manager}
                  </span>

                  <span className="font-bold shrink-0">
                    {count} creators
                  </span>
                </div>
              ))}
          </div>

          {preview && preview.warnings.length > 0 && (
            <div className="rounded-xl border border-amber-500/20 bg-amber-500/10 p-4">
              <p className="font-bold text-amber-400">
                Import warnings
              </p>

              <div className="mt-2 max-h-48 overflow-auto text-sm">
                {preview.warnings.map((issue, index) => (
                  <p key={index}>
                    Row {issue.row}: {issue.message}
                  </p>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-4">
            <h3 className="text-lg font-bold">
              Creator records
            </h3>

            <div className="flex flex-col md:flex-row gap-3">
              <input
                type="search"
                aria-label="Search creators"
                placeholder="Search creators..."
                value={search}
                onChange={(event) =>
                  setSearch(event.target.value)
                }
                className="flex-1 rounded-xl border border-white/10 bg-white/5 p-3"
              />

              <select
                aria-label="Filter by management group"
                value={groupFilter}
                onChange={(event) => {
                  setGroupFilter(event.target.value);
                  setManagerFilter("");
                }}
                className="rounded-xl border border-white/10 bg-[#121826] p-3"
              >
                <option value="">All management groups</option>
                {groupEntries.map(([group]) => (
                  <option key={group} value={group}>{group}</option>
                ))}
              </select>

              <select
                aria-label="Filter by staff identity"
                value={managerFilter}
                onChange={(event) =>
                  setManagerFilter(event.target.value)
                }
                className="rounded-xl border border-white/10 bg-[#121826] p-3"
              >
                <option value="">All staff identities</option>

                {Array.from(managers.keys()).sort().map(
                  (manager) => (
                    <option key={manager} value={manager}>
                      {manager}
                    </option>
                  )
                )}
              </select>
            </div>

            <p className="text-xs text-white/50">
              Showing {filteredCreators.length} creators.
              Statistics cover the last 30 days.
            </p>

            <div className="max-h-[600px] overflow-auto rounded-xl border border-white/10">
              <table className="w-full text-left text-sm whitespace-nowrap">
                <thead className="sticky top-0 bg-[#121826]">
                  <tr>
                    {[
                      "Creator",
                      "Account status",
                      "Group",
                      "Staff identity",
                      "Recruiter",
                      "Diamonds",
                      "Valid Live days",
                      "Live hours",
                    ].map((heading) => (
                      <th
                        key={heading}
                        className="p-4 text-xs text-white/60"
                      >
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody>
                  {filteredCreators.map((creator) => (
                    <tr
                      key={creator.tiktokCreatorId}
                      className="border-t border-white/5"
                    >
                      <td className="p-4 font-bold">
                        @{creator.username}
                      </td>

                      <td className="p-4 text-white/70">
                        {preview ? "Save roster first" : accountError ? "Unavailable" :
                          accountStatus?.importId === stored?.importId && accountStatus ?
                            accountStatus.statuses[creator.tiktokCreatorId] ?? "Review required" : "Checking..."}
                        {!preview && !accountError && accountStatus && accountStatus.importId === stored?.importId && (accountStatus.statuses[creator.tiktokCreatorId] === "Not linked" || accountStatus.candidates[creator.tiktokCreatorId]) && (
                          <button type="button" disabled={approving || importing || loading} onClick={() => void approveIdentity(creator)} className="block mt-2 rounded border border-white/20 px-2 py-1 text-xs hover:bg-white/10 disabled:opacity-50">{accountStatus.candidates[creator.tiktokCreatorId] ? "Verify link" : "Set up identity"}</button>
                        )}
                        {!preview && !accountError && accountStatus && accountStatus.importId === stored?.importId && ["Identity approved", "Invitation pending"].includes(accountStatus.statuses[creator.tiktokCreatorId]) && (
                          <div className="flex gap-2 mt-2">
                            <button type="button" disabled={approving || importing || loading} onClick={() => void manageInvitation(creator)} className="rounded border border-white/20 px-2 py-1 text-xs disabled:opacity-50">{accountStatus.statuses[creator.tiktokCreatorId] === "Invitation pending" ? "Reissue" : "Generate invitation"}</button>
                            {accountStatus.statuses[creator.tiktokCreatorId] === "Invitation pending" && <button type="button" disabled={approving || importing || loading} onClick={() => void manageInvitation(creator, true)} className="rounded border border-white/20 px-2 py-1 text-xs disabled:opacity-50">Revoke</button>}
                          </div>
                        )}
                        {!preview && !accountError && accountStatus && accountStatus.importId === stored?.importId && accountStatus.statuses[creator.tiktokCreatorId] === "Activated" && (
                          <div className="flex gap-2 mt-2">
                            <button type="button" disabled={approving || importing || loading} onClick={() => void manageRecovery(creator)} className="rounded border border-white/20 px-2 py-1 text-xs disabled:opacity-50">Reset Password</button>
                            <button type="button" disabled={approving || importing || loading} onClick={() => void manageRecovery(creator, true)} className="rounded border border-white/20 px-2 py-1 text-xs disabled:opacity-50">Revoke Recovery Link</button>
                          </div>
                        )}
                        {!preview && !accountError && accountStatus && accountStatus.importId === stored?.importId && ["Activated", "Suspended", "Access removed"].includes(accountStatus.statuses[creator.tiktokCreatorId]) && (
                          <div className="flex flex-wrap gap-2 mt-2">
                            {accountStatus.statuses[creator.tiktokCreatorId] === "Activated" && (
                              <button type="button" disabled={approving || importing || loading} onClick={() => void manageAccess(creator, "suspended")} className="rounded border border-amber-500/30 text-amber-300 px-2 py-1 text-xs disabled:opacity-50">Suspend Access</button>
                            )}
                            {accountStatus.statuses[creator.tiktokCreatorId] !== "Access removed" && (
                              <button type="button" disabled={approving || importing || loading} onClick={() => void manageAccess(creator, "removed")} className="rounded border border-red-500/30 text-red-300 px-2 py-1 text-xs disabled:opacity-50">Remove Access</button>
                            )}
                            {accountStatus.statuses[creator.tiktokCreatorId] !== "Activated" && (
                              <button type="button" disabled={approving || importing || loading} onClick={() => void manageAccess(creator, "active")} className="rounded border border-green-500/30 text-green-300 px-2 py-1 text-xs disabled:opacity-50">{accountStatus.statuses[creator.tiktokCreatorId] === "Access removed" ? "Reauthorize Access" : "Restore Access"}</button>
                            )}
                          </div>
                        )}
                      </td>

                      <td className="p-4">
                        {groupName(creator)}
                      </td>

                      <td className="p-4">
                        {creator.managerIdentity ||
                          "Unassigned"}
                      </td>

                      <td className="p-4">
                        {creator.invitedBy || "—"}
                      </td>

                      <td className="p-4">
                        {formatNumber(
                          creator.diamondsL30D
                        )}
                      </td>

                      <td className="p-4">
                        {formatNumber(
                          creator.validLiveDaysL30D
                        )}
                      </td>

                      <td className="p-4">
                        {formatNumber(
                          creator.liveDurationL30D
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {filteredCreators.length === 0 && (
                <p className="p-6 text-center text-white/40">
                  No matching creators.
                </p>
              )}
            </div>
          </div>

          {preview && <div className="rounded-xl border border-white/10 bg-white/5 p-4">
            <button
              type="button"
              disabled={loading || importing || expired || savedCount !== null || !preview.canConfirm || !preview.previewToken || !preview.isNewerExport || (preview.missingCreatorCount > 0 && !approveRemovals)}
              onClick={confirmRoster}
              className="flex items-center gap-2 rounded-xl bg-primary px-5 py-3 font-bold disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {importing && <Loader2 className="w-4 h-4 animate-spin" />}
              {savedCount !== null ? "Roster imported" : importing ? "Saving roster..." : "Confirm roster import"}
            </button>

            <p className="mt-3 text-xs text-white/50">
              {savedCount !== null ? "Import complete. The roster is stored privately." :
                expired ? "Preview again before importing." :
                preview.missingCreatorCount > 0 && !approveRemovals ? "Approve missing creator removals before importing." :
                !preview.isNewerExport ? "This export is not newer than the stored roster." :
                !preview.canConfirm || !preview.previewToken ? "Confirmation unavailable. Preview again." :
                "Review the creator records and warnings before saving. Preview confirmation expires shortly."}
            </p>
          </div>}
        </>
      )}
    </div>
  );
}
