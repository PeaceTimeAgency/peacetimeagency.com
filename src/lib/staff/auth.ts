
import { randomBytes, createHash } from "node:crypto";
import { cookies } from "next/headers";
import { getStaffDatabase } from "./db";
import {
  getStaffAccountById,
  getStaffAccountByUsername,
  normalizeStaffUsername,
  validStaffUsername,
  validStaffId,
} from "./accounts";
import {
  validStaffPassword,
  verifyStaffPassword,
} from "./password";
import { hasActiveStaffAccess } from "./permissions";
import type { StaffAccount, StaffSession } from "./types";

const SESSION_TTL = 8 * 60 * 60;
const LOGIN_WINDOW = 15 * 60;
const MAX_LOGIN_ATTEMPTS = 5;
const MAX_GLOBAL_ATTEMPTS = 60;

function hashToken(token: string): string {
  return createHash("sha256")
    .update(token)
    .digest("hex");
}

function validToken(token: unknown): token is string {
  return (
    typeof token === "string" &&
    /^[a-f0-9]{64}$/.test(token)
  );
}

async function createStaffSession(
  account: StaffAccount
) {
  const { redis, prefix, cookieName } =
    getStaffDatabase();

  const token = randomBytes(32).toString("hex");

  const session: StaffSession = {
    staffId: account.id,
    sessionVersion: account.sessionVersion,
    expiresAt: Date.now() + SESSION_TTL * 1000,
  };

  const cookieStore = await cookies();
  const previousToken =
    cookieStore.get(cookieName)?.value;

  if (validToken(previousToken)) {
    await redis.del(
      `${prefix}:session:${hashToken(previousToken)}`
    );
  }

  await redis.set(
    `${prefix}:session:${hashToken(token)}`,
    session,
    { ex: SESSION_TTL }
  );

  cookieStore.set(cookieName, token, {
    httpOnly: true,
    secure: true,
    sameSite: "strict",
    path: "/",
    maxAge: SESSION_TTL,
  });
}

export async function loginStaff(
  username: string,
  password: string
) {
  if (
    typeof username !== "string" ||
    username.length > 100 ||
    !validStaffPassword(password)
  ) {
    return { success: false };
  }

  const normalized =
    normalizeStaffUsername(username);

  if (!validStaffUsername(normalized)) {
    return { success: false };
  }

  const { redis, prefix } = getStaffDatabase();

  const attemptsKey =
    `${prefix}:attempts:${normalized}`;

  const globalKey =
    `${prefix}:attempts:global`;

  const allowed = await redis.eval<number[], number>(
    `
    local global = redis.call("INCR", KEYS[2])

    if global == 1 then
      redis.call("EXPIRE", KEYS[2], ARGV[1])
    end

    if global > tonumber(ARGV[3]) then
      return 0
    end

    local count = redis.call("INCR", KEYS[1])

    if count == 1 then
      redis.call("EXPIRE", KEYS[1], ARGV[1])
    end

    if count > tonumber(ARGV[2]) then
      return 0
    end

    return 1
    `,
    [attemptsKey, globalKey],
    [
      LOGIN_WINDOW,
      MAX_LOGIN_ATTEMPTS,
      MAX_GLOBAL_ATTEMPTS,
    ]
  );

  if (allowed !== 1) {
    return {
      success: false,
      error: "Too many attempts. Try again later.",
    };
  }

  const account =
    await getStaffAccountByUsername(normalized);

  if (
    !account ||
    !hasActiveStaffAccess(account)
  ) {
    return { success: false };
  }

  if (
    !(await verifyStaffPassword(
      password,
      account.passwordHash
    ))
  ) {
    return { success: false };
  }

  const current =
    await getStaffAccountById(account.id);

  if (
    !current ||
    !hasActiveStaffAccess(current) ||
    current.sessionVersion !== account.sessionVersion ||
    current.passwordHash !== account.passwordHash ||
    current.username !== normalized
  ) {
    return { success: false };
  }

  await createStaffSession(current);
  await redis.del(attemptsKey);

  return { success: true };
}

export async function getStaffSession(): Promise<
  Omit<StaffAccount, "passwordHash"> | null
> {
  const { redis, prefix, cookieName } =
    getStaffDatabase();

  const cookieStore = await cookies();
  const token = cookieStore.get(cookieName)?.value;

  if (!validToken(token)) {
    return null;
  }

  const session = await redis.get<StaffSession>(
    `${prefix}:session:${hashToken(token)}`
  );

  if (
    !session ||
    !validStaffId(session.staffId) ||
    !Number.isSafeInteger(session.expiresAt) ||
    session.expiresAt <= Date.now() ||
    !Number.isSafeInteger(session.sessionVersion) ||
    session.sessionVersion < 0
  ) {
    return null;
  }

  const account =
    await getStaffAccountById(session.staffId);

  if (
    !account ||
    !hasActiveStaffAccess(account) ||
    account.sessionVersion !== session.sessionVersion
  ) {
    return null;
  }

  return {
    id: account.id,
    username: account.username,
    displayName: account.displayName,
    role: account.role,
    managementGroups: account.managementGroups,
    accessStatus: account.accessStatus,
    sessionVersion: account.sessionVersion,
    createdAt: account.createdAt,
    updatedAt: account.updatedAt,
  };
}

export async function logoutStaff() {
  const { redis, prefix, cookieName } =
    getStaffDatabase();

  const cookieStore = await cookies();
  const token = cookieStore.get(cookieName)?.value;

  try {
    if (validToken(token)) {
      await redis.del(
        `${prefix}:session:${hashToken(token)}`
      );
    }
  } finally {
    cookieStore.set(cookieName, "", {
      httpOnly: true,
      secure: true,
      sameSite: "strict",
      path: "/",
      maxAge: 0,
    });
  }

  return { success: true };
}
