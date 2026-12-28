import "server-only";

import { getStaffDatabase } from "@/lib/staff/db";
import {
  getStaffAccountById,
  validStaffId,
} from "@/lib/staff/accounts";
import { getStaffSession } from "@/lib/staff/auth";
import type { StaffAccount } from "@/lib/staff/types";
import { canReceiveAssignment } from "./permissions";

export interface AssignmentStaffIdentity {
  id: string;
  displayName: string;
  role: StaffAccount["role"];
  eligible: boolean;
}

export async function getAssignmentStaffDirectory(): Promise<
  Map<string, AssignmentStaffIdentity>
> {
  const staff = await getStaffSession();

  if (
    !staff ||
    staff.accessStatus !== "active" ||
    ![
      "owner",
      "general_manager",
      "manager",
      "education_manager",
    ].includes(staff.role)
  ) {
    throw new Error("Staff authorization required.");
  }

  const { redis, prefix } = getStaffDatabase();
  const registryKey = `${prefix}:registry`;

  const count = await redis.scard(registryKey);

  if (count > 100) {
    throw new Error("Staff registry exceeds expected limits.");
  }

  const ids = await redis.smembers<string[]>(registryKey);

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

  const directory = new Map<string, AssignmentStaffIdentity>();

  for (let i = 0; i < accounts.length; i++) {
    const account = accounts[i];

    if (!account || account.id !== ids[i]) {
      throw new Error("Invalid staff registry account.");
    }

    directory.set(account.id, {
      id: account.id,
      displayName: account.displayName,
      role: account.role,
      eligible: canReceiveAssignment(account),
    });
  }

  return directory;
}
