
import {
  hashStaffPassword,
  validStaffPassword,
} from "./password";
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
    !["owner", "general_manager", "manager", "education_manager", "recruiter"]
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

    if ARGV[3] ~= "owner" then
      local invite = cjson.decode(ARGV[1])
      redis.call("ZREMRANGEBYSCORE", KEYS[6], "-inf", invite.expiresAt - tonumber(ARGV[2]) * 1000)
      redis.call("ZADD", KEYS[6], invite.expiresAt, invite.username)
    end

    return 1
    `,
    [
      `${prefix}:username:${username}`,
      `${prefix}:invitation:${username}`,
      `${prefix}:owner`,
      `${prefix}:owner-bootstrap`,
      `${prefix}:account:${input.issuedBy}`,
      `${prefix}:pending-invitations`,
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


export async function validateStaffInvitation(
  username: string,
  token: string
): Promise<boolean> {
  if (
    !validStaffUsername(username) ||
    typeof token !== "string" ||
    !/^[a-f0-9]{64}$/.test(token)
  ) {
    return false;
  }

  const { redis, prefix } = getStaffDatabase();

  const invitation =
    await redis.get<StaffInvitation>(
      `${prefix}:invitation:${username}`
    );

  if (
    !invitation ||
    invitation.username !== username ||
    invitation.tokenHash !== hashToken(token) ||
    !Number.isSafeInteger(invitation.expiresAt) ||
    invitation.expiresAt <= Date.now()
  ) {
    return false;
  }

  const existing = await redis.exists(
    `${prefix}:username:${username}`
  );

  if (existing) {
    return false;
  }

  if (invitation.role === "owner") {
    const owner = await redis.exists(
      `${prefix}:owner`
    );

    const reservation = await redis.get<string>(
      `${prefix}:owner-bootstrap`
    );

    return (
      !owner &&
      reservation === invitation.staffId
    );
  }

  return (
    invitation.role === "general_manager" ||
    invitation.role === "manager" ||
    invitation.role === "education_manager" ||
    invitation.role === "recruiter"
  );
}

export async function activateStaffAccount(
  username: string,
  token: string,
  password: string
) {
  if (!validStaffPassword(password)) {
    throw new Error("Invalid staff password.");
  }

  if (
    !(await validateStaffInvitation(
      username,
      token
    ))
  ) {
    throw new Error("Invitation unavailable.");
  }

  const { redis, prefix } = getStaffDatabase();

  const invitation =
    await redis.get<StaffInvitation>(
      `${prefix}:invitation:${username}`
    );

  if (
    !invitation ||
    invitation.tokenHash !== hashToken(token)
  ) {
    throw new Error("Invitation unavailable.");
  }

  const passwordHash =
    await hashStaffPassword(password);

  const result = await redis.eval<
    (string | number)[],
    number
  >(
    `
    local raw = redis.call("GET", KEYS[1])

    if not raw then
      return 0
    end

    local invite = cjson.decode(raw)

    if invite.tokenHash ~= ARGV[1]
      or invite.username ~= ARGV[2]
      or invite.staffId ~= ARGV[3]
      or invite.expiresAt <= tonumber(ARGV[5]) then
      return 0
    end

    if redis.call("EXISTS", KEYS[2]) == 1
      or redis.call("EXISTS", KEYS[3]) == 1 then
      return 0
    end

    if invite.role == "owner" then
      if redis.call("EXISTS", KEYS[4]) == 1
        or redis.call("GET", KEYS[5]) ~= invite.staffId then
        return 0
      end
    elseif invite.role == "general_manager"
      or invite.role == "manager"
      or invite.role == "education_manager"
      or invite.role == "recruiter" then

      local ownerId = redis.call("GET", KEYS[4])

      if not ownerId or ownerId ~= invite.issuedBy then
        return 0
      end

      local rawOwner = redis.call("GET", KEYS[7])

      if not rawOwner then
        return 0
      end

      local owner = cjson.decode(rawOwner)

      if owner.id ~= ownerId
        or owner.role ~= "owner"
        or owner.accessStatus ~= "active" then
        return 0
      end
    else
      return 0
    end

    if invite.role == "manager"
      and #invite.managementGroups == 0 then
      return 0
    end

    local account = {
      id = invite.staffId,
      username = invite.username,
      displayName = invite.displayName,
      role = invite.role,
      managementGroups = invite.managementGroups,
      passwordHash = ARGV[4],
      accessStatus = "active",
      sessionVersion = 0,
      createdAt = ARGV[6],
      updatedAt = ARGV[6]
    }

    local accountJson = cjson.encode(account)

    if #invite.managementGroups == 0 then
      accountJson = string.gsub(
        accountJson,
        '"managementGroups":{}',
        '"managementGroups":[]'
      )
    end

    redis.call("SET", KEYS[2], accountJson)
    redis.call("SET", KEYS[3], invite.staffId)
    redis.call("SADD", KEYS[6], invite.staffId)

    if invite.role == "owner" then
      redis.call("SET", KEYS[4], invite.staffId)
      redis.call("DEL", KEYS[5])
    end

    redis.call("DEL", KEYS[1])
    redis.call("ZREM", KEYS[8], invite.username)

    return 1
    `,
    [
      `${prefix}:invitation:${username}`,
      `${prefix}:account:${invitation.staffId}`,
      `${prefix}:username:${username}`,
      `${prefix}:owner`,
      `${prefix}:owner-bootstrap`,
      `${prefix}:registry`,
      `${prefix}:account:${invitation.issuedBy}`,
      `${prefix}:pending-invitations`,
    ],
    [
      hashToken(token),
      username,
      invitation.staffId,
      passwordHash,
      Date.now(),
      new Date().toISOString(),
    ]
  );

  if (result !== 1) {
    throw new Error(
      "Invitation unavailable or already used."
    );
  }

  return { success: true };
}


// Call only from an authenticated owner server action.
export async function revokeStaffInvitation(
  usernameInput: string,
  ownerId: string
): Promise<boolean> {
  const username = normalizeStaffUsername(usernameInput);
  if (!validStaffUsername(username)) {
    throw new Error("Invalid staff username.");
  }

  const { redis, prefix } = getStaffDatabase();
  const result = await redis.eval<string[], number>(
    `
    if redis.call("GET", KEYS[1]) ~= ARGV[1] then
      return -1
    end
    local rawOwner = redis.call("GET", KEYS[2])
    if not rawOwner then return -1 end
    local owner = cjson.decode(rawOwner)
    if owner.id ~= ARGV[1] or owner.role ~= "owner"
      or owner.accessStatus ~= "active" then
      return -1
    end
    local raw = redis.call("GET", KEYS[3])
    if not raw then
      redis.call("ZREM", KEYS[4], ARGV[2])
      return 0
    end
    local invite = cjson.decode(raw)
    if invite.username ~= ARGV[2]
      or invite.issuedBy ~= ARGV[1]
      or (invite.role ~= "manager" and invite.role ~= "general_manager" and invite.role ~= "education_manager" and invite.role ~= "recruiter") then
      return -1
    end
    redis.call("DEL", KEYS[3])
    redis.call("ZREM", KEYS[4], ARGV[2])
    return 1
    `,
    [
      `${prefix}:owner`,
      `${prefix}:account:${ownerId}`,
      `${prefix}:invitation:${username}`,
      `${prefix}:pending-invitations`,
    ],
    [ownerId, username]
  );
  if (result !== 0 && result !== 1) {
    throw new Error("Unable to revoke staff invitation.");
  }
  return result === 1;
}

export interface PendingStaffInvitation {
  staffId: string;
  username: string;
  displayName: string;
  role: "general_manager" | "manager" | "education_manager" | "recruiter";
  managementGroups: string[];
  createdAt: string;
  expiresAt: number;
}

export async function getPendingStaffInvitations(
  ownerId: string
): Promise<PendingStaffInvitation[]> {
  const { redis, prefix } = getStaffDatabase();

  const result = await redis.eval<string[], unknown>(
    `
    if redis.call("GET", KEYS[1]) ~= ARGV[1] then
      return "UNAUTHORIZED"
    end

    local rawOwner = redis.call("GET", KEYS[2])

    if not rawOwner then
      return "UNAUTHORIZED"
    end

    local owner = cjson.decode(rawOwner)

    if owner.id ~= ARGV[1]
      or owner.role ~= "owner"
      or owner.accessStatus ~= "active" then
      return "UNAUTHORIZED"
    end

    local now = tonumber(ARGV[2])

    local usernames = redis.call(
      "ZRANGEBYSCORE",
      KEYS[3],
      "(" .. ARGV[2],
      "+inf",
      "LIMIT", 0, 101
    )

    if #usernames > 100 then
      return "LIMIT_EXCEEDED"
    end

    local pending = {}

    for _, username in ipairs(usernames) do
      local raw = redis.call(
        "GET", ARGV[3] .. username
      )

      if raw then
        local invite = cjson.decode(raw)

        if invite.username == username
          and invite.issuedBy == ARGV[1]
          and invite.expiresAt > now
          and (
            invite.role == "manager"
            or invite.role == "general_manager"
            or invite.role == "education_manager"
            or invite.role == "recruiter"
          ) then

          table.insert(pending, {
            staffId = invite.staffId,
            username = invite.username,
            displayName = invite.displayName,
            role = invite.role,
            managementGroups = invite.managementGroups,
            createdAt = invite.createdAt,
            expiresAt = invite.expiresAt
          })
        end
      end
    end

    if #pending == 0 then
      return "[]"
    end

    local encoded = cjson.encode(pending)

    return string.gsub(
      encoded,
      '"managementGroups":{}',
      '"managementGroups":[]'
    )
    `,
    [
      `${prefix}:owner`,
      `${prefix}:account:${ownerId}`,
      `${prefix}:pending-invitations`,
    ],
    [
      ownerId,
      String(Date.now()),
      `${prefix}:invitation:`,
    ]
  );


  if (
    result === "UNAUTHORIZED" ||
    result === "LIMIT_EXCEEDED"
  ) {
    throw new Error(
      "Unable to retrieve pending staff invitations."
    );
  }

  const pending =
    typeof result === "string"
      ? JSON.parse(result)
      : result;


  if (!Array.isArray(pending)) {
    throw new Error(
      "Invalid pending invitation data."
    );
  }

  return pending as PendingStaffInvitation[];
}
