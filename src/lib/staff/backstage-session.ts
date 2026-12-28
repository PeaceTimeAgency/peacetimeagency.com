import "server-only";

import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { getStaffDatabase } from "./db";
import { getStaffSession } from "./auth";
import type { StaffSession } from "./types";

export async function requireBackstageSession() {
  const { redis, prefix, cookieName } =
    getStaffDatabase();

  const cookieStore = await cookies();
  const token = cookieStore.get(cookieName)?.value;

  if (
    typeof token !== "string" ||
    !/^[a-f0-9]{64}$/.test(token)
  ) {
    throw new Error("Unauthorized.");
  }

  const sessionHash = createHash("sha256")
    .update(token)
    .digest("hex");

  const sessionKey =
    `${prefix}:session:${sessionHash}`;

  const staff = await getStaffSession();

  if (!staff || staff.accessStatus !== "active") {
    throw new Error("Unauthorized.");
  }

  const session =
    await redis.get<StaffSession>(sessionKey);

  if (
    !session ||
    session.staffId !== staff.id ||
    session.sessionVersion !== staff.sessionVersion ||
    !Number.isSafeInteger(session.expiresAt) ||
    session.expiresAt <= Date.now()
  ) {
    throw new Error("Unauthorized.");
  }

  return {
    staff,
    sessionKey,
    sessionHash,
    expiresAt: session.expiresAt
  };
}
