"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { RosterManagementData } from "@/lib/assignments/management";
import { transferCreatorsAction } from "./actions";

export default function RosterManagement({
  data,
}: {
  data: RosterManagementData;
}) {
  const router = useRouter();

  const [search, setSearch] = useState("");
  const [group, setGroup] = useState("");
  const [manager, setManager] = useState("");
  const [source, setSource] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [target, setTarget] = useState("");
  const [reason, setReason] = useState("");
  const reasonBytes = new TextEncoder().encode(reason).length;
  const [confirm, setConfirm] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  const [refreshRequired, setRefreshRequired] = useState(false);
  const [pending, startTransition] = useTransition();

  const groups = useMemo(
    () => [...new Set(
      data.creators.map((c) => c.backstageGroup)
    )].sort(),
    [data.creators]
  );

  const managerNames = useMemo(
    () => [...new Set(
      data.creators.map((c) => c.effectiveManager)
    )].sort(),
    [data.creators]
  );

  const workloads = useMemo(
    () => managerNames.map((name) => ({
      name,
      count: data.creators.filter(
        (c) => c.effectiveManager === name
      ).length,
    })).sort((a, b) => b.count - a.count),
    [managerNames, data.creators]
  );

  const filtered = useMemo(() => {
    const query = search.trim().replace(/^@/, "").toLowerCase();

    return data.creators.filter((creator) => {
      const matchesSearch =
        !query ||
        [
          creator.username,
          creator.backstageGroup,
          creator.backstageManager ?? "",
          creator.effectiveManager,
        ].some((value) =>
          value.toLowerCase().includes(query)
        );

      const matchesSource =
        !source ||
        (source === "review"
          ? creator.requiresReview
          : creator.assignmentSource === source);

      return (
        matchesSearch &&
        (!group || creator.backstageGroup === group) &&
        (!manager || creator.effectiveManager === manager) &&
        matchesSource
      );
    });
  }, [data.creators, search, group, manager, source]);

  const selectedSet = useMemo(
    () => new Set(selected),
    [selected]
  );

  const selectedCreators = data.creators.filter(
    (creator) => selectedSet.has(creator.tiktokCreatorId)
  );

  const allVisibleSelected =
    filtered.length > 0 &&
    filtered.every((creator) =>
      selectedSet.has(creator.tiktokCreatorId)
    );

  const hiddenSelected = selected.length -
    filtered.filter((creator) =>
      selectedSet.has(creator.tiktokCreatorId)
    ).length;

  const targetName =
    target === "@reset"
      ? "Backstage defaults"
      : data.managers.find((item) => item.id === target)
          ?.displayName;

  const locked = pending || refreshRequired;

  const canSubmit =
    !locked &&
    selected.length > 0 &&
    selected.length <= 500 &&
    Boolean(targetName) &&
    reason.trim().length > 0 &&
    reasonBytes <= 500;

  const controlClass =
    "rounded-xl border border-border bg-background px-4 py-3 text-sm disabled:opacity-50";

  function toggleCreator(id: string) {
    setConfirm(false);
    setSelected((previous) =>
      previous.includes(id)
        ? previous.filter((item) => item !== id)
        : [...previous, id]
    );
  }

  function toggleAllVisible() {
    setConfirm(false);

    const visibleIds = new Set(
      filtered.map((creator) => creator.tiktokCreatorId)
    );

    setSelected((previous) =>
      allVisibleSelected
        ? previous.filter((id) => !visibleIds.has(id))
        : [...new Set([...previous, ...visibleIds])]
    );
  }

  function submitTransfer() {
    if (!canSubmit || !confirm) return;

    setMessage("");
    setError(false);

    startTransition(async () => {
      try {
        const result = await transferCreatorsAction({
          creatorIds: selected,
          targetStaffId: target === "@reset" ? null : target,
          expectedRosterImportId: data.rosterImportId,
          expectedRevision: data.revision,
          reason: reason.trim(),
        });

        if (!result.ok) {
          setError(true);
          setMessage(result.message);
          setConfirm(false);
          setRefreshRequired(true);
          return;
        }

        setMessage(
          `${result.changed} assignments updated. ` +
          `${result.unchanged} unchanged.`
        );

        setSelected([]);
        setTarget("");
        setReason("");
        setConfirm(false);
        setRefreshRequired(true);
        router.refresh();
      } catch {
        setError(true);
        setMessage(
          "Transfer could not be confirmed. Refresh before retrying."
        );
        setConfirm(false);
        setRefreshRequired(true);
      }
    });
  }

  return (
    <section className="space-y-6">

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Total Creators", data.statistics.totalCreators],
          ["Backstage Assignments", data.statistics.backstageAssignments],
          ["Manual Assignments", data.statistics.manualAssignments],
          ["Requires Review", data.statistics.requiresReview],
        ].map(([label, value]) => (
          <div
            key={label}
            className="rounded-2xl border border-border bg-background p-5"
          >
            <p className="text-sm text-foreground-muted">
              {label}
            </p>
            <p className="mt-2 text-3xl font-black text-primary">
              {value.toLocaleString("en-US")}
            </p>
          </div>
        ))}
      </div>

      <section className="space-y-4 rounded-2xl border border-border bg-background p-6">
        <h2 className="text-xl font-bold">
          Manager Workloads
        </h2>

        <p className="text-xs text-foreground-muted">
          Creator counts by effective manager display name.
          Select a manager to filter the roster.
        </p>

        {workloads.map((item) => (
          <button
            key={item.name}
            type="button"
            disabled={locked}
            onClick={() => {
              setManager(
                manager === item.name ? "" : item.name
              );
              setConfirm(false);
            }}
            className="flex w-full items-center gap-4 rounded-xl p-2 text-left hover:bg-foreground/[0.04] disabled:opacity-50"
          >
            <span className="w-32 break-words text-sm font-medium">
              {item.name}
            </span>

            <span className="h-3 flex-1 overflow-hidden rounded-full bg-foreground/10">
              <span
                className="block h-full rounded-full bg-primary"
                style={{
                  width: `${data.creators.length
                    ? item.count / data.creators.length * 100
                    : 0}%`,
                }}
              />
            </span>

            <span className="w-12 text-right font-bold">
              {item.count}
            </span>
          </button>
        ))}
      </section>

      <div className="flex flex-wrap gap-3">

        <input
          type="search"
          aria-label="Search roster"
          placeholder="Search creators or managers..."
          value={search}
          disabled={locked}
          onChange={(event) => {
            setSearch(event.target.value);
            setConfirm(false);
          }}
          className={`${controlClass} min-w-0 flex-1`}
        />

        <select
          aria-label="Backstage group"
          value={group}
          disabled={locked}
          onChange={(event) => {
            setGroup(event.target.value);
            setConfirm(false);
          }}
          className={controlClass}
        >
          <option value="">All Backstage groups</option>
          {groups.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>

        <select
          aria-label="Assigned manager"
          value={manager}
          disabled={locked}
          onChange={(event) => {
            setManager(event.target.value);
            setConfirm(false);
          }}
          className={controlClass}
        >
          <option value="">All assigned managers</option>
          {managerNames.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>

        <select
          aria-label="Assignment status"
          value={source}
          disabled={locked}
          onChange={(event) => {
            setSource(event.target.value);
            setConfirm(false);
          }}
          className={controlClass}
        >
          <option value="">All assignments</option>
          <option value="backstage">Backstage defaults</option>
          <option value="manual">Manual assignments</option>
          <option value="review">Requires review</option>
        </select>

        <button
          type="button"
          disabled={locked}
          onClick={() => {
            setSearch("");
            setGroup("");
            setManager("");
            setSource("");
            setConfirm(false);
          }}
          className={controlClass}
        >
          Reset filters
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={allVisibleSelected}
            disabled={locked || filtered.length === 0}
            onChange={toggleAllVisible}
            className="h-4 w-4 accent-primary"
          />
          Select all {filtered.length} matching creators
        </label>

        <div className="flex items-center gap-3 text-sm">
          <span className="font-bold text-primary">
            {selected.length} selected
          </span>

          <button
            type="button"
            disabled={locked}
            onClick={() => {
              setSelected([]);
              setConfirm(false);
            }}
            className="text-foreground-muted hover:underline"
          >
            Clear selection
          </button>
        </div>
      </div>

      {hiddenSelected > 0 && (
        <p role="status" className="text-sm text-amber-500">
          {hiddenSelected} selected creators are hidden by your filters.
          They will also be included in the transfer.
        </p>
      )}

      <div className="max-h-[600px] overflow-auto rounded-2xl border border-border bg-background">
        <table className="w-full min-w-[800px] text-left text-sm">
          <thead className="sticky top-0 border-b border-border bg-background text-xs uppercase text-foreground-muted">
            <tr>
              <th className="p-4">Select</th>
              <th className="p-4">Creator</th>
              <th className="p-4">Backstage Group</th>
              <th className="p-4">Assigned Manager</th>
              <th className="p-4">Assignment Status</th>
              <th className="p-4 text-right">30-Day Diamonds</th>
            </tr>
          </thead>

          <tbody>
            {filtered.map((creator) => (
              <tr
                key={creator.tiktokCreatorId}
                className="border-b border-border last:border-0 hover:bg-foreground/[0.03]"
              >
                <td className="p-4">
                  <input
                    type="checkbox"
                    aria-label={`Select @${creator.username}`}
                    checked={selectedSet.has(creator.tiktokCreatorId)}
                    disabled={locked}
                    onChange={() =>
                      toggleCreator(creator.tiktokCreatorId)
                    }
                    className="h-4 w-4 accent-primary"
                  />
                </td>

                <td className="p-4 font-semibold">
                  @{creator.username}
                </td>

                <td className="p-4 text-foreground-muted">
                  {creator.backstageGroup}
                </td>

                <td className="p-4 font-medium">
                  {creator.effectiveManager}
                </td>

                <td className="p-4">
                  {creator.requiresReview ? (
                    <span className="text-xs font-bold text-amber-500">
                      Requires review
                    </span>
                  ) : creator.assignmentSource === "manual" ? (
                    <span className="text-xs font-medium text-primary">
                      Manual assignment
                    </span>
                  ) : (
                    <span className="text-xs text-foreground-muted">
                      Backstage default
                    </span>
                  )}
                </td>

                <td className="p-4 text-right font-semibold">
                  {creator.diamondsL30D?.toLocaleString("en-US") ?? "—"}
                </td>
              </tr>
            ))}

            {filtered.length === 0 && (
              <tr>
                <td
                  colSpan={6}
                  className="p-10 text-center text-foreground-muted"
                >
                  No creators match your filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <section className="space-y-5 rounded-2xl border border-border bg-background p-6">
        <h2 className="text-xl font-bold">
          Transfer Selected Creators
        </h2>

        <p className="text-sm text-foreground-muted">
          Internal assignment changes preserve creator accounts,
          analytics, coaching notes and original Backstage records.
          Existing coaching appointments are not automatically moved.
        </p>

        <fieldset disabled={locked} className="space-y-4">

          <label className="block space-y-2">
            <span className="text-sm font-medium">
              Destination manager
            </span>

            <select
              value={target}
              onChange={(event) => {
                setTarget(event.target.value);
                setConfirm(false);
              }}
              className={`${controlClass} w-full`}
            >
              <option value="">Select destination...</option>

              {data.managers.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.displayName} ({item.role.replace(/_/g, " ")})
                </option>
              ))}

              <option value="@reset">
                Reset to Backstage defaults
              </option>
            </select>
          </label>

          <label className="block space-y-2">
            <span className="text-sm font-medium">
              Reason for assignment change
            </span>

            <textarea
              rows={3}
              maxLength={500}
              value={reason}
              onChange={(event) => {
                setReason(event.target.value);
                setConfirm(false);
              }}
              placeholder="Example: Balancing manager workloads"
              className={`${controlClass} w-full`}
            />

            <span className="block text-right text-xs text-foreground-muted">
              {reasonBytes}/500 bytes
            </span>
          </label>

          {selected.length > 500 && (
            <p className="text-sm text-amber-500">
              Select no more than 500 creators per transfer.
            </p>
          )}

          {confirm ? (
            <div className="space-y-4 rounded-xl border border-amber-500/40 p-4">
              <h3 className="font-bold">
                Confirm assignment change
              </h3>

              <p className="text-sm">
                You are about to update {selected.length} creator
                assignments to {targetName}.
              </p>

              <div className="max-h-40 overflow-auto text-sm text-foreground-muted">
                {selectedCreators.map((creator) => (
                  <p key={creator.tiktokCreatorId}>
                    @{creator.username} ({creator.effectiveManager})
                  </p>
                ))}
              </div>

              <p className="text-sm text-amber-500">
                Manager access may change immediately.
                Existing appointments must be reviewed separately.
              </p>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => setConfirm(false)}
                  className={controlClass}
                >
                  Cancel
                </button>

                <button
                  type="button"
                  disabled={!canSubmit}
                  onClick={submitTransfer}
                  className="rounded-xl bg-primary px-5 py-3 text-sm font-bold text-white disabled:opacity-50"
                >
                  Confirm {selected.length} assignments
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              disabled={!canSubmit}
              onClick={() => setConfirm(true)}
              className="rounded-xl bg-primary px-5 py-3 text-sm font-bold text-white disabled:opacity-50"
            >
              Review {selected.length} selected creators
            </button>
          )}
        </fieldset>

        {pending && (
          <p role="status" className="text-sm text-primary">
            Processing assignment changes...
          </p>
        )}

        {message && (
          <p
            role={error ? "alert" : "status"}
            className={error
              ? "text-sm text-red-500"
              : "text-sm text-green-500"}
          >
            {message}
          </p>
        )}

        {refreshRequired && !pending && (
          <button
            type="button"
            onClick={() => window.location.reload()}
            className={controlClass}
          >
            Refresh roster
          </button>
        )}
      </section>

      <p className="text-xs text-foreground-muted">
        Internal assignments do not modify TikTok Backstage.
        Imported roster statistics are not real-time.
      </p>
    </section>
  );
}
