import "server-only";

import { getStaffSession } from "@/lib/staff/auth";
import { getStaffDatabase } from "@/lib/staff/db";
import { validStaffId } from "@/lib/staff/accounts";

export function normalizeBackstageEmail(
  value: string
): string {
  if (typeof value !== "string") {
    throw new Error("Invalid email.");
  }

  const email = value.trim().toLowerCase();

  if (
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    throw new Error("Invalid Backstage email.");
  }

  return email;
}

async function requireOwner() {
  const staff = await getStaffSession();

  if (
    !staff ||
    staff.role !== "owner" ||
    staff.accessStatus !== "active"
  ) {
    throw new Error("Owner authorization required.");
  }

  return staff;
}

export async function getRecruitingIdentities() {
  await requireOwner();

  const { redis, prefix } = getStaffDatabase();

  return (
    await redis.hgetall<Record<string, string>>(
      `${prefix}:recruiting:identities`
    )
  ) ?? {};
}

export async function setRecruitingIdentity(
  staffId: string,
  rawEmail: string
): Promise<void> {
  const owner = await requireOwner();

  if (!validStaffId(staffId)) {
    throw new Error("Invalid staff ID.");
  }

  const email = normalizeBackstageEmail(rawEmail);
  const { redis, prefix } = getStaffDatabase();

  const result = await redis.eval<
    (string | number)[],
    number
  >(
    `
    if redis.call("GET", KEYS[1]) ~= ARGV[1] then
      return -1
    end

    local ownerRaw = redis.call("GET", KEYS[2])
    local targetRaw = redis.call("GET", KEYS[3])

    if not ownerRaw or not targetRaw then
      return -1
    end

    local owner = cjson.decode(ownerRaw)
    local target = cjson.decode(targetRaw)

    if owner.id ~= ARGV[1] or
       owner.role ~= "owner" or
       owner.accessStatus ~= "active" or
       owner.sessionVersion ~= tonumber(ARGV[2]) then
      return -1
    end

    if target.id ~= ARGV[3] or
       target.accessStatus ~= "active" then
      return -2
    end

    local existing = redis.call("HGET", KEYS[5], ARGV[4])

    if existing and existing ~= ARGV[3] then
      return -3
    end

    local previous = redis.call("HGET", KEYS[4], ARGV[3])

    if previous then
      local previousOwner = redis.call(
        "HGET", KEYS[5], previous
      )

      if previousOwner ~= ARGV[3] then
        return -4
      end

      -- Preserve historical email ownership.
      -- Previously assigned emails cannot be transferred
      -- automatically to another staff account.
    end

    redis.call("HSET", KEYS[4], ARGV[3], ARGV[4])
    redis.call("HSET", KEYS[5], ARGV[4], ARGV[3])

    return 1
    `,
    [
      `${prefix}:owner`,
      `${prefix}:account:${owner.id}`,
      `${prefix}:account:${staffId}`,
      `${prefix}:recruiting:identities`,
      `${prefix}:recruiting:emails`,
    ],
    [
      owner.id,
      owner.sessionVersion,
      staffId,
      email,
    ]
  );

  if (result === -3) {
    throw new Error(
      "This Backstage email is already assigned."
    );
  }

  if (result !== 1) {
    throw new Error("Recruiting identity update rejected.");
  }
}
