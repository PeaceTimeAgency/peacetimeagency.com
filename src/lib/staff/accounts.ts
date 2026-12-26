
import { getStaffDatabase } from "./db";
import type { StaffAccount } from "./types";

export function normalizeStaffUsername(
  username: string
): string {
  return username.trim().toLowerCase();
}

export function validStaffUsername(
  username: unknown
): username is string {
  return (
    typeof username === "string" &&
    /^[a-z0-9._-]{3,32}$/.test(username)
  );
}

export function validStaffId(
  id: unknown
): id is string {
  return (
    typeof id === "string" &&
    /^[a-z0-9_-]{3,64}$/.test(id)
  );
}

function validStaffAccount(
  account: unknown
): account is StaffAccount {
  if (!account || typeof account !== "object") {
    return false;
  }

  const value = account as StaffAccount;

  return (
    validStaffId(value.id) &&
    validStaffUsername(value.username) &&
    typeof value.displayName === "string" &&
    value.displayName.trim().length > 0 &&
    value.displayName.length <= 100 &&
    ["owner", "general_manager", "manager", "education_manager", "recruiter"]
      .includes(value.role) &&
    ["active", "suspended", "removed"]
      .includes(value.accessStatus) &&
    Array.isArray(value.managementGroups) &&
    value.managementGroups.length <= 100 &&
    value.managementGroups.every(
      (group) =>
        typeof group === "string" &&
        group.trim().length > 0 &&
        group.length <= 200
    ) &&
    typeof value.passwordHash === "string" &&
    /^scrypt:[a-f0-9]{64}:[a-f0-9]{128}$/
      .test(value.passwordHash) &&
    Number.isSafeInteger(value.sessionVersion) &&
    value.sessionVersion >= 0 &&
    typeof value.createdAt === "string" &&
    Number.isFinite(Date.parse(value.createdAt)) &&
    typeof value.updatedAt === "string" &&
    Number.isFinite(Date.parse(value.updatedAt))
  );
}

export async function getStaffAccountById(
  id: string
): Promise<StaffAccount | null> {
  if (!validStaffId(id)) {
    return null;
  }

  const { redis, prefix } = getStaffDatabase();

  const account = await redis.get<unknown>(
    `${prefix}:account:${id}`
  );

  if (
    !validStaffAccount(account) ||
    account.id !== id
  ) {
    return null;
  }

  return account;
}

export async function getStaffAccountByUsername(
  username: string
): Promise<StaffAccount | null> {
  if (
    typeof username !== "string" ||
    username.length > 100
  ) {
    return null;
  }

  const normalized = normalizeStaffUsername(username);

  if (!validStaffUsername(normalized)) {
    return null;
  }

  const { redis, prefix } = getStaffDatabase();

  const id = await redis.get<unknown>(
    `${prefix}:username:${normalized}`
  );

  if (!validStaffId(id)) {
    return null;
  }

  const account = await getStaffAccountById(id);

  if (!account || account.username !== normalized) {
    return null;
  }

  return account;
}


// Call only from an authenticated owner server action. Redis also checks
// the owner's current authority and the target's expected state.
export async function setStaffAccessStatus(
  ownerId: string,
  staffId: string,
  expectedStatus: StaffAccount["accessStatus"],
  nextStatus: StaffAccount["accessStatus"]
): Promise<void> {
  const statuses = ["active", "suspended", "removed"];
  if (
    !validStaffId(ownerId) || !validStaffId(staffId) ||
    ownerId === staffId ||
    !statuses.includes(expectedStatus) ||
    !statuses.includes(nextStatus) ||
    expectedStatus === nextStatus ||
    (expectedStatus === "removed" && nextStatus === "suspended")
  ) {
    throw new Error("Invalid staff access transition.");
  }

  const { redis, prefix } = getStaffDatabase();
  const result = await redis.eval<string[], number>(
    `
    if redis.call("GET", KEYS[1]) ~= ARGV[1] then return -1 end
    local ownerRaw = redis.call("GET", KEYS[2])
    if not ownerRaw then return -1 end
    local owner = cjson.decode(ownerRaw)
    if owner.id ~= ARGV[1] or owner.role ~= "owner" or
       owner.accessStatus ~= "active" then return -1 end

    local targetRaw = redis.call("GET", KEYS[3])
    if not targetRaw then return -2 end
    local target = cjson.decode(targetRaw)
    if target.id ~= ARGV[2] or target.id == owner.id or
       (target.role ~= "manager" and target.role ~= "general_manager" and target.role ~= "education_manager" and target.role ~= "recruiter") then
      return -2
    end
    if target.accessStatus ~= ARGV[3] then return -3 end
    if type(target.sessionVersion) ~= "number" or
       target.sessionVersion < 0 or
       target.sessionVersion ~= math.floor(target.sessionVersion) or
       target.sessionVersion >= 9007199254740991 then return -2 end

    target.accessStatus = ARGV[4]
    target.sessionVersion = target.sessionVersion + 1
    target.updatedAt = ARGV[5]
    -- Redis Lua cjson encodes empty tables as objects. Preserve the array.
    local encoded = cjson.encode(target)
    if type(target.managementGroups) == "table" and
       next(target.managementGroups) == nil then
      encoded = string.gsub(encoded, '"managementGroups":{}', '"managementGroups":[]', 1)
    end
    redis.call("SET", KEYS[3], encoded)
    return 1
    `,
    [
      `${prefix}:owner`,
      `${prefix}:account:${ownerId}`,
      `${prefix}:account:${staffId}`,
    ],
    [ownerId, staffId, expectedStatus, nextStatus, new Date().toISOString()]
  );

  if (result !== 1) {
    throw new Error("Staff access change rejected. Refresh and try again.");
  }
}
