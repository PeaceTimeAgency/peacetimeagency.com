
"use client";

const scopeLabels = {
  general_manager: "Agency-wide operational access",
  education_manager: "Agency-wide education and coaching",
  recruiter: "Personal recruiting access",
  manager: "Assigned management groups",
};


import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import {
  getStaffManagementGroupsAction,
  inviteStaffAction,
} from "./actions";

export default function InviteStaff() {
  const [open, setOpen] = useState(false);
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [role, setRole] = useState<
    "general_manager" | "manager" | "education_manager" | "recruiter"
  >("manager");

  const [groups, setGroups] = useState<string[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const busyRef = useRef(false);

  const [invitation, setInvitation] = useState<{
    url: string;
    expiresAt: number;
  } | null>(null);

  useEffect(() => {
    function handleRevoked(event: Event) {
      const revokedUsername = (event as CustomEvent<string>).detail;
      if (!invitation || !revokedUsername) return;
      const currentUsername = new URL(invitation.url).searchParams.get("username");
      if (currentUsername === revokedUsername) {
        setInvitation(null);
        setCopied(false);
        setError("");
      }
    }

    window.addEventListener("pta:staff-invitation-revoked", handleRevoked);
    return () => window.removeEventListener("pta:staff-invitation-revoked", handleRevoked);
  }, [invitation]);

  async function loadGroups() {
    setLoading(true);
    setError("");

    try {
      const result =
        await getStaffManagementGroupsAction();

      if (!result.success) {
        setGroups([]);
        setError(result.error);
        return;
      }

      setGroups(result.groups);
      setSelected((current) =>
        current.filter((group) =>
          result.groups.includes(group)
        )
      );
    } catch {
      setGroups([]);
      setError("Unable to load management groups.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!invitation) return;

    const timer = window.setTimeout(() => {
      setInvitation(null);
      setCopied(false);
    }, Math.max(
      0,
      invitation.expiresAt - Date.now()
    ));

    return () => window.clearTimeout(timer);
  }, [invitation]);

  async function submit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (busyRef.current || loading || invitation) {
      return;
    }

    if (
      role === "manager" &&
      selected.length === 0
    ) {
      setError("Select a management group.");
      return;
    }

    const scope =
      role === "general_manager"
        ? "Agency-wide operational access"
        : role === "education_manager"
          ? "Agency-wide education and coaching access"
          : role === "recruiter"
            ? "Personal recruiting access"
            : selected.join(", ");

    if (
      !window.confirm(
        `Invite ${displayName} with ${scope}?`
      )
    ) {
      return;
    }

    busyRef.current = true;
    setBusy(true);
    setError("");
    setCopied(false);

    try {
      const result = await inviteStaffAction(
        username,
        displayName,
        role,
        role === "manager" ? selected : []
      );

      if (!result.success) {
        setError(result.error);
        return;
      }

      setInvitation({
        url: result.invitationUrl,
        expiresAt: result.expiresAt,
      });
      window.dispatchEvent(new Event("pta:staff-invitations-changed"));
    } catch {
      setError("Unable to generate invitation.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function copyLink() {
    if (
      !invitation ||
      invitation.expiresAt <= Date.now()
    ) {
      return;
    }

    try {
      await navigator.clipboard.writeText(
        invitation.url
      );

      setCopied(true);
    } catch {
      setError("Select and copy the link manually.");
    }
  }

  function resetForm() {
    setInvitation(null);
    setUsername("");
    setDisplayName("");
    setRole("manager");
    setSelected([]);
    setError("");
    setCopied(false);
  }

  return (
    <section className="mb-8 rounded-2xl border border-white/10 bg-[#11141d] p-5 sm:p-6">

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold">
            Staff Invitations
          </h2>

          <p className="mt-2 text-sm text-gray-400">
            Invite authorized agency staff.
          </p>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={() => {
            if (open) {
              setOpen(false);
            } else {
              setOpen(true);
              void loadGroups();
            }
          }}
          className="rounded-xl bg-primary px-5 py-3 text-sm font-semibold disabled:opacity-50"
        >
          {open ? "Close" : "+ Invite Staff"}
        </button>
      </div>

      {open && (
        <div className="mt-6 border-t border-white/10 pt-6">

          {error && (
            <div
              role="alert"
              className="mb-5 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300"
            >
              {error}
            </div>
          )}

          {invitation ? (
            <div className="space-y-4">
              <h3 className="text-lg font-semibold text-green-400">
                Invitation Generated
              </h3>

              <p className="text-sm text-gray-300">
                Private activation link for {displayName}.
              </p>

              <p className="text-xs text-gray-400">
                Expires at{" "}
                {new Date(
                  invitation.expiresAt
                ).toLocaleString()}
              </p>

              <textarea
                readOnly
                rows={4}
                value={invitation.url}
                aria-label="Private staff invitation"
                className="w-full rounded-xl border border-white/10 bg-black/30 p-3 text-xs"
              />

              <button
                type="button"
                onClick={copyLink}
                className="w-full rounded-xl bg-primary px-5 py-3 text-sm font-semibold"
              >
                {copied
                  ? "Copied"
                  : "Copy Activation Link"}
              </button>

              <p className="text-xs leading-relaxed text-amber-300">
                Share this link privately with the
                intended staff member only.
                It expires after 30 minutes
                and can only be used once.
              </p>

              <button
                type="button"
                onClick={resetForm}
                className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm"
              >
                Invite Another Staff Member
              </button>

              <p className="text-xs text-gray-500">
                Clearing this form does not revoke
                the previously issued invitation.
              </p>
            </div>
          ) : (
            <form
              onSubmit={submit}
              className="space-y-5"
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="staff-username"
                    className="mb-2 block text-sm font-medium"
                  >
                    Staff Username
                  </label>

                  <input
                    id="staff-username"
                    value={username}
                    onChange={(event) =>
                      setUsername(event.target.value)
                    }
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    minLength={3}
                    maxLength={32}
                    required
                    disabled={busy}
                    placeholder="Staff username"
                    className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3"
                  />
                </div>

                <div>
                  <label
                    htmlFor="staff-display-name"
                    className="mb-2 block text-sm font-medium"
                  >
                    Display Name
                  </label>

                  <input
                    id="staff-display-name"
                    value={displayName}
                    onChange={(event) =>
                      setDisplayName(event.target.value)
                    }
                    maxLength={100}
                    required
                    disabled={busy}
                    placeholder="Staff display name"
                    className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="staff-role"
                  className="mb-2 block text-sm font-medium"
                >
                  Staff Role
                </label>

                <select
                  id="staff-role"
                  value={role}
                  disabled={busy}
                  onChange={(event) => {
                    setRole(
                      event.target.value as typeof role
                    );

                    setSelected([]);
                  }}
                  className="w-full rounded-xl border border-white/10 bg-[#08090e] px-4 py-3"
                >
                  <option value="manager">
                    Manager
                  </option>

                  <option value="general_manager">
                    General Manager
                  </option>
                  <option value="education_manager">
                    Education &amp; Monetization Manager
                  </option>
                  <option value="recruiter">
                    Recruiter
                  </option>
                </select>
              </div>

              {role !== "manager" ? (
                <div className="rounded-xl border border-primary/20 bg-primary/5 p-4">
                  <p className="font-medium text-primary">
                    {scopeLabels[role]}
                  </p>

                  <p className="mt-2 text-sm text-gray-400">
                    Staff administration remains restricted to the owner.
                    Recruiters cannot access private creator records.
                  </p>
                </div>
              ) : (
                <fieldset disabled={busy || loading}>
                  <legend className="mb-3 text-sm font-medium">
                    Assigned Management Groups
                  </legend>

                  {loading ? (
                    <p className="text-sm text-gray-400">
                      Loading agency groups...
                    </p>
                  ) : groups.length === 0 ? (
                    <p className="text-sm text-gray-400">
                      No management groups available.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {groups.map((group) => (
                        <label
                          key={group}
                          className="flex cursor-pointer items-center gap-3 rounded-xl border border-white/10 bg-black/20 p-3"
                        >
                          <input
                            type="checkbox"
                            checked={selected.includes(group)}
                            onChange={(event) =>
                              setSelected((current) =>
                                event.target.checked
                                  ? [...current, group]
                                  : current.filter(
                                      (item) => item !== group
                                    )
                              )
                            }
                            className="h-4 w-4 accent-primary"
                          />

                          <span className="text-sm">
                            {group}
                          </span>
                        </label>
                      ))}
                    </div>
                  )}

                  <p className="mt-3 text-xs text-gray-500">
                    Managers can only access creators
                    in their assigned groups.
                  </p>
                </fieldset>
              )}

              <button
                type="submit"
                disabled={
                  busy ||
                  loading ||
                  (role === "manager" &&
                    selected.length === 0)
                }
                className="w-full rounded-xl bg-primary px-5 py-3 font-semibold disabled:opacity-50"
              >
                {busy
                  ? "Generating invitation..."
                  : "Generate Staff Invitation"}
              </button>
            </form>
          )}

        </div>
      )}

    </section>
  );
}
