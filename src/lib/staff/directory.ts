
import { getStaffDatabase } from "./db";
import {
  getStaffAccountById,
  validStaffId,
} from "./accounts";
import { getStaffSession } from "./auth";
import type { StaffAccountSummary } from "./types";

export async function getStaffDirectory(): Promise<
  StaffAccountSummary[]
> {
  const owner = await getStaffSession();

  if (
    !owner ||
    owner.role !== "owner" ||
    owner.accessStatus !== "active"
  ) {
    throw new Error("Owner authorization required.");
  }

  const { redis, prefix } = getStaffDatabase();

  const registryKey = `${prefix}:registry`;

  const count = await redis.scard(registryKey);

  if (count > 100) {
    throw new Error(
      "Staff registry exceeds expected limits."
    );
  }

  const ids = await redis.smembers<string[]>(
    registryKey
  );

  if (
    !Array.isArray(ids) ||
    ids.length > 100 ||
    ids.some((id) => !validStaffId(id))
  ) {
    throw new Error("Invalid staff registry.");
  }

  const accounts = await Promise.all(
    ids.map((id) => getStaffAccountById(id))
  );

  const directory: StaffAccountSummary[] = [];

  for (const account of accounts) {
    if (!account) {
      throw new Error(
        "Staff registry contains an invalid account."
      );
    }

    directory.push({
      id: account.id,
      username: account.username,
      displayName: account.displayName,
      role: account.role,
      managementGroups: account.managementGroups,
      accessStatus: account.accessStatus,
      createdAt: account.createdAt,
      updatedAt: account.updatedAt,
    });
  }

  const roleOrder = {
    owner: 0,
    general_manager: 1,
    manager: 2,
    education_manager: 3,
    recruiter: 4,
  };

  return directory.sort(
    (a, b) =>
      roleOrder[a.role] - roleOrder[b.role] ||
      a.displayName.localeCompare(b.displayName)
  );
}
