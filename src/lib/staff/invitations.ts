
import {
  randomBytes,
  randomUUID,
  createHash,
} from "node:crypto";
import { getStaffDatabase } from "./db";
import {
  normalizeStaffUsername,
  validStaffUsername,
} from "./accounts";
import type {
  StaffInvitation,
  StaffRole,
} from "./types";

const INVITATION_TTL = 30 * 60;

function hashToken(token: string): string {
  return createHash("sha256")
    .update(token)
    .digest("hex");
}

interface CreateInvitationInput {
  username: string;
  displayName: string;
  role: StaffRole;
  managementGroups: string[];
  issuedBy: string;
}

export async function createStaffInvitation(
  input: CreateInvitationInput
) {
  const username = normalizeStaffUsername(
    input.username
  );

  const displayName = input.displayName.trim();

  if (!validStaffUsername(username)) {
    throw new Error("Invalid staff username.");
  }

  if (
    !displayName ||
    displayName.length > 100
  ) {
    throw new Error("Invalid display name.");
  }

  if (
    !["owner", "general_manager", "manager"]
      .includes(input.role)
  ) {
    throw new Error("Invalid staff role.");
  }

  if (
    !Array.isArray(input.managementGroups) ||
    input.managementGroups.length > 100 ||
    input.managementGroups.some(
      (group) =>
        typeof group !== "string" ||
        !group.trim() ||
        group.length > 200
    )
  ) {
    throw new Error("Invalid management groups.");
  }

  const managementGroups =
    input.role === "manager"
      ? [...new Set(input.managementGroups)]
      : [];

  if (
    input.role === "manager" &&
    managementGroups.length === 0
  ) {
    throw new Error(
      "Managers require an assigned management group."
    );
  }

  const { redis, prefix } = getStaffDatabase();

  const staffId = randomUUID();
  const token = randomBytes(32).toString("hex");

  const invitation: StaffInvitation = {
    staffId,
    username,
    displayName,
    role: input.role,
    managementGroups,
    tokenHash: hashToken(token),
    createdAt: new Date().toISOString(),
    expiresAt:
      Date.now() + INVITATION_TTL * 1000,
    issuedBy: input.issuedBy,
  };

  const result = await redis.eval<
    (string | number)[],
    number
  >(
    `
    if redis.call("EXISTS", KEYS[1]) == 1 then
      return 0
    end

    if redis.call("EXISTS", KEYS[2]) == 1 then
      return -1
    end

    if ARGV[3] == "owner" then
      if redis.call("EXISTS", KEYS[3]) == 1 then
        return -2
      end

      if redis.call("EXISTS", KEYS[4]) == 1 then
        return -3
      end

      redis.call(
        "SET", KEYS[4], ARGV[4],
        "EX", ARGV[2]
      )
    else
      local ownerId = redis.call("GET", KEYS[3])

      if not ownerId or ownerId ~= ARGV[5] then
        return -4
      end

      local rawOwner = redis.call("GET", KEYS[5])

      if not rawOwner then
        return -4
      end

      local owner = cjson.decode(rawOwner)

      if owner.id ~= ARGV[5]
        or owner.role ~= "owner"
        or owner.accessStatus ~= "active" then
        return -4
      end
    end

    redis.call(
      "SET", KEYS[2], ARGV[1],
      "EX", ARGV[2]
    )

    return 1
    `,
    [
      `${prefix}:username:${username}`,
      `${prefix}:invitation:${username}`,
      `${prefix}:owner`,
      `${prefix}:owner-bootstrap`,
      `${prefix}:account:${input.issuedBy}`,
    ],
    [
      JSON.stringify(invitation),
      INVITATION_TTL,
      input.role,
      staffId,
      input.issuedBy,
    ]
  );

  if (result === 0) {
    throw new Error(
      "This staff username is already registered."
    );
  }

  if (result === -1) {
    throw new Error(
      "An invitation is already pending."
    );
  }

  if (result === -2) {
    throw new Error(
      "The owner account already exists."
    );
  }

  if (result === -3) {
    throw new Error(
      "An owner invitation is already pending."
    );
  }

  if (result === -4) {
    throw new Error("Owner authorization required.");
  }

  if (result !== 1) {
    throw new Error(
      "Unable to create staff invitation."
    );
  }

  return {
    username,
    token,
    expiresAt: invitation.expiresAt,
  };
}
