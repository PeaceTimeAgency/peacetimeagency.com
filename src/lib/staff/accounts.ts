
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
    ["owner", "general_manager", "manager"]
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
