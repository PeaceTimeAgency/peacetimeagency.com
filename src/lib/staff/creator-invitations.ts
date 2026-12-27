import "server-only";

import { randomBytes, createHash } from "node:crypto";
import { getStaffDatabase } from "./db";
import { getStaffSession } from "./auth";
import { canAccessAssignedCreator } from "@/lib/assignments/permissions";
import { getCreatorAssignment } from "@/lib/assignments/read";
import { getAssignmentDatabase } from "@/lib/assignments/db";
import { ASSIGNMENT_AUTHORIZATION_LUA } from "@/lib/assignments/authorization-lua";
import { getAgencyRoster } from "@/lib/roster/db";
import { getApprovedIdentityByTikTokId } from "@/lib/creator-identity";

const INVITATION_TTL = 48 * 60 * 60;

async function resolveTarget(tiktokCreatorId: string) {
  const staff = await getStaffSession();

  if (
    !staff ||
    staff.accessStatus !== "active" ||
    !["owner", "general_manager", "manager"].includes(staff.role)
  ) {
    throw new Error("Staff authorization required.");
  }

  if (!/^[0-9]{1,30}$/.test(tiktokCreatorId)) {
    throw new Error("Invalid creator ID.");
  }

  const roster = await getAgencyRoster();

  const matches = roster?.creators.filter(
    (creator) =>
      creator.tiktokCreatorId === tiktokCreatorId
  );

  if (!roster || matches?.length !== 1) {
    throw new Error("Creator is not on the active roster.");
  }

  const creator = matches[0];

  const assignment = await getCreatorAssignment(
    tiktokCreatorId
  );

  if (!canAccessAssignedCreator(staff, creator.group, assignment)) {
    throw new Error("Creator access denied.");
  }

  const identity =
    await getApprovedIdentityByTikTokId(tiktokCreatorId);

  const namespace = process.env.PTA_ANALYTICS_NAMESPACE;

  if (
    namespace !== "development" &&
    namespace !== "production"
  ) {
    throw new Error("Invalid environment.");
  }

  return {
    staff,
    roster,
    creator,
    identity,
    namespace,
  };
}

export async function getStaffCreatorAccountStatus(
  tiktokCreatorId: string
) {
  const target = await resolveTarget(tiktokCreatorId);

  if (!target.identity) {
    return "identity_required" as const;
  }

  const { redis } = getStaffDatabase();
  const prefix =
    `pta:creator-auth:v1:${target.namespace}`;

  const id = target.identity.internalId;
  const encoded = encodeURIComponent(id);

  const [account, invitation] = await Promise.all([
    redis.get<{
      creatorId: string;
      accessStatus?: string;
    }>(`${prefix}:account:${encoded}`),

    redis.get<{
      creatorId: string;
      expiresAt: number;
    }>(`${prefix}:invitation:${encoded}`),
  ]);

  if (account) {
    if (account.creatorId !== id) {
      return "review_required" as const;
    }

    if (account.accessStatus === "suspended") {
      return "suspended" as const;
    }

    if (account.accessStatus === "removed") {
      return "removed" as const;
    }

    if (
      account.accessStatus === undefined ||
      account.accessStatus === "active"
    ) {
      return "activated" as const;
    }

    return "review_required" as const;
  }

  if (
    invitation?.creatorId === id &&
    invitation.expiresAt > Date.now()
  ) {
    return "invitation_pending" as const;
  }

  return "not_activated" as const;
}

export async function issueStaffCreatorInvitation(
  tiktokCreatorId: string
) {
  const target = await resolveTarget(tiktokCreatorId);

  if (!target.identity) {
    throw new Error("Creator identity approval required.");
  }

  const { redis, prefix: staffPrefix } =
    getStaffDatabase();

  const { assignmentsKey } =
    getAssignmentDatabase();

  const { staff, roster, namespace } = target;
  const creatorId = target.identity.internalId;
  const encoded = encodeURIComponent(creatorId);

  const authPrefix =
    `pta:creator-auth:v1:${namespace}`;

  const identityPrefix =
    `pta:creator-identity:v1:${namespace}`;

  const token = randomBytes(32).toString("hex");
  const createdAt = Date.now();
  const expiresAt =
    createdAt + INVITATION_TTL * 1000;

  const invitation = {
    creatorId,
    tokenHash: createHash("sha256")
      .update(token)
      .digest("hex"),
    createdAt,
    expiresAt,
  };

  const result = await redis.eval<
    (string | number)[],
    number
  >(
    `
    ${ASSIGNMENT_AUTHORIZATION_LUA}

    local staffRaw = redis.call("GET", KEYS[1])
    if not staffRaw then return -1 end

    local staff = cjson.decode(staffRaw)

    if staff.id ~= ARGV[1] or
       staff.accessStatus ~= "active" or
       staff.sessionVersion ~= tonumber(ARGV[2]) or
       staff.role ~= ARGV[3] then
      return -1
    end

    local rosterRaw = redis.call("GET", KEYS[2])
    if not rosterRaw then return -2 end

    local roster = cjson.decode(rosterRaw)

    if roster.importId ~= ARGV[4] then
      return -2
    end

    local creator = nil
    local matches = 0

    for _, item in ipairs(roster.creators) do
      if item.tiktokCreatorId == ARGV[5] then
        creator = item
        matches = matches + 1
      end
    end

    if matches ~= 1 then return -2 end

    if staff.role ~= "owner" and
       staff.role ~= "general_manager" and
       staff.role ~= "manager" then
      return -1
    end

    if not canAccessAssignedCreator(
      staff, creator, KEYS[10]
    ) then return -1 end

    local forwardRaw = redis.call("GET", KEYS[3])
    local reverseRaw = redis.call("GET", KEYS[4])

    if not forwardRaw or not reverseRaw then
      return -3
    end

    local forward = cjson.decode(forwardRaw)
    local reverse = cjson.decode(reverseRaw)

    if forward.internalId ~= ARGV[6] or
       forward.tiktokCreatorId ~= ARGV[5] or
       reverse.internalId ~= ARGV[6] or
       reverse.tiktokCreatorId ~= ARGV[5] then
      return -3
    end

    if redis.call("EXISTS", KEYS[5]) == 1 then
      return -4
    end

    local staffCount = tonumber(
      redis.call("GET", KEYS[7]) or "0"
    )

    local creatorCount = tonumber(
      redis.call("GET", KEYS[8]) or "0"
    )

    local agencyCount = tonumber(
      redis.call("GET", KEYS[9]) or "0"
    )

    if staffCount >= 30 or
       creatorCount >= 5 or
       agencyCount >= 100 then
      return -5
    end

    for i = 7, 9 do
      local count = redis.call("INCR", KEYS[i])

      if count == 1 then
        redis.call("EXPIRE", KEYS[i], 900)
      end
    end

    redis.call(
      "SET",
      KEYS[6],
      ARGV[7],
      "EX",
      tonumber(ARGV[8])
    )

    return 1
    `,
    [
      `${staffPrefix}:account:${staff.id}`,
      `pta:roster:v1:${namespace}:snapshot`,
      `${identityPrefix}:tiktok:${tiktokCreatorId}`,
      `${identityPrefix}:internal:${encoded}`,
      `${authPrefix}:account:${encoded}`,
      `${authPrefix}:invitation:${encoded}`,
      `${authPrefix}:staff-invite-limit:${staff.id}`,
      `${authPrefix}:creator-invite-limit:${encoded}`,
      `${authPrefix}:staff-invite-limit:agency`,
      assignmentsKey,
    ],
    [
      staff.id,
      staff.sessionVersion,
      staff.role,
      roster.importId,
      tiktokCreatorId,
      creatorId,
      JSON.stringify(invitation),
      INVITATION_TTL,
    ]
  );

  if (result === -4) {
    throw new Error("Creator account is already activated.");
  }

  if (result === -5) {
    throw new Error(
      "Invitation limit reached. Try again in 15 minutes."
    );
  }

  if (result !== 1) {
    throw new Error(
      "Invitation rejected. Refresh and verify creator access."
    );
  }

  const origin =
    namespace === "production"
      ? "https://www.peacetimeagency.com"
      : "https://adventurous-possibility-staging.up.railway.app";

  const url = new URL("/creator/activate", origin);

  url.searchParams.set("creatorId", creatorId);
  url.searchParams.set("token", token);

  return {
    invitationUrl: url.toString(),
    expiresAt,
  };
}